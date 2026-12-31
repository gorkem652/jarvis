// 🦾 Tony Stark Malibu Atölyesi · Yüksek Detaylı PBR & Hologram 3B Parçalama Modelleri
// 6 özel heykel/CAD 3B model: Mark LXXXV Kask, Ark Reaktörü, Jet Turbofan, Anatomik Kalp, DNA Sarmalı, Çift Turbo V8 Motor.
// 3 görsel mod: Gerçek Metal (PBR Clearcoat + IBL), Fresnel Hologram (Stark Blueprint) ve X-Ray (İç Kesit).
import * as THREE from 'three';

export type StarkModelId = 'kask' | 'reaktor' | 'jet' | 'kalp' | 'dna' | 'v8';
export type RenderStyle = 'metal' | 'holo' | 'xray';

export interface StarkPartMeta {
  id: string;
  ad: string;
  gorev: string;
  metrik: string;
  group: THREE.Group;
  basePos: THREE.Vector3;
  explodeVec: THREE.Vector3;
  animate?: (t: number) => void;
}

export interface StarkModelDef {
  id: StarkModelId;
  ikon: string;
  ad: string;
  alt: string;
}

export const STARK_MODELS: StarkModelDef[] = [
  { id: 'kask', ikon: '🦾', ad: 'Mark LXXXV Kask', alt: 'Altın-Titanyum Alaşım · Nanotek Zırh & HUD' },
  { id: 'reaktor', ikon: '⚡', ad: 'Ark Reaktörü', alt: 'Yeni Element Plazma Çekirdek · 8.0 GJ/sn' },
  { id: 'jet', ikon: '🔥', ad: 'Jet Turbofan', alt: '22 Kanatlı Süpersonik Çift Şaftlı Motor' },
  { id: 'kalp', ikon: '❤️', ad: 'Anatomik Kalp', alt: '4 Odacık · Koroner Damar Ağı · Çift Nabız' },
  { id: 'dna', ikon: '🧬', ad: 'DNA Çift Sarmalı', alt: 'Sürekli Fosfat Omurga · A=T & G≡C Bağları' },
  { id: 'v8', ikon: '🚀', ad: 'Çift Turbo V8', alt: '90° Krank-Piston Senkronu · Dönen Turbolar' },
];

interface MatOpts {
  emissive?: number;
  emInt?: number;
  metal?: number;
  rough?: number;
  clearcoat?: number;
  opacity?: number;
  wireColor?: number;
  forceGlow?: boolean;
  doubleSide?: boolean;
}

function makeMat(color: number, style: RenderStyle, opts?: MatOpts): THREE.Material {
  if (opts?.forceGlow) {
    return new THREE.MeshStandardMaterial({
      color,
      emissive: opts.emissive ?? color,
      emissiveIntensity: opts.emInt ?? 2.2,
      roughness: 0.15,
      metalness: 0.1,
      transparent: opts.opacity !== undefined,
      opacity: opts.opacity ?? 1,
      side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
  }
  if (style === 'holo') {
    const holoColor = opts?.wireColor ?? (color === 0x9e1218 || color === 0x8f0d16 ? 0x38bdf8 : color);
    return new THREE.MeshPhysicalMaterial({
      color: holoColor,
      emissive: opts?.emissive ?? holoColor,
      emissiveIntensity: Math.max(0.55, opts?.emInt ?? 0.65),
      metalness: 0.15,
      roughness: 0.18,
      transparent: true,
      opacity: opts?.opacity ?? 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  if (style === 'xray') {
    return new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.42,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emInt ?? 0,
    metalness: opts?.metal ?? 0.88,
    roughness: opts?.rough ?? 0.22,
    clearcoat: opts?.clearcoat ?? 0.65,
    clearcoatRoughness: 0.14,
    transparent: opts?.opacity !== undefined && opts.opacity < 1,
    opacity: opts?.opacity ?? 1,
    side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  color: number,
  style: RenderStyle,
  partId: string,
  opts?: MatOpts,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, makeMat(color, style, opts));
  m.userData.partId = partId;
  parent.add(m);

  if (style === 'holo' || style === 'xray') {
    const threshold = style === 'xray' ? 18 : 24;
    const edges = new THREE.EdgesGeometry(geo, threshold);
    const edgeColor = style === 'xray' ? 0x5ef2ff : (opts?.wireColor ?? (opts?.forceGlow ? color : 0x5ef2ff));
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: style === 'xray' ? 0.55 : 0.88,
      }),
    );
    line.userData.partId = partId;
    m.add(line);
  }
  return m;
}

/** 2B şekli pahlı 3B levhaya çevirir (zırh plakaları & vizörler için) */
function bevelShape(pts: [number, number][], depth: number, bevel = 0.04): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.center();
  return geo;
}

export function buildStarkModel(id: StarkModelId, style: RenderStyle): { root: THREE.Group; parts: StarkPartMeta[] } {
  const root = new THREE.Group();
  const parts: StarkPartMeta[] = [];

  const part = (
    pid: string,
    ad: string,
    gorev: string,
    metrik: string,
    basePos: [number, number, number],
    explodeVec: [number, number, number],
    build: (g: THREE.Group) => ((t: number) => void) | void,
  ) => {
    const g = new THREE.Group();
    g.position.set(...basePos);
    g.userData.partId = pid;
    const animate = build(g) || undefined;
    root.add(g);
    parts.push({
      id: pid,
      ad,
      gorev,
      metrik,
      group: g,
      basePos: new THREE.Vector3(...basePos),
      explodeVec: new THREE.Vector3(...explodeVec),
      animate,
    });
  };

  // ════════════════════════════════════════════════════════════════
  // 1. 🦾 MARK LXXXV / MARK VI IRON MAN KASKI (Heykelsi Zırh Geometrisi)
  // ════════════════════════════════════════════════════════════════
  if (id === 'kask') {
    const gold = style === 'holo' ? 0xf5c86b : 0xdca843;
    const crimson = style === 'holo' ? 0x38bdf8 : 0x8f0d16;
    const darkTi = 0x1e2532;
    const cyan = 0x67f5ff;

    part('yuz', 'Altın-Titanyum Yüz Maskesi', 'Keskin açılı balistik yüz plakası; mikro nanotek menteşelerle 0.35 saniyede kask üstüne katlanır.', 'Alaşım: Au-Ti · 4.2 mm', [0, 0.04, 0.68], [0, 0.32, 1.95], g => {
      // İkonik keskin Iron Man maskesi silüeti
      const maskGeo = bevelShape([
        [-0.36, 0.72], [-0.14, 0.56], [0.14, 0.56], [0.36, 0.72],
        [0.58, 0.42], [0.64, 0.06], [0.54, -0.34], [0.30, -0.66],
        [0.14, -0.74], [-0.14, -0.74], [-0.30, -0.66], [-0.54, -0.34],
        [-0.64, 0.06], [-0.58, 0.42],
      ], 0.14, 0.045);
      // Hafif kavis ver (düz levha gibi durmasın)
      const pos = maskGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const curve = -(x * x) * 0.42 - (y * y) * 0.08;
        pos.setZ(i, z + curve);
      }
      maskGeo.computeVertexNormals();
      addMesh(g, maskGeo, gold, style, 'yuz', { metal: 0.94, rough: 0.18, clearcoat: 0.9, wireColor: 0xf5c86b });

      // Göz yuvaları koyu gölgelendirme oyuğu
      for (const s of [-1, 1]) {
        const sock = addMesh(g, bevelShape([[-0.22, 0.07], [0.22, 0.04], [0.19, -0.06], [-0.18, -0.05]], 0.05, 0.01), darkTi, style, 'yuz', { metal: 0.7, rough: 0.4 });
        sock.position.set(s * 0.27, 0.15, 0.07);
        sock.rotation.z = s * 0.11;
        sock.rotation.y = -s * 0.24;
      }

      // Alın merkez şeridi ve elmacık keskin hatları
      const bridge = addMesh(g, bevelShape([[-0.08, 0.36], [0.08, 0.36], [0.05, -0.18], [-0.05, -0.18]], 0.08, 0.02), gold, style, 'yuz', { metal: 0.96, rough: 0.16, wireColor: 0xf5c86b });
      bridge.position.set(0, 0.18, 0.09);

      // Ağız yarık kanalı
      const mouth = addMesh(g, new THREE.BoxGeometry(0.46, 0.045, 0.08), darkTi, style, 'yuz', { metal: 0.85, rough: 0.35 });
      mouth.position.set(0, -0.44, 0.07);
    });

    part('gozler', 'Ark Göz Vizörleri (8K AR)', 'Retinaya 240 Hz termal, radar ve Jarvis hedefleme verisi yansıtan safir-plazma lensler.', '240 Hz · 8K Optik', [0, 0.19, 0.81], [0, 0.52, 2.55], g => {
      const eyeGeo = bevelShape([[-0.20, 0.045], [0.20, 0.022], [0.17, -0.042], [-0.16, -0.032]], 0.04, 0.01);
      const eyeL = addMesh(g, eyeGeo, 0xffffff, style, 'gozler', { emissive: cyan, emInt: 3.1, forceGlow: true });
      eyeL.position.set(-0.27, 0, -0.02);
      eyeL.rotation.z = -0.11;
      eyeL.rotation.y = 0.24;
      const eyeR = addMesh(g, eyeGeo.clone(), 0xffffff, style, 'gozler', { emissive: cyan, emInt: 3.1, forceGlow: true });
      eyeR.position.set(0.27, 0, -0.02);
      eyeR.rotation.z = 0.11;
      eyeR.rotation.y = -0.24;

      // Arka optik projektör mercekleri
      for (const s of [-1, 1]) {
        const lens = addMesh(g, new THREE.CylinderGeometry(0.08, 0.11, 0.14, 16), darkTi, style, 'gozler', { metal: 0.9, rough: 0.2 });
        lens.rotation.x = Math.PI / 2;
        lens.position.set(s * 0.26, 0, -0.14);
      }

      return t => {
        const pulse = 2.6 + Math.sin(t * 4.5) * 0.55;
        (eyeL.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
        (eyeR.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse;
      };
    });

    part('kubbe', 'Üst Balistik Kubbe & Tepe Sırtı', 'Kızıl titanyum-karbon ana kafa kabuğu; Mach 3.5 hava akışını yaran çift aerodinamik sırt kanadı.', 'Dayanım: 1.8 GPa', [0, 0.42, -0.08], [0, 1.75, -0.25], g => {
      // Heykelsi üst kubbe
      const dome = addMesh(g, new THREE.SphereGeometry(0.96, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), crimson, style, 'kubbe', { metal: 0.9, rough: 0.18, clearcoat: 1.0 });
      dome.scale.set(0.88, 1.06, 1.12);

      // Merkez aerodinamik tepe kanadı
      const ridge = addMesh(g, bevelShape([[-0.12, 0], [0.12, 0], [0.07, 0.22], [-0.07, 0.22]], 1.48, 0.03), crimson, style, 'kubbe', { metal: 0.92, rough: 0.16, clearcoat: 1.0 });
      ridge.position.set(0, 0.88, -0.08);
      ridge.rotation.x = 0.08;

      // Şakak altın süs şeritleri
      for (const s of [-1, 1]) {
        const trim = addMesh(g, new THREE.BoxGeometry(0.08, 0.24, 1.05), gold, style, 'kubbe', { metal: 0.95, rough: 0.16, wireColor: 0xf5c86b });
        trim.position.set(s * 0.62, 0.52, -0.06);
        trim.rotation.z = -s * 0.48;
      }
    });

    part('cene', 'Çene Kilidi & Basınç Mührü', 'Yüksek irtifa atmosfer kilidi, hava filtresi ve Jarvis şifreli mikrofon dizisi.', 'Basınç: 101 kPa', [0, -0.78, 0.22], [0, -1.65, 1.15], g => {
      const chin = addMesh(g, bevelShape([
        [-0.48, 0.24], [0.48, 0.24], [0.36, -0.22], [0.16, -0.32], [-0.16, -0.32], [-0.36, -0.22],
      ], 0.55, 0.045), crimson, style, 'cene', { metal: 0.9, rough: 0.18, clearcoat: 1.0 });
      chin.rotation.x = 0.22;

      // Çene ucu altın zırh parçası
      const chinGold = addMesh(g, bevelShape([[-0.22, 0.12], [0.22, 0.12], [0.14, -0.14], [-0.14, -0.14]], 0.12, 0.025), gold, style, 'cene', { metal: 0.95, rough: 0.16, wireColor: 0xf5c86b });
      chinGold.position.set(0, -0.06, 0.28);
      chinGold.rotation.x = 0.2;

      // Yan çene yanak zırhları
      for (const s of [-1, 1]) {
        const jawSide = addMesh(g, new THREE.BoxGeometry(0.16, 0.48, 0.72), crimson, style, 'cene', { metal: 0.9, rough: 0.2, clearcoat: 1.0 });
        jawSide.position.set(s * 0.64, 0.18, -0.12);
        jawSide.rotation.z = s * 0.22;
        jawSide.rotation.y = -s * 0.25;
      }
    });

    part('yanlar', 'Şakak Türbinleri & Arka Kabuk', 'Ses üstü dengeleyiciler, 360° akustik radar sensörleri ve ense zırh katmanları.', 'Mach 3.5 · 360°', [0, 0.02, -0.18], [0, 0, -1.75], g => {
      // Arka kavisli kabuk
      const occiput = addMesh(g, new THREE.SphereGeometry(0.92, 32, 20, Math.PI * 0.65, Math.PI * 1.7, Math.PI * 0.22, Math.PI * 0.62), crimson, style, 'yanlar', { metal: 0.9, rough: 0.2, clearcoat: 1.0, doubleSide: true });
      occiput.scale.set(0.9, 1.02, 1.08);
      occiput.position.set(0, 0.04, 0.02);

      // İki yan kulak mekanizması (çok katmanlı titanyum-altın disk)
      for (const s of [-1, 1]) {
        const disc = addMesh(g, new THREE.CylinderGeometry(0.36, 0.38, 0.16, 28), crimson, style, 'yanlar', { metal: 0.92, rough: 0.18, clearcoat: 1.0 });
        disc.rotation.z = Math.PI / 2;
        disc.position.set(s * 0.86, 0.0, 0.1);

        const ring = addMesh(g, new THREE.TorusGeometry(0.24, 0.045, 14, 28), gold, style, 'yanlar', { metal: 0.96, rough: 0.16, wireColor: 0xf5c86b });
        ring.rotation.y = Math.PI / 2;
        ring.position.set(s * 0.94, 0.0, 0.1);

        const hub = addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.08, 18), darkTi, style, 'yanlar', { metal: 0.9, rough: 0.28 });
        hub.rotation.z = Math.PI / 2;
        hub.position.set(s * 0.94, 0.0, 0.1);

        const led = addMesh(g, new THREE.TorusGeometry(0.11, 0.015, 8, 24), cyan, style, 'yanlar', { emissive: cyan, emInt: 2.2, forceGlow: true });
        led.rotation.y = Math.PI / 2;
        led.position.set(s * 0.985, 0.0, 0.1);
      }
    });

    part('hud', 'İç Jarvis Nöral HUD Çekirdeği', 'Jarvis yapay zekâ arayüzünü kask içinde 360° holografik katman olarak işleyen optik jiroskop.', 'Gecikme: 0.8 ms', [0, 0.08, 0.04], [0, 0.12, 0], g => {
      const core = addMesh(g, new THREE.IcosahedronGeometry(0.26, 1), cyan, style, 'hud', { emissive: cyan, emInt: 2.4, forceGlow: true });
      const r1 = addMesh(g, new THREE.TorusGeometry(0.46, 0.022, 12, 48), 0xf5c86b, style, 'hud', { emissive: 0xf5c86b, emInt: 1.5, forceGlow: true });
      const r2 = addMesh(g, new THREE.TorusGeometry(0.58, 0.018, 12, 48), cyan, style, 'hud', { emissive: cyan, emInt: 1.6, forceGlow: true });
      r1.rotation.x = Math.PI / 2.3;
      r2.rotation.y = Math.PI / 3;
      return t => {
        core.rotation.y = t * 1.4;
        core.rotation.x = t * 0.7;
        r1.rotation.z = -t * 1.8;
        r2.rotation.x = t * 1.2;
      };
    });

  // ════════════════════════════════════════════════════════════════
  // 2. ⚡ MARK VI ÜÇGEN ARK REAKTÖRÜ (Çok Katmanlı Plazma + Bakır Bobinler)
  // ════════════════════════════════════════════════════════════════
  } else if (id === 'reaktor') {
    const cyan = 0x5ef2ff;
    const copper = style === 'holo' ? 0xf5b35d : 0xc96e32;
    const ti = style === 'holo' ? 0x7dd3fc : 0x8a95a5;
    const darkSteel = 0x222936;
    const gold = 0xe4b85e;

    part('cekirdek', 'Yeni Element Üçgen Çekirdek', 'Sıfır paladyum zehirlenmesiyle saniyede 8 gigajoule temiz plazma enerjisi üreten prizma çekirdek.', 'Çıkış: 8.0 GJ/sn', [0, 0, 0.22], [0, 0, 2.15], g => {
      // Yuvarlatılmış üçgen dış çerçeve
      const triPts: [number, number][] = [
        [0, -0.78], [0.76, 0.50], [-0.76, 0.50],
      ];
      const triFrame = addMesh(g, bevelShape(triPts, 0.16, 0.05), ti, style, 'cekirdek', { metal: 0.96, rough: 0.18 });
      triFrame.position.z = -0.02;

      const innerCore = addMesh(g, bevelShape([[0, -0.52], [0.50, 0.34], [-0.50, 0.34]], 0.18, 0.04), 0xffffff, style, 'cekirdek', { emissive: cyan, emInt: 3.4, forceGlow: true });
      innerCore.position.z = 0.03;

      const spinRing = addMesh(g, new THREE.TorusGeometry(0.24, 0.028, 12, 36), cyan, style, 'cekirdek', { emissive: 0x93ffff, emInt: 2.8, forceGlow: true });
      spinRing.position.z = 0.15;

      return t => {
        spinRing.rotation.z = t * 2.2;
        const p = 1 + 0.04 * Math.sin(t * 6);
        innerCore.scale.set(p, p, 1);
      };
    });

    part('bobinler', '10 Bakır Toroidal İndüksiyon Bobini', 'Yüksek akımlı plazmayı 42 Tesla manyetik kafes içine hapseden 10 ayrı sarımlı bakır bobin bloğu.', '10 Sarım · 42 Tesla', [0, 0, 0.02], [0, 0, 0.95], g => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const grp = new THREE.Group();
        grp.position.set(Math.cos(a) * 1.06, Math.sin(a) * 1.06, 0);
        grp.rotation.z = a;
        // Bakır sarım katmanları
        for (let w = -2; w <= 2; w++) {
          const turn = addMesh(grp, new THREE.TorusGeometry(0.18, 0.028, 10, 20), copper, style, 'bobinler', { metal: 0.95, rough: 0.22, wireColor: 0xf5b35d });
          turn.rotation.x = Math.PI / 2;
          turn.position.y = w * 0.055;
        }
        // Titanyum kelepçe tutucu
        const clamp = addMesh(grp, new THREE.BoxGeometry(0.42, 0.11, 0.42), darkSteel, style, 'bobinler', { metal: 0.9, rough: 0.3 });
        clamp.position.z = -0.02;
        g.add(grp);
      }
    });

    part('plazma', 'Plazma Hızlandırıcı Halka', 'İyonize partikülleri dairesel yörüngede ışık hızının %40’ına çıkaran çift süperiletken halka.', 'Plazma: 14.000 K', [0, 0, 0.05], [0, 0, -0.2], g => {
      const mainRing = addMesh(g, new THREE.TorusGeometry(1.06, 0.095, 20, 72), cyan, style, 'plazma', { emissive: cyan, emInt: 2.5, forceGlow: true });
      const innerRing = addMesh(g, new THREE.TorusGeometry(0.76, 0.028, 12, 48), 0x93ffff, style, 'plazma', { emissive: cyan, emInt: 2.0, forceGlow: true });
      const sparks = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const orb = addMesh(sparks, new THREE.SphereGeometry(0.055, 12, 12), 0xffffff, style, 'plazma', { emissive: cyan, emInt: 3.5, forceGlow: true });
        orb.position.set(Math.cos(a) * 1.06, Math.sin(a) * 1.06, 0.12);
      }
      g.add(sparks);
      return t => {
        sparks.rotation.z = t * 2.8;
        innerRing.rotation.z = -t * 1.3;
        mainRing.rotation.z = t * 0.6;
      };
    });

    part('kasa', 'İşlenmiş Titanyum Koruma Kasası', 'Radyasyon ve termal kaçağı %99.98 izole eden CNC işlenmiş 12 cıvatalı dış gövde.', 'Çap: 112 mm · CNC Ti', [0, 0, -0.22], [0, 0, -1.85], g => {
      const outer = addMesh(g, new THREE.TorusGeometry(1.42, 0.15, 20, 64), ti, style, 'kasa', { metal: 0.96, rough: 0.22, clearcoat: 0.8 });
      outer.scale.z = 1.65;
      const back = addMesh(g, new THREE.CylinderGeometry(1.38, 1.24, 0.22, 48), darkSteel, style, 'kasa', { metal: 0.92, rough: 0.32 });
      back.rotation.x = Math.PI / 2;
      back.position.z = -0.24;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const bolt = addMesh(g, new THREE.CylinderGeometry(0.048, 0.048, 0.14, 6), gold, style, 'kasa', { metal: 0.95, rough: 0.2 });
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0.16);
      }
    });

    part('difuzor', 'Safir-Kuvars Optik Difüzör', '9 Mohs sertlikte yüksek basınçlı safir lens; plazma ışığını odaklar ve darbeleri saptırır.', 'Sertlik: 9 Mohs', [0, 0, 0.46], [0, 0, 3.05], g => {
      const bezel = addMesh(g, new THREE.TorusGeometry(1.28, 0.068, 16, 64), gold, style, 'difuzor', { metal: 0.96, rough: 0.16, clearcoat: 1.0, wireColor: 0xf5c86b });
      const glass = addMesh(g, new THREE.CylinderGeometry(1.24, 1.24, 0.05, 48), 0x8beeff, style, 'difuzor', { metal: 0.1, rough: 0.05, clearcoat: 1.0, opacity: 0.24 });
      glass.rotation.x = Math.PI / 2;
      const ret = addMesh(g, new THREE.TorusGeometry(0.88, 0.015, 8, 3), cyan, style, 'difuzor', { emissive: cyan, emInt: 1.8, forceGlow: true });
      ret.rotation.z = -Math.PI / 6;
      ret.position.z = 0.04;
      bezel.position.z = 0;
    });

  // ════════════════════════════════════════════════════════════════
  // 3. 🔥 SÜPERSONİK JET TURBOFAN (22 Kıvrımlı Kanat + Mach Şok Elmasları)
  // ════════════════════════════════════════════════════════════════
  } else if (id === 'jet') {
    const ti = style === 'holo' ? 0x7dd3fc : 0x8e99a8;
    const darkTi = 0x2a3140;
    const gold = style === 'holo' ? 0xf5c86b : 0xdca843;
    const hot = 0xff6b2b;
    const plasma = 0x5ef2ff;

    part('fan', '22 Kıvrımlı Titanyum Fan Kanadı', 'Havanın %80’ini bypass kanalına iten yüksek verimli geniş kordlu karbon-titanyum ön fan.', '22 Kanat · 4.800 RPM', [-1.45, 0, 0], [-2.55, 0, 0], g => {
      const spinner = addMesh(g, new THREE.ConeGeometry(0.30, 0.78, 28), darkTi, style, 'fan', { metal: 0.92, rough: 0.2, clearcoat: 0.9 });
      spinner.rotation.z = Math.PI / 2;
      spinner.position.x = -0.18;
      const tip = addMesh(g, new THREE.ConeGeometry(0.11, 0.24, 20), gold, style, 'fan', { metal: 0.96, rough: 0.16 });
      tip.rotation.z = Math.PI / 2;
      tip.position.x = -0.46;

      const blades = new THREE.Group();
      const bladeGeo = bevelShape([[-0.03, 0], [0.03, 0], [0.08, 0.78], [-0.06, 0.78]], 0.025, 0.008);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const holder = new THREE.Group();
        holder.rotation.x = a;
        const b = addMesh(holder, bladeGeo, ti, style, 'fan', { metal: 0.94, rough: 0.2 });
        b.position.set(0, 0.56, 0);
        b.rotation.y = 0.52;
        blades.add(holder);
      }
      g.add(blades);
      return t => { blades.rotation.x = t * 5.5; };
    });

    part('kompresor', '5 Kademeli Eksenel Kompresör', 'Giren havayı 38:1 oranında sıkıştırarak yanma odasına gönderen çok kademeli titanyum rotor.', 'Basınç: 38:1 · 5 Kademe', [-0.52, 0, 0], [-1.05, 0.5, 0], g => {
      const shaft = addMesh(g, new THREE.CylinderGeometry(0.16, 0.16, 1.35, 20), gold, style, 'kompresor', { metal: 0.95, rough: 0.2 });
      shaft.rotation.z = Math.PI / 2;
      const rotor = new THREE.Group();
      for (let s = 0; s < 5; s++) {
        const r = 0.74 - s * 0.065;
        const hub = addMesh(rotor, new THREE.CylinderGeometry(r * 0.65, r * 0.65, 0.11, 24), darkTi, style, 'kompresor', { metal: 0.9, rough: 0.28 });
        hub.rotation.z = Math.PI / 2;
        hub.position.x = -0.44 + s * 0.22;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const bl = addMesh(rotor, new THREE.BoxGeometry(0.08, r * 0.55, 0.025), ti, style, 'kompresor', { metal: 0.92, rough: 0.22 });
          bl.position.set(-0.44 + s * 0.22, Math.cos(a) * (r * 0.78), Math.sin(a) * (r * 0.78));
          bl.rotation.x = a;
        }
      }
      g.add(rotor);
      return t => { rotor.rotation.x = t * 8.5; };
    });

    part('yanma', 'Halkasal Plazma Yanma Odası', '12 yakıt enjektörü ile sıkıştırılmış havayı 1.750 °C’de sürekli plazma alevine dönüştürür.', 'Sıcaklık: 1.750 °C', [0.38, 0, 0], [0.25, 0.95, 0], g => {
      const liner = addMesh(g, new THREE.CylinderGeometry(0.54, 0.58, 0.82, 28, 1, true), darkTi, style, 'yanma', { metal: 0.88, rough: 0.32, doubleSide: true });
      liner.rotation.z = Math.PI / 2;
      const fireCore = addMesh(g, new THREE.CylinderGeometry(0.46, 0.50, 0.74, 24), hot, style, 'yanma', { emissive: hot, emInt: 2.6, forceGlow: true, opacity: 0.85 });
      fireCore.rotation.z = Math.PI / 2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const inj = addMesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.24, 8), gold, style, 'yanma', { metal: 0.95, rough: 0.2 });
        inj.position.set(-0.28, Math.cos(a) * 0.56, Math.sin(a) * 0.56);
        inj.rotation.x = a;
      }
      return t => {
        const s = 1 + 0.05 * Math.sin(t * 18);
        fireCore.scale.set(1, s, s);
      };
    });

    part('turbin', 'Yüksek Basınç Inconel Türbini', 'Sıcak egzoz akışından yüksek tork üreterek tüm kompresörü ve ön fanı besler.', '16.500 RPM · Inconel', [1.18, 0, 0], [1.45, -0.45, 0], g => {
      const rotor = new THREE.Group();
      for (let st = 0; st < 2; st++) {
        const disc = addMesh(rotor, new THREE.CylinderGeometry(0.32, 0.32, 0.12, 24), gold, style, 'turbin', { metal: 0.96, rough: 0.18 });
        disc.rotation.z = Math.PI / 2;
        disc.position.x = -0.14 + st * 0.28;
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const b = addMesh(rotor, new THREE.BoxGeometry(0.09, 0.34, 0.03), gold, style, 'turbin', { metal: 0.95, rough: 0.2 });
          b.position.set(-0.14 + st * 0.28, Math.cos(a) * 0.42, Math.sin(a) * 0.42);
          b.rotation.x = a;
          b.rotation.y = -0.35;
        }
      }
      g.add(rotor);
      return t => { rotor.rotation.x = -t * 10.5; };
    });

    part('lule', 'Vektörel Art Yakıcı & Şok Elmasları', '16 hareketli karbon kanatçık ile süpersonik itkiyi yönlendiren art yakıcı egzoz lülesi.', 'İtki: 155 kN · Mach 2.4', [1.85, 0, 0], [2.75, 0, 0], g => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const flap = addMesh(g, new THREE.BoxGeometry(0.76, 0.04, 0.22), darkTi, style, 'lule', { metal: 0.92, rough: 0.26 });
        flap.position.set(0, Math.cos(a) * 0.50, Math.sin(a) * 0.50);
        flap.rotation.x = a;
        flap.rotation.z = 0.22;
      }
      const flameGroup = new THREE.Group();
      const outerPlume = addMesh(flameGroup, new THREE.ConeGeometry(0.36, 1.35, 24, 1, true), plasma, style, 'lule', { emissive: plasma, emInt: 2.2, forceGlow: true, opacity: 0.55, doubleSide: true });
      outerPlume.rotation.z = -Math.PI / 2;
      outerPlume.position.x = 0.85;
      // 3 parlak Mach şok elması
      for (let i = 0; i < 3; i++) {
        const dm = addMesh(flameGroup, new THREE.OctahedronGeometry(0.18 - i * 0.04, 0), 0xffffff, style, 'lule', { emissive: hot, emInt: 3.4, forceGlow: true });
        dm.scale.set(1.8, 0.85, 0.85);
        dm.position.x = 0.45 + i * 0.34;
      }
      g.add(flameGroup);
      return t => { flameGroup.scale.x = 0.92 + 0.16 * Math.sin(t * 24); };
    });

    part('govde', 'Kesitli Karbon-Titanyum Nacelle', 'İç mekanizmayı görünür kılan yarım kesitli aerodinamik dış motor kabuğu ve yapısal kaburgalar.', 'Karbon-Ti Kompozit', [0.02, 0, 0], [0, -1.65, 0], g => {
      // Yarım kesit dış kabuk (içindeki fan ve yanma odası anında görünsün)
      const shell = addMesh(g, new THREE.CylinderGeometry(1.06, 0.92, 2.75, 36, 1, true, Math.PI * 0.18, Math.PI * 1.45), ti, style, 'govde', { metal: 0.92, rough: 0.2, clearcoat: 0.9, doubleSide: true });
      shell.rotation.z = Math.PI / 2;
      // Parlak ön hava giriş dudağı
      const lip = addMesh(g, new THREE.TorusGeometry(1.05, 0.075, 16, 48), gold, style, 'govde', { metal: 0.96, rough: 0.16, clearcoat: 1.0 });
      lip.rotation.y = Math.PI / 2;
      lip.position.x = -1.36;
    });

  // ════════════════════════════════════════════════════════════════
  // 4. ❤️ ANATOMİK İNSAN KALBİ (Organik Odacıklar + TubeGeometry Damarlar)
  // ════════════════════════════════════════════════════════════════
  } else if (id === 'kalp') {
    const arterial = style === 'holo' ? 0xff4d6d : 0xc01d3b;
    const venous = style === 'holo' ? 0x38bdf8 : 0x2659a6;
    const tissue = style === 'holo' ? 0xff758f : 0xd93855;
    const coronary = 0x5ef2ff;

    part('sol_karincik', 'Sol Karıncık (Myokardiyum)', 'En kalın kas duvarına sahip ana pompa; oksijenli kanı 120 mmHg basınçla aorta fırlatır.', 'Basınç: 120 mmHg', [0.22, -0.34, 0.06], [1.15, -0.85, 0.55], g => {
      const m = addMesh(g, new THREE.SphereGeometry(0.76, 32, 24), arterial, style, 'sol_karincik', { metal: 0.15, rough: 0.28, clearcoat: 0.85, wireColor: 0xff5a7a });
      m.scale.set(0.84, 1.32, 0.88);
      m.rotation.z = 0.18;
      return t => {
        // Gerçekçi çift atım (lub-dub)
        const c = (t * 1.22) % 1;
        const beat = 1 + 0.085 * Math.exp(-Math.pow((c - 0.16) / 0.06, 2)) + 0.045 * Math.exp(-Math.pow((c - 0.34) / 0.07, 2));
        m.scale.set(0.84 * beat, 1.32 * beat, 0.88 * beat);
      };
    });

    part('sag_karincik', 'Sağ Karıncık', 'Oksijensiz kanı pulmoner arter üzerinden akciğerlere pompalayan ön odacık.', 'Basınç: 25 mmHg', [-0.36, -0.26, 0.24], [-1.25, -0.75, 0.75], g => {
      const m = addMesh(g, new THREE.SphereGeometry(0.62, 28, 20), venous, style, 'sag_karincik', { metal: 0.15, rough: 0.28, clearcoat: 0.85 });
      m.scale.set(0.88, 1.18, 0.82);
      m.rotation.z = -0.15;
    });

    part('kulakciklar', 'Sol & Sağ Kulakçıklar', 'Akciğerden ve vücuttan dönen kanı toplayıp kapakçıklardan karıncıklara aktarır.', '72 Atım/dk · Sinüs', [-0.04, 0.44, -0.06], [0, 0.95, -0.95], g => {
      const l = addMesh(g, new THREE.SphereGeometry(0.46, 24, 18), tissue, style, 'kulakciklar', { metal: 0.15, rough: 0.26, clearcoat: 0.85, wireColor: 0xff758f });
      l.position.set(0.38, 0, -0.12);
      const r = addMesh(g, new THREE.SphereGeometry(0.48, 24, 18), venous, style, 'kulakciklar', { metal: 0.15, rough: 0.26, clearcoat: 0.85 });
      r.position.set(-0.44, 0.06, 0.04);
    });

    part('aort', 'Aort Kemeri & Şahdamarı Dalları', 'Vücudun en büyük atardamarı; beyin, kollar ve tüm organlara oksijenli kan dağıtır.', 'Çap: 28 mm · 5.2 L/dk', [0.06, 0.86, 0], [0.55, 1.85, 0.3], g => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.08, -0.35, 0.05),
        new THREE.Vector3(0.02, 0.22, 0.06),
        new THREE.Vector3(0.18, 0.56, 0),
        new THREE.Vector3(0.42, 0.38, -0.18),
        new THREE.Vector3(0.34, -0.35, -0.34),
      ]);
      addMesh(g, new THREE.TubeGeometry(curve, 36, 0.17, 16, false), arterial, style, 'aort', { metal: 0.18, rough: 0.26, clearcoat: 0.85, wireColor: 0xff4d6d });
      for (let i = 0; i < 3; i++) {
        const brCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.04 + i * 0.14, 0.46 + (i === 1 ? 0.06 : 0), -i * 0.04),
          new THREE.Vector3(-0.02 + i * 0.18, 0.92, -i * 0.06),
        ]);
        addMesh(g, new THREE.TubeGeometry(brCurve, 12, 0.055, 10, false), arterial, style, 'aort', { metal: 0.18, rough: 0.26, clearcoat: 0.85 });
      }
    });

    part('pulmoner', 'Pulmoner Arter & Ana Toplardamarlar', 'Akciğer gaz değişimi için çift yönlü yüksek debili ana damar bağlantı ağı.', 'Akış: %100 Debi', [-0.40, 0.58, 0.26], [-1.35, 1.35, 0.85], g => {
      const pa = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.12, -0.45, 0.12),
        new THREE.Vector3(-0.04, 0.06, 0.16),
        new THREE.Vector3(-0.46, 0.28, 0.06),
      ]);
      addMesh(g, new THREE.TubeGeometry(pa, 24, 0.14, 14, false), venous, style, 'pulmoner', { metal: 0.18, rough: 0.26, clearcoat: 0.85 });
      const vc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36, -0.95, -0.22),
        new THREE.Vector3(-0.38, 0.05, -0.18),
        new THREE.Vector3(-0.34, 0.88, -0.16),
      ]);
      addMesh(g, new THREE.TubeGeometry(vc, 24, 0.13, 14, false), venous, style, 'pulmoner', { metal: 0.18, rough: 0.26, clearcoat: 0.85 });
    });

    part('koroner', 'Koroner Damar & Elektrik İletim Ağı', 'Kalp kasını besleyen koroner damarlar ve SA/AV düğümlerinin canlı elektriksel nabız dalgası.', 'EKG: 72 BPM · Canlı', [0, -0.15, 0.68], [0, -0.15, 1.95], g => {
      const c1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.1, 0.55, 0.05),
        new THREE.Vector3(-0.06, 0.12, 0.16),
        new THREE.Vector3(0.12, -0.32, 0.14),
        new THREE.Vector3(0.28, -0.78, 0.02),
      ]);
      const c2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.04, 0.14, 0.16),
        new THREE.Vector3(-0.38, -0.16, 0.10),
        new THREE.Vector3(-0.46, -0.58, -0.02),
      ]);
      const t1 = addMesh(g, new THREE.TubeGeometry(c1, 28, 0.032, 10, false), coronary, style, 'koroner', { emissive: coronary, emInt: 2.2, forceGlow: true });
      const t2 = addMesh(g, new THREE.TubeGeometry(c2, 20, 0.026, 10, false), 0xff4d6d, style, 'koroner', { emissive: 0xff4d6d, emInt: 2.0, forceGlow: true });
      return t => {
        const glow = 1.6 + Math.abs(Math.sin(t * 3.8)) * 1.4;
        (t1.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
        (t2.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
      };
    });

  // ════════════════════════════════════════════════════════════════
  // 5. 🧬 DNA ÇİFT SARMALI (Sürekli TubeGeometry Omurga + Parlak Bazlar)
  // ════════════════════════════════════════════════════════════════
  } else if (id === 'dna') {
    const strandA = 0x5ef2ff;
    const strandB = 0xf5c86b;
    const baseAT = 0xff4d6d;
    const baseGC = 0x4ade80;
    const N = 22;

    const helixPoints = (phase: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const a = u * Math.PI * 3.1 + phase;
        const y = (u - 0.5) * 3.9;
        pts.push(new THREE.Vector3(Math.cos(a) * 0.86, y, Math.sin(a) * 0.86));
      }
      return new THREE.CatmullRomCurve3(pts);
    };

    part('omurga1', 'Şeker-Fosfat Omurgası (5′→3′)', 'Deoksiriboz şeker ve fosfat gruplarından oluşan kesintisiz genetik taşıyıcı sarmal.', 'Adım: 3.4 nm', [0, 0, 0], [-1.55, 0, 0.65], g => {
      const curve = helixPoints(0);
      addMesh(g, new THREE.TubeGeometry(curve, 96, 0.068, 14, false), strandA, style, 'omurga1', { emissive: strandA, emInt: style === 'metal' ? 0.55 : 1.4, metal: 0.6, rough: 0.2, clearcoat: 1.0 });
      for (let i = 0; i < N; i++) {
        const pt = curve.getPoint(i / (N - 1));
        const ph = addMesh(g, new THREE.SphereGeometry(0.105, 16, 12), 0xffffff, style, 'omurga1', { emissive: strandA, emInt: 2.1, forceGlow: true });
        ph.position.copy(pt);
      }
    });

    part('omurga2', 'Tamamlayıcı Omurga (3′→5′)', 'Antiparalel ikinci omurga; DNA replikasyonu ve transkripsiyonda kalıp zincir görevi görür.', 'Çap: 2.0 nm', [0, 0, 0], [1.55, 0, -0.65], g => {
      const curve = helixPoints(Math.PI);
      addMesh(g, new THREE.TubeGeometry(curve, 96, 0.068, 14, false), strandB, style, 'omurga2', { emissive: strandB, emInt: style === 'metal' ? 0.55 : 1.4, metal: 0.75, rough: 0.2, clearcoat: 1.0, wireColor: strandB });
      for (let i = 0; i < N; i++) {
        const pt = curve.getPoint(i / (N - 1));
        const ph = addMesh(g, new THREE.SphereGeometry(0.105, 16, 12), 0xfff5d6, style, 'omurga2', { emissive: strandB, emInt: 2.0, forceGlow: true });
        ph.position.copy(pt);
      }
    });

    part('at', 'Adenin – Timin (A=T) Baz Çiftleri', 'İkili hidrojen bağıyla kenetlenen pürin–pirimidin genetik kod basamakları.', '2 Hidrojen Bağı', [0, 0, 0], [0, 0.65, 1.45], g => {
      const cA = helixPoints(0);
      const cB = helixPoints(Math.PI);
      for (let i = 0; i < N; i += 2) {
        const u = i / (N - 1);
        const p1 = cA.getPoint(u);
        const p2 = cB.getPoint(u);
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const dir = p2.clone().sub(p1);
        const len = dir.length();
        const bar = addMesh(g, new THREE.CylinderGeometry(0.044, 0.044, len * 0.92, 12), baseAT, style, 'at', { emissive: baseAT, emInt: 1.4, forceGlow: style !== 'metal', metal: 0.5, rough: 0.2 });
        bar.position.copy(mid);
        bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        const bond = addMesh(g, new THREE.OctahedronGeometry(0.075, 0), 0xffffff, style, 'at', { emissive: baseAT, emInt: 2.6, forceGlow: true });
        bond.position.copy(mid);
      }
    });

    part('gc', 'Guanin – Sitozin (G≡C) Baz Çiftleri', 'Üçlü hidrojen bağı sayesinde sarmala ekstra termal ve yapısal kararlılık kazandırır.', '3 Hidrojen Bağı', [0, 0, 0], [0, -0.65, -1.45], g => {
      const cA = helixPoints(0);
      const cB = helixPoints(Math.PI);
      for (let i = 1; i < N; i += 2) {
        const u = i / (N - 1);
        const p1 = cA.getPoint(u);
        const p2 = cB.getPoint(u);
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const dir = p2.clone().sub(p1);
        const len = dir.length();
        const bar = addMesh(g, new THREE.CylinderGeometry(0.044, 0.044, len * 0.92, 12), baseGC, style, 'gc', { emissive: baseGC, emInt: 1.4, forceGlow: style !== 'metal', metal: 0.5, rough: 0.2 });
        bar.position.copy(mid);
        bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        const bond = addMesh(g, new THREE.OctahedronGeometry(0.075, 0), 0xffffff, style, 'gc', { emissive: baseGC, emInt: 2.6, forceGlow: true });
        bond.position.copy(mid);
      }
    });

  // ════════════════════════════════════════════════════════════════
  // 6. 🚀 90° ÇİFT TURBO V8 MOTOR (Senkron Krank + Pistonlar + Turbolar)
  // ════════════════════════════════════════════════════════════════
  } else {
    const alu = style === 'holo' ? 0x7dd3fc : 0x9aa4b2;
    const darkCast = 0x252c38;
    const gold = style === 'holo' ? 0xf5c86b : 0xdca843;
    const crimson = style === 'holo' ? 0xff5a6e : 0xb81824;
    const hot = 0xff6b2b;

    part('blok', '90° Alüminyum V8 Blok & Karter', '8 silindiri 90 derecelik V açısında taşıyan CNC döküm blok ve alt yağ karteri.', '4.0L BiTurbo · Al-Si', [0, -0.22, 0], [0, -1.45, 0], g => {
      const sump = addMesh(g, new THREE.BoxGeometry(1.08, 0.52, 2.32), darkCast, style, 'blok', { metal: 0.88, rough: 0.34 });
      sump.position.y = -0.36;
      // 8 yarı-şeffaf silindir gömleği + soğutma kanatçıkları
      for (const s of [-1, 1]) {
        const bank = addMesh(g, new THREE.BoxGeometry(0.64, 0.86, 2.24), alu, style, 'blok', { metal: 0.9, rough: 0.24, opacity: style === 'metal' ? 0.34 : 0.24 });
        bank.position.set(s * 0.56, 0.28, 0);
        bank.rotation.z = -s * 0.72;
        for (let i = 0; i < 4; i++) {
          const liner = addMesh(g, new THREE.CylinderGeometry(0.21, 0.21, 0.82, 20, 1, true), alu, style, 'blok', { metal: 0.95, rough: 0.16, doubleSide: true });
          liner.position.set(s * 0.56, 0.28, -0.78 + i * 0.52);
          liner.rotation.z = -s * 0.72;
        }
      }
    });

    part('pistonlar', 'Krank Mili + 8 Dövme Piston', 'Krank miline bağlı 8 dövme titanyum piston ve biyel kolu; 9.000 RPM’de gerçek faz açısıyla çalışır.', '9.000 RPM · 780 HP', [0, 0.12, 0], [0, 1.55, 0], g => {
      const crank = new THREE.Group();
      crank.position.set(0, -0.32, 0);
      const shaft = addMesh(crank, new THREE.CylinderGeometry(0.11, 0.11, 2.55, 20), gold, style, 'pistonlar', { metal: 0.96, rough: 0.18 });
      shaft.rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const cw = addMesh(crank, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16, 1, false, 0, Math.PI), darkCast, style, 'pistonlar', { metal: 0.9, rough: 0.28 });
        cw.rotation.x = Math.PI / 2;
        cw.rotation.z = i * (Math.PI / 2);
        cw.position.z = -0.78 + i * 0.52;
      }
      // Ön kasnak
      const pulley = addMesh(crank, new THREE.CylinderGeometry(0.32, 0.32, 0.12, 28), crimson, style, 'pistonlar', { metal: 0.92, rough: 0.2, clearcoat: 0.9 });
      pulley.rotation.x = Math.PI / 2;
      pulley.position.z = 1.32;
      g.add(crank);

      const pistons: { head: THREE.Mesh; rod: THREE.Mesh; s: number; phase: number; z: number }[] = [];
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          const z = -0.78 + i * 0.52;
          const head = addMesh(g, new THREE.CylinderGeometry(0.175, 0.175, 0.26, 20), gold, style, 'pistonlar', { metal: 0.96, rough: 0.16, wireColor: 0xf5c86b });
          head.rotation.z = -s * 0.72;
          const rod = addMesh(g, new THREE.BoxGeometry(0.055, 0.56, 0.06), alu, style, 'pistonlar', { metal: 0.92, rough: 0.22 });
          rod.rotation.z = -s * 0.72;
          pistons.push({ head, rod, s, phase: i * 1.57 + (s > 0 ? 0.78 : 0), z });
        }
      }
      return t => {
        const ang = t * 9.5;
        crank.rotation.z = ang;
        for (const p of pistons) {
          const stroke = Math.sin(ang + p.phase) * 0.18;
          const dist = 0.66 + stroke;
          const bx = p.s * dist * 0.66;
          const by = -0.22 + dist * 0.75;
          p.head.position.set(bx, by, p.z);
          p.rod.position.set(bx * 0.55, -0.28 + dist * 0.40, p.z);
        }
      };
    });

    part('emme', 'Karbon Emme Manifoldu & Yakıt Rayı', 'Çift gaz kelebekli karbon-fiber üst plenum ve yüksek basınçlı direkt enjeksiyon rayları.', '2.4 Bar · Karbon', [0, 0.98, 0], [0, 2.35, 0], g => {
      const plenum = addMesh(g, bevelShape([[-0.66, -0.14], [0.66, -0.14], [0.54, 0.22], [-0.54, 0.22]], 2.15, 0.05), darkCast, style, 'emme', { metal: 0.85, rough: 0.22, clearcoat: 1.0 });
      plenum.position.y = 0.06;
      for (const s of [-1, 1]) {
        const rail = addMesh(g, new THREE.CylinderGeometry(0.055, 0.055, 2.12, 14), crimson, style, 'emme', { metal: 0.92, rough: 0.18, clearcoat: 1.0 });
        rail.rotation.x = Math.PI / 2;
        rail.position.set(s * 0.54, -0.08, 0);
      }
    });

    part('turbolar', 'Çift Egzoz Manifoldu & Dönen Turbolar', 'Kızgın egzoz gazıyla 180.000 RPM dönen çift seramik rulmanlı turboşarj ve 4-to-1 borular.', '180.000 RPM · BiTurbo', [0, 0.22, 0], [0, 0.35, 1.85], g => {
      const wheels: THREE.Group[] = [];
      for (const s of [-1, 1]) {
        // 4 silindirden gelen kıvrımlı egzoz boruları
        for (let i = 0; i < 4; i++) {
          const z0 = -0.78 + i * 0.52;
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(s * 0.86, 0.24, z0),
            new THREE.Vector3(s * 1.24, 0.14, z0 * 0.72),
            new THREE.Vector3(s * 1.12, 0.04, 1.08),
          ]);
          addMesh(g, new THREE.TubeGeometry(curve, 16, 0.052, 10, false), gold, style, 'turbolar', { metal: 0.94, rough: 0.24 });
        }
        // Salyangoz turbo kompresör gövdesi + kızgın egzoz tarafı
        const comp = addMesh(g, new THREE.TorusGeometry(0.28, 0.12, 16, 28), alu, style, 'turbolar', { metal: 0.96, rough: 0.16, clearcoat: 0.9 });
        comp.position.set(s * 1.08, 0.08, 1.26);
        const hotSide = addMesh(g, new THREE.TorusGeometry(0.25, 0.10, 14, 24), hot, style, 'turbolar', { emissive: hot, emInt: 1.9, forceGlow: true });
        hotSide.position.set(s * 1.08, 0.08, 1.02);

        const wheel = new THREE.Group();
        wheel.position.set(s * 1.08, 0.08, 1.28);
        for (let b = 0; b < 8; b++) {
          const a = (b / 8) * Math.PI * 2;
          const fin = addMesh(wheel, new THREE.BoxGeometry(0.03, 0.22, 0.06), 0x5ef2ff, style, 'turbolar', { emissive: 0x5ef2ff, emInt: 1.6, forceGlow: style !== 'metal', metal: 0.96, rough: 0.14 });
          fin.position.set(Math.cos(a) * 0.10, Math.sin(a) * 0.10, 0);
          fin.rotation.z = a + 0.4;
        }
        g.add(wheel);
        wheels.push(wheel);
      }
      return t => {
        wheels.forEach((w, idx) => { w.rotation.z = (idx === 0 ? 1 : -1) * t * 18; });
      };
    });
  }

  return { root, parts };
}
