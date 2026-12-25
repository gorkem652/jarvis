// Jarvis · Çoklu Yüz Tanıma Kayıt Deposu (/api/yuzler)
// Her kişinin 3D yüz geometrisi + görünüm imzalarını (ve küçük avatarını) server/data/yuzler.json'da saklar.
// Bulut modunda bulut.ts tarafından otomatik olarak Firestore (jarvis-db) ile eşitlenir.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const DOSYA = path.join(VERI_DIZIN, 'yuzler.json');

export interface YuzOrnek {
  geo: number[];
  gorunum?: number[];
  tarih: string;
}

export interface YuzKaydi {
  id: string;
  ad: string;
  rol: string;
  selam?: string;
  renk?: string;
  onizleme?: string;
  ornekler: YuzOrnek[];
  olusturuldu: string;
  guncellendi: string;
}

function temizSayiDizisi(arr: unknown, maxLen: number): number[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .slice(0, maxLen)
    .map(v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0));
}

function temizOrnekler(raw: unknown): YuzOrnek[] {
  if (!Array.isArray(raw)) return [];
  const out: YuzOrnek[] = [];
  for (const x of raw.slice(-12)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const geo = temizSayiDizisi(o.geo, 96);
    if (geo.length < 12) continue;
    const gorunum = temizSayiDizisi(o.gorunum, 160);
    out.push({
      geo,
      ...(gorunum.length >= 36 ? { gorunum } : {}),
      tarih: typeof o.tarih === 'string' ? o.tarih : new Date().toISOString(),
    });
  }
  return out;
}

function oku(): YuzKaydi[] {
  try {
    const raw = JSON.parse(fs.readFileSync(DOSYA, 'utf8'));
    return Array.isArray(raw?.yuzler) ? raw.yuzler : [];
  } catch {
    return [];
  }
}

function yaz(yuzler: YuzKaydi[]) {
  fs.mkdirSync(VERI_DIZIN, { recursive: true });
  fs.writeFileSync(DOSYA, JSON.stringify({ yuzler: yuzler.slice(0, 30) }, null, 2));
}

export function yuzlerRouter(): Router {
  const r = Router();

  r.get('/api/yuzler', (_req, res) => {
    res.json({ ok: true, yuzler: oku() });
  });

  r.post('/api/yuzler', (req, res) => {
    const body = req.body ?? {};
    const ad = String(body.ad ?? '').trim().slice(0, 60);
    if (!ad) return res.status(400).json({ error: 'Kişi adı gerekli.' });
    const ornekler = temizOrnekler(body.ornekler);
    if (!ornekler.length) return res.status(400).json({ error: 'En az bir geçerli yüz taraması gerekli.' });

    const rol = String(body.rol ?? 'Kayıtlı Kişi').trim().slice(0, 32) || 'Kayıtlı Kişi';
    const selam = String(body.selam ?? '').trim().slice(0, 120);
    const renk = /^#[0-9a-f]{6}$/i.test(String(body.renk ?? '')) ? String(body.renk) : '#38e8ff';
    const onizlemeRaw = typeof body.onizleme === 'string' && body.onizleme.startsWith('data:image/') && body.onizleme.length < 18_000
      ? body.onizleme
      : undefined;

    const liste = oku();
    const simdi = new Date().toISOString();
    const kayit: YuzKaydi = {
      id: crypto.randomBytes(8).toString('hex'),
      ad,
      rol,
      ...(selam ? { selam } : {}),
      renk,
      ...(onizlemeRaw ? { onizleme: onizlemeRaw } : {}),
      ornekler,
      olusturuldu: simdi,
      guncellendi: simdi,
    };
    liste.push(kayit);
    yaz(liste);
    return res.json({ ok: true, kayit, yuzler: liste });
  });

  r.patch('/api/yuzler/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const liste = oku();
    const idx = liste.findIndex(x => x.id === id);
    if (idx < 0) return res.status(404).json({ error: 'Kayıtlı yüz bulunamadı.' });

    const body = req.body ?? {};
    const mevcut = liste[idx];
    const ad = typeof body.ad === 'string' && body.ad.trim() ? body.ad.trim().slice(0, 60) : mevcut.ad;
    const rol = typeof body.rol === 'string' && body.rol.trim() ? body.rol.trim().slice(0, 32) : mevcut.rol;
    const selam = typeof body.selam === 'string' ? body.selam.trim().slice(0, 120) : (mevcut.selam ?? '');
    const renk = /^#[0-9a-f]{6}$/i.test(String(body.renk ?? '')) ? String(body.renk) : (mevcut.renk ?? '#38e8ff');
    const yeniOrnek = temizOrnekler(body.ekOrnekler);
    const birlesik = yeniOrnek.length ? [...mevcut.ornekler, ...yeniOrnek].slice(-12) : mevcut.ornekler;
    const onizleme = typeof body.onizleme === 'string' && body.onizleme.startsWith('data:image/') && body.onizleme.length < 18_000
      ? body.onizleme
      : mevcut.onizleme;

    const guncel: YuzKaydi = {
      ...mevcut,
      ad,
      rol,
      ...(selam ? { selam } : { selam: undefined }),
      renk,
      ...(onizleme ? { onizleme } : {}),
      ornekler: birlesik,
      guncellendi: new Date().toISOString(),
    };
    liste[idx] = guncel;
    yaz(liste);
    return res.json({ ok: true, kayit: guncel, yuzler: liste });
  });

  r.delete('/api/yuzler/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const liste = oku();
    const yeni = liste.filter(x => x.id !== id);
    if (yeni.length === liste.length) return res.status(404).json({ error: 'Kayıtlı yüz bulunamadı.' });
    yaz(yeni);
    return res.json({ ok: true, yuzler: yeni });
  });

  return r;
}
