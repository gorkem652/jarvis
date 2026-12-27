// Bilgisayar kontrolü, gerçek zamanlı sistem telemetrisi (CPU, RAM, Disk, Süreçler),
// çapraz platform uygulama başlatıcı, güvenli çalışma alanı dosya yöneticisi ve görev listesi.
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Router } from 'express';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const CALISMA_ALANI = path.resolve(process.env.JARVIS_WORKSPACE || path.join(REPO_ROOT, 'calisma-alani'));
const GOREV_DOSYA = process.env.GOREV_DOSYA || path.join(__dirname, '..', 'data', 'gorevler.json');

// ---------------------------------------------------------------- Sistem Telemetrisi (CPU / RAM / Disk / Süreçler)

export interface SurecBilgi { pid: number; ad: string; cpu: number; ram: number }
export interface SistemTelemetri {
  hostname: string;
  platform: string;
  surum: string;
  mimari: string;
  acikKalma: string;
  cpuModel: string;
  cekirdek: number;
  cpuYuzde: number;
  ramYuzde: number;
  ramKullanilanGb: number;
  ramToplamGb: number;
  diskYuzde: number | null;
  diskKullanilanGb: number | null;
  diskToplamGb: number | null;
  pilYuzde?: number | null;
  sarjOluyor?: boolean;
  sicaklikC?: number | null;
  surecler: SurecBilgi[];
  zaman: string;
}

interface CihazTelemetriGirdisi {
  cihaz?: string;
  android?: string;
  cpuYuzde?: number;
  cekirdek?: number;
  ramKullanilanGb?: number;
  ramToplamGb?: number;
  ramYuzde?: number;
  diskKullanilanGb?: number | null;
  diskToplamGb?: number | null;
  diskYuzde?: number | null;
  pilYuzde?: number | null;
  sarjOluyor?: boolean;
  sicaklikC?: number | null;
}

let sonCihazTelemetri: { at: number; veri: SistemTelemetri } | null = null;
const CIHAZ_TELEMETRI_TTL_MS = 180_000;

/** Android APK'dan gelen gerçek tablet donanım verilerini (CPU/RAM/Depolama/Pil/Sıcaklık) saklar. */
export function cihazTelemetriKaydet(g: CihazTelemetriGirdisi): SistemTelemetri | null {
  const ramToplam = Number(g?.ramToplamGb);
  if (!Number.isFinite(ramToplam) || ramToplam <= 0) return null;
  const cihaz = String(g.cihaz || 'Android Tablet').trim();
  const android = String(g.android || 'Android').trim();
  const cekirdek = Math.max(1, Math.round(Number(g.cekirdek) || 8));
  const veri: SistemTelemetri = {
    hostname: cihaz,
    platform: android,
    surum: android,
    mimari: 'arm64',
    acikKalma: 'aktif',
    cpuModel: `${cihaz} (${cekirdek} çekirdek)`,
    cekirdek,
    cpuYuzde: Math.max(0, Math.min(100, Math.round((Number(g.cpuYuzde) || 0) * 10) / 10)),
    ramYuzde: Math.max(0, Math.min(100, Math.round((Number(g.ramYuzde) || 0) * 10) / 10)),
    ramKullanilanGb: Math.round((Number(g.ramKullanilanGb) || 0) * 10) / 10,
    ramToplamGb: Math.round(ramToplam * 10) / 10,
    diskYuzde: typeof g.diskYuzde === 'number' ? Math.round(g.diskYuzde) : null,
    diskKullanilanGb: typeof g.diskKullanilanGb === 'number' ? Math.round(g.diskKullanilanGb) : null,
    diskToplamGb: typeof g.diskToplamGb === 'number' ? Math.round(g.diskToplamGb) : null,
    pilYuzde: typeof g.pilYuzde === 'number' ? Math.round(g.pilYuzde) : null,
    sarjOluyor: Boolean(g.sarjOluyor),
    sicaklikC: typeof g.sicaklikC === 'number' ? Math.round(g.sicaklikC * 10) / 10 : null,
    surecler: [],
    zaman: new Date().toISOString(),
  };
  sonCihazTelemetri = { at: Date.now(), veri };
  return veri;
}

function cpuAnlikToplam() {
  const cpus = os.cpus();
  let idle = 0, total = 0;
  for (const c of cpus) {
    idle += c.times.idle;
    total += c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq;
  }
  return { idle, total, count: cpus.length, model: cpus[0]?.model?.trim() || 'İşlemci' };
}

let sonCpu = cpuAnlikToplam();
let sonCpuYuzde = 8;

function guncelCpuYuzde(): { yuzde: number; cekirdek: number; model: string } {
  const simdi = cpuAnlikToplam();
  const dTotal = simdi.total - sonCpu.total;
  const dIdle = simdi.idle - sonCpu.idle;
  if (dTotal > 0) {
    sonCpuYuzde = Math.round(Math.max(0, Math.min(100, (1 - dIdle / dTotal) * 100)) * 10) / 10;
    sonCpu = simdi;
  }
  return { yuzde: sonCpuYuzde, cekirdek: simdi.count, model: simdi.model };
}

function sureFormatla(sn: number): string {
  const s = Math.max(0, Math.floor(sn));
  const gun = Math.floor(s / 86400);
  const saat = Math.floor((s % 86400) / 3600);
  const dk = Math.floor((s % 3600) / 60);
  return gun > 0 ? `${gun}g ${saat}sa ${dk}dk` : `${saat}sa ${dk}dk`;
}

function diskBilgisi(): { yuzde: number | null; kullanilanGb: number | null; toplamGb: number | null } {
  try {
    const kok = process.platform === 'win32' ? path.parse(REPO_ROOT).root : '/';
    const st = fs.statfsSync(kok);
    const toplam = st.blocks * st.bsize;
    const bos = st.bavail * st.bsize;
    if (toplam <= 0) return { yuzde: null, kullanilanGb: null, toplamGb: null };
    const kullanilan = Math.max(0, toplam - bos);
    return {
      yuzde: Math.round((kullanilan / toplam) * 1000) / 10,
      kullanilanGb: Math.round((kullanilan / 1024 ** 3) * 10) / 10,
      toplamGb: Math.round((toplam / 1024 ** 3) * 10) / 10,
    };
  } catch {
    return { yuzde: null, kullanilanGb: null, toplamGb: null };
  }
}

async function ustSurecler(): Promise<SurecBilgi[]> {
  if (process.platform === 'win32') return [];
  try {
    const args = process.platform === 'darwin'
      ? ['-Ao', 'pid=,comm=,%cpu=,%mem=', '-r']
      : ['-eo', 'pid=,comm=,%cpu=,%mem=', '--sort=-%cpu'];
    const { stdout } = await execFileAsync('ps', args, { timeout: 1500 });
    return stdout
      .trim()
      .split('\n')
      .slice(0, 6)
      .map(line => {
        const m = /^\s*(\d+)\s+(.+?)\s+([\d.]+)\s+([\d.]+)\s*$/.exec(line);
        if (!m) return null;
        return { pid: Number(m[1]), ad: path.basename(m[2]).slice(0, 22), cpu: Number(m[3]), ram: Number(m[4]) };
      })
      .filter((x): x is SurecBilgi => x !== null);
  } catch {
    return [];
  }
}

export async function sistemDurumu(): Promise<SistemTelemetri> {
  if (sonCihazTelemetri && Date.now() - sonCihazTelemetri.at < CIHAZ_TELEMETRI_TTL_MS) {
    return sonCihazTelemetri.veri;
  }
  const cpu = guncelCpuYuzde();
  const toplam = os.totalmem();
  const kullanilan = Math.max(0, toplam - os.freemem());
  const ramYuzde = toplam > 0 ? Math.round((kullanilan / toplam) * 1000) / 10 : 0;
  const disk = diskBilgisi();
  const surecler = await ustSurecler();
  const platAd = process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux';
  return {
    hostname: os.hostname() || 'JARVIS-HOST',
    platform: platAd,
    surum: os.release(),
    mimari: os.arch(),
    acikKalma: sureFormatla(os.uptime()),
    cpuModel: cpu.model,
    cekirdek: cpu.cekirdek,
    cpuYuzde: cpu.yuzde,
    ramYuzde,
    ramKullanilanGb: Math.round((kullanilan / 1024 ** 3) * 100) / 100,
    ramToplamGb: Math.round((toplam / 1024 ** 3) * 100) / 100,
    diskYuzde: disk.yuzde,
    diskKullanilanGb: disk.kullanilanGb,
    diskToplamGb: disk.toplamGb,
    surecler,
    zaman: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------- Uygulama Başlatıcı

export type UygulamaId =
  | 'vscode' | 'terminal' | 'hesap_makinesi' | 'dosya_gezgini'
  | 'not_defteri' | 'tarayici' | 'youtube' | 'github' | 'spotify';

interface UygulamaTanim {
  id: UygulamaId;
  ad: string;
  ikon: string;
  anahtarlar: string[];
  win?: string[];
  mac?: string[];
  linux?: string[];
  url?: string;
  yedekUrl?: string;
}

export const UYGULAMALAR: UygulamaTanim[] = [
  { id: 'vscode', ad: 'VS Code', ikon: 'code', anahtarlar: ['vs code', 'vscode', 'visual studio code', 'kod editörü', 'editör'], win: ['cmd', '/c', 'code'], mac: ['open', '-a', 'Visual Studio Code'], linux: ['code'], yedekUrl: 'https://vscode.dev' },
  { id: 'terminal', ad: 'Terminal', ikon: 'terminal', anahtarlar: ['terminal', 'komut satırı', 'powershell', 'konsol', 'cmd'], win: ['cmd', '/c', 'start', 'powershell'], mac: ['open', '-a', 'Terminal'], linux: ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xterm'] },
  { id: 'hesap_makinesi', ad: 'Hesap Makinesi', ikon: 'calculator', anahtarlar: ['hesap makinesi', 'calculator'], win: ['calc.exe'], mac: ['open', '-a', 'Calculator'], linux: ['gnome-calculator', 'kcalc', 'xcalc'] },
  { id: 'dosya_gezgini', ad: 'Dosya Gezgini', ikon: 'folder', anahtarlar: ['dosya gezgini', 'klasör', 'finder', 'explorer', 'çalışma alanı klasörü'], win: ['explorer.exe'], mac: ['open'], linux: ['xdg-open'] },
  { id: 'not_defteri', ad: 'Not Defteri', ikon: 'file-text', anahtarlar: ['not defteri', 'notepad', 'textedit', 'metin editörü'], win: ['notepad.exe'], mac: ['open', '-a', 'TextEdit'], linux: ['gedit', 'kate', 'mousepad'] },
  { id: 'tarayici', ad: 'Web Tarayıcı', ikon: 'globe', anahtarlar: ['tarayıcı', 'browser', 'chrome', 'google'], url: 'https://www.google.com' },
  { id: 'youtube', ad: 'YouTube', ikon: 'youtube', anahtarlar: ['youtube'], url: 'https://www.youtube.com' },
  { id: 'github', ad: 'GitHub', ikon: 'github', anahtarlar: ['github'], url: 'https://github.com' },
  { id: 'spotify', ad: 'Spotify', ikon: 'music', anahtarlar: ['spotify'], win: ['cmd', '/c', 'start', 'spotify:'], mac: ['open', '-a', 'Spotify'], linux: ['spotify'], yedekUrl: 'https://open.spotify.com' },
];

export function uygulamaCoz(metin: string): UygulamaTanim | null {
  const k = metin.toLocaleLowerCase('tr').trim();
  if (!k) return null;
  const direkt = UYGULAMALAR.find(u => u.id === k || u.ad.toLocaleLowerCase('tr') === k);
  if (direkt) return direkt;
  for (const u of UYGULAMALAR) {
    if (u.anahtarlar.some(a => k.includes(a))) return u;
  }
  return null;
}

function komutVarMi(cmd: string): boolean {
  const yollar = (process.env.PATH || '').split(path.delimiter);
  const uzantilar = process.platform === 'win32' ? ['', '.exe', '.cmd', '.bat'] : [''];
  for (const d of yollar) {
    for (const ext of uzantilar) {
      try {
        const tam = path.join(d, cmd + ext);
        if (fs.existsSync(tam) && fs.statSync(tam).isFile()) return true;
      } catch { /* yok say */ }
    }
  }
  return false;
}

export interface UygulamaSonuc {
  ok: boolean;
  ad: string;
  kip: 'yerel' | 'web' | 'hud';
  acUrl?: string;
  ileti: string;
}

export function uygulamaAc(hedef: string): UygulamaSonuc {
  const u = uygulamaCoz(hedef);
  if (!u) return { ok: false, ad: hedef, kip: 'hud', ileti: `'${hedef}' tanımlı uygulamalar arasında bulunamadı.` };

  if (u.url) {
    yayinla({ olay: 'url_ac', url: u.url, ad: u.ad }, `${u.ad} açılıyor`);
    return { ok: true, ad: u.ad, kip: 'web', acUrl: u.url, ileti: `${u.ad} yeni sekmede açılıyor.` };
  }

  const masaustuVar = process.platform === 'win32' || process.platform === 'darwin' || Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
  if (masaustuVar) {
    try {
      calismaAlaniniHazirla();
      if (process.platform === 'win32' && u.win) {
        const args = u.id === 'dosya_gezgini' ? [...u.win, CALISMA_ALANI] : u.win;
        spawn(args[0], args.slice(1), { detached: true, stdio: 'ignore' }).unref();
        yayinla(undefined, `${u.ad} başlatıldı`);
        return { ok: true, ad: u.ad, kip: 'yerel', ileti: `${u.ad} bilgisayarınızda başlatıldı.` };
      }
      if (process.platform === 'darwin' && u.mac) {
        const args = u.id === 'dosya_gezgini' ? [...u.mac, CALISMA_ALANI] : u.mac;
        spawn(args[0], args.slice(1), { detached: true, stdio: 'ignore' }).unref();
        yayinla(undefined, `${u.ad} başlatıldı`);
        return { ok: true, ad: u.ad, kip: 'yerel', ileti: `${u.ad} macOS üzerinde başlatıldı.` };
      }
      if (u.linux) {
        const secilen = u.linux.find(komutVarMi);
        if (secilen) {
          const args = u.id === 'dosya_gezgini' ? [CALISMA_ALANI] : [];
          spawn(secilen, args, { detached: true, stdio: 'ignore' }).unref();
          yayinla(undefined, `${u.ad} başlatıldı`);
          return { ok: true, ad: u.ad, kip: 'yerel', ileti: `${u.ad} (${secilen}) başlatıldı.` };
        }
      }
    } catch (e: any) {
      return { ok: false, ad: u.ad, kip: 'hud', ileti: `${u.ad} başlatılamadı: ${e?.message || e}` };
    }
  }

  if (u.yedekUrl) {
    yayinla({ olay: 'url_ac', url: u.yedekUrl, ad: u.ad }, `${u.ad} (Web) açılıyor`);
    return {
      ok: true,
      ad: u.ad,
      kip: 'web',
      acUrl: u.yedekUrl,
      ileti: `Sunucu ekran arayüzsüz modda olduğu için ${u.ad} web sürümü açılıyor. Kendi bilgisayarınızda çalıştırdığınızda yerel uygulama açılır.`,
    };
  }

  yayinla({ olay: 'panel_ac', sekme: u.id === 'dosya_gezgini' ? 'dosyalar' : 'sistem' }, `${u.ad} · HUD paneli açıldı`);
  return {
    ok: true,
    ad: u.ad,
    kip: 'hud',
    ileti: `${u.ad} için HUD Bilgisayar Kontrolü paneli açıldı. Kendi bilgisayarınızda çalıştırdığınızda masaüstü uygulaması doğrudan başlatılır.`,
  };
}

// ---------------------------------------------------------------- Çalışma Alanı Dosya Yöneticisi

export interface DosyaOge {
  ad: string;
  yol: string;
  klasor: boolean;
  boyut: number;
  guncellendi: string;
}

export function calismaAlaniniHazirla() {
  fs.mkdirSync(CALISMA_ALANI, { recursive: true });
  const rehber = path.join(CALISMA_ALANI, 'jarvis-notlari.md');
  if (!fs.existsSync(rehber)) {
    fs.writeFileSync(
      rehber,
      '# Jarvis Çalışma Alanı\n\n' +
      'Bu klasördeki dosyaları sesli veya yazılı komutlarla yönetebilirsiniz:\n\n' +
      '- "Jarvis, plan.md dosyası oluştur ve içine bugünkü hedefleri yaz"\n' +
      '- "Jarvis, jarvis-notlari.md dosyasını oku"\n' +
      '- "Jarvis, çalışma alanındaki dosyaları listele"\n',
      'utf8',
    );
  }
}

function guvenliYol(goreliYol = ''): string {
  calismaAlaniniHazirla();
  const temiz = goreliYol.trim().replace(/^[/\\]+/, '');
  const hedef = path.resolve(CALISMA_ALANI, temiz);
  if (hedef !== CALISMA_ALANI && !hedef.startsWith(CALISMA_ALANI + path.sep)) {
    throw new Error('Güvenlik sınırı: yalnızca çalışma alanı klasörü içindeki dosyalara erişilebilir.');
  }
  return hedef;
}

export function dosyaListele(altKlasor = ''): { kok: string; klasor: string; ogeler: DosyaOge[] } {
  const dir = guvenliYol(altKlasor);
  const gecerli = fs.existsSync(dir) && fs.statSync(dir).isDirectory() ? dir : CALISMA_ALANI;
  const ogeler: DosyaOge[] = fs.readdirSync(gecerli, { withFileTypes: true })
    .filter(e => !e.name.startsWith('.'))
    .map(e => {
      const tam = path.join(gecerli, e.name);
      const st = fs.statSync(tam);
      return {
        ad: e.name,
        yol: path.relative(CALISMA_ALANI, tam).replace(/\\/g, '/'),
        klasor: e.isDirectory(),
        boyut: e.isFile() ? st.size : 0,
        guncellendi: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => Number(b.klasor) - Number(a.klasor) || a.ad.localeCompare(b.ad, 'tr'));
  return {
    kok: CALISMA_ALANI,
    klasor: gecerli === CALISMA_ALANI ? '' : path.relative(CALISMA_ALANI, gecerli).replace(/\\/g, '/'),
    ogeler,
  };
}

export function dosyaOku(goreliYol: string): { ad: string; yol: string; boyut: number; icerik: string } {
  const tam = guvenliYol(goreliYol);
  if (!fs.existsSync(tam) || !fs.statSync(tam).isFile()) throw new Error(`Dosya bulunamadı: ${goreliYol}`);
  const icerik = fs.readFileSync(tam, 'utf8').slice(0, 24_000);
  return {
    ad: path.basename(tam),
    yol: path.relative(CALISMA_ALANI, tam).replace(/\\/g, '/'),
    boyut: fs.statSync(tam).size,
    icerik,
  };
}

export function dosyaYaz(goreliYol: string, icerik: string): { ad: string; yol: string; boyut: number } {
  const temiz = goreliYol.trim();
  if (!temiz) throw new Error('Dosya adı boş olamaz.');
  const tam = guvenliYol(temiz);
  fs.mkdirSync(path.dirname(tam), { recursive: true });
  fs.writeFileSync(tam, icerik, 'utf8');
  const sonuc = {
    ad: path.basename(tam),
    yol: path.relative(CALISMA_ALANI, tam).replace(/\\/g, '/'),
    boyut: fs.statSync(tam).size,
  };
  yayinla(undefined, `Dosya kaydedildi: ${sonuc.yol}`);
  return sonuc;
}

export function dosyaSil(goreliYol: string): boolean {
  const tam = guvenliYol(goreliYol);
  if (tam === CALISMA_ALANI || !fs.existsSync(tam)) return false;
  fs.rmSync(tam, { recursive: true, force: true });
  yayinla(undefined, `Silindi: ${goreliYol}`);
  return true;
}

// ---------------------------------------------------------------- Görevler / Yapılacaklar

export type GorevOncelik = 'dusuk' | 'normal' | 'kritik';
export interface Gorev {
  id: string;
  baslik: string;
  oncelik: GorevOncelik;
  tamam: boolean;
  zaman?: string;
  eklendi: string;
}

function varsayilanGorevler(): Gorev[] {
  return [];
}

let gorevler: Gorev[] = (() => {
  try {
    const ham = JSON.parse(fs.readFileSync(GOREV_DOSYA, 'utf8'));
    if (Array.isArray(ham)) {
      return ham.filter((g: any) => g?.id !== 'g1' && g?.id !== 'g2');
    }
  } catch { /* ilk açılış */ }
  return varsayilanGorevler();
})();

function gorevKaydet() {
  try {
    fs.mkdirSync(path.dirname(GOREV_DOSYA), { recursive: true });
    fs.writeFileSync(GOREV_DOSYA, JSON.stringify(gorevler, null, 2));
  } catch { /* yok say */ }
}

export const gorevListele = (): Gorev[] =>
  [...gorevler].sort((a, b) => Number(a.tamam) - Number(b.tamam) || b.eklendi.localeCompare(a.eklendi));

export function gorevEkle(baslik: string, oncelik: GorevOncelik = 'normal', zaman?: string): Gorev {
  const temiz = baslik.trim();
  if (!temiz) throw new Error('Görev başlığı boş olamaz.');
  const gecerliOncelik: GorevOncelik = ['dusuk', 'normal', 'kritik'].includes(oncelik) ? oncelik : 'normal';
  const yeni: Gorev = {
    id: randomUUID().slice(0, 8),
    baslik: temiz,
    oncelik: gecerliOncelik,
    tamam: false,
    ...(zaman?.trim() ? { zaman: zaman.trim() } : {}),
    eklendi: new Date().toISOString(),
  };
  gorevler.push(yeni);
  gorevKaydet();
  yayinla(undefined, `Görev eklendi: ${yeni.baslik}`);
  return yeni;
}

export function gorevGuncelle(idVeyaArama: string, tamam?: boolean): Gorev | null {
  const q = idVeyaArama.trim().toLocaleLowerCase('tr');
  const g = gorevler.find(x => x.id === idVeyaArama)
    ?? gorevler.find(x => !x.tamam && x.baslik.toLocaleLowerCase('tr').includes(q))
    ?? gorevler.find(x => x.baslik.toLocaleLowerCase('tr').includes(q));
  if (!g) return null;
  g.tamam = tamam ?? !g.tamam;
  gorevKaydet();
  yayinla(undefined, `${g.tamam ? 'Tamamlandı' : 'Yeniden açıldı'}: ${g.baslik}`);
  return g;
}

export function gorevSil(idVeyaArama: string): Gorev | null {
  const q = idVeyaArama.trim().toLocaleLowerCase('tr');
  const idx = gorevler.findIndex(x => x.id === idVeyaArama || x.baslik.toLocaleLowerCase('tr').includes(q));
  if (idx < 0) return null;
  const [silinen] = gorevler.splice(idx, 1);
  gorevKaydet();
  yayinla(undefined, `Görev silindi: ${silinen.baslik}`);
  return silinen;
}

export function promptIcinGorevler(): string {
  const acik = gorevListele().filter(g => !g.tamam);
  if (!acik.length) return '(Açık görev yok.)';
  return acik.map(g => `- [${g.id}] ${g.baslik}${g.oncelik === 'kritik' ? ' (KRİTİK)' : ''}${g.zaman ? ` · ${g.zaman}` : ''}`).join('\n');
}

// ---------------------------------------------------------------- SSE Yayını & Router

let notify: (e: object) => void = () => {};
export function initPc(broadcast: (e: object) => void) {
  notify = broadcast;
  calismaAlaniniHazirla();
  guncelCpuYuzde();
}

export async function pcDurumu() {
  return {
    sistem: await sistemDurumu(),
    gorevler: gorevListele(),
    dosyalar: dosyaListele(),
    uygulamalar: UYGULAMALAR.map(u => ({ id: u.id, ad: u.ad, ikon: u.ikon, web: !!u.url })),
  };
}

function yayinla(ek?: Record<string, unknown>, bildirim?: string) {
  pcDurumu()
    .then(durum => notify({ type: 'pc', ...durum, ...(bildirim ? { bildirim } : {}), ...ek }))
    .catch(() => {});
}

export function pcRouter() {
  const r = Router();

  r.get('/api/pc', async (_req, res) => {
    res.json(await pcDurumu());
  });

  r.get('/api/pc/sistem', async (_req, res) => {
    res.json(await sistemDurumu());
  });

  r.post('/api/pc/cihaz-telemetri', (req, res) => {
    const kayit = cihazTelemetriKaydet(req.body ?? {});
    if (!kayit) return res.status(400).json({ error: 'geçersiz cihaz telemetrisi' });
    res.json({ ok: true, sistem: kayit });
  });

  r.post('/api/pc/uygulama', (req, res) => {
    const hedef = String(req.body?.hedef ?? '').trim();
    if (!hedef) return res.status(400).json({ error: 'uygulama adı gerekli' });
    res.json(uygulamaAc(hedef));
  });

  r.post('/api/pc/gorev', (req, res) => {
    try {
      const g = gorevEkle(String(req.body?.baslik ?? ''), req.body?.oncelik, req.body?.zaman);
      res.json({ gorev: g, gorevler: gorevListele() });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || 'görev eklenemedi' });
    }
  });

  r.patch('/api/pc/gorev/:id', (req, res) => {
    const g = gorevGuncelle(req.params.id, typeof req.body?.tamam === 'boolean' ? req.body.tamam : undefined);
    if (!g) return res.status(404).json({ error: 'görev bulunamadı' });
    res.json({ gorev: g, gorevler: gorevListele() });
  });

  r.delete('/api/pc/gorev/:id', (req, res) => {
    const g = gorevSil(req.params.id);
    if (!g) return res.status(404).json({ error: 'görev bulunamadı' });
    res.json({ silinen: g, gorevler: gorevListele() });
  });

  r.get('/api/pc/dosya', (req, res) => {
    try {
      const yol = String(req.query.yol ?? '');
      if (!yol) return res.json(dosyaListele(String(req.query.klasor ?? '')));
      res.json(dosyaOku(yol));
    } catch (e: any) {
      res.status(400).json({ error: e?.message || 'dosya okunamadı' });
    }
  });

  r.post('/api/pc/dosya', (req, res) => {
    try {
      const d = dosyaYaz(String(req.body?.yol ?? ''), String(req.body?.icerik ?? ''));
      res.json({ dosya: d, dosyalar: dosyaListele() });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || 'dosya yazılamadı' });
    }
  });

  r.delete('/api/pc/dosya', (req, res) => {
    try {
      const ok = dosyaSil(String(req.query.yol ?? req.body?.yol ?? ''));
      res.json({ ok, dosyalar: dosyaListele() });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || 'dosya silinemedi' });
    }
  });

  return r;
}
