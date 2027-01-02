// 🌉 J.A.R.V.I.S. OMEGA · BAĞLANTI & SÜRÜŞ SÜİTİ
//  #13 💬 WhatsApp / Telegram / Discord Köprüsü (OpenClaw Tarzı)
//  #14 🔔 Akıllı Bildirim Süzgeci & Öncelik Kalkanı
//  #15 📋 Evrensel Akıllı Pano & Dosya Işınlama (Tablet ↔ Telefon ↔ PC)
//  #16 🚗 Sürüş / Yürüyüş Eller-Serbest Dev HUD Modu
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import { voice } from '../lib/speech';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type OmegaLinkTab = 'bridge' | 'notif' | 'clip' | 'drive';

interface BridgeState {
  telegramToken?: string;
  telegramChatId?: string;
  discordWebhook?: string;
  whatsappTelefon?: string;
  sonMesajlar: { id: string; kanal: string; yon: string; metin: string; tarih: string }[];
}

interface NotifItem {
  id: string;
  uygulama: string;
  baslik: string;
  icerik: string;
  oncelik: 'acil' | 'normal' | 'gereksiz';
  neden: string;
  tarih: string;
}

interface ClipItem {
  id: string;
  tur: 'metin' | 'kod' | 'link' | 'dosya';
  baslik: string;
  icerik: string;
  dosyaAdi?: string;
  mime?: string;
  kaynakCihaz: string;
  tarih: string;
}

export default function OmegaLinkSuite({
  initialTab = 'bridge',
  onClose,
  onSpeak,
}: {
  initialTab?: OmegaLinkTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<OmegaLinkTab>(initialTab);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');

  // #13 Bridge
  const [bridge, setBridge] = useState<BridgeState>({ sonMesajlar: [] });
  const [tgToken, setTgToken] = useState('');
  const [tgChat, setTgChat] = useState('');
  const [dcHook, setDcHook] = useState('');
  const [waTel, setWaTel] = useState('');
  const [bChannel, setBChannel] = useState<'telegram' | 'discord' | 'whatsapp'>('telegram');
  const [bMsg, setBMsg] = useState('');
  const [bCmd, setBCmd] = useState('');

  // #14 Notifications
  const [odakModu, setOdakModu] = useState(false);
  const [notifs, setNotifs] = useState<NotifItem[]>([]);
  const [nApp, setNApp] = useState('WhatsApp');
  const [nTitle, setNTitle] = useState('');
  const [nBody, setNBody] = useState('');
  const [nDigest, setNDigest] = useState('');

  // #15 Universal Clipboard & File Beam
  const [clips, setClips] = useState<ClipItem[]>([]);
  const [clipText, setClipText] = useState('');
  const [clipAiOut, setClipAiOut] = useState('');
  const [clipBusy, setClipBusy] = useState(false);

  // #16 Hands-Free Drive HUD
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
  const [driveState, setDriveState] = useState<'hazir' | 'dinliyor' | 'dusunuyor'>('hazir');
  const [driveLastUser, setDriveLastUser] = useState('');
  const [driveLastAi, setDriveLastAi] = useState('Sürüş HUD aktif efendim. Büyük küreye dokunup konuşabilirsiniz.');
  const [driveHist, setDriveHist] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const recogRef = useRef<any>(null);

  const loadBridge = () =>
    fetch('/api/omega/bridge', { headers: authHeaders() })
      .then(r => r.json())
      .then(d => {
        if (d.ayar) {
          setBridge(d.ayar);
          setTgChat(d.ayar.telegramChatId || '');
          setDcHook(d.ayar.discordWebhook || '');
          setWaTel(d.ayar.whatsappTelefon || '');
        }
      }).catch(() => {});

  const loadNotifs = () =>
    fetch('/api/omega/notif', { headers: authHeaders() })
      .then(r => r.json())
      .then(d => {
        if (d.durum) {
          setOdakModu(Boolean(d.durum.odakModu));
          setNotifs(d.durum.kayitlar || []);
        }
      }).catch(() => {});

  const loadClips = () =>
    fetch('/api/omega/clip', { headers: authHeaders() })
      .then(r => r.json())
      .then(d => { if (Array.isArray(d.pano)) setClips(d.pano); })
      .catch(() => {});

  useEffect(() => {
    if (tab === 'bridge') void loadBridge();
    if (tab === 'notif') void loadNotifs();
    if (tab === 'clip') void loadClips();
  }, [tab]);

  useEffect(() => {
    const iv = window.setInterval(() => {
      setNowStr(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    }, 15_000);
    return () => {
      window.clearInterval(iv);
      try { recogRef.current?.stop(); } catch {}
    };
  }, []);

  // #13 Actions
  const saveBridge = async () => {
    setErr(''); setInfo('');
    const body: Record<string, string> = { telegramChatId: tgChat, discordWebhook: dcHook, whatsappTelefon: waTel };
    if (tgToken.trim()) body.telegramToken = tgToken.trim();
    const r = await fetch('/api/omega/bridge/config', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (d.ayar) { setBridge(d.ayar); setTgToken(''); setInfo('Köprü ayarları kaydedildi.'); }
  };

  const sendBridge = async () => {
    if (!bMsg.trim()) return;
    setErr(''); setInfo('');
    const r = await fetch('/api/omega/bridge/send', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ kanal: bChannel, metin: bMsg }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) { setErr(d.error || 'Gönderilemedi'); return; }
    setBridge(prev => ({ ...prev, sonMesajlar: d.sonMesajlar || prev.sonMesajlar }));
    setBMsg('');
    if (d.acikUrl) window.open(d.acikUrl, '_blank', 'noopener');
    setInfo(`${bChannel.toUpperCase()} mesajı işlendi.`);
  };

  const runBridgeCmd = async () => {
    if (!bCmd.trim()) return;
    setErr('');
    const r = await fetch('/api/omega/bridge/command', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ kanal: bChannel, metin: bCmd }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) { setErr(d.error || 'Komut hatası'); return; }
    setBridge(prev => ({ ...prev, sonMesajlar: d.sonMesajlar || prev.sonMesajlar }));
    setInfo(`⚡ ${d.aksiyon}: ${d.yanit}`);
    setBCmd('');
  };

  // #14 Actions
  const toggleFocus = async () => {
    const r = await fetch('/api/omega/notif/focus', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ odakModu: !odakModu }),
    });
    const d = await r.json();
    if (d.durum) { setOdakModu(d.durum.odakModu); setNotifs(d.durum.kayitlar || []); }
  };

  const triageNotif = async () => {
    if (!nTitle.trim() && !nBody.trim()) return;
    setErr('');
    const r = await fetch('/api/omega/notif/triage', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ uygulama: nApp, baslik: nTitle, icerik: nBody }),
    });
    const d = await r.json();
    if (d.durum) { setNotifs(d.durum.kayitlar || []); setNTitle(''); setNBody(''); }
  };

  const readDigest = async () => {
    const r = await fetch('/api/omega/notif/digest', { headers: authHeaders() });
    const d = await r.json();
    if (d.ozet) {
      setNDigest(d.ozet);
      if (onSpeak) onSpeak(d.ozet); else voice.speakFast(d.ozet);
    }
  };

  // #15 Actions
  const addClip = async (payload: { icerik: string; baslik?: string; dosyaAdi?: string; mime?: string; tur?: ClipItem['tur'] }) => {
    setErr('');
    const r = await fetch('/api/omega/clip', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ...payload, kaynakCihaz: navigator.userAgent.includes('Android') ? 'tablet' : 'pc' }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) { setErr(d.error || 'Pano hatası'); return; }
    setClips(d.pano || []);
    setClipText('');
  };

  const pasteSystemClip = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) await addClip({ icerik: txt });
    } catch {
      setErr('Tarayıcı pano okuma izni vermedi; metni kutuya yapıştırıp Işınla butonuna basın.');
    }
  };

  const onBeamFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1_000_000) { setErr('Hızlı ışınlama için dosya boyutu 1 MB altında olmalıdır.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      void addClip({ icerik: String(rd.result || ''), baslik: f.name, dosyaAdi: f.name, mime: f.type, tur: 'dosya' });
    };
    rd.readAsDataURL(f);
    e.target.value = '';
  };

  const delClip = async (id: string) => {
    const r = await fetch(`/api/omega/clip/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (Array.isArray(d.pano)) setClips(d.pano);
  };

  const runClipAi = async (icerik: string, islem: 'cevir' | 'ozetle' | 'gorev' | 'acikla') => {
    setClipBusy(true); setErr('');
    try {
      const r = await fetch('/api/omega/clip/ai', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ icerik, islem }),
      });
      const d = await r.json();
      if (d.sonuc) setClipAiOut(d.sonuc);
    } finally {
      setClipBusy(false);
    }
  };

  // #16 Hands-Free Drive Voice Loop
  const askDrive = async (msg: string) => {
    const q = msg.trim();
    if (!q) return;
    setDriveLastUser(q);
    setDriveState('dusunuyor');
    try {
      const r = await fetch('/api/voice/duplex', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ mesaj: q, gecmis: driveHist.slice(-6) }),
      });
      const d = await r.json();
      const yanit = String(d.yanit || 'Anlaşıldı efendim.');
      setDriveLastAi(yanit);
      setDriveHist(prev => [...prev.slice(-6), { role: 'user', content: q }, { role: 'assistant', content: yanit }]);
      voice.speakFast(yanit);
    } catch {
      setDriveLastAi('Bağlantı geçici olarak zayıf efendim, tekrar deneyebilirsiniz.');
    } finally {
      setDriveState('hazir');
    }
  };

  const toggleDriveMic = () => {
    voice.stop();
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setErr('Tarayıcı ses tanıma desteklemiyor.'); return; }
    if (driveState === 'dinliyor') {
      try { recogRef.current?.stop(); } catch {}
      setDriveState('hazir');
      return;
    }
    const rec = new SR();
    rec.lang = 'tr-TR';
    rec.interimResults = false;
    rec.onresult = (ev: any) => {
      const said = ev.results?.[0]?.[0]?.transcript || '';
      if (said) void askDrive(said); else setDriveState('hazir');
    };
    rec.onerror = () => setDriveState('hazir');
    rec.onend = () => setDriveState(s => (s === 'dinliyor' ? 'hazir' : s));
    recogRef.current = rec;
    setDriveState('dinliyor');
    rec.start();
  };

  return (
    <div className="cmd-backdrop" role="dialog" aria-label="J.A.R.V.I.S. Omega Bağlantı ve Sürüş Süiti">
      <div className="cmd-shell">
        <header className="cmd-top">
          <div className="cmd-brand"><span className="cmd-dot" /> <b>OMEGA BAĞLANTI</b></div>
          <nav className="cmd-tabs">
            <button className={tab === 'bridge' ? 'on' : ''} onClick={() => setTab('bridge')}>💬 WA/TG/DC Köprü</button>
            <button className={tab === 'notif' ? 'on' : ''} onClick={() => setTab('notif')}>🔔 Bildirim Kalkanı</button>
            <button className={tab === 'clip' ? 'on' : ''} onClick={() => setTab('clip')}>📋 Akıllı Pano</button>
            <button className={tab === 'drive' ? 'on' : ''} onClick={() => setTab('drive')}>🚗 Sürüş HUD</button>
          </nav>
          <button className="cmd-close" onClick={onClose} aria-label="Kapat">✕</button>
        </header>

        {err && <div className="cmd-err">⚠️ {err}</div>}
        {info && <div className="cmd-card" style={{ margin: '8px 16px 0', borderColor: '#4ade80', color: '#86efac' }}>✅ {info}</div>}

        <div className="cmd-body">
          {/* #13 WHATSAPP / TELEGRAM / DISCORD KÖPRÜSÜ */}
          {tab === 'bridge' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 8 }}>
                <b>🔗 Kanal Bağlantı Ayarları (OpenClaw Tarzı Uzaktan Köprü)</b>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                  <input className="cmd-input" value={tgToken} onChange={e => setTgToken(e.target.value)} placeholder={bridge.telegramToken ? `Telegram Token (${bridge.telegramToken})` : 'Telegram Bot Token'} />
                  <input className="cmd-input" value={tgChat} onChange={e => setTgChat(e.target.value)} placeholder="Telegram Chat ID" />
                  <input className="cmd-input" value={dcHook} onChange={e => setDcHook(e.target.value)} placeholder="Discord Webhook URL (https://discord.com/api/webhooks/…)" />
                  <input className="cmd-input" value={waTel} onChange={e => setWaTel(e.target.value)} placeholder="WhatsApp Tel (905xxxxxxxxx)" />
                </div>
                <button className="cmd-primary" style={{ justifySelf: 'start' }} onClick={() => void saveBridge()}>💾 Ayarları Kaydet</button>
              </div>

              <div className="cmd-card" style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['telegram', 'discord', 'whatsapp'] as const).map(k => (
                    <button key={k} className={`cmd-chip ${bChannel === k ? 'on' : ''}`} onClick={() => setBChannel(k)}>
                      {k === 'telegram' ? '✈️ Telegram' : k === 'discord' ? '🎮 Discord' : '💬 WhatsApp'}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="cmd-input" value={bMsg} onChange={e => setBMsg(e.target.value)} onKeyDown={e => e.key === 'Enter' && void sendBridge()} placeholder={`${bChannel} kanalına mesaj gönder…`} />
                  <button className="cmd-primary" onClick={() => void sendBridge()}>Gönder</button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input className="cmd-input" value={bCmd} onChange={e => setBCmd(e.target.value)} onKeyDown={e => e.key === 'Enter' && void runBridgeCmd()} placeholder='Uzaktan komut simüle et (ör. "telefonu çaldır", "bilgisayarı kilitle")' />
                  <button className="cmd-chip" onClick={() => void runBridgeCmd()}>⚡ Komut Çalıştır</button>
                </div>
              </div>

              {bridge.sonMesajlar?.length > 0 && (
                <div className="cmd-card">
                  <b>Köprü Mesaj Günlüğü</b>
                  <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                    {bridge.sonMesajlar.slice(0, 8).map(m => (
                      <div key={m.id} style={{ fontSize: 13, padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
                        <b style={{ color: m.yon === 'giden' ? '#38bdf8' : '#4ade80' }}>[{m.kanal.toUpperCase()} {m.yon === 'giden' ? '↗' : '↙'}]</b> {m.metin}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* #14 AKILLI BİLDİRİM SÜZGECİ & ODAK KALKANI */}
          {tab === 'notif' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <b>🛡️ Odak Kalkanı: {odakModu ? 'AKTİF (Yalnızca ACİL bildirimler geçer)' : 'KAPALI'}</b>
                  <div style={{ fontSize: 12, opacity: 0.75 }}>Acil güvenlik/aile/kod bildirimlerini geçirir, kampanya ve dikkat dağıtıcıları susturur.</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="cmd-primary" onClick={() => void toggleFocus()}>{odakModu ? '🔕 Kalkanı Kapat' : '🛡️ Odak Kalkanını Aç'}</button>
                  <button className="cmd-chip" onClick={() => void readDigest()}>🔊 Özet Oku</button>
                </div>
              </div>

              {nDigest && <div className="cmd-card" style={{ borderColor: '#38bdf8', background: 'rgba(56,189,248,0.08)' }}>🎙️ {nDigest}</div>}

              <div className="cmd-card" style={{ display: 'grid', gridTemplateColumns: '130px 1fr 1.4fr auto', gap: 8 }}>
                <input className="cmd-input" value={nApp} onChange={e => setNApp(e.target.value)} placeholder="Uygulama" />
                <input className="cmd-input" value={nTitle} onChange={e => setNTitle(e.target.value)} placeholder="Bildirim başlığı" />
                <input className="cmd-input" value={nBody} onChange={e => setNBody(e.target.value)} placeholder="İçerik (AI önceliğini belirler)" />
                <button className="cmd-primary" onClick={() => void triageNotif()}>Süz</button>
              </div>

              <div style={{ display: 'grid', gap: 8 }}>
                {notifs.filter(n => !odakModu || n.oncelik === 'acil').map(n => {
                  const col = n.oncelik === 'acil' ? '#f87171' : n.oncelik === 'normal' ? '#38bdf8' : '#94a3b8';
                  return (
                    <div key={n.id} className="cmd-card" style={{ borderLeft: `4px solid ${col}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <div>
                        <b style={{ color: col }}>[{n.oncelik.toUpperCase()}]</b> <b>{n.uygulama}</b> — {n.baslik}
                        <div style={{ fontSize: 13, opacity: 0.85 }}>{n.icerik}</div>
                        <small style={{ opacity: 0.6 }}>Neden: {n.neden}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* #15 EVRENSEL AKILLI PANO & DOSYA IŞINLAMA */}
          {tab === 'clip' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="cmd-card" style={{ display: 'grid', gap: 8 }}>
                <b>📋 Cihazlar Arası Pano & Dosya Işınlama (Tablet ↔ Telefon ↔ PC)</b>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input className="cmd-input" style={{ flex: 1, minWidth: 220 }} value={clipText} onChange={e => setClipText(e.target.value)} onKeyDown={e => e.key === 'Enter' && clipText.trim() && void addClip({ icerik: clipText })} placeholder="Metin, kod veya link yapıştırıp tüm cihazlarına ışınla…" />
                  <button className="cmd-primary" onClick={() => clipText.trim() && void addClip({ icerik: clipText })}>⚡ Işınla</button>
                  <button className="cmd-chip" onClick={() => void pasteSystemClip()}>📥 Panodan Al</button>
                  <label className="cmd-chip" style={{ cursor: 'pointer' }}>
                    📎 Dosya Işınla
                    <input type="file" onChange={onBeamFile} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              {clipAiOut && (
                <div className="cmd-card" style={{ borderColor: '#a78bfa', background: 'rgba(167,139,250,0.08)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <b>✨ AI Pano İşlemi</b>
                    <button className="cmd-chip" onClick={() => setClipAiOut('')}>Kapat</button>
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0', fontSize: 13 }}>{clipAiOut}</p>
                </div>
              )}

              <div style={{ display: 'grid', gap: 8 }}>
                {clips.length === 0 && <div className="cmd-card" style={{ opacity: 0.7 }}>Pano boş. Tablet, telefon veya PC'den tek dokunuşla içerik ışınlayın.</div>}
                {clips.map(c => (
                  <div key={c.id} className="cmd-card" style={{ display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <span className="cmd-chip" style={{ marginRight: 6 }}>{c.tur.toUpperCase()}</span>
                        <b>{c.baslik}</b>
                        <small style={{ marginLeft: 8, opacity: 0.6 }}>({c.kaynakCihaz})</small>
                      </div>
                      <button className="cmd-chip" onClick={() => void delClip(c.id)}>🗑</button>
                    </div>
                    {c.tur === 'dosya' ? (
                      <a href={c.icerik} download={c.dosyaAdi || 'jarvis-dosya'} className="cmd-primary" style={{ justifySelf: 'start', textDecoration: 'none' }}>⬇ {c.dosyaAdi || 'Dosyayı İndir'}</a>
                    ) : (
                      <>
                        <div style={{ fontSize: 13, opacity: 0.9, whiteSpace: 'pre-wrap', maxHeight: 110, overflow: 'auto', background: 'rgba(0,0,0,0.25)', padding: 8, borderRadius: 6 }}>{c.icerik}</div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button className="cmd-chip" onClick={() => { void navigator.clipboard?.writeText(c.icerik); setInfo('Panoya kopyalandı.'); }}>📋 Kopyala</button>
                          <button className="cmd-chip" disabled={clipBusy} onClick={() => void runClipAi(c.icerik, 'cevir')}>🌐 Çevir</button>
                          <button className="cmd-chip" disabled={clipBusy} onClick={() => void runClipAi(c.icerik, 'ozetle')}>⚡ Özetle</button>
                          <button className="cmd-chip" disabled={clipBusy} onClick={() => void runClipAi(c.icerik, 'gorev')}>✅ Görev Yap</button>
                          <button className="cmd-chip" disabled={clipBusy} onClick={() => void runClipAi(c.icerik, 'acikla')}>💡 Açıkla</button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* #16 SÜRÜŞ / YÜRÜYÜŞ DEV ELLER-SERBEST HUD MODU */}
          {tab === 'drive' && (
            <div style={{ display: 'grid', gap: 16, placeItems: 'center', textAlign: 'center', padding: '12px 0' }}>
              <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: 3, color: '#7ee7ff', textShadow: '0 0 28px rgba(56,189,248,0.6)' }}>
                {nowStr}
              </div>

              <button
                onClick={toggleDriveMic}
                style={{
                  width: 190,
                  height: 190,
                  borderRadius: '50%',
                  border: `4px solid ${driveState === 'dinliyor' ? '#f87171' : driveState === 'dusunuyor' ? '#fbbf24' : '#38bdf8'}`,
                  background: driveState === 'dinliyor'
                    ? 'radial-gradient(circle, rgba(248,113,113,0.45), rgba(15,23,42,0.95))'
                    : 'radial-gradient(circle, rgba(56,189,248,0.42), rgba(15,23,42,0.95))',
                  color: '#fff',
                  fontSize: 22,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 0 42px rgba(56,189,248,0.45)',
                }}
              >
                {driveState === 'dinliyor' ? '🔴 DİNLİYOR' : driveState === 'dusunuyor' ? '⚡ YANIT…' : '🎙️ KONUŞ'}
              </button>

              <div className="cmd-card" style={{ width: '100%', maxWidth: 720, fontSize: 20, lineHeight: 1.45, borderColor: 'rgba(56,189,248,0.45)' }}>
                {driveLastUser && <div style={{ fontSize: 14, opacity: 0.7, marginBottom: 6 }}>Sen: "{driveLastUser}"</div>}
                <div style={{ color: '#e0f2fe', fontWeight: 600 }}>{driveLastAi}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(150px, 260px))', gap: 12, width: '100%', justifyContent: 'center' }}>
                <button className="cmd-primary" style={{ padding: '18px 14px', fontSize: 16 }} onClick={() => void askDrive('Hava durumu ve bugünkü önemli gündemi 2 cümlede özetle')}>🌤️ Hızlı Brifing</button>
                <button className="cmd-primary" style={{ padding: '18px 14px', fontSize: 16 }} onClick={() => void readDigest()}>🔔 Bildirimleri Oku</button>
                <button className="cmd-chip" style={{ padding: '18px 14px', fontSize: 16 }} onClick={() => voice.stop()}>⏹ Sesi Sustur</button>
                <button className="cmd-chip" style={{ padding: '18px 14px', fontSize: 16 }} onClick={() => window.open('https://maps.google.com', '_blank', 'noopener')}>🗺️ Navigasyon Aç</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
