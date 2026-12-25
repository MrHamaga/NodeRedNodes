package org.noderednodes.familydashboard;

import android.app.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// A normal in-app window. This also works without overlay permission or reminders.
final class LineupDialog extends Dialog {
    private static final int MINT=0xffa4efcf, GOLD=0xffffdc65, MUTED=0xffbdd3d9, PAGE=5;
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("EEE d. MMM  HH:mm",new Locale("da","DK"))
            .withZone(MatchListings.CPH);
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final Lineups client=new Lineups();
    private final List<MatchPlan.Game> matches=new ArrayList<>();
    private Map<String,List<Lineups.XI>> confirmed=Collections.emptyMap();
    private MatchPlan plan;
    private LinearLayout list;
    private TextView heading,subtitle,empty,help,position,watch;
    private MatchPlan.Game pressed;
    private AlertDialog chooser;
    private Pitch pitch;
    private int cursor,side,request;
    private boolean loading,checking;
    private Future<?> task;
    private final Runnable check=this::lookup;

    LineupDialog(Activity owner){
        super(owner,android.R.style.Theme_Material_NoActionBar_Fullscreen);
        setOwnerActivity(owner);
    }
    private int dp(int value){return Math.round(value*getContext().getResources().getDisplayMetrics().density);}
    private LinearLayout box(int direction){
        LinearLayout layout=new LinearLayout(getContext());layout.setOrientation(direction);return layout;
    }
    private TextView label(LinearLayout parent,String text,int size,int color,boolean bold){
        TextView v=new TextView(getContext());
        v.setText(text);v.setTextColor(color);v.setTextSize(size);v.setSingleLine();
        v.setEllipsize(TextUtils.TruncateAt.END);v.setIncludeFontPadding(false);
        if(bold)v.setTypeface(Typeface.DEFAULT_BOLD);
        parent.addView(v,new LinearLayout.LayoutParams(-1,-2));return v;
    }
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout root=box(LinearLayout.VERTICAL);
        root.setPadding(dp(36),dp(25),dp(36),dp(23));
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xff144c4d,0xff0a202d}));
        LinearLayout body=box(LinearLayout.HORIZONTAL);
        root.addView(body,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout left=box(LinearLayout.VERTICAL),right=box(LinearLayout.VERTICAL);
        body.addView(left,new LinearLayout.LayoutParams(0,-1,44));
        body.addView(right,new LinearLayout.LayoutParams(0,-1,56));
        left.setPadding(0,0,dp(22),0);
        label(left,"Startopstillinger",26,Color.WHITE,true);
        position=label(left,"Henter kampe…",14,MUTED,false);
        position.setPadding(0,dp(5),0,dp(12));
        list=box(LinearLayout.VERTICAL);
        left.addView(list,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout title=box(LinearLayout.HORIZONTAL);
        title.setGravity(Gravity.CENTER_VERTICAL);
        right.addView(title,new LinearLayout.LayoutParams(-1,-2));
        heading=label(title,"",22,Color.WHITE,true);
        heading.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        watch=label(title,"",15,0xff0a302f,true);
        watch.setLayoutParams(new LinearLayout.LayoutParams(-2,-2));
        watch.setPadding(dp(12),dp(7),dp(12),dp(7));
        watch.setVisibility(View.GONE);
        subtitle=label(right,"",15,MINT,false);
        subtitle.setPadding(0,dp(6),0,dp(13));
        pitch=new Pitch(getContext());pitch.setVisibility(View.GONE);
        right.addView(pitch,new LinearLayout.LayoutParams(-1,0,1));
        empty=label(right,"",18,MUTED,false);
        empty.setSingleLine(false);empty.setGravity(Gravity.CENTER);
        empty.setPadding(dp(18),0,dp(18),0);
        empty.setBackgroundColor(0x43071d29);
        empty.setLayoutParams(new LinearLayout.LayoutParams(-1,0,1));
        help=label(root,"Tilbage   Se TV",15,GOLD,true);
        help.setPadding(0,dp(14),0,0);
        setContentView(root);
        load();
    }
    @Override protected void onStop(){
        if(chooser!=null)chooser.dismiss();
        pressed=null;
        request++;ui.removeCallbacksAndMessages(null);worker.shutdownNow();super.onStop();
    }
    private void load(){
        if(loading)return;
        loading=true;
        worker.execute(()->{
            try{
                MatchPlan next=new MatchPlan(getContext());
                Set<String> selected=new HashSet<>();
                JSONArray names=new JSONArray(MatchAlerts.stars(getContext()));
                for(int i=0;i<names.length();i++)selected.add(next.club(names.getString(i)));
                // Don't wait for either network request to reopen a missed reminder.
                Map<String,List<Lineups.XI>> saved=next.lineups.restore(next,System.currentTimeMillis());
                if(!saved.isEmpty()){
                    MatchPlan cached=next;
                    ui.post(()->{if(isShowing())populate(cached,saved,selected);});
                }
                MatchPlan fresh=new MatchPlan(getContext());
                for(boolean campo:new boolean[]{true,false}){
                    JSONObject feed=new JSONObject(GuideResponse.data(getContext(),campo));
                    fresh.add(campo?"Campo":"TVbolden",feed.getJSONArray("rows"));
                }
                Map<String,List<Lineups.XI>> restored=fresh.lineups.restore(fresh,System.currentTimeMillis());
                ui.post(()->{
                    if(!isShowing())return;
                    loading=false;populate(fresh,restored,selected);
                });
            }catch(Exception unavailable){
                ui.post(()->{
                    if(!isShowing())return;
                    loading=false;
                    if(matches.isEmpty())noGames("Kampguiden er ikke tilgængelig");else controls();
                });
            }
        });
    }
    private void noGames(String message){
        watch.setVisibility(View.GONE);
        position.setText(message);heading.setText("");subtitle.setText("");list.removeAllViews();
        message("Prøv igen om et øjeblik.");
        help.setText("OK   Prøv igen          Tilbage   Se TV");
    }
    private boolean favourite(MatchPlan.Game g){return g.homeStar||g.awayStar;}
    private int group(MatchPlan.Game g,long now){
        if(confirmed.containsKey(g.key))return favourite(g)?0:1;
        return (g.start<=now+3*3600000L?2:4)+(favourite(g)?0:1);
    }
    void populate(MatchPlan next,Map<String,List<Lineups.XI>> saved,Set<String> selected){
        String previous=matches.isEmpty()?"":matches.get(cursor).token();
        int oldSide=side;
        pressed=null;
        next.resolveChannels();
        plan=next;confirmed=new HashMap<>(saved);
        long now=System.currentTimeMillis();
        matches.clear();
        for(MatchPlan.Game g:plan.games.values()){
            if(g.start<=now-LineupStore.WINDOW)continue;
            g.homeStar=selected.contains(plan.club(g.home));g.awayStar=selected.contains(plan.club(g.away));
            matches.add(g);
        }
        matches.sort(Comparator.comparingInt((MatchPlan.Game g)->group(g,now)).thenComparingLong(g->g.start));
        if(matches.isEmpty()){noGames("Ingen kampe i guiden");return;}
        cursor=0;
        for(int i=0;i<matches.size();i++)if(matches.get(i).token().equals(previous))cursor=i;
        select(cursor);
        if(matches.get(cursor).token().equals(previous)&&teams().size()>oldSide){side=oldSide;showSide();}
    }
    private List<Lineups.XI> teams(){return confirmed.getOrDefault(matches.get(cursor).key,Collections.emptyList());}
    private void drawList(){
        list.removeAllViews();
        position.setText("★  Mine hold     ·     "+(cursor+1)+" / "+matches.size()+" kampe");
        int first=cursor/PAGE*PAGE;
        for(int i=first;i<first+PAGE;i++){
            boolean active=i==cursor;
            LinearLayout row=box(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,0,1);lp.bottomMargin=dp(6);
            list.addView(row,lp);
            if(i>=matches.size())continue;
            MatchPlan.Game g=matches.get(i);
            GradientDrawable bg=new GradientDrawable();bg.setCornerRadius(dp(10));
            bg.setColor(active?0xff20675f:0x13ffffff);
            if(active)bg.setStroke(dp(2),GOLD);
            row.setBackground(bg);row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(12),0,dp(12),0);
            boolean ready=confirmed.containsKey(g.key);
            label(row,DATE.format(Instant.ofEpochMilli(g.start))+(ready?"    ·    Bekræftet":""),
                    13,ready?MINT:MUTED,false);
            label(row,(favourite(g)?"★  ":"")+g.title(),16,active?GOLD:Color.WHITE,true).setPadding(0,dp(3),0,0);
        }
    }
    private void message(String text){
        pitch.setVisibility(View.GONE);empty.setVisibility(View.VISIBLE);empty.setText(text);
    }
    private void select(int i){
        pressed=null;
        cursor=i;request++;checking=false;
        ui.removeCallbacks(check);
        if(task!=null)task.cancel(true);
        MatchPlan.Game g=matches.get(i);
        drawList();
        if(!teams().isEmpty()){
            side=0;
            if(g.awayStar&&!g.homeStar&&teams().size()>1)side=1;
            showSide();return;
        }
        heading.setText(g.title());subtitle.setText("Kampstart   ·   "+DATE.format(Instant.ofEpochMilli(g.start)));
        if(g.start<=System.currentTimeMillis()+3*3600000L){
            message("Henter startopstilling fra ESPN…");ui.postDelayed(check,450);
        }else message("Tjek startopstillingen tættere på kampstart.");
        controls();
    }
    private boolean choose(MatchPlan.Game g){
        return g.actions.size()>1||g.uncertain;
    }
    private void controls(){
        MatchPlan.Game game=matches.get(cursor);
        boolean available=!loading&&!game.actions.isEmpty();
        String action=loading?"Henter kanaler…":!available?"Ingen genvej":
            choose(game)?"OK   Vælg kanal":"OK   Åbn "+game.channel();
        GradientDrawable chip=new GradientDrawable();chip.setCornerRadius(dp(10));
        chip.setColor(available?MINT:0x18ffffff);
        watch.setBackground(chip);watch.setTextColor(available?0xff0a302f:MUTED);
        watch.setText(action);watch.setVisibility(View.VISIBLE);
        String swap=teams().size()>1?"← →   Skift hold        ":"";
        String refresh=checking?"Henter…":(available?"Hold OK":"OK")+(teams().isEmpty()?"   Tjek opstilling":"   Opdatér");
        String source=available&&game.cached?"        Gemt TV-guide":"";
        help.setText("↑ ↓   Vælg kamp        "+swap+refresh+"        Tilbage   Se TV"+source);
    }
    private void open(MatchPlan.Game game,String channel){
        if(!isShowing()||matches.isEmpty()||game!=matches.get(cursor))return;
        if(game.start<=System.currentTimeMillis()-LineupStore.WINDOW){
            Toast.makeText(getContext(),"Kampen er udløbet",Toast.LENGTH_SHORT).show();
            return;
        }
        String id=game.actions.get(channel);
        if(id!=null)Watch.launch(getOwnerActivity(),id);
    }
    private void tune(MatchPlan.Game game){
        if(!choose(game)){open(game,game.channel());return;}
        List<String> options=new ArrayList<>(game.actions.keySet());
        options.remove(game.channel());options.add(0,game.channel());
        chooser=new AlertDialog.Builder(getContext())
            .setTitle(game.uncertain?"Kilderne er uenige  ·  Vælg kanal":"Vælg kanal")
            .setItems(options.toArray(new String[0]),(dialog,index)->open(game,options.get(index)))
            .setNegativeButton("Tilbage",null).show();
    }
    @Override public void onWindowFocusChanged(boolean focus){
        super.onWindowFocusChanged(focus);
        if(!focus)pressed=null;
    }
    // Act only on a complete press in this window. This also ignores the release
    // of the OK that opened the dialog, repeats and a mid-press fixture change.
    @Override public boolean dispatchKeyEvent(KeyEvent event){
        int key=event.getKeyCode();
        if(key!=KeyEvent.KEYCODE_DPAD_CENTER&&key!=KeyEvent.KEYCODE_ENTER&&key!=KeyEvent.KEYCODE_NUMPAD_ENTER)
            return super.dispatchKeyEvent(event);
        if(event.getAction()==KeyEvent.ACTION_DOWN&&event.getRepeatCount()==0){
            if(matches.isEmpty()){load();return true;}
            if(loading){lookup();return true;}
            pressed=matches.get(cursor);
        }else if(event.getAction()==KeyEvent.ACTION_UP){
            MatchPlan.Game game=pressed;pressed=null;
            if(event.isCanceled()||game==null||matches.isEmpty()||game!=matches.get(cursor))return true;
            if(loading||game.actions.isEmpty()||event.getEventTime()-event.getDownTime()>=600)lookup();
            else tune(game);
        }
        return true;
    }
    private void showSide(){
        Lineups.XI team=teams().get(side);
        heading.setText(team.team+(team.rows.isEmpty()?"":"    "+team.formation));
        subtitle.setText("Bekræftet startopstilling   ·   ESPN");
        if(team.rows.isEmpty()){
            StringJoiner names=new StringJoiner("   ·   ");
            for(Lineups.Player player:team.players)names.add(player.name);
            message(names.toString());
        }else{
            empty.setVisibility(View.GONE);pitch.bind(team);pitch.setVisibility(View.VISIBLE);
        }
        controls();
    }
    private void lookup(){
        ui.removeCallbacks(check);
        if(checking||matches.isEmpty())return;
        MatchPlan.Game game=matches.get(cursor);
        MatchPlan source=plan;
        int id=++request;
        checking=true;controls();
        if(teams().isEmpty())message("Henter startopstilling fra ESPN…");
        task=worker.submit(()->{
            List<Lineups.XI> result=null;
            try{result=client.both(source,game);}catch(Exception unavailable){ /* Keep previous confirmation. */ }
            final List<Lineups.XI> found=result;
            ui.post(()->{
                if(!isShowing()||request!=id)return;
                checking=false;
                if(found!=null&&!found.isEmpty()){
                    boolean first=teams().isEmpty();
                    confirmed.put(game.key,found);
                    if(first)side=game.awayStar&&!game.homeStar&&found.size()>1?1:0;
                    side=Math.min(side,found.size()-1);
                    drawList();showSide();
                }else if(teams().isEmpty()){
                    message(found==null?"Kunne ikke hente opstillingen. Prøv igen.":"Ingen bekræftet startopstilling hos ESPN endnu.");
                }else subtitle.setText("Gemt bekræftet opstilling   ·   Kunne ikke opdatere");
                controls();
            });
        });
    }
    @Override public boolean onKeyDown(int key,KeyEvent event){
        if(!matches.isEmpty()){
            if(key==KeyEvent.KEYCODE_DPAD_UP||key==KeyEvent.KEYCODE_DPAD_DOWN){
                int next=cursor+(key==KeyEvent.KEYCODE_DPAD_UP?-1:1);
                if(next>=0&&next<matches.size())select(next);
                return true;
            }
            if(key==KeyEvent.KEYCODE_DPAD_LEFT||key==KeyEvent.KEYCODE_DPAD_RIGHT){
                if(teams().size()>1){side=1-side;showSide();}
                return true;
            }
        }
        return super.onKeyDown(key,event);
    }
}
