package org.noderednodes.familydashboard;
import java.time.*;
import java.util.*;
import java.nio.file.*;

public final class MatchListingsTest {
 public static void main(String[] args) throws Exception {
   LocalDate day=LocalDate.of(2026,12,31);
   String card="<a class=\"match\" href=\"https://campo.dk/match/a-b-2027-01-02/\"><div class=\"time\">14:00</div><span>A</span><span>B</span><div class=\"channels\"><img title=\"Disney+\"></div></a>";
   String second="<div class=\"match-date\">Jan 02, 2027</div><div class=\"match-card\"><div class=\"match-info\"><div class=\"match-time\">14:00</div><div class=\"teams\">A vs B</div><div class=\"tournament\">La Liga</div></div><div class=\"broadcasters\"><img alt=\"Disney Plus\"><img alt=\"Stake.dk\"></div>";
   var a=MatchListings.parse(card,true,day);var b=MatchListings.parse(second,false,day);
   assert a.size()==1 && b.size()==1 && b.get(0).size()==5;
   assert a.get(0).get(0).equals(Long.toString(Instant.parse("2027-01-02T13:00:00Z").toEpochMilli()));
   assert a.get(0).subList(0,3).equals(b.get(0).subList(0,3));
   assert MatchListings.parse(card,true,day.plusDays(5)).isEmpty();
   assert MatchListings.parse(second.replace("14:00","TBA"),false,day).isEmpty();
   assert MatchListings.parse(card.replace("01-02","07-02"),true,LocalDate.of(2027,7,1)).get(0).get(0)
     .equals(Long.toString(Instant.parse("2027-07-02T12:00:00Z").toEpochMilli()));
   System.out.println("PASS dates, local time, year rollover, invalid entries and ad filtering");
   if(args.length>0)for(boolean campo:new boolean[]{true,false}){
     String source=campo?"campo":"tvbolden";
     var rows=MatchListings.parse(MatchListings.download(campo),campo,LocalDate.now(MatchListings.CPH));
     System.out.println(source+" "+rows.size()+" matches, "+rows.stream().filter(r->r.toString().contains("Disney")).count()+" Disney+");
     assert !rows.isEmpty();
     List<String> data=new ArrayList<>();
     for(var row:rows)data.add(String.join("\t",row));
     Files.write(Path.of("out",source+".tsv"),data);
   }
 }
}
