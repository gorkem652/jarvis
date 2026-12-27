import Parser from 'rss-parser';
import type { NewsItem } from './types.js';

// Kaynak listesi tek dosyada: newsSources.ts (elle düzenlenir)
import { FEEDS, type Kategori } from './newsSources.js';
export { FEEDS };

const parser = new Parser({
  timeout: 5500,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  },
  customFields: {
    item: [
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail'],
      ['enclosure', 'enclosure'],
    ],
  },
});

const EN_SOURCES = new Set(['NASA', 'Space.com', 'ScienceDaily', 'The Verge', 'TechCrunch', 'BBC World', 'Al Jazeera', 'The Guardian', 'CNBC']);

async function fetchRss(url: string, timeoutMs = 5200) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  if (!xml || xml.length < 60 || /^\s*<!doctype\s+html/i.test(xml)) throw new Error('HTML döndü');
  return parser.parseString(xml);
}

/** Aynı anda çok fazla TLS bağlantısı 1 vCPU konteyneri kilitlemesin diye sınırlı paralellik havuzu */
async function poolMap<T, R>(list: T[], limit: number, fn: (item: T, idx: number) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(list.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= list.length) break;
      try {
        out[i] = { status: 'fulfilled', value: await fn(list[i], i) };
      } catch (reason) {
        out[i] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return out;
}

function sourceDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^(www|feeds|rss|tr|search)\./i, '');
  } catch {
    return null;
  }
}

/**
 * "gundem" beslemelerindeki haberin kategorisi: bağlantı adresindeki bölüm adından ("/ekonomi/", "/dunya-haberleri/").
 * Bulunamazsa beslemenin kategorisi kalır.
 */
export function kategoriTahmin(url: string, besleme: Kategori): Kategori {
  if (besleme !== 'gundem') return besleme;
  const yol = (() => { try { return new URL(url).pathname.toLowerCase(); } catch { return ''; } })();
  if (/\/(ekonomi|finans|piyasa|borsa|para)\b|ekonomi-haber/.test(yol)) return 'ekonomi';
  if (/\/(dunya|world)\b|dunya-haber/.test(yol)) return 'dunya';
  if (/\/(spor|futbol|basketbol)\b|spor-haber/.test(yol)) return 'spor';
  if (/\/(teknoloji|bilim-teknoloji|tekno)\b|teknoloji-haber/.test(yol)) return 'teknoloji';
  if (/\/(bilim|saglik|uzay)\b|saglik-haber|bilim-haber/.test(yol)) return 'bilim';
  return 'gundem';
}

/** Son taramada her kaynağın baş haberi (ilk beslemesinin ilk haberi; çoğu sitede ana sayfa manşeti) */
let mansetler = new Map<string, NewsItem>();
export const kaynakMansetleri = () => mansetler;

/** Tazelenen tarama dinleyicileri (haber arşivi) */
const dinleyiciler: ((items: NewsItem[]) => void)[] = [];
export const onNewsRefresh = (f: (items: NewsItem[]) => void) => { dinleyiciler.push(f); };

/** Kaynak bazında son tarama: o kaynağın en az bir beslemesi cevap verdi mi, kaç haber geldi */
export interface SourceStatus { name: string; ok: boolean; count: number }
let cache: { at: number; items: NewsItem[]; scanned: number; sources: SourceStatus[] } | null = null;
const CACHE_MS = 10 * 60 * 1000;

function stripHtml(s = ''): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

function pickImage(it: any): string | null {
  const mc = it.mediaContent?.find?.((m: any) => m?.$?.url)?.$?.url;
  if (mc) return mc;
  if (it.mediaThumbnail?.$?.url) return it.mediaThumbnail.$.url;
  if (it.enclosure?.url && /image/.test(it.enclosure.type || 'image')) return it.enclosure.url;
  const html = it['content:encoded'] || it.content || '';
  const m = /<img[^>]+src=["']([^"']+)["']/i.exec(html);
  return m ? m[1] : null;
}

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9 ]/g, '').split(' ').filter(w => w.length > 3);
function similar(a: string, b: string): boolean {
  const A = new Set(norm(a)), B = norm(b);
  if (!A.size || !B.length) return false;
  const hit = B.filter(w => A.has(w)).length;
  return hit / Math.min(A.size, B.length) >= 0.6;
}

let tazeleniyor: Promise<{ items: NewsItem[]; scanned: number; sources: SourceStatus[] }> | null = null;

/** Önbellek süresi dolduysa eskisi hemen verilir, tarama arka planda tazelenir (bekleyen ekran olmasın) */
async function fetchAll(): Promise<{ items: NewsItem[]; scanned: number; sources: SourceStatus[] }> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  tazeleniyor ??= tara().finally(() => { tazeleniyor = null; });
  // Çok eski (1 saatten fazla) önbellek verilmez: tazesi beklenir
  if (cache && Date.now() - cache.at < 6 * CACHE_MS) return cache;
  return tazeleniyor;
}

async function tara(): Promise<{ items: NewsItem[]; scanned: number; sources: SourceStatus[] }> {
  const results = await poolMap(FEEDS, 14, async f => ({ f, feed: await fetchRss(f.url, 4800) }));
  const items: NewsItem[] = [];
  const seenUrls = new Set<string>();
  const okSources = new Set<string>();
  // Kaynağın baş haberi: listedeki ilk beslemesinin (gündem/manşet) ilk haberi (basın özeti)
  const onde = new Map<string, NewsItem>();
  const ekle = (f: typeof FEEDS[number], feedItems: any[], googleNews = false) => {
    let added = 0;
    for (const [sira, it] of feedItems.slice(0, googleNews ? 12 : 25).entries()) {
      let title = stripHtml(it.title);
      if (googleNews) title = title.replace(/\s+[-–—|]\s+[^-–—|]{2,45}$/, '').trim();
      if (!title) continue;
      const link = (it.link || '').trim();
      if (link && seenUrls.has(link)) continue;
      if (link) seenUrls.add(link);
      items.push({
        id: '',
        title,
        summary: stripHtml(it.contentSnippet || it.content || it.summary || '').slice(0, 400),
        category: kategoriTahmin(link, f.category),
        source: f.source,
        published_at: new Date(it.isoDate || it.pubDate || Date.now()).toISOString(),
        url: link,
        image_url: pickImage(it),
      });
      added++;
      if (sira === 0 && !onde.has(f.source)) onde.set(f.source, items[items.length - 1]);
    }
    if (added > 0) okSources.add(f.source);
  };

  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    ekle(r.value.f, r.value.feed.items ?? []);
  }

  // Bulut IP engeli (Cloudflare/WAF) ya da zaman aşımına takılan kaynakları Google News resmi RSS üzerinden kurtar
  const tumKaynaklar = [...new Set(FEEDS.map(f => f.source))];
  const dusenler = tumKaynaklar
    .filter(ad => !okSources.has(ad))
    .map(ad => FEEDS.find(f => f.source === ad)!)
    .filter(Boolean);

  if (dusenler.length) {
    const yedekler = await poolMap(dusenler, 12, async f => {
      const dom = sourceDomain(f.url);
      if (!dom) throw new Error('domain yok');
      const en = EN_SOURCES.has(f.source);
      const q = encodeURIComponent(`site:${dom}`);
      const gUrl = en
        ? `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`
        : `https://news.google.com/rss/search?q=${q}&hl=tr&gl=TR&ceid=TR:tr`;
      return { f, feed: await fetchRss(gUrl, 5000) };
    });
    for (const r of yedekler) {
      if (r.status !== 'fulfilled') continue;
      ekle(r.value.f, r.value.feed.items ?? [], true);
    }
  }

  items.sort((a, b) => b.published_at.localeCompare(a.published_at));
  items.forEach((it, i) => (it.id = 'n' + (i + 1)));
  const scanned = okSources.size;
  const sources: SourceStatus[] = tumKaynaklar.map(name => ({
    name,
    ok: okSources.has(name),
    count: items.filter(it => it.source === name).length,
  }));
  // Hiçbir kaynak cevap vermediyse (internet yok) boş sonucu önbelleğe alma; bir sonraki istekte tekrar dene.
  if (scanned === 0) return { items, scanned, sources };
  mansetler = onde;
  cache = { at: Date.now(), items, scanned, sources };
  for (const f of dinleyiciler) { try { f(items); } catch (e) { console.warn('Haber dinleyicisi:', e); } }
  return cache;
}

/** Toplam (farklı) kaynak sayısı: pano "6/8 kaynak" gösterirken kullanır. */
export const SOURCE_COUNT = new Set(FEEDS.map(f => f.source)).size;

/** Son taramanın özeti; tarama hiç yapılmadıysa null (çekme yapmaz). */
export function newsCacheStats(): { scanned: number; at: number; items: number } | null {
  return cache ? { scanned: cache.scanned, at: cache.at, items: cache.items.length } : null;
}

/** Pano için önbellekteki ham haber listesi (10 dk önbellek; boşsa çeker). */
export function newsSnapshot(): Promise<{ items: NewsItem[]; scanned: number; sources: SourceStatus[] }> {
  return fetchAll();
}

export interface GetNewsArgs {
  query?: string;
  categories?: string[];
  exclude_categories?: string[];
  since_hours?: number;
  limit?: number;
}

const aramaNorm = (s: string) =>
  s.replace(/[İIıi]/g, 'i').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c] ?? c);

/** Google Haberler RSS (anahtarsız, ücretsiz): belirli bir kişi/konu arandığında taze başlıklar getirir */
async function googleHaberAra(sorgu: string, limit: number): Promise<NewsItem[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(sorgu)}&hl=tr&gl=TR&ceid=TR:tr`;
    const feed = await parser.parseURL(url);
    return (feed.items ?? []).slice(0, limit).map((it: any, idx: number) => {
      const ham = stripHtml(it.title || '');
      const parca = ham.lastIndexOf(' - ');
      const title = parca > 10 ? ham.slice(0, parca).trim() : ham;
      const source = parca > 10 ? ham.slice(parca + 3).trim() : 'Google Haberler';
      return {
        id: `gn${idx + 1}`,
        title,
        summary: stripHtml(it.contentSnippet || it.content || '').slice(0, 300),
        category: 'gundem',
        source,
        published_at: new Date(it.isoDate || it.pubDate || Date.now()).toISOString(),
        url: (it.link || '').trim(),
        image_url: null,
      };
    }).filter(x => x.title);
  } catch {
    return [];
  }
}

export async function getNews(args: GetNewsArgs = {}) {
  const sorgu = typeof args.query === 'string' ? args.query.trim() : '';
  const limit = Math.min(args.limit ?? (sorgu ? 15 : 30), 50);

  if (sorgu) {
    const [{ items, scanned }, gn] = await Promise.all([fetchAll(), googleHaberAra(sorgu, limit)]);
    const kelimeler = aramaNorm(sorgu).split(/\s+/).filter(w => w.length >= 2);
    const yerelEslesen = items.filter(it => {
      const metin = aramaNorm(`${it.title} ${it.summary}`);
      return kelimeler.every(k => metin.includes(k));
    });
    const birlesik = [...yerelEslesen, ...gn].sort((a, b) => b.published_at.localeCompare(a.published_at));
    const out: (NewsItem & { other_sources: string[] })[] = [];
    for (const it of birlesik) {
      const dup = out.find(o => similar(o.title, it.title));
      if (dup) {
        if (dup.source !== it.source && !dup.other_sources.includes(it.source)) dup.other_sources.push(it.source);
        continue;
      }
      out.push({ ...it, other_sources: [] });
      if (out.length >= limit) break;
    }
    return { fetched_at: new Date().toISOString(), query: sorgu, sources_scanned: scanned + (gn.length ? 1 : 0), items: out };
  }

  const { items, scanned } = await fetchAll();
  const since = Date.now() - (args.since_hours ?? 18) * 3600_000;
  const filtered = items.filter(it => {
    if (new Date(it.published_at).getTime() < since) return false;
    if (args.categories?.length && !args.categories.includes(it.category)) return false;
    if (args.exclude_categories?.includes(it.category)) return false;
    return true;
  });
  // Aynı olayı anlatan haberleri grupla: modele "diğer kaynaklar" bilgisi ver.
  const out: (NewsItem & { other_sources: string[] })[] = [];
  for (const it of filtered) {
    const dup = out.find(o => similar(o.title, it.title));
    if (dup) {
      if (dup.source !== it.source && !dup.other_sources.includes(it.source)) dup.other_sources.push(it.source);
      if (!dup.image_url && it.image_url) dup.image_url = it.image_url;
      continue;
    }
    out.push({ ...it, other_sources: [] });
    if (out.length >= limit) break;
  }
  return { fetched_at: new Date().toISOString(), sources_scanned: scanned, items: out };
}

export function findNewsById(id: string): NewsItem | undefined {
  return cache?.items.find(i => i.id === id);
}

// Test ve demo için
export function __setCacheForTest(items: NewsItem[]) {
  const names = [...new Set(items.map(i => i.source))];
  cache = { at: Date.now(), items, scanned: names.length, sources: names.map(name => ({ name, ok: true, count: items.filter(i => i.source === name).length })) };
}
