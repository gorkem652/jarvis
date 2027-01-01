package com.gorkemyorulmaz.jarvis;

import android.app.assist.AssistStructure;
import android.graphics.Bitmap;
import android.util.Base64;

import java.io.ByteArrayOutputStream;

/**
 * Ekran görüntüsü ve aktif uygulama metnini bellekte tutan yardımcı yönetici (Jarvis Mark VI).
 * Hem Varsayılan Dijital Asistan (Ana Ekran tuşu) hem de Yüzen Küre / Lens / Oyun Ajanı buraya yazar.
 */
public final class EkranYakalaYoneticisi {
    private static volatile String sonGoruntuDataUrl = null;
    private static volatile Bitmap sonBitmap = null;
    private static volatile String sonEkranMetni = "";
    private static volatile long sonZamanMs = 0L;

    private EkranYakalaYoneticisi() {}

    public static synchronized void kaydetGoruntu(Bitmap bmp) {
        if (bmp == null || bmp.isRecycled()) return;
        String url = bitmapToDataUrl(bmp);
        if (url != null) {
            sonGoruntuDataUrl = url;
            sonZamanMs = System.currentTimeMillis();
            try {
                int w = bmp.getWidth();
                int h = bmp.getHeight();
                int maxDim = 1600;
                Bitmap kopya;
                if (w > maxDim || h > maxDim) {
                    float oran = Math.min((float) maxDim / w, (float) maxDim / h);
                    kopya = Bitmap.createScaledBitmap(bmp, Math.max(1, Math.round(w * oran)), Math.max(1, Math.round(h * oran)), true);
                } else {
                    kopya = bmp.copy(Bitmap.Config.ARGB_8888, false);
                }
                Bitmap eski = sonBitmap;
                sonBitmap = kopya;
                if (eski != null && eski != kopya && !eski.isRecycled()) eski.recycle();
            } catch (Exception ignored) {}
        }
    }

    public static void kaydetMetin(String metin) {
        if (metin != null && !metin.trim().isEmpty()) {
            sonEkranMetni = metin.trim();
            if (sonZamanMs == 0L) sonZamanMs = System.currentTimeMillis();
        }
    }

    public static String tazeGoruntuAl(long maxYasMs) {
        if (sonGoruntuDataUrl == null) return null;
        if (System.currentTimeMillis() - sonZamanMs > maxYasMs) return null;
        return sonGoruntuDataUrl;
    }

    public static synchronized Bitmap tazeBitmapAl(long maxYasMs) {
        if (sonBitmap == null || sonBitmap.isRecycled()) return null;
        if (System.currentTimeMillis() - sonZamanMs > maxYasMs) return null;
        try {
            return sonBitmap.copy(Bitmap.Config.ARGB_8888, false);
        } catch (Exception ignored) {
            return null;
        }
    }

    /** Jarvis Lens: Daire içine alınan normalize bölgeyi kırpıp JPEG data URL döndürür. */
    public static String kirpVeDataUrlAl(Bitmap src, float normL, float normT, float normR, float normB) {
        return kirpVeDataUrlIc(src, normL, normT, normR, normB, false);
    }

    /** Jarvis Lens (Çözüm modu): Kırpılan bölgeye 0-1000 hassas X/Y cetveli basarak Gemini'ye gönderir. */
    public static String kirpVeIzgaraliDataUrlAl(Bitmap src, float normL, float normT, float normR, float normB) {
        return kirpVeDataUrlIc(src, normL, normT, normR, normB, true);
    }

    private static String kirpVeDataUrlIc(Bitmap src, float normL, float normT, float normR, float normB, boolean izgara) {
        if (src == null || src.isRecycled()) return null;
        try {
            int w = src.getWidth();
            int h = src.getHeight();
            float pad = 0.025f;
            int l = Math.max(0, Math.min(w - 10, Math.round((Math.min(normL, normR) - pad) * w)));
            int t = Math.max(0, Math.min(h - 10, Math.round((Math.min(normT, normB) - pad) * h)));
            int r = Math.max(l + 10, Math.min(w, Math.round((Math.max(normL, normR) + pad) * w)));
            int b = Math.max(t + 10, Math.min(h, Math.round((Math.max(normT, normB) + pad) * h)));
            Bitmap cropped = Bitmap.createBitmap(src, l, t, r - l, b - t);
            String res = izgara ? bitmapToIzgaraliDataUrl(cropped) : bitmapToDataUrl(cropped);
            if (cropped != src && !cropped.isRecycled()) cropped.recycle();
            return res;
        } catch (Exception ignored) {
            return izgara ? bitmapToIzgaraliDataUrl(src) : bitmapToDataUrl(src);
        }
    }

    /** Son yakalanan ekranı (yalnızca Gemini'ye gönderilen kopyada) 0-1000 hassas X/Y cetveliyle döndürür. */
    public static synchronized String tazeIzgaraliGoruntuAl(long maxYasMs) {
        if (sonBitmap == null || sonBitmap.isRecycled()) return tazeGoruntuAl(maxYasMs);
        if (System.currentTimeMillis() - sonZamanMs > maxYasMs) return null;
        return bitmapToIzgaraliDataUrl(sonBitmap);
    }

    /** ⚡ Google Asistan hızı: 768px kompakt JPEG (~35 KB) — 4× daha hızlı yükleme ve anlık görüş yanıtı. */
    public static synchronized String tazeHizliGoruntuAl(long maxYasMs) {
        if (System.currentTimeMillis() - sonZamanMs > maxYasMs) return null;
        if (sonBitmap != null && !sonBitmap.isRecycled()) {
            String hizli = bitmapToHizliDataUrl(sonBitmap, 768, 68);
            if (hizli != null) return hizli;
        }
        return tazeGoruntuAl(maxYasMs);
    }

    public static String bitmapToHizliDataUrl(Bitmap src, int maxDim, int quality) {
        try {
            int w = src.getWidth();
            int h = src.getHeight();
            if (w <= 0 || h <= 0) return null;
            Bitmap scaled = src;
            if (w > maxDim || h > maxDim) {
                float oran = Math.min((float) maxDim / w, (float) maxDim / h);
                scaled = Bitmap.createScaledBitmap(src, Math.max(1, Math.round(w * oran)), Math.max(1, Math.round(h * oran)), true);
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, baos);
            if (scaled != src) scaled.recycle();
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return null;
        }
    }

    public static String tazeMetinAl(long maxYasMs) {
        if (sonEkranMetni == null || sonEkranMetni.isEmpty()) return "";
        if (System.currentTimeMillis() - sonZamanMs > maxYasMs) return "";
        return sonEkranMetni;
    }

    public static synchronized void temizle() {
        sonGoruntuDataUrl = null;
        if (sonBitmap != null && !sonBitmap.isRecycled()) sonBitmap.recycle();
        sonBitmap = null;
        sonEkranMetni = "";
        sonZamanMs = 0L;
    }

    /**
     * Yalnızca yapay zekâya giden geçici kopyaya şeffaf 0..1000 X/Y koordinat cetveli basar.
     * Kullanıcı ekranında görünmez; Gemini A/B/C/D/E şıklarının yatay X konumunu milimetrik okur!
     */
    public static String bitmapToIzgaraliDataUrl(Bitmap src) {
        if (src == null || src.isRecycled()) return null;
        Bitmap kopya = null;
        try {
            int w = src.getWidth();
            int h = src.getHeight();
            if (w <= 0 || h <= 0) return null;
            int maxDim = 1280;
            int tw = w;
            int th = h;
            if (w > maxDim || h > maxDim) {
                float oran = Math.min((float) maxDim / w, (float) maxDim / h);
                tw = Math.max(1, Math.round(w * oran));
                th = Math.max(1, Math.round(h * oran));
            }
            Bitmap scaled = (tw != w || th != h) ? Bitmap.createScaledBitmap(src, tw, th, true) : src;
            kopya = scaled.copy(Bitmap.Config.ARGB_8888, true);
            if (scaled != src && !scaled.isRecycled()) scaled.recycle();

            android.graphics.Canvas c = new android.graphics.Canvas(kopya);
            android.graphics.Paint anaCizgi = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            anaCizgi.setColor(android.graphics.Color.argb(90, 235, 0, 120));
            anaCizgi.setStrokeWidth(1.2f);

            android.graphics.Paint araCizgi = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            araCizgi.setColor(android.graphics.Color.argb(42, 235, 0, 120));
            araCizgi.setStrokeWidth(0.9f);

            android.graphics.Paint bg = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            bg.setColor(android.graphics.Color.argb(185, 10, 10, 20));
            bg.setStyle(android.graphics.Paint.Style.FILL);

            android.graphics.Paint txt = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            txt.setColor(android.graphics.Color.rgb(255, 230, 80));
            txt.setTextSize(Math.max(13f, Math.min(20f, Math.min(tw, th) * 0.022f)));
            txt.setTypeface(android.graphics.Typeface.create(android.graphics.Typeface.MONOSPACE, android.graphics.Typeface.BOLD));
            txt.setTextAlign(android.graphics.Paint.Align.CENTER);

            float tH = txt.getTextSize();
            // 50'lik ince ara çizgiler (50, 150, ..., 950)
            for (int v = 50; v < 1000; v += 100) {
                float gx = (v / 1000f) * tw;
                float gy = (v / 1000f) * th;
                c.drawLine(gx, 0, gx, th, araCizgi);
                c.drawLine(0, gy, tw, gy, araCizgi);
            }
            // 100'lük ana çizgiler ve okunaklı 100..900 X/Y cetvel etiketleri
            for (int v = 100; v <= 900; v += 100) {
                float gx = (v / 1000f) * tw;
                float gy = (v / 1000f) * th;
                String lbl = String.valueOf(v);
                c.drawLine(gx, 0, gx, th, anaCizgi);
                c.drawLine(0, gy, tw, gy, anaCizgi);

                float halfW = txt.measureText(lbl) * 0.62f;
                // Üst ve alt kenarda X etiketleri
                c.drawRect(gx - halfW, 1f, gx + halfW, tH + 6f, bg);
                c.drawText(lbl, gx, tH + 2f, txt);
                c.drawRect(gx - halfW, th - tH - 7f, gx + halfW, th - 1f, bg);
                c.drawText(lbl, gx, th - 4f, txt);

                // Sol ve sağ kenarda Y etiketleri
                c.drawRect(1f, gy - tH * 0.6f, halfW * 2.1f, gy + tH * 0.6f, bg);
                c.drawText(lbl, halfW * 1.05f, gy + tH * 0.35f, txt);
                c.drawRect(tw - halfW * 2.1f, gy - tH * 0.6f, tw - 1f, gy + tH * 0.6f, bg);
                c.drawText(lbl, tw - halfW * 1.05f, gy + tH * 0.35f, txt);
            }

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            kopya.compress(Bitmap.CompressFormat.JPEG, 82, baos);
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return bitmapToDataUrl(src);
        } finally {
            if (kopya != null && !kopya.isRecycled()) kopya.recycle();
        }
    }

    /** Bitmap'i en fazla 1280px olacak şekilde küçültüp JPEG data URL'sine çevirir (~80 KB). */
    public static String bitmapToDataUrl(Bitmap src) {
        try {
            int w = src.getWidth();
            int h = src.getHeight();
            if (w <= 0 || h <= 0) return null;
            int maxDim = 1280;
            Bitmap scaled = src;
            if (w > maxDim || h > maxDim) {
                float oran = Math.min((float) maxDim / w, (float) maxDim / h);
                scaled = Bitmap.createScaledBitmap(src, Math.max(1, Math.round(w * oran)), Math.max(1, Math.round(h * oran)), true);
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 78, baos);
            if (scaled != src) scaled.recycle();
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return null;
        }
    }

    /** Android AssistStructure içinden aktif uygulamadaki görünür yazıları toplar. */
    public static String yapiMetinCikar(AssistStructure structure) {
        if (structure == null) return "";
        StringBuilder sb = new StringBuilder();
        try {
            int n = structure.getWindowNodeCount();
            for (int i = 0; i < n && sb.length() < 2200; i++) {
                AssistStructure.WindowNode wn = structure.getWindowNodeAt(i);
                if (wn == null) continue;
                CharSequence title = wn.getTitle();
                if (title != null && title.length() > 0) {
                    sb.append("[Pencere: ").append(title).append("]\n");
                }
                dugumGez(wn.getRootViewNode(), sb, 0);
            }
        } catch (Exception ignored) {}
        String res = sb.toString().trim();
        return res.length() > 2200 ? res.substring(0, 2200) : res;
    }

    private static void dugumGez(AssistStructure.ViewNode node, StringBuilder sb, int depth) {
        if (node == null || depth > 24 || sb.length() >= 2200) return;
        if (node.getVisibility() != android.view.View.VISIBLE) return;
        CharSequence t = node.getText();
        if (t != null) {
            String s = t.toString().trim();
            if (!s.isEmpty() && s.length() <= 600) {
                sb.append(s).append('\n');
            }
        }
        int c = node.getChildCount();
        for (int i = 0; i < c && sb.length() < 2200; i++) {
            dugumGez(node.getChildAt(i), sb, depth + 1);
        }
    }
}
