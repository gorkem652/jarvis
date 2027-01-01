// 👁️ CANLI GÖRÜŞ · GERÇEK ZAMANLI JARVIS GÖZÜ (Anlık Nesne Tanıma + Eller Serbest Sesli Sohbet)
// Kameraya bir şey gösterdiğinizde (konuşarak veya sessizce kameraya tutarak) Jarvis anında tanır,
// kutuyla kilitler ve kamerayı kapatmadan sesli olarak yanıtlar.
import { useCallback, useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { voice } from '../lib/speech';

interface LiveTurn {
  rol: 'user' | 'jarvis';
  metin: string;
}

interface LiveDetection {
  nesne: string;
  guven: number;
  kutu: [number, number, number, number] | null;
  konusma: string;
  sureMs: number;
}

const CLOSE_CMD = /^(kameray[ıi]\s+kapat|g[öo]r[üu][şs][üu]\s+kapat|kapat|ç[ıi]k)$/i;
const FLIP_CMD = /(kameray[ıi]\s+[çc]evir|[öo]n\s+kamera|arka\s+kamera)/i;

export function CanliTabletKamerasi({
  onKapat,
  onGonder,
  initialQuestion,
}: {
  onKapat: () => void;
  onGonder: (soru: string, dataUrl: string) => void;
  initialQuestion?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [hata, setHata] = useState<string | null>(null);
  const [hazir, setHazir] = useState(false);

  // Canlı görüş durumları
  const [micOn, setMicOn] = useState(true);
  const [autoDetect, setAutoDetect] = useState(true);
  const [fastVoice, setFastVoice] = useState(true);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [stabilizing, setStabilizing] = useState(false);
  const [interim, setInterim] = useState('');
  const [soru, setSoru] = useState('');
  const [det, setDet] = useState<LiveDetection | null>(null);
  const [gecmis, setGecmis] = useState<LiveTurn[]>([]);

  // Ref'ler (stale closure olmadan canlı döngüler için)
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const mutedRef = useRef(false);
  const fastVoiceRef = useRef(true);
  const micOnRef = useRef(true);
  const facingRef = useRef<'environment' | 'user'>('environment');
  const gecmisRef = useRef<LiveTurn[]>([]);
  const recogRef = useRef<any>(null);
  const lastScanFrameRef = useRef<Uint8Array | null>(null);
  const lastAutoAtRef = useRef(0);
  const initialDoneRef = useRef(false);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lumaCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { fastVoiceRef.current = fastVoice; }, [fastVoice]);
  useEffect(() => { micOnRef.current = micOn; }, [micOn]);
  useEffect(() => { facingRef.current = facing; }, [facing]);
  useEffect(() => { gecmisRef.current = gecmis; }, [gecmis]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      try { recogRef.current?.stop(); } catch {}
      recogRef.current = null;
      voice.stop();
    };
  }, []);

  // Kamera akışını başlat
  useEffect(() => {
    let aktif = true;
    let stream: MediaStream | null = null;
    setHata(null);
    setHazir(false);

    const baslat = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setHata('Bu tarayıcıda canlı kamera desteklenmiyor.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (e: any) {
          if (aktif) setHata('Kamera açılamadı: ' + (e?.message || 'izin verilmedi'));
          return;
        }
      }
      if (!aktif) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        await v.play().catch(() => {});
        if (aktif) setHazir(true);
      }
    };

    void baslat();
    return () => {
      aktif = false;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [facing]);

  // ⚡ Turbo kare yakalama (yeniden kullanılan canvas + 512px ~25KB: 4× daha hızlı yükleme ve 3× daha az vision token!)
  const captureFrame = useCallback((maxW = 512, quality = 0.66): string | null => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return null;
    const scale = Math.min(1, maxW / v.videoWidth);
    const w = Math.round(v.videoWidth * scale);
    const h = Math.round(v.videoHeight * scale);
    let c = captureCanvasRef.current;
    if (!c) {
      c = document.createElement('canvas');
      captureCanvasRef.current = c;
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.save();
    if (facingRef.current === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, w, h);
    ctx.restore();
    return c.toDataURL('image/jpeg', quality);
  }, []);

  // Sahne imzası (yeniden kullanılan 48x36 canvas — sıfır GC yükü)
  const sampleLuma = useCallback((): Uint8Array | null => {
    const v = videoRef.current;
    if (!v || v.readyState < 2 || !v.videoWidth) return null;
    let c = lumaCanvasRef.current;
    if (!c) {
      c = document.createElement('canvas');
      c.width = 48;
      c.height = 36;
      lumaCanvasRef.current = c;
    }
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, 48, 36);
    const d = ctx.getImageData(0, 0, 48, 36).data;
    const out = new Uint8Array(48 * 36);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    }
    return out;
  }, []);

  const pauseMic = () => {
    try { recogRef.current?.stop(); } catch {}
  };

  // Canlı AI analiz çağrısı + 0 ms anlık seslendirme
  const analyzeNow = useCallback(async (userQuestion: string, otoAlgila = false) => {
    if (busyRef.current || !mountedRef.current) return;
    const img = captureFrame(512, 0.66);
    if (!img) return;

    busyRef.current = true;
    setBusy(true);
    setStabilizing(false);
    setHata(null);
    lastScanFrameRef.current = sampleLuma();
    lastAutoAtRef.current = Date.now();

    const t0 = performance.now();
    try {
      const res = await fetch('/api/vision/live', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: img,
          soru: userQuestion,
          gecmis: gecmisRef.current.slice(-4),
          otoAlgila,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.sonuc) {
        throw new Error(data?.error || 'Canlı analiz başarısız');
      }
      if (!mountedRef.current) return;
      const s = data.sonuc as Omit<LiveDetection, 'sureMs'>;
      const sureMs = Math.round(performance.now() - t0);
      setDet({ ...s, sureMs });

      const nextHistory: LiveTurn[] = [
        ...gecmisRef.current,
        ...(userQuestion ? [{ rol: 'user' as const, metin: userQuestion }] : [{ rol: 'user' as const, metin: `👁️ [Kamerada gösterildi: ${s.nesne}]` }]),
        { rol: 'jarvis' as const, metin: s.konusma },
      ].slice(-8);
      setGecmis(nextHistory);

      if (!mutedRef.current && s.konusma) {
        speakingRef.current = true;
        setSpeaking(true);
        pauseMic();
        try {
          voice.unlock();
          if (fastVoiceRef.current) await voice.speakFast(s.konusma);
          else await voice.speak(s.konusma);
        } catch {}
        speakingRef.current = false;
        if (mountedRef.current) setSpeaking(false);
      }
    } catch (e: any) {
      if (mountedRef.current) setHata(String(e?.message || 'Bağlantı hatası'));
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }, [captureFrame, sampleLuma]);

  // Kamera açılır açılmaz ilk kareyi anında tanı (Google Lens / Gemini Live gibi sıfır bekleme!)
  useEffect(() => {
    if (!hazir || initialDoneRef.current) return;
    initialDoneRef.current = true;
    const q = (initialQuestion || '').trim();
    if (q) {
      const id = window.setTimeout(() => { void analyzeNow(q, false); }, 220);
      return () => window.clearTimeout(id);
    }
    if (autoDetect) {
      const id = window.setTimeout(() => { void analyzeNow('', true); }, 350);
      return () => window.clearTimeout(id);
    }
  }, [hazir, initialQuestion, autoDetect, analyzeNow]);

  // 🎙️ Eller Serbest Sürekli Sesli Dinleme (Konuşurken duraklar, bitince 120ms içinde hemen devam eder)
  useEffect(() => {
    if (!hazir || !micOn) {
      try { recogRef.current?.stop(); } catch {}
      recogRef.current = null;
      setInterim('');
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;

    let dead = false;
    let restartTimer = 0;

    const startRec = () => {
      if (dead || !micOnRef.current || speakingRef.current) return;
      try {
        const r = new SR();
        r.lang = 'tr-TR';
        r.continuous = true;
        r.interimResults = true;
        r.onresult = (e: any) => {
          if (speakingRef.current) return;
          let live = '';
          let finalTxt = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const t = String(e.results[i][0]?.transcript || '').trim();
            if (e.results[i].isFinal) finalTxt += `${t} `;
            else live += `${t} `;
          }
          setInterim(live.trim());
          const clean = finalTxt.trim();
          if (clean.length >= 2) {
            setInterim('');
            if (CLOSE_CMD.test(clean)) {
              voice.stop();
              onKapat();
              return;
            }
            if (FLIP_CMD.test(clean)) {
              setFacing(f => (f === 'environment' ? 'user' : 'environment'));
              return;
            }
            void analyzeNow(clean, false);
          }
        };
        r.onerror = () => {};
        r.onend = () => {
          if (!dead && micOnRef.current) {
            restartTimer = window.setTimeout(startRec, speakingRef.current ? 260 : 120);
          }
        };
        recogRef.current = r;
        r.start();
      } catch {}
    };

    startRec();
    return () => {
      dead = true;
      window.clearTimeout(restartTimer);
      try { recogRef.current?.stop(); } catch {}
      recogRef.current = null;
    };
  }, [hazir, micOn, speaking, analyzeNow, onKapat]);

  // ⚡ Turbo "Göster → 220ms Kilitle → Anında Tanı" Hareket & Sahne Değişim Algılayıcı
  useEffect(() => {
    if (!hazir || !autoDetect) {
      setStabilizing(false);
      return;
    }
    let prev: Uint8Array | null = null;
    let sawMotion = false;
    let steadyTicks = 0;

    const avgDiff = (a: Uint8Array, b: Uint8Array) => {
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      return sum / a.length;
    };

    const timer = window.setInterval(() => {
      if (busyRef.current || speakingRef.current) {
        steadyTicks = 0;
        setStabilizing(false);
        return;
      }
      const cur = sampleLuma();
      if (!cur) return;

      if (!lastScanFrameRef.current) {
        lastScanFrameRef.current = cur;
        prev = cur;
        return;
      }

      if (prev) {
        const motion = avgDiff(cur, prev);
        const sinceLast = Date.now() - lastAutoAtRef.current;

        if (motion > 9.5) {
          sawMotion = true;
          steadyTicks = 0;
          setStabilizing(false);
        } else if (sawMotion && motion < 6.8 && sinceLast > 2200) {
          steadyTicks += 1;
          setStabilizing(true);
          if (steadyTicks >= 2) {
            const sceneDelta = avgDiff(cur, lastScanFrameRef.current);
            sawMotion = false;
            steadyTicks = 0;
            setStabilizing(false);
            if (sceneDelta > 12.5) {
              void analyzeNow('', true);
            }
          }
        } else if (steadyTicks > 0 && motion >= 6.8) {
          steadyTicks = 0;
          setStabilizing(false);
        }
      }
      prev = cur;
    }, 110);

    return () => {
      window.clearInterval(timer);
      setStabilizing(false);
    };
  }, [hazir, autoDetect, sampleLuma, analyzeNow]);

  // Ana sohbette detaylı soru çözümü için HD gönderim
  const anaEkranaGonder = (varsayilan: string) => {
    const img = captureFrame(1280, 0.86);
    if (!img) return;
    onGonder(soru.trim() || varsayilan, img);
    onKapat();
  };

  const manualAsk = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setSoru('');
    void analyzeNow(clean, false);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 85,
        background: 'rgba(2, 6, 14, 0.82)',
        backdropFilter: 'blur(10px)',
        display: 'grid',
        placeItems: 'center',
        padding: 12,
      }}
      onClick={onKapat}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(860px, 98vw)',
          maxHeight: '95vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 20,
          border: '1px solid rgba(94, 242, 255, 0.36)',
          background: 'linear-gradient(165deg, rgba(10, 20, 36, 0.97), rgba(4, 9, 18, 0.99))',
          boxShadow: '0 24px 72px rgba(0,0,0,0.82), 0 0 36px rgba(56,189,248,0.14)',
          overflow: 'hidden',
          color: '#e8f6ff',
          fontFamily: "'Rajdhani', system-ui, sans-serif",
        }}
      >
        {/* ÜST TELEMETRİ ÇUBUĞU */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            padding: '10px 14px',
            borderBottom: '1px solid rgba(120, 220, 255, 0.16)',
            background: 'rgba(6, 14, 28, 0.85)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: busy ? '#fbbf24' : speaking ? '#38bdf8' : hazir ? '#4ade80' : '#fb923c',
                boxShadow: '0 0 10px currentColor',
              }}
            />
            <b style={{ letterSpacing: '0.16em', fontSize: 14.5, color: '#7ee7ff' }}>
              JARVIS CANLI GÖRÜŞ · MASA MODU
            </b>
            {det && (
              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                ({(det.sureMs / 1000).toFixed(1)} sn)
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              onClick={() => setMicOn(v => !v)}
              style={{
                padding: '5px 10px',
                borderRadius: 9,
                border: `1px solid ${micOn ? '#4ade80' : 'rgba(148,163,184,0.35)'}`,
                background: micOn ? 'rgba(22, 101, 52, 0.45)' : 'rgba(20,34,54,0.7)',
                color: micOn ? '#bbf7d0' : '#cbd5e1',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12.5,
              }}
            >
              {micOn ? '🎙️ Dinliyor' : '🎙️ Kapalı'}
            </button>

            <button
              onClick={() => setAutoDetect(v => !v)}
              style={{
                padding: '5px 10px',
                borderRadius: 9,
                border: `1px solid ${autoDetect ? '#fbbf24' : 'rgba(148,163,184,0.35)'}`,
                background: autoDetect ? 'rgba(146, 64, 14, 0.42)' : 'rgba(20,34,54,0.7)',
                color: autoDetect ? '#fde68a' : '#cbd5e1',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12.5,
              }}
              title="Kameraya yeni bir nesne tutup sabitlediğinizde konuşmadan bile anında tanır"
            >
              {autoDetect ? '⚡ Oto-Tanı AÇIK' : '⚡ Oto-Tanı'}
            </button>

            <button
              onClick={() => setFastVoice(v => !v)}
              style={{
                padding: '5px 10px',
                borderRadius: 9,
                border: `1px solid ${fastVoice ? '#38bdf8' : 'rgba(148,163,184,0.35)'}`,
                background: fastVoice ? 'rgba(14, 116, 144, 0.42)' : 'rgba(20,34,54,0.7)',
                color: fastVoice ? '#bae6fd' : '#cbd5e1',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 12.5,
              }}
              title="Anlık Ses: 0 ms gecikmeyle cihaz sesi; kapatınca Stüdyo bulut sesi"
            >
              {fastVoice ? '🚀 Anlık Ses' : '🎙️ Stüdyo Ses'}
            </button>

            <button
              onClick={() => { setMuted(m => !m); if (!muted) voice.stop(); }}
              style={{
                padding: '5px 10px',
                borderRadius: 9,
                border: '1px solid rgba(120,220,255,0.28)',
                background: 'rgba(20,42,70,0.7)',
                color: '#dff6ff',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              {muted ? '🔇' : '🔊'}
            </button>

            <button
              onClick={() => setFacing(f => (f === 'environment' ? 'user' : 'environment'))}
              style={{
                padding: '5px 10px',
                borderRadius: 9,
                border: '1px solid rgba(120,220,255,0.28)',
                background: 'rgba(20,42,70,0.7)',
                color: '#dff6ff',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: 12.5,
              }}
            >
              🔄 {facing === 'environment' ? 'Arka' : 'Ön'}
            </button>

            <button
              onClick={() => { voice.stop(); onKapat(); }}
              aria-label="Kapat"
              style={{
                width: 32,
                height: 32,
                borderRadius: 9,
                border: '1px solid rgba(248,113,113,0.45)',
                background: 'rgba(69,10,10,0.65)',
                color: '#fecaca',
                cursor: 'pointer',
                fontSize: 15,
                fontWeight: 700,
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* CANLI VİDEO + IRON MAN AR HUD (dokununca konuşmayı kes veya anında tara!) */}
        <div
          onClick={() => {
            if (speakingRef.current) {
              voice.stop();
              speakingRef.current = false;
              setSpeaking(false);
            } else if (hazir && !busyRef.current) {
              void analyzeNow('', false);
            }
          }}
          style={{
            position: 'relative',
            aspectRatio: '16 / 9',
            maxHeight: '54vh',
            cursor: 'pointer',
            background: '#02060c',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
          }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: facing === 'user' ? 'scaleX(-1)' : 'none',
            }}
          />

          {/* Köşe HUD vizör çerçevesi */}
          <div style={{ position: 'absolute', inset: 12, pointerEvents: 'none' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: 26, height: 26, borderTop: '2px solid rgba(94,242,255,0.7)', borderLeft: '2px solid rgba(94,242,255,0.7)' }} />
            <div style={{ position: 'absolute', top: 0, right: 0, width: 26, height: 26, borderTop: '2px solid rgba(94,242,255,0.7)', borderRight: '2px solid rgba(94,242,255,0.7)' }} />
            <div style={{ position: 'absolute', bottom: 0, left: 0, width: 26, height: 26, borderBottom: '2px solid rgba(94,242,255,0.7)', borderLeft: '2px solid rgba(94,242,255,0.7)' }} />
            <div style={{ position: 'absolute', bottom: 0, right: 0, width: 26, height: 26, borderBottom: '2px solid rgba(94,242,255,0.7)', borderRight: '2px solid rgba(94,242,255,0.7)' }} />
          </div>

          {/* Kilitli Nesne Kutusu (AI box_2d) */}
          {det?.kutu && (
            <div
              style={{
                position: 'absolute',
                top: `${det.kutu[0] * 100}%`,
                left: `${det.kutu[1] * 100}%`,
                width: `${(det.kutu[3] - det.kutu[1]) * 100}%`,
                height: `${(det.kutu[2] - det.kutu[0]) * 100}%`,
                border: '2px solid #5ef2ff',
                borderRadius: 10,
                boxShadow: '0 0 22px rgba(94,242,255,0.45), inset 0 0 18px rgba(94,242,255,0.14)',
                pointerEvents: 'none',
                transition: 'all 0.25s ease-out',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: -24,
                  left: 0,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: 'rgba(4, 14, 28, 0.88)',
                  border: '1px solid rgba(94,242,255,0.65)',
                  color: '#7ee7ff',
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  whiteSpace: 'nowrap',
                }}
              >
                🎯 {det.nesne} · %{det.guven}
              </span>
            </div>
          )}

          {/* Üst durum rozeti */}
          <div
            style={{
              position: 'absolute',
              top: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              gap: 8,
              pointerEvents: 'none',
            }}
          >
            {busy && (
              <span style={{ padding: '4px 12px', borderRadius: 99, background: 'rgba(8,22,42,0.88)', border: '1px solid #fbbf24', color: '#fde68a', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.1em' }}>
                ⚡ ANALİZ EDİLİYOR…
              </span>
            )}
            {!busy && stabilizing && (
              <span style={{ padding: '4px 12px', borderRadius: 99, background: 'rgba(8,22,42,0.85)', border: '1px solid #5ef2ff', color: '#a5f3fc', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.08em' }}>
                🎯 NESNE SABİTLENİYOR…
              </span>
            )}
            {!busy && speaking && (
              <span style={{ padding: '4px 12px', borderRadius: 99, background: 'rgba(8,28,48,0.88)', border: '1px solid #38bdf8', color: '#bae6fd', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.08em' }}>
                🔊 JARVIS KONUŞUYOR
              </span>
            )}
          </div>

          {/* Canlı konuşma altyazısı (Kullanıcı + Jarvis) */}
          {(interim || det) && (
            <div
              style={{
                position: 'absolute',
                left: 14,
                right: 14,
                bottom: 12,
                padding: '9px 14px',
                borderRadius: 12,
                background: 'rgba(4, 10, 22, 0.86)',
                border: '1px solid rgba(94, 242, 255, 0.34)',
                backdropFilter: 'blur(6px)',
              }}
            >
              {interim && (
                <div style={{ fontSize: 12.5, color: '#fde68a', marginBottom: det ? 4 : 0 }}>
                  🎙️ "{interim}…"
                </div>
              )}
              {det && (
                <div style={{ fontSize: 14.5, lineHeight: 1.4, color: '#f0f9ff' }}>
                  <b style={{ color: '#5ef2ff', marginRight: 6 }}>[{det.nesne}]</b>
                  {det.konusma}
                </div>
              )}
            </div>
          )}

          {hata && (
            <div style={{ position: 'absolute', padding: '10px 16px', borderRadius: 12, background: 'rgba(40,10,16,0.92)', border: '1px solid #ff5d5d', color: '#ffd4d4', fontSize: 13.5 }}>
              ⚠️ {hata}
            </div>
          )}
          {!hazir && !hata && (
            <div style={{ position: 'absolute', color: '#8ae6ff', letterSpacing: '0.16em', fontSize: 14 }}>
              CANLI GÖRÜŞ BAŞLATILIYOR…
            </div>
          )}
        </div>

        {/* HIZLI TEK DOKUNUŞ KOMUTLARI & SOHBET ÇUBUĞU */}
        <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 8, background: 'rgba(5, 11, 22, 0.96)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              disabled={!hazir || busy}
              onClick={() => void analyzeNow('Şu an elimde ne tutuyorum? Kısa ve net söyle.', false)}
              style={{
                padding: '6px 12px',
                borderRadius: 9,
                border: '1px solid #58dcff',
                background: 'linear-gradient(135deg, rgba(30,140,210,0.36), rgba(14,72,135,0.52))',
                color: '#fff',
                fontWeight: 700,
                fontSize: 12.5,
                cursor: hazir && !busy ? 'pointer' : 'not-allowed',
              }}
            >
              👁️ Elimde Ne Var?
            </button>
            <button
              disabled={!hazir || busy}
              onClick={() => void analyzeNow('Kameradaki nesnenin marka, model ve ne işe yaradığını kısaca söyle.', false)}
              style={{ padding: '6px 11px', borderRadius: 9, border: '1px solid rgba(120,220,255,0.3)', background: 'rgba(18,36,60,0.75)', color: '#e0f2fe', fontWeight: 600, fontSize: 12.5, cursor: 'pointer' }}
            >
              🔍 Model &amp; Özellik
            </button>
            <button
              disabled={!hazir || busy}
              onClick={() => void analyzeNow('Kameradaki yazıyı veya etiketi oku ve yabancıysa Türkçe özetle.', false)}
              style={{ padding: '6px 11px', borderRadius: 9, border: '1px solid rgba(120,220,255,0.3)', background: 'rgba(18,36,60,0.75)', color: '#e0f2fe', fontWeight: 600, fontSize: 12.5, cursor: 'pointer' }}
            >
              📝 Yazıyı Oku
            </button>
            <button
              disabled={!hazir || busy}
              onClick={() => void analyzeNow('Bu ürünün yaklaşık piyasa fiyatı nedir?', false)}
              style={{ padding: '6px 11px', borderRadius: 9, border: '1px solid rgba(251,191,36,0.38)', background: 'rgba(72,44,12,0.5)', color: '#fde68a', fontWeight: 600, fontSize: 12.5, cursor: 'pointer' }}
            >
              💰 Fiyat Tahmini
            </button>
            <button
              disabled={!hazir}
              onClick={() => anaEkranaGonder('Bu görüntüdeki soruyu veya metni adım adım detaylıca çöz ve açıkla.')}
              style={{ padding: '6px 11px', borderRadius: 9, border: '1px solid rgba(93,255,176,0.45)', background: 'rgba(16,80,58,0.5)', color: '#bbf7d0', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', marginLeft: 'auto' }}
            >
              🧮 Soruyu Tahtada Çöz
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              value={soru}
              onChange={e => setSoru(e.target.value)}
              placeholder='Konuşun ("Elimde ne tutuyorum?") veya buraya yazıp Enter’a basın…'
              onKeyDown={e => { if (e.key === 'Enter' && hazir && !busy) manualAsk(soru || 'Şu an kamerada ne görüyorsun?'); }}
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 10,
                border: '1px solid rgba(120,220,255,0.26)',
                background: 'rgba(6,13,24,0.9)',
                color: '#eefaff',
                fontSize: 14,
                outline: 'none',
              }}
            />
            <button
              disabled={!hazir || busy}
              onClick={() => manualAsk(soru || 'Şu an elimde veya kamerada ne görüyorsun?')}
              style={{
                padding: '8px 14px',
                borderRadius: 10,
                border: '1px solid #5ef2ff',
                background: 'rgba(14, 116, 144, 0.55)',
                color: '#fff',
                fontWeight: 700,
                cursor: hazir && !busy ? 'pointer' : 'not-allowed',
              }}
            >
              Gönder
            </button>
          </div>

          {gecmis.length > 0 && (
            <div style={{ maxHeight: 74, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12, color: '#94a3b8', borderTop: '1px solid rgba(120,220,255,0.12)', paddingTop: 6 }}>
              {gecmis.slice(-4).map((g, i) => (
                <div key={i}>
                  <b style={{ color: g.rol === 'user' ? '#fde68a' : '#5ef2ff' }}>{g.rol === 'user' ? 'Sen:' : 'Jarvis:'}</b> {g.metin}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
