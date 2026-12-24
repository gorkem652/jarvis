// Ultron'un Gözü · veri katmanları. Her katman ayrı bir servis: ortak arayüz getir() → {updatedAt, items[], summary{}}.
// Zaman aşımı (≤ 5 sn), sınırlı yeniden deneme, önbellek; kaynak çökerse son başarılı veri "eski" etiketiyle, hiç veri
// yoksa "yok" (VERİ YOK). Katmanlar yalnızca istendiğinde (modül açıkken) yenilenir; arka planda sorgu yapılmaz.
// Kaynaklar (2026-11 itibarıyla doğrulandı): USGS GeoJSON özet akışı, AFAD apiv2 (servisnet), Kandilli lst0.asp,
// OpenSky REST states/all (anahtarsız ya da OAuth2 istemci kimliğiyle), NASA FIRMS area CSV (MAP_KEY), CelesTrak gp.php
// TLE, mevcut haber modu (news.ts), Bekçi kayıtları + USOM listesi, Open-Meteo forecast.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newsSnapshot } from '../../news.js';
import { yerBul } from '../../worldPlaces.js';
import { kayitlariOku } from '../../bekci/depo.js';
import { usomSatir } from '../../bekci/kaynaklar.js';
import { BOLGE, icinde, usgsYer } from './cografya.js';
import { aktifUydular, askeriGetir, bolgeAdi, karadenizde, type Hava } from './izci.js';
import { bolgeKameralari, type KameraNokta } from './kamera.js';
import { ytKameralar } from './ytkamera.js';

type F = typeof fetch;
export type KatmanAdi = 'deprem_dunya' | 'deprem_tr' | 'ucus' | 'gemi' | 'yangin' | 'uydu' | 'haber' | 'siber' | 'hava' | 'askeri' | 'kamera';
export type Durum = 'ok' | 'eski' | 'yok';
export type Ozet = Record<string, number | string | null>;
export interface KatmanVeri<I = any> {
  ad: KatmanAdi; kaynak: string; updatedAt: string | null; durum: Durum; hata?: string; items: I[]; summary: Ozet;
}
interface Ham<I> { kaynak: string; items: I[]; summary: Ozet }

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
export const SAHNE = path.join(KOK, 'scenes', 'ultron');
export function ayar(): any {
  try { return JSON.parse(fs.readFileSync(path.join(SAHNE, 'config.json'), 'utf8')); } catch { return { goz: { yenileme_sn: {}, tehlike: { agirlik: {} } }, buyuk_sehirler: [] }; }
}
const zamanAsimi = () => Number(ayar().goz?.zaman_asimi_ms) || 5000;
const tekrar = () => Math.max(0, Math.min(3, Number(ayar().goz?.yeniden_deneme ?? 1)));

/** Zaman aşımlı istek; ağ hatasında ya da 5xx'te sınırlı yeniden deneme */
async function iste(f: F, url: string, init: RequestInit = {}): Promise<Response> {
  let son: unknown;
  for (let i = 0; i <= tekrar(); i++) {
    try {
      const r = await f(url, { ...init, signal: AbortSignal.timeout(zamanAsimi()) });
      if (r.status >= 500 && i < tekrar()) { son = new Error(`HTTP ${r.status}`); continue; }
      return r;
    } catch (e) { son = e; }
  }
  throw son instanceof Error ? son : new Error(String(son));
}

/** Önbellekli katman: TTL dolunca yeniler; hata olursa son başarılı veri "eski", hiç yoksa "yok" */
export class Katman<I = any> {
  private son: KatmanVeri<I> | null = null;
  private zaman = 0;
  private suren: Promise<KatmanVeri<I>> | null = null;
  constructor(readonly ad: KatmanAdi, readonly kaynakAdi: string, private ttl: () => number, private getirFn: (f: F) => Promise<Ham<I>>) {}
  async getir(f: F = fetch, zorla = false): Promise<KatmanVeri<I>> {
    if (!zorla && this.son && Date.now() - this.zaman < this.ttl() * 1000) return this.son;
    if (this.suren) return this.suren;
    this.suren = (async () => {
      try {
        const h = await this.getirFn(f);
        this.son = { ad: this.ad, kaynak: h.kaynak, updatedAt: new Date().toISOString(), durum: 'ok', items: h.items, summary: h.summary };
        this.zaman = Date.now();
        return this.son;
      } catch (e) {
        const hata = (e as Error).message.slice(0, 160);
        console.warn(`[ultron-göz] ${this.ad}: ${hata}`);
        // Eski veri: bir sonraki denemeye kadar kısa bekleme (kaynağı dövmemek için TTL'nin dörtte biri)
        this.zaman = Date.now() - this.ttl() * 750;
        if (this.son) return (this.son = { ...this.son, durum: 'eski', hata });
        return { ad: this.ad, kaynak: this.kaynakAdi, updatedAt: null, durum: 'yok', hata, items: [], summary: {} };
      } finally { this.suren = null; }
    })();
    return this.suren;
  }
  /** Test için: önbelleği boşalt */
  sifirla() { this.son = null; this.zaman = 0; }
}

const sn = (k: string, varsayilan: number) => () => Number(ayar().goz?.yenileme_sn?.[k]) || varsayilan;
const yuvarla = (x: number, b = 1) => Math.round(x * 10 ** b) / 10 ** b;

// ---------------------------------------------------------------- 🌋 Depremler (dünya) · USGS

export interface Deprem { id: string; lat: number; lon: number; mag: number; yer: string; t: number; derinlik: number; tr?: boolean }
export const USGS_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson';

export function usgsAyristir(j: any, simdi = Date.now()): Ham<Deprem> {
  if (!Array.isArray(j?.features)) throw new Error('USGS cevabı beklenen biçimde değil');
  const items: Deprem[] = [];
  for (const ft of j.features) {
    const p = ft.properties ?? {}, c = ft.geometry?.coordinates;
    if (typeof p.mag !== 'number' || !Array.isArray(c)) continue;
    items.push({ id: String(ft.id), lon: c[0], lat: c[1], derinlik: c[2] ?? 0, mag: p.mag, yer: usgsYer(String(p.place ?? '')), t: Number(p.time) });
  }
  const gun = items.filter(d => simdi - d.t <= 86_400_000);
  const saat = gun.filter(d => simdi - d.t <= 3_600_000);
  const en = gun.reduce<Deprem | null>((a, d) => (!a || d.mag > a.mag ? d : a), null);
  return {
    kaynak: 'USGS', items: gun.sort((a, b) => b.mag - a.mag),
    summary: { quakes_1h: saat.length, quakes_24h: gun.length, quakes_24h_m45: gun.filter(d => d.mag >= 4.5).length, max_mag_24h: en ? yuvarla(en.mag) : null, max_place_24h: en?.yer ?? null, max_lat: en?.lat ?? null, max_lon: en?.lon ?? null },
  };
}

// ---------------------------------------------------------------- 🌋 Depremler (Türkiye) · AFAD, yedek Kandilli

const iso = (d: Date) => d.toISOString().slice(0, 19);
export const afadUrl = (simdi = Date.now()) => `https://servisnet.afad.gov.tr/apigateway/deprem/apiv2/event/filter?start=${iso(new Date(simdi - 86_400_000))}&end=${iso(new Date(simdi + 600_000))}&minmag=1`;
export const KANDILLI_URL = 'http://www.koeri.boun.edu.tr/scripts/lst0.asp';

/** AFAD apiv2: tarih alanı UTC (bölge eki yok) */
export function afadAyristir(j: any): Deprem[] {
  if (!Array.isArray(j)) throw new Error('AFAD cevabı beklenen biçimde değil');
  return j.map((e: any) => ({
    id: 'afad-' + e.eventID, lat: Number(e.latitude), lon: Number(e.longitude), derinlik: Number(e.depth), mag: Number(e.magnitude),
    yer: String(e.location ?? ''), t: Date.parse(String(e.date) + 'Z'), tr: (e.country ?? 'Türkiye') === 'Türkiye',
  })).filter((d: Deprem) => Number.isFinite(d.lat) && Number.isFinite(d.mag) && Number.isFinite(d.t));
}

/** Kandilli son 500 deprem listesi (<pre> içinde sabit sütunlar; saat Türkiye saati, UTC+3) */
export function kandilliAyristir(metin: string): Deprem[] {
  const out: Deprem[] = [];
  for (const s of metin.split('\n')) {
    const m = s.match(/^(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2}):(\d{2})\s+(-?[\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+?)\s{2,}/);
    if (!m) continue;
    const [, y, mo, d, h, mi, se, la, lo, de, md, ml, mw, yer] = m;
    const mag = [ml, mw, md].map(Number).find(x => Number.isFinite(x) && x > 0);
    if (mag == null) continue;
    out.push({ id: `kandilli-${y}${mo}${d}${h}${mi}${se}`, lat: Number(la), lon: Number(lo), derinlik: Number(de), mag, yer: yer.trim(), t: Date.UTC(+y, +mo - 1, +d, +h - 3, +mi, +se), tr: true });
  }
  return out;
}

export function trOzet(items: Deprem[], kaynak: string, simdi = Date.now()): Ham<Deprem> {
  const gun = items.filter(d => simdi - d.t <= 86_400_000 && simdi - d.t >= -600_000);
  const en = gun.reduce<Deprem | null>((a, d) => (!a || d.mag > a.mag ? d : a), null);
  return {
    kaynak, items: gun.sort((a, b) => b.t - a.t),
    summary: { tr_quakes_24h: gun.length, tr_quakes_1h: gun.filter(d => simdi - d.t <= 3_600_000).length, tr_quakes_24h_m3: gun.filter(d => d.mag >= 3).length, tr_max_mag: en ? yuvarla(en.mag) : null, tr_max_place: en?.yer ?? null, tr_max_lat: en?.lat ?? null, tr_max_lon: en?.lon ?? null },
  };
}

// ---------------------------------------------------------------- ✈️ Uçuşlar · OpenSky

/** [lat, lon, yön (derece), irtifa (m), çağrı kodu, ülke, ICAO24 hex] */
/** [enlem, boylam, yön°, irtifa m, çağrı kodu, ülke, hex, hız km/sa] */
export type Ucak = [number, number, number, number, string, string, string, number];
let openskyToken: { deger: string; bitis: number } | null = null;
async function openskyBaslik(f: F): Promise<Record<string, string>> {
  const id = process.env.OPENSKY_CLIENT_ID?.trim(), sir = process.env.OPENSKY_CLIENT_SECRET?.trim();
  if (!id || !sir) return {};
  if (!openskyToken || Date.now() > openskyToken.bitis) {
    const r = await iste(f, 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: sir }).toString(),
    });
    if (!r.ok) throw new Error(`OpenSky kimlik doğrulama HTTP ${r.status}`);
    const j = (await r.json()) as { access_token: string; expires_in: number };
    openskyToken = { deger: j.access_token, bitis: Date.now() + (j.expires_in - 60) * 1000 };
  }
  return { Authorization: `Bearer ${openskyToken.deger}` };
}
export const openskyAnahtarli = () => !!(process.env.OPENSKY_CLIENT_ID?.trim() && process.env.OPENSKY_CLIENT_SECRET?.trim());

export function openskyAyristir(j: any, enFazla = 5000): Ham<Ucak> {
  if (!j || !('states' in j)) throw new Error('OpenSky cevabı beklenen biçimde değil');
  const havada: Ucak[] = [];
  for (const s of j.states ?? []) {
    if (s[8] === true || typeof s[6] !== 'number' || typeof s[5] !== 'number') continue; // yerde ya da konumsuz
    havada.push([s[6], s[5], Number(s[10]) || 0, Math.round(Number(s[13] ?? s[7]) || 0), String(s[1] ?? '').trim(), String(s[2] ?? ''), String(s[0] ?? '').toLowerCase(), Math.round((Number(s[9]) || 0) * 3.6)]);
  }
  const tr = havada.filter(u => icinde(BOLGE.turkiye, u[0], u[1])).length;
  // Dünya görünümü: eşit adımlı örnekleme (deterministik); Türkiye'dekiler her zaman kalır
  let items = havada;
  if (havada.length > enFazla) {
    const trU = havada.filter(u => icinde(BOLGE.turkiye, u[0], u[1]));
    const diger = havada.filter(u => !icinde(BOLGE.turkiye, u[0], u[1]));
    const adim = diger.length / Math.max(1, enFazla - trU.length);
    items = [...trU, ...Array.from({ length: Math.max(0, enFazla - trU.length) }, (_, i) => diger[Math.floor(i * adim)]).filter(Boolean)];
  }
  return { kaynak: 'OpenSky', items, summary: { flights_now: havada.length, tr_flights: tr, ornek: items.length } };
}

const ADSB_HUBS: [number, number][] = [
  [41.0, 29.0],   // İstanbul · Marmara · Batı Türkiye
  [38.5, 35.0],   // Orta Anadolu · Akdeniz · Karadeniz
  [50.0, 8.5],    // Orta Avrupa (Frankfurt)
  [51.5, -0.1],   // Batı Avrupa (Londra)
  [41.9, 12.5],   // İtalya · Akdeniz
  [25.2, 55.3],   // Orta Doğu (Dubai)
  [40.7, -74.0],  // ABD Doğu (New York)
  [34.0, -118.2], // ABD Batı (Los Angeles)
  [41.8, -87.6],  // ABD Orta (Chicago)
  [35.6, 139.7],  // Japonya (Tokyo)
  [1.35, 103.8],  // Güneydoğu Asya (Singapur)
  [-23.5, -46.6], // Güney Amerika (São Paulo)
];

async function adsbLolKureselUcaklar(f: F, enFazla = 5000): Promise<Ham<Ucak>> {
  const sonuclar = await Promise.allSettled(
    ADSB_HUBS.map(([lat, lon]) =>
      f(`https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/250`, {
        headers: { 'User-Agent': 'jarvis-ultron-goz/1.0' },
        signal: AbortSignal.timeout(9000),
      }).then(r => (r.ok ? r.json() : null)),
    ),
  );
  const tekil = new Map<string, Ucak>();
  for (const s of sonuclar) {
    if (s.status !== 'fulfilled' || !Array.isArray(s.value?.ac)) continue;
    for (const a of s.value.ac) {
      if (typeof a?.lat !== 'number' || typeof a?.lon !== 'number') continue;
      if (a.alt_baro === 'ground') continue;
      const hex = String(a.hex ?? '').trim().toLowerCase();
      if (!hex || tekil.has(hex)) continue;
      const irtifaM = typeof a.alt_baro === 'number' ? Math.max(0, Math.round(a.alt_baro * 0.3048)) : typeof a.alt_geom === 'number' ? Math.max(0, Math.round(a.alt_geom * 0.3048)) : 0;
      const hizKm = typeof a.gs === 'number' ? Math.round(a.gs * 1.852) : 0;
      const yon = typeof a.track === 'number' ? Math.round(a.track) : 0;
      const cs = String(a.flight ?? '').trim();
      const ulke = String(a.r ?? '');
      tekil.set(hex, [a.lat, a.lon, yon, irtifaM, cs, ulke, hex, hizKm]);
    }
  }
  const havada = [...tekil.values()];
  if (!havada.length) throw new Error('adsb.lol uçuş verisi boş');
  const tr = havada.filter(u => icinde(BOLGE.turkiye, u[0], u[1])).length;
  let items = havada;
  if (havada.length > enFazla) {
    const trU = havada.filter(u => icinde(BOLGE.turkiye, u[0], u[1]));
    const diger = havada.filter(u => !icinde(BOLGE.turkiye, u[0], u[1]));
    const adim = diger.length / Math.max(1, enFazla - trU.length);
    items = [...trU, ...Array.from({ length: Math.max(0, enFazla - trU.length) }, (_, i) => diger[Math.floor(i * adim)]).filter(Boolean)];
  }
  return { kaynak: 'adsb.lol', items, summary: { flights_now: havada.length, tr_flights: tr, ornek: items.length } };
}

// ---------------------------------------------------------------- 🔥 Yangınlar · NASA FIRMS

/** [lat, lon, frp (MW)] */
export type Yangin = [number, number, number];
export const firmsUrl = (anahtar: string, uydu = 'VIIRS_SNPP_NRT') => `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(anahtar)}/${uydu}/world/1`;
/** Anahtarsız, herkese açık son 24 saat dosyaları (NASA FIRMS "active fire data") */
export const FIRMS_ACIK = [
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv',
];

export function firmsAyristir(csv: string, enFazla = 6000): Ham<Yangin> {
  const satir = csv.trim().split('\n');
  const bas = satir.shift()?.split(',') ?? [];
  const iLat = bas.indexOf('latitude'), iLon = bas.indexOf('longitude'), iGuven = bas.indexOf('confidence'), iFrp = bas.indexOf('frp');
  if (iLat < 0 || iLon < 0) throw new Error(csv.length < 200 ? `FIRMS: ${csv.trim().slice(0, 80)}` : 'FIRMS CSV başlığı beklenen biçimde değil');
  const hepsi: Yangin[] = [];
  for (const s of satir) {
    const c = s.split(',');
    const g = iGuven >= 0 ? c[iGuven] : 'n';
    if (g === 'l' || (Number.isFinite(Number(g)) && Number(g) < 30)) continue; // düşük güvenli tespitler sayılmaz
    const lat = Number(c[iLat]), lon = Number(c[iLon]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) hepsi.push([lat, lon, iFrp >= 0 ? Number(c[iFrp]) || 0 : 0]);
  }
  const adim = hepsi.length / enFazla;
  const items = hepsi.length > enFazla ? Array.from({ length: enFazla }, (_, i) => hepsi[Math.floor(i * adim)]) : hepsi;
  return {
    kaynak: 'NASA FIRMS',
    items,
    summary: { fires_24h: hepsi.length, fires_24h_amazon: hepsi.filter(y => icinde(BOLGE.amazon, y[0], y[1])).length, fires_24h_tr: hepsi.filter(y => icinde(BOLGE.turkiye, y[0], y[1])).length },
  };
}

// ---------------------------------------------------------------- 🛰️ Uydular · CelesTrak TLE

export interface Uydu { ad: string; tle1: string; tle2: string; grup: 'istasyon' | 'turk' }
const TURK_ADLAR = ['TURKSAT', 'GOKTURK', 'IMECE', 'RASAT'];
const ESKI_TURK = /TURKSAT 1B|TURKSAT 1C|TURKSAT 2A|3USAT/; // görevini bitirmiş (mezarlık yörüngesi) ya da küçük deneme uyduları
export function tleAyristir(metin: string, grup: Uydu['grup']): Uydu[] {
  const s = metin.split(/\r?\n/).map(x => x.trimEnd()).filter(Boolean);
  const out: Uydu[] = [];
  for (let i = 0; i < s.length - 2; i++) {
    if (s[i + 1]?.startsWith('1 ') && s[i + 2]?.startsWith('2 ')) { out.push({ ad: s[i].trim(), tle1: s[i + 1], tle2: s[i + 2], grup }); i += 2; }
  }
  return out;
}

// ---------------------------------------------------------------- 📰 Haberler · mevcut haber modu servisi

export interface HaberNoktasi { baslik: string; kaynak: string; zaman: string; yer: string | null; lat: number | null; lon: number | null; sonDakika: boolean }
export function haberAyristir(items: { title: string; source: string; published_at: string; category?: string }[], simdi = Date.now()): Ham<HaberNoktasi> {
  const son3 = items.filter(i => simdi - Date.parse(i.published_at) <= 3 * 3_600_000);
  const nokta: HaberNoktasi[] = son3.map(i => {
    const y = yerBul(i.title);
    return { baslik: i.title, kaynak: i.source, zaman: i.published_at, yer: y?.yer ?? null, lat: y?.konum[0] ?? null, lon: y?.konum[1] ?? null, sonDakika: /son dak[iı]ka|fla[şs] haber|^flaş/i.test(i.title) }; // bazı beslemelerin saati kaymış: süreye değil başlığa bakılır
  });
  return {
    kaynak: 'Haber modu',
    items: nokta.sort((a, b) => Date.parse(b.zaman) - Date.parse(a.zaman)),
    summary: { headlines_3h: nokta.length, breaking_now: nokta.filter(n => n.sonDakika).length, placed: nokta.filter(n => n.yer).length, tr_headlines: nokta.filter(n => !n.yer).length },
  };
}

// ---------------------------------------------------------------- ⚡ Siber · Bekçi + USOM (+ isteğe bağlı URLhaus)

/** Yalnızca sayılar: mesaj içeriği, gönderen ve link adresi asla çıkmaz */
export function siberOzet(kayitlar: { zaman: string; seviye: string; linkler?: unknown[]; demo?: boolean }[], usom: number | null, urlhaus: number | null, simdi = new Date()): Ham<never> {
  const bugun = simdi.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const b = kayitlar.filter(k => !k.demo && new Date(k.zaman).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) === bugun && k.seviye !== 'temiz');
  return {
    kaynak: urlhaus != null ? 'Bekçi · USOM · URLhaus' : 'Bekçi · USOM',
    items: [],
    summary: { malicious_messages_today: b.length, dangerous_today: b.filter(k => k.seviye === 'tehlikeli').length, malicious_links_today: b.reduce((a, k) => a + (k.linkler?.length ?? 0), 0), usom_list_size: usom, urlhaus_recent: urlhaus },
  };
}

// ---------------------------------------------------------------- 🌦️ Hava · Open-Meteo

export interface HavaNoktasi { ad: string; lat: number; lon: number; sicaklik: number; hamle: number; yagis: number; kod: number; uyarilar: string[]; ev?: boolean }
export function havaUyarilari(h: { sicaklik: number; hamle: number; yagis: number; kod: number }): string[] {
  const u: string[] = [];
  if (h.kod >= 95) u.push('gök gürültülü fırtına');
  else if (h.hamle >= 60) u.push('fırtına');
  if (h.sicaklik >= 38) u.push('aşırı sıcak');
  if (h.sicaklik <= -10) u.push('aşırı soğuk');
  if (h.yagis >= 7) u.push('yoğun yağış');
  return u;
}
export function havaAyristir(j: any, sehirler: { ad: string; lat: number; lon: number; ev?: boolean }[]): Ham<HavaNoktasi> {
  const liste = Array.isArray(j) ? j : [j];
  if (!liste[0]?.current) throw new Error('Open-Meteo cevabı beklenen biçimde değil');
  const items: HavaNoktasi[] = liste.map((x: any, i: number) => {
    const c = x.current;
    const h = { sicaklik: yuvarla(c.temperature_2m), hamle: Math.round(c.wind_gusts_10m ?? c.wind_speed_10m ?? 0), yagis: yuvarla(c.precipitation ?? 0), kod: Number(c.weather_code ?? 0) };
    return { ad: sehirler[i].ad, lat: sehirler[i].lat, lon: sehirler[i].lon, ...h, uyarilar: havaUyarilari(h), ev: sehirler[i].ev };
  });
  const ev = items.find(i => i.ev);
  return { kaynak: 'Open-Meteo', items, summary: { weather_alerts: items.reduce((a, i) => a + i.uyarilar.length, 0), home_temp: ev?.sicaklik ?? null, home_city: ev?.ad ?? null } };
}

// ---------------------------------------------------------------- Katmanlar

let evSehri: { ad: string; lat: number; lon: number } | null = null;
let gemiAdCache: Map<number, string> | null = null;
let gemiAdZaman = 0;
export const evSehriAyarla = (s: { ad: string; lat: number; lon: number } | null) => { evSehri = s; KATMAN.hava.sifirla(); };

export const KATMAN = {
  deprem_dunya: new Katman<Deprem>('deprem_dunya', 'USGS', sn('deprem_dunya', 60), async f => {
    const r = await iste(f, USGS_URL);
    if (!r.ok) throw new Error(`USGS HTTP ${r.status}`);
    return usgsAyristir(await r.json());
  }),
  deprem_tr: new Katman<Deprem>('deprem_tr', 'AFAD', sn('deprem_tr', 60), async f => {
    try {
      const r = await iste(f, afadUrl(), { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`AFAD HTTP ${r.status}`);
      return trOzet(afadAyristir(await r.json()), 'AFAD');
    } catch (e) {
      console.warn(`[ultron-göz] AFAD alınamadı (${(e as Error).message}); Kandilli deneniyor`);
      const r = await iste(f, KANDILLI_URL);
      if (!r.ok) throw new Error(`Kandilli HTTP ${r.status}`);
      return trOzet(kandilliAyristir(new TextDecoder('windows-1254').decode(await r.arrayBuffer())), 'Kandilli');
    }
  }),
  ucus: new Katman<Ucak>('ucus', 'OpenSky · adsb.lol', () => (openskyAnahtarli() ? sn('ucus', 30)() : sn('ucus_anahtarsiz', 90)()), async f => {
    const enFazla = Number(ayar().goz?.en_fazla_ucak) || 5000;
    try {
      const r = await f('https://opensky-network.org/api/states/all', {
        headers: { 'User-Agent': 'jarvis-ultron-goz/1.0', ...(await openskyBaslik(f)) },
        signal: AbortSignal.timeout(openskyAnahtarli() ? zamanAsimi() : 3500),
      });
      if (!r.ok) throw new Error(`OpenSky HTTP ${r.status}`);
      const h = openskyAyristir(await r.json(), enFazla);
      if (h.items.length > 0) return h;
      throw new Error('OpenSky boş döndü');
    } catch (e) {
      console.warn(`[ultron-göz] OpenSky alınamadı (${(e as Error).message}); adsb.lol küresel yedeğe geçiliyor`);
      return adsbLolKureselUcaklar(f, enFazla);
    }
  }),
  // Gemiler: Fintraffic Digitraffic Marine AIS (ücretsiz, anahtarsız canlı gemi konumları + adları)
  gemi: new Katman<[number, number, number, number, string, number]>('gemi', 'Digitraffic AIS', sn('gemi', 120), async f => {
    const baslik = { 'Digitraffic-User': 'Jarvis-Ultron/1.0', Accept: 'application/json' };
    if (!gemiAdCache || Date.now() - gemiAdZaman > 30 * 60_000) {
      f('https://meri.digitraffic.fi/api/ais/v1/vessels', { headers: baslik, signal: AbortSignal.timeout(12_000) })
        .then(r => (r.ok ? r.json() : null))
        .then((arr: any) => {
          if (!Array.isArray(arr)) return;
          const m = new Map<number, string>();
          for (const v of arr) if (v?.mmsi && v?.name) m.set(Number(v.mmsi), String(v.name).trim());
          gemiAdCache = m;
          gemiAdZaman = Date.now();
        })
        .catch(() => {});
    }
    const r = await f('https://meri.digitraffic.fi/api/ais/v1/locations', { headers: baslik, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) throw new Error(`Digitraffic AIS HTTP ${r.status}`);
    const j: any = await r.json();
    const features: any[] = Array.isArray(j?.features) ? j.features : [];
    const items: [number, number, number, number, string, number][] = [];
    let hareketli = 0;
    for (const ft of features) {
      const c = ft?.geometry?.coordinates;
      if (!Array.isArray(c) || c.length < 2) continue;
      const lon = Number(c[0]), lat = Number(c[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const p = ft?.properties ?? {};
      const mmsi = Number(ft?.mmsi ?? p.mmsi ?? 0);
      const sog = Number(p.sog ?? 0);
      const yon = Number.isFinite(Number(p.cog)) ? Math.round(Number(p.cog)) : Number.isFinite(Number(p.heading)) && Number(p.heading) <= 360 ? Math.round(Number(p.heading)) : 0;
      if (sog >= 0.5) hareketli++;
      const ad = gemiAdCache?.get(mmsi) ?? `MMSI ${mmsi}`;
      items.push([Math.round(lat * 10000) / 10000, Math.round(lon * 10000) / 10000, Math.round(sog * 10) / 10, yon, ad, mmsi]);
      if (items.length >= 2500) break;
    }
    if (!items.length) throw new Error('AIS gemi verisi boş');
    return { kaynak: 'Digitraffic AIS', items, summary: { ships_now: items.length, moving_now: hareketli } };
  }),
  yangin: new Katman<Yangin>('yangin', 'NASA FIRMS', sn('yangin', 900), async f => {
    const k = process.env.NASA_FIRMS_MAP_KEY?.trim();
    const enFazla = Number(ayar().goz?.en_fazla_yangin) || 6000;
    // Anahtar yoksa NASA'nın herkese açık 24 saatlik dosyaları (anahtarsız; NOAA-20, yedek NOAA-21)
    const adresler = k ? [firmsUrl(k)] : FIRMS_ACIK;
    let son: Error | null = null;
    for (const u of adresler) {
      try {
        const r = await f(u, { signal: AbortSignal.timeout(Math.max(zamanAsimi(), 25_000)) }); // dünya CSV'si birkaç MB
        if (!r.ok) throw new Error(`FIRMS HTTP ${r.status}`);
        const h = firmsAyristir(await r.text(), enFazla);
        if (!h.items.length && !k) throw new Error('FIRMS dosyası boş');
        return h;
      } catch (e) { son = e as Error; }
    }
    throw son ?? new Error('FIRMS alınamadı');
  }),
  uydu: new Katman<Uydu>('uydu', 'CelesTrak', sn('uydu_tle', 21600), async f => {
    const al = async (q: string, grup: Uydu['grup']) => {
      const r = await iste(f, `https://celestrak.org/NORAD/elements/gp.php?${q}&FORMAT=tle`);
      if (!r.ok) throw new Error(`CelesTrak HTTP ${r.status}`);
      return tleAyristir(await r.text(), grup);
    };
    const ist = (await al('GROUP=stations', 'istasyon')).filter(u => /^ISS \(ZARYA\)|^CSS \(TIANHE\)/.test(u.ad));
    const turk = (await Promise.all(TURK_ADLAR.map(n => al(`NAME=${n}`, 'turk').catch(() => [] as Uydu[])))).flat().filter(u => !ESKI_TURK.test(u.ad) && !/ELARASAT/.test(u.ad));
    if (!ist.length && !turk.length) throw new Error('CelesTrak boş döndü');
    const kat = await aktifUydular(f).catch(() => null); // aktif uydu sayısı (ayrı önbellek; yoksa yalnızca izlenenler)
    return { kaynak: 'CelesTrak', items: [...ist, ...turk], summary: { uydu_sayisi: kat?.toplam ?? ist.length + turk.length, aktif_uydu: kat?.toplam ?? null, starlink: kat?.starlink ?? null, turk_uydu: turk.length } };
  }),
  haber: new Katman<HaberNoktasi>('haber', 'Haber modu', sn('haber', 300), async () => {
    const s = await newsSnapshot();
    if (!s.items.length) throw new Error('haber modunda manşet yok');
    return haberAyristir(s.items);
  }),
  siber: new Katman<never>('siber', 'Bekçi · USOM', sn('siber', 900), async f => {
    let urlhaus: number | null = null;
    const k = process.env.URLHAUS_AUTH_KEY?.trim();
    if (process.env.URLHAUS_ENABLED === 'true' && k) {
      try {
        const r = await iste(f, 'https://urlhaus-api.abuse.ch/v1/urls/recent/limit/1000/', { headers: { 'Auth-Key': k } });
        if (r.ok) { const j = (await r.json()) as { urls?: { date_added: string }[] }; urlhaus = (j.urls ?? []).filter(u => Date.now() - Date.parse(u.date_added.replace(' UTC', 'Z').replace(' ', 'T')) <= 86_400_000).length; }
      } catch { /* isteğe bağlı kaynak: yoksa sayılmaz */ }
    }
    return siberOzet(kayitlariOku(), usomSatir(), urlhaus);
  }),
  hava: new Katman<HavaNoktasi>('hava', 'Open-Meteo', sn('hava', 1800), async f => {
    const sehirler: { ad: string; lat: number; lon: number; ev?: boolean }[] = [...(ayar().buyuk_sehirler ?? [])];
    if (evSehri && !sehirler.some(s => s.ad === evSehri!.ad)) sehirler.push({ ...evSehri, ev: true });
    else if (evSehri) sehirler.find(s => s.ad === evSehri!.ad)!.ev = true;
    const r = await iste(f, `https://api.open-meteo.com/v1/forecast?latitude=${sehirler.map(s => s.lat).join(',')}&longitude=${sehirler.map(s => s.lon).join(',')}&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,precipitation&timezone=auto`);
    if (!r.ok) throw new Error(`Open-Meteo HTTP ${r.status}`);
    return havaAyristir(await r.json(), sehirler);
  }),
  askeri: new Katman<Hava & { bolge: string }>('askeri', 'adsb.lol', sn('askeri', 60), async f => {
    const h = await askeriGetir(f);
    return askeriOzet(h);
  }),
  // Kameralar: 30 dakikada bir taze canlı YouTube + Windy yayınları.
  kamera: new Katman<KameraNokta>('kamera', 'YouTube · Windy', sn('kamera', 1800), async f => {
    const ozelKutu = ayar().goz?.kamera_bolgesi as [number, number, number, number] | undefined;
    const bolgeler: { kutu: [number, number, number, number]; sayfa: number }[] = ozelKutu
      ? [{ kutu: ozelKutu, sayfa: 4 }]
      : [
          { kutu: [43.5, 45, 35.5, 25.5], sayfa: 4 },   // Türkiye & Doğu Akdeniz
          { kutu: [60, 25.5, 36, -10], sayfa: 4 },      // Avrupa
          { kutu: [55, -65, 24, -125], sayfa: 3 },      // Kuzey Amerika (ABD & Kanada)
          { kutu: [46, 146, 20, 100], sayfa: 3 },       // Doğu Asya (Japonya, Kore, Tayvan)
          { kutu: [35.5, 60, 12, -10], sayfa: 2 },      // Orta Doğu & Kuzey Afrika
          { kutu: [12, -34, -55, -82], sayfa: 2 },      // Güney Amerika
          { kutu: [-10, 155, -45, 112], sayfa: 2 },     // Avustralya & Okyanusya
        ];
    const [wSonuclar, y] = await Promise.all([
      Promise.allSettled(bolgeler.map(b => bolgeKameralari(f, b.kutu, b.sayfa))),
      ytKameralar(f).then(v => ({ status: 'fulfilled' as const, value: v })).catch(reason => ({ status: 'rejected' as const, reason })),
    ]);
    const windyMap = new Map<string, KameraNokta>();
    let bolgeToplam: number | null = null;
    let windyHata = '';
    for (const r of wSonuclar) {
      if (r.status === 'fulfilled') {
        for (const k of r.value.kameralar) windyMap.set(k.id, k);
        if (typeof r.value.toplam === 'number') bolgeToplam = (bolgeToplam ?? 0) + r.value.toplam;
      } else if (!windyHata) {
        windyHata = (r.reason as Error)?.message ?? '';
      }
    }
    const wl = [...windyMap.values()];
    const yl: KameraNokta[] = y.status === 'fulfilled' ? y.value.map(k => ({ id: k.id, ad: k.ad, lat: k.lat, lon: k.lon, sehir: k.yer || null, ulke: k.ulke ?? 'Türkiye', t: null, kaynak: 'youtube' as const, canli: true, kanal: k.kanal, konum: k.konum })) : [];
    if (!wl.length && !yl.length) throw new Error([windyHata, y.status === 'rejected' ? (y.reason as Error)?.message : ''].filter(Boolean).join(' · ') || 'kamera yok');
    const kaynak = [wl.length ? 'Windy Webcams' : '', yl.length ? 'YouTube' : ''].filter(Boolean).join(' · ');
    return { kaynak, items: [...wl, ...yl], summary: { kamera_sayisi: wl.length + yl.length, windy: wl.length, youtube: yl.length, canli: wl.filter(k => k.canli).length + yl.length, bolge_toplam: bolgeToplam } };
  }),
};
export const KATMAN_ADLARI = Object.keys(KATMAN) as KatmanAdi[];

/** Askerî uçaklar: dünya sayısı, Karadeniz'dekiler, keşif/gözetleme uçakları */
export function askeriOzet(h: Hava[]): Ham<Hava & { bolge: string }> {
  const items = h.map(x => ({ ...x, bolge: bolgeAdi(x.lat, x.lon) }));
  const kd = items.filter(x => karadenizde(x.lat, x.lon));
  return {
    kaynak: 'adsb.lol',
    items,
    summary: { mil_now: items.length, recon_now: items.filter(x => x.kesif).length, mil_blacksea: kd.length, recon_blacksea: kd.filter(x => x.kesif).length },
  };
}
