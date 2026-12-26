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
            String res = bitmapToDataUrl(cropped);
            if (cropped != src && !cropped.isRecycled()) cropped.recycle();
            return res;
        } catch (Exception ignored) {
            return bitmapToDataUrl(src);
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
