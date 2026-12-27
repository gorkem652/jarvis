package com.gorkemyorulmaz.jarvis;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Jarvis Mark V Erişilebilirlik Ekran Kontrol Servisi:
 * - Ekrandaki görünür öğeleri (butonlar, metin alanları, koordinatlar) anında okur.
 * - Kullanıcının komutuyla dokunma, yazma, kaydırma, geri/ana ekran ve uygulama açma işlemlerini gerçekleştirir.
 */
public class JarvisErisimServisi extends AccessibilityService {
    private static volatile JarvisErisimServisi ornek;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private volatile String sonPaket = "";
    private final Map<Integer, Rect> sonKoordinatlar = new HashMap<>();

    public static JarvisErisimServisi al() {
        return ornek;
    }

    public static boolean aktif() {
        return ornek != null;
    }

    public static String aktifPaket() {
        JarvisErisimServisi s = ornek;
        if (s == null) return "";
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (root != null && root.getPackageName() != null) {
                String p = root.getPackageName().toString();
                if (!s.getPackageName().equals(p)) {
                    s.sonPaket = p;
                    return p;
                }
            }
        } catch (Exception ignored) {}
        return s.sonPaket != null ? s.sonPaket : "";
    }

    public static boolean samsungNotesAcikMi() {
        String p = aktifPaket().toLowerCase(Locale.ROOT);
        return p.contains("samsung.android.app.notes") || p.contains("app.notes");
    }

    public int[] gercekEkranBoyutu() {
        try {
            android.view.WindowManager wm = (android.view.WindowManager) getSystemService(WINDOW_SERVICE);
            if (wm != null && Build.VERSION.SDK_INT >= 30) {
                Rect b = wm.getMaximumWindowMetrics().getBounds();
                if (b.width() > 100 && b.height() > 100) {
                    return new int[]{b.width(), b.height()};
                }
            }
        } catch (Exception ignored) {}
        DisplayMetrics dm = getResources().getDisplayMetrics();
        return new int[]{Math.max(360, dm.widthPixels), Math.max(360, dm.heightPixels)};
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        ornek = this;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event != null && event.getPackageName() != null) {
            String p = event.getPackageName().toString();
            if (!getPackageName().equals(p)) sonPaket = p;
        }
    }

    @Override
    public void onInterrupt() {}

    @Override
    public boolean onUnbind(Intent intent) {
        ornek = null;
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        ornek = null;
        super.onDestroy();
    }

    /** Ekrandaki güncel etkileşimli ve metinli öğeleri kompakt JSON olarak çıkarır. */
    public JSONObject ekranDurumuJson() {
        JSONObject sonuc = new JSONObject();
        int[] boyut = gercekEkranBoyutu();
        int w = boyut[0];
        int h = boyut[1];
        try {
            sonuc.put("ekranW", w);
            sonuc.put("ekranH", h);
            sonuc.put("paket", sonPaket);
            JSONArray ogeler = new JSONArray();
            sonKoordinatlar.clear();

            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root != null) {
                if (root.getPackageName() != null && !getPackageName().equals(root.getPackageName().toString())) {
                    sonPaket = root.getPackageName().toString();
                    sonuc.put("paket", sonPaket);
                }
                int[] sayac = new int[]{0};
                dugumTopla(root, ogeler, sayac, w, h, 0);
            }
            sonuc.put("ogeler", ogeler);
        } catch (Exception ignored) {}
        return sonuc;
    }

    private void dugumTopla(AccessibilityNodeInfo node, JSONArray out, int[] sayac, int w, int h, int derinlik) {
        if (node == null || sayac[0] >= 65 || derinlik > 18) return;
        try {
            if (!node.isVisibleToUser()) return;
            Rect r = new Rect();
            node.getBoundsInScreen(r);
            boolean ekranda = r.width() > 6 && r.height() > 6 && r.right > 0 && r.bottom > 0 && r.left < w && r.top < h;

            String text = node.getText() != null ? node.getText().toString().trim() : "";
            String desc = node.getContentDescription() != null ? node.getContentDescription().toString().trim() : "";
            boolean click = node.isClickable();
            boolean edit = node.isEditable();
            boolean scroll = node.isScrollable();

            if (ekranda && (click || edit || !text.isEmpty() || !desc.isEmpty())) {
                int idx = sayac[0]++;
                int cx = Math.max(4, Math.min(w - 4, r.centerX()));
                int cy = Math.max(4, Math.min(h - 4, r.centerY()));
                sonKoordinatlar.put(idx, new Rect(r));

                String cls = node.getClassName() != null ? node.getClassName().toString() : "";
                int dot = cls.lastIndexOf('.');
                if (dot >= 0) cls = cls.substring(dot + 1);

                JSONObject o = new JSONObject();
                o.put("i", idx);
                if (!text.isEmpty()) o.put("t", text.length() > 70 ? text.substring(0, 70) : text);
                if (!desc.isEmpty() && !desc.equals(text)) o.put("d", desc.length() > 70 ? desc.substring(0, 70) : desc);
                if (!cls.isEmpty()) o.put("c", cls);
                if (click) o.put("click", true);
                if (edit) o.put("edit", true);
                if (scroll) o.put("scroll", true);
                o.put("cx", cx);
                o.put("cy", cy);
                out.put(o);
            }

            int cocukSayisi = node.getChildCount();
            for (int i = 0; i < cocukSayisi && sayac[0] < 65; i++) {
                AccessibilityNodeInfo c = node.getChild(i);
                if (c != null) dugumTopla(c, out, sayac, w, h, derinlik + 1);
            }
        } catch (Exception ignored) {}
    }

    /** AI planlayıcının döndürdüğü tek bir ekran eylemini uygular. */
    public String eylemUygula(JSONObject eylem) {
        if (eylem == null) return "Eylem boş";
        String tip = eylem.optString("tip", "").trim().toLowerCase(Locale.ROOT);
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int w = dm.widthPixels;
        int h = dm.heightPixels;

        switch (tip) {
            case "tap": {
                int x = eylem.optInt("x", -1);
                int y = eylem.optInt("y", -1);
                int idx = eylem.optInt("index", -1);
                if (idx >= 0 && sonKoordinatlar.containsKey(idx)) {
                    Rect r = sonKoordinatlar.get(idx);
                    if (r != null) {
                        x = r.centerX();
                        y = r.centerY();
                    }
                }
                if (x < 0 || y < 0) {
                    String hedef = eylem.optString("hedef", "").trim();
                    if (!hedef.isEmpty()) {
                        Rect r = metinleKonumBul(getRootInActiveWindow(), hedef);
                        if (r != null) {
                            x = r.centerX();
                            y = r.centerY();
                        }
                    }
                }
                if (x >= 0 && y >= 0) {
                    dokun(x, y);
                    return "Dokunuldu (" + x + "," + y + ")";
                }
                return "Dokunulacak öğe bulunamadı";
            }

            case "type": {
                String metin = eylem.optString("metin", "");
                boolean enter = eylem.optBoolean("enter", true);
                int idx = eylem.optInt("index", -1);
                int x = eylem.optInt("x", -1);
                int y = eylem.optInt("y", -1);
                if (idx >= 0 && sonKoordinatlar.containsKey(idx)) {
                    Rect r = sonKoordinatlar.get(idx);
                    if (r != null) { x = r.centerX(); y = r.centerY(); }
                }
                AccessibilityNodeInfo root = getRootInActiveWindow();
                AccessibilityNodeInfo editNode = duzenlenebilirBul(root, x, y);
                if (editNode == null && x >= 0 && y >= 0) {
                    dokun(x, y);
                    try { Thread.sleep(320); } catch (InterruptedException ignored) {}
                    editNode = duzenlenebilirBul(getRootInActiveWindow(), x, y);
                }
                if (editNode != null) {
                    editNode.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, metin);
                    editNode.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    if (enter && Build.VERSION.SDK_INT >= 30) {
                        try {
                            Thread.sleep(180);
                            editNode.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
                        } catch (Exception ignored) {}
                    }
                    return "Yazıldı: " + metin;
                }
                return "Yazı alanı bulunamadı";
            }

            case "swipe": {
                String yon = eylem.optString("yon", "asagi").toLowerCase(Locale.ROOT);
                int x1 = eylem.optInt("x1", -1);
                int y1 = eylem.optInt("y1", -1);
                int x2 = eylem.optInt("x2", -1);
                int y2 = eylem.optInt("y2", -1);
                if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0) {
                    if ("asagi".equals(yon) || "down".equals(yon)) {
                        x1 = w / 2; y1 = (int) (h * 0.75); x2 = w / 2; y2 = (int) (h * 0.25);
                    } else if ("yukari".equals(yon) || "up".equals(yon)) {
                        x1 = w / 2; y1 = (int) (h * 0.28); x2 = w / 2; y2 = (int) (h * 0.78);
                    } else if ("sola".equals(yon) || "left".equals(yon)) {
                        x1 = (int) (w * 0.80); y1 = h / 2; x2 = (int) (w * 0.20); y2 = h / 2;
                    } else {
                        x1 = (int) (w * 0.20); y1 = h / 2; x2 = (int) (w * 0.80); y2 = h / 2;
                    }
                }
                kaydir(x1, y1, x2, y2, 340);
                return "Kaydırıldı (" + yon + ")";
            }

            case "open_app": {
                String app = eylem.optString("uygulama", "").trim();
                boolean acildi = uygulamaAc(app);
                return acildi ? "Açıldı: " + app : "Uygulama bulunamadı: " + app;
            }

            case "open_settings": {
                String ayar = eylem.optString("ayar", "genel").trim();
                boolean acildi = sistemAyariAc(this, ayar);
                return acildi ? "Ayarlar açıldı: " + ayar : "Ayar açılamadı: " + ayar;
            }

            case "back":
                performGlobalAction(GLOBAL_ACTION_BACK);
                return "Geri gidildi";

            case "home":
                performGlobalAction(GLOBAL_ACTION_HOME);
                return "Ana ekrana dönüldü";

            case "double_tap": {
                int x = eylem.optInt("x", -1);
                int y = eylem.optInt("y", -1);
                if (x >= 0 && y >= 0) {
                    dokun(x, y);
                    try { Thread.sleep(110); } catch (InterruptedException ignored) {}
                    dokun(x, y);
                    return "Çift dokunuldu (" + x + "," + y + ")";
                }
                return "Koordinat eksik";
            }

            case "long_press": {
                int x = eylem.optInt("x", -1);
                int y = eylem.optInt("y", -1);
                if (x >= 0 && y >= 0) {
                    uzunBas(x, y, Math.max(450, Math.min(2000, eylem.optInt("ms", 700))));
                    return "Uzun basıldı (" + x + "," + y + ")";
                }
                return "Koordinat eksik";
            }

            case "drag": {
                int x1 = eylem.optInt("x1", -1);
                int y1 = eylem.optInt("y1", -1);
                int x2 = eylem.optInt("x2", -1);
                int y2 = eylem.optInt("y2", -1);
                if (x1 >= 0 && y1 >= 0 && x2 >= 0 && y2 >= 0) {
                    kaydir(x1, y1, x2, y2, Math.max(260, Math.min(1200, eylem.optInt("ms", 420))));
                    return "Sürüklendi (" + x1 + "," + y1 + " → " + x2 + "," + y2 + ")";
                }
                return "Sürükleme koordinatı eksik";
            }

            case "draw_circle": {
                int x = eylem.optInt("x", -1);
                int y = eylem.optInt("y", -1);
                int r = Math.max(26, Math.min(140, eylem.optInt("r", 42)));
                if (x >= 0 && y >= 0) {
                    int durum = samsungNotesHazirla();
                    if (durum == 0 && samsungNotesAcikMi()) {
                        return "Parmakla çizim kapalı görünüyor; sayfanın kaymaması için çizim atlandı";
                    }
                    List<Path> yollar = new ArrayList<>();
                    yollar.add(ElYazisiVektor.daireYolu(x, y, r * 1.18f, r * 0.86f));
                    yollariSiraylaCiz(yollar, 360, 40, null);
                    return "Daire çizildi (" + x + "," + y + ")";
                }
                return "Daire koordinatı eksik";
            }

            case "draw_text": {
                int x = eylem.optInt("x", -1);
                int y = eylem.optInt("y", -1);
                String metin = eylem.optString("metin", "").trim();
                if (x >= 0 && y >= 0 && !metin.isEmpty()) {
                    int durum = samsungNotesHazirla();
                    if (durum == 0 && samsungNotesAcikMi()) {
                        return "Parmakla çizim kapalı görünüyor; kaymayı önlemek için çizim atlandı";
                    }
                    int[] boyut = gercekEkranBoyutu();
                    List<String> sat = new ArrayList<>();
                    for (String p : metin.split("\n")) sat.add(p);
                    List<Path> yollar = ElYazisiVektor.satirYollari(sat, x, y, Math.max(220, boyut[0] - x - 40), Math.max(180, boyut[1] - y - 60));
                    yollariSiraylaCiz(yollar, 110, 28, null);
                    return "Yazıldı: " + metin;
                }
                return "Yazı veya koordinat eksik";
            }

            case "recents":
                performGlobalAction(GLOBAL_ACTION_RECENTS);
                return "Son uygulamalar açıldı";

            case "notifications":
                performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS);
                return "Bildirim paneli açıldı";

            case "wait": {
                int ms = Math.max(300, Math.min(10000, eylem.optInt("ms", 1200)));
                try { Thread.sleep(ms); } catch (InterruptedException ignored) {}
                return "Beklendi (" + ms + " ms)";
            }

            default:
                return "Bilinmeyen eylem: " + tip;
        }
    }

    public interface OnNotesCizimSonuc {
        void onSonuc(boolean cizildi, String bilgi);
    }

    /**
     * Samsung Notes araç çubuğunu inceleyip çizime hazırlar:
     * - Salt okunur moddaysa "Düzenle / Edit" butonuna dokunur
     * - "Kalem / Pen" aracı seçili değilse seçer
     * - "Parmakla çizim / Finger drawing" kapalıysa açar (böylece çizim yaparken sayfa KAYMAZ!)
     * Dönüş: 1 = zaten hazır, 2 = şimdi açıldı, 0 = parmakla çizim düğmesi bulunamadı (kaydırma riski!)
     */
    public int samsungNotesHazirla() {
        if (!samsungNotesAcikMi()) return 0;
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return 0;

            // 1) Okuma modundaysa Düzenle'ye bas
            AccessibilityNodeInfo duzenle = dugumBulAnahtar(root, new String[]{"notu düzenle", "edit note", "düzenle", "edit"}, true);
            if (duzenle != null && duzenle.isClickable()) {
                duzenle.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                try { Thread.sleep(320); } catch (InterruptedException ignored) {}
                root = getRootInActiveWindow();
                if (root == null) return 0;
            }

            // 2) Kalem aracını seç (silgi/kement aktifse kaleme dön)
            AccessibilityNodeInfo kalem = dugumBulAnahtar(root, new String[]{"kalem", "pen"}, true);
            if (kalem != null && !kalem.isSelected() && !kalem.isChecked()) {
                String d = dugumEtiket(kalem);
                if (!d.contains("s pen") && !d.contains("parmak") && !d.contains("finger") && !d.contains("ayar")) {
                    kalem.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    try { Thread.sleep(160); } catch (InterruptedException ignored) {}
                }
            }

            // 3) Parmakla çizim düğmesini bul ve kapalıysa aç!
            AccessibilityNodeInfo parmak = dugumBulAnahtar(root, new String[]{"parmakla çizim", "parmakla cizim", "finger drawing", "draw with finger"}, false);
            if (parmak != null) {
                String etiket = dugumEtiket(parmak);
                boolean acik = parmak.isSelected() || parmak.isChecked()
                        || etiket.contains("açık") || etiket.contains("acik") || etiket.contains(" on");
                boolean kapali = etiket.contains("kapalı") || etiket.contains("kapali") || etiket.contains(" off");
                if (acik && !kapali) return 1;
                if (parmak.isClickable()) {
                    parmak.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                } else {
                    Rect r = new Rect();
                    parmak.getBoundsInScreen(r);
                    if (r.width() > 4 && r.height() > 4) dokun(r.centerX(), r.centerY());
                }
                try { Thread.sleep(280); } catch (InterruptedException ignored) {}
                return 2;
            }
        } catch (Exception ignored) {}
        return 0;
    }

    private static String dugumEtiket(AccessibilityNodeInfo n) {
        if (n == null) return "";
        String t = n.getText() != null ? n.getText().toString() : "";
        String d = n.getContentDescription() != null ? n.getContentDescription().toString() : "";
        return (t + " " + d).toLowerCase(Locale.ROOT).trim();
    }

    private AccessibilityNodeInfo dugumBulAnahtar(AccessibilityNodeInfo node, String[] anahtarlar, boolean tamVeyaBas) {
        if (node == null) return null;
        if (node.isVisibleToUser()) {
            String et = dugumEtiket(node);
            if (!et.isEmpty()) {
                for (String k : anahtarlar) {
                    if (tamVeyaBas ? (et.equals(k) || et.startsWith(k + " ") || et.endsWith(" " + k)) : et.contains(k)) {
                        return node;
                    }
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo res = dugumBulAnahtar(node.getChild(i), anahtarlar, tamVeyaBas);
            if (res != null) return res;
        }
        return null;
    }

    /**
     * Samsung Notes üzerine doğrudan gerçek mürekkeple doğru şıkkı daire içine alır ve
     * boş alana (yazimAlani) kısa çözüm adımlarını el yazısıyla yazar.
     * zorla=false ise yalnızca "Parmakla çizim" doğrulandığında çizer (asla sayfayı kaydırmaz!).
     */
    public void notlaraCozumCiz(final CozumTahtaGorunumu.CozumVeri veri, final boolean zorla, final OnNotesCizimSonuc cb) {
        if (veri == null) {
            if (cb != null) mainHandler.post(() -> cb.onSonuc(false, "Çözüm verisi yok"));
            return;
        }
        new Thread(() -> {
            int durum = samsungNotesHazirla();
            if (durum == 0 && !zorla) {
                if (cb != null) {
                    mainHandler.post(() -> cb.onSonuc(false, "Notes araç çubuğunda 'Parmakla çizim' görülmedi (kaydırma olmaması için bekleniyor)"));
                }
                return;
            }
            int[] boyut = gercekEkranBoyutu();
            int w = boyut[0];
            int h = boyut[1];
            float dpOlcek = getResources().getDisplayMetrics().density;

            List<Path> yollar = new ArrayList<>();
            // 1) Doğru şıkkı tam merkezinden yuvarlak içine al
            if (veri.isaretVar) {
                float cx = veri.isaretX * w;
                float cy = veri.isaretY * h;
                float rx = Math.max(26f * dpOlcek, Math.min(48f * dpOlcek, w * 0.032f));
                float ry = Math.max(18f * dpOlcek, Math.min(34f * dpOlcek, h * 0.028f));
                yollar.add(ElYazisiVektor.daireYolu(cx, cy, rx, ry));
            }

            // 2) Kısa ve net çözüm adımlarını boş alana (yazimAlani) el yazısıyla yaz
            List<String> satirlar = new ArrayList<>();
            for (int i = 0; i < Math.min(3, veri.adimlar.size()); i++) {
                CozumTahtaGorunumu.Adim a = veri.adimlar.get(i);
                String f = (a.formul != null && !a.formul.trim().isEmpty()) ? a.formul.trim() : a.aciklama;
                if (f != null && !f.trim().isEmpty()) {
                    String ilkSatir = f.split("\n")[0].trim();
                    satirlar.add((i + 1) + ") " + ilkSatir);
                }
            }
            if (veri.sonuc != null && !veri.sonuc.trim().isEmpty()) {
                satirlar.add("=> " + veri.sonuc.trim());
            }

            float kutuX = Math.max(24f, veri.alanX * w);
            float kutuY = Math.max(110f * dpOlcek, veri.alanY * h); // Üst Notes araç çubuğuna dokunmasın!
            float kutuW = Math.max(180f * dpOlcek, Math.min(w - kutuX - 24f, veri.alanW * w));
            float kutuH = Math.max(140f * dpOlcek, Math.min(h - kutuY - 40f, veri.alanH * h));
            yollar.addAll(ElYazisiVektor.satirYollari(satirlar, kutuX, kutuY, kutuW, kutuH));

            if (yollar.isEmpty()) {
                if (cb != null) mainHandler.post(() -> cb.onSonuc(false, "Çizilecek öğe yok"));
                return;
            }
            yollariSiraylaCiz(yollar, 105, 28, () -> {
                if (cb != null) {
                    cb.onSonuc(true, durum == 2 ? "Parmakla çizim açıldı ve Samsung Notes'a çizildi!" : "Samsung Notes üzerine çizildi!");
                }
            });
        }).start();
    }

    /** Birden fazla kalem vuruşunu birbirine çarpmadan sırayla (GestureResultCallback ile) uygular. */
    public void yollariSiraylaCiz(final List<Path> yollar, final long vurusMs, final long aralikMs, final Runnable bittiCb) {
        if (yollar == null || yollar.isEmpty()) {
            if (bittiCb != null) mainHandler.post(bittiCb);
            return;
        }
        mainHandler.post(() -> tekYolCiz(yollar, 0, vurusMs, aralikMs, bittiCb));
    }

    private void tekYolCiz(final List<Path> yollar, final int idx, final long vurusMs, final long aralikMs, final Runnable bittiCb) {
        if (idx >= yollar.size()) {
            if (bittiCb != null) bittiCb.run();
            return;
        }
        long sure = (idx == 0 && yollar.size() > 1) ? Math.max(vurusMs, 320L) : vurusMs;
        GestureDescription.Builder b = new GestureDescription.Builder();
        b.addStroke(new GestureDescription.StrokeDescription(yollar.get(idx), 0, sure));
        boolean gonderildi = dispatchGesture(b.build(), new GestureResultCallback() {
            @Override
            public void onCompleted(GestureDescription gestureDescription) {
                mainHandler.postDelayed(() -> tekYolCiz(yollar, idx + 1, vurusMs, aralikMs, bittiCb), aralikMs);
            }

            @Override
            public void onCancelled(GestureDescription gestureDescription) {
                if (bittiCb != null) bittiCb.run();
            }
        }, mainHandler);
        if (!gonderildi && bittiCb != null) {
            bittiCb.run();
        }
    }

    public void dokun(int x, int y) {
        Path p = new Path();
        p.moveTo(x, y);
        GestureDescription.Builder b = new GestureDescription.Builder();
        b.addStroke(new GestureDescription.StrokeDescription(p, 0, 65));
        mainHandler.post(() -> dispatchGesture(b.build(), null, null));
    }

    public void uzunBas(int x, int y, long sureMs) {
        Path p = new Path();
        p.moveTo(x, y);
        GestureDescription.Builder b = new GestureDescription.Builder();
        b.addStroke(new GestureDescription.StrokeDescription(p, 0, sureMs));
        mainHandler.post(() -> dispatchGesture(b.build(), null, null));
    }

    public void kaydir(int x1, int y1, int x2, int y2, long sureMs) {
        Path p = new Path();
        p.moveTo(x1, y1);
        p.lineTo(x2, y2);
        GestureDescription.Builder b = new GestureDescription.Builder();
        b.addStroke(new GestureDescription.StrokeDescription(p, 0, sureMs));
        mainHandler.post(() -> dispatchGesture(b.build(), null, null));
    }

    private Rect metinleKonumBul(AccessibilityNodeInfo node, String hedef) {
        if (node == null) return null;
        String low = hedef.toLowerCase(Locale.ROOT);
        String t = node.getText() != null ? node.getText().toString().toLowerCase(Locale.ROOT) : "";
        String d = node.getContentDescription() != null ? node.getContentDescription().toString().toLowerCase(Locale.ROOT) : "";
        if (node.isVisibleToUser() && (t.contains(low) || d.contains(low))) {
            Rect r = new Rect();
            node.getBoundsInScreen(r);
            if (r.width() > 4 && r.height() > 4) return r;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            Rect res = metinleKonumBul(node.getChild(i), hedef);
            if (res != null) return res;
        }
        return null;
    }

    private AccessibilityNodeInfo duzenlenebilirBul(AccessibilityNodeInfo root, int x, int y) {
        if (root == null) return null;
        List<AccessibilityNodeInfo> adaylar = new ArrayList<>();
        duzenlenebilirTopla(root, adaylar, 0);
        if (adaylar.isEmpty()) return null;
        if (x >= 0 && y >= 0) {
            AccessibilityNodeInfo enYakin = null;
            double enAz = Double.MAX_VALUE;
            for (AccessibilityNodeInfo n : adaylar) {
                Rect r = new Rect();
                n.getBoundsInScreen(r);
                if (r.contains(x, y)) return n;
                double d = Math.hypot(r.centerX() - x, r.centerY() - y);
                if (d < enAz) { enAz = d; enYakin = n; }
            }
            if (enYakin != null) return enYakin;
        }
        for (AccessibilityNodeInfo n : adaylar) {
            if (n.isFocused()) return n;
        }
        return adaylar.get(0);
    }

    private void duzenlenebilirTopla(AccessibilityNodeInfo node, List<AccessibilityNodeInfo> out, int depth) {
        if (node == null || depth > 18) return;
        if (node.isVisibleToUser() && node.isEditable()) out.add(node);
        for (int i = 0; i < node.getChildCount(); i++) {
            duzenlenebilirTopla(node.getChild(i), out, depth + 1);
        }
    }

    /** Yüklü Android uygulamaları arasında ad/takma ad ile eşleştirip başlatır. */
    public boolean uygulamaAc(String ad) {
        return uygulamaAcGenel(this, ad);
    }

    public static boolean uygulamaAcGenel(android.content.Context ctx, String ad) {
        if (ctx == null || ad == null || ad.trim().isEmpty()) return false;
        String aranan = ad.trim().toLowerCase(Locale.ROOT);
        Map<String, String> kisaPaket = new HashMap<>();
        kisaPaket.put("youtube music", "com.google.android.apps.youtube.music");
        kisaPaket.put("youtube", "com.google.android.youtube");
        kisaPaket.put("whatsapp", "com.whatsapp");
        kisaPaket.put("spotify", "com.spotify.music");
        kisaPaket.put("chrome", "com.android.chrome");
        kisaPaket.put("tarayıcı", "com.android.chrome");
        kisaPaket.put("ayarlar", "com.android.settings");
        kisaPaket.put("settings", "com.android.settings");
        kisaPaket.put("telegram", "org.telegram.messenger");
        kisaPaket.put("instagram", "com.instagram.android");
        kisaPaket.put("notlar", "com.samsung.android.app.notes");
        kisaPaket.put("samsung notes", "com.samsung.android.app.notes");
        kisaPaket.put("galeri", "com.sec.android.gallery3d");
        kisaPaket.put("kamera", "com.sec.android.app.camera");
        kisaPaket.put("play store", "com.android.vending");
        kisaPaket.put("hesap makinesi", "com.sec.android.app.popupcalculator");
        kisaPaket.put("dosyalar", "com.sec.android.app.myfiles");
        kisaPaket.put("efootball", "jp.konami.pesam");
        kisaPaket.put("pes", "jp.konami.pesam");
        kisaPaket.put("satranç", "com.chess");
        kisaPaket.put("chess", "com.chess");
        kisaPaket.put("netflix", "com.netflix.mediaclient");

        PackageManager pm = ctx.getPackageManager();
        for (Map.Entry<String, String> e : kisaPaket.entrySet()) {
            if (aranan.contains(e.getKey())) {
                Intent launch = pm.getLaunchIntentForPackage(e.getValue());
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(launch);
                    return true;
                }
            }
        }

        // Yüklü tüm launcher uygulamalarında isim eşleştirme (Silver Palace dahil!)
        Intent main = new Intent(Intent.ACTION_MAIN, null);
        main.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> apps = pm.queryIntentActivities(main, 0);
        ResolveInfo enIyi = null;
        for (ResolveInfo ri : apps) {
            String label = ri.loadLabel(pm).toString().toLowerCase(Locale.ROOT);
            String pkg = ri.activityInfo.packageName.toLowerCase(Locale.ROOT);
            if (label.equals(aranan)) { enIyi = ri; break; }
            if (enIyi == null && (label.contains(aranan) || aranan.contains(label) || pkg.contains(aranan.replace(" ", "")))) {
                enIyi = ri;
            }
        }
        if (enIyi != null) {
            Intent launch = pm.getLaunchIntentForPackage(enIyi.activityInfo.packageName);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(launch);
                return true;
            }
        }
        return false;
    }

    /** Android sistem ayarlarını doğrudan ilgili alt menüye açar (Wi-Fi, Bluetooth, Ekran, Ses, Pil, Konum vb.). */
    public static boolean sistemAyariAc(android.content.Context ctx, String ayar) {
        if (ctx == null) return false;
        String k = ayar == null ? "genel" : ayar.trim().toLowerCase(Locale.ROOT);
        String action;
        if (k.contains("wifi") || k.contains("wi-fi") || k.contains("internet") || k.contains("kablosuz")) {
            action = android.provider.Settings.ACTION_WIFI_SETTINGS;
        } else if (k.contains("bluetooth")) {
            action = android.provider.Settings.ACTION_BLUETOOTH_SETTINGS;
        } else if (k.contains("ekran") || k.contains("parlak") || k.contains("gezinme") || k.contains("display")) {
            action = android.provider.Settings.ACTION_DISPLAY_SETTINGS;
        } else if (k.contains("ses") || k.contains("sound")) {
            action = android.provider.Settings.ACTION_SOUND_SETTINGS;
        } else if (k.contains("pil") || k.contains("batarya") || k.contains("battery")) {
            action = android.provider.Settings.ACTION_BATTERY_SAVER_SETTINGS;
        } else if (k.contains("konum") || k.contains("gps") || k.contains("location")) {
            action = android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS;
        } else if (k.contains("uygulama") || k.contains("app")) {
            action = android.provider.Settings.ACTION_APPLICATION_SETTINGS;
        } else if (k.contains("erisim") || k.contains("erişim") || k.contains("access")) {
            action = android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS;
        } else if (k.contains("asistan") || k.contains("assist")) {
            action = android.provider.Settings.ACTION_VOICE_INPUT_SETTINGS;
        } else {
            action = android.provider.Settings.ACTION_SETTINGS;
        }
        try {
            Intent i = new Intent(action);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            return true;
        } catch (Exception e) {
            try {
                Intent fb = new Intent(android.provider.Settings.ACTION_SETTINGS);
                fb.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fb);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }
}
