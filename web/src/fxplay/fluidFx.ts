// 🌊 1. Gerçek Zamanlı GPU Navier-Stokes Akışkan Plazma Simülasyonu (WebGL Ping-Pong FBO)
// Dokunuş / S Pen veya havada el hareketiyle neon/altın/kozmik sıvı girdapları, vortisite ve şok dalgaları oluşturur.

export type FluidPalette = 'altin' | 'neon' | 'kozmik' | 'zumrut';

export interface FluidController {
  splat: (nx: number, ny: number, dx: number, dy: number, burst?: boolean) => void;
  supernova: (nx: number, ny: number) => void;
  setPalette: (p: FluidPalette) => void;
  setAudioBoost: (v: number) => void;
  clear: () => void;
  dispose: () => void;
}

const PALETTES: Record<FluidPalette, [number, number, number][]> = {
  altin: [[1.0, 0.72, 0.18], [1.0, 0.36, 0.08], [1.0, 0.92, 0.55], [0.25, 0.85, 1.0]],
  neon: [[0.1, 0.95, 1.0], [1.0, 0.14, 0.62], [0.58, 0.2, 1.0], [1.0, 0.84, 0.2]],
  kozmik: [[0.62, 0.18, 1.0], [0.18, 0.52, 1.0], [1.0, 0.28, 0.68], [0.95, 0.75, 0.35]],
  zumrut: [[0.12, 1.0, 0.58], [0.1, 0.85, 0.95], [0.85, 1.0, 0.3], [0.95, 0.72, 0.22]],
};

const BASE_VERT = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const SPLAT_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform float uAspect;
  uniform vec2 uPoint;
  uniform vec3 uColor;
  uniform float uRadius;
  void main() {
    vec2 p = vUv - uPoint;
    p.x *= uAspect;
    vec3 splat = exp(-dot(p, p) / uRadius) * uColor;
    vec3 base = texture2D(uTex, vUv).xyz;
    gl_FragColor = vec4(base + splat, 1.0);
  }
`;

const ADVECT_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVel;
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  uniform float uDt;
  uniform float uDiss;
  void main() {
    vec2 coord = vUv - uDt * texture2D(uVel, vUv).xy * uTexel;
    vec4 res = texture2D(uSrc, coord);
    gl_FragColor = res / (1.0 + uDiss * uDt);
  }
`;

const CURL_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVel;
  uniform vec2 uTexel;
  void main() {
    float L = texture2D(uVel, vUv - vec2(uTexel.x, 0.0)).y;
    float R = texture2D(uVel, vUv + vec2(uTexel.x, 0.0)).y;
    float T = texture2D(uVel, vUv + vec2(0.0, uTexel.y)).x;
    float B = texture2D(uVel, vUv - vec2(0.0, uTexel.y)).x;
    float v = R - L - T + B;
    gl_FragColor = vec4(0.5 * v, 0.0, 0.0, 1.0);
  }
`;

const VORT_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVel;
  uniform sampler2D uCurl;
  uniform vec2 uTexel;
  uniform float uCurlAmt;
  uniform float uDt;
  void main() {
    float L = texture2D(uCurl, vUv - vec2(uTexel.x, 0.0)).x;
    float R = texture2D(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
    float T = texture2D(uCurl, vUv + vec2(0.0, uTexel.y)).x;
    float B = texture2D(uCurl, vUv - vec2(0.0, uTexel.y)).x;
    float C = texture2D(uCurl, vUv).x;
    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= uCurlAmt * C;
    force.y *= -1.0;
    vec2 vel = texture2D(uVel, vUv).xy + force * uDt;
    gl_FragColor = vec4(clamp(vel, -1000.0, 1000.0), 0.0, 1.0);
  }
`;

const DIV_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uVel;
  uniform vec2 uTexel;
  void main() {
    float L = texture2D(uVel, vUv - vec2(uTexel.x, 0.0)).x;
    float R = texture2D(uVel, vUv + vec2(uTexel.x, 0.0)).x;
    float T = texture2D(uVel, vUv + vec2(0.0, uTexel.y)).y;
    float B = texture2D(uVel, vUv - vec2(0.0, uTexel.y)).y;
    vec2 C = texture2D(uVel, vUv).xy;
    if (vUv.x - uTexel.x < 0.0) L = -C.x;
    if (vUv.x + uTexel.x > 1.0) R = -C.x;
    if (vUv.y + uTexel.y > 1.0) T = -C.y;
    if (vUv.y - uTexel.y < 0.0) B = -C.y;
    float div = 0.5 * (R - L + T - B);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`;

const PRESS_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPress;
  uniform sampler2D uDiv;
  uniform vec2 uTexel;
  void main() {
    float L = texture2D(uPress, vUv - vec2(uTexel.x, 0.0)).x;
    float R = texture2D(uPress, vUv + vec2(uTexel.x, 0.0)).x;
    float T = texture2D(uPress, vUv + vec2(0.0, uTexel.y)).x;
    float B = texture2D(uPress, vUv - vec2(0.0, uTexel.y)).x;
    float d = texture2D(uDiv, vUv).x;
    float p = (L + R + B + T - d) * 0.25;
    gl_FragColor = vec4(p, 0.0, 0.0, 1.0);
  }
`;

const GRAD_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPress;
  uniform sampler2D uVel;
  uniform vec2 uTexel;
  void main() {
    float L = texture2D(uPress, vUv - vec2(uTexel.x, 0.0)).x;
    float R = texture2D(uPress, vUv + vec2(uTexel.x, 0.0)).x;
    float T = texture2D(uPress, vUv + vec2(0.0, uTexel.y)).x;
    float B = texture2D(uPress, vUv - vec2(0.0, uTexel.y)).x;
    vec2 vel = texture2D(uVel, vUv).xy - vec2(R - L, T - B);
    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

const CLEAR_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform float uVal;
  void main() {
    gl_FragColor = uVal * texture2D(uTex, vUv);
  }
`;

const DISPLAY_FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uDye;
  uniform vec2 uTexel;
  void main() {
    vec3 c = texture2D(uDye, vUv).rgb;
    // Yumuşak 5-nokta parlama + kontrastlı OLED gölgelendirme
    vec3 b = (
      texture2D(uDye, vUv + vec2(uTexel.x * 2.5, 0.0)).rgb +
      texture2D(uDye, vUv - vec2(uTexel.x * 2.5, 0.0)).rgb +
      texture2D(uDye, vUv + vec2(0.0, uTexel.y * 2.5)).rgb +
      texture2D(uDye, vUv - vec2(0.0, uTexel.y * 2.5)).rgb
    ) * 0.25;
    vec3 col = c + b * 0.35;
    // Filmic tone-map (patlayan beyaz yerine canlı doygun plazma)
    col = col / (1.0 + col * 0.42);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createFluidEngine(host: HTMLElement): FluidController {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;';
  host.appendChild(cv);

  const gl2 = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  const gl = (gl2 || cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false })) as WebGL2RenderingContext | WebGLRenderingContext | null;
  if (!gl) {
    return { splat() {}, supernova() {}, setPalette() {}, setAudioBoost() {}, clear() {}, dispose: () => cv.remove() };
  }

  const isGL2 = !!gl2;
  let texType: number = gl.UNSIGNED_BYTE;
  let internalFmt: number = gl.RGBA;
  if (isGL2) {
    const ext = gl2.getExtension('EXT_color_buffer_float');
    gl2.getExtension('OES_texture_float_linear');
    if (ext) {
      texType = gl2.HALF_FLOAT;
      internalFmt = gl2.RGBA16F;
    }
  } else {
    const hf = gl.getExtension('OES_texture_half_float');
    gl.getExtension('OES_texture_half_float_linear');
    if (hf) texType = hf.HALF_FLOAT_OES;
  }

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = (fragSrc: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, BASE_VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(p);
    const u: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      if (info) u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  };

  const pSplat = prog(SPLAT_FRAG);
  const pAdvect = prog(ADVECT_FRAG);
  const pCurl = prog(CURL_FRAG);
  const pVort = prog(VORT_FRAG);
  const pDiv = prog(DIV_FRAG);
  const pPress = prog(PRESS_FRAG);
  const pGrad = prog(GRAD_FRAG);
  const pClear = prog(CLEAR_FRAG);
  const pDisp = prog(DISPLAY_FRAG);

  const quad = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const drawQuad = (p: WebGLProgram) => {
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  interface FBO { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
  interface DoubleFBO { read: FBO; write: FBO; swap: () => void }

  const makeFbo = (w: number, h: number): FBO => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, texType, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  };
  const makeDouble = (w: number, h: number): DoubleFBO => {
    const d = {
      read: makeFbo(w, h),
      write: makeFbo(w, h),
      swap() { const t = d.read; d.read = d.write; d.write = t; },
    };
    return d;
  };

  const SIM = 160;
  const DYE = 512;
  let aspect = 1.6;
  const simW = Math.round(SIM * aspect);
  const simH = SIM;
  const dyeW = Math.round(DYE * aspect);
  const dyeH = DYE;

  const vel = makeDouble(simW, simH);
  const dye = makeDouble(dyeW, dyeH);
  const press = makeDouble(simW, simH);
  const div = makeFbo(simW, simH);
  const curl = makeFbo(simW, simH);

  const bindTex = (unit: number, tex: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    return unit;
  };
  const blit = (target: FBO | null, p: WebGLProgram) => {
    if (target) {
      gl.viewport(0, 0, target.w, target.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    } else {
      gl.viewport(0, 0, cv.width, cv.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    drawQuad(p);
  };

  let palette: FluidPalette = 'altin';
  let colorIdx = 0;
  let audioBoost = 0;

  const nextColor = (): [number, number, number] => {
    const list = PALETTES[palette];
    const c = list[colorIdx++ % list.length];
    return [c[0], c[1], c[2]];
  };

  const splat = (nx: number, ny: number, dx: number, dy: number, burst = false) => {
    const col = nextColor();
    const rad = burst ? 0.0055 : 0.0024;
    gl.useProgram(pSplat.p);
    gl.uniform1i(pSplat.u.uTex, bindTex(0, vel.read.tex));
    gl.uniform1f(pSplat.u.uAspect, aspect);
    gl.uniform2f(pSplat.u.uPoint, nx, 1 - ny);
    gl.uniform3f(pSplat.u.uColor, dx, -dy, 0);
    gl.uniform1f(pSplat.u.uRadius, rad);
    blit(vel.write, pSplat.p);
    vel.swap();

    gl.uniform1i(pSplat.u.uTex, bindTex(0, dye.read.tex));
    const gain = burst ? 1.35 : 0.72;
    gl.uniform3f(pSplat.u.uColor, col[0] * gain, col[1] * gain, col[2] * gain);
    gl.uniform1f(pSplat.u.uRadius, rad * 1.4);
    blit(dye.write, pSplat.p);
    dye.swap();
  };

  const supernova = (nx: number, ny: number) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      splat(nx + Math.cos(a) * 0.02, ny + Math.sin(a) * 0.02, Math.cos(a) * 1400, Math.sin(a) * 1400, true);
    }
  };

  const clear = () => {
    gl.useProgram(pClear.p);
    gl.uniform1f(pClear.u.uVal, 0);
    gl.uniform1i(pClear.u.uTex, bindTex(0, dye.read.tex));
    blit(dye.write, pClear.p);
    dye.swap();
    gl.uniform1i(pClear.u.uTex, bindTex(0, vel.read.tex));
    blit(vel.write, pClear.p);
    vel.swap();
  };

  // Çoklu dokunuş + S Pen takibi
  const pointers = new Map<number, { x: number; y: number }>();
  const onDown = (e: PointerEvent) => {
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect();
    const nx = (e.clientX - r.left) / Math.max(1, r.width);
    const ny = (e.clientY - r.top) / Math.max(1, r.height);
    pointers.set(e.pointerId, { x: nx, y: ny });
    splat(nx, ny, (Math.random() - 0.5) * 320, (Math.random() - 0.5) * 320, true);
  };
  const onMove = (e: PointerEvent) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const r = cv.getBoundingClientRect();
    const nx = (e.clientX - r.left) / Math.max(1, r.width);
    const ny = (e.clientY - r.top) / Math.max(1, r.height);
    const dx = (nx - prev.x) * 4200;
    const dy = (ny - prev.y) * 4200;
    prev.x = nx;
    prev.y = ny;
    if (Math.hypot(dx, dy) > 2) splat(nx, ny, dx, dy, false);
  };
  const onUp = (e: PointerEvent) => { pointers.delete(e.pointerId); };

  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);

  const resize = () => {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.max(2, Math.round(r.width * dpr));
    cv.height = Math.max(2, Math.round(r.height * dpr));
    aspect = cv.width / Math.max(1, cv.height);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // Başlangıçta göz alıcı çift plazma girdabı patlat
  supernova(0.5, 0.5);

  let raf = 0;
  let last = performance.now();
  let autoT = 0;

  const step = (now: number) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.025, (now - last) / 1000);
    last = now;
    autoT += dt;

    // Ses / müzik bas patlamaları + dokunulmuyorken hafif dans eden plazma akışı
    if (audioBoost > 0.36 && Math.random() < 0.45) {
      const a = Math.random() * Math.PI * 2;
      splat(0.5 + Math.cos(a) * 0.14, 0.5 + Math.sin(a) * 0.14, Math.cos(a) * 1100 * audioBoost, Math.sin(a) * 1100 * audioBoost, true);
    } else if (pointers.size === 0 && Math.floor(autoT * 2.2) !== Math.floor((autoT - dt) * 2.2)) {
      const a = autoT * 1.15;
      const nx = 0.5 + Math.cos(a) * 0.24;
      const ny = 0.5 + Math.sin(a * 1.4) * 0.18;
      splat(nx, ny, -Math.sin(a) * 420, Math.cos(a * 1.4) * 420, false);
    }

    const tx = 1 / simW;
    const ty = 1 / simH;

    // 1. Curl
    gl.useProgram(pCurl.p);
    gl.uniform2f(pCurl.u.uTexel, tx, ty);
    gl.uniform1i(pCurl.u.uVel, bindTex(0, vel.read.tex));
    blit(curl, pCurl.p);

    // 2. Vorticity confinement
    gl.useProgram(pVort.p);
    gl.uniform2f(pVort.u.uTexel, tx, ty);
    gl.uniform1i(pVort.u.uVel, bindTex(0, vel.read.tex));
    gl.uniform1i(pVort.u.uCurl, bindTex(1, curl.tex));
    gl.uniform1f(pVort.u.uCurlAmt, 28);
    gl.uniform1f(pVort.u.uDt, dt);
    blit(vel.write, pVort.p);
    vel.swap();

    // 3. Divergence
    gl.useProgram(pDiv.p);
    gl.uniform2f(pDiv.u.uTexel, tx, ty);
    gl.uniform1i(pDiv.u.uVel, bindTex(0, vel.read.tex));
    blit(div, pDiv.p);

    // 4. Pressure clear + 14 Jacobi iterations
    gl.useProgram(pClear.p);
    gl.uniform1i(pClear.u.uTex, bindTex(0, press.read.tex));
    gl.uniform1f(pClear.u.uVal, 0.8);
    blit(press.write, pClear.p);
    press.swap();

    gl.useProgram(pPress.p);
    gl.uniform2f(pPress.u.uTexel, tx, ty);
    gl.uniform1i(pPress.u.uDiv, bindTex(0, div.tex));
    for (let i = 0; i < 14; i++) {
      gl.uniform1i(pPress.u.uPress, bindTex(1, press.read.tex));
      blit(press.write, pPress.p);
      press.swap();
    }

    // 5. Gradient subtraction
    gl.useProgram(pGrad.p);
    gl.uniform2f(pGrad.u.uTexel, tx, ty);
    gl.uniform1i(pGrad.u.uPress, bindTex(0, press.read.tex));
    gl.uniform1i(pGrad.u.uVel, bindTex(1, vel.read.tex));
    blit(vel.write, pGrad.p);
    vel.swap();

    // 6. Advect velocity & dye
    gl.useProgram(pAdvect.p);
    gl.uniform2f(pAdvect.u.uTexel, tx, ty);
    gl.uniform1i(pAdvect.u.uVel, bindTex(0, vel.read.tex));
    gl.uniform1i(pAdvect.u.uSrc, bindTex(1, vel.read.tex));
    gl.uniform1f(pAdvect.u.uDt, dt);
    gl.uniform1f(pAdvect.u.uDiss, 0.35);
    blit(vel.write, pAdvect.p);
    vel.swap();

    gl.uniform2f(pAdvect.u.uTexel, 1 / dyeW, 1 / dyeH);
    gl.uniform1i(pAdvect.u.uVel, bindTex(0, vel.read.tex));
    gl.uniform1i(pAdvect.u.uSrc, bindTex(1, dye.read.tex));
    gl.uniform1f(pAdvect.u.uDiss, 0.85);
    blit(dye.write, pAdvect.p);
    dye.swap();

    // 7. Display
    gl.useProgram(pDisp.p);
    gl.uniform2f(pDisp.u.uTexel, 1 / dyeW, 1 / dyeH);
    gl.uniform1i(pDisp.u.uDye, bindTex(0, dye.read.tex));
    blit(null, pDisp.p);
  };
  raf = requestAnimationFrame(step);

  return {
    splat,
    supernova,
    setPalette: p => { palette = p; },
    setAudioBoost: v => { audioBoost = v; },
    clear,
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      cv.remove();
    },
  };
}
