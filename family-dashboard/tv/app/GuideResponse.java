package org.noderednodes.familydashboard;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;

// WebView calls this on its background request threads.
final class GuideResponse {
    private static final Object CAMPO=new Object(), BOLDEN=new Object();
    private static final long HOUR=3600000L;
    static WebResourceResponse read(Context context,boolean campo){
        return json(data(context,campo));
    }
    static WebResourceResponse json(String body){
        return new WebResourceResponse("application/json","utf-8",200,"OK",
                Collections.singletonMap("Cache-Control","no-store"),
                new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }
    static String data(Context context,boolean campo){
        String key=campo?"campo":"tvbolden";
        SharedPreferences store=context.getSharedPreferences("tv-guide",Context.MODE_PRIVATE);
        synchronized(campo?CAMPO:BOLDEN){
            long now=System.currentTimeMillis();
            long saved=store.getLong(key+"Time",0);
            long last=store.getLong(key+"Attempt",0);
            String data=store.getString(key,"[]");
            if((now-saved>=HOUR || now<saved) && (now-last>=60000 || now<last)){
                store.edit().putLong(key+"Attempt",now).apply();
                try {
                    List<List<String>> rows=MatchListings.parse(MatchListings.download(campo),campo,
                        LocalDate.now(MatchListings.CPH));
                    if(!rows.isEmpty()){
                        JSONArray array=new JSONArray();
                        for(List<String> row:rows)array.put(new JSONArray(row));
                        data=array.toString();
                        saved=now;
                        store.edit().putLong(key+"Time",saved).putString(key,data).apply();
                    }
                }catch(IOException | RuntimeException offline){ /* Keep the last good schedule. */ }
            }
            if(now-saved>48*HOUR || saved>now){saved=0;data="[]";}
            String body="{\"saved\":"+saved+",\"rows\":"+data+"}";
            return body;
        }
    }
}
