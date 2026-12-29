// 🎯 Mark VI Kask Vizörü · Canlı AR Nesne Kilitleme & Anlık Teknik Analiz
import { useCallback, useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { voice } from '../lib/speech';
import './visor.css';

export type VisorMode = 'genel' | 'fiyat' | 'kalori' | 'ceviri';

interface VisorResult {
  ad: string;
  kategori: string;
  guven: number;
  ozet: string;
  metrikler: { k: string; v: string }[];
  kutu: [number, number, number, number] | null;
  konusma: string;
}

const MODES: { id: VisorMode; ikon: string; ad: string }[] = [
  { id: 'genel', ikon: '🎯', ad: 'GENEL' },
  { id: 'fiyat', ikon: '💰', ad: 'FİYAT/MODEL' },
  { id: 'kalori', ikon: '🔥', ad: 'KALORİ' },
  { id: 'ceviri', ikon: '🌐', ad: 'ÇEVİRİ' },
];

export default function Mark6Visor({ onClose }: { onClose: () => void }) {
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [mode, setMode] = useState<VisorMode>('genel');
  const [autoScan, setAutoScan] = useState(false);
  const [target, setTarget] = useState({ x: 0.5, y: 0.48 });
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<VisorResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [heading, setHeading] = useState(0);
  const [roll, setRoll] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [muted, setMuted] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const scanningRef = useRef(false);

  // Canlı kamera akışı
  useEffect(() => {
    let dead = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        setErr(null);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play();
        }
      } catch {
        setErr('Kamera erişimi alınamadı. Tarayıcı/tablet kamera iznini kontrol edin.');
      }
    })();
    return () => {
      dead = true;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [facing]);

  // Jiroskop / pusula yapay ufuk çizgisi
  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha === 'number') setHeading(Math.round((360 - e.alpha) % 360));
      if (typeof e.gamma === 'number') setRoll(Math.max(-25, Math.min(25, e.gamma * 0.4)));
      if (typeof e.beta === 'number') setPitch(Math.max(-35, Math.min(35, (e.beta - 70) * 0.5)));
    };
    window.addEventListener('deviceorientation', onOrient, true);
    return () => window.removeEventListener('deviceorientation', onOrient, true);
  }, []);

  const scanAt = useCallback(async (tx: number, ty: number, m: VisorMode) => {
    const v = videoRef.current;
    if (!v || v.readyState < 2 || scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    setErr(null);

    try {
      const w = Math.min(960, v.videoWidth || 960);
      const h = Math.round(w * ((v.videoHeight || 540) / Math.max(1, v.videoWidth || 960)));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d')!;
      if (facing === 'user') {
        g.translate(w, 0);
        g.scale(-1, 1);
      }
      g.drawImage(v, 0, 0, w, h);
      const dataUrl = cv.toDataURL('image/jpeg', 0.82);

      const res = await fetch('/api/visor/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType: 'image/jpeg', targetX: tx, targetY: ty, mode: m }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Tarama başarısız');
      const r = json.sonuc as VisorResult;
      setResult(r);
      if (r.kutu) {
        setTarget({ x: (r.kutu[1] + r.kutu[3]) / 2, y: (r.kutu[0] + r.kutu[2]) / 2 });
      }
      if (!muted && r.konusma) {
        voice.speak(r.konusma).catch(() => {});
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Tarama hatası');
    } finally {
      scanningRef.current = false;
      setScanning(false);
    }
  }, [facing, muted]);

  // Sürekli tarama modu (4.5 sn'de bir)
  useEffect(() => {
    if (!autoScan) return;
    const id = window.setInterval(() => {
      if (!scanningRef.current) scanAt(0.5, 0.48, mode);
    }, 4500);
    return () => clearInterval(id);
  }, [autoScan, mode, scanAt]);

  const onStageTap = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width));
    const ny = Math.max(0.12, Math.min(0.86, (e.clientY - r.top) / r.height));
    setTarget({ x: nx, y: ny });
    scanAt(nx, ny, mode);
  };

  const dirs = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
  const compassDir = dirs[Math.round(heading / 45) % 8];

  return (
    <div className="vz-root" role="dialog" aria-label="Mark VI Kask Vizörü">
      <video ref={videoRef} className={`vz-vid${facing === 'user' ? ' mirror' : ''}`} muted playsInline />

      {/* Kask vizör köşe çerçevesi + yapay ufuk + tarama çizgisi */}
      <div className="vz-hud" onPointerDown={onStageTap}>
        <div className="vz-vignette" />
        <div className="vz-horizon" style={{ transform: `translate(-50%, calc(-50% + ${pitch}px)) rotate(${roll}deg)` }}>
          <i className="vz-hl" />
          <i className="vz-hr" />
        </div>

        {/* Kilitli nesne kutusu */}
        {result?.kutu && (
          <div
            className="vz-lockbox"
            style={{
              top: `${result.kutu[0] * 100}%`,
              left: `${result.kutu[1] * 100}%`,
              width: `${(result.kutu[3] - result.kutu[1]) * 100}%`,
              height: `${(result.kutu[2] - result.kutu[0]) * 100}%`,
            }}
          >
            <span className="vz-locktag">{result.kategori} · %{result.guven}</span>
          </div>
        )}

        {/* Dönen altın Mark VI hedefleme nişangâhı */}
        <div
          className={`vz-reticle${scanning ? ' busy' : ''}`}
          style={{ left: `${target.x * 100}%`, top: `${target.y * 100}%` }}
        >
          <span className="vz-r1" />
          <span className="vz-r2" />
          <span className="vz-dot" />
        </div>
        {scanning && <div className="vz-laser" />}
      </div>

      {/* Üst telemetri şeridi */}
      <header className="vz-top">
        <div className="vz-pill">
          <b>MARK VI VİZÖR</b>
          <span>PUSULA {String(heading).padStart(3, '0')}° {compassDir}</span>
        </div>
        <div className="vz-btns">
          <button className={`vz-btn${autoScan ? ' on' : ''}`} onClick={() => setAutoScan(v => !v)}>
            {autoScan ? '● OTO TARA AÇIK' : '○ OTO TARA'}
          </button>
          <button className="vz-btn" onClick={() => setFacing(f => (f === 'environment' ? 'user' : 'environment'))}>
            🔄 {facing === 'environment' ? 'ARKA' : 'ÖN'}
          </button>
          <button className="vz-btn" onClick={() => setMuted(m => !m)}>
            {muted ? '🔇' : '🔊'}
          </button>
          <button className="vz-btn close" onClick={() => { voice.stop(); onClose(); }}>✕ KAPAT</button>
        </div>
      </header>

      {/* Havada asılı AR teknik analiz kartı */}
      {result && (
        <aside className="vz-card" onPointerDown={e => e.stopPropagation()}>
          <div className="vz-card-h">
            <span className="vz-cat">{result.kategori}</span>
            <span className="vz-conf">GÜVEN %{result.guven}</span>
          </div>
          <h3>{result.ad}</h3>
          <p>{result.ozet}</p>
          <div className="vz-metrics">
            {result.metrikler.map((m, i) => (
              <div key={i} className="vz-m">
                <span>{m.k}</span>
                <b>{m.v}</b>
              </div>
            ))}
          </div>
        </aside>
      )}

      {err && <div className="vz-err">{err}</div>}

      {/* Alt kontrol çubuğu */}
      <footer className="vz-foot" onPointerDown={e => e.stopPropagation()}>
        <div className="vz-modes">
          {MODES.map(m => (
            <button
              key={m.id}
              className={`vz-mbtn${mode === m.id ? ' on' : ''}`}
              onClick={() => setMode(m.id)}
            >
              {m.ikon} {m.ad}
            </button>
          ))}
        </div>
        <button className="vz-scanbtn" disabled={scanning} onClick={() => scanAt(target.x, target.y, mode)}>
          {scanning ? '⏳ ANALİZ EDİLİYOR…' : '🎯 HEDEFİ TARA VE KİLİTLE'}
        </button>
        <div className="vz-tip">Ekranda herhangi bir nesneye dokunarak anında kilitleyin</div>
      </footer>
    </div>
  );
}
