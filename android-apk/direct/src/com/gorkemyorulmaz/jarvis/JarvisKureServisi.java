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
import android.view.View;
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
 * Diğer tüm Android uygulamalarının üstünde yüzen Jarvis Küresi & Ekran Görüşlü Asistan servisi (v4.0).
 * - Tarayıcıyı açmadan doğrudan uygulama üzerinde sesli dinler, yanıtı ekranda gösterir ve erkek sesiyle okur.
 * - "👁 Ekranı Çöz" veya Ana Ekran tuşu (Varsayılan Dijital Asistan) ile ekrandaki soruyu/uygulamayı görür ve çözer!
 */
public class JarvisKureServisi extends Service {
    public static final String KANAL_ID = "jarvis_kure_kanal";
    public static final int BILDIRIM_ID = 4201;
    public static final String ACTION_ASISTAN_AC = "com.gorkemyorulmaz.jarvis.ASISTAN_AC";
    public static final String ACTION_EKRAN_HAZIR = "com.gorkemyorulmaz.jarvis.EKRAN_HAZIR";
    public static final String ACTION_EKRAN_IPTAL = "com.gorkemyorulmaz.jarvis.EKRAN_IPTAL";
    public static volatile boolean calisiyor = false;

    private WindowManager wm;
    private KureGorunumu kureView;
    private LinearLayout panelView;
    private TextView ekranDurumTxt;
    private TextView cevapTxt;
    private EditText girisTxt;
    private Button sesBtn;
    private Button ekranEkleBtn;
    private Button susturBtn;
    private boolean ekranIleSor = false;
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
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) {
            String act = intent.getAction();
            if (ACTION_ASISTAN_AC.equals(act)) {
                ekranIleSor = EkranYakalaYoneticisi.tazeGoruntuAl(25_000) != null || !EkranYakalaYoneticisi.tazeMetinAl(25_000).isEmpty();
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                paneliAc();
                ekranRozetGuncelle();
                if (cevapTxt != null && !eslesmeAnahtari().isEmpty()) {
                    cevapTxt.setText(ekranIleSor
                            ? "📸 Ekranını gördüm Görkem! Konuş, yaz ya da '👁 Ekranı Çöz'e dokun."
                            : "⚡ Dinliyorum Görkem. Konuş ya da '👁 Ekranı Çöz' ile ekranındaki soruyu göster.");
                }
            } else if (ACTION_EKRAN_HAZIR.equals(act)) {
                ekranIleSor = true;
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                if (panelView == null) paneliAc();
                ekranRozetGuncelle();
                boolean oto = intent.getBooleanExtra(EkranIzinActivity.EXTRA_OTOMATIK, false);
                String soru = intent.getStringExtra(EkranIzinActivity.EXTRA_SORU);
                if (oto) {
                    String gonderilecek = (soru != null && !soru.trim().isEmpty()) ? soru.trim() : "";
                    jarviseSor(gonderilecek, true);
                } else if (cevapTxt != null) {
                    cevapTxt.setText("📸 Ekran yakalandı! Şimdi soruyu sor veya '👁 Ekranı Çöz'e bas.");
                }
            } else if (ACTION_EKRAN_IPTAL.equals(act)) {
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                if (panelView == null) paneliAc();
                if (cevapTxt != null) cevapTxt.setText("Ekran yakalama iptal edildi. Normal soru sorabilir veya tekrar deneyebilirsin.");
            }
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        calisiyor = false;
        if (EkranYakalaServisi.hazir) {
            Intent dur = new Intent(this, EkranYakalaServisi.class);
            dur.setAction(EkranYakalaServisi.ACTION_DURDUR);
            try { startService(dur); } catch (Exception ignored) {}
        }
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
                .setContentTitle("Jarvis Mark IV Aktif")
                .setContentText("Yüzen küre ve ekran görüşü diğer uygulamaların üstünde hazır.")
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
        b.setPadding(dp(9), dp(7), dp(9), dp(7));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(tehlike ? Color.argb(95, 255, 65, 80) : (vurgu ? Color.argb(175, 14, 165, 233) : Color.argb(60, 56, 232, 255)));
        bg.setCornerRadius(dp(8));
        bg.setStroke(dp(1), tehlike ? Color.argb(175, 255, 95, 100) : Color.argb(165, 56, 232, 255));
        b.setBackground(bg);
        b.setOnClickListener(v -> onTikla.run());
        return b;
    }

    private void ekranRozetGuncelle() {
        boolean taze = EkranYakalaYoneticisi.tazeGoruntuAl(45_000) != null;
        if (ekranDurumTxt != null) {
            if (taze) {
                ekranDurumTxt.setVisibility(View.VISIBLE);
                ekranDurumTxt.setText("📸 Ekran görüntüsü bağlı · soruna dahil edilecek");
            } else {
                ekranDurumTxt.setVisibility(View.GONE);
            }
        }
        if (ekranEkleBtn != null) {
            ekranEkleBtn.setText(ekranIleSor || taze ? "📸 Ekran: AÇIK" : "📸 Ekran Ekle");
        }
    }

    private void paneliAc() {
        paneliKapat();
        if (kureView != null) kureView.setAktif(true);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(246, 5, 16, 30));
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), Color.argb(205, 56, 232, 255));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackground(bg);
        root.setPadding(dp(14), dp(12), dp(14), dp(12));

        // Üst satır: başlık + kapat
        LinearLayout ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.HORIZONTAL);
        ust.setGravity(Gravity.CENTER_VERTICAL);

        TextView baslik = new TextView(this);
        baslik.setText("⚡ JARVİS MARK IV · EKRAN & SES ASİSTANI");
        baslik.setTextColor(Color.rgb(56, 232, 255));
        baslik.setTextSize(12f);
        baslik.setLetterSpacing(0.12f);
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

        ekranDurumTxt = new TextView(this);
        ekranDurumTxt.setTextColor(Color.rgb(125, 255, 176));
        ekranDurumTxt.setTextSize(11.5f);
        ekranDurumTxt.setPadding(0, dp(4), 0, 0);
        ekranDurumTxt.setVisibility(View.GONE);
        root.addView(ekranDurumTxt);

        final String anahtar = eslesmeAnahtari();

        // Cevap kutusu (kaydırılabilir)
        ScrollView scroll = new ScrollView(this);
        GradientDrawable cBg = new GradientDrawable();
        cBg.setColor(Color.argb(170, 2, 10, 20));
        cBg.setCornerRadius(dp(10));
        cBg.setStroke(dp(1), Color.argb(95, 56, 232, 255));
        scroll.setBackground(cBg);
        scroll.setPadding(dp(10), dp(8), dp(10), dp(8));

        cevapTxt = new TextView(this);
        cevapTxt.setTextColor(Color.rgb(230, 248, 255));
        cevapTxt.setTextSize(13.5f);
        cevapTxt.setLineSpacing(dp(3), 1f);
        cevapTxt.setText(anahtar.isEmpty()
                ? "Doğrudan cevap için önce Jarvis uygulamasını açıp 1 kez Google hesabını bağla."
                : "Dinlemeye hazırım Görkem. Konuş, yaz veya '👁 Ekranı Çöz' ile ekrandaki soruyu/uygulamayı göster.");
        scroll.addView(cevapTxt);

        LinearLayout.LayoutParams scLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(142));
        scLp.topMargin = dp(8);
        scLp.bottomMargin = dp(8);
        root.addView(scroll, scLp);

        if (anahtar.isEmpty()) {
            Button bagla = stilButon("🔗 Jarvis Uygulamasını Aç & Bağla", true, false, () -> {
                paneliKapat();
                jarvisTamEkranAc();
            });
            root.addView(bagla, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        } else {
            girisTxt = new EditText(this);
            girisTxt.setHint("Sorunu yaz (veya '👁 Ekranı Çöz'e dokun)…");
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
                    soruYollaAkilli(metin);
                }
            };
            girisTxt.setOnEditorActionListener((v, actionId, ev) -> {
                if (actionId == EditorInfo.IME_ACTION_SEND) {
                    gonder.run();
                    return true;
                }
                return false;
            });

            // 1. Satır: Konuş · Sor · Ekranı Çöz (Ana aksiyonlar)
            LinearLayout satir1 = new LinearLayout(this);
            satir1.setOrientation(LinearLayout.HORIZONTAL);
            satir1.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            bLp.rightMargin = dp(6);
            LinearLayout.LayoutParams bSonLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);

            sesBtn = stilButon("🎙 Konuş", true, false, this::sesliDinlemeyiDegistir);
            satir1.addView(sesBtn, bLp);

            satir1.addView(stilButon("➤ Sor", false, false, gonder), bLp);

            satir1.addView(stilButon("👁 Ekranı Çöz", true, false, () -> {
                String yazilan = girisTxt != null ? girisTxt.getText().toString().trim() : "";
                if (girisTxt != null) girisTxt.setText("");
                ekraniGorVeSor(yazilan, true);
            }), bSonLp);

            LinearLayout.LayoutParams s1Lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            s1Lp.bottomMargin = dp(6);
            root.addView(satir1, s1Lp);

            // 2. Satır: Ekran Ekle · Sustur · HUD
            LinearLayout satir2 = new LinearLayout(this);
            satir2.setOrientation(LinearLayout.HORIZONTAL);
            satir2.setGravity(Gravity.CENTER_VERTICAL);

            ekranEkleBtn = stilButon("📸 Ekran Ekle", false, false, () -> {
                if (ekranIleSor) {
                    ekranIleSor = false;
                    EkranYakalaYoneticisi.temizle();
                    ekranRozetGuncelle();
                } else {
                    ekraniGorVeSor("", false);
                }
            });
            satir2.addView(ekranEkleBtn, bLp);

            susturBtn = stilButon("⏹ Sustur", false, false, this::sesiDurdur);
            satir2.addView(susturBtn, bLp);

            satir2.addView(stilButon("⚡ HUD", false, false, () -> {
                paneliKapat();
                jarvisTamEkranAc();
            }), bSonLp);

            root.addView(satir2);
        }

        int panelW = Math.max(dp(330), Math.min(dp(520), (int) (getResources().getDisplayMetrics().widthPixels * 0.82f)));
        WindowManager.LayoutParams pParams = new WindowManager.LayoutParams(
                panelW, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT
        );
        pParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        pParams.y = dp(68);

        root.setOnTouchListener((v, ev) -> {
            if (ev.getAction() == MotionEvent.ACTION_OUTSIDE) {
                paneliKapat();
                return true;
            }
            return false;
        });

        panelView = root;
        wm.addView(root, pParams);
        ekranRozetGuncelle();
    }

    /**
     * Ekranı temizce yakalar:
     * 1) Ana Ekran tuşuyla son 12 sn içinde yakalanmış kare varsa hemen kullanır.
     * 2) EkranYakalaServisi zaten açıksa izin sormadan anında taze kare çeker!
     * 3) İlk kez isteniyorsa mevcut uygulamanın üstünde şeffaf izin ister (Jarvis HUD'u öne çekmez!).
     */
    private void ekraniGorVeSor(String soru, boolean otomatikSor) {
        // Önce yüzen kartı ve küreyi gizle ki ekrandaki soruyu kapatmasın
        paneliKapat();
        if (kureView != null) kureView.setVisibility(View.INVISIBLE);

        if (EkranYakalaServisi.hazir) {
            Intent cek = new Intent(this, EkranYakalaServisi.class);
            cek.setAction(EkranYakalaServisi.ACTION_KARE_CEK);
            cek.putExtra(EkranIzinActivity.EXTRA_SORU, soru);
            cek.putExtra(EkranIzinActivity.EXTRA_OTOMATIK, otomatikSor);
            try {
                startService(cek);
                return;
            } catch (Exception ignored) {}
        }

        if (EkranYakalaYoneticisi.tazeGoruntuAl(12_000) != null) {
            if (kureView != null) kureView.setVisibility(View.VISIBLE);
            paneliAc();
            ekranIleSor = true;
            ekranRozetGuncelle();
            if (otomatikSor) jarviseSor(soru, true);
            return;
        }

        Intent i = new Intent(this, EkranIzinActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        i.putExtra(EkranIzinActivity.EXTRA_SORU, soru);
        i.putExtra(EkranIzinActivity.EXTRA_OTOMATIK, otomatikSor);
        startActivity(i);
    }

    /** "Bu soruyu çöz / ekranda ne var" gibi sorularda ekran otomatik bağlanır. */
    private void soruYollaAkilli(String metin) {
        String low = metin.toLowerCase();
        boolean ekranIstiyor = ekranIleSor
                || low.contains("ekran")
                || low.contains("bu soru")
                || low.contains("soruyu çöz")
                || low.contains("cevabı ne")
                || low.contains("burada ne")
                || low.contains("bu uygulama")
                || low.contains("bunu çöz");
        if (ekranIstiyor && EkranYakalaYoneticisi.tazeGoruntuAl(35_000) == null) {
            ekraniGorVeSor(metin, true);
            return;
        }
        jarviseSor(metin, ekranIstiyor);
    }

    private void paneliKapat() {
        dinlemeyiDurdur();
        if (kureView != null) kureView.setAktif(false);
        if (panelView != null) {
            try { wm.removeView(panelView); } catch (Exception ignored) {}
            panelView = null;
            ekranDurumTxt = null;
            cevapTxt = null;
            girisTxt = null;
            sesBtn = null;
            ekranEkleBtn = null;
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
                    if (!duyulan.isEmpty()) soruYollaAkilli(duyulan);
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

    private void jarviseSor(final String soru, final boolean ekranDahil) {
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) return;
        final String image = ekranDahil ? EkranYakalaYoneticisi.tazeGoruntuAl(60_000) : null;
        final String screenText = ekranDahil ? EkranYakalaYoneticisi.tazeMetinAl(60_000) : "";
        ekranIleSor = false;
        sesiDurdur();

        final String gorunenSoru = soru.isEmpty() ? "📸 Ekranı incele ve çöz" : (image != null ? "📸 " + soru : soru);
        mainHandler.post(() -> {
            ekranRozetGuncelle();
            if (cevapTxt != null) {
                cevapTxt.setText("Sen: " + gorunenSoru + "\n\n⚡ Jarvis " + (image != null ? "ekranını inceliyor…" : "düşünüyor…"));
            }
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
                if (image != null) body.put("image", image);
                if (screenText != null && !screenText.isEmpty()) body.put("screenText", screenText);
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
                        if (cevapTxt != null) cevapTxt.setText("Sen: " + gorunenSoru + "\n\nJARVİS: " + yanit);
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
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(i);
    }
}
