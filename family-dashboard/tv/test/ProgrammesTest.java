package org.noderednodes.familydashboard;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import org.json.*;

public final class ProgrammesTest {
    public static void main(String[] args) throws Exception {
        long now=Instant.parse("2026-12-25T18:45:00Z").toEpochMilli();
        String html="<script>window.data={\"tvGuideData\":{\"channels\":["+
            "{\"id\":\"30001\",\"programs\":["+
            "{\"title\":\"A\",\"eventStart\":\"2026-12-25T19:00:00+01:00\",\"eventEnd\":\"2026-12-25T19:45:00+01:00\"},"+
            "{\"title\":\"B\",\"eventStart\":\"2026-12-25T18:45:00+00:00\",\"eventEnd\":\"2026-12-25T19:30:00+00:00\"},"+
            "{\"title\":\"C\",\"eventStart\":\"invalid\"}]}]}};</script>";
        JSONArray dr1=Programmes.parse(html,now).getJSONArray("ch6");
        assert dr1.length()==1 && dr1.getJSONArray(0).getLong(0)==now;
        assert dr1.getJSONArray(0).getString(2).equals("B");
        assert Programmes.parse(html.replace("30001","other"),now).length()==0;
        System.out.println("PASS channel mapping, time zones, expired and invalid programmes");
        if(args.length>0){
            String page=MatchListings.request(Programmes.URL,"text/html");
            long time=System.currentTimeMillis();
            JSONObject schedule=Programmes.parse(page,time);
            int current=0;
            for(int i=1;i<=11;i++){
                JSONArray shows=schedule.optJSONArray("ch"+i);
                if(shows==null)continue;
                for(int j=0;j<shows.length();j++){
                    JSONArray slot=shows.getJSONArray(j);
                    if(slot.getLong(0)<=time && time<slot.getLong(1)){current++;break;}
                }
            }
            System.out.println("Current listings for "+current+" of 11 channels");
            assert current>0;
            Files.writeString(Path.of("out/programmes.json"),schedule.toString());
        }
    }
}
