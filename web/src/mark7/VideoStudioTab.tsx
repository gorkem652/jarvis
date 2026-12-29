// 🎬 #2 Stark Video & Fragman Stüdyosu (Canlı Canvas Sinema + Web Audio Müzik + Jarvis TTS + WebM Video İndirme)
import { useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';

interface VideoScene {
  no: number;
  baslik: string;
  anlatim: string;
  altyazi: string;
  gorselSorgu: string;
  gorselUrl: string | null;
  sureSn: number;
  kamera: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
  renk: string;
}

interface VideoProject {
  id: string;
  baslik: string;
  ruhHali: 'epic' | 'cyber' | 'calm' | 'drama';
  sahneler: VideoScene[];
  tarih: string;
}

const PRESETS = [
  'Mars’ta kurulan ilk insan kolonisi hakkında 30 saniyelik sinematik fragman',
  '2050 yılında yapay zekâ ve uzay asansörleri: geleceğin İstanbul’u',
  'Kara deliklerin ufkuna yolculuk: zamanın büküldüğü an',
];

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const tm = setTimeout(() => resolve(null), 5000);
    img.onload = () => { clearTimeout(tm); resolve(img); };
    img.onerror = () => { clearTimeout(tm); resolve(null); };
    img.src = url.startsWith('/') ? url : `/api/img?u=${encodeURIComponent(url)}`;
  });
}

export function VideoStudioTab() {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [proj, setProj] = useState<VideoProject | null>(null);
  const [rendering, setRendering] = useState(false);
  const [progressTxt, setProgressTxt] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stopRef = useRef(false);

  const generate = async (ideaOverride?: string) => {
    const konu = (ideaOverride ?? prompt).trim();
    if (!konu || busy) return;
    if (ideaOverride) setPrompt(ideaOverride);
    setBusy(true);
    setErr('');
    setVideoUrl('');
    try {
      const r = await fetch('/api/video/generate', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ konu, sahneSayisi: 4 }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setProj(d.proje);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  const renderVideo = async (recordFile: boolean) => {
    if (!proj || rendering) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    stopRef.current = false;
    setRendering(true);
    setVideoUrl('');
    setProgressTxt('Sahne görselleri ve sesler hazırlanıyor…');

    const imgs = await Promise.all(proj.sahneler.map(s => (s.gorselUrl ? loadImage(s.gorselUrl) : Promise.resolve(null))));

    // Web Audio sinematik pad + TTS birleştirme
    const ac = new (window.AudioContext || (window as any).webkitAudioContext)();
    const dest = ac.createMediaStreamDestination();
    const masterGain = ac.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(ac.destination);
    masterGain.connect(dest);

    // Hafif sinematik drone/pad akoru
    const padGain = ac.createGain();
    padGain.gain.value = 0.11;
    padGain.connect(masterGain);
    const freqs = proj.ruhHali === 'cyber' ? [110, 164.8, 220] : proj.ruhHali === 'calm' ? [130.8, 196, 261.6] : [98, 146.8, 196];
    const oscs = freqs.map((f, idx) => {
      const o = ac.createOscillator();
      o.type = idx === 0 ? 'sawtooth' : 'triangle';
      o.frequency.value = f;
      const flt = ac.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 420;
      o.connect(flt);
      flt.connect(padGain);
      o.start();
      return o;
    });

    let recorder: MediaRecorder | null = null;
    const chunks: Blob[] = [];
    if (recordFile && typeof MediaRecorder !== 'undefined') {
      try {
        const videoStream = canvas.captureStream(30);
        const mixed = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm')
            ? 'video/webm'
            : '';
        recorder = mime ? new MediaRecorder(mixed, { mimeType: mime }) : new MediaRecorder(mixed);
        recorder.ondataavailable = ev => { if (ev.data.size > 0) chunks.push(ev.data); };
        recorder.start(250);
      } catch {}
    }

    const drawSceneFrame = (scene: VideoScene, img: HTMLImageElement | null, p: number) => {
      const W = canvas.width;
      const H = canvas.height;
      ctx.fillStyle = '#03060f';
      ctx.fillRect(0, 0, W, H);

      if (img) {
        const scale = scene.kamera === 'zoom-in' ? 1.02 + p * 0.14 : scene.kamera === 'zoom-out' ? 1.16 - p * 0.14 : 1.12;
        const panX = scene.kamera === 'pan-right' ? (p - 0.5) * 60 : scene.kamera === 'pan-left' ? (0.5 - p) * 60 : 0;
        const iw = W * scale;
        const ih = H * scale;
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.drawImage(img, (W - iw) / 2 + panX, (H - ih) / 2, iw, ih);
        ctx.restore();
      } else {
        // Prosedürel sinematik Stark arka plan
        const g = ctx.createRadialGradient(W * (0.3 + p * 0.4), H * 0.45, 20, W * 0.5, H * 0.5, W * 0.72);
        g.addColorStop(0, `${scene.renk}55`);
        g.addColorStop(0.55, '#0b1428');
        g.addColorStop(1, '#02040a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = `${scene.renk}44`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 130 + p * 75, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Sinematik letterbox + alt gradyan
      const shade = ctx.createLinearGradient(0, H * 0.58, 0, H);
      shade.addColorStop(0, 'rgba(2,5,12,0)');
      shade.addColorStop(1, 'rgba(2,5,12,0.92)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, H * 0.58, W, H * 0.42);
      ctx.fillStyle = '#020409';
      ctx.fillRect(0, 0, W, 42);
      ctx.fillRect(0, H - 42, W, 42);

      // Üst sahne rozeti
      ctx.fillStyle = scene.renk;
      ctx.font = '700 18px Inter, system-ui, sans-serif';
      ctx.fillText(`STARK STUDIO · SAHNE 0${scene.no} · ${scene.baslik.toUpperCase()}`, 34, 76);

      // Altyazı
      ctx.fillStyle = '#fff8e7';
      ctx.font = '700 32px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const words = scene.altyazi.split(' ');
      let line = '';
      const lines: string[] = [];
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > W - 120) { lines.push(line); line = w; } else line = test;
      }
      if (line) lines.push(line);
      lines.slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, W / 2, H - 102 + idx * 40);
      });
      ctx.textAlign = 'left';

      // Fade in/out
      const fade = p < 0.1 ? 1 - p / 0.1 : p > 0.9 ? (p - 0.9) / 0.1 : 0;
      if (fade > 0) {
        ctx.fillStyle = `rgba(0,0,0,${fade.toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);
      }
    };

    try {
      for (let i = 0; i < proj.sahneler.length; i++) {
        if (stopRef.current) break;
        const sc = proj.sahneler[i];
        setProgressTxt(`Sahne ${i + 1}/${proj.sahneler.length} işleniyor: ${sc.baslik}`);

        // Jarvis TTS sesini çek ve Web Audio'dan çal
        let audioDurMs = sc.sureSn * 1000;
        try {
          const ttsRes = await fetch(`/api/tts?text=${encodeURIComponent(sc.anlatim)}`, { headers: authHeaders() });
          if (ttsRes.ok && ttsRes.status === 200) {
            const arr = await ttsRes.arrayBuffer();
            const audioBuf = await ac.decodeAudioData(arr);
            const src = ac.createBufferSource();
            src.buffer = audioBuf;
            src.connect(masterGain);
            src.start();
            audioDurMs = Math.max(4200, audioBuf.duration * 1000 + 600);
          }
        } catch {}

        const start = performance.now();
        await new Promise<void>(resolve => {
          const step = () => {
            if (stopRef.current) return resolve();
            const elap = performance.now() - start;
            const p = Math.min(1, elap / audioDurMs);
            drawSceneFrame(sc, imgs[i], p);
            if (p >= 1) resolve();
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }
    } finally {
      oscs.forEach(o => { try { o.stop(); } catch {} });
      if (recorder && recorder.state !== 'inactive') {
        await new Promise<void>(resolve => {
          recorder!.onstop = () => {
            const blob = new Blob(chunks, { type: 'video/webm' });
            if (blob.size > 0) setVideoUrl(URL.createObjectURL(blob));
            resolve();
          };
          recorder!.stop();
        });
      }
      await ac.close().catch(() => {});
      setRendering(false);
      setProgressTxt(stopRef.current ? 'Durduruldu.' : '✓ Sinematik video tamamlandı!');
    }
  };

  return (
    <div>
      <div className="cmd-card gold">
        <div className="cmd-section-title">
          <span>🎬 Stark Video &amp; Fragman Stüdyosu</span>
          <span className="cmd-badge cyan">Senaryo + Görsel + Jarvis Ses + WebM İndir</span>
        </div>
        <textarea
          className="cmd-textarea"
          placeholder="Video fikrini yaz: ör. 'Mars’ta ilk koloni hakkında 30 saniyelik sinematik fragman'..."
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
        />
        <div className="cmd-row" style={{ marginTop: 10 }}>
          <button className="cmd-btn" disabled={busy || !prompt.trim()} onClick={() => generate()}>
            {busy ? '🎬 Senaryo & Sahneler Üretiliyor…' : '✨ Fragman Oluştur'}
          </button>
        </div>
        <div className="cmd-chips">
          {PRESETS.map((p, i) => (
            <button key={i} className="cmd-chip" disabled={busy} onClick={() => generate(p)}>✦ {p}</button>
          ))}
        </div>
      </div>

      {err && <div className="cmd-error">⚠ {err}</div>}

      {proj && (
        <div className="cmd-card">
          <div className="cmd-section-title">
            <span>🎞 {proj.baslik}</span>
            <div className="cmd-row" style={{ gap: 6 }}>
              <button className="cmd-btn sm" disabled={rendering} onClick={() => renderVideo(true)}>
                {rendering ? '⏺ Kaydediliyor…' : '▶ Oynat & Video Kaydet (WebM)'}
              </button>
              {rendering && (
                <button className="cmd-btn danger sm" onClick={() => { stopRef.current = true; }}>■ Durdur</button>
              )}
              {videoUrl && (
                <a className="cmd-btn secondary sm" href={videoUrl} download={`${proj.baslik.slice(0, 28)}.webm`} style={{ textDecoration: 'none' }}>
                  ⬇ Videoyu İndir (.webm)
                </a>
              )}
            </div>
          </div>

          {progressTxt && <div style={{ fontSize: 12.5, color: '#9beeff', marginBottom: 8 }}>{progressTxt}</div>}

          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 12, background: '#03060f', border: '1px solid rgba(240,190,106,0.35)', display: 'block' }}
          />

          <div className="cmd-two-col" style={{ marginTop: 12 }}>
            {proj.sahneler.map(s => (
              <div key={s.no} className="cmd-event-item">
                <div className="cmd-row" style={{ justifyContent: 'space-between' }}>
                  <strong style={{ color: '#f6d58f', fontSize: 13 }}>Sahne 0{s.no}: {s.baslik}</strong>
                  <span className="cmd-badge">{s.kamera}</span>
                </div>
                <div style={{ fontSize: 12.5, color: '#e2e8f0', marginTop: 5 }}>{s.anlatim}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
