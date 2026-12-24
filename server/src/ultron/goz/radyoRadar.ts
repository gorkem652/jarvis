// Ultron: Dünya Canlı Radyoları (Radio Browser API · anahtarsız), Canlı Yağmur/Fırtına Radarı (RainViewer · anahtarsız)
// ve Özel Alarm/Takip Kuralları (deprem, uçak, gemi).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data');
const KURAL_DOSYA = path.join(VERI, 'ultron-kurallar.json');

export interface RadyoIstasyon {
  id: string;
  ad: string;
  ulke: string;
  ulkeKod: string;
  url: string;
  codec: string;
  bitrate: number;
  etiket: string;
  logo: string;
}

export interface RadarVeri {
  host: string;
  kareler: { time: number; path: string; tur: 'gecmis' | 'tahmin' }[];
  guncelleme: string;
}

export interface UltronKural {
  id: string;
  tip: 'deprem' | 'ucak' | 'gemi';
  baslik: string;
  sehir?: string;
  lat?: number;
  lon?: number;
  yaricapKm?: number;
  minMag?: number;
  kod?: string;
  aktif: boolean;
  olusturuldu: string;
}

const radyoOnbellek = new Map<string, { ts: number; liste: RadyoIstasyon[] }>();
const RADYO_SUNUCULAR = ['https://de1.api.radio-browser.info', 'https://nl1.api.radio-browser.info', 'https://at1.api.radio-browser.info'];

export async function ulkeRadyolariGetir(ulkeKod = 'TR', ara = ''): Promise<RadyoIstasyon[]> {
  const kod = ulkeKod.trim().toUpperCase().slice(0, 2) || 'TR';
  const q = ara.trim();
  const anahtar = `${kod}:${q.toLowerCase()}`;
  const hit = radyoOnbellek.get(anahtar);
  if (hit && Date.now() - hit.ts < 10 * 60_000) return hit.liste;

  const yol = q
    ? `/json/stations/search?name=${encodeURIComponent(q)}&countrycode=${encodeURIComponent(kod)}&limit=36&order=clickcount&reverse=true&hidebroken=true`
    : `/json/stations/bycountrycodeexact/${encodeURIComponent(kod)}?limit=48&order=clickcount&reverse=true&hidebroken=true`;

  for (const host of RADYO_SUNUCULAR) {
    try {
      const r = await fetch(host + yol, {
        headers: { 'User-Agent': 'JarvisUltron/1.0' },
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) continue;
      const raw = (await r.json()) as any[];
      if (!Array.isArray(raw)) continue;
      const gorulen = new Set<string>();
      const liste: RadyoIstasyon[] = [];
      for (const s of raw) {
        const url = String(s?.url_resolved || s?.url || '').trim();
        const ad = String(s?.name || '').trim();
        if (!url || !ad || !/^https?:\/\//i.test(url)) continue;
        // Tarayıcıda doğrudan çalabilen MP3/AAC/OGG akışları önce; HLS (.m3u8) ikincil
        const k = ad.toLowerCase();
        if (gorulen.has(k)) continue;
        gorulen.add(k);
        liste.push({
          id: String(s.stationuuid || `${kod}-${liste.length}`),
          ad: ad.slice(0, 64),
          ulke: String(s.country || kod),
          ulkeKod: String(s.countrycode || kod).toUpperCase(),
          url,
          codec: String(s.codec || '').toUpperCase(),
          bitrate: Number(s.bitrate) || 0,
          etiket: String(s.tags || '').split(',').filter(Boolean).slice(0, 3).join(' · '),
          logo: /^https:\/\//i.test(String(s.favicon || '')) ? String(s.favicon) : '',
        });
      }
      // Doğrudan çalabilen MP3/AAC/OGG akışları en üste (Chrome <audio> ile anında çalar)
      liste.sort((a, b) => {
        const aHls = /\.m3u8(\?|$)/i.test(a.url) ? 1 : 0;
        const bHls = /\.m3u8(\?|$)/i.test(b.url) ? 1 : 0;
        if (aHls !== bHls) return aHls - bHls;
        const aHttps = a.url.startsWith('https://') ? 0 : 1;
        const bHttps = b.url.startsWith('https://') ? 0 : 1;
        if (aHttps !== bHttps) return aHttps - bHttps;
        return b.bitrate - a.bitrate;
      });
      const sonuc = liste.slice(0, 28);
      radyoOnbellek.set(anahtar, { ts: Date.now(), liste: sonuc });
      return sonuc;
    } catch { /* sonraki aynayı dene */ }
  }
  return hit?.liste ?? [];
}

let radarOnbellek: { ts: number; veri: RadarVeri } | null = null;
export async function radarGetir(): Promise<RadarVeri> {
  if (radarOnbellek && Date.now() - radarOnbellek.ts < 5 * 60_000) return radarOnbellek.veri;
  const r = await fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`RainViewer HTTP ${r.status}`);
  const j: any = await r.json();
  const host = String(j?.host || 'https://tilecache.rainviewer.com');
  const past = Array.isArray(j?.radar?.past) ? j.radar.past.map((x: any) => ({ time: Number(x.time), path: String(x.path), tur: 'gecmis' as const })) : [];
  const nowcast = Array.isArray(j?.radar?.nowcast) ? j.radar.nowcast.map((x: any) => ({ time: Number(x.time), path: String(x.path), tur: 'tahmin' as const })) : [];
  const veri: RadarVeri = { host, kareler: [...past, ...nowcast].filter(x => x.path), guncelleme: new Date().toISOString() };
  radarOnbellek = { ts: Date.now(), veri };
  return veri;
}

export function kurallariOku(): UltronKural[] {
  try {
    const raw = JSON.parse(fs.readFileSync(KURAL_DOSYA, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function kurallariYaz(liste: UltronKural[]) {
  fs.mkdirSync(VERI, { recursive: true });
  fs.writeFileSync(KURAL_DOSYA, JSON.stringify(liste, null, 2));
}

export function kuralEkle(k: Omit<UltronKural, 'id' | 'olusturuldu' | 'aktif'>): UltronKural {
  const liste = kurallariOku();
  const yeni: UltronKural = {
    ...k,
    id: `kr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    aktif: true,
    olusturuldu: new Date().toISOString(),
  };
  liste.unshift(yeni);
  kurallariYaz(liste.slice(0, 30));
  return yeni;
}

export function kuralSil(id: string): boolean {
  const liste = kurallariOku();
  const kalan = liste.filter(x => x.id !== id);
  if (kalan.length === liste.length) return false;
  kurallariYaz(kalan);
  return true;
}
