// Konsept 4 (Eclipse Horizon) · %100 Gerçek Zamanlı 3B Kara Delik + Titanyum Bezel (PNG/görsel YOK)
// Fiziksel Schwarzschild jeodezik ışın izleme, jilet foton halkası, ipeksi şampanya-altın kemerler,
// fırçalanmış koyu titanyum 3B bezel, dış kılavuz teli, teknik nişangah ve canlı ses/durum tepkisi.
import { useEffect, useRef } from 'react';
import type { CoreState } from '../lib/types';
import { createEclipseScene } from './eclipseScene';

export function EclipseCore3D({ state, level }: { state: CoreState; level: () => number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    return createEclipseScene(host, {
      getState: () => stateRef.current,
      getLevel: () => levelRef.current(),
    });
  }, []);

  return <div ref={hostRef} className="m2-core m2-core-3d m2-core-eclipse" aria-hidden="true" />;
}

/** Konsept 4'teki alt durum kapsülü: "JARVIS HAZIR — KOMUT BEKLENİYOR" + canlı altın harmonik ses dalgası */
export function EclipseWavePill({
  state,
  label,
  sub,
  level,
}: {
  state: CoreState;
  label: string;
  sub: string;
  level: () => number;
}) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const stRef = useRef(state);
  stRef.current = state;
  const lvRef = useRef(level);
  lvRef.current = level;

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let phase = 0;
    let smooth = 0.14;
    let prev = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const st = stRef.current;
      const raw = st === 'speaking'
        ? Math.max(0.24, lvRef.current() * 1.15)
        : st === 'listening'
          ? 0.42 + 0.18 * Math.sin(now / 140)
          : st === 'thinking'
            ? 0.36 + 0.14 * Math.sin(now / 100)
            : 0.22 + 0.05 * Math.sin(now / 900);
      smooth += (raw - smooth) * 0.18;
      phase += dt * (st === 'thinking' ? 5.2 : st === 'speaking' ? 4.4 : 2.1);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = cv.clientWidth || 168;
      const h = cv.clientHeight || 28;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const mid = h * 0.5;
      const strands = [
        { amp: 0.95, freq: 3.1, spd: 1.0, col: 'rgba(255, 241, 200, 0.92)', lw: 1.45 },
        { amp: 0.72, freq: 4.3, spd: -1.25, col: 'rgba(240, 190, 106, 0.68)', lw: 1.15 },
        { amp: 0.52, freq: 2.2, spd: 0.72, col: 'rgba(218, 150, 62, 0.46)', lw: 1.0 },
      ];

      ctx.shadowColor = 'rgba(240, 190, 106, 0.65)';
      ctx.shadowBlur = 7;

      for (const s of strands) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const u = x / w;
          const env = Math.pow(Math.sin(u * Math.PI), 1.65);
          const y = mid + Math.sin(u * Math.PI * 2 * s.freq + phase * s.spd) * env * (h * 0.44) * smooth * s.amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = s.col;
        ctx.lineWidth = s.lw;
        ctx.stroke();
      }
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="m2-eclipse-pill" aria-live="polite">
      <div className="m2-eclipse-pill-txt">
        <b>JARVIS {label}</b>
        <span className="m2-eclipse-pill-sep">—</span>
        <span>{sub}</span>
      </div>
      <canvas ref={cvRef} className="m2-eclipse-wave" />
    </div>
  );
}
