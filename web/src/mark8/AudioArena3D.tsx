// 🎵 #2 Ses Reaktif 3B Hologram Konser & DJ Arenası (Gerçek FFT Mikrofon + Dahili DJ Synth Pad)
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const DJ_PADS: { ad: string; freq: number; tip: OscillatorType; renk: string }[] = [
  { ad: '🥁 KICK', freq: 65, tip: 'sine', renk: '#f0be6a' },
  { ad: '💥 SUB', freq: 48, tip: 'triangle', renk: '#fb7185' },
  { ad: '⚡ LASER', freq: 520, tip: 'sawtooth', renk: '#5ef2ff' },
  { ad: '🎹 CHORD C', freq: 261.6, tip: 'triangle', renk: '#a78bfa' },
  { ad: '🎹 CHORD G', freq: 392.0, tip: 'triangle', renk: '#4ade80' },
  { ad: '✨ ARP HI', freq: 659.2, tip: 'sine', renk: '#facc15' },
];

export function AudioArena3D() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [micOn, setMicOn] = useState(false);
  const [beatAuto, setBeatAuto] = useState(true);
  const [sceneMode, setSceneMode] = useState<'city' | 'rings'>('city');
  const [bassVal, setBassVal] = useState(0);

  const analyserRef = useRef<AnalyserNode | null>(null);
  const acRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pulseRef = useRef(0);
  const modeRef = useRef(sceneMode);
  modeRef.current = sceneMode;

  const ensureAudio = () => {
    if (!acRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      const ac = new AC();
      const an = ac.createAnalyser();
      an.fftSize = 128;
      an.connect(ac.destination);
      acRef.current = ac;
      analyserRef.current = an;
    }
    if (acRef.current.state === 'suspended') void acRef.current.resume();
    return { ac: acRef.current, an: analyserRef.current! };
  };

  const triggerPad = (pad: (typeof DJ_PADS)[number]) => {
    const { ac, an } = ensureAudio();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = pad.tip;
    o.frequency.setValueAtTime(pad.freq, ac.currentTime);
    if (pad.ad.includes('KICK') || pad.ad.includes('LASER')) {
      o.frequency.exponentialRampToValueAtTime(Math.max(28, pad.freq * 0.28), ac.currentTime + 0.22);
    }
    g.gain.setValueAtTime(0.35, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.32);
    o.connect(g);
    g.connect(an);
    o.start();
    o.stop(ac.currentTime + 0.34);
    pulseRef.current = 1.0;
  };

  const toggleMic = async () => {
    if (micOn) {
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
      setMicOn(false);
      return;
    }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const { ac } = ensureAudio();
      const an = ac.createAnalyser();
      an.fftSize = 128;
      const src = ac.createMediaStreamSource(st);
      src.connect(an);
      analyserRef.current = an;
      streamRef.current = st;
      setMicOn(true);
      setBeatAuto(false);
    } catch {}
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x02040a, 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 120);
    camera.position.set(0, 6.2, 12.5);
    camera.lookAt(0, 0.5, 0);

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.7));
    const l1 = new THREE.PointLight(0x5ef2ff, 3, 40);
    l1.position.set(6, 8, 6);
    scene.add(l1);
    const l2 = new THREE.PointLight(0xf0be6a, 3, 40);
    l2.position.set(-6, 6, -6);
    scene.add(l2);

    const barsGroup = new THREE.Group();
    const ringsGroup = new THREE.Group();
    scene.add(barsGroup, ringsGroup);

    // 32 siber kule çubuğu (dairesel konser sahnesi)
    const bars: THREE.Mesh[] = [];
    const barGeo = new THREE.BoxGeometry(0.42, 1, 0.42);
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const col = new THREE.Color().setHSL(0.52 + (i / 32) * 0.4, 0.9, 0.58);
      const m = new THREE.Mesh(
        barGeo,
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, metalness: 0.5, roughness: 0.2 }),
      );
      m.position.set(Math.cos(ang) * 4.5, 0.5, Math.sin(ang) * 4.5);
      barsGroup.add(m);
      bars.push(m);
    }

    // Plazma halkaları
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const col = new THREE.Color().setHSL(0.1 + i * 0.09, 0.95, 0.6);
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1.1 + i * 0.58, 0.05, 12, 48),
        new THREE.MeshBasicMaterial({ color: col }),
      );
      ringsGroup.add(r);
      rings.push(r);
    }

    // Merkez bass çekirdeği
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1, 1),
      new THREE.MeshStandardMaterial({ color: 0xf0be6a, emissive: 0xf59e0b, emissiveIntensity: 0.9, wireframe: true }),
    );
    scene.add(core);

    const resize = () => {
      const w = host.clientWidth || 600;
      const h = host.clientHeight || 340;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const bins = new Uint8Array(64);
    let raf = 0;
    const t0 = performance.now();
    let frame = 0;

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = (performance.now() - t0) * 0.001;
      frame++;
      pulseRef.current *= 0.9;

      let bass = 0;
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(bins);
        bass = (bins[0] + bins[1] + bins[2] + bins[3]) / (4 * 255);
      }
      if (beatAuto && bass < 0.05) {
        const beat = Math.pow(Math.max(0, Math.sin(t * 4.2)), 4);
        for (let i = 0; i < 32; i++) {
          bins[i] = Math.round((0.25 + beat * 0.7 + Math.sin(t * 6 + i * 0.4) * 0.25) * 200);
        }
        bass = beat * 0.85;
      }
      bass = Math.min(1, bass + pulseRef.current * 0.7);
      if (frame % 8 === 0) setBassVal(Math.round(bass * 100));

      barsGroup.visible = modeRef.current === 'city';
      ringsGroup.visible = modeRef.current === 'rings';
      barsGroup.rotation.y = t * 0.35;
      ringsGroup.rotation.z = t * 0.25;
      core.rotation.x = t * 0.8;
      core.rotation.y = t * 1.1;
      core.scale.setScalar(1 + bass * 0.65);

      bars.forEach((b, i) => {
        const v = (bins[i % 32] || 20) / 255 + pulseRef.current * 0.45;
        const h = Math.max(0.3, v * 5.2);
        b.scale.y = h;
        b.position.y = h * 0.5;
      });
      rings.forEach((r, i) => {
        const v = (bins[(i * 3) % 32] || 30) / 255 + pulseRef.current * 0.35;
        r.rotation.x = t * (0.4 + i * 0.12) + v;
        r.rotation.y = t * (0.3 + i * 0.09);
        r.scale.setScalar(1 + v * 0.35);
      });

      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      streamRef.current?.getTracks().forEach(t => t.stop());
      void acRef.current?.close().catch(() => {});
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [beatAuto]);

  return (
    <div>
      <div className="cmd-card gold">
        <div className="cmd-section-title">
          <span>🎵 Ses Reaktif 3B Konser &amp; DJ Arenası</span>
          <span className="cmd-badge cyan">Bass Enerjisi: %{bassVal}</span>
        </div>
        <div className="cmd-row" style={{ marginBottom: 10 }}>
          <button className={`cmd-btn sm ${micOn ? '' : 'secondary'}`} onClick={toggleMic}>
            {micOn ? '🔴 Mikrofon FFT Dinliyor (Kapat)' : '🎙️ Ortam Müziğini Canlı Yakala'}
          </button>
          <button className={`cmd-btn sm ${sceneMode === 'city' ? '' : 'ghost'}`} onClick={() => setSceneMode('city')}>🏙️ 3B Siber Kuleler</button>
          <button className={`cmd-btn sm ${sceneMode === 'rings' ? '' : 'ghost'}`} onClick={() => setSceneMode('rings')}>🌀 Plazma Halkaları</button>
          <button className={`cmd-btn sm ${beatAuto ? '' : 'ghost'}`} onClick={() => setBeatAuto(v => !v)}>
            {beatAuto ? '⚡ Oto-Ritim: AÇIK' : '⚡ Oto-Ritim: KAPALI'}
          </button>
        </div>
        <div ref={hostRef} className="m7-canvas-box" />
        <div className="cmd-chips" style={{ marginTop: 12 }}>
          {DJ_PADS.map(p => (
            <button
              key={p.ad}
              className="cmd-btn sm ghost"
              style={{ borderColor: p.renk, color: p.renk, flex: '1 1 115px', padding: '12px 10px' }}
              onPointerDown={() => triggerPad(p)}
            >
              {p.ad}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
