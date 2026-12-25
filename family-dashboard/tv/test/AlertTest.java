package org.noderednodes.familydashboard;
import android.app.Instrumentation;
import android.content.Context;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.*;
import org.json.*;

public final class AlertTest extends Instrumentation {
    @Override public void onCreate(Bundle args){start();}
    static void require(boolean ok,String assertion){if(!ok)throw new AssertionError(assertion);}
    @Override public void onStart(){
        Bundle out=new Bundle();
        Context c=getTargetContext();
        try{
            MatchPlan plan=new MatchPlan(c);
            long now=System.currentTimeMillis(),kick=now+MatchPlan.LEAD;
            JSONArray rows=new JSONArray();
            for(String[] pair:new String[][]{{"Spain","Denmark","Disney+"},{"FCK","Liverpool","3 MAX"},
                     {"Celta Vigo","Deportivo La Coruna","Disney+"},{"Barcelona","Espanyol","Viaplay"}}){
                rows.put(new JSONArray(Arrays.asList(Long.toString(kick),pair[0],pair[1],"",pair[2])));
            }
            plan.add("TVbolden",rows);plan.add("Campo",rows);
            List<String> stars=Arrays.asList("F.C. København","Deportivo La Coruña","Liverpool","Barcelona","Spanien","Danmark");
            List<MatchPlan.Game> matches=plan.upcoming(stars,now);
            require(matches.size()==4,"duplicates and aliases");
            MatchPlan.Game first=matches.get(0);
            require(first.homeStar&&first.awayStar&&first.channel().equals("TV3 MAX")&&
                    first.actions.get(first.channel()).equals("ch11"),"priority, channel");
            require(matches.get(1).actions.containsValue("disney")&&matches.get(2).channel().isEmpty(),"Disney and no shortcut");
            require(!first.due(now-1)&&first.due(now)&&first.due(kick-1)&&!first.due(kick),"15 minute boundary");
            require(matches.get(3).homeStar&&matches.get(3).awayStar,"Spain and Denmark");
            out.putString("schedule","PASS priority, aliases, duplicates, broadcast actions, 15 minute window");
            MatchPlan.Game past=new MatchPlan.Game("past","Liverpool","Tottenham",Instant.parse("2026-12-19T17:30:00Z").toEpochMilli());
            past.homeStar=true;
            Lineups client=new Lineups();
            List<Lineups.XI> xi=client.lookup(plan,past);
            require(xi.size()==1&&xi.get(0).team.equals("Liverpool"),"Liverpool starters");
            Lineups.XI side=xi.get(0);
            StringBuilder positions=new StringBuilder();
            for(List<Lineups.Player> row:side.rows){
                if(positions.length()>0)positions.append("/");
                for(Lineups.Player p:row)positions.append(p.shirt).append(" ");
            }
            require(positions.toString().trim().equals("1 /6 5 33 8 /42 10 /18 7 29 /9"),"Liverpool positions "+positions);
            require(new Lineups.XI("Test","",0,side.players).rows.isEmpty(),"missing formation");
            require(Lineups.starters(new JSONObject("{\"rosters\":[]}"),"364","Liverpool")==null,"unpublished lineup");
            MatchPlan.Game wrong=new MatchPlan.Game("wrong","Liverpool","Barcelona",past.start);
            wrong.homeStar=true;
            require(client.lookup(plan,wrong).isEmpty(),"wrong opponent");
            out.putString("lineups","PASS Liverpool 2026-12-19, 11 confirmed starters; rejected wrong fixture");
            AtomicBoolean closed=new AtomicBoolean(),switched=new AtomicBoolean();
            MatchCard card=new MatchCard(c);
            MatchPlan.Game test=new MatchPlan.Game("test","TEST · Liverpool","Tottenham",System.currentTimeMillis()+MatchPlan.LEAD);
            test.actions.put("TV3 MAX","ch11");test.labels.add("TV3 MAX");
            test.votes.put("TV3 MAX",Collections.singleton("test"));
            try{
                runOnMainSync(()->card.display(test,xi,()->closed.set(true),()->switched.set(true)));
                Thread.sleep(1300);
                java.lang.reflect.Field field=MatchCard.class.getDeclaredField("overlay");
                field.setAccessible(true);
                View root=(View)field.get(card);
                require(root.hasWindowFocus()&&root.findFocus()!=null,"reminder focus");
                require(!switched.get()&&!closed.get(),"no automatic switch");

                if(root.hasWindowFocus()){
                    sendKeyDownUpSync(KeyEvent.KEYCODE_DPAD_RIGHT);
                    Thread.sleep(250);
                    require(root.hasWindowFocus(),"overlay lost focus");
                    sendKeyDownUpSync(KeyEvent.KEYCODE_DPAD_CENTER);
                }
                Thread.sleep(350);
                require(closed.get()&&switched.get(),"explicit switch");
                out.putString("overlay","PASS TEST overlay and remote-selected switch callback");
            }finally{runOnMainSync(card::remove);}
            finish(0,out);
        }catch(Throwable failure){
            out.putString("error",failure.toString()+" "+Arrays.toString(failure.getStackTrace()).substring(0,Math.min(450,Arrays.toString(failure.getStackTrace()).length())));
            finish(1,out);
        }
    }
}
