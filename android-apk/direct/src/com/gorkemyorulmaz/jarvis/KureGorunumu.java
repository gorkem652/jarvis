package com.gorkemyorulmaz.jarvis;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.view.View;
import android.view.animation.LinearInterpolator;

public class KureGorunumu extends View {
    private float faz = 0f;
    private boolean aktif = false;
    private final Paint glowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ringPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint corePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rectOuter = new RectF();
    private final RectF rectInner = new RectF();
    private final ValueAnimator animator;

    public KureGorunumu(Context context) {
        super(context);
        ringPaint.setStyle(Paint.Style.STROKE);
        ringPaint.setStrokeCap(Paint.Cap.ROUND);
        corePaint.setStyle(Paint.Style.FILL);

        animator = ValueAnimator.ofFloat(0f, 360f);
        animator.setDuration(4200L);
        animator.setRepeatCount(ValueAnimator.INFINITE);
        animator.setInterpolator(new LinearInterpolator());
        animator.addUpdateListener(a -> {
            faz = (Float) a.getAnimatedValue();
            invalidate();
        });
    }

    public void setAktif(boolean v) {
        aktif = v;
        invalidate();
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (!animator.isStarted()) animator.start();
    }

    @Override
    protected void onDetachedFromWindow() {
        animator.cancel();
        super.onDetachedFromWindow();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float cx = getWidth() / 2f;
        float cy = getHeight() / 2f;
        float r = Math.min(cx, cy) * 0.88f;
        if (r <= 2f) return;

        float pulse = 0.92f + 0.08f * (float) Math.sin(Math.toRadians(faz * 3f));
        int accent = aktif ? Color.rgb(255, 180, 70) : Color.rgb(56, 232, 255);
        int deep = aktif ? Color.argb(225, 42, 18, 6) : Color.argb(230, 4, 22, 38);

        glowPaint.setShader(new RadialGradient(
                cx, cy, r,
                new int[]{
                        Color.argb(185, Color.red(accent), Color.green(accent), Color.blue(accent)),
                        Color.argb(75, Color.red(accent), Color.green(accent), Color.blue(accent)),
                        Color.TRANSPARENT
                },
                new float[]{0.25f, 0.62f, 1f},
                Shader.TileMode.CLAMP
        ));
        canvas.drawCircle(cx, cy, r, glowPaint);

        corePaint.setColor(deep);
        canvas.drawCircle(cx, cy, r * 0.68f, corePaint);

        float ro = r * 0.72f;
        rectOuter.set(cx - ro, cy - ro, cx + ro, cy + ro);
        ringPaint.setColor(accent);
        ringPaint.setStrokeWidth(r * 0.075f);
        canvas.drawArc(rectOuter, faz, 130f, false, ringPaint);
        canvas.drawArc(rectOuter, faz + 180f, 110f, false, ringPaint);

        float ri = r * 0.50f;
        rectInner.set(cx - ri, cy - ri, cx + ri, cy + ri);
        ringPaint.setColor(Color.argb(220, 210, 250, 255));
        ringPaint.setStrokeWidth(r * 0.055f);
        canvas.drawArc(rectInner, -faz * 1.4f, 150f, false, ringPaint);
        canvas.drawArc(rectInner, -faz * 1.4f + 200f, 95f, false, ringPaint);

        corePaint.setColor(accent);
        canvas.drawCircle(cx, cy, r * 0.24f * pulse, corePaint);
        corePaint.setColor(Color.WHITE);
        canvas.drawCircle(cx, cy, r * 0.12f * pulse, corePaint);
    }
}
