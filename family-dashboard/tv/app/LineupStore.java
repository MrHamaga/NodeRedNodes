package org.noderednodes.familydashboard;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.*;
import org.json.*;

// Keep confirmed starters and their broadcaster labels, separate from the "already reminded" flags.
// A game may drop off both listings after kickoff.
final class LineupStore {
    static final long WINDOW=135*MatchPlan.MINUTE;
    private final SharedPreferences store;

    LineupStore(Context context){
        store=context.getSharedPreferences("confirmed-lineups",Context.MODE_PRIVATE);
    }
    private static String key(MatchPlan.Game game){return game.start+"|"+game.key;}

    void save(MatchPlan.Game game,List<Lineups.XI> teams){
        if(teams.isEmpty()||game.start<=System.currentTimeMillis()-WINDOW)return;
        try{
            JSONObject record=new JSONObject().put("home",game.home).put("away",game.away).put("start",game.start);
            // Store display names only. Resolve shortcuts again from the local catalog.
            record.put("channels",new JSONArray(game.actions.keySet())).put("uncertain",game.uncertain);
            for(Lineups.XI team:teams){
                JSONArray players=new JSONArray();
                for(Lineups.Player p:team.players)
                    players.put(new JSONArray().put(p.name).put(p.shirt).put(p.role));
                record.put(team.team.equals(game.home)?"h":"a",new JSONObject()
                    .put("shape",team.formation).put("color",team.color).put("players",players));
            }
            SharedPreferences.Editor edit=store.edit();
            long cutoff=System.currentTimeMillis()-WINDOW;
            for(String old:store.getAll().keySet()){
                int separator=old.indexOf('|');
                if(separator>0&&Long.parseLong(old.substring(0,separator))<=cutoff)edit.remove(old);
            }
            edit.putString(key(game),record.toString()).apply();
        }catch(JSONException|NumberFormatException invalid){ /* The current view can still show the lineup. */ }
    }
    // Merge saved games only when the guide has no replacement kickoff.
    Map<String,List<Lineups.XI>> restore(MatchPlan plan,long now){
        Map<String,List<Lineups.XI>> confirmed=new HashMap<>();
        SharedPreferences.Editor expired=store.edit();
        for(Map.Entry<String,?> entry:store.getAll().entrySet()){
            try{
                JSONObject record=new JSONObject((String)entry.getValue());
                long start=record.getLong("start");
                if(start<=now-WINDOW){expired.remove(entry.getKey());continue;}
                String home=record.getString("home"),away=record.getString("away");
                String id=MatchPlan.day(start)+"|"+plan.club(home)+"|"+plan.club(away);
                MatchPlan.Game game=plan.games.get(id);
                if(game!=null&&game.start!=start)continue;
                if(game==null){
                    game=new MatchPlan.Game(id,home,away,start);
                    game.cached=true;
                    game.uncertain=record.optBoolean("uncertain");
                    JSONArray channels=record.optJSONArray("channels");
                    if(channels!=null)for(int i=0;i<channels.length();i++)
                        plan.addStation(game,"saved",start,channels.getString(i));
                }
                List<Lineups.XI> teams=new ArrayList<>();
                for(String code:new String[]{"h","a"}){
                    JSONObject data=record.optJSONObject(code);
                    if(data==null)continue;
                    JSONArray rows=data.getJSONArray("players");
                    if(rows.length()!=11)continue;
                    List<Lineups.Player> players=new ArrayList<>();
                    for(int i=0;i<rows.length();i++){
                        JSONArray p=rows.getJSONArray(i);
                        players.add(new Lineups.Player(p.getString(0),p.getString(1),p.getString(2)));
                    }
                    teams.add(new Lineups.XI(code.equals("h")?game.home:game.away,
                            data.getString("shape"),data.getInt("color"),players));
                }
                if(!teams.isEmpty()){
                    plan.games.put(id,game);
                    confirmed.put(id,teams);
                }
            }catch(JSONException|ClassCastException invalid){expired.remove(entry.getKey());}
        }
        expired.apply();
        return confirmed;
    }
}
