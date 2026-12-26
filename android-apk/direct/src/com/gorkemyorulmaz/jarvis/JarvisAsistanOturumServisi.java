package com.gorkemyorulmaz.jarvis;

import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;
import android.service.voice.VoiceInteractionSessionService;

/**
 * Ana Ekran tuşuna basılı tutulduğunda yeni Jarvis asistan oturumunu başlatır.
 */
public class JarvisAsistanOturumServisi extends VoiceInteractionSessionService {
    @Override
    public VoiceInteractionSession onNewSession(Bundle args) {
        return new JarvisAsistanOturumu(this);
    }
}
