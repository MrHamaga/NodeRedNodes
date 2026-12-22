package org.noderednodes.familydashboard;

import java.time.LocalDate;
import java.util.List;

public final class WeeklyRoundTest {
    private static WeeklyRound create(String monday,String tuesday) {
        LocalDate from=LocalDate.of(2026,12,28);
        String[] names={"A","B","C","D"};
        DinnerRound[] days=new DinnerRound[7];
        String[] homes={monday,tuesday,"1211",null,"0211","1211","1011"};
        String[][] activities=new String[7][4];
        activities[0][0]="Håndbold";
        for(int d=0;d<7;d++) if(homes[d]!=null)
            days[d]=new DinnerRound(from.plusDays(d).toString(),0,names,homes[d],0);
        return new WeeklyRound(from,names,days,activities);
    }

    public static void main(String[] args) {
        WeeklyRound w=create("0111","0211");
        assert w.group() && w.count(0)==3;
        assert w.details().equals("mandag, tirsdag, fredag");
        assert w.clips().equals(List.of("group0","day0","day1","day4","all"));
        assert !w.answer("måske") && w.changes()==0;
        assert w.answer("Ja") && w.changes()==3 && w.person()==1;
        assert w.value(1,1)=='2' && !w.canAsk(3,0);
        assert !w.group() && w.question().contains("søndag");
        assert w.answer("Nej") && w.reviewing() && w.value(6,1)=='2';
        w.edit(1,0);
        assert w.answer("nej") && w.reviewing() && w.cookAway();
        w.undo(1,0);
        assert w.value(1,0)=='0' && w.changes()==3;
        try { w.edit(0,1); throw new AssertionError(); } catch(IllegalArgumentException expected) {}
        w=create("0111","0211");
        assert w.answer("nej") && w.changes()==0 && !w.group();
        assert w.details().contains("Håndbold") && w.clips().equals(List.of("ask0-0"));
        w.skip();
        assert w.question().contains("tirsdag") && w.answer("nej");
        WeeklyRound fresh=create("1111","0211");
        assert fresh.resumeFrom(w) && fresh.question().contains("fredag");
        assert fresh.value(1,0)=='2' && fresh.value(0,0)=='1';
        assert !create("1111","1211").resumeFrom(fresh);
        assert create("1111","2211").resumeFrom(fresh);
        w=create("0111","0211");
        w.skip();
        assert w.person()==1 && w.count(0)==3;
        w.skip();
        assert w.reviewing() && w.changes()==0;
        w=create("0111","0211");
        fresh=create("1111","2211");
        assert fresh.resumeFrom(w) && !fresh.group() && fresh.question().contains("fredag");
        fresh.edit(4,0);
        fresh.skip();
        assert fresh.reviewing() && fresh.changes()==0;
        System.out.println("PASS weekly grouping, individual replies, skip, review, undo and concurrent changes");
    }
}
