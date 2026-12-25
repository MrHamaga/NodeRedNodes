package org.noderednodes.familydashboard;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.net.Uri;
import android.os.IBinder;
import android.provider.Settings;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.WindowManager;
import android.view.WindowManager.LayoutParams;
import android.widget.ArrayAdapter;
import android.widget.TextClock;
import android.widget.Toast;

public final class TvClock extends Service {
    private static final String CHANNEL = "tv_clock";
    private static final String[] CORNERS = {
        "Nederst til højre", "Nederst til venstre", "Øverst til venstre", "Øverst til højre"
    };
    private static final int[] GRAVITIES = {
        Gravity.BOTTOM | Gravity.RIGHT, Gravity.BOTTOM | Gravity.LEFT,
        Gravity.TOP | Gravity.LEFT, Gravity.TOP | Gravity.RIGHT
    };
    private static final int[] OPACITY = {80, 35, 50, 65};
    // Slot 3 was the smallest preset in 1.8.1. Keep that selection at the new minimum.
    private static final int[] SIZES = {18, 22, 26, 12, 14};
    private static final String[] SIZE_NAMES = {"Mellem", "Stor", "Ekstra stor", "Ekstra lille", "Lille"};
    private TextClock clock;

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(CHANNEL, MODE_PRIVATE);
    }

    private static boolean enabled(Context context) {
        return prefs(context).getBoolean("enabled", true) && Settings.canDrawOverlays(context);
    }

    static void sync(Context context) {
        Intent service = new Intent(context, TvClock.class);
        if (!enabled(context)) {
            context.stopService(service);
            return;
        }
        try {
            context.startForegroundService(service);
        } catch (IllegalStateException | SecurityException e) {
            // A restricted background start can be retried on the next dashboard resume.
            Log.w("TvClock", "Cannot start clock", e);
        }
    }

    public static final class Startup extends BroadcastReceiver {
        @Override public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) ||
                    Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) sync(context);
        }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Skærmur",
                NotificationManager.IMPORTANCE_LOW);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        startForeground(1, new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Familie · Skærmur")
                .setContentText("Indstil uret i Tema og billeder")
                .setOngoing(true).setShowWhen(false).setOnlyAlertOnce(true).build());
        if (enabled(this)) {
            try {
                display();
                return START_STICKY;
            } catch (WindowManager.BadTokenException | WindowManager.InvalidDisplayException |
                     SecurityException e) {
                Log.w("TvClock", "Overlay unavailable", e);
            }
        }
        stopSelf(startId);
        return START_NOT_STICKY;
    }

    private void display() {
        SharedPreferences p = prefs(this);
        WindowManager wm = getSystemService(WindowManager.class);
        LayoutParams params = new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT,
                LayoutParams.TYPE_APPLICATION_OVERLAY,
                LayoutParams.FLAG_NOT_FOCUSABLE | LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT);
        params.setTitle("Familie Skærmur");
        params.gravity = GRAVITIES[p.getInt("corner", 0)];
        float dp = getResources().getDisplayMetrics().density;
        params.x = Math.round(3 * dp);
        params.y = 0;
        boolean create = clock == null;
        if (create) {
            clock = new TextClock(this);
            clock.setFormat12Hour("HH:mm");
            clock.setFormat24Hour("HH:mm");
            clock.setTimeZone("Europe/Copenhagen");
            clock.setTextColor(Color.WHITE);
            clock.setFontFeatureSettings("tnum");
            clock.setShadowLayer(2 * dp, 0, dp, 0xe6000000);
            clock.setIncludeFontPadding(false);
            int pad = Math.round(2 * dp);
            clock.setPadding(pad, pad, pad, pad);
            clock.setImportantForAccessibility(TextClock.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }
        clock.setTextSize(TypedValue.COMPLEX_UNIT_DIP, SIZES[p.getInt("size", 0)]);
        // Android caps the opacity of pass-through overlays. Apply it only once.
        params.alpha = OPACITY[p.getInt("opacity", 0)] / 100f;
        if (create) wm.addView(clock, params);
        else wm.updateViewLayout(clock, params);
    }

    @Override public void onDestroy() {
        if (clock != null && clock.isAttachedToWindow()) {
            getSystemService(WindowManager.class).removeViewImmediate(clock);
        }
        super.onDestroy();
    }

    private static String[] labels(Context context) {
        SharedPreferences p = prefs(context);
        return new String[] {
            !Settings.canDrawOverlays(context) ? "Tillad visning over andre apps" :
                enabled(context) ? "Skærmur    ·    Til" : "Skærmur    ·    Fra",
            "Placering    ·    " + CORNERS[p.getInt("corner", 0)],
            "Størrelse    ·    " + SIZE_NAMES[p.getInt("size", 0)],
            "Synlighed    ·    " + OPACITY[p.getInt("opacity", 0)] + " %"
        };
    }

    static String layout(Context context) {
        SharedPreferences p = prefs(context);
        int corner = enabled(context) ? p.getInt("corner", 0) : -1;
        return "window.familieClockSpace && familieClockSpace(" + corner + "," +
                SIZES[p.getInt("size", 0)] + ")";
    }

    static void settings(Activity activity, Runnable onChange) {
        SharedPreferences p = prefs(activity);
        ArrayAdapter<String> rows = new ArrayAdapter<>(activity, android.R.layout.simple_list_item_1,
                labels(activity));
        AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle("Skærmur · Tryk OK for at ændre")
                .setAdapter(rows, null)
                .setNegativeButton("Luk", null).create();
        dialog.show();
        // Keep focus on the row while the viewer tries different values.
        dialog.getListView().setOnItemClickListener((parent, view, position, id) -> {
            if (position == 0 && !Settings.canDrawOverlays(activity)) {
                p.edit().putBoolean("enabled", true).apply();
                dialog.dismiss();
                requestPermission(activity);
                return;
            }
            SharedPreferences.Editor edit = p.edit();
            switch (position) {
                case 0: edit.putBoolean("enabled", !p.getBoolean("enabled", true)); break;
                case 1: edit.putInt("corner", (p.getInt("corner", 0) + 1) % CORNERS.length); break;
                case 2: edit.putInt("size", (p.getInt("size", 0) + 1) % SIZES.length); break;
                case 3: edit.putInt("opacity", (p.getInt("opacity", 0) + 1) % OPACITY.length); break;
            }
            edit.apply();
            sync(activity);
            onChange.run();
            dialog.getListView().setAdapter(new ArrayAdapter<>(activity,
                    android.R.layout.simple_list_item_1, labels(activity)));
            dialog.getListView().setSelection(position);
        });
    }

    private static void requestPermission(Activity activity) {
        Intent permission = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + activity.getPackageName()));
        if (permission.resolveActivity(activity.getPackageManager()) == null) permission.setData(null);
        try {
            activity.startActivity(permission);
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(activity, "Tillad Familie at vise over andre apps i TV-indstillingerne",
                    Toast.LENGTH_LONG).show();
        }
    }
}
