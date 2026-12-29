// 🌌 4. 45.000 Yıldızlı "Tanrı Modu" Galaksi Yerçekimi Kum Havuzu (WebGL GPU Nokta Bulutu)
// - Tek veya iki parmakla (iki kara delik!) galaksiyi bük, yörüngeleri çarpıştır!
// - Kara Delik (yüksek çekim + girdap) · Big Bang Patlaması · Çift Galaksi Çarpışması ön ayarı!

export interface GalaxyController {
  bigBang: () => void;
  collideGalaxies: () => void;
  setBlackHole: (on: boolean) => void;
  setExternalWells: (wells: { x: number; y: number; strength: number }[]) => void;
  dispose: () => void;
}

const VERT = `
  attribute vec2 aPos;
  attribute float aSpd;
  uniform float uAspect;
  uniform float uPointSize;
  varying float vSpd;
  void main() {
    vSpd = aSpd;
    gl_Position = vec4(aPos.x / uAspect, aPos.y, 0.0, 1.0);
    gl_PointSize = uPointSize + min(2.6, aSpd * 1.4);
  }
`;

const FRAG = `
  precision mediump float;
  varying float vSpd;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float glow = exp(-d * 18.0);
    // Hıza göre yıldız sıcaklığı: derin safir → camgöbeği → altın → parlak beyaz
    vec3 cool = vec3(0.24, 0.52, 1.0);
    vec3 mid  = vec3(0.42, 0.92, 1.0);
    vec3 gold = vec3(1.0, 0.78, 0.36);
    vec3 hot  = vec3(1.0, 0.97, 0.9);
    float s = clamp(vSpd * 0.72, 0.0, 1.0);
    vec3 col = mix(cool, mid, smoothstep(0.0, 0.38, s));
    col = mix(col, gold, smoothstep(0.35, 0.72, s));
    col = mix(col, hot, smoothstep(0.7, 1.0, s));
    gl_FragColor = vec4(col * glow * 0.85, glow * 0.65);
  }
`;

export function createGalaxyEngine(host: HTMLElement): GalaxyController {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;background:#010205;';
  host.appendChild(cv);

  const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false });
  if (!gl) return { bigBang() {}, collideGalaxies() {}, setBlackHole() {}, setExternalWells() {}, dispose: () => cv.remove() };

  const compile = (t: number, s: string) => { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  gl.useProgram(p);

  const N = 45000;
  const pos = new Float32Array(N * 2);
  const vel = new Float32Array(N * 2);
  const spd = new Float32Array(N);

  const spawnSpiral = () => {
    for (let i = 0; i < N; i++) {
      const arm = i % 3;
      const r = 0.05 + Math.pow(Math.random(), 0.75) * 0.92;
      const a = (arm * Math.PI * 2) / 3 + r * 4.2 + (Math.random() - 0.5) * 0.65;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      pos[i * 2] = x;
      pos[i * 2 + 1] = y;
      const vMag = Math.sqrt(0.45 / Math.max(0.08, r));
      vel[i * 2] = -Math.sin(a) * vMag;
      vel[i * 2 + 1] = Math.cos(a) * vMag;
    }
  };

  const collideGalaxies = () => {
    const half = N >> 1;
    for (let i = 0; i < N; i++) {
      const second = i >= half;
      const cx = second ? 0.68 : -0.68;
      const cy = second ? 0.22 : -0.22;
      const r = 0.03 + Math.pow(Math.random(), 0.78) * 0.54;
      const arm = i % 2;
      const dir = second ? -1 : 1;
      const a = arm * Math.PI + r * 5.2 * dir + (Math.random() - 0.5) * 0.5;
      pos[i * 2] = cx + Math.cos(a) * r;
      pos[i * 2 + 1] = cy + Math.sin(a) * r;
      const vMag = Math.sqrt(0.28 / Math.max(0.06, r)) * dir;
      vel[i * 2] = -Math.sin(a) * vMag + (second ? -0.34 : 0.34);
      vel[i * 2 + 1] = Math.cos(a) * vMag + (second ? -0.10 : 0.10);
    }
  };

  const bigBang = () => {
    for (let i = 0; i < N; i++) {
      const dx = pos[i * 2];
      const dy = pos[i * 2 + 1];
      const d = Math.hypot(dx, dy) + 0.001;
      const boost = 1.6 + Math.random() * 1.9;
      vel[i * 2] += (dx / d) * boost;
      vel[i * 2 + 1] += (dy / d) * boost;
    }
  };

  spawnSpiral();

  const posBuf = gl.createBuffer()!;
  const spdBuf = gl.createBuffer()!;
  const aPos = gl.getAttribLocation(p, 'aPos');
  const aSpd = gl.getAttribLocation(p, 'aSpd');
  const uAspect = gl.getUniformLocation(p, 'uAspect');
  const uPointSize = gl.getUniformLocation(p, 'uPointSize');

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

  let aspect = 1.6;
  let blackHoleMode = false;
  const touchWells = new Map<number, { x: number; y: number }>();
  let extWells: { x: number; y: number; strength: number }[] = [];

  const toWorld = (clientX: number, clientY: number) => {
    const r = cv.getBoundingClientRect();
    const nx = ((clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    const ny = -(((clientY - r.top) / Math.max(1, r.height)) * 2 - 1);
    return { x: nx * aspect, y: ny };
  };
  const onDown = (e: PointerEvent) => { cv.setPointerCapture(e.pointerId); touchWells.set(e.pointerId, toWorld(e.clientX, e.clientY)); };
  const onMove = (e: PointerEvent) => { if (touchWells.has(e.pointerId)) touchWells.set(e.pointerId, toWorld(e.clientX, e.clientY)); };
  const onUp = (e: PointerEvent) => { touchWells.delete(e.pointerId); };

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
    gl.viewport(0, 0, cv.width, cv.height);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let raf = 0;
  let prev = performance.now();

  const step = (now: number) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.025, (now - prev) / 1000);
    prev = now;

    // Aktif çekim merkezleri (dokunuş > el takibi > yumuşak merkez çekimi)
    const wells: { x: number; y: number; g: number; swirl: number }[] = [];
    for (const w of touchWells.values()) {
      wells.push({ x: w.x, y: w.y, g: blackHoleMode ? 2.4 : 1.15, swirl: blackHoleMode ? 0.65 : 0.28 });
    }
    for (const ew of extWells) {
      wells.push({ x: ew.x * aspect, y: ew.y, g: ew.strength, swirl: 0.35 });
    }
    if (!wells.length) {
      wells.push({ x: 0, y: 0, g: blackHoleMode ? 1.85 : 0.48, swirl: blackHoleMode ? 0.42 : 0.08 });
    }

    const wCount = wells.length;
    const damp = blackHoleMode ? 0.992 : 0.9965;
    const maxX = aspect * 1.18;
    const maxY = 1.18;

    for (let i = 0; i < N; i++) {
      const i2 = i * 2;
      let px = pos[i2];
      let py = pos[i2 + 1];
      let vx = vel[i2];
      let vy = vel[i2 + 1];

      for (let w = 0; w < wCount; w++) {
        const wl = wells[w];
        const dx = wl.x - px;
        const dy = wl.y - py;
        const d2 = dx * dx + dy * dy + 0.022;
        const invD = 1 / Math.sqrt(d2);
        const f = (wl.g / d2) * dt;
        vx += (dx * invD * f) - (dy * invD * f * wl.swirl);
        vy += (dy * invD * f) + (dx * invD * f * wl.swirl);
      }

      vx *= damp;
      vy *= damp;
      px += vx * dt;
      py += vy * dt;

      if (px < -maxX) { px = -maxX; vx *= -0.5; }
      else if (px > maxX) { px = maxX; vx *= -0.5; }
      if (py < -maxY) { py = -maxY; vy *= -0.5; }
      else if (py > maxY) { py = maxY; vy *= -0.5; }

      pos[i2] = px;
      pos[i2 + 1] = py;
      vel[i2] = vx;
      vel[i2 + 1] = vy;
      spd[i] = Math.hypot(vx, vy);
    }

    gl.clearColor(0.006, 0.009, 0.02, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, spdBuf);
    gl.bufferData(gl.ARRAY_BUFFER, spd, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aSpd);
    gl.vertexAttribPointer(aSpd, 1, gl.FLOAT, false, 0, 0);

    gl.uniform1f(uAspect, aspect);
    gl.uniform1f(uPointSize, Math.max(1.8, Math.min(3.2, cv.width / 520)));
    gl.drawArrays(gl.POINTS, 0, N);
  };
  raf = requestAnimationFrame(step);

  return {
    bigBang,
    collideGalaxies,
    setBlackHole: on => { blackHoleMode = on; },
    setExternalWells: w => { extWells = w; },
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
