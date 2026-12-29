// 🦾 3. Canlı Yüzüne Oturan 3B Iron Man Mark VI Kaskı (Yüz Takipli Zırh Kapanma Sekansı)
// MediaPipe FaceLandmarker (Android CPU uyumlu + HEAD doğrulamalı) ile yüzünün konum, ölçek, eğim ve dönüşünü
// canlı takip eder; 6 metalik zırh parçası havadan uçup *KLINK!* diye yüzüne oturur ve kafanla birlikte 3B döner!
import * as THREE from 'three';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

export interface ArmorController {
  suitUp: () => void;
  toggleMask: () => void;
  dispose: () => void;
}

const LOCAL_MODEL = '/models/face_landmarker.task';
const REMOTE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

function playClang(pitch = 1) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [320 * pitch, 540 * pitch, 1180 * pitch].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.24);
      gain.gain.setValueAtTime(0.08 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
    setTimeout(() => ctx.close().catch(() => {}), 450);
  } catch {}
}

export function createArmorEngine(host: HTMLElement, onStatus: (s: string) => void): ArmorController {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;background:#04070d;';
  host.appendChild(wrap);

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute('playsinline', '');
  video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);filter:contrast(1.06) brightness(0.92);';
  wrap.appendChild(video);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  wrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
  camera.position.set(0, 0, 5.2);

  // Stüdyo metalik ışıklar
  scene.add(new THREE.AmbientLight(0xdce8ff, 0.85));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.5);
  key.position.set(3, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x5ef2ff, 1.5);
  rim.position.set(-4, 1, 2);
  scene.add(rim);

  const matRed = new THREE.MeshStandardMaterial({ color: 0xa61018, metalness: 0.88, roughness: 0.24 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xdfb254, metalness: 0.94, roughness: 0.20 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x222630, metalness: 0.85, roughness: 0.35 });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x8ef7ff, emissive: 0x5ef2ff, emissiveIntensity: 2.6, roughness: 0.1 });

  // Kask ana grubu (yüz pozisyonuna kilitlenir)
  const helmet = new THREE.Group();
  scene.add(helmet);

  // 1) Üst kızıl kubbe
  const domeGrp = new THREE.Group();
  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(1.06, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), matRed);
  domeMesh.scale.set(0.92, 1.06, 1.04);
  domeMesh.position.y = 0.22;
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 1.38), matRed);
  crest.position.set(0, 1.18, -0.04);
  domeGrp.add(domeMesh, crest);
  helmet.add(domeGrp);

  // 2) Sol & Sağ şakak zırhı
  const leftGrp = new THREE.Group();
  const rightGrp = new THREE.Group();
  const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 18), matRed);
  earL.rotation.z = Math.PI / 2;
  earL.position.set(-0.98, 0.05, -0.05);
  const earCapL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 14), matGold);
  earCapL.rotation.z = Math.PI / 2;
  earCapL.position.set(-1.0, 0.05, -0.05);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.85, 0.72), matRed);
  sideL.position.set(-0.88, -0.15, 0.12);
  leftGrp.add(earL, earCapL, sideL);

  const earR = earL.clone(); earR.position.x = 0.98;
  const earCapR = earCapL.clone(); earCapR.position.x = 1.0;
  const sideR = sideL.clone(); sideR.position.x = 0.88;
  rightGrp.add(earR, earCapR, sideR);
  helmet.add(leftGrp, rightGrp);

  // 3) Alt çene kilidi
  const chinGrp = new THREE.Group();
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.62), matRed);
  chin.position.set(0, -0.92, 0.42);
  chin.rotation.x = 0.18;
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.18), matDark);
  vent.position.set(0, -0.88, 0.72);
  chinGrp.add(chin, vent);
  helmet.add(chinGrp);

  // 4) Menteşeli altın yüz plakası + parlayan ark gözler (yukarı açılıp kapanabilir!)
  const maskPivot = new THREE.Group();
  maskPivot.position.set(0, 0.68, 0.66); // alın menteşesi
  helmet.add(maskPivot);

  const maskInner = new THREE.Group();
  maskInner.position.set(0, -0.68, -0.66);
  maskPivot.add(maskInner);

  const facePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.56, 1.32, 10, 1, false, -Math.PI * 0.34, Math.PI * 0.68), matGold);
  facePlate.position.set(0, -0.05, 0.25);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.24), matGold);
  brow.position.set(0, 0.38, 0.84);
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.64, 0.22), matGold);
  cheekL.position.set(-0.42, -0.22, 0.78);
  cheekL.rotation.z = 0.22;
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.42;
  cheekR.rotation.z = -0.22;
  const mouthPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.24), matGold);
  mouthPlate.position.set(0, -0.62, 0.80);

  // Parlayan Ark Gözler
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.12), matEye);
  eyeL.position.set(-0.30, 0.20, 0.92);
  eyeL.rotation.z = -0.14;
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.12), matEye);
  eyeR.position.set(0.30, 0.20, 0.92);
  eyeR.rotation.z = 0.14;
  maskInner.add(facePlate, brow, cheekL, cheekR, mouthPlate, eyeL, eyeR);

  // Dönen ince HUD halkası (kask kapanınca çevrede parlar)
  const hudRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.014, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: 0.45 }),
  );
  helmet.add(hudRing);

  // Zırh giyme animasyon durumu
  let suitProgress = 0;
  let suitDir = 1;
  let maskOpen = false;
  let maskAng = 0;
  let playedMidClang = false;
  let playedFinalClang = false;

  const triggerSuitUp = () => {
    suitProgress = 0;
    suitDir = 1;
    maskOpen = false;
    playedMidClang = false;
    playedFinalClang = false;
    playClang(0.85);
  };
  triggerSuitUp();

  // Kamera + MediaPipe FaceLandmarker (Android CPU uyumlu)
  let dead = false;
  let stream: MediaStream | null = null;
  let lm: FaceLandmarker | null = null;
  const grab = document.createElement('canvas');
  const gctx = grab.getContext('2d', { willReadFrequently: true })!;

  const pose = { x: 0, y: 0, scale: 1.0, roll: 0, yaw: 0, pitch: 0, locked: false };

  (async () => {
    try {
      onStatus('📷 Ön kamera açılıyor…');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      await video.play();

      onStatus('🤖 Mark VI yüz kilidi yükleniyor…');
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      let modelAssetPath = REMOTE_MODEL;
      try {
        const hr = await fetch(LOCAL_MODEL, { method: 'HEAD' });
        if (hr.ok && !(hr.headers.get('content-type') || '').includes('text/html')) modelAssetPath = LOCAL_MODEL;
      } catch {}
      const delegates: ('CPU' | 'GPU')[] = /Android/i.test(navigator.userAgent) ? ['CPU', 'GPU'] : ['GPU', 'CPU'];
      for (const delegate of delegates) {
        try {
          lm = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.22,
            minFacePresenceConfidence: 0.22,
            minTrackingConfidence: 0.22,
          });
          break;
        } catch {}
      }
      if (!dead) onStatus('🦾 Kameraya bak: Mark VI zırhı yüzüne kilitlenecek!');
    } catch {
      if (!dead) onStatus('Kamera kapalı — 3B kask önizleme modunda');
    }
  })();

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
  let lastDetect = 0;
  let lastMediaTs = 0;
  let prevTime = performance.now();

  const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;

    // Yüz tespiti (~20 FPS, Android CPU güvenli)
    if (lm && now - lastDetect > 48 && video.readyState >= 2 && video.videoWidth > 2) {
      lastDetect = now;
      try {
        const tw = 320;
        const th = Math.max(180, Math.round((video.videoHeight / video.videoWidth) * tw));
        if (grab.width !== tw || grab.height !== th) { grab.width = tw; grab.height = th; }
        gctx.drawImage(video, 0, 0, tw, th);
        const ts = Math.max(lastMediaTs + 1, Math.round(now));
        lastMediaTs = ts;
        const res = lm.detectForVideo(grab, ts);
        const pts = res.faceLandmarks?.[0];
        if (pts && pts.length > 263) {
          const lEye = pts[33];
          const rEye = pts[263];
          const nose = pts[1];
          const forehead = pts[10];
          const chinPt = pts[152];
          // Aynalı ekran koordinatları
          const cx = 1 - ((lEye.x + rEye.x) * 0.5);
          const cy = (forehead.y + chinPt.y) * 0.5;
          const eyeDx = (1 - rEye.x) - (1 - lEye.x);
          const eyeDy = rEye.y - lEye.y;
          const eyeDist = Math.hypot(eyeDx, eyeDy);

          const visH = 2 * Math.tan((42 * Math.PI) / 360) * 5.2;
          const visW = visH * camera.aspect;

          const tx = (cx - 0.5) * visW;
          const ty = -(cy - 0.5) * visH;
          const tScale = Math.max(0.55, Math.min(2.4, eyeDist * 6.8));
          const tRoll = -Math.atan2(eyeDy, eyeDx);
          const eyeMidX = (lEye.x + rEye.x) * 0.5;
          const tYaw = Math.max(-0.7, Math.min(0.7, (eyeMidX - nose.x) * 4.8));
          const eyeMidY = (lEye.y + rEye.y) * 0.5;
          const tPitch = Math.max(-0.5, Math.min(0.5, (nose.y - eyeMidY - 0.065) * 4.0));

          pose.x += (tx - pose.x) * 0.35;
          pose.y += (ty - pose.y) * 0.35;
          pose.scale += (tScale - pose.scale) * 0.3;
          pose.roll += (tRoll - pose.roll) * 0.32;
          pose.yaw += (tYaw - pose.yaw) * 0.3;
          pose.pitch += (tPitch - pose.pitch) * 0.3;
          if (!pose.locked) {
            pose.locked = true;
            onStatus('🔒 MARK VI KİLİTLİ · Kafanı çevir veya vizörü aç/kapat!');
          }
        }
      } catch {}
    }

    // Zırh parçalarının havadan uçup kapanma sekansı
    suitProgress = Math.max(0, Math.min(1, suitProgress + suitDir * dt * 0.78));
    if (suitProgress > 0.52 && !playedMidClang) { playedMidClang = true; playClang(1.15); }
    if (suitProgress > 0.92 && !playedFinalClang) { playedFinalClang = true; playClang(1.45); }

    const kDome = easeOut(suitProgress * 1.9);
    const kSides = easeOut((suitProgress - 0.2) * 1.9);
    const kChin = easeOut((suitProgress - 0.38) * 1.9);
    const kMask = easeOut((suitProgress - 0.58) * 2.4);

    domeGrp.position.y = (1 - kDome) * 3.8;
    leftGrp.position.x = -(1 - kSides) * 4.2;
    rightGrp.position.x = (1 - kSides) * 4.2;
    chinGrp.position.y = -(1 - kChin) * 3.4;

    const targetMaskAng = maskOpen ? -1.32 : -(1 - kMask) * 1.45;
    maskAng += (targetMaskAng - maskAng) * 0.18;
    maskPivot.rotation.x = maskAng;

    matEye.emissiveIntensity = kMask > 0.9 && !maskOpen ? 2.4 + Math.sin(now * 0.008) * 0.45 : 0.2;
    hudRing.rotation.z = now * 0.0008;
    hudRing.visible = suitProgress > 0.85;

    helmet.position.set(pose.x, pose.y, 0);
    helmet.scale.setScalar(pose.scale);
    helmet.rotation.set(pose.pitch, pose.yaw, pose.roll);

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return {
    suitUp: triggerSuitUp,
    toggleMask: () => { maskOpen = !maskOpen; playClang(maskOpen ? 1.3 : 1.05); },
    dispose: () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      stream?.getTracks().forEach(t => t.stop());
      renderer.dispose();
      wrap.remove();
    },
  };
}
