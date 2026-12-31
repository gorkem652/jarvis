// 📡 Çoklu Cihaz Köprüsü · Canlı Heartbeat, Uzaktan Komut Yürütücü ve Sesli Cihaz Komutları
import { deviceUid, getDeviceCustomName, headers as authHeaders } from './api';
import type { Device } from './types';

function hubTip(d: Device): 'tablet' | 'telefon' | 'pc' {
  if (d === 'telefon') return 'telefon';
  if (d === 'masaustu') return 'pc';
  return 'tablet';
}

export function getThisDeviceName(d: Device): string {
  const custom = getDeviceCustomName();
  if (custom) return custom;
  try {
    const raw = (window as any).JarvisAndroid?.cihazTelemetriAl?.();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.cihaz) return String(parsed.cihaz);
    }
  } catch {}
  return d === 'telefon' ? 'Telefon' : d === 'masaustu' ? 'Bilgisayar (Web)' : 'Tablet';
}

export async function sendDeviceHeartbeat(d: Device): Promise<void> {
  const android = (window as any).JarvisAndroid;
  let tel: any = null;
  try {
    if (typeof android?.cihazTelemetriAl === 'function') {
      tel = JSON.parse(android.cihazTelemetriAl());
    }
  } catch {}

  let pilYuzde: number | null = typeof tel?.pilYuzde === 'number' ? tel.pilYuzde : null;
  let sarjOluyor = Boolean(tel?.sarjOluyor);
  if (pilYuzde === null && (navigator as any).getBattery) {
    try {
      const b = await (navigator as any).getBattery();
      pilYuzde = Math.round((b.level || 0) * 100);
      sarjOluyor = Boolean(b.charging);
    } catch {}
  }

  const hasAndroidBridge = Boolean(android && typeof android.uygulamaAc === 'function');
  const hasAccessibility = Boolean(typeof android?.erisimAktifMi === 'function' && android.erisimAktifMi());
  const platform = tel?.android
    ? `${tel.android} (APK)`
    : /Android/i.test(navigator.userAgent)
      ? 'Android (Web)'
      : /iPhone|iPad/i.test(navigator.userAgent)
        ? 'iOS (Web)'
        : /Windows/i.test(navigator.userAgent)
          ? 'Windows (Web)'
          : /Mac/i.test(navigator.userAgent)
            ? 'macOS (Web)'
            : 'Web';

  await fetch('/api/devices/heartbeat', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      id: deviceUid,
      ad: getThisDeviceName(d),
      tip: hubTip(d),
      platform,
      hasAndroidBridge,
      hasAccessibility,
      pilYuzde,
      sarjOluyor,
      cpuYuzde: typeof tel?.cpuYuzde === 'number' ? tel.cpuYuzde : null,
      ramYuzde: typeof tel?.ramYuzde === 'number' ? tel.ramYuzde : null,
    }),
  }).catch(() => {});
}

function playSonarAlarm() {
  try {
    navigator.vibrate?.([300, 120, 300, 120, 500, 150, 300, 120, 500]);
  } catch {}
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 1180 : 1560, now + i * 0.55);
      gain.gain.setValueAtTime(0.001, now + i * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.42, now + i * 0.55 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.55 + 0.44);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.55);
      osc.stop(now + i * 0.55 + 0.46);
    }
    setTimeout(() => { ctx.close().catch(() => {}); }, 3900);
  } catch {}
}

const APP_FALLBACK_URL: Record<string, string> = {
  youtube: 'https://m.youtube.com',
  whatsapp: 'https://wa.me/',
  spotify: 'https://open.spotify.com',
  instagram: 'https://www.instagram.com',
  haritalar: 'https://maps.google.com',
  maps: 'https://maps.google.com',
  gmail: 'https://mail.google.com',
  chrome: 'https://www.google.com',
};

const handledCmdIds = new Set<string>();

export async function executeRemoteCommand(
  cmd: { id: string; targetId: string; fromId: string; fromAd: string; action: string; payload: Record<string, any> },
  ctx: {
    device: Device;
    speak: (text: string) => void;
    toast: (text: string) => void;
    openCamera: () => void;
    setSleep?: (asleep: boolean) => void;
  },
): Promise<void> {
  if (!cmd?.id || handledCmdIds.has(cmd.id)) return;
  const myTip = hubTip(ctx.device);
  const forMe =
    cmd.targetId === deviceUid ||
    cmd.targetId === `tip:${myTip}` ||
    (cmd.targetId === 'all' && cmd.fromId !== deviceUid);
  if (!forMe) return;

  handledCmdIds.add(cmd.id);
  if (handledCmdIds.size > 80) {
    const first = handledCmdIds.values().next().value;
    if (first) handledCmdIds.delete(first);
  }

  const android = (window as any).JarvisAndroid;
  const p = cmd.payload || {};
  let ok = true;
  let mesaj = 'Uygulandı';

  try {
    if (cmd.action === 'ring') {
      playSonarAlarm();
      ctx.toast(`🔔 ${cmd.fromAd}: Cihaz bulma alarmı çalıyor!`);
      ctx.speak('Buradayım efendim! Cihaz bulma alarmı tetiklendi.');
      mesaj = 'Alarm çaldı ve titreşim tetiklendi';
    } else if (cmd.action === 'speak') {
      const txt = String(p.text || 'Merhaba efendim').trim();
      ctx.toast(`🔊 ${cmd.fromAd}: ${txt}`);
      ctx.speak(txt);
      mesaj = `Seslendirildi: "${txt.slice(0, 60)}"`;
    } else if (cmd.action === 'open_url') {
      let url = String(p.url || '').trim();
      if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
      if (url) {
        window.open(url, '_blank', 'noopener');
        ctx.toast(`🌐 ${cmd.fromAd} bağlantı açtı: ${url}`);
        mesaj = `Bağlantı açıldı: ${url}`;
      } else {
        ok = false; mesaj = 'URL boş';
      }
    } else if (cmd.action === 'open_app') {
      const app = String(p.app || '').trim();
      if (android?.uygulamaAc) {
        android.uygulamaAc(app);
        ctx.toast(`📱 ${cmd.fromAd} uygulamayı açtı: ${app}`);
        mesaj = `Android uygulaması açıldı: ${app}`;
      } else {
        const fb = APP_FALLBACK_URL[app.toLocaleLowerCase('tr')];
        if (fb) {
          window.open(fb, '_blank', 'noopener');
          mesaj = `Web sürümü açıldı: ${app}`;
        } else {
          ctx.toast(`📱 Uygulama açma isteği: ${app} (Tam kontrol için Jarvis APK kurulu olmalı)`);
          ok = false;
          mesaj = `APK kurulu değil — tarayıcı ${app} uygulamasını açamadı`;
        }
      }
    } else if (cmd.action === 'open_settings') {
      const setting = String(p.setting || 'genel');
      if (android?.ayarAc) {
        android.ayarAc(setting);
        mesaj = `Sistem ayarı açıldı: ${setting}`;
      } else {
        ok = false;
        mesaj = 'Sistem ayarları yalnızca Jarvis Android APK içinde açılabilir';
      }
    } else if (cmd.action === 'agent_task') {
      const task = String(p.task || '').trim();
      if (android?.oyunAjanBaslat) {
        android.oyunAjanBaslat('genel', task);
        ctx.toast(`🤖 Uzaktan otonom görev başladı: ${task}`);
        mesaj = `Otonom ekran ajanı başlatıldı: ${task}`;
      } else {
        ok = false;
        mesaj = 'Otonom ekran kontrolü için hedef cihazda Jarvis APK + Erişilebilirlik açık olmalı';
      }
    } else if (cmd.action === 'clipboard') {
      const txt = String(p.text || '');
      try { await navigator.clipboard.writeText(txt); } catch {}
      ctx.toast(`📋 ${cmd.fromAd} panoya gönderdi: ${txt.slice(0, 80)}`);
      mesaj = 'Panoya kopyalandı';
    } else if (cmd.action === 'camera_snap') {
      ctx.openCamera();
      ctx.toast(`📸 ${cmd.fromAd} canlı kamerayı açtı`);
      mesaj = 'Canlı kamera açıldı';
    } else if (cmd.action === 'sleep') {
      ctx.setSleep?.(true);
      mesaj = 'Cihaz uyku moduna alındı';
    } else if (cmd.action === 'wake') {
      ctx.setSleep?.(false);
      ctx.speak('Uyandım efendim.');
      mesaj = 'Cihaz uyandırıldı';
    } else {
      ok = false;
      mesaj = `Bu cihaz "${cmd.action}" komutunu desteklemiyor`;
    }
  } catch (e: any) {
    ok = false;
    mesaj = String(e?.message || e).slice(0, 120);
  }

  await fetch('/api/devices/result', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      cmdId: cmd.id,
      deviceId: deviceUid,
      deviceAd: getThisDeviceName(ctx.device),
      action: cmd.action,
      ok,
      mesaj,
    }),
  }).catch(() => {});
}

// 🎙️ Doğal Türkçe sesli çoklu cihaz komut çözücü
export type DirectDeviceVoiceCmd =
  | { kind: 'open_hub' }
  | { kind: 'command'; targetId: string; action: string; payload: Record<string, any>; confirmSpeech: string };

export function matchDeviceVoiceCommand(raw: string): DirectDeviceVoiceCmd | null {
  const t = raw.trim();
  const l = t.toLocaleLowerCase('tr');

  if (/(cihaz\s+a[ğg][ıi]|cihazlar[ıi]\s+kontrol|cihaz\s+kontrol|telefon\s+kontrol|ba[ğg]l[ıi]\s+cihazlar)/i.test(l)) {
    return { kind: 'open_hub' };
  }
  if (/(telefonumu\s+(bul|[çc]ald[ıi]r)|telefonu\s+(bul|[çc]ald[ıi]r))/i.test(l)) {
    return { kind: 'command', targetId: 'tip:telefon', action: 'ring', payload: {}, confirmSpeech: 'Telefonunuzu çaldırıyorum efendim.' };
  }
  const telApp = /telefonda\s+(.+?)\s+(a[çc]|ba[şs]lat)$/i.exec(t);
  if (telApp) {
    const app = telApp[1].trim();
    return { kind: 'command', targetId: 'tip:telefon', action: 'open_app', payload: { app }, confirmSpeech: `Telefonunuzda ${app} uygulamasını açıyorum efendim.` };
  }
  const telSpeak = /telefon(?:a|da)\s+(?:şunu\s+|sunu\s+)?(?:s[öo]yle|oku|mesaj\s+g[öo]nder)\s*:?\s*(.+)$/i.exec(t);
  if (telSpeak) {
    const text = telSpeak[1].trim();
    return { kind: 'command', targetId: 'tip:telefon', action: 'speak', payload: { text }, confirmSpeech: 'Mesajınızı telefonunuzda seslendiriyorum efendim.' };
  }
  if (/(bilgisayar[ıi]\s+kilitle|pc\s+kilitle)/i.test(l)) {
    return { kind: 'command', targetId: 'tip:pc', action: 'pc_action', payload: { pcAction: 'lock' }, confirmSpeech: 'Bilgisayarınızı kilitliyorum efendim.' };
  }
  if (/(bilgisayar[ıi]n\s+sesini\s+a[çc]|pc\s+ses\s+a[çc])/i.test(l)) {
    return { kind: 'command', targetId: 'tip:pc', action: 'pc_action', payload: { pcAction: 'vol_up' }, confirmSpeech: 'Bilgisayarın sesini açtım efendim.' };
  }
  if (/(bilgisayar[ıi]n\s+sesini\s+k[ıi]s|pc\s+ses\s+k[ıi]s)/i.test(l)) {
    return { kind: 'command', targetId: 'tip:pc', action: 'pc_action', payload: { pcAction: 'vol_down' }, confirmSpeech: 'Bilgisayarın sesini kıstım efendim.' };
  }
  if (/(bilgisayar[ıi]\s+sessize\s+al|pc\s+sessiz)/i.test(l)) {
    return { kind: 'command', targetId: 'tip:pc', action: 'pc_action', payload: { pcAction: 'mute' }, confirmSpeech: 'Bilgisayarı sessize aldım efendim.' };
  }
  const pcApp = /bilgisayarda\s+(.+?)\s+(a[çc]|ba[şs]lat)$/i.exec(t);
  if (pcApp) {
    const app = pcApp[1].trim();
    return { kind: 'command', targetId: 'tip:pc', action: 'open_app', payload: { app }, confirmSpeech: `Bilgisayarınızda ${app} açılıyor efendim.` };
  }
  return null;
}
