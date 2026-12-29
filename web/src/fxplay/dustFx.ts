// ✨ 6. Dijital Toz Çözülme (14.400 Canlı Kamera Parçacığı — WebGL)
// Ön kameradaki görüntün anlık 14.400 parlayan parçacığa dönüşür; elini/parmağını savurduğunda kendi görüntün
// rüzgârla toz gibi dağılır, sonra manyetik yay fiziğiyle geri toplanıp seni tekrar oluşturur!

export type DustStyle = 'altin' | 'matrix' | 'gercek';

export interface DustController {
  scatterAll: () => void;
  setStyle: (s: DustStyle) => void;
  dispose: () => void;
}

const VERT = `
  attribute vec2 aPos;
  attribute vec3 aCol;
  uniform float uSize;
  varying vec3 vCol;
  void main() {
    vCol = aCol;
    gl_Position = vec4(aPos, 0.0, 1.0);
    gl_PointSize = uSize;
  }
`;

const FRAG = `
  precision mediump float;
  varying vec3 vCol;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float a = exp(-d * 10.0);
    gl_FragColor = vec4(vCol * (0.7 + a * 0.65), a);
  }
`;

export function createDustEngine(host: HTMLElement): DustController {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;background:#03050a;';
  host.appendChild(cv);

  const gl = cv.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return { scatterAll() {}, setStyle() {}, dispose: () => cv.remove() };

  const compile = (t: number, s: string) => { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  gl.useProgram(p);

  const GW = 144;
  const GH = 92;
  const N = GW * GH;
  const home = new Float32Array(N * 2);
  const pos = new Float32Array(N * 2);
  const vel = new Float32Array(N * 2);
  const col = new Float32Array(N * 3);

  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      const i = (y * GW + x) * 2;
      const hx = (x / (GW - 1)) * 1.92 - 0.96;
      const hy = -((y / (GH - 1)) * 1.92 - 0.96);
      home[i] = pos[i] = hx;
      home[i + 1] = pos[i + 1] = hy;
    }
  }

  const posBuf = gl.createBuffer()!;
  const colBuf = gl.createBuffer()!;
  const aPos = gl.getAttribLocation(p, 'aPos');
  const aCol = gl.getAttribLocation(p, 'aCol');
  const uSize = gl.getUniformLocation(p, 'uSize');

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

  // Canlı ön kamera örnekleme tuvali
  const grab = document.createElement('canvas');
  grab.width = GW;
  grab.height = GH;
  const gctx = grab.getContext('2d', { willReadFrequently: true })!;
  let prevLum = new Float32Array(N);

  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  let hasCam = false;
  let dead = false;
  let style: DustStyle = 'altin';

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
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
  })();

  const scatterAll = () => {
    for (let i = 0; i < N; i++) {
      const i2 = i * 2;
      const ang = (Math.random() - 0.5) * 1.4 - 0.35;
      const sp = 1.6 + Math.random() * 2.8;
      vel[i2] += Math.cos(ang) * sp;
      vel[i2 + 1] += Math.sin(ang) * sp + 0.5;
    }
  };

  // Dokunuş / sürükleme rüzgârı
  let ptr: { x: number; y: number; vx: number; vy: number; down: boolean } = { x: 0, y: 0, vx: 0, vy: 0, down: false };
  const updPtr = (e: PointerEvent, isDown: boolean) => {
    const r = cv.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    const ny = -(((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1);
    ptr.vx = (nx - ptr.x) * 28;
    ptr.vy = (ny - ptr.y) * 28;
    ptr.x = nx;
    ptr.y = ny;
    ptr.down = isDown;
  };
  const onDown = (e: PointerEvent) => { cv.setPointerCapture(e.pointerId); updPtr(e, true); };
  const onMove = (e: PointerEvent) => { if (ptr.down) updPtr(e, true); };
  const onUp = () => { ptr.down = false; ptr.vx = ptr.vy = 0; };
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);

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
  let prev = performance.now();
  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.03, (now - prev) / 1000);
    prev = now;
    const t = now * 0.001;

    // Kameradan anlık renk + hareket rüzgârı oku (elini salladığın bölgedeki parçacıklar kendiliğinden uçuşur!)
    let imgData: Uint8ClampedArray | null = null;
    if (hasCam && video && video.readyState >= 2 && video.videoWidth > 0) {
      gctx.save();
      gctx.translate(GW, 0);
      gctx.scale(-1, 1);
      gctx.drawImage(video, 0, 0, GW, GH);
      gctx.restore();
      imgData = gctx.getImageData(0, 0, GW, GH).data;
    }

    const spring = 3.2;
    const damp = 0.91;

    for (let i = 0; i < N; i++) {
      const i2 = i * 2;
      const i3 = i * 3;
      const hx = home[i2];
      const hy = home[i2 + 1];

      let lum = 0.5;
      let r = 0.95;
      let g = 0.76;
      let b = 0.42;

      if (imgData) {
        const p4 = i * 4;
        const rr = imgData[p4] / 255;
        const gg = imgData[p4 + 1] / 255;
        const bb = imgData[p4 + 2] / 255;
        lum = rr * 0.299 + gg * 0.587 + bb * 0.114;

        // Hareket algıla: hızlı el sallama kendi parçacıklarını savurur!
        const motion = Math.abs(lum - prevLum[i]);
        prevLum[i] = prevLum[i] * 0.65 + lum * 0.35;
        if (motion > 0.24) {
          vel[i2] += (Math.random() - 0.32) * motion * 4.5;
          vel[i2 + 1] += (Math.random() - 0.25) * motion * 4.2;
        }

        if (style === 'gercek') {
          r = rr * 1.15; g = gg * 1.15; b = bb * 1.15;
        } else if (style === 'matrix') {
          r = lum * 0.22; g = Math.min(1, lum * 1.25); b = lum * 0.55;
        } else {
          // Altın Stark tozu
          r = Math.min(1, lum * 1.3);
          g = Math.min(1, lum * 0.94);
          b = lum * 0.48;
        }
      } else {
        // Kamera yoksa parlayan dalgalı altın yüz/küre silüeti
        const d = Math.hypot(hx, hy);
        const wv = Math.sin(d * 8 - t * 2.5) * 0.5 + 0.5;
        lum = Math.max(0.05, (1 - d * 0.95) * (0.55 + 0.45 * wv));
        r = lum * 1.05; g = lum * 0.8; b = lum * 0.4;
      }

      // Parmak dokunuş rüzgârı
      let px = pos[i2];
      let py = pos[i2 + 1];
      let vx = vel[i2];
      let vy = vel[i2 + 1];

      if (ptr.down) {
        const dx = px - ptr.x;
        const dy = py - ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.09) {
          const k = (1 - d2 / 0.09) * 1.6;
          vx += (ptr.vx * 0.14 + dx * 6.5) * k;
          vy += (ptr.vy * 0.14 + dy * 6.5) * k;
        }
      }

      // Manyetik yay: dağılan parçacıkları tekrar yerine toplar
      vx = (vx + (hx - px) * spring * dt) * damp;
      vy = (vy + (hy - py) * spring * dt) * damp;
      px += vx * dt;
      py += vy * dt;

      pos[i2] = px;
      pos[i2 + 1] = py;
      vel[i2] = vx;
      vel[i2 + 1] = vy;

      // Dağılan parçacıklar uçarken daha parlak ışıldar!
      const boost = 1 + Math.min(1.4, Math.hypot(px - hx, py - hy) * 2.2);
      col[i3] = Math.min(1, r * boost);
      col[i3 + 1] = Math.min(1, g * boost);
      col[i3 + 2] = Math.min(1, b * boost);
    }

    gl.clearColor(0.012, 0.018, 0.032, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
    gl.bufferData(gl.ARRAY_BUFFER, col, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aCol);
    gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 0, 0);

    gl.uniform1f(uSize, Math.max(4.5, cv.width / (GW * 0.72)));
    gl.drawArrays(gl.POINTS, 0, N);
  };
  raf = requestAnimationFrame(loop);

  return {
    scatterAll,
    setStyle: s => { style = s; },
    dispose: () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      stream?.getTracks().forEach(t => t.stop());
      video?.remove();
      cv.remove();
    },
  };
}
