package org.noderednodes.familydashboard;

import java.util.Arrays;
import java.util.List;
import static org.noderednodes.familydashboard.DanishAnswers.Match.*;

public final class DanishAnswersTest {
    public static void main(String[] args) {
        DanishAnswers test = new DanishAnswers();
        assert test.accept(null) == UNKNOWN;
        assert test.accept(List.of()) == UNKNOWN;
        assert test.accept(Arrays.asList(null, "nej")) == UNKNOWN;
        for (String text : List.of("", "ja nej", "ja, nej", "næ", "yay", "yes", "no", "nej tak", "j.a", "måske", "nej eller ja")) {
            assert test.accept(List.of(text, "ja")) == UNKNOWN;
        }
        assert test.accept(List.of("JA", "nej.")) == UNKNOWN;
        assert !test.yes && !test.no;
        assert test.accept(List.of(" Ja! ", "ja")) == YES;
        assert test.yes && !test.no;
        assert test.accept(List.of("NEJ.", "ja")) == UNKNOWN;
        assert !test.no;
        assert test.accept(List.of("Nej", "nay")) == NO;
        assert test.no && test.yes;
        assert !new DanishAnswers().yes;
        System.out.println("PASS Danish yes/no, ambiguous alternatives, punctuation and session progress");
    }
}
