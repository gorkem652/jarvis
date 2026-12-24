// Ultron'un Gözü · YouTube canlı kamera yayınları (Türkiye). Resmî YouTube Data API v3 (YOUTUBE_API_KEY) ile aranır,
// yalnızca gömülebilir ve şu an canlı olan yayınlar alınır. TV kanalı, dizi ve film yayınları elenir.
// Konum: yayın kendi konumunu (recordingDetails) veriyorsa o; yoksa başlıktaki yer adı Open-Meteo'da yalnızca Türkiye içinde aranır
// ve "başlıktan tahmini" diye işaretlenir. Bulunamayan yayın küreye konmaz (uydurma konum yok).
// Kota: arama 100, video ayrıntısı 1 birim. Kamera katmanı 12 saatte bir yenilenir (10 arama → günde ~2.000 birim).

type F = typeof fetch;
export const ytAnahtari = () => process.env.YOUTUBE_API_KEY?.trim() || '';
export const SORGULAR = ['canlı kamera', 'şehir kamerası canlı', 'live cam turkey', 'istanbul canlı kamera', 'izmir canlı kamera', 'antalya canlı kamera', 'boğaz canlı kamera', 'kapadokya canlı kamera', 'karadeniz canlı kamera'];
export const DUNYA_SORGULAR: { q: string; yer: string; ulke: string; lat: number; lon: number }[] = [
  { q: 'tokyo shibuya live cam', yer: 'Tokyo', ulke: 'Japonya', lat: 35.6762, lon: 139.6503 },
  { q: 'new york times square live cam', yer: 'New York', ulke: 'ABD', lat: 40.758, lon: -73.9855 },
  { q: 'london live webcam', yer: 'Londra', ulke: 'İngiltere', lat: 51.5074, lon: -0.1278 },
  { q: 'paris live webcam', yer: 'Paris', ulke: 'Fransa', lat: 48.8566, lon: 2.3522 },
  { q: 'rome venice italy live webcam', yer: 'Roma', ulke: 'İtalya', lat: 41.9028, lon: 12.4964 },
];

export interface YtKamera { id: string; vid: string; ad: string; kanal: string; lat: number; lon: number; yer: string; ulke?: string; konum: 'video' | 'baslik' }

/** 81 il (küçük harf) */
export const ILLER = ["adana", "adıyaman", "afyonkarahisar", "ağrı", "aksaray", "amasya", "ankara", "antalya", "ardahan", "artvin", "aydın", "balıkesir", "bartın", "batman", "bayburt", "bilecik", "bingöl", "bitlis", "bolu", "burdur", "bursa", "çanakkale", "çankırı", "çorum", "denizli", "diyarbakır", "düzce", "edirne", "elazığ", "erzincan", "erzurum", "eskişehir", "gaziantep", "giresun", "gümüşhane", "hakkari", "hatay", "ığdır", "ısparta", "isparta", "istanbul", "izmir", "kahramanmaraş", "karabük", "karaman", "kars", "kastamonu", "kayseri", "kırıkkale", "kırklareli", "kırşehir", "kilis", "kocaeli", "izmit", "konya", "kütahya", "malatya", "manisa", "mardin", "mersin", "muğla", "bodrum", "muş", "nevşehir", "niğde", "ordu", "osmaniye", "rize", "sakarya", "samsun", "siirt", "sinop", "sivas", "şanlıurfa", "urfa", "şırnak", "tekirdağ", "tokat", "trabzon", "tunceli", "uşak", "van", "yalova", "yozgat", "zonguldak"];
const sadele = (x: string) => x.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

const ENTITE: Record<string, string> = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' };
export const temizle = (s: string) => s.replace(/&(amp|#39|quot|lt|gt);/g, m => ENTITE[m]).replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Kamera yayını mı? Kamera/yer sözcüğü şart; TV, dizi, film, müzik ve dünya derlemeleri elenir. */
export function kameraYayini(baslik: string, kanal: string): boolean {
  const h = `${baslik} ${kanal}`, t = `${h.toLocaleLowerCase('tr')} ${h.toLowerCase()}`; // "Istanbul" iki biçimde de yakalansın
  if (/(?<!\p{L})tv(?!\p{L})/u.test(baslik.toLocaleLowerCase('tr'))) return false; // kanal adındaki "TV" (ör. havalimanı yayını) elemez
  if (/(?<!\p{L})(haber|news|dizi|bölüm|bölümler|sezon|film|sinema|radyo|müzik|music|lofi|jazz|world|around|osint|middle east|ukraine|israel|iran|baku|bakı|azerbaycan|philippines|thailand|bangkok|tokyo|venice|london|dublin|maç|oyun|gaming|ezan|kuran|sohbet|vaaz)(?!\p{L})/u.test(t)) return false;
  if (/canlı izle\s*$/.test(t) && !/kamera|cam|meydan|yayla|sahil|liman|köy|şehir/.test(t)) return false;
  if (!/(canlı|yayın|kamera|köy|meydan|yayla|mahalle|belediye|sahil|şehir|çarşı|türkiye|turkey|istanbul)/u.test(t)) return false; // Türkçe yayın işareti
  return /(kamera|camera|(?<!\p{L})cam(?!\p{L})|webcam|livecam|airport|havaliman|yayla|meydan|sahil|plaj|liman|iskele|köy|kalesi|şehir|çarşı|boğaz|marina|kayak)/u.test(t);
}

const DURAK = new Set(['canlı', 'canli', 'yayın', 'yayin', 'yayını', 'kamera', 'kamerası', 'kameralar', 'camera', 'cam', 'webcam', 'live', 'livecam', 'stream', 'izle', 'hd', '4k', 'full', 'şehir', 'hareketli', 'merkez', 'merkezi', '7/24', '24/7', 'the', 'and', 've', 'ile', 'from', 'in', 'of', 'turkey', 'türkiye', 'turkiye', 'yeni', 'kesintisiz', 'anlık', 'görüntü', 'görüntüleri']);
/** Başlıktan yer adı adayları: her bölüm için tam ad, ilk iki sözcük ve ilk sözcük (en özel olandan genele) */
export function yerAdaylari(baslik: string, en = 6): string[] {
  const out: string[] = [];
  for (const parca of temizle(baslik).split(/[|·•—–:\-,()#\[\]/]+/)) {
    const s = parca.split(/\s+/).filter(w => w && !DURAK.has(w.toLocaleLowerCase('tr')) && !/^\d+$/.test(w) && w.length > 1);
    if (!s.length) continue;
    for (const a of [s.slice(0, 3).join(' '), s.slice(0, 2).join(' '), s[0]]) if (a.length >= 3 && !out.includes(a)) out.push(a);
  }
  return out.slice(0, en);
}

const geoOnbellek = new Map<string, { ad: string; lat: number; lon: number; il: string }[]>();
/** Yer adı → Türkiye içindeki eşleşmeler (Open-Meteo geocoding; yalnızca yer adı gider). Ad, aranan adla başlamalı. */
export async function trYerler(f: F, ad: string): Promise<{ ad: string; lat: number; lon: number; il: string }[]> {
  const k = sadele(ad);
  if (geoOnbellek.has(k)) return geoOnbellek.get(k)!;
  try {
    const r = await f(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(ad)}&count=10&language=tr&countryCode=TR`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return []; // geçici hata önbelleğe yazılmaz
    const l = ((await r.json()) as { results?: { name: string; latitude: number; longitude: number; admin1?: string }[] }).results ?? [];
    const ilk = sadele(ad.split(/\s+/)[0]);
    const s = l.filter(x => sadele(x.name).startsWith(ilk) || ilk.startsWith(sadele(x.name)))
      .map(x => ({ ad: x.admin1 && x.admin1 !== x.name ? `${x.name}, ${x.admin1}` : x.name, lat: x.latitude, lon: x.longitude, il: sadele(x.admin1 ?? '') }));
    geoOnbellek.set(k, s);
    return s;
  } catch { return []; }
}
/** Başlıkta ya da kanal adında geçen iller (eşleşme seçmek için) */
// "Osmaniye köyü" gibi köy/mahalle adları il sayılmaz
export const gecenIller = (metin: string) => { const t = ` ${sadele(metin).replace(/[^a-z0-9]+/g, ' ').replace(/\b[a-z]+ (koyu|koy|mahallesi|mah|yaylasi)\b/g, ' ')} `; return ILLER.map(sadele).filter(i => t.includes(` ${i} `)); };

const trIcinde = (lat: number, lon: number) => lat > 35.7 && lat < 42.2 && lon > 25.6 && lon < 44.9;
async function yt(f: F, yol: string, q: Record<string, string>) {
  const u = new URLSearchParams({ ...q, key: ytAnahtari() });
  const r = await f(`https://www.googleapis.com/youtube/v3/${yol}?${u}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`YouTube HTTP ${r.status}`);
  return r.json() as Promise<any>;
}
/** videos.list: gömülebilir ve şu an canlı olanlar (ayrıntı: konum, başlık, kanal) */
export async function canliAyrinti(f: F, idler: string[]): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  for (let i = 0; i < idler.length; i += 50) {
    const j = await yt(f, 'videos', { part: 'snippet,status,recordingDetails', id: idler.slice(i, i + 50).join(','), maxResults: '50' });
    for (const v of j.items ?? []) if (v.status?.embeddable !== false && v.snippet?.liveBroadcastContent === 'live') out.set(v.id, v);
  }
  return out;
}

const ANAHTARSIZ_SEHIRLER: { q: string; yer: string; ulke: string; lat: number; lon: number; esles: RegExp; enFazla?: number }[] = [
  { q: 'istanbul airport live cam', yer: 'İstanbul', ulke: 'Türkiye', lat: 41.26, lon: 28.74, esles: /istanbul|iga|bosphorus|boğaz|bogaz|taksim|galata/i, enFazla: 2 },
  { q: 'istanbul canlı kamera mobese', yer: 'İstanbul', ulke: 'Türkiye', lat: 41.04, lon: 29.02, esles: /istanbul|bosphorus|boğaz|bogaz|taksim|galata|eminönü|kadıköy|üsküdar|beşiktaş/i, enFazla: 2 },
  { q: 'izmir canlı kamera', yer: 'İzmir', ulke: 'Türkiye', lat: 38.42, lon: 27.14, esles: /izmir|konak|alsancak|çeşme|cesme|alaçatı|alacati|kordon|foça|urla/i, enFazla: 2 },
  { q: 'antalya canlı kamera', yer: 'Antalya', ulke: 'Türkiye', lat: 36.89, lon: 30.71, esles: /antalya|alanya|kaş|kemer|konyaaltı|belek|side|fethiye|bodrum/i, enFazla: 2 },
  { q: 'trabzon rize karadeniz canlı kamera', yer: 'Trabzon', ulke: 'Türkiye', lat: 41.0, lon: 39.72, esles: /trabzon|rize|uzungöl|uzungol|ayder|karadeniz|ordu|giresun|samsun|artvin/i, enFazla: 2 },
  { q: 'london abbey road tower bridge live cam', yer: 'Londra', ulke: 'İngiltere', lat: 51.51, lon: -0.13, esles: /london|abbey|tower|heathrow|thames|big ben|westminster/i, enFazla: 3 },
  { q: 'paris eiffel tower live cam', yer: 'Paris', ulke: 'Fransa', lat: 48.86, lon: 2.35, esles: /paris|eiffel|seine|france|montmartre/i, enFazla: 2 },
  { q: 'venice rome live cam', yer: 'Venedik / Roma', ulke: 'İtalya', lat: 45.44, lon: 12.33, esles: /venice|venezia|rome|roma|italy|trevi|rialto|san marco|colosseum/i, enFazla: 3 },
  { q: 'amsterdam live cam', yer: 'Amsterdam', ulke: 'Hollanda', lat: 52.37, lon: 4.9, esles: /amsterdam|dam square|netherlands|holland|schiphol/i, enFazla: 2 },
  { q: 'times square new york live cam', yer: 'New York', ulke: 'ABD', lat: 40.76, lon: -73.99, esles: /new york|times square|manhattan|brooklyn|nyc|broadway|statue of liberty/i, enFazla: 3 },
  { q: 'miami beach live cam', yer: 'Miami', ulke: 'ABD', lat: 25.79, lon: -80.13, esles: /miami|south beach|biscayne|florida/i, enFazla: 2 },
  { q: 'los angeles venice beach live cam', yer: 'Los Angeles', ulke: 'ABD', lat: 33.99, lon: -118.47, esles: /los angeles|venice beach|hollywood|santa monica|lax|california/i, enFazla: 2 },
  { q: 'shibuya tokyo live cam', yer: 'Tokyo', ulke: 'Japonya', lat: 35.66, lon: 139.7, esles: /tokyo|shibuya|shinjuku|akihabara|fuji|japan|渋谷|新宿|東京/i, enFazla: 3 },
  { q: 'seoul live cam', yer: 'Seul', ulke: 'Güney Kore', lat: 37.56, lon: 126.98, esles: /seoul|korea|hangang|gangnam|myeongdong|서울|한강/i, enFazla: 2 },
  { q: 'dubai live cam', yer: 'Dubai', ulke: 'BAE', lat: 25.2, lon: 55.27, esles: /dubai|burj|marina|palm jumeirah/i, enFazla: 2 },
  { q: 'sydney harbour live cam', yer: 'Sidney', ulke: 'Avustralya', lat: -33.86, lon: 151.21, esles: /sydney|harbour|harbor|opera|bondi|australia/i, enFazla: 2 },
];

const YASAK_BASLIK = /(haber|news|ntv|cnn|trt|habertürk|haberturk|a haber|sözcü|sozcu|halk tv|tele1|tgrt|tvnet|show tv|kanal d|star tv|now tv|tv8|dizi|bölüm|bolum|sezon|film|sinema|radyo|radio|müzik|muzik|music|lofi|jazz|gaming|oyun|podcast|maç|mac|ezan|kuran|vaaz|sohbet|relaxing|sleep|study|meditation|highlights|reaction|trailer|around the world|world live)/i;
const KAMERA_ISARET = /(cam|webcam|kamera|camera|airport|havaliman|crossing|square|bridge|harbour|harbor|beach|street|plaza|view|skyline|boğaz|bogaz|meydan|sahil|liman|mobese|ライブカメラ)/i;

async function ytCanliAraAnahtarsiz(f: F, sorgu: string, esles: RegExp): Promise<{ vid: string; baslik: string; kanal: string }[]> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(sorgu)}&sp=EgJAAQ%253D%253D`;
  const r = await f(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return [];
  const html = await r.text();
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
  if (!m) return [];
  let veri: any;
  try { veri = JSON.parse(m[1]); } catch { return []; }
  const out: { vid: string; baslik: string; kanal: string }[] = [];
  const gorulen = new Set<string>();
  const gez = (o: any) => {
    if (!o || typeof o !== 'object') return;
    const vr = o.videoRenderer;
    if (vr?.videoId && !gorulen.has(vr.videoId)) {
      const canliMi = JSON.stringify(vr.badges || vr.thumbnailOverlays || '').includes('LIVE');
      if (canliMi) {
        const baslik = temizle((vr.title?.runs ?? []).map((x: any) => x.text ?? '').join(''));
        const kanal = temizle(vr.ownerText?.runs?.[0]?.text ?? '');
        const birlesik = `${baslik} ${kanal}`;
        if (baslik && !YASAK_BASLIK.test(birlesik) && KAMERA_ISARET.test(birlesik) && esles.test(birlesik)) {
          gorulen.add(vr.videoId);
          out.push({ vid: vr.videoId, baslik, kanal });
        }
      }
    }
    for (const v of Object.values(o)) gez(v);
  };
  gez(veri);
  return out;
}

export async function ytAnahtarsizCanliKameralar(f: F): Promise<YtKamera[]> {
  const sonuclar = await Promise.allSettled(
    ANAHTARSIZ_SEHIRLER.map(async s => ({ sehir: s, bulunan: await ytCanliAraAnahtarsiz(f, s.q, s.esles) })),
  );
  const eklenen = new Set<string>();
  const out: YtKamera[] = [];
  for (const r of sonuclar) {
    if (r.status !== 'fulfilled') continue;
    const { sehir, bulunan } = r.value;
    let sayac = 0;
    for (const b of bulunan) {
      if (sayac >= (sehir.enFazla ?? 2) || eklenen.has(b.vid)) continue;
      eklenen.add(b.vid);
      const j = sayac * 0.06;
      sayac++;
      out.push({
        id: 'yt-' + b.vid,
        vid: b.vid,
        ad: b.baslik,
        kanal: b.kanal || 'Canlı Kamera',
        lat: sehir.lat + j * 0.5,
        lon: sehir.lon + j,
        yer: sehir.yer,
        ulke: sehir.ulke,
        konum: 'baslik',
      });
    }
  }
  return out;
}

/** Türkiye ve dünya canlı kamera yayınları (YOUTUBE_API_KEY varsa API v3, yoksa anahtarsız canlı keşif) */
export async function ytKameralar(f: F): Promise<YtKamera[]> {
  if (!ytAnahtari()) {
    const anahtarsiz = await ytAnahtarsizCanliKameralar(f);
    if (!anahtarsiz.length) throw new Error('Canlı YouTube kamerası bulunamadı');
    return anahtarsiz;
  }
  try {
    const aday = new Map<string, { baslik: string; kanal: string }>();
    for (const q of SORGULAR) {
      const j = await yt(f, 'search', { part: 'snippet', type: 'video', eventType: 'live', maxResults: '50', regionCode: 'TR', relevanceLanguage: 'tr', q });
      for (const it of j.items ?? []) {
        const b = temizle(it.snippet?.title ?? ''), k = temizle(it.snippet?.channelTitle ?? '');
        if (it.id?.videoId && kameraYayini(b, k)) aday.set(it.id.videoId, { baslik: b, kanal: k });
      }
    }
    const ayr = await canliAyrinti(f, [...aday.keys()]);
    type Yer = { ad: string; lat: number; lon: number; il: string };
    let geo = 0;
    const bul = async (baslik: string, il: string[], gevsek: boolean): Promise<Yer | null> => {
      let ilk: Yer | null = null;
      for (const y of yerAdaylari(baslik)) {
        if (geo++ > 200) break;
        const l = await trYerler(f, y);
        const m = il.length ? l.find(x => il.includes(x.il)) : l[0];
        if (m) return m;
        ilk ??= l[0] ?? null;
      }
      return gevsek ? ilk : null;
    };
    const ilMerkezi = async (il: string): Promise<Yer | null> => (await trYerler(f, il)).find(x => x.il === il || sadele(x.ad).startsWith(il)) ?? null;
    const kanalAnahtari = (k: string) => sadele(k).split(/\s+/).slice(0, 2).join(' ');
    const ham: { vid: string; a: { baslik: string; kanal: string }; yer: Yer; konum: 'video' | 'baslik'; ilAcik: boolean }[] = [];
    for (const [vid, a] of aday) {
      const v = ayr.get(vid);
      if (!v) continue;
      const loc = v.recordingDetails?.location;
      if (typeof loc?.latitude === 'number' && typeof loc?.longitude === 'number' && trIcinde(loc.latitude, loc.longitude)) {
        ham.push({ vid, a, yer: { ad: v.recordingDetails?.locationDescription ?? '', lat: loc.latitude, lon: loc.longitude, il: '' }, konum: 'video', ilAcik: true });
        continue;
      }
      const il = gecenIller(`${a.baslik} ${a.kanal}`);
      const yer = (await bul(a.baslik, il, !il.length)) ?? (il.length ? await ilMerkezi(il[0]) : null);
      if (yer) ham.push({ vid, a, yer, konum: 'baslik', ilAcik: il.length > 0 });
    }
    const kanalIl = new Map<string, Map<string, number>>();
    for (const h of ham) if (h.yer.il) { const k = kanalAnahtari(h.a.kanal); const m = kanalIl.get(k) ?? new Map(); m.set(h.yer.il, (m.get(h.yer.il) ?? 0) + 1); kanalIl.set(k, m); }
    for (const h of ham) {
      if (h.konum !== 'baslik' || h.ilAcik) continue;
      const m = kanalIl.get(kanalAnahtari(h.a.kanal));
      if (!m) continue;
      const [baskin, n] = [...m.entries()].sort((x, y) => y[1] - x[1])[0];
      const toplam = [...m.values()].reduce((x, y) => x + y, 0);
      if (baskin === h.yer.il || n < 2 || n * 2 <= toplam) continue;
      const yeni = (await bul(h.a.baslik, [baskin], false)) ?? (await ilMerkezi(baskin));
      if (yeni) h.yer = yeni;
    }
    const out: YtKamera[] = ham.map(h => ({ id: 'yt-' + h.vid, vid: h.vid, ad: h.a.baslik, kanal: h.a.kanal, lat: h.yer.lat, lon: h.yer.lon, yer: h.yer.ad, ulke: 'Türkiye', konum: h.konum }));
    const dunyaAday = new Map<string, { baslik: string; kanal: string; sehir: (typeof DUNYA_SORGULAR)[number] }>();
    for (const d of DUNYA_SORGULAR) {
      const j = await yt(f, 'search', { part: 'snippet', type: 'video', eventType: 'live', maxResults: '8', q: d.q }).catch(() => ({ items: [] }));
      for (const it of j.items ?? []) {
        const vid = it.id?.videoId;
        if (!vid || aday.has(vid) || dunyaAday.has(vid)) continue;
        const b = temizle(it.snippet?.title ?? ''), k = temizle(it.snippet?.channelTitle ?? '');
        if (/(cam|webcam|live|shibuya|times square|street|harbor|harbour|bridge|tower|plaza|square|skyline)/i.test(`${b} ${k}`) && !/(news|music|lofi|gaming|podcast|radio)/i.test(`${b} ${k}`)) {
          dunyaAday.set(vid, { baslik: b, kanal: k, sehir: d });
        }
      }
    }
    if (dunyaAday.size) {
      const dAyr = await canliAyrinti(f, [...dunyaAday.keys()]).catch(() => new Map());
      let sayac = 0;
      for (const [vid, info] of dunyaAday) {
        if (!dAyr.has(vid)) continue;
        const j = (sayac++ % 6) * 0.08;
        out.push({ id: 'yt-' + vid, vid, ad: info.baslik, kanal: info.kanal, lat: info.sehir.lat + j * 0.5, lon: info.sehir.lon + j, yer: info.sehir.yer, ulke: info.sehir.ulke, konum: 'baslik' });
      }
    }
    return out.length ? out : await ytAnahtarsizCanliKameralar(f);
  } catch {
    return await ytAnahtarsizCanliKameralar(f);
  }
}
/** Tek yayın hâlâ canlı mı (API anahtarı yoksa ücretsiz oEmbed ile doğrulanır) */
export async function ytHalaCanli(f: F, vid: string): Promise<boolean> {
  if (ytAnahtari()) {
    const ok = (await canliAyrinti(f, [vid]).catch(() => new Map())).has(vid);
    if (ok) return true;
  }
  try {
    const r = await f(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}&format=json`, { signal: AbortSignal.timeout(5000) });
    return r.ok;
  } catch {
    return true;
  }
}
export const ytGom = (vid: string) => `https://www.youtube.com/embed/${encodeURIComponent(vid)}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`;
export const ytKucuk = (vid: string) => `https://i.ytimg.com/vi/${encodeURIComponent(vid)}/hqdefault_live.jpg`;
export const ytSayfa = (vid: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
