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
 * Android 14-17 uyumlu kalıcı ekran görüşü servisi (Jarvis Mark VI).
 * 1 kez onay verildikten sonra Lens, Canlı Çeviri, Oyun Ajanı ve S-Pen Tahta için 0 ms taze kare sunar!
 */
public class EkranYakalaServisi extends Service {
    public static final String ACTION_BASLAT = "com.gorkemyorulmaz.jarvis.EKRAN_BASLAT";
    public static final String ACTION_KARE_CEK = "com.gorkemyorulmaz.jarvis.EKRAN_KARE_CEK";
    public static final String ACTION_DURDUR = "com.gorkemyorulmaz.jarvis.EKRAN_DURDUR";
    public static final String EXTRA_RESULT_CODE = "res_code";
    public static final String EXTRA_RESULT_DATA = "res_data";
    public static volatile boolean hazir = false;
    private static volatile EkranYakalaServisi ornek;

    private static final String KANAL_ID = "jarvis_ekran_kanal";
    private static final int BILDIRIM_ID = 4202;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaProjection projection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private int capW = 0;
    private int capH = 0;
    private volatile Bitmap sonKare;

    /** Otonom Oyun Ajanı için mevcut en taze ekran karesini anında JPEG data URL olarak döndürür. */
    public static String anlikDataUrlAl() {
        EkranYakalaServisi s = ornek;
        if (s == null || !hazir) return null;
        try {
            Bitmap b = s.sonKare;
            if (b != null && !b.isRecycled()) {
                Bitmap copy = b.copy(Bitmap.Config.ARGB_8888, false);
                String url = EkranYakalaYoneticisi.bitmapToDataUrl(copy);
                if (copy != null && !copy.isRecycled()) copy.recycle();
                return url;
            }
        } catch (Exception ignored) {}
        return null;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        ornek = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_DURDUR.equals(intent.getAction())) {
            temizle();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent != null && ACTION_KARE_CEK.equals(intent.getAction())) {
            final String soru = intent.getStringExtra(EkranIzinActivity.EXTRA_SORU);
            final boolean otomatik = intent.getBooleanExtra(EkranIzinActivity.EXTRA_OTOMATIK, true);
            final String hedef = intent.getStringExtra(EkranIzinActivity.EXTRA_HEDEF);
            if (!hazir || imageReader == null) {
                bildir(soru, otomatik, hedef, false);
                return START_STICKY;
            }
            handler.postDelayed(() -> kareyiTeslimEt(soru, otomatik, hedef, 0), 320);
            return START_STICKY;
        }

        NotificationChannel kanal = new NotificationChannel(KANAL_ID, "Jarvis Ekran Görüşü", NotificationManager.IMPORTANCE_LOW);
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(kanal);
        Notification notif = new Notification.Builder(this, KANAL_ID)
                .setContentTitle("Jarvis Mark VII · Ekran Görüşü Aktif")
                .setContentText("Lens, Canlı Çeviri, Oyun Ajanı ve S-Pen hazır.")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(BILDIRIM_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(BILDIRIM_ID, notif);
        }

        if (intent == null) {
            bildir("", false, "", false);
            stopSelf();
            return START_NOT_STICKY;
        }
        final int code = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
        final Intent data = intent.getParcelableExtra(EXTRA_RESULT_DATA);
        final String soru = intent.getStringExtra(EkranIzinActivity.EXTRA_SORU);
        final boolean otomatik = intent.getBooleanExtra(EkranIzinActivity.EXTRA_OTOMATIK, true);
        final String hedef = intent.getStringExtra(EkranIzinActivity.EXTRA_HEDEF);

        if (code == 0 || data == null) {
            bildir(soru, otomatik, hedef, false);
            stopSelf();
            return START_NOT_STICKY;
        }

        handler.postDelayed(() -> oturumuKurVeCek(code, data, soru, otomatik, hedef), 420);
        return START_STICKY;
    }

    private int[] gercekEkranBoyutu() {
        try {
            android.view.WindowManager wm = (android.view.WindowManager) getSystemService(WINDOW_SERVICE);
            if (wm != null && Build.VERSION.SDK_INT >= 30) {
                android.graphics.Rect b = wm.getMaximumWindowMetrics().getBounds();
                if (b.width() > 100 && b.height() > 100) {
                    return new int[]{b.width(), b.height()};
                }
            }
        } catch (Exception ignored) {}
        DisplayMetrics dm = getResources().getDisplayMetrics();
        return new int[]{Math.max(360, dm.widthPixels), Math.max(360, dm.heightPixels)};
    }

    private void sanalEkraniYenile() {
        if (projection == null) return;
        int[] boyut = gercekEkranBoyutu();
        int rawW = boyut[0];
        int rawH = boyut[1];
        float scale = Math.min(1f, 1280f / Math.max(rawW, rawH));
        int hedefW = Math.max(2, Math.round(rawW * scale));
        int hedefH = Math.max(2, Math.round(rawH * scale));
        if (virtualDisplay != null && imageReader != null && capW == hedefW && capH == hedefH) return;

        try { if (virtualDisplay != null) virtualDisplay.release(); } catch (Exception ignored) {}
        virtualDisplay = null;
        try { if (imageReader != null) imageReader.close(); } catch (Exception ignored) {}
        imageReader = null;
        if (sonKare != null && !sonKare.isRecycled()) sonKare.recycle();
        sonKare = null;

        capW = hedefW;
        capH = hedefH;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        imageReader = ImageReader.newInstance(capW, capH, PixelFormat.RGBA_8888, 2);
        imageReader.setOnImageAvailableListener(reader -> {
            Image img = null;
            try {
                img = reader.acquireLatestImage();
                if (img == null) return;
                Bitmap b = imageToBitmap(img, capW, capH);
                if (b != null) {
                    Bitmap eski = sonKare;
                    sonKare = b;
                    if (eski != null && !eski.isRecycled()) eski.recycle();
                }
            } catch (Exception ignored) {
            } finally {
                if (img != null) img.close();
            }
        }, handler);

        virtualDisplay = projection.createVirtualDisplay(
                "JarvisEkran",
                capW, capH, dm.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.getSurface(), null, handler
        );
    }

    private void oturumuKurVeCek(int resultCode, Intent data, final String soru, final boolean otomatik, final String hedef) {
        temizle();
        try {
            MediaProjectionManager mgr = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            if (mgr == null) { bildir(soru, otomatik, hedef, false); stopSelf(); return; }
            projection = mgr.getMediaProjection(resultCode, data);
            if (projection == null) { bildir(soru, otomatik, hedef, false); stopSelf(); return; }

            projection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    temizle();
                    stopForeground(STOP_FOREGROUND_REMOVE);
                    stopSelf();
                }
            }, handler);

            sanalEkraniYenile();
            hazir = true;
            handler.postDelayed(() -> kareyiTeslimEt(soru, otomatik, hedef, 0), 260);
        } catch (Exception e) {
            temizle();
            bildir(soru, otomatik, hedef, false);
            stopSelf();
        }
    }

    private void kareyiTeslimEt(final String soru, final boolean otomatik, final String hedef, final int deneme) {
        // Tablet yatay/dikey döndüyse VirtualDisplay'i yeni fiziksel boyuta göre yenile (siyah kenar boşluğu olmasın!)
        if (deneme == 0 && projection != null) {
            int eskiW = capW, eskiH = capH;
            sanalEkraniYenile();
            if (capW != eskiW || capH != eskiH) {
                handler.postDelayed(() -> kareyiTeslimEt(soru, otomatik, hedef, 1), 240);
                return;
            }
        }
        if (imageReader != null) {
            Image img = null;
            try {
                img = imageReader.acquireLatestImage();
                if (img != null) {
                    Bitmap b = imageToBitmap(img, capW, capH);
                    if (b != null) {
                        Bitmap eski = sonKare;
                        sonKare = b;
                        if (eski != null && !eski.isRecycled()) eski.recycle();
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (img != null) img.close();
            }
        }

        if (sonKare != null && !sonKare.isRecycled()) {
            EkranYakalaYoneticisi.kaydetGoruntu(sonKare);
            bildir(soru, otomatik, hedef, true);
            return;
        }
        if (deneme < 10) {
            handler.postDelayed(() -> kareyiTeslimEt(soru, otomatik, hedef, deneme + 1), 160);
        } else {
            bildir(soru, otomatik, hedef, false);
        }
    }

    private static Bitmap imageToBitmap(Image img, int w, int h) {
        Image.Plane[] planes = img.getPlanes();
        if (planes == null || planes.length == 0) return null;
        ByteBuffer buf = planes[0].getBuffer();
        int pixelStride = planes[0].getPixelStride();
        int rowStride = planes[0].getRowStride();
        int rowPadding = rowStride - pixelStride * w;
        Bitmap full = Bitmap.createBitmap(w + rowPadding / pixelStride, h, Bitmap.Config.ARGB_8888);
        full.copyPixelsFromBuffer(buf);
        Bitmap cropped = Bitmap.createBitmap(full, 0, 0, w, h);
        if (cropped != full) full.recycle();
        return cropped;
    }

    private void bildir(String soru, boolean otomatik, String hedef, boolean basarili) {
        Intent kure = new Intent(this, JarvisKureServisi.class);
        kure.setAction(basarili ? JarvisKureServisi.ACTION_EKRAN_HAZIR : JarvisKureServisi.ACTION_EKRAN_IPTAL);
        if (soru != null) kure.putExtra(EkranIzinActivity.EXTRA_SORU, soru);
        if (hedef != null) kure.putExtra(EkranIzinActivity.EXTRA_HEDEF, hedef);
        kure.putExtra(EkranIzinActivity.EXTRA_OTOMATIK, otomatik);
        try { startForegroundService(kure); } catch (Exception ignored) {}
    }

    private void temizle() {
        hazir = false;
        try { if (virtualDisplay != null) virtualDisplay.release(); } catch (Exception ignored) {}
        virtualDisplay = null;
        try { if (imageReader != null) imageReader.close(); } catch (Exception ignored) {}
        imageReader = null;
        try { if (projection != null) projection.stop(); } catch (Exception ignored) {}
        projection = null;
        if (sonKare != null && !sonKare.isRecycled()) sonKare.recycle();
        sonKare = null;
    }

    @Override
    public void onDestroy() {
        ornek = null;
        temizle();
        super.onDestroy();
    }
}
