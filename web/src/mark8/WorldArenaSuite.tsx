// 🌌 STARK MARK VIII — DÜNYA, KONSER, ZAMAN MAKİNESİ, AI SANAT & HOLO-OYUNLAR (#1-#5)
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import '../command/command.css';
import '../mark7/starkSuite.css';
import { AudioArena3D } from './AudioArena3D';
import { Globe3D, type QuakePin } from './Globe3D';
import { HoloGames } from './HoloGames';

export type WorldTab = 'globe' | 'audio' | 'time' | 'art' | 'games';

const TIME_PRESETS = ['1453 İstanbul Fethi', '1905 Einstein Zürih', '1899 Nikola Tesla Laboratuvarı', '2150 Mars İlk Şehir'];
const ART_STYLES = ['fotogerçekçi', 'anime', 'pixar3d', 'siberpunk', 'mimari', 'cizgiroman'];

export default function WorldArenaSuite({
  initialTab = 'globe',
  onClose,
  onSpeak,
}: {
  initialTab?: WorldTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<WorldTab>(initialTab);

  // #1 Globe
  const [quakes, setQuakes] = useState<QuakePin[]>([]);
  const [iss, setIss] = useState<{ lat: number; lon: number; irtifaKm: number; hizKms: number } | null>(null);
  const [sun, setSun] = useState<{ lat: number; lon: number } | null>(null);
  const [intel, setIntel] = useState<{ bolge: string; yerelSaat: string; hava: string; ozet: string; maddeler: string[]; konusma: string } | null>(null);
  const [intelBusy, setIntelBusy] = useState(false);

  // #3 Time Machine
  const [eraInput, setEraInput] = useState('');
  const [eraBusy, setEraBusy] = useState(false);
  const [era, setEra] = useState<{ donem: string; karakter: string; unvan: string; atmosfer: string; alternatifler: string[]; gorselUrl: string | null } | null>(null);
  const [eraChat, setEraChat] = useState<{ rol: 'user' | 'char'; metin: string }[]>([]);
  const [eraMsg, setEraMsg] = useState('');

  // #4 S-Pen AI Art Studio
  const artCanvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [artColor, setArtColor] = useState('#ffffff');
  const [artStyle, setArtStyle] = useState('fotogerçekçi');
  const [artNote, setArtNote] = useState('');
  const [artBusy, setArtBusy] = useState(false);
  const [artOut, setArtOut] = useState<{ url: string; aciklama: string; sketch: string } | null>(null);
  const [comparePct, setComparePct] = useState(50);

  useEffect(() => {
    if (tab !== 'globe') return;
    fetch('/api/globe/live', { headers: authHeaders() })
      .then(r => r.json())
      .then(d => {
        if (d?.ok) {
          setQuakes(d.depremler || []);
          setIss(d.iss || null);
          setSun(d.gunes || null);
        }
      })
      .catch(() => {});
  }, [tab]);

  useEffect(() => {
    if (tab !== 'art') return;
    const c = artCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#070c18';
    ctx.fillRect(0, 0, c.width, c.height);
  }, [tab]);

  const pickGlobe = async (lat: number, lon: number, yer?: string) => {
    setIntelBusy(true);
    try {
      const r = await fetch('/api/globe/country', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lon, yer }),
      });
      const d = await r.json();
      if (d?.ok) setIntel(d);
    } finally {
      setIntelBusy(false);
    }
  };

  const enterEra = async (target?: string) => {
    const hedef = (target ?? eraInput).trim();
    if (!hedef || eraBusy) return;
    if (target) setEraInput(target);
    setEraBusy(true);
    try {
      const r = await fetch('/api/timemachine/enter', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ hedef }),
      });
      const d = await r.json();
      if (d?.ok) {
        setEra(d);
        setEraChat([{ rol: 'char', metin: d.ilkMesaj }]);
        onSpeak?.(d.ilkMesaj);
      }
    } finally {
      setEraBusy(false);
    }
  };

  const sendEraChat = async (textOverride?: string, alt = false) => {
    const mesaj = (textOverride ?? eraMsg).trim();
    if (!era || !mesaj || eraBusy) return;
    const next = [...eraChat, { rol: 'user' as const, metin: alt ? `🔀 Alternatif Tarih: ${mesaj}` : mesaj }];
    setEraChat(next);
    if (!textOverride) setEraMsg('');
    setEraBusy(true);
    try {
      const r = await fetch('/api/timemachine/chat', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ donem: era.donem, karakter: era.karakter, unvan: era.unvan, gecmis: eraChat, mesaj, alternatifMi: alt }),
      });
      const d = await r.json();
      if (d?.ok && d.yanit) {
        setEraChat([...next, { rol: 'char', metin: d.yanit }]);
        onSpeak?.(d.yanit);
      }
    } finally {
      setEraBusy(false);
    }
  };

  const artDraw = (e: React.PointerEvent<HTMLCanvasElement>, start = false) => {
    const c = artCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * c.width;
    const y = ((e.clientY - rect.top) / rect.height) * c.height;
    if (start) {
      drawingRef.current = true;
      ctx.beginPath();
      ctx.moveTo(x, y);
      return;
    }
    if (!drawingRef.current) return;
    ctx.strokeStyle = artColor;
    ctx.lineWidth = Math.max(3, (e.pressure || 0.5) * 9);
    ctx.lineCap = 'round';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const clearArt = () => {
    const c = artCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) {
      ctx.fillStyle = '#070c18';
      ctx.fillRect(0, 0, c.width, c.height);
    }
  };

  const renderArt = async () => {
    const c = artCanvasRef.current;
    if (!c || artBusy) return;
    const sketch = c.toDataURL('image/png');
    setArtBusy(true);
    try {
      const r = await fetch('/api/art/render', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: sketch, stil: artStyle, not: artNote }),
      });
      const d = await r.json();
      if (d?.ok && d.url) setArtOut({ url: d.url, aciklama: d.aciklama, sketch });
    } finally {
      setArtBusy(false);
    }
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Dünya & Arena Stüdyosu">
      <div className="cmd-header">
        <div className="cmd-brand">
          <div className="cmd-logo">🌌</div>
          <div>
            <div className="cmd-title">STARK DÜNYA &amp; HOLO-ARENA</div>
            <div className="cmd-sub">3B Dünya İstihbaratı · Ses Reaktif DJ · Zaman Makinesi · S-Pen AI Sanat · Holo-Oyunlar</div>
          </div>
        </div>
        <button className="cmd-close" onClick={onClose}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'globe' ? 'active' : ''}`} onClick={() => setTab('globe')}>🌍 3B Dünya Küresi</button>
        <button className={`cmd-tab ${tab === 'audio' ? 'active' : ''}`} onClick={() => setTab('audio')}>🎵 3B Konser &amp; DJ</button>
        <button className={`cmd-tab ${tab === 'time' ? 'active' : ''}`} onClick={() => setTab('time')}>⏳ Zaman Makinesi</button>
        <button className={`cmd-tab ${tab === 'art' ? 'active' : ''}`} onClick={() => setTab('art')}>🎨 S-Pen AI Sanat</button>
        <button className={`cmd-tab ${tab === 'games' ? 'active' : ''}`} onClick={() => setTab('games')}>🎮 Holo-Oyunlar</button>
      </div>

      <div className="cmd-body">
        {tab === 'globe' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>🌍 3B Canlı Dünya İstihbarat Küresi</span>
                <div className="cmd-row" style={{ gap: 6 }}>
                  <span className="cmd-badge warn">USGS Deprem: {quakes.length}</span>
                  {iss && <span className="cmd-badge ok">ISS: {iss.lat.toFixed(1)}°, {iss.lon.toFixed(1)}°</span>}
                </div>
              </div>
              <Globe3D quakes={quakes} iss={iss} sun={sun} onPick={(lat, lon, l) => void pickGlobe(lat, lon, l)} />
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
                Küre üzerinde herhangi bir ülkeye, sarı merkezlere veya kırmızı deprem pinlerine dokunarak anlık istihbarat brifingi al.
              </div>
            </div>

            {intelBusy && <div className="cmd-card">⏳ Bölge istihbaratı ve canlı meteoroloji çekiliyor…</div>}
            {intel && (
              <div className="cmd-card cyan">
                <div className="cmd-section-title">
                  <span>📡 {intel.bolge}</span>
                  <div className="cmd-row" style={{ gap: 6 }}>
                    {intel.yerelSaat && <span className="cmd-badge">🕒 {intel.yerelSaat}</span>}
                    <span className="cmd-badge ok">{intel.hava}</span>
                    <button className="cmd-btn ghost sm" onClick={() => onSpeak?.(intel.konusma)}>🔊 Dinle</button>
                  </div>
                </div>
                <p style={{ fontSize: 14, lineHeight: 1.55 }}>{intel.ozet}</p>
                <ul className="cmd-list">{intel.maddeler.map((m, i) => <li key={i}>{m}</li>)}</ul>
              </div>
            )}
          </>
        )}

        {tab === 'audio' && <AudioArena3D />}

        {tab === 'time' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title"><span>⏳ Zaman Makinesi (Tarih &amp; Gelecek Simülatörü)</span></div>
              <div className="cmd-row">
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder="Hangi yıl ve yere ışınlanalım? (ör. '1453 İstanbul' veya '2150 Mars')"
                  value={eraInput}
                  onChange={e => setEraInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && enterEra()}
                />
                <button className="cmd-btn" disabled={eraBusy || !eraInput.trim()} onClick={() => enterEra()}>
                  {eraBusy ? '⚡ Işınlanılıyor…' : '⏳ Işınlan'}
                </button>
              </div>
              <div className="cmd-chips">
                {TIME_PRESETS.map(p => <button key={p} className="cmd-chip" onClick={() => enterEra(p)}>✦ {p}</button>)}
              </div>
            </div>

            {era && (
              <div className="cmd-card">
                <div className="cmd-section-title">
                  <span>🕰️ {era.donem} · {era.karakter}</span>
                  <span className="cmd-badge cyan">{era.unvan}</span>
                </div>
                {era.gorselUrl && (
                  <img
                    src={era.gorselUrl.startsWith('/') ? era.gorselUrl : `/api/img?u=${encodeURIComponent(era.gorselUrl)}`}
                    alt={era.donem}
                    style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 12, marginBottom: 10 }}
                  />
                )}
                <p style={{ fontSize: 13, color: '#9beeff', fontStyle: 'italic', marginTop: 0 }}>{era.atmosfer}</p>
                <div className="m7-chat-log">
                  {eraChat.map((m, i) => <div key={i} className={`m7-bubble ${m.rol === 'user' ? 'user' : 'coach'}`}>{m.metin}</div>)}
                </div>
                <div className="cmd-row">
                  <input
                    className="cmd-input"
                    style={{ flex: 1 }}
                    placeholder={`${era.karakter} ile konuş...`}
                    value={eraMsg}
                    onChange={e => setEraMsg(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && sendEraChat()}
                  />
                  <button className="cmd-btn" disabled={eraBusy || !eraMsg.trim()} onClick={() => sendEraChat()}>Gönder</button>
                </div>
                {era.alternatifler.length > 0 && (
                  <div className="cmd-chips" style={{ marginTop: 10 }}>
                    {era.alternatifler.map((a, i) => (
                      <button key={i} className="cmd-chip" onClick={() => sendEraChat(a, true)}>🔀 {a}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'art' && (
          <div className="cmd-card gold">
            <div className="cmd-section-title">
              <span>🎨 S-Pen Canlı AI Sanat Stüdyosu</span>
              <span className="cmd-badge cyan">Çiz → Stil Render + Önce/Sonra</span>
            </div>
            <div className="cmd-row" style={{ marginBottom: 10 }}>
              {['#ffffff', '#f0be6a', '#5ef2ff', '#fb7185', '#4ade80'].map(col => (
                <button
                  key={col}
                  onClick={() => setArtColor(col)}
                  style={{ width: 28, height: 28, borderRadius: '50%', background: col, border: artColor === col ? '2px solid #fff' : '1px solid #334155', cursor: 'pointer' }}
                />
              ))}
              <select className="cmd-select" style={{ width: 170 }} value={artStyle} onChange={e => setArtStyle(e.target.value)}>
                {ART_STYLES.map(s => <option key={s} value={s}>{s.toUpperCase()}</option>)}
              </select>
              <input className="cmd-input" style={{ flex: 1, minWidth: 160 }} placeholder="Kısa not (ör. spor araba, kale, karakter)" value={artNote} onChange={e => setArtNote(e.target.value)} />
              <button className="cmd-btn ghost sm" onClick={clearArt}>Temizle</button>
              <button className="cmd-btn" disabled={artBusy} onClick={renderArt}>{artBusy ? '🎨 Render Ediliyor…' : '✨ AI Render'}</button>
            </div>
            <canvas
              ref={artCanvasRef}
              width={800}
              height={420}
              onPointerDown={e => artDraw(e, true)}
              onPointerMove={e => artDraw(e, false)}
              onPointerUp={() => { drawingRef.current = false; }}
              onPointerLeave={() => { drawingRef.current = false; }}
              style={{ width: '100%', aspectRatio: '800 / 420', borderRadius: 12, border: '1px solid rgba(240,190,106,0.45)', touchAction: 'none', display: 'block', background: '#070c18' }}
            />
            {artOut && (
              <div style={{ marginTop: 14 }}>
                <div className="cmd-section-title">
                  <span>✨ Önce / Sonra Karşılaştırma</span>
                  <a className="cmd-btn secondary sm" href={artOut.url} download="stark-sanat.png" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>⬇ İndir</a>
                </div>
                <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(94,242,255,0.4)' }}>
                  <img src={artOut.url} alt="AI Render" style={{ width: '100%', display: 'block', maxHeight: 420, objectFit: 'cover' }} />
                  <img
                    src={artOut.sketch}
                    alt="Eskiz"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', clipPath: `inset(0 ${100 - comparePct}% 0 0)` }}
                  />
                </div>
                <input type="range" min={0} max={100} value={comparePct} onChange={e => setComparePct(Number(e.target.value))} style={{ width: '100%', marginTop: 8 }} />
                <div style={{ fontSize: 13, color: '#cbd5e1' }}>{artOut.aciklama}</div>
              </div>
            )}
          </div>
        )}

        {tab === 'games' && <HoloGames onSpeak={onSpeak} />}
      </div>
    </div>
  );
}
