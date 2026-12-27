package com.gorkemyorulmaz.jarvis;

import android.graphics.Path;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Samsung Notes üzerine doğrudan AccessibilityService ile gerçek mürekkep çizimi
 * (şık dairesi + okunaklı tek vuruşlu el yazısı matematik adımları) üreten vektör motoru.
 */
public final class ElYazisiVektor {
    private static final Map<Character, float[][]> GLIF = new HashMap<>();

    static {
        // Rakamlar (0-9) - normalize [0..1] x [0..1]
        GLIF.put('0', new float[][]{{0.5f,0f, 0.15f,0.15f, 0.1f,0.5f, 0.15f,0.85f, 0.5f,1f, 0.85f,0.85f, 0.9f,0.5f, 0.85f,0.15f, 0.5f,0f}});
        GLIF.put('1', new float[][]{{0.3f,0.22f, 0.55f,0f, 0.55f,1f}});
        GLIF.put('2', new float[][]{{0.12f,0.25f, 0.35f,0.02f, 0.72f,0.02f, 0.88f,0.22f, 0.75f,0.48f, 0.12f,1f, 0.9f,1f}});
        GLIF.put('3', new float[][]{{0.15f,0.15f, 0.5f,0f, 0.82f,0.15f, 0.8f,0.38f, 0.45f,0.48f, 0.85f,0.62f, 0.82f,0.88f, 0.48f,1f, 0.15f,0.88f}});
        GLIF.put('4', new float[][]{{0.72f,1f, 0.72f,0f, 0.1f,0.66f, 0.92f,0.66f}});
        GLIF.put('5', new float[][]{{0.85f,0f, 0.18f,0f, 0.15f,0.45f, 0.65f,0.42f, 0.88f,0.62f, 0.82f,0.88f, 0.45f,1f, 0.15f,0.88f}});
        GLIF.put('6', new float[][]{{0.78f,0.08f, 0.42f,0f, 0.15f,0.3f, 0.12f,0.75f, 0.35f,1f, 0.75f,0.95f, 0.88f,0.7f, 0.72f,0.48f, 0.2f,0.52f}});
        GLIF.put('7', new float[][]{{0.12f,0f, 0.88f,0f, 0.36f,1f}});
        GLIF.put('8', new float[][]{{0.5f,0.48f, 0.2f,0.32f, 0.22f,0.1f, 0.5f,0f, 0.78f,0.1f, 0.8f,0.32f, 0.5f,0.48f, 0.15f,0.68f, 0.2f,0.92f, 0.5f,1f, 0.8f,0.92f, 0.85f,0.68f, 0.5f,0.48f}});
        GLIF.put('9', new float[][]{{0.82f,0.42f, 0.5f,0.52f, 0.18f,0.38f, 0.18f,0.12f, 0.5f,0f, 0.82f,0.14f, 0.84f,0.55f, 0.72f,0.9f, 0.35f,1f}});

        // Büyük Harfler (A-Z)
        GLIF.put('A', new float[][]{{0.1f,1f, 0.5f,0f, 0.9f,1f}, {0.25f,0.65f, 0.75f,0.65f}});
        GLIF.put('B', new float[][]{{0.15f,0f, 0.15f,1f}, {0.15f,0f, 0.72f,0.05f, 0.82f,0.25f, 0.68f,0.47f, 0.15f,0.48f, 0.76f,0.54f, 0.86f,0.78f, 0.7f,0.98f, 0.15f,1f}});
        GLIF.put('C', new float[][]{{0.85f,0.16f, 0.55f,0f, 0.2f,0.18f, 0.12f,0.5f, 0.22f,0.85f, 0.55f,1f, 0.86f,0.85f}});
        GLIF.put('D', new float[][]{{0.15f,0f, 0.15f,1f}, {0.15f,0f, 0.65f,0.08f, 0.88f,0.35f, 0.88f,0.68f, 0.65f,0.94f, 0.15f,1f}});
        GLIF.put('E', new float[][]{{0.82f,0f, 0.15f,0f, 0.15f,1f, 0.84f,1f}, {0.15f,0.5f, 0.68f,0.5f}});
        GLIF.put('F', new float[][]{{0.82f,0f, 0.15f,0f, 0.15f,1f}, {0.15f,0.5f, 0.68f,0.5f}});
        GLIF.put('G', new float[][]{{0.84f,0.16f, 0.52f,0f, 0.18f,0.2f, 0.12f,0.55f, 0.24f,0.88f, 0.56f,1f, 0.84f,0.82f, 0.84f,0.52f, 0.52f,0.52f}});
        GLIF.put('H', new float[][]{{0.15f,0f, 0.15f,1f}, {0.85f,0f, 0.85f,1f}, {0.15f,0.5f, 0.85f,0.5f}});
        GLIF.put('I', new float[][]{{0.5f,0f, 0.5f,1f}});
        GLIF.put('J', new float[][]{{0.75f,0f, 0.75f,0.76f, 0.55f,1f, 0.25f,0.94f, 0.15f,0.78f}});
        GLIF.put('K', new float[][]{{0.15f,0f, 0.15f,1f}, {0.82f,0f, 0.18f,0.52f, 0.86f,1f}});
        GLIF.put('L', new float[][]{{0.18f,0f, 0.18f,1f, 0.85f,1f}});
        GLIF.put('M', new float[][]{{0.1f,1f, 0.1f,0f, 0.5f,0.58f, 0.9f,0f, 0.9f,1f}});
        GLIF.put('N', new float[][]{{0.15f,1f, 0.15f,0f, 0.85f,1f, 0.85f,0f}});
        GLIF.put('O', new float[][]{{0.5f,0f, 0.16f,0.18f, 0.12f,0.5f, 0.18f,0.84f, 0.5f,1f, 0.84f,0.84f, 0.88f,0.5f, 0.82f,0.18f, 0.5f,0f}});
        GLIF.put('P', new float[][]{{0.15f,1f, 0.15f,0f, 0.7f,0.03f, 0.85f,0.24f, 0.72f,0.5f, 0.15f,0.52f}});
        GLIF.put('Q', new float[][]{{0.5f,0f, 0.16f,0.18f, 0.12f,0.5f, 0.18f,0.84f, 0.5f,1f, 0.84f,0.84f, 0.88f,0.5f, 0.82f,0.18f, 0.5f,0f}, {0.6f,0.72f, 0.92f,1f}});
        GLIF.put('R', new float[][]{{0.15f,1f, 0.15f,0f, 0.7f,0.03f, 0.84f,0.24f, 0.7f,0.5f, 0.15f,0.52f}, {0.48f,0.52f, 0.86f,1f}});
        GLIF.put('S', new float[][]{{0.82f,0.14f, 0.52f,0f, 0.2f,0.14f, 0.2f,0.38f, 0.52f,0.5f, 0.84f,0.64f, 0.82f,0.88f, 0.5f,1f, 0.16f,0.86f}});
        GLIF.put('T', new float[][]{{0.1f,0f, 0.9f,0f}, {0.5f,0f, 0.5f,1f}});
        GLIF.put('U', new float[][]{{0.15f,0f, 0.15f,0.75f, 0.35f,0.98f, 0.68f,0.98f, 0.85f,0.75f, 0.85f,0f}});
        GLIF.put('V', new float[][]{{0.12f,0f, 0.5f,1f, 0.88f,0f}});
        GLIF.put('W', new float[][]{{0.08f,0f, 0.28f,1f, 0.5f,0.45f, 0.72f,1f, 0.92f,0f}});
        GLIF.put('X', new float[][]{{0.15f,0.1f, 0.85f,0.95f}, {0.85f,0.1f, 0.15f,0.95f}});
        GLIF.put('Y', new float[][]{{0.15f,0f, 0.5f,0.5f, 0.85f,0f}, {0.5f,0.5f, 0.5f,1f}});
        GLIF.put('Z', new float[][]{{0.15f,0f, 0.85f,0f, 0.15f,1f, 0.85f,1f}});

        // Matematik & Noktalama Sembolleri
        GLIF.put('+', new float[][]{{0.5f,0.18f, 0.5f,0.82f}, {0.15f,0.5f, 0.85f,0.5f}});
        GLIF.put('-', new float[][]{{0.15f,0.5f, 0.85f,0.5f}});
        GLIF.put('=', new float[][]{{0.14f,0.36f, 0.86f,0.36f}, {0.14f,0.66f, 0.86f,0.66f}});
        GLIF.put('/', new float[][]{{0.82f,0.05f, 0.18f,0.95f}});
        GLIF.put('*', new float[][]{{0.25f,0.28f, 0.75f,0.72f}, {0.75f,0.28f, 0.25f,0.72f}});
        GLIF.put('(', new float[][]{{0.68f,0f, 0.36f,0.25f, 0.3f,0.5f, 0.36f,0.75f, 0.68f,1f}});
        GLIF.put(')', new float[][]{{0.32f,0f, 0.64f,0.25f, 0.7f,0.5f, 0.64f,0.75f, 0.32f,1f}});
        GLIF.put('.', new float[][]{{0.44f,0.92f, 0.56f,0.92f}});
        GLIF.put(',', new float[][]{{0.52f,0.82f, 0.42f,1.02f}});
        GLIF.put(':', new float[][]{{0.46f,0.32f, 0.54f,0.32f}, {0.46f,0.74f, 0.54f,0.74f}});
        GLIF.put('>', new float[][]{{0.2f,0.2f, 0.82f,0.5f, 0.2f,0.8f}});
        GLIF.put('<', new float[][]{{0.8f,0.2f, 0.18f,0.5f, 0.8f,0.8f}});
        GLIF.put('^', new float[][]{{0.22f,0.42f, 0.5f,0.06f, 0.78f,0.42f}});
        GLIF.put('?', new float[][]{{0.2f,0.22f, 0.5f,0f, 0.8f,0.18f, 0.74f,0.42f, 0.5f,0.58f, 0.5f,0.74f}, {0.48f,0.92f, 0.52f,0.92f}});
    }

    private ElYazisiVektor() {}

    /** Doğru şıkkın etrafına doğal el çizimi kırmızı/mürekkep dairesi üretir. */
    public static Path daireYolu(float cx, float cy, float rx, float ry) {
        Path p = new Path();
        int adim = 36;
        for (int i = 0; i <= adim; i++) {
            float t = (float) i / adim;
            double ang = -Math.PI * 0.75 + t * Math.PI * 2.16;
            float rMod = 1f + 0.04f * (float) Math.sin(ang * 2.0) - 0.03f * t;
            float px = cx + (float) Math.cos(ang) * rx * rMod;
            float py = cy + (float) Math.sin(ang) * ry * rMod;
            if (i == 0) p.moveTo(px, py);
            else p.lineTo(px, py);
        }
        return p;
    }

    /** Formül veya metni tek vuruşlu okunaklı ASCII/matematik karakterlerine sadeleştirir. */
    public static String sadeMetin(String ham) {
        if (ham == null) return "";
        String s = ham
                .replace("\\frac{", "(")
                .replace("}{", ")/(")
                .replace("\\sqrt{", "V(")
                .replace("}", ")")
                .replace("⇒", "=>")
                .replace("→", "->")
                .replace("−", "-")
                .replace("–", "-")
                .replace("×", "*")
                .replace("·", "*")
                .replace("÷", "/")
                .replace("²", "^2")
                .replace("³", "^3")
                .replace("√", "V")
                .replace("ç", "C").replace("Ç", "C")
                .replace("ğ", "G").replace("Ğ", "G")
                .replace("ı", "I").replace("İ", "I")
                .replace("ö", "O").replace("Ö", "O")
                .replace("ş", "S").replace("Ş", "S")
                .replace("ü", "U").replace("Ü", "U");
        return s.toUpperCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    /** Verilen satırları (x, y, maxW, maxH) kutusunun içine sığacak şekilde gerçek kalem vuruşlarına çevirir. */
    public static List<Path> satirYollari(List<String> satirlar, float kutuX, float kutuY, float kutuW, float kutuH) {
        List<Path> yollar = new ArrayList<>();
        if (satirlar == null || satirlar.isEmpty()) return yollar;

        List<String> temiz = new ArrayList<>();
        int maxLen = 1;
        for (String raw : satirlar) {
            String s = sadeMetin(raw);
            if (s.isEmpty()) continue;
            if (s.length() > 26) s = s.substring(0, 26);
            temiz.add(s);
            if (s.length() > maxLen) maxLen = s.length();
            if (temiz.size() >= 5) break;
        }
        if (temiz.isEmpty()) return yollar;

        float satirAralik = kutuH / Math.max(2f, temiz.size() + 0.5f);
        float charH = Math.max(18f, Math.min(44f, satirAralik * 0.62f));
        float charW = Math.min(charH * 0.62f, (kutuW - 16f) / Math.max(6f, maxLen * 1.24f));
        charH = Math.max(16f, Math.min(charH, charW * 1.65f));
        float stepX = charW * 1.24f;
        float stepY = charH * 1.55f;

        float curY = kutuY + 10f;
        for (String line : temiz) {
            if (curY + charH > kutuY + kutuH) break;
            float curX = kutuX + 8f;
            for (int i = 0; i < line.length(); i++) {
                char ch = line.charAt(i);
                if (ch == ' ') {
                    curX += stepX * 0.72f;
                    continue;
                }
                if (curX + charW > kutuX + kutuW - 6f) break;
                float[][] strokes = GLIF.get(ch);
                if (strokes != null) {
                    for (float[] pts : strokes) {
                        if (pts.length < 4) continue;
                        Path p = new Path();
                        p.moveTo(curX + pts[0] * charW, curY + pts[1] * charH);
                        for (int k = 2; k + 1 < pts.length; k += 2) {
                            p.lineTo(curX + pts[k] * charW, curY + pts[k + 1] * charH);
                        }
                        yollar.add(p);
                    }
                }
                curX += stepX;
            }
            curY += stepY;
        }
        return yollar;
    }
}
