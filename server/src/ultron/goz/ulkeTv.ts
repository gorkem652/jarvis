// Ultron'un Gözü · Dünya TV: 3D kürede bir ülkenin adına tıklandığında o ülkenin resmî canlı TV yayınlarını getirir.
// YOUTUBE_API_KEY varsa YouTube Data API v3 ile o an gerçekten canlı ve gömülebilir TV yayınlarını doğrular (ülke başına 4 saat önbellek);
// ayrıca anahtarsız da çalışan resmî 7/24 YouTube canlı yayın kanalları yedek olarak sunulur.
import { canliAyrinti, temizle, ytAnahtari } from './ytkamera.js';

export interface HazirKanal {
  ad: string;
  kanalId: string;
}

export interface UlkeTvTanim {
  kod: string;
  ad: string;
  lat: number;
  lon: number;
  arama: string;
  bolge?: string;
  kanallar: HazirKanal[];
}

export interface TvKanal {
  id: string;
  ad: string;
  baslik: string;
  embedUrl: string;
  sayfa: string;
  dogrulandi: boolean;
}

export const ULKELER_TV: UlkeTvTanim[] = [
  {
    kod: 'TR', ad: 'Türkiye', lat: 39.0, lon: 35.2, arama: 'canlı yayın haber tv', bolge: 'TR',
    kanallar: [
      { ad: 'TRT Haber', kanalId: 'UCBgY4P65G868z-A8x1cH7Xw' },
      { ad: 'NTV', kanalId: 'UC_y_2fV4V6gL2Z6b6Q-rCkw' },
      { ad: 'Habertürk TV', kanalId: 'UCuQmcwhhu0oeIpydT5lEnvA' },
      { ad: 'CNN Türk', kanalId: 'UCV6zcRug6Hqp1UX_FdyUeBg' },
      { ad: 'Halk TV', kanalId: 'UCf_ResxzE_mO1Z1lE-r5lVw' },
      { ad: 'Sözcü TV', kanalId: 'UCOulx_rep5O4i9y6_eqVcvA' },
    ],
  },
  {
    kod: 'US', ad: 'ABD', lat: 39.8, lon: -98.6, arama: 'live news TV USA', bolge: 'US',
    kanallar: [
      { ad: 'ABC News Live', kanalId: 'UCBi2mrWuNuyYy4gbM6fU18Q' },
      { ad: 'NBC News NOW', kanalId: 'UCeY0bbntWzzVIaj2z3QigXg' },
      { ad: 'Bloomberg TV', kanalId: 'UCIALMKvObZNtJ6AmdCLP7Lg' },
      { ad: 'CBS News 24/7', kanalId: 'UC8p1vwvWtl6T73JiExfWs1g' },
    ],
  },
  {
    kod: 'GB', ad: 'İngiltere', lat: 54.0, lon: -2.0, arama: 'Sky News live TV UK', bolge: 'GB',
    kanallar: [
      { ad: 'Sky News', kanalId: 'UCoMdktPbSTixAyNGwb-UYkQ' },
      { ad: 'GB News', kanalId: 'UC0vn8ISa4LKMunpvxawzq3w' },
    ],
  },
  {
    kod: 'DE', ad: 'Almanya', lat: 51.2, lon: 10.4, arama: 'DW News WELT Nachrichten live TV', bolge: 'DE',
    kanallar: [
      { ad: 'DW News', kanalId: 'UCknLrEdhRCp1aegoMqRaCZg' },
      { ad: 'WELT TV', kanalId: 'UCZMsvbAhhRblVGXmEXW8TSA' },
    ],
  },
  {
    kod: 'FR', ad: 'Fransa', lat: 46.6, lon: 2.2, arama: 'France 24 BFMTV en direct live', bolge: 'FR',
    kanallar: [
      { ad: 'France 24 English', kanalId: 'UCQfwfsi5VrQ8yKZ-UWmAEFg' },
      { ad: 'France 24 Français', kanalId: 'UCCCPCZNChQdGa9EkATeye4g' },
      { ad: 'Euronews', kanalId: 'UCSrZ3UV4jOidv8ppoVuvW9Q' },
    ],
  },
  {
    kod: 'IT', ad: 'İtalya', lat: 42.5, lon: 12.6, arama: 'Rai News 24 Sky TG24 diretta live', bolge: 'IT',
    kanallar: [
      { ad: 'Sky TG24', kanalId: 'UCRhB1J8z9X6M-n2V0e4Q-sA' },
      { ad: 'Euronews Italiano', kanalId: 'UC-a37qX3c7Z2p6K4b8J9Q4g' },
    ],
  },
  {
    kod: 'ES', ad: 'İspanya', lat: 40.4, lon: -3.7, arama: 'RTVE Noticias 24 horas en directo live', bolge: 'ES',
    kanallar: [
      { ad: 'RTVE Noticias', kanalId: 'UC7QZIf0dta-XPXsp9Hv4dTw' },
    ],
  },
  {
    kod: 'JP', ad: 'Japonya', lat: 36.2, lon: 138.3, arama: 'NHK World ANN news live TV Japan', bolge: 'JP',
    kanallar: [
      { ad: 'NHK WORLD-JAPAN', kanalId: 'UCSPEjw8F2nQDtmHAPMMT7_A' },
      { ad: 'ANNnewsCH', kanalId: 'UCGCZAYq5Xxojl_tSXcVJhiQ' },
    ],
  },
  {
    kod: 'KR', ad: 'Güney Kore', lat: 36.5, lon: 127.8, arama: 'YTN Arirang KBS news live TV Korea', bolge: 'KR',
    kanallar: [
      { ad: 'YTN News', kanalId: 'UChlgI3UHCOnwUGzWzbJ3H5w' },
      { ad: 'Arirang News', kanalId: 'UCzznO4xSV8BKnUBPyswtCUw' },
    ],
  },
  {
    kod: 'QA', ad: 'Katar', lat: 25.3, lon: 51.2, arama: 'Al Jazeera English live TV', bolge: 'QA',
    kanallar: [
      { ad: 'Al Jazeera English', kanalId: 'UCNye-wNBqNL5ZzHSJj3l8Bg' },
      { ad: 'Al Jazeera Arabic', kanalId: 'UCfiwzLy-8yKzIbsmZTzxDgw' },
    ],
  },
  {
    kod: 'AE', ad: 'BAE', lat: 24.3, lon: 54.4, arama: 'Sky News Arabia Al Arabiya live TV', bolge: 'AE',
    kanallar: [
      { ad: 'Sky News Arabia', kanalId: 'UCIJXOvggjKtCagMfxvcCzAA' },
      { ad: 'Al Arabiya', kanalId: 'UCahpxixMCwoPOceDNpqhmlg' },
    ],
  },
  {
    kod: 'GR', ad: 'Yunanistan', lat: 39.1, lon: 22.9, arama: 'ERT News SKAI TV live Greece', bolge: 'GR',
    kanallar: [
      { ad: 'ERT News', kanalId: 'UC0jNL-m2eW4Y0k-4-bJ8V0w' },
    ],
  },
  {
    kod: 'AZ', ad: 'Azerbaycan', lat: 40.4, lon: 47.6, arama: 'Baku TV Ictimai TV canli yayim', bolge: 'AZ',
    kanallar: [
      { ad: 'Baku TV', kanalId: 'UCBKOwRdavlxEQSqWiyhnZGQ' },
    ],
  },
  {
    kod: 'RU', ad: 'Rusya', lat: 56.0, lon: 44.0, arama: 'новости прямой эфир ТВ live', bolge: 'RU',
    kanallar: [],
  },
  {
    kod: 'UA', ad: 'Ukrayna', lat: 49.0, lon: 31.4, arama: 'Україна новини прямий ефір TV live', bolge: 'UA',
    kanallar: [],
  },
  {
    kod: 'IN', ad: 'Hindistan', lat: 22.5, lon: 79.0, arama: 'WION India Today live TV news', bolge: 'IN',
    kanallar: [
      { ad: 'WION', kanalId: 'UC_gUM8rL-Lrg6O3adPW9K1g' },
      { ad: 'India Today', kanalId: 'UCYPvAwZP8pZhSMW8qs7cVCw' },
    ],
  },
  {
    kod: 'SG', ad: 'Singapur', lat: 1.35, lon: 103.8, arama: 'CNA Channel NewsAsia live TV', bolge: 'SG',
    kanallar: [
      { ad: 'CNA', kanalId: 'UCo8bcnLyZH8tBIH9V1mLgqQ' },
    ],
  },
  {
    kod: 'AU', ad: 'Avustralya', lat: -25.3, lon: 133.8, arama: 'ABC News Australia live TV', bolge: 'AU',
    kanallar: [
      { ad: 'ABC News Australia', kanalId: 'UCVgO39Bk5sMo66-6o6Spn6Q' },
    ],
  },
  {
    kod: 'CA', ad: 'Kanada', lat: 56.1, lon: -106.3, arama: 'CBC News Global News live TV Canada', bolge: 'CA',
    kanallar: [
      { ad: 'CBC News', kanalId: 'UCuFFtHWoLl5fauMMD5Ww2jA' },
    ],
  },
  {
    kod: 'BR', ad: 'Brezilya', lat: -14.2, lon: -51.9, arama: 'CNN Brasil Jovem Pan ao vivo TV', bolge: 'BR',
    kanallar: [
      { ad: 'CNN Brasil', kanalId: 'UCvdwhh_fDyWccR42-rReZLw' },
    ],
  },
  {
    kod: 'AR', ad: 'Arjantin', lat: -35.0, lon: -64.0, arama: 'TN Todo Noticias C5N en vivo TV', bolge: 'AR',
    kanallar: [
      { ad: 'TN Todo Noticias', kanalId: 'UCj6PcyLvpnIRT_2W_mwa9Aw' },
    ],
  },
  {
    kod: 'MX', ad: 'Meksika', lat: 23.6, lon: -102.5, arama: 'Milenio FOROtv noticias en vivo', bolge: 'MX',
    kanallar: [
      { ad: 'Milenio TV', kanalId: 'UCFxHplbcoJK9m70c4VyTIxg' },
    ],
  },
  {
    kod: 'EG', ad: 'Mısır', lat: 26.8, lon: 30.8, arama: 'بث مباشر أخبار مصر Extra News TV', bolge: 'EG',
    kanallar: [],
  },
  {
    kod: 'SA', ad: 'Suudi Arabistan', lat: 24.0, lon: 45.0, arama: 'الإخبارية بث مباشر السعودية TV', bolge: 'SA',
    kanallar: [],
  },
  {
    kod: 'NL', ad: 'Hollanda', lat: 52.1, lon: 5.3, arama: 'NOS nieuws live TV Netherlands', bolge: 'NL',
    kanallar: [],
  },
  {
    kod: 'PL', ad: 'Polonya', lat: 52.0, lon: 19.1, arama: 'TVP World Polsat News live TV Poland', bolge: 'PL',
    kanallar: [],
  },
  {
    kod: 'SE', ad: 'İsveç', lat: 61.0, lon: 15.0, arama: 'Sweden news live TV SVT', bolge: 'SE',
    kanallar: [],
  },
  {
    kod: 'ZA', ad: 'Güney Afrika', lat: -29.0, lon: 24.0, arama: 'SABC News eNCA live TV South Africa', bolge: 'ZA',
    kanallar: [
      { ad: 'SABC News', kanalId: 'UC8yH-uI81UUtEMDsowQyx1g' },
    ],
  },
  {
    kod: 'ID', ad: 'Endonezya', lat: -2.0, lon: 118.0, arama: 'KompasTV MetroTV live streaming Indonesia', bolge: 'ID',
    kanallar: [
      { ad: 'KompasTV', kanalId: 'UC5BMIWZe9isJXLZZWPWvBlg' },
    ],
  },
  {
    kod: 'CN', ad: 'Çin', lat: 35.8, lon: 104.1, arama: 'CGTN live TV news China', bolge: 'TW',
    kanallar: [
      { ad: 'CGTN', kanalId: 'UCgrNz-aDmcr2uuto8_DL2jg' },
    ],
  },
];

const norm = (s: string) =>
  s.replace(/[İIıi]/g, 'i').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c] ?? c).trim();

export function ulkeBul(sorgu: string): UlkeTvTanim | undefined {
  const q = norm(sorgu);
  return ULKELER_TV.find(u => u.kod.toLowerCase() === q || norm(u.ad) === q || norm(u.ad).includes(q));
}

export const ulkeListesi = () => ULKELER_TV.map(({ kod, ad, lat, lon }) => ({ kod, ad, lat, lon }));

const onbellek = new Map<string, { at: number; kanallar: TvKanal[] }>();
const TTL_MS = 4 * 60 * 60 * 1000;

/** Bir ülkenin canlı TV yayınlarını döndürür (YouTube Data API v3 canlı arama + resmî 7/24 kanal yedekleri) */
export async function ulkeTvGetir(kodVeyaAd: string, f: typeof fetch = fetch): Promise<{ ulke: { kod: string; ad: string; lat: number; lon: number }; kanallar: TvKanal[] } | null> {
  const u = ulkeBul(kodVeyaAd);
  if (!u) return null;
  const hit = onbellek.get(u.kod);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return { ulke: { kod: u.kod, ad: u.ad, lat: u.lat, lon: u.lon }, kanallar: hit.kanallar };
  }

  const sonuclar: TvKanal[] = [];
  const gorulenKanal = new Set<string>();

  if (ytAnahtari()) {
    try {
      const qs = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        eventType: 'live',
        maxResults: '12',
        q: u.arama,
        ...(u.bolge ? { regionCode: u.bolge } : {}),
        key: ytAnahtari(),
      });
      const r = await f(`https://www.googleapis.com/youtube/v3/search?${qs}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const j: any = await r.json();
        const ham = (j.items ?? []).filter((it: any) => it.id?.videoId);
        const idler: string[] = ham.map((it: any) => String(it.id.videoId));
        const canli = idler.length ? await canliAyrinti(f, idler).catch(() => new Map()) : new Map();
        for (const it of ham) {
          const vid = String(it.id.videoId);
          if (!canli.has(vid)) continue;
          const kanalAd = temizle(it.snippet?.channelTitle ?? 'Canlı TV');
          const baslik = temizle(it.snippet?.title ?? kanalAd);
          const kKey = norm(kanalAd);
          if (gorulenKanal.has(kKey)) continue;
          gorulenKanal.add(kKey);
          sonuclar.push({
            id: vid,
            ad: kanalAd,
            baslik,
            embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(vid)}?autoplay=1&playsinline=1&rel=0&modestbranding=1`,
            sayfa: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`,
            dogrulandi: true,
          });
          if (sonuclar.length >= 8) break;
        }
      }
    } catch {
      /* aşağıda hazır kanallara düşer */
    }
  }

  // Hazır 7/24 resmî kanalları ekle (API anahtarı yoksa veya daha fazla kanal için)
  for (const k of u.kanallar) {
    if (gorulenKanal.has(norm(k.ad))) continue;
    gorulenKanal.add(norm(k.ad));
    sonuclar.push({
      id: `ch-${k.kanalId}`,
      ad: k.ad,
      baslik: `${k.ad} · 7/24 Canlı Yayın`,
      embedUrl: `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(k.kanalId)}&autoplay=1&playsinline=1&rel=0&modestbranding=1`,
      sayfa: `https://www.youtube.com/channel/${encodeURIComponent(k.kanalId)}/live`,
      dogrulandi: false,
    });
  }

  if (sonuclar.length) onbellek.set(u.kod, { at: Date.now(), kanallar: sonuclar });
  return { ulke: { kod: u.kod, ad: u.ad, lat: u.lat, lon: u.lon }, kanallar: sonuclar };
}
