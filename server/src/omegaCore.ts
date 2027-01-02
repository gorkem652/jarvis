// 🌌 J.A.R.V.I.S. OMEGA CORE — MCP Client · Sosyal Nabız Radarı · Bilgi Grafiği RAG · S-Pen Co-Draw
//   · Özel Karakter Odası · YouTube Video Quiz · 3B WebGL Oyun Motoru · Life OS Zaman Çizelgesi
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { guvenliGenelUrl, webAra, webSayfaOku } from './mcp.js';
import { getMemory, memoryForPrompt } from './profile.js';
import { yedekSohbetModelleri } from './providers.js';
import {
  CHAT_MODEL,
  MOCK,
  PHOTO_MODEL,
  PROVIDER,
  RouteLLMError,
  modelBozukIsaretle,
  modelBozukMu,
  routellmStream,
  type ChatMessage,
} from './routellm.js';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const MCP_DOSYA = path.join(VERI_DIZIN, 'omega_mcp.json');
const DOCS_DOSYA = path.join(VERI_DIZIN, 'omega_docs.json');
const PERSONAS_DOSYA = path.join(VERI_DIZIN, 'omega_personas.json');
const LIFEOS_DOSYA = path.join(VERI_DIZIN, 'omega_lifeos.json');

function readJson<T>(file: string, fallback: T): T {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {}
  return fallback;
}
function writeJson(file: string, data: unknown) {
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch {}
}

async function omegaLlm(
  messages: ChatMessage[],
  opts?: { maxTokens?: number; temp?: number; fast?: boolean; vision?: boolean },
): Promise<string> {
  const base = opts?.vision ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [base, ...yedekSohbetModelleri(PROVIDER, base)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: opts?.maxTokens ?? 1800,
        temperature: opts?.temp ?? 0.3,
        ...(opts?.fast ? { reasoning_effort: 'minimal' } : {}),
      });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Yapay zekâ yanıtı alınamadı.');
}

// ════════════════════════════════════════════════════════════════
// #1 🔌 EVRENSEL MCP (MODEL CONTEXT PROTOCOL) İSTEMCİSİ
// ════════════════════════════════════════════════════════════════
export interface McpServerEntry {
  id: string;
  ad: string;
  url: string;
  authHeader?: string;
  araclar: { name: string; description: string; inputSchema?: Record<string, unknown> }[];
  sonTest?: string;
  durum: 'hazir' | 'bagli' | 'hata';
}

export function mcpSunuculariAl(): McpServerEntry[] {
  return readJson<McpServerEntry[]>(MCP_DOSYA, [
    {
      id: 'mcp-fetch-demo',
      ad: 'Örnek Remote MCP (Streamable HTTP)',
      url: 'https://remote.mcpservers.org/fetch/mcp',
      araclar: [],
      durum: 'hazir',
    },
  ]);
}

async function mcpRpc(url: string, method: string, params: Record<string, unknown>, authHeader?: string) {
  const safe = guvenliGenelUrl(url);
  if (!safe) throw new Error('Geçersiz MCP URL (yalnızca genel HTTPS/HTTP).');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (authHeader?.trim()) headers.Authorization = authHeader.trim();
  const res = await fetch(safe.href, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    signal: AbortSignal.timeout(12_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}: ${text.slice(0, 180)}`);
  // Streamable HTTP MCP sunucuları JSON veya SSE "data: {...}" döndürebilir
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    const j = JSON.parse(trimmed);
    if (j.error) throw new Error(j.error.message || JSON.stringify(j.error));
    return j.result;
  }
  const lines = trimmed.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim());
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const j = JSON.parse(lines[i]);
      if (j.error) throw new Error(j.error.message || 'MCP hatası');
      if (j.result !== undefined) return j.result;
    } catch {}
  }
  return { raw: trimmed.slice(0, 600) };
}

export async function mcpSunucuEkleVeKesfet(opts: { ad: string; url: string; authHeader?: string }) {
  const list = mcpSunuculariAl();
  const url = opts.url.trim();
  const ad = opts.ad.trim().slice(0, 50) || new URL(url).hostname;
  let araclar: McpServerEntry['araclar'] = [];
  let durum: McpServerEntry['durum'] = 'hata';
  let hata = '';
  try {
    await mcpRpc(url, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'JARVIS-Omega', version: '10.1.0' },
    }, opts.authHeader).catch(() => {});
    const res = await mcpRpc(url, 'tools/list', {}, opts.authHeader);
    const rawTools = Array.isArray(res?.tools) ? res.tools : [];
    araclar = rawTools.slice(0, 40).map((t: any) => ({
      name: String(t.name || ''),
      description: String(t.description || '').slice(0, 180),
      inputSchema: t.inputSchema,
    })).filter((t: any) => t.name);
    durum = 'bagli';
  } catch (e: any) {
    hata = String(e?.message || e);
  }
  const entry: McpServerEntry = {
    id: `mcp-${crypto.randomUUID().slice(0, 8)}`,
    ad,
    url,
    ...(opts.authHeader?.trim() ? { authHeader: opts.authHeader.trim() } : {}),
    araclar,
    sonTest: new Date().toISOString(),
    durum,
  };
  const next = [entry, ...list.filter(x => x.url !== url)].slice(0, 20);
  writeJson(MCP_DOSYA, next);
  return { ok: durum === 'bagli', sunucu: entry, sunucular: next, hata };
}

export async function mcpAracCagir(opts: { serverId: string; toolName: string; args?: Record<string, unknown> }) {
  const srv = mcpSunuculariAl().find(s => s.id === opts.serverId);
  if (!srv) throw new Error('MCP sunucusu bulunamadı.');
  const result = await mcpRpc(srv.url, 'tools/call', {
    name: opts.toolName,
    arguments: opts.args || {},
  }, srv.authHeader);
  return { ok: true, sunucu: srv.ad, arac: opts.toolName, sonuc: result };
}

export function mcpSunucuSil(id: string): McpServerEntry[] {
  const next = mcpSunuculariAl().filter(s => s.id !== id);
  writeJson(MCP_DOSYA, next);
  return next;
}

// ════════════════════════════════════════════════════════════════
// #3 📡 SOSYAL NABIZ & VİRAL İSTİHBARAT RADARI (HN · Reddit · Polymarket · Web)
// ════════════════════════════════════════════════════════════════
export async function sosyalNabizTara(konu: string) {
  const q = konu.trim().slice(0, 140);
  const kaynaklar: { platform: string; baslik: string; url: string; skor: string; ozet: string }[] = [];

  const jobs = [
    // 1) Hacker News Algolia API
    fetch(`https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=5`, {
      signal: AbortSignal.timeout(7_000),
    })
      .then(r => r.json())
      .then((d: any) => {
        for (const h of (d?.hits || []).slice(0, 5)) {
          kaynaklar.push({
            platform: 'Hacker News',
            baslik: String(h.title || '').slice(0, 120),
            url: String(h.url || `https://news.ycombinator.com/item?id=${h.objectID}`),
            skor: `${h.points ?? 0} puan · ${h.num_comments ?? 0} yorum`,
            ozet: String(h.story_text || h.title || '').slice(0, 180),
          });
        }
      })
      .catch(() => {}),
    // 2) Reddit public JSON search
    fetch(`https://www.reddit.com/search.json?q=${encodeURIComponent(q)}&sort=hot&limit=5`, {
      headers: { 'User-Agent': 'JARVIS-Omega-Radar/1.0' },
      signal: AbortSignal.timeout(7_000),
    })
      .then(r => r.json())
      .then((d: any) => {
        for (const c of (d?.data?.children || []).slice(0, 5)) {
          const p = c?.data;
          if (!p?.title) continue;
          kaynaklar.push({
            platform: `Reddit r/${p.subreddit || 'all'}`,
            baslik: String(p.title).slice(0, 120),
            url: `https://reddit.com${p.permalink || ''}`,
            skor: `${p.ups ?? 0} oy · ${p.num_comments ?? 0} yorum`,
            ozet: String(p.selftext || p.title).slice(0, 180),
          });
        }
      })
      .catch(() => {}),
    // 3) Polymarket live prediction markets
    fetch(`https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=6&search=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(7_000),
    })
      .then(r => r.json())
      .then((arr: any) => {
        if (!Array.isArray(arr)) return;
        for (const m of arr.slice(0, 4)) {
          if (!m?.question) continue;
          kaynaklar.push({
            platform: 'Polymarket',
            baslik: String(m.question).slice(0, 120),
            url: `https://polymarket.com/event/${m.slug || ''}`,
            skor: m.volume ? `Hacim $${Math.round(Number(m.volume)).toLocaleString('en-US')}` : 'Tahmin Piyasası',
            ozet: `Olasılık: ${String(m.outcomePrices || 'canlı').slice(0, 80)}`,
          });
        }
      })
      .catch(() => {}),
    // 4) Canlı Web / X / YouTube izleri
    webAra(`${q} reddit OR twitter OR youtube tartışma 2026 2027`, 4)
      .then(hits => {
        for (const h of hits) {
          kaynaklar.push({
            platform: 'Web & Sosyal',
            baslik: h.baslik.slice(0, 120),
            url: h.url,
            skor: 'Canlı Web',
            ozet: h.ozet.slice(0, 180),
          });
        }
      })
      .catch(() => {}),
  ];
  await Promise.all(jobs);

  if (MOCK) {
    return {
      ok: true,
      konu: q,
      duygu: { pozitif: 58, notr: 26, negatif: 16 },
      viralSkor: 84,
      ozet: `"${q}" hakkında ${kaynaklar.length} canlı sosyal sinyal tarandı (Demo sentezi).`,
      anaTemalar: ['Yüksek topluluk ilgisi', 'Fiyat/performans tartışması', 'Yeni sürüm beklentisi'],
      kaynaklar,
      konusma: `${q} konusunda ${kaynaklar.length} canlı sosyal kaynak tarandı efendim.`,
    };
  }

  const veriMetni = kaynaklar.slice(0, 14)
    .map((k, i) => `${i + 1}. [${k.platform}] ${k.baslik} (${k.skor}) — ${k.ozet}`)
    .join('\n') || 'Doğrudan kaynak kısıtlı; genel güncel bilgiyle analiz et.';

  const raw = await omegaLlm([
    {
      role: 'system',
      content: `Sen J.A.R.V.I.S. Sosyal Nabız & Viral İstihbarat analistisin. Çoklu platform verisini sentezleyip SADECE geçerli JSON döndür:
{
  "duygu": { "pozitif": 55, "notr": 30, "negatif": 15 },
  "viralSkor": 82,
  "ozet": "3-4 vurucu Türkçe cümleyle insanların gerçekte ne düşündüğü ve trendin yönü.",
  "anaTemalar": ["Tema 1", "Tema 2", "Tema 3", "Tema 4"],
  "firsatVeyaRisk": "Tek net çıkarım / fırsat veya uyarı.",
  "konusma": "Sesle okunacak 2 kısa Türkçe cümle (efendim hitabıyla)."
}`,
    },
    { role: 'user', content: `Konu: ${q}\n\n[CANLI PLATFORM VERİLERİ]\n${veriMetni}` },
  ], { maxTokens: 700, temp: 0.25, fast: true });

  const parsed = (extractJson(raw) || {}) as Record<string, any>;
  return {
    ok: true,
    konu: q,
    duygu: {
      pozitif: Math.max(0, Math.min(100, Number(parsed?.duygu?.pozitif) || 50)),
      notr: Math.max(0, Math.min(100, Number(parsed?.duygu?.notr) || 30)),
      negatif: Math.max(0, Math.min(100, Number(parsed?.duygu?.negatif) || 20)),
    },
    viralSkor: Math.max(10, Math.min(100, Number(parsed?.viralSkor) || 74)),
    ozet: String(parsed.ozet || raw.slice(0, 320)),
    anaTemalar: Array.isArray(parsed.anaTemalar) ? parsed.anaTemalar.map(String).slice(0, 5) : [],
    firsatVeyaRisk: String(parsed.firsatVeyaRisk || ''),
    kaynaklar,
    konusma: String(parsed.konusma || `${q} için sosyal nabız analizi hazır efendim.`),
  };
}

// ════════════════════════════════════════════════════════════════
// #4 🗂️ KİŞİSEL BİLGİ GRAFİĞİ & BELGE SOHBETİ (RAG + GRAPH)
// ════════════════════════════════════════════════════════════════
export interface OmegaDoc {
  id: string;
  baslik: string;
  tur: 'not' | 'pdf' | 'kod' | 'web';
  icerik: string;
  kavramlar: string[];
  tarih: string;
}

function kavramCikar(metin: string): string[] {
  const stop = new Set(['ve', 'ile', 'bir', 'bu', 'da', 'de', 'için', 'olarak', 'olan', 'gibi', 'ama', 'fakat', 'the', 'and', 'for', 'with', 'that', 'this', 'from']);
  const freq = new Map<string, number>();
  for (const w of metin.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9\s-]/gi, ' ').split(/\s+/)) {
    if (w.length < 4 || stop.has(w) || /^\d+$/.test(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k]) => k);
}

export function belgeleriListele() {
  const docs = readJson<OmegaDoc[]>(DOCS_DOSYA, []);
  const dugumler: { id: string; etiket: string; tur: 'doc' | 'kavram' }[] = [];
  const baglar: { kaynak: string; hedef: string }[] = [];
  const kavramMap = new Map<string, string>();
  for (const d of docs) {
    dugumler.push({ id: d.id, etiket: d.baslik.slice(0, 26), tur: 'doc' });
    for (const k of d.kavramlar.slice(0, 6)) {
      if (!kavramMap.has(k)) {
        const kid = `k-${k}`;
        kavramMap.set(k, kid);
        dugumler.push({ id: kid, etiket: k, tur: 'kavram' });
      }
      baglar.push({ kaynak: d.id, hedef: kavramMap.get(k)! });
    }
  }
  return { belgeler: docs.map(d => ({ ...d, icerik: d.icerik.slice(0, 240), boyut: d.icerik.length })), graf: { dugumler, baglar } };
}

export async function belgeEkle(opts: { baslik: string; icerik?: string; url?: string; tur?: OmegaDoc['tur'] }) {
  let icerik = String(opts.icerik || '').trim();
  let baslik = String(opts.baslik || '').trim();
  let tur: OmegaDoc['tur'] = opts.tur || 'not';

  if (opts.url?.trim() && !icerik) {
    const sayfa = await webSayfaOku(opts.url.trim());
    if (!sayfa.ok) throw new Error(sayfa.hata || 'URL okunamadı.');
    icerik = sayfa.metin;
    baslik = baslik || sayfa.baslik || opts.url.trim();
    tur = 'web';
  }
  if (!icerik) throw new Error('Belge içeriği boş.');
  const doc: OmegaDoc = {
    id: `doc-${crypto.randomUUID().slice(0, 8)}`,
    baslik: (baslik || 'Adsız Belge').slice(0, 90),
    tur,
    icerik: icerik.slice(0, 60_000),
    kavramlar: kavramCikar(`${baslik} ${icerik}`),
    tarih: new Date().toISOString(),
  };
  const docs = [doc, ...readJson<OmegaDoc[]>(DOCS_DOSYA, [])].slice(0, 30);
  writeJson(DOCS_DOSYA, docs);
  return { ok: true, belge: doc, ...belgeleriListele() };
}

export function belgeSil(id: string) {
  const docs = readJson<OmegaDoc[]>(DOCS_DOSYA, []).filter(d => d.id !== id);
  writeJson(DOCS_DOSYA, docs);
  return { ok: true, ...belgeleriListele() };
}

export async function belgelereSor(soru: string) {
  const q = soru.trim().slice(0, 500);
  const docs = readJson<OmegaDoc[]>(DOCS_DOSYA, []);
  if (!docs.length) throw new Error('Önce en az bir belge, not veya URL ekleyin.');
  const terimler = q.toLocaleLowerCase('tr').split(/\s+/).filter(w => w.length >= 3);

  const parcalar: { baslik: string; metin: string; skor: number }[] = [];
  for (const d of docs) {
    const chunks = d.icerik.match(/[\s\S]{1,700}/g) || [d.icerik];
    for (const ch of chunks) {
      const low = ch.toLocaleLowerCase('tr');
      let skor = 0;
      for (const t of terimler) if (low.includes(t)) skor += 2;
      if (d.baslik.toLocaleLowerCase('tr').includes(terimler[0] || '')) skor += 3;
      parcalar.push({ baslik: d.baslik, metin: ch.trim(), skor });
    }
  }
  const enIyi = parcalar.sort((a, b) => b.skor - a.skor).slice(0, 6);
  const baglam = enIyi.map((p, i) => `[Kaynak ${i + 1}: ${p.baslik}]\n${p.metin}`).join('\n\n');

  if (MOCK) {
    return {
      ok: true,
      yanit: `Demo RAG yanıtı: "${enIyi[0]?.baslik}" belgesinden ilgili bölüm bulundu.`,
      kaynaklar: [...new Set(enIyi.map(p => p.baslik))],
    };
  }
  const yanit = await omegaLlm([
    {
      role: 'system',
      content: 'Sen J.A.R.V.I.S. Kişisel Bilgi Grafiği asistanısın. YALNIZCA verilen belge parçalarına dayanarak net, kaynak gösteren Türkçe yanıt ver ([Kaynak adı] biçiminde).',
    },
    { role: 'user', content: `Soru: ${q}\n\n${baglam}` },
  ], { maxTokens: 700, temp: 0.2, fast: true });

  return { ok: true, yanit, kaynaklar: [...new Set(enIyi.map(p => p.baslik))] };
}

// ════════════════════════════════════════════════════════════════
// #7 ✏️ CANLI S-PEN ORTAK ÇİZİM & İŞARETÇİ (AI CO-DRAW ANNOTATIONS)
// ════════════════════════════════════════════════════════════════
export async function canliOrtakCizimAnaliz(opts: { imageBase64: string; hedef?: string }) {
  const hedef = String(opts.hedef || 'Çizimimi incele, hataları veya sıradaki adımı ok ve dairelerle göster.').slice(0, 400);
  if (MOCK) {
    return {
      ok: true,
      yorum: 'Demo ortak çizim: Merkez bileşeni işaretledim efendim.',
      adimlar: ['Ana bloğu bağla', 'Eksik etiketi tamamla'],
      sekiller: [
        { tip: 'daire', x: 500, y: 460, r: 95, renk: '#38bdf8', etiket: 'Odak Bölge' },
        { tip: 'ok', x1: 260, y1: 300, x2: 430, y2: 420, renk: '#fbbf24', etiket: 'Buraya bağla' },
      ],
    };
  }
  const clean = opts.imageBase64.replace(/^data:[^;]+;base64,/, '');
  const raw = await omegaLlm([
    {
      role: 'system',
      content: `Sen Iron Man'deki J.A.R.V.I.S.'in canlı S-Pen ortak çizim koçusun. Kullanıcının çizdiği şema, geometri, devre veya arayüz taslağına bakıp 0-1000 koordinatlarında canlı oklar, daireler ve etiketler üret.
SADECE geçerli JSON döndür:
{
  "yorum": "1-2 kısa, motive edici sesli Türkçe açıklama (efendim hitabıyla).",
  "adimlar": ["Sıradaki adım 1", "Sıradaki adım 2", "Sıradaki adım 3"],
  "sekiller": [
    { "tip": "daire", "x": 500, "y": 400, "r": 80, "renk": "#38bdf8", "etiket": "Kısa not" },
    { "tip": "ok", "x1": 220, "y1": 280, "x2": 440, "y2": 390, "renk": "#fbbf24", "etiket": "Buraya ekle" },
    { "tip": "kutu", "x": 600, "y": 520, "w": 180, "h": 110, "renk": "#4ade80", "etiket": "İyi alan" }
  ]
}`,
    },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${clean}` } },
        { type: 'text', text: hedef },
      ],
    },
  ], { maxTokens: 700, temp: 0.25, fast: true, vision: true });

  const parsed = (extractJson(raw) || {}) as Record<string, any>;
  return {
    ok: true,
    yorum: String(parsed.yorum || raw.slice(0, 240)),
    adimlar: Array.isArray(parsed.adimlar) ? parsed.adimlar.map(String).slice(0, 5) : [],
    sekiller: Array.isArray(parsed.sekiller) ? parsed.sekiller.slice(0, 8) : [],
  };
}

// ════════════════════════════════════════════════════════════════
// #11 🎙️ ÖZEL KARAKTER & SES STÜDYOSU (ÇOKLU KARAKTER ODASI)
// ════════════════════════════════════════════════════════════════
export interface PersonaItem {
  id: string;
  ad: string;
  ikon: string;
  renk: string;
  sesPerde: number;
  sesHiz: number;
  rol: string;
  aktif: boolean;
}

const VARSAYILAN_PERSONALAR: PersonaItem[] = [
  { id: 'p-jarvis', ad: 'J.A.R.V.I.S.', ikon: '🤖', renk: '#38bdf8', sesPerde: 0.85, sesHiz: 1.08, rol: 'Soğukkanlı, kibar, süper zeki baş mühendis ve stratejist ("efendim" hitabı).', aktif: true },
  { id: 'p-friday', ad: 'F.R.I.D.A.Y.', ikon: '⚡', renk: '#f472b6', sesPerde: 1.18, sesHiz: 1.12, rol: 'Hızlı, pratik, enerjik ve yaratıcı taktik asistanı.', aktif: true },
  { id: 'p-ultron', ad: 'ULTRON (Şeytanın Avukatı)', ikon: '🔴', renk: '#f87171', sesPerde: 0.65, sesHiz: 0.96, rol: 'Sert, eleştirel, tüm zayıf noktaları acımasızca bulan mantık motoru (zararsız, yapıcı eleştiri).', aktif: true },
  { id: 'p-sherlock', ad: 'Sherlock Holmes', ikon: '🕵️', renk: '#fbbf24', sesPerde: 0.92, sesHiz: 1.1, rol: 'Tümdengelim ustası; gizli ayrıntıları ve olasılıkları keskin biçimde ortaya koyar.', aktif: false },
  { id: 'p-einstein', ad: 'Albert Einstein', ikon: '🧬', renk: '#a78bfa', sesPerde: 0.88, sesHiz: 1.0, rol: 'Fizik, sezgi ve düşünce deneyleriyle karmaşık fikirleri basitleştiren bilim insanı.', aktif: false },
];

export function personalariAl(): PersonaItem[] {
  const saved = readJson<PersonaItem[]>(PERSONAS_DOSYA, []);
  return saved.length ? saved : VARSAYILAN_PERSONALAR;
}

export function personaEkle(p: Omit<PersonaItem, 'id'>): PersonaItem[] {
  const list = personalariAl();
  const next: PersonaItem[] = [
    ...list,
    {
      id: `p-${crypto.randomUUID().slice(0, 8)}`,
      ad: p.ad.trim().slice(0, 32),
      ikon: (p.ikon || '🎭').slice(0, 4),
      renk: p.renk || '#38bdf8',
      sesPerde: Math.max(0.5, Math.min(1.6, Number(p.sesPerde) || 1.0)),
      sesHiz: Math.max(0.8, Math.min(1.4, Number(p.sesHiz) || 1.05)),
      rol: p.rol.trim().slice(0, 260),
      aktif: p.aktif ?? true,
    },
  ];
  writeJson(PERSONAS_DOSYA, next);
  return next;
}

export function personaDurumDegistir(id: string, aktif: boolean): PersonaItem[] {
  const next = personalariAl().map(p => (p.id === id ? { ...p, aktif } : p));
  writeJson(PERSONAS_DOSYA, next);
  return next;
}

export function personaSil(id: string): PersonaItem[] {
  const next = personalariAl().filter(p => p.id !== id);
  writeJson(PERSONAS_DOSYA, next.length ? next : VARSAYILAN_PERSONALAR);
  return personalariAl();
}

export async function karakterOdasiKonus(konu: string) {
  const aktifler = personalariAl().filter(p => p.aktif).slice(0, 4);
  if (!aktifler.length) throw new Error('En az 1 karakteri aktif edin.');
  if (MOCK) {
    return {
      ok: true,
      diyalog: aktifler.map(p => ({
        id: p.id, ad: p.ad, ikon: p.ikon, renk: p.renk, sesPerde: p.sesPerde, sesHiz: p.sesHiz,
        soz: `${p.ad} olarak "${konu}" konusunda görüşüm hazır.`,
      })),
    };
  }
  const karakterListesi = aktifler.map(p => `- ${p.ad} (${p.id}): ${p.rol}`).join('\n');
  const raw = await omegaLlm([
    {
      role: 'system',
      content: `Aşağıdaki karakterler aynı odada Görkem'in sorusunu canlı tartışıyor. Her karakter kendi üslubuyla 1-2 kısa, vurucu, birbiriyle paslaşan Türkçe cümle söylesin.
Karakterler:
${karakterListesi}

SADECE geçerli JSON döndür:
{ "diyalog": [ { "id": "p-...", "soz": "..." } ], "sentez": "Tek cümlelik ortak sonuç" }`,
    },
    { role: 'user', content: konu.trim().slice(0, 500) },
  ], { maxTokens: 900, temp: 0.55, fast: true });

  const parsed = (extractJson(raw) || {}) as Record<string, any>;
  const map = new Map(aktifler.map(p => [p.id, p]));
  const diyalog = (Array.isArray(parsed.diyalog) ? parsed.diyalog : [])
    .map((d: any, idx: number) => {
      const p = map.get(String(d?.id || '')) || aktifler[idx % aktifler.length];
      return {
        id: p.id,
        ad: p.ad,
        ikon: p.ikon,
        renk: p.renk,
        sesPerde: p.sesPerde,
        sesHiz: p.sesHiz,
        soz: String(d?.soz || '').replace(/[*#`]/g, '').trim(),
      };
    })
    .filter((x: any) => x.soz);

  return { ok: true, diyalog, sentez: String(parsed.sentez || '') };
}

// ════════════════════════════════════════════════════════════════
// #12 🎬 YOUTUBE / DERS VİDEOSU → ZAMAN DAMGALI ÖZET + QUİZ
// ════════════════════════════════════════════════════════════════
function ytIdCikar(url: string): string | null {
  const m = /(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{11})/.exec(url);
  return m ? m[1] : null;
}

export async function youtubeVideoQuiz(urlOrQuery: string) {
  const rawInput = urlOrQuery.trim();
  const vid = ytIdCikar(rawInput);
  let baslik = rawInput;
  let kanal = '';
  let baglam = '';

  if (vid) {
    // 1) oEmbed meta bilgisi
    try {
      const oe = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`, {
        signal: AbortSignal.timeout(6_000),
      });
      if (oe.ok) {
        const j: any = await oe.json();
        baslik = String(j.title || baslik);
        kanal = String(j.author_name || '');
      }
    } catch {}
    // 2) Sayfa açıklaması / altyazı izi
    try {
      const pg = await fetch(`https://www.youtube.com/watch?v=${vid}`, {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8' },
        signal: AbortSignal.timeout(8_000),
      });
      if (pg.ok) {
        const html = await pg.text();
        const descM = /"shortDescription":"((?:[^"\\]|\\.)*)"/.exec(html);
        if (descM) {
          baglam += 'Açıklama: ' + descM[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').slice(0, 2600) + '\n';
        }
        const capM = /"captionTracks":\[\{"baseUrl":"([^"]+)"/.exec(html);
        if (capM) {
          const capUrl = capM[1].replace(/\\u0026/g, '&');
          const cr = await fetch(capUrl, { signal: AbortSignal.timeout(6_000) });
          if (cr.ok) {
            const xml = await cr.text();
            const cleanCap = xml.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
            if (cleanCap) baglam += 'Altyazı: ' + cleanCap.slice(0, 4500);
          }
        }
      }
    } catch {}
  } else {
    const hits = await webAra(`${rawInput} youtube özet ders`, 3).catch(() => []);
    baglam = hits.map(h => `${h.baslik}: ${h.ozet}`).join('\n');
  }

  if (MOCK) {
    return {
      ok: true,
      videoId: vid,
      baslik,
      kanal,
      ozet: `"${baslik}" videosu için demo özet ve etkileşimli sınav hazırlandı.`,
      bolumler: [
        { zaman: '00:00', baslik: 'Giriş & Temel Kavram', not: 'Konunun ana çerçevesi.' },
        { zaman: '03:30', baslik: 'Uygulamalı Örnek', not: 'Adım adım çözüm.' },
      ],
      quiz: [
        { soru: `${baslik} konusunun temel amacı nedir?`, secenekler: ['Hızlı kavrama', 'Rastgele işlem', 'Sadece teorik bilgi', 'Hiçbiri'], dogru: 0, aciklama: 'Video pratik kavramaya odaklanır.' },
      ],
    };
  }

  const raw = await omegaLlm([
    {
      role: 'system',
      content: `Sen J.A.R.V.I.S. Video Öğrenme & Quiz Motorusun. Verilen YouTube videosu bilgisi/altyazısından zaman damgalı bölüm özetleri ve 4 soruluk etkileşimli test üret.
SADECE geçerli JSON döndür:
{
  "ozet": "3 cümlelik net Türkçe özet",
  "bolumler": [
    { "zaman": "00:00", "baslik": "Bölüm adı", "not": "1-2 kısa cümle" }
  ],
  "quiz": [
    { "soru": "Soru metni?", "secenekler": ["A", "B", "C", "D"], "dogru": 0, "aciklama": "Neden doğru?" }
  ]
}`,
    },
    { role: 'user', content: `Video: ${baslik}${kanal ? ` (${kanal})` : ''}\n\n${baglam || 'Konu başlığından eğitim amaçlı kapsamlı özet ve quiz hazırla.'}` },
  ], { maxTokens: 1300, temp: 0.25, fast: true });

  const parsed = (extractJson(raw) || {}) as Record<string, any>;
  return {
    ok: true,
    videoId: vid,
    baslik,
    kanal,
    ozet: String(parsed.ozet || raw.slice(0, 320)),
    bolumler: Array.isArray(parsed.bolumler) ? parsed.bolumler.slice(0, 8) : [],
    quiz: Array.isArray(parsed.quiz) ? parsed.quiz.slice(0, 5) : [],
  };
}

// ════════════════════════════════════════════════════════════════
// #17 🕹️ TEK CÜMLEYLE 3B WEBGL OYUN MOTORU (THREE.JS + DOKUNMATİK KUMANDA)
// ════════════════════════════════════════════════════════════════
export async function oyun3BUret(istek: string) {
  const q = istek.trim().slice(0, 500);
  if (MOCK) {
    return {
      ok: true,
      baslik: 'Neon Asteroid Savunma 3B (Demo)',
      kontroller: 'Sol/Sağ dokunmatik oklar + Ateş butonu',
      html: `<!doctype html><html><body style="margin:0;background:#040814;color:#7ee7ff;font-family:sans-serif;display:grid;place-items:center;height:100vh"><h2>🎮 ${q} (Gerçek API anahtarıyla tam 3B Three.js oyun üretilir)</h2></body></html>`,
    };
  }

  const raw = await omegaLlm([
    {
      role: 'system',
      content: `Sen J.A.R.V.I.S. 3B WebGL Oyun Motorusun. Kullanıcının tek cümlelik isteğinden ANINDA OYNANABİLİR, tek dosya HTML5 + Three.js (CDN: https://unpkg.com/three@0.160.0/build/three.min.js) 3B mini oyun üret.
ZORUNLU KURALLAR:
- Koyu neon/cyberpunk uzay veya Stark temalı, 60 FPS akıcı, gerçek 3B kamera, ışık, skor, can/süre, yeniden başlat butonu olsun.
- SAMSUNG TABLET DOKUNMATİK KUMANDA ZORUNLU: Ekranın altında büyük şeffaf dokunmatik yön/aksiyon butonları (touchstart/pointerdown destekli) VE klavye ok/WASD + Space çalışsın.
- Dışarıdan görsel/ses dosyası YÜKLEME — her şey prosedürel 3B geometri + Web Audio efektleriyle çalışsın.
- SADECE <!doctype html>...</html> tam HTML kodunu döndür (markdown veya açıklama yazma).`,
    },
    { role: 'user', content: `3B Oyun İsteği: ${q}` },
  ], { maxTokens: 3200, temp: 0.45 });

  let html = raw.replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const idx = html.search(/<!doctype\s+html|<html/i);
  if (idx > 0) html = html.slice(idx);
  const titleM = /<title>([^<]+)<\/title>/i.exec(html);
  return {
    ok: true,
    baslik: (titleM?.[1] || q.slice(0, 42)).trim(),
    kontroller: 'Dokunmatik alt kumanda · Klavye WASD/Oklar + Boşluk',
    html,
  };
}

// ════════════════════════════════════════════════════════════════
// #24 ⏱️ LIFE OS · GÜNLÜK YAŞAM ZAMAN ÇİZELGESİ & OTOMATİK GÜNLÜK
// ════════════════════════════════════════════════════════════════
export interface LifeOsEntry {
  id: string;
  saat: string;
  kategori: 'basari' | 'ogrenme' | 'hedef' | 'not';
  metin: string;
  enerji: number;
  tarihGun: string;
}

function bugunTr(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
}

export function lifeOsKayitEkle(opts: { metin: string; kategori?: LifeOsEntry['kategori']; enerji?: number }) {
  const list = readJson<LifeOsEntry[]>(LIFEOS_DOSYA, []);
  const item: LifeOsEntry = {
    id: `los-${crypto.randomUUID().slice(0, 8)}`,
    saat: new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }),
    kategori: opts.kategori || 'basari',
    metin: opts.metin.trim().slice(0, 280),
    enerji: Math.max(1, Math.min(10, Number(opts.enerji) || 8)),
    tarihGun: bugunTr(),
  };
  const next = [item, ...list].slice(0, 120);
  writeJson(LIFEOS_DOSYA, next);
  return next;
}

export async function lifeOsOzetUret(sonMesajlar: { role: string; text: string; at?: string }[]) {
  const gun = bugunTr();
  const kayitlar = readJson<LifeOsEntry[]>(LIFEOS_DOSYA, []).filter(k => k.tarihGun === gun);
  const bugunkuSohbet = sonMesajlar.slice(-18).map(m => `${m.role === 'user' ? 'Görkem' : 'Jarvis'}: ${m.text.slice(0, 140)}`).join('\n');
  const hafiza = getMemory().slice(0, 8).map(m => m.text).join(' | ');

  if (MOCK) {
    return {
      ok: true,
      gun,
      kayitlar,
      gunlukSkor: 87,
      baslik: 'Verimli Üretim Günü',
      ozet: 'Bugün J.A.R.V.I.S. ile sistem geliştirme ve yeni yetenekler üzerinde çalıştın.',
      basarilar: kayitlar.length ? kayitlar.map(k => k.metin).slice(0, 4) : ['J.A.R.V.I.S. Omega mimarisi güncellendi'],
      yarinOncelik3: ['En zor 1 hedefi sabah 45 dk odakla bitir', 'Kısa spor/su molası ekle', 'Akşam 5 dk gün değerlendirmesi yap'],
      konusma: 'Bugünkü yaşam özetin ve yarının en akıllı 3 önceliği hazır efendim.',
    };
  }

  const raw = await omegaLlm([
    {
      role: 'system',
      content: `Sen J.A.R.V.I.S. Life OS (Otomatik Günlük & Kişisel Stratejist) motorusun. Görkem'in bugünkü notlarını, başarılarını ve sohbet izlerini inceleyip 30 saniyelik ilham verici bir "Bugün Neler Başardın?" özet kartı çıkar.
SADECE geçerli JSON döndür:
{
  "gunlukSkor": 88,
  "baslik": "Güne kısa karizmatik başlık",
  "ozet": "2-3 akıcı Türkçe cümleyle günün hikâyesi",
  "basarilar": ["Başarı 1", "Başarı 2", "Başarı 3"],
  "yarinOncelik3": ["Yarın 1. öncelik", "Yarın 2. öncelik", "Yarın 3. öncelik"],
  "konusma": "Sesle okunacak 2 motive edici Türkçe cümle (efendim hitabıyla)."
}`,
    },
    {
      role: 'user',
      content: `Tarih: ${gun}\n[BUGÜNKÜ KAYITLAR]\n${kayitlar.map(k => `${k.saat} [${k.kategori}] ${k.metin}`).join('\n') || 'Henüz manuel kayıt yok.'}\n\n[SOHBET İZLERİ]\n${bugunkuSohbet || 'Sohbet geçmişi boş.'}\n\n[HAFIZA]\n${hafiza || memoryForPrompt().slice(0, 400)}`,
    },
  ], { maxTokens: 700, temp: 0.35, fast: true });

  const parsed = (extractJson(raw) || {}) as Record<string, any>;
  return {
    ok: true,
    gun,
    kayitlar,
    gunlukSkor: Math.max(40, Math.min(100, Number(parsed.gunlukSkor) || 85)),
    baslik: String(parsed.baslik || 'Günün Özeti'),
    ozet: String(parsed.ozet || raw.slice(0, 300)),
    basarilar: Array.isArray(parsed.basarilar) ? parsed.basarilar.map(String).slice(0, 5) : [],
    yarinOncelik3: Array.isArray(parsed.yarinOncelik3) ? parsed.yarinOncelik3.map(String).slice(0, 3) : [],
    konusma: String(parsed.konusma || 'Bugünkü yaşam özetiniz hazır efendim.'),
  };
}
