// ⚡ 5. Gojo "Domain Expansion: Sonsuz Boşluk" (Zamanı Durdur) & Super Saiyan Altın Yıldırım Aurası
// Canlı kamera + gerçek zamanlı negatif şok dalgası + hareket/silüet kenarından yükselen alev ve şimşekler!

export type AnimeMode = 'domain' | 'saiyan';

export interface DomainController {
  setMode: (m: AnimeMode) => void;
  triggerBurst: () => void;
  dispose: () => void;
}

function playDomainDrop(mode: AnimeMode) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = mode === 'domain' ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(mode === 'domain' ? 160 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(mode === 'domain' ? 28 : 540, now + 0.9);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.15);
    setTimeout(() => ctx.close().catch(() => {}), 1300);
  } catch {}
}

export function createDomainEngine(host: HTMLElement): DomainController {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;background:#020308;';
  host.appendChild(cv);
  const g = cv.getContext('2d')!;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute('playsinline', '');
  video.style.cssText = 'position:fixed;left:-9999px;width:2px;height:2px;opacity:0.001;pointer-events:none;';
  document.body.appendChild(video);

  let stream: MediaStream | null = null;
  let hasCam = false;
  let dead = false;

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      await video.play();
      hasCam = true;
    } catch {
      hasCam = false;
    }
  })();

  let mode: AnimeMode = 'domain';
  let burstAge = 0; // 0..∞ saniye
  let active = true;

  // Yıldız ışınları (Domain Expansion) + kıvılcımlar (Super Saiyan)
  const stars = Array.from({ length: 160 }, () => ({
    a: Math.random() * Math.PI * 2,
    r: 0.05 + Math.random() * 0.95,
    spd: 0.4 + Math.random() * 1.4,
    hue: Math.random() > 0.4 ? 265 : 195,
  }));
  const embers = Array.from({ length: 110 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vy: 0.25 + Math.random() * 0.65,
    sz: 2 + Math.random() * 5,
    ph: Math.random() * Math.PI * 2,
  }));

  const triggerBurst = () => {
    burstAge = 0;
    active = true;
    playDomainDrop(mode);
  };
  triggerBurst();

  const onDown = () => triggerBurst();
  cv.addEventListener('pointerdown', onDown);

  const resize = () => {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.max(2, Math.round(r.width * dpr));
    cv.height = Math.max(2, Math.round(r.height * dpr));
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const drawBolt = (x0: number, y0: number, x1: number, y1: number, col: string, lw: number) => {
    g.beginPath();
    g.moveTo(x0, y0);
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const j = (Math.random() - 0.5) * 44;
      g.lineTo(x0 + (x1 - x0) * f + j, y0 + (y1 - y0) * f + (Math.random() - 0.5) * 32);
    }
    g.lineTo(x1, y1);
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.stroke();
  };

  let raf = 0;
  let prev = performance.now();

  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    burstAge += dt;

    const W = cv.width;
    const H = cv.height;
    const cx = W * 0.5;
    const cy = H * 0.48;
    const minD = Math.min(W, H);

    // İlk 0.45 sn ekran titremesi
    const shakeAmt = burstAge < 0.45 ? (1 - burstAge / 0.45) * 14 : mode === 'saiyan' ? 2.5 : 0.8;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;

    g.save();
    g.translate(sx, sy);

    // 1) Canlı kamera görüntüsü (Domain Expansion'da ilk 0.35 sn NEGATİF ZAMAN DONMASI!)
    if (hasCam && video.readyState >= 2 && video.videoWidth > 0) {
      g.save();
      g.translate(W, 0);
      g.scale(-1, 1);
      if (mode === 'domain' && burstAge < 0.38) {
        g.filter = 'invert(1) contrast(1.8) saturate(0.2)';
      } else if (mode === 'domain') {
        g.filter = 'contrast(1.32) brightness(0.68) hue-rotate(210deg) saturate(1.4)';
      } else {
        g.filter = 'contrast(1.22) brightness(1.06) saturate(1.35) sepia(0.22)';
      }
      // object-fit: cover
      const vr = video.videoWidth / video.videoHeight;
      const cr = W / H;
      let dw = W;
      let dh = H;
      if (vr > cr) { dw = H * vr; } else { dh = W / vr; }
      g.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
      g.restore();
    } else {
      g.fillStyle = mode === 'domain' ? '#04020e' : '#120a02';
      g.fillRect(-20, -20, W + 40, H + 40);
    }

    if (mode === 'domain' && active) {
      // 🔮 GOJO · SONSUZ BOŞLUK (Infinite Void)
      // Dış kenarları kozmik karanlığa boğ
      const vig = g.createRadialGradient(cx, cy, minD * 0.14, cx, cy, minD * 0.72);
      vig.addColorStop(0, 'rgba(18, 6, 42, 0.08)');
      vig.addColorStop(0.55, 'rgba(8, 3, 24, 0.62)');
      vig.addColorStop(1, 'rgba(2, 1, 10, 0.94)');
      g.fillStyle = vig;
      g.fillRect(0, 0, W, H);

      g.globalCompositeOperation = 'lighter';

      // Hiper-hız kozmik ışık çizgileri
      for (const st of stars) {
        st.r += st.spd * dt * 0.45;
        if (st.r > 1.15) st.r = 0.08;
        const r0 = st.r * minD * 0.82;
        const r1 = r0 + st.spd * minD * 0.09;
        g.strokeStyle = `hsla(${st.hue}, 95%, 78%, ${Math.min(0.85, st.r)})`;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(cx + Math.cos(st.a) * r0, cy + Math.sin(st.a) * r0);
        g.lineTo(cx + Math.cos(st.a) * r1, cy + Math.sin(st.a) * r1);
        g.stroke();
      }

      // Arkada dev parlayan Sonsuz Boşluk olay ufku halkaları
      const ringR = minD * (0.28 + Math.min(0.11, burstAge * 0.18));
      const halo = g.createRadialGradient(cx, cy, ringR * 0.82, cx, cy, ringR * 1.38);
      halo.addColorStop(0, 'rgba(0,0,0,0)');
      halo.addColorStop(0.45, 'rgba(175, 115, 255, 0.68)');
      halo.addColorStop(0.58, 'rgba(255, 255, 255, 0.95)');
      halo.addColorStop(0.72, 'rgba(94, 242, 255, 0.45)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(cx, cy, ringR * 1.38, 0, Math.PI * 2);
      g.fill();

      // Dönen mistik halka segmentleri
      g.save();
      g.translate(cx, cy);
      g.rotate(now * 0.0007);
      g.strokeStyle = 'rgba(232, 214, 255, 0.85)';
      g.lineWidth = 3;
      g.setLineDash([28, 16, 8, 16]);
      g.beginPath();
      g.arc(0, 0, ringR * 1.08, 0, Math.PI * 2);
      g.stroke();
      g.rotate(-now * 0.0014);
      g.strokeStyle = 'rgba(94, 242, 255, 0.72)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, ringR * 1.24, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      // Genişleyen şok halkası (ilk 1.2 sn)
      if (burstAge < 1.2) {
        const u = burstAge / 1.2;
        g.strokeStyle = `rgba(255, 255, 255, ${(1 - u) * 0.9})`;
        g.lineWidth = (1 - u) * 18;
        g.beginPath();
        g.arc(cx, cy, u * Math.max(W, H) * 0.85, 0, Math.PI * 2);
        g.stroke();
      }

      // İlk 2.4 sn sinematik alan açılış yazısı
      if (burstAge < 2.6) {
        g.globalCompositeOperation = 'source-over';
        const alpha = burstAge < 0.3 ? burstAge / 0.3 : burstAge > 2.0 ? (2.6 - burstAge) / 0.6 : 1;
        g.fillStyle = `rgba(245, 236, 255, ${alpha})`;
        g.font = `800 ${Math.round(minD * 0.052)}px Rajdhani, sans-serif`;
        g.textAlign = 'center';
        g.shadowColor = '#a855f7';
        g.shadowBlur = 24;
        g.fillText('ALAN GENİŞLETME · SONSUZ BOŞLUK', cx, H * 0.16);
      }
    } else if (mode === 'saiyan' && active) {
      // 🔥 SUPER SAIYAN ALTIN YILDIRIM AURASI
      g.globalCompositeOperation = 'lighter';

      // Yükselen dev altın enerji sütunu
      const aura = g.createRadialGradient(cx, H * 0.62, minD * 0.08, cx, H * 0.56, minD * 0.62);
      aura.addColorStop(0, 'rgba(255, 245, 180, 0.42)');
      aura.addColorStop(0.42, 'rgba(255, 195, 45, 0.36)');
      aura.addColorStop(0.75, 'rgba(255, 130, 20, 0.16)');
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = aura;
      g.fillRect(0, 0, W, H);

      // Dikey dalgalanan altın alev dilleri
      for (let i = 0; i < 16; i++) {
        const fx = cx + Math.sin(i * 1.9 + now * 0.004) * minD * 0.36;
        const fh = minD * (0.45 + 0.25 * Math.sin(now * 0.012 + i));
        const fg = g.createLinearGradient(fx, H, fx, H - fh);
        fg.addColorStop(0, 'rgba(255, 232, 110, 0.55)');
        fg.addColorStop(0.55, 'rgba(255, 175, 35, 0.28)');
        fg.addColorStop(1, 'rgba(255, 120, 0, 0)');
        g.fillStyle = fg;
        g.beginPath();
        g.ellipse(fx, H * 0.78, minD * 0.065, fh * 0.55, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Etrafta çakan mavi-altın Super Saiyan yıldırımları
      if (Math.random() < 0.65) {
        const a0 = Math.random() * Math.PI * 2;
        const a1 = a0 + (Math.random() - 0.5) * 1.8;
        const r0 = minD * (0.16 + Math.random() * 0.26);
        const r1 = minD * (0.28 + Math.random() * 0.28);
        const x0 = cx + Math.cos(a0) * r0;
        const y0 = cy + Math.sin(a0) * r0;
        const x1 = cx + Math.cos(a1) * r1;
        const y1 = cy + Math.sin(a1) * r1;
        drawBolt(x0, y0, x1, y1, 'rgba(94, 242, 255, 0.85)', 5.5);
        drawBolt(x0, y0, x1, y1, 'rgba(255, 252, 230, 0.98)', 2.2);
      }

      // Yükselen altın kıvılcımlar
      for (const em of embers) {
        em.y -= em.vy * dt;
        if (em.y < -0.05) { em.y = 1.05; em.x = Math.random(); }
        const ex = em.x * W + Math.sin(now * 0.005 + em.ph) * 18;
        const ey = em.y * H;
        g.fillStyle = 'rgba(255, 224, 115, 0.85)';
        g.beginPath();
        g.arc(ex, ey, em.sz, 0, Math.PI * 2);
        g.fill();
      }
    }

    g.restore();
  };
  raf = requestAnimationFrame(loop);

  return {
    setMode: m => { mode = m; triggerBurst(); },
    triggerBurst,
    dispose: () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      stream?.getTracks().forEach(t => t.stop());
      video.remove();
      cv.remove();
    },
  };
}
