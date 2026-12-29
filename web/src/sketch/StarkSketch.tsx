// ✍️ Stark Karalama Tahtası · S Pen Basınçlı Çizim + Havada Parmakla Çizim → Canlı 3B Model & Çalışan Mini Uygulama
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { headers as authHeaders } from '../lib/api';
import './sketch.css';

interface Sketch3DPart {
  ad: string;
  tip: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus';
  pos: [number, number, number];
  rot: [number, number, number];
  olcek: [number, number, number];
  renk: string;
  metal: number;
  parlak: boolean;
  anim?: 'spin' | 'bob' | 'pulse';
}

interface SketchResult {
  hedef: '3d' | 'app';
  baslik: string;
  aciklama: string;
  parcalar?: Sketch3DPart[];
  html?: string;
}

const COLORS = ['#f0be6a', '#5ef2ff', '#ffffff', '#ff5a6e', '#4ade80'];

function Sketch3DViewer({ parts, explode }: { parts: Sketch3DPart[]; explode: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const expRef = useRef(explode);
  expRef.current = explode;

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
    camera.position.set(0, 1.3, 6.4);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0xfff2d6, 2.2);
    key.position.set(5, 7, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x5ef2ff, 1.4);
    rim.position.set(-5, -2, -4);
    scene.add(rim);

    const grid = new THREE.GridHelper(8, 16, 0xf0be6a, 0x1e293b);
    grid.position.y = -2.0;
    scene.add(grid);

    const root = new THREE.Group();
    scene.add(root);

    const items = parts.map(p => {
      let geo: THREE.BufferGeometry;
      if (p.tip === 'sphere') geo = new THREE.SphereGeometry(0.5, 22, 16);
      else if (p.tip === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 22);
      else if (p.tip === 'cone') geo = new THREE.ConeGeometry(0.5, 1, 20);
      else if (p.tip === 'torus') geo = new THREE.TorusGeometry(0.5, 0.18, 14, 32);
      else geo = new THREE.BoxGeometry(1, 1, 1);

      const mat = new THREE.MeshStandardMaterial({
        color: p.renk,
        metalness: p.metal,
        roughness: Math.max(0.15, 0.6 - p.metal * 0.4),
        emissive: p.parlak ? new THREE.Color(p.renk) : new THREE.Color(0x000000),
        emissiveIntensity: p.parlak ? 1.15 : 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const base = new THREE.Vector3(...p.pos);
      mesh.position.copy(base);
      mesh.rotation.set(...p.rot);
      mesh.scale.set(...p.olcek);
      root.add(mesh);
      const dir = base.length() > 0.05 ? base.clone().normalize().multiplyScalar(1.3) : new THREE.Vector3(0, 0.6, 0);
      return { mesh, base, dir, p };
    });

    let rotY = 0.4;
    let rotX = 0.18;
    let zoom = 6.4;
    let down = false;
    let lx = 0;
    let ly = 0;
    const dom = renderer.domElement;
    const onDown = (e: PointerEvent) => { down = true; lx = e.clientX; ly = e.clientY; };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      rotY += (e.clientX - lx) * 0.01;
      rotX = Math.max(-1.1, Math.min(1.1, rotX + (e.clientY - ly) * 0.01));
      lx = e.clientX;
      ly = e.clientY;
    };
    const onUp = () => { down = false; };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.max(3, Math.min(11, zoom + e.deltaY * 0.005)); };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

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
    let smExp = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const t = (now - t0) / 1000;
      if (!down) rotY += 0.005;
      smExp += (expRef.current - smExp) * 0.12;
      root.rotation.y = rotY;
      root.rotation.x = rotX;
      camera.position.z += (zoom - camera.position.z) * 0.12;

      for (const it of items) {
        it.mesh.position.copy(it.base).addScaledVector(it.dir, smExp);
        if (it.p.anim === 'spin') it.mesh.rotation.y = it.p.rot[1] + t * 3.2;
        else if (it.p.anim === 'bob') it.mesh.position.y += Math.sin(t * 2.8) * 0.12;
        else if (it.p.anim === 'pulse') {
          const s = 1 + 0.08 * Math.sin(t * 4.5);
          it.mesh.scale.set(it.p.olcek[0] * s, it.p.olcek[1] * s, it.p.olcek[2] * s);
        }
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | undefined;
        if (mat) mat.dispose();
      });
      renderer.dispose();
      dom.remove();
    };
  }, [parts]);

  return <div ref={ref} className="sk-3d-host" />;
}

export default function StarkSketch({ onClose }: { onClose: () => void }) {
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(5);
  const [note, setNote] = useState('');
  const [airDraw, setAirDraw] = useState(false);
  const [airStatus, setAirStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<'3d' | 'app' | null>(null);
  const [result, setResult] = useState<SketchResult | null>(null);
  const [explode, setExplode] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const historyRef = useRef<ImageData[]>([]);
  const drawingRef = useRef<{ down: boolean; x: number; y: number }>({ down: false, x: 0, y: 0 });
  const colorRef = useRef(color);
  colorRef.current = color;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  // Tuval boyutlandır (mevcut çizimi koru)
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const init = () => {
      const r = cv.getBoundingClientRect();
      const w = Math.max(320, Math.round(r.width));
      const h = Math.max(260, Math.round(r.height));
      if (cv.width === w && cv.height === h) return;
      const g = cv.getContext('2d')!;
      const prev = cv.width > 0 && cv.height > 0 ? g.getImageData(0, 0, cv.width, cv.height) : null;
      cv.width = w;
      cv.height = h;
      g.fillStyle = '#06090f';
      g.fillRect(0, 0, w, h);
      if (prev) g.putImageData(prev, 0, 0);
    };
    init();
    const ro = new ResizeObserver(init);
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);

  const strokeSegment = (x0: number, y0: number, x1: number, y1: number, pressure = 0.5) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext('2d')!;
    const lw = Math.max(1.8, sizeRef.current * (0.45 + pressure * 1.15));
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = colorRef.current;
    g.shadowColor = colorRef.current;
    g.shadowBlur = 10;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.restore();
  };

  const pushHistory = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext('2d')!;
    historyRef.current.push(g.getImageData(0, 0, cv.width, cv.height));
    if (historyRef.current.length > 20) historyRef.current.shift();
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pushHistory();
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    drawingRef.current = { down: true, x, y };
    strokeSegment(x, y, x + 0.1, y + 0.1, e.pressure || 0.6);
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.down) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    strokeSegment(drawingRef.current.x, drawingRef.current.y, x, y, e.pressure || 0.6);
    drawingRef.current.x = x;
    drawingRef.current.y = y;
  };
  const onUp = () => { drawingRef.current.down = false; };

  const undo = () => {
    const cv = canvasRef.current;
    const snap = historyRef.current.pop();
    if (cv && snap) cv.getContext('2d')!.putImageData(snap, 0, 0);
  };

  const clear = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    pushHistory();
    const g = cv.getContext('2d')!;
    g.fillStyle = '#06090f';
    g.fillRect(0, 0, cv.width, cv.height);
  };

  // 🖐️ Havada işaret parmağıyla çizim (MediaPipe HandLandmarker)
  useEffect(() => {
    if (!airDraw) { setAirStatus(null); return; }
    let dead = false;
    let stream: MediaStream | null = null;
    let raf = 0;

    (async () => {
      try {
        setAirStatus('🖐️ Havada çizim kamerası başlatılıyor…');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = videoRef.current;
        if (v) { v.srcObject = stream; await v.play(); }

        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        let modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
        try {
          const hr = await fetch('/models/hand_landmarker.task', { method: 'HEAD' });
          if (hr.ok && !(hr.headers.get('content-type') || '').includes('text/html')) modelAssetPath = '/models/hand_landmarker.task';
        } catch {}
        let hl: Awaited<ReturnType<typeof HandLandmarker.createFromOptions>> | null = null;
        const delegates: ('CPU' | 'GPU')[] = /Android/i.test(navigator.userAgent) ? ['CPU', 'GPU'] : ['GPU', 'CPU'];
        for (const delegate of delegates) {
          try {
            hl = await HandLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              numHands: 1,
            });
            break;
          } catch {}
        }
        if (!hl || !v || dead) return;
        setAirStatus('☝️ Yalnızca işaret parmağını kaldır: ÇİZ · ✋ Elin açık: kalemi kaldır');
        let lastTs = 0;
        let prevPt: { x: number; y: number } | null = null;

        const loop = (now: number) => {
          if (dead) return;
          raf = requestAnimationFrame(loop);
          if (now - lastTs < 33 || v.readyState < 2) return;
          lastTs = now;
          try {
            const res = hl!.detectForVideo(v, now);
            const lm = res.landmarks?.[0];
            const cv = canvasRef.current;
            if (!lm || !cv) { prevPt = null; return; }
            const dist = (a: number, b: number) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
            const idxUp = dist(8, 0) > dist(6, 0) * 1.1;
            const midUp = dist(12, 0) > dist(10, 0) * 1.1;
            if (idxUp && !midUp) {
              const x = (1 - lm[8].x) * cv.width;
              const y = lm[8].y * cv.height;
              if (prevPt) {
                const sx = prevPt.x * 0.45 + x * 0.55;
                const sy = prevPt.y * 0.45 + y * 0.55;
                strokeSegment(prevPt.x, prevPt.y, sx, sy, 0.72);
                prevPt = { x: sx, y: sy };
              } else {
                pushHistory();
                prevPt = { x, y };
              }
            } else {
              prevPt = null;
            }
          } catch {}
        };
        raf = requestAnimationFrame(loop);
      } catch {
        setAirStatus('Kamera izni alınamadı — S Pen veya parmakla çizebilirsiniz');
      }
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [airDraw]);

  const transform = async (hedef: '3d' | 'app') => {
    const cv = canvasRef.current;
    if (!cv || busy) return;
    setBusy(hedef);
    setErr(null);
    try {
      const dataUrl = cv.toDataURL('image/png');
      const res = await fetch('/api/sketch/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType: 'image/png', hedef, not: note }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Dönüştürme başarısız');
      setResult(json.sonuc as SketchResult);
      setExplode(0);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Hata oluştu');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="sk-root" role="dialog" aria-label="Stark Karalama Tahtası">
      <header className="sk-top">
        <div className="sk-brand">
          <span className="sk-k">STARK KARALAMA TAHTASI · S PEN & HAVADA ÇİZİM</span>
          <b>Çiz → 3B Hologram veya Çalışan Uygulama</b>
        </div>
        <div className="sk-tools">
          {COLORS.map(c => (
            <button
              key={c}
              className={`sk-dot${color === c ? ' on' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Renk ${c}`}
            />
          ))}
          <input type="range" min={2} max={14} value={size} onChange={e => setSize(Number(e.target.value))} title="Kalem kalınlığı" />
          <button className={`sk-btn${airDraw ? ' on' : ''}`} onClick={() => setAirDraw(v => !v)}>🖐️ HAVADA ÇİZ</button>
          <button className="sk-btn" onClick={undo}>↶ GERİ</button>
          <button className="sk-btn" onClick={clear}>🗑 TEMİZLE</button>
          <button className="sk-btn close" onClick={onClose}>✕ KAPAT</button>
        </div>
      </header>

      <div className={`sk-body${result ? ' split' : ''}`}>
        <div className="sk-draw-wrap">
          <video ref={videoRef} className={`sk-air-vid${airDraw ? ' on' : ''}`} muted playsInline />
          <canvas
            ref={canvasRef}
            className="sk-canvas"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {airStatus && <div className="sk-air-bar">{airStatus}</div>}
        </div>

        {result && (
          <div className="sk-out">
            <div className="sk-out-h">
              <div>
                <span>{result.hedef === '3d' ? '🧊 CANLI 3B MODEL' : '⚡ ÇALIŞAN UYGULAMA'}</span>
                <h3>{result.baslik}</h3>
                <p>{result.aciklama}</p>
              </div>
              {result.hedef === '3d' && (
                <label className="sk-exp">
                  💥 Patlat
                  <input type="range" min={0} max={1} step={0.01} value={explode} onChange={e => setExplode(Number(e.target.value))} />
                </label>
              )}
              <button className="sk-btn" onClick={() => setResult(null)}>✕</button>
            </div>
            <div className="sk-out-stage">
              {result.hedef === '3d' && result.parcalar ? (
                <Sketch3DViewer parts={result.parcalar} explode={explode} />
              ) : (
                <iframe
                  title={result.baslik}
                  className="sk-iframe"
                  sandbox="allow-scripts"
                  srcDoc={result.html || ''}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {err && <div className="sk-err">{err}</div>}

      <footer className="sk-foot">
        <input
          className="sk-note"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="İsteğe bağlı ipucu yaz (ör. 'uzay gemisi', 'hesap makinesi', 'piyano', 'oda planı')…"
        />
        <button className="sk-go gold" disabled={!!busy} onClick={() => transform('3d')}>
          {busy === '3d' ? '⏳ 3B OLUŞTURULUYOR…' : '🧊 3B MODELE ÇEVİR'}
        </button>
        <button className="sk-go cyan" disabled={!!busy} onClick={() => transform('app')}>
          {busy === 'app' ? '⏳ UYGULAMA YAZILIYOR…' : '⚡ ÇALIŞAN UYGULAMA YAP'}
        </button>
      </footer>
    </div>
  );
}
