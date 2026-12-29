// 🔗 6. Gerçek Hayat Ekosistemi (Mail · Takvim · GitHub · PC Tek Beyinde)
// - E-Posta: imapflow + postal-mime ile gerçek Gmail/Outlook/IMAP gelen kutusu okuma, acil özet ve yanıt taslağı
// - Takvim: Canlı Google Calendar/Outlook iCal (.ics) beslemesi + yerel etkinlikler + boşluklara göre akıllı gün planı
// - GitHub: Canlı REST API (commit, açık issue/PR, depo durumu; varsayılan gorkem652/jarvis)
// - PC Köprüsü: Bağlı bilgisayar görev/dosya/donanım durumu
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ImapFlow } from 'imapflow';
import PostalMime from 'postal-mime';
import { CHAT_MODEL, MOCK, chatWithFallback, type ChatMessage } from './routellm.js';
import { dosyaListele, gorevListele, sistemDurumu } from './pc.js';

export interface EcoConfig {
  imapHost: string;
  imapPort: number;
  imapUser: string;
  imapPass: string;
  calendarIcsUrl: string;
  githubUser: string;
  githubRepo: string;
  githubToken: string;
  driveFolderUrl: string;
}

export interface CalendarEvent {
  id: string;
  baslik: string;
  baslangic: string; // ISO
  bitis?: string;
  konum?: string;
  kaynak: 'ics' | 'yerel';
}

export interface MailItem {
  uid: number;
  kimden: string;
  konu: string;
  tarih: string;
  okunmamis: boolean;
  ozet: string;
}

interface EcoStore {
  config: EcoConfig;
  localEvents: CalendarEvent[];
}

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const ECO_DOSYA = path.join(VERI_DIZIN, 'ecosystem.json');

const DEFAULT_CFG: EcoConfig = {
  imapHost: process.env.IMAP_HOST || 'imap.gmail.com',
  imapPort: Number(process.env.IMAP_PORT || 993),
  imapUser: process.env.IMAP_USER || '',
  imapPass: process.env.IMAP_PASS || '',
  calendarIcsUrl: process.env.CALENDAR_ICS_URL || '',
  githubUser: process.env.GITHUB_USER || 'gorkem652',
  githubRepo: process.env.GITHUB_REPO || 'gorkem652/jarvis',
  githubToken: process.env.GITHUB_TOKEN || '',
  driveFolderUrl: process.env.DRIVE_FOLDER_URL || '',
};

let store: EcoStore | null = null;
function yukle(): EcoStore {
  if (store) return store;
  try {
    if (fs.existsSync(ECO_DOSYA)) {
      const j = JSON.parse(fs.readFileSync(ECO_DOSYA, 'utf8'));
      store = {
        config: { ...DEFAULT_CFG, ...(j?.config || {}) },
        localEvents: Array.isArray(j?.localEvents) ? j.localEvents : [],
      };
      return store;
    }
  } catch {}
  store = { config: { ...DEFAULT_CFG }, localEvents: [] };
  return store;
}
function kaydet() {
  if (!store) return;
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(ECO_DOSYA, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

/** Güvenli ayar görünümü: şifre/token asla açık döndürülmez */
export function ekosistemAyarAl() {
  const c = yukle().config;
  return {
    imapHost: c.imapHost,
    imapPort: c.imapPort,
    imapUser: c.imapUser,
    imapPassVar: Boolean(c.imapPass),
    calendarIcsUrl: c.calendarIcsUrl ? '(bağlı)' : '',
    calendarIcsVar: Boolean(c.calendarIcsUrl),
    githubUser: c.githubUser,
    githubRepo: c.githubRepo,
    githubTokenVar: Boolean(c.githubToken),
    driveFolderUrl: c.driveFolderUrl,
  };
}

/** Sunucu içi yardımcı (HTTP'ye asla dönülmez): Code Studio GitHub push için */
export function githubKimlikAl(): { repo: string; token: string } {
  const c = yukle().config;
  return {
    repo: (c.githubRepo || 'gorkem652/jarvis').trim(),
    token: (c.githubToken || '').trim(),
  };
}

export function ekosistemAyarKaydet(patch: Partial<EcoConfig>) {
  const s = yukle();
  if (typeof patch.imapHost === 'string') s.config.imapHost = patch.imapHost.trim() || 'imap.gmail.com';
  if (patch.imapPort != null && Number.isFinite(Number(patch.imapPort))) s.config.imapPort = Number(patch.imapPort);
  if (typeof patch.imapUser === 'string') s.config.imapUser = patch.imapUser.trim();
  if (typeof patch.imapPass === 'string' && patch.imapPass.trim() && patch.imapPass !== '********') {
    s.config.imapPass = patch.imapPass.trim();
  }
  if (typeof patch.calendarIcsUrl === 'string' && patch.calendarIcsUrl !== '(bağlı)') {
    s.config.calendarIcsUrl = patch.calendarIcsUrl.trim();
  }
  if (typeof patch.githubUser === 'string') s.config.githubUser = patch.githubUser.trim() || 'gorkem652';
  if (typeof patch.githubRepo === 'string') s.config.githubRepo = patch.githubRepo.trim();
  if (typeof patch.githubToken === 'string' && patch.githubToken.trim() && patch.githubToken !== '********') {
    s.config.githubToken = patch.githubToken.trim();
  }
  if (typeof patch.driveFolderUrl === 'string') s.config.driveFolderUrl = patch.driveFolderUrl.trim();
  kaydet();
  return ekosistemAyarAl();
}

// ── 1) GERÇEK E-POSTA (IMAP: Gmail / Outlook / Özel) ──
export async function mailOku(limit = 8): Promise<{ ok: boolean; bagli: boolean; mesajlar: MailItem[]; hata?: string }> {
  const c = yukle().config;
  if (!c.imapUser || !c.imapPass) {
    return {
      ok: true,
      bagli: false,
      mesajlar: [],
      hata: 'E-posta bağlantısı için Ekosistem Ayarları’ndan Gmail/IMAP adresinizi ve Uygulama Şifrenizi girin.',
    };
  }
  const client = new ImapFlow({
    host: c.imapHost || 'imap.gmail.com',
    port: c.imapPort || 993,
    secure: true,
    auth: { user: c.imapUser, pass: c.imapPass },
    logger: false,
  });
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    const mesajlar: MailItem[] = [];
    try {
      const total = client.mailbox && typeof client.mailbox === 'object' ? (client.mailbox.exists || 0) : 0;
      if (total > 0) {
        const start = Math.max(1, total - Math.min(15, limit) + 1);
        for await (const msg of client.fetch(`${start}:${total}`, { uid: true, flags: true, envelope: true, source: true })) {
          let ozet = '';
          try {
            if (msg.source) {
              const parsed = await PostalMime.parse(msg.source);
              const txt = (parsed.text || '').replace(/\s+/g, ' ').trim();
              ozet = txt.slice(0, 220);
            }
          } catch {}
          const fromObj = msg.envelope?.from?.[0];
          const kimden = fromObj ? (fromObj.name ? `${fromObj.name} <${fromObj.address}>` : String(fromObj.address || '')) : 'Bilinmeyen';
          mesajlar.push({
            uid: msg.uid,
            kimden: kimden.slice(0, 80),
            konu: String(msg.envelope?.subject || '(Konusuz)').slice(0, 120),
            tarih: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : new Date().toISOString(),
            okunmamis: !msg.flags?.has('\\Seen'),
            ozet,
          });
        }
      }
    } finally {
      lock.release();
    }
    await client.logout().catch(() => {});
    mesajlar.reverse();
    return { ok: true, bagli: true, mesajlar };
  } catch (e: any) {
    try { await client.close(); } catch {}
    return { ok: false, bagli: false, mesajlar: [], hata: String(e?.message || e).slice(0, 180) };
  }
}

export async function mailTaslakUret(kimden: string, konu: string, icerik: string, talimat = 'Nazik, kısa ve profesyonel Türkçe yanıt taslağı yaz.'): Promise<string> {
  if (MOCK) return `Sayın ${kimden},\n\n"${konu}" konulu mesajınız için teşekkürler. Konuyu inceleyip en kısa sürede dönüş yapacağım.\n\nİyi çalışmalar,\nGörkem`;
  const msgs: ChatMessage[] = [
    { role: 'system', content: 'Sen Jarvis Mark VI profesyonel e-posta asistanısın. Sadece doğrudan gönderilmeye hazır temiz e-posta yanıt taslağını yaz.' },
    { role: 'user', content: `Gönderen: ${kimden}\nKonu: ${konu}\nGelen Mesaj Özeti: ${icerik}\nTalimat: ${talimat}` },
  ];
  const r = await chatWithFallback({ model: CHAT_MODEL, messages: msgs, max_tokens: 500, temperature: 0.35 });
  return String(r.choices?.[0]?.message?.content ?? '').trim();
}

// ── 2) TAKVİM (.ics Canlı Akış + Yerel Etkinlikler + Akıllı Planlama) ──
function parseIcsDate(val: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/.exec(val.trim());
  if (!m) return null;
  const [, Y, M, D, h = '09', min = '00', sec = '00', z = ''] = m;
  return `${Y}-${M}-${D}T${h}:${min}:${sec}${z || '+03:00'}`;
}

function parseIcs(raw: string): CalendarEvent[] {
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const out: CalendarEvent[] = [];
  const now = Date.now();
  const minMs = now - 24 * 3600_000;
  const maxMs = now + 21 * 86400_000;

  for (const b of blocks) {
    const endIdx = b.indexOf('END:VEVENT');
    const body = endIdx >= 0 ? b.slice(0, endIdx) : b;
    const pick = (k: string) => {
      const rx = new RegExp(`^${k}(?:;[^:]*)?:(.*)$`, 'm');
      return rx.exec(body)?.[1]?.trim() || '';
    };
    const dtStart = parseIcsDate(pick('DTSTART'));
    if (!dtStart) continue;
    const ms = Date.parse(dtStart);
    if (!Number.isFinite(ms) || ms < minMs || ms > maxMs) continue;
    out.push({
      id: pick('UID') || crypto.randomUUID(),
      baslik: pick('SUMMARY').replace(/\\,/g, ',').replace(/\\n/g, ' ') || 'Etkinlik',
      baslangic: dtStart,
      bitis: parseIcsDate(pick('DTEND')) || undefined,
      konum: pick('LOCATION') || undefined,
      kaynak: 'ics',
    });
  }
  return out;
}

export async function takvimGetir(): Promise<{ ok: boolean; icsBagli: boolean; etkinlikler: CalendarEvent[]; hata?: string }> {
  const s = yukle();
  let icsEvents: CalendarEvent[] = [];
  let hata: string | undefined;

  if (s.config.calendarIcsUrl) {
    try {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(s.config.calendarIcsUrl, { signal: ctl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      icsEvents = parseIcs(await r.text());
    } catch (e: any) {
      hata = `Takvim ICS okunamadı: ${String(e?.message || e).slice(0, 120)}`;
    }
  }

  const all = [...icsEvents, ...s.localEvents]
    .sort((a, b) => Date.parse(a.baslangic) - Date.parse(b.baslangic))
    .slice(0, 40);
  return { ok: true, icsBagli: Boolean(s.config.calendarIcsUrl), etkinlikler: all, hata };
}

export function takvimEtkinlikEkle(baslik: string, baslangic: string, konum?: string): CalendarEvent {
  const s = yukle();
  const ev: CalendarEvent = {
    id: crypto.randomUUID(),
    baslik: baslik.trim().slice(0, 100),
    baslangic: baslangic || new Date(Date.now() + 3600_000).toISOString(),
    konum: konum?.trim() || undefined,
    kaynak: 'yerel',
  };
  s.localEvents.push(ev);
  kaydet();
  return ev;
}

export function takvimEtkinlikSil(id: string): boolean {
  const s = yukle();
  const prev = s.localEvents.length;
  s.localEvents = s.localEvents.filter(e => e.id !== id);
  kaydet();
  return s.localEvents.length < prev;
}

export async function takvimAkilliPlanla(istek = 'Yarınki boşluklarıma göre verimli bir çalışma ve dinlenme planı çıkar.'): Promise<string> {
  const { etkinlikler } = await takvimGetir();
  const ozet = etkinlikler.slice(0, 15).map(e => `- ${e.baslangic}: ${e.baslik}${e.konum ? ` (${e.konum})` : ''}`).join('\n') || '(Henüz kayıtlı etkinlik yok)';
  if (MOCK) return `Demo Gün Planı:\n09:00-11:00 Derin Odak\n11:30-13:00 Proje / Ders\n15:00-16:30 Spor & Mola\nMevcut kayıtlar:\n${ozet}`;
  const r = await chatWithFallback({
    model: CHAT_MODEL,
    messages: [
      { role: 'system', content: 'Sen Jarvis Zaman Yönetimi Stratejistisin. Kullanıcının mevcut takvim etkinliklerine göre çakışmayan, saat saat net, uygulanabilir Türkçe gün planı oluştur.' },
      { role: 'user', content: `Bugün: ${new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}\nMevcut Etkinlikler:\n${ozet}\n\nİstek: ${istek}` },
    ],
    max_tokens: 900,
    temperature: 0.3,
  });
  return String(r.choices?.[0]?.message?.content ?? '').trim();
}

// ── 3) CANLI GITHUB KOMUTA MERKEZİ ──
export async function githubDurumAl() {
  const c = yukle().config;
  const repo = (c.githubRepo || 'gorkem652/jarvis').trim();
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'JarvisMarkVI',
  };
  if (c.githubToken) headers.Authorization = `Bearer ${c.githubToken}`;

  const get = async (url: string) => {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 5000);
    try {
      const r = await fetch(url, { headers, signal: ctl.signal });
      if (!r.ok) throw new Error(`GitHub HTTP ${r.status}`);
      return await r.json();
    } finally {
      clearTimeout(tm);
    }
  };

  try {
    const [repoInfo, commits, issues] = await Promise.all([
      get(`https://api.github.com/repos/${repo}`),
      get(`https://api.github.com/repos/${repo}/commits?per_page=8`),
      get(`https://api.github.com/repos/${repo}/issues?state=open&per_page=8`),
    ]);
    return {
      ok: true,
      repo: {
        ad: String(repoInfo.full_name || repo),
        aciklama: String(repoInfo.description || ''),
        yildiz: Number(repoInfo.stargazers_count || 0),
        dal: String(repoInfo.default_branch || 'main'),
        guncellendi: String(repoInfo.pushed_at || ''),
        url: String(repoInfo.html_url || `https://github.com/${repo}`),
      },
      commitler: Array.isArray(commits)
        ? commits.slice(0, 8).map((cm: any) => ({
            sha: String(cm.sha || '').slice(0, 7),
            mesaj: String(cm.commit?.message || '').split('\n')[0].slice(0, 95),
            yazar: String(cm.commit?.author?.name || ''),
            tarih: String(cm.commit?.author?.date || ''),
          }))
        : [],
      sorunlar: Array.isArray(issues)
        ? issues.slice(0, 8).map((is: any) => ({
            no: Number(is.number || 0),
            baslik: String(is.title || '').slice(0, 90),
            pr: Boolean(is.pull_request),
            url: String(is.html_url || ''),
          }))
        : [],
    };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 160), repo: null, commitler: [], sorunlar: [] };
  }
}

// ── 4) BİRLEŞİK EKOSİSTEM ÖZETİ (Mail + Takvim + GitHub + PC) ──
export async function ekosistemGenelDurum() {
  const [takvim, github, sistem] = await Promise.all([
    takvimGetir(),
    githubDurumAl(),
    sistemDurumu().catch(() => null),
  ]);
  const gorevler = gorevListele();
  const dosyalar = (() => {
    try { return dosyaListele('').ogeler; } catch { return []; }
  })();
  const ayar = ekosistemAyarAl();
  return {
    ok: true,
    ayar,
    takvim,
    github,
    pc: {
      sistem,
      acikGorev: gorevler.filter(g => !g.tamam).length,
      dosyaSayisi: dosyalar.length,
      sonDosyalar: dosyalar.slice(0, 8),
    },
  };
}
