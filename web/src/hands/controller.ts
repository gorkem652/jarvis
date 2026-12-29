// El Kontrolü · beyin: jestleri efektlere ve Jarvis komutlarına çevirir.
import { Fx, GEZEGENLER, Planet, type GezegenTur, type HoldState, type SigilState } from './fx';
import { TrackedHand, type Gesture, type P } from './gestures';
import type { Library } from './library';
import type { SpaceScene } from './space/scene';
import { VARSAYILAN, type ElAyar } from './settings';
import type { Sfx } from './sfx';
import type { RawHand } from './tracker';

// ------------------------------------------------------------------ Jarvis kontrolleri (basılı tut)

export type Eylem =
  | { tip: 'komut'; metin: string } // Jarvis'e sesli komut gibi gider (kendi cevabını seslendirir)
  | { tip: 'isik'; id: string } // akıllı ev ışığını aç/kapat (anında)
  | { tip: 'sustur' }; // Jarvis konuşuyorsa susturur

export interface Kontrol { jest: Gesture; ad: string; sure: number; eylem: Eylem }

export const KONTROLLER: Kontrol[] = [
  { jest: 'basparmak', ad: '☀ GÜNÜN BRİFİNGİ', sure: 750, eylem: { tip: 'komut', metin: 'Jarvis, aydınlat beni' } },
  { jest: 'zafer', ad: '📈 HAVA & PİYASA', sure: 750, eylem: { tip: 'komut', metin: 'Jarvis, hava durumu ve dolar altın kaç?' } },
  { jest: 'yumruk', ad: '■ SUSTUR', sure: 1150, eylem: { tip: 'sustur' } },
];

// ------------------------------------------------------------------

interface HandFx {
  fire: number;
  sigil: number;
  gauntlet: number;
  thor: number;
  laser: number;
  chaos: number;
  cap: number;
  lastWeb: number;
  sigilPos: SigilState | null;
  holdDone: number;
  holdFired: number;
  holdTick: number;
}

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export interface Status { hands: { id: string; gesture: Gesture }[]; mode: string }

export class Controller {
  hands = new Map<string, TrackedHand>();
  private hfx = new Map<string, HandFx>();
  private heldBy: string | 'both' | null = null;
  private planetVel: P = { x: 0, y: 0 };
  private lastBoom = -1e9;
  private lastSnap = -1e9;
  private lastThunder = -1e9;
  private shieldK = 0;
  private shieldLastCenter: P = { x: 0, y: 0 };
  private shieldLastR = 120;
  private shieldBlastAt = -1e9;
  private holds: HoldState[] = [];
  /** Basılı tutma tamamlanınca çağrılır */
  onAction: (k: Kontrol) => void = () => {};
  debug = false;
  /** Kitaplık (varsa): elin değdiği kitap seçilir; kitap dışarıdayken diğer efektler kapalı */
  library: Library | null = null;
  /** Kitap dışarıda (bu karede) */
  private captured = false;
  /** Efekt ayarları (⚙): kapalı efekt tetiklenmez */
  ayar: ElAyar = { ...VARSAYILAN };
  /** Mod: büyü (ateş, mühür, gezegen, şimşek, iz, kitaplık), uzay (laboratuvar, gösteri, ekstra) ya da haber (haber merkezi). Biri diğerini tetiklemez. */
  mode: 'buyu' | 'uzay' | 'haber' = 'buyu';
  space: SpaceScene | null = null;

  /** Mod değişti: önceki modun efektleri temizlenir */
  setMode(m: 'buyu' | 'uzay' | 'haber') {
    if (m === this.mode) return;
    this.mode = m;
    this.fx.planet = null;
    this.heldBy = null;
    this.shieldK = 0;
    for (const f of this.hfx.values()) {
      f.fire = 0; f.sigil = 0; f.gauntlet = 0; f.thor = 0; f.laser = 0; f.chaos = 0; f.cap = 0; f.sigilPos = null;
    }
    this.sfx.setRoar(0);
    this.space?.reset();
  }
  /** "Sırayla" modunda sıradaki gezegen; sesle istenen tür bir sonraki çimdikte gelir */
  private planetCycle = 0;
  private wantedTur: GezegenTur | null = null;

  /** Yeni gezegenin türü: sesle istenen > ayardaki sabit tür > sırayla */
  private nextTur(): GezegenTur {
    if (this.wantedTur) { const t = this.wantedTur; this.wantedTur = null; return t; }
    if (this.ayar.gezegenTur !== 'sirayla') return this.ayar.gezegenTur;
    return GEZEGENLER[this.planetCycle++ % GEZEGENLER.length].tur;
  }

  /** "Jarvis, Mars yap": eldeki gezegen dönüşür; gezegen yoksa sonraki çimdikte o gelir. true: dönüştü */
  setPlanet(tur: GezegenTur, now: number): boolean {
    const pl = this.fx.planet;
    if (pl) { pl.setTur(tur, now); this.sfx.form(); return true; }
    this.wantedTur = tur;
    return false;
  }

  /** Tek dokunuşla gezegen oluştur / sıradaki gezegene dönüştür */
  spawnOrCyclePlanet(now: number): GezegenTur {
    const tur = GEZEGENLER[this.planetCycle++ % GEZEGENLER.length].tur;
    if (this.fx.planet) {
      this.fx.planet.setTur(tur, now);
    } else {
      const r = Math.max(54, Math.min(this.fx.W, this.fx.H) * 0.14);
      this.fx.planet = new Planet(this.fx.W / 2, this.fx.H * 0.44, r, now, tur);
      this.fx.planet.held = false;
    }
    this.sfx.form();
    return tur;
  }

  fx: Fx;
  sfx: Sfx;
  constructor(fx: Fx, sfx: Sfx) { this.fx = fx; this.sfx = sfx; }

  private fxOf(id: string): HandFx {
    let f = this.hfx.get(id);
    if (!f) {
      f = {
        fire: 0, sigil: 0, gauntlet: 0, thor: 0, laser: 0, chaos: 0, cap: 0,
        lastWeb: -1e9, sigilPos: null, holdDone: 0, holdFired: -1, holdTick: 0,
      };
      this.hfx.set(id, f);
    }
    return f;
  }

  update(raw: RawHand[], now: number, dt: number): Status {
    const fx = this.fx;
    const A = this.ayar;
    // Efekt stili ve hedef avı bayrağı çizimlerden ÖNCE güncellenmeli
    fx.stil = A.efektStil;
    fx.hedefAvi = A.hedefAvi;

    // 1) Elleri güncelle, kaybolanları düşür
    const seen = new Set<string>();
    for (const r of raw) {
      let h = this.hands.get(r.id);
      if (!h) { h = new TrackedHand(r.id); this.hands.set(r.id, h); }
      const { changed } = h.update(r.pts, now, dt);
      seen.add(r.id);
      if (changed) this.onGestureChange(h, now);
    }
    for (const [id, h] of this.hands) {
      if (!seen.has(id) && now - h.lastSeen > 260) { h.reset(); this.hands.delete(id); }
    }
    const live = [...this.hands.values()].filter(h => seen.has(h.id) || now - h.lastSeen < 260);
    // Uzay ve haber modu: eller doğrudan sahneye gider (büyü efektleri ve kitaplık çalışmaz)
    if (this.mode !== 'buyu' && this.space) {
      const r = this.space.update(live, now, dt);
      if (this.debug) for (const h of live) fx.skeleton(h.pts, `${h.id} · ${h.gesture}`);
      return { hands: live.map(h => ({ id: h.id, gesture: h.gesture })), mode: r.mode };
    }
    // Kitaplık önceliklidir: kitap dışarıdayken ateş/mühür/gezegen/şimşek ve basılı tutma kontrolleri kapalı;
    // kitaplık bölgesindeki el çimdikle gezegen OLUŞTURMAZ, kitap seçer.
    const lib = A.kitaplik ? this.library?.update(live, now, dt) ?? null : null;
    const cap = this.captured = !!lib?.capture;
    // Raf bölgesindeki el (kitaba uzanıyor): ateş, iz ve şimşek çıkmasın (ayar)
    const quiet = (h: TrackedHand) => A.rafSessiz && !!lib?.zone.has(h.id);
    const both = live.length === 2 ? live : null;

    // ✊✊ / ❌ Wakanda Forever / Kaptan Amerika Vibranyum Kalkanı:
    // İki yumruk birbirine yakınsa (üst üste binmese bile!) VEYA iki bilek/avuç çapraz yakınsa anında algılar!
    const avgSize = both ? (both[0].shape.size + both[1].shape.size) * 0.5 : 100;
    const wristDist = both ? dist(both[0].pts[0], both[1].pts[0]) : 1e9;
    const palmDist = both ? dist(both[0].shape.palm, both[1].shape.palm) : 1e9;
    const twoFistsShield = !!both
      && both.every(h => (h.gesture === 'yumruk' || h.gesture === 'diger') && !quiet(h))
      && (palmDist < avgSize * 4.2 || wristDist < avgSize * 4.2);
    const crossedWrists = !!both
      && both.every(h => h.gesture !== 'isaret' && h.gesture !== 'cimdik' && h.gesture !== 'orumcek' && !quiet(h))
      && (wristDist < avgSize * 2.5 || palmDist < avgSize * 2.3);
    const crossedArms = !cap && (twoFistsShield || crossedWrists);

    const twoOpen = A.muhur && !cap && !crossedArms && !!both && both.every(h => h.gesture === 'acik');
    const twoPoint = A.simsek && !cap && !crossedArms && !!both && both.every(h => h.gesture === 'isaret' && !quiet(h));
    const pinching = cap || !A.gezegen ? [] : live.filter(h => h.gesture === 'cimdik' && (!lib?.zone.has(h.id) || (fx.planet?.held && this.heldBy === h.id)));

    const extraHits: (P & { r: number })[] = [];

    // Wakanda Kalkanı & Kinetik Patlama
    const prevShield = this.shieldK;
    this.shieldK = Math.max(0, Math.min(1, this.shieldK + (crossedArms ? dt * 4.5 : -dt * 4.5)));
    if (crossedArms && both) {
      if (prevShield === 0) this.sfx.vibranium(false);
      this.shieldLastCenter = {
        x: (both[0].shape.palm.x + both[1].shape.palm.x) * 0.5,
        y: (both[0].shape.palm.y + both[1].shape.palm.y) * 0.5,
      };
      this.shieldLastR = Math.max(110, avgSize * 1.8);
      fx.vibraniumShield(this.shieldLastCenter.x, this.shieldLastCenter.y, this.shieldLastR, this.shieldK, dt);
    } else if (prevShield > 0.45 && both && (both.some(h => h.gesture === 'acik') || palmDist > avgSize * 2.8) && now - this.shieldBlastAt > 900) {
      // Çift yumruğu/kolları hızla açınca biriken mor kinetik enerji patlar!
      fx.kineticBlast(this.shieldLastCenter.x, this.shieldLastCenter.y, this.shieldLastR);
      this.sfx.vibranium(true);
      this.shieldBlastAt = now;
      this.shieldK = 0;
      extraHits.push({ x: this.shieldLastCenter.x, y: this.shieldLastCenter.y, r: this.shieldLastR * 4.2 });
    }

    // 2) Ateş, mühür ve 6 Marvel el hareketi (🤟 Spider-Man, 🫰 Thanos, 🤙 Thor, 🔫 Iron Man Lazer, 🔮 Scarlet Witch, ✊✊ Wakanda)
    const sigils: SigilState[] = [];
    let roar = 0;
    for (const id of new Set([...this.hfx.keys(), ...live.map(h => h.id)])) {
      const h = this.hands.get(id);
      const f = this.fxOf(id);
      const wantFire = A.ates && !!h && h.gesture === 'acik' && !twoOpen && !crossedArms && !cap && !quiet(h);
      const wantSigil = !!h && twoOpen;
      const wantGauntlet = !!h && h.gesture === 'siklat' && !cap && !quiet(h);
      const wantThor = !!h && h.gesture === 'shaka' && !cap && !quiet(h);
      const wantLaser = !!h && h.gesture === 'tabanca' && !cap && !quiet(h);
      const wantChaos = !!h && h.gesture === 'dortparmak' && !cap && !quiet(h);
      const wantCap = !!h && h.gesture === 'ortaparmak' && !cap && !quiet(h);

      const before = f.fire;
      f.fire = Math.max(0, Math.min(1, f.fire + (wantFire ? dt * 4.2 : -dt * 6)));
      if (before === 0 && f.fire > 0) this.sfx.ignite();
      if (h && f.fire > 0) fx.fireHand(h.pts, h.shape.size, f.fire, dt, h.vel);
      roar = Math.max(roar, f.fire);

      const sb = f.sigil;
      f.sigil = Math.max(0, Math.min(1, f.sigil + (wantSigil ? dt * 2.5 : -dt * 3)));
      if (sb === 0 && f.sigil > 0) this.sfx.sigil();
      if (h && wantSigil) {
        const s = h.shape;
        f.sigilPos = { x: s.palm.x, y: s.palm.y, r: s.size * 2.2, roll: s.roll, squash: Math.max(0.35, s.face), k: f.sigil };
      }
      if (f.sigilPos && f.sigil > 0) {
        f.sigilPos.k = f.sigil;
        sigils.push(f.sigilPos);
        fx.sigilSparks(f.sigilPos, dt);
      }

      // 🫰 Thanos 6 Sonsuzluk Taşı parıltısı
      f.gauntlet = Math.max(0, Math.min(1, f.gauntlet + (wantGauntlet ? dt * 5 : -dt * 5)));
      if (h && f.gauntlet > 0) fx.infinityGauntlet(h.pts, h.shape.size, f.gauntlet, dt);

      // 🤙 Thor Yıldırım Çağrısı
      const tb = f.thor;
      f.thor = Math.max(0, Math.min(1, f.thor + (wantThor ? dt * 6 : -dt * 6)));
      if (tb === 0 && f.thor > 0) { this.sfx.thunder(); this.lastThunder = now; }
      if (h && f.thor > 0) {
        const tHits = fx.thorLightning(h.pts, h.shape.size, h.vel, f.thor, dt);
        for (const hp of tHits) extraHits.push({ x: hp.x, y: hp.y, r: 65 });
        if (now - this.lastThunder > 1500 && Math.random() < 1.3 * dt) {
          this.sfx.thunder();
          this.lastThunder = now;
        }
      }

      // 🔫 Iron Man Repulsor Lazer Işını
      const lb = f.laser;
      f.laser = Math.max(0, Math.min(1, f.laser + (wantLaser ? dt * 8 : -dt * 7)));
      if (lb === 0 && f.laser > 0) this.sfx.laser();
      if (h && f.laser > 0) {
        const lHits = fx.ironManLaser(h.pts, h.shape.size, f.laser, dt);
        for (const hp of lHits) extraHits.push({ x: hp.x, y: hp.y, r: 42 });
      }

      // 🔮 Scarlet Witch Kızıl Kaos Büyüsü (4 parmak, başparmak avuçta)
      const chb = f.chaos;
      f.chaos = Math.max(0, Math.min(1, f.chaos + (wantChaos ? dt * 5 : -dt * 5)));
      if (chb === 0 && f.chaos > 0) this.sfx.chaos();
      if (h && f.chaos > 0) {
        const cHits = fx.scarletWitch(h.pts, h.shape.size, h.vel, f.chaos, dt);
        for (const hp of cHits) extraHits.push({ x: hp.x, y: hp.y, r: 52 });
      }

      // 🛡️ Kaptan Amerika Metalik Vibranyum Kalkanı (orta parmak açık: tut + hızlı savurunca fırlat & sektir!)
      const capB = f.cap;
      const flyingThisHand = fx.thrownCap?.handId === id;
      f.cap = Math.max(0, Math.min(1, f.cap + (wantCap && !flyingThisHand ? dt * 7.5 : -dt * 6.5)));
      if (capB === 0 && f.cap > 0) this.sfx.capShield();
      if (h && f.cap > 0 && !flyingThisHand) {
        const flickSpeed = Math.hypot(h.vel.x, h.vel.y);
        if (f.cap > 0.55 && flickSpeed > 780 && !fx.thrownCap) {
          const cx = h.pts[9].x * 0.52 + h.pts[12].x * 0.28 + h.pts[0].x * 0.20;
          const cy = h.pts[9].y * 0.52 + h.pts[12].y * 0.28 + h.pts[0].y * 0.20;
          fx.throwCaptainShield(cx, cy, h.vel.x, h.vel.y, Math.max(105, h.shape.size * 1.52), id);
          this.sfx.capThrow();
          f.cap = 0;
        } else {
          const cp = fx.captainAmericaShield(h.pts, h.shape.size, h.shape.roll, f.cap);
          extraHits.push({ x: cp.x, y: cp.y, r: Math.max(105, h.shape.size * 1.52) });
        }
      }

      // 🤟 Spider-Man: örümcek elini tutarken her 720 ms'de yeni ağ atabilsin (ilk geçişte anında atar)
      if (h && h.gesture === 'orumcek' && !cap && !quiet(h) && now - f.lastWeb > 720) {
        const hit = fx.shootWeb(h.pts, h.shape.size);
        this.sfx.webThwip();
        f.lastWeb = now;
        extraHits.push({ x: hit.x, y: hit.y, r: Math.max(85, h.shape.size * 1.1) });
      }

      if (!h && f.fire === 0 && f.sigil === 0 && f.gauntlet === 0 && f.thor === 0 && f.laser === 0 && f.chaos === 0 && f.cap === 0) {
        this.hfx.delete(id);
      }
    }
    this.sfx.setRoar(roar);

    // Fırlatılmış Kaptan Amerika kalkanının duvar sekmeleri ve ele bumerang dönüşü
    if (fx.thrownCap) {
      const owner = this.hands.get(fx.thrownCap.handId) ?? live[0];
      const hit = fx.stepThrownCap(
        dt,
        owner ? owner.shape.palm : null,
        () => this.sfx.capBounce(),
        () => this.sfx.capShield(),
      );
      if (hit) extraHits.push(hit);
    }

    // 3) Gezegen: çimdikle oluştur/tut, iki çimdikle ger, bırakınca süzülür, hızlı bırakınca fırlar
    let pl = fx.planet;
    if (pinching.length === 2 && pl) {
      const [a, b] = pinching;
      pl.held = true;
      this.heldBy = 'both';
      pl.tx = (a.shape.pinchPt.x + b.shape.pinchPt.x) / 2;
      pl.ty = (a.shape.pinchPt.y + b.shape.pinchPt.y) / 2;
      pl.tr = Math.max(30, Math.min(Math.min(fx.W, fx.H) * 0.42, dist(a.shape.pinchPt, b.shape.pinchPt) * 0.36));
      // İki elin arasındaki çizgi eğilince halka da eğilir (soldaki elden sağdakine)
      const [l, r] = a.shape.pinchPt.x < b.shape.pinchPt.x ? [a, b] : [b, a];
      pl.roll = -0.25 + Math.atan2(r.shape.pinchPt.y - l.shape.pinchPt.y, r.shape.pinchPt.x - l.shape.pinchPt.x) * 0.8;
    } else if (pinching.length >= 1) {
      const h = pinching.find(x => x.id === this.heldBy) ?? pinching[0];
      if (!pl && now - this.lastBoom > 600) {
        pl = fx.planet = new Planet(h.shape.pinchPt.x, h.shape.pinchPt.y - h.shape.size * 0.15, Math.max(46, h.shape.size * 0.72), now, this.nextTur());
        this.sfx.form();
      }
      if (pl) {
        pl.held = true;
        this.heldBy = h.id;
        pl.tx = h.shape.pinchPt.x;
        pl.ty = h.shape.pinchPt.y - h.shape.size * 0.15;
        pl.roll = -0.25 + h.shape.roll * 0.8;
        pl.spin = 0.6 + Math.max(-2, Math.min(2, h.vel.x * 0.003));
        this.planetVel = { ...h.vel };
      }
    } else if (pl && pl.held) {
      pl.held = false;
      this.heldBy = null;
      // Fırlat: el hızlı hareket ederken bırakıldıysa gezegen o yöne uçar
      if (Math.hypot(this.planetVel.x, this.planetVel.y) < 850) this.planetVel = { x: 0, y: 0 };
    }
    if (pl && !pl.held && (this.planetVel.x || this.planetVel.y)) {
      pl.tx += this.planetVel.x * dt; pl.ty += this.planetVel.y * dt;
      pl.x = pl.tx; pl.y = pl.ty;
      const off = pl.x < -pl.r * 3 || pl.x > fx.W + pl.r * 3 || pl.y < -pl.r * 3 || pl.y > fx.H + pl.r * 3;
      if (off) { fx.planet = null; this.planetVel = { x: 0, y: 0 }; }
    }
    fx.dust(dt);

    // 4) Şimşek, ışık izi ve Hedef Avı mini-oyunu
    if (twoPoint) {
      fx.lightning(both![0].pts[8], both![1].pts[8], 1);
      this.sfx.setCrackle(1);
    }
    for (const h of live) fx.trail(h.id, A.iz && h.gesture === 'isaret' && !twoPoint && !cap && !lib?.zone.has(h.id) ? h.pts[8] : null, now);
    if (A.hedefAvi) {
      const vuruslar: (P & { r: number })[] = [...extraHits];
      for (const h of live) {
        vuruslar.push({ x: h.pts[8].x, y: h.pts[8].y, r: 32 });
        if (h.gesture === 'acik') {
          vuruslar.push({ x: h.shape.palm.x, y: h.shape.palm.y, r: h.shape.size * 0.78 });
          if (A.efektStil === 'plazma') {
            const dx = h.pts[12].x - h.pts[0].x, dy = h.pts[12].y - h.pts[0].y;
            const len = Math.hypot(dx, dy) || 1;
            const cx = h.pts[9].x * 0.6 + h.pts[0].x * 0.4, cy = h.pts[9].y * 0.6 + h.pts[0].y * 0.4;
            for (const f of [1.2, 2.2, 3.1]) vuruslar.push({ x: cx + (dx / len) * h.shape.size * f, y: cy + (dy / len) * h.shape.size * f, r: 34 });
          }
        }
      }
      if (now - this.lastBoom < 260) {
        for (const h of live) vuruslar.push({ x: h.shape.palm.x, y: h.shape.palm.y, r: h.shape.size * 3.8 });
      }
      if (now - this.lastSnap < 320) {
        vuruslar.push({ x: fx.W / 2, y: fx.H / 2, r: Math.max(fx.W, fx.H) });
      }
      if (fx.hedefGuncelle(dt, now, vuruslar)) this.sfx.confirm();
    }

    // 5) Basılı tutma kontrolleri
    this.holds = lib?.holds ?? [];
    for (const h of cap || !A.kontroller ? [] : live) {
      const f = this.fxOf(h.id);
      const k = KONTROLLER.find(c => c.jest === h.gesture);
      if (!k || (h.gesture === 'yumruk' && (fx.planet?.held || crossedArms || live.length === 2))) { f.holdDone = 0; continue; }
      const p = Math.max(0, (now - h.since - 220) / k.sure); // ilk 220 ms halka görünmez: geçiş jestleri tetiklemesin
      if (p <= 0) continue;
      const fired = f.holdFired === h.since;
      if (!fired && p >= 1) {
        f.holdFired = h.since;
        f.holdDone = 0;
        this.sfx.confirm();
        fx.confirmBurst(h.shape.palm.x, h.shape.palm.y, h.shape.size * 1.25);
        this.onAction(k);
      }
      if (fired) f.holdDone = Math.min(1, f.holdDone + dt * 3);
      else if (Math.floor(p * 8) !== f.holdTick) { f.holdTick = Math.floor(p * 8); this.sfx.tick(p); }
      if (!fired || f.holdDone < 1) this.holds.push({ x: h.shape.palm.x, y: h.shape.palm.y, r: h.shape.size * 1.25, p: Math.min(1, p), label: k.ad, done: fired ? f.holdDone : 0 });
    }

    // 6) Çiz
    fx.render(dt, now, sigils, this.holds);
    if (this.debug) for (const h of live) fx.skeleton(h.pts, `${h.id} · ${h.gesture}`);

    const mode = lib?.mode
      ? lib.mode
      : A.hedefAvi
        ? `hedef avı · ${fx.skor}`
        : crossedArms
          ? '🛡️ wakanda kalkanı'
          : live.some(h => h.gesture === 'orumcek')
            ? '🕸️ spider-man ağ'
            : live.some(h => h.gesture === 'siklat')
                ? '🫰 sonsuzluk eldiveni'
                : live.some(h => h.gesture === 'shaka')
                  ? '🤙 thor yıldırımı'
                  : live.some(h => h.gesture === 'tabanca')
                    ? '🔫 iron man lazer'
                    : live.some(h => h.gesture === 'dortparmak')
                      ? '🔮 scarlet witch'
                      : live.some(h => h.gesture === 'ortaparmak')
                        ? '🛡️ kaptan amerika'
                        : fx.planet
                        ? (fx.planet.held ? 'gezegen' : 'gezegen · serbest')
                        : twoOpen
                          ? 'dr. strange mühür'
                          : twoPoint
                            ? 'şimşek'
                            : live.some(h => h.gesture === 'acik')
                              ? A.efektStil
                              : live.length
                                ? 'hazır'
                                : 'el bekleniyor';
    return { hands: live.map(h => ({ id: h.id, gesture: h.gesture })), mode };
  }

  /** Jest değişti: yumruk → açık = patlat, 🫰 şıklat → ayrıl = Thanos SNAP, ateş → yumruk = söndür */
  private onGestureChange(h: TrackedHand, now: number) {
    const f = this.fxOf(h.id);
    if (this.mode !== 'buyu') { this.space?.onGesture(h, now); return; }
    if (this.captured) return; // kitap açıkken yumruk → açık patlatmaz

    // 🫰💥 Thanos Parmak Şıklatma (🫰 → başka bir açık/işaret pozuna geçiş!)
    if (h.prevGesture === 'siklat' && h.gesture !== 'siklat' && h.gesture !== 'yumruk' && now - h.lastSnapReady < 550 && now - this.lastSnap > 1100) {
      this.fx.thanosSnap(h.shape.palm.x, h.shape.palm.y, h.shape.size);
      if (this.fx.planet) {
        this.fx.explode(now);
        this.heldBy = null;
      }
      this.sfx.snap();
      this.lastSnap = now;
      return;
    }

    if (h.gesture === 'acik' && h.prevGesture === 'yumruk' && now - h.lastFist < 500) {
      // yumruğun ne kadar sürdüğü: uzun tutulduysa (sustur) patlatma
      const fistLen = h.lastFist - (h.fistSince ?? h.lastFist);
      if (fistLen < 1200 && (this.ayar.patlat || this.fx.planet)) {
        if (this.fx.planet) {
          this.fx.explode(now);
          this.heldBy = null;
        } else {
          this.fx.shockwave(h.shape.palm.x, h.shape.palm.y, h.shape.size * 0.8);
        }
        this.sfx.boom();
        this.lastBoom = now;
        f.fire = 0.01; // patlamadan sonra alev hemen geri gelir (ignite sesi çalmaz)
      }
    }
    if (h.gesture === 'yumruk') {
      h.fistSince = now;
      if (f.fire > 0.3) { this.fx.douse(h.pts, h.shape.size); this.sfx.douse(); }
    }
  }
}
