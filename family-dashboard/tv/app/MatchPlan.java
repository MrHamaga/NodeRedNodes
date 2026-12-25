package org.noderednodes.familydashboard;

import android.content.Context;
import android.text.Html;
import java.io.*;
import java.text.Normalizer;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.json.*;

final class MatchPlan {
    static final long MINUTE=60000L, LEAD=15*MINUTE;
    private static final DateTimeFormatter CLOCK=DateTimeFormatter.ofPattern("HH:mm",Locale.ROOT)
            .withZone(MatchListings.CPH);
    private final Map<String,String> aliases=new HashMap<>();
    private final Map<String,JSONArray> stations=new HashMap<>();
    final LineupStore lineups;
    final Map<String,Game> games=new LinkedHashMap<>();

    MatchPlan(Context context) throws Exception {
        lineups=new LineupStore(context);
        try(InputStream input=context.getAssets().open("football.json");
            Scanner scanner=new Scanner(input,"UTF-8").useDelimiter("\\A")){
            JSONObject config=new JSONObject(scanner.next()),names=config.getJSONObject("aliases");
            for(Iterator<String> it=names.keys();it.hasNext();){
                String key=it.next();aliases.put(key,names.getString(key));
            }
            JSONArray list=config.getJSONArray("stations");
            for(int i=0;i<list.length();i++){
                JSONArray item=list.getJSONArray(i);
                stations.put(item.getString(0),item.getJSONArray(1));
            }
        }
    }
    String club(String team){
        String key=Normalizer.normalize(team,Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]","")
                .toLowerCase(Locale.ROOT).replaceAll("\\bunited\\b","utd").replaceAll("[\\s.&-]+","");
        return aliases.getOrDefault(key,key);
    }
    static String clock(long ms){return CLOCK.format(Instant.ofEpochMilli(ms));}
    static String day(long ms){return Instant.ofEpochMilli(ms).atZone(MatchListings.CPH).toLocalDate().toString();}
    private static String clean(String value){
        return value.contains("&")?Html.fromHtml(value,Html.FROM_HTML_MODE_COMPACT).toString().trim():value.trim();
    }
    static final class Game {
        final String key,home,away;
        final long start;
        final Map<String,String> actions=new LinkedHashMap<>();
        final Map<String,Set<String>> votes=new HashMap<>();
        final Set<String> sources=new HashSet<>();
        final Set<String> labels=new LinkedHashSet<>();
        boolean homeStar,awayStar,uncertain,cached;
        Game(String id,String h,String a,long time){key=id;home=h;away=a;start=time;}
        String title(){return home+" – "+away;}
        String token(){return "shown."+key+"."+start;}
        boolean due(long now){return now>=start-LEAD&&now<start;}
        String channel(){
            for(String name:actions.keySet())if(votes.get(name).size()>1)return name;
            return actions.isEmpty()?"":actions.keySet().iterator().next();
        }
    }
    void add(String source,JSONArray rows) throws JSONException {
        for(int i=0;i<rows.length();i++){
            JSONArray row=rows.getJSONArray(i);
            long start=row.getLong(0);
            String home=clean(row.getString(1)),away=clean(row.getString(2));
            String key=day(start)+"|"+club(home)+"|"+club(away);
            Game g=games.computeIfAbsent(key,k->new Game(k,home,away,start));
            g.sources.add(source);
            if(g.start!=start)g.uncertain=true;
            for(int j=4;j<row.length();j++){
                String name=clean(row.getString(j));
                addStation(g,source,start,name);
            }
        }
    }
    void addStation(Game g,String source,long start,String name) throws JSONException {
        JSONArray pair=stations.get(name.toLowerCase(Locale.ROOT).replaceAll("[\\s.]",""));
        String label=pair==null?name:pair.getString(0);
        g.labels.add(label);
        if(pair!=null&&pair.length()>1&&start==g.start){
            g.actions.put(label,pair.getString(1));
            g.votes.computeIfAbsent(label,k->new HashSet<>()).add(source);
        }
    }
    // A linear station cannot be assigned to two different fixtures at once.
    // Prefer the better supported listing, never a saved one over a current one.
    void resolveChannels(){
        Map<String,List<Game>> slots=new HashMap<>();
        for(Game g:games.values())for(String label:g.actions.keySet()){
            if(g.actions.get(label).startsWith("ch"))
                slots.computeIfAbsent(g.start+"|"+label,k->new ArrayList<>()).add(g);
        }
        for(Game g:games.values()){
            g.actions.keySet().removeIf(label->{
                List<Game> same=slots.get(g.start+"|"+label);
                if(same==null||same.size()<2)return false;
                int support=g.cached?0:g.votes.get(label).size();
                for(Game other:same){
                    if(other!=g&&(other.cached?0:other.votes.get(label).size())>=support)return true;
                }
                return false;
            });
            for(String label:g.actions.keySet())
                if(g.votes.get(label).size()<g.sources.size())g.uncertain=true;
        }
    }
    List<Game> upcoming(Collection<String> favourites,long now){
        Set<String> selected=new HashSet<>();
        for(String name:favourites)selected.add(club(name));
        resolveChannels();
        List<Game> result=new ArrayList<>();
        for(Game g:games.values()){
            if(g.start<=now)continue;
            g.homeStar=selected.contains(club(g.home));g.awayStar=selected.contains(club(g.away));
            if(!g.homeStar&&!g.awayStar)continue;
            result.add(g);
        }
        List<String> order=new ArrayList<>();
        for(String name:favourites)order.add(club(name));
        result.sort(Comparator.comparingLong((Game g)->g.start).thenComparingInt(g->
            Math.min(g.homeStar?order.indexOf(club(g.home)):Integer.MAX_VALUE,
                     g.awayStar?order.indexOf(club(g.away)):Integer.MAX_VALUE)));
        return result;
    }
}
