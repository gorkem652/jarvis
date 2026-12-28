// Konsept 4 (Eclipse Horizon) · 60-120 FPS Birebir Gargantua Kara Delik + 3B Pahlı Titanyum Bezel
// Görsel olarak doğrulanmış (v4) O(1) analitik Gargantua mercek shader'ı:
// - Saf AMOLED siyah olay ufku + jilet gibi ince beyaz-altın iç foton halkası + karanlık yarık
// - Gergin S-kıvrımlı üst mercek kemeri → genişlemiş ipeksi altın sol/sağ kanatlar + alt mercek yayları
// - Olay ufkunun altından zarif yayla geçen akkor ön akresyon şeridi + iğne ucu altın yıldız tozu
// - Gerçek 3B derinlikli fırçalanmış koyu titanyum dış bezel halkası + ince altın rehber tel + teknik nişangâh
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CoreState } from '../lib/types';

const BH_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BH_FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform float uLevel;
  uniform float uAspect;
  uniform float uScale;
  uniform float uRotZ;
  uniform vec2 uParallax;
  uniform vec3 uCoreCol;
  uniform vec3 uMidCol;
  uniform vec3 uOuterCol;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.54;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = m * p * 2.05 + vec2(13.7, 29.3);
      a *= 0.48;
    }
    return v;
  }

  // Dikişsiz dairesel sarmal FBM (atan sınır çizgisi olmadan gergin ipeksi lifler)
  float silkyNoise(float r, float ang, float twist, float fR, float fA) {
    float phi = ang + twist;
    return fbm(vec2(r * fR, 0.0) + vec2(cos(phi), sin(phi)) * fA);
  }

  // İğne ucu keskin altın yıldız tozu parçacıkları (disk düzleminde Kepler dönüşüyle döner)
  float starDust(vec2 dp, float r, float t) {
    float ang = atan(dp.y, dp.x) - t * (0.28 / pow(max(r, 0.6), 0.65));
    vec2 uv1 = vec2(r * 14.0, ang * 22.0);
    vec2 c1 = floor(uv1);
    vec2 f1 = fract(uv1) - 0.5;
    float r1 = hash12(c1);
    vec2 j1 = (vec2(hash12(c1 + 19.3), hash12(c1 + 73.1)) - 0.5) * 0.72;
    float s1 = smoothstep(0.15, 0.0, length(f1 - j1)) * step(0.77, r1) * (0.65 + 0.35 * sin(t * 3.1 + r1 * 45.0));

    vec2 uv2 = vec2(r * 26.0 + 5.7, ang * 38.0);
    vec2 c2 = floor(uv2);
    vec2 f2 = fract(uv2) - 0.5;
    float r2 = hash12(c2 + 41.2);
    vec2 j2 = (vec2(hash12(c2 + 11.1), hash12(c2 + 57.9)) - 0.5) * 0.70;
    float s2 = smoothstep(0.14, 0.0, length(f2 - j2)) * step(0.74, r2);

    return s1 * 2.3 + s2 * 1.15;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    p.x *= uAspect;
    p *= uScale;
    p -= uParallax * 0.14;

    // 19° sol-alt → sağ-üst çapraz eğim (referans görselle birebir!)
    float cs = cos(-uRotZ);
    float sn = sin(-uRotZ);
    vec2 q = mat2(cs, -sn, sn, cs) * p;

    float r = length(q);
    float ang = atan(q.y, q.x);
    float t = uTime;
    float lv = uLevel;

    // r=1.045 iç foton halkası ile ana altın kemer arasında net karanlık yarık
    float darkGap = smoothstep(1.09, 1.22, r);

    // =========================================================================
    // 1A) KUSURSUZ DAİRESEL KÜTLEÇEKİMSEL HALO (Sıfır çıkıntı/bombe!)
    // =========================================================================
    float rTop = length(vec2(q.x * 0.99, (q.y - 0.03) * 0.96));
    float rBot = length(vec2(q.x * 0.99, (q.y + 0.02) * 1.02));
    float rCirc = mix(rBot, rTop, smoothstep(-0.2, 0.2, q.y));

    float cWarp = silkyNoise(rCirc, ang, -t * 0.65 + 1.8 * log(max(rCirc, 0.5)), 1.3, 0.85);
    float cSilk1 = pow(1.0 - abs(sin(rCirc * 19.0 - t * 0.9 + cWarp * 1.4)), 1.9);
    float cSilk2 = pow(1.0 - abs(sin(rCirc * 35.0 + t * 0.6 + cWarp * 1.1)), 2.2);
    float cSilk = cSilk1 * 0.62 + cSilk2 * 0.38;

    float circBand = exp(-pow((rCirc - 1.33) * 4.4, 2.0)) * darkGap;
    float topBoost = 1.0 + 0.24 * smoothstep(-0.2, 0.85, q.y);

    // =========================================================================
    // 1B) S-KIVRIMLI ÜST MERCEK KEMERİ → SOL & SAĞ GENİŞ ALTIN KANATLAR
    // =========================================================================
    float wingSpan = smoothstep(3.25, 1.55, abs(q.x));
    float upperArchY = -0.14 + 1.50 * exp(-pow(q.x / 1.48, 2.0));
    float dyArch = q.y - upperArchY;
    float archThick = mix(0.24, 0.34, smoothstep(0.4, 2.0, abs(q.x)));
    float archEnv = exp(-pow(dyArch / archThick, 2.0)) * wingSpan * darkGap;

    float aFlow = fbm(vec2(q.x * 0.95 - t * 0.85, dyArch * 6.5));
    float aSilk1 = pow(1.0 - abs(sin(dyArch * 20.0 + aFlow * 1.8 - t * 1.2)), 1.9);
    float aSilk2 = pow(1.0 - abs(sin(dyArch * 38.0 - q.x * 1.4 + t * 0.9)), 2.2);
    float aSilk = aSilk1 * 0.62 + aSilk2 * 0.38;

    float doppler = 0.93 + 0.14 * (-q.x / max(r, 0.5));

    float backDensity = (
      circBand * (0.28 + cSilk * 1.08) * 1.18 * topBoost +
      archEnv * (0.28 + aSilk * 1.12) * 1.28
    ) * doppler;

    // =========================================================================
    // 1C) DIŞ KOZMİK TOZ HALKALARI & İĞNE UCU ALTIN YILDIZ TOZU
    // =========================================================================
    vec2 qDisk = vec2(q.x, (q.y + 0.05) / 0.285);
    float rFlat = length(qDisk);
    float outerDiskMask = smoothstep(1.30, 1.85, rFlat) * smoothstep(3.75, 2.55, rFlat) * smoothstep(1.14, 1.42, r);
    float diskAng = atan(qDisk.y, qDisk.x);
    float diskWarp = silkyNoise(rFlat, diskAng, -t * 0.35 + 1.4 * log(max(rFlat, 0.5)), 1.1, 0.65);
    float spiralArms = pow(1.0 - abs(sin(rFlat * 11.0 - t * 0.55 + diskWarp * 1.6)), 1.85);
    float spiralFine = pow(1.0 - abs(sin(rFlat * 22.0 + t * 0.35 + diskWarp * 1.3)), 2.1);
    float outerDust = outerDiskMask * (0.16 + spiralArms * 0.52 + spiralFine * 0.32) * (0.55 + 0.45 * diskWarp) * 0.72;
    float stars = starDust(qDisk, rFlat, t) * outerDiskMask * 1.25;

    // Sıcak şampanya kremi → parlak altın → derin amber bronz renk geçişi
    float heat = clamp((min(rCirc, rFlat) - 1.16) / 1.55, 0.0, 1.0);
    vec3 backCol = mix(uCoreCol, uMidCol, smoothstep(0.0, 0.38, heat));
    backCol = mix(backCol, uOuterCol, smoothstep(0.32, 0.88, heat));

    float hotCrest = pow(clamp(cSilk, 0.0, 1.0), 2.1) * circBand * 0.55 + pow(clamp(aSilk, 0.0, 1.0), 2.0) * archEnv * 0.68;
    backCol = backCol * backDensity
      + mix(uOuterCol, uMidCol, 0.55) * outerDust
      + vec3(1.0, 0.95, 0.84) * hotCrest
      + mix(uMidCol, vec3(1.0, 0.96, 0.88), 0.75) * stars;

    // =========================================================================
    // 2) SAF AMOLED SİYAH OLAY UFKU + JİLET GİBİ İNCE İÇ FOTON HALKASI
    // =========================================================================
    float horizonMask = smoothstep(1.015, 0.98, r);
    vec3 col = backCol * (1.0 - horizonMask);

    float razorPhoton = exp(-pow((r - 1.045) * 48.0, 2.0)) * 1.48;
    float softRim = exp(-pow((r - 1.06) * 16.0, 2.0)) * 0.22;
    col += mix(uMidCol, vec3(1.0, 0.96, 0.88), 0.84) * (razorPhoton + softRim) * (1.0 + lv * 0.45);

    // =========================================================================
    // 3) ÖN AKRESYON ŞERİDİ — Olay ufkunun altından zarif yayla kanatlara akış
    // =========================================================================
    float arcX = clamp(q.x / 3.45, -1.0, 1.0);
    float frontCurveY = -0.45 * sqrt(max(0.0, 1.0 - arcX * arcX * 0.92)) - 0.02;
    float dyFront = q.y - frontCurveY;
    float xSpan = smoothstep(3.25, 1.45, abs(q.x));
    float wCore = mix(0.085, 0.20, clamp(abs(q.x) / 2.3, 0.0, 1.0));
    float wHaze = wCore * 2.55;

    float frontCore = exp(-pow(dyFront / wCore, 2.0)) * xSpan;
    float frontLowerDust = exp(-pow((dyFront + 0.14) / wHaze, 2.0)) * smoothstep(0.14, -0.22, dyFront) * xSpan;

    float fFlow = fbm(vec2(q.x * 1.35 - t * 0.95, dyFront * 12.0));
    float fThreads = pow(1.0 - abs(sin(dyFront * 34.0 + fFlow * 2.2 - t * 1.6)), 1.9);
    float fFine = pow(1.0 - abs(sin(dyFront * 68.0 - q.x * 2.0 + t * 1.1)), 2.2);

    float frontIntensity = (
      frontCore * (0.42 + fThreads * 0.95 + fFine * 0.42) * 1.22 +
      frontLowerDust * (0.20 + fFlow * 0.55) * 0.92
    );
    float frontStars = starDust(vec2(q.x * 1.15, dyFront * 3.6), length(vec2(q.x, dyFront * 3.2)) + 1.2, t * 1.1) * frontLowerDust * 1.1;

    vec3 frontCol = mix(uOuterCol, uMidCol, smoothstep(0.0, 0.50, frontCore));
    frontCol = mix(frontCol, vec3(1.0, 0.96, 0.85), clamp(frontCore * (0.38 + fThreads * 0.52), 0.0, 1.0));
    col += frontCol * frontIntensity + vec3(1.0, 0.95, 0.84) * frontStars;

    // İnce sıcak atmosferik hare
    float aura = exp(-pow((r - 1.55) * 0.85, 2.0)) * 0.08 * (1.0 - horizonMask);
    col += uOuterCol * aura;

    // Ses / düşünme durumunda çekirdek enerjisi canlanır
    col *= (1.0 + lv * 0.40);

    // Kontrollü ACES filmik ton haritalama (altın sıcaklığı ve ipeksi lif kontrastı korunur)
    vec3 mapped = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    mapped = pow(max(mapped, 0.0), vec3(0.92));

    float lum = max(mapped.r, max(mapped.g, mapped.b));
    // Olay ufku içi TAM OPAK AMOLED SİYAH (arkadaki grid ve teknik çizgileri kapatır)
    float alpha = max(horizonMask, clamp(pow(lum, 0.72) * 1.28, 0.0, 1.0));
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(mapped, alpha);
  }
`;

const PALETTES: Record<CoreState, { core: [number, number, number]; mid: [number, number, number]; outer: [number, number, number] }> = {
  idle: { core: [1.0, 0.94, 0.80], mid: [0.94, 0.67, 0.30], outer: [0.60, 0.29, 0.08] },
  listening: { core: [1.0, 0.97, 0.88], mid: [0.98, 0.78, 0.42], outer: [0.72, 0.40, 0.14] },
  thinking: { core: [1.0, 0.90, 0.72], mid: [1.0, 0.58, 0.18], outer: [0.78, 0.26, 0.06] },
  speaking: { core: [1.0, 0.96, 0.85], mid: [0.97, 0.74, 0.36], outer: [0.68, 0.35, 0.11] },
};

/** Fırçalanmış koyu titanyum doku haritası (çevresel torna çizgileri + saat bezeli segmentleri) */
function makeBrushedTitaniumTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, c.width, c.height);

  for (let y = 0; y < c.height; y++) {
    const shade = 28 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
    ctx.fillRect(0, y, c.width, 1);
  }
  for (let i = 0; i < 100; i++) {
    const y = Math.random() * c.height;
    const x = Math.random() * c.width;
    const w = 45 + Math.random() * 140;
    ctx.fillStyle = `rgba(205, 220, 238, ${0.05 + Math.random() * 0.09})`;
    ctx.fillRect(x, y, w, 1);
  }
  ctx.fillStyle = 'rgba(242, 198, 114, 0.44)';
  for (let k = 0; k < 8; k++) {
    const x = Math.round((k / 8) * c.width);
    ctx.fillRect(x, 0, 2, c.height);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

/** Stüdyo yansıma haritası (koyu titanyum halkada keskin metalik parlama ve altın kenar yansıması) */
function makeStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050608);

  const addPanel = (color: number, pos: [number, number, number], scale: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.scale.set(...scale);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };

  addPanel(0xe6f0fc, [-6, 5, 6], [10, 2.5, 1]);
  addPanel(0xa6b9cf, [7, -4, 5], [9, 2.2, 1]);
  addPanel(0xffcf78, [0, 1.5, 4.5], [7, 1.7, 1]);
  addPanel(0xf0a642, [0, -3.5, -5], [8, 2.2, 1]);
  addPanel(0xffffff, [4, 6, 3], [4.0, 1.2, 1]);
  addPanel(0xffd788, [-5, -2, -4], [6, 1.5, 1]);

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  envScene.traverse(obj => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}

export function EclipseCore3D({ state, level }: { state: CoreState; level: () => number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.domElement.className = 'm2-core-3d-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fovDeg = 34;
    const camDist = 11.8;
    const camera = new THREE.PerspectiveCamera(fovDeg, 16 / 10, 0.1, 100);
    camera.position.set(0, 0, camDist);

    const envMap = makeStudioEnvMap(renderer);
    scene.environment = envMap;

    const amb = new THREE.AmbientLight(0xd8c6a6, 0.55);
    const silverKey = new THREE.DirectionalLight(0xf2f7ff, 2.9);
    silverKey.position.set(-5, 6, 8);
    const goldInner = new THREE.PointLight(0xffbe5c, 44, 19, 1.25);
    goldInner.position.set(0, 0.2, 0.5);
    const rimLight = new THREE.DirectionalLight(0xf6c978, 2.2);
    rimLight.position.set(6, -5, 4);
    scene.add(amb, silverKey, goldInner, rimLight);

    const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [envMap];

    // v4 doğrulanmış referans açı: 19° çapraz + 24.6° açık 3B oval bezel
    const baseRotZ = 0.33;
    const baseRotY = -0.04;
    const bezelBaseRotX = 0.43;

    const diskGrp = new THREE.Group();
    diskGrp.rotation.set(bezelBaseRotX, baseRotY, baseRotZ);
    scene.add(diskGrp);

    // 1) Geniş, Pahlı, Fırçalanmış Koyu Titanyum Dış Bezel Halkası (v4 birebir oran: rIn=3.92 .. rOut=4.44)
    const rIn = 3.92;
    const rOut = 4.44;
    const h = 0.12;
    const bevel = 0.044;
    const profile = [
      new THREE.Vector2(rIn + bevel, -h),
      new THREE.Vector2(rOut - bevel, -h),
      new THREE.Vector2(rOut, -h + bevel),
      new THREE.Vector2(rOut, h - bevel),
      new THREE.Vector2(rOut - bevel, h),
      new THREE.Vector2(rIn + bevel, h),
      new THREE.Vector2(rIn, h - bevel),
      new THREE.Vector2(rIn, -h + bevel),
      new THREE.Vector2(rIn + bevel, -h),
    ];
    const bezelGeo = new THREE.LatheGeometry(profile, 160);
    const brushedTex = makeBrushedTitaniumTexture();
    const bezelMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b414c,
      map: brushedTex,
      metalness: 0.96,
      roughness: 0.19,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
      envMapIntensity: 2.2,
    });
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.renderOrder = 1;
    diskGrp.add(bezelMesh);

    const goldEdgeMat = new THREE.MeshBasicMaterial({
      color: 0xf4c772,
      transparent: true,
      opacity: 0.88,
    });
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xe6c382,
      transparent: true,
      opacity: 0.34,
    });
    const makeFlatRing = (rad: number, tube: number, yOff: number, mat: THREE.Material = goldEdgeMat) => {
      const g = new THREE.TorusGeometry(rad, tube, 10, 160);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(g, mat);
      m.position.y = yOff;
      m.renderOrder = 1;
      disposables.push(g);
      return m;
    };
    const bezelSpinner = new THREE.Group();
    bezelSpinner.add(
      makeFlatRing(rIn + 0.02, 0.014, h + 0.003),
      makeFlatRing(rOut - 0.02, 0.013, h + 0.003),
      makeFlatRing(rIn + 0.02, 0.012, -h - 0.003),
      makeFlatRing(rOut - 0.02, 0.011, -h - 0.003),
      makeFlatRing(rOut + 0.20, 0.008, 0, wireMat),
    );

    const notchGeo = new THREE.BoxGeometry(0.24, 0.042, 0.042);
    const notchMat = new THREE.MeshStandardMaterial({
      color: 0xf0c574,
      emissive: 0x6b4512,
      emissiveIntensity: 0.5,
      metalness: 0.9,
      roughness: 0.2,
    });
    const orbNodeGeo = new THREE.SphereGeometry(0.05, 10, 10);
    const orbNodeMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const nm = new THREE.Mesh(notchGeo, notchMat);
      const mr = (rIn + rOut) * 0.5;
      nm.position.set(Math.cos(a) * mr, h + 0.015, Math.sin(a) * mr);
      nm.rotation.y = -a;
      nm.renderOrder = 1;
      bezelSpinner.add(nm);

      const on = new THREE.Mesh(orbNodeGeo, orbNodeMat);
      const wr = rOut + 0.20;
      on.position.set(Math.cos(a + 0.25) * wr, 0, Math.sin(a + 0.25) * wr);
      on.renderOrder = 1;
      bezelSpinner.add(on);
    }
    diskGrp.add(bezelSpinner);
    disposables.push(bezelGeo, brushedTex, bezelMat, goldEdgeMat, wireMat, notchGeo, notchMat, orbNodeGeo, orbNodeMat);

    // 2) Sıfır Döngülü v4 Analitik Gargantua Kara Delik (z = 0 düzleminde gerçek 3B derinlik testi!)
    const uCoreCol = new THREE.Color(...PALETTES.idle.core);
    const uMidCol = new THREE.Color(...PALETTES.idle.mid);
    const uOuterCol = new THREE.Color(...PALETTES.idle.outer);
    const uParallax = new THREE.Vector2(0, 0);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));

    const bhGeo = new THREE.PlaneGeometry(1, 1);
    const bhMat = new THREE.ShaderMaterial({
      vertexShader: BH_VERT,
      fragmentShader: BH_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uAspect: { value: 16 / 10 },
        uScale: { value: camDist * tanHalfFov },
        uRotZ: { value: baseRotZ },
        uParallax: { value: uParallax },
        uCoreCol: { value: uCoreCol },
        uMidCol: { value: uMidCol },
        uOuterCol: { value: uOuterCol },
      },
    });
    const bhQuad = new THREE.Mesh(bhGeo, bhMat);
    bhQuad.position.z = 0;
    bhQuad.renderOrder = 2;
    scene.add(bhQuad);
    disposables.push(bhGeo, bhMat);

    let targetTiltX = 0;
    let targetTiltY = 0;
    const onPointer = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      targetTiltY = Math.max(-1, Math.min(1, nx)) * 0.13;
      targetTiltX = Math.max(-1, Math.min(1, ny)) * 0.09;
    };
    const onLeave = () => {
      targetTiltX = 0;
      targetTiltY = 0;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerleave', onLeave);

    const resize = () => {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const hPx = Math.max(1, r.height);
      const aspect = w / hPx;
      renderer.setSize(w, hPx, false);
      camera.aspect = aspect;

      // Dış titanyum halka (r ≈ 4.65) her ekran oranında kenardan kesilmeden tam sığsın
      const fitDist = aspect < 1.42 ? camDist * (1.42 / Math.max(0.75, aspect)) : camDist;
      camera.position.z = fitDist;
      camera.updateProjectionMatrix();

      const halfH = fitDist * tanHalfFov;
      const planeH = halfH * 2;
      const planeW = planeH * aspect;
      bhQuad.scale.set(planeW, planeH, 1);
      bhMat.uniforms.uAspect.value = aspect;
      bhMat.uniforms.uScale.value = halfH;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let prev = performance.now();
    let elapsed = 0;
    let smoothLevel = 0;
    let curTiltX = 0;
    let curTiltY = 0;
    const curCore = new THREE.Color(...PALETTES.idle.core);
    const curMid = new THREE.Color(...PALETTES.idle.mid);
    const curOuter = new THREE.Color(...PALETTES.idle.outer);
    const tgtCore = new THREE.Color();
    const tgtMid = new THREE.Color();
    const tgtOuter = new THREE.Color();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = stateRef.current;

      const rawLv = st === 'speaking'
        ? levelRef.current()
        : st === 'listening'
          ? 0.24 + 0.15 * Math.sin(now / 150) * Math.cos(now / 71)
          : st === 'thinking'
            ? 0.28 + 0.14 * Math.sin(now / 105)
            : 0.025 * (0.5 + 0.5 * Math.sin(now / 1200));
      smoothLevel += (rawLv - smoothLevel) * 0.2;

      const mult = st === 'thinking' ? 2.4 : st === 'speaking' ? 1.55 + smoothLevel * 1.2 : st === 'listening' ? 1.3 : 0.72;
      elapsed += dt * mult;

      const pal = PALETTES[st];
      tgtCore.setRGB(...pal.core);
      tgtMid.setRGB(...pal.mid);
      tgtOuter.setRGB(...pal.outer);
      curCore.lerp(tgtCore, 0.06);
      curMid.lerp(tgtMid, 0.06);
      curOuter.lerp(tgtOuter, 0.06);

      uCoreCol.copy(curCore);
      uMidCol.copy(curMid);
      uOuterCol.copy(curOuter);
      goldEdgeMat.color.copy(curMid);
      goldInner.intensity = 42 + smoothLevel * 28;

      curTiltX += (targetTiltX - curTiltX) * 0.07;
      curTiltY += (targetTiltY - curTiltY) * 0.07;
      const swayX = Math.sin(elapsed * 0.35) * 0.014;
      const swayZ = Math.cos(elapsed * 0.28) * 0.011;

      diskGrp.rotation.x = bezelBaseRotX + curTiltX + swayX;
      diskGrp.rotation.y = baseRotY + curTiltY;
      diskGrp.rotation.z = baseRotZ + swayZ;

      bezelSpinner.rotation.y += dt * 0.10 * mult;
      bezelMesh.rotation.y += dt * 0.04 * mult;

      uParallax.set(curTiltY, -curTiltX);
      bhMat.uniforms.uRotZ.value = baseRotZ + swayZ;
      bhMat.uniforms.uTime.value = elapsed;
      bhMat.uniforms.uLevel.value = smoothLevel;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerleave', onLeave);
      disposables.forEach(d => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div ref={hostRef} className="m2-core m2-core-3d m2-core-eclipse" aria-hidden="true">
      {/* Referans görseldeki arka plan hassas altın teknik nişangâh halkası ve telemetri düğümleri */}
      <svg className="m2-eclipse-reticle" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="ecNode" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff6d6" />
            <stop offset="45%" stopColor="#f0be6a" />
            <stop offset="100%" stopColor="#f0be6a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="500" cy="350" r="248" fill="none" stroke="rgba(240,190,106,0.28)" strokeWidth="1.2" />
        <circle cx="500" cy="350" r="266" fill="none" stroke="rgba(240,190,106,0.10)" strokeWidth="0.9" strokeDasharray="3 8" />
        <path d="M500 84v24 M500 592v24 M234 350h24 M742 350h24" stroke="rgba(240,190,106,0.34)" strokeWidth="1.2" />
        <path d="M324 176 L296 148 L224 148" fill="none" stroke="rgba(240,190,106,0.35)" strokeWidth="1" />
        <circle cx="324" cy="176" r="10" fill="url(#ecNode)" opacity="0.55" />
        <circle cx="324" cy="176" r="2.8" fill="#fff2cc" />
        <circle cx="324" cy="176" r="8" fill="none" stroke="rgba(240,190,106,0.45)" strokeWidth="0.9" />
        <path d="M686 154 L710 128 L774 128" fill="none" stroke="rgba(240,190,106,0.30)" strokeWidth="1" />
        <circle cx="686" cy="154" r="2.5" fill="#f0be6a" />
        <path d="M668 532 L696 560 L768 560" fill="none" stroke="rgba(240,190,106,0.35)" strokeWidth="1" />
        <circle cx="668" cy="532" r="10" fill="url(#ecNode)" opacity="0.55" />
        <circle cx="668" cy="532" r="2.8" fill="#fff2cc" />
        <circle cx="668" cy="532" r="8" fill="none" stroke="rgba(240,190,106,0.45)" strokeWidth="0.9" />
        <path d="M312 536 L284 562 L236 562" fill="none" stroke="rgba(240,190,106,0.28)" strokeWidth="1" />
        <circle cx="312" cy="536" r="2.5" fill="#f0be6a" />
      </svg>
    </div>
  );
}

/** Konsept 4'teki alt durum kapsülü: "JARVIS HAZIR — KOMUT BEKLENİYOR" + canlı altın harmonik ses dalgası */
export function EclipseWavePill({
  state,
  label,
  sub,
  level,
}: {
  state: CoreState;
  label: string;
  sub: string;
  level: () => number;
}) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const stRef = useRef(state);
  stRef.current = state;
  const lvRef = useRef(level);
  lvRef.current = level;

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let phase = 0;
    let smooth = 0.14;
    let prev = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = stRef.current;
      const raw = st === 'speaking'
        ? Math.max(0.24, lvRef.current() * 1.15)
        : st === 'listening'
          ? 0.42 + 0.18 * Math.sin(now / 140)
          : st === 'thinking'
            ? 0.36 + 0.14 * Math.sin(now / 100)
            : 0.22 + 0.05 * Math.sin(now / 900);
      smooth += (raw - smooth) * 0.18;
      phase += dt * (st === 'thinking' ? 5.2 : st === 'speaking' ? 4.4 : 2.1);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = cv.clientWidth || 168;
      const h = cv.clientHeight || 28;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const mid = h * 0.5;
      const strands = [
        { amp: 0.95, freq: 3.1, spd: 1.0, col: 'rgba(255, 241, 200, 0.92)', lw: 1.45 },
        { amp: 0.72, freq: 4.3, spd: -1.25, col: 'rgba(240, 190, 106, 0.68)', lw: 1.15 },
        { amp: 0.52, freq: 2.2, spd: 0.72, col: 'rgba(218, 150, 62, 0.46)', lw: 1.0 },
      ];

      ctx.shadowColor = 'rgba(240, 190, 106, 0.65)';
      ctx.shadowBlur = 7;

      for (const s of strands) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const u = x / w;
          const env = Math.pow(Math.sin(u * Math.PI), 1.65);
          const y = mid + Math.sin(u * Math.PI * 2 * s.freq + phase * s.spd) * env * (h * 0.44) * smooth * s.amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = s.col;
        ctx.lineWidth = s.lw;
        ctx.stroke();
      }
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="m2-eclipse-pill" aria-live="polite">
      <div className="m2-eclipse-pill-txt">
        <b>JARVIS {label}</b>
        <span className="m2-eclipse-pill-sep">—</span>
        <span>{sub}</span>
      </div>
      <canvas ref={cvRef} className="m2-eclipse-wave" />
    </div>
  );
}
