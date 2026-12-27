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
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Jarvis Mark VI · S-Pen Canlı Yazım & Akıllı Tahta İçerik Görünümü (v6.0).
 *
 * Yalnızca kendi yüzen penceresinin (kartın/tahtanın) içini çizer — ekranın geri kalanına
 * dokunmayı ASLA engellemez!
 * - Net, iri, kolay okunan matematik yazımı (gerçek kesir çizgisi, karekök, üs/alt indis)
 * - Tüm ham LaTeX komutlarını (\quad, \text{...}, \implies vb.) otomatik temizler
 * - 60 FPS kademeli S-Pen yazım animasyonu + hareketli S-Pen kalem ucu
 * - Dikey kaydırma + isteğe bağlı Samsung S-Pen serbest çizim
 */
public class CozumTahtaGorunumu extends View {

    public static final int MOD_SPEN = 0;   // PDF Üstü (Kompakt yan defter kartı)
    public static final int MOD_KARA = 1;   // Geniş Stark Kara Tahta
    public static final int MOD_BEYAZ = 2;  // Geniş Kareli Beyaz Tahta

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
                v.isaretY = (float) Math.max(0.08, Math.min(0.94, isr.optDouble("y", 0.72)));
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
        float y;
        float yukseklik;
        float sureMs;
        float baslangicMs;
    }

    private static class KullaniciCizgi {
        Path path = new Path();
        int renk;
        float kalinlik;
    }

    private static final Pattern PAT_TEXT_CMD = Pattern.compile("\\\\(?:text|mathrm|mathbf|mathit|textbf|operatorname|boxed)\\s*\\{([^}]*)\\}");
    private static final Pattern PAT_STRAY_CMD = Pattern.compile("\\\\(?!frac\\b|sqrt\\b)[a-zA-Z]+");

    private CozumVeri veri;
    private int mod = MOD_SPEN;
    private boolean kullaniciCizimModu = false;

    private float scrollY = 0f;
    private float maxScrollY = 0f;

    private long animBaslaMs = 0L;
    private float toplamSureMs = 1f;
    private boolean animBitti = false;

    private boolean kaydiriliyor = false;
    private float dokunY, ilkScrollY;
    private final List<KullaniciCizgi> kullaniciCizgileri = new ArrayList<>();
    private KullaniciCizgi aktifCizgi = null;
    private float sonCizX, sonCizY;

    private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint gridPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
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

        Typeface sansBold = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD);
        Typeface sansNorm = Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL);

        adimBaslikPaint.setTypeface(sansBold);
        formulPaint.setTypeface(sansBold);
        kucukFormulPaint.setTypeface(sansBold);
        aciklamaPaint.setTypeface(sansNorm);

        badgePaint.setTypeface(sansBold);
        badgePaint.setTextSize(sp(12.5f));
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
        this.sonOlculenW = -1;
        this.kullaniciCizgileri.clear();
        tekrarYaz();
    }

    public void modAyarla(int yeniMod) {
        this.mod = yeniMod;
        this.scrollY = 0f;
        this.sonOlculenW = -1;
        invalidate();
    }

    public int modAl() { return mod; }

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

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        sonOlculenW = -1;
    }

    private void yerlesimHesapla(int w, int h) {
        if (veri == null || w <= 0 || h <= 0) return;

        float icerikW = w - dp(38);
        if (sonOlculenW == (int) icerikW && sonOlculenMod == mod && !satirlar.isEmpty()) {
            return;
        }
        sonOlculenW = (int) icerikW;
        sonOlculenMod = mod;
        satirlar.clear();

        // İri, tertemiz, kolay okunan yazı boyutları
        boolean buyukTahta = (mod != MOD_SPEN);
        formulPaint.setTextSize(buyukTahta ? sp(22.5f) : sp(19.5f));
        kucukFormulPaint.setTextSize(buyukTahta ? sp(16f) : sp(14f));
        aciklamaPaint.setTextSize(buyukTahta ? sp(15f) : sp(13.8f));
        adimBaslikPaint.setTextSize(buyukTahta ? sp(15.5f) : sp(14.2f));

        float y = dp(12);
        float tMs = 150f;

        if (veri.soruOzeti != null && !veri.soruOzeti.trim().isEmpty()) {
            CizimSatiri s = new CizimSatiri();
            s.adimIndex = -1;
            s.aciklamaMi = true;
            s.hamMetin = "Soru: " + temizleSemboller(veri.soruOzeti.trim());
            s.y = y;
            List<String> wrapped = metinSar(s.hamMetin, aciklamaPaint, icerikW);
            s.yukseklik = wrapped.size() * dp(21) + dp(8);
            s.baslangicMs = tMs;
            s.sureMs = Math.min(750f, Math.max(260f, s.hamMetin.length() * 12f));
            satirlar.add(s);
            y += s.yukseklik + dp(8);
            tMs += s.sureMs + 60f;
        }

        for (int i = 0; i < veri.adimlar.size(); i++) {
            Adim a = veri.adimlar.get(i);

            // Adım başlığı
            CizimSatiri sb = new CizimSatiri();
            sb.adimIndex = i;
            sb.baslikMi = true;
            sb.renk = a.renk;
            sb.hamMetin = temizleSemboller(a.baslik);
            sb.y = y;
            sb.yukseklik = dp(26);
            sb.baslangicMs = tMs;
            sb.sureMs = Math.max(240f, Math.min(600f, sb.hamMetin.length() * 16f));
            satirlar.add(sb);
            y += sb.yukseklik + dp(6);
            tMs += sb.sureMs + 60f;

            // Matematiksel formül satırları
            if (a.formul != null && !a.formul.trim().isEmpty()) {
                CizimSatiri sf = new CizimSatiri();
                sf.adimIndex = i;
                sf.renk = a.renk;
                sf.hamMetin = temizleSemboller(a.formul.trim());
                sf.formulSatirlar = formulParseEt(sf.hamMetin, icerikW - dp(16));
                float topH = dp(8);
                for (FormulSatir fs : sf.formulSatirlar) topH += fs.h + dp(10);
                sf.y = y;
                sf.yukseklik = Math.max(dp(34), topH);
                sf.baslangicMs = tMs;
                sf.sureMs = Math.max(480f, Math.min(1800f, sf.hamMetin.length() * 24f));
                satirlar.add(sf);
                y += sf.yukseklik + dp(4);
                tMs += sf.sureMs + 90f;
            }

            // Sade Türkçe açıklama
            if (a.aciklama != null && !a.aciklama.trim().isEmpty()) {
                CizimSatiri sa = new CizimSatiri();
                sa.adimIndex = i;
                sa.aciklamaMi = true;
                sa.renk = a.renk;
                sa.hamMetin = "↳ " + temizleSemboller(a.aciklama.trim());
                List<String> wrapped = metinSar(sa.hamMetin, aciklamaPaint, icerikW - dp(16));
                sa.y = y;
                sa.yukseklik = wrapped.size() * dp(20) + dp(6);
                sa.baslangicMs = tMs;
                sa.sureMs = Math.max(250f, Math.min(750f, sa.hamMetin.length() * 10f));
                satirlar.add(sa);
                y += sa.yukseklik + dp(14);
                tMs += sa.sureMs + 80f;
            } else {
                y += dp(12);
            }
        }

        // Kesin sonuç kutusu
        if (veri.sonuc != null && !veri.sonuc.trim().isEmpty()) {
            CizimSatiri sr = new CizimSatiri();
            sr.adimIndex = veri.adimlar.size();
            sr.sonucMu = true;
            sr.renk = "green";
            sr.hamMetin = "✓ SONUÇ: " + temizleSemboller(veri.sonuc.trim());
            sr.formulSatirlar = formulParseEt(sr.hamMetin, icerikW - dp(26));
            float topH = dp(20);
            for (FormulSatir fs : sr.formulSatirlar) topH += fs.h + dp(6);
            sr.y = y + dp(4);
            sr.yukseklik = Math.max(dp(48), topH);
            sr.baslangicMs = tMs;
            sr.sureMs = 600f;
            satirlar.add(sr);
            y += sr.yukseklik + dp(22);
            tMs += sr.sureMs + 80f;
        }

        maxScrollY = Math.max(0f, y - h + dp(12));
        toplamSureMs = Math.max(600f, tMs);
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

        // 1) Defter / Kara Tahta / Beyaz Tahta Arka Planı
        boolean koyu = (mod == MOD_KARA);
        bgPaint.setStyle(Paint.Style.FILL);
        if (koyu) {
            bgPaint.setColor(Color.rgb(8, 19, 34));
        } else if (mod == MOD_BEYAZ) {
            bgPaint.setColor(Color.rgb(252, 253, 255));
        } else {
            bgPaint.setColor(Color.argb(242, 249, 252, 255));
        }
        canvas.drawRect(0, 0, w, h, bgPaint);

        // Kareli ızgara
        float aralik = dp(24);
        gridPaint.setColor(koyu ? Color.argb(24, 56, 232, 255) : Color.argb(28, 59, 130, 246));
        gridPaint.setStrokeWidth(dp(0.8f));
        for (float gx = aralik; gx < w; gx += aralik) canvas.drawLine(gx, 0, gx, h, gridPaint);
        for (float gy = aralik; gy < h; gy += aralik) canvas.drawLine(0, gy, w, gy, gridPaint);

        if (!koyu) {
            // Defter sol kırmızı kenar çizgisi
            gridPaint.setColor(Color.argb(72, 220, 38, 38));
            gridPaint.setStrokeWidth(dp(1.3f));
            canvas.drawLine(dp(14), 0, dp(14), h, gridPaint);
        }

        // Otomatik kaydırma: yazılan aktif satırı görünür tut
        if (!animBitti && maxScrollY > 0f) {
            for (CizimSatiri s : satirlar) {
                if (gecenMs >= s.baslangicMs && gecenMs <= s.baslangicMs + s.sureMs + 120f) {
                    float hedefScroll = Math.max(0f, (s.y + s.yukseklik + dp(28)) - h);
                    if (hedefScroll > scrollY) {
                        scrollY = Math.min(maxScrollY, scrollY + (hedefScroll - scrollY) * 0.22f);
                    }
                    break;
                }
            }
        }

        // 2) Adımlar + Canlı S-Pen Yazımı
        float sol = dp(22);
        float maxW = w - dp(38);
        float aktifKalemX = -1f, aktifKalemY = -1f;
        boolean kalemAktif = false;

        for (CizimSatiri s : satirlar) {
            float ilerleme = animBitti ? 1f : Math.max(0f, Math.min(1f, (gecenMs - s.baslangicMs) / Math.max(1f, s.sureMs)));
            if (ilerleme <= 0f) continue;

            float dy = s.y - scrollY;
            if (dy + s.yukseklik < -dp(30) || dy > h + dp(30)) continue;

            float[] kalemUcu = cizSatir(canvas, s, sol, dy, maxW, ilerleme, koyu);
            if (!animBitti && ilerleme > 0f && ilerleme < 1f && kalemUcu != null) {
                aktifKalemX = kalemUcu[0];
                aktifKalemY = kalemUcu[1];
                kalemAktif = true;
            }
        }

        // 3) Kaydırma çubuğu
        if (maxScrollY > dp(6)) {
            float trackH = Math.max(dp(40), h - dp(20));
            float thumbH = Math.max(dp(32), trackH * ((float) h / (h + maxScrollY)));
            float thumbY = dp(10) + (trackH - thumbH) * (scrollY / maxScrollY);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(koyu ? Color.argb(145, 56, 232, 255) : Color.argb(130, 15, 61, 145));
            geciciRect.set(w - dp(8), thumbY, w - dp(4), thumbY + thumbH);
            canvas.drawRoundRect(geciciRect, dp(3), dp(3), bgPaint);
        }

        // 4) Kullanıcının serbest S-Pen çizimleri
        for (KullaniciCizgi kc : kullaniciCizgileri) {
            userStrokePaint.setColor(kc.renk);
            userStrokePaint.setStrokeWidth(kc.kalinlik);
            canvas.drawPath(kc.path, userStrokePaint);
        }

        // 5) Canlı S-Pen kalem ucu
        if (kalemAktif && aktifKalemX > 0 && aktifKalemY > 0) {
            cizSPenKalemi(canvas, aktifKalemX, aktifKalemY, koyu);
        }

        if (!animBitti) postInvalidateOnAnimation();
    }

    private float[] cizSatir(Canvas canvas, CizimSatiri s, float x, float y, float maxW, float p, boolean koyu) {
        int vurguRenk = renkAl(s.renk, koyu);

        if (s.baslikMi) {
            float r = dp(11);
            float cx = x + r;
            float cy = y + dp(13);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(vurguRenk);
            canvas.drawCircle(cx, cy, r, bgPaint);

            badgePaint.setColor(koyu ? Color.rgb(4, 16, 30) : Color.WHITE);
            canvas.drawText(String.valueOf(s.adimIndex + 1), cx, cy + dp(4.5f), badgePaint);

            adimBaslikPaint.setColor(vurguRenk);
            float tx = x + dp(28);
            float metinW = adimBaslikPaint.measureText(s.hamMetin);
            float clipX = tx + metinW * p;
            canvas.save();
            canvas.clipRect(tx - dp(2), y - dp(4), clipX + dp(4), y + s.yukseklik + dp(6));
            canvas.drawText(s.hamMetin, tx, y + dp(18), adimBaslikPaint);
            canvas.restore();
            return new float[]{clipX, y + dp(14)};
        }

        if (s.aciklamaMi) {
            aciklamaPaint.setColor(koyu ? Color.rgb(195, 226, 245) : Color.rgb(51, 65, 85));
            float tx = s.adimIndex < 0 ? x : x + dp(14);
            List<String> wrapped = metinSar(s.hamMetin, aciklamaPaint, maxW - (s.adimIndex < 0 ? 0 : dp(14)));
            int topSatir = wrapped.size();
            float curY = y + dp(16);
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
                canvas.clipRect(tx - dp(2), curY - dp(18), cx + dp(4), curY + dp(8));
                canvas.drawText(line, tx, curY, aciklamaPaint);
                canvas.restore();
                sonX = cx;
                sonY = curY - dp(3);
                curY += dp(20);
            }
            return new float[]{sonX, sonY};
        }

        if (s.sonucMu) {
            geciciRect.set(x, y, x + maxW, y + s.yukseklik);
            bgPaint.setStyle(Paint.Style.FILL);
            bgPaint.setColor(koyu ? Color.argb(80, 16, 185, 129) : Color.argb(52, 22, 163, 74));
            canvas.drawRoundRect(geciciRect, dp(12), dp(12), bgPaint);

            borderPaint.setColor(koyu ? Color.rgb(52, 211, 153) : Color.rgb(21, 128, 61));
            borderPaint.setStrokeWidth(dp(2f));
            canvas.drawRoundRect(geciciRect, dp(12), dp(12), borderPaint);

            int metinRenk = koyu ? Color.rgb(167, 243, 208) : Color.rgb(20, 83, 45);
            return cizFormulSatirlari(canvas, s.formulSatirlar, x + dp(12), y + dp(10), metinRenk, p);
        }

        // Formül kutusu (hafif vurgulu temiz şerit — çok daha okunaklı!)
        geciciRect.set(x + dp(6), y, x + maxW, y + s.yukseklik);
        bgPaint.setStyle(Paint.Style.FILL);
        bgPaint.setColor(koyu ? Color.argb(95, 15, 38, 66) : Color.argb(95, 224, 242, 254));
        canvas.drawRoundRect(geciciRect, dp(10), dp(10), bgPaint);

        int murekkepRenk = koyu ? Color.rgb(240, 251, 255) : Color.rgb(10, 48, 122);
        return cizFormulSatirlari(canvas, s.formulSatirlar, x + dp(14), y + dp(4), murekkepRenk, p);
    }

    private float[] cizFormulSatirlari(Canvas canvas, List<FormulSatir> list, float x, float y, int renk, float p) {
        if (list == null || list.isEmpty()) return null;
        int n = list.size();
        float curY = y;
        float sonX = x, sonY = y + dp(16);

        formulPaint.setColor(renk);
        kucukFormulPaint.setColor(renk);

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
                    canvas.drawText(tk.a, tx, textBase - formulPaint.getTextSize() * 0.40f, kucukFormulPaint);
                } else if (tk.tip == Token.SUB) {
                    canvas.drawText(tk.a, tx, textBase + formulPaint.getTextSize() * 0.22f, kucukFormulPaint);
                } else if (tk.tip == Token.FRAC) {
                    float payW = kucukFormulPaint.measureText(tk.a);
                    float paydaW = kucukFormulPaint.measureText(tk.b);
                    float barW = Math.max(payW, paydaW) + dp(10);
                    float barY = midY;
                    canvas.drawText(tk.a, tx + (barW - payW) * 0.5f, barY - dp(5), kucukFormulPaint);

                    penPaint.setStyle(Paint.Style.STROKE);
                    penPaint.setColor(renk);
                    penPaint.setStrokeWidth(dp(1.8f));
                    penPaint.setStrokeCap(Paint.Cap.ROUND);
                    canvas.drawLine(tx + dp(2), barY, tx + barW - dp(2), barY, penPaint);

                    Paint.FontMetrics kfm = kucukFormulPaint.getFontMetrics();
                    canvas.drawText(tk.b, tx + (barW - paydaW) * 0.5f, barY + dp(4) - kfm.ascent, kucukFormulPaint);
                } else if (tk.tip == Token.SQRT) {
                    float padSol = dp(13);
                    float topY = midY - formulPaint.getTextSize() * 0.62f;
                    float botY = midY + formulPaint.getTextSize() * 0.34f;
                    Path pSqrt = new Path();
                    pSqrt.moveTo(tx + dp(1), midY + dp(1));
                    pSqrt.lineTo(tx + dp(5), botY);
                    pSqrt.lineTo(tx + padSol - dp(1.5f), topY);
                    pSqrt.lineTo(tx + tk.w - dp(2), topY);

                    penPaint.setStyle(Paint.Style.STROKE);
                    penPaint.setColor(renk);
                    penPaint.setStrokeWidth(dp(1.8f));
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
            curY += fs.h + dp(10);
        }
        return new float[]{sonX, sonY};
    }

    private void cizSPenKalemi(Canvas canvas, float tipX, float tipY, boolean koyu) {
        bgPaint.setStyle(Paint.Style.FILL);
        bgPaint.setColor(koyu ? Color.argb(140, 56, 232, 255) : Color.argb(115, 37, 99, 235));
        canvas.drawCircle(tipX, tipY, dp(6.5f), bgPaint);
        bgPaint.setColor(koyu ? Color.rgb(186, 245, 255) : Color.rgb(29, 78, 216));
        canvas.drawCircle(tipX, tipY, dp(2.4f), bgPaint);

        canvas.save();
        canvas.translate(tipX, tipY);
        canvas.rotate(-36f);

        Path uc = new Path();
        uc.moveTo(0, 0);
        uc.lineTo(dp(3.2f), -dp(11));
        uc.lineTo(-dp(3.2f), -dp(11));
        uc.close();
        bgPaint.setColor(Color.rgb(203, 213, 225));
        canvas.drawPath(uc, bgPaint);

        bgPaint.setColor(Color.rgb(30, 41, 59));
        geciciRect.set(-dp(3.8f), -dp(60), dp(3.8f), -dp(11));
        canvas.drawRoundRect(geciciRect, dp(3), dp(3), bgPaint);

        bgPaint.setColor(Color.rgb(56, 232, 255));
        canvas.drawRect(-dp(3.8f), -dp(24), dp(3.8f), -dp(21.5f), bgPaint);
        canvas.restore();
    }

    private int renkAl(String renk, boolean koyu) {
        if ("green".equals(renk)) return koyu ? Color.rgb(52, 211, 153) : Color.rgb(21, 128, 61);
        if ("amber".equals(renk)) return koyu ? Color.rgb(251, 191, 36) : Color.rgb(180, 83, 9);
        if ("magenta".equals(renk)) return koyu ? Color.rgb(232, 121, 249) : Color.rgb(162, 28, 175);
        return koyu ? Color.rgb(56, 232, 255) : Color.rgb(3, 105, 161);
    }

    // ==================== Ham LaTeX Temizleyici & Formül Ayrıştırıcı ====================

    public static String temizleSemboller(String s) {
        if (s == null) return "";
        String r = s.replace("$", "");
        Matcher m = PAT_TEXT_CMD.matcher(r);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            m.appendReplacement(sb, " " + Matcher.quoteReplacement(m.group(1)) + " ");
        }
        m.appendTail(sb);
        r = sb.toString();

        r = r.replace("\\qquad", "  ").replace("\\quad", "  ")
                .replace("\\implies", " ⇒ ").replace("\\Rightarrow", " ⇒ ")
                .replace("\\iff", " ⇔ ").replace("\\Leftrightarrow", " ⇔ ")
                .replace("\\rightarrow", " → ").replace("\\to", " → ")
                .replace("\\dots", "…").replace("\\ldots", "…").replace("\\cdots", "…")
                .replace("\\cdot", "·").replace("\\times", "×").replace("\\div", "÷")
                .replace("\\pm", "±").replace("\\neq", "≠")
                .replace("\\leq", "≤").replace("\\le", "≤")
                .replace("\\geq", "≥").replace("\\ge", "≥")
                .replace("\\Delta", "Δ").replace("\\pi", "π").replace("\\infty", "∞")
                .replace("\\alpha", "α").replace("\\beta", "β").replace("\\theta", "θ")
                .replace("\\left", "").replace("\\right", "")
                .replace("\\,", " ").replace("\\;", " ").replace("\\!", "")
                .replace("\\\\", "\n");

        r = PAT_STRAY_CMD.matcher(r).replaceAll(" ");
        return r.replaceAll("[ \\t]{2,}", " ").trim();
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
        String[] rawLines = ham.split("\n");
        float baseH = Math.max(dp(28), formulPaint.getTextSize() * 1.42f);

        for (String line : rawLines) {
            String temiz = line.trim();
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
            tk.h = Math.max(dp(46), kucukFormulPaint.getTextSize() * 2.8f);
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

    // ==================== Kaydırma & S-Pen Serbest Çizim ====================

    @Override
    public boolean onTouchEvent(MotionEvent ev) {
        float x = ev.getX();
        float y = ev.getY();
        boolean stylusMi = ev.getToolType(0) == MotionEvent.TOOL_TYPE_STYLUS;

        if (kullaniciCizimModu || stylusMi) {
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
                dokunY = y;
                ilkScrollY = scrollY;
                kaydiriliyor = true;
                return true;
            case MotionEvent.ACTION_MOVE:
                if (kaydiriliyor && maxScrollY > 0f) {
                    scrollY = Math.max(0f, Math.min(maxScrollY, ilkScrollY - (y - dokunY)));
                    invalidate();
                }
                return true;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                kaydiriliyor = false;
                return true;
            default:
                return false;
        }
    }
}
