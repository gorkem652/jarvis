package com.gorkemyorulmaz.jarvis;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.View;

/**
 * Yalnızca doğru şıkkın üzerine kırmızı S-Pen dairesi çizen TAMAMEN DOKUNULMAZ (FLAG_NOT_TOUCHABLE) şeffaf katman.
 * Ekrandaki hiçbir dokunuşu engellemez; PDF ve tablet %100 normal kullanılmaya devam eder.
 */
public class IsaretDaireGorunumu extends View {
    private float nx = 0.25f;
    private float ny = 0.72f;
    private String etiket = "✓";
    private long baslaMs = 0L;
    private boolean bitti = false;

    private final Paint penPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint txtPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();

    public IsaretDaireGorunumu(Context ctx) {
        super(ctx);
        penPaint.setStyle(Paint.Style.STROKE);
        penPaint.setStrokeCap(Paint.Cap.ROUND);
        penPaint.setStrokeJoin(Paint.Join.ROUND);

        bgPaint.setStyle(Paint.Style.FILL);

        txtPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
        txtPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 13f, getResources().getDisplayMetrics()));
        txtPaint.setColor(Color.WHITE);
    }

    private float dp(float v) {
        return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    public void ayarla(float normX, float normY, String etiketStr) {
        this.nx = Math.max(0.04f, Math.min(0.96f, normX));
        this.ny = Math.max(0.08f, Math.min(0.94f, normY));
        this.etiket = (etiketStr != null && !etiketStr.trim().isEmpty()) ? etiketStr.trim() : "✓";
        tekrarCiz();
    }

    public void tekrarCiz() {
        baslaMs = SystemClock.uptimeMillis() + 600L; // Çözüm başlarken biraz sonra şıkkı daireye al
        bitti = false;
        invalidate();
    }

    public void hemenBitir() {
        bitti = true;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        float gecen = bitti ? 600f : (float) (SystemClock.uptimeMillis() - baslaMs);
        if (gecen <= 0f) {
            postInvalidateOnAnimation();
            return;
        }
        float p = bitti ? 1f : Math.min(1f, gecen / 480f);
        if (p >= 1f) bitti = true;

        float cx = nx * w;
        float cy = ny * h;
        float rx = dp(34);
        float ry = dp(24);

        Path loop = new Path();
        int steps = 44;
        int n = Math.max(2, (int) (steps * p));
        for (int i = 0; i <= n; i++) {
            float t = (float) i / steps;
            double ang = -Math.PI * 0.8 + t * Math.PI * 2.18;
            float rMod = 1f + 0.05f * (float) Math.sin(ang * 2.2) - 0.035f * t;
            float px = cx + (float) Math.cos(ang) * rx * rMod;
            float py = cy + (float) Math.sin(ang) * ry * rMod;
            if (i == 0) loop.moveTo(px, py);
            else loop.lineTo(px, py);
        }

        // Dış parlak hale
        penPaint.setColor(Color.argb(95, 239, 68, 68));
        penPaint.setStrokeWidth(dp(8));
        canvas.drawPath(loop, penPaint);

        // Net kırmızı S-Pen mürekkebi
        penPaint.setColor(Color.rgb(220, 38, 38));
        penPaint.setStrokeWidth(dp(3.4f));
        canvas.drawPath(loop, penPaint);

        if (p >= 0.85f) {
            String tag = "✓ " + etiket;
            float tw = txtPaint.measureText(tag) + dp(14);
            float tx = Math.min(w - tw - dp(8), cx + rx + dp(6));
            float ty = Math.max(dp(48), cy - dp(12));
            bgPaint.setColor(Color.rgb(220, 38, 38));
            rect.set(tx, ty, tx + tw, ty + dp(24));
            canvas.drawRoundRect(rect, dp(10), dp(10), bgPaint);
            canvas.drawText(tag, tx + dp(7), ty + dp(16.5f), txtPaint);
        }

        if (!bitti) postInvalidateOnAnimation();
    }
}
