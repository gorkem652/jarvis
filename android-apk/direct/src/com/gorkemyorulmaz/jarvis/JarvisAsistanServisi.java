package com.gorkemyorulmaz.jarvis;

import android.service.voice.VoiceInteractionService;

/**
 * Android Varsayılan Dijital Asistan servisi:
 * Ana Ekran tuşuna basılı tutunca veya köşeden kaydırınca Jarvis'in tetiklenmesini sağlar.
 */
public class JarvisAsistanServisi extends VoiceInteractionService {
    @Override
    public void onReady() {
        super.onReady();
    }
}
