// Konsept 4 · Eclipse Horizon — %100 gerçek zamanlı 3B sahne (görsel/PNG YOK)
// - Kara delik: Schwarzschild jeodezik ışın izleme (GPU). Işık bükülmesi, jilet gibi ayrık foton halkası,
//   parlak ipeksi üst/alt mercek kemerleri, sıcak altın yıldız tozu sarmalı ve Doppler ışıması gerçek zamanlı.
// - Titanyum bezel: LatheGeometry eğimli koyu fırçalanmış titanyum profil (PBR + özel koyu stüdyo yansıması) + altın şeritler.
// - Dış kılavuz teli, altın düğümler, teknik nişangah ve 3B yıldız tozu gerçek 3B nesnelerdir; kamera paralaksla döner.
import * as THREE from 'three';
import { headPose } from './headTracker';

export type EclipseState = 'idle' | 'listening' | 'thinking' | 'speaking';

const R_IN = 2.68; // ISCO'ya yakın iç kenar (foton halkası ile kemer arasında Konsept 4'teki koyu boşluğu korur)
const R_OUT = 9.5; // diskin dış yıldız tozu sınırı
const RB = 11.2; // ışın izleme sınır küresi
const RING_IN = 10.65; // koyu titanyum bezel iç yarıçapı
const RING_OUT = 11.78; // koyu titanyum bezel dış yarıçapı
const WIRE_R = 12.38; // dış ince kılavuz teli
const ELEV = 0.255; // kamera akresyon düzleminin ~14.6° üstünde
const RING_PITCH = 0.14; // bezelin ekstra eğimi (toplam ~22.6° — kemeri temiz çerçeveler)
const ROLL = 0.33; // sol-alt → sağ-üst ~19°
const FOV = 25;

const HOLE_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const HOLE_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vWorld;
  uniform float uTime;
  uniform float uFlow;
  uniform float uLevel;
  uniform vec3 uTint;

  #define RIN ${R_IN.toFixed(3)}
  #define ROUT ${R_OUT.toFixed(3)}
  #define RBOUND ${RB.toFixed(3)}

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x),
          mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x),
          mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z);
  }

  // İpeksi, belirgin koyu/parlak kontrastlı spiral plazma şeritleri
  float silk(float r, float a) {
    float sa = a + 1.65 * log(max(r, 1.0));
    vec2 cs1 = vec2(cos(sa), sin(sa));
    vec2 cs2 = vec2(cos(sa * 2.0 + 0.9), sin(sa * 2.0 + 0.9));
    float f1 = noise3(vec3(cs1 * 1.15, r * 3.6));
    float f2 = noise3(vec3(cs2 * 1.75, r * 11.8 + 2.4));
    float f3 = noise3(vec3(cs1 * 2.9, r * 29.0 + 6.1));
    float rib = 0.5 + 0.5 * sin(r * 6.8 + f1 * 4.5 + sa * 1.0);
    return f1 * 0.36 + f2 * 0.32 + f3 * 0.16 + rib * 0.22;
  }

  // Konsept 4 sıcak şampanya-altın paleti
  vec3 palette(float t) {
    vec3 deep  = vec3(0.48, 0.20, 0.05);
    vec3 amber = vec3(0.90, 0.52, 0.18);
    vec3 gold  = vec3(1.00, 0.78, 0.45);
    vec3 cream = vec3(1.00, 0.94, 0.81);
    vec3 white = vec3(1.00, 0.99, 0.96);
    vec3 c = mix(deep, amber, smoothstep(0.0, 0.26, t));
    c = mix(c, gold, smoothstep(0.26, 0.62, t));
    c = mix(c, cream, smoothstep(0.62, 1.15, t));
    c = mix(c, white, smoothstep(1.15, 2.0, t));
    return c;
  }

  // Organik serpilmiş altın yıldız tozu (açı + Kepler dönüşüyle gerçek 2B uzayda dağılır — çizgi izi yok!)
  float starDust(float r, float aRot) {
    float z = smoothstep(3.4, 5.2, r) * (1.0 - smoothstep(ROUT * 0.72, ROUT + 0.35, r));
    if (z <= 0.001) return 0.0;
    vec2 p1 = vec2(cos(aRot), sin(aRot)) * r;

    vec2 g1 = p1 * 5.2;
    vec2 i1 = floor(g1);
    vec2 f1 = fract(g1) - 0.5;
    float h1 = hash12(i1);
    vec2 j1 = (vec2(hash12(i1 + 13.7), hash12(i1 + 41.3)) - 0.5) * 0.72;
    float d1 = smoothstep(0.16, 0.0, length(f1 - j1)) * step(0.82, h1);

    vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * p1 * 9.8;
    vec2 i2 = floor(p2);
    vec2 f2 = fract(p2) - 0.5;
    float h2 = hash12(i2 + 97.1);
    vec2 j2 = (vec2(hash12(i2 + 23.1), hash12(i2 + 67.9)) - 0.5) * 0.72;
    float d2 = smoothstep(0.17, 0.0, length(f2 - j2)) * step(0.84, h2) * 0.72;

    float tw1 = 0.65 + 0.35 * sin(uTime * 2.5 + h1 * 45.0);
    float tw2 = 0.65 + 0.35 * sin(uTime * 3.1 + h2 * 37.0);
    return (d1 * tw1 + d2 * tw2) * z;
  }

  // Disk düzlemi kesişiminde yayılım (renk) ve opaklık
  vec4 diskSample(vec3 q, vec3 v, int hitIndex) {
    float r = length(q.xz);
    if (r < RIN - 0.1 || r > ROUT + 0.4) return vec4(0.0);
    float a = atan(q.z, q.x);

    // Kepler akışı: çift fazlı sürekli akış
    float w = 2.0 * pow(r, -1.45);
    float P = 28.0;
    float t1 = mod(uFlow, P);
    float t2 = mod(uFlow + P * 0.5, P);
    float k = abs(t1 / P * 2.0 - 1.0);
    float s = mix(silk(r, a - w * t1), silk(r, a - w * t2), k);
    float ribbons = pow(smoothstep(0.26, 0.86, s), 1.25);

    // Keskin ama ipeksi iç halka + Konsept 4'teki zarif daralan dış kanatlar
    float inner = smoothstep(RIN, RIN + 0.58, r);
    float outer = 1.0 - smoothstep(ROUT * 0.44, ROUT * 0.94, r);
    float prof = pow(RIN / r, 2.05);
    float dens = inner * outer * (0.20 + 1.08 * ribbons);

    // Göreli Doppler parlaması: SOL kanat daha parlak şampanya-krem, sağ kanat sıcak altın
    vec3 vel = normalize(vec3(q.z, 0.0, -q.x)) * sqrt(0.44 / r);
    float beta = length(vel);
    float cosT = dot(normalize(vel), -normalize(v));
    float g = sqrt(1.0 - beta * beta) / (1.0 - beta * cosT);
    float dop = mix(1.0, g * g * g, 0.28);

    // İç bölgedeki dairesel mercek kemerini vurgula, uzak arka kısım şişkinleşmesin
    float lensBoost = hitIndex >= 1 ? 1.15 : 1.0;

    float I = dens * prof * dop * lensBoost * (1.0 + uLevel * 0.65);
    vec3 col = palette(I * 1.18) * I * 4.35;

    // Organik dış yıldız tozu + ince spiral pus
    float dust = starDust(r, a - w * uFlow * 0.14);
    float spiralArm = smoothstep(0.34, 0.88, s);
    col += vec3(1.0, 0.89, 0.66) * dust * (1.0 + 1.1 * spiralArm) * 1.95;
    float dustZone = smoothstep(3.8, 5.6, r) * (1.0 - smoothstep(ROUT * 0.68, ROUT + 0.2, r));
    float haze = dustZone * spiralArm * 0.15;
    col += vec3(0.92, 0.64, 0.34) * haze;

    float alpha = clamp(dens * prof * 2.4 + dust * 0.72 + haze * 1.4, 0.0, 0.96);
    return vec4(col, alpha);
  }

  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vWorld - cameraPosition);

    // Sınır küresine analitik giriş
    float b = dot(ro, rd);
    float c = dot(ro, ro) - RBOUND * RBOUND;
    float disc = b * b - c;
    if (disc < 0.0) discard;
    float t0 = -b - sqrt(disc);
    if (t0 < 0.0) t0 = 0.0;

    vec3 p = ro + rd * t0;
    vec3 v = rd;
    vec3 hv = cross(p, v);
    float h2 = dot(hv, hv);
    float impactB = sqrt(h2);

    float r = length(p);
    vec3 acc = -1.5 * h2 * p / pow(r, 5.0);
    float minR = 100.0;
    vec3 col = vec3(0.0);
    float alpha = 0.0;
    bool captured = false;
    bool escaped = false;
    int hits = 0;

    for (int i = 0; i < 155; i++) {
      r = length(p);
      minR = min(minR, r);
      if (r < 1.0) { captured = true; break; }
      if (r > RBOUND + 0.02 && dot(p, v) > 0.0) { escaped = true; break; }
      float ds = clamp(0.115 * r, 0.038, 0.85);
      vec3 vh = v + acc * (0.5 * ds);
      vec3 pn = p + vh * ds;
      float rn = length(pn);
      vec3 accn = -1.5 * h2 * pn / pow(rn, 5.0);
      v = vh + accn * (0.5 * ds);

      if (p.y * pn.y < 0.0) {
        float tt = p.y / (p.y - pn.y);
        vec3 q = mix(p, pn, tt);
        vec4 d = diskSample(q, v, hits);
        col += (1.0 - alpha) * d.rgb;
        alpha += (1.0 - alpha) * d.a;
        hits++;
      }
      p = pn;
      acc = accn;
      if (alpha > 0.985) break;
    }
    if (!escaped && !captured && alpha < 0.985) captured = true;

    // 1) Jilet gibi keskin, tam daire foton halkası (olay ufkunu netçe sarar, kemerden ayrık parlar)
    float photonSharp = 0.0;
    if (escaped) {
      float dm = max(0.0, minR - 1.50);
      photonSharp = exp(-dm * 22.0) * 2.5 + exp(-dm * 6.0) * 0.28;
    } else if (captured) {
      float edge = smoothstep(2.49, 2.598, impactB);
      photonSharp = edge * 1.15;
    }
    vec3 ringCol = vec3(1.0, 0.96, 0.86) * photonSharp * (1.0 + uLevel * 0.45);
    col += (1.0 - alpha * 0.55) * ringCol;

    // 2) Sıcak altın sinematik atmosfer / bloom hâlesi
    if (!captured) {
      float haloR = max(0.0, impactB - 2.65);
      float warmGlow = exp(-haloR * 0.68) * 0.30 + exp(-haloR * 0.26) * 0.08;
      col += vec3(0.95, 0.66, 0.30) * warmGlow * (1.0 - alpha * 0.45) * (1.0 + uLevel * 0.4);
    }

    col *= uTint;
    // ACES filmik ton eşleme
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = clamp(col, 0.0, 1.0);

    float lum = max(col.r, max(col.g, col.b));
    float outA = captured ? 1.0 : clamp(max(alpha, smoothstep(0.008, 0.22, lum)), 0.0, 1.0);
    if (outA < 0.004) discard;
    gl_FragColor = vec4(col, outA);
  }
`;

function brushedTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < 2600; i++) {
    const y = Math.random() * cv.height;
    const x = Math.random() * cv.width;
    const len = 120 + Math.random() * 720;
    const v = 86 + Math.random() * 64;
    ctx.strokeStyle = `rgba(${v},${v},${v},${0.10 + Math.random() * 0.22})`;
    ctx.lineWidth = 0.5 + Math.random() * 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(8, 1);
  return t;
}

/** Sert beyaz pencere yansımaları olmadan 360° pürüzsüz saten koyu fırçalanmış titanyum stüdyo ortam haritası */
function createDarkTitaniumEnv(renderer: THREE.WebGLRenderer): { tex: THREE.Texture; pmrem: THREE.PMREMGenerator } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x282d36);

  // Yarım küre stüdyo ışığı + yumuşak degrade yansıma şeritleri (saf siyah boşluk bırakmaz!)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(28, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vP;
        void main() {
          float y = vP.y * 0.5 + 0.5;
          vec3 low = vec3(0.14, 0.16, 0.20);
          vec3 mid = vec3(0.28, 0.31, 0.37);
          vec3 top = vec3(0.46, 0.49, 0.55);
          vec3 c = mix(low, mid, smoothstep(0.15, 0.55, y));
          c = mix(c, top, smoothstep(0.55, 0.95, y));
          // Yumuşak sıcak altın yan yansıma + soğuk çelik üst parıltı
          float warm = pow(max(0.0, dot(vP, normalize(vec3(0.65, 0.25, -0.65)))), 3.0);
          float cool = pow(max(0.0, dot(vP, normalize(vec3(-0.6, 0.55, 0.55)))), 3.0);
          c += vec3(0.42, 0.30, 0.15) * warm + vec3(0.28, 0.32, 0.40) * cool;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    }),
  );
  envScene.add(dome);

  const tex = pmrem.fromScene(envScene, 0.05).texture;
  dome.geometry.dispose();
  (dome.material as THREE.Material).dispose();
  return { tex, pmrem };
}

function glowTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,244,214,1)');
  g.addColorStop(0.22, 'rgba(255,204,126,0.55)');
  g.addColorStop(0.55, 'rgba(240,165,78,0.14)');
  g.addColorStop(1, 'rgba(240,160,70,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function circlePoints(radius: number, seg: number, plane: 'xz' | 'xy'): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push(plane === 'xz'
      ? new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)
      : new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return pts;
}

export interface EclipseSceneOpts {
  getState: () => EclipseState;
  getLevel: () => number;
  fixedTime?: number;
  maxPixelRatio?: number;
}

const TINTS: Record<EclipseState, [number, number, number]> = {
  idle: [1.0, 1.0, 1.0],
  listening: [1.06, 1.03, 0.95],
  thinking: [1.12, 0.92, 0.76],
  speaking: [1.09, 1.02, 0.9],
};

export function createEclipseScene(host: HTMLElement, opts: EclipseSceneOpts): () => void {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return () => {};
  }
  const maxPR = opts.maxPixelRatio ?? 1.5;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, maxPR);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = 'm2-core-3d-canvas';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const { tex: envTex, pmrem } = createDarkTitaniumEnv(renderer);
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 400);
  let camDist = 56;

  // ── Kara delik (ışın izlenen billboard düzlem, merkezde) ──
  const holeUniforms = {
    uTime: { value: 0 },
    uFlow: { value: 0 },
    uLevel: { value: 0 },
    uTint: { value: new THREE.Color(1, 1, 1) },
  };
  const holeMat = new THREE.ShaderMaterial({
    vertexShader: HOLE_VERT,
    fragmentShader: HOLE_FRAG,
    uniforms: holeUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    toneMapped: false,
  });
  const holeGeo = new THREE.PlaneGeometry(RB * 2.4, RB * 2.4);
  const hole = new THREE.Mesh(holeGeo, holeMat);
  hole.renderOrder = 5;
  hole.frustumCulled = false;
  scene.add(hole);

  // ── Fırçalanmış KOYU titanyum bezel grubu ──
  const bezelGroup = new THREE.Group();
  bezelGroup.rotation.x = RING_PITCH;
  scene.add(bezelGroup);

  const H = 0.155;
  const prof = [
    new THREE.Vector2(RING_IN, -H * 0.55),
    new THREE.Vector2(RING_IN, H * 0.55),
    new THREE.Vector2(RING_IN + 0.10, H),
    new THREE.Vector2(RING_OUT - 0.10, H),
    new THREE.Vector2(RING_OUT, H * 0.55),
    new THREE.Vector2(RING_OUT, -H * 0.55),
    new THREE.Vector2(RING_OUT - 0.08, -H),
    new THREE.Vector2(RING_IN + 0.08, -H),
    new THREE.Vector2(RING_IN, -H * 0.55),
  ];
  const ringGeo = new THREE.LatheGeometry(prof, 360);
  const brushed = brushedTexture();
  const ringMat = new THREE.MeshPhysicalMaterial({
    color: 0x454b56,
    metalness: 0.86,
    roughness: 0.36,
    roughnessMap: brushed,
    bumpMap: brushed,
    bumpScale: 0.38,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
    anisotropy: 0.82,
    envMapIntensity: 1.05,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.renderOrder = 1;
  bezelGroup.add(ring);

  // İnce sıcak altın kenar şeritleri
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6bc72,
    metalness: 0.94,
    roughness: 0.26,
    emissive: 0x624014,
    emissiveIntensity: 0.8,
    envMapIntensity: 1.1,
  });
  const trimIn = new THREE.Mesh(new THREE.TorusGeometry(RING_IN + 0.045, 0.019, 8, 360), goldMat);
  trimIn.rotation.x = Math.PI / 2;
  trimIn.position.y = H * 0.98;
  const trimOut = new THREE.Mesh(new THREE.TorusGeometry(RING_OUT - 0.045, 0.017, 8, 360), goldMat);
  trimOut.rotation.x = Math.PI / 2;
  trimOut.position.y = H * 0.98;
  const trimMid = new THREE.Mesh(new THREE.TorusGeometry((RING_IN + RING_OUT) * 0.5, 0.008, 6, 360), new THREE.MeshBasicMaterial({ color: 0x111318 }));
  trimMid.rotation.x = Math.PI / 2;
  trimMid.position.y = H * 1.01;
  trimIn.renderOrder = trimOut.renderOrder = trimMid.renderOrder = 1;
  bezelGroup.add(trimIn, trimOut, trimMid);

  // Bezel yüzeyine gömülü zarif ince altın bölme çizgileri
  const tickGeo = new THREE.BoxGeometry(0.022, 0.012, RING_OUT - RING_IN - 0.06);
  const tickMat = new THREE.MeshBasicMaterial({ color: 0xdcb46c, transparent: true, opacity: 0.78 });
  [0.28, 1.32, 2.38, 3.44, 4.48, 5.45].forEach(a => {
    const t = new THREE.Mesh(tickGeo, tickMat);
    const rm = (RING_IN + RING_OUT) / 2;
    t.position.set(Math.cos(a) * rm, H + 0.008, Math.sin(a) * rm);
    t.rotation.y = -a + Math.PI / 2;
    t.renderOrder = 1;
    bezelGroup.add(t);
  });

  // Sinematik stüdyo ışıkları + merkezden gelen sıcak altın parıltı
  const keyLight = new THREE.DirectionalLight(0xeef2f8, 1.35);
  keyLight.position.set(-16, 18, 20);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xffc375, 1.1);
  rimLight.position.set(18, 7, -14);
  scene.add(rimLight);
  const coreLight = new THREE.PointLight(0xffbd64, 34, 30, 1.5);
  coreLight.position.set(0, 0.8, 0);
  scene.add(coreLight);
  scene.add(new THREE.AmbientLight(0x282d38, 0.65));

  // ── Dış ince kılavuz teli + altın düğümler ──
  const wireGeo = new THREE.BufferGeometry().setFromPoints(circlePoints(WIRE_R, 256, 'xz'));
  const wireMat = new THREE.LineBasicMaterial({ color: 0xbba98d, transparent: true, opacity: 0.36, toneMapped: false });
  const wire = new THREE.LineLoop(wireGeo, wireMat);
  bezelGroup.add(wire);

  const glowTex = glowTexture();
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false });
  const nodeGeo = new THREE.SphereGeometry(0.068, 12, 12);
  const sprites: THREE.Sprite[] = [];
  const addNode = (pos: THREE.Vector3, size: number, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(nodeGeo, nodeMat);
    m.position.copy(pos);
    parent.add(m);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    s.position.copy(pos);
    s.scale.setScalar(size);
    parent.add(s);
    sprites.push(s);
  };
  [2.85, 0.14, 3.82, 5.72].forEach(a => addNode(new THREE.Vector3(Math.cos(a) * WIRE_R, 0, Math.sin(a) * WIRE_R), 0.72, bezelGroup));
  [0.72, 4.18].forEach(a => addNode(new THREE.Vector3(Math.cos(a) * RING_OUT, H, Math.sin(a) * RING_OUT), 0.58, bezelGroup));

  // ── Ekrana dönük teknik nişangah çemberi ──
  const reticle = new THREE.Group();
  const retMat = new THREE.LineBasicMaterial({ color: 0xa59a89, transparent: true, opacity: 0.28, toneMapped: false });
  const RET_R = 7.45;
  reticle.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(circlePoints(RET_R, 200, 'xy')), retMat));
  const tickMat2 = new THREE.LineBasicMaterial({ color: 0xd4ae70, transparent: true, opacity: 0.58, toneMapped: false });
  const seg = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), tickMat2);
  reticle.add(seg(new THREE.Vector3(0, RET_R - 0.45, 0), new THREE.Vector3(0, RET_R + 0.55, 0)));
  reticle.add(seg(new THREE.Vector3(-RET_R - 0.35, 0, 0), new THREE.Vector3(-RET_R + 0.55, 0, 0)));
  reticle.add(seg(new THREE.Vector3(RET_R - 0.55, 0, 0), new THREE.Vector3(RET_R + 0.35, 0, 0)));
  const nodeRingGeo = new THREE.BufferGeometry().setFromPoints(circlePoints(0.32, 40, 'xy'));
  [2.32, -1.02].forEach(a => {
    const pos = new THREE.Vector3(Math.cos(a) * RET_R, Math.sin(a) * RET_R, 0);
    const lr = new THREE.LineLoop(nodeRingGeo, tickMat2);
    lr.position.copy(pos);
    reticle.add(lr);
    addNode(pos, 0.48, reticle);
  });
  scene.add(reticle);

  // ── 3B serbest yüzen altın yıldız tozu parçacıkları ──
  const dustN = 320;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    const rr = 5.2 + Math.pow(Math.random(), 0.72) * 5.6;
    const a = Math.random() * Math.PI * 2;
    dustPos[i * 3] = Math.cos(a) * rr;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 1.05 * (rr / 8);
    dustPos[i * 3 + 2] = Math.sin(a) * rr;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    size: 0.21,
    color: 0xffe4b2,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.renderOrder = 3;
  scene.add(dust);

  // ── Kamera yerleşimi ──
  const target = new THREE.Vector3(0, 0, 0);
  const placeCamera = (az: number, el: number, zoom = 1) => {
    const d = camDist / zoom;
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    camera.rotateZ(-ROLL);
    camera.updateMatrixWorld();
  };

  const fitPts = circlePoints(WIRE_R + 0.55, 72, 'xz').map(p => p.applyAxisAngle(new THREE.Vector3(1, 0, 0), RING_PITCH));
  const fit = () => {
    for (let it = 0; it < 4; it++) {
      placeCamera(0, ELEV, 1);
      camera.updateProjectionMatrix();
      let mx = 0;
      let my = 0;
      const v = new THREE.Vector3();
      for (const p of fitPts) {
        v.copy(p).project(camera);
        mx = Math.max(mx, Math.abs(v.x));
        my = Math.max(my, Math.abs(v.y));
      }
      const s = Math.max(mx / 0.94, my / 0.92, 0.2);
      camDist *= s;
    }
  };

  const resize = () => {
    const r = host.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fit();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let targetX = 0;
  let targetY = 0;
  const onPointer = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    targetX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    targetY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const onLeave = () => {
    targetX = 0;
    targetY = 0;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerleave', onLeave);

  let raf = 0;
  let prev = performance.now();
  let flow = opts.fixedTime ?? 0;
  let time = opts.fixedTime ?? 0;
  let smooth = 0;
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  const curTint = new THREE.Color(1, 1, 1);
  const tgtTint = new THREE.Color(1, 1, 1);
  let slowFrames = 0;
  let frameAvg = 16;

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    const st = opts.getState();
    const raw = st === 'speaking'
      ? opts.getLevel()
      : st === 'listening'
        ? 0.24 + 0.14 * Math.sin(now / 145) * Math.cos(now / 73)
        : st === 'thinking'
          ? 0.28 + 0.12 * Math.sin(now / 105)
          : 0.02 * (0.5 + 0.5 * Math.sin(now / 1100));
    smooth += (raw - smooth) * 0.2;
    const mult = st === 'thinking' ? 2.6 : st === 'speaking' ? 1.6 + smooth * 1.2 : st === 'listening' ? 1.4 : 1.0;
    if (opts.fixedTime === undefined) {
      flow += dt * mult;
      time += dt;
    }
    tgtTint.setRGB(...TINTS[st]);
    curTint.lerp(tgtTint, 0.06);
    holeUniforms.uTint.value.copy(curTint);
    holeUniforms.uTime.value = time;
    holeUniforms.uFlow.value = flow;
    holeUniforms.uLevel.value = smooth;

    const hx = headPose.active ? headPose.x : targetX;
    const hy = headPose.active ? -headPose.y : targetY;
    const hz = headPose.active ? headPose.z : 0;
    curX += (hx - curX) * (headPose.active ? 0.14 : 0.06);
    curY += (hy - curY) * (headPose.active ? 0.14 : 0.06);
    curZ += (hz - curZ) * 0.10;

    const azScale = headPose.active ? 0.58 : 0.22;
    const elScale = headPose.active ? 0.22 : 0.07;
    const az = curX * azScale + Math.sin(time * 0.11) * (headPose.active ? 0.015 : 0.05);
    const el = Math.max(-0.08, Math.min(0.68, ELEV + curY * elScale + Math.sin(time * 0.17) * 0.012));
    const zoom = 1 + curZ * 0.26;
    placeCamera(az, el, zoom);

    hole.quaternion.copy(camera.quaternion);
    reticle.quaternion.copy(camera.quaternion);
    reticle.position.set(0, 0, -2.2).applyQuaternion(camera.quaternion);
    dust.rotation.y = time * 0.035;
    const pulse = 0.85 + 0.15 * Math.sin(time * 2.2) + smooth * 0.4;
    for (const s of sprites) s.material.opacity = pulse;

    renderer.render(scene, camera);

    if (opts.fixedTime === undefined) {
      frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
      if (frameAvg > 24 && pixelRatio > 0.75) {
        if (++slowFrames > 90) {
          pixelRatio = Math.max(0.75, pixelRatio - 0.25);
          renderer.setPixelRatio(pixelRatio);
          resize();
          slowFrames = 0;
          frameAvg = 16;
        }
      } else slowFrames = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  if (opts.fixedTime !== undefined) frame(performance.now());
  else raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('pointerleave', onLeave);
    scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose());
      else if (mat) mat.dispose();
    });
    brushed.dispose();
    glowTex.dispose();
    envTex.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
