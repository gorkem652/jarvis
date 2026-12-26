package com.gorkemyorulmaz.jarvis;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;

/**
 * ACTION_ASSIST yedek giriş noktası: Ana ekran tuşu asistan niyeti doğrudan gönderildiğinde
 * anında Yüzen Jarvis Küresi kartını açar ve şeffaf olarak kapanır.
 */
public class AssistActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Settings.canDrawOverlays(this)) {
            Intent i = new Intent(this, JarvisKureServisi.class);
            i.setAction(JarvisKureServisi.ACTION_ASISTAN_AC);
            try { startForegroundService(i); } catch (Exception ignored) {}
        } else {
            Intent m = new Intent(this, MainActivity.class);
            m.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            startActivity(m);
        }
        finish();
    }
}
