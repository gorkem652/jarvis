package com.gorkemyorulmaz.jarvis;

import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.service.voice.VoiceInteractionSession;

/**
 * Ana Ekran tuşu / köşeden kaydırma ile tetiklenen canlı Jarvis Asistan oturumu.
 * Android'in otomatik gönderdiği ekran görüntüsünü (onHandleScreenshot) ve ekrandaki yazıları
 * (onHandleAssist) yakalayıp doğrudan Yüzen Jarvis Küresi kartını açar!
 */
public class JarvisAsistanOturumu extends VoiceInteractionSession {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean acildi = false;

    public JarvisAsistanOturumu(Context context) {
        super(context);
    }

    @Override
    public void onShow(Bundle args, int showFlags) {
        super.onShow(args, showFlags);
        EkranYakalaYoneticisi.temizle();
        acildi = false;
        // Ekran görüntüsü ve AssistStructure gelmesi için kısa bekleme; sonra yüzen kartı aç ve oturumu kapat
        handler.postDelayed(this::kureyiAcVeBitir, 420);
    }

    @Override
    public void onHandleAssist(AssistState state) {
        super.onHandleAssist(state);
        if (state != null && state.getAssistStructure() != null) {
            String metin = EkranYakalaYoneticisi.yapiMetinCikar(state.getAssistStructure());
            EkranYakalaYoneticisi.kaydetMetin(metin);
        }
    }

    @Override
    public void onHandleScreenshot(Bitmap screenshot) {
        super.onHandleScreenshot(screenshot);
        if (screenshot != null) {
            EkranYakalaYoneticisi.kaydetGoruntu(screenshot);
            if (acildi) {
                // Kart zaten açıldıysa "Ekran yakalandı" rozetini hemen güncelle
                Intent upd = new Intent(getContext(), JarvisKureServisi.class);
                upd.setAction(JarvisKureServisi.ACTION_EKRAN_HAZIR);
                try { getContext().startForegroundService(upd); } catch (Exception ignored) {}
            } else {
                handler.removeCallbacksAndMessages(null);
                kureyiAcVeBitir();
            }
        }
    }

    private void kureyiAcVeBitir() {
        if (acildi) return;
        acildi = true;
        Context ctx = getContext();
        if (Settings.canDrawOverlays(ctx)) {
            Intent i = new Intent(ctx, JarvisKureServisi.class);
            i.setAction(JarvisKureServisi.ACTION_ASISTAN_AC);
            try { ctx.startForegroundService(i); } catch (Exception ignored) {}
        } else {
            Intent m = new Intent(ctx, MainActivity.class);
            m.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            try { ctx.startActivity(m); } catch (Exception ignored) {}
        }
        handler.postDelayed(this::finish, 250);
    }
}
