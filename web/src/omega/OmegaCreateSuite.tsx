// 🚀 J.A.R.V.I.S. OMEGA · YARATIM & YAŞAM SÜİTİ
//  #17 🕹️ Tek Cümleyle 3B WebGL Oyun Motoru (Three.js + Dokunmatik Kumanda)
//  #18 🪟 Uzamsal 3B Hologram Masaüstü (Kavisli Yüzen 3B Pencereler)
//  #19 ⚡ Etkileşimli Elektronik Devre & Mantık Kapısı Simülatörü (Ohm Yasası + Akım)
//  #20 📸 AI Fotoğraf Lab (Gerçek Piksel LUT Filtreleri · Işık · Arka Plan Kesme · Poster .PNG)
//  #24 ⏱️ Life OS · Günlük Yaşam Zaman Çizelgesi & Otomatik Günlük
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type OmegaCreateTab = 'game3d' | 'spatial' | 'circuit' | 'photo' | 'lifeos';

interface LifeOsRes {
  gun: string;
  gunlukSkor: number;
  baslik: string;
  ozet: string;
  basarilar: string[];
  yarinOncelik3: string[];
  konusma: string;
  kayitlar: { id: string; saat: string; kategori: string; metin: string; enerji: number }[];
}

type LogicGate = 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOT';
type LutPreset = 'normal' | 'cyberpunk' | 'cinema' | 'starkgold' | 'noir' | 'sunset';

export default function OmegaCreateSuite({
  initialTab = 'game3d',
  onClose,
  onSpeak,
}: {
  initialTab?: OmegaCreateTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<OmegaCreateTab>(initialTab);
  const [err, setErr] = useState('');

  // #17 3B WebGL Oyun Motoru
  const [gamePrompt, setGamePrompt] = useState('Neon uzay tünelinde meteorlardan kaçan ve lazer atan 3B uzay gemisi oyunu');
  const [gameBusy, setGameBusy] = useState(false);
  const [gameData, setGameData] = useState<{ baslik: string; kontroller: string; html: string } | null>(null);
  const [gameFull, setGameFull] = useState(false);

  // #18 Uzamsal 3B Hologram Masaüstü
  const [spatialYaw, setSpatialYaw] = useState(0);
  const [spatialPitch, setSpatialPitch] = useState(4);
  const [spatialNote, setSpatialNote] = useState('• J.A.R.V.I.S. Omega 21 yetenek aktif\n• Samsung Tab S12 Ultra HUD kalibre');
  const [spatialClock, setSpatialClock] = useState(() => new Date().toLocaleTimeString('tr-TR'));
  const [spatialAiQ, setSpatialAiQ] = useState('');
  const [spatialAiA, setSpatialAiA] = useState('3B Hologram terminal hazır efendim.');

  // #19 Elektronik Devre & Mantık Kapısı Simülatörü
  const [voltage, setVoltage] = useState(9); // Volt
  const [resistor, setResistor] = useState(220); // Ohm
  const [swClosed, setSwClosed] = useState(true);
  const [inA, setInA] = useState(true);
  const [inB, setInB] = useState(false);
  const [gate, setGate] = useState<LogicGate>('AND');

  // #20 AI Fotoğraf Lab
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [lut, setLut] = useState<LutPreset>('cyberpunk');
  const [bright, setBright] = useState(105);
  const [contrast, setContrast] = useState(112);
  const [spotlight, setSpotlight] = useState(35);
  const [bgCut, setBgCut] = useState(false);
  const [posterTitle, setPosterTitle] = useState('STARK EDITION');
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // #24 Life OS
  const [life, setLife] = useState<LifeOsRes | null>(null);
  const [lifeBusy, setLifeBusy] = useState(false);
  const [logText, setLogText] = useState('');
  const [logCat, setLogCat] = useState<'basari' | 'ogrenme' | 'hedef' | 'not'>('basari');
  const [logEnerji, setLogEnerji] = useState(8);

  useEffect(() => {
    const iv = window.setInterval(() => setSpatialClock(new Date().toLocaleTimeString('tr-TR')), 1000);
    return () => window.clearInterval(iv);
  }, []);

  useEffect(() => {
    if (tab === 'lifeos' && !life) void loadLifeOs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // #17 Generate 3D Game
  const buildGame = async (custom?: string) => {
    const istek = (custom || gamePrompt).trim();
    if (!istek) return;
    setGameBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/game3d', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ istek }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Oyun üretilemedi');
      setGameData({ baslik: d.baslik, kontroller: d.kontroller, html: d.html });
      onSpeak?.(`${d.baslik} hazır efendim, iyi eğlenceler!`);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setGameBusy(false);
    }
  };

  const downloadGame = () => {
    if (!gameData) return;
    const blob = new Blob([gameData.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${gameData.baslik.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'jarvis-3d-oyun'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  };

  // #18 Spatial Quick AI
  const askSpatial = async () => {
    if (!spatialAiQ.trim()) return;
    setSpatialAiA('⚡ Hesaplanıyor…');
    try {
      const r = await fetch('/api/voice/duplex', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ mesaj: spatialAiQ }),
      });
      const d = await r.json();
      setSpatialAiA(d.yanit || 'Tamamlandı efendim.');
      setSpatialAiQ('');
    } catch {
      setSpatialAiA('Bağlantı hatası.');
    }
  };

  // #19 Circuit Math
  const currentMa = swClosed ? Math.round((voltage / Math.max(1, resistor)) * 1000 * 10) / 10 : 0;
  const powerMw = Math.round(voltage * currentMa);
  const overload = swClosed && currentMa > 60;
  const ledGlow = swClosed && currentMa >= 5 ? Math.min(1, currentMa / 35) : 0;
  const gateOut =
    gate === 'AND' ? (inA && inB)
      : gate === 'OR' ? (inA || inB)
        : gate === 'XOR' ? (inA !== inB)
          : gate === 'NAND' ? !(inA && inB)
            : !inA;

  // #20 AI Photo Lab Canvas Renderer
  useEffect(() => {
    const canvas = photoCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !photoSrc) return;
    const maxW = 860;
    const scale = Math.min(1, maxW / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.filter = `brightness(${bright}%) contrast(${contrast}%)`;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = 'none';

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    // Köşe pikselini referans alarak basit kenar-arka plan silme (opsiyonel)
    const bgR = d[0], bgG = d[1], bgB = d[2];
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (bgCut) {
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        if (dist < 95) {
          d[i + 3] = 22;
          continue;
        }
      }
      if (lut === 'cyberpunk') {
        r = Math.min(255, r * 1.08 + 14);
        g = Math.min(255, g * 0.94 + 8);
        b = Math.min(255, b * 1.24 + 22);
      } else if (lut === 'cinema') {
        r = Math.min(255, r * 1.12);
        g = Math.min(255, g * 1.02);
        b = Math.min(255, b * 0.88 + 12);
      } else if (lut === 'starkgold') {
        r = Math.min(255, r * 1.22 + 12);
        g = Math.min(255, g * 1.06 + 6);
        b = Math.min(255, b * 0.72);
      } else if (lut === 'noir') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const c = lum > 128 ? Math.min(255, lum * 1.12) : lum * 0.85;
        r = g = b = c;
      } else if (lut === 'sunset') {
        r = Math.min(255, r * 1.2 + 18);
        g = Math.min(255, g * 0.96 + 4);
        b = Math.min(255, b * 0.84 + 14);
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);

    // Stüdyo Spotlight Relighting & Vignette
    if (spotlight > 0) {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.12, w * 0.5, h * 0.5, w * 0.72);
      grad.addColorStop(0, `rgba(126,231,255,${(spotlight / 100) * 0.22})`);
      grad.addColorStop(1, `rgba(0,0,0,${(spotlight / 100) * 0.68})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Poster Başlığı
    if (posterTitle.trim()) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, h - 54, w, 54);
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillStyle = '#7ee7ff';
      ctx.textAlign = 'center';
      ctx.fillText(posterTitle.trim().toUpperCase(), w / 2, h - 18);
    }
  }, [photoSrc, lut, bright, contrast, spotlight, bgCut, posterTitle]);

  const onPhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { imgRef.current = img; setPhotoSrc(url); };
    img.src = url;
    e.target.value = '';
  };

  const downloadPhoto = () => {
    const c = photoCanvasRef.current;
    if (!c) return;
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `jarvis-photolab-${lut}.png`;
    a.click();
  };

  // #24 Life OS
  const loadLifeOs = async () => {
    setLifeBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/lifeos', { headers: authHeaders() });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Life OS yüklenemedi');
      setLife(d);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setLifeBusy(false);
    }
  };

  const addLifeLog = async () => {
    if (!logText.trim()) return;
    await fetch('/api/omega/lifeos/log', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ metin: logText, kategori: logCat, enerji: logEnerji }),
    });
    setLogText('');
    await loadLifeOs();
  };

  return (
    <div className="cmd-backdrop" role="dialog" aria-label="J.A.R.V.I.S. Omega Yaratım ve Yaşam Süiti">
      <div className="cmd-shell">
        <header className="cmd-top">
          <div className="cmd-brand"><span className="cmd-dot" /> <b>OMEGA STÜDYO</b></div>
          <nav className="cmd-tabs">
            <button className={tab === 'game3d' ? 'on' : ''} onClick={() => setTab('game3d')}>🕹️ 3B Oyun</button>
            <button className={tab === 'spatial' ? 'on' : ''} onClick={() => setTab('spatial')}>🪟 3B Masaüstü</button>
            <button className={tab === 'circuit' ? 'on' : ''} onClick={() => setTab('circuit')}>⚡ Devre Lab</button>
            <button className={tab === 'photo' ? 'on' : ''} onClick={() => setTab('photo')}>📸 Foto Lab</button>
            <button className={tab === 'lifeos' ? 'on' : ''} onClick={() => setTab('lifeos')}>⏱️ Life OS</button>
          </nav>
          <button className="cmd-close" onClick={onClose} aria-label="Kapat">✕</button>
        </header>

        {err && <div className="cmd-err">⚠️ {err}</div>}

        <div className="cmd-body">
          {/* #17 3B WEBGL OYUN MOTORU */}
          {tab === 'game3d' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 8 }}>
                <b>🕹️ Tek Cümleyle Oynanabilir 3B WebGL Oyun Motoru (Three.js + Tablet Kumandası)</b>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="cmd-input" value={gamePrompt} onChange={e => setGamePrompt(e.target.value)} onKeyDown={e => e.key === 'Enter' && void buildGame()} placeholder="Nasıl bir 3B oyun yapayım?" />
                  <button className="cmd-primary" onClick={() => void buildGame()} disabled={gameBusy}>{gameBusy ? '3B Oyun Kodlanıyor…' : '🚀 Oyunu Üret'}</button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className="cmd-chip" onClick={() => void buildGame('Neon cyberpunk şehirde engellerden zıplayan 3B sonsuz koşucu')}>🏃 3B Cyberpunk Koşucu</button>
                  <button className="cmd-chip" onClick={() => void buildGame('Uzay istasyonunu lazerle koruyan 3B asteroid savunma oyunu')}>🛸 3B Uzay Savunma</button>
                  <button className="cmd-chip" onClick={() => void buildGame('Hologram pistte drift atan 3B neon yarış arabası')}>🏎️ 3B Neon Yarış</button>
                </div>
              </div>

              {gameData && (
                <div className="cmd-card" style={gameFull ? { position: 'fixed', inset: 10, zIndex: 9999, display: 'grid', gridTemplateRows: 'auto 1fr', background: '#040814' } : { display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div><b>{gameData.baslik}</b> <small style={{ opacity: 0.7 }}>· {gameData.kontroller}</small></div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="cmd-chip" onClick={() => setGameFull(v => !v)}>{gameFull ? '🗗 Küçült' : '⛶ Tam Ekran'}</button>
                      <button className="cmd-chip" onClick={downloadGame}>⬇ .HTML İndir</button>
                    </div>
                  </div>
                  <iframe
                    title={gameData.baslik}
                    srcDoc={gameData.html}
                    sandbox="allow-scripts allow-pointer-lock"
                    style={{ width: '100%', height: gameFull ? '100%' : 470, border: '1px solid rgba(56,189,248,0.4)', borderRadius: 10, background: '#030712' }}
                  />
                </div>
              )}
            </div>
          )}

          {/* #18 UZAMSAL 3B HOLOGRAM MASAÜSTÜ */}
          {tab === 'spatial' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                <b>🪟 Apple Vision Pro / Stark 3B Kavisli Hologram Masaüstü</b>
                <label style={{ fontSize: 12 }}>Yatay Açı: <input type="range" min={-28} max={28} value={spatialYaw} onChange={e => setSpatialYaw(Number(e.target.value))} /></label>
                <label style={{ fontSize: 12 }}>Dikey Eğim: <input type="range" min={-14} max={14} value={spatialPitch} onChange={e => setSpatialPitch(Number(e.target.value))} /></label>
                <button className="cmd-chip" onClick={() => { setSpatialYaw(0); setSpatialPitch(4); }}>Ortala</button>
              </div>

              <div style={{ perspective: '1200px', padding: '26px 8px', overflow: 'hidden' }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 16,
                  transformStyle: 'preserve-3d',
                  transform: `rotateY(${spatialYaw}deg) rotateX(${spatialPitch}deg)`,
                  transition: 'transform 180ms ease-out',
                }}>
                  {/* Sol Kavisli Pencere: Saat & Sistem */}
                  <div className="cmd-card" style={{ transform: 'rotateY(16deg) translateZ(18px)', borderColor: '#38bdf8', background: 'rgba(14,165,233,0.12)', backdropFilter: 'blur(12px)' }}>
                    <small style={{ color: '#38bdf8' }}>HOLO-PENCERE 01 · TELEMETRİ</small>
                    <div style={{ fontSize: 36, fontWeight: 800, margin: '10px 0', color: '#e0f2fe' }}>{spatialClock}</div>
                    <div style={{ fontSize: 13, opacity: 0.85 }}>Çekirdek: J.A.R.V.I.S. Omega</div>
                    <div style={{ fontSize: 13, opacity: 0.85 }}>Durum: Çevrimiçi · 60 FPS</div>
                  </div>

                  {/* Orta Ana Pencere: Canlı AI Terminal */}
                  <div className="cmd-card" style={{ transform: 'translateZ(42px)', borderColor: '#a78bfa', background: 'rgba(139,92,246,0.14)', backdropFilter: 'blur(12px)' }}>
                    <small style={{ color: '#c4b5fd' }}>HOLO-PENCERE 02 · AI KOMUT</small>
                    <p style={{ minHeight: 68, fontSize: 14, color: '#fff' }}>{spatialAiA}</p>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input className="cmd-input" value={spatialAiQ} onChange={e => setSpatialAiQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && void askSpatial()} placeholder="Hızlı sor…" />
                      <button className="cmd-primary" onClick={() => void askSpatial()}>→</button>
                    </div>
                  </div>

                  {/* Sağ Kavisli Pencere: 3B Not Tahtası */}
                  <div className="cmd-card" style={{ transform: 'rotateY(-16deg) translateZ(18px)', borderColor: '#4ade80', background: 'rgba(34,197,94,0.12)', backdropFilter: 'blur(12px)' }}>
                    <small style={{ color: '#86efac' }}>HOLO-PENCERE 03 · GÖREV NOTU</small>
                    <textarea className="cmd-input" rows={5} style={{ marginTop: 8, width: '100%' }} value={spatialNote} onChange={e => setSpatialNote(e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* #19 ELEKTRONİK DEVRE & MANTIK KAPISI SİMÜLATÖRÜ */}
          {tab === 'circuit' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <b>⚡ Canlı Ohm Yasası Devresi (V = I × R)</b>
                  <button className="cmd-primary" onClick={() => setSwClosed(s => !s)}>{swClosed ? '🟢 Anahtar KAPALI (Akım Var)' : '⚫ Anahtar AÇIK (Kesik)'}</button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                  <label style={{ fontSize: 13 }}>🔋 Pil Gerilimi: <b>{voltage} V</b><input style={{ width: '100%' }} type="range" min={1.5} max={24} step={0.5} value={voltage} onChange={e => setVoltage(Number(e.target.value))} /></label>
                  <label style={{ fontSize: 13 }}>〰️ Direnç (R): <b>{resistor} Ω</b><input style={{ width: '100%' }} type="range" min={10} max={2000} step={10} value={resistor} onChange={e => setResistor(Number(e.target.value))} /></label>
                </div>

                <svg viewBox="0 0 640 210" style={{ width: '100%', maxHeight: 220, background: 'rgba(2,6,23,0.75)', borderRadius: 12, border: '1px solid rgba(56,189,248,0.3)' }}>
                  {/* Devre telleri */}
                  <rect x="70" y="42" width="500" height="126" rx="14" fill="none" stroke={overload ? '#ef4444' : swClosed ? '#38bdf8' : '#475569'} strokeWidth="4" strokeDasharray={swClosed ? '10 6' : 'none'} />
                  {/* Pil */}
                  <rect x="44" y="82" width="52" height="46" rx="8" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
                  <text x="70" y="109" textAnchor="middle" fill="#fbbf24" fontSize="13" fontWeight="700">{voltage}V</text>
                  {/* Anahtar */}
                  <rect x="260" y="24" width="110" height="34" rx="8" fill="#0f172a" stroke={swClosed ? '#4ade80' : '#f87171'} strokeWidth="2" />
                  <text x="315" y="46" textAnchor="middle" fill={swClosed ? '#4ade80' : '#f87171'} fontSize="12" fontWeight="700">{swClosed ? 'ANAHTAR ON' : 'ANAHTAR OFF'}</text>
                  {/* Direnç */}
                  <rect x="260" y="150" width="120" height="34" rx="8" fill="#0f172a" stroke="#a78bfa" strokeWidth="2" />
                  <text x="320" y="172" textAnchor="middle" fill="#c4b5fd" fontSize="12" fontWeight="700">R = {resistor} Ω</text>
                  {/* LED / Ampul */}
                  <circle cx="570" cy="105" r="28" fill={overload ? '#ef4444' : `rgba(56,189,248,${0.15 + ledGlow * 0.85})`} stroke="#7ee7ff" strokeWidth="3" />
                  <text x="570" y="110" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800">{overload ? '🔥 YANDI' : swClosed ? '💡 LED' : 'KAPALI'}</text>
                </svg>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
                  <span className="cmd-chip">Akım (I): <b>{currentMa} mA</b></span>
                  <span className="cmd-chip">Güç (P): <b>{powerMw} mW</b></span>
                  {overload && <span className="cmd-chip" style={{ borderColor: '#ef4444', color: '#fca5a5' }}>⚠️ Aşırı akım! Direnci artır veya voltajı düşür.</span>}
                </div>
              </div>

              {/* Mantık Kapısı Laboratuvarı */}
              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <b>🧠 Dijital Mantık Kapısı (Logic Gate) Simülatörü</b>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button className={`cmd-chip ${inA ? 'on' : ''}`} onClick={() => setInA(v => !v)}>Giriş A = {inA ? '1 (HIGH)' : '0 (LOW)'}</button>
                  {gate !== 'NOT' && <button className={`cmd-chip ${inB ? 'on' : ''}`} onClick={() => setInB(v => !v)}>Giriş B = {inB ? '1 (HIGH)' : '0 (LOW)'}</button>}
                  <select className="cmd-input" style={{ width: 'auto' }} value={gate} onChange={e => setGate(e.target.value as LogicGate)}>
                    {(['AND', 'OR', 'XOR', 'NAND', 'NOT'] as LogicGate[]).map(g => <option key={g} value={g}>{g} Kapısı</option>)}
                  </select>
                  <span style={{ padding: '8px 16px', borderRadius: 99, fontWeight: 800, background: gateOut ? 'rgba(74,222,128,0.28)' : 'rgba(248,113,113,0.2)', border: `1px solid ${gateOut ? '#4ade80' : '#f87171'}` }}>
                    ÇIKIŞ = {gateOut ? '1 (AKTİF 💡)' : '0 (PASİF)'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* #20 AI FOTOĞRAF LAB */}
          {tab === 'photo' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <label className="cmd-primary" style={{ cursor: 'pointer' }}>
                  📷 Fotoğraf Yükle / Çek
                  <input type="file" accept="image/*" onChange={onPhotoPick} style={{ display: 'none' }} />
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {([['normal', 'Doğal'], ['cyberpunk', '⚡ Cyberpunk'], ['cinema', '🎬 Sinema'], ['starkgold', '🦾 Stark Gold'], ['noir', '🖤 Noir'], ['sunset', '🌅 Gün Batımı']] as [LutPreset, string][]).map(([k, lbl]) => (
                    <button key={k} className={`cmd-chip ${lut === k ? 'on' : ''}`} onClick={() => setLut(k)}>{lbl}</button>
                  ))}
                </div>
                {photoSrc && <button className="cmd-primary" onClick={downloadPhoto}>⬇ .PNG İndir</button>}
              </div>

              <div className="cmd-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'center' }}>
                <label style={{ fontSize: 12 }}>Parlaklık: {bright}%<input style={{ width: '100%' }} type="range" min={50} max={160} value={bright} onChange={e => setBright(Number(e.target.value))} /></label>
                <label style={{ fontSize: 12 }}>Kontrast: {contrast}%<input style={{ width: '100%' }} type="range" min={60} max={180} value={contrast} onChange={e => setContrast(Number(e.target.value))} /></label>
                <label style={{ fontSize: 12 }}>Stüdyo Işık: {spotlight}%<input style={{ width: '100%' }} type="range" min={0} max={100} value={spotlight} onChange={e => setSpotlight(Number(e.target.value))} /></label>
                <input className="cmd-input" value={posterTitle} onChange={e => setPosterTitle(e.target.value)} placeholder="Poster yazısı (boş=yok)" />
                <button className={`cmd-chip ${bgCut ? 'on' : ''}`} onClick={() => setBgCut(v => !v)}>✂️ Arka Planı Kes</button>
              </div>

              <div className="cmd-card" style={{ textAlign: 'center', minHeight: 240, display: 'grid', placeItems: 'center' }}>
                {photoSrc ? (
                  <canvas ref={photoCanvasRef} style={{ maxWidth: '100%', maxHeight: 420, borderRadius: 10, border: '1px solid rgba(56,189,248,0.35)' }} />
                ) : (
                  <div style={{ opacity: 0.7 }}>Bir fotoğraf seçin; gerçek zamanlı LUT renk derecelendirme, stüdyo ışığı ve poster çıktısı anında uygulanır.</div>
                )}
              </div>
            </div>
          )}

          {/* #24 LIFE OS · GÜNLÜK YAŞAM ZAMAN ÇİZELGESİ & OTOMATİK GÜNLÜK */}
          {tab === 'lifeos' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select className="cmd-input" style={{ width: 'auto' }} value={logCat} onChange={e => setLogCat(e.target.value as any)}>
                  <option value="basari">🏆 Başarı</option>
                  <option value="ogrenme">📚 Öğrenme</option>
                  <option value="hedef">🎯 Hedef</option>
                  <option value="not">📝 Not</option>
                </select>
                <input className="cmd-input" style={{ flex: 1, minWidth: 200 }} value={logText} onChange={e => setLogText(e.target.value)} onKeyDown={e => e.key === 'Enter' && void addLifeLog()} placeholder="Bugün ne başardın veya ne öğrendin?" />
                <label style={{ fontSize: 12 }}>Enerji {logEnerji}/10 <input type="range" min={1} max={10} value={logEnerji} onChange={e => setLogEnerji(Number(e.target.value))} /></label>
                <button className="cmd-primary" onClick={() => void addLifeLog()}>+ Ekle</button>
                <button className="cmd-chip" onClick={() => void loadLifeOs()} disabled={lifeBusy}>{lifeBusy ? 'Güncelleniyor…' : '🔄 Günlüğü Yenile'}</button>
              </div>

              {life && (
                <>
                  <div className="cmd-card" style={{ borderColor: '#38bdf8', background: 'linear-gradient(135deg, rgba(14,165,233,0.16), rgba(139,92,246,0.12))' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <small style={{ color: '#7ee7ff' }}>⏱️ BUGÜN NELER BAŞARDIN? · {life.gun}</small>
                        <h3 style={{ margin: '4px 0 0' }}>{life.baslik}</h3>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ fontSize: 30, fontWeight: 800, color: '#4ade80' }}>{life.gunlukSkor}/100</div>
                        <button className="cmd-chip" onClick={() => onSpeak?.(life.konusma)}>🔊 Dinle</button>
                      </div>
                    </div>
                    <p style={{ marginTop: 10, lineHeight: 1.5 }}>{life.ozet}</p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, marginTop: 10 }}>
                      <div style={{ padding: 10, borderRadius: 10, background: 'rgba(0,0,0,0.28)' }}>
                        <b style={{ color: '#4ade80' }}>🏆 Öne Çıkan Başarılar</b>
                        <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                          {life.basarilar.map((b, i) => <li key={i}>{b}</li>)}
                        </ul>
                      </div>
                      <div style={{ padding: 10, borderRadius: 10, background: 'rgba(0,0,0,0.28)' }}>
                        <b style={{ color: '#fbbf24' }}>🎯 Yarının En Akıllı 3 Önceliği</b>
                        <ol style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                          {life.yarinOncelik3.map((y, i) => <li key={i}>{y}</li>)}
                        </ol>
                      </div>
                    </div>
                  </div>

                  {life.kayitlar?.length > 0 && (
                    <div className="cmd-card">
                      <b>Bugünkü Zaman Çizelgesi</b>
                      <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                        {life.kayitlar.map(k => (
                          <div key={k.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', fontSize: 13 }}>
                            <span><b style={{ color: '#38bdf8' }}>{k.saat}</b> [{k.kategori}] {k.metin}</span>
                            <small style={{ opacity: 0.7 }}>⚡ {k.enerji}/10</small>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
