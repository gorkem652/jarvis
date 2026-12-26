package com.gorkemyorulmaz.jarvis;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;

/**
 * 1. ÖZELLİK · Jarvis Mark VI Lens ("Daire İçine Al" — S-Pen & Parmak Seçim Katmanı).
 * Yakalanan ekranı hafif camgöbeği HUD filtresiyle gösterir; kullanıcı S-Pen veya parmağıyla
 * ekranda istediği bölgeyi daire içine alınca kırpma dikdörtgenini hesaplayıp bildirir.
 */
public class JarvisLensGorunumu extends View {
    public interface Dinleyici {
        void onBolgeSecildi(float normL, float normT, float normR, float normB);
    }

    private final Bitmap arkaPlan;
    private final Dinleyici dinleyici;
    private final Path cizgi = new Path();
    private final Paint glowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint kutuPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint dimPaint = new Paint();
    private final Paint kosePaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    private float minX = Float.MAX_VALUE, minY = Float.MAX_VALUE;
    private float maxX = -1f, maxY = -1f;
    private boolean ciziyor = false;
    private RectF seciliKutu = null;

    public JarvisLensGorunumu(Context context, Bitmap arkaPlan, Dinleyici dinleyici) {
        super(context);
        this.arkaPlan = arkaPlan;
        this.dinleyici = dinleyici;
        float d = context.getResources().getDisplayMetrics().density;

        glowPaint.setStyle(Paint.Style.STROKE);
        glowPaint.setColor(Color.argb(120, 56, 232, 255));
        glowPaint.setStrokeWidth(12f * d);
        glowPaint.setStrokeCap(Paint.Cap.ROUND);
        glowPaint.setStrokeJoin(Paint.Join.ROUND);

        strokePaint.setStyle(Paint.Style.STROKE);
        strokePaint.setColor(Color.rgb(110, 245, 255));
        strokePaint.setStrokeWidth(3.6f * d);
        strokePaint.setStrokeCap(Paint.Cap.ROUND);
        strokePaint.setStrokeJoin(Paint.Join.ROUND);

        kutuPaint.setStyle(Paint.Style.STROKE);
        kutuPaint.setColor(Color.rgb(56, 232, 255));
        kutuPaint.setStrokeWidth(2.6f * d);

        kosePaint.setStyle(Paint.Style.STROKE);
        kosePaint.setColor(Color.argb(210, 56, 232, 255));
        kosePaint.setStrokeWidth(3f * d);

        dimPaint.setColor(Color.argb(108, 2, 12, 26));
    }

    public void sifirla() {
        cizgi.reset();
        seciliKutu = null;
        minX = Float.MAX_VALUE;
        minY = Float.MAX_VALUE;
        maxX = -1f;
        maxY = -1f;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int w = getWidth();
        int h = getHeight();
        if (arkaPlan != null && !arkaPlan.isRecycled()) {
            canvas.drawBitmap(arkaPlan, null, new Rect(0, 0, w, h), null);
        }
        canvas.drawRect(0, 0, w, h, dimPaint);

        // Iron Man HUD köşe nişangahları
        float m = 24f * getResources().getDisplayMetrics().density;
        float L = 28f * getResources().getDisplayMetrics().density;
        canvas.drawLine(m, m, m + L, m, kosePaint);
        canvas.drawLine(m, m, m, m + L, kosePaint);
        canvas.drawLine(w - m, m, w - m - L, m, kosePaint);
        canvas.drawLine(w - m, m, w - m, m + L, kosePaint);
        canvas.drawLine(m, h - m, m + L, h - m, kosePaint);
        canvas.drawLine(m, h - m, m, h - m - L, kosePaint);
        canvas.drawLine(w - m, h - m, w - m - L, h - m, kosePaint);
        canvas.drawLine(w - m, h - m, w - m, h - m - L, kosePaint);

        if (seciliKutu != null) {
            if (arkaPlan != null && !arkaPlan.isRecycled()) {
                canvas.save();
                canvas.clipRect(seciliKutu);
                canvas.drawBitmap(arkaPlan, null, new Rect(0, 0, w, h), null);
                canvas.restore();
            }
            canvas.drawRoundRect(seciliKutu, 16f, 16f, kutuPaint);
        }

        if (!cizgi.isEmpty()) {
            canvas.drawPath(cizgi, glowPaint);
            canvas.drawPath(cizgi, strokePaint);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        float x = ev.getX();
        float y = ev.getY();
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                ciziyor = true;
                seciliKutu = null;
                cizgi.reset();
                cizgi.moveTo(x, y);
                minX = maxX = x;
                minY = maxY = y;
                invalidate();
                return true;
            case MotionEvent.ACTION_MOVE:
                if (!ciziyor) return false;
                cizgi.lineTo(x, y);
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
                invalidate();
                return true;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (!ciziyor) return false;
                ciziyor = false;
                int w = Math.max(1, getWidth());
                int h = Math.max(1, getHeight());
                float pad = 18f * getResources().getDisplayMetrics().density;
                if (maxX - minX < 40f || maxY - minY < 40f) {
                    // Tek dokunuş yapıldıysa etrafında akıllı bir seçim kutusu aç
                    minX = Math.max(0, x - w * 0.18f);
                    maxX = Math.min(w, x + w * 0.18f);
                    minY = Math.max(0, y - h * 0.10f);
                    maxY = Math.min(h, y + h * 0.10f);
                } else {
                    minX = Math.max(0, minX - pad);
                    minY = Math.max(0, minY - pad);
                    maxX = Math.min(w, maxX + pad);
                    maxY = Math.min(h, maxY + pad);
                }
                seciliKutu = new RectF(minX, minY, maxX, maxY);
                invalidate();
                if (dinleyici != null) {
                    dinleyici.onBolgeSecildi(minX / w, minY / h, maxX / w, maxY / h);
                }
                return true;
            default:
                return false;
        }
    }
}
