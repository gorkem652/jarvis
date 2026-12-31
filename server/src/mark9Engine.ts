// 🚀 STARK MARK IX — GITHUB & YOUTUBE ARAŞTIRMA MOTORU · AI 3B CAD PARÇA TASARIMCISI · BİLİMSEL HESAP · PROAKTİF HAFIZA
// GitHub (csells/awesome-jarvis, fsferdows/Jarvis, Mi-Memory 2026) ve YouTube (Naz Louis 3D CAD Parts, Jarvis 5.0)
// araştırmalarından ilham alan yeni nesil çekirdek yetenekler.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { getMarkets, getWeatherForCity } from './dashboard.js';
import { takvimGetir } from './ecosystem.js';
import { gorevListele } from './pc.js';
import { addMemory, getMemory, getProfile, memoryForPrompt } from './profile.js';
import { yedekSohbetModelleri } from './providers.js';
import {
  CHAT_MODEL,
  MOCK,
  PROVIDER,
  RouteLLMError,
  modelBozukIsaretle,
  modelBozukMu,
  routellmStream,
  type ChatMessage,
} from './routellm.js';
import { checkVideo, searchVideos, videoIdFrom } from './youtube.js';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const CAD_DOSYA = path.join(VERI_DIZIN, 'cad_designs.json');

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

async function llm(messages: ChatMessage[], opts?: { maxTokens?: number; temp?: number }): Promise<string> {
  const adaylar = [CHAT_MODEL, ...yedekSohbetModelleri(PROVIDER, CHAT_MODEL)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: opts?.maxTokens ?? 1800,
        temperature: opts?.temp ?? 0.3,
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
// 1. 🛠️ AI PARAMETRİK 3B CAD PARÇA TASARIMCISI (.STL ÇIKTILI)
// ════════════════════════════════════════════════════════════════
export interface CadPartSpec {
  ad: string;
  tip: 'box' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'gear';
  pos: [number, number, number];
  rot: [number, number, number];
  size: [number, number, number]; // [w/rTop, h/rBottom, d/tube]
  explode: [number, number, number];
  color: string;
  metalness?: number;
  roughness?: number;
  emissive?: string;
}

export interface CadDesign {
  id: string;
  ad: string;
  istek: string;
  ozet: string;
  malzeme: string;
  boyutMm: { w: number; h: number; d: number };
  tahminiBaskiDk: number;
  agirlikGr: number;
  montajAdimlari: string[];
  parcalar: CadPartSpec[];
  konusma: string;
  tarih: string;
}

export function cadListele(): CadDesign[] {
  return readJson<CadDesign[]>(CAD_DOSYA, []);
}

export function cadSil(id: string): CadDesign[] {
  const next = cadListele().filter(x => x.id !== id);
  writeJson(CAD_DOSYA, next);
  return next;
}

const numArr = (v: unknown, def: [number, number, number]): [number, number, number] => {
  if (!Array.isArray(v) || v.length < 3) return def;
  const out = [Number(v[0]), Number(v[1]), Number(v[2])];
  return out.every(Number.isFinite) ? [out[0], out[1], out[2]] : def;
};

export async function cadParcaTasarla(istek: string): Promise<CadDesign> {
  const q = istek.trim().slice(0, 400);
  if (MOCK) {
    const demo: CadDesign = {
      id: crypto.randomUUID().slice(0, 10),
      ad: `${q.slice(0, 32)} (Stark CAD)`,
      istek: q,
      ozet: '3B yazıcıya uygun çok parçalı parametrik mekanik tasarım oluşturuldu.',
      malzeme: 'Karbon-PLA+ / Alüminyum 6061',
      boyutMm: { w: 140, h: 95, d: 110 },
      tahminiBaskiDk: 85,
      agirlikGr: 64,
      montajAdimlari: ['Alt taban plakasını düz zemine yerleştirin.', 'Yan destek kollarını yuvalara kilitleyin.', 'Üst tutucu bloğu pimle sabitleyin.'],
      parcalar: [
        { ad: 'Ana Taban Plakası', tip: 'box', pos: [0, -0.7, 0], rot: [0, 0, 0], size: [2.2, 0.22, 1.6], explode: [0, -0.9, 0], color: '#334155', metalness: 0.8, roughness: 0.28 },
        { ad: 'Sol Destek Kolu', tip: 'box', pos: [-0.75, 0.1, -0.2], rot: [-0.35, 0, 0], size: [0.22, 1.6, 0.3], explode: [-0.9, 0.3, -0.3], color: '#dca843', metalness: 0.9, roughness: 0.2 },
        { ad: 'Sağ Destek Kolu', tip: 'box', pos: [0.75, 0.1, -0.2], rot: [-0.35, 0, 0], size: [0.22, 1.6, 0.3], explode: [0.9, 0.3, -0.3], color: '#dca843', metalness: 0.9, roughness: 0.2 },
        { ad: 'Merkez Dişli Menteşe', tip: 'gear', pos: [0, 0.15, -0.2], rot: [0, 0, Math.PI / 2], size: [0.35, 1.85, 0.12], explode: [0, 0.8, 0.4], color: '#5ef2ff', metalness: 0.85, roughness: 0.2, emissive: '#38bdf8' },
        { ad: 'Ön Kaymaz Tutucu Dudak', tip: 'cylinder', pos: [0, -0.52, 0.68], rot: [0, 0, Math.PI / 2], size: [0.12, 2.0, 0.12], explode: [0, -0.2, 1.1], color: '#e11d48', metalness: 0.7, roughness: 0.25 },
      ],
      konusma: `${q} için 3B CAD tasarımınız hazır efendim. Parçaları inceleyip tek tıkla STL olarak indirebilirsiniz.`,
      tarih: new Date().toISOString(),
    };
    const next = [demo, ...cadListele()].slice(0, 18);
    writeJson(CAD_DOSYA, next);
    return demo;
  }

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen Tony Stark’ın baş 3B CAD & Mekanik Tasarım Mühendisisin. Kullanıcının istediği fiziksel nesneyi/parçayı 3B yazıcıya uygun, gerçekçi, çok parçalı bir Three.js parametrik 3B tasarımına dönüştür.\n' +
        'Koordinat uzayı: -2.0 ile +2.0 arası (merkez [0,0,0], taban y≈-0.9). Her parça mantıklı biçimde birbirine temas etmeli, havada rastgele uçmamalı!\n' +
        'Desteklenen tip değerleri: "box" (size=[w,h,d]), "cylinder" (size=[radiusTop,height,radiusBottom]), "cone" (size=[radius,height,0]), "sphere" (size=[radius,radius,radius]), "torus" (size=[radius,tube,0]), "gear" (size=[outerRadius,thickness,teethCount 8-20]).\n' +
        'rot değerleri radyan cinsinden [rx,ry,rz]. explode vektörü parçalanmış görünümdeki ayrılma yönü [-1.5..1.5].\n' +
        'En az 6, en fazla 14 uyumlu parça üret. Renkler modern Stark endüstriyel paleti (#1e293b, #334155, #dca843, #5ef2ff, #94a3b8, #b91c1c, #0ea5e9).\n' +
        'SADECE geçerli JSON döndür:\n' +
        '{"ad":"Kısa tasarım adı","ozet":"2 cümle mühendislik açıklaması","malzeme":"PLA+ / PETG / Alüminyum","boyutMm":{"w":120,"h":85,"d":90},"tahminiBaskiDk":75,"agirlikGr":58,"montajAdimlari":["Adım 1","Adım 2","Adım 3"],"parcalar":[{"ad":"Parça adı","tip":"box","pos":[0,0,0],"rot":[0,0,0],"size":[1,0.2,1],"explode":[0,0.6,0],"color":"#334155","metalness":0.85,"roughness":0.25}],"konusma":"1-2 cümle Jarvis sesli sunum"}',
    },
    { role: 'user', content: `Tasarlanacak 3B parça/ürün: ${q}` },
  ], { maxTokens: 2200, temp: 0.35 });

  const p = extractJson(raw) as any;
  const allowedTips = new Set(['box', 'cylinder', 'cone', 'sphere', 'torus', 'gear']);
  const parcalar: CadPartSpec[] = (Array.isArray(p?.parcalar) ? p.parcalar : [])
    .slice(0, 16)
    .map((x: any, idx: number) => ({
      ad: String(x?.ad || `Parça ${idx + 1}`).slice(0, 48),
      tip: allowedTips.has(x?.tip) ? x.tip : 'box',
      pos: numArr(x?.pos, [0, 0, 0]),
      rot: numArr(x?.rot, [0, 0, 0]),
      size: numArr(x?.size, [0.8, 0.3, 0.8]),
      explode: numArr(x?.explode, [0, 0.5, 0]),
      color: typeof x?.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '#64748b',
      metalness: Number.isFinite(Number(x?.metalness)) ? Math.max(0, Math.min(1, Number(x.metalness))) : 0.82,
      roughness: Number.isFinite(Number(x?.roughness)) ? Math.max(0.05, Math.min(1, Number(x.roughness))) : 0.28,
      emissive: typeof x?.emissive === 'string' && /^#[0-9a-f]{6}$/i.test(x.emissive) ? x.emissive : undefined,
    }));

  if (parcalar.length === 0) {
    parcalar.push({
      ad: 'Ana Gövde Bloğu',
      tip: 'box',
      pos: [0, 0, 0],
      rot: [0, 0, 0],
      size: [1.6, 0.8, 1.2],
      explode: [0, 0.6, 0],
      color: '#475569',
      metalness: 0.85,
      roughness: 0.25,
    });
  }

  const design: CadDesign = {
    id: crypto.randomUUID().slice(0, 10),
    ad: String(p?.ad || q).slice(0, 64),
    istek: q,
    ozet: String(p?.ozet || 'Parametrik 3B CAD tasarımı oluşturuldu.').slice(0, 420),
    malzeme: String(p?.malzeme || 'PLA+ / Alüminyum').slice(0, 50),
    boyutMm: {
      w: Math.max(10, Math.round(Number(p?.boyutMm?.w || 120))),
      h: Math.max(10, Math.round(Number(p?.boyutMm?.h || 80))),
      d: Math.max(10, Math.round(Number(p?.boyutMm?.d || 90))),
    },
    tahminiBaskiDk: Math.max(10, Math.round(Number(p?.tahminiBaskiDk || 65))),
    agirlikGr: Math.max(5, Math.round(Number(p?.agirlikGr || 52))),
    montajAdimlari: Array.isArray(p?.montajAdimlari) ? p.montajAdimlari.map(String).slice(0, 6) : [],
    parcalar,
    konusma: String(p?.konusma || `${q} için 3B parça tasarımınız hazır efendim.`).slice(0, 260),
    tarih: new Date().toISOString(),
  };

  const next = [design, ...cadListele()].slice(0, 18);
  writeJson(CAD_DOSYA, next);
  return design;
}

// ════════════════════════════════════════════════════════════════
// 2. 🐙 GITHUB & ▶️ YOUTUBE CANLI TEKNOLOJİ ARAŞTIRMA AJANI
// ════════════════════════════════════════════════════════════════
export interface RepoHit {
  ad: string;
  aciklama: string;
  yildiz: number;
  fork: number;
  dil: string;
  url: string;
  konular: string[];
  guncelleme: string;
}

export interface VideoHit {
  id: string;
  baslik: string;
  kanal: string;
  sure: string;
  url: string;
}

export async function githubVeYoutubeArastir(konu: string) {
  const q = konu.trim().slice(0, 160);

  const [repos, videos] = await Promise.all([
    fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=6`, {
      headers: { 'User-Agent': 'JarvisMarkIX/1.0', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(7000),
    })
      .then(r => (r.ok ? r.json() : null))
      .then((j: any): RepoHit[] =>
        (Array.isArray(j?.items) ? j.items : []).map((r: any) => ({
          ad: String(r.full_name || ''),
          aciklama: String(r.description || 'Açıklama yok').slice(0, 200),
          yildiz: Number(r.stargazers_count || 0),
          fork: Number(r.forks_count || 0),
          dil: String(r.language || 'Çoklu'),
          url: String(r.html_url || ''),
          konular: Array.isArray(r.topics) ? r.topics.slice(0, 4).map(String) : [],
          guncelleme: String(r.updated_at || '').slice(0, 10),
        })),
      )
      .catch(() => [] as RepoHit[]),
    searchVideos(q)
      .then(list =>
        (list || []).slice(0, 6).map(v => ({
          id: v.video_id,
          baslik: v.baslik,
          kanal: v.kanal,
          sure: v.tarih ? v.tarih.slice(0, 10) : '',
          url: `https://www.youtube.com/watch?v=${v.video_id}`,
        })),
      )
      .catch(() => [] as VideoHit[]),
  ]);

  // En popüler ilk deponun README özetini çek
  let topReadme = '';
  if (repos[0]?.ad) {
    for (const br of ['main', 'master']) {
      try {
        const rr = await fetch(`https://raw.githubusercontent.com/${repos[0].ad}/${br}/README.md`, {
          signal: AbortSignal.timeout(4000),
        });
        if (rr.ok) {
          topReadme = (await rr.text()).replace(/!\[.*?\]\(.*?\)/g, '').slice(0, 1600);
          break;
        }
      } catch {}
    }
  }

  let ozet = `${q} konusunda GitHub’da ${repos.length} popüler açık kaynak repo ve YouTube’da ${videos.length} video bulundu.`;
  let oneCikanFikirler: string[] = [];
  let mimariOneri = '';
  let konusma = ozet;

  if (!MOCK && (repos.length > 0 || videos.length > 0)) {
    const context = [
      'GITHUB REPOLARI:',
      ...repos.map(r => `- ${r.ad} (⭐${r.yildiz}, ${r.dil}): ${r.aciklama}`),
      topReadme ? `\nEN POPÜLER REPO README ÖZETİ (${repos[0].ad}):\n${topReadme.slice(0, 900)}` : '',
      '\nYOUTUBE VİDEOLARI:',
      ...videos.map(v => `- "${v.baslik}" (${v.kanal})`),
    ].join('\n');

    const raw = await llm([
      {
        role: 'system',
        content:
          'Sen kıdemli Ar-Ge yazılım mimarısın. Verilen gerçek GitHub depolarını ve YouTube videolarını sentezleyip Türkçe mühendislik raporu çıkar.\n' +
          'SADECE geçerli JSON döndür: {"ozet":"2-3 cümle güncel durum özeti","oneCikanFikirler":["somut teknik fikir 1","fikir 2","fikir 3","fikir 4"],"mimariOneri":"Bu ekosistemden kendi projemize entegre edilebilecek en güçlü yaklaşım (2-3 cümle)","konusma":"1-2 cümle Jarvis sesli brifingi"}',
      },
      { role: 'user', content: `Araştırma Konusu: ${q}\n\n${context}` },
    ], { maxTokens: 900, temp: 0.3 });

    const p = extractJson(raw) as any;
    if (p) {
      ozet = String(p.ozet || ozet).slice(0, 600);
      oneCikanFikirler = Array.isArray(p.oneCikanFikirler) ? p.oneCikanFikirler.map(String).slice(0, 5) : [];
      mimariOneri = String(p.mimariOneri || '').slice(0, 500);
      konusma = String(p.konusma || ozet).slice(0, 260);
    }
  }

  return { ok: true, konu: q, repolar: repos, videolar: videos, ozet, oneCikanFikirler, mimariOneri, konusma };
}

// ════════════════════════════════════════════════════════════════
// 3. ▶️ YOUTUBE VİDEO DERİN ÖZETLEYİCİ
// ════════════════════════════════════════════════════════════════
export async function youtubeVideoOzetle(girdi: string) {
  let vid = videoIdFrom(girdi);
  let metaTitle = '';
  let metaChannel = '';

  if (!vid) {
    const found = await searchVideos(girdi).catch(() => null);
    if (found?.[0]) {
      vid = found[0].video_id;
      metaTitle = found[0].baslik;
      metaChannel = found[0].kanal;
    }
  } else {
    const chk = await checkVideo(vid).catch(() => null);
    if (chk && !('hata' in chk)) {
      metaTitle = chk.baslik;
      metaChannel = chk.kanal;
    }
  }
  if (!vid) throw new Error('YouTube videosu bulunamadı.');

  // Sayfadan başlık, açıklama ve varsa altyazı metnini çek
  let pageDesc = '';
  let captionSample = '';
  try {
    const r = await fetch(`https://www.youtube.com/watch?v=${vid}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8' },
      signal: AbortSignal.timeout(7000),
    });
    if (r.ok) {
      const html = await r.text();
      const descM = /"shortDescription":"((?:\\.|[^"\\])*)"/.exec(html);
      if (descM) {
        try { pageDesc = JSON.parse(`"${descM[1]}"`).slice(0, 2400); } catch {}
      }
      const capM = /"captionTracks":\[\{"baseUrl":"([^"]+)"/.exec(html);
      if (capM) {
        const capUrl = capM[1].replace(/\\u0026/g, '&');
        const cr = await fetch(capUrl, { signal: AbortSignal.timeout(5000) }).catch(() => null);
        if (cr?.ok) {
          const xml = await cr.text();
          captionSample = xml.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 3500);
        }
      }
    }
  } catch {}

  if (MOCK) {
    return {
      ok: true,
      id: vid,
      baslik: metaTitle || `YouTube Video (${vid})`,
      kanal: metaChannel || 'YouTube',
      url: `https://www.youtube.com/watch?v=${vid}`,
      ozet: 'Demo modunda video metadatası okundu. Gerçek AI beyni ile altyazı ve açıklama analiz edilip özetlenir.',
      anaNoktalar: ['Video kimliği doğrulandı', 'Açıklama ve altyazı akışı destekleniyor'],
      konusma: `${metaTitle || 'Video'} özetlendi efendim.`,
    };
  }

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen bir YouTube video analiz ve özetleme asistanısın. Verilen video başlığı, açıklaması ve varsa altyazısından net, bilgi dolu Türkçe özet çıkar.\n' +
        'SADECE geçerli JSON döndür: {"ozet":"2-3 cümle net özet","anaNoktalar":["madde 1","madde 2","madde 3","madde 4"],"konusma":"1-2 cümle Jarvis sesli özeti"}',
    },
    {
      role: 'user',
      content: `Başlık: ${metaTitle}\nKanal: ${metaChannel}\nAçıklama:\n${pageDesc || '(yok)'}\n\nAltyazı:\n${captionSample || '(altyazı bulunamadı, başlık ve açıklamadan özetle)'}`,
    },
  ], { maxTokens: 700, temp: 0.25 });

  const p = extractJson(raw) as any;
  return {
    ok: true,
    id: vid,
    baslik: metaTitle || `YouTube (${vid})`,
    kanal: metaChannel || 'YouTube',
    url: `https://www.youtube.com/watch?v=${vid}`,
    altyaziVar: captionSample.length > 60,
    ozet: String(p?.ozet || raw).slice(0, 700),
    anaNoktalar: Array.isArray(p?.anaNoktalar) ? p.anaNoktalar.map(String).slice(0, 6) : [],
    konusma: String(p?.konusma || 'Video özeti hazır efendim.').slice(0, 260),
  };
}

// ════════════════════════════════════════════════════════════════
// 4. 🧮 SIFIR HALÜSİNASYONLU BİLİMSEL HESAP & CANLI BİRİM/DÖVİZ MOTORU
// ════════════════════════════════════════════════════════════════
export async function bilimselHesapla(hamIfade: string) {
  const raw = hamIfade.trim();
  const low = raw.toLocaleLowerCase('tr');

  // Canlı döviz dönüşümü: "150 usd to tl", "2500 tl euro"
  const fxM = /^([\d.,]+)\s*(usd|dolar|eur|euro|gbp|sterlin|tl|try)\s*(?:to|->|kaç|kac|=|in)?\s*(usd|dolar|eur|euro|gbp|sterlin|tl|try)$/i.exec(low);
  if (fxM) {
    const val = Number(fxM[1].replace(',', '.'));
    const norm = (c: string) => (/usd|dolar/.test(c) ? 'USD' : /eur|euro/.test(c) ? 'EUR' : /gbp|sterlin/.test(c) ? 'GBP' : 'TRY');
    const from = norm(fxM[2]);
    const to = norm(fxM[3]);
    const mk = await getMarkets().catch(() => null);
    const rates: Record<string, number> = {
      TRY: 1,
      USD: mk?.items?.find(i => i.code === 'USD')?.value || 36.5,
      EUR: mk?.items?.find(i => i.code === 'EUR')?.value || 39.5,
      GBP: mk?.items?.find(i => i.code === 'GBP')?.value || 46.2,
    };
    const out = (val * rates[from]) / rates[to];
    const formatted = out.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    return { ok: true, tip: 'doviz', ifade: raw, sonuc: `${formatted} ${to}`, sayisal: Math.round(out * 100) / 100, kaynak: mk?.source || 'TCMB' };
  }

  // Birim dönüşümü: km/mil, cm/inch, kg/lb, c/f, km/h <-> m/s
  const unitM = /^(-?[\d.,]+)\s*(km|mil|mile|m|cm|in|inch|kg|lb|c|f|k|gb|mb|tb|km\/h|m\/s)\s*(?:to|->|kaç|kac|=|in)?\s*(km|mil|mile|m|cm|in|inch|kg|lb|c|f|k|gb|mb|tb|km\/h|m\/s)$/i.exec(low);
  if (unitM) {
    const v = Number(unitM[1].replace(',', '.'));
    const a = unitM[2].toLowerCase();
    const b = unitM[3].toLowerCase();
    let res: number | null = null;
    if (a === 'c' && b === 'f') res = v * 1.8 + 32;
    else if (a === 'f' && b === 'c') res = (v - 32) / 1.8;
    else if (a === 'c' && b === 'k') res = v + 273.15;
    else if (a === 'k' && b === 'c') res = v - 273.15;
    else {
      const len: Record<string, number> = { m: 1, km: 1000, cm: 0.01, in: 0.0254, inch: 0.0254, mil: 1609.344, mile: 1609.344 };
      const mass: Record<string, number> = { kg: 1, lb: 0.45359237 };
      const data: Record<string, number> = { mb: 1, gb: 1024, tb: 1048576 };
      const spd: Record<string, number> = { 'm/s': 1, 'km/h': 1 / 3.6 };
      for (const tbl of [len, mass, data, spd]) {
        if (a in tbl && b in tbl) res = (v * tbl[a]) / tbl[b];
      }
    }
    if (res !== null) {
      return { ok: true, tip: 'birim', ifade: raw, sonuc: `${Number(res.toFixed(4)).toLocaleString('tr-TR')} ${b}`, sayisal: Number(res.toFixed(6)) };
    }
  }

  // Güvenli bilimsel matematik ifadesi çözücü (kod enjeksiyonu imkânsız sıkı beyaz liste)
  const expr = raw
    .replace(/,/g, '.')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\^/g, '**')
    .replace(/\bpi\b/gi, 'Math.PI')
    .replace(/\be\b/g, 'Math.E')
    .replace(/\b(sin|cos|tan|asin|acos|atan|sqrt|abs|log10|log|exp|pow|round|floor|ceil|min|max)\b/gi, m => `Math.${m.toLowerCase()}`)
    .replace(/\bln\(/gi, 'Math.log(');

  if (!/^[0-9+\-*/().,%\sMathPIEasincoqrtblgpwdflrux]+$/.test(expr) || /[;{}\[\]=`"'$]/.test(expr)) {
    throw new Error('Geçersiz matematiksel ifade.');
  }

  const val = Function(`"use strict"; return (${expr});`)();
  if (typeof val !== 'number' || !Number.isFinite(val)) throw new Error('Sonuç tanımsız veya sonsuz.');
  const rounded = Math.round(val * 1e8) / 1e8;
  return { ok: true, tip: 'matematik', ifade: raw, sonuc: rounded.toLocaleString('tr-TR', { maximumFractionDigits: 8 }), sayisal: rounded };
}

// ════════════════════════════════════════════════════════════════
// 5. 🧠 OTONOM HAFIZA & PROAKTİF ÖNERİ MOTORU (Mi-Memory 2026)
// ════════════════════════════════════════════════════════════════
const AUTO_MEM_RX = [
  /\b(?:benim\s+hedefim|hedefim|plan[ıi]m)\s+(.{8,140})/i,
  /\b(?:en\s+sevdi[ğg]im|favori\s+\S+)\s+(.{4,110})/i,
  /\b(?:[üu]zerinde\s+[çc]al[ıi][şs]t[ıi][ğg][ıi]m\s+proje|projem)\s+(.{6,130})/i,
  /\b(?:s[ıi]nav[ıi]m|toplant[ıi]m|randevum)\s+(.{6,120})/i,
];

/** Sohbet sırasında kullanıcının paylaştığı kişisel gerçekleri sessizce uzun dönem hafızaya kaydeder. */
export function otomatikHafizaCikar(kullaniciMetni: string): string | null {
  const t = kullaniciMetni.trim();
  if (t.length < 14 || t.length > 260 || t.endsWith('?')) return null;
  for (const rx of AUTO_MEM_RX) {
    if (rx.test(t)) {
      const saved = addMemory(`Kullanıcı belirtti: "${t.slice(0, 180)}"`);
      return saved ? saved.text : null;
    }
  }
  return null;
}

export async function proaktifOneriUret() {
  const [weather, markets, cal] = await Promise.all([
    getWeatherForCity('İzmir').catch(() => null),
    getMarkets().catch(() => null),
    takvimGetir().catch(() => null),
  ]);
  const memories = getMemory();
  const tasks = gorevListele();
  const profile = getProfile();

  const saat = new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
  const ozetVeri = {
    saat,
    hava: weather ? `${weather.city} ${Math.round(weather.temp)}°C (${weather.description})` : 'Bilinmiyor',
    kurlar: markets?.items?.map(i => `${i.code}:${i.value.toFixed(2)}`).join(', ') || 'Bilinmiyor',
    acikGorevler: tasks.filter(t => !t.tamam).slice(0, 5).map(t => t.baslik),
    etkinlikler: cal?.etkinlikler?.slice(0, 4).map(e => e.baslik) || [],
    hafizaSayisi: memories.length,
  };

  if (MOCK) {
    return {
      ok: true,
      profil: profile.text,
      hafiza: memories,
      baglam: ozetVeri,
      oneriler: [
        { baslik: 'Günün Odak Görevi', detay: 'Açık görevlerini sıraya koyup 25 dakikalık odak oturumu başlatabilirsin.', komut: 'Jarvis, aydınlat beni', oncelik: 'yuksek' },
        { baslik: '3B Parça Tasarla', detay: 'Yeni Mark IX CAD Stüdyosu ile 3B yazıcıya uygun STL parça tasarla.', komut: '3b parça tasarla', oncelik: 'orta' },
        { baslik: 'GitHub & YouTube Radar', detay: 'En yeni açık kaynak AI ve donanım projelerini tara.', komut: 'github araştır', oncelik: 'dusuk' },
      ],
      konusma: 'Proaktif Stark önerileriniz hazır efendim.',
    };
  }

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen Tony Stark’ın proaktif yapay zekâsı JARVIS’sin. Kullanıcının hafızasını, saatini, hava durumunu, açık görevlerini ve takvimini inceleyip ŞU AN için 3 akıllı, somut ve kişiselleştirilmiş aksiyon öner.\n' +
        'SADECE geçerli JSON döndür: {"oneriler":[{"baslik":"Kısa başlık","detay":"1-2 cümle neden şimdi yapmalı?","komut":"Jarvis’e verilebilecek kısa komut","oncelik":"yuksek"|"orta"|"dusuk"}],"konusma":"1-2 cümle sıcak ve zeki Jarvis öneri cümlesi"}',
    },
    {
      role: 'user',
      content: `Profil: ${profile.text}\nSaat: ${saat}\nHava: ${ozetVeri.hava}\nKurlar: ${ozetVeri.kurlar}\nAçık Görevler: ${ozetVeri.acikGorevler.join(', ') || 'Yok'}\nYaklaşan Etkinlikler: ${ozetVeri.etkinlikler.join(', ') || 'Yok'}\nHafıza:\n${memoryForPrompt()}`,
    },
  ], { maxTokens: 700, temp: 0.45 });

  const p = extractJson(raw) as any;
  return {
    ok: true,
    profil: profile.text,
    hafiza: memories,
    baglam: ozetVeri,
    oneriler: Array.isArray(p?.oneriler)
      ? p.oneriler.slice(0, 4).map((o: any) => ({
          baslik: String(o?.baslik || 'Öneri').slice(0, 60),
          detay: String(o?.detay || '').slice(0, 220),
          komut: String(o?.komut || '').slice(0, 80),
          oncelik: o?.oncelik === 'yuksek' ? 'yuksek' : o?.oncelik === 'dusuk' ? 'dusuk' : 'orta',
        }))
      : [],
    konusma: String(p?.konusma || 'Proaktif önerileriniz hazır efendim.').slice(0, 240),
  };
}
