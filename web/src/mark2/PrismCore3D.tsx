// Konsept 1 (Obsidian Prism) · 60 FPS Three.js Sıvı Prizmatik Kuantum Çekirdek
// Organik dalgalanan camgöbeği-mor-amber yanardöner sıvı küre + ince camgöbeği ve altın yörünge halkaları
// + ince dereceli hassas pusula halkası (telifsiz özgün tasarım).
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CoreState } from '../lib/types';

const PRISM_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  varying float vWave;
  uniform float uTime;
  uniform float uLevel;
  void main() {
    vec3 p = position;
    float w1 = sin(p.x * 3.1 + uTime * 1.45) * cos(p.y * 2.9 - uTime * 1.15);
    float w2 = sin(p.z * 3.4 - uTime * 1.35 + p.x * 1.8) * cos(p.x * 2.4 + uTime * 0.9);
    float w3 = sin((p.x + p.y + p.z) * 4.2 + uTime * 1.9);
    float disp = (w1 * 0.52 + w2 * 0.34 + w3 * 0.14) * (0.14 + uLevel * 0.14);
    vWave = disp;
    vec3 displaced = p + normal * disp;
    vPos = displaced;
    vNormal = normalize(normalMatrix * normalize(normal + vec3(w1, w2, w3) * 0.22));
    vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const PRISM_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  varying float vWave;
  uniform float uTime;
  uniform float uLevel;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.1);

    // Sıvı cam prizmatik yanardöner renk geçişleri (camgöbeği ↔ menekşe ↔ altın/amber)
    float shift = 0.5 + 0.5 * sin(vPos.x * 2.8 - vPos.y * 2.4 + uTime * 1.1 + vWave * 7.0);
    float goldMask = smoothstep(0.15, 0.9, sin(vPos.x * 2.1 - vPos.y * 2.9 + uTime * 0.85) * 0.5 + 0.5);
    vec3 irid = mix(uPrimary, uSecondary, shift);
    irid = mix(irid, uAccent, goldMask * 0.52);

    // İnce inci/cam parlama şeritleri
    float ribbon = smoothstep(0.55, 0.96, abs(sin(vPos.y * 6.0 + vPos.z * 5.0 - uTime * 1.7)));
    vec3 innerCol = mix(irid * 0.32, irid * 1.15, fresnel * 0.85 + ribbon * 0.35);
    vec3 spec = vec3(0.95, 0.99, 1.0) * pow(fresnel, 3.4) * (0.85 + uLevel * 0.65);

    vec3 finalCol = innerCol + spec + irid * (uLevel * 0.35);
    float alpha = clamp(0.56 + fresnel * 0.42 + ribbon * 0.14, 0.0, 0.98);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

const INNER_GLOW_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform float uLevel;
  void main() {
    float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vNormal), normalize(vViewDir)))), 2.8);
    vec3 col = mix(uPrimary, uAccent, 0.35);
    gl_FragColor = vec4(col * (1.2 + uLevel * 0.8), rim * (0.48 + uLevel * 0.28));
  }
`;

const INNER_GLOW_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const PALETTES: Record<CoreState, { p: [number, number, number]; s: [number, number, number]; a: [number, number, number] }> = {
  idle: { p: [0.28, 0.88, 1.0], s: [0.56, 0.42, 0.98], a: [1.0, 0.76, 0.34] },
  listening: { p: [0.30, 0.98, 0.76], s: [0.25, 0.82, 1.0], a: [0.76, 1.0, 0.62] },
  thinking: { p: [1.0, 0.72, 0.28], s: [0.72, 0.38, 1.0], a: [0.35, 0.90, 1.0] },
  speaking: { p: [0.38, 0.94, 1.0], s: [0.64, 0.48, 1.0], a: [1.0, 0.82, 0.42] },
};

export function PrismCore3D({ state, level }: { state: CoreState; level: () => number }) {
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
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.className = 'm2-core-3d-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0, 7.6);

    const root = new THREE.Group();
    scene.add(root);

    const uPrimary = new THREE.Color(...PALETTES.idle.p);
    const uSecondary = new THREE.Color(...PALETTES.idle.s);
    const uAccent = new THREE.Color(...PALETTES.idle.a);

    const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

    // 1) Dış sıvı prizmatik küre + iç yumuşak enerji özü + hale
    const blobGeo = new THREE.IcosahedronGeometry(1.18, 6);
    const blobMat = new THREE.ShaderMaterial({
      vertexShader: PRISM_VERT,
      fragmentShader: PRISM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uPrimary: { value: uPrimary },
        uSecondary: { value: uSecondary },
        uAccent: { value: uAccent },
      },
    });
    const blobMesh = new THREE.Mesh(blobGeo, blobMat);
    root.add(blobMesh);

    const innerGeo = new THREE.IcosahedronGeometry(0.74, 4);
    const innerMat = new THREE.ShaderMaterial({
      vertexShader: PRISM_VERT,
      fragmentShader: PRISM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 2.1 },
        uLevel: { value: 0 },
        uPrimary: { value: uSecondary },
        uSecondary: { value: uAccent },
        uAccent: { value: uPrimary },
      },
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    root.add(innerMesh);

    const haloGeo = new THREE.SphereGeometry(1.42, 32, 32);
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: INNER_GLOW_VERT,
      fragmentShader: INNER_GLOW_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uPrimary: { value: uPrimary }, uAccent: { value: uAccent }, uLevel: { value: 0 } },
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    root.add(haloMesh);
    disposables.push(blobGeo, blobMat, innerGeo, innerMat, haloGeo, haloMat);

    // 2) Konsept 1'in ikonik ince camgöbeği + altın/amber eğik yörünge halkaları
    const cyanOrbitMat = new THREE.MeshBasicMaterial({ color: 0x5ae6ff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending });
    const goldOrbitMat = new THREE.MeshBasicMaterial({ color: 0xffbf52, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending });
    const softRingMat = new THREE.MeshBasicMaterial({ color: 0x92dfff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending });
    const nodeGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const cyanNodeMat = new THREE.MeshBasicMaterial({ color: 0xd8fbff, blending: THREE.AdditiveBlending });
    const goldNodeMat = new THREE.MeshBasicMaterial({ color: 0xffe49e, blending: THREE.AdditiveBlending });
    disposables.push(cyanOrbitMat, goldOrbitMat, softRingMat, nodeGeo, cyanNodeMat, goldNodeMat);

    const makeOrbit = (rad: number, tube: number, mat: THREE.Material, nMat: THREE.Material, rx: number, ry: number, rz: number) => {
      const grp = new THREE.Group();
      const geo = new THREE.TorusGeometry(rad, tube, 12, 128);
      disposables.push(geo);
      grp.add(new THREE.Mesh(geo, mat));
      const n1 = new THREE.Mesh(nodeGeo, nMat);
      n1.position.set(rad, 0, 0);
      grp.add(n1);
      grp.rotation.set(rx, ry, rz);
      root.add(grp);
      return grp;
    };

    const orbitCyan = makeOrbit(1.78, 0.015, cyanOrbitMat, cyanNodeMat, 1.05, 0.38, 0.2);
    const orbitGold = makeOrbit(1.74, 0.015, goldOrbitMat, goldNodeMat, -0.96, -0.44, -0.3);
    const orbitHoriz = makeOrbit(1.56, 0.009, softRingMat, cyanNodeMat, Math.PI / 2 - 0.14, 0.08, 0);

    // 3) Konsept 1'in dış hassas derece çizgileri ve camgöbeği / altın yay işaretçileri
    const dialGrp = new THREE.Group();
    const tickCount = 120;
    const tickPos = new Float32Array(tickCount * 2 * 3);
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const major = i % 10 === 0;
      const r0 = major ? 2.02 : 2.09;
      const r1 = 2.18;
      tickPos[i * 6 + 0] = Math.cos(a) * r0;
      tickPos[i * 6 + 1] = Math.sin(a) * r0;
      tickPos[i * 6 + 2] = 0;
      tickPos[i * 6 + 3] = Math.cos(a) * r1;
      tickPos[i * 6 + 4] = Math.sin(a) * r1;
      tickPos[i * 6 + 5] = 0;
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.BufferAttribute(tickPos, 3));
    const tickMat = new THREE.LineBasicMaterial({ color: 0x76d6ff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending });
    dialGrp.add(new THREE.LineSegments(tickGeo, tickMat));

    // Sol camgöbeği yay & sağ altın yay (Konsept 1 imzası)
    const arcLeftGeo = new THREE.TorusGeometry(2.30, 0.016, 8, 48, Math.PI * 0.46);
    const arcRightGeo = new THREE.TorusGeometry(2.30, 0.016, 8, 48, Math.PI * 0.46);
    const arcLeft = new THREE.Mesh(arcLeftGeo, cyanOrbitMat);
    arcLeft.rotation.z = Math.PI * 0.77;
    const arcRight = new THREE.Mesh(arcRightGeo, goldOrbitMat);
    arcRight.rotation.z = -Math.PI * 0.23;
    dialGrp.add(arcLeft, arcRight);
    root.add(dialGrp);
    disposables.push(tickGeo, tickMat, arcLeftGeo, arcRightGeo);

    // 4) İnce yüzen prizma tozları
    const pCount = 90;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const r = 1.3 + Math.random() * 1.15;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      pPos[i * 3 + 2] = r * Math.cos(ph);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xbaf4ff, size: 0.042, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);
    disposables.push(pGeo, pMat);

    // Paralaks
    let targetTiltX = 0;
    let targetTiltY = 0;
    const onPointer = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      targetTiltY = Math.max(-1, Math.min(1, nx)) * 0.24;
      targetTiltX = Math.max(-1, Math.min(1, ny)) * 0.18;
    };
    const onLeave = () => { targetTiltX = 0; targetTiltY = 0; };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerleave', onLeave);

    const resize = () => {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let prev = performance.now();
    let elapsed = 0;
    let smoothLevel = 0;
    const curP = new THREE.Color(...PALETTES.idle.p);
    const curS = new THREE.Color(...PALETTES.idle.s);
    const curA = new THREE.Color(...PALETTES.idle.a);
    const tgtP = new THREE.Color();
    const tgtS = new THREE.Color();
    const tgtA = new THREE.Color();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = stateRef.current;

      const rawLv = st === 'speaking'
        ? levelRef.current()
        : st === 'listening'
          ? 0.24 + 0.16 * Math.sin(now / 160) * Math.cos(now / 77)
          : st === 'thinking'
            ? 0.20 + 0.14 * Math.sin(now / 120)
            : 0.03 * (0.5 + 0.5 * Math.sin(now / 950));
      smoothLevel += (rawLv - smoothLevel) * 0.22;

      const mult = st === 'thinking' ? 2.8 : st === 'speaking' ? 1.7 + smoothLevel * 1.3 : st === 'listening' ? 1.35 : 0.72;
      elapsed += dt * mult;

      const pal = PALETTES[st];
      tgtP.setRGB(...pal.p);
      tgtS.setRGB(...pal.s);
      tgtA.setRGB(...pal.a);
      curP.lerp(tgtP, 0.06);
      curS.lerp(tgtS, 0.06);
      curA.lerp(tgtA, 0.06);

      uPrimary.copy(curP);
      uSecondary.copy(curS);
      uAccent.copy(curA);
      cyanOrbitMat.color.copy(curP);
      goldOrbitMat.color.copy(curA);

      blobMat.uniforms.uTime.value = elapsed;
      blobMat.uniforms.uLevel.value = smoothLevel;
      innerMat.uniforms.uTime.value = elapsed * 1.35 + 2.1;
      innerMat.uniforms.uLevel.value = smoothLevel;
      haloMat.uniforms.uLevel.value = smoothLevel;

      const sc = 1 + smoothLevel * 0.16 + Math.sin(now / 1200) * 0.025;
      blobMesh.scale.setScalar(sc);
      blobMesh.rotation.y += dt * 0.34 * mult;
      blobMesh.rotation.x += dt * 0.18 * mult;
      innerMesh.rotation.y -= dt * 0.52 * mult;
      innerMesh.rotation.z += dt * 0.26 * mult;
      haloMesh.scale.setScalar(1 + smoothLevel * 0.22);

      orbitCyan.rotation.z += dt * 0.45 * mult;
      orbitCyan.rotation.y += dt * 0.14 * mult;
      orbitGold.rotation.z -= dt * 0.52 * mult;
      orbitGold.rotation.x += dt * 0.16 * mult;
      orbitHoriz.rotation.z += dt * 0.22 * mult;
      dialGrp.rotation.z += dt * 0.08 * mult;
      particles.rotation.y -= dt * 0.16 * mult;

      root.rotation.x += (targetTiltX - root.rotation.x) * 0.08;
      root.rotation.y += (targetTiltY - root.rotation.y) * 0.08;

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

  return <div ref={hostRef} className="m2-core m2-core-3d m2-core-prism" aria-hidden="true" />;
}
