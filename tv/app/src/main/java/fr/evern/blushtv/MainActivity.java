package fr.evern.blushtv;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Blush pour Android TV : une fenêtre plein écran sur le Blush du PC.
 * Toute l'interface vient du PC (mode télé de Blush), l'appli se charge de trouver le PC sur le réseau,
 * de transmettre les touches de la télécommande et de garder l'écran allumé.
 */
public class MainActivity extends Activity {
    private static final int PORT = 8686;
    private static final String SETUP = "file:///android_asset/setup.html";

    private WebView web;
    private FrameLayout root;
    private SharedPreferences prefs;
    private String server;
    private boolean onSetup = true;
    private long lastBack = 0;
    private View customView;
    private WebChromeClient.CustomViewCallback customCb;
    private volatile boolean scanning = false;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences("blush", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(14, 10, 13));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(14, 10, 13));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        immersive();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " BlushTV/" + versionName());
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.addJavascriptInterface(new Bridge(), "BlushTV");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return false;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                // le PC est éteint, Blush est fermé ou l'adresse a changé : retour à l'écran de recherche
                if (r.isForMainFrame() && !onSetup) showSetup("offline");
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                v.requestFocus();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback cb) {
                if (customView != null) { cb.onCustomViewHidden(); return; }
                customView = view; customCb = cb;
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                root.removeView(customView);
                customView = null;
                web.setVisibility(View.VISIBLE);
                if (customCb != null) customCb.onCustomViewHidden();
                customCb = null;
                web.requestFocus();
            }
        });

        server = prefs.getString("server", null);
        if (server == null) showSetup("first"); else open(server);
    }

    private String versionName() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "1"; }
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private void open(String url) {
        onSetup = false;
        web.loadUrl(url);
    }

    private void showSetup(String why) {
        onSetup = true;
        web.loadUrl(SETUP + "#" + why);
    }

    private void js(final String code) {
        web.post(new Runnable() { @Override public void run() { web.evaluateJavascript(code, null); } });
    }

    private static String q(String s) {
        return "'" + String.valueOf(s).replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ").replace("\r", " ") + "'";
    }

    /** Fonctions offertes aux pages : l'écran de recherche, et Blush lui-même (bouton « Changer de PC »). */
    private class Bridge {
        @JavascriptInterface
        public void scan() {
            if (scanning) return;
            scanning = true;
            new Thread(new Runnable() { @Override public void run() { doScan(); } }).start();
        }

        @JavascriptInterface
        public void connect(final String address) {
            new Thread(new Runnable() { @Override public void run() {
                final String base = normalize(address);
                final String name = base == null ? null : ping(base, 2500);
                runOnUiThread(new Runnable() { @Override public void run() {
                    if (name == null) { js("window.onConnectFail && onConnectFail()"); return; }
                    server = base + "/";
                    prefs.edit().putString("server", server).apply();
                    open(server);
                }});
            }}).start();
        }

        @JavascriptInterface
        public void reset() {
            runOnUiThread(new Runnable() { @Override public void run() {
                prefs.edit().remove("server").apply();
                server = null;
                showSetup("change");
            }});
        }

        @JavascriptInterface
        public String saved() { return server == null ? "" : server; }

        @JavascriptInterface
        public void retry() {
            runOnUiThread(new Runnable() { @Override public void run() { if (server != null) open(server); } });
        }

        @JavascriptInterface
        public void quit() { runOnUiThread(new Runnable() { @Override public void run() { finish(); } }); }

        @JavascriptInterface
        public String version() { return versionName(); }
    }

    private static String normalize(String a) {
        if (a == null) return null;
        String s = a.trim();
        if (s.isEmpty()) return null;
        if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://" + s;
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        try {
            Uri u = Uri.parse(s);
            if (u.getHost() == null) return null;
            if (u.getPort() == -1 && s.startsWith("http://")) s = s + ":" + PORT;
            return s;
        } catch (Exception e) { return null; }
    }

    /** Demande à l'adresse si c'est bien un Blush ; renvoie le nom du PC, ou null. */
    private static String ping(String base, int timeout) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/blush-ping").openConnection();
            c.setConnectTimeout(timeout); c.setReadTimeout(timeout); c.setUseCaches(false);
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[1024]; int n;
            while ((n = in.read(buf)) > 0 && out.size() < 4096) out.write(buf, 0, n);
            String body = out.toString("UTF-8");
            if (!body.contains("\"app\":\"blush\"")) return null;
            int i = body.indexOf("\"name\":\"");
            if (i < 0) return "PC";
            int j = body.indexOf('"', i + 8);
            return j > i ? body.substring(i + 8, j) : "PC";
        } catch (Exception e) {
            return null;
        } finally { if (c != null) c.disconnect(); }
    }

    private static List<String> prefixes() {
        List<String> out = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface ni : Collections.list(nis)) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    String ip = a.getHostAddress();
                    String p = ip.substring(0, ip.lastIndexOf('.') + 1);
                    if (!out.contains(p)) out.add(p);
                }
            }
        } catch (Exception e) { /* pas de réseau */ }
        return out;
    }

    /** Cherche les PC qui font tourner Blush sur le même réseau que la télé. */
    private void doScan() {
        final List<String> found = Collections.synchronizedList(new ArrayList<String>());
        try {
            List<String> pre = prefixes();
            if (pre.isEmpty()) { js("window.onScanDone && onScanDone([], true)"); return; }
            ExecutorService pool = Executors.newFixedThreadPool(48);
            for (final String p : pre) {
                for (int i = 1; i < 255; i++) {
                    final String ip = p + i;
                    pool.execute(new Runnable() { @Override public void run() {
                        Socket s = new Socket();
                        try { s.connect(new InetSocketAddress(ip, PORT), 450); } catch (Exception e) { return; } finally { try { s.close(); } catch (Exception e) { /* rien */ } }
                        String name = ping("http://" + ip + ":" + PORT, 2000);
                        if (name != null) {
                            found.add("{url:" + q("http://" + ip + ":" + PORT) + ",name:" + q(name) + ",ip:" + q(ip) + "}");
                            js("window.onScanFound && onScanFound({url:" + q("http://" + ip + ":" + PORT) + ",name:" + q(name) + ",ip:" + q(ip) + "})");
                        }
                    }});
                }
            }
            pool.shutdown();
            pool.awaitTermination(25, TimeUnit.SECONDS);
        } catch (Exception e) { /* on rend ce qu'on a */ } finally {
            scanning = false;
            StringBuilder sb = new StringBuilder("[");
            synchronized (found) { for (int i = 0; i < found.size(); i++) { if (i > 0) sb.append(','); sb.append(found.get(i)); } }
            sb.append(']');
            js("window.onScanDone && onScanDone(" + sb + ", false)");
        }
    }

    private void key(String k) {
        js("(function(){var t=document.activeElement&&document.activeElement!==document.body?document.activeElement:document;t.dispatchEvent(new KeyboardEvent('keydown',{key:" + q(k) + ",bubbles:true,cancelable:true}));})()");
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int c = e.getKeyCode();
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        if (c == KeyEvent.KEYCODE_BACK || c == KeyEvent.KEYCODE_ESCAPE) {
            if (down && e.getRepeatCount() == 0) back();
            return true;
        }
        if (onSetup) return super.dispatchKeyEvent(e);
        String k = null;
        if (c == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || c == KeyEvent.KEYCODE_MEDIA_PLAY || c == KeyEvent.KEYCODE_MEDIA_PAUSE) k = "MediaPlayPause";
        else if (c == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD || c == KeyEvent.KEYCODE_MEDIA_NEXT) k = "MediaFastForward";
        else if (c == KeyEvent.KEYCODE_MEDIA_REWIND || c == KeyEvent.KEYCODE_MEDIA_PREVIOUS) k = "MediaRewind";
        else if (c == KeyEvent.KEYCODE_MEDIA_STOP) k = "GoBack";
        if (k != null) { if (down) key(k); return true; }
        return super.dispatchKeyEvent(e);
    }

    private void back() {
        if (customView != null) { js("document.exitFullscreen&&document.exitFullscreen()"); return; }
        if (onSetup) { exitTwice(); return; }
        // Blush dit s'il a fermé quelque chose (lecteur, fiche, menu) ; sinon on est à l'accueil et Retour quitte l'appli
        web.evaluateJavascript("(function(){try{return window.__blushBack?!!window.__blushBack():false}catch(e){return false}})()", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) exitTwice(); }
        });
    }

    private void exitTwice() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 2500) { finish(); return; }
        lastBack = now;
        Toast.makeText(this, "Appuie encore sur Retour pour quitter Blush", Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (!onSetup) js("(function(){var v=document.querySelector('video');if(v&&!v.paused)v.pause();})()");
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        immersive();
        web.requestFocus();
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) immersive();
    }

    @Override
    protected void onDestroy() {
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
