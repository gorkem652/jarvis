package com.gorkemyorulmaz.jarvis;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

public class JarvisKureServisi extends Service {
    public static final String KANAL_ID = "jarvis_kure_kanal";
    public static final int BILDIRIM_ID = 4201;
    public static volatile boolean calisiyor = false;

    private WindowManager wm;
    private KureGorunumu kureView;
    private LinearLayout panelView;
    private long sonTiklama = 0L;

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
        paneliKapat();
        if (kureView != null) {
            try { wm.removeView(kureView); } catch (Exception ignored) {}
            kureView = null;
        }
        super.onDestroy();
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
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
                .setContentText("Yüzen küre diğer uygulamaların üstünde hazır.")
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
                            jarvisAc(null);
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
        b.setPadding(dp(10), dp(6), dp(10), dp(6));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(tehlike ? Color.argb(85, 255, 70, 80) : (vurgu ? Color.argb(150, 14, 165, 233) : Color.argb(55, 56, 232, 255)));
        bg.setCornerRadius(dp(8));
        bg.setStroke(dp(1), tehlike ? Color.argb(165, 255, 95, 100) : Color.argb(155, 56, 232, 255));
        b.setBackground(bg);
        b.setOnClickListener(v -> onTikla.run());
        return b;
    }

    private void paneliAc() {
        paneliKapat();
        if (kureView != null) kureView.setAktif(true);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(242, 5, 16, 30));
        bg.setCornerRadius(dp(16));
        bg.setStroke(dp(1), Color.argb(185, 56, 232, 255));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackground(bg);
        root.setPadding(dp(14), dp(12), dp(14), dp(12));

        TextView baslik = new TextView(this);
        baslik.setText("⚡ JARVİS · HIZLI ASİSTAN");
        baslik.setTextColor(Color.rgb(56, 232, 255));
        baslik.setTextSize(12f);
        baslik.setLetterSpacing(0.14f);
        root.addView(baslik);

        final EditText input = new EditText(this);
        input.setHint("Jarvis'e sor veya komut yaz…");
        input.setHintTextColor(Color.argb(150, 180, 235, 255));
        input.setTextColor(Color.WHITE);
        input.setTextSize(14f);
        input.setImeOptions(EditorInfo.IME_ACTION_SEND);
        input.setSingleLine(true);
        input.setPadding(dp(10), dp(8), dp(10), dp(8));
        GradientDrawable inBg = new GradientDrawable();
        inBg.setColor(Color.argb(190, 2, 10, 20));
        inBg.setCornerRadius(dp(8));
        inBg.setStroke(dp(1), Color.argb(115, 56, 232, 255));
        input.setBackground(inBg);
        LinearLayout.LayoutParams inLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        inLp.topMargin = dp(8);
        inLp.bottomMargin = dp(8);
        root.addView(input, inLp);

        Runnable gonder = () -> {
            String metin = input.getText().toString().trim();
            paneliKapat();
            jarvisAc(metin.isEmpty() ? null : metin);
        };

        input.setOnEditorActionListener((v, actionId, ev) -> {
            if (actionId == EditorInfo.IME_ACTION_SEND) {
                gonder.run();
                return true;
            }
            return false;
        });

        LinearLayout satir = new LinearLayout(this);
        satir.setOrientation(LinearLayout.HORIZONTAL);
        satir.setGravity(Gravity.CENTER_VERTICAL);

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        btnLp.rightMargin = dp(6);
        LinearLayout.LayoutParams sonLp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);

        satir.addView(stilButon("🎙 Sesle", true, false, () -> {
            paneliKapat();
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            i.putExtra(MainActivity.EXTRA_SESLI_DINLE, true);
            startActivity(i);
        }), btnLp);

        satir.addView(stilButon("➤ Gönder", false, false, gonder), btnLp);

        satir.addView(stilButon("⚡ Aç", false, false, () -> {
            paneliKapat();
            jarvisAc(null);
        }), btnLp);

        satir.addView(stilButon("✕", false, true, this::stopSelf), sonLp);
        root.addView(satir);

        int panelW = Math.max(dp(300), Math.min(dp(460), (int) (getResources().getDisplayMetrics().widthPixels * 0.72f)));
        WindowManager.LayoutParams pParams = new WindowManager.LayoutParams(
                panelW, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
                PixelFormat.TRANSLUCENT
        );
        pParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        pParams.y = dp(90);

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
        if (kureView != null) kureView.setAktif(false);
        if (panelView != null) {
            try { wm.removeView(panelView); } catch (Exception ignored) {}
            panelView = null;
        }
    }

    private void jarvisAc(String komut) {
        String url = (komut != null && !komut.isEmpty())
                ? MainActivity.JARVIS_URL + "?q=" + Uri.encode(komut)
                : MainActivity.JARVIS_URL;
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        i.putExtra(MainActivity.EXTRA_AC_URL, url);
        startActivity(i);
    }
}
