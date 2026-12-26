package com.gorkemyorulmaz.jarvis;

import android.app.assist.AssistStructure;
import android.graphics.Bitmap;
import android.util.Base64;

import java.io.ByteArrayOutputStream;

/**
 * Ekran görüntüsü ve aktif uygulama metnini bellekte tutan yardımcı yönetici.
 * Hem Varsayılan Dijital Asistan (Ana Ekran tuşu) hem de Yüzen Küre (MediaProjection) buraya yazar.
 */
public final class EkranYakalaYoneticisi {
    private static volatile String sonGoruntuDataUrl = null;
    private static volatile String sonEkranMetni = "";
    private static volatile long sonZamanMs = 0L;

    private EkranYakalaYoneticisi() {}

    public static void kaydetGoruntu(Bitmap bmp) {
        if (bmp == null || bmp.isRecycled()) return;
        String url = bitmapToDataUrl(bmp);
        if (url != null) {
            sonGoruntuDataUrl = url;
            sonZamanMs = System.currentTimeMillis();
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

    public static String tazeMetinAl(long maxYasMs) {
        if (sonEkranMetni == null || sonEkranMetni.isEmpty()) return "";
        if (System.currentTimeMillis() - sonZamanMs > maxYasMs) return "";
        return sonEkranMetni;
    }

    public static void temizle() {
        sonGoruntuDataUrl = null;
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
            scaled.compress(Bitmap.CompressFormat.JPEG, 76, baos);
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
