package org.noderednodes.familydashboard;

import android.app.Activity;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.LocaleList;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Collections;

// Only receives keyboard text. No microphone, WebView, analytics or meal access.
public final class DictationTest extends Activity {
    private static final int PAPER = 0xfff4fbfa, MINT = 0xff92e4c8, GOLD = 0xffffdc65;
    private static final int INK = 0xff0a2b31, TILE = 0xff1d5057;
    private final DanishAnswers answers = new DanishAnswers();
    private EditText field;
    private TextView status, progress;
    private Button next;
    private InputMethodManager keyboard;
    private boolean firstFocus = true;

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private GradientDrawable box(int color) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(10));
        return bg;
    }

    private TextView text(LinearLayout parent, String value, int size, int color) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setPadding(0, 0, 0, dp(7));
        parent.addView(t);
        return t;
    }

    private Button action(LinearLayout row, String name, Runnable click) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setText(name);
        b.setTextSize(16);
        b.setTextColor(PAPER);
        b.setBackground(box(TILE));
        b.setOnFocusChangeListener((v, focused) -> {
            b.setTextColor(focused ? INK : PAPER);
            b.setBackground(box(focused ? GOLD : TILE));
        });
        b.setOnClickListener(v -> click.run());
        LinearLayout.LayoutParams slot = new LinearLayout.LayoutParams(0, dp(46), 1);
        slot.rightMargin = dp(10);
        row.addView(b, slot);
        return b;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        keyboard = getSystemService(InputMethodManager.class);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(46), dp(24), dp(46), dp(20));
        root.setBackgroundColor(INK);
        text(root, "FAMILIE    /    DIKTERING     •     DANSK", 13, MINT);
        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        root.addView(header, -1, -2);
        TextView title = text(header, "Spiser du hjemme i aften?", 26, PAPER);
        title.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        progress = text(header, "", 19, MINT);
        updateMarks();

        field = new EditText(this);
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_SHORT_MESSAGE);
        field.setImeHintLocales(LocaleList.forLanguageTags("da-DK"));
        field.setImeOptions(EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_EXTRACT_UI |
            EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        field.setSaveEnabled(false);
        field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(80)});
        field.setHint("Sig “ja” eller “nej”");
        field.setHintTextColor(0xff506a70);
        field.setTextColor(INK);
        field.setTextSize(23);
        field.setPadding(dp(16), 0, dp(16), 0);
        field.setBackground(box(PAPER));
        field.setOnFocusChangeListener((v, focus) -> {
            GradientDrawable bg = box(PAPER);
            if (focus) bg.setStroke(dp(4), GOLD);
            field.setBackground(bg);
        });
        root.addView(field, -1, dp(57));
        status = text(root, "Brug tastaturets mikrofon. Sig ét ord, og vælg Udført eller Tjek svar.", 16, GOLD);
        status.setPadding(0, dp(8), 0, dp(8));
        status.setMinHeight(dp(44));

        LinearLayout actions = new LinearLayout(this);
        root.addView(actions, -1, -2);
        action(actions, "Tjek svar", this::check);
        next = action(actions, "Nyt forsøg", this::again);
        action(actions, "Vælg tastatur", () -> {
            field.requestFocus();
            keyboard.showInputMethodPicker();
        });
        action(actions, "Tilbage", this::finish);
        TextView note = text(root, "Kun test. Familie gemmer ingen svar. Tastaturet kan behandle tale online.", 14, MINT);
        note.setPadding(0, dp(12), 0, 0);

        field.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            public void onTextChanged(CharSequence s, int start, int before, int count) {}
            public void afterTextChanged(Editable s) {
                status.setText(s.length() == 0 ? "Klar til næste ord. Brug tastaturets mikrofon."
                    : "Tekst modtaget. Vælg Udført eller Tjek svar.");
            }
        });
        field.setOnEditorActionListener((view, id, key) -> {
            if (id == EditorInfo.IME_ACTION_DONE || (key != null && key.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                if (key == null || key.getAction() == KeyEvent.ACTION_DOWN) check();
                return true;
            }
            return false;
        });
        setContentView(root);
        field.requestFocus();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && firstFocus && field != null) {
            firstFocus = false;
            showKeyboard();
        }
    }

    private void showKeyboard() {
        field.requestFocus();
        field.post(() -> {
            if (field.hasFocus() && hasWindowFocus()) keyboard.showSoftInput(field, InputMethodManager.SHOW_IMPLICIT);
        });
    }

    private void again() {
        field.setText("");
        showKeyboard();
    }

    private void updateMarks() {
        progress.setText((answers.yes ? "✓  Ja" : "○  Ja") + (answers.no ? "       ✓  Nej" : "       ○  Nej"));
    }

    private void check() {
        // Wait for explicit submission so a provisional dictation fragment cannot count.
        DanishAnswers.Match match = answers.accept(Collections.singletonList(field.getText().toString()));
        keyboard.hideSoftInputFromWindow(field.getWindowToken(), 0);
        updateMarks();
        String message = match == DanishAnswers.Match.YES ? "Ja genkendt." :
            match == DanishAnswers.Match.NO ? "Nej genkendt." : "Intet sikkert svar. Brug kun ja eller nej.";
        status.setText(message + (match != DanishAnswers.Match.UNKNOWN && answers.yes && answers.no ?
            " Begge ord er testet." : " Vælg Nyt forsøg."));
        next.requestFocus();
    }
}
