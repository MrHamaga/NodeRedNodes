package org.noderednodes.familydashboard;

public final class DinnerRoundTest {
    public static void main(String[] args) {
        String[] people = {"Alex", "Sam", "Kim", "Lou"};
        DinnerRound r = new DinnerRound("2026-12-25", 7, people, "0021", 1);
        assert !r.changed() && r.question().equals("Alex, spiser du hjemme i aften?");
        assert !r.answer("Ja nej") && !r.answer("yeah") && r.person() == 0;
        assert r.answer("Ja!") && r.person() == 1;
        assert r.answer("nej") && r.cookAway();
        assert r.reviewing() && !r.answer("JA");
        assert r.home().equals("1221") && r.before.equals("0021");
        r.edit(1);
        assert !r.answer("") && r.person() == 1;
        assert r.answer("Ja.") && r.reviewing() && !r.cookAway();
        r.edit(0);
        r.skip();
        assert r.reviewing() && r.home().equals("1121");
        r.undo(0);
        r.undo(1);
        assert !r.changed();
        for (int n=0;n<81;n++) {
            String home=String.format("%4s",Integer.toString(n,3)).replace(' ','0');
            DinnerRound test=new DinnerRound(r.date,7,people,home,-1);
            int count=0;
            for (int i=0;i<4;i++) {
                if (home.charAt(i)!='0') {
                    assert !test.canAsk(i);
                    continue;
                }
                assert test.person()==i && test.number()==++count;
                test.skip();
            }
            assert test.reviewing() && !test.changed() && test.questions()==count;
        }
        DinnerRound start=new DinnerRound(r.date,1,people,"1000",0);
        assert start.answer("nej");
        DinnerRound updated=new DinnerRound(r.date,2,people,"1010",0);
        assert updated.resumeFrom(start) && updated.person()==3 && updated.home().equals("1210");
        assert !new DinnerRound(r.date,2,people,"1110",0).resumeFrom(start);
        assert !new DinnerRound("2026-12-26",0,people,"0000",-1).resumeFrom(start);
        DinnerRound finished=new DinnerRound(r.date,3,people,"1212",0);
        assert finished.resumeFrom(updated) && finished.reviewing() && !finished.changed();
        try { finished.edit(1); throw new AssertionError(); } catch (IllegalArgumentException expected) {}
        System.out.println("PASS all 81 combinations of replies, concurrent replies, conflicts and rollover");
        System.out.println("PASS dinner prompts, Danish answers, skip, review, correction, undo and cook warning");
    }
}
