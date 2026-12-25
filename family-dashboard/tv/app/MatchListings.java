package org.noderednodes.familydashboard;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;

/** Extract data only. No links, images or markup from either site are loaded by WebView. */
final class MatchListings {
    static final ZoneId CPH = ZoneId.of("Europe/Copenhagen");
    static final String CAMPO = "https://campo.dk/fodbold-i-tv/";
    static final String BOLDEN = "https://www.tvbolden.dk/sport/fodbold/";
    private static final Pattern CAMPO_DATE = Pattern.compile("-(\\d{4}-\\d\\d-\\d\\d)/?\"");
    private static final Pattern TIME = Pattern.compile("class=\"(?:time|match-time)\">\\s*(\\d\\d?:\\d\\d)");
    private static final Pattern CLUB = Pattern.compile("<span>([^<>]{1,110})</span>");
    private static final Pattern TEAMS = Pattern.compile("class=\"teams\">([^<>]{1,210})</div>");
    private static final Pattern LEAGUE = Pattern.compile("class=\"tournament\">([^<>]{1,100})</div>");
    private static final Pattern TITLE = Pattern.compile("\\btitle=\"([^\"<>]{1,64})\"");
    private static final Pattern ALT = Pattern.compile("\\balt=\"([^\"<>]{1,64})\"");
    private static final Pattern BOLDEN_TAG = Pattern.compile("<div class=\"match-(?:date\">([^<]{1,28})</div>|card\">)");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("MMM d, uuuu",Locale.ENGLISH);
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("H:mm",Locale.ROOT);

    static String download(boolean campo) throws IOException {
        return request(campo?CAMPO:BOLDEN,"text/html");
    }
    static String request(String address,String type) throws IOException {
        HttpsURLConnection c=(HttpsURLConnection)new URL(address).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("User-Agent","FamilieTV/1.0 (personal football guide)");
        c.setRequestProperty("Accept",type);
        c.setConnectTimeout(6000);
        c.setReadTimeout(8000);
        try {
            if(c.getResponseCode()!=200)throw new IOException("Listings unavailable");
            try(InputStream input=c.getInputStream(); ByteArrayOutputStream buf=new ByteArrayOutputStream()){
                byte[] chunk=new byte[16384];
                for(int n;(n=input.read(chunk))!=-1;){
                    if(buf.size()+n>8000000)throw new IOException("Listings too large");
                    buf.write(chunk,0,n);
                }
                return buf.toString(StandardCharsets.UTF_8.name());
            }
        }finally{c.disconnect();}
    }
    private static String find(Pattern pattern,String card) {
        Matcher m=pattern.matcher(card);
        return m.find()?m.group(1).trim():"";
    }
    // Output: kickoff instant, home, away, competition, broadcaster names.
    private static void add(List<List<String>> rows, LocalDate day,String card,boolean campo){
        String time=find(TIME,card);
        if(time.isEmpty())return;
        String home,away;
        if(campo){
            Matcher names=CLUB.matcher(card);
            if(!names.find())return;
            home=names.group(1);
            if(!names.find())return;
            away=names.group(1);
        }else{
            String[] teams=find(TEAMS,card).split("(?i)\\s+(?:vs\\.?|–|-|&#8211;|&ndash;)\\s+",2);
            if(teams.length!=2)return;
            home=teams[0];away=teams[1];
        }
        int start=card.indexOf(campo?"class=\"channels\"":"class=\"broadcasters\"");
        if(start<0)return;
        long ms=day.atTime(LocalTime.parse(time,CLOCK)).atZone(CPH).toInstant().toEpochMilli();
        List<String> row=new ArrayList<>(Arrays.asList(Long.toString(ms),home.trim(),away.trim(),find(LEAGUE,card)));
        Matcher channels=(campo?TITLE:ALT).matcher(card.substring(start));
        while(channels.find() && row.size()<12){
            String name=channels.group(1).trim();
            if(!name.isEmpty()&&!name.toLowerCase(Locale.ROOT).matches(".*(stake|casino|bet365|unibet|bookmaker).*"))row.add(name);
        }
        if(row.size()>4)rows.add(row);
    }
    static List<List<String>> parse(String html, boolean campo,LocalDate today) {
        LocalDate first=today.minusDays(1),last=today.plusDays(13);
        List<List<String>> rows=new ArrayList<>();
        if(campo){
            String marker="<a class=\"match\"";
            for(int i=html.indexOf(marker);i>=0 && rows.size()<600;i=html.indexOf(marker,i+marker.length())){
                int end=html.indexOf("</a>",i);
                if(end<0||end-i>14000)continue;
                String card=html.substring(i,end);
                try {
                    LocalDate day=LocalDate.parse(find(CAMPO_DATE,card));
                    if(!day.isBefore(first)&&!day.isAfter(last))add(rows,day,card,true);
                }catch(DateTimeException malformed){ /* Skip a single invalid card. */ }
            }
        }else{
            Matcher tags=BOLDEN_TAG.matcher(html);
            LocalDate day=null;
            while(tags.find() && rows.size()<600){
                if(tags.group(1)!=null){
                    try{day=LocalDate.parse(tags.group(1).trim(),DATE);}
                    catch(DateTimeException malformed){day=null;}
                    continue;
                }
                if(day==null||day.isBefore(first)||day.isAfter(last))continue;
                int start=tags.end(),end;
                // Only card or date boundaries stop a match, never a nested match-time.
                int card=html.indexOf("<div class=\"match-card\">",start);
                int date=html.indexOf("<div class=\"match-date\">",start);
                end=Math.min(card<0?html.length():card,date<0?html.length():date);
                end=Math.min(end,start+12000);
                try{add(rows,day,html.substring(start,end),false);}
                catch(DateTimeException malformed){ /* Skip a single invalid card. */ }
            }
        }
        return rows;
    }
}
