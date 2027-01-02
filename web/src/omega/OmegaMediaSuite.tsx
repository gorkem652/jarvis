// 🎭 J.A.R.V.I.S. OMEGA · MEDYA & İLETİŞİM SÜİTİ
//  #9  🌐 Anlık Çift Yönlü Tercüman (Yüz Yüze Bölünmüş Ekran + Canlı Ses)
//  #10 🎵 AI Müzik & Beat Stüdyosu (4 Kanallı Web Audio Sequencer + Gerçek .WAV İndir)
//  #11 🎙️ Özel Karakter & Ses Stüdyosu (Çoklu Karakter Odası)
//  #12 🎬 YouTube / Ders Videosu → Zaman Damgalı Özet + Etkileşimli Quiz
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type OmegaMediaTab = 'translate' | 'music' | 'personas' | 'ytquiz';

interface LangOption { ad: string; kod: string; bcp: string }
const DILLER: LangOption[] = [
  { ad: 'Türkçe', kod: 'TR', bcp: 'tr-TR' },
  { ad: 'İngilizce', kod: 'EN', bcp: 'en-US' },
  { ad: 'Almanca', kod: 'DE', bcp: 'de-DE' },
  { ad: 'Japonca', kod: 'JA', bcp: 'ja-JP' },
  { ad: 'İspanyolca', kod: 'ES', bcp: 'es-ES' },
  { ad: 'Fransızca', kod: 'FR', bcp: 'fr-FR' },
  { ad: 'Rusça', kod: 'RU', bcp: 'ru-RU' },
  { ad: 'Arapça', kod: 'AR', bcp: 'ar-SA' },
  { ad: 'Korece', kod: 'KO', bcp: 'ko-KR' },
];

interface TransTurn {
  id: string;
  taraf: 'A' | 'B';
  orijinal: string;
  ceviri: string;
  dil: string;
  ms?: number;
}

interface PersonaItem {
  id: string;
  ad: string;
  ikon: string;
  renk: string;
  sesPerde: number;
  sesHiz: number;
  rol: string;
  aktif: boolean;
}

interface DialogLine {
  id: string;
  ad: string;
  ikon: string;
  renk: string;
  sesPerde: number;
  sesHiz: number;
  soz: string;
}

interface YtStudyResult {
  videoId: string | null;
  baslik: string;
  kanal: string;
  ozet: string;
  bolumler: { zaman: string; baslik: string; not: string }[];
  quiz: { soru: string; secenekler: string[]; dogru: number; aciklama: string }[];
}

// #10 Web Audio Beat & Synth Yardımcıları
type BeatPattern = boolean[][]; // [kick, snare, hihat, synth] x 16
const BEAT_PRESETS: Record<string, { ad: string; bpm: number; notes: number[]; grid: BeatPattern }> = {
  cyberpunk: {
    ad: '⚡ Cyberpunk Stark',
    bpm: 124,
    notes: [110, 110, 130.8, 110, 146.8, 110, 164.8, 146.8, 110, 110, 130.8, 164.8, 196, 164.8, 146.8, 130.8],
    grid: [
      [true, false, false, false, true, false, false, false, true, false, false, false, true, false, true, false],
      [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      [true, false, true, false, true, false, true, true, true, false, true, false, true, false, true, true],
      [true, false, true, false, false, true, false, true, true, false, false, true, true, false, true, false],
    ],
  },
  lofi: {
    ad: '☕ Lo-Fi Ders',
    bpm: 84,
    notes: [220, 261.6, 293.7, 329.6, 220, 261.6, 329.6, 293.7, 196, 246.9, 293.7, 329.6, 174.6, 220, 261.6, 246.9],
    grid: [
      [true, false, false, false, false, false, false, true, false, false, true, false, false, false, false, false],
      [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
      [true, false, false, true, false, false, true, false, true, false, false, true, false, false, true, false],
    ],
  },
  trap: {
    ad: '🔥 Dark Trap',
    bpm: 140,
    notes: [73.4, 73.4, 87.3, 73.4, 98, 73.4, 87.3, 110, 73.4, 73.4, 82.4, 73.4, 98, 87.3, 82.4, 73.4],
    grid: [
      [true, false, false, true, false, false, true, false, false, false, true, false, false, false, false, true],
      [false, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false],
      [true, true, true, false, true, true, true, true, true, false, true, true, true, true, false, true],
      [true, false, false, false, true, false, false, true, false, false, true, false, true, false, false, false],
    ],
  },
  epic: {
    ad: '🎬 Epik Avengers',
    bpm: 112,
    notes: [130.8, 130.8, 196, 196, 174.6, 164.8, 146.8, 130.8, 130.8, 196, 220, 196, 174.6, 164.8, 146.8, 196],
    grid: [
      [true, false, true, false, true, false, false, true, true, false, true, false, true, false, true, false],
      [false, false, false, false, true, false, false, false, false, false, false, false, true, false, true, true],
      [false, false, true, false, false, false, true, false, false, false, true, false, true, false, true, false],
      [true, false, true, true, true, false, true, false, true, false, true, true, true, false, true, true],
    ],
  },
};

function scheduleBeatStep(ctx: BaseAudioContext, dest: AudioNode, time: number, step: number, grid: BeatPattern, notes: number[]) {
  // 0: Kick
  if (grid[0]?.[step]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);
    g.gain.setValueAtTime(0.85, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(g).connect(dest);
    osc.start(time);
    osc.stop(time + 0.2);
  }
  // 1: Snare
  if (grid[1]?.[step]) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.12), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.28));
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(900, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    noise.connect(f).connect(g).connect(dest);
    noise.start(time);
  }
  // 2: Hi-hat
  if (grid[2]?.[step]) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.045), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.22));
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(5500, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    noise.connect(f).connect(g).connect(dest);
    noise.start(time);
  }
  // 3: Synth Lead / Bass
  if (grid[3]?.[step]) {
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(notes[step % notes.length] || 130.8, time);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1600, time);
    filt.frequency.exponentialRampToValueAtTime(340, time + 0.18);
    g.gain.setValueAtTime(0.24, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
    osc.connect(filt).connect(g).connect(dest);
    osc.start(time);
    osc.stop(time + 0.24);
  }
}

function encodeWav(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const sr = buffer.sampleRate;
  const samples = buffer.length;
  const dataLen = samples * numCh * 2;
  const out = new ArrayBuffer(44 + dataLen);
  const v = new DataView(out);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  v.setUint32(4, 36 + dataLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, 'data');
  v.setUint32(40, dataLen, true);
  let pos = 44;
  for (let i = 0; i < samples; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const s = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      v.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      pos += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

function speakLang(text: string, bcp: string, pitch = 1.0, rate = 1.04) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = bcp;
    u.pitch = pitch;
    u.rate = rate;
    window.speechSynthesis.speak(u);
  } catch {}
}

export default function OmegaMediaSuite({
  initialTab = 'translate',
  onClose,
  onSpeak,
}: {
  initialTab?: OmegaMediaTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<OmegaMediaTab>(initialTab);
  const [err, setErr] = useState('');

  // #9 Dual Translator
  const [langA, setLangA] = useState<LangOption>(DILLER[0]);
  const [langB, setLangB] = useState<LangOption>(DILLER[1]);
  const [flipTop, setFlipTop] = useState(true);
  const [textA, setTextA] = useState('');
  const [textB, setTextB] = useState('');
  const [listeningSide, setListeningSide] = useState<'A' | 'B' | null>(null);
  const [transBusy, setTransBusy] = useState(false);
  const [turns, setTurns] = useState<TransTurn[]>([]);
  const recogRef = useRef<any>(null);

  // #10 Beat & Synth Studio
  const [presetKey, setPresetKey] = useState('cyberpunk');
  const [bpm, setBpm] = useState(BEAT_PRESETS.cyberpunk.bpm);
  const [grid, setGrid] = useState<BeatPattern>(() => BEAT_PRESETS.cyberpunk.grid.map(r => [...r]));
  const [notes, setNotes] = useState<number[]>(() => [...BEAT_PRESETS.cyberpunk.notes]);
  const [playing, setPlaying] = useState(false);
  const [curStep, setCurStep] = useState(-1);
  const [exporting, setExporting] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  // #11 Personas Studio
  const [personas, setPersonas] = useState<PersonaItem[]>([]);
  const [pTopic, setPTopic] = useState('');
  const [pBusy, setPBusy] = useState(false);
  const [dialog, setDialog] = useState<DialogLine[]>([]);
  const [sentez, setSentez] = useState('');
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('🦸');
  const [newRol, setNewRol] = useState('');
  const [newPitch, setNewPitch] = useState(1.0);

  // #12 YouTube Study & Quiz
  const [ytUrl, setYtUrl] = useState('');
  const [ytBusy, setYtBusy] = useState(false);
  const [ytRes, setYtRes] = useState<YtStudyResult | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  useEffect(() => {
    if (tab === 'personas') {
      fetch('/api/omega/personas', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => { if (Array.isArray(d.personalar)) setPersonas(d.personalar); })
        .catch(() => {});
    }
  }, [tab]);

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    audioCtxRef.current?.close().catch(() => {});
    try { recogRef.current?.stop(); } catch {}
    try { window.speechSynthesis?.cancel(); } catch {}
  }, []);

  // #9 Translate handler
  const translateSide = async (side: 'A' | 'B', raw: string) => {
    const metin = raw.trim();
    if (!metin) return;
    setTransBusy(true); setErr('');
    const src = side === 'A' ? langA : langB;
    const dst = side === 'A' ? langB : langA;
    try {
      const r = await fetch('/api/omega/translate', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ metin, kaynakDil: src.ad, hedefDil: dst.ad }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Çeviri hatası');
      const turn: TransTurn = { id: `${Date.now()}`, taraf: side, orijinal: metin, ceviri: d.ceviri, dil: dst.ad, ms: d.ms };
      setTurns(prev => [turn, ...prev].slice(0, 14));
      if (side === 'A') setTextA(''); else setTextB('');
      speakLang(d.ceviri, dst.bcp, 1.0, 1.04);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setTransBusy(false);
    }
  };

  const toggleVoiceTranslate = (side: 'A' | 'B') => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setErr('Bu tarayıcıda canlı konuşma tanıma desteklenmiyor; yazarak çevirebilirsiniz.'); return; }
    if (listeningSide === side) {
      try { recogRef.current?.stop(); } catch {}
      setListeningSide(null);
      return;
    }
    try { recogRef.current?.stop(); } catch {}
    const rec = new SR();
    rec.lang = side === 'A' ? langA.bcp : langB.bcp;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev: any) => {
      const said = ev.results?.[0]?.[0]?.transcript || '';
      setListeningSide(null);
      if (said) void translateSide(side, said);
    };
    rec.onerror = () => setListeningSide(null);
    rec.onend = () => setListeningSide(null);
    recogRef.current = rec;
    setListeningSide(side);
    rec.start();
  };

  // #10 Beat Sequencer
  const stopBeat = () => {
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    setPlaying(false);
    setCurStep(-1);
  };

  const startBeat = () => {
    stopBeat();
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();
    let step = 0;
    setPlaying(true);
    const tick = () => {
      scheduleBeatStep(ctx, ctx.destination, ctx.currentTime + 0.01, step, gridRef.current, notesRef.current);
      setCurStep(step);
      step = (step + 1) % 16;
    };
    tick();
    const ms = Math.round((60 / bpmRef.current / 4) * 1000);
    timerRef.current = window.setInterval(tick, ms);
  };

  useEffect(() => {
    if (playing) startBeat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm]);

  const applyPreset = (key: string) => {
    const p = BEAT_PRESETS[key];
    if (!p) return;
    setPresetKey(key);
    setBpm(p.bpm);
    setGrid(p.grid.map(r => [...r]));
    setNotes([...p.notes]);
  };

  const toggleCell = (row: number, col: number) => {
    setGrid(prev => prev.map((r, ri) => (ri === row ? r.map((v, ci) => (ci === col ? !v : v)) : r)));
  };

  const exportWav = async () => {
    setExporting(true); setErr('');
    try {
      const bars = 2;
      const stepSec = 60 / bpm / 4;
      const totalSec = stepSec * 16 * bars + 0.5;
      const sr = 44100;
      const off = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);
      for (let b = 0; b < bars; b++) {
        for (let s = 0; s < 16; s++) {
          const t = (b * 16 + s) * stepSec;
          scheduleBeatStep(off, off.destination, t, s, grid, notes);
        }
      }
      const rendered = await off.startRendering();
      const blob = encodeWav(rendered);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jarvis-beat-${presetKey}-${bpm}bpm.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setExporting(false);
    }
  };

  // #11 Personas
  const togglePersona = async (id: string, aktif: boolean) => {
    const r = await fetch('/api/omega/personas/toggle', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ id, aktif }),
    });
    const d = await r.json();
    if (d.personalar) setPersonas(d.personalar);
  };

  const addPersona = async () => {
    if (!newName.trim() || !newRol.trim()) return;
    const r = await fetch('/api/omega/personas/add', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ad: newName, ikon: newIcon, rol: newRol, sesPerde: newPitch, sesHiz: 1.06, renk: '#38bdf8' }),
    });
    const d = await r.json();
    if (d.personalar) { setPersonas(d.personalar); setNewName(''); setNewRol(''); }
  };

  const delPersona = async (id: string) => {
    const r = await fetch(`/api/omega/personas/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d.personalar) setPersonas(d.personalar);
  };

  const runPersonaRoom = async () => {
    if (!pTopic.trim()) return;
    setPBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/personas/chat', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ konu: pTopic }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Karakter odası hatası');
      const lines: DialogLine[] = d.diyalog || [];
      setDialog(lines);
      setSentez(d.sentez || '');
      // Karakterleri kendi ses perdeleriyle sırayla seslendir
      if ('speechSynthesis' in window && lines.length) {
        window.speechSynthesis.cancel();
        for (const l of lines) {
          const u = new SpeechSynthesisUtterance(l.soz);
          u.lang = 'tr-TR';
          u.pitch = l.sesPerde || 1.0;
          u.rate = l.sesHiz || 1.05;
          window.speechSynthesis.speak(u);
        }
      }
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setPBusy(false);
    }
  };

  // #12 YouTube Study & Quiz
  const runYtStudy = async () => {
    if (!ytUrl.trim()) return;
    setYtBusy(true); setErr(''); setAnswers({});
    try {
      const r = await fetch('/api/omega/yt-study', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ url: ytUrl }),
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Video analizi başarısız');
      setYtRes(d);
      onSpeak?.(`${d.baslik} için özet ve ${d.quiz?.length || 0} soruluk sınav hazır efendim.`);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setYtBusy(false);
    }
  };

  const trackLabels = ['🥁 KICK', '💥 SNARE', '✨ HI-HAT', '🎹 SYNTH'];
  const trackColors = ['#38bdf8', '#f472b6', '#fbbf24', '#a78bfa'];
  const quizScore = ytRes?.quiz?.reduce((acc, q, i) => acc + (answers[i] === q.dogru ? 1 : 0), 0) || 0;

  return (
    <div className="cmd-backdrop" role="dialog" aria-label="J.A.R.V.I.S. Omega Medya ve İletişim Süiti">
      <div className="cmd-shell">
        <header className="cmd-top">
          <div className="cmd-brand"><span className="cmd-dot" /> <b>OMEGA MEDYA</b></div>
          <nav className="cmd-tabs">
            <button className={tab === 'translate' ? 'on' : ''} onClick={() => setTab('translate')}>🌐 Çift Tercüman</button>
            <button className={tab === 'music' ? 'on' : ''} onClick={() => setTab('music')}>🎵 Beat Stüdyosu</button>
            <button className={tab === 'personas' ? 'on' : ''} onClick={() => setTab('personas')}>🎙️ Karakter Odası</button>
            <button className={tab === 'ytquiz' ? 'on' : ''} onClick={() => setTab('ytquiz')}>🎬 YouTube Quiz</button>
          </nav>
          <button className="cmd-close" onClick={onClose} aria-label="Kapat">✕</button>
        </header>

        {err && <div className="cmd-err">⚠️ {err}</div>}

        <div className="cmd-body">
          {/* #9 ANLIK ÇİFT YÖNLÜ TERCÜMAN */}
          {tab === 'translate' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select className="cmd-input" style={{ width: 'auto' }} value={langA.kod} onChange={e => setLangA(DILLER.find(d => d.kod === e.target.value) || DILLER[0])}>
                    {DILLER.map(d => <option key={d.kod} value={d.kod}>Sen: {d.ad}</option>)}
                  </select>
                  <button className="cmd-chip" onClick={() => { const t = langA; setLangA(langB); setLangB(t); }}>⇄ Değiştir</button>
                  <select className="cmd-input" style={{ width: 'auto' }} value={langB.kod} onChange={e => setLangB(DILLER.find(d => d.kod === e.target.value) || DILLER[1])}>
                    {DILLER.map(d => <option key={d.kod} value={d.kod}>Karşı Taraf: {d.ad}</option>)}
                  </select>
                </div>
                <button className="cmd-chip" onClick={() => setFlipTop(v => !v)}>
                  {flipTop ? '🔄 Masaüstü Yüz Yüze (Ters Üst)' : '📱 Normal Görünüm'}
                </button>
              </div>

              {/* Karşı taraf paneli (masaya konunca karşıdakine dönük!) */}
              <div className="cmd-card" style={{ transform: flipTop ? 'rotate(180deg)' : 'none', borderColor: 'rgba(244,114,182,0.45)', background: 'rgba(244,114,182,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <b style={{ color: '#f472b6' }}>🌍 {langB.ad} (Karşı Taraf)</b>
                  <button className="cmd-primary" onClick={() => toggleVoiceTranslate('B')} disabled={transBusy}>
                    {listeningSide === 'B' ? '🔴 Dinliyor…' : '🎤 Konuş'}
                  </button>
                </div>
                <div style={{ fontSize: 18, minHeight: 42, color: '#fff', marginBottom: 8 }}>
                  {turns.find(t => t.taraf === 'A')?.ceviri || `Karşı taraf için ${langB.ad} çevirisi burada görünür…`}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="cmd-input" value={textB} onChange={e => setTextB(e.target.value)} onKeyDown={e => e.key === 'Enter' && void translateSide('B', textB)} placeholder={`${langB.ad} yaz…`} />
                  <button className="cmd-chip" onClick={() => void translateSide('B', textB)} disabled={transBusy}>Çevir</button>
                </div>
              </div>

              {/* Senin tarafın */}
              <div className="cmd-card" style={{ borderColor: 'rgba(56,189,248,0.45)', background: 'rgba(56,189,248,0.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <b style={{ color: '#38bdf8' }}>🗣️ {langA.ad} (Sen)</b>
                  <button className="cmd-primary" onClick={() => toggleVoiceTranslate('A')} disabled={transBusy}>
                    {listeningSide === 'A' ? '🔴 Dinliyor…' : '🎤 Konuş'}
                  </button>
                </div>
                <div style={{ fontSize: 18, minHeight: 42, color: '#fff', marginBottom: 8 }}>
                  {turns.find(t => t.taraf === 'B')?.ceviri || `Karşı taraf konuştuğunda ${langA.ad} çevirisi burada görünür…`}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="cmd-input" value={textA} onChange={e => setTextA(e.target.value)} onKeyDown={e => e.key === 'Enter' && void translateSide('A', textA)} placeholder={`${langA.ad} yaz…`} />
                  <button className="cmd-chip" onClick={() => void translateSide('A', textA)} disabled={transBusy}>Çevir</button>
                </div>
              </div>

              {turns.length > 0 && (
                <div className="cmd-card">
                  <b>Konuşma Akışı</b>
                  <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                    {turns.slice(0, 6).map(t => (
                      <div key={t.id} style={{ fontSize: 13, padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
                        <span style={{ opacity: 0.7 }}>{t.orijinal}</span> → <b style={{ color: '#7ee7ff' }}>{t.ceviri}</b> {t.ms ? <small style={{ opacity: 0.55 }}>({t.ms} ms)</small> : null}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* #10 AI MÜZİK & BEAT STÜDYOSU */}
          {tab === 'music' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {Object.entries(BEAT_PRESETS).map(([k, p]) => (
                    <button key={k} className={`cmd-chip ${presetKey === k ? 'on' : ''}`} onClick={() => applyPreset(k)}>{p.ad}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 12 }}>BPM: <b>{bpm}</b> <input type="range" min={70} max={165} value={bpm} onChange={e => setBpm(Number(e.target.value))} /></label>
                  <button className="cmd-primary" onClick={playing ? stopBeat : startBeat}>{playing ? '⏹ Durdur' : '▶ Çal'}</button>
                  <button className="cmd-chip" onClick={() => void exportWav()} disabled={exporting}>{exporting ? 'İşleniyor…' : '⬇ .WAV İndir'}</button>
                </div>
              </div>

              <div className="cmd-card" style={{ overflowX: 'auto' }}>
                <div style={{ display: 'grid', gap: 8, minWidth: 640 }}>
                  {grid.map((row, ri) => (
                    <div key={ri} style={{ display: 'grid', gridTemplateColumns: '95px repeat(16, 1fr)', gap: 4, alignItems: 'center' }}>
                      <b style={{ fontSize: 12, color: trackColors[ri] }}>{trackLabels[ri]}</b>
                      {row.map((on, ci) => (
                        <button
                          key={ci}
                          onClick={() => toggleCell(ri, ci)}
                          style={{
                            height: 36,
                            borderRadius: 6,
                            border: curStep === ci ? '2px solid #fff' : '1px solid rgba(255,255,255,0.14)',
                            background: on ? trackColors[ri] : (ci % 4 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.03)'),
                            opacity: on ? 0.95 : 0.7,
                            cursor: 'pointer',
                          }}
                          aria-label={`${trackLabels[ri]} adım ${ci + 1}`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button className="cmd-chip" onClick={() => setGrid(grid.map(() => Array.from({ length: 16 }, () => Math.random() > 0.68)))}>🎲 Rastgele Beat Üret</button>
                  <button className="cmd-chip" onClick={() => setGrid(grid.map(() => Array(16).fill(false)))}>🧹 Temizle</button>
                </div>
              </div>
            </div>
          )}

          {/* #11 ÖZEL KARAKTER & SES STÜDYOSU */}
          {tab === 'personas' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card">
                <b>Aktif Karakterler (Odada Konuşacaklar — En Fazla 4)</b>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  {personas.map(p => (
                    <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 99, border: `1px solid ${p.aktif ? p.renk : 'rgba(255,255,255,0.15)'}`, background: p.aktif ? 'rgba(56,189,248,0.12)' : 'transparent' }}>
                      <button onClick={() => void togglePersona(p.id, !p.aktif)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                        {p.ikon} {p.ad} {p.aktif ? '✓' : '+'}
                      </button>
                      {!['p-jarvis', 'p-friday', 'p-ultron'].includes(p.id) && (
                        <button onClick={() => void delPersona(p.id)} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }}>×</button>
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <input className="cmd-input" value={pTopic} onChange={e => setPTopic(e.target.value)} onKeyDown={e => e.key === 'Enter' && void runPersonaRoom()} placeholder="Karakterlerin tartışacağı konuyu veya sorunu yaz…" />
                  <button className="cmd-primary" onClick={() => void runPersonaRoom()} disabled={pBusy}>{pBusy ? 'Tartışıyorlar…' : '🎙️ Odayı Başlat'}</button>
                </div>
              </div>

              {dialog.length > 0 && (
                <div className="cmd-card" style={{ display: 'grid', gap: 8 }}>
                  {dialog.map((d, i) => (
                    <div key={i} style={{ padding: 10, borderRadius: 10, borderLeft: `3px solid ${d.renk}`, background: 'rgba(255,255,255,0.04)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <b style={{ color: d.renk }}>{d.ikon} {d.ad}</b>
                        <button className="cmd-chip" onClick={() => speakLang(d.soz, 'tr-TR', d.sesPerde, d.sesHiz)}>🔊 Oku</button>
                      </div>
                      <p style={{ margin: '6px 0 0', fontSize: 14 }}>{d.soz}</p>
                    </div>
                  ))}
                  {sentez && <div style={{ padding: 10, borderRadius: 8, background: 'rgba(56,189,248,0.12)', fontSize: 13 }}><b>⚡ Ortak Sentez:</b> {sentez}</div>}
                </div>
              )}

              <div className="cmd-card">
                <b>+ Yeni Özel Karakter Ekle</b>
                <div style={{ display: 'grid', gridTemplateColumns: '70px 1fr 1fr', gap: 8, marginTop: 8 }}>
                  <input className="cmd-input" value={newIcon} onChange={e => setNewIcon(e.target.value)} placeholder="🎭" />
                  <input className="cmd-input" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Karakter adı (ör. Tony Stark)" />
                  <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>Perde {newPitch.toFixed(2)}<input type="range" min={0.6} max={1.5} step={0.05} value={newPitch} onChange={e => setNewPitch(Number(e.target.value))} /></label>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <input className="cmd-input" value={newRol} onChange={e => setNewRol(e.target.value)} placeholder="Kişilik / rol tarifi (ör. Espirili, dahi mucit, pratik çözümler üretir)" />
                  <button className="cmd-primary" onClick={() => void addPersona()}>Kaydet</button>
                </div>
              </div>
            </div>
          )}

          {/* #12 YOUTUBE VİDEO → ÖZET + QUİZ */}
          {tab === 'ytquiz' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', gap: 8 }}>
                <input className="cmd-input" value={ytUrl} onChange={e => setYtUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && void runYtStudy()} placeholder="YouTube video linki veya ders konusu yapıştır…" />
                <button className="cmd-primary" onClick={() => void runYtStudy()} disabled={ytBusy}>{ytBusy ? 'Analiz…' : '🎬 Özet & Quiz Çıkar'}</button>
              </div>

              {ytRes && (
                <>
                  <div className="cmd-card">
                    <h3 style={{ margin: '0 0 6px', color: '#7ee7ff' }}>{ytRes.baslik}</h3>
                    {ytRes.kanal && <small style={{ opacity: 0.7 }}>{ytRes.kanal}</small>}
                    <p style={{ marginTop: 8, lineHeight: 1.5 }}>{ytRes.ozet}</p>
                    {ytRes.bolumler?.length > 0 && (
                      <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
                        <b>⏱️ Zaman Damgalı Bölümler</b>
                        {ytRes.bolumler.map((b, i) => (
                          <div key={i} style={{ display: 'flex', gap: 10, padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', fontSize: 13 }}>
                            <span style={{ color: '#38bdf8', fontFamily: 'monospace', fontWeight: 700 }}>{b.zaman}</span>
                            <div><b>{b.baslik}</b> — <span style={{ opacity: 0.85 }}>{b.not}</span></div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {ytRes.quiz?.length > 0 && (
                    <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b>📝 Etkileşimli Video Sınavı</b>
                        <span className="cmd-chip">Skor: {quizScore} / {ytRes.quiz.length}</span>
                      </div>
                      {ytRes.quiz.map((q, qi) => {
                        const sel = answers[qi];
                        return (
                          <div key={qi} style={{ padding: 10, borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                            <b style={{ display: 'block', marginBottom: 8 }}>{qi + 1}. {q.soru}</b>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6 }}>
                              {q.secenekler.map((opt, oi) => {
                                const picked = sel === oi;
                                const isRight = oi === q.dogru;
                                const bg = sel === undefined
                                  ? 'rgba(255,255,255,0.06)'
                                  : isRight ? 'rgba(74,222,128,0.28)' : picked ? 'rgba(248,113,113,0.28)' : 'rgba(255,255,255,0.03)';
                                return (
                                  <button key={oi} onClick={() => setAnswers(prev => ({ ...prev, [qi]: oi }))} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.14)', background: bg, color: '#fff', cursor: 'pointer', fontSize: 13 }}>
                                    {String.fromCharCode(65 + oi)}) {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {sel !== undefined && <p style={{ margin: '8px 0 0', fontSize: 12, color: sel === q.dogru ? '#4ade80' : '#fbbf24' }}>{sel === q.dogru ? '✅ Doğru! ' : '💡 Bilgi: '}{q.aciklama}</p>}
                          </div>
                        );
                      })}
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
