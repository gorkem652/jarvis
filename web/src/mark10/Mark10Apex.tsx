// ⚡ STARK MARK X · APEX EDITION
//  1) 🎙️ Canlı Sesli Görüşme (Full-Duplex · Söz Kesmeli / Barge-In · Ses Reaktif Plazma Küresi)
//  2) 🎨 Generative UI Canvas (OpenUI / AG-UI · Her Soruya Anlık Etkileşimli Mikro-Uygulama)
//  3) 🧩 SKILL.md Beceri Mağazası (OpenJarvis / OpenClaw · GitHub İçe Aktar + 1-Tık Aktifleştir)
//  4) 🌐 Otonom Çok Adımlı Web Tarayıcı Ajanı (Sayfa Ziyareti + Karşılaştırma Tablosu + Kesin Karar)
import { useCallback, useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { voice } from '../lib/speech';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type Mark10Tab = 'duplex' | 'genui' | 'skills' | 'webagent';

interface DuplexTurn { rol: 'user' | 'jarvis'; metin: string; araclar?: string[]; ms?: number }
interface GenUiApp { id: string; baslik: string; istek: string; ozet: string; html: string; tarih: string }
interface Mark10Skill { id: string; ad: string; ikon: string; kategori: string; aciklama: string; talimat: string; aktif: boolean; kaynak: string }
interface WebAgentRes {
  gorev: string;
  adimlar: { adim: string; durum: 'ok' | 'uyari'; detay: string }[];
  kaynaklar: { baslik: string; url: string }[];
  ozet: string;
  tablo: { secenek: string; arti: string; eksi: string; puan: string }[];
  karar: string;
  konusma: string;
}

const GENUI_PRESETS = [
  'Bileşik faiz ve aylık birikim simülatörü (canlı kaydırıcılar ve grafik)',
  'Fizik eğik atış yörünge simülatörü (açı, hız, yerçekimi kontrolü)',
  'İnteraktif 3D-hissiyatlı periyodik element kartları ve arama',
  'Haftalık spor, su takibi ve ders odak panosu (işaretlenebilir)',
];

const WEBAGENT_PRESETS = [
  '2026 yılında fiyat/performans en iyi 3B yazıcıları araştır ve karşılaştır',
  'Açık kaynak en iyi yapay zekâ ses asistanı (JARVIS) projelerini kıyasla',
  'React ve Three.js için en performanslı 3B web kütüphanelerini karşılaştır',
];

export default function Mark10Apex({
  initialTab = 'duplex',
  onClose,
  onSpeak,
}: {
  initialTab?: Mark10Tab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<Mark10Tab>(initialTab);
  const [err, setErr] = useState('');

  // ── 1) 🎙️ FULL-DUPLEX BARGE-IN VOICE CALL ──
  const [callActive, setCallActive] = useState(false);
  const [bargeIn, setBargeIn] = useState(true);
  const [phase, setPhase] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [interim, setInterim] = useState('');
  const [turns, setTurns] = useState<DuplexTurn[]>([]);
  const [typedMsg, setTypedMsg] = useState('');

  const orbCanvasRef = useRef<HTMLCanvasElement>(null);
  const callActiveRef = useRef(false);
  const bargeInRef = useRef(true);
  const phaseRef = useRef<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const turnsRef = useRef<DuplexTurn[]>([]);
  const recogRef = useRef<any>(null);
  const micLevelRef = useRef(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => { bargeInRef.current = bargeIn; }, [bargeIn]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { turnsRef.current = turns; }, [turns]);

  // ── 2) 🎨 GENERATIVE UI CANVAS ──
  const [uiPrompt, setUiPrompt] = useState('');
  const [uiRefine, setUiRefine] = useState('');
  const [uiBusy, setUiBusy] = useState(false);
  const [uiList, setUiList] = useState<GenUiApp[]>([]);
  const [activeUi, setActiveUi] = useState<GenUiApp | null>(null);
  const [uiFull, setUiFull] = useState(false);

  // ── 3) 🧩 SKILL.md BECERİ MAĞAZASI ──
  const [skills, setSkills] = useState<Mark10Skill[]>([]);
  const [skName, setSkName] = useState('');
  const [skIcon, setSkIcon] = useState('⚡');
  const [skCat, setSkCat] = useState('Özel');
  const [skPrompt, setSkPrompt] = useState('');
  const [ghUrl, setGhUrl] = useState('');
  const [skBusy, setSkBusy] = useState(false);
  const [skMsg, setSkMsg] = useState('');

  // ── 4) 🌐 OTONOM WEB AJANI ──
  const [waGoal, setWaGoal] = useState('');
  const [waBusy, setWaBusy] = useState(false);
  const [waRes, setWaRes] = useState<WebAgentRes | null>(null);

  // Sekme açılış verilerini yükle + cleanup
  useEffect(() => {
    setErr('');
    if (tab !== 'duplex' && callActiveRef.current) stopDuplexCall();
    if (tab === 'genui') {
      fetch('/api/genui', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => {
          if (d?.ok) {
            setUiList(d.liste || []);
            if (!activeUi && d.liste?.[0]) setActiveUi(d.liste[0]);
          }
        })
        .catch(() => {});
    }
    if (tab === 'skills') {
      fetch('/api/skills-hub', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => { if (d?.ok) setSkills(d.beceriler || []); })
        .catch(() => {});
    }
  }, [tab]);

  useEffect(() => () => { stopDuplexCall(); }, []);

  // ── Ses Reaktif 60 FPS Plazma Küresi Çizimi ──
  useEffect(() => {
    if (tab !== 'duplex') return;
    const cv = orbCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const t0 = performance.now();
    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      const t = (now - t0) / 1000;
      const w = cv.width;
      const h = cv.height;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      const st = phaseRef.current;
      const lvl = micLevelRef.current;
      const speakWave = st === 'speaking' ? (0.35 + 0.35 * Math.abs(Math.sin(t * 9.5)) * Math.abs(Math.cos(t * 4.2))) : 0;
      const energy = st === 'thinking' ? 0.45 + 0.15 * Math.sin(t * 7) : Math.max(lvl, speakWave);

      const baseCol =
        st === 'speaking' ? '94, 242, 255'
        : st === 'thinking' ? '245, 200, 107'
        : st === 'listening' ? '74, 222, 128'
        : '56, 189, 248';

      // Arka ışık halesi
      const rad = 62 + energy * 48;
      const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad + 36);
      grad.addColorStop(0, `rgba(${baseCol}, 0.85)`);
      grad.addColorStop(0.45, `rgba(${baseCol}, 0.25)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 36, 0, Math.PI * 2);
      ctx.fill();

      // 3 dalgalanan enerji halkası
      for (let ring = 0; ring < 3; ring++) {
        ctx.beginPath();
        const rBase = 48 + ring * 18 + energy * (14 + ring * 8);
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.12) {
          const wob = Math.sin(a * (4 + ring * 2) + t * (2.5 + ring) * (ring % 2 === 0 ? 1 : -1)) * (3 + energy * 14);
          const x = cx + Math.cos(a) * (rBase + wob);
          const y = cy + Math.sin(a) * (rBase + wob);
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${baseCol}, ${0.85 - ring * 0.22})`;
        ctx.lineWidth = 2.4 - ring * 0.5;
        ctx.stroke();
      }

      // Merkez çekirdek
      ctx.beginPath();
      ctx.arc(cx, cy, 24 + energy * 8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.75 + energy * 0.2})`;
      ctx.fill();
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [tab]);

  const stopDuplexCall = () => {
    callActiveRef.current = false;
    setCallActive(false);
    setPhase('idle');
    setInterim('');
    micLevelRef.current = 0;
    try { recogRef.current?.stop(); } catch {}
    recogRef.current = null;
    micStreamRef.current?.getTracks().forEach(t => t.stop());
    micStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    voice.stop();
  };

  const interruptJarvis = useCallback(() => {
    voice.stop();
    if (callActiveRef.current) setPhase('listening');
  }, []);

  const sendDuplexMessage = useCallback(async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setErr('');
    setInterim('');
    setPhase('thinking');
    try { recogRef.current?.stop(); } catch {}

    const userTurn: DuplexTurn = { rol: 'user', metin: clean };
    const nextHist = [...turnsRef.current, userTurn].slice(-12);
    setTurns(nextHist);

    try {
      const r = await fetch('/api/voice/duplex', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          mesaj: clean,
          gecmis: nextHist.slice(0, -1).map(x => ({ rol: x.rol, metin: x.metin })),
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Yanıt alınamadı.');

      const reply: DuplexTurn = { rol: 'jarvis', metin: d.yanit, araclar: d.araclar, ms: d.ms };
      setTurns(prev => [...prev, reply].slice(-12));

      setPhase('speaking');
      voice.unlock();
      await voice.speakFast(d.yanit).catch(() => {});
      if (callActiveRef.current) setPhase('listening');
      else setPhase('idle');
    } catch (e: any) {
      setErr(String(e?.message || e));
      setPhase(callActiveRef.current ? 'listening' : 'idle');
    }
  }, []);

  const startDuplexCall = async () => {
    setErr('');
    voice.unlock();
    callActiveRef.current = true;
    setCallActive(true);
    setPhase('listening');

    // Web Audio RMS mikrofon monitörü (hem plazma küresi hem Barge-In söz kesme!)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      micStreamRef.current = stream;
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AC();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let loudTicks = 0;

      const sampleLoop = () => {
        if (!callActiveRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        micLevelRef.current = Math.min(1, rms * 5.2);

        // ⚡ BARGE-IN: Jarvis konuşurken kullanıcı yüksek sesle sözünü keserse anında dur!
        if (bargeInRef.current && phaseRef.current === 'speaking') {
          if (rms > 0.14) {
            loudTicks += 1;
            if (loudTicks >= 5) {
              loudTicks = 0;
              interruptJarvis();
            }
          } else {
            loudTicks = Math.max(0, loudTicks - 1);
          }
        } else {
          loudTicks = 0;
        }
        requestAnimationFrame(sampleLoop);
      };
      requestAnimationFrame(sampleLoop);
    } catch {
      // Ses izni yoksa yine metin/SR ile devam eder
    }
  };

  // Sürekli SpeechRecognition döngüsü (listening fazında aktif)
  useEffect(() => {
    if (!callActive || phase !== 'listening') {
      try { recogRef.current?.stop(); } catch {}
      recogRef.current = null;
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setErr('Tarayıcı sürekli ses tanımayı desteklemiyor; alttan yazarak canlı konuşabilirsiniz.');
      return;
    }
    let dead = false;
    let timer = 0;
    const boot = () => {
      if (dead || !callActiveRef.current || phaseRef.current !== 'listening') return;
      try {
        const r = new SR();
        r.lang = 'tr-TR';
        r.continuous = true;
        r.interimResults = true;
        r.onresult = (e: any) => {
          if (phaseRef.current !== 'listening') return;
          let live = '';
          let fin = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const t = String(e.results[i][0]?.transcript || '').trim();
            if (e.results[i].isFinal) fin += `${t} `;
            else live += `${t} `;
          }
          setInterim(live.trim());
          if (fin.trim().length >= 2) {
            void sendDuplexMessage(fin.trim());
          }
        };
        r.onerror = () => {};
        r.onend = () => {
          if (!dead && callActiveRef.current && phaseRef.current === 'listening') {
            timer = window.setTimeout(boot, 220);
          }
        };
        recogRef.current = r;
        r.start();
      } catch {}
    };
    boot();
    return () => {
      dead = true;
      window.clearTimeout(timer);
      try { recogRef.current?.stop(); } catch {}
      recogRef.current = null;
    };
  }, [callActive, phase, sendDuplexMessage]);

  // ── 2) Generative UI Handlers ──
  const runGenUi = async (override?: string, refine = false) => {
    const istek = (override ?? (refine ? uiRefine : uiPrompt)).trim();
    if (!istek) return setErr('Üretilecek etkileşimli arayüzü yazın.');
    setErr('');
    if (!refine) setUiPrompt(istek);
    setUiBusy(true);
    try {
      const r = await fetch('/api/genui/generate', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ istek, oncekiHtml: refine ? activeUi?.html : undefined }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Arayüz üretilemedi.');
      setActiveUi(d.app);
      setUiList(d.liste || []);
      if (refine) setUiRefine('');
      onSpeak?.(`${d.app.baslik} etkileşimli arayüzü hazır efendim.`);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setUiBusy(false);
    }
  };

  const downloadGenUi = (app: GenUiApp) => {
    const blob = new Blob([app.html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${app.baslik.replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ_-]+/g, '_')}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  // ── 3) Skills Hub Handlers ──
  const toggleSkill = async (id: string, aktif: boolean) => {
    const r = await fetch('/api/skills-hub/toggle', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ id, aktif }),
    });
    const d = await r.json();
    if (d?.ok) {
      setSkills(d.beceriler || []);
      setSkMsg(aktif ? '✓ Beceri Jarvis beynine anında yüklendi!' : 'Beceri pasifleştirildi.');
    }
  };

  const createSkill = async () => {
    if (!skName.trim() || !skPrompt.trim()) return setErr('Beceri adı ve talimatı gerekli.');
    setErr('');
    const r = await fetch('/api/skills-hub/add', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ad: skName, ikon: skIcon, kategori: skCat, talimat: skPrompt }),
    });
    const d = await r.json();
    if (d?.ok) {
      setSkills(d.beceriler || []);
      setSkName(''); setSkPrompt('');
      setSkMsg('✓ Yeni özel beceri Jarvis beynine eklendi!');
    }
  };

  const importGithubSkill = async () => {
    if (!ghUrl.trim()) return setErr('GitHub SKILL.md bağlantısı yapıştırın.');
    setErr('');
    setSkBusy(true);
    try {
      const r = await fetch('/api/skills-hub/import', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ url: ghUrl }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'İçe aktarılamadı.');
      setSkills(d.beceriler || []);
      setGhUrl('');
      setSkMsg('🐙 GitHub SKILL.md becerisi Jarvis beynine kuruldu!');
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setSkBusy(false);
    }
  };

  // ── 4) Autonomous Web Agent Handler ──
  const runWebAgent = async (override?: string) => {
    const gorev = (override ?? waGoal).trim();
    if (!gorev) return setErr('Web ajanının araştıracağı görevi yazın.');
    setErr('');
    setWaGoal(gorev);
    setWaBusy(true);
    try {
      const r = await fetch('/api/webagent/run', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ gorev }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Web ajanı başarısız.');
      setWaRes(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setWaBusy(false);
    }
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Mark X Apex Edition">
      <div className="cmd-header">
        <div className="cmd-title">⚡ STARK MARK X · APEX EDITION</div>
        <button className="cmd-close" onClick={() => { stopDuplexCall(); onClose(); }}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'duplex' ? 'active' : ''}`} onClick={() => setTab('duplex')}>🎙️ Canlı Görüşme (Barge-In)</button>
        <button className={`cmd-tab ${tab === 'genui' ? 'active' : ''}`} onClick={() => setTab('genui')}>🎨 Generative UI Canvas</button>
        <button className={`cmd-tab ${tab === 'skills' ? 'active' : ''}`} onClick={() => setTab('skills')}>🧩 SKILL.md Mağazası</button>
        <button className={`cmd-tab ${tab === 'webagent' ? 'active' : ''}`} onClick={() => setTab('webagent')}>🌐 Otonom Web Ajanı</button>
      </div>

      <div className="cmd-body">
        {err && <div className="cmd-card" style={{ borderColor: '#f87171', color: '#fecaca' }}>⚠️ {err}</div>}

        {/* ═══ TAB 1: 🎙️ FULL-DUPLEX BARGE-IN CANLI SESLİ GÖRÜŞME ═══ */}
        {tab === 'duplex' && (
          <div className="cmd-card" style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <span className="cmd-badge">
                {phase === 'listening' ? '🟢 SİZİ DİNLİYOR' : phase === 'thinking' ? '🟡 ANALİZ EDİYOR' : phase === 'speaking' ? '🔵 JARVİS KONUŞUYOR' : '⚪ HAZIR'}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className={`cmd-btn ${bargeIn ? 'gold' : ''}`} onClick={() => setBargeIn(v => !v)}>
                  ⚡ Sözünü Kesme: {bargeIn ? 'AÇIK' : 'KAPALI'}
                </button>
                {phase === 'speaking' && (
                  <button className="cmd-btn" style={{ borderColor: '#f87171', color: '#fecaca' }} onClick={interruptJarvis}>
                    ✋ Sözünü Kes
                  </button>
                )}
              </div>
            </div>

            <canvas
              ref={orbCanvasRef}
              width={260}
              height={240}
              onClick={() => {
                if (!callActive) void startDuplexCall();
                else if (phase === 'speaking') interruptJarvis();
              }}
              style={{ margin: '0 auto', display: 'block', cursor: 'pointer', maxWidth: '100%' }}
            />

            {interim && <div style={{ color: '#fde68a', fontSize: 14, marginBottom: 8 }}>🎙️ "{interim}…"</div>}

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 6, marginBottom: 14 }}>
              {!callActive ? (
                <button className="cmd-btn primary" style={{ padding: '11px 24px', fontSize: 15 }} onClick={startDuplexCall}>
                  🎙️ Canlı Görüşmeyi Başlat
                </button>
              ) : (
                <button className="cmd-btn" style={{ borderColor: '#f87171', color: '#fecaca', padding: '11px 24px', fontSize: 15 }} onClick={stopDuplexCall}>
                  ⏹ Görüşmeyi Bitir
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, maxWidth: 620, margin: '0 auto 12px' }}>
              <input
                className="cmd-input"
                style={{ flex: 1 }}
                value={typedMsg}
                onChange={e => setTypedMsg(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && typedMsg.trim()) { const m = typedMsg; setTypedMsg(''); void sendDuplexMessage(m); } }}
                placeholder="İstersen sessiz ortamda yazarak da canlı sohbet et..."
              />
              <button className="cmd-btn primary" onClick={() => { if (typedMsg.trim()) { const m = typedMsg; setTypedMsg(''); void sendDuplexMessage(m); } }}>Gönder</button>
            </div>

            <div className="m7-chat-log" style={{ textAlign: 'left', maxWidth: 720, margin: '0 auto' }}>
              {turns.map((t, i) => (
                <div key={i} className={`m7-bubble ${t.rol === 'user' ? 'user' : 'coach'}`}>
                  <div>{t.metin}</div>
                  {t.rol === 'jarvis' && (t.ms || (t.araclar && t.araclar.length > 0)) && (
                    <div style={{ fontSize: 11, opacity: 0.72, marginTop: 4 }}>
                      {t.araclar?.length ? `⚡ ${t.araclar.join(' · ')} · ` : ''}{t.ms ? `${(t.ms / 1000).toFixed(1)} sn` : ''}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB 2: 🎨 GENERATIVE UI CANVAS ═══ */}
        {tab === 'genui' && (
          <>
            <div className="cmd-card">
              <h3>🎨 Generative UI Canvas — Her İsteğe Canlı İnteraktif Uygulama Üret</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  value={uiPrompt}
                  onChange={e => setUiPrompt(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && runGenUi()}
                  placeholder="Ne tür bir canlı arayüz, simülatör veya hesaplayıcı üreteyim?"
                />
                <button className="cmd-btn primary" disabled={uiBusy} onClick={() => runGenUi()}>
                  {uiBusy ? '🎨 Arayüz kodlanıyor...' : '✨ Canlı Arayüz Üret'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {GENUI_PRESETS.map((p, i) => (
                  <button key={i} className="cmd-btn" style={{ fontSize: 11.5 }} onClick={() => runGenUi(p)}>⚡ {p.slice(0, 40)}...</button>
                ))}
              </div>
            </div>

            {activeUi && (
              <div className="cmd-card" style={uiFull ? { position: 'fixed', inset: 12, zIndex: 120, display: 'flex', flexDirection: 'column', margin: 0 } : undefined}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <div>
                    <strong style={{ color: '#5ef2ff', fontSize: 16 }}>🎨 {activeUi.baslik}</strong>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>{activeUi.ozet}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="cmd-btn" onClick={() => setUiFull(f => !f)}>{uiFull ? '🗗 Küçült' : '⛶ Tam Ekran'}</button>
                    <button className="cmd-btn gold" onClick={() => downloadGenUi(activeUi)}>⬇ HTML İndir</button>
                  </div>
                </div>
                <iframe
                  title={activeUi.baslik}
                  srcDoc={activeUi.html}
                  sandbox="allow-scripts"
                  style={{ width: '100%', height: uiFull ? '100%' : 420, flex: uiFull ? 1 : undefined, borderRadius: 12, border: '1px solid rgba(94,242,255,0.32)', background: '#050b16' }}
                />
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1 }}
                    value={uiRefine}
                    onChange={e => setUiRefine(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && runGenUi(undefined, true)}
                    placeholder='Bu arayüzü canlı geliştir: "Grafik ekle", "Sıfırla butonu koy"...'
                  />
                  <button className="cmd-btn primary" disabled={uiBusy || !uiRefine.trim()} onClick={() => runGenUi(undefined, true)}>
                    ✏️ Geliştir
                  </button>
                </div>
              </div>
            )}

            {uiList.length > 1 && (
              <div className="cmd-card">
                <h3>📦 Üretilen Canlı Arayüzler</h3>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {uiList.map(u => (
                    <button key={u.id} className={`cmd-btn ${activeUi?.id === u.id ? 'primary' : ''}`} onClick={() => setActiveUi(u)}>
                      🎨 {u.baslik}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ TAB 3: 🧩 SKILL.md BECERİ MAĞAZASI ═══ */}
        {tab === 'skills' && (
          <>
            {skMsg && <div className="cmd-card" style={{ borderColor: '#4ade80', color: '#bbf7d0' }}>{skMsg}</div>}
            <div className="cmd-card">
              <h3>🧩 Yüklü Jarvis Becerileri ({skills.filter(s => s.aktif).length} Aktif)</h3>
              <p style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 0 }}>
                Aktif ettiğin her beceri Jarvis’in çekirdek sistem beynine anında yüklenir ve tüm sohbetlerde çalışır.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
                {skills.map(s => (
                  <div key={s.id} style={{ padding: 12, borderRadius: 12, background: s.aktif ? 'rgba(14,116,144,0.28)' : 'rgba(12,22,40,0.75)', border: `1px solid ${s.aktif ? '#5ef2ff' : 'rgba(148,163,184,0.22)'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong>{s.ikon} {s.ad}</strong>
                      <button className={`cmd-btn ${s.aktif ? 'primary' : ''}`} style={{ fontSize: 11 }} onClick={() => toggleSkill(s.id, !s.aktif)}>
                        {s.aktif ? '● AKTİF' : '○ KAPALI'}
                      </button>
                    </div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 5 }}>{s.aciklama}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                      <span className="cmd-badge" style={{ fontSize: 10 }}>{s.kategori} · {s.kaynak}</span>
                      {s.kaynak !== 'yerlesik' && (
                        <button className="cmd-btn" style={{ fontSize: 11 }} onClick={async () => {
                          const r = await fetch(`/api/skills-hub/${s.id}`, { method: 'DELETE', headers: authHeaders() });
                          const d = await r.json();
                          if (d?.ok) setSkills(d.beceriler || []);
                        }}>🗑️</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="cmd-form-grid">
              <div className="cmd-card">
                <h3>🐙 GitHub’dan SKILL.md İçe Aktar</h3>
                <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 0 }}>OpenJarvis, OpenClaw veya herhangi bir GitHub reposundaki `SKILL.md` linkini yapıştır:</p>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="cmd-input" style={{ flex: 1 }} value={ghUrl} onChange={e => setGhUrl(e.target.value)} placeholder="https://github.com/.../blob/main/SKILL.md" />
                  <button className="cmd-btn gold" disabled={skBusy} onClick={importGithubSkill}>{skBusy ? '⏳...' : 'İçe Aktar'}</button>
                </div>
              </div>

              <div className="cmd-card">
                <h3>➕ Kendi Özel Becerini Oluştur</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 110px', gap: 6, marginBottom: 6 }}>
                  <input className="cmd-input" value={skIcon} onChange={e => setSkIcon(e.target.value)} placeholder="⚡" />
                  <input className="cmd-input" value={skName} onChange={e => setSkName(e.target.value)} placeholder="Beceri adı" />
                  <input className="cmd-input" value={skCat} onChange={e => setSkCat(e.target.value)} placeholder="Kategori" />
                </div>
                <textarea className="cmd-textarea" rows={2} value={skPrompt} onChange={e => setSkPrompt(e.target.value)} placeholder="Jarvis bu beceri açıkken nasıl davranmalı?" />
                <button className="cmd-btn primary" style={{ marginTop: 6 }} onClick={createSkill}>+ Beyne Kaydet</button>
              </div>
            </div>
          </>
        )}

        {/* ═══ TAB 4: 🌐 OTONOM ÇOK ADIMLI WEB TARAYICI AJANI ═══ */}
        {tab === 'webagent' && (
          <>
            <div className="cmd-card">
              <h3>🌐 Otonom Web Tarayıcı Ajanı (Planla → Ara → Sayfaları Oku → Karşılaştır)</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  value={waGoal}
                  onChange={e => setWaGoal(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && runWebAgent()}
                  placeholder="Web sitelerini gezerek neyi araştırıp karşılaştırayım?"
                />
                <button className="cmd-btn primary" disabled={waBusy} onClick={() => runWebAgent()}>
                  {waBusy ? '🌐 Sayfalar ziyaret ediliyor...' : '🚀 Ajanı Gönder'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {WEBAGENT_PRESETS.map((p, i) => (
                  <button key={i} className="cmd-btn" style={{ fontSize: 11.5 }} onClick={() => runWebAgent(p)}>⚡ {p.slice(0, 42)}...</button>
                ))}
              </div>
            </div>

            {waRes && (
              <>
                <div className="cmd-card">
                  <h3>🧭 Ajan İzleme Günlüğü</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6 }}>
                    {waRes.adimlar.map((a, i) => (
                      <div key={i} style={{ padding: '7px 10px', borderRadius: 9, background: 'rgba(10,24,44,0.8)', border: `1px solid ${a.durum === 'ok' ? '#4ade80' : '#fbbf24'}`, fontSize: 12 }}>
                        <b>{a.adim}</b>
                        <div style={{ color: '#94a3b8', marginTop: 2 }}>{a.detay}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="cmd-card" style={{ borderColor: '#f5c86b' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3 style={{ margin: 0, color: '#fde68a' }}>⚖️ Otonom Web Kararı</h3>
                    <button className="cmd-btn gold" onClick={() => onSpeak?.(waRes.konusma || waRes.karar)}>🔊 Kararı Dinle</button>
                  </div>
                  <p style={{ lineHeight: 1.55, color: '#e0f2fe' }}>{waRes.ozet}</p>
                  {waRes.tablo.length > 0 && (
                    <div style={{ overflowX: 'auto', marginTop: 10 }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid rgba(94,242,255,0.3)', color: '#7dd3fc', textAlign: 'left' }}>
                            <th style={{ padding: 8 }}>Seçenek</th>
                            <th style={{ padding: 8 }}>Artı</th>
                            <th style={{ padding: 8 }}>Eksi / Dikkat</th>
                            <th style={{ padding: 8 }}>Puan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {waRes.tablo.map((row, i) => (
                            <tr key={i} style={{ borderBottom: '1px solid rgba(148,163,184,0.16)' }}>
                              <td style={{ padding: 8, fontWeight: 700 }}>{row.secenek}</td>
                              <td style={{ padding: 8, color: '#bbf7d0' }}>{row.arti}</td>
                              <td style={{ padding: 8, color: '#fecaca' }}>{row.eksi}</td>
                              <td style={{ padding: 8, color: '#fde68a', fontWeight: 700 }}>{row.puan}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: 'rgba(245,200,107,0.12)', border: '1px solid rgba(245,200,107,0.45)', color: '#fffbeb' }}>
                    <b>🎯 Kesin Öneri:</b> {waRes.karar}
                  </div>
                  {waRes.kaynaklar.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                      {waRes.kaynaklar.map((k, i) => (
                        <a key={i} className="cmd-btn" style={{ fontSize: 11.5, textDecoration: 'none' }} href={k.url} target="_blank" rel="noreferrer">
                          🔗 {k.baslik.slice(0, 34)}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
