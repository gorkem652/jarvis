// El Kontrolü · efekt motoru (Canvas 2D, toplamalı karışım). Tüm çizimler özgün ve prosedüreldir.
//  · Ateş eli       : parmak uçlarından ve avuçtan yükselen alev + kıvılcım arkları
//  · Mühür halkası  : katmanları ters yönlerde dönen, rün halkalı turuncu daire
//  · Gezegen        : noktalı küre + halka; oluşma, taşınma, gerilme ve patlama
//  · Şimşek         : iki işaret parmağı arasında elektrik
//  · İz             : tek işaret parmağının ışık izi
import type { P } from './gestures';
import { buildCapShieldSprite, drawCapShield } from './capShield';

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeBack = (t: number) => { t = clamp(t, 0, 1); const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

type Pal = 'fire' | 'gold' | 'cyan' | 'white' | 'ember';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number;
  pal: Pal; drag: number; rise: number; wobble: number;
  /** Paletin yerine özel renk (gezegen enkazı kendi renginde dağılır) */
  spr?: HTMLCanvasElement;
}

interface Bolt { pts: P[]; life: number; max: number; color: string; width: number }
interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; color: string; width: number }

// ------------------------------------------------------------------ Hazır parlama sprite'ları

function glowSprite(rgb: [number, number, number], core = 0.18, px = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  const [r, gg, b] = rgb;
  gr.addColorStop(0, `rgba(255,255,255,1)`);
  gr.addColorStop(core, `rgba(${r},${gg},${b},0.95)`);
  gr.addColorStop(0.45, `rgba(${r},${gg},${b},0.32)`);
  gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, px, px);
  return c;
}

/** Beyaz merkezsiz renkli nokta: gezegen yüzeyinde renkler birbirine karışıp beyaza dönmesin (kıta, bant seçilsin) */
function colorDot(rgb: [number, number, number], px = 32): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  const [r, gg, b] = rgb;
  gr.addColorStop(0, `rgba(${r},${gg},${b},1)`);
  gr.addColorStop(0.35, `rgba(${r},${gg},${b},0.85)`);
  gr.addColorStop(0.7, `rgba(${r},${gg},${b},0.18)`);
  gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, px, px);
  return c;
}

const FIRE_RAMP: [number, number, number][] = [
  [255, 250, 225], [255, 232, 150], [255, 200, 80], [255, 158, 40], [255, 112, 24], [220, 66, 16], [150, 36, 10], [70, 16, 6],
];

// ------------------------------------------------------------------ Mühür halkası katmanları

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Rün benzeri özgün işaret: 3x3 ızgarada rastgele çizgiler */
function glyph(g: CanvasRenderingContext2D, x: number, y: number, s: number, r: () => number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) pts.push([x + (i - 1) * s * 0.5, y + (j - 1) * s * 0.5]);
  g.beginPath();
  const n = 2 + Math.floor(r() * 3);
  let a = pts[Math.floor(r() * 9)];
  g.moveTo(a[0], a[1]);
  for (let k = 0; k < n; k++) {
    const b = pts[Math.floor(r() * 9)];
    if (r() < 0.3) g.moveTo(b[0], b[1]); else g.lineTo(b[0], b[1]);
    a = b;
  }
  g.stroke();
  if (r() < 0.35) { g.beginPath(); g.arc(a[0], a[1], s * 0.12, 0, TAU); g.stroke(); }
}

const SIGIL_PX = 640;
function sigilLayers(): HTMLCanvasElement[] {
  const make = (draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = c.height = SIGIL_PX;
    const g = c.getContext('2d')!;
    g.translate(SIGIL_PX / 2, SIGIL_PX / 2);
    g.strokeStyle = 'rgba(255,170,60,0.95)';
    g.fillStyle = 'rgba(255,170,60,0.95)';
    g.shadowColor = 'rgba(255,110,20,1)';
    g.shadowBlur = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    draw(g);
    return c;
  };
  const circle = (g: CanvasRenderingContext2D, r: number, w: number) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  const R = SIGIL_PX / 2 - 16;
  // Dış katman: çift çember, rün kuşağı, ölçek çizgileri
  const outer = make(g => {
    const r = seeded(7);
    circle(g, R, 4); circle(g, R - 10, 1.6); circle(g, R - 44, 2.4);
    g.lineWidth = 2;
    const n = 40;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      g.save(); g.rotate(a); glyph(g, 0, -(R - 27), 15, r); g.restore();
    }
    g.lineWidth = 1.4;
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * TAU, l = i % 5 === 0 ? 10 : 5;
      g.beginPath(); g.moveTo(Math.sin(a) * (R - 44), -Math.cos(a) * (R - 44)); g.lineTo(Math.sin(a) * (R - 44 - l), -Math.cos(a) * (R - 44 - l)); g.stroke();
    }
  });
  // Orta katman: iç içe iki kare (sekiz köşeli yıldız), köşelerde küçük halkalar
  const middle = make(g => {
    const r = R - 60;
    g.lineWidth = 2.6;
    for (const off of [0, Math.PI / 4]) {
      g.beginPath();
      for (let i = 0; i <= 4; i++) { const a = off + (i / 4) * TAU; const x = Math.sin(a) * r, y = -Math.cos(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    circle(g, r * 0.71, 2);
    g.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beginPath(); g.arc(Math.sin(a) * r, -Math.cos(a) * r, 9, 0, TAU); g.stroke(); }
  });
  // İç katman: küçük rün kuşağı, altıgen yıldız, merkez
  const inner = make(g => {
    const r = seeded(21);
    const ri = (R - 60) * 0.66;
    circle(g, ri, 2.2); circle(g, ri - 26, 1.6);
    g.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) { g.save(); g.rotate((i / 24) * TAU); glyph(g, 0, -(ri - 13), 10, r); g.restore(); }
    const h = ri - 34;
    g.lineWidth = 2.2;
    for (const off of [0, Math.PI / 3]) {
      g.beginPath();
      for (let i = 0; i <= 3; i++) { const a = off + (i / 3) * TAU; const x = Math.sin(a) * h, y = -Math.cos(a) * h; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    circle(g, h * 0.42, 2); circle(g, h * 0.18, 3);
  });
  return [outer, middle, inner];
}

// ------------------------------------------------------------------ Gezegen

const SPHERE_N = 900;
const RING_N = 1500;

// ------------------------------------------------------------------ Efekt stilleri & Gezegen türleri

export type EfektStil = 'repulsor' | 'ates' | 'buz' | 'kuantum' | 'plazma' | 'neon';
export const EFEKT_STILLERI: { id: EfektStil; ad: string; ikon: string; renk: string }[] = [
  { id: 'repulsor', ad: 'Repulsor', ikon: '⚡', renk: '80,235,255' },
  { id: 'ates', ad: 'Ateş', ikon: '🔥', renk: '255,175,70' },
  { id: 'buz', ad: 'Buz', ikon: '❄️', renk: '150,235,255' },
  { id: 'kuantum', ad: 'Kuantum', ikon: '🌌', renk: '195,90,255' },
  { id: 'plazma', ad: 'Plazma', ikon: '⚔️', renk: '70,255,180' },
  { id: 'neon', ad: 'Siber Neon', ikon: '🌈', renk: '255,95,210' },
];

export type GezegenTur = 'saturn' | 'dunya' | 'mars' | 'jupiter' | 'ay' | 'gunes' | 'karadelik' | 'ark';
export const GEZEGENLER: { tur: GezegenTur; ad: string }[] = [
  { tur: 'saturn', ad: 'Satürn' }, { tur: 'dunya', ad: 'Dünya' }, { tur: 'mars', ad: 'Mars' },
  { tur: 'jupiter', ad: 'Jüpiter' }, { tur: 'ay', ad: 'Ay' }, { tur: 'gunes', ad: 'Güneş' },
  { tur: 'karadelik', ad: 'Kara Delik' }, { tur: 'ark', ad: 'Ark Reaktörü' },
];

type RGB = [number, number, number];
/** Yüzey deseni için basit, tekrarlanabilir "gürültü" (küre üstündeki birim vektörden) */
const noise = (x: number, y: number, z: number) =>
  Math.sin(x * 3.1 + y * 1.7 + 0.5) * Math.sin(z * 2.3 + y * 4.1) + 0.5 * Math.sin(x * 5.7 - z * 3.3 + y * 2.1);
const near = (x: number, y: number, z: number, c: [number, number, number], r: number) => Math.hypot(x - c[0], y - c[1], z - c[2]) < r;

/** Her tür: yüzey renkleri, parıltı rengi, halka, ve her yüzey noktasının hangi renkte olacağı */
const LOOK: Record<GezegenTur, { colors: RGB[]; glow: RGB; ring: boolean; paint(x: number, y: number, z: number): number }> = {
  saturn: { colors: [[255, 196, 92], [255, 244, 220]], glow: [255, 196, 92], ring: true, paint: () => 0 },
  dunya: {
    // okyanus, kara, buz, bulut
    colors: [[40, 120, 255], [70, 205, 105], [235, 245, 255], [255, 255, 255]], glow: [110, 190, 255], ring: false,
    paint: (x, y, z) => (Math.abs(y) > 0.82 ? 2 : Math.sin(x * 7 + z * 5) * Math.sin(y * 6 - x * 3) > 0.55 ? 3 : noise(x, y, z) > 0.3 ? 1 : 0),
  },
  mars: {
    colors: [[235, 110, 55], [150, 60, 35], [250, 236, 226]], glow: [255, 120, 60], ring: false,
    paint: (x, y, z) => (Math.abs(y) > 0.86 ? 2 : noise(x * 1.3, y, z * 1.3) > 0.4 ? 1 : 0),
  },
  jupiter: {
    // krem, turuncu, kahve bantlar ve Büyük Kırmızı Leke
    colors: [[250, 232, 195], [232, 135, 60], [140, 72, 40], [235, 60, 45]], glow: [240, 170, 100], ring: false,
    paint: (x, y, z) => {
      if (near(x, y, z, [0.62, 0.32, 0.72], 0.24)) return 3;
      const b = Math.sin(y * 10 + 0.5 * Math.sin(x * 3 + z * 2));
      return b > 0.35 ? 0 : b < -0.45 ? 2 : 1;
    },
  },
  ay: {
    colors: [[170, 170, 182], [70, 70, 85]], glow: [200, 205, 225], ring: false,
    paint: (x, y, z) => ([[0.5, 0.4, 0.77], [-0.6, -0.2, 0.77], [0.1, -0.7, 0.7], [-0.3, 0.6, 0.74], [0.8, -0.3, 0.5], [0, 0.1, -1]] as [number, number, number][])
      .some((c, i) => near(x, y, z, c, 0.16 + (i % 3) * 0.07)) || noise(x * 2, y * 2, z * 2) > 0.85 ? 1 : 0,
  },
  gunes: { colors: [[255, 245, 200], [255, 210, 90], [255, 150, 40], [240, 90, 20]], glow: [255, 170, 60], ring: false, paint: () => 0 },
  karadelik: {
    colors: [[18, 8, 30], [255, 150, 50], [170, 80, 255]], glow: [255, 135, 45], ring: true,
    paint: (_x, y, z) => (Math.abs(z) < 0.32 ? 1 : Math.abs(y) > 0.78 ? 2 : 0),
  },
  ark: {
    colors: [[60, 225, 255], [220, 252, 255], [25, 110, 240]], glow: [70, 235, 255], ring: true,
    paint: (x, y, z) => (Math.abs(y) < 0.16 || Math.abs(x) < 0.16 ? 1 : noise(x * 4, y * 4, z * 4) > 0.25 ? 0 : 2),
  },
};

export class Planet {
  x: number; y: number; r: number;
  tx: number; ty: number; tr: number;
  born: number;
  /** 0 → 1 oluşma */
  form = 0;
  yaw = 0; pitch = 0.35; roll = -0.25;
  spin = 0.6;
  held = false;
  sphere = new Float32Array(SPHERE_N * 3);
  ring = new Float32Array(RING_N * 3); // yarıçap, açı, kalınlık
  scatter = new Float32Array((SPHERE_N + RING_N) * 2);
  /** Son çizimdeki ekran konumları (patlamada kullanılır) */
  screen = new Float32Array((SPHERE_N + RING_N) * 2);
  tur: GezegenTur = 'saturn';
  /** Her yüzey noktasının rengi (LOOK[tur].colors içindeki sıra) */
  tex = new Uint8Array(SPHERE_N);
  /** Adının ekranda göründüğü an (oluşunca ve dönüşünce) */
  labelAt = 0;

  constructor(x: number, y: number, r: number, now: number, tur: GezegenTur = 'saturn') {
    this.x = this.tx = x; this.y = this.ty = y; this.r = this.tr = r; this.born = now;
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < SPHERE_N; i++) {
      const yy = 1 - (i / (SPHERE_N - 1)) * 2, rad = Math.sqrt(1 - yy * yy), th = ga * i;
      this.sphere[i * 3] = Math.cos(th) * rad; this.sphere[i * 3 + 1] = yy; this.sphere[i * 3 + 2] = Math.sin(th) * rad;
    }
    for (let i = 0; i < RING_N; i++) {
      const band = Math.random();
      this.ring[i * 3] = band < 0.6 ? rnd(1.4, 1.85) : band < 0.66 ? rnd(1.88, 1.92) : rnd(1.98, 2.35);
      this.ring[i * 3 + 1] = Math.random() * TAU;
      this.ring[i * 3 + 2] = (Math.random() - 0.5) * 0.05;
    }
    for (let i = 0; i < SPHERE_N + RING_N; i++) {
      const a = Math.random() * TAU, d = rnd(2.5, 6);
      this.scatter[i * 2] = Math.cos(a) * d; this.scatter[i * 2 + 1] = Math.sin(a) * d;
    }
    this.setTur(tur, now, false);
  }

  /** Türü değiştir: elde tutulan gezegen parçacıklarına dağılıp yeni haliyle yeniden toplanır */
  setTur(tur: GezegenTur, now: number, morph = true) {
    this.tur = tur;
    const look = LOOK[tur];
    for (let i = 0; i < SPHERE_N; i++) this.tex[i] = look.paint(this.sphere[i * 3], this.sphere[i * 3 + 1], this.sphere[i * 3 + 2]);
    this.screen.fill(0, SPHERE_N * 2); // halkasız türde eski halka konumları patlamaya karışmasın
    this.labelAt = now;
    if (morph) this.form = Math.min(this.form, 0.35);
  }
}

// ------------------------------------------------------------------ Motor

export interface SigilState { x: number; y: number; r: number; roll: number; squash: number; k: number }
export interface HoldState { x: number; y: number; r: number; p: number; label: string; done: number }

export class Fx {
  private ctx: CanvasRenderingContext2D;
  W = 0; H = 0; dpr = 1;
  parts: Particle[] = [];
  bolts: Bolt[] = [];
  rings: Ring[] = [];
  planet: Planet | null = null;
  flash = 0;
  shake = 0;
  stil: EfektStil = 'repulsor';
  hedefAvi = false;
  skor = 0;
  kombo = 0;
  private sonVurus = 0;
  private hedefler: { x: number; y: number; vx: number; vy: number; r: number; puan: number; bonus: boolean; faz: number }[] = [];
  private popups: { x: number; y: number; text: string; color: string; life: number; max: number }[] = [];
  private repulsors: { x: number; y: number; r: number; k: number }[] = [];
  private blades: { a: P; b: P; color: string; k: number }[] = [];
  /** 🤟 Spider-Man ekrana yapışan geometrik örümcek ağları */
  private webs: { x: number; y: number; r: number; rot: number; life: number; max: number }[] = [];
  private webLines: { a: P; b: P; life: number; max: number }[] = [];
  /** 🫰 Thanos 6 Sonsuzluk Taşı parıltıları */
  private stones: { x: number; y: number; rgb: RGB; r: number }[] = [];
  /** 🔮 Scarlet Witch kıvrımlı kaos büyüsü kurdeleleri */
  private ribbons: { pts: P[]; k: number }[] = [];
  /** ❌ Wakanda / Kaptan Amerika Vibranyum Kalkanı */
  private shields: { x: number; y: number; r: number; k: number; cap: boolean }[] = [];
  /** 🛡️ Orta parmak: %100 opak fırçalanmış metalik Kaptan Amerika kalkanı */
  private capShields: { x: number; y: number; r: number; roll: number; k: number }[] = [];
  private capSprite: HTMLCanvasElement | null = null;
  /** 🛡️💨 Fırlatılmış, duvarlardan seken ve bumerang gibi ele dönen metalik kalkan */
  thrownCap: {
    x: number; y: number; vx: number; vy: number; r: number;
    ang: number; spin: number; bounces: number; maxBounces: number;
    returning: boolean; age: number; handId: string;
    trail: { x: number; y: number; r: number; ang: number }[];
  } | null = null;
  /** 🌀 Dr. Strange tek el rün halkaları */
  private extraSigils: SigilState[] = [];
  private fire: HTMLCanvasElement[];
  private pal: Record<Exclude<Pal, 'fire'>, HTMLCanvasElement>;
  private sigil: HTMLCanvasElement[];
  private soft: HTMLCanvasElement;
  private halos: { x: number; y: number; r: number; a: number; rgb?: RGB }[] = [];
  private trails = new Map<string, { pts: (P & { t: number })[] }>();
  readonly MAX = 7000;
  private sprCache = new Map<string, HTMLCanvasElement>();
  /** Renkli parlama sprite'ı (parıltılar), bir kez üretilir; core < 0: beyaz merkezsiz yüzey noktası */
  private sprite(c: RGB, core = 0.16): HTMLCanvasElement {
    const k = `${c.join(',')}:${core}`;
    let s = this.sprCache.get(k);
    if (!s) { s = core < 0 ? colorDot(c) : glowSprite(c, core); this.sprCache.set(k, s); }
    return s;
  }
  /** Gezegenin o noktasının sprite'ı (Güneş: yüzey zamanla kaynar) */
  private surface(pl: Planet, i: number, t: number): HTMLCanvasElement {
    const look = LOOK[pl.tur];
    if (pl.tur === 'gunes') {
      const n = noise(pl.sphere[i * 3] * 2, pl.sphere[i * 3 + 1] * 2 + t * 0.4, pl.sphere[i * 3 + 2] * 2);
      return this.sprite(look.colors[Math.max(0, Math.min(3, Math.floor((n + 1.5) / 3 * 4 + Math.sin(t * 3 + i) * 0.5)))], 0.22);
    }
    return this.sprite(look.colors[pl.tex[i]], -1);
  }

  private canvas: HTMLCanvasElement;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.fire = FIRE_RAMP.map(c => glowSprite(c, 0.12));
    this.pal = { gold: glowSprite([255, 196, 92], 0.14), cyan: glowSprite([110, 220, 255], 0.16), white: glowSprite([255, 244, 220], 0.3), ember: glowSprite([255, 120, 30], 0.08) };
    this.sigil = sigilLayers();
    this.soft = glowSprite([255, 140, 40], 0.02, 256);
  }

  resize(W: number, H: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.W = W; this.H = H;
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
  }

  private add(p: Particle) { if (this.parts.length < this.MAX) this.parts.push(p); }

  private stilRgb(now = performance.now()): RGB {
    switch (this.stil) {
      case 'repulsor': return [70, 232, 255];
      case 'buz': return [150, 238, 255];
      case 'kuantum': return [190, 85, 255];
      case 'plazma': return [65, 255, 175];
      case 'neon': {
        const h = ((now * 0.09) % 360) / 60;
        const x = Math.round((1 - Math.abs((h % 2) - 1)) * 255);
        if (h < 1) return [255, x, 90];
        if (h < 2) return [x, 255, 120];
        if (h < 3) return [70, 255, x];
        if (h < 4) return [70, x, 255];
        if (h < 5) return [x, 80, 255];
        return [255, 80, x];
      }
      default: return [255, 170, 65];
    }
  }

  // ---------------------------------------------------------------- yayıcılar

  /** Açık avuç efekti: seçili stile göre 6 farklı yüksek kaliteli görsel efekt (Repulsor, Ateş, Buz, Kuantum, Plazma, Siber Neon) */
  fireHand(pts: P[], size: number, k: number, dt: number, vel: P) {
    if (k <= 0) return;
    const s = size / 100;
    const cx = pts[9].x * 0.6 + pts[0].x * 0.4;
    const cy = pts[9].y * 0.6 + pts[0].y * 0.4;
    const sources = [4, 8, 12, 16, 20, 0, 5, 9, 13, 17, 2, 6, 10, 14, 18];

    if (this.stil === 'repulsor') {
      // Iron Man Ark Reaktörü / Repulsor: dönen HUD halkaları + merkeze çekilen şarj kıvılcımları + mavi arklar
      this.repulsors.push({ x: cx, y: cy, r: size * 0.72, k });
      this.halos.push({ x: cx, y: cy, r: size * 1.85, a: 0.58 * k, rgb: [60, 225, 255] });
      const rate = 1200 * k * dt;
      for (let n = 0; n < rate; n++) {
        const a = Math.random() * TAU;
        const dist = rnd(size * 0.55, size * 1.45);
        const px = cx + Math.cos(a) * dist, py = cy + Math.sin(a) * dist;
        const pull = rnd(140, 320) * s;
        this.add({
          x: px, y: py,
          vx: -Math.cos(a) * pull + vel.x * 0.25, vy: -Math.sin(a) * pull + vel.y * 0.25,
          life: 0, max: rnd(0.18, 0.42), size: rnd(6, 14) * s,
          pal: Math.random() < 0.35 ? 'white' : 'cyan', drag: 1.4, rise: 0, wobble: 0,
        });
      }
      if (Math.random() < 18 * k * dt) {
        const tip = pts[[4, 8, 12, 16, 20][Math.floor(Math.random() * 5)]];
        this.bolts.push({ pts: this.jag({ x: cx, y: cy }, tip, 4, size * 0.16), life: 0, max: rnd(0.05, 0.1), color: '90,240,255', width: rnd(1.3, 2.3) });
      }
      return;
    }

    if (this.stil === 'buz') {
      // Buz & Kristal: buz mavisi sis + süzülen kar/buz kristalleri
      const iceSpr = this.sprite([165, 240, 255], 0.24);
      const deepIce = this.sprite([75, 185, 255], 0.15);
      this.halos.push({ x: cx, y: cy, r: size * 1.8, a: 0.48 * k, rgb: [130, 228, 255] });
      const rate = 1500 * k * dt;
      for (let n = 0; n < rate; n++) {
        const a = pts[sources[Math.floor(Math.random() * sources.length)]];
        const ang = Math.random() * TAU;
        const sp = rnd(25, 110) * s;
        this.add({
          x: a.x + rnd(-10, 10) * s, y: a.y + rnd(-10, 10) * s,
          vx: Math.cos(ang) * sp + vel.x * 0.2, vy: Math.sin(ang) * sp - 20 * s + vel.y * 0.2,
          life: 0, max: rnd(0.45, 1.05), size: rnd(8, 20) * s,
          pal: 'cyan', spr: Math.random() < 0.65 ? iceSpr : deepIce, drag: 1.4, rise: 55 * s, wobble: rnd(1.5, 4),
        });
      }
      if (Math.random() < 12 * k * dt) {
        const t1 = pts[[4, 8, 12, 16, 20][Math.floor(Math.random() * 5)]];
        const t2 = pts[[4, 8, 12, 16, 20][Math.floor(Math.random() * 5)]];
        if (t1 !== t2) this.bolts.push({ pts: this.jag(t1, t2, 3, 14 * s), life: 0, max: 0.09, color: '205,248,255', width: 1.5 });
      }
      return;
    }

    if (this.stil === 'kuantum') {
      // Kuantum Kara Delik: mor-eflatun spiral girdap ve olay ufku
      const purp = this.sprite([185, 70, 255], 0.18);
      const pink = this.sprite([255, 80, 215], 0.16);
      this.repulsors.push({ x: cx, y: cy, r: size * 0.62, k });
      this.halos.push({ x: cx, y: cy, r: size * 2.0, a: 0.55 * k, rgb: [165, 65, 255] });
      const rate = 1600 * k * dt;
      for (let n = 0; n < rate; n++) {
        const a = Math.random() * TAU;
        const dist = rnd(size * 0.4, size * 1.7);
        const px = cx + Math.cos(a) * dist, py = cy + Math.sin(a) * dist;
        const tang = a + Math.PI * 0.68;
        const sp = rnd(140, 320) * s;
        this.add({
          x: px, y: py,
          vx: Math.cos(tang) * sp + vel.x * 0.2, vy: Math.sin(tang) * sp + vel.y * 0.2,
          life: 0, max: rnd(0.28, 0.65), size: rnd(6, 15) * s,
          pal: 'cyan', spr: Math.random() < 0.6 ? purp : pink, drag: 1.2, rise: 0, wobble: 0,
        });
      }
      if (Math.random() < 16 * k * dt) {
        const a = Math.random() * TAU;
        const p1 = { x: cx + Math.cos(a) * size * 0.9, y: cy + Math.sin(a) * size * 0.9 };
        this.bolts.push({ pts: this.jag({ x: cx, y: cy }, p1, 4, 24 * s), life: 0, max: 0.08, color: '210,120,255', width: 1.8 });
      }
      return;
    }

    if (this.stil === 'plazma') {
      // Işın Kılıcı / Plazma Bıçağı: bilekten orta parmak eksenine uzanan parlak enerji bıçağı!
      const dx = pts[12].x - pts[0].x, dy = pts[12].y - pts[0].y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len, ny = dy / len;
      const a = { x: cx + nx * size * 0.15, y: cy + ny * size * 0.15 };
      const b = { x: a.x + nx * size * 3.1, y: a.y + ny * size * 3.1 };
      this.blades.push({ a, b, color: '60,255,180', k });
      this.halos.push({ x: cx, y: cy, r: size * 1.4, a: 0.45 * k, rgb: [55, 255, 175] });
      const plSpr = this.sprite([75, 255, 185], 0.22);
      const rate = 900 * k * dt;
      for (let n = 0; n < rate; n++) {
        const t = Math.random();
        const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
        this.add({
          x: px + rnd(-6, 6), y: py + rnd(-6, 6),
          vx: rnd(-70, 70) * s + vel.x * 0.3, vy: rnd(-70, 70) * s + vel.y * 0.3,
          life: 0, max: rnd(0.15, 0.38), size: rnd(6, 13) * s,
          pal: 'cyan', spr: Math.random() < 0.25 ? this.pal.white : plSpr, drag: 2.2, rise: -40 * s, wobble: 0,
        });
      }
      return;
    }

    if (this.stil === 'neon') {
      // Siber Neon Gökkuşağı: spektrum parçacıkları + siber kıvılcımlar
      const rgb = this.stilRgb();
      const nSpr = this.sprite(rgb, 0.2);
      this.halos.push({ x: cx, y: cy, r: size * 1.9, a: 0.52 * k, rgb });
      const rate = 1900 * k * dt;
      for (let n = 0; n < rate; n++) {
        const a = pts[sources[Math.floor(Math.random() * sources.length)]];
        const tip = Math.random() < 0.4;
        this.add({
          x: a.x + rnd(-8, 8) * s, y: a.y + rnd(-8, 8) * s,
          vx: rnd(-80, 80) * s + vel.x * 0.3, vy: rnd(-240, -60) * s + vel.y * 0.3,
          life: 0, max: rnd(0.32, 0.78), size: rnd(10, 22) * s * (tip ? 1.15 : 0.85),
          pal: 'cyan', spr: nSpr, drag: 1.1, rise: -180 * s, wobble: rnd(2, 5),
        });
      }
      if (Math.random() < 15 * k * dt) {
        const ends = [4, 8, 12, 16, 20];
        const p1 = pts[ends[Math.floor(Math.random() * ends.length)]];
        const p2 = pts[ends[Math.floor(Math.random() * ends.length)]];
        if (p1 !== p2) this.bolts.push({ pts: this.jag(p1, p2, 4, 20 * s), life: 0, max: 0.09, color: rgb.join(','), width: 1.8 });
      }
      return;
    }

    // Varsayılan Ateş eli (geliştirilmiş yoğun alev + kıvılcım arkları)
    this.halos.push({ x: cx, y: cy, r: size * 1.95, a: 0.55 * k, rgb: [255, 140, 40] });
    const rate = 2400 * k * dt;
    for (let n = 0; n < rate; n++) {
      const i = sources[Math.floor(Math.random() * sources.length)];
      const a = pts[i];
      const tip = i % 4 === 0 && i > 0;
      this.add({
        x: a.x + rnd(-8, 8) * s, y: a.y + rnd(-8, 8) * s,
        vx: rnd(-40, 40) * s + vel.x * 0.25, vy: rnd(-270, -90) * s * (tip ? 1.25 : 0.8) + vel.y * 0.25,
        life: 0, max: rnd(0.3, 0.78) * (tip ? 1.15 : 0.8), size: rnd(14, 28) * s * (0.6 + k * 0.4),
        pal: 'fire', drag: 0.9, rise: -320 * s, wobble: rnd(2, 6),
      });
    }
    if (Math.random() < 15 * k * dt) {
      const ends = [4, 8, 12, 16, 20, 0];
      const a = pts[ends[Math.floor(Math.random() * ends.length)]];
      const b = pts[ends[Math.floor(Math.random() * ends.length)]];
      if (a !== b) this.bolts.push({ pts: this.jag(a, b, 4, Math.hypot(a.x - b.x, a.y - b.y) * 0.18), life: 0, max: rnd(0.06, 0.13), color: '255,214,140', width: rnd(1, 2) });
    }
    if (Math.random() < 11 * k * dt) {
      const a = pts[[8, 12, 16][Math.floor(Math.random() * 3)]];
      const end = { x: a.x + rnd(-40, 40) * s, y: a.y - rnd(60, 140) * s };
      this.bolts.push({ pts: this.jag(a, end, 4, 22 * s), life: 0, max: rnd(0.05, 0.1), color: '255,226,170', width: 1.2 });
    }
  }

  /** 🤟 Spider-Man: bilekten ekrana yapışan gerçek geometrik örümcek ağı fırlatır! */
  shootWeb(pts: P[], size: number): P {
    const start = { x: (pts[0].x + pts[9].x) * 0.5, y: (pts[0].y + pts[9].y) * 0.5 };
    const dx = pts[8].x - pts[0].x, dy = pts[8].y - pts[0].y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const reach = Math.max(size * 2.8, Math.min(this.W, this.H) * 0.42);
    const tx = clamp(start.x + nx * reach, 70, Math.max(80, this.W - 70));
    const ty = clamp(start.y + ny * reach, 80, Math.max(90, this.H - 80));
    this.webLines.push({ a: start, b: { x: tx, y: ty }, life: 0, max: 0.65 });
    this.webs.push({ x: tx, y: ty, r: clamp(size * 0.95, 58, 130), rot: Math.random() * TAU, life: 0, max: 4.2 });
    if (this.webs.length > 7) this.webs.shift();
    const webSpr = this.sprite([235, 248, 255], 0.35);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * TAU, sp = rnd(60, 260);
      this.add({ x: tx, y: ty, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.22, 0.55), size: rnd(4, 10), pal: 'white', spr: webSpr, drag: 3.2, rise: 0, wobble: 0 });
    }
    this.popups.push({ x: tx, y: ty - 18, text: '🕸️ THWIP!', color: '#f1f5f9', life: 0, max: 0.7 });
    return { x: tx, y: ty };
  }

  /** 🫰 Thanos Sonsuzluk Eldiveni: şıklatma hazırlığında 6 Sonsuzluk Taşı eklemlerde parlar! */
  infinityGauntlet(pts: P[], size: number, k: number, dt: number) {
    const stoneDefs: [number, RGB][] = [
      [5, [190, 65, 255]],   // Güç (Mor)
      [9, [55, 165, 255]],   // Uzay (Mavi)
      [13, [255, 45, 55]],   // Gerçeklik (Kırmızı)
      [17, [255, 145, 35]],  // Ruh (Turuncu)
      [2, [55, 235, 110]],   // Zaman (Yeşil)
      [0, [255, 225, 55]],   // Zihin (Sarı)
    ];
    const r = Math.max(9, size * 0.14) * k;
    for (const [idx, rgb] of stoneDefs) {
      const p = pts[idx];
      this.stones.push({ x: p.x, y: p.y, rgb, r });
      if (Math.random() < 12 * k * dt) {
        const spr = this.sprite(rgb, 0.22);
        const a = Math.random() * TAU, sp = rnd(25, 95);
        this.add({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, life: 0, max: rnd(0.25, 0.6), size: rnd(5, 12), pal: 'gold', spr, drag: 1.8, rise: -30, wobble: 2 });
      }
    }
    // Altın eldiven enerjisi
    const cx = pts[9].x * 0.55 + pts[0].x * 0.45, cy = pts[9].y * 0.55 + pts[0].y * 0.45;
    this.halos.push({ x: cx, y: cy, r: size * 1.45, a: 0.48 * k, rgb: [255, 200, 65] });
  }

  /** 🫰💥 THE THANOS SNAP: 6 renkli Sonsuzluk Taşı şok dalgası + tüm ekranı toza çeviren "BLIP!" efekti */
  thanosSnap(x: number, y: number, size: number) {
    const colors: [RGB, string][] = [
      [[190, 65, 255], '190,65,255'],
      [[55, 165, 255], '55,165,255'],
      [[255, 45, 55], '255,45,55'],
      [[255, 145, 35], '255,145,35'],
      [[55, 235, 110], '55,235,110'],
      [[255, 225, 55], '255,225,55'],
    ];
    colors.forEach(([rgb, col], idx) => {
      this.rings.push({ x, y, r0: size * 0.2, r1: Math.max(this.W, this.H) * (0.55 + idx * 0.11), life: 0, max: 0.65 + idx * 0.11, color: col, width: 7.5 - idx * 0.6 });
      const spr = this.sprite(rgb, 0.22);
      for (let n = 0; n < 55; n++) {
        const a = Math.random() * TAU, sp = rnd(180, 1250);
        this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.65, 1.8), size: rnd(6, 15), pal: 'gold', spr, drag: 1.5, rise: -25, wobble: 3 });
      }
    });
    // Ekrandaki her yerden yükselen "Blip" kül/toz parçacıkları
    const dustSpr = this.sprite([235, 210, 165], 0.12);
    for (let n = 0; n < 180; n++) {
      this.add({
        x: rnd(0, this.W), y: rnd(0, this.H),
        vx: rnd(45, 180), vy: rnd(-140, -30),
        life: 0, max: rnd(0.8, 2.0), size: rnd(3, 8), pal: 'gold', spr: dustSpr, drag: 0.6, rise: -40, wobble: 2.5,
      });
    }
    this.popups.push({ x, y: Math.max(95, y - 35), text: '🫰 INFINITY SNAP!', color: '#ffd54f', life: 0, max: 1.35 });
    this.flash = 1.15;
    this.shake = 1.25;
  }

  /** ❌ Wakanda Forever / Kaptan Amerika Vibranyum Kalkanı (iki el göğüste çapraz X yapınca) */
  vibraniumShield(cx: number, cy: number, r: number, k: number, dt: number) {
    this.shields.push({ x: cx, y: cy, r, k, cap: true });
    this.halos.push({ x: cx, y: cy, r: r * 1.45, a: 0.52 * k, rgb: [165, 85, 255] });
    const spr = this.sprite([185, 95, 255], 0.2);
    const rate = 240 * k * dt;
    for (let n = 0; n < rate; n++) {
      const a = Math.random() * TAU;
      this.add({
        x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r,
        vx: Math.cos(a) * rnd(30, 120), vy: Math.sin(a) * rnd(30, 120),
        life: 0, max: rnd(0.22, 0.55), size: rnd(5, 11), pal: 'cyan', spr, drag: 2.2, rise: 0, wobble: 0,
      });
    }
  }

  /** 🛡️ Orta parmak: %100 opak, saydam olmayan fırçalanmış metalik Kaptan Amerika Vibranyum Kalkanı */
  captainAmericaShield(pts: P[], size: number, roll: number, k: number): P {
    const cx = pts[9].x * 0.52 + pts[12].x * 0.28 + pts[0].x * 0.20;
    const cy = pts[9].y * 0.52 + pts[12].y * 0.28 + pts[0].y * 0.20;
    const r = Math.max(105, size * 1.52);
    this.capShields.push({ x: cx, y: cy, r, roll, k });
    return { x: cx, y: cy };
  }

  /** 🛡️💨 Kalkanı el hızıyla fırlat: duvarlardan 4 kez seker, sonra bumerang gibi ele geri döner! */
  throwCaptainShield(x: number, y: number, vx: number, vy: number, r: number, handId: string) {
    const sp = Math.hypot(vx, vy) || 1;
    const targetSp = Math.max(1350, Math.min(2250, sp * 1.55));
    this.thrownCap = {
      x, y,
      vx: (vx / sp) * targetSp,
      vy: (vy / sp) * targetSp,
      r,
      ang: 0,
      spin: (vx >= 0 ? 1 : -1) * 18.5,
      bounces: 0,
      maxBounces: 4,
      returning: false,
      age: 0,
      handId,
      trail: [],
    };
    this.rings.push({ x, y, r0: r * 0.4, r1: r * 1.75, life: 0, max: 0.28, color: '215,230,255', width: 5.5 });
    this.popups.push({ x, y: Math.max(90, y - r * 0.8), text: '🛡️ KALKAN FIRLATILDI!', color: '#f8fafc', life: 0, max: 0.85 });
  }

  /** Fırlatılmış kalkanı 1 kare ilerlet: duvar sekmeleri + 3B perspektif + bumerang dönüşü */
  stepThrownCap(dt: number, handPos: P | null, onBounce: () => void, onCatch: () => void): (P & { r: number }) | null {
    const tc = this.thrownCap;
    if (!tc) return null;
    tc.age += dt;
    tc.ang += tc.spin * dt;

    // 3B derinlik hissi: uzağa uçarken hafif küçülür, dönerken tekrar büyür
    const depthScale = tc.returning
      ? 0.72 + Math.min(0.28, (tc.age - 0.6) * 0.22)
      : Math.max(0.68, 1 - tc.age * 0.24);
    const drawR = tc.r * depthScale;

    tc.trail.push({ x: tc.x, y: tc.y, r: drawR, ang: tc.ang });
    if (tc.trail.length > 7) tc.trail.shift();

    if (!tc.returning) {
      tc.x += tc.vx * dt;
      tc.y += tc.vy * dt;

      const pad = Math.max(46, drawR * 0.65);
      let bounced = false;
      let bx = tc.x;
      let by = tc.y;
      if (tc.x < pad) { tc.x = pad; tc.vx = Math.abs(tc.vx); bounced = true; bx = 6; }
      else if (tc.x > this.W - pad) { tc.x = this.W - pad; tc.vx = -Math.abs(tc.vx); bounced = true; bx = this.W - 6; }
      if (tc.y < pad) { tc.y = pad; tc.vy = Math.abs(tc.vy); bounced = true; by = 6; }
      else if (tc.y > this.H - pad) { tc.y = this.H - pad; tc.vy = -Math.abs(tc.vy); bounced = true; by = this.H - 6; }

      if (bounced) {
        tc.bounces++;
        tc.spin = -tc.spin * 1.04;
        onBounce();
        this.shake = Math.max(this.shake, 0.55);
        this.rings.push({ x: bx, y: by, r0: 18, r1: tc.r * 2.1, life: 0, max: 0.34, color: '220,235,255', width: 7 });
        this.rings.push({ x: bx, y: by, r0: 10, r1: tc.r * 1.4, life: 0, max: 0.26, color: '235,55,70', width: 4.5 });
        const sparkSpr = this.sprite([240, 245, 255], 0.28);
        for (let n = 0; n < 28; n++) {
          const a = Math.random() * TAU;
          const sp = rnd(220, 880);
          this.add({ x: bx, y: by, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.22, 0.52), size: rnd(4, 10), pal: 'white', spr: sparkSpr, drag: 2.4, rise: 140, wobble: 0 });
        }
        if (tc.bounces >= tc.maxBounces) tc.returning = true;
      }
      if (tc.age > 1.35) tc.returning = true;
    } else {
      // Bumerang dönüşü: doğrudan elin merkezine (veya el yoksa ekran ortasına) kavisle döner!
      const tx = handPos ? handPos.x : this.W * 0.5;
      const ty = handPos ? handPos.y : this.H * 0.52;
      const dx = tx - tc.x;
      const dy = ty - tc.y;
      const distToHand = Math.hypot(dx, dy) || 1;
      const desiredSp = 1950;
      const steer = Math.min(1, dt * 8.5);
      tc.vx = tc.vx * (1 - steer) + (dx / distToHand) * desiredSp * steer;
      tc.vy = tc.vy * (1 - steer) + (dy / distToHand) * desiredSp * steer;
      tc.x += tc.vx * dt;
      tc.y += tc.vy * dt;

      if (distToHand < Math.max(68, tc.r * 0.62) || tc.age > 3.2) {
        onCatch();
        this.shake = Math.max(this.shake, 0.42);
        this.rings.push({ x: tx, y: ty, r0: tc.r * 0.35, r1: tc.r * 2.25, life: 0, max: 0.36, color: '205,232,255', width: 7.5 });
        this.popups.push({ x: tx, y: Math.max(90, ty - tc.r * 0.85), text: '🛡️ KALKAN YAKALANDI!', color: '#93c5fd', life: 0, max: 0.85 });
        this.thrownCap = null;
        return { x: tx, y: ty, r: tc.r * 1.4 };
      }
    }
    return { x: tc.x, y: tc.y, r: drawR * 1.15 };
  }

  /** ❌→✋ Wakanda Kinetik Patlama Dalgası (çapraz kollar açılınca biriken mor enerji patlar!) */
  kineticBlast(cx: number, cy: number, r: number) {
    const spr = this.sprite([190, 80, 255], 0.22);
    this.rings.push({ x: cx, y: cy, r0: r * 0.4, r1: r * 5.8, life: 0, max: 0.72, color: '185,80,255', width: 12 });
    this.rings.push({ x: cx, y: cy, r0: r * 0.25, r1: r * 3.8, life: 0, max: 0.52, color: '240,210,255', width: 5 });
    for (let n = 0; n < 240; n++) {
      const a = Math.random() * TAU, sp = rnd(280, 1100);
      this.add({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.45, 1.15), size: rnd(6, 15), pal: 'cyan', spr, drag: 2.1, rise: 0, wobble: 1.5 });
    }
    this.popups.push({ x: cx, y: Math.max(95, cy - 30), text: '🐆 WAKANDA KİNETİK DARBE!', color: '#d8b4fe', life: 0, max: 1.1 });
    this.flash = 0.9;
    this.shake = 1.0;
  }

  /** 🤙 Thor Yıldırım Çağrısı: gökyüzünden eline inen dev Asgard yıldırımları + elektrik fırtınası! */
  thorLightning(pts: P[], size: number, vel: P, k: number, dt: number): P[] {
    if (k <= 0) return [];
    const s = size / 100;
    const cx = pts[9].x * 0.6 + pts[0].x * 0.4;
    const cy = pts[9].y * 0.6 + pts[0].y * 0.4;
    const boltSpr = this.sprite([135, 225, 255], 0.25);
    this.halos.push({ x: cx, y: cy, r: size * 2.15, a: 0.68 * k, rgb: [120, 210, 255] });
    const hits: P[] = [{ x: cx, y: cy }];
    // Gökyüzünden direkt elin merkezine inen dev Asgard yıldırımları
    if (Math.random() < 11 * k * dt) {
      const skyX = cx + rnd(-size * 1.4, size * 1.4);
      this.bolts.push({
        pts: this.jag({ x: skyX, y: -20 }, { x: cx, y: cy }, 6, Math.max(45, size * 0.55)),
        life: 0, max: rnd(0.09, 0.19), color: '165,232,255', width: rnd(3.0, 5.0),
      });
      this.rings.push({ x: cx, y: cy, r0: size * 0.18, r1: size * 1.55, life: 0, max: 0.3, color: '170,235,255', width: 4.5 });
      hits.push({ x: (skyX + cx) * 0.5, y: cy * 0.5 });
    }
    if (Math.random() < 24 * k * dt) {
      const tip = pts[Math.random() < 0.5 ? 4 : 20];
      const ang = Math.random() * TAU;
      const len = rnd(size * 0.7, size * 1.8);
      this.bolts.push({ pts: this.jag(tip, { x: tip.x + Math.cos(ang) * len, y: tip.y + Math.sin(ang) * len }, 4, 26 * s), life: 0, max: 0.08, color: '190,242,255', width: 2.0 });
    }
    const rate = 1100 * k * dt;
    for (let n = 0; n < rate; n++) {
      const a = Math.random() * TAU, sp = rnd(90, 340) * s;
      this.add({
        x: cx + rnd(-size * 0.45, size * 0.45), y: cy + rnd(-size * 0.45, size * 0.45),
        vx: Math.cos(a) * sp + vel.x * 0.25, vy: Math.sin(a) * sp + vel.y * 0.25,
        life: 0, max: rnd(0.16, 0.4), size: rnd(5, 13) * s,
        pal: 'cyan', spr: Math.random() < 0.35 ? this.pal.white : boltSpr, drag: 2.0, rise: -40 * s, wobble: 3,
      });
    }
    return hits;
  }

  /** 🔫 Iron Man Repulsor Lazeri: işaret parmağından ekranın sonuna uzanan yüksek enerjili Stark lazer ışını! */
  ironManLaser(pts: P[], size: number, k: number, dt: number): P[] {
    if (k <= 0) return [];
    const tip = pts[8];
    const base = pts[5];
    const dx = tip.x - base.x, dy = tip.y - base.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const maxLen = Math.max(this.W, this.H) * 1.1;
    const end = { x: tip.x + nx * maxLen, y: tip.y + ny * maxLen };
    this.blades.push({ a: tip, b: end, color: '50,225,255', k });
    // İnce kırmızı Stark dış lazer halesi
    this.bolts.push({ pts: this.jag(tip, { x: tip.x + nx * size * 3.5, y: tip.y + ny * size * 3.5 }, 4, 14), life: 0, max: 0.05, color: '255,75,90', width: 2.2 });
    this.halos.push({ x: tip.x, y: tip.y, r: size * 0.85, a: 0.72 * k, rgb: [80, 235, 255] });
    const spr = this.sprite([95, 240, 255], 0.24);
    const rate = 650 * k * dt;
    for (let n = 0; n < rate; n++) {
      const dist = rnd(0, size * 4.5);
      const px = tip.x + nx * dist, py = tip.y + ny * dist;
      this.add({
        x: px + rnd(-6, 6), y: py + rnd(-6, 6),
        vx: nx * rnd(180, 520) + rnd(-60, 60), vy: ny * rnd(180, 520) + rnd(-60, 60),
        life: 0, max: rnd(0.12, 0.3), size: rnd(5, 11), pal: 'cyan', spr: Math.random() < 0.3 ? this.pal.white : spr, drag: 2.2, rise: 0, wobble: 0,
      });
    }
    const hits: P[] = [];
    for (let d = 90; d < Math.min(maxLen, 1100); d += 110) {
      hits.push({ x: tip.x + nx * d, y: tip.y + ny * d });
    }
    return hits;
  }

  /** 🔮 Scarlet Witch Kızıl Kaos Büyüsü (4 parmak yukarı, başparmak avuçta): kızıl kaos kurdeleleri + mistik hex! */
  scarletWitch(pts: P[], size: number, vel: P, k: number, dt: number): P[] {
    if (k <= 0) return [];
    const s = size / 100;
    const cx = pts[9].x * 0.6 + pts[0].x * 0.4;
    const cy = pts[9].y * 0.6 + pts[0].y * 0.4;
    const redSpr = this.sprite([255, 28, 72], 0.18);
    const darkRed = this.sprite([195, 12, 55], 0.12);
    const t = performance.now() * 0.006;
    this.halos.push({ x: cx, y: cy, r: size * 2.05, a: 0.65 * k, rgb: [245, 22, 65] });
    const tips = [8, 12, 16, 20];
    const hits: P[] = [{ x: cx, y: cy }];
    for (let idx = 0; idx < tips.length; idx++) {
      const tp = pts[tips[idx]];
      const rPts: P[] = [];
      const dx = tp.x - cx, dy = tp.y - cy;
      const baseAng = Math.atan2(dy, dx);
      for (let step = 0; step <= 8; step++) {
        const u = step / 8;
        const wave = Math.sin(t * 2.5 + idx * 1.4 + u * 5.4) * size * 0.24 * u;
        const dist = u * size * 1.75;
        rPts.push({
          x: tp.x + Math.cos(baseAng) * dist - Math.sin(baseAng) * wave,
          y: tp.y + Math.sin(baseAng) * dist + Math.cos(baseAng) * wave,
        });
      }
      this.ribbons.push({ pts: rPts, k });
      hits.push(rPts[rPts.length - 1]);
    }
    const rate = 1200 * k * dt;
    for (let n = 0; n < rate; n++) {
      const tp = pts[tips[Math.floor(Math.random() * tips.length)]];
      const ang = Math.random() * TAU, sp = rnd(40, 190) * s;
      this.add({
        x: tp.x + rnd(-10, 10) * s, y: tp.y + rnd(-10, 10) * s,
        vx: Math.cos(ang) * sp + vel.x * 0.22, vy: Math.sin(ang) * sp - 45 * s + vel.y * 0.22,
        life: 0, max: rnd(0.32, 0.78), size: rnd(9, 20) * s,
        pal: 'ember', spr: Math.random() < 0.65 ? redSpr : darkRed, drag: 1.3, rise: -90 * s, wobble: rnd(3, 6),
      });
    }
    return hits;
  }

  /** 🎯 Hedef Avı mini-oyunu: parlayan holografik hedefleri elinle / patlatmayla vur! */
  hedefGuncelle(dt: number, now: number, vuruslar: (P & { r: number })[]): boolean {
    if (!this.hedefAvi || !this.W || !this.H) {
      if (this.hedefler.length) this.hedefler.length = 0;
      return false;
    }
    while (this.hedefler.length < 4) {
      const bonus = Math.random() < 0.22;
      const kenar = Math.max(90, Math.min(this.W, this.H) * 0.14);
      this.hedefler.push({
        x: rnd(kenar, this.W - kenar),
        y: rnd(kenar + 40, this.H - kenar - 40),
        vx: rnd(-95, 95) * (bonus ? 1.4 : 1),
        vy: rnd(-70, 70) * (bonus ? 1.4 : 1),
        r: bonus ? 32 : 42,
        puan: bonus ? 250 : 100,
        bonus,
        faz: Math.random() * TAU,
      });
    }
    if (now - this.sonVurus > 3200) this.kombo = 0;
    let vuruldu = false;
    for (let i = this.hedefler.length - 1; i >= 0; i--) {
      const t = this.hedefler[i];
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.x < t.r + 30 || t.x > this.W - t.r - 30) t.vx *= -1;
      if (t.y < t.r + 75 || t.y > this.H - t.r - 95) t.vy *= -1;
      t.x = clamp(t.x, t.r + 30, this.W - t.r - 30);
      t.y = clamp(t.y, t.r + 75, this.H - t.r - 95);

      const hit = vuruslar.some(v => Math.hypot(v.x - t.x, v.y - t.y) < t.r + v.r);
      if (hit) {
        vuruldu = true;
        this.kombo = now - this.sonVurus < 3000 ? this.kombo + 1 : 1;
        this.sonVurus = now;
        const kazanilan = t.puan * Math.min(5, this.kombo);
        this.skor += kazanilan;
        const renk = t.bonus ? '255,210,70' : '70,240,255';
        const spr = this.sprite(t.bonus ? [255, 205, 65] : [70, 238, 255], 0.22);
        this.rings.push({ x: t.x, y: t.y, r0: t.r * 0.4, r1: t.r * 3.4, life: 0, max: 0.48, color: renk, width: 6 });
        for (let n = 0; n < 70; n++) {
          const a = Math.random() * TAU, sp = rnd(140, 520);
          this.add({ x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.3, 0.75), size: rnd(6, 13), pal: 'cyan', spr, drag: 2.2, rise: 0, wobble: 0 });
        }
        this.popups.push({
          x: t.x, y: t.y - 10,
          text: this.kombo >= 2 ? `+${kazanilan}  x${this.kombo}!` : `+${kazanilan}`,
          color: t.bonus ? '#ffd54f' : '#5ef2ff',
          life: 0, max: 0.95,
        });
        this.hedefler.splice(i, 1);
      }
    }
    return vuruldu;
  }

  /** Ateş sönünce kor ve duman kıvılcımları */
  douse(pts: P[], size: number) {
    const s = size / 100;
    const spr = this.stil === 'ates' ? undefined : this.sprite(this.stilRgb(), 0.14);
    for (let n = 0; n < 160; n++) {
      const a = pts[Math.floor(Math.random() * 21)];
      this.add({ x: a.x, y: a.y, vx: rnd(-90, 90) * s, vy: rnd(-200, -40) * s, life: 0, max: rnd(0.4, 1.1), size: rnd(4, 9) * s, pal: 'ember', spr, drag: 1.5, rise: -60 * s, wobble: rnd(3, 8) });
    }
  }

  /** Mühür halkasının çevresinden kıvılcımlar */
  sigilSparks(st: SigilState, dt: number) {
    const rate = 260 * st.k * dt;
    for (let n = 0; n < rate; n++) {
      const a = Math.random() * TAU;
      const rr = st.r * rnd(0.92, 1.02);
      const lx = Math.cos(a) * rr * st.squash, ly = Math.sin(a) * rr;
      const c = Math.cos(st.roll), sn = Math.sin(st.roll);
      const x = st.x + lx * c - ly * sn, y = st.y + lx * sn + ly * c;
      const tx = -Math.sin(a), ty = Math.cos(a);
      const sp = rnd(40, 140) * (st.r / 150);
      this.add({ x, y, vx: (tx * c - ty * sn) * sp, vy: (tx * sn + ty * c) * sp, life: 0, max: rnd(0.25, 0.6), size: rnd(5, 11) * (st.r / 150), pal: Math.random() < 0.3 ? 'white' : 'ember', drag: 2.2, rise: 30, wobble: 0 });
    }
  }

  /** İşaret parmağı ucu ışık izi */
  trail(id: string, p: P | null, now: number) {
    let t = this.trails.get(id);
    if (!t) { t = { pts: [] }; this.trails.set(id, t); }
    if (p) t.pts.push({ ...p, t: now });
    while (t.pts.length && now - t.pts[0].t > 450) t.pts.shift();
  }

  /** İki nokta arasında şimşek (her kare yeniden) */
  lightning(a: P, b: P, k: number) {
    const L = Math.hypot(a.x - b.x, a.y - b.y);
    const col = this.stil === 'kuantum' ? '205,120,255' : this.stil === 'plazma' ? '80,255,190' : this.stil === 'neon' ? this.stilRgb().join(',') : '170,225,255';
    const main = this.jag(a, b, 7, L * 0.12);
    this.bolts.push({ pts: main, life: 0, max: 0.05, color: col, width: 2.6 * k });
    if (Math.random() < 0.9) this.bolts.push({ pts: this.jag(a, b, 6, L * 0.16), life: 0, max: 0.04, color: col, width: 1.3 });
    for (let i = 0; i < 2; i++) {
      if (Math.random() > 0.55) continue;
      const s = main[Math.floor(rnd(0.2, 0.8) * main.length)];
      const ang = Math.atan2(b.y - a.y, b.x - a.x) + rnd(-1.2, 1.2);
      const len = L * rnd(0.08, 0.22);
      this.bolts.push({ pts: this.jag(s, { x: s.x + Math.cos(ang) * len, y: s.y + Math.sin(ang) * len }, 4, len * 0.25), life: 0, max: 0.05, color: col, width: 1 });
    }
    for (const e of [a, b]) for (let n = 0; n < 3; n++) this.add({ x: e.x, y: e.y, vx: rnd(-160, 160), vy: rnd(-160, 160), life: 0, max: rnd(0.15, 0.35), size: rnd(5, 10), pal: 'cyan', drag: 3, rise: 0, wobble: 0 });
  }

  /** Gezegen patlar: her nokta bir parçacığa dönüşür */
  explode(now: number) {
    const pl = this.planet;
    if (!pl) return;
    const n = SPHERE_N + RING_N;
    const sc = pl.r / 100;
    for (let i = 0; i < n; i++) {
      const x = pl.screen[i * 2], y = pl.screen[i * 2 + 1];
      if (!x && !y) continue;
      const dx = x - pl.x, dy = y - pl.y, dl = Math.hypot(dx, dy) || 1;
      const sp = rnd(250, 950) * sc * (i < SPHERE_N ? 1 : 0.7);
      const own = i < SPHERE_N && pl.tur !== 'saturn' && Math.random() > 0.12 ? this.surface(pl, i, now / 1000) : undefined;
      this.add({ x, y, vx: (dx / dl) * sp + rnd(-60, 60), vy: (dy / dl) * sp + rnd(-60, 60), life: 0, max: rnd(0.9, 2.2), size: rnd(4, 9) * Math.max(0.7, sc), pal: Math.random() < 0.15 ? 'white' : 'gold', drag: 1.6, rise: 0, wobble: 0, spr: own });
    }
    this.shockwave(pl.x, pl.y, pl.r, LOOK[pl.tur].glow.join(','));
    this.planet = null;
    void now;
  }

  /** Patlama dalgası ve parlama (seçili efekt stiline uygun renklerde 3 katmanlı Stark şok dalgası!) */
  shockwave(x: number, y: number, r: number, color?: string) {
    const rgb = this.stilRgb();
    const col = color ?? rgb.join(',');
    const spr = this.stil === 'ates' ? undefined : this.sprite(rgb, 0.2);
    this.rings.push({ x, y, r0: r * 0.25, r1: r * 6.0, life: 0, max: 0.78, color: col, width: 11 });
    this.rings.push({ x, y, r0: r * 0.18, r1: r * 3.8, life: 0, max: 0.55, color: '255,255,255', width: 4.5 });
    this.rings.push({ x, y, r0: r * 0.4, r1: r * 2.2, life: 0, max: 0.4, color: col, width: 2.5 });
    for (let n = 0; n < 300; n++) {
      const a = Math.random() * TAU, sp = rnd(320, 1150) * (r / 100);
      this.add({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: rnd(0.4, 1.15), size: rnd(6, 15) * Math.max(0.7, r / 100),
        pal: Math.random() < 0.45 ? 'white' : (this.stil === 'ates' ? 'fire' : 'cyan'),
        spr: Math.random() < 0.45 ? undefined : spr,
        drag: 2.4, rise: 0, wobble: 0,
      });
    }
    this.flash = 1;
    this.shake = 1;
  }

  /**
   * Uzay modu: renkli enkaz patlaması (gezegen kendi renklerinde dağılır). points: [x, y, r, g, b] (gezegenin yüzey
   * noktaları) ya da renk listesi + merkez. speed: px/sn ölçeği.
   */
  colorBurst(points: number[][], cx: number, cy: number, speed: number, size = 4) {
    for (const p of points) {
      const dx = p[0] - cx, dy = p[1] - cy, dl = Math.hypot(dx, dy) || 1;
      const sp = rnd(0.4, 1.2) * speed;
      const c: RGB = [p[2] | 0, p[3] | 0, p[4] | 0];
      this.add({ x: p[0], y: p[1], vx: (dx / dl) * sp + rnd(-40, 40), vy: (dy / dl) * sp + rnd(-40, 40), life: 0, max: rnd(0.9, 2.2), size: rnd(0.7, 1.4) * size, pal: 'gold', drag: 1.4, rise: 0, wobble: 0, spr: this.sprite(c, -1) });
    }
  }

  /** Basılı tutma tamamlandı */
  confirmBurst(x: number, y: number, r: number) {
    this.rings.push({ x, y, r0: r, r1: r * 2.6, life: 0, max: 0.55, color: '95,242,255', width: 5 });
    for (let n = 0; n < 90; n++) {
      const a = Math.random() * TAU, sp = rnd(200, 520);
      this.add({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.3, 0.7), size: rnd(5, 10), pal: 'cyan', drag: 3, rise: 0, wobble: 0 });
    }
  }

  /** Kitaplık: uçan kitabın arkasında toz ve kıvılcım, tarama çizgisinden dökülen ışık */
  bookDust(x: number, y: number, n: number, spread: number, pal: 'gold' | 'cyan' | 'white' = 'gold') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(15, 90);
      this.add({ x: x + rnd(-spread, spread), y: y + rnd(-spread, spread), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.45, 1.1), size: rnd(2.5, 6), pal: Math.random() < 0.2 ? 'white' : pal, drag: 1.6, rise: 25, wobble: rnd(0, 1) });
    }
  }

  /** Gezegenin etrafında süzülen altın toz */
  dust(dt: number) {
    const pl = this.planet;
    if (!pl) return;
    const rate = 70 * dt * pl.form;
    for (let n = 0; n < rate; n++) {
      const a = Math.random() * TAU, d = pl.r * rnd(1.2, 5);
      this.add({ x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d * 0.7, vx: rnd(-12, 12), vy: rnd(-18, 4), life: 0, max: rnd(1.2, 2.6), size: rnd(2.5, 6), pal: Math.random() < 0.3 ? 'white' : 'gold', drag: 0.2, rise: 0, wobble: rnd(0.5, 2) });
    }
  }

  private jag(a: P, b: P, depth: number, disp: number): P[] {
    let pts: P[] = [a, b];
    let dd = disp;
    for (let k = 0; k < depth; k++) {
      const out: P[] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i], q = pts[i + 1];
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        const nx = -(q.y - p.y), ny = q.x - p.x, nl = Math.hypot(nx, ny) || 1;
        const o = rnd(-dd, dd);
        out.push({ x: mx + (nx / nl) * o, y: my + (ny / nl) * o }, q);
      }
      pts = out;
      dd *= 0.55;
    }
    return pts;
  }

  // ---------------------------------------------------------------- çizim

  render(dt: number, now: number, sigils: SigilState[], holds: HoldState[]) {
    const g = this.ctx;
    const { W, H } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // Sarsıntı
    let ox = 0, oy = 0;
    if (this.shake > 0) {
      const m = this.shake * 14;
      ox = rnd(-m, m); oy = rnd(-m, m);
      g.translate(ox, oy);
      this.shake = Math.max(0, this.shake - dt * 2.2);
    }
    g.globalCompositeOperation = 'lighter';

    // Mühür halkaları (arkada) + Dr. Strange tek el halkaları
    for (const s of sigils) this.drawSigil(g, s, now);
    for (const s of this.extraSigils) this.drawSigil(g, s, now);
    this.extraSigils.length = 0;

    // Gezegen
    if (this.planet) this.drawPlanet(g, this.planet, dt, now);

    // Avuç hâleleri (stilin renginde)
    for (const h of this.halos) {
      g.globalAlpha = h.a * (0.85 + Math.random() * 0.15);
      const spr = h.rgb ? this.sprite(h.rgb, 0.04) : this.soft;
      g.drawImage(spr, h.x - h.r, h.y - h.r, h.r * 2, h.r * 2);
    }
    this.halos.length = 0;

    // Iron Man Repulsor / Kuantum avuç halkaları
    const rt = now * 0.0028;
    for (const rp of this.repulsors) {
      const col = this.stil === 'kuantum' ? '195,95,255' : '70,238,255';
      g.save();
      g.translate(rp.x, rp.y);
      g.globalAlpha = 0.92 * rp.k;
      g.strokeStyle = `rgba(${col},0.95)`;
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, rp.r * 0.52, rt, rt + Math.PI * 1.45); g.stroke();
      g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, rp.r * 0.84, -rt * 1.3, -rt * 1.3 + Math.PI * 1.2); g.stroke();
      g.beginPath(); g.arc(0, 0, rp.r * 0.84, -rt * 1.3 + Math.PI * 1.45, -rt * 1.3 + Math.PI * 1.85); g.stroke();
      g.lineWidth = 1.4;
      for (let i = 0; i < 12; i++) {
        const a = rt * 0.7 + (i / 12) * TAU;
        g.beginPath();
        g.moveTo(Math.cos(a) * rp.r * 0.62, Math.sin(a) * rp.r * 0.62);
        g.lineTo(Math.cos(a) * rp.r * 0.76, Math.sin(a) * rp.r * 0.76);
        g.stroke();
      }
      const core = rp.r * (0.45 + Math.sin(now * 0.015) * 0.06);
      g.drawImage(this.pal.white, -core, -core, core * 2, core * 2);
      g.restore();
    }
    this.repulsors.length = 0;

    // ❌ Wakanda Forever / Kaptan Amerika Vibranyum Kalkanı
    for (const sh of this.shields) {
      g.save();
      g.translate(sh.x, sh.y);
      g.globalAlpha = 0.9 * sh.k;
      const r = sh.r;
      // Dış mor-kinetik / Kaptan halkaları
      g.lineWidth = sh.cap ? 5.5 : 3.6;
      g.strokeStyle = sh.cap ? 'rgba(195,95,255,0.95)' : 'rgba(185,75,255,0.92)';
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
      g.lineWidth = 2.4;
      g.strokeStyle = sh.cap ? 'rgba(90,210,255,0.9)' : 'rgba(235,175,255,0.8)';
      g.beginPath(); g.arc(0, 0, r * 0.78, rt, rt + Math.PI * 1.65); g.stroke();
      g.beginPath(); g.arc(0, 0, r * 0.56, -rt * 1.4, -rt * 1.4 + Math.PI * 1.5); g.stroke();
      // Dönen altıgen Wakanda peteği
      g.lineWidth = 1.6;
      g.strokeStyle = 'rgba(215,140,255,0.75)';
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = rt * 0.6 + (i / 6) * TAU;
        const px = Math.cos(a) * r * 0.9, py = Math.sin(a) * r * 0.9;
        if (i) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.stroke();
      if (sh.cap) {
        // Merkezdeki 5 köşeli Kaptan/Wakanda enerji yıldızı
        g.strokeStyle = 'rgba(240,248,255,0.98)';
        g.lineWidth = 2.6;
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const a = -Math.PI / 2 + rt * 0.35 + (i / 10) * TAU;
          const sr = i % 2 === 0 ? r * 0.44 : r * 0.19;
          const px = Math.cos(a) * sr, py = Math.sin(a) * sr;
          if (i) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
      g.restore();
    }
    this.shields.length = 0;

    // 🔮 Scarlet Witch Kızıl Kaos Büyüsü kurdeleleri
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const rb of this.ribbons) {
      if (rb.pts.length < 2) continue;
      for (const [wd, al, clr] of [[16, 0.2, 'rgba(255,20,65,1)'], [7, 0.62, 'rgba(255,48,92,1)'], [2.5, 0.95, 'rgba(255,220,230,1)']] as const) {
        g.globalAlpha = al * rb.k;
        g.strokeStyle = clr;
        g.lineWidth = wd;
        g.beginPath();
        rb.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.stroke();
      }
    }
    this.ribbons.length = 0;

    // 🤟 Spider-Man: fırlatılan ağ ipliği + ekrana yapışan 8-kollu geometrik örümcek ağları
    let wlw = 0;
    for (const wl of this.webLines) {
      wl.life += dt;
      if (wl.life >= wl.max) continue;
      const al = 1 - wl.life / wl.max;
      for (const [wd, a, clr] of [[9, 0.25, 'rgba(180,235,255,1)'], [2.8, 0.95, 'rgba(255,255,255,1)']] as const) {
        g.globalAlpha = a * al;
        g.strokeStyle = clr;
        g.lineWidth = wd;
        g.beginPath(); g.moveTo(wl.a.x, wl.a.y); g.lineTo(wl.b.x, wl.b.y); g.stroke();
      }
      this.webLines[wlw++] = wl;
    }
    this.webLines.length = wlw;

    let ww = 0;
    for (const wb of this.webs) {
      wb.life += dt;
      if (wb.life >= wb.max) continue;
      const u = wb.life / wb.max;
      const pop = easeBack(Math.min(1, wb.life / 0.18));
      const al = u > 0.75 ? (1 - u) / 0.25 : 1;
      const r = wb.r * pop;
      g.save();
      g.translate(wb.x, wb.y);
      g.rotate(wb.rot);
      g.globalAlpha = al * 0.92;
      g.strokeStyle = 'rgba(240,248,255,0.95)';
      g.lineWidth = 2.1;
      // 8 radyal örümcek ağı kolu
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke();
      }
      // 4 iç içe kavisli örümcek ağı halkası
      g.lineWidth = 1.5;
      for (const fr of [0.24, 0.48, 0.72, 0.94]) {
        g.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a0 = ((i % 8) / 8) * TAU;
          const a1 = (((i + 1) % 8) / 8) * TAU;
          const x0 = Math.cos(a0) * r * fr, y0 = Math.sin(a0) * r * fr;
          const xm = Math.cos((a0 + a1) * 0.5) * r * fr * 0.84, ym = Math.sin((a0 + a1) * 0.5) * r * fr * 0.84;
          const x1 = Math.cos(a1) * r * fr, y1 = Math.sin(a1) * r * fr;
          if (i === 0) g.moveTo(x0, y0);
          if (i < 8) g.quadraticCurveTo(xm, ym, x1, y1);
        }
        g.stroke();
      }
      g.restore();
      this.webs[ww++] = wb;
    }
    this.webs.length = ww;

    // 🫰 Thanos 6 Sonsuzluk Taşı parıltıları
    for (const st of this.stones) {
      const spr = this.sprite(st.rgb, 0.28);
      g.globalAlpha = 0.95;
      g.drawImage(spr, st.x - st.r * 2.2, st.y - st.r * 2.2, st.r * 4.4, st.r * 4.4);
      g.drawImage(this.pal.white, st.x - st.r * 0.7, st.y - st.r * 0.7, st.r * 1.4, st.r * 1.4);
    }
    this.stones.length = 0;

    // Plazma Işın Kılıcı bıçakları
    g.lineCap = 'round';
    for (const bl of this.blades) {
      for (const [wd, al, clr] of [[28, 0.22, `rgba(${bl.color},1)`], [13, 0.62, `rgba(${bl.color},1)`], [5.5, 1, 'rgba(255,255,255,1)']] as const) {
        g.globalAlpha = al * bl.k;
        g.strokeStyle = clr;
        g.lineWidth = wd;
        g.beginPath(); g.moveTo(bl.a.x, bl.a.y); g.lineTo(bl.b.x, bl.b.y); g.stroke();
      }
    }
    this.blades.length = 0;

    // Parçacıklar
    const parts = this.parts;
    let w = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      const f = Math.exp(-p.drag * dt);
      p.vx *= f; p.vy = p.vy * f + p.rise * dt;
      if (p.wobble) p.vx += Math.sin(now * 0.008 * p.wobble + p.y * 0.03) * 220 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const u = p.life / p.max;
      let spr: HTMLCanvasElement, a: number, sz: number;
      if (p.pal === 'fire') {
        spr = this.fire[Math.min(7, Math.floor(u * 8))];
        a = u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.88;
        sz = p.size * (1 - u * 0.55);
      } else {
        spr = p.spr ?? this.pal[p.pal];
        a = u < 0.1 ? u / 0.1 : 1 - u;
        sz = p.size * (1 - u * 0.3);
      }
      g.globalAlpha = clamp(a, 0, 1) * (p.pal === 'fire' ? 0.6 : 0.9);
      if (p.pal === 'fire') {
        // Alev dili: hız yönünde uzatılmış parlama
        const sp = Math.hypot(p.vx, p.vy);
        const st = Math.min(3.2, 1 + sp / 160);
        const ang = Math.atan2(p.vy, p.vx) + Math.PI / 2;
        g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        g.translate(p.x + ox, p.y + oy);
        g.rotate(ang);
        g.drawImage(spr, -sz / 2 / Math.sqrt(st), -sz * st / 2, sz / Math.sqrt(st), sz * st);
        g.setTransform(this.dpr, 0, 0, this.dpr, ox * this.dpr, oy * this.dpr);
      } else g.drawImage(spr, p.x - sz / 2, p.y - sz / 2, sz, sz);
      parts[w++] = p;
    }
    parts.length = w;

    // Işık izleri (seçili stil renginde)
    const trailRgb = this.stilRgb(now);
    const trailStr = `rgba(${trailRgb.join(',')},1)`;
    const trailSpr = this.sprite(trailRgb, 0.22);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [, t] of this.trails) {
      if (t.pts.length < 2) continue;
      for (let i = 1; i < t.pts.length; i++) {
        const a = t.pts[i - 1], b = t.pts[i];
        const k = 1 - (now - b.t) / 450;
        g.globalAlpha = clamp(k, 0, 1) * 0.92;
        g.strokeStyle = trailStr;
        g.lineWidth = 2.5 + k * 8;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      const h = t.pts[t.pts.length - 1];
      if (now - h.t < 120) { g.globalAlpha = 1; g.drawImage(trailSpr, h.x - 24, h.y - 24, 48, 48); }
    }

    // Şimşekler
    let bw = 0;
    for (const b of this.bolts) {
      // Önce çiz sonra yaşlandır: düşük kare hızında da her şimşek en az bir kez görünür
      if (b.life >= b.max) continue;
      const k = 1 - (b.life / b.max) * 0.6;
      b.life += dt;
      for (const [wd, al] of [[b.width * 5, 0.18], [b.width * 2, 0.45], [b.width, 1]] as const) {
        g.globalAlpha = al * k;
        g.strokeStyle = al === 1 ? 'rgba(255,255,255,1)' : `rgba(${b.color},1)`;
        g.lineWidth = wd;
        g.beginPath();
        b.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.stroke();
      }
      this.bolts[bw++] = b;
    }
    this.bolts.length = bw;

    // Dalgalar
    let rw = 0;
    for (const r of this.rings) {
      r.life += dt;
      if (r.life >= r.max) continue;
      const u = r.life / r.max, e = ease(u);
      g.globalAlpha = (1 - u) * 0.9;
      g.strokeStyle = `rgba(${r.color},1)`;
      g.lineWidth = r.width * (1 - u) + 1;
      g.beginPath(); g.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, TAU); g.stroke();
      this.rings[rw++] = r;
    }
    this.rings.length = rw;

    // 🛡️ Kaptan Amerika %100 Opak Fırçalanmış Metalik Kalkan (elde tutulan + fırlatılıp seken bumerang)
    if (this.capShields.length || this.thrownCap) {
      if (!this.capSprite) this.capSprite = buildCapShieldSprite(512);
      for (const cs of this.capShields) {
        drawCapShield(g, cs.x, cs.y, cs.r, cs.roll, cs.k, now, this.capSprite);
      }
      this.capShields.length = 0;

      const tc = this.thrownCap;
      if (tc) {
        // Metalik hız izi (kırmızı-gümüş-mavi şerit halkaları)
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < tc.trail.length; i++) {
          const tr = tc.trail[i];
          const f = (i + 1) / (tc.trail.length + 1);
          g.globalAlpha = f * 0.26;
          g.strokeStyle = i % 2 === 0 ? 'rgba(235,55,70,0.9)' : 'rgba(130,200,255,0.9)';
          g.lineWidth = 4.5 * f;
          g.beginPath();
          g.arc(tr.x, tr.y, tr.r * 0.92, 0, TAU);
          g.stroke();
        }
        g.restore();
        const depthScale = tc.returning
          ? 0.72 + Math.min(0.28, (tc.age - 0.6) * 0.22)
          : Math.max(0.68, 1 - tc.age * 0.24);
        drawCapShield(g, tc.x, tc.y, tc.r * depthScale, tc.ang, 1, now, this.capSprite);
      }
    }

    // 🎯 Hedef Avı holografik dronları ve skor HUD'u
    if (this.hedefAvi) {
      g.globalCompositeOperation = 'source-over';
      for (const t of this.hedefler) {
        const ang = now * 0.003 + t.faz;
        const col = t.bonus ? '#ffd54f' : '#38e8ff';
        g.save();
        g.translate(t.x, t.y);
        g.strokeStyle = col;
        g.shadowColor = col;
        g.shadowBlur = 14;
        g.lineWidth = 2.6;
        g.beginPath(); g.arc(0, 0, t.r, ang, ang + Math.PI * 1.45); g.stroke();
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(0, 0, t.r * 0.62, -ang * 1.4, -ang * 1.4 + Math.PI * 1.3); g.stroke();
        g.fillStyle = t.bonus ? 'rgba(255,213,79,0.22)' : 'rgba(56,232,255,0.16)';
        g.beginPath(); g.arc(0, 0, t.r * 0.45, 0, TAU); g.fill();
        g.fillStyle = '#fff';
        g.font = '700 13px Rajdhani, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(t.bonus ? '★250' : '100', 0, 1);
        g.restore();
      }
      // Skor tabelası (üst orta)
      g.save();
      g.font = '700 18px Rajdhani, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#5ef2ff';
      g.shadowColor = 'rgba(0,0,0,0.85)';
      g.shadowBlur = 8;
      g.fillText(`🎯 SKOR: ${this.skor}${this.kombo >= 2 ? `  ·  ⚡ x${this.kombo} KOMBO` : ''}`, W / 2, 74);
      g.restore();
    }
    let pw = 0;
    for (const po of this.popups) {
      po.life += dt;
      if (po.life >= po.max) continue;
      const u = po.life / po.max;
      g.save();
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - u;
      g.font = '800 22px Rajdhani, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = po.color;
      g.shadowColor = 'rgba(0,0,0,0.9)';
      g.shadowBlur = 8;
      g.fillText(po.text, po.x, po.y - u * 44);
      g.restore();
      this.popups[pw++] = po;
    }
    this.popups.length = pw;

    // Basılı tutma halkaları (HUD rengi)
    g.globalCompositeOperation = 'source-over';
    for (const h of holds) this.drawHold(g, h);

    // Parlama
    if (this.flash > 0) {
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = this.flash * 0.28;
      g.fillStyle = `rgb(${this.stilRgb(now).join(',')})`;
      g.fillRect(0, 0, W, H);
      this.flash = Math.max(0, this.flash - dt * 4.5);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  private drawSigil(g: CanvasRenderingContext2D, s: SigilState, now: number) {
    if (s.k <= 0.01) return;
    const t = now / 1000;
    const sc = (s.r / (SIGIL_PX / 2)) * easeBack(s.k);
    g.save();
    g.translate(s.x, s.y);
    // Arkadaki sıcak hale
    g.globalAlpha = 0.55 * s.k;
    const hr = s.r * 2.1;
    g.drawImage(this.soft, -hr, -hr, hr * 2, hr * 2);
    g.rotate(s.roll);
    g.scale(s.squash, 1);
    const flick = 0.85 + Math.sin(t * 23) * 0.05 + Math.sin(t * 37) * 0.04;
    const layers: [number, number][] = [[t * 0.35, 1], [-t * 0.6, 0.95], [t * 1.1, 1]];
    layers.forEach(([rot, a], i) => {
      g.save();
      g.rotate(rot);
      g.scale(sc, sc);
      g.globalAlpha = s.k * a * flick;
      g.drawImage(this.sigil[i], -SIGIL_PX / 2, -SIGIL_PX / 2);
      // ikinci geçiş: toplamalı karışımda daha parlak çizgiler
      if (i !== 1) { g.globalAlpha = s.k * 0.45; g.drawImage(this.sigil[i], -SIGIL_PX / 2, -SIGIL_PX / 2); }
      g.restore();
    });
    g.restore();
  }

  private drawPlanet(g: CanvasRenderingContext2D, pl: Planet, dt: number, now: number) {
    const t = now / 1000;
    // Hedefe yumuşak takip
    const k = 1 - Math.exp(-dt * (pl.held ? 18 : 4));
    pl.x += (pl.tx - pl.x) * k; pl.y += (pl.ty - pl.y) * k; pl.r += (pl.tr - pl.r) * (1 - Math.exp(-dt * 10));
    if (!pl.held) pl.y += Math.sin(t * 1.6) * 0.25; // süzülme
    pl.form = Math.min(1, pl.form + dt / 1.1);
    pl.yaw += pl.spin * dt;
    const e = ease(pl.form);
    const { x: cx, y: cy, r } = pl;
    const look = LOOK[pl.tur];
    const sun = pl.tur === 'gunes';
    // Çekirdek ışığı (türün renginde; Güneş çok daha parlak, Dünya'da ince mavi atmosfer)
    g.globalAlpha = (sun ? 0.95 : 0.5) * e;
    const gs = r * (sun ? 2.1 : 1.3);
    g.drawImage(this.sprite(look.glow, 0.05), cx - gs, cy - gs, gs * 2, gs * 2);
    if (pl.tur === 'dunya') { g.globalAlpha = 0.35 * e; g.drawImage(this.pal.cyan, cx - r * 1.18, cy - r * 1.18, r * 2.36, r * 2.36); }
    // Güneş tacı: kenardan dışarı savrulan közler
    if (sun && e > 0.5) {
      for (let n = 0; n < dt * 90; n++) {
        const a = Math.random() * TAU, sp0 = rnd(30, 120) * (r / 100);
        this.add({ x: cx + Math.cos(a) * r * 0.95, y: cy + Math.sin(a) * r * 0.95, vx: Math.cos(a) * sp0, vy: Math.sin(a) * sp0, life: 0, max: rnd(0.4, 1.0), size: rnd(4, 9) * (r / 100), pal: 'ember', drag: 1.2, rise: -10, wobble: 0.5 });
      }
    }
    const cy_ = Math.cos(pl.yaw), sy = Math.sin(pl.yaw), cp = Math.cos(pl.pitch), sp = Math.sin(pl.pitch);
    const spr = this.pal.gold, wspr = this.pal.white;
    const saturn = pl.tur === 'saturn';
    const ps = Math.max(2.2, r * 0.045);
    // Küre
    for (let i = 0; i < SPHERE_N; i++) {
      let x = this.sx(pl, i, 0), y = this.sx(pl, i, 1), z = this.sx(pl, i, 2);
      const x1 = x * cy_ + z * sy, z1 = -x * sy + z * cy_;
      const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      x = x1; y = y1; z = z2;
      const f = 1 / (1 - z * 0.18);
      let X = cx + x * r * f, Y = cy + y * r * f;
      if (e < 1) { X = cx + (pl.scatter[i * 2] * r) * (1 - e) + (X - cx) * e; Y = cy + (pl.scatter[i * 2 + 1] * r) * (1 - e) + (Y - cy) * e; }
      pl.screen[i * 2] = X; pl.screen[i * 2 + 1] = Y;
      const a = z > 0 ? 0.35 + 0.65 * z : 0.08 + 0.25 * (1 + z);
      g.globalAlpha = a * e;
      if (!saturn && !sun) g.globalAlpha = a * e * 0.85;
      const s = ps * (0.7 + 0.5 * f) * (z > 0.6 ? 1.3 : 1) * (sun ? 1.25 : saturn ? 1 : 1.35);
      g.drawImage(saturn ? (z > 0.75 ? wspr : spr) : this.surface(pl, i, t), X - s / 2, Y - s / 2, s, s);
    }
    // Halka (yalnızca Satürn)
    const cr = Math.cos(pl.roll), sr = Math.sin(pl.roll);
    if (look.ring) {
      const tilt = 0.34, ct = Math.cos(tilt), st = Math.sin(tilt);
      for (let i = 0; i < RING_N; i++) {
        const R = pl.ring[i * 3];
        const th = pl.ring[i * 3 + 1] + t * (0.9 / (R * R));
        let x = Math.cos(th) * R, y = pl.ring[i * 3 + 2], z = Math.sin(th) * R;
        // halka düzlemini eğ
        const y1 = y * ct - z * st, z1 = y * st + z * ct;
        y = y1; z = z1;
        const x2 = x * cr - y * sr, y2 = x * sr + y * cr;
        x = x2; y = y2;
        const f = 1 / (1 - (z / 2.4) * 0.18);
        let X = cx + x * r * f, Y = cy + y * r * f;
        const j = SPHERE_N + i;
        if (e < 1) { X = cx + (pl.scatter[j * 2] * r) * (1 - e) + (X - cx) * e; Y = cy + (pl.scatter[j * 2 + 1] * r) * (1 - e) + (Y - cy) * e; }
        pl.screen[j * 2] = X; pl.screen[j * 2 + 1] = Y;
        // kürenin arkasında kalan halka parçası sönük
        const behind = z < 0 && Math.hypot(x, y) < 1;
        g.globalAlpha = (behind ? 0.06 : 0.55) * e;
        const s = ps * 0.75 * f;
        g.drawImage(R > 1.86 && R < 1.94 ? wspr : spr, X - s / 2, Y - s / 2, s, s);
      }
    }
    // Adı: oluşunca ve dönüşünce kısa bir süre altında
    const la = (now - pl.labelAt) / 1800;
    if (la < 1) {
      const name = GEZEGENLER.find(p => p.tur === pl.tur)!.ad.toLocaleUpperCase('tr');
      g.save();
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = Math.min(1, (1 - la) * 2.5) * e;
      g.font = `700 ${Math.max(14, r * 0.22)}px Rajdhani, sans-serif`;
      g.textAlign = 'center';
      g.fillStyle = `rgb(${look.glow.join(',')})`;
      g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 8;
      g.fillText(`◉ ${name}`, cx, cy + r * (look.ring ? 2.1 : 1.45) + 10);
      g.restore();
    }
    // Tutulurken merkezde parlak enerji yıldızı
    if (pl.held) {
      const pulse = 0.8 + Math.sin(t * 9) * 0.2;
      g.globalAlpha = e * pulse;
      const s = r * 0.9;
      g.drawImage(this.pal.cyan, cx - s / 2, cy - s / 2, s, s);
      g.drawImage(wspr, cx - s / 4, cy - s / 4, s / 2, s / 2);
    }
  }

  private sx(pl: Planet, i: number, k: number) { return pl.sphere[i * 3 + k]; }

  private drawHold(g: CanvasRenderingContext2D, h: HoldState) {
    const show = Math.min(1, h.p * 3);
    g.save();
    g.globalAlpha = show * (1 - h.done);
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(95,242,255,0.22)';
    g.lineWidth = 3;
    g.beginPath(); g.arc(h.x, h.y, h.r, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(95,242,255,1)';
    g.shadowColor = 'rgba(95,242,255,0.9)';
    g.shadowBlur = 14;
    g.lineWidth = 5;
    g.beginPath(); g.arc(h.x, h.y, h.r, -Math.PI / 2, -Math.PI / 2 + TAU * h.p); g.stroke();
    // ölçek çizgileri
    g.lineWidth = 1.5;
    g.shadowBlur = 0;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      const r0 = h.r + 9, r1 = h.r + (i % 3 === 0 ? 17 : 13);
      g.strokeStyle = i / 36 <= h.p ? 'rgba(95,242,255,0.9)' : 'rgba(95,242,255,0.25)';
      g.beginPath(); g.moveTo(h.x + Math.sin(a) * r0, h.y - Math.cos(a) * r0); g.lineTo(h.x + Math.sin(a) * r1, h.y - Math.cos(a) * r1); g.stroke();
    }
    g.font = '600 15px "Rajdhani", "Inter", system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = 'rgba(210,250,255,1)';
    g.shadowColor = 'rgba(0,0,0,0.8)';
    g.shadowBlur = 6;
    g.fillText(h.label, h.x, h.y + h.r + 38);
    g.font = '500 12px ui-monospace, Menlo, monospace';
    g.fillStyle = 'rgba(95,242,255,0.95)';
    g.fillText(`${Math.round(h.p * 100)}%`, h.x, h.y + h.r + 56);
    g.restore();
  }

  /** Hata ayıklama: iskelet (D tuşu) */
  skeleton(pts: P[], label: string) {
    const g = this.ctx;
    const B = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.strokeStyle = 'rgba(95,242,255,0.75)';
    g.lineWidth = 1.5;
    g.beginPath();
    for (const [a, b] of B) { g.moveTo(pts[a].x, pts[a].y); g.lineTo(pts[b].x, pts[b].y); }
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (const p of pts) { g.beginPath(); g.arc(p.x, p.y, 2.5, 0, TAU); g.fill(); }
    g.font = '600 12px ui-monospace, Menlo, monospace';
    g.fillStyle = 'rgba(95,242,255,1)';
    g.fillText(label, pts[0].x + 10, pts[0].y + 20);
    g.restore();
  }
}
