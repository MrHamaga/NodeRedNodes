package org.noderednodes.familydashboard;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

// Only unknown cells participate. Skipping and saving are deliberately separate.
final class WeeklyRound {
    static final String[] DAYS={"mandag","tirsdag","onsdag","torsdag","fredag","lørdag","søndag"};
    final LocalDate from;
    final String[] names;
    final DinnerRound[] days;
    final String[][] activities;
    private final boolean[][] todo=new boolean[7][4];
    private final char[][] draft=new char[7][4];
    private int person, day;
    private boolean individual, editing;

    // A null day means the family eats out together.
    WeeklyRound(LocalDate from, String[] names, DinnerRound[] days, String[][] activities) {
        if (from.getDayOfWeek().getValue()!=1 || days.length!=7 || names.length!=4)
            throw new IllegalArgumentException();
        this.from=from;
        this.names=names;
        this.days=days;
        this.activities=activities;
        for (int d=0;d<7;d++) for (int i=0;i<4;i++) {
            todo[d][i]=canAsk(d,i);
            draft[d][i]=days[d]==null ? '-' : days[d].before.charAt(i);
        }
        seek();
    }

    boolean canAsk(int d,int i) { return days[d]!=null && days[d].canAsk(i); }
    boolean changed(int d,int i) { return canAsk(d,i) && draft[d][i]!='0'; }
    char value(int d,int i) { return draft[d][i]; }
    int person() { return person; }
    boolean reviewing() { return person==4; }
    boolean group() { return !reviewing() && day<0; }
    int count(int i) {
        int n=0;
        for(int d=0;d<7;d++) if (draft[d][i]=='0') n++;
        return n;
    }
    int changes() {
        int n=0;
        for(int d=0;d<7;d++) for(int i=0;i<4;i++) if(changed(d,i)) n++;
        return n;
    }
    boolean cookAway() {
        for(int d=0;d<7;d++) if (days[d]!=null && days[d].cook>=0 && draft[d][days[d].cook]=='2') return true;
        return false;
    }

    private void seek() {
        while (!reviewing()) {
            // Ask about each appointment first. A group answer must never cover it.
            int n=0;
            for(int d=0;d<7;d++) if(todo[d][person]) {
                if(!activity(d).isEmpty()) {
                    day=d;
                    return;
                }
                if(n++==0) day=d;
            }
            if(n>0) {
                if(n>1 && !individual) day=-1;
                return;
            }
            person++;
            individual=false;
        }
    }

    boolean resumeFrom(WeeklyRound prior) {
        if(!from.equals(prior.from) || !Arrays.equals(names,prior.names)) return false;
        for(int d=0;d<7;d++) for(int i=0;i<4;i++) {
            todo[d][i] &= prior.todo[d][i];
            if(!prior.changed(d,i)) continue;
            if(!canAsk(d,i) && draft[d][i]!=prior.draft[d][i]) return false;
            draft[d][i]=prior.draft[d][i];
        }
        person=prior.person;
        day=prior.day;
        editing=prior.editing;
        individual=prior.individual;
        if(!editing) seek();
        else if(!canAsk(day,person)) person=4;
        return true;
    }

    void edit(int d,int i) {
        if(!canAsk(d,i)) throw new IllegalArgumentException();
        editing=true;
        person=i;
        day=d;
    }
    void undo(int d,int i) {
        if(canAsk(d,i)) draft[d][i]='0';
    }
    private String activity(int d) {
        String label=activities[d][person];
        return label==null ? "" : label.trim();
    }
    String appointment() { return reviewing() || group() ? "" : activity(day); }
    String appointmentClip() { return "appointment"+person+"-"+day; }
    private boolean selected(int d) {
        return group() ? todo[d][person] && activity(d).isEmpty() : day==d;
    }
    void skip() {
        if(reviewing()) return;
        for(int d=0;d<7;d++) if(selected(d)) todo[d][person]=false;
        if(editing) person=4;
        else seek();
    }
    boolean answer(String text) {
        if(reviewing()) return false;
        DanishAnswers.Match choice=DanishAnswers.word(text);
        if(choice==DanishAnswers.Match.UNKNOWN) return false;
        if(group() && choice==DanishAnswers.Match.NO) {
            individual=true;
            seek();
        } else {
            for(int d=0;d<7;d++) if(selected(d))
                draft[d][person]=choice==DanishAnswers.Match.YES ? '1' : '2';
            skip();
        }
        return true;
    }
    String label(int d,int i) {
        switch(draft[d][i]) {
            case '1': return "Ja";
            case '2': return "Nej";
            case '-': return "Ude";
            default: return "–";
        }
    }
    String details() {
        if(!group()) {
            String activity=appointment();
            return DAYS[day]+"  ·  "+from.plusDays(day)+(activity.isEmpty() ? "" : "  ·  Fast aftale  ·  "+activity);
        }
        List<String> list=new ArrayList<>();
        for(int d=0;d<7;d++) if(selected(d)) list.add(DAYS[d]);
        return String.join(", ",list);
    }
    String question() {
        return names[person]+(group() ? ", spiser du hjemme alle de viste dage?"
            : ", spiser du hjemme på "+DAYS[day]+"?");
    }
    String speech() {
        if(!appointment().isEmpty())
            return names[person]+", du har "+appointment()+" på "+DAYS[day]+". Spiser du hjemme den dag?";
        return group() ? names[person]+", vi mangler svar for "+details()+". Spiser du hjemme alle de dage?" : question();
    }
    List<String> clips() {
        List<String> clips=new ArrayList<>();
        if(group()) {
            clips.add("group"+person);
            for(int d=0;d<7;d++) if(selected(d)) clips.add("day"+d);
            clips.add("all");
        } else clips.add("ask"+person+"-"+day);
        return clips;
    }
}
