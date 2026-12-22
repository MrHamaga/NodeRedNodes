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
        for(int d=0;d<7;d++) if(homes[d]!=null)
            days[d]=new DinnerRound(from.plusDays(d).toString(),0,names,homes[d],0);
        return new WeeklyRound(from,names,days,activities);
    }

    private static WeeklyRound sports(boolean mondayAnswered) {
        LocalDate from=LocalDate.of(2026,12,28);
        String[] names={"A","B","C","D"};
        DinnerRound[] days=new DinnerRound[7];
        String[][] activities=new String[7][4];
        activities[0][0]=activities[3][0]="Fodbold";
        activities[0][2]="Volley";
        activities[1][2]="Fodbold";
        activities[5][0]="Tennis"; // Family meal out
        for(int d=0;d<7;d++) if(d!=5)
            days[d]=new DinnerRound(from.plusDays(d).toString(),0,names,
                d==0 && mondayAnswered ? "1121" : "0101",-1);
        return new WeeklyRound(from,names,days,activities);
    }

    private static void appointments() {
        WeeklyRound w=sports(false);
        assert !w.group() && w.speech().contains("Fodbold på mandag");
        assert w.appointmentClip().equals("appointment0-0");
        assert w.answer("nej") && w.changes()==1;
        assert w.value(0,0)=='2' && w.details().contains("torsdag") && !w.group();
        w.skip();
        assert w.group() && w.details().equals("tirsdag, onsdag, fredag, søndag");
        assert w.answer("ja") && w.changes()==5 && w.value(3,0)=='0' && w.value(0,0)=='2';
        assert w.person()==2 && w.speech().contains("Volley på mandag");
        assert w.appointmentClip().equals("appointment2-0");
        assert w.answer("ja") && w.speech().contains("Fodbold på tirsdag");
        assert w.answer("nej") && w.group();
        assert w.details().equals("onsdag, torsdag, fredag, søndag");
        assert w.answer("ja") && w.reviewing() && w.value(1,2)=='2';
        assert w.value(3,0)=='0' && w.value(5,0)=='-';
        w.edit(3,0);
        assert w.details().contains("Fodbold") && w.answer("ja") && w.reviewing();
        WeeklyRound fresh=sports(true);
        assert fresh.resumeFrom(sports(false)) && fresh.details().contains("torsdag");
        fresh.skip();
        assert fresh.group() && fresh.answer("nej") && fresh.details().contains("tirsdag");
        while(fresh.person()==0) fresh.skip();
        assert fresh.person()==2 && fresh.details().contains("tirsdag");
        assert fresh.value(0,2)=='2' && fresh.changes()==0;
    }

    public static void main(String[] args) {
        appointments();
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
        assert w.clips().equals(List.of("ask0-0"));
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
        System.out.println("PASS separate recurring appointments, weekly grouping, individual replies, skip, review, undo and concurrent changes");
    }
}
