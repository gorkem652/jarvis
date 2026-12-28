// Konsept 4 (Eclipse Horizon) · Birebir Konsept Sanat Eseri + 60 FPS Canlı WebGL Plazma Akışı & Ses Tepkisi
// Referans görselin saf siyah zeminli 4K yüksek çözünürlüklü çekirdeğini (/eclipse-core.jpg) GPU'da canlı kılar:
// - Çift fazlı sürekli Kepler plazma akışı (yalnızca altın akresyon diskinde; titanyum bezel jilet gibi sabit)
// - Fırçalanmış koyu titanyum halkada dolaşan metalik ışık yansıması
// - Olay ufkunun içi %100 opak AMOLED siyah, dış kenarlar sıfır çerçeveyle arka plana erir
// - İğne ucu yuvarlak dönen altın yıldız tozu, dokunuş paralaksı ve Jarvis ses/durum nabzı
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { CoreState } from '../lib/types';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform float uTime;
  uniform float uLevel;
  uniform float uCanvasAspect;
  uniform float uTexAspect;
  uniform vec2 uParallax;
  uniform vec3 uTint;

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
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // 16:9 görseli her ekran oranına sıfır bozulmayla (object-fit: contain) tam oturt
    vec2 p = vUv - 0.5;
    if (uCanvasAspect > uTexAspect) {
      p.x *= uCanvasAspect / uTexAspect;
    } else {
      p.y *= uTexAspect / uCanvasAspect;
    }

    // İnce dokunuş paralaksı + çok zarif nefes alan ölçekleme
    float breath = 1.0 + 0.012 * sin(uTime * 0.85) + uLevel * 0.025;
    p /= breath;
    p -= uParallax * 0.018;

    vec2 uv = p + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

    vec3 base = texture2D(uTex, uv).rgb;
    float lum = max(base.r, max(base.g, base.b));

    // Kara delik merkezine göre normalize edilmiş 19° eğik koordinat
    vec2 c = vec2((uv.x - 0.495) * uTexAspect, uv.y - 0.495);
    float rCenter = length(c);

    // 19° çapraz eksen (sol-alt → sağ-üst)
    float cs = cos(-0.33);
    float sn = sin(-0.33);
    vec2 q = mat2(cs, -sn, sn, cs) * c;
    vec2 qEllip = vec2(q.x, q.y / 0.36);
    float rEllip = length(qEllip);
    float ang = atan(q.y, q.x);

    // Sıcak altın plazma maskesi (titanyum bezel soğuk gri, olay ufku ise simsiyah olduğu için maske = 0 kalır!)
    float warmth = clamp((base.r - base.b) * 2.5, 0.0, 1.0);
    float goldMask = warmth * smoothstep(0.14, 0.42, lum);

    // Çift fazlı (dual-phase) kesintisiz Kepler plazma akışı — görselin detayını BOZMADAN canlı akıtır!
    vec2 tang = normalize(vec2(-q.y * 2.4, q.x * 0.45) + 1e-4);
    // Tekrar ekran UV eksenine döndür
    vec2 tangUv = mat2(cs, sn, -sn, cs) * tang;
    tangUv.x /= uTexAspect;

    float turb = noise2(q * 9.0 + vec2(uTime * 0.35, -uTime * 0.22)) - 0.5;
    vec2 flowVec = (tangUv + vec2(-tangUv.y, tangUv.x) * turb * 0.35) * (0.0085 + uLevel * 0.0045) * goldMask;

    float ph0 = fract(uTime * 0.22);
    float ph1 = fract(uTime * 0.22 + 0.5);
    float blend = abs(2.0 * ph0 - 1.0);

    vec3 s0 = texture2D(uTex, clamp(uv - flowVec * (ph0 - 0.5), 0.002, 0.998)).rgb;
    vec3 s1 = texture2D(uTex, clamp(uv - flowVec * (ph1 - 0.5), 0.002, 0.998)).rgb;
    vec3 flowed = mix(s0, s1, blend);

    // Orijinal 4K keskinlikle canlı akan plazmayı ipeksi biçimde kaynaştır
    vec3 col = mix(base, flowed, 0.72 * goldMask);

    // Plazma içinde ince altın enerji dalgalanması & ses tepkisi
    float shimmer = 0.92 + 0.14 * sin(ang * 5.0 - uTime * 2.1 + rCenter * 18.0) * goldMask;
    float voiceBoost = 1.0 + (0.06 * sin(uTime * 1.4) + uLevel * 0.52) * goldMask;
    col *= shimmer * voiceBoost;
    col = mix(col, col * uTint, 0.35 * goldMask);

    // Fırçalanmış koyu titanyum bezel üzerinde yavaşça süzülen zarif metalik ışık yansıması
    float metalMask = (1.0 - warmth) * smoothstep(0.08, 0.24, lum) * smoothstep(0.45, 0.58, rEllip);
    float glint = pow(max(0.0, cos(ang - uTime * 0.52)), 9.0) + 0.65 * pow(max(0.0, cos(ang + uTime * 0.36 + 2.2)), 11.0);
    col += vec3(0.95, 0.86, 0.70) * metalMask * glint * (0.16 + uLevel * 0.12);

    // İğne ucu yuvarlak canlı altın yıldız tozu (akresyon kanatlarında döner)
    float dustZone = smoothstep(0.22, 0.34, rEllip) * smoothstep(0.68, 0.48, rEllip) * smoothstep(0.19, 0.24, rCenter);
    float dAng = atan(qEllip.y, qEllip.x) - uTime * (0.20 / max(rEllip, 0.25));
    vec2 su = vec2(rEllip * 32.0, dAng * 18.0);
    vec2 sc = floor(su);
    vec2 sf = fract(su) - 0.5;
    float sr = hash12(sc);
    vec2 sj = (vec2(hash12(sc + 17.3), hash12(sc + 61.9)) - 0.5) * 0.68;
    float spark = smoothstep(0.14, 0.0, length(sf - sj)) * step(0.84, sr) * (0.55 + 0.45 * sin(uTime * 3.6 + sr * 40.0));
    col += vec3(1.0, 0.90, 0.66) * spark * dustZone * (0.85 + uLevel * 0.6);

    // Dış kenarları yumuşakça erit (sıfır dikdörtgen kenar!), ama olay ufku içi TAM OPAK AMOLED SİYAH kalsın!
    float edgeFade = smoothstep(0.0, 0.035, uv.x) * smoothstep(1.0, 0.965, uv.x)
                   * smoothstep(0.0, 0.035, uv.y) * smoothstep(1.0, 0.965, uv.y);
    float horizonOpaque = smoothstep(0.185, 0.145, rCenter);
    float outLum = max(col.r, max(col.g, col.b));
    float alpha = max(horizonOpaque, smoothstep(0.015, 0.095, outLum)) * edgeFade;
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const STATE_TINTS: Record<CoreState, [number, number, number]> = {
  idle: [1.0, 1.0, 1.0],
  listening: [1.08, 1.04, 0.94],
  thinking: [1.14, 0.90, 0.72],
  speaking: [1.10, 1.02, 0.88],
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
    renderer.domElement.className = 'm2-core-3d-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uTint = new THREE.Color(1, 1, 1);
    const uParallax = new THREE.Vector2(0, 0);

    let texLoaded = false;
    const loader = new THREE.TextureLoader();
    const tex = loader.load('/eclipse-core.jpg', t => {
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      texLoaded = true;
    });

    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: tex },
        uTime: { value: 0 },
        uLevel: { value: 0 },
        uCanvasAspect: { value: 16 / 9 },
        uTexAspect: { value: 16 / 9 },
        uParallax: { value: uParallax },
        uTint: { value: uTint },
      },
    });
    const quad = new THREE.Mesh(geo, mat);
    scene.add(quad);

    let targetX = 0;
    let targetY = 0;
    const onPointer = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerleave', onLeave);

    const resize = () => {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      mat.uniforms.uCanvasAspect.value = w / h;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let prev = performance.now();
    let elapsed = 0;
    let smoothLevel = 0;
    let curX = 0;
    let curY = 0;
    const curTint = new THREE.Color(1, 1, 1);
    const tgtTint = new THREE.Color(1, 1, 1);

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = stateRef.current;

      const rawLv = st === 'speaking'
        ? levelRef.current()
        : st === 'listening'
          ? 0.26 + 0.16 * Math.sin(now / 145) * Math.cos(now / 73)
          : st === 'thinking'
            ? 0.30 + 0.14 * Math.sin(now / 105)
            : 0.02 * (0.5 + 0.5 * Math.sin(now / 1100));
      smoothLevel += (rawLv - smoothLevel) * 0.2;

      const mult = st === 'thinking' ? 2.4 : st === 'speaking' ? 1.55 + smoothLevel * 1.15 : st === 'listening' ? 1.35 : 0.85;
      elapsed += dt * mult;

      tgtTint.setRGB(...STATE_TINTS[st]);
      curTint.lerp(tgtTint, 0.06);
      uTint.copy(curTint);

      curX += (targetX - curX) * 0.07;
      curY += (targetY - curY) * 0.07;
      uParallax.set(curX, -curY);

      // Çok hafif 3B perspektif derinliği (imleç / dokunuşa canlı tepki)
      host.style.transform = `translate(-50%, -50%) perspective(1200px) rotateY(${(curX * 4.5).toFixed(2)}deg) rotateX(${(-curY * 3.2).toFixed(2)}deg)`;

      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uLevel.value = smoothLevel;

      if (texLoaded) {
        renderer.render(scene, camera);
      }
      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerleave', onLeave);
      host.style.transform = '';
      geo.dispose();
      mat.dispose();
      tex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className="m2-core m2-core-3d m2-core-eclipse" aria-hidden="true" />;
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
