package org.noderednodes.familydashboard;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.List;
import org.json.*;

/** Allente's Nu og snart schedule. Only times and titles reach the menu. */
final class Programmes {
    static final String URL="https://www.allente.dk/tv-guide/?d=0";
    // Allente IDs in TV shortcut order (ch1 through ch11), independent of tuner IDs.
    private static final List<String> IDS=Arrays.asList(
        "30051","30027","30011","30056","30032","30001","30003","30002","30021","30014","30050");
    private static final long MINUTE=60000L;

    static JSONObject parse(String html,long now) throws JSONException {
        int marker=html.indexOf("\"tvGuideData\"");
        if(marker<0)throw new JSONException("Missing TV guide");
        int start=html.indexOf(':',marker);
        JSONObject guide=(JSONObject)new JSONTokener(html.substring(start+1)).nextValue();
        JSONArray channels=guide.getJSONArray("channels");
        JSONObject result=new JSONObject();
        for(int i=0;i<channels.length();i++){
            JSONObject channel=channels.optJSONObject(i);
            if(channel==null)continue;
            int index=IDS.indexOf(channel.optString("id"));
            JSONArray events=channel.optJSONArray("programs");
            if(index<0||events==null)continue;
            JSONArray shows=new JSONArray();
            for(int j=0;j<events.length();j++){
                JSONObject event=events.optJSONObject(j);
                if(event==null||event.isNull("title"))continue;
                String title=event.optString("title").trim();
                if(title.isEmpty()||title.length()>300)continue;
                try {
                    long from=OffsetDateTime.parse(event.optString("eventStart")).toInstant().toEpochMilli();
                    long to=OffsetDateTime.parse(event.optString("eventEnd")).toInstant().toEpochMilli();
                    if(from<to && to>now && from<now+24*60*MINUTE)
                        shows.put(new JSONArray().put(from).put(to).put(title));
                } catch(DateTimeParseException | ArithmeticException invalid){ /* Skip a malformed slot. */ }
            }
            if(shows.length()>0)result.put("ch"+(index+1),shows);
        }
        return result;
    }

    static synchronized String data(Context context){
        SharedPreferences store=context.getSharedPreferences("programmes",Context.MODE_PRIVATE);
        long now=System.currentTimeMillis(),last=store.getLong("attempt",0),saved=store.getLong("saved",0);
        String cached=store.getString("schedule","{}");
        if(now<saved||now-saved>6*60*MINUTE)cached="{}";
        if(now>=last && now-last<MINUTE || now>=saved && now-saved<15*MINUTE)return cached;
        store.edit().putLong("attempt",now).apply();
        try {
            JSONObject fresh=parse(MatchListings.request(URL,"text/html"),now);
            if(fresh.length()==0)return cached;
            JSONObject previous=new JSONObject(cached);
            for(int i=1;i<=IDS.size();i++){
                String key="ch"+i;
                if(!fresh.has(key)&&previous.has(key))fresh.put(key,previous.getJSONArray(key));
            }
            cached=fresh.toString();
            store.edit().putLong("saved",now).putString("schedule",cached).apply();
        }catch(IOException | JSONException | RuntimeException offline){ /* Keep usable cached slots. */ }
        return cached;
    }
}
