// 🪞 2. Dr. Strange Ayna Boyutu (Mirror Dimension) — Canlı Kamerayı Fraktal Cam Prizmalara Kıran WebGL Shader
// Parmakla sürükle veya havada ellerini aç/döndür: odan ve görüntün dönen kristal prizmalara bölünür, altın cam parıltılarıyla katlanır!

export interface MirrorController {
  setFold: (v: number) => void;
  shatterPulse: () => void;
  flipCamera: () => void;
  dispose: () => void;
}

const VERT = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uCam;
  uniform float uHasCam;
  uniform float uMirror;
  uniform float uTime;
  uniform float uFold;
  uniform float uTwist;
  uniform float uPulse;
  uniform float uAspect;

  vec2 rot(vec2 p, float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c) * p;
  }

  vec2 hash22(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
    float r = length(p);
    float ang = atan(p.y, p.x);

    // 1) İç içe ters yönlerde dönen Ayna Boyutu kristal halkaları
    float ringIdx = floor(r * (4.0 + uFold * 5.0));
    float dir = mod(ringIdx, 2.0) < 0.5 ? 1.0 : -1.0;
    float spin = (uTwist * 1.4 + uTime * 0.25) * dir * uFold * smoothstep(0.08, 0.45, r);
    vec2 q = rot(p, spin);

    // 2) Kaleidoskopik fraktal katlama (Doctor Strange Mirror Dimension!)
    float segs = 6.0 + floor(uFold * 6.0);
    float slice = 6.2831853 / segs;
    float a = atan(q.y, q.x);
    float aFold = abs(mod(a + slice * 0.5, slice) - slice * 0.5);
    vec2 kPos = vec2(cos(aFold), sin(aFold)) * length(q);
    vec2 warped = mix(p, kPos, smoothstep(0.05, 0.85, uFold));

    // 3) Voronoi kırık cam fasetleri (her parça kendi açısında hafifçe kırılır!)
    vec2 grid = warped * (4.5 + uFold * 4.5);
    vec2 gId = floor(grid);
    vec2 gF = fract(grid);
    float minD = 8.0;
    float secD = 8.0;
    vec2 bestCell = vec2(0.0);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 nb = vec2(float(x), float(y));
        vec2 rnd = hash22(gId + nb);
        vec2 pt = nb + 0.5 + 0.42 * sin(uTime * 0.55 + 6.2831 * rnd);
        float d = length(pt - gF);
        if (d < minD) { secD = minD; minD = d; bestCell = gId + nb; }
        else if (d < secD) { secD = d; }
      }
    }
    float seam = smoothstep(0.08, 0.0, secD - minD) * uFold;
    vec2 cellOff = (hash22(bestCell) - 0.5) * 0.14 * (uFold + uPulse * 0.9);

    // Şok dalgası kırılması
    float shock = sin(r * 24.0 - uTime * 9.0) * exp(-r * 2.2) * uPulse * 0.08;
    vec2 sampleP = warped + cellOff + normalize(p + 1e-4) * shock;
    vec2 camUv = sampleP / vec2(uAspect, 1.0) + 0.5;
    camUv = abs(mod(camUv + 1.0, 2.0) - 1.0); // ayna kenar yansıması
    if (uMirror > 0.5) camUv.x = 1.0 - camUv.x;

    vec3 col;
    if (uHasCam > 0.5) {
      // Kromatik cam prizma sapması
      float ca = (0.004 + seam * 0.015 + uPulse * 0.014) * (0.3 + uFold);
      float cr = texture2D(uCam, camUv + vec2(ca, 0.0)).r;
      float cg = texture2D(uCam, camUv).g;
      float cb = texture2D(uCam, camUv - vec2(ca, 0.0)).b;
      col = vec3(cr, cg, cb);
    } else {
      // Kamera kapalıysa geometrik altın-camgöbeği kristal boyut
      col = 0.5 + 0.5 * cos(uTime * 0.8 + sampleP.xyx * 3.5 + vec3(0.0, 1.4, 2.8));
      col *= vec3(0.95, 0.78, 0.52);
    }

    // Cam prizma kenar parlaması (altın + buz camgöbeği yansıma)
    float facetSpec = pow(max(0.0, 1.0 - minD), 3.0) * 0.18 * uFold;
    vec3 edgeCol = mix(vec3(0.38, 0.92, 1.0), vec3(1.0, 0.82, 0.44), sin(ang * 3.0 + uTime) * 0.5 + 0.5);
    col += edgeCol * (seam * 0.85 + facetSpec + uPulse * seam * 1.4);

    // İnce altın mistik çemberler
    float ringLine = smoothstep(0.008, 0.0, abs(fract(r * 3.2 - uTime * 0.12) - 0.5)) * uFold * 0.35;
    col += vec3(1.0, 0.84, 0.46) * ringLine;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createMirrorEngine(host: HTMLElement): MirrorController {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;';
  host.appendChild(cv);

  const gl = cv.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return { setFold() {}, shatterPulse() {}, flipCamera() {}, dispose: () => cv.remove() };

  const compile = (t: number, s: string) => { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  gl.useProgram(p);

  const buf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(p, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const camTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, camTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const uCam = gl.getUniformLocation(p, 'uCam');
  const uHasCam = gl.getUniformLocation(p, 'uHasCam');
  const uMirror = gl.getUniformLocation(p, 'uMirror');
  const uTime = gl.getUniformLocation(p, 'uTime');
  const uFold = gl.getUniformLocation(p, 'uFold');
  const uTwist = gl.getUniformLocation(p, 'uTwist');
  const uPulse = gl.getUniformLocation(p, 'uPulse');
  const uAspect = gl.getUniformLocation(p, 'uAspect');

  let facing: 'user' | 'environment' = 'user';
  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  let dead = false;
  let hasCam = false;

  const startCam = async () => {
    stream?.getTracks().forEach(t => t.stop());
    video?.remove();
    hasCam = false;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 960 }, height: { ideal: 540 } },
        audio: false,
      });
      if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
      video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.style.cssText = 'position:fixed;left:-9999px;width:2px;height:2px;opacity:0.001;pointer-events:none;';
      document.body.appendChild(video);
      await video.play();
      hasCam = true;
    } catch {
      hasCam = false;
    }
  };
  void startCam();

  let foldTarget = 0.65;
  let foldCur = 0.0;
  let twist = 0;
  let pulse = 0.6;
  let down = false;
  let lx = 0;
  let ly = 0;

  const onDown = (e: PointerEvent) => { down = true; lx = e.clientX; ly = e.clientY; pulse = Math.min(1, pulse + 0.45); };
  const onMove = (e: PointerEvent) => {
    if (!down) return;
    twist += (e.clientX - lx) * 0.012;
    foldTarget = Math.max(0.05, Math.min(1, foldTarget - (e.clientY - ly) * 0.003));
    lx = e.clientX;
    ly = e.clientY;
  };
  const onUp = () => { down = false; };
  cv.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const resize = () => {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.max(2, Math.round(r.width * dpr));
    cv.height = Math.max(2, Math.round(r.height * dpr));
    gl.viewport(0, 0, cv.width, cv.height);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let raf = 0;
  const t0 = performance.now();
  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const t = (now - t0) / 1000;
    foldCur += (foldTarget - foldCur) * 0.08;
    pulse *= 0.94;

    if (hasCam && video && video.readyState >= 2 && video.videoWidth > 0) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, camTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.uniform1f(uHasCam, 1);
    } else {
      gl.uniform1f(uHasCam, 0);
    }
    gl.uniform1i(uCam, 0);
    gl.uniform1f(uMirror, facing === 'user' ? 1 : 0);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uFold, foldCur);
    gl.uniform1f(uTwist, twist);
    gl.uniform1f(uPulse, pulse);
    gl.uniform1f(uAspect, cv.width / Math.max(1, cv.height));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  raf = requestAnimationFrame(loop);

  return {
    setFold: v => { foldTarget = Math.max(0, Math.min(1, v)); },
    shatterPulse: () => { pulse = 1.0; },
    flipCamera: () => { facing = facing === 'user' ? 'environment' : 'user'; void startCam(); },
    dispose: () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      stream?.getTracks().forEach(t => t.stop());
      video?.remove();
      cv.remove();
    },
  };
}
