package org.noderednodes.familydashboard;

import java.util.List;
import java.util.Locale;

// Keep this test independent of attendance and discard progress on exit.
final class DanishAnswers {
    enum Match { YES, NO, UNKNOWN }
    boolean yes, no;

    static Match word(String text) {
        if (text == null) return Match.UNKNOWN;
        String cleaned = text.trim().toLowerCase(Locale.ROOT).replaceFirst("[.!?,]+$", "").trim();
        if ("ja".equals(cleaned)) return Match.YES;
        if ("nej".equals(cleaned)) return Match.NO;
        return Match.UNKNOWN;
    }

    Match accept(List<String> choices) {
        if (choices == null || choices.isEmpty()) return Match.UNKNOWN;
        Match best = word(choices.get(0));
        if (best == Match.UNKNOWN) return best;
        for (String alternative : choices) {
            Match other = word(alternative);
            if (other != Match.UNKNOWN && other != best) return Match.UNKNOWN;
        }
        if (best == Match.YES) yes = true;
        if (best == Match.NO) no = true;
        return best;
    }
}
