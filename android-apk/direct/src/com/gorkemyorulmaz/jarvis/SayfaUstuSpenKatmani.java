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

import java.util.ArrayList;
import java.util.List;

/**
 * Samsung Notes / PDF üzerinde KUTUSUZ, TAHTASIZ, %100 ŞEFFAF ve TAMAMEN DOKUNULMAZ (FLAG_NOT_TOUCHABLE)
 * S-Pen mürekkep katmanı:
 * - Asla kaydırma yapmaz (hiçbir dokunuş enjekte etmez!).
 * - Doğru şıkkın tam merkezini kırmızı S-Pen mürekkebiyle daire içine alır.
 * - Sorunun boş kenarına (yazimAlani) gerçek S-Pen ucuyla adım adım mavi/kırmızı çözüm yazar.
 * - Alttaki Samsung Notes %100 kullanılabilir kalır (kendi S-Pen'inle yazmaya devam edebilirsin!).
 */
public class SayfaUstuSpenKatmani extends View {
    private static class Satir {
        String metin;
        int renk;
        boolean baslikMi;
        boolean sonucMu;
        float baslaMs;
        float sureMs;
    }

    private CozumTahtaGorunumu.CozumVeri veri;
    private final List<Satir> satirlar = new ArrayList<>();
    private long baslangicMs = 0L;
    private float toplamSureMs = 1200f;
    private boolean bitti = false;

    private final Paint penPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint haloPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint tagTxtPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ucPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();

    public SayfaUstuSpenKatmani(Context ctx) {
        super(ctx);
        penPaint.setStyle(Paint.Style.STROKE);
        penPaint.setStrokeCap(Paint.Cap.ROUND);
        penPaint.setStrokeJoin(Paint.Join.ROUND);

        haloPaint.setStyle(Paint.Style.STROKE);
        haloPaint.setStrokeCap(Paint.Cap.ROUND);
        haloPaint.setStrokeJoin(Paint.Join.ROUND);
        haloPaint.setColor(Color.argb(215, 255, 255, 255));
        haloPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));

        textPaint.setStyle(Paint.Style.FILL);
        textPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));

        bgPaint.setStyle(Paint.Style.FILL);

        tagTxtPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
        tagTxtPaint.setTextSize(sp(13f));
        tagTxtPaint.setColor(Color.WHITE);

        ucPaint.setStyle(Paint.Style.FILL);
    }

    private float dp(float v) {
        return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private float sp(float v) {
        return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, getResources().getDisplayMetrics());
    }

    public void veriAyarla(CozumTahtaGorunumu.CozumVeri v) {
        this.veri = v;
        satirlar.clear();
        if (v == null) {
            invalidate();
            return;
        }
        float zaman = 350f;
        for (int i = 0; i < Math.min(5, v.adimlar.size()); i++) {
            CozumTahtaGorunumu.Adim a = v.adimlar.get(i);
            String f = temizleGosterim(a.formul);
            String ac = temizleGosterim(a.aciklama);
            if (!f.isEmpty()) {
                for (String parca : f.split("\n")) {
                    String p = parca.trim();
                    if (p.isEmpty()) continue;
                    Satir s = new Satir();
                    s.metin = (i + 1) + ") " + p;
                    s.renk = (i % 2 == 0) ? Color.rgb(12, 64, 168) : Color.rgb(180, 35, 24);
                    s.baslaMs = zaman;
                    s.sureMs = Math.max(380f, Math.min(950f, p.length() * 28f));
                    satirlar.add(s);
                    zaman += s.sureMs + 110f;
                }
            }
            if (!ac.isEmpty() && ac.length() <= 60) {
                Satir s = new Satir();
                s.metin = "  • " + ac;
                s.renk = Color.rgb(30, 88, 128);
                s.baslikMi = true;
                s.baslaMs = zaman;
                s.sureMs = Math.max(320f, Math.min(750f, ac.length() * 18f));
                satirlar.add(s);
                zaman += s.sureMs + 80f;
            }
        }
        if (v.sonuc != null && !v.sonuc.trim().isEmpty()) {
            Satir s = new Satir();
            s.metin = "⇒ " + temizleGosterim(v.sonuc);
            s.renk = Color.rgb(210, 28, 28);
            s.sonucMu = true;
            s.baslaMs = zaman;
            s.sureMs = 520f;
            satirlar.add(s);
            zaman += 620f;
        }
        toplamSureMs = Math.max(1000f, zaman);
        tekrarCiz();
    }

    private static String temizleGosterim(String ham) {
        if (ham == null) return "";
        return ham
                .replace("\\frac{", "(")
                .replace("}{", ") / (")
                .replace("\\sqrt{", "√(")
                .replace("}", ")")
                .replace("^2", "²")
                .replace("^3", "³")
                .trim();
    }

    public void tekrarCiz() {
        baslangicMs = SystemClock.uptimeMillis();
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
        if (veri == null) return;
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        float gecen = bitti ? (toplamSureMs + 500f) : (float) (SystemClock.uptimeMillis() - baslangicMs);
        if (gecen >= toplamSureMs) bitti = true;

        // 1) DOĞRU ŞIKKI KIRMIZI S-PEN MÜREKKEBİYLE TAM MERKEZİNDEN DAİRE İÇİNE AL
        if (veri.isaretVar) {
            float pDaire = bitti ? 1f : Math.max(0f, Math.min(1f, (gecen - 120f) / 440f));
            if (pDaire > 0f) {
                float cx = veri.isaretX * w;
                float cy = veri.isaretY * h;
                float rx = dp(32);
                float ry = dp(22);

                Path loop = new Path();
                int steps = 44;
                int n = Math.max(2, (int) (steps * pDaire));
                for (int i = 0; i <= n; i++) {
                    float t = (float) i / steps;
                    double ang = -Math.PI * 0.8 + t * Math.PI * 2.18;
                    float rMod = 1f + 0.045f * (float) Math.sin(ang * 2.2) - 0.03f * t;
                    float px = cx + (float) Math.cos(ang) * rx * rMod;
                    float py = cy + (float) Math.sin(ang) * ry * rMod;
                    if (i == 0) loop.moveTo(px, py);
                    else loop.lineTo(px, py);
                }

                penPaint.setColor(Color.argb(120, 255, 255, 255));
                penPaint.setStrokeWidth(dp(7.5f));
                canvas.drawPath(loop, penPaint);

                penPaint.setColor(Color.rgb(220, 38, 38));
                penPaint.setStrokeWidth(dp(3.4f));
                canvas.drawPath(loop, penPaint);

                if (pDaire >= 0.85f) {
                    String tag = "✓ " + (veri.isaretEtiket != null && !veri.isaretEtiket.isEmpty() ? veri.isaretEtiket : "Doğru");
                    float tw = tagTxtPaint.measureText(tag) + dp(14);
                    float tx = Math.min(w - tw - dp(8), cx + rx + dp(6));
                    float ty = Math.max(dp(54), cy - dp(12));
                    bgPaint.setColor(Color.rgb(220, 38, 38));
                    rect.set(tx, ty, tx + tw, ty + dp(24));
                    canvas.drawRoundRect(rect, dp(10), dp(10), bgPaint);
                    canvas.drawText(tag, tx + dp(7), ty + dp(16.5f), tagTxtPaint);
                }
            }
        }

        // 2) BOŞ ALANA (yazimAlani) KUTUSUZ, TAHTASIZ DOĞRUDAN S-PEN MÜREKKEBİYLE ÇÖZÜM ADIMLARINI YAZ
        if (!satirlar.isEmpty()) {
            float kutuX = Math.max(dp(18), veri.alanX * w);
            float kutuY = Math.max(dp(106), veri.alanY * h);
            float kutuW = Math.max(dp(220), Math.min(w - kutuX - dp(16), veri.alanW * w));
            float kutuAlt = Math.min(h - dp(28), kutuY + Math.max(dp(180), veri.alanH * h));

            float curY = kutuY;
            float kalemX = -1f, kalemY = -1f;

            for (Satir s : satirlar) {
                float p = bitti ? 1f : Math.max(0f, Math.min(1f, (gecen - s.baslaMs) / Math.max(1f, s.sureMs)));
                if (p <= 0f) continue;

                float fontSz = s.sonucMu ? sp(17.5f) : (s.baslikMi ? sp(13f) : sp(16f));
                textPaint.setTextSize(fontSz);
                textPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, s.baslikMi ? Typeface.ITALIC : Typeface.BOLD));
                haloPaint.setTextSize(fontSz);
                haloPaint.setTypeface(textPaint.getTypeface());
                haloPaint.setStrokeWidth(dp(4.2f));

                List<String> parcalar = satirKir(s.metin, textPaint, kutuW);
                int toplamKarakter = 0;
                for (String pr : parcalar) toplamKarakter += pr.length();
                int gorunen = Math.max(1, Math.round(toplamKarakter * p));
                int kalan = gorunen;

                for (String pr : parcalar) {
                    if (curY + fontSz > kutuAlt) break;
                    if (kalan <= 0) break;
                    String kesik = kalan >= pr.length() ? pr : pr.substring(0, kalan);
                    kalan -= pr.length();

                    float baseY = curY + fontSz;
                    // İnce beyaz kâğıt halesi (arkadaki ızgara çizgileri üzerinde bile cam gibi okunur, kutu YOK!)
                    canvas.drawText(kesik, kutuX, baseY, haloPaint);
                    textPaint.setColor(s.renk);
                    canvas.drawText(kesik, kutuX, baseY, textPaint);

                    if (s.sonucMu && p >= 0.9f) {
                        float altW = textPaint.measureText(kesik);
                        penPaint.setColor(Color.rgb(220, 38, 38));
                        penPaint.setStrokeWidth(dp(2.4f));
                        canvas.drawLine(kutuX, baseY + dp(4), kutuX + altW, baseY + dp(3), penPaint);
                    }

                    if (!bitti && p > 0f && p < 1f && kalan <= 0) {
                        kalemX = kutuX + textPaint.measureText(kesik) + dp(2);
                        kalemY = baseY - dp(4);
                    }
                    curY += fontSz * 1.38f;
                }
                curY += s.baslikMi ? dp(4) : dp(6);
            }

            // Canlı hareket eden S-Pen ucu göstergesi
            if (!bitti && kalemX > 0f && kalemY > 0f) {
                ucPaint.setColor(Color.argb(120, 56, 232, 255));
                canvas.drawCircle(kalemX, kalemY, dp(9), ucPaint);
                ucPaint.setColor(Color.rgb(220, 38, 38));
                canvas.drawCircle(kalemX, kalemY, dp(3.5f), ucPaint);
            }
        }

        if (!bitti) postInvalidateOnAnimation();
    }

    private static List<String> satirKir(String metin, Paint p, float maxW) {
        List<String> out = new ArrayList<>();
        if (metin == null || metin.isEmpty()) return out;
        if (p.measureText(metin) <= maxW) {
            out.add(metin);
            return out;
        }
        String[] kelimeler = metin.split(" ");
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
}
