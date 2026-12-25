package com.gorkemyorulmaz.jarvis;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Diğer tüm Android uygulamalarının üstünde yüzen Jarvis Küresi servisi (v2.2).
 * Tarayıcıyı açmadan doğrudan uygulama üzerinde sesli dinler, yanıtı ekranda gösterir
 * ve Jarvis'in gerçek Türkçe erkek sesiyle okur!
 */
public class JarvisKureServisi extends Service {
    public static final String KANAL_ID = "jarvis_kure_kanal";
    public static final int BILDIRIM_ID = 4201;
    public static volatile boolean calisiyor = false;

    private WindowManager wm;
    private KureGorunumu kureView;
    private LinearLayout panelView;
    private TextView cevapTxt;
    private EditText girisTxt;
    private Button sesBtn;
    private Button susturBtn;
    private long sonTiklama = 0L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ag = Executors.newSingleThreadExecutor();
    private SpeechRecognizer speechRecognizer;
    private boolean dinliyor = false;
    private MediaPlayer mediaPlayer;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        calisiyor = true;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        bildirimBaslat();
        kureyiEkle();
    }

    @Override
    public void onDestroy() {
        calisiyor = false;
        sesiDurdur();
        dinlemeyiDurdur();
        paneliKapat();
        if (kureView != null) {
            try { wm.removeView(kureView); } catch (Exception ignored) {}
            kureView = null;
        }
        ag.shutdownNow();
        super.onDestroy();
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private String eslesmeAnahtari() {
        SharedPreferences sp = getSharedPreferences(MainActivity.PREFS, MODE_PRIVATE);
        return sp.getString(MainActivity.KEY_COMPANION, "").trim();
    }

    private void bildirimBaslat() {
        NotificationChannel kanal = new NotificationChannel(KANAL_ID, "Jarvis Yüzen Küre", NotificationManager.IMPORTANCE_LOW);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(kanal);

        PendingIntent acIntent = PendingIntent.getActivity(
                this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE
        );
        Notification notif = new Notification.Builder(this, KANAL_ID)
                .setContentTitle("Jarvis Aktif")
                .setContentText("Yüzen küre diğer uygulamaların üstünde doğrudan cevap vermeye hazır.")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(acIntent)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(BILDIRIM_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(BILDIRIM_ID, notif);
        }
    }

    private void kureyiEkle() {
        final int boyut = dp(68);
        final KureGorunumu kure = new KureGorunumu(this);
        final WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                boyut, boyut,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = getResources().getDisplayMetrics().widthPixels - boyut - dp(16);
        params.y = getResources().getDisplayMetrics().heightPixels / 3;

        final int[] ilk = new int[2];
        final float[] dokun = new float[2];
        final boolean[] suruklendi = new boolean[1];

        kure.setOnTouchListener((v, ev) -> {
            switch (ev.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    ilk[0] = params.x;
                    ilk[1] = params.y;
                    dokun[0] = ev.getRawX();
                    dokun[1] = ev.getRawY();
                    suruklendi[0] = false;
                    return true;
                case MotionEvent.ACTION_MOVE:
                    int dx = (int) (ev.getRawX() - dokun[0]);
                    int dy = (int) (ev.getRawY() - dokun[1]);
                    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) suruklendi[0] = true;
                    params.x = ilk[0] + dx;
                    params.y = ilk[1] + dy;
                    try { wm.updateViewLayout(kure, params); } catch (Exception ignored) {}
                    return true;
                case MotionEvent.ACTION_UP:
                    if (suruklendi[0]) {
                        int ekranW = getResources().getDisplayMetrics().widthPixels;
                        params.x = (params.x + boyut / 2 < ekranW / 2) ? dp(12) : (ekranW - boyut - dp(12));
                        try { wm.updateViewLayout(kure, params); } catch (Exception ignored) {}
                    } else {
                        long simdi = System.currentTimeMillis();
                        if (simdi - sonTiklama < 320L) {
                            sonTiklama = 0L;
                            paneliKapat();
                            jarvisTamEkranAc();
                        } else {
                            sonTiklama = simdi;
                            if (panelView != null) paneliKapat();
                            else paneliAc();
                        }
                    }
                    return true;
                default:
                    return false;
            }
        });

        kureView = kure;
        wm.addView(kure, params);
    }

    private Button stilButon(String etiket, boolean vurgu, boolean tehlike, Runnable onTikla) {
        Button b = new Button(this);
        b.setText(etiket);
        b.setTextSize(12f);
        b.setAllCaps(false);
        b.setTextColor(tehlike ? Color.rgb(255, 175, 180) : Color.WHITE);
        b.setPadding(dp(10), dp(7), dp(10), dp(7));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(tehlike ? Color.argb(95, 255, 65, 80) : (vurgu ? Color.argb(165, 14, 165, 233) : Color.argb(60, 56, 232, 255)));
        bg.setCornerRadius(dp(8));
        bg.setStroke(dp(1), tehlike ? Color.argb(175, 255, 95, 100) : Color.argb(165, 56, 232, 255));
        b.setBackground(bg);
        b.setOnClickListener(v -> onTikla.run());
        return b;
    }

    private void paneliAc() {
        paneliKapat();
        if (kureView != null) kureView.setAktif(true);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(244, 5, 16, 30));
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), Color.argb(200, 56, 232, 255));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackground(bg);
        root.setPadding(dp(14), dp(12), dp(14), dp(12));

        // Üst satır: başlık + kapat
        LinearLayout ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.HORIZONTAL);
        ust.setGravity(Gravity.CENTER_VERTICAL);

        TextView baslik = new TextView(this);
        baslik.setText("⚡ JARVİS · CANLI ASİSTAN");
        baslik.setTextColor(Color.rgb(56, 232, 255));
        baslik.setTextSize(12f);
        baslik.setLetterSpacing(0.14f);
        ust.addView(baslik, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        Button gizleBtn = stilButon("—", false, false, this::paneliKapat);
        gizleBtn.setPadding(dp(8), dp(2), dp(8), dp(2));
        LinearLayout.LayoutParams gLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        gLp.rightMargin = dp(6);
        ust.addView(gizleBtn, gLp);

        Button cikBtn = stilButon("✕", false, true, this::stopSelf);
        cikBtn.setPadding(dp(8), dp(2), dp(8), dp(2));
        ust.addView(cikBtn);
        root.addView(ust);

        final String anahtar = eslesmeAnahtari();

        // Cevap kutusu (kaydırılabilir)
        ScrollView scroll = new ScrollView(this);
        GradientDrawable cBg = new GradientDrawable();
        cBg.setColor(Color.argb(165, 2, 10, 20));
        cBg.setCornerRadius(dp(10));
        cBg.setStroke(dp(1), Color.argb(90, 56, 232, 255));
        scroll.setBackground(cBg);
        scroll.setPadding(dp(10), dp(8), dp(10), dp(8));

        cevapTxt = new TextView(this);
        cevapTxt.setTextColor(Color.rgb(230, 248, 255));
        cevapTxt.setTextSize(13.5f);
        cevapTxt.setLineSpacing(dp(3), 1f);
        cevapTxt.setText(anahtar.isEmpty()
                ? "Doğrudan cevap için önce 1 kez Google hesabını bağla."
                : "Dinlemeye hazırım Görkem. Konuş ya da yaz — bu ekrandan ayrılmadan yanıtlayacağım.");
        scroll.addView(cevapTxt);

        LinearLayout.LayoutParams scLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(128));
        scLp.topMargin = dp(8);
        scLp.bottomMargin = dp(8);
        root.addView(scroll, scLp);

        if (anahtar.isEmpty()) {
            Button bagla = stilButon("🔗 Google Hesabını Bağla (1 Kez)", true, false, () -> {
                paneliKapat();
                Intent i = new Intent(this, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                i.putExtra(MainActivity.EXTRA_AC_URL, MainActivity.JARVIS_URL + "/?eslestir=1");
                startActivity(i);
            });
            root.addView(bagla, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        } else {
            girisTxt = new EditText(this);
            girisTxt.setHint("Jarvis'e sor veya komut yaz…");
            girisTxt.setHintTextColor(Color.argb(145, 180, 235, 255));
            girisTxt.setTextColor(Color.WHITE);
            girisTxt.setTextSize(14f);
            girisTxt.setImeOptions(EditorInfo.IME_ACTION_SEND);
            girisTxt.setSingleLine(true);
            girisTxt.setPadding(dp(10), dp(8), dp(10), dp(8));
            GradientDrawable inBg = new GradientDrawable();
            inBg.setColor(Color.argb(200, 2, 10, 20));
            inBg.setCornerRadius(dp(8));
            inBg.setStroke(dp(1), Color.argb(120, 56, 232, 255));
            girisTxt.setBackground(inBg);
            LinearLayout.LayoutParams inLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            inLp.bottomMargin = dp(8);
            root.addView(girisTxt, inLp);

            Runnable gonder = () -> {
                String metin = girisTxt.getText().toString().trim();
                if (!metin.isEmpty()) {
                    girisTxt.setText("");
                    jarviseSor(metin);
                }
            };
            girisTxt.setOnEditorActionListener((v, actionId, ev) -> {
                if (actionId == EditorInfo.IME_ACTION_SEND) {
                    gonder.run();
                    return true;
                }
                return false;
            });

            LinearLayout satir = new LinearLayout(this);
            satir.setOrientation(LinearLayout.HORIZONTAL);
            satir.setGravity(Gravity.CENTER_VERTICAL);

            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            bLp.rightMargin = dp(6);
            LinearLayout.LayoutParams sonLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);

            sesBtn = stilButon("🎙 Konuş", true, false, this::sesliDinlemeyiDegistir);
            satir.addView(sesBtn, bLp);

            satir.addView(stilButon("➤ Sor", false, false, gonder), bLp);

            susturBtn = stilButon("⏹ Sustur", false, false, this::sesiDurdur);
            satir.addView(susturBtn, bLp);

            satir.addView(stilButon("⚡ HUD", false, false, () -> {
                paneliKapat();
                jarvisTamEkranAc();
            }), sonLp);

            root.addView(satir);
        }

        int panelW = Math.max(dp(320), Math.min(dp(500), (int) (getResources().getDisplayMetrics().widthPixels * 0.78f)));
        WindowManager.LayoutParams pParams = new WindowManager.LayoutParams(
                panelW, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT
        );
        pParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        pParams.y = dp(76);

        root.setOnTouchListener((v, ev) -> {
            if (ev.getAction() == MotionEvent.ACTION_OUTSIDE) {
                paneliKapat();
                return true;
            }
            return false;
        });

        panelView = root;
        wm.addView(root, pParams);
    }

    private void paneliKapat() {
        dinlemeyiDurdur();
        if (kureView != null) kureView.setAktif(false);
        if (panelView != null) {
            try { wm.removeView(panelView); } catch (Exception ignored) {}
            panelView = null;
            cevapTxt = null;
            girisTxt = null;
            sesBtn = null;
            susturBtn = null;
        }
    }

    private void sesliDinlemeyiDegistir() {
        if (dinliyor) {
            dinlemeyiDurdur();
            return;
        }
        sesiDurdur();
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            if (cevapTxt != null) cevapTxt.setText("Bu cihazda canlı ses tanıma servisi bulunamadı; yazarak sorabilirsin.");
            return;
        }
        dinlemeyiDurdur();
        dinliyor = true;
        if (sesBtn != null) sesBtn.setText("🔴 Dinliyor…");
        if (cevapTxt != null) cevapTxt.setText("🎙 Seni dinliyorum…");

        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) {}
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rmsdB) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {
                if (sesBtn != null) sesBtn.setText("🎙 Konuş");
            }
            @Override public void onError(int error) {
                dinliyor = false;
                if (sesBtn != null) sesBtn.setText("🎙 Konuş");
                if (cevapTxt != null) {
                    if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        cevapTxt.setText("Mikrofon izni gerekli: Jarvis uygulamasını açıp mikrofon iznini onayla.");
                    } else if (error != SpeechRecognizer.ERROR_NO_MATCH) {
                        cevapTxt.setText("Ses algılanamadı (kod " + error + "). Tekrar dokun veya yaz.");
                    }
                }
            }
            @Override public void onResults(Bundle results) {
                dinliyor = false;
                if (sesBtn != null) sesBtn.setText("🎙 Konuş");
                ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list != null && !list.isEmpty()) {
                    String duyulan = list.get(0).trim();
                    if (!duyulan.isEmpty()) jarviseSor(duyulan);
                }
            }
            @Override public void onPartialResults(Bundle partial) {
                ArrayList<String> list = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list != null && !list.isEmpty() && cevapTxt != null) {
                    cevapTxt.setText("🎙 \"" + list.get(0) + "\"");
                }
            }
            @Override public void onEvent(int eventType, Bundle params) {}
        });

        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "tr-TR");
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        speechRecognizer.startListening(i);
    }

    private void dinlemeyiDurdur() {
        dinliyor = false;
        if (sesBtn != null) sesBtn.setText("🎙 Konuş");
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
    }

    private void jarviseSor(final String soru) {
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) return;
        sesiDurdur();
        mainHandler.post(() -> {
            if (cevapTxt != null) cevapTxt.setText("Sen: " + soru + "\n\n⚡ Jarvis düşünüyor…");
            if (kureView != null) kureView.setAktif(true);
        });

        ag.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(MainActivity.JARVIS_URL + "/api/asistan/sor");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(45000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("X-Jarvis-Key", key);

                JSONObject body = new JSONObject();
                body.put("text", soru);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }

                int code = conn.getResponseCode();
                InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) sb.append(line);
                    }
                }
                JSONObject resp = new JSONObject(sb.toString());
                if (code >= 200 && code < 300 && resp.optBoolean("ok", false)) {
                    final String yanit = resp.optString("yanit", "Anlaşıldı efendim.");
                    mainHandler.post(() -> {
                        if (cevapTxt != null) cevapTxt.setText("Sen: " + soru + "\n\nJARVİS: " + yanit);
                        sesliOku(yanit, key);
                    });
                } else {
                    final String err = resp.optString("error", "Sunucu hatası (" + code + ")");
                    mainHandler.post(() -> {
                        if (cevapTxt != null) cevapTxt.setText("Hata: " + err);
                    });
                }
            } catch (Exception e) {
                mainHandler.post(() -> {
                    if (cevapTxt != null) cevapTxt.setText("Bağlantı hatası: " + e.getMessage());
                });
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void sesliOku(String metin, String key) {
        sesiDurdur();
        try {
            String kisa = metin.length() > 650 ? metin.substring(0, 650) : metin;
            String sesUrl = MainActivity.JARVIS_URL + "/api/tts?text=" + Uri.encode(kisa) + "&kkey=" + Uri.encode(key);
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                    .build());
            mp.setDataSource(sesUrl);
            mp.setOnPreparedListener(MediaPlayer::start);
            mp.setOnCompletionListener(p -> sesiDurdur());
            mp.setOnErrorListener((p, w, ex) -> {
                sesiDurdur();
                return true;
            });
            mediaPlayer = mp;
            mp.prepareAsync();
        } catch (Exception ignored) {
            sesiDurdur();
        }
    }

    private void sesiDurdur() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void jarvisTamEkranAc() {
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        i.putExtra(MainActivity.EXTRA_AC_URL, MainActivity.JARVIS_URL);
        startActivity(i);
    }
}
