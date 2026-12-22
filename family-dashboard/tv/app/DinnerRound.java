package org.noderednodes.familydashboard;

final class DinnerRound {
    final String date, before;
    final int rev, cook;
    final String[] names;
    private final char[] draft;
    private int index;
    private boolean editing;

    DinnerRound(String date, int rev, String[] names, String home, int cook) {
        if (names.length != 4 || !home.matches("[012]{4}") || rev < 0 || cook < -1 || cook >= 4)
            throw new IllegalArgumentException("Invalid day");
        this.date = date;
        this.rev = rev;
        this.names = names.clone();
        this.cook = cook;
        before = home;
        draft = home.toCharArray();
        advancePastReplies();
    }

    int person() { return index; }
    String home() { return new String(draft); }
    boolean changed() { return !before.equals(home()); }
    boolean reviewing() { return index == names.length; }
    boolean canAsk(int i) { return before.charAt(i) == '0'; }
    int questions() { return before.length() - before.replace("0","").length(); }
    int number() {
        int n = 0;
        for (int i=0; i<=index; i++) if (canAsk(i)) n++;
        return n;
    }
    boolean cookAway() { return cook >= 0 && draft[cook] == '2'; }
    String label(int i) { return draft[i] == '1' ? "Ja" : draft[i] == '2' ? "Nej" : "Ubesvaret"; }
    String question() { return names[index] + ", spiser du hjemme i aften?"; }

    void edit(int i) {
        if (i < 0 || i >= names.length || !canAsk(i)) throw new IllegalArgumentException();
        editing = true;
        index = i;
    }

    private void advancePastReplies() {
        while (!reviewing() && !canAsk(index)) index = editing ? names.length : index+1;
    }

    void skip() {
        if (!reviewing()) index = editing ? names.length : index + 1;
        advancePastReplies();
    }

    // Recheck the shared plan before speaking. Never replace a reply from another screen.
    boolean resumeFrom(DinnerRound prior) {
        if (!date.equals(prior.date) || !java.util.Arrays.equals(names,prior.names)) return false;
        for (int i=0;i<draft.length;i++) {
            if (prior.before.charAt(i)==prior.draft[i]) continue;
            if (!canAsk(i) && draft[i]!=prior.draft[i]) return false;
        }
        for (int i=0;i<draft.length;i++)
            if (canAsk(i) && prior.canAsk(i)) draft[i]=prior.draft[i];
        index=prior.index;
        editing=prior.editing;
        advancePastReplies();
        return true;
    }

    boolean answer(String text) {
        if (reviewing()) return false;
        DanishAnswers.Match choice = DanishAnswers.word(text);
        if (choice == DanishAnswers.Match.UNKNOWN) return false;
        draft[index] = choice == DanishAnswers.Match.YES ? '1' : '2';
        skip();
        return true;
    }

    void undo(int i) { draft[i] = before.charAt(i); }
}
