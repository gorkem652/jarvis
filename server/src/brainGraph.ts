// 🧠 #1 3B İkinci Beyin (Kişisel Nöral Hafıza Evreni — Knowledge Graph)
// Kullanıcının notlarını, web kayıtlarını, geçmiş görev raporlarını, kod projelerini,
// kitaplığını ve Jarvis hafızasını tek bir 3B nöral bilgi ağında birleştirir ve çapraz sentez yapar.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { studioProjeleriListele } from './codeStudio.js';
import { gorevleriListele } from './missionControl.js';
import { getMemory } from './profile.js';
import { yedekSohbetModelleri } from './providers.js';
import { CHAT_MODEL, MOCK, PROVIDER, RouteLLMError, modelBozukIsaretle, modelBozukMu, routellmStream, type ChatMessage } from './routellm.js';

export type BrainCategory = 'not' | 'hafiza' | 'rapor' | 'kod' | 'web';

export interface BrainNode {
  id: string;
  baslik: string;
  icerik: string;
  kategori: BrainCategory;
  etiketler: string[];
  tarih: string;
  silinebilir?: boolean;
}

export interface BrainEdge {
  kaynak: string;
  hedef: string;
  agirlik: number;
  ortak: string[];
}

export interface BrainGraphData {
  dugumler: BrainNode[];
  baglantilar: BrainEdge[];
}

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const BRAIN_DOSYA = path.join(VERI_DIZIN, 'brain_graph.json');

let userNodesCache: BrainNode[] | null = null;
function kullaniciNotlariYukle(): BrainNode[] {
  if (userNodesCache) return userNodesCache;
  try {
    if (fs.existsSync(BRAIN_DOSYA)) {
      const parsed = JSON.parse(fs.readFileSync(BRAIN_DOSYA, 'utf8'));
      if (Array.isArray(parsed)) { userNodesCache = parsed; return userNodesCache; }
    }
  } catch {}
  userNodesCache = [];
  return userNodesCache;
}
function kullaniciNotlariKaydet(list: BrainNode[]) {
  userNodesCache = list.slice(0, 120);
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(BRAIN_DOSYA, JSON.stringify(userNodesCache, null, 2), 'utf8');
  } catch {}
}

const DUR_KELIME = new Set([
  've', 'ile', 'bir', 'bu', 'şu', 'için', 'gibi', 'ama', 'fakat', 'daha', 'çok', 'az', 'her', 'tüm', 'olan', 'olarak',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'are', 'was', 'not', 'but', 'birkaç', 'nasıl', 'neden',
]);

function kelimeCikar(metin: string): string[] {
  const words = metin
    .toLocaleLowerCase('tr')
    .replace(/[^a-z0-9çğıöşü\s]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !DUR_KELIME.has(w));
  const freq = new Map<string, number>();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([w]) => w);
}

/** Tüm bilgi kaynaklarını (kullanıcı notları + Jarvis hafızası + görev raporları + kod projeleri) birleştirip nöral ağı örer */
export function beyinAgiGetir(): BrainGraphData {
  const dugumler: BrainNode[] = [];
  const goruldu = new Set<string>();

  const ekle = (n: BrainNode) => {
    if (goruldu.has(n.id)) return;
    goruldu.add(n.id);
    dugumler.push({
      ...n,
      etiketler: n.etiketler.length ? n.etiketler : kelimeCikar(`${n.baslik} ${n.icerik}`).slice(0, 6),
    });
  };

  for (const n of kullaniciNotlariYukle()) ekle({ ...n, silinebilir: true });

  for (const m of getMemory().slice(-30)) {
    ekle({
      id: `mem-${m.id}`,
      baslik: m.text.slice(0, 48),
      icerik: m.text,
      kategori: 'hafiza',
      etiketler: kelimeCikar(m.text).slice(0, 5),
      tarih: m.at || new Date().toISOString(),
    });
  }

  for (const d of gorevleriListele().slice(0, 16)) {
    ekle({
      id: `mis-${d.id}`,
      baslik: d.baslik,
      icerik: `${d.ozet}\n${d.bulgular.slice(0, 3).join(' · ')}`,
      kategori: 'rapor',
      etiketler: kelimeCikar(`${d.baslik} ${d.hedef} ${d.ozet}`).slice(0, 6),
      tarih: d.tarih,
    });
  }

  for (const p of studioProjeleriListele().slice(0, 16)) {
    ekle({
      id: `cod-${p.id}`,
      baslik: p.baslik,
      icerik: `${p.ozet} (${p.dosyaAdi} v${p.surum})`,
      kategori: 'kod',
      etiketler: kelimeCikar(`${p.baslik} ${p.sonIstek} ${p.mod}`).slice(0, 6),
      tarih: p.tarih,
    });
  }

  // Eğer ağ henüz boşsa başlangıç çekirdek düğümleri koy ki 3B evren hemen canlı görünsün
  if (dugumler.length === 0) {
    ekle({
      id: 'seed-jarvis',
      baslik: 'Jarvis Mark VII Çekirdek',
      icerik: 'Kişisel nöral bilgi evreniniz hazır. Not, fikir, link veya belge ekledikçe tüm bilgileriniz 3B ağda birbirine bağlanır.',
      kategori: 'not',
      etiketler: ['jarvis', 'yapayzeka', 'bilgi', 'plan'],
      tarih: new Date().toISOString(),
    });
  }

  // Kelime / etiket örtüşmesiyle nöral sinaps bağlantılarını hesapla
  const tokenMap = new Map<string, Set<string>>();
  for (const n of dugumler) {
    const toks = new Set([...n.etiketler.map(t => t.toLocaleLowerCase('tr')), ...kelimeCikar(`${n.baslik} ${n.icerik}`)]);
    tokenMap.set(n.id, toks);
  }

  const baglantilar: BrainEdge[] = [];
  for (let i = 0; i < dugumler.length; i++) {
    const a = dugumler[i];
    const sa = tokenMap.get(a.id)!;
    for (let j = i + 1; j < dugumler.length; j++) {
      const b = dugumler[j];
      const sb = tokenMap.get(b.id)!;
      const ortak: string[] = [];
      for (const t of sa) if (sb.has(t)) ortak.push(t);
      const ayniKat = a.kategori === b.kategori ? 0.35 : 0;
      const skor = ortak.length + ayniKat;
      if (ortak.length >= 1 || (dugumler.length <= 14 && ayniKat > 0)) {
        baglantilar.push({ kaynak: a.id, hedef: b.id, agirlik: Math.min(5, skor), ortak: ortak.slice(0, 4) });
      }
    }
  }

  return { dugumler: dugumler.slice(0, 90), baglantilar: baglantilar.slice(0, 240) };
}

export function beyinNotEkle(opts: { baslik: string; icerik: string; kategori?: BrainCategory; etiketler?: string[] }): BrainNode {
  const baslik = opts.baslik.trim().slice(0, 100) || 'Yeni Bilgi Düğümü';
  const icerik = opts.icerik.trim().slice(0, 8000);
  const etiketler = Array.isArray(opts.etiketler) && opts.etiketler.length
    ? opts.etiketler.map(s => s.trim().toLocaleLowerCase('tr')).filter(Boolean).slice(0, 8)
    : kelimeCikar(`${baslik} ${icerik}`).slice(0, 6);
  const node: BrainNode = {
    id: `usr-${crypto.randomUUID().slice(0, 10)}`,
    baslik,
    icerik,
    kategori: opts.kategori === 'web' ? 'web' : 'not',
    etiketler,
    tarih: new Date().toISOString(),
    silinebilir: true,
  };
  kullaniciNotlariKaydet([node, ...kullaniciNotlariYukle()]);
  return node;
}

export function beyinNotSil(id: string): boolean {
  const prev = kullaniciNotlariYukle();
  const next = prev.filter(n => n.id !== id);
  if (next.length === prev.length) return false;
  kullaniciNotlariKaydet(next);
  return true;
}

async function llm(messages: ChatMessage[], maxTokens = 1100): Promise<string> {
  const adaylar = [CHAT_MODEL, ...yedekSohbetModelleri(PROVIDER, CHAT_MODEL)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: maxTokens, temperature: 0.25 });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('İkinci Beyin sentezi yapılamadı.');
}

export async function beyinSorgula(soru: string): Promise<{
  cevap: string;
  ilgiliIdler: string[];
  baglantiNotu: string;
  konusma: string;
}> {
  const q = soru.trim().slice(0, 500);
  const ag = beyinAgiGetir();
  const qToks = kelimeCikar(q);

  const puanli = ag.dugumler.map(d => {
    const txt = `${d.baslik} ${d.icerik} ${d.etiketler.join(' ')}`.toLocaleLowerCase('tr');
    let p = 0;
    for (const t of qToks) if (txt.includes(t)) p += 2;
    if (txt.includes(q.toLocaleLowerCase('tr'))) p += 5;
    return { d, p };
  }).sort((a, b) => b.p - a.p);

  const secilen = (puanli.some(x => x.p > 0) ? puanli.filter(x => x.p > 0) : puanli).slice(0, 10).map(x => x.d);

  if (MOCK) {
    return {
      cevap: `Demo modunda ${secilen.length} bilgi düğümü tarandı. Bağlı düğümler 3B evrende vurgulandı.`,
      ilgiliIdler: secilen.slice(0, 4).map(d => d.id),
      baglantiNotu: 'Demo bağlantısı: seçili notlar arasında ortak tema tespit edildi.',
      konusma: `İkinci beyninizde ${secilen.length} ilgili kayıt bulundu efendim.`,
    };
  }

  const ozet = secilen
    .map(d => `[ID:${d.id} | ${d.kategori.toUpperCase()} | ${d.baslik}]\n${d.icerik.slice(0, 450)}`)
    .join('\n\n');

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen Jarvis 3B İkinci Beyin (Knowledge Graph) sentez motorusun.\n' +
        'Kullanıcının kişisel bilgi düğümlerine dayanarak soruyu yanıtla, düğümler arasındaki gizli bağlantıları ortaya çıkar.\n' +
        'SADECE geçerli JSON döndür: {"cevap":"kapsamlı ama net Türkçe sentez","ilgiliIdler":["id1","id2"],"baglantiNotu":"düğümler arası 1 cümlelik çapraz bağlantı özeti","konusma":"Jarvis sesli özeti (1-2 cümle)"}',
    },
    { role: 'user', content: `Soru: ${q}\n\nBilgi Düğümleri:\n${ozet}` },
  ]);

  const parsed = extractJson(raw) as any;
  const gecerliSet = new Set(ag.dugumler.map(d => d.id));
  const ilgiliIdler = Array.isArray(parsed?.ilgiliIdler)
    ? parsed.ilgiliIdler.map(String).filter((id: string) => gecerliSet.has(id))
    : secilen.slice(0, 4).map(d => d.id);

  return {
    cevap: String(parsed?.cevap || raw).slice(0, 2200),
    ilgiliIdler: ilgiliIdler.length ? ilgiliIdler : secilen.slice(0, 3).map(d => d.id),
    baglantiNotu: String(parsed?.baglantiNotu || 'İlgili bilgi düğümleri 3B nöral ağda vurgulandı.').slice(0, 300),
    konusma: String(parsed?.konusma || 'İkinci beyninizdeki ilgili kayıtları birleştirdim efendim.').slice(0, 260),
  };
}
