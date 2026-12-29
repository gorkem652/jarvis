// 🛰️ Canlı Gökyüzü Radarı · Gerçek Uçaklar (ADS-B) + ISS + Starlink (360° Radar & AR Gökyüzü Vizörü)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import './radar.css';

interface RadarTarget {
  id: string;
  kind: 'plane' | 'iss' | 'starlink';
  ad: string;
  altBilgi: string;
  lat: number;
  lon: number;
  altKm: number;
  hizKmh: number;
  yon: number;
  azimut: number;
  yukseklik: number;
  mesafeKm: number;
}

interface RadarData {
  updatedAt: string;
  observer: { lat: number; lon: number };
  planes: RadarTarget[];
  iss: RadarTarget | null;
  starlinks: RadarTarget[];
  sources: { planes: string; iss: string; starlink: string };
}

function normAngleDiff(a: number, b: number) {
  let d = ((a - b + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

export default function SkyRadar({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<'scope' | 'ar'>('scope');
  const [coords, setCoords] = useState<{ lat: number; lon: number; label: string }>({
    lat: 41.0082,
    lon: 28.9784,
    label: 'İstanbul (varsayılan)',
  });
  const [data, setData] = useState<RadarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<RadarTarget | null>(null);
  const [heading, setHeading] = useState(0); // AR kamera baktığı azimut 0..360
  const [elev, setElev] = useState(30); // AR kamera baktığı yükseklik -15..85
  const [gyroActive, setGyroActive] = useState(false);

  const scopeRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dragRef = useRef<{ down: boolean; x: number; y: number }>({ down: false, x: 0, y: 0 });

  // GPS konumu al
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      pos => {
        setCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: `${pos.coords.latitude.toFixed(2)}°K, ${pos.coords.longitude.toFixed(2)}°D`,
        });
      },
      () => {},
      { timeout: 6000, maximumAge: 120_000 },
    );
  }, []);

  // Canlı radar verisi (12 saniyede bir güncellenir)
  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/radar?lat=${coords.lat}&lon=${coords.lon}`, { headers: authHeaders(), cache: 'no-store' });
      const j = await r.json();
      if (j?.ok) setData(j as RadarData);
    } catch {
      // ağ hatası
    } finally {
      setLoading(false);
    }
  }, [coords.lat, coords.lon]);

  useEffect(() => {
    setLoading(true);
    refresh();
    const id = window.setInterval(refresh, 12_000);
    return () => clearInterval(id);
  }, [refresh]);

  // AR modunda kamera + jiroskop pusula
  useEffect(() => {
    if (view !== 'ar') return;
    let dead = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = videoRef.current;
        if (v) { v.srcObject = stream; await v.play(); }
      } catch {
        // kamera olmadan yıldızlı AR arka planıyla devam eder
      }
    })();

    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha === 'number') {
        setGyroActive(true);
        const h = (e as unknown as { webkitCompassHeading?: number }).webkitCompassHeading ?? (360 - e.alpha);
        setHeading(((h % 360) + 360) % 360);
      }
      if (typeof e.beta === 'number') {
        setElev(Math.max(-15, Math.min(88, e.beta - 90 + 35)));
      }
    };
    window.addEventListener('deviceorientation', onOrient, true);
    return () => {
      dead = true;
      window.removeEventListener('deviceorientation', onOrient, true);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [view]);

  const allTargets = useMemo<RadarTarget[]>(() => {
    if (!data) return [];
    const list: RadarTarget[] = [...data.planes, ...data.starlinks];
    if (data.iss) list.push(data.iss);
    return list;
  }, [data]);

  // 360° Radar Canvas çizimi
  useEffect(() => {
    if (view !== 'scope') return;
    const cv = scopeRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    let raf = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = cv.getBoundingClientRect();
      const size = Math.max(260, Math.min(rect.width, rect.height));
      if (cv.width !== Math.round(size * dpr) || cv.height !== Math.round(size * dpr)) {
        cv.width = cv.height = Math.round(size * dpr);
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const R = size * 0.44;

      // Arka radar diski
      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      bg.addColorStop(0, 'rgba(12, 24, 34, 0.94)');
      bg.addColorStop(0.75, 'rgba(5, 11, 18, 0.95)');
      bg.addColorStop(1, 'rgba(2, 5, 9, 0.98)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Mesafe halkaları (50 / 120 / 240 km)
      const rings = [0.28, 0.56, 0.84, 1];
      ctx.strokeStyle = 'rgba(240, 190, 106, 0.22)';
      ctx.lineWidth = 1;
      rings.forEach((f, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
        ctx.stroke();
        if (idx < 3) {
          ctx.fillStyle = 'rgba(240, 190, 106, 0.55)';
          ctx.font = '600 10px Rajdhani, sans-serif';
          ctx.fillText(['60 km', '130 km', '240 km'][idx], cx + 4, cy - R * f + 12);
        }
      });

      // Eksenler ve K/D/G/B harfleri
      ctx.strokeStyle = 'rgba(94, 242, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
      ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
      ctx.stroke();

      ctx.fillStyle = '#f0be6a';
      ctx.font = '700 13px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('K', cx, cy - R - 13);
      ctx.fillText('G', cx, cy + R + 13);
      ctx.fillText('D', cx + R + 13, cy);
      ctx.fillText('B', cx - R - 13, cy);

      // Dönen radar tarama ışını
      const sweep = (now * 0.0011) % (Math.PI * 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sweep);
      const grad = ctx.createLinearGradient(0, 0, R, 0);
      grad.addColorStop(0, 'rgba(94, 242, 255, 0.04)');
      grad.addColorStop(1, 'rgba(94, 242, 255, 0.32)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, -0.32, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(94, 242, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(R, 0);
      ctx.stroke();
      ctx.restore();

      // Hedefleri çiz (uçaklar mesafeye göre, uydular yükseklik açısına göre!)
      for (const t of allTargets) {
        const az = (t.azimut - 90) * (Math.PI / 180);
        let frac: number;
        if (t.kind === 'plane') {
          frac = Math.min(0.95, t.mesafeKm / 260);
        } else {
          // Uydu: 90° baş üstü → merkez, 0° ufuk → dış halka
          frac = Math.max(0.06, Math.min(0.96, (90 - Math.max(0, t.yukseklik)) / 90));
        }
        const x = cx + Math.cos(az) * R * frac;
        const y = cy + Math.sin(az) * R * frac;

        const isSel = selected?.id === t.id;
        if (t.kind === 'plane') {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate((t.yon * Math.PI) / 180);
          ctx.fillStyle = isSel ? '#fff' : '#f0be6a';
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(5, 5);
          ctx.lineTo(0, 2);
          ctx.lineTo(-5, 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = 'rgba(255, 240, 204, 0.82)';
          ctx.font = '600 10px Rajdhani, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(t.ad, x + 8, y + 3);
        } else if (t.kind === 'iss') {
          const pulse = 7 + Math.sin(now * 0.008) * 3;
          ctx.strokeStyle = 'rgba(94, 242, 255, 0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#5ef2ff';
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#bdf7ff';
          ctx.font = '700 11px Rajdhani, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('🛰️ ISS', x + 10, y + 4);
        } else {
          ctx.fillStyle = isSel ? '#fff' : '#a5b4fc';
          ctx.beginPath();
          ctx.arc(x, y, isSel ? 4.2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Merkez gözlemci noktası
      ctx.fillStyle = '#5ef2ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [view, allTargets, selected]);

  // AR modunda sürükleyerek gökyüzünde gezinme (sensör yoksa/kapalı ortamda)
  const onArDown = (e: React.PointerEvent) => {
    dragRef.current = { down: true, x: e.clientX, y: e.clientY };
  };
  const onArMove = (e: React.PointerEvent) => {
    if (!dragRef.current.down) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    setHeading(h => (((h - dx * 0.35) % 360) + 360) % 360);
    setElev(v => Math.max(-15, Math.min(88, v + dy * 0.25)));
  };
  const onArUp = () => { dragRef.current.down = false; };

  const planeCount = data?.planes.length ?? 0;
  const slCount = data?.starlinks.length ?? 0;

  return (
    <div className="rd-root" role="dialog" aria-label="Canlı Gökyüzü Radarı">
      {view === 'ar' && (
        <div className="rd-ar" onPointerDown={onArDown} onPointerMove={onArMove} onPointerUp={onArUp}>
          <video ref={videoRef} className="rd-vid" muted playsInline />
          <div className="rd-ar-overlay">
            {/* Görüş alanındaki (FOV 72°×52°) canlı uçaklar, ISS ve Starlink hedefleri */}
            {allTargets.map(t => {
              const dAz = normAngleDiff(t.azimut, heading);
              const dEl = t.yukseklik - elev;
              if (Math.abs(dAz) > 42 || Math.abs(dEl) > 32) return null;
              const left = 50 + (dAz / 38) * 48;
              const top = 50 - (dEl / 28) * 46;
              return (
                <button
                  key={t.id}
                  className={`rd-pin ${t.kind}${selected?.id === t.id ? ' on' : ''}`}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  onClick={e => { e.stopPropagation(); setSelected(t); }}
                >
                  <span className="rd-pin-ico">{t.kind === 'plane' ? '✈️' : t.kind === 'iss' ? '🛰️' : '✦'}</span>
                  <span className="rd-pin-lbl">
                    <b>{t.ad}</b>
                    <small>{t.mesafeKm.toFixed(0)} km · {t.yukseklik.toFixed(0)}°</small>
                  </span>
                </button>
              );
            })}
            <div className="rd-ar-cross" />
            <div className="rd-ar-compass">
              PUSULA <b>{Math.round(heading)}°</b> · YÜKSEKLİK <b>{Math.round(elev)}°</b>
              {!gyroActive && ' · Sürükleyerek gökyüzünü tara'}
            </div>
          </div>
        </div>
      )}

      <header className="rd-top">
        <div className="rd-brand">
          <span className="rd-k">CANLI GÖKYÜZÜ RADARI · {coords.label}</span>
          <div className="rd-counts">
            <span>✈️ {planeCount} Uçak</span>
            <span>🛰️ ISS {data?.iss ? `${Math.round(data.iss.mesafeKm)} km` : '—'}</span>
            <span>✦ {slCount} Starlink</span>
          </div>
        </div>
        <div className="rd-actions">
          <button className={`rd-btn${view === 'scope' ? ' on' : ''}`} onClick={() => setView('scope')}>📡 360° RADAR</button>
          <button className={`rd-btn${view === 'ar' ? ' on' : ''}`} onClick={() => setView('ar')}>📷 AR GÖKYÜZÜ</button>
          <button className="rd-btn" onClick={refresh}>↻ YENİLE</button>
          <button className="rd-btn close" onClick={onClose}>✕ KAPAT</button>
        </div>
      </header>

      {view === 'scope' && (
        <div className="rd-body">
          <div className="rd-scope-wrap">
            <canvas ref={scopeRef} className="rd-scope" />
            {loading && <div className="rd-load">Canlı hava & yörünge verisi çekiliyor…</div>}
          </div>

          <aside className="rd-list">
            <div className="rd-list-h">
              <span>YAKIN HEDEFLER</span>
              <small>{data?.sources.planes ?? '—'}</small>
            </div>
            <div className="rd-items">
              {data?.iss && (
                <button className={`rd-item iss${selected?.id === data.iss.id ? ' on' : ''}`} onClick={() => setSelected(data.iss!)}>
                  <b>🛰️ {data.iss.ad}</b>
                  <span>{data.iss.altBilgi}</span>
                  <em>Az {data.iss.azimut}° · Yük {data.iss.yukseklik}° · {Math.round(data.iss.mesafeKm)} km</em>
                </button>
              )}
              {(data?.planes ?? []).slice(0, 14).map(pl => (
                <button key={pl.id} className={`rd-item plane${selected?.id === pl.id ? ' on' : ''}`} onClick={() => setSelected(pl)}>
                  <b>✈️ {pl.ad}</b>
                  <span>{pl.altBilgi}</span>
                  <em>Az {pl.azimut}° · {pl.mesafeKm.toFixed(1)} km</em>
                </button>
              ))}
              {(data?.starlinks ?? []).slice(0, 10).map(sl => (
                <button key={sl.id} className={`rd-item starlink${selected?.id === sl.id ? ' on' : ''}`} onClick={() => setSelected(sl)}>
                  <b>✦ {sl.ad}</b>
                  <span>{sl.altBilgi}</span>
                  <em>Az {sl.azimut}° · {Math.round(sl.mesafeKm)} km</em>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {selected && (
        <div className="rd-detail">
          <div>
            <b>{selected.kind === 'plane' ? '✈️' : selected.kind === 'iss' ? '🛰️' : '✦'} {selected.ad}</b>
            <p>{selected.altBilgi} · Pusula {selected.azimut}° · Ufuk {selected.yukseklik}° · Mesafe {selected.mesafeKm} km</p>
          </div>
          <button className="rd-btn" onClick={() => setSelected(null)}>Kapat</button>
        </div>
      )}
    </div>
  );
}
