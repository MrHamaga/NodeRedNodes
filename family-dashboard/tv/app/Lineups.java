package org.noderednodes.familydashboard;

import java.time.Instant;
import java.util.*;
import org.json.*;

// No team, profile or household identifiers go into the request. Match both sides
// and kickoff before using the public event ID to request published starters.
final class Lineups {
    private static final String BASE="https://site.api.espn.com/apis/site/v2/sports/soccer/all/";
    private String date="";
    private JSONArray events;
    private long checked;

    private static JSONObject get(String path) throws Exception {
        return new JSONObject(MatchListings.request(BASE+path,"application/json"));
    }
    private static long time(JSONObject event){
        try{return Instant.parse(event.optString("date").replaceFirst("T(\\d\\d:\\d\\d)Z$","T$1:00Z")).toEpochMilli();}
        catch(Exception missing){return 0;}
    }
    private static boolean same(MatchPlan plan,JSONObject team,String name){
        for(String key:new String[]{"displayName","shortDisplayName","name"}){
            String candidate=team.optString(key,"");
            if(!candidate.isEmpty()&&plan.club(candidate).equals(plan.club(name)))return true;
        }
        return false;
    }
    static String side(MatchPlan plan,JSONObject match,String which,String name) throws JSONException {
        JSONArray sides=match.getJSONArray("competitors");
        for(int i=0;i<sides.length();i++){
            JSONObject row=sides.getJSONObject(i),team=row.getJSONObject("team");
            if(which.equals(row.optString("homeAway"))&&same(plan,team,name))return team.getString("id");
        }
        return "";
    }
    static boolean matches(MatchPlan plan,MatchPlan.Game game,JSONObject match) throws JSONException {
        return game.start==time(match)&&!side(plan,match,"home",game.home).isEmpty()
            &&!side(plan,match,"away",game.away).isEmpty();
    }
    static final class Player {
        final String name,shirt,role;
        Player(String name,String shirt,String role){this.name=name;this.shirt=shirt;this.role=role;}
        int depth(){
            switch(role.replaceFirst("-[LR]$","")){
                case "G":case "GK":return 0;
                case "LB":case "RB":case "CD":case "CB":return 1;
                case "LWB":case "RWB":case "WB":return 2;
                case "DM":case "CDM":return 3;
                case "LM":case "RM":case "CM":case "M":return 4;
                case "AM":case "CAM":return 5;
                case "LW":case "RW":case "LF":case "RF":case "CF":case "F":case "ST":return 6;
                default:return -1;
            }
        }
        int side(){
            if(role.endsWith("-L"))return -1;
            if(role.endsWith("-R"))return 1;
            return role.startsWith("L")?-2:role.startsWith("R")?2:0;
        }
    }
    static final class XI {
        final String team,formation;
        final int color;
        final List<Player> players;
        final List<List<Player>> rows;
        XI(String team,String formation,int color,List<Player> players){
            this.team=team;this.formation=formation;this.color=color;this.players=players;
            rows=arrange();
        }
        // ESPN supplies roles, not coordinates. Split the outfield players by
        // formation from defence to attack, then order each line left to right.
        private List<List<Player>> arrange(){
            if(!formation.matches("[1-5](-[1-5]){2,4}"))return Collections.emptyList();
            List<Player> sorted=new ArrayList<>(players);
            sorted.sort(Comparator.comparingInt(Player::depth));
            if(sorted.get(0).depth()!=0||sorted.get(1).depth()==0)return Collections.emptyList();
            List<List<Player>> result=new ArrayList<>();
            int offset=0;
            for(String part:("1-"+formation).split("-")){
                int end=offset+Integer.parseInt(part);
                if(end>sorted.size())return Collections.emptyList();
                List<Player> row=sorted.subList(offset,end);
                row.sort(Comparator.comparingInt(Player::side));
                result.add(row);
                offset=end;
            }
            return offset==sorted.size()?result:Collections.emptyList();
        }
    }
    static XI starters(JSONObject summary,String teamId,String teamName) throws JSONException {
        if(teamId.isEmpty())return null;
        JSONArray commentary=summary.optJSONArray("commentary");
        boolean published=false;
        if(commentary!=null)for(int i=0;i<commentary.length();i++){
            String line=commentary.getJSONObject(i).optString("text","").toLowerCase(Locale.ROOT);
            if(line.startsWith("lineups are announced")||line.startsWith("line-ups are announced"))published=true;
        }
        if(!published)return null;
        JSONArray teams=summary.optJSONArray("rosters");
        if(teams==null)return null;
        for(int i=0;i<teams.length();i++){
            JSONObject team=teams.getJSONObject(i);
            if(!teamId.equals(team.getJSONObject("team").getString("id")))continue;
            JSONArray players=team.optJSONArray("roster");
            if(players==null)return null;
            Set<String> ids=new HashSet<>();
            List<Player> names=new ArrayList<>();
            for(int k=0;k<players.length();k++){
                JSONObject player=players.getJSONObject(k);
                if(!player.optBoolean("starter",false))continue;
                JSONObject athlete=player.getJSONObject("athlete");
                String name=athlete.optString("shortName",athlete.optString("displayName","")).trim();
                String id=athlete.optString("id","");
                if(name.isEmpty()||id.isEmpty()||!ids.add(id))return null;
                JSONObject position=player.optJSONObject("position");
                String role=position==null?"":position.optString("abbreviation","");
                String shirt=player.optString("jersey","");
                names.add(new Player(name,shirt.matches("[0-9]{1,3}")?shirt:"",role));
            }
            if(names.size()!=11)return null;
            String kit=team.getJSONObject("team").optString("color","");
            int color=kit.matches("[A-Fa-f0-9]{6}")?0xff000000|Integer.parseInt(kit,16):0xff164688;
            return new XI(teamName,team.optString("formation",""),color,names);
        }
        return null;
    }
    List<XI> lookup(MatchPlan plan,MatchPlan.Game game) throws Exception {
        List<XI> favourites=new ArrayList<>();
        for(XI team:both(plan,game)){
            if(team.team.equals(game.home)?game.homeStar:game.awayStar)favourites.add(team);
        }
        return favourites;
    }
    List<XI> both(MatchPlan plan,MatchPlan.Game game) throws Exception {
        String day=MatchPlan.day(game.start).replace("-","");
        if(!date.equals(day)||System.currentTimeMillis()-checked>900000){
            events=get("scoreboard?dates="+day+"&limit=400").getJSONArray("events");
            date=day;checked=System.currentTimeMillis();
        }
        String id="";
        for(int i=0;i<events.length();i++){
            JSONObject event=events.getJSONObject(i);
            if(time(event)!=game.start)continue;
            JSONObject c=event.getJSONArray("competitions").getJSONObject(0);
            if(!matches(plan,game,c))continue;
            if(!id.isEmpty())return Collections.emptyList();
            id=event.getString("id");
        }
        if(!id.matches("[0-9]{1,14}"))return Collections.emptyList();
        JSONObject summary=get("summary?event="+id),header=summary.getJSONObject("header");
        JSONObject c=header.getJSONArray("competitions").getJSONObject(0);
        if(!id.equals(header.optString("id"))||!matches(plan,game,c))return Collections.emptyList();
        List<XI> result=new ArrayList<>();
        for(boolean home:new boolean[]{true,false}){
            String name=home?game.home:game.away;
            XI players=starters(summary,side(plan,c,home?"home":"away",name),name);
            if(players!=null)result.add(players);
        }
        plan.lineups.save(game,result);
        return result;
    }
}
