// 📡 STARK CİHAZ AĞI · ÇOKLU CİHAZ KONTROL MERKEZİ
// Tabletten telefona, başka tablete, Windows/Mac/Linux bilgisayara ve akıllı ev/IoT cihazlarına
// gerçek zamanlı uzaktan komut gönderme, durum izleme ve onay alma motoru.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type HubDeviceType = 'tablet' | 'telefon' | 'pc' | 'tv' | 'iot';

export type RemoteAction =
  | 'ring'
  | 'speak'
  | 'open_url'
  | 'open_app'
  | 'open_settings'
  | 'agent_task'
  | 'clipboard'
  | 'camera_snap'
  | 'pc_action'
  | 'sleep'
  | 'wake';

export interface HubDevice {
  id: string;
  ad: string;
  tip: HubDeviceType;
  platform: string;
  hasAndroidBridge: boolean;
  hasAccessibility: boolean;
  pilYuzde: number | null;
  sarjOluyor: boolean;
  cpuYuzde: number | null;
  ramYuzde: number | null;
  lastSeen: number;
  online?: boolean;
}

export interface RemoteCommand {
  id: string;
  targetId: string; // belirli cihaz id'si veya 'all' veya 'tip:telefon' / 'tip:pc'
  fromId: string;
  fromAd: string;
  action: RemoteAction;
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface CommandResult {
  cmdId: string;
  deviceId: string;
  deviceAd: string;
  action: string;
  ok: boolean;
  mesaj: string;
  at: string;
}

export interface CustomIotDevice {
  id: string;
  ad: string;
  tur: 'iot' | 'tv' | 'pc';
  url: string;
  method: 'GET' | 'POST';
  headersJson?: string;
  bodyJson?: string;
  aciklama?: string;
}

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const IOT_DOSYA = path.join(VERI_DIZIN, 'devices_iot.json');
const ONLINE_TTL_MS = 65_000;
const CMD_TTL_MS = 90_000;

let yayinla: (ev: object) => void = () => {};
const devices = new Map<string, HubDevice>();
const queue: RemoteCommand[] = [];
const results: CommandResult[] = [];

function iotOku(): CustomIotDevice[] {
  try {
    if (fs.existsSync(IOT_DOSYA)) {
      const parsed = JSON.parse(fs.readFileSync(IOT_DOSYA, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function iotYaz(list: CustomIotDevice[]) {
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(IOT_DOSYA, JSON.stringify(list, null, 2), 'utf8');
  } catch {}
}

export function initDeviceHub(broadcast: (ev: object) => void) {
  yayinla = broadcast;
}

function tipNormalize(raw: unknown): HubDeviceType {
  const s = String(raw || '').toLowerCase();
  if (s === 'telefon' || s === 'phone') return 'telefon';
  if (s === 'tablet') return 'tablet';
  if (s === 'pc' || s === 'masaustu' || s === 'desktop') return 'pc';
  if (s === 'tv') return 'tv';
  if (s === 'iot') return 'iot';
  return 'tablet';
}

export function cihazHeartbeat(input: Partial<HubDevice> & { id: string }): HubDevice {
  const id = String(input.id || '').trim().slice(0, 64);
  const prev = devices.get(id);
  const tip = tipNormalize(input.tip || prev?.tip);
  const defaultAd =
    tip === 'telefon' ? 'Telefon'
    : tip === 'pc' ? 'Bilgisayar (PC)'
    : tip === 'tv' ? 'Akıllı TV'
    : tip === 'iot' ? 'Akıllı Cihaz'
    : 'Tablet';

  const entry: HubDevice = {
    id,
    ad: String(input.ad || prev?.ad || defaultAd).trim().slice(0, 64),
    tip,
    platform: String(input.platform || prev?.platform || 'Web').slice(0, 60),
    hasAndroidBridge: Boolean(input.hasAndroidBridge ?? prev?.hasAndroidBridge ?? false),
    hasAccessibility: Boolean(input.hasAccessibility ?? prev?.hasAccessibility ?? false),
    pilYuzde: typeof input.pilYuzde === 'number' && Number.isFinite(input.pilYuzde) ? Math.round(input.pilYuzde) : (prev?.pilYuzde ?? null),
    sarjOluyor: Boolean(input.sarjOluyor ?? prev?.sarjOluyor ?? false),
    cpuYuzde: typeof input.cpuYuzde === 'number' && Number.isFinite(input.cpuYuzde) ? Math.round(input.cpuYuzde) : (prev?.cpuYuzde ?? null),
    ramYuzde: typeof input.ramYuzde === 'number' && Number.isFinite(input.ramYuzde) ? Math.round(input.ramYuzde) : (prev?.ramYuzde ?? null),
    lastSeen: Date.now(),
  };
  devices.set(id, entry);
  return { ...entry, online: true };
}

export function cihazlariListele() {
  const now = Date.now();
  // 24 saatten eski hayalet cihazları temizle
  for (const [k, v] of devices) {
    if (now - v.lastSeen > 86_400_000) devices.delete(k);
  }
  const list = [...devices.values()]
    .map(d => ({ ...d, online: now - d.lastSeen <= ONLINE_TTL_MS }))
    .sort((a, b) => Number(b.online) - Number(a.online) || b.lastSeen - a.lastSeen);

  return {
    ok: true,
    cihazlar: list,
    iotCihazlar: iotOku(),
    sonSonuclar: results.slice(0, 20),
  };
}

export function cihazKomutGonder(opts: {
  targetId: string;
  fromId?: string;
  fromAd?: string;
  action: RemoteAction;
  payload?: Record<string, unknown>;
}): RemoteCommand {
  const now = Date.now();
  // Eski komutları temizle
  while (queue.length && now - queue[0].createdAt > CMD_TTL_MS) queue.shift();

  const cmd: RemoteCommand = {
    id: crypto.randomUUID().slice(0, 12),
    targetId: String(opts.targetId || 'all').trim().slice(0, 64),
    fromId: String(opts.fromId || 'tablet').trim().slice(0, 64),
    fromAd: String(opts.fromAd || 'Tablet').trim().slice(0, 64),
    action: opts.action,
    payload: opts.payload && typeof opts.payload === 'object' ? opts.payload : {},
    createdAt: now,
  };
  queue.push(cmd);
  if (queue.length > 60) queue.shift();

  yayinla({ type: 'device-cmd', cmd });
  return cmd;
}

export function cihazKomutAl(deviceId: string, tip?: HubDeviceType): RemoteCommand[] {
  const now = Date.now();
  const matched: RemoteCommand[] = [];
  for (let i = queue.length - 1; i >= 0; i--) {
    const c = queue[i];
    if (now - c.createdAt > CMD_TTL_MS) {
      queue.splice(i, 1);
      continue;
    }
    const isMatch =
      c.targetId === deviceId ||
      (tip && c.targetId === `tip:${tip}`) ||
      (c.targetId === 'all' && c.fromId !== deviceId);
    if (isMatch) {
      matched.unshift(c);
      if (c.targetId !== 'all') queue.splice(i, 1);
    }
  }
  return matched;
}

export function cihazSonucKaydet(input: {
  cmdId: string;
  deviceId: string;
  deviceAd?: string;
  action?: string;
  ok: boolean;
  mesaj: string;
}): CommandResult {
  const dev = devices.get(input.deviceId);
  const sonuc: CommandResult = {
    cmdId: String(input.cmdId || '').slice(0, 32),
    deviceId: String(input.deviceId || '').slice(0, 64),
    deviceAd: String(input.deviceAd || dev?.ad || 'Cihaz').slice(0, 64),
    action: String(input.action || 'komut').slice(0, 32),
    ok: Boolean(input.ok),
    mesaj: String(input.mesaj || (input.ok ? 'Tamamlandı' : 'Hata')).slice(0, 220),
    at: new Date().toISOString(),
  };
  results.unshift(sonuc);
  if (results.length > 30) results.pop();
  yayinla({ type: 'device-cmd-result', sonuc });
  return sonuc;
}

// ── Akıllı Ev / IoT / TV / Webhook Cihazları ──
const METADATA_BLOCK = /^(169\.254\.169\.254|metadata\.google\.internal|100\.100\.100\.200)$/i;

export function iotCihazEkle(item: Omit<CustomIotDevice, 'id'>): CustomIotDevice[] {
  const list = iotOku();
  const nextItem: CustomIotDevice = {
    id: crypto.randomUUID().slice(0, 10),
    ad: String(item.ad || 'Akıllı Cihaz').trim().slice(0, 64),
    tur: item.tur === 'tv' ? 'tv' : item.tur === 'pc' ? 'pc' : 'iot',
    url: String(item.url || '').trim().slice(0, 500),
    method: item.method === 'GET' ? 'GET' : 'POST',
    headersJson: item.headersJson ? String(item.headersJson).slice(0, 800) : undefined,
    bodyJson: item.bodyJson ? String(item.bodyJson).slice(0, 1200) : undefined,
    aciklama: item.aciklama ? String(item.aciklama).slice(0, 140) : undefined,
  };
  const next = [nextItem, ...list].slice(0, 30);
  iotYaz(next);
  return next;
}

export function iotCihazSil(id: string): CustomIotDevice[] {
  const next = iotOku().filter(x => x.id !== id);
  iotYaz(next);
  return next;
}

export async function iotCihazTetikle(id: string): Promise<{ ok: boolean; status: number; mesaj: string }> {
  const item = iotOku().find(x => x.id === id);
  if (!item) throw new Error('IoT cihazı bulunamadı.');
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(item.url);
  } catch {
    throw new Error('Geçersiz cihaz URL adresi.');
  }
  if (!/^https?:$/i.test(parsedUrl.protocol) || METADATA_BLOCK.test(parsedUrl.hostname)) {
    throw new Error('Bu hedef adres güvenlik nedeniyle engellendi.');
  }
  const hdrs: Record<string, string> = { 'User-Agent': 'JarvisDeviceHub/1.0' };
  if (item.headersJson) {
    try {
      const h = JSON.parse(item.headersJson);
      if (h && typeof h === 'object') {
        for (const [k, v] of Object.entries(h)) hdrs[String(k)] = String(v);
      }
    } catch {}
  }
  if (item.method === 'POST' && item.bodyJson && !hdrs['Content-Type']) {
    hdrs['Content-Type'] = 'application/json';
  }
  const r = await fetch(parsedUrl.href, {
    method: item.method,
    headers: hdrs,
    body: item.method === 'POST' && item.bodyJson ? item.bodyJson : undefined,
    signal: AbortSignal.timeout(7000),
  });
  const text = (await r.text().catch(() => '')).slice(0, 140);
  const sonuc = {
    ok: r.ok,
    status: r.status,
    mesaj: r.ok ? `${item.ad} tetiklendi (HTTP ${r.status})` : `${item.ad} hata verdi (HTTP ${r.status}) ${text}`,
  };
  cihazSonucKaydet({
    cmdId: `iot-${Date.now()}`,
    deviceId: item.id,
    deviceAd: item.ad,
    action: 'iot_trigger',
    ok: sonuc.ok,
    mesaj: sonuc.mesaj,
  });
  return sonuc;
}

// ── Windows / macOS / Linux Tek Dosya PC Köprü Ajanı ──
export function pcAgentScriptUret(baseUrl: string, companionKey = ''): string {
  const safeBase = baseUrl.replace(/\/$/, '');
  return `#!/usr/bin/env node
// 💻 JARVIS STARK PC KÖPRÜ AJANI (Windows / macOS / Linux)
// Kullanım: node jarvis-pc-agent.mjs
// Tabletinizdeki Jarvis -> Modüller -> Cihaz Ağı ekranından bu bilgisayarı anlık kontrol edin!
import { exec } from 'node:child_process';
import os from 'node:os';

const BASE = process.env.JARVIS_URL || ${JSON.stringify(safeBase)};
const KEY = process.env.JARVIS_KEY || ${JSON.stringify(companionKey)};
const DEVICE_ID = 'pc-' + os.hostname().toLowerCase().replace(/[^a-z0-9-]/g, '');
const DEVICE_NAME = process.env.JARVIS_PC_NAME || (os.hostname() + ' (PC)');
const headers = { 'Content-Type': 'application/json', ...(KEY ? { 'X-Jarvis-Key': KEY } : {}) };

const run = cmd => new Promise(res => exec(cmd, { timeout: 10000 }, (err, out) => res({ ok: !err, out: (out || err?.message || '').trim() })));

async function heartbeat() {
  const tot = os.totalmem();
  const free = os.freemem();
  const ramYuzde = Math.round(((tot - free) / tot) * 100);
  await fetch(BASE + '/api/devices/heartbeat', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: DEVICE_ID,
      ad: DEVICE_NAME,
      tip: 'pc',
      platform: os.platform() + ' ' + os.release(),
      ramYuzde,
      cpuYuzde: Math.min(99, Math.round((os.loadavg()[0] / Math.max(1, os.cpus().length)) * 100)),
    }),
  }).catch(() => {});
}

async function execCommand(cmd) {
  const plat = os.platform();
  const p = cmd.payload || {};
  try {
    if (cmd.action === 'open_url' && p.url) {
      const u = String(p.url);
      if (plat === 'win32') await run(\`start "" "\${u}"\`);
      else if (plat === 'darwin') await run(\`open "\${u}"\`);
      else await run(\`xdg-open "\${u}"\`);
      return { ok: true, mesaj: 'URL açıldı: ' + u };
    }
    if (cmd.action === 'open_app' && p.app) {
      const a = String(p.app).replace(/[^a-zA-Z0-9 ._-]/g, '');
      if (plat === 'win32') await run(\`start "" "\${a}"\`);
      else if (plat === 'darwin') await run(\`open -a "\${a}"\`);
      else await run(\`\${a} &\`);
      return { ok: true, mesaj: 'Uygulama başlatıldı: ' + a };
    }
    if (cmd.action === 'speak' && p.text) {
      const t = String(p.text).replace(/["'\`]/g, ' ');
      if (plat === 'win32') await run(\`powershell -Command "Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak('\${t}')"\`);
      else if (plat === 'darwin') await run(\`say "\${t}"\`);
      else await run(\`notify-send "Jarvis" "\${t}"\`);
      return { ok: true, mesaj: 'Sesli mesaj okundu' };
    }
    if (cmd.action === 'ring') {
      process.stdout.write('\\x07\\x07\\x07');
      if (plat === 'win32') await run('powershell -Command "[console]::beep(1100,400);[console]::beep(1400,400)"');
      else if (plat === 'darwin') await run('afplay /System/Library/Sounds/Ping.aiff');
      return { ok: true, mesaj: 'Bilgisayar alarmı çaldı' };
    }
    if (cmd.action === 'pc_action') {
      const act = String(p.pcAction || '');
      if (plat === 'win32') {
        if (act === 'lock') await run('rundll32.exe user32.dll,LockWorkStation');
        else if (act === 'sleep') await run('rundll32.exe powrprof.dll,SetSuspendState 0,1,0');
        else if (act === 'vol_up') await run('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]175)"');
        else if (act === 'vol_down') await run('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]174)"');
        else if (act === 'mute') await run('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]173)"');
        else if (act === 'media_play') await run('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]179)"');
        else if (act === 'media_next') await run('powershell -Command "(New-Object -ComObject WScript.Shell).SendKeys([char]176)"');
      } else if (plat === 'darwin') {
        if (act === 'lock') await run('pmset displaysleepnow');
        else if (act === 'sleep') await run('pmset sleepnow');
        else if (act === 'vol_up') await run('osascript -e "set volume output volume ((output volume of (get volume settings)) + 10)"');
        else if (act === 'vol_down') await run('osascript -e "set volume output volume ((output volume of (get volume settings)) - 10)"');
        else if (act === 'mute') await run('osascript -e "set volume output muted true"');
      } else {
        if (act === 'lock') await run('loginctl lock-session');
        else if (act === 'vol_up') await run('pactl set-sink-volume @DEFAULT_SINK@ +10%');
        else if (act === 'vol_down') await run('pactl set-sink-volume @DEFAULT_SINK@ -10%');
        else if (act === 'mute') await run('pactl set-sink-mute @DEFAULT_SINK@ toggle');
      }
      return { ok: true, mesaj: 'PC komutu uygulandı: ' + act };
    }
    return { ok: false, mesaj: 'Desteklenmeyen komut: ' + cmd.action };
  } catch (e) {
    return { ok: false, mesaj: String(e?.message || e) };
  }
}

async function poll() {
  try {
    const r = await fetch(BASE + '/api/devices/poll?deviceId=' + encodeURIComponent(DEVICE_ID) + '&tip=pc', { headers });
    if (!r.ok) return;
    const d = await r.json();
    for (const cmd of (d.komutlar || [])) {
      console.log('[Jarvis PC] Komut alındı:', cmd.action, cmd.payload);
      const res = await execCommand(cmd);
      await fetch(BASE + '/api/devices/result', {
        method: 'POST',
        headers,
        body: JSON.stringify({ cmdId: cmd.id, deviceId: DEVICE_ID, deviceAd: DEVICE_NAME, action: cmd.action, ...res }),
      }).catch(() => {});
    }
  } catch {}
}

console.log('⚡ Jarvis PC Ajanı bağlandı ->', DEVICE_NAME, '(', BASE, ')');
await heartbeat();
setInterval(heartbeat, 20000);
setInterval(poll, 2000);
`;
}
