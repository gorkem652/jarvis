package com.gorkemyorulmaz.jarvis;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    public static final String JARVIS_URL = "https://jarvis-gorkem.cloud.run";
    public static final String EXTRA_AC_URL = "jarvis_ac_url";
    public static final String PREFS = "jarvis_prefs";
    public static final String KEY_COMPANION = "companion_key";
    private static final int REQ_PERM = 7702;

    private Button baglaBtn;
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
        if (kureBtn != null) durumGuncelle();
    }

    private boolean intentIsle(Intent intent) {
        if (intent == null) return false;
        Uri data = intent.getData();
        if (data != null && "jarvis".equals(data.getScheme()) && "eslestir".equals(data.getHost())) {
            String key = data.getQueryParameter("key");
            if (key != null && key.length() >= 16) {
                SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
                sp.edit().putString(KEY_COMPANION, key.trim()).apply();
                Toast.makeText(this, "✓ Jarvis Yüzen Küre bağlandı! Artık doğrudan cevap verecek.", Toast.LENGTH_LONG).show();
            }
            if (kureBtn == null) arayuzKur();
            else durumGuncelle();
            return true;
        }
        String ozel = intent.getStringExtra(EXTRA_AC_URL);
        if (ozel != null && !ozel.isEmpty()) {
            acJarvis(ozel);
            finish();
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
        t2.setText("Görkem Yorulmaz · Doğrudan Yüzen Asistan (v2.2)");
        t2.setTextColor(Color.argb(195, 210, 245, 255));
        t2.setTextSize(13f);
        t2.setGravity(Gravity.CENTER);
        t2.setPadding(0, dp(4), 0, dp(14));
        kart.addView(t2);

        durumTxt = new TextView(this);
        durumTxt.setTextColor(Color.argb(195, 140, 225, 255));
        durumTxt.setTextSize(12.5f);
        durumTxt.setGravity(Gravity.CENTER);
        durumTxt.setPadding(0, 0, 0, dp(16));
        kart.addView(durumTxt);

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        btnLp.bottomMargin = dp(12);

        baglaBtn = dugme("🔗 Google Hesabını Bağla (1 Kez)", true, () -> acJarvis(JARVIS_URL + "/?eslestir=1"));
        kart.addView(baglaBtn, btnLp);

        kureBtn = dugme("🔵 Yüzen Jarvis Küresini Başlat", true, this::kureyiDegistir);
        kart.addView(kureBtn, btnLp);

        kart.addView(dugme("⚡ Tam Ekran Jarvis HUD Aç", false, () -> acJarvis(JARVIS_URL)),
                new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        int kartW = Math.min(dp(430), (int) (getResources().getDisplayMetrics().widthPixels * 0.92f));
        kok.addView(kart, new LinearLayout.LayoutParams(kartW, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(kok);
        durumGuncelle();
    }

    private boolean bagliMi() {
        return !getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_COMPANION, "").isEmpty();
    }

    private void durumGuncelle() {
        boolean bagli = bagliMi();
        boolean izinli = Settings.canDrawOverlays(this);

        baglaBtn.setText(bagli ? "✓ Bulut Hesabı Bağlı (Yeniden Eşleştir)" : "🔗 1. Adım: Google Hesabını Bağla (1 Kez)");
        if (JarvisKureServisi.calisiyor) {
            kureBtn.setText("⏹ Yüzen Jarvis Küresini Kapat");
        } else if (izinli) {
            kureBtn.setText("🔵 Yüzen Jarvis Küresini Başlat");
        } else {
            kureBtn.setText("🔓 2. Adım: Uygulama Üstünde Göster İzni Ver");
        }

        if (!bagli) {
            durumTxt.setText("Önce 1 kez hesabını bağla; ardından küre tarayıcı açmadan doğrudan konuşarak cevap verir.");
        } else if (JarvisKureServisi.calisiyor) {
            durumTxt.setText("✓ Hazır! Küre tüm uygulamaların üstünde doğrudan sesli ve yazılı cevap veriyor.");
        } else {
            durumTxt.setText("✓ Hesap bağlı · Küreyi başlatıp istediğin uygulamaya geçebilirsin.");
        }
    }

    private void kureyiDegistir() {
        if (JarvisKureServisi.calisiyor) {
            stopService(new Intent(this, JarvisKureServisi.class));
            kureBtn.postDelayed(this::durumGuncelle, 200);
            return;
        }
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Listeden Jarvis'i bulup 'Diğer uygulamaların üzerinde göster' iznini aç.", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            return;
        }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED ||
                (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)) {
            String[] izinler = Build.VERSION.SDK_INT >= 33
                    ? new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS}
                    : new String[]{Manifest.permission.RECORD_AUDIO};
            requestPermissions(izinler, REQ_PERM);
        }
        Intent i = new Intent(this, JarvisKureServisi.class);
        startForegroundService(i);
        kureBtn.postDelayed(() -> {
            durumGuncelle();
            moveTaskToBack(true);
        }, 250);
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
