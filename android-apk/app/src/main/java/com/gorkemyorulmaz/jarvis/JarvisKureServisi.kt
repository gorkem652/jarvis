package com.gorkemyorulmaz.jarvis

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs

/**
 * Diğer tüm Android uygulamalarının üstünde yüzen Jarvis Küresi servisi.
 * - Sürüklenebilir ve bırakınca ekran kenarına yapışır.
 * - Tek dokunuş: yüzen mini komut/ses çubuğunu açar.
 * - Çift dokunuş: doğrudan tam ekran Jarvis HUD'ını açar.
 */
class JarvisKureServisi : Service() {

    companion object {
        const val KANAL_ID = "jarvis_kure_kanal"
        const val BILDIRIM_ID = 4201
        @Volatile
        var calisiyor = false
    }

    private lateinit var wm: WindowManager
    private var kureView: KureGorunumu? = null
    private var kureParams: WindowManager.LayoutParams? = null
    private var panelView: LinearLayout? = null
    private var sonTiklama = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        calisiyor = true
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        bildirimBaslat()
        kureyiEkle()
    }

    override fun onDestroy() {
        calisiyor = false
        paneliKapat()
        kureView?.let { try { wm.removeView(it) } catch (_: Exception) {} }
        kureView = null
        super.onDestroy()
    }

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun bildirimBaslat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val kanal = NotificationChannel(KANAL_ID, "Jarvis Yüzen Küre", NotificationManager.IMPORTANCE_LOW)
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(kanal)
        }
        val acIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE
        )
        val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, KANAL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val notif = b
            .setContentTitle("Jarvis Aktif")
            .setContentText("Yüzen küre diğer uygulamaların üstünde hazır.")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(acIntent)
            .setOngoing(true)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(BILDIRIM_ID, notif, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(BILDIRIM_ID, notif)
        }
    }

    private fun overlayTipi(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

    private fun kureyiEkle() {
        val boyut = dp(68)
        val kure = KureGorunumu(this)
        val params = WindowManager.LayoutParams(
            boyut, boyut,
            overlayTipi(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = resources.displayMetrics.widthPixels - boyut - dp(16)
            y = resources.displayMetrics.heightPixels / 3
        }

        var ilkX = 0
        var ilkY = 0
        var dokunX = 0f
        var dokunY = 0f
        var suruklendi = false

        kure.setOnTouchListener { _, ev ->
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    ilkX = params.x
                    ilkY = params.y
                    dokunX = ev.rawX
                    dokunY = ev.rawY
                    suruklendi = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (ev.rawX - dokunX).toInt()
                    val dy = (ev.rawY - dokunY).toInt()
                    if (abs(dx) > 10 || abs(dy) > 10) suruklendi = true
                    params.x = ilkX + dx
                    params.y = ilkY + dy
                    try { wm.updateViewLayout(kure, params) } catch (_: Exception) {}
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (suruklendi) {
                        val ekranW = resources.displayMetrics.widthPixels
                        params.x = if (params.x + boyut / 2 < ekranW / 2) dp(12) else ekranW - boyut - dp(12)
                        try { wm.updateViewLayout(kure, params) } catch (_: Exception) {}
                    } else {
                        val simdi = System.currentTimeMillis()
                        if (simdi - sonTiklama < 320L) {
                            sonTiklama = 0L
                            paneliKapat()
                            jarvisAc(null)
                        } else {
                            sonTiklama = simdi
                            if (panelView != null) paneliKapat() else paneliAc()
                        }
                    }
                    true
                }
                else -> false
            }
        }

        kureView = kure
        kureParams = params
        wm.addView(kure, params)
    }

    private fun paneliAc() {
        paneliKapat()
        kureView?.aktif = true

        val bg = GradientDrawable().apply {
            setColor(Color.argb(242, 5, 16, 30))
            cornerRadius = dp(16).toFloat()
            setStroke(dp(1), Color.argb(180, 56, 232, 255))
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = bg
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }

        val baslik = TextView(this).apply {
            text = "⚡ JARVİS · HIZLI ASİSTAN"
            setTextColor(Color.rgb(56, 232, 255))
            textSize = 12f
            letterSpacing = 0.14f
        }
        root.addView(baslik)

        val input = EditText(this).apply {
            hint = "Jarvis'e sor veya komut yaz…"
            setHintTextColor(Color.argb(145, 180, 235, 255))
            setTextColor(Color.WHITE)
            textSize = 14f
            imeOptions = EditorInfo.IME_ACTION_SEND
            setSingleLine(true)
            setPadding(dp(10), dp(8), dp(10), dp(8))
            background = GradientDrawable().apply {
                setColor(Color.argb(180, 2, 10, 20))
                cornerRadius = dp(8).toFloat()
                setStroke(dp(1), Color.argb(110, 56, 232, 255))
            }
        }
        val inputLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = dp(8)
            bottomMargin = dp(8)
        }
        root.addView(input, inputLp)

        fun gonderVeAc() {
            val metin = input.text.toString().trim()
            paneliKapat()
            jarvisAc(metin.ifEmpty { null })
        }

        input.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEND) {
                gonderVeAc()
                true
            } else false
        }

        val satir = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        fun stilButon(etiket: String, vurgu: Boolean = false, tehlike: Boolean = false, onTikla: () -> Unit): Button {
            return Button(this).apply {
                text = etiket
                textSize = 11.5f
                isAllCaps = false
                setTextColor(if (tehlike) Color.rgb(255, 175, 180) else Color.WHITE)
                setPadding(dp(10), dp(6), dp(10), dp(6))
                background = GradientDrawable().apply {
                    setColor(
                        when {
                            tehlike -> Color.argb(80, 255, 70, 80)
                            vurgu -> Color.argb(140, 14, 165, 233)
                            else -> Color.argb(55, 56, 232, 255)
                        }
                    )
                    cornerRadius = dp(8).toFloat()
                    setStroke(dp(1), if (tehlike) Color.argb(160, 255, 95, 100) else Color.argb(150, 56, 232, 255))
                }
                setOnClickListener { onTikla() }
            }
        }

        val btnLp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginEnd = dp(6)
        }
        val sonLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)

        satir.addView(stilButon("🎙 Sesle Sor", vurgu = true) {
            paneliKapat()
            val i = Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(MainActivity.EXTRA_SESLI_DINLE, true)
            }
            startActivity(i)
        }, btnLp)

        satir.addView(stilButon("➤ Gönder") { gonderVeAc() }, btnLp)

        satir.addView(stilButon("⚡ Tam Ekran") {
            paneliKapat()
            jarvisAc(null)
        }, btnLp)

        satir.addView(stilButon("✕", tehlike = true) {
            stopSelf()
        }, sonLp)

        root.addView(satir)

        val panelW = (resources.displayMetrics.widthPixels * 0.72f).toInt().coerceIn(dp(300), dp(460))
        val pParams = WindowManager.LayoutParams(
            panelW,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayTipi(),
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = dp(90)
        }

        root.setOnTouchListener { _, ev ->
            if (ev.action == MotionEvent.ACTION_OUTSIDE) {
                paneliKapat()
                true
            } else false
        }

        panelView = root
        wm.addView(root, pParams)
    }

    private fun paneliKapat() {
        kureView?.aktif = false
        panelView?.let { try { wm.removeView(it) } catch (_: Exception) {} }
        panelView = null
    }

    private fun jarvisAc(komut: String?) {
        val base = BuildConfig.JARVIS_URL
        val url = if (!komut.isNullOrBlank()) {
            "$base?q=${Uri.encode(komut)}"
        } else {
            base
        }
        val i = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            putExtra(MainActivity.EXTRA_AC_URL, url)
        }
        startActivity(i)
    }
}
