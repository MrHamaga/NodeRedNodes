package org.noderednodes.familydashboard;

import android.app.*;
import android.content.*;
import android.os.*;
import android.provider.Settings;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class MatchAlerts extends Service {
    private static final String STORE="football-reminders";
    private static final long MIN=MatchPlan.MINUTE;
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(STORE,MODE_PRIVATE);}
    static String stars(Context c){return prefs(c).getString("stars","[]");}
    static boolean reminders(Context c){return prefs(c).getBoolean("reminders",true);}
    static void setReminders(Context c,boolean on){
        prefs(c).edit().putBoolean("reminders",on).apply();
        sync(c);
    }
    static boolean enabled(Context c){
        return reminders(c)&&!"[]".equals(stars(c))&&Settings.canDrawOverlays(c);
    }
    static void configure(Context c,String encoded){
        SharedPreferences p=prefs(c);
        String data=stars(c);
        if(encoded!=null){
            try{
                JSONArray names=new JSONArray(android.net.Uri.decode(encoded));
                if(names.length()>600)return;
                for(int i=0;i<names.length();i++){
                    String name=names.getString(i);
                    if(name.isEmpty()||name.length()>140||name.matches(".*[\\p{Cntrl}<>].*"))return;
                }
                data=names.toString();
            }catch(JSONException bad){return;}
        }
        if(data.equals(stars(c)))return;
        p.edit().putString("stars",data).apply();
        sync(c);
    }
    static void sync(Context c){
        Intent intent=new Intent(c,MatchAlerts.class);
        if(!enabled(c)){c.stopService(intent);return;}
        try{c.startForegroundService(intent);}
        catch(SecurityException|IllegalStateException unavailable){android.util.Log.w("MatchAlerts","Cannot start reminders");}
    }
    public static final class Startup extends BroadcastReceiver {
        @Override public void onReceive(Context c,Intent intent){sync(c);}
    }
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService schedule=Executors.newSingleThreadExecutor();
    private final ExecutorService rosters=Executors.newSingleThreadExecutor();
    private final Lineups lookup=new Lineups();
    private final Map<String,List<Lineups.XI>> players=new HashMap<>();
    private final Map<String,Long> attempts=new HashMap<>();
    private final ArrayDeque<MatchPlan.Game> queue=new ArrayDeque<>();
    private List<MatchPlan.Game> games=Collections.emptyList();
    private MatchPlan plan;
    static boolean running;
    private boolean stopped,fetching;
    private int generation;
    private long checked;
    private MatchCard card;
    private MatchPlan.Game current;
    private final Runnable tick=this::check, dismiss=this::close;
    private final BroadcastReceiver changes=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            if(Intent.ACTION_SCREEN_OFF.equals(intent.getAction())){
                main.removeCallbacks(tick);queue.clear();close();
            }else {checked=0;check();}
        }
    };
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onCreate(){
        super.onCreate();running=true;
        IntentFilter filter=new IntentFilter(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_TIME_CHANGED);
        if(Build.VERSION.SDK_INT>=33)registerReceiver(changes,filter,RECEIVER_NOT_EXPORTED);
        else registerReceiver(changes,filter);
    }
    @Override public int onStartCommand(Intent intent,int flags,int id){
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(STORE,"Kampstart",NotificationManager.IMPORTANCE_LOW));
        startForeground(2,new Notification.Builder(this,STORE).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("Familie · Mine hold").setContentText("Påmindelser 15 minutter før kampstart")
            .setOngoing(true).setOnlyAlertOnce(true).build());
        if(!enabled(this)){stopSelf();return START_NOT_STICKY;}
        generation++;games=Collections.emptyList();queue.clear();close();
        players.clear();attempts.clear();checked=0;
        check();return START_STICKY;
    }
    private boolean awake(){return getSystemService(PowerManager.class).isInteractive();}
    private void refresh(){
        if(fetching)return;
        fetching=true;
        int version=generation;
        String saved=stars(this);
        schedule.execute(()->{
            MatchPlan next=null;
            List<MatchPlan.Game> results=null;
            try{
                MatchPlan computed=new MatchPlan(this);
                for(boolean campo:new boolean[]{true,false}){
                    JSONObject feed=new JSONObject(GuideResponse.data(this,campo));
                    computed.add(campo?"Campo":"TVbolden",feed.getJSONArray("rows"));
                }
                List<String> names=new ArrayList<>();
                JSONArray list=new JSONArray(saved);
                for(int i=0;i<list.length();i++)names.add(list.getString(i));
                results=computed.upcoming(names,System.currentTimeMillis());next=computed;
            }catch(Exception unavailable){android.util.Log.w("MatchAlerts","Schedule not available");}
            final MatchPlan ready=next;
            final List<MatchPlan.Game> upcoming=results;
            main.post(()->{
                fetching=false;
                if(stopped)return;
                if(version==generation){
                    plan=ready;games=upcoming==null?Collections.emptyList():upcoming;
                    checked=System.currentTimeMillis();
                    Set<String> valid=new HashSet<>();
                    for(MatchPlan.Game g:games)valid.add(g.token());
                    players.keySet().retainAll(valid);attempts.keySet().retainAll(valid);
                    SharedPreferences.Editor edit=prefs(this).edit();
                    for(String k:prefs(this).getAll().keySet())if(k.startsWith("shown.")&&
                        prefs(this).getLong(k,0)<checked-86400000L)edit.remove(k);
                    edit.apply();
                }
                check();
            });
        });
    }
    private void prepare(MatchPlan.Game game,long now){
        String key=game.token();
        if(players.containsKey(key)||now-attempts.getOrDefault(key,0L)<MIN)return;
        attempts.put(key,now);
        int version=generation;MatchPlan source=plan;
        rosters.execute(()->{
            try{
                List<Lineups.XI> xi=lookup.lookup(source,game);
                if(!xi.isEmpty())main.post(()->{
                    if(stopped||generation!=version)return;
                    players.put(key,xi);
                    if(current!=null&&current.token().equals(key))card.showPlayers(xi);
                });
            }catch(Exception unavailable){ /* Never substitute a prediction. */ }
        });
    }
    private void check(){
        main.removeCallbacks(tick);
        if(stopped||!awake())return;
        if(!enabled(this)){stopSelf();return;}
        long now=System.currentTimeMillis(),delay=5*MIN;
        if(now-checked>=10*MIN||now<checked)refresh();
        for(MatchPlan.Game g:games){
            long until=g.start-now;
            if(until<=0)continue;
            if(until>18*MIN){delay=Math.min(delay,until-18*MIN);continue;}
            if(!prefs(this).contains(g.token())||(current!=null&&current.token().equals(g.token()))){
                prepare(g,now);
                delay=Math.min(delay,MIN);
                if(until>MatchPlan.LEAD)delay=Math.min(delay,until-MatchPlan.LEAD);
                else if(!prefs(this).contains(g.token())&&queue.stream().noneMatch(q->q.token().equals(g.token())))
                    queue.add(g);
            }
        }
        next();
        main.postDelayed(tick,Math.max(100,delay));
    }
    private void next(){
        if(current!=null||stopped||!awake()||!enabled(this))return;
        while(!queue.isEmpty()){
            MatchPlan.Game g=queue.remove();
            if(!g.due(System.currentTimeMillis())||prefs(this).contains(g.token()))continue;
            try{
                current=g;card=new MatchCard(this);
                card.display(g,players.get(g.token()),this::close,()->{
                    if(enabled(this))Watch.launch(this,g.actions.get(g.channel()));
                });
                main.postDelayed(dismiss,75000);
                prefs(this).edit().putLong(g.token(),g.start).apply();
            }catch(RuntimeException unavailable){
                android.util.Log.w("MatchAlerts","Overlay unavailable");
                current=null;card=null;
            }
            break;
        }
    }
    private void close(){
        main.removeCallbacks(dismiss);
        if(card!=null)card.remove();
        card=null;current=null;
        if(!queue.isEmpty())main.post(this::next);
    }
    @Override public void onDestroy(){
        running=false;stopped=true;unregisterReceiver(changes);main.removeCallbacksAndMessages(null);queue.clear();close();
        schedule.shutdownNow();rosters.shutdownNow();super.onDestroy();
    }
}
