// 🧲 7. 3B Sıvı Metal / Ferrofluid Küre — Ses Frekansına & Parmağına Tepki Veren Manyetik Cıva Dikenleri (Three.js GLSL)
import * as THREE from 'three';

export type FerroTheme = 'obsidyen' | 'civa' | 'plazma';

export interface FerroController {
  setAudio: (bass: number, mid: number) => void;
  setTheme: (t: FerroTheme) => void;
  pulse: () => void;
  dispose: () => void;
}

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uBass;
  uniform float uMid;
  uniform float uPulse;
  uniform vec3 uMagnet;
  uniform float uMagOn;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisp;

  // Hızlı 3B değer gürültüsü
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float spikeField(vec3 p) {
    float n1 = noise(p * 2.8 + vec3(uTime * 0.55, -uTime * 0.42, uTime * 0.35));
    float n2 = noise(p * 5.6 - vec3(uTime * 0.8, uTime * 0.65, -uTime * 0.5));
    // Sivri ferrofluid dikenleri (pow ile tepe sivrileştirilir)
    float ridge = pow(max(0.0, n1 * 0.68 + n2 * 0.36), 2.4);
    float magPull = 0.0;
    if (uMagOn > 0.5) {
      float align = max(0.0, dot(normalize(p), normalize(uMagnet)));
      float localSpike = pow(align, 4.5) * (0.45 + 0.85 * pow(noise(p * 8.5 + uTime * 1.4), 1.8));
      magPull = localSpike * 0.92;
    }
    float amp = 0.34 + uBass * 0.72 + uMid * 0.25 + uPulse * 0.55;
    return ridge * amp + magPull;
  }

  void main() {
    vec3 dir = normalize(position);
    float d = spikeField(dir);
    vec3 displaced = position + dir * d;

    // Analitik sonlu fark normali (keskin metalik diken parlamaları için!)
    vec3 t1 = normalize(cross(dir, abs(dir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(dir, t1);
    float eps = 0.035;
    vec3 p1 = normalize(dir + t1 * eps);
    vec3 p2 = normalize(dir + t2 * eps);
    vec3 d1 = (p1 * length(position) + p1 * spikeField(p1)) - displaced;
    vec3 d2 = (p2 * length(position) + p2 * spikeField(p2)) - displaced;
    vec3 nObj = normalize(cross(d1, d2));
    if (dot(nObj, dir) < 0.0) nObj = -nObj;

    vDisp = d;
    vNormal = normalize(mat3(modelMatrix) * nObj);
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying float vDisp;
  uniform vec3 uBaseCol;
  uniform vec3 uRimCol;
  uniform vec3 uSpecCol;
  uniform float uTime;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 R = reflect(-V, N);

    // 3 stüdyo ışığıyla ıslak sıvı cıva yansıması
    vec3 L1 = normalize(vec3(3.0, 4.0, 4.0));
    vec3 L2 = normalize(vec3(-4.0, 1.5, 2.0));
    vec3 L3 = normalize(vec3(0.0, -3.5, 2.5));

    float s1 = pow(max(0.0, dot(R, L1)), 42.0);
    float s2 = pow(max(0.0, dot(R, L2)), 26.0);
    float s3 = pow(max(0.0, dot(R, L3)), 18.0);
    float fres = pow(1.0 - max(0.0, dot(N, V)), 3.2);

    // Ortam şerit yansıması (sıvı krom hissi)
    float envBand = smoothstep(0.15, 0.92, sin(R.y * 5.0 + R.x * 2.5 + uTime * 0.4) * 0.5 + 0.5);

    vec3 col = uBaseCol * (0.25 + 0.55 * envBand);
    col += uRimCol * fres * (0.95 + vDisp * 0.7);
    col += uSpecCol * (s1 * 1.4 + s2 * 0.65);
    col += uRimCol * s3 * 0.45;
    // Diken uçlarında sıcak metalik parlama
    col += uRimCol * smoothstep(0.35, 1.1, vDisp) * 0.42;

    col = col / (1.0 + col * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const THEME_COLS: Record<FerroTheme, { base: number; rim: number; spec: number }> = {
  obsidyen: { base: 0x161922, rim: 0xf0be6a, spec: 0xfff5dc },
  civa: { base: 0x768396, rim: 0x8be9ff, spec: 0xffffff },
  plazma: { base: 0x261248, rim: 0xff4fd8, spec: 0x62f2ff },
};

export function createFerroEngine(host: HTMLElement): FerroController {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
  camera.position.set(0, 0, 5.2);

  const u = {
    uTime: { value: 0 },
    uBass: { value: 0.18 },
    uMid: { value: 0.12 },
    uPulse: { value: 0 },
    uMagnet: { value: new THREE.Vector3(0, 0, 1) },
    uMagOn: { value: 0 },
    uBaseCol: { value: new THREE.Color(THEME_COLS.obsidyen.base) },
    uRimCol: { value: new THREE.Color(THEME_COLS.obsidyen.rim) },
    uSpecCol: { value: new THREE.Color(THEME_COLS.obsidyen.spec) },
  };

  const geo = new THREE.IcosahedronGeometry(1.42, 42);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  // Alt manyetik alan halkaları
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.015, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0xf0be6a, transparent: true, opacity: 0.32 }),
  );
  ring1.rotation.x = Math.PI * 0.44;
  scene.add(ring1);

  let targetBass = 0;
  let targetMid = 0;
  let pulseVal = 0.5;
  let pointerActive = false;

  const onMove = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    const ny = -(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1);
    u.uMagnet.value.set(nx * 1.4, ny * 1.4, 1.0).normalize();
    pointerActive = true;
  };
  const onDown = (e: PointerEvent) => { onMove(e); pulseVal = 0.9; };
  const onLeave = () => { pointerActive = false; };

  const dom = renderer.domElement;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerup', onLeave);
  dom.addEventListener('pointerleave', onLeave);

  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let raf = 0;
  const t0 = performance.now();
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const t = (now - t0) / 1000;
    u.uTime.value = t;

    // Mikrofon kapalıysa canlı ritmik nabız, açıksa gerçek ses bası
    const autoBeat = 0.16 + 0.12 * Math.pow(Math.sin(t * 2.6) * 0.5 + 0.5, 3);
    const b = Math.max(autoBeat, targetBass);
    u.uBass.value += (b - u.uBass.value) * 0.22;
    u.uMid.value += (targetMid - u.uMid.value) * 0.22;
    pulseVal *= 0.92;
    u.uPulse.value = pulseVal;
    u.uMagOn.value += ((pointerActive ? 1 : 0) - u.uMagOn.value) * 0.16;

    mesh.rotation.y = t * 0.22;
    mesh.rotation.x = Math.sin(t * 0.35) * 0.18;
    ring1.rotation.z = t * 0.4;
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return {
    setAudio: (bass, mid) => { targetBass = bass; targetMid = mid; },
    setTheme: th => {
      const c = THEME_COLS[th];
      u.uBaseCol.value.setHex(c.base);
      u.uRimCol.value.setHex(c.rim);
      u.uSpecCol.value.setHex(c.spec);
      (ring1.material as THREE.MeshBasicMaterial).color.setHex(c.rim);
    },
    pulse: () => { pulseVal = 1.1; },
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onLeave);
      dom.removeEventListener('pointerleave', onLeave);
      geo.dispose();
      mat.dispose();
      ring1.geometry.dispose();
      (ring1.material as THREE.Material).dispose();
      renderer.dispose();
      dom.remove();
    },
  };
}
