// El Kontrolü · Gerçek Çoklu Biyometrik Yüz Tanıma & Stark HUD (MediaPipe FaceLandmarker 478 3B nokta)
// Her kişinin 3B yüz geometrisi oranları + aydınlık-bağımsız görünüm imzası karşılaştırılır.
// Kayıtlı olmayan hiç kimse başka biri olarak etiketlenmez: "BİLİNMEYEN KİŞİ" olarak işaretlenir.
import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { headers as authHeaders } from '../lib/api';
import { makeMapper } from './tracker';

const LOCAL_MODEL = '/models/face_landmarker.task';
const REMOTE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM = '/mediapipe/wasm';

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
  olusturuldu?: string;
  guncellendi?: string;
}

export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  nose: { x: number; y: number } | null;
  /** Video normalize koordinatlarında kutu (0..1, aynalanmamış) */
  rawBox?: { x: number; y: number; w: number; h: number };
  /** 3B biyometrik geometri + görünüm imzası */
  ornek?: YuzOrnek;
  /** Ekranda çizilecek 5 biyometrik kilit noktası (sol göz, sağ göz, burun, sol ağız, sağ ağız) */
  anchors?: { x: number; y: number }[];
}

export interface TaninanYuz {
  kayit: YuzKaydi | null;
  benzerlik: number;
  box: FaceBox;
}

export type FaceEngine = FaceLandmarker;

// ------------------------------------------------------------------ Sunucu API (/api/yuzler)

export async function yuzleriGetir(): Promise<YuzKaydi[]> {
  try {
    const r = await fetch('/api/yuzler', { headers: authHeaders(), cache: 'no-store' });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j?.yuzler) ? j.yuzler : [];
  } catch {
    return [];
  }
}

export async function yuzKaydetApi(payload: {
  ad: string;
  rol: string;
  selam?: string;
  renk?: string;
  onizleme?: string;
  ornekler: YuzOrnek[];
}): Promise<{ ok: boolean; kayit?: YuzKaydi; yuzler?: YuzKaydi[]; error?: string }> {
  const r = await fetch('/api/yuzler', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  });
  return r.json().catch(() => ({ ok: false, error: 'Sunucu yanıtı okunamadı' }));
}

export async function yuzGuncelleApi(
  id: string,
  payload: { ad?: string; rol?: string; selam?: string; renk?: string; onizleme?: string; ekOrnekler?: YuzOrnek[] },
): Promise<{ ok: boolean; kayit?: YuzKaydi; yuzler?: YuzKaydi[]; error?: string }> {
  const r = await fetch(`/api/yuzler/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  });
  return r.json().catch(() => ({ ok: false, error: 'Sunucu yanıtı okunamadı' }));
}

export async function yuzSilApi(id: string): Promise<{ ok: boolean; yuzler?: YuzKaydi[] }> {
  const r = await fetch(`/api/yuzler/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return r.json().catch(() => ({ ok: false }));
}

// ------------------------------------------------------------------ Model Yükleme

async function modelPath(): Promise<string> {
  try {
    const r = await fetch(LOCAL_MODEL, { method: 'HEAD' });
    if (r.ok && !(r.headers.get('content-type') || '').includes('text/html')) return LOCAL_MODEL;
  } catch { /* yerel yok */ }
  return REMOTE_MODEL;
}

export async function loadFaceDetector(forceCpu = false): Promise<FaceLandmarker> {
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(WASM);
  const path = await modelPath();
  const androidMi = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  const make = (delegate: 'GPU' | 'CPU') =>
    FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: path, delegate },
      runningMode: 'VIDEO',
      numFaces: 4,
      minFaceDetectionConfidence: 0.25,
      minFacePresenceConfidence: 0.25,
      minTrackingConfidence: 0.25,
    });
  // Android WebView'de HandLandmarker GPU'yu kullanırken ikinci WebGL bağlamı yüz algılamayı düşürebiliyor:
  // Android'de doğrudan hızlı CPU + küçültülmüş 480px tuval çok daha kararlı ve kesintisiz algılar.
  if (forceCpu || androidMi) {
    return make('CPU');
  }
  try {
    return await make('GPU');
  } catch {
    return make('CPU');
  }
}

// ------------------------------------------------------------------ 3B Biyometrik İmza Çıkarımı

// Sabit yüz çiftleri: göz, kaş, burun, dudak, çene, elmacık kemikleri (ölçek & konumdan bağımsız 3B oranlar)
const GEO_PAIRS: [number, number][] = [
  [33, 133],   // sol göz genişliği
  [362, 263],  // sağ göz genişliği
  [133, 362],  // iç göz aralığı
  [159, 145],  // sol göz açıklığı
  [386, 374],  // sağ göz açıklığı
  [70, 107],   // sol kaş genişliği
  [300, 336],  // sağ kaş genişliği
  [107, 336],  // kaş arası mesafe
  [159, 105],  // sol göz-kaş yüksekliği
  [386, 334],  // sağ göz-kaş yüksekliği
  [168, 1],    // burun köprüsü uzunluğu
  [1, 2],      // burun ucu - taban
  [98, 327],   // burun kanat genişliği
  [193, 417],  // burun kökü genişliği
  [61, 291],   // ağız genişliği
  [0, 13],     // üst dudak kalınlığı
  [14, 17],    // alt dudak kalınlığı
  [2, 0],      // filtrum (burun-dudak)
  [17, 152],   // ağız-çene yüksekliği
  [10, 168],   // alın-göz yüksekliği
  [168, 2],    // orta yüz yüksekliği
  [2, 152],    // alt yüz yüksekliği
  [234, 454],  // elmacık (bizigomatik) genişliği
  [116, 345],  // yanak genişliği
  [172, 397],  // üst çene genişliği
  [150, 379],  // alt çene genişliği
  [148, 377],  // çene ucu genişliği
  [54, 284],   // alın genişliği
  [1, 33],     // burun-sol göz köşegeni
  [1, 263],    // burun-sağ göz köşegeni
  [61, 33],    // sol ağız-göz yüksekliği
  [291, 263],  // sağ ağız-göz yüksekliği
  [61, 152],   // sol ağız-çene
  [291, 152],  // sağ ağız-çene
  [105, 1],    // sol kaş-burun ucu
  [334, 1],    // sağ kaş-burun ucu
  [234, 152],  // sol çene hattı
  [454, 152],  // sağ çene hattı
  [10, 234],   // sol üst kontur
  [10, 454],   // sağ üst kontur
];

function d3(a: NormalizedLandmark, b: NormalizedLandmark, aspect: number): number {
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  const dz = (a.z - b.z) * aspect * 0.7;
  return Math.hypot(dx, dy, dz);
}

function geoImzaCikar(lm: NormalizedLandmark[], aspect: number): number[] {
  const eyeSpan = Math.max(0.01, d3(lm[33], lm[263], aspect));
  const faceH = Math.max(0.01, d3(lm[10], lm[152], aspect));
  const out: number[] = [];
  for (const [a, b] of GEO_PAIRS) {
    out.push(Math.round((d3(lm[a], lm[b], aspect) / eyeSpan) * 10000) / 10000);
  }
  // Yüz boy/en oranı ve burun derinlik profili (Z çıkıntısı)
  const eyeMidZ = (lm[33].z + lm[263].z) / 2;
  const noseDepth = (eyeMidZ - lm[1].z) * aspect / eyeSpan;
  const chinDepth = (eyeMidZ - lm[152].z) * aspect / eyeSpan;
  out.push(Math.round((faceH / eyeSpan) * 10000) / 10000);
  out.push(Math.round((d3(lm[234], lm[454], aspect) / faceH) * 10000) / 10000);
  out.push(Math.round(noseDepth * 10000) / 10000);
  out.push(Math.round(chinDepth * 10000) / 10000);
  return out;
}

// 10×10 aydınlık-bağımsız (Z-score normalleştirilmiş) iç yüz görünüm yaması
let patchCanvas: HTMLCanvasElement | null = null;
let patchCtx: CanvasRenderingContext2D | null = null;

function gorunumImzaCikar(
  video: HTMLVideoElement,
  rawBox: { x: number; y: number; w: number; h: number },
): number[] | undefined {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return undefined;
  if (!patchCanvas) {
    patchCanvas = document.createElement('canvas');
    patchCanvas.width = 10;
    patchCanvas.height = 10;
    patchCtx = patchCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!patchCtx) return undefined;
  // Arka planı dışlamak için yalnızca iç yüz bölgesi (%12 kırp)
  const sx = Math.max(0, (rawBox.x + rawBox.w * 0.12) * vw);
  const sy = Math.max(0, (rawBox.y + rawBox.h * 0.1) * vh);
  const sw = Math.max(8, rawBox.w * 0.76 * vw);
  const sh = Math.max(8, rawBox.h * 0.8 * vh);
  try {
    patchCtx.drawImage(video, sx, sy, sw, sh, 0, 0, 10, 10);
    const data = patchCtx.getImageData(0, 0, 10, 10).data;
    const lum = new Float32Array(100);
    let mean = 0;
    for (let i = 0; i < 100; i++) {
      const y = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      lum[i] = y;
      mean += y;
    }
    mean /= 100;
    let sq = 0;
    for (let i = 0; i < 100; i++) {
      const v = lum[i] - mean;
      sq += v * v;
    }
    const norm = Math.sqrt(sq) || 1;
    const out: number[] = new Array(100);
    for (let i = 0; i < 100; i++) {
      out[i] = Math.round(((lum[i] - mean) / norm) * 10000) / 10000;
    }
    return out;
  } catch {
    return undefined;
  }
}

/** Kayıt kartında göstermek için küçük 96×96 JPEG yüz fotoğrafı üretir */
export function yuzAvatarYakala(
  video: HTMLVideoElement,
  rawBox: { x: number; y: number; w: number; h: number },
  aynaAcik: boolean,
): string | undefined {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return undefined;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const g = c.getContext('2d');
  if (!g) return undefined;
  const pad = Math.max(rawBox.w, rawBox.h) * 0.18;
  const cx = (rawBox.x + rawBox.w / 2) * vw;
  const cy = (rawBox.y + rawBox.h / 2) * vh;
  const side = Math.max(rawBox.w * vw, rawBox.h * vh) + pad * Math.min(vw, vh);
  const sx = Math.max(0, cx - side / 2);
  const sy = Math.max(0, cy - side / 2);
  const sw = Math.min(vw - sx, side);
  const sh = Math.min(vh - sy, side);
  if (aynaAcik) {
    g.translate(96, 0);
    g.scale(-1, 1);
  }
  g.drawImage(video, sx, sy, sw, sh, 0, 0, 96, 96);
  return c.toDataURL('image/jpeg', 0.72);
}

// ------------------------------------------------------------------ Yüz Algılama (478 nokta, hızlı 480px tuval + monoton zaman)

let scanCanvas: HTMLCanvasElement | null = null;
let scanCtx: CanvasRenderingContext2D | null = null;
let lastFaceTs = 0;

export function detectFaces(det: FaceLandmarker, video: HTMLVideoElement, ts: number, W: number, H: number): FaceBox[] {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return [];
  const aspect = vw / vh;
  const map = makeMapper(vw, vh, W, H);

  // MediaPipe detectForVideo kesinlikle artan tam sayı zaman damgası ister
  const monoTs = Math.max(lastFaceTs + 1, Math.round(ts));
  lastFaceTs = monoTs;

  // 480px genişliğe küçültülmüş tuval: Android WebView'de GPU/video doku kopyalama hatalarını ve yavaşlamayı sıfırlar
  const targetW = Math.min(480, vw);
  const targetH = Math.max(120, Math.round((targetW / vw) * vh));
  if (!scanCanvas) {
    scanCanvas = document.createElement('canvas');
    scanCtx = scanCanvas.getContext('2d', { willReadFrequently: false });
  }
  let input: HTMLVideoElement | HTMLCanvasElement = video;
  if (scanCanvas && scanCtx) {
    if (scanCanvas.width !== targetW || scanCanvas.height !== targetH) {
      scanCanvas.width = targetW;
      scanCanvas.height = targetH;
    }
    try {
      scanCtx.drawImage(video, 0, 0, targetW, targetH);
      input = scanCanvas;
    } catch {
      input = video;
    }
  }

  const res = det.detectForVideo(input, monoTs);
  const simdi = new Date().toISOString();

  return res.faceLandmarks
    .map(lm => {
      let minX = 1, maxX = 0, minY = 1, maxY = 0;
      for (const q of lm) {
        if (q.x < minX) minX = q.x;
        if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y;
        if (q.y > maxY) maxY = q.y;
      }
      const rawBox = { x: minX, y: minY, w: Math.max(0.01, maxX - minX), h: Math.max(0.01, maxY - minY) };
      const a = map(minX, minY);
      const c = map(maxX, maxY);
      const nose = lm[1] ? map(lm[1].x, lm[1].y) : null;
      const anchors = [33, 263, 1, 61, 291].map(i => map(lm[i].x, lm[i].y));
      const geo = geoImzaCikar(lm, aspect);
      const gorunum = gorunumImzaCikar(video, rawBox);
      return {
        x: Math.min(a.x, c.x),
        y: Math.min(a.y, c.y),
        w: Math.abs(c.x - a.x),
        h: Math.abs(c.y - a.y),
        score: 0.96,
        nose,
        rawBox,
        anchors,
        ornek: { geo, ...(gorunum ? { gorunum } : {}), tarih: simdi },
      };
    })
    .sort((p, q) => q.w * q.h - p.w * p.h);
}

/** Kamerasız demo: ekranın üst ortasında hafifçe gezinen sahte yüz */
export function demoFace(t: number, W: number, H: number): FaceBox[] {
  const s = Math.min(W, H) * 0.25;
  const cx = W / 2 + Math.sin(t * 0.6) * W * 0.05;
  const cy = H * 0.36 + Math.cos(t * 0.45) * H * 0.025;
  if (t % 11 > 10.2) return [];
  return [{ x: cx - s / 2, y: cy - s * 0.6, w: s, h: s * 1.2, score: 0.96, nose: { x: cx, y: cy } }];
}

// ------------------------------------------------------------------ Biyometrik Eşleştirme

// Göz kırpma (3,4), kaş kaldırma (8,9), ağız açma/konuşma (14,15,16,18,30,31,32,33) indeksleri düşük ağırlıklı:
// Konuşurken, gülümserken veya göz kırparken tanıma kopmaz; sabit kemik yapısı yüksek ağırlık taşır.
const ESNEK_INDEKS = new Set([3, 4, 8, 9, 14, 15, 16, 18, 30, 31, 32, 33, 42, 43]);

function geoBenzerlik(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 12) return 0;
  let sq = 0;
  let wSum = 0;
  for (let i = 0; i < n; i++) {
    const w = ESNEK_INDEKS.has(i) ? 0.25 : 1.35;
    const diff = a[i] - b[i];
    sq += w * diff * diff;
    wSum += w;
  }
  const rms = Math.sqrt(sq / Math.max(1, wSum));
  // Aynı kişi (hafif açı/mimik dahil) tipik RMS 0.018–0.062; farklı kişi 0.095–0.19+
  return Math.max(0, Math.min(1, 1 - rms / 0.22));
}

function gorunumBenzerlik(a?: number[], b?: number[]): number | null {
  if (!a || !b || a.length !== b.length || a.length < 36) return null;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

function ornekKarsilastir(canli: YuzOrnek, kayitli: YuzOrnek): number {
  const g = geoBenzerlik(canli.geo, kayitli.geo);
  const v = gorunumBenzerlik(canli.gorunum, kayitli.gorunum);
  return v === null ? g : g * 0.78 + v * 0.22;
}

/** Canlı bir yüzü kayıtlı herkesle karşılaştırır; eşiği geçmezse null (BİLİNMEYEN KİŞİ) döner. */
export function yuzEslestir(
  canli: YuzOrnek | undefined,
  kayitlar: YuzKaydi[],
  mevcutKilitId?: string | null,
): { kayit: YuzKaydi | null; benzerlik: number } {
  if (!canli || !kayitlar.length) return { kayit: null, benzerlik: 0 };

  let enIyi: YuzKaydi | null = null;
  let enIyiSkor = 0;
  let ikinciSkor = 0;

  for (const k of kayitlar) {
    if (!k.ornekler?.length) continue;
    const skorlar = k.ornekler.map(o => ornekKarsilastir(canli, o)).sort((a, b) => b - a);
    const skor = skorlar.length >= 2 ? skorlar[0] * 0.65 + skorlar[1] * 0.35 : skorlar[0];
    if (skor > enIyiSkor) {
      ikinciSkor = enIyiSkor;
      enIyiSkor = skor;
      enIyi = k;
    } else if (skor > ikinciSkor) {
      ikinciSkor = skor;
    }
  }

  // Yeni kilitte sıkı eşik (0.72), zaten kilitli kişide hafif baş dönüşü/ışık değişimi için histerezis (0.65)
  const kilitliAyni = !!enIyi && !!mevcutKilitId && enIyi.id === mevcutKilitId;
  const esik = kilitliAyni ? 0.65 : 0.72;
  const farkYeterli = kayitlar.length === 1 || enIyiSkor - ikinciSkor >= 0.032 || enIyiSkor >= 0.86;
  if (enIyi && enIyiSkor >= esik && farkYeterli) {
    return { kayit: enIyi, benzerlik: enIyiSkor };
  }
  return { kayit: null, benzerlik: enIyiSkor };
}

// ------------------------------------------------------------------ Çoklu Stark Biyometrik Yüz HUD

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function hexToRgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return `rgba(56,232,255,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}

interface TrackSlot {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  nose: { x: number; y: number } | null;
  anchors?: { x: number; y: number }[];
  since: number;
  seen: number;
  locked: boolean;
  /** Kararlı tanıma sonucu */
  kayit: YuzKaydi | null;
  benzerlik: number;
  /** Titremeyi önlemek için aday oylama */
  adayId: string | null;
  adaySayac: number;
}

export class FaceHud {
  private g: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private slots: TrackSlot[] = [];
  private nextSlotId = 1;
  private kayitlar: YuzKaydi[] = [];
  private greeted = new Map<string, number>();
  /** Yüz kayıt taraması sürerken ilerleme (0..1) */
  scanProgress: number | null = null;
  scanLabel = '';

  onLock: (() => void) | null = null;
  onRecognize: ((k: YuzKaydi) => void) | null = null;

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, _legacyName = '') {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  setRegistry(list: YuzKaydi[]) {
    this.kayitlar = list;
    // Silinen ya da güncellenen kişi hemen yansısın
    for (const s of this.slots) {
      if (s.kayit) {
        const guncel = list.find(x => x.id === s.kayit!.id) ?? null;
        s.kayit = guncel;
      }
    }
  }

  resize(W: number, H: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.W = W;
    this.H = H;
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
  }

  clear() {
    this.slots = [];
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  update(faces: FaceBox[], now: number): TaninanYuz[] {
    const used = new Set<number>();
    const results: TaninanYuz[] = [];

    for (const f of faces.slice(0, 4)) {
      const fcx = f.x + f.w / 2;
      const fcy = f.y + f.h / 2;
      // En yakın mevcut takip kutusunu bul
      let best: TrackSlot | null = null;
      let bestDist = Infinity;
      for (const s of this.slots) {
        if (used.has(s.id) || now - s.seen > 1200) continue;
        const scx = s.x + s.w / 2;
        const scy = s.y + s.h / 2;
        const dist = Math.hypot(scx - fcx, scy - fcy);
        if (dist < Math.max(s.w, f.w) * 0.95 && dist < bestDist) {
          best = s;
          bestDist = dist;
        }
      }

      const eslesme = yuzEslestir(f.ornek, this.kayitlar, best?.kayit?.id ?? null);

      if (best) {
        used.add(best.id);
        const k = 0.48;
        best.x = lerp(best.x, f.x, k);
        best.y = lerp(best.y, f.y, k);
        best.w = lerp(best.w, f.w, k);
        best.h = lerp(best.h, f.h, k);
        best.nose = f.nose && best.nose ? { x: lerp(best.nose.x, f.nose.x, k), y: lerp(best.nose.y, f.nose.y, k) } : f.nose;
        best.anchors = f.anchors;
        best.seen = now;
        best.benzerlik = best.benzerlik ? lerp(best.benzerlik, eslesme.benzerlik, 0.35) : eslesme.benzerlik;

        const yeniId = eslesme.kayit?.id ?? null;
        if (yeniId === best.adayId) {
          best.adaySayac++;
        } else {
          best.adayId = yeniId;
          best.adaySayac = 1;
        }
        // Tanınmış kişiye hızlı kilit (2 kare), bilinmeyene düşmek için 4 kare (titremeyi sıfırlar)
        const gerekli = yeniId ? 2 : 4;
        if (best.adaySayac >= gerekli && best.kayit?.id !== yeniId) {
          best.kayit = eslesme.kayit;
          if (eslesme.kayit) {
            const sonSelam = this.greeted.get(eslesme.kayit.id) ?? -1e9;
            if (now - sonSelam > 45_000) {
              this.greeted.set(eslesme.kayit.id, now);
              this.onRecognize?.(eslesme.kayit);
            }
          }
        }
        results.push({ kayit: best.kayit, benzerlik: best.benzerlik, box: f });
      } else {
        const slot: TrackSlot = {
          id: this.nextSlotId++,
          x: f.x,
          y: f.y,
          w: f.w,
          h: f.h,
          nose: f.nose,
          anchors: f.anchors,
          since: now,
          seen: now,
          locked: false,
          kayit: eslesme.kayit,
          benzerlik: eslesme.benzerlik,
          adayId: eslesme.kayit?.id ?? null,
          adaySayac: 1,
        };
        used.add(slot.id);
        this.slots.push(slot);
        results.push({ kayit: slot.kayit, benzerlik: slot.benzerlik, box: f });
      }
    }

    this.slots = this.slots.filter(s => now - s.seen <= 1400);
    return results;
  }

  render(now: number) {
    const g = this.g, { W, H } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    this.slots = this.slots.filter(s => now - s.seen <= 1400);
    for (const s of this.slots) this.drawSlot(s, now);
  }

  private drawSlot(m: TrackSlot, now: number) {
    const g = this.g, { W } = this;
    const t = (now - m.since) / 1000;
    const lockK = ease(t / 0.55);
    if (!m.locked && lockK >= 1) {
      m.locked = true;
      if (m.kayit) this.onLock?.();
    }
    const fade = Math.max(0, 1 - Math.max(0, now - m.seen - 320) / 530);
    const recognized = !!m.kayit;
    const scanning = this.scanProgress !== null;

    const accentHex = scanning ? '#38e8ff' : recognized ? (m.kayit!.renk || '#38e8ff') : '#ff6b57';
    const col = (a: number) => hexToRgba(accentHex, a * fade);

    const cx = m.x + m.w / 2;
    const cy = m.y + m.h / 2;
    const halfW = (m.w / 2) * lerp(1.55, 1.12, lockK);
    const halfH = (m.h / 2) * lerp(1.55, 1.14, lockK);
    const L = Math.min(halfW, halfH) * 0.3;

    // İnce köşe Stark parantezleri
    g.lineCap = 'square';
    g.strokeStyle = col(0.95);
    g.lineWidth = recognized || scanning ? 2.4 : 2;
    g.shadowColor = col(0.85);
    g.shadowBlur = 10;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = cx + sx * halfW;
      const y = cy + sy * halfH;
      g.beginPath();
      g.moveTo(x - sx * L, y);
      g.lineTo(x, y);
      g.lineTo(x, y - sy * L);
      g.stroke();
    }
    g.shadowBlur = 0;

    // Yüz kayıt tarama halkası (yalnızca kayıt yapılırken)
    if (scanning && this.scanProgress !== null) {
      const R = Math.max(halfW, halfH) * 1.12;
      g.strokeStyle = 'rgba(56,232,255,0.22)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.stroke();

      g.strokeStyle = '#38e8ff';
      g.lineWidth = 3.5;
      g.shadowColor = 'rgba(56,232,255,0.9)';
      g.shadowBlur = 12;
      g.beginPath();
      g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.scanProgress);
      g.stroke();
      g.shadowBlur = 0;

      // Dikey lazer tarama çizgisi
      const scanY = cy - halfH + ((now / 700) % 1) * (halfH * 2);
      g.strokeStyle = 'rgba(56,232,255,0.75)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(cx - halfW, scanY);
      g.lineTo(cx + halfW, scanY);
      g.stroke();
    } else {
      // Hafif biyometrik kilit noktaları (5 nokta + ince üçgen bağlantısı)
      if (m.anchors && m.anchors.length === 5) {
        g.strokeStyle = col(0.22);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(m.anchors[0].x, m.anchors[0].y);
        g.lineTo(m.anchors[1].x, m.anchors[1].y);
        g.lineTo(m.anchors[2].x, m.anchors[2].y);
        g.closePath();
        g.stroke();
        g.fillStyle = col(0.85);
        for (const pt of m.anchors) {
          g.beginPath();
          g.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Üst/alt temiz Stark bilgi rozeti
    const title = scanning
      ? (this.scanLabel || 'YÜZ TARANIYOR…')
      : recognized
        ? `${m.kayit!.ad.toLocaleUpperCase('tr')}`
        : this.kayitlar.length
          ? '⚠ BİLİNMEYEN KİŞİ'
          : '⚠ TANIMSIZ KİŞİ';
    const sub = scanning
      ? `BİYOMETRİK KAYIT · %${Math.round((this.scanProgress ?? 0) * 100)}`
      : recognized
        ? `${m.kayit!.rol.toLocaleUpperCase('tr')} · EŞLEŞME %${Math.round(m.benzerlik * 100)}`
        : this.kayitlar.length
          ? `KAYIT DIŞI · YÜZLER'DEN EKLE`
          : `HİÇ YÜZ KAYDI YOK · 👤 YÜZLER'DEN EKLE`;

    const fontMain = `700 ${Math.max(13, Math.min(18, W / 78))}px Rajdhani, "JetBrains Mono", sans-serif`;
    const fontSub = `600 ${Math.max(10, Math.min(11.5, W / 115))}px "JetBrains Mono", monospace`;
    g.font = fontMain;
    const w1 = g.measureText(title).width;
    g.font = fontSub;
    const w2 = g.measureText(sub).width;
    const boxW = Math.max(w1, w2) + 22;
    const boxH = 42;
    const bx = Math.max(12, Math.min(W - boxW - 12, cx - boxW / 2));
    const by = Math.max(66, cy - halfH - boxH - 10);

    // Cam rozet arka planı
    g.fillStyle = `rgba(4, 12, 22, ${0.8 * fade})`;
    g.strokeStyle = col(0.75);
    g.lineWidth = 1.2;
    g.beginPath();
    g.roundRect(bx, by, boxW, boxH, 8);
    g.fill();
    g.stroke();

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = fontMain;
    g.fillStyle = col(1);
    g.fillText(title, bx + boxW / 2, by + 15);
    g.font = fontSub;
    g.fillStyle = `rgba(220, 245, 255, ${0.8 * fade})`;
    g.fillText(sub, bx + boxW / 2, by + 31);
  }
}
