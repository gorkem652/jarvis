// Konsept 4 (Eclipse Horizon) · 60 FPS Three.js 3B Kara Delik & Altın Akresyon Diski
// Saf AMOLED siyah olay ufku, yerçekimi merceği kemerleri, dönen erimiş altın GLSL akresyon diski,
// fırçalanmış koyu titanyum dış yörünge halkası ve 280 süzülen altın yıldız tozu parçacığı.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CoreState } from '../lib/types';

const ACCRETION_VERT = /* glsl */ `
  varying vec2 vLocal;
  void main() {
    vLocal = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ACCRETION_FRAG = /* glsl */ `
  varying vec2 vLocal;
  uniform float uTime;
  uniform float uLevel;
  uniform vec3 uCoreCol;
  uniform vec3 uMidCol;
  uniform vec3 uOuterCol;
  uniform float uIntensity;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float r = length(vLocal);
    float rNorm = clamp((r - 0.94) / 1.78, 0.0, 1.0);
    if (r < 0.92 || r > 2.74) discard;

    float ang = atan(vLocal.y, vLocal.x);
    // Keplerian diferansiyel dönüş: iç halkalar dış halkalardan hızlı döner
    float swirl = ang - uTime * (1.35 / (0.38 + rNorm * 1.15)) + rNorm * 5.2;
    float bands = 0.5 + 0.5 * sin(rNorm * 34.0 - uTime * 2.2 + fbm(vec2(cos(swirl) * 2.2, sin(swirl) * 2.2) + rNorm * 3.0) * 5.5);
    float streaks = fbm(vec2(rNorm * 8.5, swirl * 1.4));
    float fine = fbm(vec2(rNorm * 18.0 - uTime * 0.4, swirl * 2.8));

    // İç kenarda parlak beyaz-altın foton sınırı, dışta yumuşak erime
    float innerEdge = smoothstep(0.0, 0.075, rNorm);
    float outerFade = pow(1.0 - rNorm, 1.55);
    float innerFlare = exp(-rNorm * 6.5) * 1.55;
    // Göreli Doppler parlaklık farkı (sol taraf hafif daha parlak)
    float doppler = 0.82 + 0.28 * cos(ang + 0.4);

    float density = (bands * 0.52 + streaks * 0.65 + fine * 0.32) * innerEdge * outerFade + innerFlare * innerEdge;
    density *= doppler * (uIntensity + uLevel * 0.72);

    vec3 col = mix(uCoreCol, uMidCol, smoothstep(0.03, 0.34, rNorm));
    col = mix(col, uOuterCol, smoothstep(0.32, 0.88, rNorm));
    col += vec3(1.0, 0.96, 0.86) * (innerFlare * 0.75 + uLevel * 0.25 * outerFade);

    float alpha = clamp(density * 0.92, 0.0, 0.98);
    gl_FragColor = vec4(col * (1.05 + uLevel * 0.45), alpha);
  }
`;

const LENS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LENS_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uLevel;
  uniform vec3 uCoreCol;
  uniform vec3 uMidCol;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float ang = atan(p.y, p.x);

    // İnce keskin foton halkası (olay ufku çevresi)
    float photon = exp(-pow((r - 0.56) * 19.0, 2.0)) * 1.45;
    // Üst ve alt yerçekimi merceği kemerleri (Interstellar Gargantua etkisi)
    float archMask = 0.45 + 0.55 * abs(sin(ang));
    float ripple = 0.86 + 0.14 * sin(ang * 7.0 - uTime * 1.6) * cos(r * 16.0 + uTime);
    float halo = exp(-pow((r - 0.62) * 5.8, 2.0)) * archMask * ripple * 0.82;
    float softAura = exp(-pow((r - 0.68) * 2.8, 2.0)) * 0.26;

    // Olay ufkunun içini tam karanlık bırak
    float maskOut = smoothstep(0.49, 0.555, r);
    float intensity = (photon + halo + softAura) * maskOut * (1.0 + uLevel * 0.65);

    vec3 col = mix(uMidCol, uCoreCol, clamp(photon * 0.85, 0.0, 1.0));
    gl_FragColor = vec4(col * 1.2, clamp(intensity, 0.0, 0.96));
  }
`;

const PALETTES: Record<CoreState, { core: [number, number, number]; mid: [number, number, number]; outer: [number, number, number] }> = {
  idle: { core: [1.0, 0.95, 0.82], mid: [0.95, 0.72, 0.34], outer: [0.76, 0.41, 0.14] },
  listening: { core: [1.0, 0.98, 0.90], mid: [0.98, 0.82, 0.46], outer: [0.84, 0.54, 0.20] },
  thinking: { core: [1.0, 0.92, 0.74], mid: [1.0, 0.64, 0.22], outer: [0.88, 0.32, 0.10] },
  speaking: { core: [1.0, 0.97, 0.88], mid: [0.98, 0.78, 0.40], outer: [0.85, 0.48, 0.16] },
};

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
    renderer.toneMappingExposure = 1.18;
    renderer.domElement.className = 'm2-core-3d-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 8.6);

    // Titanyum dış halka için sıcak altın + gümüş stüdyo ışıkları
    const amb = new THREE.AmbientLight(0xd9c5a0, 0.55);
    const goldKey = new THREE.PointLight(0xffcb74, 24, 24, 1.4);
    goldKey.position.set(3.8, 3.2, 5.0);
    const silverRim = new THREE.PointLight(0xb8c8dc, 16, 22, 1.5);
    silverRim.position.set(-4.6, -2.6, 4.2);
    const centerGlow = new THREE.PointLight(0xffb552, 14, 12, 1.5);
    centerGlow.position.set(0, 0, 0.8);
    scene.add(amb, goldKey, silverRim, centerGlow);

    const root = new THREE.Group();
    scene.add(root);

    const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
    const uCoreCol = new THREE.Color(...PALETTES.idle.core);
    const uMidCol = new THREE.Color(...PALETTES.idle.mid);
    const uOuterCol = new THREE.Color(...PALETTES.idle.outer);

    // 1) Saf AMOLED siyah Olay Ufku (Event Horizon)
    const bhGeo = new THREE.SphereGeometry(0.92, 48, 48);
    const bhMat = new THREE.MeshBasicMaterial({ color: 0x010102 });
    const bhMesh = new THREE.Mesh(bhGeo, bhMat);
    bhMesh.renderOrder = 3;
    root.add(bhMesh);
    disposables.push(bhGeo, bhMat);

    // 2) Yerçekimi Merceği & Foton Halkası (üst/alt bükülen parlak altın ışık kemerleri)
    const lensGeo = new THREE.PlaneGeometry(3.42, 3.42);
    const lensMat = new THREE.ShaderMaterial({
      vertexShader: LENS_VERT,
      fragmentShader: LENS_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uCoreCol: { value: uCoreCol },
        uMidCol: { value: uMidCol },
      },
    });
    const lensMesh = new THREE.Mesh(lensGeo, lensMat);
    lensMesh.position.z = -0.05;
    lensMesh.renderOrder = 2;
    root.add(lensMesh);
    disposables.push(lensGeo, lensMat);

    // 3) Akresyon Diski Grubu (Konsept 4'teki açıyla eğik düzlem)
    const diskGrp = new THREE.Group();
    diskGrp.rotation.set(1.24, -0.14, 0.24);
    root.add(diskGrp);

    const diskGeo = new THREE.RingGeometry(0.94, 2.74, 160, 14);
    const diskMat = new THREE.ShaderMaterial({
      vertexShader: ACCRETION_VERT,
      fragmentShader: ACCRETION_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uCoreCol: { value: uCoreCol },
        uMidCol: { value: uMidCol },
        uOuterCol: { value: uOuterCol },
        uIntensity: { value: 1.08 },
      },
    });
    const diskMain = new THREE.Mesh(diskGeo, diskMat);
    diskMain.renderOrder = 4;
    diskGrp.add(diskMain);

    // İkinci hafif eğik üst/alt ışık yansıması katmanı (hacim hissi için)
    const diskSoftMat = diskMat.clone();
    diskSoftMat.uniforms = {
      uTime: diskMat.uniforms.uTime,
      uLevel: diskMat.uniforms.uLevel,
      uCoreCol: { value: uCoreCol },
      uMidCol: { value: uMidCol },
      uOuterCol: { value: uOuterCol },
      uIntensity: { value: 0.42 },
    };
    const diskTilt = new THREE.Mesh(diskGeo, diskSoftMat);
    diskTilt.rotation.x = 0.14;
    diskTilt.rotation.y = -0.08;
    diskTilt.renderOrder = 4;
    diskGrp.add(diskTilt);
    disposables.push(diskGeo, diskMat, diskSoftMat);

    // 4) Konsept 4'ün imzası: Fırçalanmış Koyu Titanyum & Altın Kenarlı Dış Yörünge Halkası
    const tiRingGrp = new THREE.Group();
    const tiBodyGeo = new THREE.TorusGeometry(2.88, 0.088, 24, 140);
    const tiBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1e24,
      emissive: 0x1c1408,
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    });
    const tiInnerEdgeGeo = new THREE.TorusGeometry(2.79, 0.013, 10, 140);
    const tiOuterEdgeGeo = new THREE.TorusGeometry(2.97, 0.011, 10, 140);
    const tiGoldEdgeMat = new THREE.MeshBasicMaterial({
      color: 0xf4c772,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    tiRingGrp.add(
      new THREE.Mesh(tiBodyGeo, tiBodyMat),
      new THREE.Mesh(tiInnerEdgeGeo, tiGoldEdgeMat),
      new THREE.Mesh(tiOuterEdgeGeo, tiGoldEdgeMat),
    );
    // Dış halka üzerinde 4 ince titanyum-altın kilit çentiği
    const notchGeo = new THREE.BoxGeometry(0.18, 0.05, 0.16);
    const notchMat = new THREE.MeshStandardMaterial({ color: 0xe6be74, metalness: 0.88, roughness: 0.25 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const nm = new THREE.Mesh(notchGeo, notchMat);
      nm.position.set(Math.cos(a) * 2.88, Math.sin(a) * 2.88, 0);
      nm.rotation.z = a;
      tiRingGrp.add(nm);
    }
    diskGrp.add(tiRingGrp);
    disposables.push(tiBodyGeo, tiBodyMat, tiInnerEdgeGeo, tiOuterEdgeGeo, tiGoldEdgeMat, notchGeo, notchMat);

    // 5) İnce dairesel arka plan telemetri halkası + 3 altın yörünge düğümü
    const reticleGrp = new THREE.Group();
    const retGeo = new THREE.TorusGeometry(2.04, 0.007, 8, 128);
    const retMat = new THREE.MeshBasicMaterial({ color: 0xe8be74, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending });
    reticleGrp.add(new THREE.Mesh(retGeo, retMat));
    const nodeGeo = new THREE.SphereGeometry(0.036, 10, 10);
    const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8, blending: THREE.AdditiveBlending });
    for (const a of [0.65, 2.35, 4.4]) {
      const nd = new THREE.Mesh(nodeGeo, nodeMat);
      nd.position.set(Math.cos(a) * 2.04, Math.sin(a) * 2.04, 0);
      reticleGrp.add(nd);
    }
    reticleGrp.position.z = -0.3;
    root.add(reticleGrp);
    disposables.push(retGeo, retMat, nodeGeo, nodeMat);

    // 6) 280 süzülen altın yıldız tozu parçacığı (akresyon düzleminde döner)
    const pCount = 280;
    const pPos = new Float32Array(pCount * 3);
    const pRad = new Float32Array(pCount);
    const pAng = new Float32Array(pCount);
    const pZ = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      const r = 1.05 + Math.pow(Math.random(), 0.72) * 1.95;
      const a = Math.random() * Math.PI * 2;
      const z = (Math.random() - 0.5) * 0.28 * (r / 2.2);
      pRad[i] = r;
      pAng[i] = a;
      pZ[i] = z;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = Math.sin(a) * r;
      pPos[i * 3 + 2] = z;
    }
    const pGeo = new THREE.BufferGeometry();
    const pAttr = new THREE.BufferAttribute(pPos, 3);
    pGeo.setAttribute('position', pAttr);
    const pMat = new THREE.PointsMaterial({
      color: 0xffd78a,
      size: 0.044,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    diskGrp.add(particles);
    disposables.push(pGeo, pMat);

    // Paralaks eğimi
    let targetTiltX = 0;
    let targetTiltY = 0;
    const onPointer = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      targetTiltY = Math.max(-1, Math.min(1, nx)) * 0.20;
      targetTiltX = Math.max(-1, Math.min(1, ny)) * 0.14;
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
          ? 0.24 + 0.16 * Math.sin(now / 150) * Math.cos(now / 71)
          : st === 'thinking'
            ? 0.26 + 0.14 * Math.sin(now / 105)
            : 0.03 * (0.5 + 0.5 * Math.sin(now / 1100));
      smoothLevel += (rawLv - smoothLevel) * 0.22;

      const mult = st === 'thinking' ? 2.8 : st === 'speaking' ? 1.65 + smoothLevel * 1.4 : st === 'listening' ? 1.35 : 0.72;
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
      tiGoldEdgeMat.color.copy(curMid);
      pMat.color.copy(curMid).lerp(curCore, 0.45);
      centerGlow.intensity = 12 + smoothLevel * 18;

      diskMat.uniforms.uTime.value = elapsed;
      diskMat.uniforms.uLevel.value = smoothLevel;
      lensMat.uniforms.uTime.value = elapsed;
      lensMat.uniforms.uLevel.value = smoothLevel;

      const pulse = 1 + smoothLevel * 0.09;
      lensMesh.scale.setScalar(pulse);
      tiRingGrp.rotation.z += dt * 0.18 * mult;
      reticleGrp.rotation.z -= dt * 0.07 * mult;

      // Keplerian parçacık yörünge dönüşü
      const arr = pAttr.array as Float32Array;
      for (let i = 0; i < pCount; i++) {
        const speed = (0.78 / (0.45 + pRad[i] * 0.6)) * mult;
        pAng[i] += dt * speed;
        const r = pRad[i] * (1 + smoothLevel * 0.05);
        arr[i * 3] = Math.cos(pAng[i]) * r;
        arr[i * 3 + 1] = Math.sin(pAng[i]) * r;
        arr[i * 3 + 2] = pZ[i] + Math.sin(elapsed * 1.5 + i) * 0.02;
      }
      pAttr.needsUpdate = true;

      root.rotation.x += (targetTiltX - root.rotation.x) * 0.07;
      root.rotation.y += (targetTiltY - root.rotation.y) * 0.07;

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

  return <div ref={hostRef} className="m2-core m2-core-3d m2-core-eclipse" aria-hidden="true" />;
}
