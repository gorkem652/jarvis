package com.gorkemyorulmaz.jarvis;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.DisplayMetrics;

import java.nio.ByteBuffer;

/**
 * Android 14/15 uyumlu kısa ömürlü MediaProjection ekran yakalama servisi.
 * Tek bir net ekran karesini yakalayıp EkranYakalaYoneticisi'ne yazar, ardından kendini anında kapatır.
 */
public class EkranYakalaServisi extends Service {
    public static final String EXTRA_RESULT_CODE = "res_code";
    public static final String EXTRA_RESULT_DATA = "res_data";
    private static final String KANAL_ID = "jarvis_ekran_kanal";
    private static final int BILDIRIM_ID = 4202;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaProjection projection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private boolean yakalandi = false;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationChannel kanal = new NotificationChannel(KANAL_ID, "Jarvis Ekran Görüşü", NotificationManager.IMPORTANCE_LOW);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(kanal);
        Notification notif = new Notification.Builder(this, KANAL_ID)
                .setContentTitle("Jarvis Ekranı İnceliyor")
                .setContentText("Anlık ekran görüntüsü alınıyor…")
                .setSmallIcon(R.mipmap.ic_launcher)
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(BILDIRIM_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(BILDIRIM_ID, notif);
        }

        if (intent == null) {
            bitir("", false, false);
            return START_NOT_STICKY;
        }
        final int code = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
        final Intent data = intent.getParcelableExtra(EXTRA_RESULT_DATA);
        final String soru = intent.getStringExtra(EkranIzinActivity.EXTRA_SORU);
        final boolean otomatik = intent.getBooleanExtra(EkranIzinActivity.EXTRA_OTOMATIK, true);

        if (code == 0 || data == null) {
            bitir(soru, otomatik, false);
            return START_NOT_STICKY;
        }

        // Yüzen kartın ekrandan çekilmesi için kısa bekleme, ardından tek kare yakala
        handler.postDelayed(() -> kareYakala(code, data, soru, otomatik), 260);
        return START_NOT_STICKY;
    }

    private void kareYakala(int resultCode, Intent data, final String soru, final boolean otomatik) {
        try {
            MediaProjectionManager mgr = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            if (mgr == null) { bitir(soru, otomatik, false); return; }
            projection = mgr.getMediaProjection(resultCode, data);
            if (projection == null) { bitir(soru, otomatik, false); return; }

            projection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    temizle();
                }
            }, handler);

            DisplayMetrics dm = getResources().getDisplayMetrics();
            int rawW = Math.max(360, dm.widthPixels);
            int rawH = Math.max(360, dm.heightPixels);
            float scale = Math.min(1f, 1080f / Math.max(rawW, rawH));
            final int w = Math.max(2, Math.round(rawW * scale));
            final int h = Math.max(2, Math.round(rawH * scale));

            imageReader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
            imageReader.setOnImageAvailableListener(reader -> {
                if (yakalandi) return;
                Image img = null;
                try {
                    img = reader.acquireLatestImage();
                    if (img == null) return;
                    yakalandi = true;
                    Image.Plane[] planes = img.getPlanes();
                    ByteBuffer buf = planes[0].getBuffer();
                    int pixelStride = planes[0].getPixelStride();
                    int rowStride = planes[0].getRowStride();
                    int rowPadding = rowStride - pixelStride * w;
                    Bitmap full = Bitmap.createBitmap(w + rowPadding / pixelStride, h, Bitmap.Config.ARGB_8888);
                    full.copyPixelsFromBuffer(buf);
                    Bitmap cropped = Bitmap.createBitmap(full, 0, 0, w, h);
                    if (cropped != full) full.recycle();
                    EkranYakalaYoneticisi.kaydetGoruntu(cropped);
                    cropped.recycle();
                    bitir(soru, otomatik, true);
                } catch (Exception ignored) {
                    bitir(soru, otomatik, false);
                } finally {
                    if (img != null) img.close();
                }
            }, handler);

            virtualDisplay = projection.createVirtualDisplay(
                    "JarvisEkran",
                    w, h, dm.densityDpi,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                    imageReader.getSurface(), null, handler
            );

            // Emniyet zaman aşımı (3 sn içinde kare gelmezse kapat)
            handler.postDelayed(() -> {
                if (!yakalandi) {
                    yakalandi = true;
                    bitir(soru, otomatik, false);
                }
            }, 3000);
        } catch (Exception e) {
            bitir(soru, otomatik, false);
        }
    }

    private void bitir(String soru, boolean otomatik, boolean basarili) {
        temizle();
        Intent kure = new Intent(this, JarvisKureServisi.class);
        kure.setAction(basarili ? JarvisKureServisi.ACTION_EKRAN_HAZIR : JarvisKureServisi.ACTION_EKRAN_IPTAL);
        if (soru != null) kure.putExtra(EkranIzinActivity.EXTRA_SORU, soru);
        kure.putExtra(EkranIzinActivity.EXTRA_OTOMATIK, otomatik);
        try { startForegroundService(kure); } catch (Exception ignored) {}
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void temizle() {
        try { if (virtualDisplay != null) virtualDisplay.release(); } catch (Exception ignored) {}
        virtualDisplay = null;
        try { if (imageReader != null) imageReader.close(); } catch (Exception ignored) {}
        imageReader = null;
        try { if (projection != null) projection.stop(); } catch (Exception ignored) {}
        projection = null;
    }

    @Override
    public void onDestroy() {
        temizle();
        super.onDestroy();
    }
}
