package org.noderednodes.familydashboard;
import android.app.Instrumentation;
import android.content.Context;
import android.os.Bundle;
import android.view.KeyEvent;
import java.time.Instant;
import java.util.*;
import org.json.*;

public final class LineupTest extends Instrumentation {
    @Override public void onCreate(Bundle args){start();}
    static void require(boolean ok,String assertion){if(!ok)throw new AssertionError(assertion);}
    static Object field(Object o,String name) throws Exception{
        java.lang.reflect.Field f=o.getClass().getDeclaredField(name);f.setAccessible(true);return f.get(o);
    }
    String js(Dashboard d,String code) throws Exception{
        android.webkit.WebView w=(android.webkit.WebView)field(d,"web");
        java.util.concurrent.ArrayBlockingQueue<String> answer=new java.util.concurrent.ArrayBlockingQueue<>(1);
        runOnMainSync(()->w.evaluateJavascript(code,v->answer.offer(String.valueOf(v))));
        return answer.poll(4,java.util.concurrent.TimeUnit.SECONDS);
    }
    void ok(LineupDialog dlg,long duration){
        runOnMainSync(()->{
            long now=android.os.SystemClock.uptimeMillis();
            int key=KeyEvent.KEYCODE_DPAD_CENTER;
            dlg.dispatchKeyEvent(new KeyEvent(now,now,KeyEvent.ACTION_DOWN,key,0));
            dlg.dispatchKeyEvent(new KeyEvent(now,now+duration,KeyEvent.ACTION_UP,key,0));
        });
    }
    @Override public void onStart(){
        Bundle out=new Bundle();
        Context c=getTargetContext();
        String temp="lineup-test-"+UUID.randomUUID();
        try{
            Dashboard d=(Dashboard)startActivitySync(new android.content.Intent(c,Dashboard.class)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
            Context isolated=new android.content.ContextWrapper(c){
                @Override public android.content.SharedPreferences getSharedPreferences(String name,int mode){
                    return c.getSharedPreferences(temp,mode);
                }
            };
            MatchPlan plan=new MatchPlan(isolated);
            MatchPlan.Game past=new MatchPlan.Game("past","Liverpool","Tottenham",Instant.parse("2026-12-19T17:30:00Z").toEpochMilli());
            List<Lineups.XI> xi=new Lineups().both(plan,past);
            require(xi.size()==2&&xi.get(0).rows.size()==5,"two published sides");
            long now=System.currentTimeMillis(),kick=now-20*60000L;
            String id=MatchPlan.day(kick)+"|"+plan.club("Liverpool")+"|"+plan.club("Tottenham");
            MatchPlan.Game replay=new MatchPlan.Game(id,"Liverpool","Tottenham",kick);
            plan.addStation(replay,"Campo",kick,"3 MAX");
            plan.lineups.save(replay,xi);
            MatchPlan restored=new MatchPlan(isolated);
            Map<String,List<Lineups.XI>> saved=restored.lineups.restore(restored,now);
            require(saved.size()==1&&saved.get(id).size()==2&&restored.games.containsKey(id),"saved through kickoff");
            require("ch11".equals(restored.games.get(id).actions.get("TV3 MAX")),"cached mapping");
            MatchPlan updated=new MatchPlan(isolated);
            JSONArray listing=new JSONArray().put(new JSONArray().put(kick).put("Liverpool").put("Tottenham").put("").put("Disney Plus"));
            updated.add("Campo",listing);
            updated.lineups.restore(updated,now);
            require(updated.games.get(id).actions.size()==1&&updated.games.get(id).channel().equals("Disney+"),"new listing wins");
            MatchPlan conflict=new MatchPlan(isolated);
            JSONArray shared=new JSONArray().put(new JSONArray().put(kick).put("A").put("B").put("").put("TV3 MAX"));
            conflict.add("Campo",shared);conflict.add("TVbolden",shared);
            conflict.lineups.restore(conflict,now);conflict.resolveChannels();
            require(conflict.games.get(id).channel().isEmpty(),"saved station now assigned to other fixture");
            MatchPlan postponed=new MatchPlan(isolated);
            postponed.games.put(id,new MatchPlan.Game(id,"Liverpool","Tottenham",kick+60000L));
            require(postponed.lineups.restore(postponed,now).isEmpty(),"changed kickoff rejected");
            require(plan.lineups.restore(plan,kick+LineupStore.WINDOW).isEmpty(),"135 min cutoff");
            out.putString("saved","PASS confirmed sides, missing listing, changed kickoff, expiry");
            for(int i=0;i<35&&!"true".equals(js(d,"!!document.getElementById('lineupsOpen')"));i++)Thread.sleep(350);
            require("true".equals(js(d,"!!document.getElementById('lineupsOpen')")),"installed button");
            String profile=js(d,"localStorage.getItem('familie.tvProfile')");
            require("true".equals(js(d,"(() => {"+
                "for(let n=0;n<3 && document.querySelector('#birdPanel[open],#tvFootball[open]');n++)familieTv.key('Back');"+
                "if(familieTv.selected.id==='daytab')familieTv.key('Left');"+
                "if(familieTv.selected.id!=='watchOpen')return false;"+
                "familieTv.key('OK');familieTv.key('Right');"+
                "return !!document.querySelector('#seTv[open] #lineupsOpen.chosen')})()")),"direct TV menu focus");
            runOnMainSync(()->d.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_CENTER)));
            Thread.sleep(1100);
            LineupDialog dlg=(LineupDialog)field(d,"lineups");
            require(dlg!=null&&dlg.isShowing(),"dialog visible");
            require(Objects.equals(profile,js(d,"localStorage.getItem('familie.tvProfile')")),"profile unchanged");
            out.putString("entry","PASS direct Se TV to native dialog without switching profile");
            for(int i=0;i<65&&(Boolean)field(dlg,"loading");i++)Thread.sleep(400);
            require(!(Boolean)field(dlg,"loading"),"guide loaded");
            out.putInt("fixtures",((List<?>)field(dlg,"matches")).size());
            List<android.content.Intent> launches=new ArrayList<>();
            ActivityMonitor intercept=new ActivityMonitor(){
                @Override public ActivityResult onStartActivity(android.content.Intent intent){
                    launches.add(intent);
                    return new ActivityResult(android.app.Activity.RESULT_CANCELED,null);
                }
            };
            addMonitor(intercept);
            restored.games.put("other",new MatchPlan.Game("other","TEST","Eksempel",now+5*3600000L));
            MatchPlan.Game streaming=new MatchPlan.Game("streaming","TEST","Disney+",now+6*3600000L);
            restored.addStation(streaming,"Campo",streaming.start,"Disney Plus");
            restored.games.put(streaming.key,streaming);
            MatchPlan.Game multi=new MatchPlan.Game("multi","TEST","Flere kanaler",now+7*3600000L);
            restored.addStation(multi,"Campo",multi.start,"TV3 Plus");
            restored.addStation(multi,"Campo",multi.start,"Disney+");
            restored.games.put(multi.key,multi);
            runOnMainSync(()->dlg.populate(restored,saved,Collections.singleton(restored.club("Liverpool"))));
            Thread.sleep(650);
            Pitch pitch=(Pitch)field(dlg,"pitch");
            require(pitch.isShown()&&pitch.getContentDescription().toString().startsWith("Liverpool"),"Liverpool pitch");
            android.widget.TextView button=(android.widget.TextView)field(dlg,"watch");
            require(button.getText().toString().contains("Åbn TV3 MAX"),"label");
            runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP,KeyEvent.KEYCODE_DPAD_CENTER)));
            require(launches.isEmpty(),"no auto switch");
            runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_RIGHT)));
            require(pitch.getContentDescription().toString().startsWith("Tottenham"),"team toggle");
            runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_DOWN)));
            require(!pitch.isShown(),"no stale pitch for unconfirmed match");
            require(button.getText().toString().contains("Ingen genvej"),"no stale channel");
            runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_DOWN)));
            require(button.getText().toString().contains("Åbn Disney+"),"stream label");
            ok(dlg,80);
            require(launches.size()==1&&launches.get(0).toString().contains("com.disney.disneyplus"),"Disney+ app");
            runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_DOWN)));
            ok(dlg,80);Thread.sleep(450);
            android.app.AlertDialog chooser=(android.app.AlertDialog)field(dlg,"chooser");
            require(launches.size()==1&&chooser.isShowing()&&chooser.getListView().getCount()==2,"choice before tune");
            runOnMainSync(()->chooser.getListView().performItemClick(chooser.getListView().getChildAt(0),0,0));
            Thread.sleep(450);
            require(launches.size()==2&&launches.get(1).getDataString().endsWith("/channel/105"),"TV3+ from choices");
            for(int i=0;i<2;i++)runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_UP)));
            runOnMainSync(()->dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_UP)));
            require(pitch.isShown(),"reopen cached");
            ok(dlg,80);
            require(launches.size()==3&&launches.get(2).getDataString().endsWith("/channel/111"),"TV3 MAX tune");
            ok(dlg,850);
            require(launches.size()==3,"long OK does not launch");
            out.putString("channels","PASS cached TV3 MAX, new listing override, conflicting slot, missing channel, Disney+, chooser TV3+, long OK. All launches intercepted.");
            removeMonitor(intercept);
            runOnMainSync(()->{
                dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_BACK));
                dlg.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP,KeyEvent.KEYCODE_BACK));
            });
            Thread.sleep(250);
            require(!dlg.isShowing(),"back");
            require("true".equals(js(d,"!!document.querySelector('#seTv[open] #lineupsOpen.chosen')")),"return to Se TV");
            out.putString("pitch","PASS Liverpool, Tottenham, no stale pitch, reopen, Back");
            c.deleteSharedPreferences(temp);
            finish(0,out);
        }catch(Throwable failure){
            c.deleteSharedPreferences(temp);
            out.putString("error",failure.toString()+" "+Arrays.toString(failure.getStackTrace()).substring(0,Math.min(450,Arrays.toString(failure.getStackTrace()).length())));
            finish(1,out);
        }
    }
}
