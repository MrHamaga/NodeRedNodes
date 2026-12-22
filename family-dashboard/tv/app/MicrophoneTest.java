package org.noderednodes.familydashboard;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.*;
import android.speech.*;
import android.view.*;
import android.widget.*;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

// Only reachable from a remote OK press. No WebView bridge, storage or meal access.
public final class MicrophoneTest extends Activity {
    private static final String PHRASE = "Jeg spiser hjemme i aften";
    private static final int METER = 1, LOCAL = 2, SYSTEM = 3, DIRECT = 4;
    private static final int WHITE = 0xfff6faf8, MINT = 0xff93e5cc, GOLD = 0xffffdc65;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Handler monitor = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        public void run() {
            showDevices();
            monitor.postDelayed(this, 1500);
        }
    };
    private AudioManager audio;
    private AudioRecord recorder;
    private SpeechRecognizer recognizer;
    private AudioDeviceInfo preferred;
    private TextView devices, offline, status, result;
    private Button input, meter, mode, provider, remote;
    private TextView question, progress;
    private DanishAnswers answers = new DanishAnswers();
    private boolean shortTest = true, confirmed;
    private int route;
    private String detected;
    private final List<Route> routes = new ArrayList<>();
    private ProgressBar level;
    private String engine;
    private static final class Route {
        final String name;
        final ComponentName component;
        final int type;
        Route(String name, ComponentName component, int type) {
            this.name = name;
            this.component = component;
            this.type = type;
        }
    }
    private boolean running;
    private int session;

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView line(LinearLayout parent, String text, int size, int color) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setPadding(0, 0, 0, dp(7));
        parent.addView(view, -1, -2);
        return view;
    }

    private Button action(LinearLayout parent, String label, Runnable task) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setText(label);
        b.setTextSize(16);
        b.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        b.setPadding(dp(13), 0, dp(10), 0);
        b.setOnClickListener(v -> task.run());
        b.setOnFocusChangeListener((v, focused) -> paint(b, focused));
        paint(b, false);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, dp(49));
        p.bottomMargin = dp(8);
        parent.addView(b, p);
        return b;
    }

    private void paint(Button b, boolean focused) {
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(10));
        bg.setColor(focused ? GOLD : 0xff205058);
        b.setTextColor(focused ? 0xff102b30 : WHITE);
        b.setBackground(bg);
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        audio = getSystemService(AudioManager.class);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(42), dp(28), dp(42), dp(20));
        root.setBackgroundColor(0xff0c2e34);
        line(root, "FAMILIE    /    TV     •     DANSK", 13, MINT);
        line(root, "Mikrofontest", 29, WHITE);
        LinearLayout columns = new LinearLayout(this);
        columns.setPadding(0, dp(8), 0, 0);
        root.addView(columns, new LinearLayout.LayoutParams(-1, 0, 1));
        LinearLayout menu = new LinearLayout(this);
        menu.setOrientation(LinearLayout.VERTICAL);
        columns.addView(menu, dp(300), -1);
        ScrollView scroll = new ScrollView(this);
        LinearLayout details = new LinearLayout(this);
        details.setPadding(dp(30), 0, 0, 0);
        details.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(details);
        columns.addView(scroll, new LinearLayout.LayoutParams(0, -1, 1));
        loadRoutes();
        remote = action(menu, "Svar med stemmen", this::tryAnswer);
        provider = action(menu, "Skift tjeneste …", this::chooseRoute);
        mode = action(menu, "Prøv en hel sætning", () -> {
            shortTest = !shortTest;
            resetTest();
        });
        input = action(menu, "Lydindgang · Auto", this::chooseInput);
        meter = action(menu, "Mål lyd i 5 sekunder", () -> permission(METER));
        action(menu, "Tilbage til Familie", this::finish);
        question = line(details, "", 23, WHITE);
        progress = line(details, "", 18, MINT);
        status = line(details, "", 17, GOLD);
        level = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        details.addView(level, -1, dp(18));
        result = line(details, "", 17, WHITE);
        devices = line(details, "", 15, MINT);
        offline = line(details, "", 14, MINT);
        resetTest();
        line(root, "Familie gemmer hverken lyd eller svar. Madplanen ændres ikke.  •  Tilbage stopper testen.", 14, WHITE);
        setContentView(root);
        remote.requestFocus();
    }

    private static String device(AudioDeviceInfo d) {
        if (d == null) return "ukendt indgang";
        String label;
        switch (d.getType()) {
            case AudioDeviceInfo.TYPE_BUILTIN_MIC: label = "Indbygget"; break;
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
            case AudioDeviceInfo.TYPE_BLE_HEADSET: label = "Bluetooth"; break;
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: label = "Headset"; break;
            case AudioDeviceInfo.TYPE_USB_ACCESSORY:
            case AudioDeviceInfo.TYPE_USB_DEVICE:
            case AudioDeviceInfo.TYPE_USB_HEADSET: label = "USB"; break;
            default: label = "Indgang " + d.getId();
        }
        String product = String.valueOf(d.getProductName());
        return label + (product.isEmpty() ? "" : " · " + product);
    }

    private List<AudioDeviceInfo> inputs() {
        List<AudioDeviceInfo> all = new ArrayList<>();
        for (AudioDeviceInfo d : audio.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
            // Some TVs also advertise an echo reference and internal loopback.
            switch (d.getType()) {
                case AudioDeviceInfo.TYPE_BUILTIN_MIC:
                case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
                case AudioDeviceInfo.TYPE_BLE_HEADSET:
                case AudioDeviceInfo.TYPE_WIRED_HEADSET:
                case AudioDeviceInfo.TYPE_USB_ACCESSORY:
                case AudioDeviceInfo.TYPE_USB_DEVICE:
                case AudioDeviceInfo.TYPE_USB_HEADSET:
                    all.add(d);
            }
        }
        return all;
    }

    private void showDevices() {
        List<AudioDeviceInfo> all = inputs();
        StringBuilder text = new StringBuilder();
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (d != null && !d.isVirtual() && !"virtual-remote".equals(d.getName()) &&
                d.supportsSource(InputDevice.SOURCE_DPAD) && d.hasMicrophone()) {
                text.append("Fjernbetjening med mikrofon · ").append(d.getName()).append("\n");
                break;
            }
        }
        text.append(audio.isMicrophoneMute() ?
            "TV-mikrofon slukket" : "TV-mikrofon ikke blokeret af Android.");
        if (!shortTest) for (AudioDeviceInfo d : all) text.append("\n").append(device(d));
        if (all.isEmpty()) text.append("\nIngen synlig lydindgang");
        if (!text.toString().contentEquals(devices.getText())) devices.setText(text);
    }

    private void chooseInput() {
        List<AudioDeviceInfo> all = inputs();
        String[] names = new String[all.size()+1];
        names[0] = "Auto";
        for (int i=0; i<all.size(); i++) names[i+1] = device(all.get(i));
        new AlertDialog.Builder(this).setTitle("Indgang til lydmåling").setItems(names, (dialog, i) -> {
            preferred = i == 0 ? null : all.get(i-1);
            input.setText("Lydindgang · " + names[i]);
            status.setText("Valget gælder kun lydmåling. Talegenkendelse vælger selv indgang.");
            result.setText("");
            level.setProgress(0);
        }).show();
    }

    private String prompt() {
        return shortTest ? "Sig “ja” eller “nej”" : "Sig “" + PHRASE + "”";
    }

    private void resetTest() {
        answers = new DanishAnswers();
        mode.setText(shortTest ? "Prøv en hel sætning" : "Prøv Ja / Nej");
        question.setText(shortTest ? "Spiser du hjemme i aften?" : "“" + PHRASE + "”");
        result.setText("");
        level.setProgress(0);
        showProgress();
        engine = routes.isEmpty() ? "Ingen tjeneste" : routes.get(route).name;
        status.setText(routes.isEmpty() ? "Ingen taletjeneste fundet." :
            engine + " · Tryk OK. " + prompt() + " tæt på fjernbetjeningen, når tjenesten lytter.");
        remote.requestFocus();
    }

    private void showProgress() {
        progress.setText(shortTest ? (answers.yes ? "✓  Ja" : "○  Ja") +
            (answers.no ? "       ✓  Nej" : "       ○  Nej") +
            (answers.yes && answers.no ? "       Begge genkendt" : "") : "DANSK  ·  HELE SÆTNINGER");
    }

    private Intent speech() {
        Intent request = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "da-DK")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt())
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, shortTest ? 3 : 1);
        if (shortTest && Build.VERSION.SDK_INT >= 33) {
            request.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS,
                new ArrayList<>(Arrays.asList("ja", "nej")));
        }
        if (Build.VERSION.SDK_INT >= 34) request.putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_DETECTION, true);
        return request;
    }

    private void permission(int task) {
        if (running) { stop("Test stoppet"); return; }
        if (task == LOCAL && (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(this))) {
            status.setText("Lokal genkendelse mangler. Skift tjeneste."); return;
        }
        if (task == METER && audio.isMicrophoneMute()) {
            status.setText("TV-indgangen er blokeret. Prøv Svar med stemmen."); return;
        }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, task);
            return;
        }
        start(task);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] grants) {
        super.onRequestPermissionsResult(code, names, grants);
        if (grants.length == 0 || grants[0] != PackageManager.PERMISSION_GRANTED) {
            status.setText("Ingen adgang. Tjek Indstillinger → Apps → Familie → Tilladelser.");
        } else {
            // The permission dialog can pause this activity. Make the start explicit.
            status.setText("Adgang givet. Vælg testen igen for at starte.");
        }
    }

    private void start(int task) {
        stop(null);
        running = true;
        result.setText("");
        level.setProgress(0);
        input.setEnabled(false);
        remote.setEnabled(task != METER);
        provider.setEnabled(false);
        mode.setEnabled(false);
        Button active = task == METER ? meter : remote;
        active.setText("Stop testen");
        active.requestFocus();
        meter.setEnabled(task == METER);
        status.setText("Lytter … " + prompt() + ".");
        try {
            if (task == METER) measure();
            else listen(task == DIRECT);
        } catch (RuntimeException e) {
            stop("Kunne ikke starte. Tjek adgang, indgang og mikrofonkontakt.");
        }
    }

    private void measure() {
        int mono = AudioFormat.CHANNEL_IN_MONO, pcm = AudioFormat.ENCODING_PCM_16BIT;
        int buffer = Math.max(8192, AudioRecord.getMinBufferSize(16000, mono, pcm));
        recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, 16000, mono, pcm, buffer);
        if (recorder.getState() != AudioRecord.STATE_INITIALIZED) {
            stop("Indgangen kunne ikke åbnes."); return;
        }
        if (preferred != null && !recorder.setPreferredDevice(preferred)) {
            stop("Indgangen er ikke tilgængelig. Prøv Auto."); return;
        }
        recorder.startRecording();
        if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
            stop("Android startede ikke målingen."); return;
        }
        long end = SystemClock.elapsedRealtime() + 5000;
        ui.post(new Runnable() {
            final short[] samples = new short[2048];
            int peak, total;
            String route = "ukendt";
            public void run() {
                int n = recorder.read(samples, 0, samples.length, AudioRecord.READ_NON_BLOCKING);
                if (n < 0) { stop("Lydindgangen blev afbrudt."); return; }
                total += n;
                int amplitude = 0;
                for (int i=0; i<n; i++) amplitude = Math.max(amplitude, Math.abs((int)samples[i]));
                Arrays.fill(samples, (short)0);
                peak = Math.max(peak, amplitude);
                level.setProgress(scale(amplitude));
                AudioDeviceInfo routed = recorder.getRoutedDevice();
                if (routed != null) route = device(routed);
                result.setText("Målt via " + route + "\nHøjeste niveau  " + (peak == 0 ? "stilhed" :
                    Math.round(20 * Math.log10(peak / 32768.0)) + " dBFS"));
                if (SystemClock.elapsedRealtime() < end) ui.postDelayed(this, 60);
                else {
                    level.setProgress(scale(peak));
                    stop(total == 0 ? "Ingen lyddata." : peak == 0 ? "Kun stilhed. Tjek mikrofonkontakten eller prøv Android." :
                        "Der kom lyd ind. Prøv nu at genkende sætningen.");
                }
            }
        });
    }

    private static int scale(int amplitude) {
        return amplitude == 0 ? 0 : Math.max(0, 100 + (int)(30 * Math.log10(amplitude / 32768.0)));
    }

    private static String error(int code) {
        switch (code) {
            case SpeechRecognizer.ERROR_AUDIO: return "Lydfejl. Tjek mikrofonen.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: return "Ingen mikrofontilladelse.";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED: return "Dansk understøttes ikke af tjenesten.";
            case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE: return "Dansk sprogpakke mangler.";
            case SpeechRecognizer.ERROR_NO_MATCH: return "Intet sikkert svar. Tryk OK for at prøve igen.";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: return "Ingen tale registreret.";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: return "Tjenesten er optaget. Prøv igen.";
            default: return "Android kunne ikke genkende tale (fejl " + code + ").";
        }
    }

    private void report(String source, List<String> choices) {
        if (choices == null || choices.isEmpty() || choices.get(0) == null) {
            status.setText(source + " · Intet svar"); return;
        }
        String text = choices.get(0).trim();
        if (shortTest) {
            DanishAnswers.Match match = answers.accept(choices);
            String label = match == DanishAnswers.Match.YES ? "JA" : match == DanishAnswers.Match.NO ? "NEJ" : "Uklart svar";
            showProgress();
            status.setText(source + " · " + label + " · Tryk OK for at prøve igen.");
        } else {
            boolean same = PHRASE.equalsIgnoreCase(text.replaceAll("[.,!?]", "").replaceAll("\\s+", " ").trim());
            status.setText(source + (same ? " · Dansk sætning genkendt" : " · Tjek det genkendte svar"));
        }
        result.setText("“" + text + "”" + (detected == null ? "" : "   ·   Sprog " + detected));
    }

    private void listen(boolean direct) {
        String source = engine;
        int ticket = session;
        recognizer = direct ? SpeechRecognizer.createSpeechRecognizer(this, routes.get(route).component)
            : SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
        recognizer.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle b) { if (ticket == session) status.setText("Lytter · " + source + " · " + prompt() + "."); }
            public void onLanguageDetection(Bundle info) {
                if (ticket == session) detected = info.getString(SpeechRecognizer.DETECTED_LANGUAGE);
            }
            public void onBeginningOfSpeech() {}
            public void onRmsChanged(float db) { if (ticket == session) level.setProgress(Math.round((db+2)*7)); }
            public void onBufferReceived(byte[] bytes) {}
            public void onEndOfSpeech() { if (ticket == session) status.setText("Behandler svaret …"); }
            public void onPartialResults(Bundle b) {}
            public void onEvent(int type, Bundle b) {}
            public void onError(int code) { if (ticket == session) stop(source + " · " + error(code)); }
            public void onResults(Bundle b) {
                if (ticket != session) return;
                stop(null);
                report(source, b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION));
            }
        });
        status.setText("Starter " + source + " · Dansk (da-DK) …");
        ui.postDelayed(() -> stop(source + " · Tiden er gået. Prøv igen."), 12000);
        recognizer.startListening(speech());
    }

    private static String label(String pkg) {
        if (pkg.equals("com.google.android.katniss")) return "Google TV";
        if (pkg.equals("com.google.android.tts")) return "Google Tale";
        return pkg;
    }

    private void loadRoutes() {
        for (ResolveInfo r : getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0)) {
            String pkg = r.serviceInfo.packageName;
            Route item = new Route(label(pkg), new ComponentName(pkg, r.serviceInfo.name), DIRECT);
            if (pkg.equals("com.google.android.katniss")) routes.add(0, item);
            else routes.add(item);
        }
        for (ResolveInfo r : getPackageManager().queryIntentActivities(speech(), PackageManager.MATCH_DEFAULT_ONLY)) {
            String pkg = r.activityInfo.packageName;
            routes.add(new Route(label(pkg) + " · dialog", new ComponentName(pkg, r.activityInfo.name), SYSTEM));
        }
        if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this))
            routes.add(new Route("Lokalt", null, LOCAL));
    }

    private void chooseRoute() {
        if (routes.isEmpty()) { status.setText("Ingen taletjeneste fundet."); return; }
        String[] names = new String[routes.size()];
        for (int i=0; i<names.length; i++) names[i] = routes.get(i).name;
        new AlertDialog.Builder(this).setTitle("Talegenkendelse · Dansk")
            .setSingleChoiceItems(names, route, (dialog, i) -> {
                dialog.dismiss();
                if (route != i) {
                    confirmed = false;
                    route = i;
                    resetTest();
                    checkLocal();
                }
                remote.requestFocus();
            }).show();
    }

    private void tryAnswer() {
        if (running) { stop("Test stoppet"); return; }
        if (routes.isEmpty()) { status.setText("Ingen taletjeneste fundet."); return; }
        Route chosen = routes.get(route);
        if (chosen.type == LOCAL || confirmed) { startAnswer(chosen); return; }
        new AlertDialog.Builder(this).setTitle(chosen.name + " · Dansk")
            .setMessage("Tjenesten vælger mikrofon og kan sende tale til en server. " +
                "Start én test ad gangen med OK. " + prompt() + ".")
            .setNegativeButton("Annuller", null)
            .setPositiveButton("Start test", (ok, which) -> {
                confirmed = true;
                startAnswer(chosen);
            }).show();
    }

    private void startAnswer(Route chosen) {
        detected = null;
        result.setText("");
        level.setProgress(0);
        if (chosen.type != SYSTEM) {
            permission(chosen.type);
            return;
        }
        status.setText("Venter på " + engine + " …");
        try {
            startActivityForResult(speech().setComponent(chosen.component), SYSTEM);
        } catch (RuntimeException e) {
            status.setText("Tjenesten kan ikke åbnes. Prøv en anden.");
        }
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request, code, data);
        if (request != SYSTEM) return;
        if (code == RESULT_OK && data != null) {
            detected = data.getStringExtra(SpeechRecognizer.DETECTED_LANGUAGE);
            report(engine, data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS));
        } else {
            status.setText(code == RESULT_CANCELED ? "Test afbrudt eller intet svar." :
                "Tjenesten gav intet svar (kode " + code + ").");
        }
    }

    private void checkLocal() {
        stop(null);
        offline.setText("Ønsket sprog · dansk (da-DK)");
        if (routes.isEmpty() || Build.VERSION.SDK_INT < 33 || routes.get(route).type == SYSTEM) return;
        try {
            Route chosen = routes.get(route);
            recognizer = chosen.type == DIRECT ? SpeechRecognizer.createSpeechRecognizer(this, chosen.component)
                : SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
            Support.check(this, session);
        } catch (RuntimeException ignored) { stop(null); }
    }

    // Isolate types added in Android 13 for TVs still running Android 9–12.
    private static class Support {
        static boolean danish(List<String> codes) {
            for (String code : codes)
                if ("da".equals(Locale.forLanguageTag(code.replace('_','-')).getLanguage())) return true;
            return false;
        }

        static void check(MicrophoneTest test, int ticket) {
            test.recognizer.checkRecognitionSupport(test.speech(), test.getMainExecutor(), new RecognitionSupportCallback() {
                public void onSupportResult(RecognitionSupport info) {
                    if (ticket != test.session) return;
                    boolean local = danish(info.getInstalledOnDeviceLanguages());
                    boolean online = danish(info.getOnlineLanguages());
                    String message = local && online ? "Dansk · installeret og online" :
                        local ? "Dansk · installeret" : online ? "Dansk · online" :
                        danish(info.getSupportedOnDeviceLanguages()) ? "Dansk · kan hentes" :
                        "Tjenesten har ikke bekræftet dansk.";
                    test.offline.setText(message);
                    test.stop(null);
                }
                public void onError(int code) { if (ticket == test.session) test.stop(null); }
            });
            test.ui.postDelayed(() -> { if (ticket == test.session) test.stop(null); }, 4500);
        }
    }

    private void stop(String message) {
        session++;
        ui.removeCallbacksAndMessages(null);
        if (recorder != null) {
            recorder.release();
            recorder = null;
        }
        if (recognizer != null) {
            if (running) recognizer.cancel();
            recognizer.destroy();
            recognizer = null;
        }
        running = false;
        input.setEnabled(true);
        remote.setEnabled(true);
        remote.setText("Svar med stemmen");
        meter.setEnabled(true);
        provider.setEnabled(true);
        mode.setEnabled(true);
        meter.setText("Mål lyd i 5 sekunder");
        if (message != null) status.setText(message);
    }

    @Override protected void onResume() {
        super.onResume();
        refresh.run();
        checkLocal();
    }
    @Override protected void onPause() {
        monitor.removeCallbacks(refresh);
        stop(running ? "Test stoppet" : null);
        super.onPause();
    }
    @Override public void onBackPressed() {
        if (running) stop("Test stoppet");
        else super.onBackPressed();
    }
}
