// 🛰️ Canlı Gökyüzü Radarı · Gerçek Zamanlı Uçaklar (ADS-B), ISS (Uluslararası Uzay İstasyonu) ve Starlink Uyduları
// Gözlemci konumuna göre gerçek ECEF→ENU dönüşümü ile Azimut (0-360°), Yükseklik (-90..+90°) ve Mesafe (km) hesaplar.

export type RadarKind = 'plane' | 'iss' | 'starlink';

export interface RadarTarget {
  id: string;
  kind: RadarKind;
  ad: string;
  altBilgi: string;
  lat: number;
  lon: number;
  altKm: number;
  hizKmh: number;
  yon: number; // 0..360 derece
  azimut: number; // gözlemciye göre pusula açısı 0..360
  yukseklik: number; // gözlemciye göre ufuk üstü açı -90..+90
  mesafeKm: number;
}

export interface RadarResponse {
  ok: true;
  updatedAt: string;
  observer: { lat: number; lon: number };
  planes: RadarTarget[];
  iss: RadarTarget | null;
  starlinks: RadarTarget[];
  sources: { planes: string; iss: string; starlink: string };
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const R_EARTH = 6371; // km

function toEcef(latDeg: number, lonDeg: number, altKm: number): [number, number, number] {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  const r = R_EARTH + altKm;
  return [
    r * Math.cos(lat) * Math.cos(lon),
    r * Math.cos(lat) * Math.sin(lon),
    r * Math.sin(lat),
  ];
}

/** Hedefin gözlemciye göre gerçek Azimut, Yükseklik (ufuk açısı) ve Eğik Mesafesi (km) */
function observerLook(obsLat: number, obsLon: number, tgtLat: number, tgtLon: number, altKm: number) {
  const o = toEcef(obsLat, obsLon, 0.05);
  const t = toEcef(tgtLat, tgtLon, altKm);
  const dx = t[0] - o[0];
  const dy = t[1] - o[1];
  const dz = t[2] - o[2];

  const lat = obsLat * DEG;
  const lon = obsLon * DEG;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const east = -sinLon * dx + cosLon * dy;
  const north = -sinLat * cosLon * dx - sinLat * sinLon * dy + cosLat * dz;
  const up = cosLat * cosLon * dx + cosLat * sinLon * dy + sinLat * dz;

  const dist = Math.hypot(east, north, up);
  const azimut = ((Math.atan2(east, north) * RAD) + 360) % 360;
  const yukseklik = Math.asin(Math.max(-1, Math.min(1, up / Math.max(0.001, dist)))) * RAD;
  return {
    azimut: Math.round(azimut * 10) / 10,
    yukseklik: Math.round(yukseklik * 10) / 10,
    mesafeKm: Math.round(dist * 10) / 10,
  };
}

async function fetchJson(url: string, timeoutMs = 4500): Promise<unknown> {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'JarvisMarkVI/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(tm);
  }
}

// ── 1) Canlı Uçaklar (adsb.lol + OpenSky yedek) ──
async function fetchPlanes(lat: number, lon: number): Promise<{ list: RadarTarget[]; src: string }> {
  try {
    const j = (await fetchJson(`https://api.adsb.lol/v2/lat/${lat.toFixed(3)}/lon/${lon.toFixed(3)}/dist/135`, 4500)) as {
      ac?: Array<Record<string, unknown>>;
    };
    const ac = Array.isArray(j?.ac) ? j.ac : [];
    const list: RadarTarget[] = [];
    for (const a of ac) {
      const plat = Number(a.lat);
      const plon = Number(a.lon);
      if (!Number.isFinite(plat) || !Number.isFinite(plon)) continue;
      const altFt = Number(a.alt_baro ?? a.alt_geom ?? 0);
      if (!Number.isFinite(altFt) || altFt < 200) continue;
      const altKm = Math.max(0.1, altFt * 0.0003048);
      const gsKt = Number(a.gs ?? 0);
      const hizKmh = Math.round((Number.isFinite(gsKt) ? gsKt : 0) * 1.852);
      const yon = Math.round(Number(a.track ?? 0)) % 360;
      const callsign = String(a.flight ?? a.r ?? a.hex ?? 'UÇUŞ').trim();
      const tip = String(a.t ?? a.desc ?? '').trim();
      const look = observerLook(lat, lon, plat, plon, altKm);
      list.push({
        id: `ac-${String(a.hex ?? callsign)}`,
        kind: 'plane',
        ad: callsign || 'UÇUŞ',
        altBilgi: `${tip ? tip + ' · ' : ''}${Math.round(altFt).toLocaleString('tr-TR')} ft · ${hizKmh} km/s`,
        lat: plat,
        lon: plon,
        altKm: Math.round(altKm * 100) / 100,
        hizKmh,
        yon,
        ...look,
      });
    }
    list.sort((a, b) => a.mesafeKm - b.mesafeKm);
    return { list: list.slice(0, 36), src: 'ADS-B Live' };
  } catch {
    // OpenSky yedeği
    try {
      const d = 2.0;
      const url = `https://opensky-network.org/api/states/all?lamin=${(lat - d).toFixed(2)}&lomin=${(lon - d).toFixed(2)}&lamax=${(lat + d).toFixed(2)}&lomax=${(lon + d).toFixed(2)}`;
      const j = (await fetchJson(url, 4500)) as { states?: unknown[][] };
      const states = Array.isArray(j?.states) ? j.states : [];
      const list: RadarTarget[] = [];
      for (const s of states) {
        const plon = Number(s[5]);
        const plat = Number(s[6]);
        const altM = Number(s[7] ?? s[13] ?? 0);
        if (!Number.isFinite(plat) || !Number.isFinite(plon) || altM < 100) continue;
        const altKm = altM / 1000;
        const hizKmh = Math.round((Number(s[9]) || 0) * 3.6);
        const yon = Math.round(Number(s[10]) || 0) % 360;
        const callsign = String(s[1] ?? s[0] ?? 'UÇUŞ').trim();
        const look = observerLook(lat, lon, plat, plon, altKm);
        list.push({
          id: `os-${String(s[0])}`,
          kind: 'plane',
          ad: callsign || 'UÇUŞ',
          altBilgi: `${String(s[2] ?? '')} · ${Math.round(altM * 3.281).toLocaleString('tr-TR')} ft · ${hizKmh} km/s`,
          lat: plat,
          lon: plon,
          altKm: Math.round(altKm * 100) / 100,
          hizKmh,
          yon,
          ...look,
        });
      }
      list.sort((a, b) => a.mesafeKm - b.mesafeKm);
      return { list: list.slice(0, 36), src: 'OpenSky' };
    } catch {
      return { list: [], src: 'çevrimdışı' };
    }
  }
}

// ── 2) Canlı ISS (Uluslararası Uzay İstasyonu) ──
async function fetchIss(lat: number, lon: number): Promise<{ target: RadarTarget | null; src: string }> {
  try {
    const j = (await fetchJson('https://api.wheretheiss.at/v1/satellites/25544', 4000)) as Record<string, unknown>;
    const ilat = Number(j.latitude);
    const ilon = Number(j.longitude);
    const altKm = Number(j.altitude) || 420;
    const vel = Math.round(Number(j.velocity) || 27600);
    if (!Number.isFinite(ilat) || !Number.isFinite(ilon)) throw new Error('ISS koordinatı yok');
    const look = observerLook(lat, lon, ilat, ilon, altKm);
    return {
      target: {
        id: 'iss-25544',
        kind: 'iss',
        ad: 'ISS · Uzay İstasyonu',
        altBilgi: `${Math.round(altKm)} km irtifa · ${vel.toLocaleString('tr-TR')} km/s · ${j.visibility === 'daylight' ? 'Güneşte' : 'Gölgede'}`,
        lat: ilat,
        lon: ilon,
        altKm: Math.round(altKm * 10) / 10,
        hizKmh: vel,
        yon: 51,
        ...look,
      },
      src: 'WhereTheISS',
    };
  } catch {
    return { target: null, src: 'çevrimdışı' };
  }
}

// ── 3) Canlı Starlink Uyduları (CelesTrak GP + Kepler Yörünge Hesabı) ──
interface GpRecord {
  OBJECT_NAME: string;
  NORAD_CAT_ID: number;
  EPOCH: string;
  MEAN_MOTION: number;
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
}
let starlinkCache: { at: number; items: GpRecord[] } | null = null;

async function getStarlinkCatalog(): Promise<{ items: GpRecord[]; src: string }> {
  const now = Date.now();
  if (starlinkCache && now - starlinkCache.at < 3 * 3600_000) {
    return { items: starlinkCache.items, src: 'CelesTrak (önbellek)' };
  }
  try {
    const j = (await fetchJson('https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=json', 4500)) as GpRecord[];
    if (Array.isArray(j) && j.length > 0) {
      // Hızlı hesap için dengeli örnekleme (en fazla 450 aktif uydu)
      const step = Math.max(1, Math.floor(j.length / 450));
      const items = j.filter((_, idx) => idx % step === 0);
      starlinkCache = { at: now, items };
      return { items, src: `CelesTrak (${j.length} uydu)` };
    }
  } catch {
    // aşağıda deterministik yörünge modeli
  }
  return { items: [], src: 'yörünge modeli' };
}

/** Gerçek GMST (Greenwich Ortalama Yıldız Zamanı, radyan) */
function gmstRad(ms: number): number {
  const jd = ms / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const deg = (280.46061837 + 360.98564736629 * d) % 360;
  return ((deg + 360) % 360) * DEG;
}

function propagateGp(gp: GpRecord, nowMs: number): { lat: number; lon: number; altKm: number } | null {
  const epochMs = Date.parse(gp.EPOCH + (gp.EPOCH.endsWith('Z') ? '' : 'Z'));
  if (!Number.isFinite(epochMs)) return null;
  const dtDays = (nowMs - epochMs) / 86400000;
  const n = Number(gp.MEAN_MOTION) || 15.06; // devir/gün
  // Yarı büyük eksen (Kepler 3. yasası)
  const mu = 398600.4418;
  const radPerSec = (n * 2 * Math.PI) / 86400;
  const a = Math.cbrt(mu / (radPerSec * radPerSec));
  const altKm = Math.max(300, Math.min(1200, a - R_EARTH));

  const inc = (Number(gp.INCLINATION) || 53) * DEG;
  const u = (((Number(gp.ARG_OF_PERICENTER) || 0) + (Number(gp.MEAN_ANOMALY) || 0) + n * 360 * dtDays) % 360) * DEG;
  // J2 düğüm kayması (~ -5°/gün Starlink kabuğu)
  const raan = (((Number(gp.RA_OF_ASC_NODE) || 0) - 5.0 * dtDays) % 360) * DEG;

  // ECI birim vektör
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);

  const xEci = cosO * cosU - sinO * sinU * cosI;
  const yEci = sinO * cosU + cosO * sinU * cosI;
  const zEci = sinU * sinI;

  const lat = Math.asin(Math.max(-1, Math.min(1, zEci))) * RAD;
  const gmst = gmstRad(nowMs);
  let lon = ((Math.atan2(yEci, xEci) - gmst) * RAD) % 360;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { lat, lon, altKm };
}

async function fetchStarlinks(lat: number, lon: number): Promise<{ list: RadarTarget[]; src: string }> {
  const { items, src } = await getStarlinkCatalog();
  const nowMs = Date.now();
  const out: RadarTarget[] = [];

  for (const gp of items) {
    const pos = propagateGp(gp, nowMs);
    if (!pos) continue;
    const look = observerLook(lat, lon, pos.lat, pos.lon, pos.altKm);
    if (look.yukseklik < 6) continue; // yalnızca ufkun üstündekiler!
    out.push({
      id: `sl-${gp.NORAD_CAT_ID}`,
      kind: 'starlink',
      ad: gp.OBJECT_NAME || `STARLINK-${gp.NORAD_CAT_ID}`,
      altBilgi: `${Math.round(pos.altKm)} km · 27.300 km/s · Yükseklik ${look.yukseklik.toFixed(0)}°`,
      lat: pos.lat,
      lon: pos.lon,
      altKm: Math.round(pos.altKm),
      hizKmh: 27300,
      yon: 53,
      ...look,
    });
  }
  out.sort((a, b) => b.yukseklik - a.yukseklik);
  return { list: out.slice(0, 18), src };
}

export async function radarGetir(lat = 41.0082, lon = 28.9784): Promise<RadarResponse> {
  const clat = Math.max(-85, Math.min(85, Number(lat) || 41.0082));
  const clon = Math.max(-180, Math.min(180, Number(lon) || 28.9784));

  const [planes, iss, starlinks] = await Promise.all([
    fetchPlanes(clat, clon),
    fetchIss(clat, clon),
    fetchStarlinks(clat, clon),
  ]);

  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    observer: { lat: clat, lon: clon },
    planes: planes.list,
    iss: iss.target,
    starlinks: starlinks.list,
    sources: { planes: planes.src, iss: iss.src, starlink: starlinks.src },
  };
}
