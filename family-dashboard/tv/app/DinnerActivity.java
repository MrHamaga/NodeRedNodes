package org.noderednodes.familydashboard;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.AssetFileDescriptor;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.LocaleList;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

public final class DinnerActivity extends Activity {
    private static final int PAPER=0xfff4fbfa, MINT=0xff92e4c8, GOLD=0xffffdc65,
        INK=0xff0a2b31, TILE=0xff1d5057;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private LinearLayout root;
    private DinnerRound round;
    private WeeklyRound week;
    private Boolean nextMode;
    private boolean weekly() { return Boolean.TRUE.equals(nextMode); }
    private boolean changed() { return weekly() ? week!=null && week.changes()>0 : round!=null && round.changed(); }
    private String period() { return weekly() ? "NÆSTE UGE" : "I DAG"; }
    private void switchMode(LinearLayout actions) {
        button(actions,weekly() ? "I dag" : "Næste uge",() -> { nextMode=!weekly(); load(); });
    }
    private EditText field;
    private InputMethodManager keyboard;
    private TextView hint;
    private MediaPlayer player;
    private TextToSpeech tts;
    private boolean localVoice, saving, saved, reviewing, active;
    private String endpoint;
    private String pendingQuestion;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        // Dashboard supplies the configured HTTPS page, never a link from another app.
        endpoint = getIntent().getStringExtra("page") + "/madplan";
        keyboard = getSystemService(InputMethodManager.class);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(INK);
        root.setPadding(dp(42), dp(24), dp(42), dp(20));
        setContentView(root);
        load();
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private GradientDrawable box(int color) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(10));
        return bg;
    }
    private TextView line(String message, int size, int color) {
        TextView t = new TextView(this);
        t.setText(message);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setPadding(0, 0, 0, dp(7));
        root.addView(t, -1, -2);
        return t;
    }
    private LinearLayout row() {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        root.addView(row, -1, -2);
        return row;
    }
    private Button button(LinearLayout parent, String title, Runnable action) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setSingleLine(true);
        b.setEllipsize(TextUtils.TruncateAt.END);
        b.setText(title);
        b.setTextSize(16);
        b.setTextColor(PAPER);
        b.setBackground(box(TILE));
        b.setOnFocusChangeListener((v, focus) -> {
            b.setTextColor(focus ? INK : PAPER);
            b.setBackground(box(focus ? GOLD : TILE));
        });
        b.setOnClickListener(v -> { if (!saving && v.isAttachedToWindow()) action.run(); });
        LinearLayout.LayoutParams slot = new LinearLayout.LayoutParams(0, dp(46), 1);
        slot.setMargins(0, dp(6), dp(9), dp(3));
        parent.addView(b, slot);
        return b;
    }

    private void screen(String label) {
        silence();
        keyboard.hideSoftInputFromWindow(root.getWindowToken(), 0);
        field = null;
        root.removeAllViews();
        line("FAMILIE    /    AFTENSMAD    •    " + label, 14, MINT);
    }

    private void load() {
        pendingQuestion=null;
        screen("SPØRG FAMILIEN");
        line("Henter svar …", 25, PAPER);
        request(null);
    }

    private static String read(InputStream stream) throws IOException {
        try (InputStream in=stream; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            for (int n; (n=in.read(buf))!=-1;) {
                if (out.size()+n>65536) throw new IOException();
                out.write(buf,0,n);
            }
            return out.toString("UTF-8");
        }
    }

    private void request(JSONObject edit) {
        worker.execute(() -> {
            HttpsURLConnection c = null;
            try {
                c = (HttpsURLConnection)new URL(endpoint + (edit==null ? "?attendance=1&planning=1" : "")).openConnection();
                c.setInstanceFollowRedirects(false);
                c.setUseCaches(false);
                c.setConnectTimeout(6000);
                c.setReadTimeout(9000);
                c.setRequestProperty("X-Familie","1");
                if (edit!=null) {
                    c.setRequestMethod("POST");
                    c.setRequestProperty("Content-Type","application/json");
                    c.setDoOutput(true);
                    byte[] data = edit.toString().getBytes(StandardCharsets.UTF_8);
                    c.setFixedLengthStreamingMode(data.length);
                    try (OutputStream out=c.getOutputStream()) { out.write(data); }
                }
                int code = c.getResponseCode();
                JSONObject response = code==200 ? new JSONObject(read(c.getInputStream())) : null;
                runOnUiThread(() -> received(code,response,edit!=null));
            } catch (Exception e) {
                runOnUiThread(() -> received(0,null,edit!=null));
            } finally { if (c!=null) c.disconnect(); }
        });
    }

    private void received(int code, JSONObject response, boolean write) {
        if (isFinishing() || isDestroyed()) return;
        saving = false;
        if (code==409) {
            problem("Planen er ændret. Hent de nye svar, før I fortsætter."); return;
        }
        try {
            if (response==null) throw new IOException();
            if (write) {
                if (weekly()) {
                    if (!response.getBoolean("saved")) throw new IOException();
                    saved=true;
                    setResult(RESULT_OK);
                    weekReview();
                    return;
                }
                JSONObject day = response.getJSONObject("day");
                if (!round.date.equals(day.getString("date")) || !round.home().equals(day.getString("home"))
                        || round.rev+1!=day.getInt("rev")) throw new IOException();
                saved = true;
                screen("GEMT");
                line("Svarene er gemt i madplanen", 27, PAPER);
                for (int i=0;i<4;i++) line(round.names[i]+"   ·   "+round.label(i), 19, MINT);
                button(row(), "Tilbage til Familie", this::finish).requestFocus();
                setResult(RESULT_OK);
                return;
            }
            JSONArray labels = response.getJSONArray("names");
            String[] names = new String[4];
            for (int i=0;i<4;i++) names[i]=labels.getString(i);
            JSONObject next=response.getJSONObject("next");
            if (nextMode==null) nextMode=next.getBoolean("prefer");
            if (weekly()) {
                receiveWeek(next,names);
                return;
            }
            if (response.getBoolean("out")) {
                if (pendingQuestion!=null) { problem("Planen er ændret. I spiser ude i aften."); return; }
                screen("I DAG");
                line("I spiser ude i aften", 27, PAPER);
                line("Ret dagens madplan først, hvis I alligevel spiser hjemme.", 17, MINT);
                LinearLayout actions=row();
                switchMode(actions);
                button(actions,"Tilbage",this::finish).requestFocus();
                return;
            }
            String date=LocalDate.parse(response.getString("date")).toString();
            DinnerRound latest = new DinnerRound(date,response.getInt("rev"),names,response.getString("home"),response.getInt("cook"));
            if (pendingQuestion!=null) {
                String feedback=pendingQuestion;
                pendingQuestion=null;
                if (!latest.resumeFrom(round)) {
                    problem("Svarene er ændret på en anden skærm. Hent dagens plan igen.");
                    return;
                }
                round=latest;
                if (round.reviewing()) { review(); return; }
                showQuestion(feedback);
                return;
            }
            round=latest;
            if (round.reviewing()) { review(); return; }
            prepareVoice();
            screen("I DAG    •    "+date);
            line("Hvem spiser hjemme i aften?", 30, PAPER);
            line("Jeg spørger kun dem, der mangler at svare.",17,MINT);
            for (int i=0;i<4;i++) line(round.names[i]+"   ·   "+round.label(i), 18, PAPER);
            line("Hold mikrofonknappen på fjernbetjeningen nede, mens tastaturet er åbent. Sig ja eller nej, og vælg ✓. Tastaturet kan behandle tale online.", 16, MINT);
            LinearLayout actions=row();
            button(actions,"Start spørgerunde",() -> ask("")).requestFocus();
            switchMode(actions);
            button(actions,"Se svar",this::review);
            button(actions,"Tilbage",this::finish);
        } catch (Exception e) {
            problem(write ? "Kunne ikke bekræfte, om svarene blev gemt. Hent svarene og tjek."
                : "Kunne ikke hente svar fra madplanen.");
        }
    }

    private void receiveWeek(JSONObject next,String[] names) throws Exception {
        LocalDate from=LocalDate.parse(next.getString("from"));
        JSONArray rows=next.getJSONArray("days");
        DinnerRound[] days=new DinnerRound[7];
        String[][] activities=new String[7][4];
        for(int d=0;d<7;d++) {
            JSONObject row=rows.getJSONObject(d);
            if(row.getBoolean("out")) continue;
            days[d]=new DinnerRound(from.plusDays(d).toString(),0,names,row.getString("home"),row.getInt("cook"));
            for(int i=0;i<4;i++) activities[d][i]=row.getJSONArray("activities").getString(i);
        }
        WeeklyRound latest=new WeeklyRound(from,names,days,activities);
        if(pendingQuestion!=null) {
            String feedback=pendingQuestion;
            pendingQuestion=null;
            if(!latest.resumeFrom(week)) {
                problem("Ugen eller svarene er ændret på en anden skærm. Hent svar igen.");
                return;
            }
            week=latest;
            if(week.reviewing()) review();
            else showQuestion(feedback);
            return;
        }
        week=latest;
        if(week.reviewing()) { review(); return; }
        prepareVoice();
        screen(weekTitle());
        line("Hvem spiser hjemme i næste uge?",28,PAPER);
        line("Svar senest søndag kl. 12. Madforslaget er klar kl. 14.",17,MINT);
        for(int i=0;i<4;i++) {
            int n=week.count(i);
            line(names[i]+"   ·   "+(n==0 ? "Afklaret" : "Mangler svar for "+n+(n==1 ? " dag" : " dage")),18,PAPER);
        }
        line("Jeg spørger først om dage med faste aftaler og derefter om resten. Hold mikrofonknappen nede, og vælg ✓. Tastaturet kan behandle tale online.",16,MINT);
        LinearLayout actions=row();
        button(actions,"Start spørgerunde",() -> ask("")).requestFocus();
        switchMode(actions);
        button(actions,"Se svar",this::review);
        button(actions,"Tilbage",this::finish);
    }

    private String weekTitle() { return "NÆSTE UGE    •    "+week.from+"  –  "+week.from.plusDays(6); }

    private String weekRow(int i) {
        StringBuilder text=new StringBuilder();
        for(int d=0;d<7;d++) {
            text.append(WeeklyRound.DAYS[d],0,2).append(" ").append(week.label(d,i));
            if(!saved && week.changed(d,i)) text.append("*");
            text.append("     ");
        }
        return text.toString();
    }

    private void weekReview() {
        screen(weekTitle());
        boolean complete=week.reviewing() && !changed() && java.util.stream.IntStream.range(0,4)
            .allMatch(i -> week.count(i)==0);
        line(saved ? "Svarene er gemt i madplanen" : complete ? "Alle dage er afklaret" : "Er svarene rigtige?",25,PAPER);
        line(saved || complete ? "– betyder ubesvaret. Ude betyder, at familien spiser ude." :
            "Vælg en person for at rette et nyt svar (*) eller besvare en åben dag (–).",16,MINT);
        for(int i=0;i<4;i++) {
            final int person=i;
            String title=week.names[i]+"     "+weekRow(i);
            boolean editable=false;
            for(int d=0;d<7;d++) editable |= week.canAsk(d,i);
            if(saved || !editable) line(title,16,MINT);
            else button(row(),title,() -> chooseDay(person));
        }
        if(week.cookAway()) line("En kok spiser ikke hjemme. Tjek madansvaret i madplanen.",15,GOLD);
        LinearLayout commands=row();
        if(saved) {
            button(commands,"Tilbage til Familie",this::finish).requestFocus();
            return;
        }
        if(changed()) button(commands,"Bekræft og gem",this::save).requestFocus();
        else switchMode(commands);
        button(commands,changed() ? "Annuller" : "Tilbage",this::leave);
    }

    private void chooseDay(int i) {
        java.util.ArrayList<Integer> indices=new java.util.ArrayList<>();
        java.util.ArrayList<String> labels=new java.util.ArrayList<>();
        for(int d=0;d<7;d++) if(week.canAsk(d,i)) {
            indices.add(d);
            labels.add(WeeklyRound.DAYS[d]+"  ·  "+week.label(d,i));
        }
        new AlertDialog.Builder(this).setTitle(week.names[i]).setItems(labels.toArray(new String[0]),(dialog,n) -> {
            int d=indices.get(n);
            Runnable edit=() -> { week.edit(d,i); ask(""); };
            if(!week.changed(d,i)) { edit.run(); return; }
            new AlertDialog.Builder(this).setTitle(labels.get(n))
                .setItems(new String[]{"Spørg igen","Fjern svar"},(box,k) -> {
                    if(k==0) edit.run();
                    else { week.undo(d,i); review(); }
                }).show();
        }).show();
    }

    private JSONObject weekEdit() throws Exception {
        JSONArray edits=new JSONArray();
        for(int d=0;d<7;d++) for(int i=0;i<4;i++) if(week.changed(d,i))
            edits.put(new JSONObject().put("day",d).put("person",i).put("before","0")
                .put("value",String.valueOf(week.value(d,i))));
        return new JSONObject().put("action","weeklyAttendance").put("from",week.from.toString()).put("edits",edits);
    }

    private void problem(String message) {
        screen("TJEK MADPLAN");
        line(message,22,GOLD);
        if (weekly() && changed()) {
            line("Jeres forslag",17,MINT);
            for(int i=0;i<4;i++) line(week.names[i]+"   ·   "+weekRow(i),16,PAPER);
        } else if (changed()) {
            line("Jeres forslag",17,MINT);
            for(int i=0;i<4;i++) line(round.names[i]+"   ·   "+round.label(i),17,PAPER);
        }
        LinearLayout actions=row();
        button(actions,"Hent svar igen",() -> { round=null; week=null; load(); }).requestFocus();
        button(actions,"Luk",this::finish);
    }

    private void ask(String feedback) {
        if (weekly() ? week.reviewing() : round.reviewing()) { review(); return; }
        reviewing=false;
        pendingQuestion=feedback;
        screen(period());
        line("Tjekker, hvem der mangler at svare …",20,PAPER);
        request(null);
    }

    private void showQuestion(String feedback) {
        int i=weekly() ? week.person() : round.person();
        String progress=weekly() ? week.from+"  –  "+week.from.plusDays(6) : round.number()+" / "+round.questions();
        screen(period()+"    •    "+progress+(feedback.isEmpty() ? "" : "      " + feedback));
        if (weekly()) line(week.details(),17,MINT).setSingleLine(true);
        line(weekly() ? week.question() : round.question(),weekly() ? 23 : 26,PAPER).setSingleLine(true);
        EditText answer = new EditText(this);
        field = answer;
        answer.setSingleLine(true);
        answer.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_SHORT_MESSAGE);
        answer.setImeHintLocales(LocaleList.forLanguageTags("da-DK"));
        answer.setImeOptions(EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_EXTRACT_UI |
            EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        answer.setSaveEnabled(false);
        answer.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        answer.setFilters(new InputFilter[]{new InputFilter.LengthFilter(80)});
        answer.setHint("Sig “ja” eller “nej”");
        answer.setHintTextColor(0xff506a70);
        answer.setTextColor(INK);
        answer.setTextSize(23);
        answer.setPadding(dp(16),0,dp(16),0);
        answer.setBackground(box(PAPER));
        answer.setOnFocusChangeListener((v, focus) -> {
            GradientDrawable bg=box(PAPER);
            if(focus) bg.setStroke(dp(4),GOLD);
            answer.setBackground(bg);
        });
        root.addView(answer,-1,dp(57));
        String help=weekly() ? (week.group() ? "Ja gælder alle viste dage. Nej giver ét spørgsmål pr. dag." : "Sig ja eller nej.") :
            "Nuværende svar · " + round.label(i);
        hint=line(help+"     Vælg ✓ eller Næste.",16,MINT);
        hint.setPadding(0,dp(9),0,dp(7));
        LinearLayout controls = row();
        button(controls,"Næste",() -> submit(answer));
        button(controls,"Gentag",() -> { speak(); showKeyboard(answer); });
        button(controls,"Spring over",() -> { if(weekly()) week.skip(); else round.skip(); ask(""); });
        button(controls,"Se svar",this::review);
        answer.setOnEditorActionListener((view,id,key) -> {
            if (id!=EditorInfo.IME_ACTION_DONE && (key==null || key.getKeyCode()!=KeyEvent.KEYCODE_ENTER)) return false;
            if (key==null || key.getAction()==KeyEvent.ACTION_DOWN) submit(answer);
            return true;
        });
        speak();
        showKeyboard(answer);
    }

    private void showKeyboard(EditText answer) {
        answer.requestFocus();
        // Wait for the previous editor's Done action to finish dismissing its keyboard.
        answer.postDelayed(() -> {
            if (field==answer && answer.hasFocus() && hasWindowFocus())
                keyboard.showSoftInput(answer,InputMethodManager.SHOW_IMPLICIT);
        },350);
    }

    private void submit(EditText answer) {
        if (answer!=field) return;
        int i=weekly() ? week.person() : round.person();
        String text=answer.getText().toString();
        int before=weekly() ? week.changes() : 0;
        boolean grouped=weekly() && week.group();
        if (!(weekly() ? week.answer(text) : round.answer(text))) {
            hint.setText("Uklart svar. Sig kun ja eller nej, eller vælg Spring over.");
            hint.setTextColor(GOLD);
            answer.selectAll();
            showKeyboard(answer);
            return;
        }
        if (weekly()) ask(grouped && week.changes()==before ? "Vi tager én dag ad gangen" : "");
        else ask(round.names[i]+" · "+round.label(i));
    }

    private void review() {
        reviewing=true;
        if (weekly()) { weekReview(); return; }
        screen(round.date+"    •    GENNEMGANG");
        boolean complete=round.questions()==0;
        line(complete ? "Alle har svaret" : "Er svarene rigtige?",26,PAPER);
        line(complete ? "Dagens svar er allerede gemt i madplanen." : "Vælg et navn for at rette et nyt svar. Gemte svar kan rettes i madplanen.",16,MINT);
        boolean focused=false;
        for (int i=0;i<4;i++) {
            if (!round.canAsk(i)) {
                line(round.names[i]+"   ·   "+round.label(i)+"   ·   Gemt",18,MINT);
                continue;
            }
            final int person=i;
            LinearLayout row=row();
            boolean changed=round.home().charAt(i)!=round.before.charAt(i);
            Button edit=button(row,round.names[i]+"   ·   "+round.label(i)+(changed ? "   •   ændret" : ""),
                () -> { round.edit(person); ask(""); });
            if (!focused) { edit.requestFocus(); focused=true; }
            if (changed) button(row,"Fortryd ændring",() -> { round.undo(person); review(); });
        }
        if (round.cookAway()) line("Kokken spiser ikke hjemme. Madansvaret ændres ikke her.",15,GOLD);
        LinearLayout commands=row();
        if (round.changed()) button(commands,"Bekræft og gem",this::save);
        else if (!complete) line("Ingen ændringer at gemme.",16,MINT);
        if (!round.changed()) switchMode(commands);
        Button close=button(commands,round.changed() ? "Annuller" : "Tilbage",this::leave);
        if (complete) close.requestFocus();
    }

    private void save() {
        if (!reviewing || saving || saved || !changed()) return;
        try {
            JSONObject data=weekly() ? weekEdit() : new JSONObject().put("action","attendance").put("date",round.date)
                .put("rev",round.rev).put("before",round.before).put("home",round.home());
            saving=true;
            screen(period());
            line("Gemmer svarene …",24,PAPER);
            request(data);
        } catch (Exception e) {
            saving=false;
            problem("Kunne ikke sende svar.");
        }
    }

    private void leave() {
        if (!saved && changed()) {
            new AlertDialog.Builder(this).setTitle("Luk uden at gemme?")
                .setNegativeButton("Tilbage",null).setPositiveButton("Kassér", (d,w) -> finish()).show();
        } else finish();
    }

    @Override public void onBackPressed() {
        if (saving) return;
        if (field!=null) review();
        else leave();
    }

    // Private builds can bundle locally synthesized WAV files. Reject
    // stale recordings after a profile rename or reordering.
    private JSONArray recorded;
    private JSONObject recordedActivities;
    private void prepareVoice() {
        String[] names=weekly() ? week.names : round.names;
        try {
            recordedActivities=new JSONObject(read(getAssets().open("dinner/activities.json")));
        } catch (Exception ignored) { recordedActivities=null; }
        try {
            recorded = new JSONArray(read(getAssets().open("dinner/names.json")));
            if (recorded.length()==4 && java.util.stream.IntStream.range(0,4)
                    .allMatch(i -> names[i].equals(recorded.optString(i)))) return;
        } catch (Exception ignored) { recorded=null; }
        if (tts!=null) return;
        tts=new TextToSpeech(this, code -> runOnUiThread(() -> {
            if (code!=TextToSpeech.SUCCESS || tts==null || tts.getVoices()==null) return;
            for (Voice v : tts.getVoices()) {
                if ("da".equals(v.getLocale().getLanguage()) && !v.isNetworkConnectionRequired()
                        && tts.setVoice(v)==TextToSpeech.SUCCESS) {
                    localVoice=true;
                    break;
                }
            }
        }));
    }

    private void speak() {
        silence();
        if (!active || field==null) return;
        int i=weekly() ? week.person() : round.person();
        String name=weekly() ? week.names[i] : round.names[i];
        if (recorded!=null && name.equals(recorded.optString(i))) {
            // A changed appointment still gets a separate weekday question.
            if (weekly() && recordedActivities!=null && !week.appointment().isEmpty()
                    && week.appointment().equals(recordedActivities.optString(week.appointmentClip())))
                play(Collections.singletonList(week.appointmentClip()),0);
            else play(weekly() ? week.clips() : Collections.singletonList("ask"+i),0);
            return;
        }
        fallbackVoice();
    }

    private void play(List<String> clips,int index) {
        if (!active || field==null || index==clips.size()) return;
        try (AssetFileDescriptor clip=getAssets().openFd("dinner/"+clips.get(index)+".wav")) {
            player=new MediaPlayer();
            player.setDataSource(clip.getFileDescriptor(),clip.getStartOffset(),clip.getLength());
            player.setOnCompletionListener(mp -> {
                if (mp!=player) return;
                silence();
                play(clips,index+1);
            });
            player.setOnErrorListener((mp,what,extra) -> {
                if (mp==player) { silence(); fallbackVoice(); }
                return true;
            });
            player.prepare();
            player.start();
        } catch (Exception e) { silence(); fallbackVoice(); }
    }

    private void fallbackVoice() {
        String text=weekly() ? week.speech() : round.question();
        if (!localVoice || tts.speak(text,TextToSpeech.QUEUE_FLUSH,null,"question")!=TextToSpeech.SUCCESS)
            hint.setText("Ingen lokal dansk stemme. Læs spørgsmålet og svar med ja eller nej.");
    }

    private void silence() {
        if (player!=null) { player.release(); player=null; }
        if (tts!=null) tts.stop();
    }

    @Override protected void onResume() { super.onResume(); active=true; }
    @Override protected void onPause() { active=false; silence(); super.onPause(); }
    @Override protected void onDestroy() {
        silence();
        if (tts!=null) { tts.shutdown(); tts=null; }
        worker.shutdownNow();
        super.onDestroy();
    }
}
