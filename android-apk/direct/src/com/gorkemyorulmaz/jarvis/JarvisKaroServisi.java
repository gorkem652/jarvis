package com.gorkemyorulmaz.jarvis;

import android.content.Intent;
import android.provider.Settings;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Android Hızlı Ayarlar Karosu (⚡ Jarvis Mark VI):
 * Herhangi bir uygulamada üst paneli indirip tek dokunuşla Yüzen Jarvis Küresi'ni / Lens'i açar!
 */
public class JarvisKaroServisi extends TileService {
    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile t = getQsTile();
        if (t != null) {
            t.setLabel("Jarvis Mark VII");
            t.setState(JarvisKureServisi.calisiyor ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
            t.updateTile();
        }
    }

    @Override
    public void onClick() {
        super.onClick();
        if (Settings.canDrawOverlays(this)) {
            Intent i = new Intent(this, JarvisKureServisi.class);
            i.setAction(JarvisKureServisi.ACTION_ASISTAN_AC);
            try { startForegroundService(i); } catch (Exception ignored) {}
        } else {
            Intent m = new Intent(this, MainActivity.class);
            m.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { startActivityAndCollapse(m); } catch (Exception ignored) {}
        }
    }
}
