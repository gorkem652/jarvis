// 🦾 Tony Stark Malibu Atölyesi · 3B PBR & Hologram Parçalama Tezgâhı
// - RoomEnvironment IBL yansımaları + ACES Filmic + UnrealBloom neon parıltı
// - 3 görsel mod: 🔩 GERÇEK METAL (PBR Clearcoat), 💎 HOLOGRAM (Stark Blueprint), 🩻 X-RAY (İç Kesit)
// - Sürükle 360° döndür (ataletli), 2 parmakla yakınlaştır, parçaya veya CAD ağacına dokun → İzole et & Jarvis'e Anlattır!
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { STARK_MODELS, buildStarkModel, type RenderStyle, type StarkModelId, type StarkPartMeta } from './models';
import './stark.css';

export interface StarkWorkshopProps {
  initialModel?: StarkModelId;
  onClose: () => void;
  onAskJarvis?: (prompt: string) => void;
}

interface PartInfo {
  id: string;
  ad: string;
  gorev: string;
  metrik: string;
}

/** Tony Stark holografik projeksiyon tezgâhı (derece çemberi + enerji halkaları + parçacıklar) */
function buildHoloBench(): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  group.position.y = -2.02;

  // Karanlık metal projeksiyon tablası
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.45, 0.14, 48),
    new THREE.MeshStandardMaterial({ color: 0x0a101d, metalness: 0.9, roughness: 0.25 }),
  );
  plinth.position.y = -0.1;
  group.add(plinth);

  // İç parlayan enerji çekirdeği
  const coreDisc = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.92, 48),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.26, side: THREE.DoubleSide }),
  );
  coreDisc.rotation.x = -Math.PI / 2;
  coreDisc.position.y = 0.01;
  group.add(coreDisc);

  // Dönen CAD derece halkası + çentikler
  const dialGroup = new THREE.Group();
  const r1 = new THREE.Mesh(
    new THREE.RingGeometry(1.72, 1.78, 72),
    new THREE.MeshBasicMaterial({ color: 0xf5c86b, transparent: true, opacity: 0.62, side: THREE.DoubleSide }),
  );
  r1.rotation.x = -Math.PI / 2;
  dialGroup.add(r1);

  const tickGeo = new THREE.BoxGeometry(0.025, 0.01, 0.16);
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, tickMat);
    const len = i % 3 === 0 ? 1.4 : 0.7;
    tick.scale.z = len;
    tick.position.set(Math.cos(a) * 1.98, 0.01, Math.sin(a) * 1.98);
    tick.rotation.y = -a + Math.PI / 2;
    dialGroup.add(tick);
  }
  group.add(dialGroup);

  // Ters yönde dönen dış camgöbeği halka
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.36, 2.41, 72),
    new THREE.MeshBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.005;
  group.add(outerRing);

  // Yukarı doğru hafif holografik projeksiyon ışık konisi
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 1.15, 2.6, 48, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  cone.position.y = 1.3;
  group.add(cone);

  // Havada süzülen atölye ışık parçacıkları
  const pCount = 90;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 0.7 + Math.random() * 2.4;
    pPos[i * 3] = Math.cos(a) * rad;
    pPos[i * 3 + 1] = Math.random() * 4.1;
    pPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const dust = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0x7ee7ff, size: 0.032, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  group.add(dust);

  return {
    group,
    update: t => {
      dialGroup.rotation.y = t * 0.22;
      outerRing.rotation.z = -t * 0.14;
      dust.rotation.y = t * 0.06;
    },
  };
}

export default function StarkWorkshop({ initialModel = 'kask', onClose, onAskJarvis }: StarkWorkshopProps) {
  const [modelId, setModelId] = useState<StarkModelId>(initialModel);
  const [style, setStyle] = useState<RenderStyle>('metal');
  const [explode, setExplode] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);
  const [isolate, setIsolate] = useState(false);
  const [arCam, setArCam] = useState(false);
  const [handTrack, setHandTrack] = useState(false);
  const [handHint, setHandHint] = useState<string | null>(null);
  const [partList, setPartList] = useState<PartInfo[]>([]);
  const [selected, setSelected] = useState<PartInfo | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const explodeRef = useRef(explode);
  explodeRef.current = explode;
  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;
  const isolateRef = useRef(isolate);
  isolateRef.current = isolate;
  const arCamRef = useRef(arCam);
  arCamRef.current = arCam;
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selected?.id ?? null;

  const handCtrl = useRef<{ active: boolean; rotY: number | null; rotX: number | null; explode: number | null }>({
    active: false,
    rotY: null,
    rotX: null,
    explode: null,
  });

  // Three.js PBR + Bloom sahnesi
  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = style === 'metal' ? 1.18 : 1.08;
    renderer.setClearColor(0x030712, arCamRef.current ? 0 : 1);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(38, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
    camera.position.set(0, 0.35, 6.2);

    // Stüdyo 3-nokta aydınlatma (altın anahtar + camgöbeği kontür + sıcak dolgu)
    scene.add(new THREE.AmbientLight(0xdcecff, 0.45));
    const key = new THREE.DirectionalLight(0xfff2dc, 2.4);
    key.position.set(4.5, 6.5, 6);
    scene.add(key);
    const rimCyan = new THREE.DirectionalLight(0x38e8ff, 1.9);
    rimCyan.position.set(-5.5, 2.2, -4.5);
    scene.add(rimCyan);
    const rimGold = new THREE.PointLight(0xffb85c, 16, 18);
    rimGold.position.set(3.2, -1.2, 3.8);
    scene.add(rimGold);
    const underLight = new THREE.PointLight(0x38bdf8, 12, 12);
    underLight.position.set(0, -2.2, 0.5);
    scene.add(underLight);

    // Malibu holografik projeksiyon tezgâhı
    const bench = buildHoloBench();
    scene.add(bench.group);

    // Modeli kur
    const { root, parts } = buildStarkModel(modelId, style);
    scene.add(root);
    setPartList(parts.map(p => ({ id: p.id, ad: p.ad, gorev: p.gorev, metrik: p.metrik })));

    // Patlatma lider çizgileri (parçaları merkeze bağlayan ince altın-camgöbeği CAD çizgileri)
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf5c86b, transparent: true, opacity: 0.45 });
    const leaderLines = parts.map(() => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, lineMat);
      root.add(line);
      return line;
    });

    // Post-processing Bloom (AR kamera kapalıyken tam sinematik parıltı)
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)),
      style === 'metal' ? 0.42 : 0.72,
      0.55,
      0.62,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // Etkileşim: ataletli sürükleme + 2 parmak kıstırma (pinch-zoom) + tekerlek + parça tıklama
    let rotY = 0.42;
    let rotX = 0.14;
    let velY = 0;
    let velX = 0;
    let zoom = 6.1;
    let moved = 0;
    const pointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;
    const raycaster = new THREE.Raycaster();

    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) moved = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 1) {
        moved += Math.abs(dx) + Math.abs(dy);
        velY = dx * 0.0095;
        velX = dy * 0.0085;
        rotY += velY;
        rotX = Math.max(-1.15, Math.min(1.15, rotX + velX));
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastPinchDist > 0) {
          zoom = Math.max(3.1, Math.min(10.5, zoom - (dist - lastPinchDist) * 0.015));
        }
        lastPinchDist = dist;
        moved += 12;
      }
    };
    const onUp = (e: PointerEvent) => {
      const wasSingle = pointers.size === 1 && pointers.has(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
      if (wasSingle && moved < 9) {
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
      zoom = Math.max(3.1, Math.min(10.5, zoom + e.deltaY * 0.004));
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let smoothExplode = explodeRef.current;
    const t0 = performance.now();
    const tmpScale = new THREE.Vector3();

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const t = (now - t0) / 1000;

      if (handCtrl.current.active) {
        if (handCtrl.current.explode !== null) smoothExplode += (handCtrl.current.explode - smoothExplode) * 0.14;
        if (handCtrl.current.rotY !== null) rotY += (handCtrl.current.rotY - rotY) * 0.14;
        if (handCtrl.current.rotX !== null) rotX += (handCtrl.current.rotX - rotX) * 0.14;
      } else {
        smoothExplode += (explodeRef.current - smoothExplode) * 0.12;
        if (pointers.size === 0) {
          velY *= 0.92;
          velX *= 0.92;
          rotY += velY + (autoSpinRef.current ? 0.0042 : 0);
          rotX = Math.max(-1.15, Math.min(1.15, rotX + velX));
        }
      }

      root.rotation.y = rotY;
      root.rotation.x = rotX;
      root.position.y = Math.sin(t * 1.4) * 0.04; // hafif holografik süzülme
      camera.position.z += (zoom - camera.position.z) * 0.12;
      bench.update(t);

      const selId = selectedIdRef.current;
      const iso = isolateRef.current && !!selId;

      parts.forEach((p: StarkPartMeta, i: number) => {
        const targetPos = p.basePos.clone().addScaledVector(p.explodeVec, smoothExplode);
        p.group.position.copy(targetPos);
        p.animate?.(t);

        const isSel = selId === p.id;
        p.group.visible = !iso || isSel;
        const wantScale = isSel ? 1.13 : 1.0;
        tmpScale.set(wantScale, wantScale, wantScale);
        p.group.scale.lerp(tmpScale, 0.14);

        const posAttr = leaderLines[i].geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, p.basePos.x, p.basePos.y, p.basePos.z);
        posAttr.setXYZ(1, targetPos.x, targetPos.y, targetPos.z);
        posAttr.needsUpdate = true;
        leaderLines[i].visible = smoothExplode > 0.04 && (!iso || isSel);
      });

      if (arCamRef.current) {
        renderer.setClearColor(0x000000, 0);
        renderer.render(scene, camera);
      } else {
        renderer.setClearColor(0x030712, 1);
        composer.render();
      }
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dom.removeEventListener('wheel', onWheel);
      envTex.dispose();
      pmrem.dispose();
      composer.dispose();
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
          } catch {}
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
    <div className="st-root" role="dialog" aria-label="Tony Stark 3B Parçalama Tezgâhı">
      <video ref={videoRef} className={`st-cam${arCam ? ' on' : ''}`} muted playsInline />
      <div className="st-grid" />
      <div ref={stageRef} className="st-stage" />

      {/* ÜST STARK CAD ÇUBUĞU */}
      <header className="st-top">
        <div className="st-brand">
          <span className="st-badge">STARK MALİBU LAB · 3B CAD PARÇALAMA TEZGÂHI</span>
          <h2>{activeDef.ikon} {activeDef.ad}</h2>
          <p>{activeDef.alt}</p>
        </div>
        <div className="st-actions">
          <div className="st-seg">
            <button className={`st-seg-btn${style === 'metal' ? ' on' : ''}`} onClick={() => setStyle('metal')}>🔩 METAL</button>
            <button className={`st-seg-btn${style === 'holo' ? ' on' : ''}`} onClick={() => setStyle('holo')}>💎 HOLOGRAM</button>
            <button className={`st-seg-btn${style === 'xray' ? ' on' : ''}`} onClick={() => setStyle('xray')}>🩻 X-RAY</button>
          </div>
          <button className={`st-btn${autoSpin ? ' on' : ''}`} onClick={() => setAutoSpin(v => !v)}>
            ↻ {autoSpin ? 'DÖNÜYOR' : 'SABİT'}
          </button>
          <button className={`st-btn${arCam ? ' on' : ''}`} onClick={() => setArCam(v => !v)}>
            📷 AR
          </button>
          <button className={`st-btn${handTrack ? ' on' : ''}`} onClick={() => { setHandTrack(v => { if (!v) setArCam(true); return !v; }); }}>
            🖐️ ELLE PATLAT
          </button>
          <button className="st-btn close" onClick={onClose}>✕ KAPAT</button>
        </div>
      </header>

      {handHint && <div className="st-hint">{handHint}</div>}

      {/* SOL CAD PARÇA AĞACI (Parçaya dokun → vurgula veya izole et) */}
      <aside className="st-tree">
        <div className="st-tree-h">
          <span>PARÇALAR ({partList.length})</span>
          {selected && (
            <button className={`st-iso${isolate ? ' on' : ''}`} onClick={() => setIsolate(v => !v)}>
              {isolate ? 'TÜMÜ' : 'İZOLE ET'}
            </button>
          )}
        </div>
        <div className="st-tree-list">
          {partList.map((pt, idx) => {
            const on = selected?.id === pt.id;
            return (
              <button
                key={pt.id}
                className={`st-pitem${on ? ' on' : ''}`}
                onClick={() => {
                  if (on) { setSelected(null); setIsolate(false); }
                  else setSelected(pt);
                }}
              >
                <i>0{idx + 1}</i>
                <div>
                  <b>{pt.ad}</b>
                  <small>{pt.metrik}</small>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* SAĞ SEÇİLİ PARÇA TEKNİK KARTI */}
      {selected && (
        <aside className="st-card">
          <div className="st-card-k">SEÇİLİ BİLEŞEN · {selected.metrik}</div>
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
            <button className={`st-btn${isolate ? ' on' : ''}`} onClick={() => setIsolate(v => !v)}>
              {isolate ? 'Tümü' : 'İzole'}
            </button>
            <button className="st-btn" onClick={() => { setSelected(null); setIsolate(false); }}>✕</button>
          </div>
        </aside>
      )}

      {/* ALT PATLATMA & MODEL SEÇİM BAR */}
      <footer className="st-foot">
        <div className="st-explode">
          <span>💥 PATLATMA</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={explode}
            onChange={e => setExplode(Number(e.target.value))}
          />
          <b>%{Math.round(explode * 100)}</b>
          <button className="st-btn on" onClick={() => setExplode(v => (v > 0.5 ? 0 : 1))}>
            {explode > 0.5 ? 'BİRLEŞTİR' : 'TAM PATLAT'}
          </button>
        </div>
        <div className="st-models">
          {STARK_MODELS.map(m => (
            <button
              key={m.id}
              className={`st-mbtn${m.id === modelId ? ' on' : ''}`}
              onClick={() => { setModelId(m.id); setSelected(null); setIsolate(false); setExplode(0); }}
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
