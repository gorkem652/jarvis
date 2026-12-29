// El Kontrolü · jest tanıma. Saf fonksiyonlar: kamera ya da tarayıcı gerektirmez, test edilebilir.
// Noktalar EKRAN pikselinde gelir (ayna çevrilmiş, kırpılmış). MediaPipe el noktaları:
//  0 bilek · başparmak 1-4 · işaret 5-8 · orta 9-12 · yüzük 13-16 · serçe 17-20 (MCP, PIP, DIP, uç)

export interface P { x: number; y: number; z?: number }

export type Gesture =
  | 'acik' // ✋ dört parmak + başparmak açık
  | 'yumruk' // ✊
  | 'cimdik' // 🤏 başparmak ile işaret ucu birleşik
  | 'isaret' // ☝️ yalnızca işaret
  | 'zafer' // ✌️ işaret + orta
  | 'basparmak' // 👍
  | 'orumcek' // 🤟 Örümcek Adam (işaret + serçe açık, orta + yüzük kapalı)
  | 'siklat' // 🫰 Thanos şıklatma (başparmak + orta parmak ucu birleşik)
  | 'shaka' // 🤙 Thor yıldırımı (başparmak + serçe açık, diğer 3 parmak kapalı)
  | 'tabanca' // 🔫 Iron Man lazeri (başparmak dışa açık + işaret parmağı L şeklinde)
  | 'dortparmak' // 🔮 Scarlet Witch kaos büyüsü (4 parmak açık, başparmak avuçta kapalı)
  | 'ortaparmak' // 🛡️ Kaptan Amerika metalik vibranyum kalkanı (yalnızca orta parmak açık)
  | 'diger';

export const GESTURE_LABEL: Record<Gesture, string> = {
  acik: 'açık el',
  yumruk: 'yumruk',
  cimdik: 'çimdik',
  isaret: 'işaret',
  zafer: 'zafer',
  basparmak: 'başparmak',
  orumcek: '🤟 örümcek ağı',
  siklat: '🫰 şıklatma',
  shaka: '🤙 thor yıldırım',
  tabanca: '🔫 iron man lazer',
  dortparmak: '🔮 scarlet witch',
  ortaparmak: '🛡️ kaptan amerika',
  diger: '—',
};

export interface HandShape {
  /** Bileğin orta parmak köküne uzaklığı: elin ekrandaki büyüklüğü (px) */
  size: number;
  /** Avuç merkezi */
  palm: P;
  /** Başparmak ve işaret uçlarının ortası */
  pinchPt: P;
  /** Çimdik açıklığı / el büyüklüğü (0 = uçlar birleşik) */
  pinch: number;
  /** Elin dönüşü (radyan): bilekten orta parmak köküne yön, yukarı = 0 */
  roll: number;
  /** Avucun ne kadar kameraya döndüğü 0..1 (yandan bakınca küçülür) */
  face: number;
  /** [başparmak, işaret, orta, yüzük, serçe] açık mı */
  fingers: [boolean, boolean, boolean, boolean, boolean];
  gesture: Gesture;
}

const d = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Parmak açık mı: ucun bileğe uzaklığı orta ekleminkinden belirgin büyükse. Dönüşten bağımsız. */
function extended(p: P[], mcp: number, pip: number, tip: number): boolean {
  const w = p[0];
  return d(p[tip], w) > d(p[pip], w) * 1.07 && d(p[tip], w) > d(p[mcp], w) * 1.18;
}

export function analyze(p: P[], wasPinching = false, wasSnapReady = false): HandShape {
  const size = Math.max(1, d(p[0], p[9]));
  const palm: P = {
    x: (p[0].x + p[5].x + p[9].x + p[13].x + p[17].x) / 5,
    y: (p[0].y + p[5].y + p[9].y + p[13].y + p[17].y) / 5,
  };
  const idx = extended(p, 5, 6, 8);
  const midF = extended(p, 9, 10, 12);
  const ring = extended(p, 13, 14, 16);
  const pinky = extended(p, 17, 18, 20);
  // Başparmak: ucu serçe kökünden ve işaret kökünden uzaksa açık
  const thumb = d(p[4], p[17]) > d(p[3], p[17]) * 1.05 && d(p[4], p[5]) > size * 0.36;
  const thumbTucked = d(p[4], p[13]) < size * 0.58 || d(p[4], p[9]) < size * 0.52;
  const pinch = d(p[4], p[8]) / size;
  const snapDist = d(p[4], p[12]) / size;
  const roll = Math.atan2(p[9].x - p[0].x, -(p[9].y - p[0].y));
  const face = Math.min(1, d(p[5], p[17]) / (size * 0.78));
  const fingers: HandShape['fingers'] = [thumb, idx, midF, ring, pinky];

  let gesture: Gesture = 'diger';
  const folded4 = !idx && !midF && !ring && !pinky;
  const folded3 = !midF && !ring && !pinky;
  const onlyMiddle = midF && !idx && !ring && !pinky;
  // 👍: parmaklar kapalı, başparmak açık ve yukarı bakıyor
  const tv = { x: p[4].x - p[2].x, y: p[4].y - p[2].y };
  const thumbUp = (folded4 || (folded3 && d(p[8], p[0]) < size * 1.25)) && thumb &&
    -tv.y / Math.max(1, Math.hypot(tv.x, tv.y)) > 0.48 &&
    p[4].y < Math.min(p[9].y, p[13].y, p[17].y) - size * 0.12;
  // 🤏: başparmak ile işaret ucu yakın (histerezis ile gezegen bırakılmaz)
  const pinchLimit = wasPinching ? 0.52 : 0.43;
  const pinching = !onlyMiddle && pinch < pinchLimit && d(p[8], p[0]) > size * 0.76 && (midF || ring || pinky || d(p[8], p[5]) > size * 0.32);
  // 🫰: başparmak ile orta parmak ucu birleşik, işaret ucu ayrı (Thanos parmak şıklatma)
  const snapLimit = wasSnapReady ? 0.48 : 0.38;
  const snapReady = !pinching && snapDist < snapLimit && pinch > 0.48 && d(p[12], p[0]) > size * 0.78;
  // 🔫: başparmak dışa açık + işaret parmağı uzanık (L / parmak tabancası)
  const fingerGun = thumb && idx && !midF && !ring && !pinky && d(p[4], p[6]) > size * 0.68;

  if (thumbUp) gesture = 'basparmak';
  else if (onlyMiddle && !snapReady) gesture = 'ortaparmak';
  else if (pinching) gesture = 'cimdik';
  else if (snapReady) gesture = 'siklat';
  else if (idx && midF && ring && pinky) gesture = thumbTucked ? 'dortparmak' : 'acik';
  else if (idx && pinky && !midF && !ring) gesture = 'orumcek';
  else if (thumb && pinky && !idx && !midF && !ring) gesture = 'shaka';
  else if (idx && midF && !ring && !pinky) gesture = 'zafer';
  else if (fingerGun) gesture = 'tabanca';
  else if (idx && !midF && !ring && !pinky) gesture = 'isaret';
  else if (folded4) gesture = 'yumruk';

  return { size, palm, pinchPt: mid(p[4], p[8]), pinch, roll, face, fingers, gesture };
}

// ------------------------------------------------------------------ Titreşim süzgeci (One Euro)

class LowPass {
  y: number | null = null;
  run(x: number, a: number) { this.y = this.y === null ? x : a * x + (1 - a) * this.y; return this.y; }
}
const alpha = (cutoff: number, dt: number) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); };

/** Yavaşken titremeyi alır, hızlıyken gecikme yapmaz. */
export class OneEuro {
  private x = new LowPass();
  private dx = new LowPass();
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  constructor(minCutoff = 1.6, beta = 0.015, dCutoff = 1.0) { this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff; }
  filter(v: number, dt: number) {
    if (dt <= 0) dt = 1 / 60;
    const prev = this.x.y;
    const dv = prev === null ? 0 : (v - prev) / dt;
    const edv = this.dx.run(dv, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edv);
    return this.x.run(v, alpha(cutoff, dt));
  }
  reset() { this.x = new LowPass(); this.dx = new LowPass(); }
}

// ------------------------------------------------------------------ Takip edilen el

/** Bir el için kararlı durum: süzülmüş noktalar, kararlı jest, hız ve basılı tutma sayaçları. */
export class TrackedHand {
  pts: P[] = [];
  shape!: HandShape;
  /** Ekranda kararlı kabul edilen jest (birkaç kare üst üste görülünce değişir) */
  gesture: Gesture = 'diger';
  /** Kararlı jestin başladığı an (ms) */
  since = 0;
  prevGesture: Gesture = 'diger';
  /** Son yumruk anı (yumruk → açık = patlat) */
  lastFist = -1e9;
  /** Yumruğun başladığı an */
  fistSince?: number;
  /** Son şıklatma hazırlığı anı (🫰 → ayrılma = Thanos SNAP!) */
  lastSnapReady = -1e9;
  vel: P = { x: 0, y: 0 };
  lastSeen = 0;
  private cand: Gesture = 'diger';
  private candN = 0;
  private filters: OneEuro[] = [];
  private prevPalm: P | null = null;

  id: string;
  constructor(id: string) { this.id = id; }

  update(raw: P[], now: number, dt: number): { changed: boolean } {
    if (!this.filters.length) this.filters = Array.from({ length: raw.length * 2 }, () => new OneEuro());
    this.pts = raw.map((q, i) => ({ x: this.filters[i * 2].filter(q.x, dt), y: this.filters[i * 2 + 1].filter(q.y, dt), z: q.z }));
    this.shape = analyze(this.pts, this.gesture === 'cimdik', this.gesture === 'siklat');
    const pp = this.shape.palm;
    if (this.prevPalm && dt > 0) {
      const k = 0.38;
      this.vel = { x: this.vel.x * (1 - k) + ((pp.x - this.prevPalm.x) / dt) * k, y: this.vel.y * (1 - k) + ((pp.y - this.prevPalm.y) / dt) * k };
    }
    this.prevPalm = pp;
    this.lastSeen = now;
    // Kararlılık: 2 kare üst üste (~65 ms)
    const g = this.shape.gesture;
    if (g === this.cand) this.candN++;
    else { this.cand = g; this.candN = 1; }
    const need = 2;
    if (this.cand !== this.gesture && this.candN >= need) {
      if (this.gesture === 'yumruk') this.lastFist = now;
      if (this.gesture === 'siklat') this.lastSnapReady = now;
      this.prevGesture = this.gesture;
      this.gesture = this.cand;
      this.since = now;
      return { changed: true };
    }
    return { changed: false };
  }

  reset() { this.filters = []; this.prevPalm = null; this.vel = { x: 0, y: 0 }; this.gesture = 'diger'; this.cand = 'diger'; this.candN = 0; }
}
