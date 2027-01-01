package com.gorkemyorulmaz.jarvis;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.role.RoleManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.IBinder;
import android.os.Process;
import android.os.StatFs;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * J.A.R.V.I.S. Tam Ekran Yerel Android 17 Uygulaması.
 * Durum çubuğu güvenli boşluğu (WindowInsets), Android 17 akıllı Geri tuşu (modal kapat + çift geri çıkış),
 * Medya sesi kilidi (STREAM_MUSIC), kamera, mikrofon, Jarvis Lens ve Yüzen Küre yerleşik gelir.
 */
public class MainActivity extends Activity {
    public static final String JARVIS_URL = "https://jarvis-gorkem.cloud.run";
    public static final String JARVIS_HOST = "jarvis-gorkem.cloud.run";
    public static final String EXTRA_AC_URL = "jarvis_ac_url";
    public static final String PREFS = "jarvis_prefs";
    public static final String KEY_COMPANION = "companion_key";
    private static final int REQ_PERM = 7702;
    private static final int REQ_FILE = 7703;
    private static final int REQ_ROLE_ASSIST = 7011;

    private FrameLayout kokKapsayici;
    private WebView webView;
    private View tamEkranVideo;
    private WebChromeClient.CustomViewCallback tamEkranCb;
    private ValueCallback<Uri[]> dosyaSecimCb;
    private PermissionRequest bekleyenWebIzin;
    private SpeechRecognizer speechRecognizer;
    private volatile String aktifUrl = "";
    private long sonGeriBasmaMs = 0L;
    private Object geriCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        medyaSesModunuZorla();
        getWindow().setStatusBarColor(Color.parseColor("#030A14"));
        getWindow().setNavigationBarColor(Color.parseColor("#030A14"));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                WindowInsetsController wic = getWindow().getInsetsController();
                if (wic != null) {
                    // Koyu arka plan üstünde beyaz/okunaklı durum çubuğu ikonları
                    wic.setSystemBarsAppearance(
                            0,
                            WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                    );
                }
            } catch (Exception ignored) {}
        }
        // Android 13-17 Predictive Back: Geri tuşu önce açık pencere/modali kapatır, sonra çift basışla çıkar!
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                OnBackInvokedCallback cb = this::geriTusunuIsle;
                geriCallback = cb;
                getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb);
            } catch (Exception ignored) {}
        }

        intentIsle(getIntent());
        ekraniGoster();
    }

    /**
     * Android 15-17 zorunlu edge-to-edge düzeltmesi:
     * WebView'ı saat / durum çubuğu ve Samsung bildirim-kontrol paneli çekme bölgesinin güvenli ALTINA alır,
     * böylece üstteki '✕' kapat ve menü butonlarına rahatça dokunulabilir!
     */
    private void sistemCubuguBoslugunuUygula(View view) {
        final int ekstraUst = dp(10);
        view.setOnApplyWindowInsetsListener((v, insets) -> {
            int l = 0, t = 0, r = 0, b = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()
                );
                l = bars.left;
                t = bars.top;
                r = bars.right;
                b = bars.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft();
                t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight();
                b = insets.getSystemWindowInsetBottom();
            }
            // Durum çubuğu yüksekliği + 10dp tampon: Samsung üst kontrol/bildirim paneli kapat tuşunu çalmaz!
            v.setPadding(l, t + ekstraUst, r, b);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();
        });
        view.requestApplyInsets();
    }

    @Override
    protected void onResume() {
        super.onResume();
        medyaSesModunuZorla();
    }

    /** Görüşme sesi (MODE_IN_COMMUNICATION) kilidini kırıp sesi her zaman Medya Sesi'ne (STREAM_MUSIC) sabitler. */
    private void medyaSesModunuZorla() {
        try {
            setVolumeControlStream(AudioManager.STREAM_MUSIC);
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null) {
                if (am.getMode() != AudioManager.MODE_NORMAL) {
                    am.setMode(AudioManager.MODE_NORMAL);
                }
                am.setSpeakerphoneOn(false);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
            medyaSesModunuZorla();
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null) {
                am.adjustStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        keyCode == KeyEvent.KEYCODE_VOLUME_UP ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER,
                        AudioManager.FLAG_SHOW_UI
                );
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intentIsle(intent)) {
            ekraniGoster();
        }
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && geriCallback instanceof OnBackInvokedCallback) {
            try {
                getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) geriCallback);
            } catch (Exception ignored) {}
            geriCallback = null;
        }
        sesDinlemeyiDurdur();
        medyaSesModunuZorla();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private boolean intentIsle(Intent intent) {
        if (intent == null) return false;
        Uri data = intent.getData();
        if (data != null && "jarvis".equals(data.getScheme()) && "eslestir".equals(data.getHost())) {
            String key = data.getQueryParameter("key");
            if (key != null && key.length() >= 16) {
                getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_COMPANION, key.trim()).apply();
                Toast.makeText(this, "✓ J.A.R.V.I.S. bağlandı! Artık tam uygulama olarak açılıyor.", Toast.LENGTH_SHORT).show();
                return true;
            }
        }
        String ozel = intent.getStringExtra(EXTRA_AC_URL);
        if (ozel != null && ozel.contains("eslestir=1")) {
            tekSeferlikGoogleBagla();
            return false;
        }
        return false;
    }

    private String eslesmeAnahtari() {
        return getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_COMPANION, "").trim();
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private void ekraniGoster() {
        if (eslesmeAnahtari().isEmpty()) {
            kurulumEkraniniKur();
        } else {
            uygulamaEkraniniKur();
        }
    }

    /** Yalnızca ilk kurulumda (hesap henüz bağlı değilse) tek seferlik görünür. */
    private void kurulumEkraniniKur() {
        LinearLayout kok = new LinearLayout(this);
        kok.setOrientation(LinearLayout.VERTICAL);
        kok.setGravity(Gravity.CENTER);
        kok.setBackgroundColor(Color.parseColor("#030A14"));
        kok.setPadding(dp(28), dp(28), dp(28), dp(28));

        LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        kart.setGravity(Gravity.CENTER_HORIZONTAL);
        kart.setPadding(dp(28), dp(28), dp(28), dp(28));
        GradientDrawable kartBg = new GradientDrawable();
        kartBg.setColor(Color.parseColor("#071525"));
        kartBg.setCornerRadius(dp(18));
        kartBg.setStroke(dp(1), Color.argb(175, 56, 232, 255));
        kart.setBackground(kartBg);

        KureGorunumu kure = new KureGorunumu(this);
        LinearLayout.LayoutParams kLp = new LinearLayout.LayoutParams(dp(104), dp(104));
        kLp.bottomMargin = dp(16);
        kart.addView(kure, kLp);

        TextView t1 = new TextView(this);
        t1.setText("J.A.R.V.I.S.");
        t1.setTextColor(Color.rgb(56, 232, 255));
        t1.setTextSize(23f);
        t1.setLetterSpacing(0.18f);
        t1.setGravity(Gravity.CENTER);
        kart.addView(t1);

        TextView t2 = new TextView(this);
        t2.setText("Görkem Yorulmaz · Tam Ekran Android 17 Uygulaması");
        t2.setTextColor(Color.argb(200, 210, 245, 255));
        t2.setTextSize(13f);
        t2.setGravity(Gravity.CENTER);
        t2.setPadding(0, dp(6), 0, dp(14));
        kart.addView(t2);

        TextView t3 = new TextView(this);
        t3.setText("İlk kurulum için Google hesabını yalnızca 1 kez onayla. Sonrasında tarayıcı bir daha hiç açılmayacak; Jarvis doğrudan tam ekran uygulama olarak çalışacak.");
        t3.setTextColor(Color.argb(190, 155, 225, 255));
        t3.setTextSize(13f);
        t3.setGravity(Gravity.CENTER);
        t3.setPadding(0, 0, 0, dp(20));
        kart.addView(t3);

        Button baglaBtn = new Button(this);
        baglaBtn.setText("🔗 Google Hesabınla Giriş Yap (Tek Seferlik)");
        baglaBtn.setTextSize(15f);
        baglaBtn.setAllCaps(false);
        baglaBtn.setTextColor(Color.WHITE);
        baglaBtn.setPadding(dp(20), dp(14), dp(20), dp(14));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(195, 14, 165, 233));
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), Color.rgb(56, 232, 255));
        baglaBtn.setBackground(bg);
        baglaBtn.setOnClickListener(v -> tekSeferlikGoogleBagla());
        kart.addView(baglaBtn, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        int kartW = Math.min(dp(440), (int) (getResources().getDisplayMetrics().widthPixels * 0.92f));
        kok.addView(kart, new LinearLayout.LayoutParams(kartW, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(kok);
    }

    /** Asıl tam ekran yerel Jarvis uygulaması (tarayıcı yok, adres çubuğu yok). */
    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void uygulamaEkraniniKur() {
        if (webView != null) {
            webView.reload();
            return;
        }
        temelIzinleriIste();

        kokKapsayici = new FrameLayout(this);
        kokKapsayici.setBackgroundColor(Color.parseColor("#030A14"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#030A14"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new JarvisKopru(), "JarvisAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                aktifUrl = url != null ? url : "";
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                aktifUrl = url != null ? url : "";
                CookieManager.getInstance().flush();
                super.onPageFinished(view, url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme();
                if ("jarvis".equals(scheme)) {
                    if ("eslestir".equals(uri.getHost())) {
                        String key = uri.getQueryParameter("key");
                        if (key != null && key.length() >= 16) {
                            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_COMPANION, key.trim()).apply();
                        }
                    }
                    return true;
                }
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
                if (host.contains("accounts.google.com")) {
                    tekSeferlikGoogleBagla();
                    return true;
                }
                if (host.equals(JARVIS_HOST) || host.endsWith(".cloud.run") || host.endsWith(".run.app")
                        || host.contains("youtube.com") || host.contains("youtu.be") || host.contains("tvgarden.world")) {
                    return false; // Uygulama içinde aç
                }
                // Dış bağlantılar gerekirse sistemle açılsın
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) {}
                    return true;
                }
                return false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    Toast.makeText(MainActivity.this, "Bağlantı kesildi, yeniden deneniyor…", Toast.LENGTH_SHORT).show();
                    view.postDelayed(() -> {
                        if (webView != null) webView.reload();
                    }, 2500);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                Uri origin = request.getOrigin();
                if (origin == null || !JARVIS_HOST.equalsIgnoreCase(origin.getHost())) {
                    request.deny();
                    return;
                }
                runOnUiThread(() -> {
                    List<String> eksik = new ArrayList<>();
                    for (String r : request.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)
                                && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                            eksik.add(Manifest.permission.CAMERA);
                        }
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)
                                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                            eksik.add(Manifest.permission.RECORD_AUDIO);
                        }
                    }
                    if (eksik.isEmpty()) {
                        request.grant(request.getResources());
                    } else {
                        bekleyenWebIzin = request;
                        requestPermissions(eksik.toArray(new String[0]), REQ_PERM);
                    }
                });
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (tamEkranVideo != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                tamEkranVideo = view;
                tamEkranCb = callback;
                kokKapsayici.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            }

            @Override
            public void onHideCustomView() {
                if (tamEkranVideo != null) {
                    kokKapsayici.removeView(tamEkranVideo);
                    tamEkranVideo = null;
                }
                if (tamEkranCb != null) {
                    tamEkranCb.onCustomViewHidden();
                    tamEkranCb = null;
                }
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback, FileChooserParams params) {
                if (dosyaSecimCb != null) dosyaSecimCb.onReceiveValue(null);
                dosyaSecimCb = filePathCallback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                    return true;
                } catch (Exception e) {
                    dosyaSecimCb = null;
                    return false;
                }
            }
        });

        kokKapsayici.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(kokKapsayici);
        sistemCubuguBoslugunuUygula(kokKapsayici);
        webView.loadUrl(JARVIS_URL);
    }

    private void temelIzinleriIste() {
        List<String> eksik = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            eksik.add(Manifest.permission.RECORD_AUDIO);
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            eksik.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            eksik.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!eksik.isEmpty()) {
            requestPermissions(eksik.toArray(new String[0]), REQ_PERM);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERM && bekleyenWebIzin != null) {
            try {
                bekleyenWebIzin.grant(bekleyenWebIzin.getResources());
            } catch (Exception ignored) {}
            bekleyenWebIzin = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE && dosyaSecimCb != null) {
            Uri[] sonuc = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            dosyaSecimCb.onReceiveValue(sonuc);
            dosyaSecimCb = null;
        } else if (requestCode == REQ_ROLE_ASSIST) {
            if (resultCode == RESULT_OK) {
                Toast.makeText(this, "✓ J.A.R.V.I.S. artık Varsayılan Dijital Asistan! Samsung'da Yan (Güç) Tuşunu 'Dijital asistan' yap!", Toast.LENGTH_LONG).show();
            } else {
                Toast.makeText(this, "Dijital asistan uygulaması → J.A.R.V.I.S. seç!", Toast.LENGTH_LONG).show();
                try {
                    startActivity(new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS));
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)); } catch (Exception ignored) {}
                }
            }
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        geriTusunuIsle();
    }

    /**
     * Akıllı Geri Tuşu:
     * 1) Tam ekran video açıksa kapatır
     * 2) J.A.R.V.I.S. içinde açık modal / modül / kamera / çekmece varsa onu kapatır (uygulamadan ÇIKMAZ!)
     * 3) WebView geçmişi varsa geri gider
     * 4) Ana ekrandayken yanlışlıkla çıkışı önlemek için 2 saniye içinde 2 kez Geri'ye basılmasını ister.
     */
    private void geriTusunuIsle() {
        if (tamEkranVideo != null) {
            if (tamEkranCb != null) tamEkranCb.onCustomViewHidden();
            if (kokKapsayici != null) kokKapsayici.removeView(tamEkranVideo);
            tamEkranVideo = null;
            tamEkranCb = null;
            return;
        }
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){ try { return typeof window.__jarvisBack === 'function' && !!window.__jarvisBack(); } catch(e){ return false; } })()",
                    val -> runOnUiThread(() -> {
                        if ("true".equals(val)) {
                            sonGeriBasmaMs = 0L;
                            return;
                        }
                        if (webView != null && webView.canGoBack()) {
                            webView.goBack();
                            return;
                        }
                        long simdi = SystemClock.uptimeMillis();
                        if (simdi - sonGeriBasmaMs < 2200L) {
                            sonGeriBasmaMs = 0L;
                            moveTaskToBack(true);
                        } else {
                            sonGeriBasmaMs = simdi;
                            Toast.makeText(MainActivity.this, "Çıkmak için tekrar Geri'ye bas", Toast.LENGTH_SHORT).show();
                        }
                    })
            );
            return;
        }
        moveTaskToBack(true);
    }

    /** Yüzen Jarvis Küresi servisini açar/kapatır. */
    private void kureyiDegistirIc() {
        if (JarvisKureServisi.calisiyor) {
            stopService(new Intent(this, JarvisKureServisi.class));
            Toast.makeText(this, "Yüzen Jarvis Küresi kapatıldı.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Listeden Jarvis'i bulup 'Diğer uygulamaların üzerinde göster' iznini aç.", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            return;
        }
        temelIzinleriIste();
        startForegroundService(new Intent(this, JarvisKureServisi.class));
        Toast.makeText(this, "✓ Yüzen Jarvis Küresi aktif! İstediğin uygulamaya geçebilirsin.", Toast.LENGTH_SHORT).show();
        moveTaskToBack(true);
    }

    /** Yerel Android SpeechRecognizer (uygulama içi Konuş butonu yedeği). */
    private void sesDinlemeyiBaslat() {
        sesDinlemeyiDurdurIc(false);
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_PERM);
            jsCagir("onError", "Mikrofon izni gerekli");
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            jsCagir("onError", "Ses tanıma servisi bulunamadı");
            return;
        }
        final String[] sonKismi = new String[]{""};
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) {}
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rmsdB) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onError(int error) {
                if ((error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                        && !sonKismi[0].isEmpty()) {
                    jsCagir("onFinal", sonKismi[0]);
                    jsCagir("onEnd", null);
                } else if (error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                    jsCagir("onError", "ses-hata-" + error);
                } else {
                    jsCagir("onEnd", null);
                }
                sesDinlemeyiDurdurIc(false);
            }
            @Override public void onResults(Bundle results) {
                ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String duyulan = (list != null && !list.isEmpty()) ? list.get(0).trim() : "";
                if (duyulan.isEmpty()) duyulan = sonKismi[0];
                if (!duyulan.isEmpty()) jsCagir("onFinal", duyulan);
                jsCagir("onEnd", null);
                sesDinlemeyiDurdurIc(false);
            }
            @Override public void onPartialResults(Bundle partial) {
                ArrayList<String> list = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list != null && !list.isEmpty()) {
                    String s = list.get(0).trim();
                    if (!s.isEmpty()) {
                        sonKismi[0] = s;
                        jsCagir("onInterim", s);
                    }
                }
            }
            @Override public void onEvent(int eventType, Bundle params) {}
        });

        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "tr-TR");
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1400L);
        speechRecognizer.startListening(i);
    }

    private void sesDinlemeyiDurdur() {
        sesDinlemeyiDurdurIc(true);
    }

    private void sesDinlemeyiDurdurIc(boolean bildir) {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        if (bildir) jsCagir("onEnd", null);
    }

    private void jsCagir(String metod, String arg) {
        if (webView == null) return;
        final String js = arg == null
                ? "window.__jarvisSes && window.__jarvisSes." + metod + " && window.__jarvisSes." + metod + "();"
                : "window.__jarvisSes && window.__jarvisSes." + metod + " && window.__jarvisSes." + metod + "(" + JSONObject.quote(arg) + ");";
        webView.post(() -> {
            if (webView != null) webView.evaluateJavascript(js, null);
        });
    }

    private void dosyaKaydetIc(String dosyaAdi, String base64Veri) {
        try {
            String temizAd = (dosyaAdi == null || dosyaAdi.trim().isEmpty()) ? "jarvis-sunum.pptx" : dosyaAdi.replaceAll("[^a-zA-Z0-9._çğıöşüÇĞİÖŞÜ-]", "_");
            byte[] bytes = Base64.decode(base64Veri, Base64.DEFAULT);
            String mime = "application/octet-stream";
            String lowAd = temizAd.toLowerCase();
            if (lowAd.endsWith(".png")) mime = "image/png";
            else if (lowAd.endsWith(".jpg") || lowAd.endsWith(".jpeg")) mime = "image/jpeg";
            else if (lowAd.endsWith(".mp3")) mime = "audio/mpeg";
            else if (lowAd.endsWith(".pptx")) mime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.Downloads.DISPLAY_NAME, temizAd);
                cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Jarvis");
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri != null) {
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os != null) os.write(bytes);
                    }
                }
            } else {
                File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Jarvis");
                if (!dir.exists()) dir.mkdirs();
                try (FileOutputStream fos = new FileOutputStream(new File(dir, temizAd))) {
                    fos.write(bytes);
                }
            }
            Toast.makeText(this, "✓ İndirilenler/Jarvis klasörüne kaydedildi: " + temizAd, Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Dosya kaydedilemedi: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void tekSeferlikGoogleBagla() {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(JARVIS_URL + "/?eslestir=1"));
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", (IBinder) null);
        i.putExtras(extras);
        i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xFF040B14);
        i.putExtra("androidx.browser.customtabs.extra.COLOR_SCHEME", 2);
        startActivity(i);
    }

    private void kureServisineGonder(String action, String mod, String gorev) {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Önce 'Diğer uygulamaların üzerinde göster' iznini aç.", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            return;
        }
        temelIzinleriIste();
        Intent svc = new Intent(this, JarvisKureServisi.class);
        svc.setAction(action);
        if (mod != null) svc.putExtra(JarvisKureServisi.EXTRA_MOD, mod);
        if (gorev != null) svc.putExtra(JarvisKureServisi.EXTRA_GOREV, gorev);
        startForegroundService(svc);
        moveTaskToBack(true);
    }

    /** Jarvis WebView ile Android yerel özellikleri arasındaki güvenli köprü (Mark VII). */
    private final class JarvisKopru {
        @JavascriptInterface
        public String anahtarAl() {
            try {
                Uri u = Uri.parse(aktifUrl);
                if (u != null && "https".equalsIgnoreCase(u.getScheme()) && JARVIS_HOST.equalsIgnoreCase(u.getHost())) {
                    return eslesmeAnahtari();
                }
            } catch (Exception ignored) {}
            return "";
        }

        @JavascriptInterface
        public void kureyiDegistir() {
            runOnUiThread(MainActivity.this::kureyiDegistirIc);
        }

        @JavascriptInterface
        public void lensBaslat() {
            runOnUiThread(() -> kureServisineGonder(JarvisKureServisi.ACTION_LENS_BASLAT, null, null));
        }

        @JavascriptInterface
        public void canliCevirBaslat(String mod) {
            runOnUiThread(() -> kureServisineGonder(JarvisKureServisi.ACTION_CEVIR_BASLAT, mod, null));
        }

        @JavascriptInterface
        public void oyunAjanBaslat(String mod, String gorev) {
            runOnUiThread(() -> kureServisineGonder(JarvisKureServisi.ACTION_OYUN_AJAN_BASLAT, mod, gorev));
        }

        @JavascriptInterface
        public void uygulamaAc(String ad) {
            runOnUiThread(() -> {
                boolean ok = JarvisErisimServisi.uygulamaAcGenel(MainActivity.this, ad);
                if (!ok) Toast.makeText(MainActivity.this, "Uygulama bulunamadı: " + ad, Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface
        public boolean ayarAc(String ayar) {
            final boolean[] sonuc = new boolean[]{false};
            runOnUiThread(() -> {
                boolean ok = JarvisErisimServisi.sistemAyariAc(MainActivity.this, ayar);
                sonuc[0] = ok;
                if (!ok) Toast.makeText(MainActivity.this, "Ayar açılamadı: " + ayar, Toast.LENGTH_SHORT).show();
            });
            return true;
        }

        @JavascriptInterface
        public boolean asistanAktifMi() {
            if (Build.VERSION.SDK_INT >= 29) {
                try {
                    RoleManager rm = getSystemService(RoleManager.class);
                    return rm != null && rm.isRoleHeld(RoleManager.ROLE_ASSISTANT);
                } catch (Exception ignored) {}
            }
            return false;
        }

        @JavascriptInterface
        public void sesMedyaModu() {
            runOnUiThread(MainActivity.this::medyaSesModunuZorla);
        }

        @JavascriptInterface
        public void sesDinleBaslat() {
            runOnUiThread(MainActivity.this::sesDinlemeyiBaslat);
        }

        @JavascriptInterface
        public void sesDinleDurdur() {
            runOnUiThread(() -> {
                MainActivity.this.sesDinlemeyiDurdur();
                MainActivity.this.medyaSesModunuZorla();
            });
        }

        @JavascriptInterface
        public void dosyaKaydet(String dosyaAdi, String base64Veri) {
            runOnUiThread(() -> dosyaKaydetIc(dosyaAdi, base64Veri));
        }

        @JavascriptInterface
        public void asistanAyarAc() {
            runOnUiThread(() -> {
                boolean tutuyor = false;
                if (Build.VERSION.SDK_INT >= 29) {
                    try {
                        RoleManager rm = getSystemService(RoleManager.class);
                        tutuyor = rm != null && rm.isRoleHeld(RoleManager.ROLE_ASSISTANT);
                    } catch (Exception ignored) {}
                }
                String durum = tutuyor
                        ? "✅ Varsayılan Dijital Asistan: J.A.R.V.I.S.\n\n"
                        : "⚠️ Varsayılan Dijital Asistan henüz Jarvis değil.\n\n";
                String aciklama = durum
                        + "ÖNEMLİ SAMSUNG NOTU:\n"
                        + "Samsung One UI, Ana Ekran tuşuna basılı tutmayı SADECE Google 'Daire İçine Al' için kilitlemiştir — hiçbir üçüncü parti asistanı oraya bağlatmaz!\n\n"
                        + "Jarvis'i gerçek asistan olarak her yerden açmak için:\n"
                        + "1️⃣ 'Varsayılan Asistanı Jarvis Yap' → Dijital asistan uygulaması → J.A.R.V.I.S. seç.\n"
                        + "2️⃣ Ayarlar → Gelişmiş özellikler → Yan tuş → Uzun basma → 'Dijital asistan' seç (artık GÜÇ TUŞUNA basılı tutunca her yerden Jarvis açılır!).\n"
                        + "3️⃣ İstersen üst hızlı ayar paneline 'J.A.R.V.I.S.' karosunu da ekleyebilirsin!";

                new android.app.AlertDialog.Builder(MainActivity.this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                        .setTitle("⚡ Samsung Asistan Kurulumu → Jarvis")
                        .setMessage(aciklama)
                        .setPositiveButton("1️⃣ Asistanı Jarvis Yap", (d, w) -> {
                            if (Build.VERSION.SDK_INT >= 29) {
                                try {
                                    RoleManager rm = getSystemService(RoleManager.class);
                                    if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_ASSISTANT) && !rm.isRoleHeld(RoleManager.ROLE_ASSISTANT)) {
                                        startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_ASSISTANT), REQ_ROLE_ASSIST);
                                        return;
                                    }
                                } catch (Exception ignored) {}
                            }
                            try {
                                startActivity(new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS));
                            } catch (Exception e) {
                                try { startActivity(new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)); } catch (Exception ignored) {}
                            }
                        })
                        .setNeutralButton("2️⃣ Yan Tuş Ayarını Aç", (d, w) -> {
                            Toast.makeText(MainActivity.this, "Gelişmiş özellikler → Yan tuş → Uzun basma → Dijital asistan!", Toast.LENGTH_LONG).show();
                            JarvisErisimServisi.sistemAyariAc(MainActivity.this, "genel");
                        })
                        .setNegativeButton("Kapat", null)
                        .show();
            });
        }

        @JavascriptInterface
        public boolean erisimAktifMi() {
            return JarvisErisimServisi.aktif();
        }

        @JavascriptInterface
        public void erisimAyarAc() {
            runOnUiThread(() -> {
                if (JarvisErisimServisi.aktif()) {
                    Toast.makeText(MainActivity.this, "✓ J.A.R.V.I.S. Ekran & Oyun Ajanı AKTİF!", Toast.LENGTH_LONG).show();
                    return;
                }
                Toast.makeText(MainActivity.this, "Yüklü uygulamalar → 'J.A.R.V.I.S. · Ekran & Oyun Ajanı'nı AÇ!", Toast.LENGTH_LONG).show();
                try {
                    startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                } catch (Exception ignored) {}
            });
        }

        private long sonCpuMs = -1;
        private long sonWallMs = -1;
        private int sonCpuYuzde = 18;

        private long sysSayiOku(String yol) {
            try (BufferedReader br = new BufferedReader(new FileReader(yol))) {
                String line = br.readLine();
                return line != null ? Long.parseLong(line.trim()) : -1;
            } catch (Exception e) {
                return -1;
            }
        }

        private int cpuYuzdeOlc(int cekirdek) {
            double toplamOran = 0;
            int okunan = 0;
            for (int i = 0; i < cekirdek; i++) {
                long cur = sysSayiOku("/sys/devices/system/cpu/cpu" + i + "/cpufreq/scaling_cur_freq");
                long max = sysSayiOku("/sys/devices/system/cpu/cpu" + i + "/cpufreq/cpuinfo_max_freq");
                if (cur > 0 && max > 0) {
                    toplamOran += Math.min(1.0, (double) cur / (double) max);
                    okunan++;
                }
            }
            if (okunan > 0) {
                int y = (int) Math.round((toplamOran / okunan) * 100.0);
                sonCpuYuzde = Math.max(4, Math.min(99, y));
                return sonCpuYuzde;
            }
            // Android 17 SELinux sysfs erişimini kapatırsa uygulama + sistem CPU zamanı deltasını ölç
            long nowCpu = Process.getElapsedCpuTime();
            long nowWall = SystemClock.elapsedRealtime();
            if (sonCpuMs >= 0 && nowWall > sonWallMs) {
                double deltaCpu = (double) (nowCpu - sonCpuMs);
                double deltaWall = (double) (nowWall - sonWallMs);
                int y = (int) Math.round((deltaCpu / Math.max(1.0, deltaWall)) * 100.0);
                sonCpuYuzde = Math.max(5, Math.min(98, (sonCpuYuzde * 2 + Math.max(8, y)) / 3));
            }
            sonCpuMs = nowCpu;
            sonWallMs = nowWall;
            return sonCpuYuzde;
        }

        @JavascriptInterface
        public String cihazTelemetriAl() {
            try {
                JSONObject o = new JSONObject();
                String uretici = Build.MANUFACTURER != null ? Build.MANUFACTURER.trim() : "";
                String model = Build.MODEL != null ? Build.MODEL.trim() : "Android";
                String cihazAd = model.toLowerCase().startsWith(uretici.toLowerCase()) ? model : (uretici + " " + model).trim();
                o.put("cihaz", cihazAd);
                o.put("android", "Android " + Build.VERSION.RELEASE);

                int cekirdek = Math.max(1, Runtime.getRuntime().availableProcessors());
                o.put("cekirdek", cekirdek);
                o.put("cpuYuzde", cpuYuzdeOlc(cekirdek));

                ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                if (am != null) {
                    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                    am.getMemoryInfo(mi);
                    double toplamGb = mi.totalMem / 1073741824.0;
                    double kullanilanGb = Math.max(0.0, (mi.totalMem - mi.availMem) / 1073741824.0);
                    double ramYuzde = mi.totalMem > 0 ? (kullanilanGb / toplamGb) * 100.0 : 0.0;
                    o.put("ramToplamGb", Math.round(toplamGb * 10.0) / 10.0);
                    o.put("ramKullanilanGb", Math.round(kullanilanGb * 10.0) / 10.0);
                    o.put("ramYuzde", Math.round(ramYuzde));
                }

                try {
                    StatFs sf = new StatFs(Environment.getDataDirectory().getPath());
                    double dTop = sf.getTotalBytes() / 1073741824.0;
                    double dBos = sf.getAvailableBytes() / 1073741824.0;
                    double dKul = Math.max(0.0, dTop - dBos);
                    o.put("diskToplamGb", Math.round(dTop));
                    o.put("diskKullanilanGb", Math.round(dKul));
                    o.put("diskYuzde", dTop > 0 ? Math.round((dKul / dTop) * 100.0) : 0);
                } catch (Exception ignored) {}

                try {
                    Intent pil = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                    if (pil != null) {
                        int lvl = pil.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                        int scl = pil.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                        int st = pil.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                        int temp = pil.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1);
                        if (lvl >= 0 && scl > 0) o.put("pilYuzde", Math.round((lvl * 100f) / scl));
                        o.put("sarjOluyor", st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL);
                        if (temp > 0) o.put("sicaklikC", Math.round(temp) / 10.0);
                    }
                } catch (Exception ignored) {}

                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }
    }
}
