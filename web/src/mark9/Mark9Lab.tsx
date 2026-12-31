// 🚀 STARK MARK IX — İNOVASYON LABORATUVARI
//  1) 🛠️ AI 3B CAD Parça Tasarımcısı (.STL 3B Yazıcı Çıktısı)
//  2) 🐙 GitHub & ▶️ YouTube Canlı Teknoloji Araştırma Radarı + Video Özetleyici
//  3) ⚡ Sıfır Gecikmeli Hızlı Araçlar (Çoklu Zamanlayıcı, Bilimsel Hesap & Canlı Kur/Birim Dönüştürücü)
//  4) 🧠 Otonom Hafıza & Proaktif Stark Öneri Motoru
import { useEffect, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { CadViewer3D, exportCadPartsToStl, type CadPartSpec } from './CadViewer3D';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type Mark9Tab = 'cad' | 'radar' | 'tools' | 'memory';

interface CadDesign {
  id: string;
  ad: string;
  istek: string;
  ozet: string;
  malzeme: string;
  boyutMm: { w: number; h: number; d: number };
  tahminiBaskiDk: number;
  agirlikGr: number;
  montajAdimlari: string[];
  parcalar: CadPartSpec[];
  konusma: string;
  tarih: string;
}

interface RadarResult {
  konu: string;
  repolar: { ad: string; aciklama: string; yildiz: number; fork: number; dil: string; url: string; konular: string[]; guncelleme: string }[];
  videolar: { id: string; baslik: string; kanal: string; sure: string; url: string }[];
  ozet: string;
  oneCikanFikirler: string[];
  mimariOneri: string;
  konusma: string;
}

interface YtSummary {
  id: string;
  baslik: string;
  kanal: string;
  url: string;
  ozet: string;
  anaNoktalar: string[];
  konusma: string;
}

interface ProactiveData {
  profil: string;
  hafiza: { id: string; text: string; at: string }[];
  baglam: { saat: string; hava: string; kurlar: string; acikGorevler: string[]; etkinlikler: string[]; hafizaSayisi: number };
  oneriler: { baslik: string; detay: string; komut: string; oncelik: 'yuksek' | 'orta' | 'dusuk' }[];
  konusma: string;
}

interface QuickTimer {
  id: string;
  ad: string;
  kalanSn: number;
  toplamSn: number;
  aktif: boolean;
}

const CAD_PRESETS = [
  'Samsung Galaxy Tab S12 Ultra için açılı masa standı',
  'Mekanik 3 dişlili gezegen çark düzeneği',
  'Iron Man Ark Reaktörü masaüstü standı ve kutusu',
  'Masaüstü telefon tutucu + kalemlik organizer',
  '4 motorlu mini FPV drone gövdesi',
];

const RADAR_PRESETS = [
  'real life jarvis ai voice agent',
  'three.js holographic shader effects',
  'esp32 smart home automation',
  'local llm android agent',
];

function playTimerBeep() {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = 1040 + i * 180;
      g.gain.setValueAtTime(0.28, ctx.currentTime + i * 0.28);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.28 + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.28);
      osc.stop(ctx.currentTime + i * 0.28 + 0.25);
    }
    setTimeout(() => { ctx.close().catch(() => {}); }, 1200);
  } catch {}
}

export default function Mark9Lab({
  initialTab = 'cad',
  onClose,
  onSpeak,
  onSendChat,
}: {
  initialTab?: Mark9Tab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
  onSendChat?: (text: string) => void;
}) {
  const [tab, setTab] = useState<Mark9Tab>(initialTab);
  const [err, setErr] = useState('');

  // ── 1) 🛠️ 3B CAD TASARIMCISI ──
  const [cadInput, setCadInput] = useState('');
  const [cadBusy, setCadBusy] = useState(false);
  const [cadList, setCadList] = useState<CadDesign[]>([]);
  const [activeCad, setActiveCad] = useState<CadDesign | null>(null);
  const [cadExplode, setCadExplode] = useState(0);
  const [cadWire, setCadWire] = useState(false);

  // ── 2) 🐙 GITHUB & ▶️ YOUTUBE RADAR ──
  const [radQuery, setRadQuery] = useState('');
  const [radBusy, setRadBusy] = useState(false);
  const [radOut, setRadOut] = useState<RadarResult | null>(null);
  const [ytInput, setYtInput] = useState('');
  const [ytBusy, setYtBusy] = useState(false);
  const [ytOut, setYtOut] = useState<YtSummary | null>(null);

  // ── 3) ⚡ HIZLI ARAÇLAR (Zamanlayıcı + Bilimsel Hesap) ──
  const [calcExpr, setCalcExpr] = useState('150 usd to tl');
  const [calcOut, setCalcOut] = useState<{ sonuc: string; tip: string; kaynak?: string } | null>(null);
  const [calcBusy, setCalcBusy] = useState(false);
  const [timers, setTimers] = useState<QuickTimer[]>([]);
  const [tAd, setTAd] = useState('Odak Oturumu');
  const [tDk, setTDk] = useState(5);

  // ── 4) 🧠 PROAKTİF HAFIZA & BEYİN ──
  const [memData, setMemData] = useState<ProactiveData | null>(null);
  const [memBusy, setMemBusy] = useState(false);
  const [newMem, setNewMem] = useState('');

  useEffect(() => {
    setErr('');
    if (tab === 'cad') {
      fetch('/api/cad', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => {
          if (d?.ok) {
            setCadList(d.tasarimlar || []);
            if (!activeCad && d.tasarimlar?.[0]) setActiveCad(d.tasarimlar[0]);
          }
        })
        .catch(() => {});
    }
    if (tab === 'memory' && !memData) void loadProactive();
  }, [tab]);

  // Canlı geri sayım sayacı
  useEffect(() => {
    const id = window.setInterval(() => {
      setTimers(prev =>
        prev.map(t => {
          if (!t.aktif || t.kalanSn <= 0) return t;
          const next = t.kalanSn - 1;
          if (next === 0) {
            playTimerBeep();
            onSpeak?.(`${t.ad} süresi doldu efendim!`);
            return { ...t, kalanSn: 0, aktif: false };
          }
          return { ...t, kalanSn: next };
        }),
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [onSpeak]);

  // ── CAD Handlers ──
  const runCad = async (override?: string) => {
    const istek = (override ?? cadInput).trim();
    if (!istek) return setErr('Tasarlanacak 3B parçayı tarif edin.');
    setErr('');
    setCadInput(istek);
    setCadBusy(true);
    try {
      const r = await fetch('/api/cad/design', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ istek }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Tasarım üretilemedi.');
      setActiveCad(d.tasarim);
      setCadList(d.tasarimlar || []);
      setCadExplode(0);
      if (d.tasarim?.konusma) onSpeak?.(d.tasarim.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setCadBusy(false);
    }
  };

  const deleteCad = async (id: string) => {
    const r = await fetch(`/api/cad/${id}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) {
      setCadList(d.tasarimlar || []);
      if (activeCad?.id === id) setActiveCad(d.tasarimlar?.[0] || null);
    }
  };

  // ── Radar & YouTube Handlers ──
  const runRadar = async (override?: string) => {
    const konu = (override ?? radQuery).trim();
    if (!konu) return setErr('Araştırma konusu yazın.');
    setErr('');
    setRadQuery(konu);
    setRadBusy(true);
    try {
      const r = await fetch('/api/research/tech', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ konu }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Araştırma başarısız.');
      setRadOut(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setRadBusy(false);
    }
  };

  const runYoutubeSummary = async (override?: string) => {
    const girdi = (override ?? ytInput).trim();
    if (!girdi) return setErr('YouTube linki veya video başlığı girin.');
    setErr('');
    setYtInput(girdi);
    setYtBusy(true);
    try {
      const r = await fetch('/api/research/youtube', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ girdi }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Video özetlenemedi.');
      setYtOut(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setYtBusy(false);
    }
  };

  // ── Calc & Timer Handlers ──
  const runCalc = async (override?: string) => {
    const ifade = (override ?? calcExpr).trim();
    if (!ifade) return;
    setErr('');
    setCalcExpr(ifade);
    setCalcBusy(true);
    try {
      const r = await fetch('/api/calc', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ ifade }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Hesaplanamadı.');
      setCalcOut(d);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setCalcBusy(false);
    }
  };

  const addTimer = (ad: string, dk: number) => {
    const sn = Math.max(10, Math.round(dk * 60));
    setTimers(prev => [{ id: `tm_${Date.now()}`, ad: ad.trim() || 'Sayaç', kalanSn: sn, toplamSn: sn, aktif: true }, ...prev]);
  };

  // ── Proactive Memory Handlers ──
  const loadProactive = async () => {
    setMemBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/memory/proactive', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) setMemData(d);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setMemBusy(false);
    }
  };

  const addMem = async () => {
    if (!newMem.trim()) return;
    const r = await fetch('/api/memory/add', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ not: newMem }),
    });
    const d = await r.json();
    if (d?.ok) {
      setNewMem('');
      setMemData(prev => (prev ? { ...prev, hafiza: d.hafiza || [] } : prev));
    }
  };

  const delMem = async (id: string) => {
    const r = await fetch(`/api/memory/${id}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) setMemData(prev => (prev ? { ...prev, hafiza: d.hafiza || [] } : prev));
  };

  const exportBrain = () => {
    if (!memData) return;
    const blob = new Blob([JSON.stringify(memData, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `jarvis-hafiza-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Mark IX İnovasyon Laboratuvarı">
      <div className="cmd-header">
        <div className="cmd-title">🚀 STARK MARK IX · İNOVASYON LABORATUVARI</div>
        <button className="cmd-close" onClick={onClose}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'cad' ? 'active' : ''}`} onClick={() => setTab('cad')}>🛠️ 3B CAD Tasarımcı (.STL)</button>
        <button className={`cmd-tab ${tab === 'radar' ? 'active' : ''}`} onClick={() => setTab('radar')}>🐙 GitHub &amp; YouTube Radar</button>
        <button className={`cmd-tab ${tab === 'tools' ? 'active' : ''}`} onClick={() => setTab('tools')}>⚡ Hızlı Araçlar &amp; Hesap</button>
        <button className={`cmd-tab ${tab === 'memory' ? 'active' : ''}`} onClick={() => setTab('memory')}>🧠 Proaktif Hafıza</button>
      </div>

      <div className="cmd-body">
        {err && <div className="cmd-card" style={{ borderColor: '#f87171', color: '#fecaca' }}>⚠️ {err}</div>}

        {/* ═══ TAB 1: 🛠️ AI 3B CAD PARÇA TASARIMCISI (.STL) ═══ */}
        {tab === 'cad' && (
          <>
            <div className="cmd-card">
              <h3>🛠️ AI Parametrik 3B CAD Parça Tasarımcısı (3B Yazıcı .STL Çıktılı)</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  value={cadInput}
                  onChange={e => setCadInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && runCad()}
                  placeholder="Ne tasarlayayım? (ör. Tablet standı, dişli çark, drone gövdesi, telefon tutucu)"
                />
                <button className="cmd-btn primary" disabled={cadBusy} onClick={() => runCad()}>
                  {cadBusy ? '⚙️ 3B CAD çiziliyor...' : '🛠️ 3B Parça Tasarla'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {CAD_PRESETS.map((p, i) => (
                  <button key={i} className="cmd-btn" style={{ fontSize: 11.5 }} onClick={() => runCad(p)}>
                    ⚡ {p.slice(0, 36)}
                  </button>
                ))}
              </div>
            </div>

            {activeCad && (
              <>
                <div className="cmd-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>📐 {activeCad.ad}</h3>
                      <div style={{ fontSize: 12.5, color: '#94a3b8' }}>{activeCad.ozet}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className={`cmd-btn ${cadWire ? 'primary' : ''}`} onClick={() => setCadWire(v => !v)}>
                        {cadWire ? '🔩 Metal' : '📐 Blueprint'}
                      </button>
                      <button className="cmd-btn gold" onClick={() => exportCadPartsToStl(activeCad.parcalar, activeCad.ad)}>
                        ⬇ .STL İndir (3B Yazıcı)
                      </button>
                    </div>
                  </div>

                  <CadViewer3D parts={activeCad.parcalar} explode={cadExplode} wireframe={cadWire} />

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <span style={{ fontSize: 12, color: '#7dd3fc' }}>💥 Montaj Ayırma:</span>
                    <input type="range" min={0} max={1} step={0.01} value={cadExplode} onChange={e => setCadExplode(Number(e.target.value))} style={{ flex: 1 }} />
                    <b style={{ color: '#f5c86b' }}>%{Math.round(cadExplode * 100)}</b>
                  </div>

                  <div className="cmd-kpis" style={{ marginTop: 10 }}>
                    <div className="cmd-kpi"><span>Boyut (mm)</span><strong>{activeCad.boyutMm.w}×{activeCad.boyutMm.h}×{activeCad.boyutMm.d}</strong></div>
                    <div className="cmd-kpi"><span>Malzeme</span><strong style={{ fontSize: 13 }}>{activeCad.malzeme}</strong></div>
                    <div className="cmd-kpi"><span>Baskı / Ağırlık</span><strong>{activeCad.tahminiBaskiDk} dk · {activeCad.agirlikGr}g</strong></div>
                    <div className="cmd-kpi"><span>Bileşen</span><strong>{activeCad.parcalar.length} Parça</strong></div>
                  </div>

                  {activeCad.montajAdimlari.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div className="cmd-badge">🔧 Montaj Adımları</div>
                      <ol style={{ paddingLeft: 20, marginTop: 6, fontSize: 13 }}>
                        {activeCad.montajAdimlari.map((s, i) => <li key={i}>{s}</li>)}
                      </ol>
                    </div>
                  )}
                </div>
              </>
            )}

            {cadList.length > 0 && (
              <div className="cmd-card">
                <h3>📦 Kayıtlı 3B CAD Tasarımlarım ({cadList.length})</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {cadList.map(c => (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 9, background: activeCad?.id === c.id ? 'rgba(14,116,144,0.35)' : 'rgba(12,24,46,0.72)' }}>
                      <button onClick={() => { setActiveCad(c); setCadExplode(0); }} style={{ background: 'none', border: 'none', color: '#e2e8f0', textAlign: 'left', cursor: 'pointer', flex: 1 }}>
                        <b>{c.ad}</b> <small style={{ color: '#94a3b8' }}>({c.parcalar.length} parça · {c.boyutMm.w}×{c.boyutMm.h} mm)</small>
                      </button>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="cmd-btn gold" onClick={() => exportCadPartsToStl(c.parcalar, c.ad)}>⬇ STL</button>
                        <button className="cmd-btn" onClick={() => deleteCad(c.id)}>🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ TAB 2: 🐙 GITHUB & ▶️ YOUTUBE CANLI TEKNOLOJİ RADARI ═══ */}
        {tab === 'radar' && (
          <>
            <div className="cmd-form-grid">
              <div className="cmd-card">
                <h3>🐙 GitHub &amp; ▶️ YouTube Ar-Ge Radarı</h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1 }}
                    value={radQuery}
                    onChange={e => setRadQuery(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && runRadar()}
                    placeholder="Konu yaz (ör. jarvis ai assistant, three.js, esp32)"
                  />
                  <button className="cmd-btn primary" disabled={radBusy} onClick={() => runRadar()}>
                    {radBusy ? '⏳ Taranıyor...' : '🔍 Araştır'}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                  {RADAR_PRESETS.map((p, i) => (
                    <button key={i} className="cmd-btn" style={{ fontSize: 11 }} onClick={() => runRadar(p)}>⚡ {p}</button>
                  ))}
                </div>
              </div>

              <div className="cmd-card">
                <h3>▶️ YouTube Video Derin Özetleyici</h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1 }}
                    value={ytInput}
                    onChange={e => setYtInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && runYoutubeSummary()}
                    placeholder="YouTube linki yapıştır veya video başlığı yaz..."
                  />
                  <button className="cmd-btn gold" disabled={ytBusy} onClick={() => runYoutubeSummary()}>
                    {ytBusy ? '⏳...' : '📝 Özetle'}
                  </button>
                </div>
              </div>
            </div>

            {ytOut && (
              <div className="cmd-card" style={{ borderColor: '#f5c86b' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h3 style={{ margin: 0 }}>▶️ {ytOut.baslik}</h3>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="cmd-btn" onClick={() => onSpeak?.(ytOut.konusma || ytOut.ozet)}>🔊 Dinle</button>
                    <a className="cmd-btn gold" href={ytOut.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>↗ YouTube</a>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{ytOut.kanal}</div>
                <p style={{ lineHeight: 1.5, marginTop: 8 }}>{ytOut.ozet}</p>
                {ytOut.anaNoktalar.length > 0 && (
                  <ul style={{ paddingLeft: 18 }}>{ytOut.anaNoktalar.map((n, i) => <li key={i}>{n}</li>)}</ul>
                )}
              </div>
            )}

            {radOut && (
              <>
                <div className="cmd-card" style={{ borderColor: '#5ef2ff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3 style={{ margin: 0 }}>🧠 Ar-Ge Sentez Raporu · {radOut.konu}</h3>
                    <button className="cmd-btn" onClick={() => onSpeak?.(radOut.konusma || radOut.ozet)}>🔊 Sesli Brifing</button>
                  </div>
                  <p style={{ lineHeight: 1.55, color: '#e0f2fe' }}>{radOut.ozet}</p>
                  {radOut.oneCikanFikirler.length > 0 && (
                    <ul style={{ paddingLeft: 18 }}>{radOut.oneCikanFikirler.map((f, i) => <li key={i}>{f}</li>)}</ul>
                  )}
                  {radOut.mimariOneri && (
                    <div style={{ marginTop: 8, padding: 10, borderRadius: 10, background: 'rgba(14,116,144,0.22)', border: '1px solid rgba(94,242,255,0.35)', fontSize: 13 }}>
                      <b style={{ color: '#5ef2ff' }}>⚡ Mimari Öneri:</b> {radOut.mimariOneri}
                    </div>
                  )}
                </div>

                <div className="cmd-form-grid">
                  <div className="cmd-card">
                    <h3>🐙 En Popüler GitHub Repoları ({radOut.repolar.length})</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {radOut.repolar.map((r, i) => (
                        <div key={i} style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(12,24,44,0.75)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                            <a href={r.url} target="_blank" rel="noreferrer" style={{ color: '#7dd3fc', fontWeight: 700, textDecoration: 'none' }}>{r.ad}</a>
                            <span style={{ color: '#fde68a', fontSize: 12, whiteSpace: 'nowrap' }}>⭐ {r.yildiz.toLocaleString('tr-TR')}</span>
                          </div>
                          <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 3 }}>{r.aciklama}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{r.dil} · Güncelleme: {r.guncelleme}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="cmd-card">
                    <h3>▶️ İlgili YouTube Videoları ({radOut.videolar.length})</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {radOut.videolar.map((v, i) => (
                        <div key={i} style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(12,24,44,0.75)' }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{v.baslik}</div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 }}>
                            <small style={{ color: '#94a3b8' }}>{v.kanal} {v.sure ? `· ${v.sure}` : ''}</small>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button className="cmd-btn gold" style={{ fontSize: 11 }} onClick={() => runYoutubeSummary(v.url)}>📝 Özetle</button>
                              <a className="cmd-btn" style={{ fontSize: 11, textDecoration: 'none' }} href={v.url} target="_blank" rel="noreferrer">↗ İzle</a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* ═══ TAB 3: ⚡ SIFIR GECİKMELİ HIZLI ARAÇLAR & BİLİMSEL HESAP ═══ */}
        {tab === 'tools' && (
          <div className="cmd-form-grid">
            <div className="cmd-card">
              <h3>🧮 Sıfır Halüsinasyonlu Bilimsel Hesap &amp; Kur/Birim</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1 }}
                  value={calcExpr}
                  onChange={e => setCalcExpr(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && runCalc()}
                  placeholder='Ör: "sqrt(2025) + 14^2", "150 usd to tl", "32 c to f"'
                />
                <button className="cmd-btn primary" disabled={calcBusy} onClick={() => runCalc()}>Hesapla</button>
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                {['100 usd to tl', '500 eur to tl', 'sqrt(144) * pi', '100 km to mil', '25 c to f', '128 gb to mb'].map(ex => (
                  <button key={ex} className="cmd-btn" style={{ fontSize: 11.5 }} onClick={() => runCalc(ex)}>{ex}</button>
                ))}
              </div>
              {calcOut && (
                <div style={{ marginTop: 12, padding: 14, borderRadius: 12, background: 'rgba(6,24,42,0.85)', border: '1px solid #5ef2ff' }}>
                  <div style={{ fontSize: 11.5, color: '#7dd3fc', textTransform: 'uppercase' }}>{calcOut.tip} {calcOut.kaynak ? `· ${calcOut.kaynak}` : ''}</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#fff', marginTop: 4 }}>{calcOut.sonuc}</div>
                </div>
              )}
            </div>

            <div className="cmd-card">
              <h3>⏱️ Çoklu Hızlı Zamanlayıcı &amp; Pomodoro</h3>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input className="cmd-input" style={{ flex: 1 }} value={tAd} onChange={e => setTAd(e.target.value)} placeholder="Sayaç adı" />
                <input className="cmd-input" type="number" min={1} max={180} style={{ width: 72 }} value={tDk} onChange={e => setTDk(Number(e.target.value) || 1)} />
                <button className="cmd-btn gold" onClick={() => addTimer(tAd, tDk)}>+ Başlat</button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                <button className="cmd-btn" onClick={() => addTimer('Kahve / Çay', 3)}>☕ 3 dk</button>
                <button className="cmd-btn" onClick={() => addTimer('Kısa Mola', 5)}>🧘 5 dk</button>
                <button className="cmd-btn" onClick={() => addTimer('Pomodoro Ders', 25)}>🎯 25 dk</button>
                <button className="cmd-btn" onClick={() => addTimer('Derin Çalışma', 45)}>🔥 45 dk</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {timers.map(t => (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(12,24,46,0.78)', border: `1px solid ${t.kalanSn === 0 ? '#4ade80' : 'rgba(94,242,255,0.28)'}` }}>
                    <div>
                      <b>{t.ad}</b>
                      <div style={{ fontFamily: 'monospace', fontSize: 18, color: t.kalanSn === 0 ? '#4ade80' : '#5ef2ff' }}>
                        {Math.floor(t.kalanSn / 60)}:{String(t.kalanSn % 60).padStart(2, '0')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="cmd-btn" onClick={() => setTimers(p => p.map(x => x.id === t.id ? { ...x, aktif: !x.aktif } : x))}>
                        {t.aktif ? '⏸' : '▶'}
                      </button>
                      <button className="cmd-btn" onClick={() => setTimers(p => p.filter(x => x.id !== t.id))}>✕</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 4: 🧠 PROAKTİF HAFIZA & OTONOM ÖĞRENME ═══ */}
        {tab === 'memory' && (
          <>
            <div className="cmd-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h3 style={{ margin: 0 }}>✨ Proaktif Stark Öneri Motoru (Canlı Bağlam)</h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="cmd-btn primary" disabled={memBusy} onClick={loadProactive}>
                    {memBusy ? '⏳ Analiz...' : '↻ Yeniden Analiz Et'}
                  </button>
                  <button className="cmd-btn gold" onClick={exportBrain}>⬇ Beyin Yedeği (JSON)</button>
                </div>
              </div>
              {memData?.baglam && (
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12.5, color: '#7dd3fc', marginTop: 8 }}>
                  <span>🕒 {memData.baglam.saat}</span>
                  <span>🌤️ {memData.baglam.hava}</span>
                  <span>💱 {memData.baglam.kurlar}</span>
                  <span>🧠 {memData.hafiza.length} Uzun Dönem Hafıza</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginTop: 12 }}>
                {(memData?.oneriler || []).map((o, i) => (
                  <div key={i} className="cmd-card" style={{ marginBottom: 0, borderColor: o.oncelik === 'yuksek' ? '#f5c86b' : 'rgba(94,242,255,0.3)' }}>
                    <strong style={{ color: '#fde68a' }}>{o.baslik}</strong>
                    <p style={{ fontSize: 13, color: '#cbd5e1', margin: '6px 0 10px' }}>{o.detay}</p>
                    {onSendChat && o.komut && (
                      <button className="cmd-btn primary" style={{ fontSize: 12 }} onClick={() => onSendChat(o.komut)}>
                        ▶ "{o.komut}"
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="cmd-card">
              <h3>🧠 Jarvis Uzun Dönem Epizodik Hafızası (Otomatik Öğrenme Aktif)</h3>
              <p style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 0 }}>
                Sohbet sırasında hedeflerini, projelerini ve tercihlerini otomatik öğrenir. Buradan manuel not ekleyip silebilirsin:
              </p>
              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1 }}
                  value={newMem}
                  onChange={e => setNewMem(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addMem()}
                  placeholder="Jarvis'in hep hatırlamasını istediğin bir bilgi yaz..."
                />
                <button className="cmd-btn primary" onClick={addMem}>+ Hafızaya Ekle</button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                {(memData?.hafiza || []).map(m => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: 8, background: 'rgba(12,24,44,0.75)', fontSize: 13 }}>
                    <span>🧠 {m.text} <small style={{ color: '#94a3b8' }}>({m.at.slice(0, 10)})</small></span>
                    <button className="cmd-btn" onClick={() => delMem(m.id)}>✕</button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
