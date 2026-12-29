// 👁️ Gözlüksüz 3B Hologram — Kafa & Göz Takipli Gerçek Derinlik Paralaksı
// Android WebView'de Three.js WebGL ile çakışmaması için:
// - face.ts ile aynı kanıtlanmış CPU FaceLandmarker + HEAD model doğrulaması
// - DOM'a bağlı gizli <video> + 320×240 tuval kare kopyası (Android'de kara kare donmasını önler)
// - Monotonik zaman damgası + düşük eşik (0.25) ile karanlık odada bile anında yüz kilidi
// - Kamera izni yoksa otomatik olarak tablet jiroskopuna (DeviceOrientation) düşer.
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

async function resolveModelPath(): Promise<string> {
  try {
    const r = await fetch(LOCAL_MODEL, { method: 'HEAD' });
    const ct = r.headers.get('content-type') || '';
    if (r.ok && !ct.includes('text/html')) return LOCAL_MODEL;
  } catch {
    // yerel model yok
  }
  return REMOTE_MODEL;
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null;
async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks(WASM);
      const modelAssetPath = await resolveModelPath();
      const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
      // Android WebView'de Three.js WebGL aktifken ikinci GPU bağlamı 0 yüz döndürebilir → doğrudan kararlı CPU
      const delegates: ('CPU' | 'GPU')[] = isAndroid ? ['CPU', 'GPU'] : ['GPU', 'CPU'];
      for (const delegate of delegates) {
        try {
          return await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.22,
            minFacePresenceConfidence: 0.22,
            minTrackingConfidence: 0.22,
          });
        } catch {
          // diğer delegate'i dene
        }
      }
      throw new Error('FaceLandmarker başlatılamadı');
    })().catch(err => {
      landmarkerPromise = null;
      throw err;
    });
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

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 24 } },
      audio: false,
    });

    // Android WebView'de DOM'a bağlı olmayan <video> kare çözmeyebiliyor — görünmez biçimde body'ye ekle
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
    video.setAttribute('playsinline', '');
    video.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;';
    document.body.appendChild(video);

    await video.play();
    // İlk gerçek video karesini bekle (en fazla 2.5 sn)
    await new Promise<void>(res => {
      if (video.videoWidth > 0) return res();
      const tm = window.setTimeout(res, 2500);
      video.addEventListener('loadeddata', () => { clearTimeout(tm); res(); }, { once: true });
    });

    const lm = await getFaceLandmarker();
    if (!headPose.active) {
      stream.getTracks().forEach(t => t.stop());
      video.remove();
      return 'camera';
    }

    headPose.source = 'camera';
    emit();

    // Küçültülmüş tuval: CPU üzerinde hızlı ve WebView'de video texture hatalarına bağışık
    const grab = document.createElement('canvas');
    const gctx = grab.getContext('2d', { willReadFrequently: true })!;

    let dead = false;
    let raf = 0;
    let lastDraw = 0;
    let lastMediaTs = 0;
    let baseEyeDist = 0;
    let baseX: number | null = null;
    let baseY: number | null = null;
    let miss = 0;

    const loop = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      if (now - lastDraw < 50 || video.readyState < 2 || video.videoWidth < 2) return; // ~20 FPS
      lastDraw = now;

      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const targetW = 320;
        const targetH = Math.max(180, Math.round((vh / Math.max(1, vw)) * targetW));
        if (grab.width !== targetW || grab.height !== targetH) {
          grab.width = targetW;
          grab.height = targetH;
        }
        gctx.drawImage(video, 0, 0, targetW, targetH);

        const ts = Math.max(lastMediaTs + 1, Math.round(now));
        lastMediaTs = ts;
        const res = lm.detectForVideo(grab, ts);
        const pts = res.faceLandmarks?.[0];

        if (pts && pts.length > 263) {
          miss = 0;
          const lEye = pts[33];
          const rEye = pts[263];
          const nose = pts[1];
          const cx = (lEye.x + rEye.x) * 0.35 + nose.x * 0.3;
          const cy = (lEye.y + rEye.y) * 0.35 + nose.y * 0.3;
          const eyeDist = Math.hypot(lEye.x - rEye.x, lEye.y - rEye.y);

          // İlk kilitlenen duruşu yumuşak merkez referansı yap (tablet tutuş açısına uyum sağlar)
          if (baseX === null) {
            baseX = cx;
            baseY = cy;
            baseEyeDist = Math.max(0.06, Math.min(0.35, eyeDist));
          } else {
            baseX = baseX * 0.996 + cx * 0.004;
            baseY = baseY! * 0.996 + cy * 0.004;
            baseEyeDist = baseEyeDist * 0.994 + eyeDist * 0.006;
          }

          // Aynalı ön kamera: baş sağa gidince cx küçülür → tx pozitif
          const tx = Math.max(-1, Math.min(1, (baseX - cx) * 4.2));
          const ty = Math.max(-1, Math.min(1, (baseY! - cy) * 4.2));
          const tz = Math.max(-0.5, Math.min(0.5, (eyeDist / baseEyeDist - 1) * 1.5));

          headPose.x += (tx - headPose.x) * 0.28;
          headPose.y += (ty - headPose.y) * 0.28;
          headPose.z += (tz - headPose.z) * 0.18;

          if (!headPose.locked) {
            headPose.locked = true;
            emit();
          }
        } else if (++miss > 22 && headPose.locked) {
          headPose.locked = false;
          emit();
        }
      } catch {
        // tek karelik hata
      }
    };
    raf = requestAnimationFrame(loop);

    stopCurrent = () => {
      dead = true;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach(t => t.stop());
      video.srcObject = null;
      video.remove();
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
      const tx = Math.max(-1, Math.min(1, (e.gamma - baseGamma!) / 24));
      const ty = Math.max(-1, Math.min(1, (e.beta - baseBeta!) / 22));
      headPose.x += (tx - headPose.x) * 0.2;
      headPose.y += (ty - headPose.y) * 0.2;
      headPose.z *= 0.92;
    };
    window.addEventListener('deviceorientation', onOrient, true);
    stopCurrent = () => window.removeEventListener('deviceorientation', onOrient, true);
    return 'gyro';
  }
}
