// 🌟 STARK MARK VII SUITE — 6 Yeni Benzersiz Sistem Tek Merkezde:
//  1) 🧠 3B İkinci Beyin (Nöral Hafıza Evreni + Çapraz Sentez)
//  2) 🎬 Stark Video & Fragman Stüdyosu (Canlı Canvas + Ses + WebM)
//  3) 🛡️ Stark Siber & Dolandırıcılık Kalkanı (Link + SMS + Görsel Adli Analiz)
//  4) 🧬 3B Canlı Bilim & Mühendislik Simülatörü (4 Gerçek Fizik Deneyi)
//  5) 🎭 Canlı Konuşma, Dil & Mülakat Koçu (Kamera Göz Teması + WPM + Karne)
//  6) 📡 Sinematik Stark Brifingi + Akıllı Nöbetçi Kurallar
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import '../command/command.css';
import './starkSuite.css';
import { Brain3DCanvas, type BrainEdgeItem, type BrainNodeItem } from './Brain3DCanvas';
import { PhysicsLab3D } from './PhysicsLab3D';
import { VideoStudioTab } from './VideoStudioTab';

export type Mark7Tab = 'brain' | 'video' | 'shield' | 'sim' | 'coach' | 'briefing';

interface ShieldReport {
  skor: number;
  karar: 'GÜVENLİ' | 'ŞÜPHELİ' | 'TEHLİKELİ';
  baslik: string;
  ozet: string;
  kontroller: { ad: string; durum: 'temiz' | 'uyari' | 'tehlike'; detay: string }[];
  kirmiziBayraklar: string[];
  tavsiye: string;
  yonlendirmeZinciri: string[];
  konusma: string;
}

interface CoachReport {
  genelPuan: number;
  akicilik: number;
  icerikGucu: number;
  ozguven: number;
  ozet: string;
  gucluYonler: string[];
  gelistirilecekler: string[];
  egzersizPlani: string[];
  konusma: string;
}

interface SentinelRule {
  id: string;
  ad: string;
  tip: 'kur' | 'hava' | 'github' | 'web';
  hedef: string;
  kosul: 'ustunde' | 'altinda' | 'icerir' | 'degisti';
  deger: string;
  aktif: boolean;
  sonDurum?: string;
  sonKontrol?: string;
  sonTetik?: string;
}

export default function StarkSuite({
  initialTab = 'brain',
  onClose,
  onSpeak,
}: {
  initialTab?: Mark7Tab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<Mark7Tab>(initialTab);

  // ── #1 3B İKİNCİ BEYİN ──
  const [nodes, setNodes] = useState<BrainNodeItem[]>([]);
  const [edges, setEdges] = useState<BrainEdgeItem[]>([]);
  const [selectedNode, setSelectedNode] = useState<BrainNodeItem | null>(null);
  const [hlIds, setHlIds] = useState<string[]>([]);
  const [brainQ, setBrainQ] = useState('');
  const [brainAns, setBrainAns] = useState<{ cevap: string; baglantiNotu: string; konusma: string } | null>(null);
  const [brainBusy, setBrainBusy] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');

  // ── #3 SİBER KALKAN ──
  const [shUrl, setShUrl] = useState('');
  const [shText, setShText] = useState('');
  const [shImg, setShImg] = useState('');
  const [shBusy, setShBusy] = useState(false);
  const [shErr, setShErr] = useState('');
  const [shRep, setShRep] = useState<ShieldReport | null>(null);
  const shFileRef = useRef<HTMLInputElement>(null);

  // ── #5 KONUŞMA & MÜLAKAT KOÇU ──
  const [coachMod, setCoachMod] = useState<'ingilizce' | 'mulakat' | 'munazara' | 'sinav'>('ingilizce');
  const [coachTopic, setCoachTopic] = useState('Teknoloji ve Gelecek');
  const [coachLog, setCoachLog] = useState<{ rol: 'user' | 'coach'; metin: string }[]>([]);
  const [coachInput, setCoachInput] = useState('');
  const [coachTip, setCoachTip] = useState('');
  const [coachBusy, setCoachBusy] = useState(false);
  const [coachReport, setCoachReport] = useState<CoachReport | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [eyePct, setEyePct] = useState(86);
  const [posturePct, setPosturePct] = useState(88);
  const [listening, setListening] = useState(false);
  const coachStartRef = useRef<number>(Date.now());
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // ── #6 STARK BRİFİNGİ & NÖBETÇİLER ──
  const [briefing, setBriefing] = useState<{
    selam: string;
    metin: string;
    kartlar: { ikon: string; k: string; v: string }[];
    mansetler: string[];
  } | null>(null);
  const [briefBusy, setBriefBusy] = useState(false);
  const [rules, setRules] = useState<SentinelRule[]>([]);
  const [checkMsg, setCheckMsg] = useState('');
  const [ruleForm, setRuleForm] = useState<{ ad: string; tip: SentinelRule['tip']; hedef: string; kosul: SentinelRule['kosul']; deger: string }>({
    ad: 'Dolar Alarmı',
    tip: 'kur',
    hedef: 'USD',
    kosul: 'ustunde',
    deger: '45',
  });

  // İkinci Beyin yükle
  const loadBrain = async () => {
    try {
      const r = await fetch('/api/brain/graph', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) {
        setNodes(d.dugumler || []);
        setEdges(d.baglantilar || []);
      }
    } catch {}
  };

  const loadRules = async () => {
    try {
      const r = await fetch('/api/sentinel/rules', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok && Array.isArray(d.kurallar)) setRules(d.kurallar);
    } catch {}
  };

  useEffect(() => {
    if (tab === 'brain') void loadBrain();
    if (tab === 'briefing') {
      void loadRules();
      if (!briefing) void loadBriefing(false);
    }
  }, [tab]);

  // Kamera durdurma temizliği
  const stopCam = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCamOn(false);
  };
  useEffect(() => () => stopCam(), []);

  // Kamera canlı göz teması / duruş tahmini
  useEffect(() => {
    if (!camOn) return;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let samples = 0;
    let centered = 0;
    let stable = 0;
    let prevCx = 0.5;
    const id = setInterval(() => {
      const v = videoRef.current;
      if (!v || !ctx || v.readyState < 2) return;
      ctx.drawImage(v, 0, 0, 64, 48);
      const data = ctx.getImageData(0, 0, 64, 48).data;
      let sumX = 0;
      let sumY = 0;
      let weight = 0;
      for (let y = 6; y < 40; y++) {
        for (let x = 10; x < 54; x++) {
          const i = (y * 64 + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Cilt/aydınlık yüz bölgesi ağırlığı
          if (r > 65 && g > 45 && r > b && (r - b) > 12) {
            sumX += x;
            sumY += y;
            weight++;
          }
        }
      }
      samples++;
      if (weight > 20) {
        const cx = sumX / weight / 64;
        const cy = sumY / weight / 48;
        if (Math.abs(cx - 0.5) < 0.22 && cy > 0.2 && cy < 0.72) centered++;
        if (Math.abs(cx - prevCx) < 0.08) stable++;
        prevCx = cx;
        setEyePct(Math.round((centered / samples) * 100));
        setPosturePct(Math.round((stable / samples) * 100));
      }
    }, 650);
    return () => clearInterval(id);
  }, [camOn]);

  const toggleCam = async () => {
    if (camOn) { stopCam(); return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 320, height: 240 }, audio: false });
      streamRef.current = st;
      setCamOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = st;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {}
  };

  // #1 İkinci Beyin aksiyonları
  const addBrainNote = async () => {
    if (!newTitle.trim() && !newBody.trim()) return;
    const r = await fetch('/api/brain/add', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ baslik: newTitle.trim(), icerik: newBody.trim() }),
    });
    const d = await r.json();
    if (d?.ok) {
      setNodes(d.dugumler || []);
      setEdges(d.baglantilar || []);
      setNewTitle('');
      setNewBody('');
    }
  };

  const deleteBrainNote = async (id: string) => {
    const r = await fetch(`/api/brain/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) {
      setNodes(d.dugumler || []);
      setEdges(d.baglantilar || []);
      setSelectedNode(null);
    }
  };

  const queryBrain = async () => {
    if (!brainQ.trim() || brainBusy) return;
    setBrainBusy(true);
    try {
      const r = await fetch('/api/brain/query', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ soru: brainQ.trim() }),
      });
      const d = await r.json();
      if (d?.ok) {
        setHlIds(d.ilgiliIdler || []);
        setBrainAns({ cevap: d.cevap, baglantiNotu: d.baglantiNotu, konusma: d.konusma });
      }
    } finally {
      setBrainBusy(false);
    }
  };

  // #3 Siber Kalkan aksiyonları
  const onShieldFile = (f?: File | null) => {
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => setShImg(String(fr.result || ''));
    fr.readAsDataURL(f);
  };

  const runShield = async () => {
    if (shBusy || (!shUrl.trim() && !shText.trim() && !shImg)) return;
    setShBusy(true);
    setShErr('');
    try {
      const r = await fetch('/api/shield/scan', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: shUrl.trim(), metin: shText.trim(), imageBase64: shImg || undefined }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setShRep(d.rapor);
    } catch (e: any) {
      setShErr(String(e?.message || e));
    } finally {
      setShBusy(false);
    }
  };

  // #5 Koç aksiyonları
  const userWords = coachLog.filter(m => m.rol === 'user').map(m => m.metin).join(' ');
  const wordCount = userWords.trim() ? userWords.trim().split(/\s+/).length : 0;
  const elapsedMin = Math.max(0.25, (Date.now() - coachStartRef.current) / 60_000);
  const wpm = Math.round(wordCount / elapsedMin);
  const fillerCount = (userWords.toLocaleLowerCase('tr').match(/\b(şey|eee+|ııı+|yani|hani|um+|uh+|like)\b/g) || []).length;

  const sendCoachMsg = async (textOverride?: string) => {
    const mesaj = (textOverride ?? coachInput).trim();
    if (!mesaj || coachBusy) return;
    if (!coachLog.length) coachStartRef.current = Date.now();
    const nextLog = [...coachLog, { rol: 'user' as const, metin: mesaj }];
    setCoachLog(nextLog);
    setCoachInput('');
    setCoachBusy(true);
    try {
      const r = await fetch('/api/coach/turn', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ mod: coachMod, konu: coachTopic, gecmis: coachLog, mesaj }),
      });
      const d = await r.json();
      if (d?.ok && d.yanit) {
        setCoachLog([...nextLog, { rol: 'coach', metin: d.yanit }]);
        if (d.ipucu) setCoachTip(d.ipucu);
        onSpeak?.(d.yanit);
      }
    } finally {
      setCoachBusy(false);
    }
  };

  const startVoiceInput = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = coachMod === 'ingilizce' ? 'en-US' : 'tr-TR';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e: any) => {
      const txt = e?.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (txt) void sendCoachMsg(txt);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const finishCoachSession = async () => {
    if (!coachLog.length || coachBusy) return;
    setCoachBusy(true);
    try {
      const r = await fetch('/api/coach/report', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mod: coachMod,
          konu: coachTopic,
          gecmis: coachLog,
          telemetri: {
            wpm,
            dolguSayisi: fillerCount,
            gozTemasiYuzde: camOn ? eyePct : 80,
            durusYuzde: camOn ? posturePct : 82,
            toplamSureSn: Math.round((Date.now() - coachStartRef.current) / 1000),
          },
        }),
      });
      const d = await r.json();
      if (d?.ok && d.karne) {
        setCoachReport(d.karne);
        onSpeak?.(d.karne.konusma);
      }
    } finally {
      setCoachBusy(false);
    }
  };

  // #6 Brifing & Nöbetçiler aksiyonları
  const loadBriefing = async (speakNow: boolean) => {
    setBriefBusy(true);
    try {
      const r = await fetch('/api/briefing/stark', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) {
        setBriefing(d);
        if (speakNow && d.metin) onSpeak?.(d.metin);
      }
    } finally {
      setBriefBusy(false);
    }
  };

  const addRule = async () => {
    if (!ruleForm.ad.trim() || !ruleForm.hedef.trim()) return;
    const r = await fetch('/api/sentinel/rules', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(ruleForm),
    });
    const d = await r.json();
    if (d?.ok) setRules(d.kurallar || []);
  };

  const delRule = async (id: string) => {
    const r = await fetch(`/api/sentinel/rules/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) setRules(d.kurallar || []);
  };

  const scanRulesNow = async () => {
    setCheckMsg('⏳ Tüm nöbetçi kurallar canlı taranıyor…');
    const r = await fetch('/api/sentinel/check', { method: 'POST', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) {
      setRules(d.kurallar || []);
      if (d.tetiklenenler?.length) {
        const msg = d.tetiklenenler.map((t: any) => t.mesaj).join(' · ');
        setCheckMsg(`🚨 Tetiklenen: ${msg}`);
        onSpeak?.(msg);
      } else {
        setCheckMsg(`✓ ${d.kontrolEdilen} kural tarandı — eşik aşımı yok.`);
      }
    }
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Mark VII Suite">
      <div className="cmd-header">
        <div className="cmd-brand">
          <div className="cmd-logo">🌟</div>
          <div>
            <div className="cmd-title">STARK MARK VII SUITE</div>
            <div className="cmd-sub">3B İkinci Beyin · Video Stüdyosu · Siber Kalkan · 3B Fizik Lab · Canlı Koç · Brifing &amp; Nöbetçi</div>
          </div>
        </div>
        <button className="cmd-close" onClick={() => { stopCam(); onClose(); }}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'brain' ? 'active' : ''}`} onClick={() => setTab('brain')}>🧠 3B İkinci Beyin</button>
        <button className={`cmd-tab ${tab === 'video' ? 'active' : ''}`} onClick={() => setTab('video')}>🎬 Video Stüdyosu</button>
        <button className={`cmd-tab ${tab === 'shield' ? 'active' : ''}`} onClick={() => setTab('shield')}>🛡️ Siber Kalkan</button>
        <button className={`cmd-tab ${tab === 'sim' ? 'active' : ''}`} onClick={() => setTab('sim')}>🧬 3B Fizik Lab</button>
        <button className={`cmd-tab ${tab === 'coach' ? 'active' : ''}`} onClick={() => setTab('coach')}>🎭 Canlı Koç</button>
        <button className={`cmd-tab ${tab === 'briefing' ? 'active' : ''}`} onClick={() => setTab('briefing')}>📡 Brifing &amp; Nöbetçi</button>
      </div>

      <div className="cmd-body">
        {/* ═══ 1) 3B İKİNCİ BEYİN ═══ */}
        {tab === 'brain' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>🧠 3B Kişisel Nöral Hafıza Evreni ({nodes.length} Düğüm · {edges.length} Sinaps)</span>
                <span className="cmd-badge cyan">Sürükle Döndür · Düğüme Dokun</span>
              </div>
              <div className="cmd-row" style={{ marginBottom: 10 }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder="İkinci beynine sor: ör. 'Notlarım ve raporlarımdaki ortak teknoloji fikirlerini birleştir'..."
                  value={brainQ}
                  onChange={e => setBrainQ(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && queryBrain()}
                />
                <button className="cmd-btn" disabled={brainBusy || !brainQ.trim()} onClick={queryBrain}>
                  {brainBusy ? '⏳ Taranıyor…' : '✨ Çapraz Sentez'}
                </button>
              </div>
              <Brain3DCanvas
                nodes={nodes}
                edges={edges}
                highlightedIds={hlIds}
                selectedId={selectedNode?.id || null}
                onSelect={n => setSelectedNode(n)}
              />
            </div>

            {brainAns && (
              <div className="cmd-card cyan">
                <div className="cmd-section-title">
                  <span>✨ Nöral Ağ Sentezi ({hlIds.length} Parlayan Düğüm)</span>
                  <button className="cmd-btn ghost sm" onClick={() => onSpeak?.(brainAns.konusma)}>🔊 Dinle</button>
                </div>
                <p style={{ margin: '0 0 8px', fontSize: 14, lineHeight: 1.55 }}>{brainAns.cevap}</p>
                <div className="cmd-badge">{brainAns.baglantiNotu}</div>
              </div>
            )}

            <div className="cmd-two-col">
              <div className="cmd-card">
                <div className="cmd-section-title"><span>+ Yeni Bilgi Düğümü Ekle</span></div>
                <input className="cmd-input" style={{ marginBottom: 8 }} placeholder="Başlık (ör. Yatırım Stratejim, Ders Notu...)" value={newTitle} onChange={e => setNewTitle(e.target.value)} />
                <textarea className="cmd-textarea" placeholder="Not, özet, fikir veya belge metni..." value={newBody} onChange={e => setNewBody(e.target.value)} />
                <button className="cmd-btn sm" style={{ marginTop: 8 }} onClick={addBrainNote}>🧠 Evrene Ekle</button>
              </div>

              <div className="cmd-card">
                <div className="cmd-section-title"><span>🔍 Seçili Düğüm Detayı</span></div>
                {selectedNode ? (
                  <>
                    <div className="cmd-row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong style={{ color: '#fff4d6', fontSize: 15 }}>{selectedNode.baslik}</strong>
                      <span className="cmd-badge cyan">{selectedNode.kategori.toUpperCase()}</span>
                    </div>
                    <p style={{ fontSize: 13.5, lineHeight: 1.5, color: '#dbe6f5', whiteSpace: 'pre-wrap' }}>{selectedNode.icerik}</p>
                    <div className="cmd-chips">
                      {selectedNode.etiketler.map((t, i) => <span key={i} className="cmd-badge">#{t}</span>)}
                    </div>
                    {selectedNode.silinebilir && (
                      <button className="cmd-btn danger sm" style={{ marginTop: 10 }} onClick={() => deleteBrainNote(selectedNode.id)}>Sil</button>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: 13, color: '#94a3b8' }}>3B yıldız ağındaki herhangi bir düğüme dokunarak içeriğini ve bağlantılarını inceleyebilirsin.</div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ═══ 2) VİDEO STÜDYOSU ═══ */}
        {tab === 'video' && <VideoStudioTab />}

        {/* ═══ 3) SİBER & DOLANDIRICILIK KALKANI ═══ */}
        {tab === 'shield' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>🛡️ Stark Siber &amp; Dolandırıcılık Kalkanı (Adli Analiz)</span>
                <span className="cmd-badge ok">Link Otopsi + Görsel Sahtecilik</span>
              </div>
              <input
                className="cmd-input"
                style={{ marginBottom: 9 }}
                placeholder="Şüpheli link yapıştır (ör. https://bit.ly/... veya kargo/banka bağlantısı)"
                value={shUrl}
                onChange={e => setShUrl(e.target.value)}
              />
              <textarea
                className="cmd-textarea"
                placeholder="Şüpheli SMS, WhatsApp mesajı veya ilan metnini yapıştır..."
                value={shText}
                onChange={e => setShText(e.target.value)}
              />
              <div className="cmd-row" style={{ marginTop: 10 }}>
                <input ref={shFileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => onShieldFile(e.target.files?.[0])} />
                <button className="cmd-btn secondary sm" onClick={() => shFileRef.current?.click()}>📸 Dekont / Ekran Görüntüsü / İlan Yükle</button>
                {shImg && <img src={shImg} alt="Analiz görseli" className="cmd-img-thumb" />}
                <button className="cmd-btn" disabled={shBusy} onClick={runShield}>
                  {shBusy ? '🔍 Adli Tarama Yapılıyor…' : '🛡️ Tehlike Taraması Başlat'}
                </button>
              </div>
            </div>

            {shErr && <div className="cmd-error">⚠ {shErr}</div>}

            {shRep && (
              <div className="cmd-card">
                <div className="m7-risk-meter">
                  <div className={`m7-risk-ring ${shRep.skor >= 65 ? 'danger' : shRep.skor >= 30 ? 'warn' : ''}`}>
                    {shRep.skor}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="cmd-row" style={{ gap: 8, marginBottom: 4 }}>
                      <span className={`cmd-badge ${shRep.skor >= 65 ? 'err' : shRep.skor >= 30 ? 'warn' : 'ok'}`}>{shRep.karar}</span>
                      <strong style={{ fontSize: 17, color: '#fff4d6' }}>{shRep.baslik}</strong>
                      <button className="cmd-btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => onSpeak?.(shRep.konusma)}>🔊 Sesli Uyarı</button>
                    </div>
                    <p style={{ margin: 0, fontSize: 13.5, color: '#dbe6f5', lineHeight: 1.5 }}>{shRep.ozet}</p>
                  </div>
                </div>

                {shRep.kirmiziBayraklar.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div className="cmd-section-title"><span>🚩 Kırmızı Bayraklar</span></div>
                    <ul className="cmd-list">{shRep.kirmiziBayraklar.map((b, i) => <li key={i}>{b}</li>)}</ul>
                  </div>
                )}

                {shRep.kontroller.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div className="cmd-section-title"><span>🔬 Adli Teknik Kontroller</span></div>
                    {shRep.kontroller.map((c, i) => (
                      <div key={i} className="cmd-event-item">
                        <span className={`cmd-badge ${c.durum === 'tehlike' ? 'err' : c.durum === 'uyari' ? 'warn' : 'ok'}`} style={{ marginRight: 8 }}>
                          {c.durum.toUpperCase()}
                        </span>
                        <strong>{c.ad}:</strong> <span style={{ color: '#cbd5e1', fontSize: 13 }}>{c.detay}</span>
                      </div>
                    ))}
                  </div>
                )}

                {shRep.yonlendirmeZinciri.length > 1 && (
                  <div style={{ marginBottom: 12 }}>
                    <div className="cmd-section-title"><span>🔗 Yönlendirme Zinciri</span></div>
                    <pre className="cmd-code">{shRep.yonlendirmeZinciri.join('\n  ↳ ')}</pre>
                  </div>
                )}

                <div style={{ padding: '10px 13px', borderRadius: 10, background: 'rgba(94,242,255,0.08)', border: '1px solid rgba(94,242,255,0.3)', fontSize: 13.5 }}>
                  <strong>💡 Tavsiye:</strong> {shRep.tavsiye}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ 4) 3B BİLİM & MÜHENDİSLİK SİMÜLATÖRÜ ═══ */}
        {tab === 'sim' && <PhysicsLab3D />}

        {/* ═══ 5) CANLI KONUŞMA, DİL & MÜLAKAT KOÇU ═══ */}
        {tab === 'coach' && (
          <>
            <div className="cmd-card cyan">
              <div className="cmd-section-title">
                <span>🎭 Canlı Konuşma, Dil &amp; Mülakat Koçu</span>
                <div className="cmd-row" style={{ gap: 6 }}>
                  <span className="cmd-badge">{wpm} kelime/dk</span>
                  <span className="cmd-badge warn">Dolgu: {fillerCount}</span>
                  <button className="cmd-btn secondary sm" onClick={toggleCam}>{camOn ? '📷 Kamerayı Kapat' : '📷 Göz Teması Kamerasını Aç'}</button>
                  <button className="cmd-btn sm" disabled={!coachLog.length || coachBusy} onClick={finishCoachSession}>📊 Karne Çıkar</button>
                </div>
              </div>
              <div className="cmd-row">
                <select className="cmd-select" style={{ width: 200 }} value={coachMod} onChange={e => setCoachMod(e.target.value as any)}>
                  <option value="ingilizce">🇬🇧 İngilizce Pratik Koçu</option>
                  <option value="mulakat">💼 İş / Teknik Mülakat</option>
                  <option value="munazara">⚔️ Münazara Arenası</option>
                  <option value="sinav">🎓 Sözlü Sınav Hocası</option>
                </select>
                <input className="cmd-input" style={{ flex: 1, minWidth: 200 }} value={coachTopic} onChange={e => setCoachTopic(e.target.value)} placeholder="Konu veya pozisyon..." />
              </div>
            </div>

            <div className={camOn ? 'm7-coach-grid' : ''}>
              {camOn && (
                <div className="m7-cam-box">
                  <video ref={videoRef} playsInline muted />
                  <div className="m7-cam-hud">
                    <span>👁 Göz: %{eyePct}</span>
                    <span>🧍 Duruş: %{posturePct}</span>
                  </div>
                </div>
              )}

              <div className="cmd-card">
                <div className="m7-chat-log">
                  {coachLog.length === 0 && (
                    <div style={{ fontSize: 13, color: '#94a3b8' }}>
                      Konuşmaya başlamak için mikrofona bas veya aşağıya ilk cümleni yaz. Koçun anında sesli cevap verecek.
                    </div>
                  )}
                  {coachLog.map((m, i) => (
                    <div key={i} className={`m7-bubble ${m.rol}`}>{m.metin}</div>
                  ))}
                </div>

                {coachTip && <div className="cmd-badge ok" style={{ marginBottom: 10 }}>💡 Anlık İpucu: {coachTip}</div>}

                <div className="cmd-row">
                  <button className={`cmd-btn secondary sm ${listening ? '' : 'ghost'}`} onClick={startVoiceInput}>
                    {listening ? '🔴 Dinliyor…' : '🎙 Konuş'}
                  </button>
                  <input
                    className="cmd-input"
                    style={{ flex: 1, minWidth: 180 }}
                    placeholder={coachMod === 'ingilizce' ? 'Speak or type in English...' : 'Cevabını yaz veya mikrofondan konuş...'}
                    value={coachInput}
                    onChange={e => setCoachInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && sendCoachMsg()}
                  />
                  <button className="cmd-btn" disabled={coachBusy || !coachInput.trim()} onClick={() => sendCoachMsg()}>Gönder</button>
                </div>
              </div>
            </div>

            {coachReport && (
              <div className="cmd-card gold">
                <div className="cmd-section-title">
                  <span>🏆 PERFORMANS KARNESİ</span>
                  <span className="cmd-badge ok">Genel Puan: {coachReport.genelPuan}/100</span>
                </div>
                <div className="cmd-kpis">
                  <div className="cmd-kpi"><div className="cmd-kpi-k">GENEL</div><div className="cmd-kpi-v">{coachReport.genelPuan}</div></div>
                  <div className="cmd-kpi"><div className="cmd-kpi-k">AKICILIK</div><div className="cmd-kpi-v">{coachReport.akicilik}</div></div>
                  <div className="cmd-kpi"><div className="cmd-kpi-k">İÇERİK</div><div className="cmd-kpi-v">{coachReport.icerikGucu}</div></div>
                  <div className="cmd-kpi"><div className="cmd-kpi-k">ÖZGÜVEN</div><div className="cmd-kpi-v">{coachReport.ozguven}</div></div>
                </div>
                <p style={{ fontSize: 14, lineHeight: 1.55 }}>{coachReport.ozet}</p>
                <div className="cmd-two-col">
                  <div>
                    <div className="cmd-section-title"><span>✓ Güçlü Yönler</span></div>
                    <ul className="cmd-list">{coachReport.gucluYonler.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </div>
                  <div>
                    <div className="cmd-section-title"><span>🎯 Geliştirilecekler</span></div>
                    <ul className="cmd-list">{coachReport.gelistirilecekler.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ 6) SİNEMATİK STARK BRİFİNGİ & AKILLI NÖBETÇİLER ═══ */}
        {tab === 'briefing' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>📡 Sinematik "Günaydın Efendim" Stark Brifingi</span>
                <div className="cmd-row" style={{ gap: 6 }}>
                  <button className="cmd-btn sm" disabled={briefBusy} onClick={() => loadBriefing(true)}>
                    {briefBusy ? '⏳ Hazırlanıyor…' : '🔊 Sinematik Brifingi Başlat'}
                  </button>
                </div>
              </div>
              {briefing ? (
                <>
                  <h2 style={{ margin: '4px 0 8px', color: '#fff4d6', fontSize: 21 }}>⚡ {briefing.selam}</h2>
                  <p style={{ fontSize: 14.5, lineHeight: 1.6, color: '#eef4ff' }}>{briefing.metin}</p>
                  <div className="cmd-kpis">
                    {briefing.kartlar.map((k, i) => (
                      <div key={i} className="cmd-kpi">
                        <div className="cmd-kpi-k">{k.ikon} {k.k}</div>
                        <div className="cmd-kpi-v" style={{ fontSize: 14.5 }}>{k.v}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>Brifing yükleniyor…</div>
              )}
            </div>

            <div className="cmd-card">
              <div className="cmd-section-title">
                <span>👁️ Akıllı Nöbetçi Kurallar (Her 5 Dk Arka Planda Otomatik Tarar)</span>
                <button className="cmd-btn secondary sm" onClick={scanRulesNow}>⚡ Şimdi Tara</button>
              </div>
              {checkMsg && <div style={{ marginBottom: 10, fontSize: 13, color: '#a5f3fc' }}>{checkMsg}</div>}
              <div className="cmd-form-grid" style={{ marginBottom: 12 }}>
                <input className="cmd-input" placeholder="Kural adı (ör. Dolar Alarmı)" value={ruleForm.ad} onChange={e => setRuleForm({ ...ruleForm, ad: e.target.value })} />
                <select className="cmd-select" value={ruleForm.tip} onChange={e => setRuleForm({ ...ruleForm, tip: e.target.value as any })}>
                  <option value="kur">💱 Döviz Kuru (USD/EUR/GBP)</option>
                  <option value="hava">🌦️ Hava Durumu (Şehir)</option>
                  <option value="github">🐙 GitHub Repo Değişikliği</option>
                  <option value="web">🌐 Web Sayfası / Fiyat Takibi</option>
                </select>
                <input className="cmd-input" placeholder="Hedef (USD, İzmir, https://...)" value={ruleForm.hedef} onChange={e => setRuleForm({ ...ruleForm, hedef: e.target.value })} />
                <select className="cmd-select" value={ruleForm.kosul} onChange={e => setRuleForm({ ...ruleForm, kosul: e.target.value as any })}>
                  <option value="ustunde">Üstüne çıkınca (&gt;=)</option>
                  <option value="altinda">Altına inince (&lt;=)</option>
                  <option value="icerir">İfade geçince (ör. yağmur, indirim)</option>
                  <option value="degisti">Değişiklik olunca</option>
                </select>
                <input className="cmd-input" placeholder="Eşik değer / kelime" value={ruleForm.deger} onChange={e => setRuleForm({ ...ruleForm, deger: e.target.value })} />
                <button className="cmd-btn" onClick={addRule}>+ Nöbetçi Kur</button>
              </div>

              {rules.length === 0 ? (
                <div style={{ fontSize: 13, color: '#94a3b8' }}>Henüz aktif nöbetçi kural yok. Yukarıdan kurduğunuz kurallar arka planda sürekli taranır ve tetiklenince Jarvis sizi sesli uyarır.</div>
              ) : (
                rules.map(r => (
                  <div key={r.id} className="cmd-event-item">
                    <div className="cmd-row" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <span className="cmd-badge cyan" style={{ marginRight: 8 }}>{r.tip.toUpperCase()}</span>
                        <strong>{r.ad}</strong>
                        <span style={{ marginLeft: 8, fontSize: 12.5, color: '#94a3b8' }}>({r.hedef} · {r.kosul} {r.deger})</span>
                      </div>
                      <button className="cmd-btn danger sm" onClick={() => delRule(r.id)}>Sil</button>
                    </div>
                    {r.sonDurum && (
                      <div style={{ fontSize: 12, color: '#86efac', marginTop: 4 }}>
                        Son ölçüm: {r.sonDurum} {r.sonKontrol ? `· ${new Date(r.sonKontrol).toLocaleTimeString('tr-TR')}` : ''}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
