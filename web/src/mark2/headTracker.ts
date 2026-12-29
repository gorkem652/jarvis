// 👁️ Gözlüksüz 3B Hologram — Kafa & Göz Takipli Gerçek Derinlik Paralaksı
// Ön kamera + MediaPipe FaceLandmarker ile kullanıcının baş konumunu (X, Y, Z) 20 FPS'te izler;
// kamera izni yoksa otomatik olarak tabletin jiroskopuna (DeviceOrientation) düşer.
// Eclipse 3B kara delik kamerası ve HUD katmanları bu veriyi doğrudan okuyarak 3B pencere derinliği oluşturur.
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

export interface HeadPose {
  active: boolean;
  locked: boolean;
  source: 'off' | 'camera' | 'gyro';
  /** Yatay baş konumu (-1 sol .. +1 sağ) */
  x: number;
  /** Dikey baş konumu (-1 aşağı .. +1 yukarı) */
  y: number;
  /** Yakınlaşma/uzaklaşma (-0.5 uzak .. +0.5 yakın) */
  z: number;
}

export const headPose: HeadPose = {
  active: false,
  locked: false,
  source: 'off',
  x: 0,
  y: 0,
  z: 0,
};

type Listener = (p: HeadPose) => void;
const listeners = new Set<Listener>();
export function onHeadPose(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  for (const fn of listeners) fn(headPose);
}

const LOCAL_MODEL = '/models/face_landmarker.task';
const REMOTE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM = '/mediapipe/wasm';

let landmarkerPromise: Promise<FaceLandmarker> | null = null;
async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks(WASM);
      for (const modelAssetPath of [LOCAL_MODEL, REMOTE_MODEL]) {
        for (const delegate of ['GPU', 'CPU'] as const) {
          try {
            return await FaceLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath, delegate },
              runningMode: 'VIDEO',
              numFaces: 1,
            });
          } catch {
            // sonraki kombinasyon
          }
        }
      }
      throw new Error('FaceLandmarker başlatılamadı');
    })();
  }
  return landmarkerPromise;
}

let stopCurrent: (() => void) | null = null;

export function stopHeadTracking() {
  stopCurrent?.();
  stopCurrent = null;
  headPose.active = false;
  headPose.locked = false;
  headPose.source = 'off';
  headPose.x = 0;
  headPose.y = 0;
  headPose.z = 0;
  emit();
}

export async function startHeadTracking(): Promise<'camera' | 'gyro'> {
  stopHeadTracking();
  headPose.active = true;
  emit();

  // Önce ön kamera + MediaPipe kafa takibi dene
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 240 }, height: { ideal: 180 }, frameRate: { ideal: 20 } },
      audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();

    const lm = await getFaceLandmarker();
    if (!headPose.active) {
      stream.getTracks().forEach(t => t.stop());
      return 'camera';
    }

    headPose.source = 'camera';
    emit();

    let dead = false;
    let raf = 0;
    let lastTs = 0;
    let baseEyeDist = 0;
    let miss = 0;

    const loop = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      if (now - lastTs < 45 || video.readyState < 2) return; // ~22 FPS: pil dostu
      lastTs = now;

      try {
        const res = lm.detectForVideo(video, now);
        const pts = res.faceLandmarks?.[0];
        if (pts && pts.length > 263) {
          miss = 0;
          const lEye = pts[33];
          const rEye = pts[263];
          const nose = pts[1];
          // Aynalı ön kamera: sağa hareket edince X pozitif olsun
          const cx = (lEye.x + rEye.x) * 0.35 + nose.x * 0.3;
          const cy = (lEye.y + rEye.y) * 0.35 + nose.y * 0.3;
          const eyeDist = Math.hypot(lEye.x - rEye.x, lEye.y - rEye.y);
          if (!baseEyeDist) baseEyeDist = Math.max(0.08, Math.min(0.32, eyeDist));
          else baseEyeDist = baseEyeDist * 0.995 + eyeDist * 0.005;

          const tx = Math.max(-1, Math.min(1, (0.5 - cx) * 3.1));
          const ty = Math.max(-1, Math.min(1, (0.48 - cy) * 3.1));
          const tz = Math.max(-0.5, Math.min(0.5, (eyeDist / baseEyeDist - 1) * 1.4));

          headPose.x += (tx - headPose.x) * 0.24;
          headPose.y += (ty - headPose.y) * 0.24;
          headPose.z += (tz - headPose.z) * 0.16;
          if (!headPose.locked) {
            headPose.locked = true;
            emit();
          }
        } else if (++miss > 15 && headPose.locked) {
          headPose.locked = false;
          emit();
        }
      } catch {
        // tek karelik algılama hatasını yoksay
      }
    };
    raf = requestAnimationFrame(loop);

    stopCurrent = () => {
      dead = true;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach(t => t.stop());
      video.srcObject = null;
    };
    return 'camera';
  } catch {
    // Kamera izni yoksa / meşgulse otomatik olarak jiroskopa düş
    headPose.source = 'gyro';
    headPose.locked = true;
    emit();

    let baseBeta: number | null = null;
    let baseGamma: number | null = null;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      if (baseBeta === null) { baseBeta = e.beta; baseGamma = e.gamma; }
      const tx = Math.max(-1, Math.min(1, (e.gamma - baseGamma!) / 26));
      const ty = Math.max(-1, Math.min(1, (e.beta - baseBeta!) / 24));
      headPose.x += (tx - headPose.x) * 0.18;
      headPose.y += (ty - headPose.y) * 0.18;
      headPose.z *= 0.92;
    };
    window.addEventListener('deviceorientation', onOrient, true);
    stopCurrent = () => window.removeEventListener('deviceorientation', onOrient, true);
    return 'gyro';
  }
}
