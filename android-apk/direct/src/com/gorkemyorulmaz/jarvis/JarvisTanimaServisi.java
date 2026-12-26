package com.gorkemyorulmaz.jarvis;

import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionService;

/**
 * Android 13-15 ROLE_ASSISTANT (Varsayılan Dijital Asistan) kaydı için gereken
 * resmi RecognitionService bileşeni.
 */
public class JarvisTanimaServisi extends RecognitionService {
    @Override
    protected void onStartListening(Intent recognizerIntent, Callback listener) {
        try {
            listener.readyForSpeech(new Bundle());
        } catch (Exception ignored) {}
    }

    @Override
    protected void onCancel(Callback listener) {}

    @Override
    protected void onStopListening(Callback listener) {
        try {
            listener.endOfSpeech();
        } catch (Exception ignored) {}
    }
}
