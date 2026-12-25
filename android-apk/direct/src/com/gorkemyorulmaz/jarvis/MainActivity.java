package com.gorkemyorulmaz.jarvis;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;

public class MainActivity extends Activity {
    public static final String JARVIS_URL = "https://jarvis-gorkem.cloud.run";
    public static final String EXTRA_AC_URL = "jarvis_ac_url";
    public static final String EXTRA_SESLI_DINLE = "jarvis_sesli_dinle";
    private static final int REQ_SPEECH = 7701;
    private static final int REQ_PERM = 7702;

    private Button kureBtn;
    private TextView durumTxt;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (intentIsle(getIntent())) return;
        arayuzKur();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        intentIsle(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (kureBtn != null) kureDurumGuncelle();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_SPEECH && res == RESULT_OK && data != null) {
            ArrayList<String> list = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (list != null && !list.isEmpty()) {
                String metin = list.get(0).trim();
                if (!metin.isEmpty()) {
                    acJarvis(JARVIS_URL + "?q=" + Uri.encode(metin));
                    finish();
                    return;
                }
            }
        }
        if (kureBtn == null) arayuzKur();
    }

    private boolean intentIsle(Intent intent) {
        if (intent == null) return false;
        String ozel = intent.getStringExtra(EXTRA_AC_URL);
        if (ozel != null && !ozel.isEmpty()) {
            acJarvis(ozel);
            finish();
            return true;
        }
        if (intent.getBooleanExtra(EXTRA_SESLI_DINLE, false)) {
            intent.removeExtra(EXTRA_SESLI_DINLE);
            sesliKomutBaslat();
            return true;
        }
        return false;
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private Button dugme(String metin, boolean vurgu, Runnable onTikla) {
        Button b = new Button(this);
        b.setText(metin);
        b.setTextSize(15f);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setPadding(dp(18), dp(13), dp(18), dp(13));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(vurgu ? Color.argb(175, 14, 165, 233) : Color.argb(55, 56, 232, 255));
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), Color.rgb(56, 232, 255));
        b.setBackground(bg);
        b.setOnClickListener(v -> onTikla.run());
        return b;
    }

    private void arayuzKur() {
        getWindow().setStatusBarColor(Color.parseColor("#030A14"));
        getWindow().setNavigationBarColor(Color.parseColor("#030A14"));

        LinearLayout kok = new LinearLayout(this);
        kok.setOrientation(LinearLayout.VERTICAL);
        kok.setGravity(Gravity.CENTER);
        kok.setBackgroundColor(Color.parseColor("#030A14"));
        kok.setPadding(dp(28), dp(28), dp(28), dp(28));

        LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        kart.setGravity(Gravity.CENTER_HORIZONTAL);
        kart.setPadding(dp(26), dp(26), dp(26), dp(26));
        GradientDrawable kartBg = new GradientDrawable();
        kartBg.setColor(Color.parseColor("#071525"));
        kartBg.setCornerRadius(dp(18));
        kartBg.setStroke(dp(1), Color.argb(170, 56, 232, 255));
        kart.setBackground(kartBg);

        KureGorunumu kure = new KureGorunumu(this);
        LinearLayout.LayoutParams kLp = new LinearLayout.LayoutParams(dp(96), dp(96));
        kLp.bottomMargin = dp(14);
        kart.addView(kure, kLp);

        TextView t1 = new TextView(this);
        t1.setText("JARVİS · MARK II");
        t1.setTextColor(Color.rgb(56, 232, 255));
        t1.setTextSize(22f);
        t1.setLetterSpacing(0.18f);
        t1.setGravity(Gravity.CENTER);
        kart.addView(t1);

        TextView t2 = new TextView(this);
        t2.setText("Görkem Yorulmaz · Tablet Asistanı");
        t2.setTextColor(Color.argb(195, 210, 245, 255));
        t2.setTextSize(13f);
        t2.setGravity(Gravity.CENTER);
        t2.setPadding(0, dp(4), 0, dp(16));
        kart.addView(t2);

        durumTxt = new TextView(this);
        durumTxt.setTextColor(Color.argb(185, 140, 225, 255));
        durumTxt.setTextSize(12.5f);
        durumTxt.setGravity(Gravity.CENTER);
        durumTxt.setPadding(0, 0, 0, dp(16));
        kart.addView(durumTxt);

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        btnLp.bottomMargin = dp(12);

        kart.addView(dugme("⚡ Jarvis HUD'ı Tam Ekran Aç", true, () -> acJarvis(JARVIS_URL)), btnLp);

        kureBtn = dugme("🔵 Yüzen Jarvis Küresini Başlat", false, this::kureyiDegistir);
        kart.addView(kureBtn, btnLp);

        kart.addView(dugme("🎙 Hızlı Sesli Komut Ver", false, this::sesliKomutBaslat),
                new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        int kartW = Math.min(dp(420), (int) (getResources().getDisplayMetrics().widthPixels * 0.92f));
        kok.addView(kart, new LinearLayout.LayoutParams(kartW, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(kok);
        kureDurumGuncelle();
    }

    private void kureDurumGuncelle() {
        boolean izinli = Settings.canDrawOverlays(this);
        if (JarvisKureServisi.calisiyor) {
            kureBtn.setText("⏹ Yüzen Jarvis Küresini Kapat");
            durumTxt.setText("Yüzen küre aktif · Diğer uygulamaların üstünde sürükleyip dokunabilirsin.");
        } else if (izinli) {
            kureBtn.setText("🔵 Yüzen Jarvis Küresini Başlat");
            durumTxt.setText("İzin hazır · Küreyi başlatıp başka uygulamalara geçebilirsin.");
        } else {
            kureBtn.setText("🔓 Uygulama Üstünde Göster İzni Ver");
            durumTxt.setText("Diğer uygulamaların üstünde yüzen Jarvis küresi için bir kez izin ver.");
        }
    }

    private void kureyiDegistir() {
        if (JarvisKureServisi.calisiyor) {
            stopService(new Intent(this, JarvisKureServisi.class));
            kureBtn.postDelayed(this::kureDurumGuncelle, 200);
            return;
        }
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Listeden Jarvis'i bulup 'Diğer uygulamaların üzerinde göster' iznini aç.", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.RECORD_AUDIO}, REQ_PERM);
        }
        Intent i = new Intent(this, JarvisKureServisi.class);
        startForegroundService(i);
        kureBtn.postDelayed(() -> {
            kureDurumGuncelle();
            moveTaskToBack(true);
        }, 250);
    }

    private void sesliKomutBaslat() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "tr-TR");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Jarvis seni dinliyor…");
        try {
            startActivityForResult(i, REQ_SPEECH);
        } catch (Exception e) {
            acJarvis(JARVIS_URL);
        }
    }

    private void acJarvis(String url) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", (IBinder) null);
        i.putExtras(extras);
        i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", 0xFF040B14);
        i.putExtra("androidx.browser.customtabs.extra.COLOR_SCHEME", 2);
        i.putExtra("android.support.customtabs.extra.ENABLE_URLBAR_HIDING", true);
        startActivity(i);
    }
}
