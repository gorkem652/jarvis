// Obsidian Core · Gerçek 3B Hareketli Hacimsel Çekirdek (Three.js WebGL 60 FPS)
// 3 bağımsız dönen 3B füme cam/titanyum jiroskop halkası, canlı GLSL plazma küresi,
// yörüngede süzülen ışık parçacıkları ve ses/durum tepkisi (telifsiz özgün tasarım).
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CoreState } from '../lib/types';

const STATE_RGB: Record<CoreState, [number, number, number]> = {
  idle: [0.22, 0.85, 1.0],
  listening: [0.30, 0.98, 0.72],
  thinking: [1.0, 0.72, 0.28],
  speaking: [0.42, 0.92, 1.0],
};

const PLASMA_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uLevel;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    float disp = sin(position.x * 5.2 + uTime * 2.1) * cos(position.y * 5.2 - uTime * 1.7) * sin(position.z * 5.2 + uTime * 1.3);
    vec3 displaced = position + normal * (disp * (0.045 + uLevel * 0.10));
    vPos = displaced;
    vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const PLASMA_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPos;
  varying vec3 vViewDir;
  uniform float uTime;
  uniform float uLevel;
  uniform vec3 uColor;
  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.3);
    float w1 = sin(vPos.x * 7.5 + uTime * 2.4) * cos(vPos.y * 6.5 - uTime * 1.9);
    float w2 = sin(vPos.z * 8.0 + uTime * 2.8 + w1 * 2.0);
    float filament = smoothstep(0.25, 0.95, abs(w1 * 0.55 + w2 * 0.45));
    float coreGlow = 0.55 + 0.45 * sin(uTime * 2.6 + length(vPos) * 4.0);
    vec3 deep = uColor * 0.24;
    vec3 bright = mix(uColor, vec3(0.92, 0.99, 1.0), 0.58 + uLevel * 0.25);
    vec3 col = mix(deep, bright, clamp(filament * 0.72 + fresnel * 0.85 + coreGlow * 0.22 + uLevel * 0.35, 0.0, 1.0));
    float alpha = clamp(0.68 + fresnel * 0.32 + uLevel * 0.15, 0.0, 0.98);
    gl_FragColor = vec4(col, alpha);
  }
`;

const HALO_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const HALO_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  uniform vec3 uColor;
  uniform float uLevel;
  void main() {
    float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vNormal), normalize(vViewDir)))), 3.0);
    gl_FragColor = vec4(uColor * (1.25 + uLevel * 0.9), rim * (0.58 + uLevel * 0.32));
  }
`;

export function GyroCore3D({ state, level }: { state: CoreState; level: () => number }) {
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
    renderer.toneMappingExposure = 1.25;
    renderer.domElement.className = 'm2-core-3d-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 0, 7.6);

    // Işıklandırma (füme cam + titanyum yansımaları)
    const amb = new THREE.AmbientLight(0x88d8ff, 0.85);
    const keyLight = new THREE.PointLight(0x52e5ff, 18, 20, 1.5);
    keyLight.position.set(3.4, 3.6, 5.2);
    const rimLight = new THREE.PointLight(0x2d6bff, 14, 20, 1.5);
    rimLight.position.set(-4.2, -2.8, 3.6);
    const coreLight = new THREE.PointLight(0x74f0ff, 12, 12, 1.4);
    coreLight.position.set(0, 0, 0.5);
    scene.add(amb, keyLight, rimLight, coreLight);

    const root = new THREE.Group();
    scene.add(root);

    // 1) İç canlı plazma çekirdeği + parlak iç yıldız + atmosferik hale
    const uColor = new THREE.Color(...STATE_RGB.idle);
    const plasmaMat = new THREE.ShaderMaterial({
      vertexShader: PLASMA_VERT,
      fragmentShader: PLASMA_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uColor: { value: uColor },
      },
    });
    const plasmaGeo = new THREE.IcosahedronGeometry(0.86, 5);
    const plasmaMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
    root.add(plasmaMesh);

    const starGeo = new THREE.SphereGeometry(0.32, 24, 24);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    root.add(starMesh);

    const haloGeo = new THREE.SphereGeometry(1.16, 32, 32);
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: HALO_VERT,
      fragmentShader: HALO_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: uColor }, uLevel: { value: 0 } },
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    root.add(haloMesh);

    // 2) 3 adet 3B füme cam + titanyum jiroskop halkası ve köprü kelepçeleri
    const glassRingMat = new THREE.MeshPhysicalMaterial({
      color: 0x3ecaff,
      emissive: 0x0b5f8a,
      emissiveIntensity: 0.65,
      metalness: 0.42,
      roughness: 0.14,
      transmission: 0.58,
      thickness: 0.6,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const clampMat = new THREE.MeshStandardMaterial({
      color: 0x8ae6ff,
      emissive: 0x1680b8,
      emissiveIntensity: 0.5,
      metalness: 0.82,
      roughness: 0.22,
      transparent: true,
      opacity: 0.92,
    });
    const edgeGlowMat = new THREE.MeshBasicMaterial({
      color: 0x7ef2ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });

    const disposables: (THREE.BufferGeometry | THREE.Material)[] = [
      plasmaGeo, plasmaMat, starGeo, starMat, haloGeo, haloMat, glassRingMat, clampMat, edgeGlowMat,
    ];

    const buildGimbalRing = (radius: number, tube: number, clamps: number) => {
      const grp = new THREE.Group();
      const mainGeo = new THREE.TorusGeometry(radius, tube, 20, 96);
      const innerWireGeo = new THREE.TorusGeometry(radius - tube * 0.92, tube * 0.16, 10, 96);
      const outerWireGeo = new THREE.TorusGeometry(radius + tube * 0.92, tube * 0.14, 10, 96);
      disposables.push(mainGeo, innerWireGeo, outerWireGeo);

      grp.add(new THREE.Mesh(mainGeo, glassRingMat));
      grp.add(new THREE.Mesh(innerWireGeo, edgeGlowMat));
      grp.add(new THREE.Mesh(outerWireGeo, edgeGlowMat));

      const clampGeo = new THREE.BoxGeometry(tube * 2.5, tube * 2.9, tube * 3.1);
      disposables.push(clampGeo);
      for (let i = 0; i < clamps; i++) {
        const a = (i / clamps) * Math.PI * 2 + Math.PI / 4;
        const c = new THREE.Mesh(clampGeo, clampMat);
        c.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
        c.rotation.z = a;
        grp.add(c);
      }
      return grp;
    };

    const ringOuter = buildGimbalRing(1.88, 0.088, 4);
    const ringMid = buildGimbalRing(1.52, 0.068, 3);
    const ringInner = buildGimbalRing(1.22, 0.044, 2);
    ringOuter.rotation.set(0.32, -0.25, 0.1);
    ringMid.rotation.set(-0.55, 0.42, 0.35);
    ringInner.rotation.set(0.85, 0.3, -0.4);
    root.add(ringOuter, ringMid, ringInner);

    // 3) İnce yörünge enerji hatları + üstünde dönen düğüm ışıkları
    const orbitMat = new THREE.MeshBasicMaterial({
      color: 0x62e5ff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
    });
    const nodeGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const nodeMat = new THREE.MeshBasicMaterial({ color: 0xeaffff, blending: THREE.AdditiveBlending });
    disposables.push(orbitMat, nodeGeo, nodeMat);

    const orbits: THREE.Group[] = [];
    for (const [rad, rx, ry] of [[2.26, 1.12, 0.25], [2.15, -0.95, 0.55]] as const) {
      const og = new THREE.Group();
      const oGeo = new THREE.TorusGeometry(rad, 0.011, 8, 96);
      disposables.push(oGeo);
      og.add(new THREE.Mesh(oGeo, orbitMat));
      for (const ang of [0, Math.PI]) {
        const n = new THREE.Mesh(nodeGeo, nodeMat);
        n.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0);
        og.add(n);
      }
      og.rotation.set(rx, ry, 0);
      root.add(og);
      orbits.push(og);
    }

    // 4) 3B yörüngede süzülen mikro parçacıklar
    const pCount = 150;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const r = 1.05 + Math.random() * 1.45;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      pPos[i * 3 + 2] = r * Math.cos(ph);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x9ef4ff,
      size: 0.052,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(pGeo, pMat);
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);

    // Paralaks (fare / dokunuş hafif 3B eğimi)
    let targetTiltX = 0;
    let targetTiltY = 0;
    const onPointer = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      targetTiltY = Math.max(-1, Math.min(1, nx)) * 0.28;
      targetTiltX = Math.max(-1, Math.min(1, ny)) * 0.22;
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
    const curCol = new THREE.Color(...STATE_RGB.idle);
    const tgtCol = new THREE.Color(...STATE_RGB.idle);

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = stateRef.current;

      const rawLv = st === 'speaking'
        ? levelRef.current()
        : st === 'listening'
          ? 0.26 + 0.18 * Math.sin(now / 150) * Math.cos(now / 73)
          : st === 'thinking'
            ? 0.22 + 0.14 * Math.sin(now / 110)
            : 0.04 * (0.5 + 0.5 * Math.sin(now / 900));
      smoothLevel += (rawLv - smoothLevel) * 0.22;

      const mult = st === 'thinking' ? 3.2 : st === 'speaking' ? 1.85 + smoothLevel * 1.4 : st === 'listening' ? 1.45 : 0.72;
      elapsed += dt * mult;

      const rgb = STATE_RGB[st];
      tgtCol.setRGB(rgb[0], rgb[1], rgb[2]);
      curCol.lerp(tgtCol, 0.07);

      // Renkleri eşitle
      uColor.copy(curCol);
      glassRingMat.color.copy(curCol);
      glassRingMat.emissive.copy(curCol).multiplyScalar(0.34);
      edgeGlowMat.color.copy(curCol);
      orbitMat.color.copy(curCol);
      pMat.color.copy(curCol).lerp(new THREE.Color(1, 1, 1), 0.35);
      keyLight.color.copy(curCol);
      coreLight.color.copy(curCol);
      coreLight.intensity = 10 + smoothLevel * 16;

      // Plazma shader + çekirdek nefesi
      plasmaMat.uniforms.uTime.value = elapsed;
      plasmaMat.uniforms.uLevel.value = smoothLevel;
      haloMat.uniforms.uLevel.value = smoothLevel;

      const pulse = 1 + smoothLevel * 0.18 + Math.sin(now / 1100) * 0.02;
      plasmaMesh.scale.setScalar(pulse);
      plasmaMesh.rotation.y += dt * 0.42 * mult;
      plasmaMesh.rotation.x += dt * 0.22 * mult;
      starMesh.scale.setScalar(0.9 + smoothLevel * 0.45 + Math.sin(now / 380) * 0.05);
      haloMesh.scale.setScalar(1 + smoothLevel * 0.26);

      // 3B jiroskop halkalarının bağımsız hareketi
      ringOuter.rotation.x += dt * 0.28 * mult;
      ringOuter.rotation.y -= dt * 0.36 * mult;
      ringOuter.rotation.z += dt * 0.12 * mult;

      ringMid.rotation.x -= dt * 0.48 * mult;
      ringMid.rotation.y += dt * 0.42 * mult;
      ringMid.rotation.z -= dt * 0.18 * mult;

      ringInner.rotation.x += dt * 0.65 * mult;
      ringInner.rotation.y += dt * 0.54 * mult;
      ringInner.rotation.z += dt * 0.30 * mult;

      orbits[0].rotation.z += dt * 0.55 * mult;
      orbits[0].rotation.y += dt * 0.18 * mult;
      orbits[1].rotation.z -= dt * 0.68 * mult;
      orbits[1].rotation.x += dt * 0.15 * mult;

      particles.rotation.y += dt * 0.20 * mult;
      particles.rotation.x -= dt * 0.09 * mult;

      // Paralaks eğimi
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

  return <div ref={hostRef} className="m2-core m2-core-3d" aria-hidden="true" />;
}
