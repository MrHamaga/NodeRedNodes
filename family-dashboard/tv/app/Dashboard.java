package org.noderednodes.familydashboard;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public final class Dashboard extends Activity {
    private Uri dashboard;
    private WebView web;
    private Button retry;
    private String navigation,watch;
    private LineupDialog lineups;
    private boolean loading, failed;
    private final Runnable timeout = () -> { if (loading) unavailable(); };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        dashboard = Uri.parse(readAsset("dashboard.txt").trim());
        navigation = readAsset("remote.js");
        String catalog=readAsset("football.json");
        if(!MatchAlerts.prefs(this).contains("stars")){
            try {
                String initial=new org.json.JSONObject(catalog).getJSONArray("defaults").toString();
                MatchAlerts.prefs(this).edit().putString("stars",initial).apply();
            } catch(org.json.JSONException bad){throw new IllegalStateException(bad);}
        }
        watch = "window.tvCatalog="+catalog+";"+readAsset("watch.js");
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(13,50,53));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        root.addView(web);
        retry = new Button(this);
        retry.setText("Kan ikke åbne Familie  ·  Prøv igen");
        retry.setOnClickListener(v -> load());
        root.addView(retry, new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                return !dashboard.equals(r.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                Uri u=r.getUrl();
                if ("GET".equals(r.getMethod()) && !r.isForMainFrame()) {
                    String url=u.toString();
                    if (url.equals(dashboard+"/tv-programmes"))
                        return GuideResponse.json(Programmes.data(getApplicationContext()));
                    if (url.equals(dashboard+"/tv-guide/campo") || url.equals(dashboard+"/tv-guide/tvbolden"))
                        return GuideResponse.read(getApplicationContext(),url.endsWith("/campo"));
                }
                String path = u.getEncodedPath();
                if ("https".equals(u.getScheme()) && dashboard.getEncodedAuthority().equals(u.getEncodedAuthority())
                        && path != null && (path.equals("/familie") || path.startsWith("/familie/")
                        || path.equalsIgnoreCase("/SmartSettings"))) return null;
                return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onReceivedError(WebView w, WebResourceRequest r, WebResourceError e) {
                if(r.isForMainFrame()) unavailable();
            }
            @Override public void onReceivedHttpError(WebView w,WebResourceRequest r, WebResourceResponse response) {
                if(r.isForMainFrame()) unavailable();
            }
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon) {
                loading=true;
                w.removeCallbacks(timeout);
                w.postDelayed(timeout,20000);
            }
            @Override public void onPageFinished(WebView w,String url) {
                if(failed || !dashboard.toString().equals(url) || !dashboard.toString().equals(w.getUrl())) return;
                w.evaluateJavascript(navigation, result -> {
                    if(failed || !"true".equals(result)){unavailable();return;}
                    String state="window.tvStars="+MatchAlerts.stars(Dashboard.this)+
                        ";window.tvReminders="+MatchAlerts.reminders(Dashboard.this)+
                        ";window.tvOverlay="+android.provider.Settings.canDrawOverlays(Dashboard.this)+";";
                    w.evaluateJavascript(state+watch, null);
                    loading=false;
                    w.removeCallbacks(timeout);
                    layoutClock();
                    w.requestFocus();
                });
            }
        });
        load();
    }
    private String readAsset(String name) {
        try (InputStream input = getAssets().open(name);
             ByteArrayOutputStream buf = new ByteArrayOutputStream()) {
            byte[] data = new byte[4096];
            for (int n; (n = input.read(data)) != -1;) buf.write(data,0,n);
            return new String(buf.toByteArray(),StandardCharsets.UTF_8);
        } catch (IOException e) { throw new IllegalStateException(e); }
    }

    private void load() {
        failed=false;
        loading=true;
        retry.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(dashboard.toString());
    }
    private void unavailable() {
        loading=false;
        failed=true;
        web.setVisibility(View.INVISIBLE);
        retry.setVisibility(View.VISIBLE);
        retry.requestFocus();
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if(failed)load();
        else web.requestFocus();
    }
    @Override public void onBackPressed() {
        if(failed || loading){finish();return;}
        web.evaluateJavascript("window.familieTv && familieTv.key('Back')",r->{
            if(!"true".equals(r))finish();
        });
    }
    private void footballAction(String result) {
        if (isDestroyed() || !dashboard.toString().equals(web.getUrl())) return;
        String check="!!document.querySelector('#seTv[open]')";
        if(!"\"lineups\"".equals(result))
            check+=" && (window.familieTv.footballProfile ?? !!document.querySelector('#tvFootball[open]'))";
        web.evaluateJavascript(check, value -> {
            if (isDestroyed() || !"true".equals(value) || !dashboard.toString().equals(web.getUrl())) return;
            if("\"lineups\"".equals(result)){
                if(hasWindowFocus()&&!isFinishing()&&(lineups==null||!lineups.isShowing())){
                    lineups=new LineupDialog(this);
                    lineups.setOnDismissListener(dialog->{if(lineups==dialog)lineups=null;});
                    lineups.show();
                }
            }else if(result.startsWith("\"stars:") && result.endsWith("\""))
                MatchAlerts.configure(this,result.substring(7,result.length()-1));
            else if("\"alerts:on\"".equals(result) || "\"alerts:off\"".equals(result))
                MatchAlerts.setReminders(this,"\"alerts:on\"".equals(result));
        });
    }
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if(failed || loading) return super.dispatchKeyEvent(event);
        String action;
        switch(event.getKeyCode()) {
          case KeyEvent.KEYCODE_DPAD_UP: action="Up";break;
          case KeyEvent.KEYCODE_DPAD_DOWN: action="Down";break;
          case KeyEvent.KEYCODE_DPAD_LEFT: action="Left";break;
          case KeyEvent.KEYCODE_DPAD_RIGHT: action="Right";break;
          case KeyEvent.KEYCODE_DPAD_CENTER:
          case KeyEvent.KEYCODE_ENTER:
          case KeyEvent.KEYCODE_NUMPAD_ENTER: action="OK";break;
          default: return super.dispatchKeyEvent(event);
        }
        if(event.getAction()==KeyEvent.ACTION_DOWN && (!action.equals("OK") || event.getRepeatCount()==0)){
            web.evaluateJavascript("familieTv.key('"+action+"')", result -> {
                if("OK".equals(action)&&hasWindowFocus()&&result!=null){
                    if(result.startsWith("\"stars:") || result.startsWith("\"alerts:") || "\"lineups\"".equals(result))footballAction(result);
                }
                if("OK".equals(action) && hasWindowFocus() && result != null &&
                        result.matches("\"watch:[a-z0-9]+\"")) {
                    Watch.launch(this,result.substring(7,result.length()-1));
                }else if("\"dinner\"".equals(result) && hasWindowFocus()){
                    startActivity(new Intent(this, DinnerActivity.class).putExtra("page", dashboard.toString()));
                }else if("\"clock\"".equals(result) && hasWindowFocus()){
                    TvClock.settings(this, this::layoutClock);
                }else if("\"dictation\"".equals(result) && hasWindowFocus()){
                    startActivity(new Intent(this, DictationTest.class));
                }else if("\"microphone\"".equals(result) && hasWindowFocus()){
                    startActivity(new Intent(this, MicrophoneTest.class));
                }else if("\"native\"".equals(result)){
                    web.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_DPAD_CENTER));
                    web.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP,KeyEvent.KEYCODE_DPAD_CENTER));
                }
            });
        }
        return true;
    }
    @Override protected void onPause(){web.onPause();super.onPause();}
    private void layoutClock() {
        if (!loading && !failed && !isDestroyed()) web.evaluateJavascript(TvClock.layout(this), null);
    }
    @Override protected void onResume(){super.onResume();web.onResume();TvClock.sync(this);if(MatchAlerts.enabled(this)&&!MatchAlerts.running)MatchAlerts.sync(this);layoutClock();}
    @Override protected void onDestroy(){if(lineups!=null)lineups.dismiss();web.removeCallbacks(timeout);web.destroy();super.onDestroy();}
}
