// Jarvis Ekstra Servisleri:
// 1) Sesli Hatırlatıcı & Zamanlı Alarm (server/data/hatirlaticilar.json)
// 2) Canlı Finans (TCMB USD/EUR + Binance canlı BTC/PAXG Gram Altın) & Fiyat Alarmları (server/data/finans-alarmlar.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { getMarkets } from './dashboard.js';

const VERI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const HATIR_DOSYA = path.join(VERI, 'hatirlaticilar.json');
const ALARM_DOSYA = path.join(VERI, 'finans-alarmlar.json');

export interface Hatirlatici {
  id: string;
  metin: string;
  zaman: number; // epoch ms
  tetiklendi: boolean;
  olusturuldu: string;
}

export type FinansSembol = 'USD' | 'EUR' | 'ALTIN' | 'BTC';
export interface FinansKalem {
  sembol: FinansSembol;
  ad: string;
  fiyat: number;
  birim: '₺' | '$';
  degisim: number | null;
}
export interface FinansAlarm {
  id: string;
  sembol: FinansSembol;
  yon: 'ust' | 'alt';
  hedef: number;
  tetiklendi: boolean;
  olusturuldu: string;
}

function okuJson<T>(dosya: string, yedek: T): T {
  try { return JSON.parse(fs.readFileSync(dosya, 'utf8')) as T; } catch { return yedek; }
}
function yazJson(dosya: string, veri: unknown) {
  fs.mkdirSync(VERI, { recursive: true });
  fs.writeFileSync(dosya, JSON.stringify(veri, null, 2));
}

export const hatirlaticilariOku = () => okuJson<Hatirlatici[]>(HATIR_DOSYA, []);
const hatirlaticilariYaz = (l: Hatirlatici[]) => yazJson(HATIR_DOSYA, l.slice(0, 50));

export const finansAlarmlariOku = () => okuJson<FinansAlarm[]>(ALARM_DOSYA, []);
const finansAlarmlariYaz = (l: FinansAlarm[]) => yazJson(ALARM_DOSYA, l.slice(0, 40));

let finansOnbellek: { ts: number; kalemler: FinansKalem[]; guncelleme: string } | null = null;

export async function canliFinansGetir(): Promise<{ kalemler: FinansKalem[]; guncelleme: string }> {
  if (finansOnbellek && Date.now() - finansOnbellek.ts < 55_000) {
    return { kalemler: finansOnbellek.kalemler, guncelleme: finansOnbellek.guncelleme };
  }
  const [tcmb, kripto] = await Promise.all([
    getMarkets().catch(() => null),
    fetch('https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D', { signal: AbortSignal.timeout(5000) })
      .then(r => (r.ok ? r.json() : []))
      .catch(() => []),
  ]);
  const kalemler: FinansKalem[] = [];
  const usd = tcmb?.items.find(x => x.code === 'USD');
  const eur = tcmb?.items.find(x => x.code === 'EUR');
  if (usd) kalemler.push({ sembol: 'USD', ad: 'Dolar', fiyat: usd.value, birim: '₺', degisim: usd.change_pct });
  if (eur) kalemler.push({ sembol: 'EUR', ad: 'Euro', fiyat: eur.value, birim: '₺', degisim: eur.change_pct });

  const arr = Array.isArray(kripto) ? kripto : [];
  const paxg = arr.find((x: any) => x?.symbol === 'PAXGUSDT');
  const btc = arr.find((x: any) => x?.symbol === 'BTCUSDT');
  if (paxg && usd) {
    const onsUsd = Number(paxg.lastPrice);
    if (Number.isFinite(onsUsd) && onsUsd > 0) {
      const gramTry = Math.round(((onsUsd * usd.value) / 31.1034768) * 100) / 100;
      const d = Number(paxg.priceChangePercent);
      kalemler.push({ sembol: 'ALTIN', ad: 'Gram Altın', fiyat: gramTry, birim: '₺', degisim: Number.isFinite(d) ? Math.round(d * 100) / 100 : null });
    }
  }
  if (btc) {
    const p = Number(btc.lastPrice);
    const d = Number(btc.priceChangePercent);
    if (Number.isFinite(p) && p > 0) {
      kalemler.push({ sembol: 'BTC', ad: 'Bitcoin', fiyat: Math.round(p), birim: '$', degisim: Number.isFinite(d) ? Math.round(d * 100) / 100 : null });
    }
  }
  const guncelleme = new Date().toISOString();
  finansOnbellek = { ts: Date.now(), kalemler, guncelleme };
  return { kalemler, guncelleme };
}

/** Saat ("19:30") veya dakika/saniye gecikmesinden hedef epoch ms hesaplar */
function hedefZaman(body: any): number {
  const simdi = Date.now();
  if (typeof body?.zaman === 'number' && body.zaman > simdi) return body.zaman;
  if (typeof body?.saniye === 'number' && body.saniye > 0) return simdi + Math.min(86400, body.saniye) * 1000;
  if (typeof body?.dakika === 'number' && body.dakika > 0) return simdi + Math.min(10080, body.dakika) * 60_000;
  if (typeof body?.saat === 'string' && /^\d{1,2}:\d{2}$/.test(body.saat.trim())) {
    const [hh, mm] = body.saat.trim().split(':').map(Number);
    const d = new Date();
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() <= simdi) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  return simdi + 10 * 60_000;
}

export function ekstralarRouter(broadcast: (e: object) => void) {
  const r = Router();

  // Arka plan denetleyicisi: vadesi gelen hatırlatıcıları 10 sn'de bir SSE ile sesli bildirir
  setInterval(() => {
    const liste = hatirlaticilariOku();
    const simdi = Date.now();
    let degisti = false;
    for (const h of liste) {
      if (!h.tetiklendi && h.zaman <= simdi) {
        h.tetiklendi = true;
        degisti = true;
        broadcast({ type: 'hatirlatici', id: h.id, metin: h.metin, zaman: h.zaman });
      }
    }
    if (degisti) hatirlaticilariYaz(liste);
  }, 10_000).unref();

  // Arka plan finans alarm denetleyicisi: 60 sn'de bir fiyat hedeflerini kontrol eder
  setInterval(async () => {
    const alarmlar = finansAlarmlariOku();
    if (!alarmlar.some(a => !a.tetiklendi)) return;
    const { kalemler } = await canliFinansGetir().catch(() => ({ kalemler: [] as FinansKalem[] }));
    let degisti = false;
    for (const a of alarmlar) {
      if (a.tetiklendi) continue;
      const k = kalemler.find(x => x.sembol === a.sembol);
      if (!k) continue;
      const tuttu = a.yon === 'ust' ? k.fiyat >= a.hedef : k.fiyat <= a.hedef;
      if (tuttu) {
        a.tetiklendi = true;
        degisti = true;
        const yonYazi = a.yon === 'ust' ? 'üstüne çıktı' : 'altına indi';
        const metin = `${k.ad} hedef fiyatın ${yonYazi}: şu an ${k.fiyat.toLocaleString('tr-TR')} ${k.birim}.`;
        broadcast({ type: 'finans_alarm', id: a.id, sembol: a.sembol, fiyat: k.fiyat, metin });
      }
    }
    if (degisti) finansAlarmlariYaz(alarmlar);
  }, 60_000).unref();

  // ---- Hatırlatıcı uçları ----
  r.get('/api/hatirlaticilar', (_req, res) => {
    const liste = hatirlaticilariOku().sort((a, b) => a.zaman - b.zaman);
    res.json({ hatirlaticilar: liste });
  });
  r.post('/api/hatirlaticilar', (req, res) => {
    const metin = String(req.body?.metin || '').trim().slice(0, 240);
    if (!metin) return res.status(400).json({ error: 'Hatırlatma metni boş' });
    const liste = hatirlaticilariOku();
    const yeni: Hatirlatici = {
      id: `ht-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      metin,
      zaman: hedefZaman(req.body),
      tetiklendi: false,
      olusturuldu: new Date().toISOString(),
    };
    liste.push(yeni);
    liste.sort((a, b) => a.zaman - b.zaman);
    hatirlaticilariYaz(liste);
    res.json({ ok: true, hatirlatici: yeni, hatirlaticilar: liste });
  });
  r.delete('/api/hatirlaticilar/:id', (req, res) => {
    const liste = hatirlaticilariOku().filter(x => x.id !== req.params.id);
    hatirlaticilariYaz(liste);
    res.json({ ok: true, hatirlaticilar: liste });
  });

  // ---- Canlı Finans & Alarm uçları ----
  r.get('/api/finans', async (_req, res) => {
    try {
      const f = await canliFinansGetir();
      res.json({ ...f, alarmlar: finansAlarmlariOku() });
    } catch (e: any) {
      res.status(502).json({ kalemler: [], alarmlar: finansAlarmlariOku(), error: String(e?.message || e) });
    }
  });
  r.post('/api/finans/alarm', (req, res) => {
    const sembol = String(req.body?.sembol || '').toUpperCase() as FinansSembol;
    if (!['USD', 'EUR', 'ALTIN', 'BTC'].includes(sembol)) return res.status(400).json({ error: 'Geçersiz sembol' });
    const hedef = Number(req.body?.hedef);
    if (!Number.isFinite(hedef) || hedef <= 0) return res.status(400).json({ error: 'Geçersiz hedef fiyat' });
    const yon = req.body?.yon === 'alt' ? 'alt' : 'ust';
    const alarmlar = finansAlarmlariOku();
    const yeni: FinansAlarm = {
      id: `fa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      sembol,
      yon,
      hedef,
      tetiklendi: false,
      olusturuldu: new Date().toISOString(),
    };
    alarmlar.unshift(yeni);
    finansAlarmlariYaz(alarmlar);
    res.json({ ok: true, alarm: yeni, alarmlar });
  });
  r.delete('/api/finans/alarm/:id', (req, res) => {
    const alarmlar = finansAlarmlariOku().filter(x => x.id !== req.params.id);
    finansAlarmlariYaz(alarmlar);
    res.json({ ok: true, alarmlar });
  });

  return r;
}
