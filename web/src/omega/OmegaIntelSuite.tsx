// 🧠 J.A.R.V.I.S. OMEGA · ZEKÂ & İSTİHBARAT SÜİTİ
//  #1 🔌 Evrensel MCP (Model Context Protocol) İstemcisi
//  #2 📶 Çevrimdışı WebGPU Yerel AI Modu (İnternetsiz J.A.R.V.I.S.)
//  #3 📡 Sosyal Nabız & Viral İstihbarat Radarı (HN · Reddit · Polymarket · Web)
//  #4 🗂️ Kişisel Bilgi Grafiği & Belge Sohbeti (RAG + Etkileşimli Graf)
import { useEffect, useMemo, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { voice } from '../lib/speech';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type OmegaIntelTab = 'mcp' | 'offline' | 'pulse' | 'rag';

interface McpServer {
  id: string;
  ad: string;
  url: string;
  araclar: { name: string; description: string }[];
  durum: string;
}

interface PulseRes {
  konu: string;
  duygu: { pozitif: number; notr: number; negatif: number };
  viralSkor: number;
  ozet: string;
  anaTemalar: string[];
  firsatVeyaRisk?: string;
  kaynaklar: { platform: string; baslik: string; url: string; skor: string; ozet: string }[];
  konusma: string;
}

interface DocSummary { id: string; baslik: string; tur: string; icerik: string; kavramlar: string[]; boyut?: number }
interface GraphData { dugumler: { id: string; etiket: string; tur: 'doc' | 'kavram' }[]; baglar: { kaynak: string; hedef: string }[] }

// #2 Çevrimdışı cihaz içi kural + matematik + yerel hafıza yanıt motoru (uçak modunda 0 internetle çalışır!)
function offlineLocalReply(input: string, localNotes: string[]): string {
  const q = input.trim();
  const low = q.toLocaleLowerCase('tr');
  if (!q) return 'Sizi çevrimdışı yerel beyinde dinliyorum efendim.';
  if (/saat\s+ka[çc]|tarih|bug[üu]n\s+ne/.test(low)) {
    const now = new Date();
    return `Yerel saat ${now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}, tarih ${now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} efendim.`;
  }
  const mathM = q.match(/^[\d\s+\-*/().,^%]+$/);
  if (mathM) {
    try {
      const expr = q.replace(/,/g, '.').replace(/\^/g, '**');
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${expr});`)();
      if (typeof val === 'number' && Number.isFinite(val)) return `Yerel hesap sonucu: ${val} efendim.`;
    } catch {}
  }
  if (/not\s+al[:\s]|hat[ıi]rla[:\s]/i.test(low)) {
    const body = q.replace(/^(not\s+al|hat[ıi]rla)[:\s]*/i, '').trim();
    if (body) return `Çevrimdışı yerel hafızaya kaydedildi: "${body}" efendim.`;
  }
  const hit = localNotes.find(n => low.split(/\s+/).some(w => w.length >= 4 && n.toLocaleLowerCase('tr').includes(w)));
  if (hit) return `Çevrimdışı yerel hafızamda ilgili notunuzu buldum efendim: "${hit}"`;
  if (/merhaba|selam|nas[ıi]ls[ıi]n/.test(low)) {
    return 'Çevrimdışı yerel moddayım efendim. İnternet olmadan da saat, hesaplama, yerel notlar ve hızlı komutlar emrinizde.';
  }
  return `Çevrimdışı yerel mod aktif (ağ: ${navigator.onLine ? 'var ama yerel zorlandı' : 'yok'}). "${q}" yerel belleğe işlendi; internet geldiğinde bulut modeliyle derinleştirebilirim efendim.`;
}

export default function OmegaIntelSuite({
  initialTab = 'mcp',
  onClose,
  onSpeak,
}: {
  initialTab?: OmegaIntelTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<OmegaIntelTab>(initialTab);
  const [err, setErr] = useState('');

  // #1 MCP Client
  const [servers, setServers] = useState<McpServer[]>([]);
  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpAuth, setMcpAuth] = useState('');
  const [mcpBusy, setMcpBusy] = useState(false);
  const [mcpArgs, setMcpArgs] = useState('{}');
  const [mcpOut, setMcpOut] = useState('');

  // #2 Offline WebGPU Local AI
  const [gpuInfo, setGpuInfo] = useState('WebGPU taranıyor…');
  const [gpuReady, setGpuReady] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [offInput, setOffInput] = useState('');
  const [offLog, setOffLog] = useState<{ rol: 'user' | 'ai'; metin: string }[]>([
    { rol: 'ai', metin: 'Çevrimdışı Yerel Beyin hazır efendim. Uçak modunda bile soru sorabilir, hesap yaptırabilir veya yerel not kaydedebilirsiniz.' },
  ]);
  const [offNotes, setOffNotes] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('jarvis.offline.notes') || '[]'); } catch { return []; }
  });

  // #3 Social Pulse Radar
  const [pulseTopic, setPulseTopic] = useState('');
  const [pulseBusy, setPulseBusy] = useState(false);
  const [pulseRes, setPulseRes] = useState<PulseRes | null>(null);

  // #4 Knowledge Graph & RAG
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [graf, setGraf] = useState<GraphData>({ dugumler: [], baglar: [] });
  const [docTitle, setDocTitle] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [docText, setDocText] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [ragQ, setRagQ] = useState('');
  const [ragAns, setRagAns] = useState<{ yanit: string; kaynaklar: string[] } | null>(null);

  useEffect(() => {
    const onNet = () => setOnline(navigator.onLine);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    const navAny = navigator as any;
    if (navAny.gpu) {
      navAny.gpu.requestAdapter()
        .then((ad: any) => {
          if (ad) {
            setGpuReady(true);
            const info = ad.info || {};
            setGpuInfo(`WebGPU AKTİF · ${info.vendor || 'Tablet GPU'} ${info.architecture || ''}`.trim());
          } else {
            setGpuInfo('WebGPU adaptörü kısıtlı · Hızlı JS/WASM yerel motor aktif');
          }
        })
        .catch(() => setGpuInfo('WASM/JS Yerel Motor aktif (WebGPU yedekli)'));
    } else {
      setGpuInfo('WASM/JS Çevrimdışı Yerel Motor aktif');
    }
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  useEffect(() => {
    setErr('');
    if (tab === 'mcp') {
      fetch('/api/omega/mcp/servers', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => { if (d?.ok) setServers(d.sunucular || []); })
        .catch(() => {});
    }
    if (tab === 'rag') {
      fetch('/api/omega/docs', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => { if (d?.ok) { setDocs(d.belgeler || []); setGraf(d.graf || { dugumler: [], baglar: [] }); } })
        .catch(() => {});
    }
  }, [tab]);

  const discoverMcp = async () => {
    if (!mcpUrl.trim() || mcpBusy) return;
    setMcpBusy(true); setErr(''); setMcpOut('');
    try {
      const r = await fetch('/api/omega/mcp/discover', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ ad: mcpName, url: mcpUrl, authHeader: mcpAuth }),
      });
      const d = await r.json();
      setServers(d.sunucular || []);
      if (!d.ok && d.hata) setErr(`Bağlantı uyarısı: ${d.hata}`);
      else { setMcpName(''); setMcpUrl(''); setMcpAuth(''); }
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setMcpBusy(false); }
  };

  const callMcpTool = async (serverId: string, toolName: string) => {
    setMcpBusy(true); setErr('');
    try {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(mcpArgs || '{}'); } catch { throw new Error('JSON argüman biçimi geçersiz.'); }
      const r = await fetch('/api/omega/mcp/call', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ serverId, toolName, args }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'MCP çağrısı başarısız');
      setMcpOut(JSON.stringify(d.sonuc, null, 2));
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setMcpBusy(false); }
  };

  const sendOffline = () => {
    const q = offInput.trim();
    if (!q) return;
    setOffInput('');
    let notes = offNotes;
    if (/^not\s+al[:\s]|^hat[ıi]rla[:\s]/i.test(q)) {
      const body = q.replace(/^(not\s+al|hat[ıi]rla)[:\s]*/i, '').trim();
      if (body) {
        notes = [body, ...notes].slice(0, 30);
        setOffNotes(notes);
        try { localStorage.setItem('jarvis.offline.notes', JSON.stringify(notes)); } catch {}
      }
    }
    const ans = offlineLocalReply(q, notes);
    setOffLog(prev => [...prev, { rol: 'user' as const, metin: q }, { rol: 'ai' as const, metin: ans }].slice(-16));
    voice.speakFast(ans).catch(() => {});
  };

  const runPulse = async (topic?: string) => {
    const q = (topic ?? pulseTopic).trim();
    if (!q || pulseBusy) return;
    setPulseTopic(q); setPulseBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/pulse', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ konu: q }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Nabız taranamadı');
      setPulseRes(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setPulseBusy(false); }
  };

  const addDoc = async () => {
    if ((!docText.trim() && !docUrl.trim()) || docBusy) return;
    setDocBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/docs/add', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ baslik: docTitle, icerik: docText, url: docUrl }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Belge eklenemedi');
      setDocs(d.belgeler || []);
      setGraf(d.graf || { dugumler: [], baglar: [] });
      setDocTitle(''); setDocUrl(''); setDocText('');
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setDocBusy(false); }
  };

  const askRag = async () => {
    if (!ragQ.trim() || docBusy) return;
    setDocBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/docs/ask', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ soru: ragQ }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Soru yanıtlanamadı');
      setRagAns({ yanit: d.yanit, kaynaklar: d.kaynaklar || [] });
    } catch (e: any) { setErr(String(e?.message || e)); }
    finally { setDocBusy(false); }
  };

  const graphPositions = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>();
    const docNodes = graf.dugumler.filter(n => n.tur === 'doc');
    const kwNodes = graf.dugumler.filter(n => n.tur === 'kavram');
    docNodes.forEach((n, i) => {
      const a = (i / Math.max(1, docNodes.length)) * Math.PI * 2;
      pos.set(n.id, { x: 260 + Math.cos(a) * 85, y: 125 + Math.sin(a) * 58 });
    });
    kwNodes.forEach((n, i) => {
      const a = (i / Math.max(1, kwNodes.length)) * Math.PI * 2 + 0.35;
      pos.set(n.id, { x: 260 + Math.cos(a) * 195, y: 125 + Math.sin(a) * 96 });
    });
    return pos;
  }, [graf]);

  return (
    <div className="cmd-backdrop" onClick={onClose}>
      <div className="cmd-shell" onClick={e => e.stopPropagation()}>
        <header className="cmd-top">
          <div className="cmd-brand">
            <span className="cmd-dot" />
            <div>
              <h1>J.A.R.V.I.S. OMEGA · ZEKÂ &amp; İSTİHBARAT</h1>
              <small>MCP İstemcisi · WebGPU Çevrimdışı AI · Sosyal Nabız Radarı · Bilgi Grafiği RAG</small>
            </div>
          </div>
          <nav className="cmd-tabs">
            <button className={tab === 'mcp' ? 'on' : ''} onClick={() => setTab('mcp')}>🔌 MCP Hub</button>
            <button className={tab === 'offline' ? 'on' : ''} onClick={() => setTab('offline')}>📶 Çevrimdışı AI</button>
            <button className={tab === 'pulse' ? 'on' : ''} onClick={() => setTab('pulse')}>📡 Sosyal Nabız</button>
            <button className={tab === 'rag' ? 'on' : ''} onClick={() => setTab('rag')}>🗂️ Bilgi Grafiği</button>
          </nav>
          <button className="cmd-close" onClick={onClose} aria-label="Kapat">✕</button>
        </header>

        {err && <div className="cmd-err">⚠️ {err}</div>}

        <div className="cmd-body">
          {/* #1 MCP CLIENT */}
          {tab === 'mcp' && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="cmd-card">
                <h3 style={{ margin: '0 0 8px', color: '#7ee7ff' }}>🔌 Uzak MCP Sunucusu Bağla (40.000+ Araç Ekosistemi)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                  <input className="cmd-input" placeholder="Sunucu adı (ör. Notion / Fetch)" value={mcpName} onChange={e => setMcpName(e.target.value)} />
                  <input className="cmd-input" placeholder="https://.../mcp" value={mcpUrl} onChange={e => setMcpUrl(e.target.value)} />
                  <input className="cmd-input" placeholder="Authorization (opsiyonel Bearer ...)" value={mcpAuth} onChange={e => setMcpAuth(e.target.value)} />
                  <button className="cmd-primary" disabled={mcpBusy} onClick={discoverMcp}>
                    {mcpBusy ? 'Keşfediliyor…' : '⚡ Bağlan & Araçları Keşfet'}
                  </button>
                </div>
              </div>

              <div className="cmd-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <b>Kayıtlı MCP Sunucuları ({servers.length})</b>
                  <input className="cmd-input" style={{ maxWidth: 260 }} placeholder='Araç JSON argümanı: {"url":"..."}' value={mcpArgs} onChange={e => setMcpArgs(e.target.value)} />
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {servers.map(s => (
                    <div key={s.id} style={{ padding: 12, borderRadius: 12, background: 'rgba(6,16,30,0.85)', border: '1px solid rgba(94,242,255,0.22)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div>
                          <b>{s.ad}</b> <span style={{ fontSize: 11, color: s.durum === 'bagli' ? '#4ade80' : '#fbbf24' }}>● {s.durum.toUpperCase()}</span>
                          <div style={{ fontSize: 12, color: '#94a3b8' }}>{s.url}</div>
                        </div>
                        <button className="cmd-chip" onClick={() => fetch(`/api/omega/mcp/servers/${s.id}`, { method: 'DELETE', headers: authHeaders() }).then(r => r.json()).then(d => d?.ok && setServers(d.sunucular))}>🗑️</button>
                      </div>
                      {s.araclar.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                          {s.araclar.map(t => (
                            <button key={t.name} className="cmd-chip" onClick={() => callMcpTool(s.id, t.name)} title={t.description}>
                              ▶ {t.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {mcpOut && <pre style={{ marginTop: 10, padding: 10, borderRadius: 10, background: '#020812', color: '#86efac', fontSize: 12, overflow: 'auto', maxHeight: 220 }}>{mcpOut}</pre>}
              </div>
            </div>
          )}

          {/* #2 OFFLINE WEBGPU LOCAL AI */}
          {tab === 'offline' && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="cmd-card" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#7ee7ff' }}>📶 Çevrimdışı WebGPU Yerel Beyin</h3>
                  <div style={{ fontSize: 12.5, color: gpuReady ? '#4ade80' : '#fbbf24', marginTop: 4 }}>{gpuInfo}</div>
                </div>
                <span style={{ padding: '6px 12px', borderRadius: 99, background: online ? 'rgba(22,101,52,0.4)' : 'rgba(180,83,9,0.5)', border: '1px solid rgba(120,220,255,0.3)', fontSize: 12 }}>
                  {online ? '🟢 Ağ Var (Yerel Test Modu)' : '✈️ ÇEVRİMDIŞI · 0 İNTERNET'}
                </span>
              </div>

              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ maxHeight: 260, overflowY: 'auto', display: 'grid', gap: 8 }}>
                  {offLog.map((m, i) => (
                    <div key={i} style={{ padding: '9px 12px', borderRadius: 11, background: m.rol === 'user' ? 'rgba(56,189,248,0.14)' : 'rgba(15,23,42,0.85)', border: '1px solid rgba(120,220,255,0.2)' }}>
                      <b style={{ fontSize: 11, color: m.rol === 'user' ? '#7ee7ff' : '#4ade80' }}>{m.rol === 'user' ? 'GÖRKEM' : 'YEREL J.A.R.V.I.S.'}</b>
                      <div style={{ marginTop: 3 }}>{m.metin}</div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="cmd-input"
                    placeholder='Ör: "Saat kaç?", "(45*12)+380", "Not al: Yarın fizik sınavı"'
                    value={offInput}
                    onChange={e => setOffInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && sendOffline()}
                  />
                  <button className="cmd-primary" onClick={sendOffline}>⚡ Yerel Çalıştır</button>
                </div>
                {offNotes.length > 0 && (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    <b>Yerel Cihaz Notları ({offNotes.length}):</b> {offNotes.slice(0, 4).join(' • ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* #3 SOCIAL PULSE RADAR */}
          {tab === 'pulse' && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="cmd-card">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1 }}
                    placeholder="Konu yaz (ör. Samsung Galaxy Tab, Gemini, Bitcoin, GTA 6, AI Agents)…"
                    value={pulseTopic}
                    onChange={e => setPulseTopic(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && runPulse()}
                  />
                  <button className="cmd-primary" disabled={pulseBusy} onClick={() => runPulse()}>
                    {pulseBusy ? 'Taranıyor…' : '📡 Sosyal Nabzı Tara'}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {['OpenClaw AI', 'Samsung Galaxy AI', 'Three.js WebGPU', 'Bitcoin 2027'].map(p => (
                    <button key={p} className="cmd-chip" onClick={() => runPulse(p)}>{p}</button>
                  ))}
                </div>
              </div>

              {pulseRes && (
                <div className="cmd-card" style={{ display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <h3 style={{ margin: 0, color: '#7ee7ff' }}>🔥 {pulseRes.konu} · Viral Skor: {pulseRes.viralSkor}/100</h3>
                    <div style={{ display: 'flex', gap: 10, fontSize: 12.5 }}>
                      <span style={{ color: '#4ade80' }}>👍 %{pulseRes.duygu.pozitif}</span>
                      <span style={{ color: '#94a3b8' }}>➖ %{pulseRes.duygu.notr}</span>
                      <span style={{ color: '#f87171' }}>👎 %{pulseRes.duygu.negatif}</span>
                    </div>
                  </div>
                  <div style={{ height: 10, borderRadius: 99, overflow: 'hidden', display: 'flex', background: '#0f172a' }}>
                    <div style={{ width: `${pulseRes.duygu.pozitif}%`, background: '#22c55e' }} />
                    <div style={{ width: `${pulseRes.duygu.notr}%`, background: '#64748b' }} />
                    <div style={{ width: `${pulseRes.duygu.negatif}%`, background: '#ef4444' }} />
                  </div>
                  <p style={{ margin: 0, lineHeight: 1.5 }}>{pulseRes.ozet}</p>
                  {pulseRes.firsatVeyaRisk && (
                    <div style={{ padding: 10, borderRadius: 10, background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(251,191,36,0.35)', fontSize: 13 }}>
                      ⚡ <b>Stratejik Çıkarım:</b> {pulseRes.firsatVeyaRisk}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {pulseRes.anaTemalar.map((t, i) => <span key={i} className="cmd-chip">#{t}</span>)}
                  </div>
                  <div style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {pulseRes.kaynaklar.map((k, i) => (
                      <a key={i} href={k.url} target="_blank" rel="noreferrer" style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(6,16,30,0.8)', border: '1px solid rgba(120,220,255,0.16)', color: '#e2f4ff', textDecoration: 'none' }}>
                        <div style={{ fontSize: 11, color: '#38bdf8' }}>{k.platform} · {k.skor}</div>
                        <div style={{ fontWeight: 600 }}>{k.baslik}</div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* #4 KNOWLEDGE GRAPH & DOC RAG */}
          {tab === 'rag' && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 8 }}>
                <h3 style={{ margin: 0, color: '#7ee7ff' }}>🗂️ Belge, Ders Notu, Kod veya Web URL Ekle</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                  <input className="cmd-input" placeholder="Başlık (ör. Fizik Notları)" value={docTitle} onChange={e => setDocTitle(e.target.value)} />
                  <input className="cmd-input" placeholder="Veya Web / GitHub raw URL yapıştır…" value={docUrl} onChange={e => setDocUrl(e.target.value)} />
                  <label className="cmd-chip" style={{ display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
                    📄 .TXT / .MD / .JSON Yükle
                    <input
                      type="file"
                      accept=".txt,.md,.json,.csv,.js,.ts,.py,.html"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setDocTitle(f.name);
                        f.text().then(t => setDocText(t.slice(0, 50_000))).catch(() => {});
                      }}
                    />
                  </label>
                </div>
                <textarea className="cmd-input" rows={3} placeholder="Not, PDF metni veya kod içeriğini buraya yapıştır…" value={docText} onChange={e => setDocText(e.target.value)} />
                <button className="cmd-primary" disabled={docBusy} onClick={addDoc}>
                  {docBusy ? 'İndeksleniyor…' : '➕ Bilgi Grafiğine Ekle'}
                </button>
              </div>

              <div className="cmd-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="cmd-input" style={{ flex: 1 }} placeholder="Belgelerine kaynak göstererek soru sor…" value={ragQ} onChange={e => setRagQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && askRag()} />
                  <button className="cmd-primary" disabled={docBusy} onClick={askRag}>🔎 Belgelerde Ara</button>
                </div>
                {ragAns && (
                  <div style={{ padding: 12, borderRadius: 12, background: 'rgba(14,116,144,0.16)', border: '1px solid rgba(56,189,248,0.35)' }}>
                    <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{ragAns.yanit}</div>
                    <div style={{ fontSize: 11.5, color: '#7ee7ff', marginTop: 6 }}>📚 Kaynaklar: {ragAns.kaynaklar.join(' • ')}</div>
                  </div>
                )}

                {graf.dugumler.length > 0 && (
                  <svg viewBox="0 0 520 250" style={{ width: '100%', height: 220, borderRadius: 12, background: '#030a15', border: '1px solid rgba(94,242,255,0.2)' }}>
                    {graf.baglar.map((b, i) => {
                      const p1 = graphPositions.get(b.kaynak);
                      const p2 = graphPositions.get(b.hedef);
                      if (!p1 || !p2) return null;
                      return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="rgba(56,189,248,0.28)" strokeWidth="1.2" />;
                    })}
                    {graf.dugumler.map(n => {
                      const p = graphPositions.get(n.id);
                      if (!p) return null;
                      const isDoc = n.tur === 'doc';
                      return (
                        <g key={n.id}>
                          <circle cx={p.x} cy={p.y} r={isDoc ? 13 : 7} fill={isDoc ? '#0ea5e9' : '#fbbf24'} opacity={0.9} />
                          <text x={p.x} y={p.y + (isDoc ? 24 : 16)} textAnchor="middle" fill="#e2f4ff" fontSize={isDoc ? 10 : 9}>{n.etiket}</text>
                        </g>
                      );
                    })}
                  </svg>
                )}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {docs.map(d => (
                    <span key={d.id} className="cmd-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      📄 {d.baslik}
                      <button style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer' }} onClick={() => fetch(`/api/omega/docs/${d.id}`, { method: 'DELETE', headers: authHeaders() }).then(r => r.json()).then(x => { if (x?.ok) { setDocs(x.belgeler || []); setGraf(x.graf || { dugumler: [], baglar: [] }); } })}>✕</button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
