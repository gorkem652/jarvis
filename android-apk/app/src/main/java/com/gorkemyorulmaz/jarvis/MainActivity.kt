package com.gorkemyorulmaz.jarvis

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognizerIntent
import android.util.TypedValue
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_AC_URL = "jarvis_ac_url"
        const val EXTRA_SESLI_DINLE = "jarvis_sesli_dinle"
    }

    private lateinit var kureBtn: Button
    private lateinit var durumTxt: TextView

    private val sesSonuc = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        if (res.resultCode == Activity.RESULT_OK) {
            val metin = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
            if (!metin.isNullOrEmpty()) {
                acJarvis("${BuildConfig.JARVIS_URL}?q=${Uri.encode(metin)}")
                finish()
                return@registerForActivityResult
            }
        }
    }

    private val izinSonuc = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        kureDurumGuncelle()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (intentBilgisiniIsle(intent)) return
        arayuzKur()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intentBilgisiniIsle(intent)
    }

    override fun onResume() {
        super.onResume()
        if (::kureBtn.isInitialized) kureDurumGuncelle()
    }

    private fun intentBilgisiniIsle(intent: Intent?): Boolean {
        val ozelUrl = intent?.getStringExtra(EXTRA_AC_URL)
        if (!ozelUrl.isNullOrBlank()) {
            acJarvis(ozelUrl)
            finish()
            return true
        }
        if (intent?.getBooleanExtra(EXTRA_SESLI_DINLE, false) == true) {
            intent.removeExtra(EXTRA_SESLI_DINLE)
            sesliKomutBaslat()
            return true
        }
        return false
    }

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun arayuzKur() {
        val kok = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#030A14"))
            setPadding(dp(28), dp(28), dp(28), dp(28))
        }

        val kart = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(26), dp(26), dp(26), dp(26))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#071525"))
                cornerRadius = dp(18).toFloat()
                setStroke(dp(1), Color.argb(165, 56, 232, 255))
            }
        }

        val kureOnizleme = KureGorunumu(this)
        kart.addView(kureOnizleme, LinearLayout.LayoutParams(dp(96), dp(96)).apply { bottomMargin = dp(14) })

        kart.addView(TextView(this).apply {
            text = "JARVİS · MARK II"
            setTextColor(Color.rgb(56, 232, 255))
            textSize = 22f
            letterSpacing = 0.18f
            gravity = Gravity.CENTER
        })

        kart.addView(TextView(this).apply {
            text = "Görkem Yorulmaz · Tablet Asistanı"
            setTextColor(Color.argb(190, 210, 245, 255))
            textSize = 13f
            gravity = Gravity.CENTER
            setPadding(0, dp(4), 0, dp(18))
        })

        durumTxt = TextView(this).apply {
            setTextColor(Color.argb(180, 140, 225, 255))
            textSize = 12.5f
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(16))
        }
        kart.addView(durumTxt)

        fun dugme(metin: String, vurgu: Boolean, onTikla: () -> Unit): Button =
            Button(this).apply {
                text = metin
                textSize = 15f
                isAllCaps = false
                setTextColor(Color.WHITE)
                setPadding(dp(18), dp(13), dp(18), dp(13))
                background = GradientDrawable().apply {
                    setColor(if (vurgu) Color.argb(165, 14, 165, 233) else Color.argb(55, 56, 232, 255))
                    cornerRadius = dp(10).toFloat()
                    setStroke(dp(1), Color.rgb(56, 232, 255))
                }
                setOnClickListener { onTikla() }
            }

        val btnLp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            bottomMargin = dp(12)
        }

        kart.addView(dugme("⚡ Jarvis HUD'ı Tam Ekran Aç", true) {
            acJarvis(BuildConfig.JARVIS_URL)
        }, btnLp)

        kureBtn = dugme("🔵 Yüzen Jarvis Küresini Başlat", false) {
            kureyiDegistir()
        }
        kart.addView(kureBtn, btnLp)

        kart.addView(dugme("🎙 Hızlı Sesli Komut Ver", false) {
            sesliKomutBaslat()
        }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))

        val kartW = dp(420).coerceAtMost((resources.displayMetrics.widthPixels * 0.92f).toInt())
        kok.addView(kart, LinearLayout.LayoutParams(kartW, LinearLayout.LayoutParams.WRAP_CONTENT))
        setContentView(kok)
        kureDurumGuncelle()
    }

    private fun kureDurumGuncelle() {
        val izinli = Settings.canDrawOverlays(this)
        kureBtn.text = when {
            JarvisKureServisi.calisiyor -> "⏹ Yüzen Jarvis Küresini Kapat"
            izinli -> "🔵 Yüzen Jarvis Küresini Başlat"
            else -> "🔓 Uygulama Üstünde Göster İzni Ver"
        }
        durumTxt.text = when {
            JarvisKureServisi.calisiyor -> "Yüzen küre aktif · Diğer uygulamaların üstünde sürükleyip dokunabilirsin."
            izinli -> "İzin hazır · Küreyi başlatıp başka uygulamalara geçebilirsin."
            else -> "Diğer uygulamaların üstünde yüzen Jarvis küresi için bir kez izin ver."
        }
    }

    private fun kureyiDegistir() {
        if (JarvisKureServisi.calisiyor) {
            stopService(Intent(this, JarvisKureServisi::class.java))
            kureBtn.postDelayed({ kureDurumGuncelle() }, 200)
            return
        }
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Listeden Jarvis'i bulup 'Diğer uygulamaların üzerinde göster' iznini aç.", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            izinSonuc.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.RECORD_AUDIO))
        }
        val i = Intent(this, JarvisKureServisi::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(i) else startService(i)
        kureBtn.postDelayed({
            kureDurumGuncelle()
            moveTaskToBack(true)
        }, 250)
    }

    private fun sesliKomutBaslat() {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "tr-TR")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Jarvis seni dinliyor…")
        }
        try {
            sesSonuc.launch(i)
        } catch (_: Exception) {
            acJarvis(BuildConfig.JARVIS_URL)
        }
    }

    private fun acJarvis(url: String) {
        val uri = Uri.parse(url)
        val darkColors = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(Color.parseColor("#040B14"))
            .setNavigationBarColor(Color.parseColor("#040B14"))
            .build()

        val customTabs = CustomTabsIntent.Builder()
            .setColorScheme(CustomTabsIntent.COLOR_SCHEME_DARK)
            .setDefaultColorSchemeParams(darkColors)
            .setShowTitle(false)
            .setUrlBarHidingEnabled(true)
            .build()

        try {
            customTabs.launchUrl(this, uri)
        } catch (_: Exception) {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        }
    }
}
