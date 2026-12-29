// 🦾 Tony Stark Atölyesi · Havada Parçalanabilir 3B Hologram Stüdyosu
// - 6 ikon 3B model (Mark VI Kask, Ark Reaktörü, Jet Turbofan, İnsan Kalbi, DNA, V8 Motor)
// - İsteğe bağlı canlı AR kamera + MediaPipe El Takibi: iki elini aç → PATLATILMIŞ GÖRÜNÜM, tek el → 360° döndür!
// - Dokunuşla 360° çevir, parçaya dokun → altın vurgu + teknik kart + "Jarvis Anlat" sesli açıklama!
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { STARK_MODELS, buildStarkModel, type RenderStyle, type StarkModelId, type StarkPartMeta } from './models';
import './stark.css';

export interface StarkWorkshopProps {
  initialModel?: StarkModelId;
  onClose: () => void;
  onAskJarvis?: (prompt: string) => void;
}

export default function StarkWorkshop({ initialModel = 'kask', onClose, onAskJarvis }: StarkWorkshopProps) {
  const [modelId, setModelId] = useState<StarkModelId>(initialModel);
  const [style, setStyle] = useState<RenderStyle>('holo');
  const [explode, setExplode] = useState(0);
  const [arCam, setArCam] = useState(false);
  const [handTrack, setHandTrack] = useState(false);
  const [handHint, setHandHint] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ id: string; ad: string; gorev: string; metrik: string } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const explodeRef = useRef(explode);
  explodeRef.current = explode;
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selected?.id ?? null;

  // El takibi ile güncellenen harici kontrol hedefleri
  const handCtrl = useRef<{ active: boolean; rotY: number | null; rotX: number | null; explode: number | null }>({
    active: false,
    rotY: null,
    rotX: null,
    explode: null,
  });

  // Three.js sahnesi
  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
    camera.position.set(0, 0.35, 6.2);

    // Işıklar
    scene.add(new THREE.AmbientLight(0xd8e8ff, 0.75));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
    key.position.set(4, 6, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x4de8ff, 1.4);
    rim.position.set(-5, -2, -4);
    scene.add(rim);
    const warm = new THREE.PointLight(0xffb85c, 12, 16);
    warm.position.set(2.5, 1.5, 3);
    scene.add(warm);

    // Holografik alt taban halkası
    const baseGroup = new THREE.Group();
    baseGroup.position.y = -1.95;
    const baseRing1 = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 1.82, 64),
      new THREE.MeshBasicMaterial({ color: 0xf0be6a, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
    );
    baseRing1.rotation.x = Math.PI / 2;
    const baseRing2 = new THREE.Mesh(
      new THREE.RingGeometry(2.25, 2.29, 64),
      new THREE.MeshBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
    );
    baseRing2.rotation.x = Math.PI / 2;
    baseGroup.add(baseRing1, baseRing2);
    scene.add(baseGroup);

    const { root, parts } = buildStarkModel(modelId, style);
    scene.add(root);

    // Patlatılmış görünümde parçaları merkeze bağlayan ince altın lider çizgiler
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf0be6a, transparent: true, opacity: 0.35 });
    const leaderLines = parts.map(() => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, lineMat);
      root.add(line);
      return line;
    });

    // Etkileşim: sürükle döndür, tekerlek/pinch yakınlaştır, dokun parça seç
    let rotY = 0.45;
    let rotX = 0.14;
    let zoom = 6.2;
    let dragging = false;
    let moved = 0;
    let lx = 0;
    let ly = 0;
    const raycaster = new THREE.Raycaster();

    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = 0;
      lx = e.clientX;
      ly = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      rotY += dx * 0.009;
      rotX = Math.max(-1.1, Math.min(1.1, rotX + dy * 0.009));
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (moved < 9) {
        const rect = renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(root.children, true);
        const hit = hits.find(h => h.object.userData?.partId);
        if (hit) {
          const pid = hit.object.userData.partId as string;
          const found = parts.find(p => p.id === pid);
          if (found) setSelected({ id: found.id, ad: found.ad, gorev: found.gorev, metrik: found.metrik });
        } else {
          setSelected(null);
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = Math.max(3.2, Math.min(10.5, zoom + e.deltaY * 0.004));
    };

    const dom = renderer.domElement;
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
    let smoothExplode = explodeRef.current;
    const t0 = performance.now();

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const t = (now - t0) / 1000;

      // El takibi açıksa iki el mesafesiyle canlı patlatma, tek elle 360° döndürme
      if (handCtrl.current.active) {
        if (handCtrl.current.explode !== null) {
          smoothExplode += (handCtrl.current.explode - smoothExplode) * 0.14;
        }
        if (handCtrl.current.rotY !== null) rotY += (handCtrl.current.rotY - rotY) * 0.14;
        if (handCtrl.current.rotX !== null) rotX += (handCtrl.current.rotX - rotX) * 0.14;
      } else {
        smoothExplode += (explodeRef.current - smoothExplode) * 0.12;
        if (!dragging) rotY += 0.0045;
      }

      root.rotation.y = rotY;
      root.rotation.x = rotX;
      camera.position.z += (zoom - camera.position.z) * 0.12;
      baseGroup.rotation.y = t * 0.25;

      const selId = selectedIdRef.current;
      parts.forEach((p: StarkPartMeta, i: number) => {
        const targetPos = p.basePos.clone().addScaledVector(p.explodeVec, smoothExplode);
        p.group.position.copy(targetPos);
        p.animate?.(t);

        // Seçili parçayı hafifçe öne büyüt ve vurgula
        const wantScale = selId === p.id ? 1.12 : 1.0;
        p.group.scale.lerp(new THREE.Vector3(wantScale, wantScale, wantScale), 0.14);

        // Lider çizgisi güncelle
        const posAttr = leaderLines[i].geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, p.basePos.x, p.basePos.y, p.basePos.z);
        posAttr.setXYZ(1, targetPos.x, targetPos.y, targetPos.z);
        posAttr.needsUpdate = true;
        leaderLines[i].visible = smoothExplode > 0.04;
      });

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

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
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach(x => x.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      dom.remove();
    };
  }, [modelId, style]);

  // Kamera + MediaPipe El Takibi (isteğe bağlı AR modu)
  useEffect(() => {
    if (!arCam && !handTrack) {
      handCtrl.current = { active: false, rotY: null, rotX: null, explode: null };
      setHandHint(null);
      return;
    }
    let dead = false;
    let stream: MediaStream | null = null;
    let raf = 0;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play();
        }
        if (!handTrack || !v) return;

        setHandHint('🖐️ El takibi hazırlanıyor…');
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
              numHands: 2,
            });
            break;
          } catch {}
        }
        if (!hl || dead) return;
        setHandHint('✋ Tek el: 360° çevir · 🙌 İki el aç: parçaları havada patlat');
        let last = 0;
        const loop = (now: number) => {
          if (dead) return;
          raf = requestAnimationFrame(loop);
          if (now - last < 40 || v.readyState < 2) return;
          last = now;
          try {
            const res = hl!.detectForVideo(v, now);
            const lms = res.landmarks ?? [];
            if (lms.length >= 2) {
              const a = lms[0][9];
              const b = lms[1][9];
              const dist = Math.hypot(a.x - b.x, a.y - b.y);
              const exp = Math.max(0, Math.min(1, (dist - 0.16) / 0.45));
              handCtrl.current = {
                active: true,
                explode: exp,
                rotY: (0.5 - (a.x + b.x) * 0.5) * 4.5,
                rotX: ((a.y + b.y) * 0.5 - 0.5) * 1.8,
              };
              setExplode(exp);
            } else if (lms.length === 1) {
              const p = lms[0][9];
              handCtrl.current = {
                active: true,
                explode: null,
                rotY: (0.5 - p.x) * 5.2,
                rotX: (p.y - 0.5) * 2.1,
              };
            } else {
              handCtrl.current.active = false;
            }
          } catch {
            // kare hatası yoksay
          }
        };
        raf = requestAnimationFrame(loop);
      } catch {
        setHandHint('Kamera izni alınamadı — parmakla sürükleyerek kontrol edebilirsiniz');
      }
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t => t.stop());
      handCtrl.current = { active: false, rotY: null, rotX: null, explode: null };
    };
  }, [arCam, handTrack]);

  const activeDef = STARK_MODELS.find(m => m.id === modelId) ?? STARK_MODELS[0];

  return (
    <div className="st-root" role="dialog" aria-label="Tony Stark 3B Hologram Atölyesi">
      <video ref={videoRef} className={`st-cam${arCam ? ' on' : ''}`} muted playsInline />
      <div className="st-grid" />
      <div ref={stageRef} className="st-stage" />

      <header className="st-top">
        <div className="st-brand">
          <span className="st-badge">STARK ATÖLYESİ · 3B HOLOGRAM</span>
          <h2>{activeDef.ikon} {activeDef.ad}</h2>
          <p>{activeDef.alt}</p>
        </div>
        <div className="st-actions">
          <button className={`st-btn${style === 'holo' ? ' on' : ''}`} onClick={() => setStyle(s => (s === 'holo' ? 'metal' : 'holo'))}>
            {style === 'holo' ? '💎 HOLOGRAM' : '🔩 GERÇEK METAL'}
          </button>
          <button className={`st-btn${arCam ? ' on' : ''}`} onClick={() => setArCam(v => !v)}>
            📷 AR KAMERA
          </button>
          <button className={`st-btn${handTrack ? ' on' : ''}`} onClick={() => { setHandTrack(v => { if (!v) setArCam(true); return !v; }); }}>
            🖐️ ELLE PATLAT
          </button>
          <button className="st-btn close" onClick={onClose}>✕ KAPAT</button>
        </div>
      </header>

      {handHint && <div className="st-hint">{handHint}</div>}

      {selected && (
        <aside className="st-card">
          <div className="st-card-k">SEÇİLİ PARÇA · {selected.metrik}</div>
          <h3>{selected.ad}</h3>
          <p>{selected.gorev}</p>
          <div className="st-card-row">
            {onAskJarvis && (
              <button
                className="st-ask"
                onClick={() => {
                  onAskJarvis(`Jarvis, ${activeDef.ad} içindeki "${selected.ad}" parçasının mühendislik detaylarını 2 kısa cümleyle anlat.`);
                }}
              >
                🔊 JARVİS ANLAT
              </button>
            )}
            <button className="st-btn" onClick={() => setSelected(null)}>Kapat</button>
          </div>
        </aside>
      )}

      <footer className="st-foot">
        <div className="st-explode">
          <span>💥 PATLATILMIŞ GÖRÜNÜM</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={explode}
            onChange={e => setExplode(Number(e.target.value))}
          />
          <b>%{Math.round(explode * 100)}</b>
          <button className="st-btn" onClick={() => setExplode(v => (v > 0.5 ? 0 : 1))}>
            {explode > 0.5 ? 'BİRLEŞTİR' : 'TAM PATLAT'}
          </button>
        </div>
        <div className="st-models">
          {STARK_MODELS.map(m => (
            <button
              key={m.id}
              className={`st-mbtn${m.id === modelId ? ' on' : ''}`}
              onClick={() => { setModelId(m.id); setSelected(null); }}
            >
              <span>{m.ikon}</span>
              <b>{m.ad}</b>
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
