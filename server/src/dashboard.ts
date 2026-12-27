// Bekleme ekranındaki sabah panosu: hava (Open-Meteo), döviz (TCMB), haber istatistiği, sistem durumu.
// Kural: uydurma veri yok. Bir kaynak çökerse yalnızca o alan null döner; panel "veri alınamadı" der.
import { API_KEY, BASE_URL, MOCK, PROVIDER, yetki } from './routellm.js';
import { SOURCE_COUNT, newsSnapshot } from './news.js';
import type { Device } from './types.js';

export type WeatherIcon = 'acik' | 'parcali' | 'bulutlu' | 'sis' | 'cisenti' | 'yagmur' | 'kar' | 'saganak' | 'firtina';

export interface Weather {
  city: string;
  temp: number;
  feels_like: number;
  code: number;
  description: string;
  icon: WeatherIcon;
  wind: number;
  today: { max: number; min: number; rain_prob: number | null; code: number };
  /** Önümüzdeki 12 saat (şimdiki saatten başlar) */
  hourly: { time: string; temp: number; rain_prob: number | null }[];
  sunrise: string | null;
  sunset: string | null;
  updated_at: string;
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP';
export interface MarketItem {
  code: CurrencyCode;
  name: string;
  value: number;
  change_pct: number | null;
  history: { date: string; value: number }[];
}
export interface Markets {
  items: MarketItem[];
  date: string;
  source: 'TCMB' | 'ECB' | 'demo';
}

export interface NewsStats {
  total: number;
  sources_ok: number;
  sources_total: number;
  by_category: { category: string; count: number }[];
  headlines: { title: string; source: string; category: string; image: string | null; published_at: string }[];
  /** Kaynak bazında son tarama */
  sources: { name: string; ok: boolean; count: number }[];
}

export interface SystemStats {
  routellm_ms: number | null;
  routellm_ok: boolean;
  devices_online: Device[];
  model: string;
}

export interface Dashboard {
  weather: Weather | null;
  markets: Markets | null;
  news: NewsStats;
  system: SystemStats;
  updated_at: string;
  demo: boolean;
}

const TEN_MIN = 10 * 60_000;
const FETCH_TIMEOUT = 6500;
const MET_UA = 'JarvisMarkII/3.0 (https://jarvis-gorkem.cloud.run)';

/**
 * Basit önbellek: başarılı sonucu `okMs`, başarısızlığı `failMs` boyunca tutar (kaynak çökükken her istekte
 * yeniden denenmesin). Aynı anda gelen istekler tek yüklemeyi paylaşır.
 */
function cached<T>(okMs: number, failMs: number, label: string, load: () => Promise<T | null>) {
  let at = 0;
  let value: T | null = null;
  let inflight: Promise<T | null> | null = null;
  return (): Promise<T | null> => {
    if (at && Date.now() - at < (value === null ? failMs : okMs)) return Promise.resolve(value);
    inflight ??= load()
      .catch(e => {
        console.warn(`Pano: ${label} alınamadı:`, e instanceof Error ? e.message : e);
        return null;
      })
      .then(v => {
        value = v;
        at = Date.now();
        inflight = null;
        return v;
      });
    return inflight;
  };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// ---------- Hava: Met.no (birincil, limitsiz) + Open-Meteo (yedek) ----------

// WMO hava kodu → Türkçe açıklama + ikon türü
const WMO: Record<number, [string, WeatherIcon]> = {
  0: ['Açık', 'acik'],
  1: ['Çoğunlukla açık', 'parcali'],
  2: ['Parçalı bulutlu', 'parcali'],
  3: ['Bulutlu', 'bulutlu'],
  45: ['Sisli', 'sis'],
  48: ['Kırağılı sis', 'sis'],
  51: ['Hafif çisenti', 'cisenti'],
  53: ['Çisenti', 'cisenti'],
  55: ['Yoğun çisenti', 'cisenti'],
  56: ['Dondurucu çisenti', 'cisenti'],
  57: ['Yoğun dondurucu çisenti', 'cisenti'],
  61: ['Hafif yağmur', 'yagmur'],
  63: ['Yağmurlu', 'yagmur'],
  65: ['Şiddetli yağmur', 'yagmur'],
  66: ['Dondurucu yağmur', 'yagmur'],
  67: ['Şiddetli dondurucu yağmur', 'yagmur'],
  71: ['Hafif kar', 'kar'],
  73: ['Karlı', 'kar'],
  75: ['Yoğun kar', 'kar'],
  77: ['Kar taneleri', 'kar'],
  80: ['Hafif sağanak', 'saganak'],
  81: ['Sağanak', 'saganak'],
  82: ['Şiddetli sağanak', 'saganak'],
  85: ['Kar sağanağı', 'kar'],
  86: ['Yoğun kar sağanağı', 'kar'],
  95: ['Gök gürültülü fırtına', 'firtina'],
  96: ['Dolulu fırtına', 'firtina'],
  99: ['Şiddetli dolulu fırtına', 'firtina'],
};
export const describeWeather = (code: number): [string, WeatherIcon] => WMO[code] ?? ['Bilinmiyor', 'bulutlu'];

function metSymbolToWmo(sym = ''): number {
  const s = sym.toLowerCase();
  if (s.includes('thunder')) return 95;
  if (s.includes('heavysnow')) return 75;
  if (s.includes('snow') || s.includes('sleet')) return 73;
  if (s.includes('heavyrainshowers')) return 82;
  if (s.includes('rainshowers')) return 80;
  if (s.includes('heavyrain')) return 65;
  if (s.includes('lightrain')) return 61;
  if (s.includes('rain')) return 63;
  if (s.includes('fog')) return 45;
  if (s.includes('cloudy') && !s.includes('partly')) return 3;
  if (s.includes('partlycloudy')) return 2;
  if (s.includes('fair')) return 1;
  return 0;
}

function istanbulHourStr(isoUtc: string): string {
  try {
    return new Date(isoUtc).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Istanbul' });
  } catch {
    return isoUtc.slice(11, 16);
  }
}

async function fetchWeatherMetNo(city: string, lat: number, lon: number): Promise<Weather> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
  const r = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
    headers: { 'User-Agent': MET_UA, Accept: 'application/json' },
  });
  if (!r.ok) throw new Error(`Met.no HTTP ${r.status}`);
  const j: any = await r.json();
  const series: any[] = j?.properties?.timeseries ?? [];
  if (!series.length) throw new Error('Met.no boş timeseries');

  const first = series[0];
  const det = first?.data?.instant?.details ?? {};
  const temp = num(det.air_temperature);
  const windMs = num(det.wind_speed);
  if (temp === null) throw new Error('Met.no sıcaklık eksik');
  const wind = windMs !== null ? Math.round(windMs * 3.6 * 10) / 10 : 0;
  // Basit hissedilen sıcaklık (rüzgâr soğutması)
  const feels =
    temp <= 10 && wind >= 4.8
      ? Math.round((13.12 + 0.6215 * temp - 11.37 * Math.pow(wind, 0.16) + 0.3965 * temp * Math.pow(wind, 0.16)) * 10) / 10
      : Math.round(temp * 10) / 10;

  const symNow =
    first?.data?.next_1_hours?.summary?.symbol_code ||
    first?.data?.next_6_hours?.summary?.symbol_code ||
    'partlycloudy_day';
  const code = metSymbolToWmo(symNow);
  const [description, icon] = describeWeather(code);

  const hourly: Weather['hourly'] = [];
  const next24Temps: number[] = [];
  let maxRainProb = 0;
  for (let i = 0; i < Math.min(24, series.length); i++) {
    const it = series[i];
    const t = num(it?.data?.instant?.details?.air_temperature);
    if (t === null) continue;
    next24Temps.push(t);
    const precip = num(it?.data?.next_1_hours?.details?.precipitation_amount) ?? num(it?.data?.next_6_hours?.details?.precipitation_amount) ?? 0;
    const prob = precip > 2 ? 85 : precip > 0.5 ? 60 : precip > 0.05 ? 30 : 0;
    if (prob > maxRainProb) maxRainProb = prob;
    if (hourly.length < 12) {
      hourly.push({ time: istanbulHourStr(String(it.time)), temp: Math.round(t * 10) / 10, rain_prob: prob });
    }
  }
  const max = next24Temps.length ? Math.round(Math.max(...next24Temps) * 10) / 10 : temp;
  const min = next24Temps.length ? Math.round(Math.min(...next24Temps) * 10) / 10 : temp;

  return {
    city,
    temp: Math.round(temp * 10) / 10,
    feels_like: feels,
    code,
    description,
    icon,
    wind,
    today: { max, min, rain_prob: maxRainProb, code },
    hourly,
    sunrise: null,
    sunset: null,
    updated_at: String(j?.properties?.meta?.updated_at ?? new Date().toISOString()),
  };
}

async function fetchWeatherOpenMeteo(city: string, lat: number, lon: number): Promise<Weather> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m' +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,sunrise,sunset' +
    '&hourly=temperature_2m,precipitation_probability' +
    '&timezone=Europe/Istanbul&forecast_days=2';
  const r = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  if (!r.ok) throw new Error(`Open-Meteo HTTP ${r.status}`);
  const j: any = await r.json();
  if (j?.error) throw new Error(String(j.reason || 'Open-Meteo hata'));
  const c = j.current ?? {};
  const d = j.daily ?? {};
  const temp = num(c.temperature_2m), feels = num(c.apparent_temperature), code = num(c.weather_code), wind = num(c.wind_speed_10m);
  const max = num(d.temperature_2m_max?.[0]), min = num(d.temperature_2m_min?.[0]), dayCode = num(d.weather_code?.[0]);
  if (temp === null || feels === null || code === null || wind === null || max === null || min === null || dayCode === null) {
    throw new Error('Open-Meteo cevabında eksik alan');
  }
  const [description, icon] = describeWeather(code);
  const h = j.hourly ?? {};
  const nowHour = String(c.time ?? '').slice(0, 13);
  const start = Math.max(0, (h.time ?? []).findIndex((t: string) => t.slice(0, 13) === nowHour));
  const hourly: Weather['hourly'] = [];
  for (let i = start; i < (h.time ?? []).length && hourly.length < 12; i++) {
    const t = num(h.temperature_2m?.[i]);
    if (t === null) continue;
    hourly.push({ time: String(h.time[i]).slice(11, 16), temp: t, rain_prob: num(h.precipitation_probability?.[i]) });
  }
  return {
    city,
    temp,
    feels_like: feels,
    code,
    description,
    icon,
    wind,
    today: { max, min, rain_prob: num(d.precipitation_probability_max?.[0]), code: dayCode },
    hourly,
    sunrise: d.sunrise?.[0] ? String(d.sunrise[0]).slice(11, 16) : null,
    sunset: d.sunset?.[0] ? String(d.sunset[0]).slice(11, 16) : null,
    updated_at: String(c.time ?? new Date().toISOString()),
  };
}

async function fetchWeatherCoords(city: string, lat: number, lon: number): Promise<Weather> {
  try {
    return await fetchWeatherMetNo(city, lat, lon);
  } catch (e) {
    console.warn('[hava] Met.no başarısız, Open-Meteo deneniyor:', e instanceof Error ? e.message : e);
    return await fetchWeatherOpenMeteo(city, lat, lon);
  }
}

export const getWeather = cached<Weather>(TEN_MIN, 8_000, 'hava', async () => {
  const city = process.env.WEATHER_CITY || 'İzmir';
  const lat = Number(process.env.WEATHER_LAT || 38.42);
  const lon = Number(process.env.WEATHER_LON || 27.14);
  return fetchWeatherCoords(city, lat, lon);
});

const sehirNorm = (s: string) =>
  s.replace(/[İIıi]/g, 'i').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c] ?? c).replace(/[^a-z0-9]+/g, ' ').trim();

// Türkiye ve dünya şehirleri yerel koordinat tablosu (geocoding limitine takılmaz)
const SEHIR_KOORD: Record<string, [string, number, number]> = {
  izmir: ['İzmir', 38.42, 27.14],
  istanbul: ['İstanbul', 41.01, 28.98],
  ankara: ['Ankara', 39.93, 32.86],
  antalya: ['Antalya', 36.89, 30.71],
  bursa: ['Bursa', 40.19, 29.06],
  adana: ['Adana', 37.0, 35.32],
  konya: ['Konya', 37.87, 32.48],
  gaziantep: ['Gaziantep', 37.07, 37.38],
  mersin: ['Mersin', 36.8, 34.64],
  kayseri: ['Kayseri', 38.73, 35.48],
  eskisehir: ['Eskişehir', 39.77, 30.52],
  samsun: ['Samsun', 41.29, 36.33],
  trabzon: ['Trabzon', 41.0, 39.72],
  mugla: ['Muğla', 37.22, 28.36],
  aydin: ['Aydın', 37.84, 27.85],
  denizli: ['Denizli', 37.77, 29.09],
  manisa: ['Manisa', 38.61, 27.43],
  kocaeli: ['Kocaeli', 40.77, 29.92],
  sakarya: ['Sakarya', 40.77, 30.4],
  tekirdag: ['Tekirdağ', 40.98, 27.51],
  balikesir: ['Balıkesir', 39.65, 27.88],
  canakkale: ['Çanakkale', 40.15, 26.41],
  edirne: ['Edirne', 41.68, 26.56],
  diyarbakir: ['Diyarbakır', 37.91, 40.23],
  erzurum: ['Erzurum', 39.9, 41.27],
  malatya: ['Malatya', 38.35, 38.31],
  van: ['Van', 38.49, 43.38],
  hatay: ['Hatay', 36.2, 36.16],
  bodrum: ['Bodrum', 37.04, 27.43],
  fethiye: ['Fethiye', 36.62, 29.11],
  marmaris: ['Marmaris', 36.85, 28.27],
  kusadasi: ['Kuşadası', 37.86, 27.26],
  londra: ['Londra', 51.51, -0.13],
  london: ['Londra', 51.51, -0.13],
  paris: ['Paris', 48.86, 2.35],
  berlin: ['Berlin', 52.52, 13.4],
  'new york': ['New York', 40.71, -74.01],
  tokyo: ['Tokyo', 35.68, 139.65],
  dubai: ['Dubai', 25.2, 55.27],
};

/** Belirli bir şehir sorulursa koordinat bulup anlık hava durumunu getirir */
export async function getWeatherForCity(sehir?: string): Promise<Weather | null> {
  const temiz = sehir?.trim();
  const varsayilan = process.env.WEATHER_CITY || 'İzmir';
  if (!temiz || sehirNorm(temiz) === sehirNorm(varsayilan)) return getWeather();
  const anahtar = sehirNorm(temiz);
  const yerel = SEHIR_KOORD[anahtar];
  if (yerel) {
    try { return await fetchWeatherCoords(yerel[0], yerel[1], yerel[2]); } catch { return null; }
  }
  try {
    const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(temiz)}&count=1&language=tr&format=json`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });
    if (g.ok) {
      const gj: any = await g.json();
      const hit = gj?.results?.[0];
      if (hit && typeof hit.latitude === 'number' && typeof hit.longitude === 'number') {
        return await fetchWeatherCoords(String(hit.name || temiz), hit.latitude, hit.longitude);
      }
    }
  } catch { /* Nominatim yedeğine geç */ }
  try {
    const n = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(temiz)}&format=json&limit=1`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
      headers: { 'User-Agent': MET_UA },
    });
    if (n.ok) {
      const nj: any = await n.json();
      const hit = nj?.[0];
      if (hit?.lat && hit?.lon) {
        return await fetchWeatherCoords(temiz, Number(hit.lat), Number(hit.lon));
      }
    }
  } catch { /* yoksay */ }
  return null;
}

// ---------- Döviz: TCMB (birincil) + Frankfurter ECB (yedek) + Open ER-API (son yedek) ----------

const CODES: CurrencyCode[] = ['USD', 'EUR', 'GBP'];
const NAMES: Record<CurrencyCode, string> = { USD: 'ABD Doları', EUR: 'Euro', GBP: 'İngiliz Sterlini' };
type Rates = Partial<Record<CurrencyCode, number>>;

/** TCMB XML'inden bülten tarihini (YYYY-MM-DD) ve döviz satış kurlarını okur. */
function parseTcmb(xml: string): { date: string; rates: Rates } | null {
  const t = /<Tarih_Date[^>]*\bTarih="(\d{2})\.(\d{2})\.(\d{4})"/.exec(xml);
  if (!t) return null;
  const rates: Rates = {};
  for (const code of CODES) {
    const block = new RegExp(`<Currency[^>]*\\bKod="${code}"[^>]*>([\\s\\S]*?)</Currency>`).exec(xml);
    const v = block && /<ForexSelling>\s*([\d.]+)\s*<\/ForexSelling>/.exec(block[1]);
    if (v) rates[code] = Number(v[1]);
  }
  return { date: `${t[3]}-${t[2]}-${t[1]}`, rates };
}

async function fetchTcmb(url: string, timeoutMs = 4500): Promise<{ date: string; rates: Rates } | 'yok'> {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', Accept: 'application/xml,text/xml,*/*' },
  });
  if (r.status === 404) return 'yok'; // hafta sonu / resmi tatil: bülten yok
  if (!r.ok) throw new Error(`TCMB HTTP ${r.status}`);
  const parsed = parseTcmb(await r.text());
  if (!parsed) throw new Error('TCMB XML okunamadı');
  return parsed;
}

// Geçmiş günlerin bülteni değişmez: hem kurlar hem "bülten yok" sonucu kalıcı önbelleğe girer.
const archive = new Map<string, Rates | 'yok'>();

async function archiveDay(isoDate: string): Promise<Rates | 'yok' | null> {
  const hit = archive.get(isoDate);
  if (hit) return hit;
  const [y, m, d] = isoDate.split('-');
  try {
    const res = await fetchTcmb(`https://www.tcmb.gov.tr/kurlar/${y}${m}/${d}${m}${y}.xml`, 3500);
    const value = res === 'yok' ? 'yok' : res.rates;
    archive.set(isoDate, value);
    return value;
  } catch {
    return null; // ağ hatası: önbelleğe yazma, bir dahaki sefere tekrar dene
  }
}

const shiftDay = (iso: string, days: number) => {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
};

async function fetchMarketsFrankfurter(): Promise<Markets> {
  const end = new Date().toISOString().slice(0, 10);
  const start = shiftDay(end, -14);
  const r = await fetch(`https://api.frankfurter.dev/v1/${start}..${end}?base=USD&symbols=TRY,EUR,GBP`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!r.ok) throw new Error(`Frankfurter HTTP ${r.status}`);
  const j: any = await r.json();
  const map: Record<string, Record<string, number>> = j?.rates ?? {};
  const dates = Object.keys(map).sort().slice(-7);
  if (!dates.length) throw new Error('Frankfurter boş veri');
  const lastDate = dates[dates.length - 1];

  const items: MarketItem[] = [];
  for (const code of CODES) {
    const history: { date: string; value: number }[] = [];
    for (const dt of dates) {
      const row = map[dt];
      const usdTry = num(row?.TRY);
      if (!usdTry) continue;
      const val = code === 'USD' ? usdTry : num(row?.[code]) ? usdTry / row[code] : null;
      if (val) history.push({ date: dt, value: Math.round(val * 10000) / 10000 });
    }
    if (!history.length) continue;
    const value = history[history.length - 1].value;
    const prev = history.length >= 2 ? history[history.length - 2].value : null;
    const change_pct = prev ? Math.round(((value - prev) / prev) * 10000) / 100 : null;
    items.push({ code, name: NAMES[code], value, change_pct, history });
  }
  if (!items.length) throw new Error('Frankfurter kurları eksik');
  return { items, date: lastDate, source: 'ECB' };
}

async function fetchMarketsErApi(): Promise<Markets> {
  const r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  if (!r.ok) throw new Error(`ER-API HTTP ${r.status}`);
  const j: any = await r.json();
  const rates = j?.rates ?? {};
  const usdTry = num(rates.TRY);
  if (!usdTry) throw new Error('ER-API TRY yok');
  const date = new Date().toISOString().slice(0, 10);
  const items: MarketItem[] = [];
  for (const code of CODES) {
    const val = code === 'USD' ? usdTry : num(rates[code]) ? usdTry / rates[code] : null;
    if (!val) continue;
    const value = Math.round(val * 10000) / 10000;
    items.push({ code, name: NAMES[code], value, change_pct: null, history: [{ date, value }] });
  }
  return { items, date, source: 'ECB' };
}

export const getMarkets = cached<Markets>(TEN_MIN, 8_000, 'döviz kurları', async () => {
  try {
    const today = await fetchTcmb('https://www.tcmb.gov.tr/kurlar/today.xml', 3200);
    if (today !== 'yok') {
      const days = Array.from({ length: 8 }, (_, i) => shiftDay(today.date, -(i + 1)));
      const past = await Promise.all(days.map(async date => ({ date, rates: await archiveDay(date) })));
      const businessDays = past.filter((p): p is { date: string; rates: Rates } => !!p.rates && p.rates !== 'yok').slice(0, 6);

      const items: MarketItem[] = [];
      for (const code of CODES) {
        const value = today.rates[code];
        if (value === undefined) continue;
        const history = [
          ...businessDays
            .filter(p => p.rates[code] !== undefined)
            .map(p => ({ date: p.date, value: p.rates[code]! }))
            .reverse(),
          { date: today.date, value },
        ];
        const prev = history.length >= 2 ? history[history.length - 2].value : null;
        const change_pct = prev ? Math.round(((value - prev) / prev) * 10000) / 100 : null;
        items.push({ code, name: NAMES[code], value, change_pct, history });
      }
      if (items.length) return { items, date: today.date, source: 'TCMB' };
    }
  } catch (e) {
    console.warn('[piyasa] TCMB alınamadı, Frankfurter ECB yedeği deneniyor:', e instanceof Error ? e.message : e);
  }
  try {
    return await fetchMarketsFrankfurter();
  } catch (e) {
    console.warn('[piyasa] Frankfurter alınamadı, ER-API deneniyor:', e instanceof Error ? e.message : e);
    return await fetchMarketsErApi();
  }
});

// ---------- Haber istatistiği: news.ts önbelleğinden ----------

async function getNewsStats(): Promise<NewsStats> {
  try {
    const { items, scanned, sources } = await newsSnapshot();
    const counts = new Map<string, number>();
    for (const it of items) counts.set(it.category, (counts.get(it.category) ?? 0) + 1);
    const seen = new Set<string>();
    const headlines: NewsStats['headlines'] = [];
    for (const it of items) {
      if (seen.has(it.title)) continue;
      seen.add(it.title);
      headlines.push({ title: it.title, source: it.source, category: it.category, image: it.image_url, published_at: it.published_at });
      if (headlines.length >= 15) break;
    }
    return {
      total: items.length,
      sources_ok: scanned,
      sources_total: SOURCE_COUNT,
      by_category: [...counts].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
      headlines,
      sources,
    };
  } catch (e) {
    console.warn('Pano: haber istatistiği alınamadı:', e instanceof Error ? e.message : e);
    return { total: 0, sources_ok: 0, sources_total: SOURCE_COUNT, by_category: [], headlines: [], sources: [] };
  }
}

// ---------- Sistem: beyin (model servisi) gecikmesi ----------

const pingRouteLLM = cached<{ ms: number; ok: boolean }>(60_000, 15_000, 'RouteLLM gecikmesi', async () => {
  if (!API_KEY && !PROVIDER.anahtarsiz) return { ms: 0, ok: false };
  const target = PROVIDER.id === 'gemini'
    ? `${BASE_URL}/models/gemini-3.5-flash-lite`
    : `${BASE_URL}/models`;
  const t0 = performance.now();
  const r = await fetch(target, { headers: yetki(), signal: AbortSignal.timeout(4500) });
  const ms = Math.round(performance.now() - t0);
  void r.body?.cancel().catch(() => {});
  return { ms, ok: r.ok };
});

// ---------- Demo modu: açıkça "demo" etiketli örnek veri ----------

function demoDashboard(devices: Device[]): Dashboard {
  const days = ['2026-09-24', '2026-09-25', '2026-09-26', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02'];
  const series = (start: number, step: number) => days.map((date, i) => ({ date, value: Math.round((start + i * step) * 10000) / 10000 }));
  const item = (code: CurrencyCode, start: number, step: number): MarketItem => {
    const history = series(start, step);
    const [prev, last] = history.slice(-2).map(p => p.value);
    return { code, name: NAMES[code], value: last, change_pct: Math.round(((last - prev) / prev) * 10000) / 100, history };
  };
  const [description, icon] = describeWeather(2);
  return {
    demo: true,
    updated_at: new Date().toISOString(),
    weather: { city: 'Demo şehir', temp: 21, feels_like: 19, code: 2, description, icon, wind: 12, today: { max: 23, min: 15, rain_prob: 10, code: 2 }, hourly: Array.from({ length: 12 }, (_, i) => ({ time: `${String((12 + i) % 24).padStart(2, '0')}:00`, temp: 21 - Math.abs(i - 3) * 0.6, rain_prob: 10 })), sunrise: '07:10', sunset: '18:40', updated_at: new Date().toISOString() },
    markets: { source: 'demo', date: days[days.length - 1], items: [item('USD', 41.6, 0.04), item('EUR', 48.9, 0.03), item('GBP', 55.8, -0.02)] },
    news: {
      total: 5,
      sources_ok: 4,
      sources_total: 4,
      by_category: [{ category: 'gundem', count: 2 }, { category: 'ekonomi', count: 2 }, { category: 'spor', count: 1 }],
      sources: [{ name: 'Demo Ajans', ok: true, count: 2 }, { name: 'Demo Finans', ok: true, count: 1 }, { name: 'Demo Spor', ok: true, count: 1 }, { name: 'Demo TV', ok: false, count: 0 }],
      headlines: [
        { title: 'Demo: Merkez Bankası faiz kararını açıkladı', source: 'Demo Ajans', category: 'ekonomi', image: null, published_at: new Date().toISOString() },
        { title: 'Demo: Dolar/TL haftayı yatay kapattı', source: 'Demo Finans', category: 'ekonomi', image: null, published_at: new Date().toISOString() },
        { title: "Demo: İzmir'de 4,6 büyüklüğünde deprem", source: 'Demo Ajans', category: 'gundem', image: null, published_at: new Date().toISOString() },
        { title: 'Demo: Milli takım kadrosu açıklandı', source: 'Demo Spor', category: 'spor', image: null, published_at: new Date().toISOString() },
      ],
    },
    system: { routellm_ms: null, routellm_ok: false, devices_online: devices, model: 'demo' },
  };
}

export async function buildDashboard(opts: { devices: Device[]; model: string }): Promise<Dashboard> {
  // Demo modunda da hava, kur ve haberler gerçek (ücretsiz kaynaklar); yalnızca kaynak düşerse örnek veri
  const [weather, markets, news, ping] = await Promise.all([getWeather(), getMarkets(), getNewsStats(), MOCK ? null : pingRouteLLM()]);
  if (MOCK && !weather && !markets) return demoDashboard(opts.devices);
  return {
    demo: MOCK,
    updated_at: new Date().toISOString(),
    weather,
    markets,
    news,
    system: { routellm_ms: ping?.ok ? ping.ms : null, routellm_ok: !!ping?.ok, devices_online: opts.devices, model: MOCK ? 'demo' : opts.model },
  };
}
