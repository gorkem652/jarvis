// Google Cloud Starter Tier entegrasyonu:
// - Firebase Auth (Google Sign-In) ID token doğrulama (yalnızca sahip hesaba erişim)
// - Firestore Enterprise (jarvis-db) kalıcı durum eşitleme (beyin, profil, hatırlatıcı, finans alarmı, ultron kuralları, sohbet)
// Yerel Termux / localhost çalışmasında K_SERVICE olmadığı için tamamen devre dışıdır.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const PROJE_ID = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || 'indigo-study-ktpdm';
const DB_ID = process.env.FIRESTORE_DATABASE_ID || 'jarvis-db';
const SAHIP_EPOSTA = (process.env.JARVIS_OWNER_EMAIL || 'gorkem23yorulmaz@gmail.com').trim().toLowerCase();

export const BULUT_MODU = Boolean(process.env.K_SERVICE || process.env.JARVIS_CLOUD === '1');

const ESITLENECEK: { key: string; dosya: string; maxBoyut: number }[] = [
  { key: 'beyin', dosya: 'beyin.json', maxBoyut: 16_384 },
  { key: 'companion', dosya: 'companion.json', maxBoyut: 4_096 },
  { key: 'profile', dosya: 'profile.json', maxBoyut: 65_536 },
  { key: 'memory', dosya: 'memory.json', maxBoyut: 65_536 },
  { key: 'hatirlaticilar', dosya: 'hatirlaticilar.json', maxBoyut: 65_536 },
  { key: 'finans_alarmlar', dosya: 'finans-alarmlar.json', maxBoyut: 65_536 },
  { key: 'ultron_kurallar', dosya: 'ultron-kurallar.json', maxBoyut: 65_536 },
  { key: 'sunumlar', dosya: 'sunumlar.json', maxBoyut: 240_000 },
  { key: 'yuzler', dosya: 'yuzler.json', maxBoyut: 240_000 },
  { key: 'hermes', dosya: 'hermes.json', maxBoyut: 180_000 },
  { key: 'podcasts', dosya: 'podcasts.json', maxBoyut: 240_000 },
  { key: 'ders_kocu', dosya: 'ders-kocu.json', maxBoyut: 320_000 },
  { key: 'zihin_haritalari', dosya: 'zihin-haritalari.json', maxBoyut: 240_000 },
  { key: 'makrolar', dosya: 'makrolar.json', maxBoyut: 65_536 },
  { key: 'state', dosya: 'state.json', maxBoyut: 240_000 },
];

let db: Firestore | null = null;
let aktifUid: string | null = null;
let yuklendi = false;
let yuklemeSozu: Promise<void> | null = null;
const sonHash = new Map<string, string>();
let beyinYenileCb: (() => void) | null = null;
let durumYenileCb: (() => void) | null = null;

function adminHazirla() {
  if (!BULUT_MODU) return;
  if (!getApps().length) {
    initializeApp({ projectId: PROJE_ID });
  }
  if (!db) {
    db = getFirestore(getApps()[0], DB_ID);
  }
}

function companionDosyaYolu() {
  return path.join(VERI_DIZIN, 'companion.json');
}

function companionKeyOku(): string {
  try {
    const j = JSON.parse(fs.readFileSync(companionDosyaYolu(), 'utf8'));
    return typeof j?.key === 'string' ? j.key.trim() : '';
  } catch {
    return '';
  }
}

function companionKeyOlustur(): string {
  const mevcut = companionKeyOku();
  if (mevcut.length >= 24) return mevcut;
  const yeni = `jrv_${crypto.randomBytes(24).toString('base64url')}`;
  fs.mkdirSync(VERI_DIZIN, { recursive: true });
  fs.writeFileSync(companionDosyaYolu(), JSON.stringify({ key: yeni, createdAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
  void firestoreKaydet();
  return yeni;
}

function anahtarEsitMi(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function sahipUidYukle() {
  if (yuklendi && aktifUid) return;
  adminHazirla();
  if (!aktifUid && SAHIP_EPOSTA) {
    try {
      const user = await getAuth().getUserByEmail(SAHIP_EPOSTA);
      aktifUid = user.uid;
    } catch {
      // Cloud Run varsayılan servis hesabında Auth Admin izni yoksa Firestore users koleksiyonundan sahip UID'yi bul
      if (db) {
        const refs = await db.collection('users').listDocuments();
        for (const ref of refs) {
          const snap = await ref.collection('jarvis_state').doc('companion').get();
          if (snap.exists) {
            aktifUid = ref.id;
            break;
          }
        }
        if (!aktifUid && refs.length > 0) {
          aktifUid = refs[0].id;
        }
      }
    }
  }
  if (aktifUid && !yuklendi) {
    yuklemeSozu ??= firestoreYukle(aktifUid).catch(e => {
      yuklemeSozu = null;
      console.warn('[bulut] Firestore ilk yükleme hatası:', e instanceof Error ? e.message : e);
    });
    await yuklemeSozu;
  }
}

function cerezOku(req: Request, ad: string): string {
  const ham = req.header('cookie') || '';
  for (const parca of ham.split(';')) {
    const i = parca.indexOf('=');
    if (i < 0) continue;
    if (parca.slice(0, i).trim() === ad) {
      try {
        return decodeURIComponent(parca.slice(i + 1).trim());
      } catch {
        return parca.slice(i + 1).trim();
      }
    }
  }
  return '';
}

function idTokenCikar(req: Request): string {
  const authHeader = req.header('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return bearer || String(req.query.idToken || '').trim() || cerezOku(req, 'jarvis_id');
}

async function firestoreYukle(uid: string) {
  adminHazirla();
  if (!db) return;
  fs.mkdirSync(VERI_DIZIN, { recursive: true });
  const snap = await db.collection('users').doc(uid).collection('jarvis_state').get();
  let beyinGeldi = false;
  let durumGeldi = false;
  for (const doc of snap.docs) {
    const k = ESITLENECEK.find(x => x.key === doc.id);
    const payload = doc.data()?.payload;
    if (!k || typeof payload !== 'string' || !payload.trim()) continue;
    const tamYol = path.join(VERI_DIZIN, k.dosya);
    fs.writeFileSync(tamYol, payload, k.key === 'beyin' || k.key === 'companion' ? { mode: 0o600 } : undefined);
    sonHash.set(k.key, payload);
    if (k.key === 'beyin') beyinGeldi = true;
    if (k.key === 'state') durumGeldi = true;
  }
  if (durumGeldi) durumYenileCb?.();
  if (beyinGeldi) beyinYenileCb?.();
  yuklendi = true;
  console.log(`[bulut] Firestore (${DB_ID}) durum yüklendi · ${snap.size} belge`);
}

async function firestoreKaydet() {
  if (!BULUT_MODU || !db || !aktifUid || !yuklendi) return;
  for (const k of ESITLENECEK) {
    const tamYol = path.join(VERI_DIZIN, k.dosya);
    if (!fs.existsSync(tamYol)) continue;
    let icerik: string;
    try {
      icerik = fs.readFileSync(tamYol, 'utf8');
    } catch {
      continue;
    }
    if (icerik.length > k.maxBoyut) {
      if (k.key === 'state') {
        try {
          const j = JSON.parse(icerik);
          if (Array.isArray(j.messages)) j.messages = j.messages.slice(-40);
          icerik = JSON.stringify(j);
        } catch {
          continue;
        }
      }
      if (icerik.length > k.maxBoyut) continue;
    }
    if (sonHash.get(k.key) === icerik) continue;
    sonHash.set(k.key, icerik);
    await db
      .collection('users')
      .doc(aktifUid)
      .collection('jarvis_state')
      .doc(k.key)
      .set({
        ownerId: aktifUid,
        key: k.key,
        payload: icerik,
        updatedAt: new Date().toISOString(),
      })
      .catch(err => console.warn(`[bulut] ${k.key} yazılamadı:`, err instanceof Error ? err.message : err));
  }
}

export function bulutBaslat(o: { beyinYenile: () => void; durumYenile?: () => void }) {
  beyinYenileCb = o.beyinYenile;
  durumYenileCb = o.durumYenile ?? null;
  if (!BULUT_MODU) return;
  adminHazirla();
  setInterval(() => {
    void firestoreKaydet();
  }, 10_000).unref();
  console.log(`[bulut] Google Cloud Starter Tier modu etkin · proje=${PROJE_ID} · db=${DB_ID}`);
}

export function bulutDurumYaniti() {
  return {
    bulut: BULUT_MODU,
    proje: PROJE_ID,
    veritabani: DB_ID,
    sahip: BULUT_MODU ? `${SAHIP_EPOSTA.slice(0, 3)}***@${SAHIP_EPOSTA.split('@')[1] ?? ''}` : null,
  };
}

export async function bulutSahipYukle() {
  if (!BULUT_MODU) return;
  await sahipUidYukle();
}

export function bulutHemenKaydet() {
  if (!BULUT_MODU) return;
  void firestoreKaydet();
}

export function bulutEslestirmeYaniti(_req: Request, res: Response) {
  const key = companionKeyOlustur();
  void firestoreKaydet();
  return res.json({ ok: true, key });
}

export async function bulutOturumKur(req: Request, res: Response) {
  if (!BULUT_MODU) return res.json({ ok: true, bulut: false });
  const idToken = idTokenCikar(req);
  if (!idToken) return res.status(401).json({ error: 'Google ile giriş yapın', authRequired: true });
  try {
    adminHazirla();
    const decoded = await getAuth().verifyIdToken(idToken);
    const eposta = (decoded.email || '').toLowerCase();
    if (!decoded.email_verified || (SAHIP_EPOSTA && eposta !== SAHIP_EPOSTA)) {
      return res.status(403).json({ error: 'Bu kişisel Jarvis bulut örneğine yalnızca sahip Google hesabı erişebilir.' });
    }
    const guvenli = req.secure || req.header('x-forwarded-proto') === 'https';
    res.setHeader(
      'Set-Cookie',
      `jarvis_id=${encodeURIComponent(idToken)}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=3600${guvenli ? '; Secure' : ''}`,
    );
    if (!aktifUid) aktifUid = decoded.uid;
    if (!yuklendi) {
      yuklemeSozu ??= firestoreYukle(decoded.uid).catch(e => {
        yuklemeSozu = null;
        console.warn('[bulut] Firestore ilk yükleme hatası:', e instanceof Error ? e.message : e);
      });
      await yuklemeSozu;
    }
    return res.json({ ok: true, email: eposta });
  } catch {
    return res.status(401).json({ error: 'Oturum geçersiz veya süresi doldu; lütfen yeniden giriş yapın.', authRequired: true });
  }
}

function appCookieDegeri(key: string): string {
  return crypto.createHmac('sha256', key).update('jarvis-android-app-v3').digest('base64url');
}

export async function bulutUygulamaOturum(req: Request, res: Response) {
  if (!BULUT_MODU) return res.json({ ok: true, bulut: false, uygulama: true });
  const gelen = (req.header('x-jarvis-key') || String(req.body?.key || '')).trim();
  if (!gelen) return res.status(401).json({ error: 'Uygulama anahtarı eksik.' });
  try {
    await sahipUidYukle();
    const beklenen = companionKeyOku();
    if (!beklenen || !anahtarEsitMi(gelen, beklenen)) {
      return res.status(401).json({ error: 'Uygulama eşleştirme anahtarı geçersiz.' });
    }
    const guvenli = req.secure || req.header('x-forwarded-proto') === 'https';
    const deger = appCookieDegeri(beklenen);
    res.setHeader(
      'Set-Cookie',
      `jarvis_app=${encodeURIComponent(deger)}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=7776000${guvenli ? '; Secure' : ''}`,
    );
    return res.json({ ok: true, email: SAHIP_EPOSTA, uygulama: true });
  } catch (e) {
    console.warn('[bulut] uygulama-oturum hatası:', e instanceof Error ? e.message : e);
    return res.status(500).json({ error: 'Uygulama oturumu doğrulanamadı.' });
  }
}

export async function bulutUygulamaKontrol(req: Request, res: Response) {
  if (!BULUT_MODU) return res.json({ ok: true, aktif: true });
  const cerez = cerezOku(req, 'jarvis_app');
  if (!cerez) return res.json({ ok: true, aktif: false });
  try {
    await sahipUidYukle();
    const beklenen = companionKeyOku();
    const aktif = Boolean(beklenen && anahtarEsitMi(cerez, appCookieDegeri(beklenen)));
    return res.json({ ok: true, aktif });
  } catch {
    return res.json({ ok: true, aktif: false });
  }
}

export function bulutOturumKapat(req: Request, res: Response) {
  const guvenli = req.secure || req.header('x-forwarded-proto') === 'https';
  res.setHeader('Set-Cookie', [
    `jarvis_id=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0${guvenli ? '; Secure' : ''}`,
    `jarvis_app=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0${guvenli ? '; Secure' : ''}`,
  ]);
  return res.json({ ok: true });
}

export async function bulutYetkiKontrol(req: Request, res: Response, next: NextFunction) {
  if (!BULUT_MODU) return next();
  if (
    req.path === '/bulut/durum' ||
    req.path === '/bulut/oturum' ||
    req.path === '/bulut/cikis' ||
    req.path === '/bulut/uygulama-oturum' ||
    req.path === '/bulut/uygulama-kontrol' ||
    req.path.startsWith('/telegram/webhook/') ||
    req.path.startsWith('/whatsapp/webhook/')
  ) {
    return next();
  }

  // Android Uygulaması (kalıcı HttpOnly jarvis_app çerezi) — tüm /api uçları için geçerli
  const appCerez = cerezOku(req, 'jarvis_app');
  if (appCerez) {
    try {
      await sahipUidYukle();
      const beklenen = companionKeyOku();
      if (beklenen && anahtarEsitMi(appCerez, appCookieDegeri(beklenen))) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.on('finish', () => {
            setTimeout(() => void firestoreKaydet(), 300);
          });
        }
        return next();
      }
    } catch { /* standart Firebase kontrolüne düş */ }
  }

  // Android yerel uygulaması & Yüzen Jarvis Küresi anahtarı — tüm /api uçları için anında geçerli (0 ms açılış)
  const kureAnahtar = (req.header('x-jarvis-key') || String(req.query.kkey || '')).trim();
  if (kureAnahtar) {
    try {
      await sahipUidYukle();
      const beklenen = companionKeyOku();
      if (beklenen && anahtarEsitMi(kureAnahtar, beklenen)) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.on('finish', () => {
            setTimeout(() => void firestoreKaydet(), 300);
          });
        }
        return next();
      }
    } catch { /* standart Firebase kontrolüne düş */ }
    return res.status(401).json({ error: 'Eşleştirme anahtarı geçersiz. Uygulamadan yeniden bağlanın.' });
  }

  const idToken = idTokenCikar(req);
  if (!idToken) {
    return res.status(401).json({ error: 'Google ile giriş yapın', authRequired: true });
  }
  try {
    adminHazirla();
    const decoded = await getAuth().verifyIdToken(idToken);
    const eposta = (decoded.email || '').toLowerCase();
    if (!decoded.email_verified || (SAHIP_EPOSTA && eposta !== SAHIP_EPOSTA)) {
      return res.status(403).json({ error: 'Bu kişisel Jarvis bulut örneğine yalnızca sahip Google hesabı erişebilir.' });
    }
    if (!aktifUid) aktifUid = decoded.uid;
    if (!yuklendi) {
      yuklemeSozu ??= firestoreYukle(decoded.uid).catch(e => {
        yuklemeSozu = null;
        console.warn('[bulut] Firestore ilk yükleme hatası:', e instanceof Error ? e.message : e);
      });
      await yuklemeSozu;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.on('finish', () => {
        setTimeout(() => void firestoreKaydet(), 300);
      });
    }
    return next();
  } catch {
    return res.status(401).json({ error: 'Oturum geçersiz veya süresi doldu; lütfen yeniden giriş yapın.', authRequired: true });
  }
}
