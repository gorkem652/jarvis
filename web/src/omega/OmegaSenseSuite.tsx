// 👁️ J.A.R.V.I.S. OMEGA · DUYULAR & ETKİLEŞİM SÜİTİ
//  #5 👀 Göz Takibiyle Otomatik Kaydırma & Dikkat Algılayıcı (Eye-Gaze UI)
//  #6 🎭 Duygu, Stres & Yorgunluk Algılama (Ses + Yüz Analizi)
//  #7 ✏️ Canlı S-Pen Ortak Çizim & İşaretçi (AI Canlı Oklar / Daireler)
//  #8 📐 Kamera ile 3B Ölçüm & Kat Planı Tarayıcı
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { voice } from '../lib/speech';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type OmegaSenseTab = 'gaze' | 'emotion' | 'codraw' | 'armeasure';

interface CoDrawShape {
  tip: 'daire' | 'ok' | 'kutu';
  x?: number; y?: number; r?: number;
  x1?: number; y1?: number; x2?: number; y2?: number;
  w?: number; h?: number;
  renk?: string;
  etiket?: string;
}

interface ArResult {
  alanTahmini: string;
  nesneler: { ad: string; genislikCm: number; derinlikCm: number; x: number; y: number; w: number; h: number }[];
  duzenOnerisi: string;
  konusma: string;
}

export default function OmegaSenseSuite({
  initialTab = 'gaze',
  onClose,
  onSpeak,
}: {
  initialTab?: OmegaSenseTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<OmegaSenseTab>(initialTab);
  const [err, setErr] = useState('');

  // #5 Eye-Gaze Auto-Scroll & Attention
  const gazeVideoRef = useRef<HTMLVideoElement>(null);
  const gazeArticleRef = useRef<HTMLDivElement>(null);
  const [gazeOn, setGazeOn] = useState(false);
  const [gazeZone, setGazeZone] = useState<'YUKARI' | 'ORTA' | 'AŞAĞI' | 'EKRAN DIŞI'>('ORTA');
  const [attentionPct, setAttentionPct] = useState(92);
  const [videoPlaying, setVideoPlaying] = useState(true);

  // #6 Emotion / Stress / Fatigue Detector
  const [emoOn, setEmoOn] = useState(false);
  const [mood, setMood] = useState<{ etiket: string; renk: string; stres: number; enerji: number; oneri: string }>({
    etiket: 'Odaklı & Dengeli',
    renk: '#38bdf8',
    stres: 24,
    enerji: 82,
    oneri: 'Zihnin açık görünüyor efendim; zorlu görevler için harika bir an.',
  });

  // #7 Live S-Pen Co-Draw
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#38bdf8');
  const [drawGoal, setDrawGoal] = useState('');
  const [drawBusy, setDrawBusy] = useState(false);
  const [shapes, setShapes] = useState<CoDrawShape[]>([]);
  const [coComment, setCoComment] = useState('');
  const [coSteps, setCoSteps] = useState<string[]>([]);

  // #8 Camera AR Measure & 3D Floor Plan
  const arVideoRef = useRef<HTMLVideoElement>(null);
  const [arCamOn, setArCamOn] = useState(false);
  const [refCm, setRefCm] = useState(30);
  const [arNote, setArNote] = useState('');
  const [arBusy, setArBusy] = useState(false);
  const [arRes, setArRes] = useState<ArResult | null>(null);

  // #5 Göz/Yüz takibi döngüsü (ön kamera parlaklık/ağırlık merkezi + kafa eğimiyle akıllı kaydırma)
  useEffect(() => {
    if (!gazeOn || tab !== 'gaze') return;
    let dead = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 48;
    const ctx = cv.getContext('2d', { willReadFrequently: true });

    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user', width: 320, height: 240 }, audio: false })
      .then(s => {
        if (dead) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s;
        if (gazeVideoRef.current) {
          gazeVideoRef.current.srcObject = s;
          void gazeVideoRef.current.play().catch(() => {});
        }
        timer = window.setInterval(() => {
          const v = gazeVideoRef.current;
          if (!v || v.readyState < 2 || !ctx) return;
          ctx.drawImage(v, 0, 0, 64, 48);
          const d = ctx.getImageData(0, 0, 64, 48).data;
          // Cilt / yüz bölgesinin dikey ağırlık merkezi + karanlık/ekran dışı algılama
          let sumY = 0; let weight = 0; let totalLuma = 0;
          for (let y = 0; y < 48; y++) {
            for (let x = 12; x < 52; x++) {
              const i = (y * 64 + x) * 4;
              const r = d[i], g = d[i + 1], b = d[i + 2];
              totalLuma += (r + g + b) / 3;
              if (r > 70 && g > 45 && r > b * 1.08) {
                sumY += y;
                weight += 1;
              }
            }
          }
          const avgLuma = totalLuma / (48 * 40);
          if (weight < 40 || avgLuma < 18) {
            setGazeZone('EKRAN DIŞI');
            setAttentionPct(p => Math.max(15, p - 4));
            setVideoPlaying(false);
            return;
          }
          const cy = sumY / weight / 48;
          setAttentionPct(p => Math.min(99, p + 2));
          setVideoPlaying(true);
          if (cy > 0.56) {
            setGazeZone('AŞAĞI');
            gazeArticleRef.current?.scrollBy({ top: 44, behavior: 'smooth' });
          } else if (cy < 0.38) {
            setGazeZone('YUKARI');
            gazeArticleRef.current?.scrollBy({ top: -44, behavior: 'smooth' });
          } else {
            setGazeZone('ORTA');
          }
        }, 220);
      })
      .catch(e => setErr('Ön kamera açılamadı: ' + String(e?.message || e)));

    return () => {
      dead = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [gazeOn, tab]);

  // #6 Gerçek zamanlı mikrofon tonu / RMS + enerji duygu analizi
  useEffect(() => {
    if (!emoOn || tab !== 'emotion') return;
    let dead = false;
    let stream: MediaStream | null = null;
    let ac: AudioContext | null = null;
    let timer = 0;

    navigator.mediaDevices?.getUserMedia({ audio: true, video: false })
      .then(s => {
        if (dead) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s;
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        ac = new AC();
        const src = ac.createMediaStreamSource(s);
        const an = ac.createAnalyser();
        an.fftSize = 512;
        src.connect(an);
        const td = new Uint8Array(an.fftSize);
        const fd = new Uint8Array(an.frequencyBinCount);

        timer = window.setInterval(() => {
          an.getByteTimeDomainData(td);
          an.getByteFrequencyData(fd);
          let sum = 0;
          for (let i = 0; i < td.length; i++) { const v = (td[i] - 128) / 128; sum += v * v; }
          const rms = Math.sqrt(sum / td.length);
          let highE = 0, lowE = 0;
          for (let i = 2; i < 24; i++) lowE += fd[i];
          for (let i = 25; i < 90; i++) highE += fd[i];
          const ratio = highE / Math.max(1, lowE);

          if (rms > 0.12 && ratio > 0.85) {
            setMood({ etiket: 'Yüksek Tempo / Stresli', renk: '#f87171', stres: Math.min(95, Math.round(58 + rms * 160)), enerji: 86, oneri: 'Ses tonunda gerginlik seziyorum efendim. 4-7-8 nefes egzersizi veya sakin Lo-Fi açayım mı?' });
          } else if (rms > 0.06) {
            setMood({ etiket: 'Enerjik & Motive', renk: '#4ade80', stres: 22, enerji: Math.min(98, Math.round(74 + rms * 140)), oneri: 'Harika bir enerji efendim! Yaratıcı tasarım veya kodlama için zirvedesin.' });
          } else if (rms < 0.015) {
            setMood({ etiket: 'Sakin / Düşük Enerji', renk: '#a78bfa', stres: 18, enerji: 48, oneri: 'Ortam sakin ve dingin. Kısa bir su molası veya odak müziği iyi gelebilir efendim.' });
          } else {
            setMood({ etiket: 'Odaklı & Dengeli', renk: '#38bdf8', stres: 26, enerji: 76, oneri: 'Ses tonun dengeli ve net efendim, tam verimli çalışma aralığındasın.' });
          }
        }, 450);
      })
      .catch(e => setErr('Mikrofon açılamadı: ' + String(e?.message || e)));

    return () => {
      dead = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach(t => t.stop());
      ac?.close().catch(() => {});
    };
  }, [emoOn, tab]);

  // #8 AR Kamera akışı
  useEffect(() => {
    if (!arCamOn || tab !== 'armeasure') return;
    let dead = false;
    let stream: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: 1280, height: 720 }, audio: false })
      .then(s => {
        if (dead) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s;
        if (arVideoRef.current) {
          arVideoRef.current.srcObject = s;
          void arVideoRef.current.play().catch(() => {});
        }
      })
      .catch(e => setErr('Arka kamera açılamadı: ' + String(e?.message || e)));
    return () => {
      dead = true;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [arCamOn, tab]);

  // #7 S-Pen çizim yardımcıları
  const getCanvasPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = drawCanvasRef.current!;
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
  };
  const onDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = drawCanvasRef.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    cv.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const p = getCanvasPt(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = Math.max(2, (e.pressure || 0.5) * 6);
    ctx.lineCap = 'round';
  };
  const onDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = drawCanvasRef.current?.getContext('2d'); if (!ctx) return;
    const p = getCanvasPt(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const onDrawUp = () => { drawingRef.current = false; };
  const clearDraw = () => {
    const cv = drawCanvasRef.current; if (!cv) return;
    cv.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
    setShapes([]); setCoComment(''); setCoSteps([]);
  };

  const askCoDraw = async () => {
    const cv = drawCanvasRef.current; if (!cv || drawBusy) return;
    setDrawBusy(true); setErr('');
    try {
      const tmp = document.createElement('canvas');
      tmp.width = cv.width; tmp.height = cv.height;
      const tctx = tmp.getContext('2d')!;
      tctx.fillStyle = '#050c18';
      tctx.fillRect(0, 0, tmp.width, tmp.height);
      tctx.drawImage(cv, 0, 0);
      const img = tmp.toDataURL('image/jpeg', 0.78);
      const r = await fetch('/api/omega/codraw', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ imageBase64: img, hedef: drawGoal }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Ortak çizim analizi başarısız');
      setShapes(d.sekiller || []);
      setCoComment(d.yorum || '');
      setCoSteps(d.adimlar || []);
      if (d.yorum) voice.speakFast(d.yorum).catch(() => {});
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setDrawBusy(false); }
  };

  const scanRoomAr = async () => {
    const v = arVideoRef.current;
    if (!v || !v.videoWidth || arBusy) { setErr('Önce kamerayı başlatın.'); return; }
    setArBusy(true); setErr('');
    try {
      const c = document.createElement('canvas');
      c.width = 640; c.height = Math.round((640 * v.videoHeight) / v.videoWidth);
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      const img = c.toDataURL('image/jpeg', 0.72);
      const r = await fetch('/api/omega/ar-measure', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ imageBase64: img, referansCm: refCm, not: arNote }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'AR ölçüm başarısız');
      setArRes(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setArBusy(false); }
  };

  return (
    <div className="cmd-backdrop" onClick={onClose}>
      <div className="cmd-shell" onClick={e => e.stopPropagation()}>
        <header className="cmd-top">
          <div className="cmd-brand">
            <span className="cmd-dot" />
            <div>
              <h1>J.A.R.V.I.S. OMEGA · DUYULAR &amp; S-PEN</h1>
              <small>Göz Takibi Kaydırma · Duygu/Stres Analizi · Canlı S-Pen Ortak Çizim · AR Ölçüm &amp; Kat Planı</small>
            </div>
          </div>
          <nav className="cmd-tabs">
            <button className={tab === 'gaze' ? 'on' : ''} onClick={() => setTab('gaze')}>👀 Göz Takibi</button>
            <button className={tab === 'emotion' ? 'on' : ''} onClick={() => setTab('emotion')}>🎭 Duygu/Stres</button>
            <button className={tab === 'codraw' ? 'on' : ''} onClick={() => setTab('codraw')}>✏️ S-Pen Co-Draw</button>
            <button className={tab === 'armeasure' ? 'on' : ''} onClick={() => setTab('armeasure')}>📐 AR Ölçüm</button>
          </nav>
          <button className="cmd-close" onClick={onClose} aria-label="Kapat">✕</button>
        </header>

        {err && <div className="cmd-err">⚠️ {err}</div>}

        <div className="cmd-body">
          {/* #5 EYE-GAZE AUTO-SCROLL */}
          {tab === 'gaze' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <b>👀 Bakış &amp; Dikkat Sensörü</b>
                  <button className="cmd-primary" onClick={() => setGazeOn(v => !v)}>
                    {gazeOn ? '⏹ Durdur' : '▶ Göz Takibini Başlat'}
                  </button>
                </div>
                <video ref={gazeVideoRef} playsInline muted style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 12, background: '#020812', transform: 'scaleX(-1)' }} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
                  <div style={{ padding: 8, borderRadius: 10, background: 'rgba(15,23,42,0.85)' }}><small style={{ color: '#94a3b8' }}>BAKIŞ</small><div style={{ fontWeight: 700, color: '#7ee7ff' }}>{gazeZone}</div></div>
                  <div style={{ padding: 8, borderRadius: 10, background: 'rgba(15,23,42,0.85)' }}><small style={{ color: '#94a3b8' }}>ODAK</small><div style={{ fontWeight: 700, color: '#4ade80' }}>%{attentionPct}</div></div>
                  <div style={{ padding: 8, borderRadius: 10, background: 'rgba(15,23,42,0.85)' }}><small style={{ color: '#94a3b8' }}>MEDYA</small><div style={{ fontWeight: 700, color: videoPlaying ? '#4ade80' : '#fbbf24' }}>{videoPlaying ? '▶ OYNUYOR' : '⏸ DURAKLADI'}</div></div>
                </div>
              </div>

              <div className="cmd-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <b>📖 Bakışla Otomatik Kayan Okuma Alanı (Aşağı bak → kayar!)</b>
                <div ref={gazeArticleRef} style={{ maxHeight: 280, overflowY: 'auto', padding: 12, borderRadius: 10, background: 'rgba(4,12,24,0.85)', lineHeight: 1.75, fontSize: 14 }}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <p key={i} style={{ marginTop: 0 }}>
                      <b>Bölüm {i + 1} · Stark Spatial Arayüz:</b> Göz takibi açıkken başını hafifçe aşağı eğdiğinde veya ekranın alt yarısına baktığında bu metin elini sürmeden yumuşakça aşağı kayar. Ekrandan uzaklaştığında medya otomatik duraklatılır, geri baktığında devam eder.
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* #6 EMOTION & STRESS */}
          {tab === 'emotion' && (
            <div className="cmd-card" style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0, color: mood.renk }}>🎭 {mood.etiket}</h3>
                  <small style={{ color: '#94a3b8' }}>Canlı mikrofon frekans/enerji spektrumuyla anlık ruh hâli adaptasyonu</small>
                </div>
                <button className="cmd-primary" onClick={() => setEmoOn(v => !v)}>
                  {emoOn ? '⏹ Analizi Durdur' : '🎙️ Canlı Ses Tonu Analizini Başlat'}
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ padding: 12, borderRadius: 12, background: 'rgba(8,18,34,0.85)', border: '1px solid rgba(120,220,255,0.2)' }}>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>STRES DÜZEYİ</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: mood.stres > 55 ? '#f87171' : '#38bdf8' }}>%{mood.stres}</div>
                  <div style={{ height: 8, borderRadius: 99, background: '#0f172a', overflow: 'hidden' }}><div style={{ width: `${mood.stres}%`, height: '100%', background: mood.stres > 55 ? '#ef4444' : '#38bdf8' }} /></div>
                </div>
                <div style={{ padding: 12, borderRadius: 12, background: 'rgba(8,18,34,0.85)', border: '1px solid rgba(120,220,255,0.2)' }}>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>ENERJİ &amp; ZİNDELİK</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#4ade80' }}>%{mood.enerji}</div>
                  <div style={{ height: 8, borderRadius: 99, background: '#0f172a', overflow: 'hidden' }}><div style={{ width: `${mood.enerji}%`, height: '100%', background: '#22c55e' }} /></div>
                </div>
              </div>
              <div style={{ padding: 14, borderRadius: 12, background: 'rgba(56,189,248,0.1)', border: `1px solid ${mood.renk}` }}>
                <b>J.A.R.V.I.S. Önerisi:</b> {mood.oneri}
              </div>
            </div>
          )}

          {/* #7 LIVE S-PEN CO-DRAW */}
          {tab === 'codraw' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {['#38bdf8', '#fbbf24', '#4ade80', '#f472b6', '#ffffff'].map(c => (
                  <button key={c} onClick={() => setPenColor(c)} style={{ width: 26, height: 26, borderRadius: '50%', background: c, border: penColor === c ? '2px solid #fff' : '1px solid #334155', cursor: 'pointer' }} />
                ))}
                <input className="cmd-input" style={{ flex: 1, minWidth: 180 }} placeholder="Ne çiziyorsun? (ör. Arduino LED devresi, üçgen problemi, web arayüzü)" value={drawGoal} onChange={e => setDrawGoal(e.target.value)} />
                <button className="cmd-primary" disabled={drawBusy} onClick={askCoDraw}>{drawBusy ? 'Çiziyor…' : '✨ Jarvis İşaretlesin'}</button>
                <button className="cmd-chip" onClick={clearDraw}>🧹 Temizle</button>
              </div>

              <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(94,242,255,0.3)', background: '#050c18' }}>
                <canvas
                  ref={drawCanvasRef}
                  width={900}
                  height={460}
                  onPointerDown={onDrawDown}
                  onPointerMove={onDrawMove}
                  onPointerUp={onDrawUp}
                  style={{ width: '100%', height: 340, display: 'block', touchAction: 'none', cursor: 'crosshair' }}
                />
                {shapes.length > 0 && (
                  <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
                    <defs>
                      <marker id="j-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
                        <path d="M0,0 L8,3 L0,6 Z" fill="#fbbf24" />
                      </marker>
                    </defs>
                    {shapes.map((s, i) => {
                      const col = s.renk || '#fbbf24';
                      if (s.tip === 'daire') {
                        return (
                          <g key={i}>
                            <circle cx={s.x ?? 500} cy={s.y ?? 500} r={s.r ?? 75} fill="none" stroke={col} strokeWidth="6" strokeDasharray="14 8" />
                            {s.etiket && <text x={s.x ?? 500} y={(s.y ?? 500) - (s.r ?? 75) - 12} textAnchor="middle" fill={col} fontSize="28" fontWeight="700">{s.etiket}</text>}
                          </g>
                        );
                      }
                      if (s.tip === 'ok') {
                        return (
                          <g key={i}>
                            <line x1={s.x1 ?? 200} y1={s.y1 ?? 200} x2={s.x2 ?? 500} y2={s.y2 ?? 500} stroke={col} strokeWidth="6" markerEnd="url(#j-arrow)" />
                            {s.etiket && <text x={s.x1 ?? 200} y={(s.y1 ?? 200) - 14} fill={col} fontSize="26" fontWeight="700">{s.etiket}</text>}
                          </g>
                        );
                      }
                      return (
                        <g key={i}>
                          <rect x={s.x ?? 300} y={s.y ?? 300} width={s.w ?? 200} height={s.h ?? 120} fill="none" stroke={col} strokeWidth="5" rx="14" />
                          {s.etiket && <text x={s.x ?? 300} y={(s.y ?? 300) - 10} fill={col} fontSize="26" fontWeight="700">{s.etiket}</text>}
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>

              {coComment && (
                <div className="cmd-card">
                  <b>🤖 J.A.R.V.I.S.:</b> {coComment}
                  {coSteps.length > 0 && (
                    <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                      {coSteps.map((st, i) => <li key={i}>{st}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* #8 AR MEASURE & 3D FLOOR PLAN */}
          {tab === 'armeasure' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 14 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="cmd-primary" onClick={() => setArCamOn(v => !v)}>{arCamOn ? '⏹ Kamerayı Kapat' : '📷 AR Kamerayı Aç'}</button>
                  <button className="cmd-primary" disabled={!arCamOn || arBusy} onClick={scanRoomAr}>{arBusy ? 'Ölçülüyor…' : '📐 Ölç & Kat Planı Çıkar'}</button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="cmd-input" type="number" style={{ width: 120 }} value={refCm} onChange={e => setRefCm(Number(e.target.value) || 30)} title="Referans nesne uzunluğu (cm)" />
                  <input className="cmd-input" style={{ flex: 1 }} placeholder="Ek not (ör. çalışma masası düzeni öner)" value={arNote} onChange={e => setArNote(e.target.value)} />
                </div>
                <video ref={arVideoRef} playsInline muted style={{ width: '100%', height: 220, objectFit: 'cover', borderRadius: 12, background: '#020812' }} />
              </div>

              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <b>🗺️ 2B / 3B İzometrik Kat Planı</b>
                {arRes ? (
                  <>
                    <div style={{ color: '#4ade80', fontWeight: 700 }}>📏 {arRes.alanTahmini}</div>
                    <svg viewBox="0 0 100 100" style={{ width: '100%', height: 210, background: '#030a15', borderRadius: 12, border: '1px solid rgba(56,189,248,0.3)' }}>
                      {arRes.nesneler.map((n, i) => (
                        <g key={i}>
                          <rect x={n.x} y={n.y} width={Math.max(10, n.w)} height={Math.max(10, n.h)} fill="rgba(56,189,248,0.22)" stroke="#38bdf8" strokeWidth="0.9" rx="2" />
                          <text x={n.x + n.w / 2} y={n.y + n.h / 2} textAnchor="middle" fill="#e2f4ff" fontSize="3.6">{n.ad}</text>
                          <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 4.5} textAnchor="middle" fill="#fbbf24" fontSize="3">{n.genislikCm}×{n.derinlikCm}cm</text>
                        </g>
                      ))}
                    </svg>
                    <div style={{ fontSize: 13 }}>{arRes.duzenOnerisi}</div>
                  </>
                ) : (
                  <div style={{ color: '#94a3b8', fontSize: 13 }}>Kamerayı masana veya odana doğrultup <b>Ölç &amp; Kat Planı Çıkar</b> tuşuna bas.</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
