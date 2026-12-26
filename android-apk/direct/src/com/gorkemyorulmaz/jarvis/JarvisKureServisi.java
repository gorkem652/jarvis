package com.gorkemyorulmaz.jarvis;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.MediaRecorder;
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
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import android.provider.Settings;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Diğer tüm Android uygulamalarının üstünde yüzen Jarvis Mark V Küresi,
 * S-Pen Canlı Yazım & Akıllı Tahta Çözücü + Erişilebilirlik Ekran Kontrolü servisi (v5.3).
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
    private WindowManager.LayoutParams panelParams;
    private TextView ekranDurumTxt;
    private TextView cevapTxt;
    private EditText girisTxt;
    private Button sesBtn;
    private Button ekranEkleBtn;
    private Button susturBtn;
    private boolean ekranIleSor = false;
    private long sonTiklama = 0L;

    // S-Pen & Akıllı Tahta Yüzen Penceresi (ekranın geri kalanına dokunmayı ASLA engellemez!)
    private LinearLayout tahtaPencere;
    private WindowManager.LayoutParams tahtaParams;
    private CozumTahtaGorunumu tahtaGorunumu;
    private IsaretDaireGorunumu isaretView;
    private CozumTahtaGorunumu.CozumVeri sonTahtaVeri;
    private String sonTahtaKonusma = "";
    private TextView durumHapiView;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ag = Executors.newSingleThreadExecutor();
    private SpeechRecognizer speechRecognizer;
    private MediaRecorder sesKaydedici;
    private File geciciSesDosya;
    private Runnable kayitOtoDurdur;
    private boolean dinliyor = false;
    private boolean kayitModu = false;
    private volatile boolean ekranKontrolDurdur = false;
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
                            : "⚡ Dinliyorum Görkem. Konuş ya da '👁 Ekranı Çöz' ile soruyu S-Pen ile çözeyim.");
                }
            } else if (ACTION_EKRAN_HAZIR.equals(act)) {
                ekranIleSor = true;
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                boolean oto = intent.getBooleanExtra(EkranIzinActivity.EXTRA_OTOMATIK, false);
                String soru = intent.getStringExtra(EkranIzinActivity.EXTRA_SORU);
                if (oto) {
                    String gonderilecek = (soru != null && !soru.trim().isEmpty()) ? soru.trim() : "";
                    jarviseSor(gonderilecek, true);
                } else {
                    if (panelView == null) paneliAc();
                    ekranRozetGuncelle();
                    if (cevapTxt != null) {
                        cevapTxt.setText("📸 Ekran yakalandı! Şimdi soruyu sor veya '👁 Ekranı Çöz'e bas.");
                    }
                }
            } else if (ACTION_EKRAN_IPTAL.equals(act)) {
                durumHapiGizle();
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
        durumHapiGizle();
        tahtaKapat();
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
                .setContentTitle("Jarvis Mark V · S-Pen Asistanı Aktif")
                .setContentText("Yüzen küre, S-Pen canlı çözüm ve tahta modu hazır.")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(acIntent)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) {
            int tipler = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                tipler |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            }
            startForeground(BILDIRIM_ID, notif, tipler);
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
                            tahtaKapat();
                            paneliKapat();
                            jarvisTamEkranAc();
                        } else {
                            sonTiklama = simdi;
                            ekranKontrolDurdur = true;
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
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setTextColor(tehlike ? Color.rgb(255, 185, 190) : Color.WHITE);
        b.setPadding(dp(10), dp(7), dp(10), dp(7));
        butonStilUygula(b, vurgu, tehlike);
        b.setOnClickListener(v -> onTikla.run());
        return b;
    }

    private void butonStilUygula(Button b, boolean vurgu, boolean tehlike) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(tehlike ? Color.argb(120, 220, 38, 38) : (vurgu ? Color.argb(215, 14, 165, 233) : Color.argb(165, 12, 34, 58)));
        bg.setCornerRadius(dp(9));
        bg.setStroke(dp(1), tehlike ? Color.argb(200, 255, 100, 105) : Color.argb(185, 56, 232, 255));
        b.setBackground(bg);
    }

    // ==================== Üst Mini Durum Hapı (Soruyu kapatmadan ilerleme gösterir) ====================

    private void durumHapiGoster(String mesaj) {
        durumHapiGizle();
        TextView tv = new TextView(this);
        tv.setText(mesaj);
        tv.setTextColor(Color.rgb(225, 248, 255));
        tv.setTextSize(13f);
        tv.setPadding(dp(16), dp(9), dp(16), dp(9));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(238, 6, 20, 38));
        bg.setCornerRadius(dp(20));
        bg.setStroke(dp(1), Color.argb(215, 56, 232, 255));
        tv.setBackground(bg);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.y = dp(52);
        durumHapiView = tv;
        try { wm.addView(tv, lp); } catch (Exception ignored) { durumHapiView = null; }
    }

    private void durumHapiGizle() {
        if (durumHapiView != null) {
            try { wm.removeView(durumHapiView); } catch (Exception ignored) {}
            durumHapiView = null;
        }
    }

    // ==================== S-Pen Canlı Yazım & Akıllı Tahta (Ekranı KİLİTLEMEYEN Yüzen Pencere!) ====================

    private void tahtaBoyutVeKonumUygula(int mod, CozumTahtaGorunumu.CozumVeri veri, boolean ilkAcilis) {
        if (tahtaPencere == null || tahtaParams == null) return;
        int w = getResources().getDisplayMetrics().widthPixels;
        int h = getResources().getDisplayMetrics().heightPixels;
        int minUst = dp(48); // Android durum çubuğunun (saat/bildirim) ALTINDA kalması garanti!
        boolean genis = w >= dp(680);

        if (mod == CozumTahtaGorunumu.MOD_SPEN) {
            int kartW = genis
                    ? Math.min(dp(500), Math.max(dp(370), (int) (w * 0.43f)))
                    : Math.max(dp(320), w - dp(24));
            int kartH = Math.min(h - minUst - dp(24), genis ? (int) (h * 0.78f) : (int) (h * 0.58f));
            tahtaParams.width = kartW;
            tahtaParams.height = kartH;
            if (ilkAcilis || tahtaParams.x < 0) {
                if (genis) {
                    // Doğru şık soldaysa kartı sağa, sağdaysa sola yasla — soruyu kapatma!
                    boolean solaYasla = veri != null && veri.isaretVar && veri.isaretX > 0.58f;
                    tahtaParams.x = solaYasla ? dp(14) : (w - kartW - dp(14));
                    tahtaParams.y = Math.max(minUst, (h - kartH) / 2);
                } else {
                    tahtaParams.x = (w - kartW) / 2;
                    tahtaParams.y = Math.max(minUst, h - kartH - dp(18));
                }
            }
            if (isaretView != null) isaretView.setVisibility(View.VISIBLE);
        } else {
            // Kara Tahta / Beyaz Tahta: geniş ortalı tahta ama hâlâ kenarlarda boşluk + her an tıklanabilir Kapat!
            int kartW = Math.min(dp(860), w - dp(36));
            int kartH = Math.min(dp(640), h - minUst - dp(32));
            tahtaParams.width = kartW;
            tahtaParams.height = kartH;
            tahtaParams.x = (w - kartW) / 2;
            tahtaParams.y = Math.max(minUst, (h - kartH) / 2);
            if (isaretView != null) isaretView.setVisibility(View.GONE);
        }
        try { wm.updateViewLayout(tahtaPencere, tahtaParams); } catch (Exception ignored) {}
    }

    private void tahtaAc(CozumTahtaGorunumu.CozumVeri veri, String konusmaMetni, String key) {
        tahtaKapat();
        paneliKapat();
        durumHapiGizle();
        sonTahtaVeri = veri;
        sonTahtaKonusma = konusmaMetni != null ? konusmaMetni : "";

        // 1) Doğru şık işareti: TAMAMEN DOKUNULMAZ (FLAG_NOT_TOUCHABLE) şeffaf katman — PDF'e dokunmayı ASLA engellemez!
        if (veri.isaretVar) {
            IsaretDaireGorunumu iv = new IsaretDaireGorunumu(this);
            iv.ayarla(veri.isaretX, veri.isaretY, veri.isaretEtiket);
            WindowManager.LayoutParams ip = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                            | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
            );
            ip.gravity = Gravity.TOP | Gravity.START;
            isaretView = iv;
            try { wm.addView(iv, ip); } catch (Exception ignored) { isaretView = null; }
        }

        // 2) Yüzen Çözüm Kartı / Tahta Penceresi (YALNIZCA kendi boyutu kadar alan kaplar — dışı %100 PDF'e gider!)
        LinearLayout disKart = new LinearLayout(this);
        disKart.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable kartBg = new GradientDrawable();
        kartBg.setColor(Color.argb(248, 7, 19, 35));
        kartBg.setCornerRadius(dp(16));
        kartBg.setStroke(dp(2), Color.argb(220, 56, 232, 255));
        disKart.setBackground(kartBg);
        disKart.setClipToOutline(true);

        // Üst Satır 1: Sürüklenebilir başlık + her zaman görünür büyük Kapat (✕) düğmesi
        LinearLayout baslikSatir = new LinearLayout(this);
        baslikSatir.setOrientation(LinearLayout.HORIZONTAL);
        baslikSatir.setGravity(Gravity.CENTER_VERTICAL);
        baslikSatir.setPadding(dp(12), dp(8), dp(8), dp(6));
        baslikSatir.setBackgroundColor(Color.argb(245, 9, 25, 46));

        TextView baslikTv = new TextView(this);
        baslikTv.setText("⋮⋮ ✍️ " + veri.baslik);
        baslikTv.setTextColor(Color.rgb(102, 232, 255));
        baslikTv.setTextSize(13.5f);
        baslikTv.setSingleLine(true);
        baslikSatir.addView(baslikTv, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        Button kapatBtn = stilButon("✕ Kapat", false, true, () -> {
            sesiDurdur();
            tahtaKapat();
        });
        kapatBtn.setPadding(dp(11), dp(6), dp(11), dp(6));
        baslikSatir.addView(kapatBtn);
        disKart.addView(baslikSatir);

        // Üst Satır 2: Tamamen tıklanabilir (durum çubuğundan uzak!) Mod & Kontrol Çubuğu
        HorizontalScrollView hsv = new HorizontalScrollView(this);
        hsv.setHorizontalScrollBarEnabled(false);
        hsv.setBackgroundColor(Color.argb(235, 6, 18, 34));
        hsv.setPadding(dp(8), dp(4), dp(8), dp(6));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);

        final CozumTahtaGorunumu tahta = new CozumTahtaGorunumu(this);
        tahta.veriAyarla(veri);

        final Button[] modBtnler = new Button[3];
        final Button[] cizBtnRef = new Button[1];
        final Button[] silBtnRef = new Button[1];

        Runnable barGuncelle = () -> {
            int m = tahta.modAl();
            butonStilUygula(modBtnler[0], m == CozumTahtaGorunumu.MOD_SPEN, false);
            butonStilUygula(modBtnler[1], m == CozumTahtaGorunumu.MOD_KARA, false);
            butonStilUygula(modBtnler[2], m == CozumTahtaGorunumu.MOD_BEYAZ, false);
            butonStilUygula(cizBtnRef[0], tahta.kullaniciCizimAcikMi(), false);
            cizBtnRef[0].setText(tahta.kullaniciCizimAcikMi() ? "🖊 Çizim: AÇIK" : "🖊 Çiz");
            silBtnRef[0].setVisibility(tahta.kullaniciCizimAcikMi() ? View.VISIBLE : View.GONE);
        };

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        btnLp.rightMargin = dp(6);

        modBtnler[0] = stilButon("✍️ PDF Yanı", true, false, () -> {
            tahta.modAyarla(CozumTahtaGorunumu.MOD_SPEN);
            tahtaBoyutVeKonumUygula(CozumTahtaGorunumu.MOD_SPEN, veri, true);
            barGuncelle.run();
        });
        modBtnler[1] = stilButon("🧑‍🏫 Kara Tahta", false, false, () -> {
            tahta.modAyarla(CozumTahtaGorunumu.MOD_KARA);
            tahtaBoyutVeKonumUygula(CozumTahtaGorunumu.MOD_KARA, veri, false);
            barGuncelle.run();
        });
        modBtnler[2] = stilButon("📄 Beyaz Tahta", false, false, () -> {
            tahta.modAyarla(CozumTahtaGorunumu.MOD_BEYAZ);
            tahtaBoyutVeKonumUygula(CozumTahtaGorunumu.MOD_BEYAZ, veri, false);
            barGuncelle.run();
        });
        bar.addView(modBtnler[0], btnLp);
        bar.addView(modBtnler[1], btnLp);
        bar.addView(modBtnler[2], btnLp);

        bar.addView(stilButon("↺ Tekrar Yaz", false, false, () -> {
            tahta.tekrarYaz();
            if (isaretView != null) isaretView.tekrarCiz();
        }), btnLp);

        bar.addView(stilButon("⏩ Bitir", false, false, () -> {
            tahta.hemenBitir();
            if (isaretView != null) isaretView.hemenBitir();
        }), btnLp);

        cizBtnRef[0] = stilButon("🖊 Çiz", false, false, () -> {
            tahta.kullaniciCizimAyarla(!tahta.kullaniciCizimAcikMi());
            barGuncelle.run();
        });
        bar.addView(cizBtnRef[0], btnLp);

        silBtnRef[0] = stilButon("🧹 Sil", false, false, tahta::kullaniciCizimTemizle);
        silBtnRef[0].setVisibility(View.GONE);
        bar.addView(silBtnRef[0], btnLp);

        bar.addView(stilButon("📷 Yeni Soru", true, false, () -> {
            tahtaKapat();
            ekraniGorVeSor("", true);
        }), btnLp);

        bar.addView(stilButon("🔊 Oku", false, false, () -> {
            if (!sonTahtaKonusma.isEmpty() && !key.isEmpty()) sesliOku(sonTahtaKonusma, key);
        }), btnLp);

        bar.addView(stilButon("⏹ Sustur", false, false, this::sesiDurdur));

        barGuncelle.run();
        hsv.addView(bar);
        disKart.addView(hsv, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        // İçerik alanı (S-Pen canlı yazım + kaydırma + çizim)
        disKart.addView(tahta, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        int w = getResources().getDisplayMetrics().widthPixels;
        int h = getResources().getDisplayMetrics().heightPixels;
        int minUst = dp(48);
        boolean genis = w >= dp(680);
        int kartW = genis ? Math.min(dp(500), Math.max(dp(370), (int) (w * 0.43f))) : Math.max(dp(320), w - dp(24));
        int kartH = Math.min(h - minUst - dp(24), genis ? (int) (h * 0.78f) : (int) (h * 0.58f));

        WindowManager.LayoutParams wp = new WindowManager.LayoutParams(
                kartW, kartH,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
        );
        wp.gravity = Gravity.TOP | Gravity.START;
        boolean solaYasla = genis && veri.isaretVar && veri.isaretX > 0.58f;
        wp.x = genis ? (solaYasla ? dp(14) : (w - kartW - dp(14))) : ((w - kartW) / 2);
        wp.y = Math.max(minUst, genis ? (h - kartH) / 2 : (h - kartH - dp(18)));

        // Başlıktan sürükleyerek pencereyi ekranın herhangi bir yerine taşı (durum çubuğuna ASLA sıkışmaz!)
        final int[] tIlk = new int[2];
        final float[] tDok = new float[2];
        baslikTv.setOnTouchListener((v, ev) -> {
            switch (ev.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    tIlk[0] = wp.x;
                    tIlk[1] = wp.y;
                    tDok[0] = ev.getRawX();
                    tDok[1] = ev.getRawY();
                    return true;
                case MotionEvent.ACTION_MOVE:
                    int sw = getResources().getDisplayMetrics().widthPixels;
                    int sh = getResources().getDisplayMetrics().heightPixels;
                    wp.x = Math.max(dp(4), Math.min(sw - wp.width - dp(4), tIlk[0] + (int) (ev.getRawX() - tDok[0])));
                    wp.y = Math.max(dp(44), Math.min(sh - dp(90), tIlk[1] + (int) (ev.getRawY() - tDok[1])));
                    try { wm.updateViewLayout(disKart, wp); } catch (Exception ignored) {}
                    return true;
                default:
                    return false;
            }
        });

        tahtaPencere = disKart;
        tahtaParams = wp;
        tahtaGorunumu = tahta;
        if (kureView != null) kureView.setVisibility(View.VISIBLE);
        try {
            wm.addView(disKart, wp);
        } catch (Exception ignored) {
            tahtaPencere = null;
            tahtaParams = null;
            tahtaGorunumu = null;
        }
    }

    private void tahtaKapat() {
        if (tahtaPencere != null) {
            try { wm.removeView(tahtaPencere); } catch (Exception ignored) {}
            tahtaPencere = null;
            tahtaParams = null;
            tahtaGorunumu = null;
        }
        if (isaretView != null) {
            try { wm.removeView(isaretView); } catch (Exception ignored) {}
            isaretView = null;
        }
    }

    // ==================== Kompakt Yüzen Asistan Paneli ====================

    private void ekranRozetGuncelle() {
        boolean taze = EkranYakalaYoneticisi.tazeGoruntuAl(45_000) != null;
        if (ekranDurumTxt != null) {
            if (taze) {
                ekranDurumTxt.setVisibility(View.VISIBLE);
                ekranDurumTxt.setText("📸 Ekran görüntüsü bağlı · S-Pen tahtada çözülecek");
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

        // Üst satır: sürüklenebilir başlık + kapat
        LinearLayout ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.HORIZONTAL);
        ust.setGravity(Gravity.CENTER_VERTICAL);

        TextView baslik = new TextView(this);
        baslik.setText("⋮⋮ ⚡ JARVİS MARK V · S-PEN & SES");
        baslik.setTextColor(Color.rgb(56, 232, 255));
        baslik.setTextSize(12f);
        baslik.setLetterSpacing(0.10f);
        ust.addView(baslik, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        if (sonTahtaVeri != null) {
            Button tahtaAcBtn = stilButon("🧑‍🏫 Son Tahta", false, false, () -> {
                String k = eslesmeAnahtari();
                tahtaAc(sonTahtaVeri, sonTahtaKonusma, k);
            });
            tahtaAcBtn.setPadding(dp(8), dp(3), dp(8), dp(3));
            LinearLayout.LayoutParams tLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            tLp.rightMargin = dp(6);
            ust.addView(tahtaAcBtn, tLp);
        }

        Button gizleBtn = stilButon("—", false, false, this::paneliKapat);
        gizleBtn.setPadding(dp(8), dp(3), dp(8), dp(3));
        LinearLayout.LayoutParams gLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        gLp.rightMargin = dp(6);
        ust.addView(gizleBtn, gLp);

        Button cikBtn = stilButon("✕", false, true, this::stopSelf);
        cikBtn.setPadding(dp(8), dp(3), dp(8), dp(3));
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
                : "Hazırım Görkem. '👁 Ekranı Çöz'e bas: soruyu doğrudan S-Pen ile adım adım çözeyim!");
        scroll.addView(cevapTxt);

        LinearLayout.LayoutParams scLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(130));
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
            girisTxt.setHint("Sorunu yaz veya '👁 Ekranı Çöz'e dokun…");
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

            // 1. Satır: Konuş · Sor · Ekranı Çöz (S-Pen Tahta)
            LinearLayout satir1 = new LinearLayout(this);
            satir1.setOrientation(LinearLayout.HORIZONTAL);
            satir1.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            bLp.rightMargin = dp(6);
            LinearLayout.LayoutParams bSonLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);

            sesBtn = stilButon("🎙 Konuş", true, false, this::sesliDinlemeyiDegistir);
            satir1.addView(sesBtn, bLp);

            satir1.addView(stilButon("➤ Sor", false, false, gonder), bLp);

            satir1.addView(stilButon("✍️ Ekranı Çöz", true, false, () -> {
                String yazilan = girisTxt != null ? girisTxt.getText().toString().trim() : "";
                if (girisTxt != null) girisTxt.setText("");
                ekraniGorVeSor(yazilan, true);
            }), bSonLp);

            LinearLayout.LayoutParams s1Lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            s1Lp.bottomMargin = dp(6);
            root.addView(satir1, s1Lp);

            // 2. Satır: Kontrol Et · Ekran Ekle · Sustur · HUD
            LinearLayout satir2 = new LinearLayout(this);
            satir2.setOrientation(LinearLayout.HORIZONTAL);
            satir2.setGravity(Gravity.CENTER_VERTICAL);

            satir2.addView(stilButon("🤖 Kontrol", JarvisErisimServisi.aktif(), false, () -> {
                String yazilan = girisTxt != null ? girisTxt.getText().toString().trim() : "";
                if (!JarvisErisimServisi.aktif()) {
                    erisimAyariniAc();
                    return;
                }
                if (yazilan.isEmpty()) {
                    if (cevapTxt != null) {
                        cevapTxt.setText("🤖 Ekran kontrolü hazır! Örn: 'YouTube'u aç ve Barış Özcan ara', 'Aşağı kaydır', 'Ayarları aç' yaz veya Konuş'a bas.");
                    }
                    return;
                }
                if (girisTxt != null) girisTxt.setText("");
                ekraniKontrolEt(yazilan);
            }), bLp);

            ekranEkleBtn = stilButon("📸 Ekran", false, false, () -> {
                if (ekranIleSor) {
                    ekranIleSor = false;
                    EkranYakalaYoneticisi.temizle();
                    ekranRozetGuncelle();
                } else {
                    ekraniGorVeSor("", false);
                }
            });
            satir2.addView(ekranEkleBtn, bLp);

            susturBtn = stilButon("⏹ Sustur", false, false, () -> {
                ekranKontrolDurdur = true;
                sesiDurdur();
            });
            satir2.addView(susturBtn, bLp);

            satir2.addView(stilButon("⚡ HUD", false, false, () -> {
                tahtaKapat();
                paneliKapat();
                jarvisTamEkranAc();
            }), bSonLp);

            root.addView(satir2);
        }

        int ekranW = getResources().getDisplayMetrics().widthPixels;
        int panelW = Math.max(dp(340), Math.min(dp(500), (int) (ekranW * 0.78f)));
        panelParams = new WindowManager.LayoutParams(
                panelW, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT
        );
        panelParams.gravity = Gravity.TOP | Gravity.START;
        panelParams.x = (ekranW - panelW) / 2;
        panelParams.y = dp(48);

        // Başlık çubuğundan sürükleyerek paneli istediğin yere taşı
        final int[] pIlk = new int[2];
        final float[] pDok = new float[2];
        baslik.setOnTouchListener((v, ev) -> {
            switch (ev.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    pIlk[0] = panelParams.x;
                    pIlk[1] = panelParams.y;
                    pDok[0] = ev.getRawX();
                    pDok[1] = ev.getRawY();
                    return true;
                case MotionEvent.ACTION_MOVE:
                    panelParams.x = pIlk[0] + (int) (ev.getRawX() - pDok[0]);
                    panelParams.y = Math.max(dp(12), pIlk[1] + (int) (ev.getRawY() - pDok[1]));
                    try { wm.updateViewLayout(root, panelParams); } catch (Exception ignored) {}
                    return true;
                default:
                    return false;
            }
        });

        root.setOnTouchListener((v, ev) -> {
            if (ev.getAction() == MotionEvent.ACTION_OUTSIDE) {
                paneliKapat();
                return true;
            }
            return false;
        });

        panelView = root;
        wm.addView(root, panelParams);
        ekranRozetGuncelle();
    }

    /**
     * Ekranı temizce yakalar (mevcut PDF/uygulamadan ayrılmadan):
     * 1) EkranYakalaServisi zaten açıksa izin sormadan anında taze kare çeker!
     * 2) Ana Ekran tuşuyla son 12 sn içinde yakalanmış kare varsa hemen kullanır.
     * 3) İlk kez isteniyorsa şeffaf izin ister (Jarvis HUD'u öne çekmez!).
     */
    private void ekraniGorVeSor(String soru, boolean otomatikSor) {
        tahtaKapat();
        paneliKapat();
        durumHapiGizle();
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
            ekranIleSor = true;
            if (otomatikSor) {
                jarviseSor(soru, true);
            } else {
                paneliAc();
                ekranRozetGuncelle();
            }
            return;
        }

        Intent i = new Intent(this, EkranIzinActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        i.putExtra(EkranIzinActivity.EXTRA_SORU, soru);
        i.putExtra(EkranIzinActivity.EXTRA_OTOMATIK, otomatikSor);
        startActivity(i);
    }

    private boolean ekranKontrolKomutuMu(String low) {
        return low.contains("ekranı kontrol")
                || low.contains("ekrani kontrol")
                || low.contains("aşağı kaydır")
                || low.contains("asagi kaydir")
                || low.contains("yukarı kaydır")
                || low.contains("yukari kaydir")
                || low.contains("sola kaydır")
                || low.contains("sağa kaydır")
                || low.contains("geri git")
                || low.contains("ana ekrana")
                || low.contains("bildirimleri aç")
                || low.contains("son uygulamaları")
                || low.contains("tıkla")
                || low.contains("dokun")
                || low.contains("youtube'u aç")
                || low.contains("youtube aç")
                || low.contains("youtube'da")
                || low.contains("spotify'ı aç")
                || low.contains("spotify aç")
                || low.contains("whatsapp'ı aç")
                || low.contains("whatsapp aç")
                || low.contains("chrome'u aç")
                || low.contains("chrome aç")
                || low.contains("ayarları aç")
                || low.contains("notları aç")
                || low.contains("galeriyi aç")
                || low.contains("kamerayı aç")
                || low.contains("uygulamasını aç");
    }

    private void erisimAyariniAc() {
        Toast.makeText(this, "Yüklü uygulamalar → 'Jarvis Mark V · Ekran Kontrolü'nü AÇ!", Toast.LENGTH_LONG).show();
        Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); } catch (Exception ignored) {}
    }

    /** Erişilebilirlik Servisi ile çok adımlı canlı ekran kontrol döngüsü (en fazla 6 adım). */
    private void ekraniKontrolEt(final String gorev) {
        if (!JarvisErisimServisi.aktif()) {
            erisimAyariniAc();
            return;
        }
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) {
            if (cevapTxt != null) cevapTxt.setText("Önce Jarvis uygulamasını açıp Google hesabını bağla.");
            return;
        }
        ekranKontrolDurdur = false;
        sesiDurdur();
        paneliKapat();
        durumHapiGoster("🤖 Ekran kontrolü: " + gorev + " (Durdurmak için küreye dokun)");

        ag.execute(() -> {
            List<String> gecmis = new ArrayList<>();
            String sonAciklama = "Tamamlandı efendim.";
            try {
                for (int adim = 1; adim <= 6; adim++) {
                    if (ekranKontrolDurdur) {
                        sonAciklama = "Ekran kontrolü durduruldu.";
                        break;
                    }
                    JarvisErisimServisi srv = JarvisErisimServisi.al();
                    if (srv == null) {
                        sonAciklama = "Ekran kontrol servisi kapandı.";
                        break;
                    }
                    JSONObject ekran = srv.ekranDurumuJson();
                    JSONObject body = new JSONObject();
                    body.put("gorev", gorev);
                    body.put("paket", ekran.optString("paket", ""));
                    body.put("ekranW", ekran.optInt("ekranW", 1200));
                    body.put("ekranH", ekran.optInt("ekranH", 1920));
                    body.put("ogeler", ekran.optJSONArray("ogeler"));
                    body.put("gecmisAdimlar", new JSONArray(gecmis));
                    body.put("adimNo", adim);

                    HttpURLConnection conn = null;
                    JSONObject resp;
                    try {
                        URL url = new URL(MainActivity.JARVIS_URL + "/api/asistan/ekran-kontrol");
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("POST");
                        conn.setConnectTimeout(12000);
                        conn.setReadTimeout(20000);
                        conn.setDoOutput(true);
                        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                        conn.setRequestProperty("X-Jarvis-Key", key);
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
                        resp = new JSONObject(sb.toString());
                    } finally {
                        if (conn != null) conn.disconnect();
                    }

                    String durum = resp.optString("durum", "bitti");
                    sonAciklama = resp.optString("aciklama", sonAciklama);
                    final String goster = "🤖 (" + adim + ") " + sonAciklama;
                    mainHandler.post(() -> durumHapiGoster(goster));

                    JSONObject eylem = resp.optJSONObject("eylem");
                    if ("onay_gerekli".equals(durum)) {
                        sonAciklama = "⚠️ Güvenlik onayı gerekli: " + sonAciklama;
                        break;
                    }
                    if ("hata".equals(durum)) {
                        break;
                    }
                    if (eylem != null && !ekranKontrolDurdur) {
                        String uyg = srv.eylemUygula(eylem);
                        gecmis.add(eylem.optString("tip", "") + ": " + uyg);
                    }
                    if ("bitti".equals(durum)) {
                        break;
                    }
                    try { Thread.sleep(1150); } catch (InterruptedException ignored) { break; }
                }
            } catch (Exception e) {
                sonAciklama = "Ekran kontrol hatası: " + e.getMessage();
            }

            final String finalMesaj = sonAciklama;
            mainHandler.post(() -> {
                durumHapiGizle();
                Toast.makeText(JarvisKureServisi.this, "🤖 " + finalMesaj, Toast.LENGTH_LONG).show();
                sesliOku(finalMesaj, key);
            });
        });
    }

    private void soruYollaAkilli(String metin) {
        String low = metin.toLowerCase();
        if (ekranKontrolKomutuMu(low)) {
            ekraniKontrolEt(metin);
            return;
        }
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
            panelParams = null;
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
            if (kayitModu) {
                sunucuSesKaydiniBitirVeGonder();
            } else {
                dinlemeyiDurdur();
            }
            return;
        }
        sesiDurdur();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            if (cevapTxt != null) cevapTxt.setText("Mikrofon izni gerekli: Jarvis uygulamasını açıp mikrofon iznini onayla.");
            return;
        }
        dinlemeyiDurdur();
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            sunucuSesKaydiniBaslat();
            return;
        }
        dinliyor = true;
        kayitModu = false;
        if (sesBtn != null) sesBtn.setText("🔴 Dinliyor…");
        if (cevapTxt != null) cevapTxt.setText("🎙 Seni dinliyorum…");

        final String[] sonKismi = new String[]{""};
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) {}
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rmsdB) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {
                if (!kayitModu && sesBtn != null) sesBtn.setText("🎙 Konuş");
            }
            @Override public void onError(int error) {
                dinliyor = false;
                if (sesBtn != null) sesBtn.setText("🎙 Konuş");
                if ((error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                        && !sonKismi[0].isEmpty()) {
                    String gonder = sonKismi[0];
                    sonKismi[0] = "";
                    soruYollaAkilli(gonder);
                    return;
                }
                if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                    if (cevapTxt != null) cevapTxt.setText("Mikrofon izni gerekli: Jarvis uygulamasını açıp mikrofon iznini onayla.");
                    return;
                }
                if (error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                    // Android SpeechRecognizer arka planda/Samsung'da hata verirse otomatik Gemini STT kaydına geç
                    dinlemeyiDurdur();
                    sunucuSesKaydiniBaslat();
                } else if (cevapTxt != null) {
                    cevapTxt.setText("Ses duyulmadı. Tekrar dokunup konuş veya yaz.");
                }
            }
            @Override public void onResults(Bundle results) {
                dinliyor = false;
                if (sesBtn != null) sesBtn.setText("🎙 Konuş");
                ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String duyulan = (list != null && !list.isEmpty()) ? list.get(0).trim() : "";
                if (duyulan.isEmpty()) duyulan = sonKismi[0];
                sonKismi[0] = "";
                if (!duyulan.isEmpty()) soruYollaAkilli(duyulan);
            }
            @Override public void onPartialResults(Bundle partial) {
                ArrayList<String> list = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list != null && !list.isEmpty()) {
                    String s = list.get(0).trim();
                    if (!s.isEmpty()) {
                        sonKismi[0] = s;
                        if (cevapTxt != null) cevapTxt.setText("🎙 \"" + s + "\"");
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
        speechRecognizer.startListening(i);
    }

    /** SpeechRecognizer başarısız olursa doğrudan MediaRecorder → Gemini 2.5 Flash (/api/stt) kaydı. */
    private void sunucuSesKaydiniBaslat() {
        try {
            geciciSesDosya = new File(getCacheDir(), "jarvis_ses_" + System.currentTimeMillis() + ".m4a");
            MediaRecorder mr = new MediaRecorder();
            mr.setAudioSource(MediaRecorder.AudioSource.MIC);
            mr.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            mr.setAudioEncodingBitRate(64000);
            mr.setAudioSamplingRate(16000);
            mr.setOutputFile(geciciSesDosya.getAbsolutePath());
            mr.prepare();
            mr.start();
            sesKaydedici = mr;
            dinliyor = true;
            kayitModu = true;
            if (sesBtn != null) sesBtn.setText("⏹ Gönder");
            if (cevapTxt != null) cevapTxt.setText("🎙 Kaydediliyor… Bitince '⏹ Gönder'e bas (en fazla 10 sn).");
            kayitOtoDurdur = this::sunucuSesKaydiniBitirVeGonder;
            mainHandler.postDelayed(kayitOtoDurdur, 10_000L);
        } catch (Exception e) {
            dinlemeyiDurdur();
            if (cevapTxt != null) cevapTxt.setText("Mikrofon açılamadı: " + e.getMessage());
        }
    }

    private void sunucuSesKaydiniBitirVeGonder() {
        if (kayitOtoDurdur != null) {
            mainHandler.removeCallbacks(kayitOtoDurdur);
            kayitOtoDurdur = null;
        }
        final File dosya = geciciSesDosya;
        geciciSesDosya = null;
        dinliyor = false;
        kayitModu = false;
        if (sesBtn != null) sesBtn.setText("🎙 Konuş");
        if (sesKaydedici != null) {
            try { sesKaydedici.stop(); } catch (Exception ignored) {}
            try { sesKaydedici.release(); } catch (Exception ignored) {}
            sesKaydedici = null;
        }
        if (dosya == null || !dosya.exists() || dosya.length() < 400) {
            if (dosya != null) dosya.delete();
            if (cevapTxt != null) cevapTxt.setText("Ses kaydı çok kısaydı, tekrar dene.");
            return;
        }
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) {
            dosya.delete();
            if (cevapTxt != null) cevapTxt.setText("Önce Jarvis uygulamasını açıp Google hesabını bağla.");
            return;
        }
        if (cevapTxt != null) cevapTxt.setText("⚡ Sesin yazıya çevriliyor…");
        ag.execute(() -> {
            HttpURLConnection conn = null;
            try {
                byte[] veri = new byte[(int) dosya.length()];
                try (FileInputStream fis = new FileInputStream(dosya)) {
                    int okunan = 0;
                    while (okunan < veri.length) {
                        int n = fis.read(veri, okunan, veri.length - okunan);
                        if (n <= 0) break;
                        okunan += n;
                    }
                }
                dosya.delete();
                URL url = new URL(MainActivity.JARVIS_URL + "/api/stt");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(25000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "audio/mp4");
                conn.setRequestProperty("X-Jarvis-Key", key);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(veri);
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
                JSONObject j = new JSONObject(sb.toString());
                final String metin = j.optString("text", "").trim();
                mainHandler.post(() -> {
                    if (code >= 200 && code < 300 && !metin.isEmpty()) {
                        soruYollaAkilli(metin);
                    } else {
                        if (cevapTxt != null) cevapTxt.setText("Sizi duyamadım, tekrar konuşun veya yazın.");
                    }
                });
            } catch (Exception e) {
                dosya.delete();
                mainHandler.post(() -> {
                    if (cevapTxt != null) cevapTxt.setText("Ses çevrilemedi: " + e.getMessage());
                });
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void dinlemeyiDurdur() {
        if (kayitOtoDurdur != null) {
            mainHandler.removeCallbacks(kayitOtoDurdur);
            kayitOtoDurdur = null;
        }
        dinliyor = false;
        kayitModu = false;
        if (sesBtn != null) sesBtn.setText("🎙 Konuş");
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        if (sesKaydedici != null) {
            try { sesKaydedici.stop(); } catch (Exception ignored) {}
            try { sesKaydedici.release(); } catch (Exception ignored) {}
            sesKaydedici = null;
        }
        if (geciciSesDosya != null) {
            geciciSesDosya.delete();
            geciciSesDosya = null;
        }
    }

    private void jarviseSor(final String soru, final boolean ekranDahil) {
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) {
            mainHandler.post(() -> {
                paneliAc();
                if (cevapTxt != null) cevapTxt.setText("Önce Jarvis uygulamasını açıp 1 kez Google hesabını bağla.");
            });
            return;
        }
        final String image = ekranDahil ? EkranYakalaYoneticisi.tazeGoruntuAl(60_000) : null;
        final String screenText = ekranDahil ? EkranYakalaYoneticisi.tazeMetinAl(60_000) : "";
        ekranIleSor = false;
        sesiDurdur();

        final String gorunenSoru = soru.isEmpty() ? "📸 Ekranı incele ve çöz" : (image != null ? "📸 " + soru : soru);
        mainHandler.post(() -> {
            if (kureView != null) {
                kureView.setVisibility(View.VISIBLE);
                kureView.setAktif(true);
            }
            if (image != null && panelView == null) {
                // Soruyu kapatmadan sadece üstte ince bir durum hapı göster!
                durumHapiGoster("✍️ Jarvis Mark V soruyu okuyor ve S-Pen ile hazırlıyor…");
            } else {
                ekranRozetGuncelle();
                if (cevapTxt != null) {
                    cevapTxt.setText("Sen: " + gorunenSoru + "\n\n⚡ Jarvis " + (image != null ? "ekranını inceliyor…" : "düşünüyor…"));
                }
            }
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
                if (image != null) {
                    body.put("image", image);
                    body.put("tahta", true);
                }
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
                    final JSONObject tahtaJson = resp.optJSONObject("tahta");
                    mainHandler.post(() -> {
                        durumHapiGizle();
                        if (tahtaJson != null) {
                            CozumTahtaGorunumu.CozumVeri veri = CozumTahtaGorunumu.CozumVeri.fromJson(tahtaJson);
                            tahtaAc(veri, yanit, key);
                            sesliOku(yanit, key);
                        } else {
                            if (panelView == null) paneliAc();
                            if (cevapTxt != null) cevapTxt.setText("Sen: " + gorunenSoru + "\n\nJARVİS: " + yanit);
                            sesliOku(yanit, key);
                        }
                    });
                } else {
                    final String err = resp.optString("error", "Sunucu hatası (" + code + ")");
                    mainHandler.post(() -> {
                        durumHapiGizle();
                        if (panelView == null) paneliAc();
                        if (cevapTxt != null) cevapTxt.setText("Hata: " + err);
                    });
                }
            } catch (Exception e) {
                mainHandler.post(() -> {
                    durumHapiGizle();
                    if (panelView == null) paneliAc();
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
