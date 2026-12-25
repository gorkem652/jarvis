package com.gorkemyorulmaz.jarvis

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.view.View
import android.view.animation.LinearInterpolator
import kotlin.math.min
import kotlin.math.sin

/**
 * Diğer uygulamaların üstünde yüzen animasyonlu Stark / Jarvis enerji küresi.
 */
class KureGorunumu(context: Context) : View(context) {
    private var faz = 0f
    var aktif = false
        set(value) {
            field = value
            invalidate()
        }

    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }
    private val rectOuter = RectF()
    private val rectInner = RectF()

    private val animator = ValueAnimator.ofFloat(0f, 360f).apply {
        duration = 4200L
        repeatCount = ValueAnimator.INFINITE
        interpolator = LinearInterpolator()
        addUpdateListener {
            faz = it.animatedValue as Float
            invalidate()
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (!animator.isStarted) animator.start()
    }

    override fun onDetachedFromWindow() {
        animator.cancel()
        super.onDetachedFromWindow()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width / 2f
        val cy = height / 2f
        val r = min(cx, cy) * 0.88f
        if (r <= 2f) return

        val pulse = 0.92f + 0.08f * sin(Math.toRadians((faz * 3f).toDouble())).toFloat()
        val accent = if (aktif) Color.rgb(255, 180, 70) else Color.rgb(56, 232, 255)
        val deep = if (aktif) Color.argb(220, 40, 18, 6) else Color.argb(225, 4, 22, 38)

        // Dış neon hale
        glowPaint.shader = RadialGradient(
            cx, cy, r,
            intArrayOf(
                Color.argb(180, Color.red(accent), Color.green(accent), Color.blue(accent)),
                Color.argb(75, Color.red(accent), Color.green(accent), Color.blue(accent)),
                Color.TRANSPARENT
            ),
            floatArrayOf(0.25f, 0.62f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, r, glowPaint)

        // Koyu cam gövde
        corePaint.color = deep
        canvas.drawCircle(cx, cy, r * 0.68f, corePaint)

        // Dış dönen HUD halkası
        val ro = r * 0.72f
        rectOuter.set(cx - ro, cy - ro, cx + ro, cy + ro)
        ringPaint.color = accent
        ringPaint.strokeWidth = r * 0.075f
        canvas.drawArc(rectOuter, faz, 130f, false, ringPaint)
        canvas.drawArc(rectOuter, faz + 180f, 110f, false, ringPaint)

        // Ters dönen iç halka
        val ri = r * 0.50f
        rectInner.set(cx - ri, cy - ri, cx + ri, cy + ri)
        ringPaint.color = Color.argb(215, 210, 250, 255)
        ringPaint.strokeWidth = r * 0.055f
        canvas.drawArc(rectInner, -faz * 1.4f, 150f, false, ringPaint)
        canvas.drawArc(rectInner, -faz * 1.4f + 200f, 95f, false, ringPaint)

        // Parlayan Ark Reaktörü çekirdeği
        corePaint.color = accent
        canvas.drawCircle(cx, cy, r * 0.24f * pulse, corePaint)
        corePaint.color = Color.WHITE
        canvas.drawCircle(cx, cy, r * 0.12f * pulse, corePaint)
    }
}
