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
import android.graphics.Bitmap;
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
import android.speech.tts.TextToSpeech;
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
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Diğer tüm Android uygulamalarının üstünde yüzen Jarvis Mark X Küresi:
 * - Google Asistan hızında anlık görüş + <60ms yerel Türkçe sesli yanıt
 * - Jarvis Lens (S-Pen "Daire İçine Al")
 * - Canlı Şeffaf Ekran Çevirisi & Co-Pilot
 * - Hibrit Otonom Ekran & Oyun Ajanı + S-Pen Akıllı Tahta (v10.0.0 · Android 17).
 */
public class JarvisKureServisi extends Service {
    public static final String KANAL_ID = "jarvis_kure_kanal";
    public static final int BILDIRIM_ID = 4201;
    public static final String ACTION_ASISTAN_AC = "com.gorkemyorulmaz.jarvis.ASISTAN_AC";
    public static final String ACTION_EKRAN_HAZIR = "com.gorkemyorulmaz.jarvis.EKRAN_HAZIR";
    public static final String ACTION_EKRAN_IPTAL = "com.gorkemyorulmaz.jarvis.EKRAN_IPTAL";
    public static final String ACTION_LENS_BASLAT = "com.gorkemyorulmaz.jarvis.LENS_BASLAT";
    public static final String ACTION_CEVIR_BASLAT = "com.gorkemyorulmaz.jarvis.CEVIR_BASLAT";
    public static final String ACTION_OYUN_AJAN_BASLAT = "com.gorkemyorulmaz.jarvis.OYUN_AJAN_BASLAT";
    public static final String EXTRA_MOD = "jarvis_mod";
    public static final String EXTRA_GOREV = "jarvis_gorev";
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
    private SayfaUstuSpenKatmani sayfaSpenView;
    private LinearLayout notesHap;
    private CozumTahtaGorunumu.CozumVeri sonTahtaVeri;
    private String sonTahtaKonusma = "";
    private TextView durumHapiView;

    // Mark VI: Jarvis Lens, Canlı Şeffaf Çeviri, Co-Pilot Kartı & Ajan Durdurma Çubuğu
    private FrameLayout lensKatman;
    private JarvisCeviriKatmani ceviriKatmani;
    private LinearLayout ceviriKontrolHapi;
    private String sonCeviriMod = "cevir";
    private LinearLayout ajanDurdurHapi;
    private String bekleyenAjanMod = null;
    private String bekleyenAjanGorev = null;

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
    private TextToSpeech yerelTts;
    private volatile boolean yerelTtsHazir = false;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        calisiyor = true;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        bildirimBaslat();
        kureyiEkle();
        try {
            yerelTts = new TextToSpeech(this, status -> {
                if (status == TextToSpeech.SUCCESS && yerelTts != null) {
                    int r = yerelTts.setLanguage(new Locale("tr", "TR"));
                    if (r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED) {
                        yerelTts.setSpeechRate(1.10f);
                        yerelTts.setPitch(0.92f);
                        yerelTtsHazir = true;
                    }
                }
            });
        } catch (Exception ignored) {}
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
                            ? "⚡ Ekranını anında gördüm Görkem! Sorunu sor, '⭕ Lens' veya '🌐 Çevir' seç."
                            : "⚡ Jarvis Mark X hazır Görkem. Konuş, '⭕ Lens', '🌐 Çevir' veya '🎮 Oyun' seç.");
                }
            } else if (ACTION_LENS_BASLAT.equals(act)) {
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                lensAkisiniBaslat();
            } else if (ACTION_CEVIR_BASLAT.equals(act)) {
                String mod = intent.getStringExtra(EXTRA_MOD);
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                canliCevirAkisiniBaslat(mod != null && !mod.isEmpty() ? mod : "cevir");
            } else if (ACTION_OYUN_AJAN_BASLAT.equals(act)) {
                String mod = intent.getStringExtra(EXTRA_MOD);
                String gorev = intent.getStringExtra(EXTRA_GOREV);
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                ekraniKontrolEt(
                        (gorev != null && !gorev.trim().isEmpty()) ? gorev.trim() : "Ekrandaki görevi veya oyunu adım adım tamamla",
                        (mod != null && !mod.isEmpty()) ? mod : "genel"
                );
            } else if (ACTION_EKRAN_HAZIR.equals(act)) {
                ekranIleSor = true;
                if (kureView != null) kureView.setVisibility(View.VISIBLE);
                String hedef = intent.getStringExtra(EkranIzinActivity.EXTRA_HEDEF);
                boolean oto = intent.getBooleanExtra(EkranIzinActivity.EXTRA_OTOMATIK, false);
                String soru = intent.getStringExtra(EkranIzinActivity.EXTRA_SORU);
                if ("lens".equals(hedef)) {
                    lensKatmaniAc();
                } else if ("cevir".equals(hedef) || "yorumla".equals(hedef) || "silver_palace".equals(hedef) || "efootball".equals(hedef)) {
                    canliCevirSunucuyaGonder(hedef, soru != null ? soru : "");
                } else if ("ajan_baslat".equals(hedef)) {
                    String m = bekleyenAjanMod != null ? bekleyenAjanMod : "sira_tabanli";
                    String g = bekleyenAjanGorev != null ? bekleyenAjanGorev : (soru != null ? soru : "Oyunu oyna");
                    bekleyenAjanMod = null;
                    bekleyenAjanGorev = null;
                    ekraniKontrolEtIc(g, m);
                } else if (oto) {
                    String gonderilecek = (soru != null && !soru.trim().isEmpty()) ? soru.trim() : "";
                    jarviseSor(gonderilecek, true);
                } else {
                    if (panelView == null) paneliAc();
                    ekranRozetGuncelle();
                    if (cevapTxt != null) {
                        cevapTxt.setText("📸 Ekran yakalandı! Şimdi soruyu sor, '⭕ Lens' veya '✍️ Çöz'e bas.");
                    }
                }
            } else if (ACTION_EKRAN_IPTAL.equals(act)) {
                durumHapiGizle();
                bekleyenAjanMod = null;
                bekleyenAjanGorev = null;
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
        ekranKontrolDurdur = true;
        if (EkranYakalaServisi.hazir) {
            Intent dur = new Intent(this, EkranYakalaServisi.class);
            dur.setAction(EkranYakalaServisi.ACTION_DURDUR);
            try { startService(dur); } catch (Exception ignored) {}
        }
        sesiDurdur();
        if (yerelTts != null) {
            try { yerelTts.shutdown(); } catch (Exception ignored) {}
            yerelTts = null;
            yerelTtsHazir = false;
        }
        dinlemeyiDurdur();
        durumHapiGizle();
        ajanDurdurHapiGizle();
        lensKapat();
        ceviriKapat();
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
                .setContentTitle("Jarvis Mark VII · Lens & Ekran Ajanı Aktif")
                .setContentText("Yüzen küre, S-Pen Lens, Canlı Çeviri ve Oyun Co-Pilotu hazır.")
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

    private int[] gercekEkranBoyutu() {
        try {
            if (wm != null && Build.VERSION.SDK_INT >= 30) {
                android.graphics.Rect b = wm.getMaximumWindowMetrics().getBounds();
                if (b.width() > 100 && b.height() > 100) {
                    return new int[]{b.width(), b.height()};
                }
            }
        } catch (Exception ignored) {}
        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        return new int[]{Math.max(360, dm.widthPixels), Math.max(360, dm.heightPixels)};
    }

    /** Doğru şıkkı 1:1 fiziksel ekran koordinatında (kenar/görev çubuğu/inset kayması OLMADAN) kırmızı daireyle işaretler. */
    private void isaretKatmaniAc(CozumTahtaGorunumu.CozumVeri veri) {
        if (isaretView != null) {
            try { wm.removeView(isaretView); } catch (Exception ignored) {}
            isaretView = null;
        }
        if (veri == null || !veri.isaretVar) return;
        int[] boyut = gercekEkranBoyutu();
        IsaretDaireGorunumu iv = new IsaretDaireGorunumu(this);
        iv.ayarla(veri.isaretX, veri.isaretY, veri.isaretEtiket);
        WindowManager.LayoutParams ip = tamEkranSeffafParams(boyut[0], boyut[1], true);
        isaretView = iv;
        try { wm.addView(iv, ip); } catch (Exception ignored) { isaretView = null; }
    }

    /** Samsung Notes / PDF üzerinde kutusuz, tahtasız, %100 şeffaf ve dokunulmaz S-Pen mürekkep katmanı açar (ASLA kaydırmaz!). */
    private void sayfaSpenKatmaniAc(CozumTahtaGorunumu.CozumVeri veri) {
        if (sayfaSpenView != null) {
            try { wm.removeView(sayfaSpenView); } catch (Exception ignored) {}
            sayfaSpenView = null;
        }
        if (veri == null) return;
        int[] boyut = gercekEkranBoyutu();
        SayfaUstuSpenKatmani sv = new SayfaUstuSpenKatmani(this);
        sv.veriAyarla(veri);
        WindowManager.LayoutParams lp = tamEkranSeffafParams(boyut[0], boyut[1], true);
        sayfaSpenView = sv;
        try { wm.addView(sv, lp); } catch (Exception ignored) { sayfaSpenView = null; }
    }

    /** Android 11-17 sistem çubuğu/çentik/görev çubuğu kaymasını sıfırlayan gerçek 1:1 fiziksel ekran overlay parametreleri. */
    private WindowManager.LayoutParams tamEkranSeffafParams(int w, int h, boolean dokunulmaz) {
        int flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;
        if (dokunulmaz) {
            flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                    | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE;
        }
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                w, h,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                flags,
                PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = 0;
        lp.y = 0;
        if (Build.VERSION.SDK_INT >= 28) {
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        if (Build.VERSION.SDK_INT >= 30) {
            lp.setFitInsetsTypes(0);
            lp.setFitInsetsSides(0);
            lp.setFitInsetsIgnoringVisibility(true);
        }
        return lp;
    }

    private void notesHapGizle() {
        if (notesHap != null) {
            try { wm.removeView(notesHap); } catch (Exception ignored) {}
            notesHap = null;
        }
    }

    private void notesHapiGoster(final CozumTahtaGorunumu.CozumVeri veri, final String konusmaMetni, final String key) {
        notesHapGizle();
        LinearLayout hap = new LinearLayout(this);
        hap.setOrientation(LinearLayout.HORIZONTAL);
        hap.setGravity(Gravity.CENTER_VERTICAL);
        hap.setPadding(dp(12), dp(6), dp(8), dp(6));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(242, 6, 18, 35));
        bg.setCornerRadius(dp(20));
        bg.setStroke(dp(1), Color.rgb(56, 232, 255));
        hap.setBackground(bg);

        String kisaSonuc = (veri.sonuc != null && !veri.sonuc.isEmpty()) ? veri.sonuc : veri.baslik;
        TextView tv = new TextView(this);
        tv.setText("✍️ " + kisaSonuc);
        tv.setTextColor(Color.rgb(225, 248, 255));
        tv.setTextSize(13f);
        tv.setMaxWidth(dp(240));
        tv.setSingleLine(true);
        hap.addView(tv);

        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        bLp.leftMargin = dp(6);

        hap.addView(stilButon("↺ Tekrar Çiz", true, false, () -> {
            if (sayfaSpenView != null) sayfaSpenView.tekrarCiz();
        }), bLp);

        hap.addView(stilButon("📋 Tahta", false, false, () -> {
            tahtaAc(veri, konusmaMetni, key);
        }), bLp);

        hap.addView(stilButon("✕ Temizle", false, true, () -> {
            sesiDurdur();
            tahtaKapat();
        }), bLp);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.y = dp(46);
        notesHap = hap;
        try { wm.addView(hap, lp); } catch (Exception ignored) { notesHap = null; }
    }

    /**
     * Akıllı çözüm gösterici:
     * - Kendi tahtasını/penceresini otomatik AÇMAZ ve ASLA kaydırma dokunuşu göndermez;
     *   doğrudan Samsung Notes / PDF sayfası üzerinde %100 şeffaf, dokunmayı geçiren S-Pen mürekkebiyle
     *   şıkkı tam merkezinden işaretler ve çözüm adımlarını boş alana yazar!
     * - Kullanıcı isterse üstteki '📋 Tahta' düğmesiyle tam tahtayı açabilir.
     */
    private void cozumGoster(final CozumTahtaGorunumu.CozumVeri veri, final String konusmaMetni, final String key) {
        tahtaKapat();
        paneliKapat();
        durumHapiGizle();
        sonTahtaVeri = veri;
        sonTahtaKonusma = konusmaMetni != null ? konusmaMetni : "";
        sayfaSpenKatmaniAc(veri);
        notesHapiGoster(veri, konusmaMetni, key);
    }

    private void tahtaAc(CozumTahtaGorunumu.CozumVeri veri, String konusmaMetni, String key) {
        tahtaKapat();
        paneliKapat();
        durumHapiGizle();
        sonTahtaVeri = veri;
        sonTahtaKonusma = konusmaMetni != null ? konusmaMetni : "";

        // 1) Doğru şık işareti: 1:1 fiziksel ekran koordinatlı TAMAMEN DOKUNULMAZ (FLAG_NOT_TOUCHABLE) katman!
        isaretKatmaniAc(veri);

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
        notesHapGizle();
        if (sayfaSpenView != null) {
            try { wm.removeView(sayfaSpenView); } catch (Exception ignored) {}
            sayfaSpenView = null;
        }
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
        baslik.setText("⋮⋮ ⚡ JARVİS MARK VII · LENS, OYUN & SES");
        baslik.setTextColor(Color.rgb(56, 232, 255));
        baslik.setTextSize(12f);
        baslik.setLetterSpacing(0.08f);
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
                : "Hazırım Görkem! '⭕ Lens' (Daire Al), '🌐 Çevir', '🎮 Oyun' veya '✍️ Çöz' seçebilirsin.");
        scroll.addView(cevapTxt);

        LinearLayout.LayoutParams scLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(122));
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
            girisTxt.setHint("Sorunu yaz, komut ver veya oyun görevi söyle…");
            girisTxt.setHintTextColor(Color.argb(145, 180, 235, 255));
            girisTxt.setTextColor(Color.WHITE);
            girisTxt.setTextSize(13.5f);
            girisTxt.setImeOptions(EditorInfo.IME_ACTION_SEND);
            girisTxt.setSingleLine(true);
            girisTxt.setPadding(dp(10), dp(8), dp(10), dp(8));
            GradientDrawable inBg = new GradientDrawable();
            inBg.setColor(Color.argb(200, 2, 10, 20));
            inBg.setCornerRadius(dp(8));
            inBg.setStroke(dp(1), Color.argb(120, 56, 232, 255));
            girisTxt.setBackground(inBg);
            LinearLayout.LayoutParams inLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            inLp.bottomMargin = dp(7);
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

            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            bLp.rightMargin = dp(5);
            LinearLayout.LayoutParams bSonLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            LinearLayout.LayoutParams satLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            satLp.bottomMargin = dp(6);

            // 1. Satır: Konuş · Lens (Daire Al) · S-Pen Çöz · Sor
            LinearLayout satir1 = new LinearLayout(this);
            satir1.setOrientation(LinearLayout.HORIZONTAL);
            sesBtn = stilButon("🎙 Konuş", true, false, this::sesliDinlemeyiDegistir);
            satir1.addView(sesBtn, bLp);
            satir1.addView(stilButon("⭕ Lens", true, false, this::lensAkisiniBaslat), bLp);
            satir1.addView(stilButon("✍️ Çöz", false, false, () -> {
                String yazilan = girisTxt != null ? girisTxt.getText().toString().trim() : "";
                if (girisTxt != null) girisTxt.setText("");
                ekraniGorVeSor(yazilan, true, "");
            }), bLp);
            satir1.addView(stilButon("➤ Sor", false, false, gonder), bSonLp);
            root.addView(satir1, satLp);

            // Açılır Oyun & Co-Pilot alt çubuğu (başlangıçta gizli, '🎮 Oyun' ile açılır)
            final HorizontalScrollView oyunHsv = new HorizontalScrollView(this);
            oyunHsv.setHorizontalScrollBarEnabled(false);
            oyunHsv.setVisibility(View.GONE);
            LinearLayout oyunBar = new LinearLayout(this);
            oyunBar.setOrientation(LinearLayout.HORIZONTAL);
            LinearLayout.LayoutParams oLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            oLp.rightMargin = dp(5);
            oyunBar.addView(stilButon("♟️ Oyunu Oyna", true, false, () -> {
                String g = girisTxt != null && !girisTxt.getText().toString().trim().isEmpty()
                        ? girisTxt.getText().toString().trim()
                        : "Ekrandaki sıra tabanlı oyunda en iyi hamleleri sırayla oyna";
                ekraniKontrolEt(g, "sira_tabanli");
            }), oLp);
            oyunBar.addView(stilButon("⚽ eFootball AI", true, false, () ->
                    ekraniKontrolEt("eFootball Yapay Zekâ Kontrollü maçını başlat, bitince ödülleri al ve devam et", "efootball_ai")), oLp);
            oyunBar.addView(stilButon("⚽ Kadro Koç", false, false, () -> canliCevirAkisiniBaslat("efootball")), oLp);
            oyunBar.addView(stilButon("🕵️ Silver Palace", true, false, () -> canliCevirAkisiniBaslat("silver_palace")), oLp);
            oyunBar.addView(stilButon("🏰 SP Mülk", false, false, () ->
                    ekraniKontrolEt("Silver Palace Şehir Mülkü ve günlük ödül menülerini topla", "silver_palace_rutin")), oLp);
            oyunBar.addView(stilButon("📺 Yorumla", false, false, () -> canliCevirAkisiniBaslat("yorumla")));
            oyunHsv.addView(oyunBar);

            // 2. Satır: Canlı Çevir · Oyun/Co-Pilot · Kontrol · HUD
            LinearLayout satir2 = new LinearLayout(this);
            satir2.setOrientation(LinearLayout.HORIZONTAL);
            satir2.addView(stilButon("🌐 Çevir", false, false, () -> canliCevirAkisiniBaslat("cevir")), bLp);
            satir2.addView(stilButon("🎮 Oyun", true, false, () ->
                    oyunHsv.setVisibility(oyunHsv.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE)), bLp);
            satir2.addView(stilButon("🤖 Kontrol", JarvisErisimServisi.aktif(), false, () -> {
                String yazilan = girisTxt != null ? girisTxt.getText().toString().trim() : "";
                if (!JarvisErisimServisi.aktif()) {
                    erisimAyariniAc();
                    return;
                }
                if (yazilan.isEmpty()) {
                    if (cevapTxt != null) {
                        cevapTxt.setText("🤖 Tam otonom kontrol hazır! Örn: 'YouTube'u aç ve müzik ara' yaz veya '🎮 Oyun'dan eFootball/Silver Palace/Oyun Oynat seç.");
                    }
                    return;
                }
                if (girisTxt != null) girisTxt.setText("");
                ekraniKontrolEt(yazilan, "genel");
            }), bLp);
            satir2.addView(stilButon("⚡ HUD", false, false, () -> {
                tahtaKapat();
                paneliKapat();
                jarvisTamEkranAc();
            }), bSonLp);
            root.addView(satir2, satLp);
            root.addView(oyunHsv, satLp);

            // 3. Satır: Hızlı Makrolar (Ders · Sabah · Gece) + Sustur
            LinearLayout satir3 = new LinearLayout(this);
            satir3.setOrientation(LinearLayout.HORIZONTAL);
            satir3.addView(stilButon("📚 Ders", false, false, () -> makroCalistirKure("ders_modu")), bLp);
            satir3.addView(stilButon("☀️ Sabah", false, false, () -> makroCalistirKure("sabah_baslat")), bLp);
            ekranEkleBtn = stilButon("📸 Ekran", false, false, () -> {
                if (ekranIleSor) {
                    ekranIleSor = false;
                    EkranYakalaYoneticisi.temizle();
                    ekranRozetGuncelle();
                } else {
                    ekraniGorVeSor("", false, "");
                }
            });
            satir3.addView(ekranEkleBtn, bLp);
            susturBtn = stilButon("⏹ Durdur", false, true, () -> {
                ekranKontrolDurdur = true;
                ceviriKapat();
                lensKapat();
                ajanDurdurHapiGizle();
                sesiDurdur();
            });
            satir3.addView(susturBtn, bSonLp);
            root.addView(satir3);
        }

        int ekranW = getResources().getDisplayMetrics().widthPixels;
        int panelW = Math.max(dp(350), Math.min(dp(530), (int) (ekranW * 0.80f)));
        panelParams = new WindowManager.LayoutParams(
                panelW, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT
        );
        panelParams.gravity = Gravity.TOP | Gravity.START;
        panelParams.x = (ekranW - panelW) / 2;
        panelParams.y = dp(48);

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

    // ==================== 1. ÖZELLİK: JARVİS LENS ("DAİRE İÇİNE AL") ====================

    private void lensAkisiniBaslat() {
        paneliKapat();
        tahtaKapat();
        ceviriKapat();
        if (EkranYakalaYoneticisi.tazeBitmapAl(8_000) != null) {
            lensKatmaniAc();
            return;
        }
        ekraniGorVeSor("", false, "lens");
    }

    private void lensKatmaniAc() {
        lensKapat();
        final Bitmap bmp = EkranYakalaYoneticisi.tazeBitmapAl(45_000);
        if (bmp == null) {
            Toast.makeText(this, "Ekran görüntüsü alınamadı, tekrar dene.", Toast.LENGTH_SHORT).show();
            return;
        }
        final FrameLayout kapsayici = new FrameLayout(this);
        final float[] sonKutu = new float[]{0.1f, 0.1f, 0.9f, 0.9f};

        final LinearLayout aksiyonBar = new LinearLayout(this);
        aksiyonBar.setOrientation(LinearLayout.HORIZONTAL);
        aksiyonBar.setGravity(Gravity.CENTER);
        aksiyonBar.setPadding(dp(10), dp(8), dp(10), dp(8));
        GradientDrawable aBg = new GradientDrawable();
        aBg.setColor(Color.argb(242, 5, 18, 34));
        aBg.setCornerRadius(dp(14));
        aBg.setStroke(dp(1), Color.rgb(56, 232, 255));
        aksiyonBar.setBackground(aBg);
        aksiyonBar.setVisibility(View.GONE);

        final JarvisLensGorunumu lensView = new JarvisLensGorunumu(this, bmp, (l, t, r, b) -> {
            sonKutu[0] = l;
            sonKutu[1] = t;
            sonKutu[2] = r;
            sonKutu[3] = b;
            aksiyonBar.setVisibility(View.VISIBLE);
        });
        kapsayici.addView(lensView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        // Üst bilgi + Her zaman görünür İptal düğmesi
        LinearLayout ustBar = new LinearLayout(this);
        ustBar.setOrientation(LinearLayout.HORIZONTAL);
        ustBar.setGravity(Gravity.CENTER_VERTICAL);
        ustBar.setPadding(dp(14), dp(8), dp(14), dp(8));
        GradientDrawable uBg = new GradientDrawable();
        uBg.setColor(Color.argb(230, 5, 18, 34));
        uBg.setCornerRadius(dp(18));
        uBg.setStroke(dp(1), Color.rgb(56, 232, 255));
        ustBar.setBackground(uBg);

        TextView bilgi = new TextView(this);
        bilgi.setText("⭕ JARVİS LENS · S-Pen veya parmağınla daire içine al");
        bilgi.setTextColor(Color.rgb(120, 244, 255));
        bilgi.setTextSize(13f);
        ustBar.addView(bilgi);

        Button iptalBtn = stilButon("✕ İptal", false, true, this::lensKapat);
        LinearLayout.LayoutParams ipLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        ipLp.leftMargin = dp(10);
        ustBar.addView(iptalBtn, ipLp);

        FrameLayout.LayoutParams ustLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        ustLp.topMargin = dp(48);
        kapsayici.addView(ustBar, ustLp);

        // Alt aksiyon çipleri: Nedir · Çevir · S-Pen Çöz · Özetle · Yeniden
        LinearLayout.LayoutParams chipLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        chipLp.rightMargin = dp(6);
        aksiyonBar.addView(stilButon("🔍 Nedir", true, false, () -> lensGonder(bmp, sonKutu, "tanimla")), chipLp);
        aksiyonBar.addView(stilButon("🌐 Çevir", true, false, () -> lensGonder(bmp, sonKutu, "cevir")), chipLp);
        aksiyonBar.addView(stilButon("✍️ S-Pen Çöz", true, false, () -> lensGonder(bmp, sonKutu, "coz")), chipLp);
        aksiyonBar.addView(stilButon("📝 Özetle", false, false, () -> lensGonder(bmp, sonKutu, "ozetle")), chipLp);
        aksiyonBar.addView(stilButon("↺ Yeniden", false, false, () -> {
            lensView.sifirla();
            aksiyonBar.setVisibility(View.GONE);
        }));

        FrameLayout.LayoutParams altLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        altLp.bottomMargin = dp(36);
        kapsayici.addView(aksiyonBar, altLp);

        int[] lensBoyut = gercekEkranBoyutu();
        WindowManager.LayoutParams lp = tamEkranSeffafParams(lensBoyut[0], lensBoyut[1], false);
        lensKatman = kapsayici;
        try { wm.addView(kapsayici, lp); } catch (Exception ignored) { lensKatman = null; }
    }

    private void lensKapat() {
        if (lensKatman != null) {
            try { wm.removeView(lensKatman); } catch (Exception ignored) {}
            lensKatman = null;
        }
    }

    private void lensGonder(final Bitmap bmp, final float[] kutu, final String mod) {
        final String key = eslesmeAnahtari();
        final float pad = 0.025f;
        final float cropL = Math.max(0f, Math.min(kutu[0], kutu[2]) - pad);
        final float cropT = Math.max(0f, Math.min(kutu[1], kutu[3]) - pad);
        final float cropR = Math.min(1f, Math.max(kutu[0], kutu[2]) + pad);
        final float cropB = Math.min(1f, Math.max(kutu[1], kutu[3]) + pad);
        final String kirpik = "coz".equals(mod)
                ? EkranYakalaYoneticisi.kirpVeIzgaraliDataUrlAl(bmp, kutu[0], kutu[1], kutu[2], kutu[3])
                : EkranYakalaYoneticisi.kirpVeDataUrlAl(bmp, kutu[0], kutu[1], kutu[2], kutu[3]);
        lensKapat();
        if (key.isEmpty() || kirpik == null) {
            Toast.makeText(this, "Önce Jarvis uygulamasından Google hesabını bağla.", Toast.LENGTH_LONG).show();
            return;
        }
        durumHapiGoster("⭕ Jarvis Lens bölgeyi analiz ediyor…");
        ag.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(MainActivity.JARVIS_URL + "/api/asistan/lens");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(40000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("X-Jarvis-Key", key);
                JSONObject body = new JSONObject();
                body.put("goruntu", kirpik);
                body.put("mod", mod);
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
                mainHandler.post(() -> {
                    durumHapiGizle();
                    if (resp.optBoolean("ok", false)) {
                        JSONObject tahtaJson = resp.optJSONObject("tahta");
                        String ses = resp.optString("sesMetni", resp.optString("ozet", ""));
                        if (tahtaJson != null) {
                            CozumTahtaGorunumu.CozumVeri veri = CozumTahtaGorunumu.CozumVeri.fromJson(tahtaJson);
                            // Kırpılan Lens kutusundaki (0..1) koordinatları tam ekran (0..1) koordinatına geri haritala!
                            float cropW = Math.max(0.05f, cropR - cropL);
                            float cropH = Math.max(0.05f, cropB - cropT);
                            if (veri.isaretVar) {
                                veri.isaretX = Math.max(0.02f, Math.min(0.98f, cropL + veri.isaretX * cropW));
                                veri.isaretY = Math.max(0.04f, Math.min(0.96f, cropT + veri.isaretY * cropH));
                            }
                            veri.alanX = Math.max(0.02f, Math.min(0.88f, cropL + veri.alanX * cropW));
                            veri.alanY = Math.max(0.08f, Math.min(0.86f, cropT + veri.alanY * cropH));
                            veri.alanW = Math.max(0.14f, Math.min(0.96f - veri.alanX, veri.alanW * cropW));
                            veri.alanH = Math.max(0.14f, Math.min(0.94f - veri.alanY, veri.alanH * cropH));
                            cozumGoster(veri, ses, key);
                            sesliOku(ses, key);
                        } else {
                            paneliAc();
                            StringBuilder metin = new StringBuilder();
                            metin.append("⭕ ").append(resp.optString("baslik", "Jarvis Lens")).append("\n\n");
                            String cev = resp.optString("cevirme", "");
                            if (!cev.isEmpty()) metin.append("🌐 Çeviri:\n").append(cev).append("\n\n");
                            metin.append(resp.optString("ozet", ""));
                            String det = resp.optString("detay", "");
                            if (!det.isEmpty() && !det.equals(cev) && !det.equals(resp.optString("ozet", ""))) {
                                metin.append("\n\n").append(det);
                            }
                            if (cevapTxt != null) cevapTxt.setText(metin.toString());
                            if (!ses.isEmpty()) sesliOku(ses, key);
                        }
                    } else {
                        paneliAc();
                        if (cevapTxt != null) cevapTxt.setText("Lens hatası: " + resp.optString("error", "Çözümlenemedi"));
                    }
                });
            } catch (Exception e) {
                mainHandler.post(() -> {
                    durumHapiGizle();
                    paneliAc();
                    if (cevapTxt != null) cevapTxt.setText("Lens bağlantı hatası: " + e.getMessage());
                });
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    // ==================== 6. ÖZELLİK: CANLI ŞEFFAF ÇEVİRİ & OYUN CO-PİLOT ====================

    private void canliCevirAkisiniBaslat(String mod) {
        sonCeviriMod = mod;
        ceviriKapat();
        ekraniGorVeSor("", false, mod);
    }

    private void canliCevirSunucuyaGonder(final String mod, final String soru) {
        final String key = eslesmeAnahtari();
        final String img = EkranYakalaYoneticisi.tazeGoruntuAl(45_000);
        if (key.isEmpty() || img == null) {
            paneliAc();
            if (cevapTxt != null) cevapTxt.setText("Ekran görüntüsü veya Google bağlantısı eksik.");
            return;
        }
        String etiket = "cevir".equals(mod) ? "🌐 Canlı çeviri hazırlanıyor…"
                : "silver_palace".equals(mod) ? "🕵️ Silver Palace Dedektif Co-Pilot inceliyor…"
                : "efootball".equals(mod) ? "⚽ eFootball Kadro & Taktik analiz ediliyor…"
                : "🎮 Ekran yorumlanıyor…";
        durumHapiGoster(etiket);

        ag.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(MainActivity.JARVIS_URL + "/api/asistan/ekran-cevir");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(40000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("X-Jarvis-Key", key);
                JSONObject body = new JSONObject();
                body.put("goruntu", img);
                body.put("mod", mod);
                if (soru != null && !soru.isEmpty()) body.put("soru", soru);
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
                mainHandler.post(() -> {
                    durumHapiGizle();
                    if (!resp.optBoolean("ok", false)) {
                        paneliAc();
                        if (cevapTxt != null) cevapTxt.setText("Analiz hatası: " + resp.optString("error", "Bilinmeyen hata"));
                        return;
                    }
                    JSONArray kutular = resp.optJSONArray("kutular");
                    if (kutular != null && kutular.length() > 0) {
                        ceviriKatmaniAc(kutular, mod);
                    }
                    String ses = resp.optString("sesMetni", resp.optString("ozet", ""));
                    if (!"cevir".equals(mod) || kutular == null || kutular.length() == 0) {
                        paneliAc();
                        StringBuilder out = new StringBuilder();
                        out.append(resp.optString("baslik", "Jarvis Co-Pilot")).append("\n\n");
                        out.append(resp.optString("ozet", ""));
                        JSONArray on = resp.optJSONArray("oneriler");
                        if (on != null && on.length() > 0) {
                            out.append("\n\n🎯 Öneriler:");
                            for (int i = 0; i < on.length(); i++) out.append("\n• ").append(on.optString(i));
                        }
                        JSONArray ip = resp.optJSONArray("ipuclari");
                        if (ip != null && ip.length() > 0) {
                            out.append("\n\n🔎 İpuçları:");
                            for (int i = 0; i < ip.length(); i++) out.append("\n• ").append(ip.optString(i));
                        }
                        if (cevapTxt != null) cevapTxt.setText(out.toString());
                    }
                    if (!ses.isEmpty()) sesliOku(ses, key);
                });
            } catch (Exception e) {
                mainHandler.post(() -> {
                    durumHapiGizle();
                    paneliAc();
                    if (cevapTxt != null) cevapTxt.setText("Bağlantı hatası: " + e.getMessage());
                });
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void ceviriKatmaniAc(JSONArray kutular, final String mod) {
        ceviriKapat();
        JarvisCeviriKatmani katman = new JarvisCeviriKatmani(this);
        katman.kutulariAyarla(kutular);
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.START;
        ceviriKatmani = katman;
        try { wm.addView(katman, lp); } catch (Exception ignored) { ceviriKatmani = null; }

        // Sağ üstte küçük, ekrana dokunmayı engellemeyen kontrol hapı (Yenile / Kapat)
        LinearLayout hap = new LinearLayout(this);
        hap.setOrientation(LinearLayout.HORIZONTAL);
        hap.setPadding(dp(8), dp(6), dp(8), dp(6));
        GradientDrawable hBg = new GradientDrawable();
        hBg.setColor(Color.argb(235, 5, 18, 36));
        hBg.setCornerRadius(dp(18));
        hBg.setStroke(dp(1), Color.rgb(56, 232, 255));
        hap.setBackground(hBg);
        LinearLayout.LayoutParams mLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        mLp.rightMargin = dp(6);
        hap.addView(stilButon("↻ Yenile", true, false, () -> canliCevirAkisiniBaslat(mod)), mLp);
        hap.addView(stilButon("✕ Çeviriyi Kapat", false, true, this::ceviriKapat));

        WindowManager.LayoutParams hp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
        );
        hp.gravity = Gravity.TOP | Gravity.END;
        hp.x = dp(14);
        hp.y = dp(48);
        ceviriKontrolHapi = hap;
        try { wm.addView(hap, hp); } catch (Exception ignored) { ceviriKontrolHapi = null; }
    }

    private void ceviriKapat() {
        if (ceviriKatmani != null) {
            try { wm.removeView(ceviriKatmani); } catch (Exception ignored) {}
            ceviriKatmani = null;
        }
        if (ceviriKontrolHapi != null) {
            try { wm.removeView(ceviriKontrolHapi); } catch (Exception ignored) {}
            ceviriKontrolHapi = null;
        }
    }

    // ==================== 5. ÖZELLİK: YÜZEN KÜREDEN HIZLI MAKRO ====================

    private void makroCalistirKure(final String makroId) {
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) return;
        paneliKapat();
        durumHapiGoster("⚡ Makro çalıştırılıyor…");
        ag.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(MainActivity.JARVIS_URL + "/api/makro/calistir");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(25000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("X-Jarvis-Key", key);
                JSONObject body = new JSONObject();
                body.put("id", makroId);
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
                String ses = resp.optString("sesMetni", "Makro uygulandı efendim.");
                JSONObject aks = resp.optJSONObject("istemciAksiyonlar");
                mainHandler.post(() -> {
                    durumHapiGizle();
                    if (aks != null) {
                        String app = aks.optString("androidUygulama", "");
                        if (app.isEmpty()) app = aks.optString("muzikUygulama", "");
                        if (!app.isEmpty()) JarvisErisimServisi.uygulamaAcGenel(JarvisKureServisi.this, app);
                    }
                    Toast.makeText(JarvisKureServisi.this, "⚡ " + ses, Toast.LENGTH_LONG).show();
                    sesliOku(ses, key);
                });
            } catch (Exception e) {
                mainHandler.post(() -> {
                    durumHapiGizle();
                    Toast.makeText(JarvisKureServisi.this, "Makro hatası: " + e.getMessage(), Toast.LENGTH_SHORT).show();
                });
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void ekraniGorVeSor(String soru, boolean otomatikSor) {
        ekraniGorVeSor(soru, otomatikSor, "");
    }

    /**
     * Ekranı temizce yakalar (mevcut PDF/oyun/uygulamadan ayrılmadan):
     * hedef: "" (tahta/sohbet) | "lens" | "cevir" | "yorumla" | "silver_palace" | "efootball" | "ajan_baslat"
     */
    private void ekraniGorVeSor(String soru, boolean otomatikSor, String hedef) {
        tahtaKapat();
        paneliKapat();
        durumHapiGizle();
        if (kureView != null) kureView.setVisibility(View.INVISIBLE);

        if (EkranYakalaServisi.hazir) {
            Intent cek = new Intent(this, EkranYakalaServisi.class);
            cek.setAction(EkranYakalaServisi.ACTION_KARE_CEK);
            cek.putExtra(EkranIzinActivity.EXTRA_SORU, soru);
            cek.putExtra(EkranIzinActivity.EXTRA_OTOMATIK, otomatikSor);
            cek.putExtra(EkranIzinActivity.EXTRA_HEDEF, hedef);
            try {
                startService(cek);
                return;
            } catch (Exception ignored) {}
        }

        if ((hedef == null || hedef.isEmpty()) && EkranYakalaYoneticisi.tazeGoruntuAl(12_000) != null) {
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
        i.putExtra(EkranIzinActivity.EXTRA_HEDEF, hedef);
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
                || low.contains("oyunu oyna")
                || low.contains("benim yerime oyna")
                || low.contains("efootball")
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
                || low.contains("wifi")
                || low.contains("wi-fi")
                || low.contains("bluetooth")
                || low.contains("ekran ayar")
                || low.contains("ses ayar")
                || low.contains("pil ayar")
                || low.contains("konum ayar")
                || low.contains("notları aç")
                || low.contains("galeriyi aç")
                || low.contains("kamerayı aç")
                || low.contains("uygulamasını aç");
    }

    private void erisimAyariniAc() {
        Toast.makeText(this, "Yüklü uygulamalar → 'Jarvis Mark VII · Ekran & Oyun Ajanı'nı AÇ!", Toast.LENGTH_LONG).show();
        Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); } catch (Exception ignored) {}
    }

    private void ajanDurdurHapiGoster(String mesaj) {
        ajanDurdurHapiGizle();
        LinearLayout hap = new LinearLayout(this);
        hap.setOrientation(LinearLayout.HORIZONTAL);
        hap.setGravity(Gravity.CENTER_VERTICAL);
        hap.setPadding(dp(12), dp(6), dp(8), dp(6));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(240, 6, 20, 38));
        bg.setCornerRadius(dp(20));
        bg.setStroke(dp(1), Color.rgb(56, 232, 255));
        hap.setBackground(bg);

        TextView tv = new TextView(this);
        tv.setText(mesaj);
        tv.setTextColor(Color.rgb(225, 248, 255));
        tv.setTextSize(12.5f);
        tv.setMaxWidth(dp(340));
        tv.setSingleLine(true);
        hap.addView(tv);

        Button durBtn = stilButon("⏹ DURDUR", false, true, () -> {
            ekranKontrolDurdur = true;
            ajanDurdurHapiGizle();
            Toast.makeText(this, "Ajan durduruldu.", Toast.LENGTH_SHORT).show();
        });
        LinearLayout.LayoutParams dLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        dLp.leftMargin = dp(8);
        hap.addView(durBtn, dLp);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.y = dp(48);
        ajanDurdurHapi = hap;
        try { wm.addView(hap, lp); } catch (Exception ignored) { ajanDurdurHapi = null; }
    }

    private void ajanDurdurHapiGizle() {
        if (ajanDurdurHapi != null) {
            try { wm.removeView(ajanDurdurHapi); } catch (Exception ignored) {}
            ajanDurdurHapi = null;
        }
    }

    private void ekraniKontrolEt(final String gorev) {
        ekraniKontrolEt(gorev, "genel");
    }

    /** Hibrit Ekran & Oyun Ajanı: oyun modlarında canlı görüntü görüşünü (EkranYakalaServisi) otomatik açar! */
    private void ekraniKontrolEt(final String gorev, final String mod) {
        if (!JarvisErisimServisi.aktif()) {
            erisimAyariniAc();
            return;
        }
        boolean oyunModu = !"genel".equals(mod);
        if (oyunModu && !EkranYakalaServisi.hazir) {
            bekleyenAjanMod = mod;
            bekleyenAjanGorev = gorev;
            ekraniGorVeSor(gorev, false, "ajan_baslat");
            return;
        }
        ekraniKontrolEtIc(gorev, mod);
    }

    private void ekraniKontrolEtIc(final String gorev, final String mod) {
        final String key = eslesmeAnahtari();
        if (key.isEmpty()) {
            if (cevapTxt != null) cevapTxt.setText("Önce Jarvis uygulamasını açıp Google hesabını bağla.");
            return;
        }
        ekranKontrolDurdur = false;
        sesiDurdur();
        paneliKapat();
        final int maxAdim = "efootball_ai".equals(mod) ? 30
                : "sira_tabanli".equals(mod) ? 25
                : "silver_palace_rutin".equals(mod) ? 12 : 15;
        final boolean gorselKullan = !"genel".equals(mod) || EkranYakalaServisi.hazir;
        ajanDurdurHapiGoster("🤖 " + ("genel".equals(mod) ? "Ekran Ajanı" : "Oyun Ajanı") + " başlıyor…");

        ag.execute(() -> {
            List<String> gecmis = new ArrayList<>();
            String sonAciklama = "Tamamlandı efendim.";
            try {
                for (int adim = 1; adim <= maxAdim; adim++) {
                    if (ekranKontrolDurdur) {
                        sonAciklama = "Ajan kullanıcı tarafından durduruldu.";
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
                    body.put("mod", mod);
                    body.put("paket", ekran.optString("paket", ""));
                    body.put("ekranW", ekran.optInt("ekranW", 1200));
                    body.put("ekranH", ekran.optInt("ekranH", 1920));
                    body.put("ogeler", ekran.optJSONArray("ogeler"));
                    body.put("gecmisAdimlar", new JSONArray(gecmis));
                    body.put("adimNo", adim);
                    if (gorselKullan && EkranYakalaServisi.hazir) {
                        String kare = EkranYakalaServisi.anlikDataUrlAl();
                        if (kare != null) body.put("goruntu", kare);
                    }

                    HttpURLConnection conn = null;
                    JSONObject resp;
                    try {
                        URL url = new URL(MainActivity.JARVIS_URL + "/api/asistan/ekran-kontrol");
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("POST");
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(28000);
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
                    final String goster = "🤖 (" + adim + "/" + maxAdim + ") " + sonAciklama;
                    mainHandler.post(() -> ajanDurdurHapiGoster(goster));

                    JSONObject eylem = resp.optJSONObject("eylem");
                    if ("onay_gerekli".equals(durum)) {
                        sonAciklama = "⚠️ Güvenlik / Onay: " + sonAciklama;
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
                    int bekleMs = resp.optInt("onerilenBeklemeMs", "efootball_ai".equals(mod) ? 2600 : 1250);
                    try { Thread.sleep(Math.max(600, Math.min(10000, bekleMs))); } catch (InterruptedException ignored) { break; }
                }
            } catch (Exception e) {
                sonAciklama = "Ekran ajanı hatası: " + e.getMessage();
            }

            final String finalMesaj = sonAciklama;
            mainHandler.post(() -> {
                ajanDurdurHapiGizle();
                Toast.makeText(JarvisKureServisi.this, "🤖 " + finalMesaj, Toast.LENGTH_LONG).show();
                sesliOku(finalMesaj, key);
            });
        });
    }

    private void soruYollaAkilli(String metin) {
        String low = metin.toLowerCase();
        if (low.contains("daire içine al") || low.contains("jarvis lens") || low.equals("lens")) {
            lensAkisiniBaslat();
            return;
        }
        if (low.contains("ekranı çevir") || low.contains("ekrani cevir") || low.contains("altyazı çevir")) {
            canliCevirAkisiniBaslat("cevir");
            return;
        }
        if (low.contains("silver palace")) {
            canliCevirAkisiniBaslat("silver_palace");
            return;
        }
        if (low.contains("ders modu")) { makroCalistirKure("ders_modu"); return; }
        if (low.contains("sabah başlat") || low.contains("sabah modu")) { makroCalistirKure("sabah_baslat"); return; }
        if (low.contains("gece modu")) { makroCalistirKure("gece_modu"); return; }
        if (ekranKontrolKomutuMu(low)) {
            String mod = low.contains("efootball") ? "efootball_ai"
                    : (low.contains("oyunu oyna") || low.contains("benim yerime oyna")) ? "sira_tabanli" : "genel";
            ekraniKontrolEt(metin, mod);
            return;
        }
        boolean ekranIstiyor = ekranIleSor
                || low.contains("ekran")
                || low.contains("bu soru")
                || low.contains("soruyu çöz")
                || low.contains("cevabı ne")
                || low.contains("burada ne")
                || low.contains("bu uygulama")
                || low.contains("bunu çöz")
                || low.contains("işaretle")
                || low.contains("isaretle")
                || low.contains("üzerine çiz")
                || low.contains("uzerine ciz")
                || low.contains("notlara çiz")
                || low.contains("yuvarlak içine al");
        long tazeSure = EkranYakalaServisi.hazir ? 4_000L : 35_000L;
        if (ekranIstiyor && EkranYakalaYoneticisi.tazeGoruntuAl(tazeSure) == null) {
            ekraniGorVeSor(metin, true, "");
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
        final String low = soru == null ? "" : soru.toLowerCase(Locale.ROOT);
        final boolean tahtaGerekli = ekranDahil && low.matches(".*(çöz|coz|tahta|denklem|türev|integral|logaritma|polinom|şık|sik|test sorusu|sınav sorusu|adım adım|adim adim).*");
        final String image = ekranDahil
                ? (tahtaGerekli ? EkranYakalaYoneticisi.tazeIzgaraliGoruntuAl(60_000) : EkranYakalaYoneticisi.tazeHizliGoruntuAl(60_000))
                : null;
        final String screenText = ekranDahil ? EkranYakalaYoneticisi.tazeMetinAl(60_000) : "";
        ekranIleSor = false;
        sesiDurdur();

        final String gorunenSoru = soru.isEmpty() ? "⚡ Ekranı incele" : (image != null ? "📸 " + soru : soru);
        mainHandler.post(() -> {
            if (kureView != null) {
                kureView.setVisibility(View.VISIBLE);
                kureView.setAktif(true);
            }
            if (image != null && panelView == null && tahtaGerekli) {
                durumHapiGoster("✍️ Jarvis Mark X soruyu S-Pen için hazırlıyor…");
            } else {
                ekranRozetGuncelle();
                if (cevapTxt != null) {
                    cevapTxt.setText("Sen: " + gorunenSoru + "\n\n⚡ Jarvis " + (image != null ? "anında görüyor…" : "yanıtlıyor…"));
                }
            }
        });

        ag.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(MainActivity.JARVIS_URL + "/api/asistan/sor");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(35000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("X-Jarvis-Key", key);

                JSONObject body = new JSONObject();
                body.put("text", soru);
                if (image != null) {
                    body.put("image", image);
                    body.put("tahta", tahtaGerekli);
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
                    final int sureMs = resp.optInt("ms", 0);
                    final JSONObject tahtaJson = resp.optJSONObject("tahta");
                    mainHandler.post(() -> {
                        durumHapiGizle();
                        if (tahtaJson != null) {
                            CozumTahtaGorunumu.CozumVeri veri = CozumTahtaGorunumu.CozumVeri.fromJson(tahtaJson);
                            cozumGoster(veri, yanit, key);
                            sesliOku(yanit, key);
                        } else {
                            if (panelView == null) paneliAc();
                            String sureNot = sureMs > 0 ? ("  (" + String.format(Locale.ROOT, "%.1f", sureMs / 1000.0) + " sn)") : "";
                            if (cevapTxt != null) cevapTxt.setText("Sen: " + gorunenSoru + "\n\n⚡ JARVİS" + sureNot + ": " + yanit);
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
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null) {
                am.setMode(android.media.AudioManager.MODE_NORMAL);
                am.setSpeakerphoneOn(false);
            }
            String kisa = metin.length() > 650 ? metin.substring(0, 650) : metin;
            // ⚡ Google Asistan hızı: yerel cihaz Türkçe TTS hazırsa 0 ms ağ beklemesiyle (<60 ms) anında konuş!
            if (yerelTtsHazir && yerelTts != null) {
                yerelTts.setAudioAttributes(new AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .setUsage(AudioAttributes.USAGE_ASSISTANT)
                        .build());
                yerelTts.speak(kisa, TextToSpeech.QUEUE_FLUSH, null, "jarvis_" + System.currentTimeMillis());
                return;
            }
            String sesUrl = MainActivity.JARVIS_URL + "/api/tts?text=" + Uri.encode(kisa) + "&kkey=" + Uri.encode(key);
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .setUsage(AudioAttributes.USAGE_MEDIA)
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
        if (yerelTts != null) {
            try { yerelTts.stop(); } catch (Exception ignored) {}
        }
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
