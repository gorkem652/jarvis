// 🦾 Tony Stark Atölyesi · 6 Parçalanabilir 3B Hologram Model (sıfır harici dosya, anında 60 FPS Three.js)
// Her parça ayrı bir 3B gruptur: patlatılmış görünümde (exploded view) uzaya ayrılır, raycast ile seçilebilir
// ve Jarvis tarafından teknik olarak açıklanır.
import * as THREE from 'three';

export type StarkModelId = 'kask' | 'reaktor' | 'jet' | 'kalp' | 'dna' | 'v8';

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
  { id: 'kask', ikon: '🦾', ad: 'Mark VI Kask', alt: 'Altın-Titanyum Alaşım · HUD Vizör' },
  { id: 'reaktor', ikon: '⚡', ad: 'Ark Reaktörü', alt: 'Üçgen Yeni Element Çekirdek · 8 GJ/sn' },
  { id: 'jet', ikon: '🔥', ad: 'Jet Turbofan', alt: 'Çift Şaftlı Yüksek Bypass Motor' },
  { id: 'kalp', ikon: '❤️', ad: 'İnsan Kalbi', alt: '4 Odacıklı Canlı Anatomik Model' },
  { id: 'dna', ikon: '🧬', ad: 'DNA Sarmalı', alt: 'Çift Sarmal · Baz Çiftleri' },
  { id: 'v8', ikon: '🚀', ad: 'V8 Motor', alt: '90° Çift Turbo · 8 Hareketli Piston' },
];

export type RenderStyle = 'holo' | 'metal';

function makeMat(color: number, style: RenderStyle, opts?: { emissive?: number; emInt?: number; metal?: number; rough?: number }): THREE.Material {
  if (style === 'holo') {
    return new THREE.MeshPhysicalMaterial({
      color,
      emissive: opts?.emissive ?? color,
      emissiveIntensity: opts?.emInt ?? 0.45,
      metalness: 0.25,
      roughness: 0.2,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emInt ?? 0,
    metalness: opts?.metal ?? 0.82,
    roughness: opts?.rough ?? 0.26,
  });
}

function addMesh(parent: THREE.Group, geo: THREE.BufferGeometry, color: number, style: RenderStyle, partId: string, opts?: { emissive?: number; emInt?: number; metal?: number; rough?: number; wireColor?: number }): THREE.Mesh {
  const m = new THREE.Mesh(geo, makeMat(color, style, opts));
  m.userData.partId = partId;
  parent.add(m);
  if (style === 'holo') {
    const edges = new THREE.EdgesGeometry(geo, 22);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: opts?.wireColor ?? color, transparent: true, opacity: 0.82 }),
    );
    line.userData.partId = partId;
    m.add(line);
  }
  return m;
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

  if (id === 'kask') {
    const gold = style === 'holo' ? 0xf5c86b : 0xd8a84e;
    const red = style === 'holo' ? 0xff5a4f : 0x9e1218;
    const cyan = 0x5ef2ff;

    part('yuz', 'Altın-Titanyum Yüz Plakası', 'Ön darbe koruması sağlar; mikro servo menteşelerle 0.4 saniyede yukarı açılır.', 'Alaşım: Au-Ti · 4.2 mm', [0, 0.08, 0.68], [0, 0.3, 1.85], g => {
      const plate = addMesh(g, new THREE.CylinderGeometry(0.72, 0.56, 1.25, 8, 1, false, -Math.PI * 0.36, Math.PI * 0.72), gold, style, 'yuz', { metal: 0.92, rough: 0.22 });
      plate.position.set(0, 0, -0.35);
      const brow = addMesh(g, new THREE.BoxGeometry(0.95, 0.16, 0.24), gold, style, 'yuz');
      brow.position.set(0, 0.32, 0.22);
      const cheekL = addMesh(g, new THREE.BoxGeometry(0.26, 0.58, 0.2), gold, style, 'yuz');
      cheekL.position.set(-0.36, -0.18, 0.18);
      cheekL.rotation.z = 0.22;
      const cheekR = addMesh(g, new THREE.BoxGeometry(0.26, 0.58, 0.2), gold, style, 'yuz');
      cheekR.position.set(0.36, -0.18, 0.18);
      cheekR.rotation.z = -0.22;
    });

    part('kubbe', 'Üst Kubbe Zırhı', 'Kafa travmalarını sönümleyen balistik kızıl titanyum ana kabuk ve uydu anteni.', 'Dayanım: 1.4 GPa', [0, 0.58, -0.05], [0, 1.65, -0.2], g => {
      const dome = addMesh(g, new THREE.SphereGeometry(0.98, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), red, style, 'kubbe', { metal: 0.88, rough: 0.24 });
      dome.scale.set(0.92, 1.05, 1.08);
      const crest = addMesh(g, new THREE.BoxGeometry(0.22, 0.16, 1.45), red, style, 'kubbe');
      crest.position.set(0, 0.88, -0.06);
    });

    part('gozler', 'Ark Göz Vizörleri', 'Düşük ışıkta kızılötesi, termal ve hedefleme verisini doğrudan retinaya yansıtır.', '240 Hz · 8K AR', [0, 0.24, 0.82], [0, 0.55, 2.35], g => {
      const eyeL = addMesh(g, new THREE.BoxGeometry(0.34, 0.10, 0.12), cyan, style, 'gozler', { emissive: cyan, emInt: 1.8 });
      eyeL.position.set(-0.27, 0, 0);
      eyeL.rotation.z = -0.14;
      const eyeR = addMesh(g, new THREE.BoxGeometry(0.34, 0.10, 0.12), cyan, style, 'gozler', { emissive: cyan, emInt: 1.8 });
      eyeR.position.set(0.27, 0, 0);
      eyeR.rotation.z = 0.14;
      return t => {
        const s = 1 + 0.08 * Math.sin(t * 4);
        eyeL.scale.y = s;
        eyeR.scale.y = s;
      };
    });

    part('cene', 'Çene Kilidi & Ses Modülü', 'Yüksek irtifada basınç mührü ve Jarvis şifreli ses iletim mikrofon dizisi.', 'Basınç: 100 kPa', [0, -0.74, 0.36], [0, -1.55, 1.1], g => {
      const jaw = addMesh(g, new THREE.BoxGeometry(0.76, 0.34, 0.62), red, style, 'cene');
      jaw.rotation.x = 0.18;
      const vent = addMesh(g, new THREE.BoxGeometry(0.46, 0.08, 0.16), 0x2a2f3a, style, 'cene');
      vent.position.set(0, 0.02, 0.28);
    });

    part('yanlar', 'Yan Şakak Stabilizatörleri', 'Kaskın aerodinamik ses üstü dengeleyicileri ve akustik radar sensörleri.', 'Mach 3.2', [0, 0.02, -0.05], [0, 0, -1.5], g => {
      for (const s of [-1, 1]) {
        const ear = addMesh(g, new THREE.CylinderGeometry(0.32, 0.32, 0.18, 18), red, style, 'yanlar');
        ear.rotation.z = Math.PI / 2;
        ear.position.set(s * 0.94, 0.02, -0.05);
        const cap = addMesh(g, new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12), gold, style, 'yanlar');
        cap.rotation.z = Math.PI / 2;
        cap.position.set(s * 0.96, 0.02, -0.05);
      }
      const back = addMesh(g, new THREE.CylinderGeometry(0.84, 0.72, 1.05, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9), red, style, 'yanlar');
      back.position.set(0, -0.02, -0.15);
    });

    part('hud', 'İç HUD Projeksiyon Çekirdeği', 'Jarvis yapay zekâ arayüzünü 360° optik katman olarak vizöre işler.', 'Gecikme: <1.2 ms', [0, 0.12, 0.05], [0, 0.1, 0], g => {
      const core = addMesh(g, new THREE.OctahedronGeometry(0.36, 1), cyan, style, 'hud', { emissive: cyan, emInt: 1.2 });
      const ring = addMesh(g, new THREE.TorusGeometry(0.54, 0.025, 8, 48), 0xf0be6a, style, 'hud', { emissive: 0xf0be6a, emInt: 0.9 });
      ring.rotation.x = Math.PI / 2;
      return t => {
        core.rotation.y = t * 1.1;
        ring.rotation.z = -t * 1.4;
      };
    });
  } else if (id === 'reaktor') {
    const cyan = 0x5ef2ff;
    const copper = style === 'holo' ? 0xf5b35d : 0xc87436;
    const steel = style === 'holo' ? 0x7dd3fc : 0x555c68;

    part('cekirdek', 'Üçgen Yeni Element Çekirdeği', 'Sıfır paladyum zehirlenmesiyle saniyede 8 gigajoule temiz plazma enerjisi üretir.', 'Çıkış: 8.0 GJ/sn', [0, 0, 0.22], [0, 0, 2.05], g => {
      const tri = addMesh(g, new THREE.CylinderGeometry(0.68, 0.68, 0.22, 3), cyan, style, 'cekirdek', { emissive: cyan, emInt: 2.0 });
      tri.rotation.x = Math.PI / 2;
      const inner = addMesh(g, new THREE.TorusGeometry(0.32, 0.06, 12, 3), 0xffffff, style, 'cekirdek', { emissive: cyan, emInt: 2.4 });
      return t => {
        inner.rotation.z = t * 1.6;
        const p = 1 + 0.05 * Math.sin(t * 5);
        tri.scale.set(p, 1, p);
      };
    });

    part('bobinler', '10 Bakır İndüksiyon Bobini', 'Plazma akışını manyetik alanda kilitleyip enerjiyi zırh hatlarına dağıtır.', '10 Sarım · 42 Tesla', [0, 0, 0], [0, 0, 0.9], g => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const coil = addMesh(g, new THREE.BoxGeometry(0.24, 0.34, 0.36), copper, style, 'bobinler', { metal: 0.92, rough: 0.25 });
        coil.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0);
        coil.rotation.z = a;
      }
    });

    part('plazma', 'Plazma Hızlandırıcı Halka', 'İyonize partikülleri dairesel yörüngede ışık hızının %40’ına çıkarır.', 'Plazma: 14.000 K', [0, 0, 0.04], [0, 0, -0.2], g => {
      const ring = addMesh(g, new THREE.TorusGeometry(1.05, 0.11, 16, 64), cyan, style, 'plazma', { emissive: cyan, emInt: 1.5 });
      return t => { ring.rotation.z = t * 0.9; };
    });

    part('kasa', 'Titanyum Koruma Kasası', 'Radyasyon ve termal kaçağı %99.98 oranında izole eden dış muhafaza.', 'Çap: 112 mm', [0, 0, -0.18], [0, 0, -1.75], g => {
      const outer = addMesh(g, new THREE.TorusGeometry(1.36, 0.16, 16, 48), steel, style, 'kasa', { metal: 0.94, rough: 0.3 });
      outer.scale.z = 1.6;
      const back = addMesh(g, new THREE.CylinderGeometry(1.32, 1.24, 0.18, 36), steel, style, 'kasa');
      back.rotation.x = Math.PI / 2;
      back.position.z = -0.22;
    });

    part('difuzor', 'Kristal Ön Difüzör Camı', 'Yüksek basınçlı safir-kuvars lens; ışığı odaklar ve dış darbeleri saptırır.', 'Sertlik: 9 Mohs', [0, 0, 0.44], [0, 0, 2.85], g => {
      const rim = addMesh(g, new THREE.TorusGeometry(1.22, 0.06, 12, 48), 0xe6bc72, style, 'difuzor', { metal: 0.95, rough: 0.2 });
      const glass = addMesh(g, new THREE.CircleGeometry(1.18, 36), cyan, 'holo', 'difuzor', { emissive: cyan, emInt: 0.35 });
      glass.position.z = 0.02;
      rim.position.z = 0;
    });
  } else if (id === 'jet') {
    const ti = style === 'holo' ? 0x7dd3fc : 0x626b78;
    const gold = style === 'holo' ? 0xf5c86b : 0xd09e48;
    const hot = 0xff6b2b;

    part('fan', 'Ön Titanyum Fan Kanatları', 'Havanın %80’ini bypass kanalından geçirerek sessiz ve yüksek itki üretir.', '18 Kanat · 4.800 RPM', [-1.45, 0, 0], [-2.5, 0, 0], g => {
      const hub = addMesh(g, new THREE.ConeGeometry(0.28, 0.72, 18), gold, style, 'fan');
      hub.rotation.z = Math.PI / 2;
      const blades = new THREE.Group();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const b = addMesh(blades, new THREE.BoxGeometry(0.06, 0.85, 0.18), ti, style, 'fan');
        b.position.set(0, Math.cos(a) * 0.56, Math.sin(a) * 0.56);
        b.rotation.x = a;
        b.rotation.y = 0.38;
      }
      g.add(blades);
      return t => { blades.rotation.x = t * 5.2; };
    });

    part('kompresor', 'Çok Kademeli Kompresör', 'Giren havayı 38:1 basınç oranına kadar sıkıştırarak yanma verimini maksimize eder.', 'Basınç: 38:1', [-0.55, 0, 0], [-1.05, 0.4, 0], g => {
      for (let i = 0; i < 4; i++) {
        const r = 0.72 - i * 0.08;
        const disc = addMesh(g, new THREE.CylinderGeometry(r, r, 0.14, 20), ti, style, 'kompresor');
        disc.rotation.z = Math.PI / 2;
        disc.position.x = -0.35 + i * 0.24;
      }
    });

    part('yanma', 'Halkasal Yanma Odası', 'Sıkıştırılmış hava ve yakıtı 1.750 °C’de sürekli plazma aleviyle yakar.', 'Sıcaklık: 1.750 °C', [0.35, 0, 0], [0.25, 0.85, 0], g => {
      const ch = addMesh(g, new THREE.CylinderGeometry(0.52, 0.58, 0.78, 20), hot, style, 'yanma', { emissive: hot, emInt: 1.45 });
      ch.rotation.z = Math.PI / 2;
      return t => {
        const s = 1 + 0.04 * Math.sin(t * 14);
        ch.scale.set(1, s, s);
      };
    });

    part('turbin', 'Yüksek Basınç Türbini', 'Sıcak egzoz gazından kinetik enerji çekerek ön fanı ve kompresörü döndürür.', '16.500 RPM', [1.15, 0, 0], [1.45, -0.35, 0], g => {
      const rotor = new THREE.Group();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const b = addMesh(rotor, new THREE.BoxGeometry(0.08, 0.48, 0.14), gold, style, 'turbin');
        b.position.set(0, Math.cos(a) * 0.34, Math.sin(a) * 0.34);
        b.rotation.x = a;
      }
      g.add(rotor);
      return t => { rotor.rotation.x = -t * 7.8; };
    });

    part('lule', 'Art Yakıcı Egzoz Lülesi', 'Süpersonik itki için egzoz akışını daraltıp hızlandırır; vektörel yön verir.', 'İtki: 155 kN', [1.82, 0, 0], [2.65, 0, 0], g => {
      const noz = addMesh(g, new THREE.CylinderGeometry(0.42, 0.62, 0.85, 22, 1, true), 0x3b4252, style, 'lule');
      noz.rotation.z = Math.PI / 2;
      const flame = addMesh(g, new THREE.ConeGeometry(0.32, 0.95, 16), 0x5ef2ff, 'holo', 'lule', { emissive: 0x5ef2ff, emInt: 1.8 });
      flame.rotation.z = -Math.PI / 2;
      flame.position.x = 0.72;
      return t => { flame.scale.y = 0.85 + 0.25 * Math.sin(t * 20); };
    });

    part('govde', 'Dış Kompozit Nacelle Gövde', 'Karbon-titanyum aerodinamik motor kabuğu; gürültüyü ve ısıyı yalıtır.', 'Karbon-Ti', [0.05, 0, 0], [0, -1.55, 0], g => {
      const shell = addMesh(g, new THREE.CylinderGeometry(1.06, 0.94, 2.55, 28, 1, true), ti, style, 'govde');
      shell.rotation.z = Math.PI / 2;
    });
  } else if (id === 'kalp') {
    const red = style === 'holo' ? 0xff4d6d : 0xb81d38;
    const blue = style === 'holo' ? 0x4cc9f0 : 0x2a5ea8;
    const pink = style === 'holo' ? 0xff758f : 0xd6455d;

    part('sol_karincik', 'Sol Karıncık (Ventrikül)', 'En kalın kas duvarına sahip pompa odası; oksijenli kanı tüm vücuda fırlatır.', 'Basınç: 120 mmHg', [0.24, -0.35, 0.08], [1.15, -0.85, 0.55], g => {
      const m = addMesh(g, new THREE.SphereGeometry(0.76, 22, 18), red, style, 'sol_karincik', { metal: 0.2, rough: 0.45 });
      m.scale.set(0.85, 1.25, 0.88);
      return t => {
        const beat = 1 + 0.065 * Math.pow(Math.max(0, Math.sin(t * 4.4)), 6);
        m.scale.set(0.85 * beat, 1.25 * beat, 0.88 * beat);
      };
    });

    part('sag_karincik', 'Sağ Karıncık', 'Oksijensiz kanı akciğer atardamarı üzerinden akciğerlere pompalar.', 'Basınç: 25 mmHg', [-0.36, -0.28, 0.22], [-1.25, -0.75, 0.75], g => {
      const m = addMesh(g, new THREE.SphereGeometry(0.62, 20, 16), blue, style, 'sag_karincik', { metal: 0.2, rough: 0.45 });
      m.scale.set(0.88, 1.15, 0.82);
    });

    part('kulakciklar', 'Sol & Sağ Kulakçıklar', 'Vücuttan ve akciğerlerden dönen kanı toplayıp karıncıklara aktarır.', '72 Atım/dk', [-0.04, 0.45, -0.04], [0, 0.95, -0.95], g => {
      const l = addMesh(g, new THREE.SphereGeometry(0.45, 18, 14), pink, style, 'kulakciklar', { metal: 0.2, rough: 0.4 });
      l.position.set(0.36, 0, -0.1);
      const r = addMesh(g, new THREE.SphereGeometry(0.46, 18, 14), blue, style, 'kulakciklar', { metal: 0.2, rough: 0.4 });
      r.position.set(-0.42, 0.05, 0.04);
    });

    part('aort', 'Aort Kemeri', 'Vücudun en büyük atardamarı; beyin, kollar ve alt gövdeye oksijenli kan taşır.', 'Çap: 28 mm · 5 L/dk', [0.08, 0.98, 0], [0.55, 1.85, 0.25], g => {
      const arch = addMesh(g, new THREE.TorusGeometry(0.46, 0.16, 14, 28, Math.PI * 1.15), red, style, 'aort', { metal: 0.25, rough: 0.4 });
      arch.rotation.z = -0.2;
      for (let i = 0; i < 3; i++) {
        const br = addMesh(g, new THREE.CylinderGeometry(0.06, 0.07, 0.42, 10), red, style, 'aort');
        br.position.set(-0.2 + i * 0.2, 0.56, 0);
      }
    });

    part('pulmoner', 'Pulmoner Arter & Ana Toplardamar', 'Akciğer gaz değişimi için çift yönlü ana damar bağlantı ağı.', 'Akış: %100 Debi', [-0.42, 0.72, 0.28], [-1.35, 1.35, 0.85], g => {
      const pa = addMesh(g, new THREE.CylinderGeometry(0.14, 0.16, 0.95, 14), blue, style, 'pulmoner');
      pa.rotation.z = 0.55;
      const vc = addMesh(g, new THREE.CylinderGeometry(0.15, 0.15, 1.15, 14), blue, style, 'pulmoner');
      vc.position.set(-0.32, 0.1, -0.22);
    });
  } else if (id === 'dna') {
    const strandA = 0x5ef2ff;
    const strandB = 0xf0be6a;
    const baseAT = 0xff5a6e;
    const baseGC = 0x4ade80;

    part('omurga1', 'Şeker-Fosfat Omurgası (5′→3′)', 'Deoksiriboz şeker ve fosfat gruplarından oluşan ana genetik taşıyıcı sarmal.', 'Adım: 3.4 nm', [0, 0, 0], [-1.35, 0, 0.65], g => {
      for (let i = 0; i < 18; i++) {
        const t = (i / 17) * Math.PI * 2.6;
        const y = (i - 8.5) * 0.22;
        const node = addMesh(g, new THREE.SphereGeometry(0.11, 12, 10), strandA, style, 'omurga1', { emissive: strandA, emInt: 0.9 });
        node.position.set(Math.cos(t) * 0.82, y, Math.sin(t) * 0.82);
      }
    });

    part('omurga2', 'Tamamlayıcı Omurga (3′→5′)', 'Antiparalel ikinci omurga; DNA replikasyonunda kalıp zincir görevi görür.', 'Çap: 2.0 nm', [0, 0, 0], [1.35, 0, -0.65], g => {
      for (let i = 0; i < 18; i++) {
        const t = (i / 17) * Math.PI * 2.6 + Math.PI;
        const y = (i - 8.5) * 0.22;
        const node = addMesh(g, new THREE.SphereGeometry(0.11, 12, 10), strandB, style, 'omurga2', { emissive: strandB, emInt: 0.9 });
        node.position.set(Math.cos(t) * 0.82, y, Math.sin(t) * 0.82);
      }
    });

    part('at', 'Adenin – Timin (A=T) Baz Çiftleri', 'İkili hidrojen bağıyla kenetlenen genetik kod basamakları.', '2 Hidrojen Bağı', [0, 0, 0], [0, 0.7, 1.35], g => {
      for (let i = 0; i < 18; i += 2) {
        const t = (i / 17) * Math.PI * 2.6;
        const y = (i - 8.5) * 0.22;
        const bar = addMesh(g, new THREE.CylinderGeometry(0.042, 0.042, 1.56, 8), baseAT, style, 'at', { emissive: baseAT, emInt: 0.85 });
        bar.position.set(0, y, 0);
        bar.rotation.z = Math.PI / 2;
        bar.rotation.y = -t;
      }
    });

    part('gc', 'Guanin – Sitozin (G≡C) Baz Çiftleri', 'Üçlü hidrojen bağı sayesinde sarmala ekstra termal kararlılık kazandırır.', '3 Hidrojen Bağı', [0, 0, 0], [0, -0.7, -1.35], g => {
      for (let i = 1; i < 18; i += 2) {
        const t = (i / 17) * Math.PI * 2.6;
        const y = (i - 8.5) * 0.22;
        const bar = addMesh(g, new THREE.CylinderGeometry(0.042, 0.042, 1.56, 8), baseGC, style, 'gc', { emissive: baseGC, emInt: 0.85 });
        bar.position.set(0, y, 0);
        bar.rotation.z = Math.PI / 2;
        bar.rotation.y = -t;
      }
    });
  } else {
    // V8 Motor
    const alu = style === 'holo' ? 0x7dd3fc : 0x757d8a;
    const gold = style === 'holo' ? 0xf5c86b : 0xd4a44a;
    const red = style === 'holo' ? 0xff5a4f : 0xc02028;

    part('blok', '90° V8 Alüminyum Motor Bloğu', 'Sekiz silindiri 90 derecelik V açısında taşıyan döküm ana gövde.', '4.0L BiTurbo', [0, -0.15, 0], [0, -1.25, 0], g => {
      const base = addMesh(g, new THREE.BoxGeometry(1.15, 0.72, 2.25), alu, style, 'blok');
      base.position.y = -0.22;
      for (const s of [-1, 1]) {
        const bank = addMesh(g, new THREE.BoxGeometry(0.68, 0.88, 2.15), alu, style, 'blok');
        bank.position.set(s * 0.56, 0.34, 0);
        bank.rotation.z = -s * 0.68;
      }
    });

    part('pistonlar', '8 Dövme Piston & Biyel Kolu', 'Yanma basıncını krank miline aktaran yüksek devirli titanyum pistonlar.', '9.000 RPM · 780 HP', [0, 0.35, 0], [0, 1.45, 0], g => {
      const pistons: { m: THREE.Mesh; s: number; idx: number; baseY: number; baseX: number }[] = [];
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          const p = addMesh(g, new THREE.CylinderGeometry(0.18, 0.18, 0.32, 14), gold, style, 'pistonlar', { metal: 0.94, rough: 0.2 });
          const bx = s * 0.64;
          const by = 0.22;
          p.position.set(bx, by, -0.78 + i * 0.52);
          p.rotation.z = -s * 0.68;
          pistons.push({ m: p, s, idx: i * 2 + (s > 0 ? 1 : 0), baseY: by, baseX: bx });
        }
      }
      return t => {
        for (const p of pistons) {
          const stroke = Math.sin(t * 9 + p.idx * 1.57) * 0.16;
          p.m.position.x = p.baseX + p.s * stroke * 0.63;
          p.m.position.y = p.baseY + stroke * 0.77;
        }
      };
    });

    part('krank', 'Flat-Plane Krank Mili', 'Pistonların doğrusal hareketini tekerleklere giden yüksek torklu dönüşe çevirir.', 'Tork: 820 Nm', [0, -0.45, 0], [0, -1.95, 0.9], g => {
      const shaft = addMesh(g, new THREE.CylinderGeometry(0.11, 0.11, 2.55, 16), 0x9ca3af, style, 'krank');
      shaft.rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const w = addMesh(g, new THREE.CylinderGeometry(0.26, 0.26, 0.08, 16), gold, style, 'krank');
        w.rotation.x = Math.PI / 2;
        w.position.z = -0.95 + i * 0.48;
      }
      return t => { g.rotation.z = t * 9; };
    });

    part('emme', 'Üst Emme Manifoldu & Enjektörler', 'Sekiz silindire eşit basınçlı soğutulmuş hava-yakıt karışımı dağıtır.', 'Basınç: 1.8 Bar', [0, 0.98, 0], [0, 2.25, 0], g => {
      addMesh(g, new THREE.BoxGeometry(0.82, 0.28, 1.98), red, style, 'emme', { metal: 0.75, rough: 0.28 });
    });

    part('turbo', 'Çift Turboşarj & Egzoz Başlıkları', 'Egzoz gazıyla 180.000 RPM dönen çift salyangoz türbinle anlık güç artışı sağlar.', '180.000 RPM', [0, 0.12, 0], [0, 0.35, -1.75], g => {
      for (const s of [-1, 1]) {
        const snail = addMesh(g, new THREE.TorusGeometry(0.28, 0.12, 12, 20), 0xff6b2b, style, 'turbo', { emissive: 0xff6b2b, emInt: 0.55 });
        snail.position.set(s * 1.18, 0.08, -0.45);
        snail.rotation.y = Math.PI / 2;
        const pipe = addMesh(g, new THREE.CylinderGeometry(0.09, 0.09, 1.85, 10), gold, style, 'turbo');
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(s * 1.15, 0.08, 0.1);
      }
    });
  }

  return { root, parts };
}
