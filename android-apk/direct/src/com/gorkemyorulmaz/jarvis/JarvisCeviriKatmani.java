package com.gorkemyorulmaz.jarvis;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 6. ÖZELLİK · Canlı Şeffaf Çeviri & Altyazı Katmanı (Jarvis Mark VI).
 * FLAG_NOT_TOUCHABLE ile eklenir — ekrandaki oyuna, PDF'e veya videoya dokunmayı ASLA engellemez!
 */
public class JarvisCeviriKatmani extends View {
    public static class Kutu {
        public float x, y, w, h;
        public String turkce;
    }

    private final List<Kutu> kutular = new ArrayList<>();
    private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint textPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final float density;

    public JarvisCeviriKatmani(Context context) {
        super(context);
        density = context.getResources().getDisplayMetrics().density;
        bgPaint.setColor(Color.argb(226, 4, 17, 34));
        bgPaint.setStyle(Paint.Style.FILL);
        borderPaint.setColor(Color.argb(205, 56, 232, 255));
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(1.5f * density);
        textPaint.setColor(Color.rgb(235, 250, 255));
        textPaint.setTextSize(14f * density);
    }

    public void kutulariAyarla(JSONArray arr) {
        kutular.clear();
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String tr = o.optString("turkce", "").trim();
                if (tr.isEmpty()) continue;
                Kutu k = new Kutu();
                k.x = (float) o.optDouble("x", 0.08);
                k.y = (float) o.optDouble("y", 0.72);
                k.w = (float) o.optDouble("w", 0.80);
                k.h = (float) o.optDouble("h", 0.10);
                k.turkce = tr;
                kutular.add(k);
            }
        }
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int W = getWidth();
        int H = getHeight();
        if (W <= 0 || H <= 0) return;
        float pad = 8f * density;
        float rad = 10f * density;

        for (Kutu k : kutular) {
            float left = Math.max(pad, Math.min(W - 140 * density, k.x * W));
            float top = Math.max(46 * density, Math.min(H - 60 * density, k.y * H));
            int textW = Math.max((int) (130 * density), Math.min((int) (W - left - pad * 2), (int) (k.w * W)));
            StaticLayout sl = StaticLayout.Builder.obtain(k.turkce, 0, k.turkce.length(), textPaint, Math.max(40, textW - (int) (pad * 2)))
                    .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                    .setIncludePad(false)
                    .build();
            float boxH = Math.max(k.h * H, sl.getHeight() + pad * 2);
            RectF rect = new RectF(left, top, left + textW, Math.min(H - pad, top + boxH));
            canvas.drawRoundRect(rect, rad, rad, bgPaint);
            canvas.drawRoundRect(rect, rad, rad, borderPaint);
            canvas.save();
            canvas.translate(rect.left + pad, rect.top + pad);
            sl.draw(canvas);
            canvas.restore();
        }
    }
}
