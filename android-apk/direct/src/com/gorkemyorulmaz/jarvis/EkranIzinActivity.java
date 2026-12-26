package com.gorkemyorulmaz.jarvis;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Şeffaf ekran yakalama izin penceresi: Yüzen Küre'den "👁 Ekranı Çöz" dendiğinde
 * Android 14/15 uyumlu MediaProjection iznini ister ve EkranYakalaServisi'ni başlatır.
 */
public class EkranIzinActivity extends Activity {
    public static final String EXTRA_SORU = "jarvis_soru";
    public static final String EXTRA_OTOMATIK = "jarvis_oto";
    private static final int REQ_CAPTURE = 8810;

    private String bekleyenSoru = "";
    private boolean otomatikSor = true;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent in = getIntent();
        if (in != null) {
            String s = in.getStringExtra(EXTRA_SORU);
            if (s != null) bekleyenSoru = s;
            otomatikSor = in.getBooleanExtra(EXTRA_OTOMATIK, true);
        }
        MediaProjectionManager mgr = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        if (mgr == null) {
            Toast.makeText(this, "Ekran yakalama servisi desteklenmiyor.", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }
        try {
            startActivityForResult(mgr.createScreenCaptureIntent(), REQ_CAPTURE);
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
                svc.putExtra(EkranYakalaServisi.EXTRA_RESULT_CODE, resultCode);
                svc.putExtra(EkranYakalaServisi.EXTRA_RESULT_DATA, data);
                svc.putExtra(EXTRA_SORU, bekleyenSoru);
                svc.putExtra(EXTRA_OTOMATIK, otomatikSor);
                startForegroundService(svc);
            } else {
                Intent kure = new Intent(this, JarvisKureServisi.class);
                kure.setAction(JarvisKureServisi.ACTION_EKRAN_IPTAL);
                try { startForegroundService(kure); } catch (Exception ignored) {}
            }
            finish();
        }
    }
}
