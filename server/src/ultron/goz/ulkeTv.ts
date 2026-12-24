// Ultron'un Gözü · Dünya TV (tvgarden.world entegrasyonu):
// 3D kürede herhangi bir ülkenin adına tıklandığında tvgarden.world üzerinden o ülkenin
// TÜM canlı TV kanallarını (genel, eğlence, spor, sinema, müzik, belgesel, haber vb.) yüksek kalitede açar.

export interface TvUlke {
  kod: string;
  ad: string;
  lat: number;
  lon: number;
  tvgardenUrl: string;
}

const HAM_ULKELER: [string, string, number, number][] = [
  // Türkiye & Yakın Çevre
  ['TR', 'Türkiye', 39.0, 35.2],
  ['AZ', 'Azerbaycan', 40.4, 47.6],
  ['CY', 'Kıbrıs', 35.1, 33.4],
  ['GR', 'Yunanistan', 39.1, 22.9],
  ['BG', 'Bulgaristan', 42.7, 25.5],
  ['GE', 'Gürcistan', 42.3, 43.4],
  ['RO', 'Romanya', 45.9, 25.0],
  ['UA', 'Ukrayna', 49.0, 31.4],
  ['RU', 'Rusya', 61.5, 95.0],

  // Avrupa
  ['DE', 'Almanya', 51.2, 10.4],
  ['GB', 'İngiltere', 54.0, -2.0],
  ['FR', 'Fransa', 46.6, 2.2],
  ['IT', 'İtalya', 42.5, 12.6],
  ['ES', 'İspanya', 40.4, -3.7],
  ['PT', 'Portekiz', 39.5, -8.2],
  ['NL', 'Hollanda', 52.2, 5.3],
  ['BE', 'Belçika', 50.8, 4.5],
  ['CH', 'İsviçre', 46.8, 8.2],
  ['AT', 'Avusturya', 47.5, 14.5],
  ['PL', 'Polonya', 52.1, 19.1],
  ['CZ', 'Çekya', 49.8, 15.5],
  ['HU', 'Macaristan', 47.2, 19.5],
  ['SE', 'İsveç', 62.0, 15.0],
  ['NO', 'Norveç', 64.5, 11.0],
  ['FI', 'Finlandiya', 64.0, 26.0],
  ['DK', 'Danimarka', 56.2, 9.5],
  ['IE', 'İrlanda', 53.4, -8.2],
  ['RS', 'Sırbistan', 44.0, 21.0],
  ['HR', 'Hırvatistan', 45.1, 15.2],
  ['BA', 'Bosna Hersek', 44.1, 17.8],
  ['AL', 'Arnavutluk', 41.1, 20.1],
  ['IS', 'İzlanda', 64.9, -19.0],

  // Orta Doğu & Kafkasya / Orta Asya
  ['QA', 'Katar', 25.3, 51.2],
  ['AE', 'BAE', 24.3, 54.4],
  ['SA', 'Suudi Arabistan', 24.0, 45.0],
  ['IL', 'İsrail', 31.5, 34.8],
  ['JO', 'Ürdün', 31.2, 36.5],
  ['LB', 'Lübnan', 33.9, 35.8],
  ['IQ', 'Irak', 33.2, 43.7],
  ['IR', 'İran', 32.4, 53.7],
  ['KW', 'Kuveyt', 29.3, 47.5],
  ['OM', 'Umman', 21.5, 55.9],
  ['KZ', 'Kazakistan', 48.0, 67.0],
  ['UZ', 'Özbekistan', 41.3, 64.6],

  // Asya & Okyanusya
  ['JP', 'Japonya', 36.2, 138.3],
  ['KR', 'Güney Kore', 36.5, 127.8],
  ['CN', 'Çin', 35.8, 104.1],
  ['TW', 'Tayvan', 23.7, 121.0],
  ['HK', 'Hong Kong', 22.3, 114.2],
  ['IN', 'Hindistan', 22.5, 79.0],
  ['PK', 'Pakistan', 30.4, 69.3],
  ['BD', 'Bangladeş', 23.7, 90.4],
  ['TH', 'Tayland', 15.8, 100.9],
  ['VN', 'Vietnam', 16.0, 107.8],
  ['ID', 'Endonezya', -2.5, 118.0],
  ['MY', 'Malezya', 4.2, 101.9],
  ['SG', 'Singapur', 1.35, 103.8],
  ['PH', 'Filipinler', 12.8, 121.7],
  ['AU', 'Avustralya', -25.3, 133.8],
  ['NZ', 'Yeni Zelanda', -41.5, 172.5],

  // Amerika
  ['US', 'ABD', 39.8, -98.6],
  ['CA', 'Kanada', 56.1, -106.3],
  ['MX', 'Meksika', 23.6, -102.5],
  ['BR', 'Brezilya', -14.2, -51.9],
  ['AR', 'Arjantin', -38.4, -63.6],
  ['CO', 'Kolombiya', 4.6, -74.1],
  ['CL', 'Şili', -35.6, -71.5],
  ['PE', 'Peru', -9.2, -75.0],
  ['VE', 'Venezuela', 6.4, -66.6],
  ['CU', 'Küba', 21.5, -78.0],

  // Afrika
  ['EG', 'Mısır', 26.8, 30.8],
  ['MA', 'Fas', 31.8, -7.1],
  ['DZ', 'Cezayir', 28.0, 1.7],
  ['TN', 'Tunus', 33.9, 9.5],
  ['ZA', 'Güney Afrika', -30.6, 22.9],
  ['NG', 'Nijerya', 9.1, 8.7],
  ['KE', 'Kenya', -0.02, 37.9],
  ['ET', 'Etiyopya', 9.1, 40.5],
];

export const tvgardenLink = (kod: string) => `https://tvgarden.world/tv/${kod.trim().toLowerCase()}`;

export const ULKELER_TV: TvUlke[] = HAM_ULKELER.map(([kod, ad, lat, lon]) => ({
  kod,
  ad,
  lat,
  lon,
  tvgardenUrl: tvgardenLink(kod),
}));

const sade = (s: string) =>
  s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();

export function ulkeListesi(): TvUlke[] {
  return ULKELER_TV;
}

export function ulkeBul(kodVeyaAd: string): TvUlke | null {
  const q = sade(kodVeyaAd);
  if (!q) return null;
  return (
    ULKELER_TV.find(u => sade(u.kod) === q || sade(u.ad) === q) ??
    ULKELER_TV.find(u => sade(u.ad).includes(q) || q.includes(sade(u.ad))) ??
    null
  );
}

export async function ulkeTvGetir(kodVeyaAd: string): Promise<{ ulke: TvUlke | null; tvgardenUrl: string }> {
  const ulke = ulkeBul(kodVeyaAd);
  if (!ulke) {
    const temizKod = kodVeyaAd.trim().toLowerCase();
    const gecerliKod = /^[a-z]{2}$/.test(temizKod) ? temizKod : '';
    return { ulke: null, tvgardenUrl: gecerliKod ? tvgardenLink(gecerliKod) : 'https://tvgarden.world/' };
  }
  return { ulke, tvgardenUrl: ulke.tvgardenUrl };
}
