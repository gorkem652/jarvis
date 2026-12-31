// 📡 STARK CİHAZ AĞI · ÇOKLU CİHAZ KONTROL MERKEZİ (Tablet → Telefon / Tablet / PC / Akıllı Ev & IoT)
import { useCallback, useEffect, useState } from 'react';
import { deviceUid, headers as authHeaders, setDeviceCustomName } from '../lib/api';
import { getThisDeviceName, sendDeviceHeartbeat } from '../lib/deviceBridge';
import type { Device } from '../lib/types';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type HubTab = 'devices' | 'pair' | 'iot';

interface HubDevice {
  id: string;
  ad: string;
  tip: 'tablet' | 'telefon' | 'pc' | 'tv' | 'iot';
  platform: string;
  hasAndroidBridge: boolean;
  hasAccessibility: boolean;
  pilYuzde: number | null;
  sarjOluyor: boolean;
  cpuYuzde: number | null;
  ramYuzde: number | null;
  lastSeen: number;
  online: boolean;
}

interface CommandResult {
  cmdId: string;
  deviceId: string;
  deviceAd: string;
  action: string;
  ok: boolean;
  mesaj: string;
  at: string;
}

interface CustomIotDevice {
  id: string;
  ad: string;
  tur: 'iot' | 'tv' | 'pc';
  url: string;
  method: 'GET' | 'POST';
  aciklama?: string;
}

const QUICK_APPS = ['YouTube', 'WhatsApp', 'Spotify', 'Instagram', 'Kamera', 'Haritalar', 'Chrome'];
const QUICK_SETTINGS = [
  { id: 'wifi', label: '📶 Wi-Fi' },
  { id: 'bluetooth', label: '🔵 Bluetooth' },
  { id: 'ses', label: '🔊 Ses' },
  { id: 'pil', label: '🔋 Pil' },
];

const TIP_ICON: Record<string, string> = {
  tablet: '📱',
  telefon: '📲',
  pc: '💻',
  tv: '📺',
  iot: '🏠',
};

export default function DeviceHubSuite({
  currentDevice,
  onClose,
  onSpeak,
}: {
  currentDevice: Device;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<HubTab>('devices');
  const [devices, setDevices] = useState<HubDevice[]>([]);
  const [iotList, setIotList] = useState<CustomIotDevice[]>([]);
  const [results, setResults] = useState<CommandResult[]>([]);
  const [targetId, setTargetId] = useState<string>('tip:telefon');
  const [myName, setMyName] = useState(() => getThisDeviceName(currentDevice));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Komut girişleri
  const [speakText, setSpeakText] = useState('');
  const [appInput, setAppInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [clipInput, setClipInput] = useState('');
  const [taskInput, setTaskInput] = useState('');

  // IoT form
  const [iotAd, setIotAd] = useState('');
  const [iotTur, setIotTur] = useState<'iot' | 'tv' | 'pc'>('iot');
  const [iotUrl, setIotUrl] = useState('');
  const [iotMethod, setIotMethod] = useState<'POST' | 'GET'>('POST');
  const [iotHeaders, setIotHeaders] = useState('');
  const [iotBody, setIotBody] = useState('');
  const [homeDevices, setHomeDevices] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const r = await fetch('/api/devices', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) {
        setDevices(d.cihazlar || []);
        setIotList(d.iotCihazlar || []);
        setResults(d.sonSonuclar || []);
      }
    } catch {}
  }, []);

  const loadHome = useCallback(async () => {
    try {
      const r = await fetch('/api/home', { headers: authHeaders() });
      const d = await r.json();
      if (Array.isArray(d?.devices)) setHomeDevices(d.devices);
    } catch {}
  }, []);

  useEffect(() => {
    void sendDeviceHeartbeat(currentDevice).then(loadAll);
    void loadHome();
    const t = window.setInterval(loadAll, 4000);
    return () => window.clearInterval(t);
  }, [currentDevice, loadAll, loadHome]);

  const selectedDevice = devices.find(d => d.id === targetId);
  const isPcTarget = targetId === 'tip:pc' || selectedDevice?.tip === 'pc';

  const sendCmd = async (action: string, payload: Record<string, unknown> = {}, okNote?: string) => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const r = await fetch('/api/devices/command', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          targetId,
          fromId: deviceUid,
          fromAd: getThisDeviceName(currentDevice),
          action,
          payload,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || 'Komut gönderilemedi.');
      setMsg(okNote || `✓ Komut gönderildi (${action})`);
      setTimeout(loadAll, 800);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  const saveMyName = async () => {
    setDeviceCustomName(myName);
    await sendDeviceHeartbeat(currentDevice);
    await loadAll();
    setMsg('✓ Bu cihazın adı güncellendi.');
  };

  const downloadPcAgent = async () => {
    setErr('');
    try {
      const r = await fetch('/api/devices/pc-agent.mjs', { headers: authHeaders() });
      if (!r.ok) throw new Error('PC ajanı indirilemedi.');
      const code = await r.text();
      const blob = new Blob([code], { type: 'application/javascript;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'jarvis-pc-agent.mjs';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      setMsg('✓ jarvis-pc-agent.mjs indirildi! Bilgisayarda "node jarvis-pc-agent.mjs" ile çalıştırın.');
    } catch (e: any) {
      setErr(String(e?.message || e));
    }
  };

  const addIot = async () => {
    if (!iotAd.trim() || !iotUrl.trim()) return setErr('Cihaz adı ve Webhook/URL gerekli.');
    setErr('');
    const r = await fetch('/api/devices/iot', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        ad: iotAd,
        tur: iotTur,
        url: iotUrl,
        method: iotMethod,
        headersJson: iotHeaders || undefined,
        bodyJson: iotBody || undefined,
      }),
    });
    const d = await r.json();
    if (d?.ok) {
      setIotList(d.iotCihazlar || []);
      setIotAd(''); setIotUrl(''); setIotHeaders(''); setIotBody('');
      setMsg('✓ Akıllı cihaz eklendi.');
    } else {
      setErr(d?.error || 'Eklenemedi.');
    }
  };

  const triggerIot = async (id: string) => {
    setErr('');
    setMsg('');
    try {
      const r = await fetch(`/api/devices/iot/${id}/trigger`, { method: 'POST', headers: authHeaders() });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || d?.mesaj || 'Tetiklenemedi');
      setMsg(`✓ ${d.mesaj}`);
      onSpeak?.(d.mesaj);
      void loadAll();
    } catch (e: any) {
      setErr(String(e?.message || e));
    }
  };

  const deleteIot = async (id: string) => {
    const r = await fetch(`/api/devices/iot/${id}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) setIotList(d.iotCihazlar || []);
  };

  const toggleHome = async (dev: any) => {
    const action = dev.tur === 'isik' ? (dev.acik ? 'kapat' : 'ac') : (dev.durum === 'beklemede' ? 'baslat' : 'durdur');
    await fetch('/api/home/act', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ id: dev.id, action }),
    }).catch(() => {});
    void loadHome();
  };

  const phonePairUrl = `${window.location.origin}/?device=telefon`;
  const apkUrl = `${window.location.origin}/Jarvis-Mark-VII.apk`;

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Cihaz Ağı ve Çoklu Cihaz Kontrolü">
      <div className="cmd-header">
        <div className="cmd-title">📡 STARK CİHAZ AĞI · ÇOKLU CİHAZ KONTROLÜ</div>
        <button className="cmd-close" onClick={onClose}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'devices' ? 'active' : ''}`} onClick={() => setTab('devices')}>
          📱 Bağlı Cihazlar ({devices.filter(d => d.online).length})
        </button>
        <button className={`cmd-tab ${tab === 'pair' ? 'active' : ''}`} onClick={() => setTab('pair')}>
          ➕ Telefon / PC Bağla
        </button>
        <button className={`cmd-tab ${tab === 'iot' ? 'active' : ''}`} onClick={() => setTab('iot')}>
          🏠 Akıllı Ev &amp; IoT / TV
        </button>
      </div>

      <div className="cmd-body">
        {err && <div className="cmd-card" style={{ borderColor: '#f87171', color: '#fecaca' }}>⚠️ {err}</div>}
        {msg && <div className="cmd-card" style={{ borderColor: '#4ade80', color: '#bbf7d0' }}>{msg}</div>}

        {/* ═══ TAB 1: BAĞLI CİHAZLAR & CANLI KONTROL ═══ */}
        {tab === 'devices' && (
          <>
            <div className="cmd-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>🎯 Hedef Cihaz Seç</h3>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    className="cmd-input"
                    style={{ width: 170 }}
                    value={myName}
                    onChange={e => setMyName(e.target.value)}
                    placeholder="Bu cihazın adı"
                  />
                  <button className="cmd-btn" onClick={saveMyName}>Adı Kaydet</button>
                  <button className="cmd-btn" onClick={loadAll}>↻</button>
                </div>
              </div>

              {/* Hızlı grup hedefleri */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {[
                  { id: 'tip:telefon', label: '📲 Tüm Telefonlar' },
                  { id: 'tip:pc', label: '💻 Tüm Bilgisayarlar' },
                  { id: 'tip:tablet', label: '📱 Tüm Tabletler' },
                  { id: 'all', label: '🌐 Diğer Tüm Cihazlar' },
                ].map(g => (
                  <button
                    key={g.id}
                    className={`cmd-btn ${targetId === g.id ? 'primary' : ''}`}
                    onClick={() => setTargetId(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              {/* Bireysel canlı cihaz kartları */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                {devices.map(d => {
                  const isMe = d.id === deviceUid;
                  const active = targetId === d.id;
                  return (
                    <button
                      key={d.id}
                      onClick={() => setTargetId(d.id)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 12,
                        cursor: 'pointer',
                        background: active ? 'rgba(14, 116, 144, 0.34)' : 'rgba(10, 20, 38, 0.78)',
                        border: `1px solid ${active ? '#5ef2ff' : d.online ? 'rgba(74, 222, 128, 0.35)' : 'rgba(148,163,184,0.2)'}`,
                        color: '#e2e8f0',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{TIP_ICON[d.tip] || '📟'} {d.ad} {isMe ? '(Bu Cihaz)' : ''}</strong>
                        <span style={{ fontSize: 11, color: d.online ? '#4ade80' : '#94a3b8' }}>
                          {d.online ? '● Çevrimiçi' : '○ Çevrimdışı'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 4 }}>
                        {d.platform}
                        {d.pilYuzde != null ? ` · 🔋 %${d.pilYuzde}${d.sarjOluyor ? '⚡' : ''}` : ''}
                        {d.ramYuzde != null ? ` · RAM %${d.ramYuzde}` : ''}
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                        {d.hasAndroidBridge && <span className="cmd-badge" style={{ fontSize: 10 }}>APK Köprü ✓</span>}
                        {d.hasAccessibility && <span className="cmd-badge" style={{ fontSize: 10 }}>Otonom Kontrol ✓</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
              {devices.length <= 1 && (
                <div style={{ marginTop: 8, fontSize: 12.5, color: '#94a3b8' }}>
                  💡 Başka bir telefon veya bilgisayar henüz görünmüyorsa üstten <b>"➕ Telefon / PC Bağla"</b> sekmesinden 5 saniyede bağlayın.
                </div>
              )}
            </div>

            {/* KONTROL GÜVERTESİ */}
            <div className="cmd-card">
              <h3>⚡ Anlık Uzaktan Komutlar · Hedef: <span style={{ color: '#5ef2ff' }}>{selectedDevice ? selectedDevice.ad : targetId}</span></h3>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <button className="cmd-btn gold" disabled={busy} onClick={() => sendCmd('ring', {}, '🔔 Cihaz bulma alarmı gönderildi!')}>
                  🔔 Cihazı Çaldır / Bul
                </button>
                <button className="cmd-btn primary" disabled={busy} onClick={() => sendCmd('camera_snap', {}, '📸 Uzaktan canlı kamera açma isteği gönderildi!')}>
                  📸 Canlı Kamerayı Aç
                </button>
                <button className="cmd-btn" disabled={busy} onClick={() => sendCmd('wake', {}, '☀️ Uyandırma komutu gönderildi!')}>
                  ☀️ Uyandır
                </button>
                <button className="cmd-btn" disabled={busy} onClick={() => sendCmd('sleep', {}, '🌙 Uyku komutu gönderildi!')}>
                  🌙 Uyut
                </button>
              </div>

              {isPcTarget && (
                <div style={{ marginBottom: 12, padding: 10, borderRadius: 10, background: 'rgba(15, 28, 52, 0.72)', border: '1px solid rgba(94,242,255,0.28)' }}>
                  <div style={{ fontSize: 12, color: '#7dd3fc', marginBottom: 6 }}>💻 Bilgisayar Medya &amp; Güç Kontrolleri</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button className="cmd-btn" onClick={() => sendCmd('pc_action', { pcAction: 'vol_down' }, '🔉 PC sesi kısıldı')}>🔉 Ses -</button>
                    <button className="cmd-btn" onClick={() => sendCmd('pc_action', { pcAction: 'vol_up' }, '🔊 PC sesi açıldı')}>🔊 Ses +</button>
                    <button className="cmd-btn" onClick={() => sendCmd('pc_action', { pcAction: 'mute' }, '🔇 PC sessize alındı')}>🔇 Sessiz</button>
                    <button className="cmd-btn" onClick={() => sendCmd('pc_action', { pcAction: 'media_play' }, '⏯ Medya oynat/duraklat')}>⏯ Oynat/Duraklat</button>
                    <button className="cmd-btn" onClick={() => sendCmd('pc_action', { pcAction: 'media_next' }, '⏭ Sonraki parça')}>⏭ Sonraki</button>
                    <button className="cmd-btn gold" onClick={() => sendCmd('pc_action', { pcAction: 'lock' }, '🔒 PC kilitlendi')}>🔒 PC Kilitle</button>
                    <button className="cmd-btn" onClick={() => sendCmd('pc_action', { pcAction: 'sleep' }, '💤 PC uykuya alındı')}>💤 PC Uyut</button>
                  </div>
                </div>
              )}

              <div className="cmd-form-grid">
                <div>
                  <div className="cmd-badge" style={{ marginBottom: 6 }}>🔊 Uzaktan Sesli Konuştur</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="cmd-input" style={{ flex: 1 }} value={speakText} onChange={e => setSpeakText(e.target.value)} placeholder="Diğer cihazda sesli okunacak mesaj..." />
                    <button className="cmd-btn primary" disabled={busy || !speakText.trim()} onClick={() => { void sendCmd('speak', { text: speakText }, '🔊 Sesli mesaj gönderildi!'); setSpeakText(''); }}>
                      Okut
                    </button>
                  </div>
                </div>

                <div>
                  <div className="cmd-badge" style={{ marginBottom: 6 }}>🌐 Link / Video Gönder &amp; Aç</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="cmd-input" style={{ flex: 1 }} value={urlInput} onChange={e => setUrlInput(e.target.value)} placeholder="https://youtube.com/... veya site adresi" />
                    <button className="cmd-btn primary" disabled={busy || !urlInput.trim()} onClick={() => { void sendCmd('open_url', { url: urlInput }, '🌐 Bağlantı diğer cihazda açıldı!'); setUrlInput(''); }}>
                      Aç
                    </button>
                  </div>
                </div>

                <div>
                  <div className="cmd-badge" style={{ marginBottom: 6 }}>📱 Uygulama Aç (Android APK / PC)</div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
                    {QUICK_APPS.map(app => (
                      <button key={app} className="cmd-btn" style={{ fontSize: 11.5 }} onClick={() => sendCmd('open_app', { app }, `📱 ${app} açma komutu gönderildi!`)}>
                        {app}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="cmd-input" style={{ flex: 1 }} value={appInput} onChange={e => setAppInput(e.target.value)} placeholder="Başka uygulama adı (ör. Telegram, Discord)" />
                    <button className="cmd-btn" disabled={busy || !appInput.trim()} onClick={() => { void sendCmd('open_app', { app: appInput }, `📱 ${appInput} açılıyor`); setAppInput(''); }}>
                      Başlat
                    </button>
                  </div>
                </div>

                <div>
                  <div className="cmd-badge" style={{ marginBottom: 6 }}>📋 Panoya Metin Gönder (Ortak Pano)</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="cmd-input" style={{ flex: 1 }} value={clipInput} onChange={e => setClipInput(e.target.value)} placeholder="Kopyalanacak metin, IBAN, şifre veya not..." />
                    <button className="cmd-btn gold" disabled={busy || !clipInput.trim()} onClick={() => { void sendCmd('clipboard', { text: clipInput }, '📋 Metin hedef cihazın panosuna gönderildi!'); setClipInput(''); }}>
                      Gönder
                    </button>
                  </div>
                </div>
              </div>

              {/* Otonom Uzaktan Telefon Görevi + Sistem Ayarları */}
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(120,220,255,0.14)' }}>
                <div className="cmd-badge" style={{ marginBottom: 6 }}>🤖 Uzaktan Otonom Ekran Görevi (Hedef Android APK + Erişilebilirlik)</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1, minWidth: 220 }}
                    value={taskInput}
                    onChange={e => setTaskInput(e.target.value)}
                    placeholder="Örn: Spotify'ı aç ve son çalan listeyi başlat / WhatsApp'ı aç"
                  />
                  <button
                    className="cmd-btn primary"
                    disabled={busy || !taskInput.trim()}
                    onClick={() => { void sendCmd('agent_task', { task: taskInput }, '🤖 Otonom görev hedef cihaza iletildi!'); setTaskInput(''); }}
                  >
                    🚀 Görevi Çalıştır
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {QUICK_SETTINGS.map(s => (
                    <button key={s.id} className="cmd-btn" style={{ fontSize: 12 }} onClick={() => sendCmd('open_settings', { setting: s.id }, `⚙️ ${s.label} ayarı açıldı`)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* CANLI KOMUT SONUÇLARI */}
            {results.length > 0 && (
              <div className="cmd-card">
                <h3>📜 Canlı Komut Onayları</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 170, overflowY: 'auto' }}>
                  {results.slice(0, 10).map((r, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 9px', borderRadius: 8, background: 'rgba(12,24,44,0.72)' }}>
                      <span>{r.ok ? '✅' : '❌'} <b>{r.deviceAd}</b> · {r.mesaj}</span>
                      <small style={{ color: '#94a3b8' }}>{new Date(r.at).toLocaleTimeString('tr-TR')}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ TAB 2: TELEFON / TABLET / PC BAĞLA ═══ */}
        {tab === 'pair' && (
          <div className="cmd-form-grid">
            <div className="cmd-card">
              <h3>📲 Telefonunu veya Başka Tableti Bağla (5 Saniye)</h3>
              <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                1️⃣ <b>Hızlı Tarayıcı Bağlantısı</b> (Çaldır, Sesli Konuştur, Link Aç, Pano, Kamera):<br />
                Telefonundan aşağıdaki linki açıp aynı Google hesabınla giriş yapman yeterli:
              </p>
              <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                <input className="cmd-input" readOnly value={phonePairUrl} style={{ flex: 1 }} />
                <button className="cmd-btn primary" onClick={() => { navigator.clipboard?.writeText(phonePairUrl); setMsg('✓ Telefon bağlantı linki kopyalandı!'); }}>
                  📋 Kopyala
                </button>
              </div>
              <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                2️⃣ <b>Tam Kontrol (Uygulama Açma + Sistem Ayarları + Otonom Ekran Ajanı)</b>:<br />
                Aynı <b>Jarvis Mark VII APK</b>’sını telefonuna da kurarsan tabletinden telefonundaki tüm uygulamaları ve ekran görevlerini tam otonom yönetebilirsin!
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <a className="cmd-btn gold" href={apkUrl} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                  ⬇ Jarvis APK Linki
                </a>
                <button className="cmd-btn" onClick={() => { navigator.clipboard?.writeText(apkUrl); setMsg('✓ APK indirme linki kopyalandı!'); }}>
                  📋 APK Linkini Kopyala
                </button>
              </div>
            </div>

            <div className="cmd-card">
              <h3>💻 Windows / Mac / Linux Bilgisayar Bağla</h3>
              <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
                Bilgisayarına tek dosya <b>Jarvis PC Ajanı</b>’nı indirip çalıştırdığında, tabletinden bilgisayarının sesini, medyasını, uygulamalarını, linklerini ve ekran kilidini gerçek zamanlı kontrol edebilirsin.
              </p>
              <button className="cmd-btn primary" onClick={downloadPcAgent} style={{ marginBottom: 10 }}>
                ⬇ jarvis-pc-agent.mjs İndir
              </button>
              <div style={{ padding: 10, borderRadius: 10, background: 'rgba(4,10,20,0.85)', fontFamily: 'monospace', fontSize: 12.5, color: '#7ee7ff' }}>
                node jarvis-pc-agent.mjs
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
                Gereksinim: Node.js 18+ · Hiçbir ekstra paket (`npm install`) gerektirmez.
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 3: AKILLI EV & IoT / TV ═══ */}
        {tab === 'iot' && (
          <>
            {homeDevices.length > 0 && (
              <div className="cmd-card">
                <h3>🏠 Kayıtlı Akıllı Ev Cihazları</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                  {homeDevices.map(d => (
                    <button
                      key={d.id}
                      className={`cmd-btn ${(d.acik || d.durum === 'hazirlaniyor' || d.durum === 'demleniyor') ? 'primary' : ''}`}
                      style={{ padding: 12, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4 }}
                      onClick={() => toggleHome(d)}
                    >
                      <b>{d.tur === 'isik' ? '💡' : '☕'} {d.ad}</b>
                      <small style={{ opacity: 0.8 }}>{d.oda} · {d.tur === 'isik' ? (d.acik ? `Açık (%${d.parlaklik})` : 'Kapalı') : d.durum}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="cmd-card">
              <h3>⚡ Özel Akıllı Cihaz / TV / Home Assistant / ESP32 Webhook Ekle</h3>
              <div className="cmd-form-grid">
                <input className="cmd-input" value={iotAd} onChange={e => setIotAd(e.target.value)} placeholder="Cihaz adı (ör. Oda LED Şerit / Salon TV / Akıllı Priz)" />
                <div style={{ display: 'flex', gap: 6 }}>
                  <select className="cmd-input" value={iotTur} onChange={e => setIotTur(e.target.value as any)}>
                    <option value="iot">🏠 Akıllı Cihaz / IoT</option>
                    <option value="tv">📺 Akıllı TV</option>
                    <option value="pc">💻 Sunucu / PC Webhook</option>
                  </select>
                  <select className="cmd-input" value={iotMethod} onChange={e => setIotMethod(e.target.value as any)}>
                    <option value="POST">POST</option>
                    <option value="GET">GET</option>
                  </select>
                </div>
                <input className="cmd-input" value={iotUrl} onChange={e => setIotUrl(e.target.value)} placeholder="https://maker.ifttt.com/... veya Home Assistant / ESP32 URL" />
                <input className="cmd-input" value={iotHeaders} onChange={e => setIotHeaders(e.target.value)} placeholder='Başlıklar JSON (isteğe bağlı, ör. {"Authorization":"Bearer ..."})' />
              </div>
              <input className="cmd-input" style={{ width: '100%', marginTop: 8 }} value={iotBody} onChange={e => setIotBody(e.target.value)} placeholder='Gövde JSON (isteğe bağlı, ör. {"entity_id":"light.oda"})' />
              <button className="cmd-btn primary" style={{ marginTop: 8 }} onClick={addIot}>+ Akıllı Cihaz Kaydet</button>

              {iotList.length > 0 && (
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {iotList.map(item => (
                    <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(12,24,46,0.75)' }}>
                      <div>
                        <b>{TIP_ICON[item.tur] || '🏠'} {item.ad}</b>
                        <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{item.method} {item.url}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="cmd-btn gold" onClick={() => triggerIot(item.id)}>⚡ Tetikle</button>
                        <button className="cmd-btn" onClick={() => deleteIot(item.id)}>🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
