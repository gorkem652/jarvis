package com.gorkemyorulmaz.jarvis;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Şeffaf ekran yakalama izin penceresi (ayrı taskAffinity + singleInstance):
 * Mevcut uygulamanın (PDF / YouTube / Notlar) üstünde açılır, Jarvis HUD'u asla öne çekmez!
 * Android 14+ üzerinde doğrudan Tüm Ekran (DefaultDisplay) seçeneğini açar.
 */
public class EkranIzinActivity extends Activity {
    public static final String EXTRA_SORU = "jarvis_soru";
    public static final String EXTRA_OTOMATIK = "jarvis_oto";
    public static final String EXTRA_HEDEF = "jarvis_hedef";
    private static final int REQ_CAPTURE = 8810;

    private String bekleyenSoru = "";
    private boolean otomatikSor = true;
    private String bekleyenHedef = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        overridePendingTransition(0, 0);
        Intent in = getIntent();
        if (in != null) {
            String s = in.getStringExtra(EXTRA_SORU);
            if (s != null) bekleyenSoru = s;
            otomatikSor = in.getBooleanExtra(EXTRA_OTOMATIK, true);
            String h = in.getStringExtra(EXTRA_HEDEF);
            if (h != null) bekleyenHedef = h;
        }
        MediaProjectionManager mgr = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        if (mgr == null) {
            Toast.makeText(this, "Ekran yakalama servisi desteklenmiyor.", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }
        try {
            Intent captureIntent = (Build.VERSION.SDK_INT >= 34)
                    ? mgr.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
                    : mgr.createScreenCaptureIntent();
            startActivityForResult(captureIntent, REQ_CAPTURE);
        } catch (Exception e) {
            Toast.makeText(this, "Ekran izni açılamadı: " + e.getMessage(), Toast.LENGTH_SHORT).show();
            finish();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_CAPTURE) {
            if (resultCode == RESULT_OK && data != null) {
                Intent svc = new Intent(this, EkranYakalaServisi.class);
                svc.setAction(EkranYakalaServisi.ACTION_BASLAT);
                svc.putExtra(EkranYakalaServisi.EXTRA_RESULT_CODE, resultCode);
                svc.putExtra(EkranYakalaServisi.EXTRA_RESULT_DATA, data);
                svc.putExtra(EXTRA_SORU, bekleyenSoru);
                svc.putExtra(EXTRA_OTOMATIK, otomatikSor);
                svc.putExtra(EXTRA_HEDEF, bekleyenHedef);
                startForegroundService(svc);
            } else {
                Intent kure = new Intent(this, JarvisKureServisi.class);
                kure.setAction(JarvisKureServisi.ACTION_EKRAN_IPTAL);
                try { startForegroundService(kure); } catch (Exception ignored) {}
            }
            finish();
            overridePendingTransition(0, 0);
        }
    }
}
