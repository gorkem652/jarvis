package com.gorkemyorulmaz.jarvis;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Jarvis Mark IV · S-Pen Canlı Yazım & Akıllı Tahta Görünümü (v5.0).
 *
 * Üç anında geçişli mod:
 *   1) MOD_SPEN  : Şeffaf PDF/uygulama üstü — S-Pen sorunun yanındaki boşluğa canlı yazar ve doğru şıkkı daire içine alır!
 *   2) MOD_KARA  : Jarvis Stark Kara Tahta — koyu cam tahta + neon tebeşir/S-Pen formülleri
 *   3) MOD_BEYAZ : S-Pen Kareli Defter / Beyaz Tahta — defter çizgileri + lacivert/kırmızı kalem mürekkebi
 *
 * Özellikler:
 *   - Gerçek kesir çizgisi (\frac{a}{x+a}), karekök (\sqrt{...}), üs (x^2), alt indis (x_1) ve matematik sembolleri
 *   - 60 FPS kademeli S-Pen el yazısı animasyonu + yazan S-Pen kalem ucu & mürekkep parıltısı
 *   - Kartı ekranda istediğin yere sürükleme + dikey kaydırma
 *   - Kullanıcının kendi Samsung S-Pen'i ile çözüme serbest not/çizim ekleme modu
 */
public class CozumTahtaGorunumu extends View {

    public static final int MOD_SPEN = 0;   // Sorunun üzerinde şeffaf S-Pen katmanı
    public static final int MOD_KARA = 1;   // Stark Kara Tahta
    public static final int MOD_BEYAZ = 2;  // Kareli Beyaz Tahta

    public static class Adim {
        public int no;
        public String baslik;
        public String formul;
        public String aciklama;
        public String renk;
    }

    public static class CozumVeri {
        public String baslik = "Jarvis · S-Pen Çözüm";
        public String soruOzeti = "";
        public List<Adim> adimlar = new ArrayList<>();
        public String sonuc = "";
        public String konusma = "";
        public boolean isaretVar = false;
        public float isaretX = 0.25f;
        public float isaretY = 0.72f;
        public String isaretEtiket = "✓";
        public float alanX = 0.54f;
        public float alanY = 0.14f;
        public float alanW = 0.42f;
        public float alanH = 0.74f;

        public static CozumVeri fromJson(JSONObject j) {
            CozumVeri v = new CozumVeri();
            if (j == null) return v;
            v.baslik = j.optString("baslik", v.baslik);
            v.soruOzeti = j.optString("soruOzeti", "");
            v.sonuc = j.optString("sonuc", "");
            v.konusma = j.optString("konusma", "");
            JSONArray arr = j.optJSONArray("adimlar");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    Adim a = new Adim();
                    a.no = o.optInt("no", i + 1);
                    a.baslik = o.optString("baslik", "Adım " + (i + 1));
                    a.formul = o.optString("formul", "");
                    a.aciklama = o.optString("aciklama", "");
                    a.renk = o.optString("renk", i == arr.length() - 1 ? "green" : "cyan");
                    v.adimlar.add(a);
                }
            }
            JSONObject isr = j.optJSONObject("isaret");
            if (isr != null && isr.has("x") && isr.has("y")) {
                v.isaretVar = true;
                v.isaretX = (float) Math.max(0.04, Math.min(0.96, isr.optDouble("x", 0.25)));
                v.isaretY = (float) Math.max(0.06, Math.min(0.94, isr.optDouble("y", 0.72)));
                v.isaretEtiket = isr.optString("etiket", "✓");
            }
            JSONObject ya = j.optJSONObject("yazimAlani");
            if (ya != null) {
                v.alanX = (float) Math.max(0.02, Math.min(0.65, ya.optDouble("x", 0.54)));
                v.alanY = (float) Math.max(0.10, Math.min(0.55, ya.optDouble("y", 0.14)));
                v.alanW = (float) Math.max(0.32, Math.min(0.92, ya.optDouble("w", 0.42)));
                v.alanH = (float) Math.max(0.35, Math.min(0.84, ya.optDouble("h", 0.74)));
            }
            return v;
        }
    }

    // Matematik token modeli (gerçek kesir, karekök, üs/alt indis)
    private static class Token {
        static final int TEXT = 0;
        static final int FRAC = 1;
        static final int SQRT = 2;
        static final int SUP = 3;
        static final int SUB = 4;

        int tip;
        String a = "";
        String b = "";
        float w;
        float h;
    }

    private static class FormulSatir {
        List<Token> tokens = new ArrayList<>();
        float w;
        float h;
    }

    private static class CizimSatiri {
        int adimIndex;
        boolean baslikMi;
        boolean aciklamaMi;
        boolean sonucMu;
        String renk;
        String hamMetin;
        List<FormulSatir> formulSatirlar;
        float y;        // içerik koordinatı
        float yukseklik;
        float sureMs;   // yazım animasyon süresi
        float baslangicMs;
    }

    private static class KullaniciCizgi {
        Path path = new Path();
        int renk;
        float kalinlik;
    }

    private CozumVeri veri;
    private int mod = MOD_SPEN;
    private boolean safMurekkep = false; // PDF üstünde arka kutusuz saf mürekkep
    private boolean kullaniciCizimModu = false;

    // Kart konumu (MOD_SPEN modunda serbest sürüklenebilir)
    private float kartX = -1f;
    private float kartY = -1f;
    private float kartW = 0f;
    private float kartH = 0f;
    private float scrollY = 0f;
    private float maxScrollY = 0f;

    // Animasyon durumu
    private long animBaslaMs = 0L;
    private float toplamSureMs = 1f;
    private boolean animBitti = false;

    // Dokunma / sürükleme / S-Pen serbest çizim
    private boolean kartSurukleniyor = false;
    private boolean icerikKaydiriliyor = false;
    private float dokunX, dokunY, ilkKartX, ilkKartY, ilkScrollY;
    private final List<KullaniciCizgi> kullaniciCizgileri = new ArrayList<>();
    private KullaniciCizgi aktifCizgi = null;
    private float sonCizX, sonCizY;

    // Boya nesneleri
    private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint gridPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint baslikPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint adimBaslikPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint formulPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint kucukFormulPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint aciklamaPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint badgePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint penPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint userStrokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF geciciRect = new RectF();

    private final List<CizimSatiri> satirlar = new ArrayList<>();
    private int sonOlculenW = -1;
    private int sonOlculenMod = -1;

    public CozumTahtaGorunumu(Context ctx) {
        super(ctx);
        setLayerType(LAYER_TYPE_SOFTWARE, null); // ShadowLayer ve şeffaf katman keskinliği için

        Typeface serifItalic = Typeface.create(Typeface.SERIF, Typeface.BOLD_ITALIC);
        Typeface sansBold = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD);
        Typeface sansNorm = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL);

        baslikPaint.setTypeface(sansBold);
        baslikPaint.setTextSize(sp(15.5f));

        adimBaslikPaint.setTypeface(sansBold);
        adimBaslikPaint.setTextSize(sp(13.5f));

        formulPaint.setTypeface(serifItalic);
        formulPaint.setTextSize(sp(20f));

        kucukFormulPaint.setTypeface(serifItalic);
        kucukFormulPaint.setTextSize(sp(14.5f));

        aciklamaPaint.setTypeface(sansNorm);
        aciklamaPaint.setTextSize(sp(12.8f));

        badgePaint.setTypeface(sansBold);
        badgePaint.setTextSize(sp(12f));
        badgePaint.setTextAlign(Paint.Align.CENTER);

        borderPaint.setStyle(Paint.Style.STROKE);
        gridPaint.setStyle(Paint.Style.STROKE);

        userStrokePaint.setStyle(Paint.Style.STROKE);
        userStrokePaint.setStrokeCap(Paint.Cap.ROUND);
        userStrokePaint.setStrokeJoin(Paint.Join.ROUND);
    }

    private float dp(float v) {
        return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private float sp(float v) {
        return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, getResources().getDisplayMetrics());
    }

    public void veriAyarla(CozumVeri yeniVeri) {
        this.veri = yeniVeri;
        this.scrollY = 0f;
        this.kartX = -1f;
        this.kartY = -1f;
        this.sonOlculenW = -1;
        this.kullaniciCizgileri.clear();
        tekrarYaz();
    }

    public void modAyarla(int yeniMod) {
        this.mod = yeniMod;
        this.scrollY = 0f;
        this.sonOlculenW = -1;
        if (yeniMod == MOD_SPEN) {
            this.kartX = -1f;
            this.kartY = -1f;
        }
        invalidate();
    }

    public int modAl() { return mod; }

    public void safMurekkepDegistir() {
        this.safMurekkep = !this.safMurekkep;
        invalidate();
    }

    public boolean safMurekkepMi() { return safMurekkep; }

    public void kullaniciCizimAyarla(boolean acik) {
        this.kullaniciCizimModu = acik;
        invalidate();
    }

    public boolean kullaniciCizimAcikMi() { return kullaniciCizimModu; }

    public void kullaniciCizimTemizle() {
        kullaniciCizgileri.clear();
        invalidate();
    }

    public void tekrarYaz() {
        animBaslaMs = SystemClock.uptimeMillis();
        animBitti = false;
        scrollY = 0f;
        invalidate();
    }

    public void hemenBitir() {
        animBitti = true;
        invalidate();
    }

    public boolean animasyonDevamEdiyorMu() { return !animBitti; }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        sonOlculenW = -1;
        kartX = -1f;
        kartY = -1f;
    }

    private void yerlesimHesapla(int w, int h) {
        if (veri == null || w <= 0 || h <= 0) return;

        float ustBosluk = dp(64);
        float kenar = dp(14);
        boolean genis = w >= dp(680);

        if (mod == MOD_SPEN) {
            kartW = genis ? Math.min(dp(500), Math.max(dp(360), w * Math.max(0.38f, Math.min(0.48f, veri.alanW)))) : (w - kenar * 2);
            kartH = Math.min(h - ustBosluk - dp(24), genis ? h * 0.78f : h * 0.62f);
            if (kartX < 0f || kartY < 0f) {
                if (genis) {
                    // Sorunun ters tarafındaki boşluğa yasla (çoğunlukla sağ taraf)
                    float hedefX = veri.alanX * w;
                    if (veri.isaretVar && veri.isaretX < 0.55f) {
                        hedefX = Math.max(hedefX, w - kartW - dp(18));
                    } else if (veri.isaretVar && veri.isaretX >= 0.55f) {
                        hedefX = dp(18);
                    }
                    kartX = Math.max(kenar, Math.min(w - kartW - kenar, hedefX));
                    kartY = Math.max(ustBosluk + dp(8), Math.min(h - kartH - dp(18), veri.alanY * h));
                } else {
                    kartX = (w - kartW) * 0.5f;
                    kartY = h - kartH - dp(18);
                }
            }
        } else {
            kartW = Math.min(dp(860), w - dp(32));
            kartH = Math.min(dp(640), h - ustBosluk - dp(28));
            kartX = (w - kartW) * 0.5f;
            kartY = ustBosluk + (h - ustBosluk - kartH) * 0.45f;
        }

        float icerikW = kartW - dp(38);
        if (sonOlculenW == (int) icerikW && sonOlculenMod == mod && !satirlar.isEmpty()) {
            return;
        }
        sonOlculenW = (int) icerikW;
        sonOlculenMod = mod;
        satirlar.clear();

        // Font boyutunu moda göre optimize et
        formulPaint.setTextSize(mod == MOD_SPEN ? sp(19f) : sp(22f));
        kucukFormulPaint.setTextSize(mod == MOD_SPEN ? sp(13.5f) : sp(15.5f));
        aciklamaPaint.setTextSize(mod == MOD_SPEN ? sp(12.5f) : sp(14f));
        adimBaslikPaint.setTextSize(mod == MOD_SPEN ? sp(13f) : sp(14.5f));

        float y = dp(10);
        float tMs = 180f;

        if (veri.soruOzeti != null && !veri.soruOzeti.trim().isEmpty()) {
            CizimSatiri s = new CizimSatiri();
            s.adimIndex = -1;
            s.aciklamaMi = true;
            s.hamMetin = "Soru: " + temizleSemboller(veri.soruOzeti.trim());
            s.y = y;
            List<String> wrapped = metinSar(s.hamMetin, aciklamaPaint, icerikW);
            s.yukseklik = wrapped.size() * dp(18) + dp(8);
            s.baslangicMs = tMs;
            s.sureMs = Math.min(900f, Math.max(320f, s.hamMetin.length() * 14f));
            satirlar.add(s);
            y += s.yukseklik + dp(6);
            tMs += s.sureMs + 80f;
        }

        for (int i = 0; i < veri.adimlar.size(); i++) {
            Adim a = veri.adimlar.get(i);

            // Adım başlığı
            CizimSatiri sb = new CizimSatiri();
            sb.adimIndex = i;
            sb.baslikMi = true;
            sb.renk = a.renk;
            sb.hamMetin = a.baslik;
            sb.y = y;
            sb.yukseklik = dp(24);
            sb.baslangicMs = tMs;
            sb.sureMs = Math.max(260f, Math.min(700f, a.baslik.length() * 18f));
            satirlar.add(sb);
            y += sb.yukseklik + dp(4);
            tMs += sb.sureMs + 70f;

            // Matematiksel formül satırları (\frac, \sqrt, üs, alt indis)
            if (a.formul != null && !a.formul.trim().isEmpty()) {
                CizimSatiri sf = new CizimSatiri();
                sf.adimIndex = i;
                sf.renk = a.renk;
                sf.hamMetin = a.formul.trim();
                sf.formulSatirlar = formulParseEt(sf.hamMetin, icerikW - dp(16));
                float topH = dp(6);
                for (FormulSatir fs : sf.formulSatirlar) topH += fs.h + dp(8);
                sf.y = y;
                sf.yukseklik = Math.max(dp(30), topH);
                sf.baslangicMs = tMs;
                sf.sureMs = Math.max(550f, Math.min(2200f, sf.hamMetin.length() * 26f));
                satirlar.add(sf);
                y += sf.yukseklik + dp(3);
                tMs += sf.sureMs + 110f;
            }

            // Kısa öğretmen açıklaması
            if (a.aciklama != null && !a.aciklama.trim().isEmpty()) {
                CizimSatiri sa = new CizimSatiri();
                sa.adimIndex = i;
                sa.aciklamaMi = true;
                sa.renk = a.renk;
                sa.hamMetin = "↳ " + temizleSemboller(a.aciklama.trim());
                List<String> wrapped = metinSar(sa.hamMetin, aciklamaPaint, icerikW - dp(14));
                sa.y = y;
                sa.yukseklik = wrapped.size() * dp(17.5f) + dp(4);
                sa.baslangicMs = tMs;
                sa.sureMs = Math.max(280f, Math.min(900f, sa.hamMetin.length() * 11f));
                satirlar.add(sa);
                y += sa.yukseklik + dp(10);
                tMs += sa.sureMs + 100f;
            } else {
                y += dp(8);
            }
        }

        // Kesin sonuç kutusu
        if (veri.sonuc != null && !veri.sonuc.trim().isEmpty()) {
            CizimSatiri sr = new CizimSatiri();
            sr.adimIndex = veri.adimlar.size();
            sr.sonucMu = true;
            sr.renk = "green";
            sr.hamMetin = "✓ SONUÇ: " + veri.sonuc.trim();
            sr.formulSatirlar = formulParseEt(sr.hamMetin, icerikW - dp(24));
            float topH = dp(18);
            for (FormulSatir fs : sr.formulSatirlar) topH += fs.h + dp(6);
            sr.y = y + dp(4);
            sr.yukseklik = Math.max(dp(44), topH);
            sr.baslangicMs = tMs;
            sr.sureMs = 680f;
            satirlar.add(sr);
            y += sr.yukseklik + dp(18);
            tMs += sr.sureMs + 120f;
        }

        float gorunurAlanH = kartH - dp(50);
        maxScrollY = Math.max(0f, y - gorunurAlanH);
        toplamSureMs = Math.max(800f, tMs + (veri.isaretVar ? 550f : 100f));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (veri == null) return;
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        yerlesimHesapla(w, h);

        float gecenMs = animBitti ? (toplamSureMs + 500f) : (float) (SystemClock.uptimeMillis() - animBaslaMs);
        if (!animBitti && gecenMs >= toplamSureMs) {
            animBitti = true;
        }

        // 1) Kara/Beyaz Tahta modunda hafif karartılmış sahne arkası
        if (mod != MOD_SPEN) {
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(mod == MOD_KARA ? Color.argb(185, 2, 7, 15) : Color.argb(150, 15, 23, 42));
            canvas.drawRect(0, 0, w, h, bgPaint);
        }

        // 2) MOD_SPEN: PDF üzerindeki doğru şıkkı S-Pen kırmızı/mavi daire içine al!
        float aktifKalemX = -1f, aktifKalemY = -1f;
        boolean kalemAktif = false;

        if (mod == MOD_SPEN && veri.isaretVar) {
            float isaretBasla = Math.max(300f, toplamSureMs - 560f);
            float p = animBitti ? 1f : Math.max(0f, Math.min(1f, (gecenMs - isaretBasla) / 480f));
            if (p > 0f) {
                float cx = veri.isaretX * w;
                float cy = veri.isaretY * h;
                float rx = dp(34);
                float ry = dp(24);
                cizElYazisiDaire(canvas, cx, cy, rx, ry, p, veri.isaretEtiket);
                if (p < 1f) {
                    double ang = -Math.PI * 0.8 + p * Math.PI * 2.15;
                    aktifKalemX = cx + (float) (Math.cos(ang) * rx);
                    aktifKalemY = cy + (float) (Math.sin(ang) * ry);
                    kalemAktif = true;
                }
            }
        }

        // 3) Tahta / S-Pen Kartı Arka Planı
        cizKartArkaPlani(canvas);

        // 4) Üst Tutamaç / Başlık Çubuğu
        float baslikH = dp(42);
        cizKartBaslik(canvas, baslikH);

        // 5) İçerik (Adım adım S-Pen yazım animasyonu)
        float icerikSol = kartX + dp(18);
        float icerikUst = kartY + baslikH + dp(4);
        float icerikAlt = kartY + kartH - dp(10);

        // Otomatik kaydırma: aktif yazılan satır görünür alanın altına inerse yumuşakça kaydır
        if (!animBitti && maxScrollY > 0f) {
            for (CizimSatiri s : satirlar) {
                if (gecenMs >= s.baslangicMs && gecenMs <= s.baslangicMs + s.sureMs + 120f) {
                    float hedefScroll = Math.max(0f, (s.y + s.yukseklik + dp(24)) - (icerikAlt - icerikUst));
                    if (hedefScroll > scrollY) {
                        scrollY = Math.min(maxScrollY, scrollY + (hedefScroll - scrollY) * 0.2f);
                    }
                    break;
                }
            }
        }

        canvas.save();
        canvas.clipRect(kartX + dp(6), icerikUst, kartX + kartW - dp(6), icerikAlt);

        for (CizimSatiri s : satirlar) {
            float ilerleme = animBitti ? 1f : Math.max(0f, Math.min(1f, (gecenMs - s.baslangicMs) / Math.max(1f, s.sureMs)));
            if (ilerleme <= 0f) continue;

            float dy = icerikUst + s.y - scrollY;
            if (dy + s.yukseklik < icerikUst - dp(40) || dy > icerikAlt + dp(40)) continue;

            float[] kalemUcu = cizSatir(canvas, s, icerikSol, dy, kartW - dp(36), ilerleme);
            if (!animBitti && ilerleme > 0f && ilerleme < 1f && kalemUcu != null) {
                aktifKalemX = kalemUcu[0];
                aktifKalemY = kalemUcu[1];
                kalemAktif = true;
            }
        }
        canvas.restore();

        // Scroll göstergesi (uzun çözümlerde)
        if (maxScrollY > dp(6)) {
            float trackH = Math.max(dp(40), icerikAlt - icerikUst - dp(16));
            float thumbH = Math.max(dp(28), trackH * ((icerikAlt - icerikUst) / (icerikAlt - icerikUst + maxScrollY)));
            float thumbY = icerikUst + dp(8) + (trackH - thumbH) * (scrollY / maxScrollY);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(mod == MOD_KARA ? Color.argb(130, 56, 232, 255) : Color.argb(120, 15, 61, 145));
            geciciRect.set(kartX + kartW - dp(8), thumbY, kartX + kartW - dp(4), thumbY + thumbH);
            canvas.drawRoundRect(geciciRect, dp(3), dp(3), bgPaint);
        }

        // 6) Kullanıcının kendi S-Pen serbest çizimleri
        for (KullaniciCizgi kc : kullaniciCizgileri) {
            userStrokePaint.setColor(kc.renk);
            userStrokePaint.setStrokeWidth(kc.kalinlik);
            canvas.drawPath(kc.path, userStrokePaint);
        }

        // 7) Canlı S-Pen kalem ucu animasyonu!
        if (kalemAktif && aktifKalemX > 0 && aktifKalemY > 0) {
            cizSPenKalemi(canvas, aktifKalemX, aktifKalemY);
        }

        if (!animBitti) {
            postInvalidateOnAnimation();
        }
    }

    private void cizKartArkaPlani(Canvas canvas) {
        geciciRect.set(kartX, kartY, kartX + kartW, kartY + kartH);
        float r = dp(18);

        if (mod == MOD_SPEN) {
            if (!safMurekkep) {
                // Yarı şeffaf buzlu defter kağıdı (hem soru okunur hem mürekkep tertemiz görünür)
                bgPaint.setStyle(Paint.Style.FILL);
                bgPaint.setColor(Color.argb(226, 248, 251, 255));
                canvas.drawRoundRect(geciciRect, r, r, bgPaint);

                // Hafif defter kareleri
                cizKareliIzgara(canvas, Color.argb(26, 37, 99, 235), dp(22));

                // Sol kırmızı defter kenar çizgisi
                gridPaint.setColor(Color.argb(65, 220, 38, 38));
                gridPaint.setStrokeWidth(dp(1.2f));
                canvas.drawLine(kartX + dp(14), kartY + dp(44), kartX + dp(14), kartY + kartH - dp(12), gridPaint);

                borderPaint.setColor(Color.argb(180, 14, 165, 233));
                borderPaint.setStrokeWidth(dp(1.6f));
                canvas.drawRoundRect(geciciRect, r, r, borderPaint);
            } else {
                // Saf mürekkep modu: sadece çok hafif kenar çerçevesi ki sürüklenebileceği belli olsun
                borderPaint.setColor(Color.argb(95, 14, 165, 233));
                borderPaint.setStrokeWidth(dp(1.2f));
                borderPaint.setPathEffect(new DashPathEffect(new float[]{dp(6), dp(6)}, 0));
                canvas.drawRoundRect(geciciRect, r, r, borderPaint);
                borderPaint.setPathEffect(null);
            }
        } else if (mod == MOD_KARA) {
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(Color.argb(248, 7, 18, 32));
            canvas.drawRoundRect(geciciRect, r, r, bgPaint);

            cizKareliIzgara(canvas, Color.argb(22, 56, 232, 255), dp(26));

            borderPaint.setColor(Color.argb(215, 56, 232, 255));
            borderPaint.setStrokeWidth(dp(1.8f));
            canvas.drawRoundRect(geciciRect, r, r, borderPaint);
        } else {
            // MOD_BEYAZ
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(Color.argb(252, 250, 252, 255));
            canvas.drawRoundRect(geciciRect, r, r, bgPaint);

            cizKareliIzgara(canvas, Color.argb(30, 59, 130, 246), dp(24));

            gridPaint.setColor(Color.argb(85, 220, 38, 38));
            gridPaint.setStrokeWidth(dp(1.4f));
            canvas.drawLine(kartX + dp(20), kartY + dp(46), kartX + dp(20), kartY + kartH - dp(12), gridPaint);

            borderPaint.setColor(Color.argb(190, 30, 64, 175));
            borderPaint.setStrokeWidth(dp(1.8f));
            canvas.drawRoundRect(geciciRect, r, r, borderPaint);
        }
    }

    private void cizKareliIzgara(Canvas canvas, int renk, float aralik) {
        canvas.save();
        Path clip = new Path();
        clip.addRoundRect(new RectF(kartX, kartY, kartX + kartW, kartY + kartH), dp(18), dp(18), Path.Direction.CW);
        canvas.clipPath(clip);
        gridPaint.setColor(renk);
        gridPaint.setStrokeWidth(dp(0.8f));
        for (float gx = kartX + aralik; gx < kartX + kartW; gx += aralik) {
            canvas.drawLine(gx, kartY + dp(42), gx, kartY + kartH, gridPaint);
        }
        for (float gy = kartY + dp(42) + aralik; gy < kartY + kartH; gy += aralik) {
            canvas.drawLine(kartX, gy, kartX + kartW, gy, gridPaint);
        }
        canvas.restore();
    }

    private void cizKartBaslik(Canvas canvas, float baslikH) {
        boolean koyu = (mod == MOD_KARA);
        if (!safMurekkep || mod != MOD_SPEN) {
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(koyu ? Color.argb(210, 12, 34, 58) : Color.argb(215, 224, 242, 254));
            geciciRect.set(kartX + dp(1), kartY + dp(1), kartX + kartW - dp(1), kartY + baslikH);
            canvas.drawRoundRect(geciciRect, dp(16), dp(16), bgPaint);
        }

        baslikPaint.setColor(koyu ? Color.rgb(102, 232, 255) : Color.rgb(12, 52, 131));
        if (mod == MOD_SPEN && safMurekkep) {
            baslikPaint.setShadowLayer(dp(4), 0, 0, Color.WHITE);
        } else {
            baslikPaint.clearShadowLayer();
        }
        String b = (mod == MOD_SPEN ? "⋮⋮ ✍️ " : "🧑‍🏫 ") + veri.baslik;
        float maxW = kartW - dp(32);
        while (b.length() > 8 && baslikPaint.measureText(b) > maxW) {
            b = b.substring(0, b.length() - 2) + "…";
        }
        canvas.drawText(b, kartX + dp(14), kartY + dp(27), baslikPaint);
        baslikPaint.clearShadowLayer();
    }

    private float[] cizSatir(Canvas canvas, CizimSatiri s, float x, float y, float maxW, float p) {
        boolean koyu = (mod == MOD_KARA);
        boolean halo = (mod == MOD_SPEN && safMurekkep);
        int vurguRenk = renkAl(s.renk, koyu);

        if (s.baslikMi) {
            // Adım numarası rozeti
            float r = dp(10.5f);
            float cx = x + r;
            float cy = y + dp(12);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(vurguRenk);
            canvas.drawCircle(cx, cy, r, bgPaint);

            badgePaint.setColor(koyu ? Color.rgb(4, 16, 30) : Color.WHITE);
            canvas.drawText(String.valueOf(s.adimIndex + 1), cx, cy + dp(4.2f), badgePaint);

            adimBaslikPaint.setColor(vurguRenk);
            if (halo) adimBaslikPaint.setShadowLayer(dp(4), 0, 0, Color.WHITE);
            else adimBaslikPaint.clearShadowLayer();

            float tx = x + dp(28);
            float metinW = adimBaslikPaint.measureText(s.hamMetin);
            float clipX = tx + metinW * p;
            canvas.save();
            canvas.clipRect(tx - dp(2), y - dp(4), clipX + dp(4), y + s.yukseklik + dp(6));
            canvas.drawText(s.hamMetin, tx, y + dp(16.5f), adimBaslikPaint);
            canvas.restore();
            adimBaslikPaint.clearShadowLayer();
            return new float[]{clipX, y + dp(13)};
        }

        if (s.aciklamaMi) {
            aciklamaPaint.setColor(koyu ? Color.rgb(190, 222, 240) : Color.rgb(51, 65, 85));
            if (halo) aciklamaPaint.setShadowLayer(dp(4), 0, 0, Color.WHITE);
            else aciklamaPaint.clearShadowLayer();
            float tx = s.adimIndex < 0 ? x : x + dp(14);
            List<String> wrapped = metinSar(s.hamMetin, aciklamaPaint, maxW - (s.adimIndex < 0 ? 0 : dp(14)));
            int topSatir = wrapped.size();
            float curY = y + dp(14);
            float sonX = tx, sonY = curY;
            for (int i = 0; i < topSatir; i++) {
                float sBas = (float) i / topSatir;
                float sBit = (float) (i + 1) / topSatir;
                float sp = Math.max(0f, Math.min(1f, (p - sBas) / Math.max(0.01f, sBit - sBas)));
                if (sp <= 0f) break;
                String line = wrapped.get(i);
                float lw = aciklamaPaint.measureText(line);
                float cx = tx + lw * sp;
                canvas.save();
                canvas.clipRect(tx - dp(2), curY - dp(16), cx + dp(4), curY + dp(8));
                canvas.drawText(line, tx, curY, aciklamaPaint);
                canvas.restore();
                sonX = cx;
                sonY = curY - dp(3);
                curY += dp(17.5f);
            }
            aciklamaPaint.clearShadowLayer();
            return new float[]{sonX, sonY};
        }

        if (s.sonucMu) {
            // Sonuç kutusu + çift S-Pen altı çizgili vurgu
            geciciRect.set(x, y, x + maxW, y + s.yukseklik);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(koyu ? Color.argb(72, 16, 185, 129) : Color.argb(46, 22, 163, 74));
            canvas.drawRoundRect(geciciRect, dp(12), dp(12), bgPaint);

            borderPaint.setColor(koyu ? Color.rgb(52, 211, 153) : Color.rgb(21, 128, 61));
            borderPaint.setStrokeWidth(dp(2f));
            canvas.drawRoundRect(geciciRect, dp(12), dp(12), borderPaint);

            int metinRenk = koyu ? Color.rgb(167, 243, 208) : Color.rgb(20, 83, 45);
            return cizFormulSatirlari(canvas, s.formulSatirlar, x + dp(12), y + dp(8), metinRenk, false, p);
        }

        // Normal matematik formül satırı (S-Pen el yazısı + gerçek kesirler!)
        int murekkepRenk = koyu ? Color.rgb(238, 250, 255) : Color.rgb(11, 59, 140); // Kraliyet mavisi S-Pen mürekkebi!
        return cizFormulSatirlari(canvas, s.formulSatirlar, x + dp(14), y + dp(3), murekkepRenk, halo, p);
    }

    private float[] cizFormulSatirlari(Canvas canvas, List<FormulSatir> list, float x, float y, int renk, boolean halo, float p) {
        if (list == null || list.isEmpty()) return null;
        int n = list.size();
        float curY = y;
        float sonX = x, sonY = y + dp(16);

        formulPaint.setColor(renk);
        kucukFormulPaint.setColor(renk);
        if (halo) {
            formulPaint.setShadowLayer(dp(4.5f), 0, 0, Color.WHITE);
            kucukFormulPaint.setShadowLayer(dp(4.5f), 0, 0, Color.WHITE);
        } else {
            formulPaint.clearShadowLayer();
            kucukFormulPaint.clearShadowLayer();
        }

        for (int i = 0; i < n; i++) {
            FormulSatir fs = list.get(i);
            float sBas = (float) i / n;
            float sBit = (float) (i + 1) / n;
            float sp = Math.max(0f, Math.min(1f, (p - sBas) / Math.max(0.01f, sBit - sBas)));
            if (sp <= 0f) break;

            float clipX = x + fs.w * sp;
            canvas.save();
            canvas.clipRect(x - dp(4), curY - dp(6), clipX + dp(6), curY + fs.h + dp(8));

            float tx = x;
            float midY = curY + fs.h * 0.52f;
            Paint.FontMetrics fm = formulPaint.getFontMetrics();
            float textBase = midY - (fm.ascent + fm.descent) * 0.5f;

            for (Token tk : fs.tokens) {
                if (tk.tip == Token.TEXT) {
                    canvas.drawText(tk.a, tx, textBase, formulPaint);
                } else if (tk.tip == Token.SUP) {
                    canvas.drawText(tk.a, tx, textBase - formulPaint.getTextSize() * 0.42f, kucukFormulPaint);
                } else if (tk.tip == Token.SUB) {
                    canvas.drawText(tk.a, tx, textBase + formulPaint.getTextSize() * 0.22f, kucukFormulPaint);
                } else if (tk.tip == Token.FRAC) {
                    // Gerçek kesir: pay üstte, el yazısı kesir çizgisi ortada, payda altta!
                    float payW = kucukFormulPaint.measureText(tk.a);
                    float paydaW = kucukFormulPaint.measureText(tk.b);
                    float barW = Math.max(payW, paydaW) + dp(10);
                    float barY = midY;

                    canvas.drawText(tk.a, tx + (barW - payW) * 0.5f, barY - dp(5), kucukFormulPaint);

                    penPaint.setStyle(Paint.Style.STROKE);
                    penPaint.setColor(renk);
                    penPaint.setStrokeWidth(dp(1.7f));
                    penPaint.setStrokeCap(Paint.Cap.ROUND);
                    canvas.drawLine(tx + dp(2), barY, tx + barW - dp(2), barY, penPaint);

                    Paint.FontMetrics kfm = kucukFormulPaint.getFontMetrics();
                    canvas.drawText(tk.b, tx + (barW - paydaW) * 0.5f, barY + dp(4) - kfm.ascent, kucukFormulPaint);
                } else if (tk.tip == Token.SQRT) {
                    // Gerçek karekök sembolü + üst çizgi
                    float padSol = dp(12);
                    float topY = midY - formulPaint.getTextSize() * 0.62f;
                    float botY = midY + formulPaint.getTextSize() * 0.34f;
                    Path pSqrt = new Path();
                    pSqrt.moveTo(tx + dp(1), midY + dp(1));
                    pSqrt.lineTo(tx + dp(4.5f), botY);
                    pSqrt.lineTo(tx + padSol - dp(1.5f), topY);
                    pSqrt.lineTo(tx + tk.w - dp(2), topY);

                    penPaint.setStyle(Paint.Style.STROKE);
                    penPaint.setColor(renk);
                    penPaint.setStrokeWidth(dp(1.7f));
                    penPaint.setStrokeJoin(Paint.Join.ROUND);
                    penPaint.setStrokeCap(Paint.Cap.ROUND);
                    canvas.drawPath(pSqrt, penPaint);

                    canvas.drawText(tk.a, tx + padSol + dp(2), textBase, formulPaint);
                }
                tx += tk.w;
            }
            canvas.restore();
            sonX = clipX;
            sonY = midY;
            curY += fs.h + dp(8);
        }

        formulPaint.clearShadowLayer();
        kucukFormulPaint.clearShadowLayer();
        return new float[]{sonX, sonY};
    }

    /** Doğru şıkkın etrafına S-Pen ile canlı kırmızı/mavi el yazısı daire çizer. */
    private void cizElYazisiDaire(Canvas canvas, float cx, float cy, float rx, float ry, float p, String etiket) {
        Path loop = new Path();
        int adimSay = 44;
        int cizilecek = Math.max(2, (int) (adimSay * p));
        for (int i = 0; i <= cizilecek; i++) {
            float t = (float) i / adimSay;
            double ang = -Math.PI * 0.8 + t * Math.PI * 2.18;
            // El yazısı doğallığı: hafif organik dalgalanma
            float rMod = 1f + 0.055f * (float) Math.sin(ang * 2.3) - 0.04f * t;
            float px = cx + (float) Math.cos(ang) * rx * rMod;
            float py = cy + (float) Math.sin(ang) * ry * rMod;
            if (i == 0) loop.moveTo(px, py);
            else loop.lineTo(px, py);
        }

        // Parlak dış hale
        penPaint.setStyle(Paint.Style.STROKE);
        penPaint.setStrokeCap(Paint.Cap.ROUND);
        penPaint.setStrokeJoin(Paint.Join.ROUND);
        penPaint.setColor(Color.argb(95, 239, 68, 68));
        penPaint.setStrokeWidth(dp(8));
        canvas.drawPath(loop, penPaint);

        // Net kırmızı S-Pen mürekkebi
        penPaint.setColor(Color.rgb(220, 38, 38));
        penPaint.setStrokeWidth(dp(3.4f));
        canvas.drawPath(loop, penPaint);

        if (p >= 0.85f) {
            String tag = "✓ " + (etiket != null && !etiket.isEmpty() ? etiket : "Doğru");
            float tw = adimBaslikPaint.measureText(tag) + dp(14);
            float tx = cx + rx + dp(6);
            float ty = cy - dp(12);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(Color.rgb(220, 38, 38));
            geciciRect.set(tx, ty, tx + tw, ty + dp(24));
            canvas.drawRoundRect(geciciRect, dp(10), dp(10), bgPaint);

            adimBaslikPaint.setColor(Color.WHITE);
            adimBaslikPaint.clearShadowLayer();
            canvas.drawText(tag, tx + dp(7), ty + dp(16.5f), adimBaslikPaint);
        }
    }

    /** Aktif yazım ucunda gerçekçi Samsung S-Pen kalemi + parlayan uç çizer. */
    private void cizSPenKalemi(Canvas canvas, float tipX, float tipY) {
        // Uçtaki canlı mürekkep parıltısı
        bgPaint.setStyle(Paint.Style.FILL);
        bgPaint.setColor(mod == MOD_KARA ? Color.argb(140, 56, 232, 255) : Color.argb(115, 37, 99, 235));
        canvas.drawCircle(tipX, tipY, dp(6.5f), bgPaint);
        bgPaint.setColor(mod == MOD_KARA ? Color.rgb(186, 245, 255) : Color.rgb(29, 78, 216));
        canvas.drawCircle(tipX, tipY, dp(2.4f), bgPaint);

        // Açılı S-Pen gövdesi
        canvas.save();
        canvas.translate(tipX, tipY);
        canvas.rotate(-36f);

        // İnce uç konisi
        Path uc = new Path();
        uc.moveTo(0, 0);
        uc.lineTo(dp(3.2f), -dp(11));
        uc.lineTo(-dp(3.2f), -dp(11));
        uc.close();
        bgPaint.setColor(Color.rgb(203, 213, 225));
        canvas.drawPath(uc, bgPaint);

        // Gövde (Titanyum koyu gri Samsung S-Pen)
        bgPaint.setColor(Color.rgb(30, 41, 59));
        geciciRect.set(-dp(3.8f), -dp(64), dp(3.8f), -dp(11));
        canvas.drawRoundRect(geciciRect, dp(3), dp(3), bgPaint);

        // Yan tuş & cyan parlayan halka
        bgPaint.setColor(Color.rgb(56, 232, 255));
        canvas.drawRect(-dp(3.8f), -dp(24), dp(3.8f), -dp(21.5f), bgPaint);

        // Gövde kenar ışığı
        borderPaint.setColor(Color.argb(160, 148, 163, 184));
        borderPaint.setStrokeWidth(dp(0.9f));
        canvas.drawRoundRect(geciciRect, dp(3), dp(3), borderPaint);

        canvas.restore();
    }

    private int renkAl(String renk, boolean koyu) {
        if ("green".equals(renk)) return koyu ? Color.rgb(52, 211, 153) : Color.rgb(21, 128, 61);
        if ("amber".equals(renk)) return koyu ? Color.rgb(251, 191, 36) : Color.rgb(180, 83, 9);
        if ("magenta".equals(renk)) return koyu ? Color.rgb(232, 121, 249) : Color.rgb(162, 28, 175);
        return koyu ? Color.rgb(56, 232, 255) : Color.rgb(3, 105, 161);
    }

    // ==================== Matematik Formül Ayrıştırıcı ====================

    private static String temizleSemboller(String s) {
        if (s == null) return "";
        return s.replace("\\cdot", "·")
                .replace("\\times", "×")
                .replace("\\pm", "±")
                .replace("\\neq", "≠")
                .replace("\\leq", "≤").replace("\\le", "≤")
                .replace("\\geq", "≥").replace("\\ge", "≥")
                .replace("\\Rightarrow", "⇒")
                .replace("\\rightarrow", "→").replace("\\to", "→")
                .replace("\\Delta", "Δ")
                .replace("\\pi", "π")
                .replace("\\infty", "∞")
                .replace("\\alpha", "α")
                .replace("\\beta", "β")
                .replace("\\theta", "θ")
                .replace("\\left", "").replace("\\right", "")
                .replace("$", "");
    }

    private static int bulEslesenSuslu(String s, int acikIdx) {
        int derin = 0;
        for (int i = acikIdx; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '{') derin++;
            else if (c == '}') {
                derin--;
                if (derin == 0) return i;
            }
        }
        return -1;
    }

    private List<FormulSatir> formulParseEt(String ham, float maxW) {
        List<FormulSatir> sonuc = new ArrayList<>();
        String[] rawLines = ham.replace("\\\\", "\n").split("\n");
        float baseH = Math.max(dp(26), formulPaint.getTextSize() * 1.4f);

        for (String line : rawLines) {
            String temiz = temizleSemboller(line.trim());
            if (temiz.isEmpty()) continue;

            List<Token> all = tokenizeFormul(temiz);
            FormulSatir cur = new FormulSatir();
            cur.h = baseH;

            for (Token tk : all) {
                olcuToken(tk, baseH);
                if (!cur.tokens.isEmpty() && cur.w + tk.w > maxW) {
                    sonuc.add(cur);
                    cur = new FormulSatir();
                    cur.h = baseH;
                }
                cur.tokens.add(tk);
                cur.w += tk.w;
                if (tk.h > cur.h) cur.h = tk.h;
            }
            if (!cur.tokens.isEmpty()) sonuc.add(cur);
        }
        return sonuc;
    }

    private List<Token> tokenizeFormul(String s) {
        List<Token> out = new ArrayList<>();
        StringBuilder buf = new StringBuilder();
        int i = 0;
        int n = s.length();
        while (i < n) {
            if (s.startsWith("\\frac{", i)) {
                flushText(buf, out);
                int p1 = bulEslesenSuslu(s, i + 5);
                if (p1 > i + 5 && p1 + 1 < n && s.charAt(p1 + 1) == '{') {
                    int p2 = bulEslesenSuslu(s, p1 + 1);
                    if (p2 > p1 + 1) {
                        Token tk = new Token();
                        tk.tip = Token.FRAC;
                        tk.a = s.substring(i + 6, p1).replace("{", "").replace("}", "");
                        tk.b = s.substring(p1 + 2, p2).replace("{", "").replace("}", "");
                        out.add(tk);
                        i = p2 + 1;
                        continue;
                    }
                }
            } else if (s.startsWith("\\sqrt{", i)) {
                flushText(buf, out);
                int p1 = bulEslesenSuslu(s, i + 5);
                if (p1 > i + 5) {
                    Token tk = new Token();
                    tk.tip = Token.SQRT;
                    tk.a = s.substring(i + 6, p1).replace("{", "").replace("}", "");
                    out.add(tk);
                    i = p1 + 1;
                    continue;
                }
            } else if ((s.charAt(i) == '^' || s.charAt(i) == '_') && i + 1 < n) {
                flushText(buf, out);
                boolean sup = (s.charAt(i) == '^');
                if (s.charAt(i + 1) == '{') {
                    int p1 = bulEslesenSuslu(s, i + 1);
                    if (p1 > i + 1) {
                        Token tk = new Token();
                        tk.tip = sup ? Token.SUP : Token.SUB;
                        tk.a = s.substring(i + 2, p1);
                        out.add(tk);
                        i = p1 + 1;
                        continue;
                    }
                } else {
                    Token tk = new Token();
                    tk.tip = sup ? Token.SUP : Token.SUB;
                    tk.a = String.valueOf(s.charAt(i + 1));
                    out.add(tk);
                    i += 2;
                    continue;
                }
            }
            char ch = s.charAt(i);
            if (ch == ' ') {
                buf.append(' ');
                flushText(buf, out);
            } else if (ch != '{' && ch != '}') {
                buf.append(ch);
            }
            i++;
        }
        flushText(buf, out);
        return out;
    }

    private static void flushText(StringBuilder buf, List<Token> out) {
        if (buf.length() == 0) return;
        Token tk = new Token();
        tk.tip = Token.TEXT;
        tk.a = buf.toString();
        out.add(tk);
        buf.setLength(0);
    }

    private void olcuToken(Token tk, float baseH) {
        if (tk.tip == Token.TEXT) {
            tk.w = formulPaint.measureText(tk.a);
            tk.h = baseH;
        } else if (tk.tip == Token.SUP || tk.tip == Token.SUB) {
            tk.w = kucukFormulPaint.measureText(tk.a) + dp(1.5f);
            tk.h = baseH * 1.15f;
        } else if (tk.tip == Token.FRAC) {
            float pw = kucukFormulPaint.measureText(tk.a);
            float pdw = kucukFormulPaint.measureText(tk.b);
            tk.w = Math.max(pw, pdw) + dp(14);
            tk.h = Math.max(dp(44), kucukFormulPaint.getTextSize() * 2.75f);
        } else if (tk.tip == Token.SQRT) {
            tk.w = formulPaint.measureText(tk.a) + dp(18);
            tk.h = baseH * 1.12f;
        }
    }

    private List<String> metinSar(String metin, Paint p, float maxW) {
        List<String> out = new ArrayList<>();
        if (metin == null || metin.isEmpty()) return out;
        String[] kelimeler = metin.split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (String k : kelimeler) {
            String aday = sb.length() == 0 ? k : sb + " " + k;
            if (p.measureText(aday) > maxW && sb.length() > 0) {
                out.add(sb.toString());
                sb.setLength(0);
                sb.append(k);
            } else {
                sb.setLength(0);
                sb.append(aday);
            }
        }
        if (sb.length() > 0) out.add(sb.toString());
        return out;
    }

    // ==================== Dokunma, Sürükleme & Gerçek S-Pen Serbest Çizim ====================

    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        float x = ev.getX();
        float y = ev.getY();

        // Kullanıcı kendi S-Pen'i ile çizim modunu açtıysa (veya kalemle doğrudan kart dışında çiziyorsa)
        boolean stylusMi = ev.getToolType(0) == MotionEvent.TOOL_TYPE_STYLUS;
        boolean kartIcinde = x >= kartX && x <= kartX + kartW && y >= kartY && y <= kartY + kartH;
        boolean baslikta = kartIcinde && y <= kartY + dp(46);

        if (kullaniciCizimModu || (stylusMi && !baslikta && mod == MOD_SPEN && !kartIcinde)) {
            switch (ev.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    aktifCizgi = new KullaniciCizgi();
                    aktifCizgi.renk = (mod == MOD_KARA) ? Color.rgb(251, 191, 36) : Color.rgb(220, 38, 38);
                    aktifCizgi.kalinlik = stylusMi ? dp(2.8f) : dp(3.4f);
                    aktifCizgi.path.moveTo(x, y);
                    sonCizX = x;
                    sonCizY = y;
                    kullaniciCizgileri.add(aktifCizgi);
                    invalidate();
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if (aktifCizgi != null) {
                        aktifCizgi.path.quadTo(sonCizX, sonCizY, (x + sonCizX) * 0.5f, (y + sonCizY) * 0.5f);
                        sonCizX = x;
                        sonCizY = y;
                        invalidate();
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    aktifCizgi = null;
                    return true;
                default:
                    return true;
            }
        }

        switch (ev.getAction()) {
            case MotionEvent.ACTION_DOWN:
                dokunX = x;
                dokunY = y;
                if (mod == MOD_SPEN && baslikta) {
                    kartSurukleniyor = true;
                    ilkKartX = kartX;
                    ilkKartY = kartY;
                    return true;
                }
                if (kartIcinde) {
                    icerikKaydiriliyor = true;
                    ilkScrollY = scrollY;
                    return true;
                }
                return false;

            case MotionEvent.ACTION_MOVE:
                if (kartSurukleniyor) {
                    kartX = Math.max(dp(6), Math.min(getWidth() - kartW - dp(6), ilkKartX + (x - dokunX)));
                    kartY = Math.max(dp(58), Math.min(getHeight() - kartH - dp(8), ilkKartY + (y - dokunY)));
                    invalidate();
                    return true;
                }
                if (icerikKaydiriliyor && maxScrollY > 0f) {
                    scrollY = Math.max(0f, Math.min(maxScrollY, ilkScrollY - (y - dokunY)));
                    invalidate();
                    return true;
                }
                return false;

            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                kartSurukleniyor = false;
                icerikKaydiriliyor = false;
                return true;

            default:
                return false;
        }
    }
}
