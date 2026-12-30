// 🤖 STARK MARK VIII — İLERİ TEKNOLOJİ, KONSEY, ŞİFRELİ KASA, AĞ RADARI & AKIŞ EDİTÖRÜ (#11, #12, #13, #15)
import { useEffect, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type TechTab = 'council' | 'vault' | 'net' | 'flows';

interface CouncilResult {
  soru: string;
  uyeler: { rol: string; ikon: string; gorus: string; guven: number }[];
  karar: string;
  aksiyonlar: string[];
  konusma: string;
}

interface VaultEntry {
  id: string;
  baslik: string;
  kullanici: string;
  sifre: string;
  not: string;
  tarih: string;
}

type FlowBlockType = 'hava' | 'kur' | 'haber' | 'takvim' | 'github' | 'ai_ozet' | 'sesli_oku';
interface FlowBlock { id: string; tip: FlowBlockType; ayar: string }
interface AutomationFlow { id: string; ad: string; bloklar: FlowBlock[]; sonCalisma?: string }

const VAULT_KEY = 'jarvis.vault.v1';

const BLOCK_META: Record<FlowBlockType, { label: string; ikon: string; placeholder: string; color: string }> = {
  hava: { label: 'Hava Durumu', ikon: '🌤️', placeholder: 'Şehir (ör. İzmir)', color: '#38bdf8' },
  kur: { label: 'Canlı Kurlar', ikon: '💱', placeholder: 'USD,EUR', color: '#4ade80' },
  haber: { label: 'Gündem Haberleri', ikon: '📰', placeholder: 'Konu (ör. teknoloji)', color: '#fbbf24' },
  takvim: { label: 'Takvim', ikon: '📅', placeholder: 'Yaklaşan etkinlikler', color: '#c084fc' },
  github: { label: 'GitHub Durum', ikon: '🐙', placeholder: 'Son commit özeti', color: '#94a3b8' },
  ai_ozet: { label: 'AI Sentez', ikon: '🧠', placeholder: 'Özet talimatı', color: '#f472b6' },
  sesli_oku: { label: 'Sesli Oku', ikon: '🔊', placeholder: 'Otomatik son çıktıyı okur', color: '#fb923c' },
};

const COUNCIL_PRESETS = [
  'Kendi SaaS ürünümü tek başıma mı geliştirmeliyim yoksa bir ortak mı almalıyım?',
  'Birikimimi altın, döviz ve teknoloji hisseleri arasında nasıl paylaştırmalıyım?',
  'Yeni bir mobil oyun/uygulama projesi için yapay zekâ destekli en hızlı mimari hangisi?',
];

// ── Client-side Zero-Knowledge AES-GCM 256-bit WebCrypto helpers ──
function toB64(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach(b => { s += String.fromCharCode(b); });
  return btoa(s);
}
function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function deriveAesKey(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function encryptVault(pin: string, entries: VaultEntry[]): Promise<string> {
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);
  const key = await deriveAesKey(pin, salt);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(entries)));
  return JSON.stringify({ v: 1, salt: toB64(salt), iv: toB64(iv), data: toB64(new Uint8Array(cipher)) });
}
async function decryptVault(pin: string, raw: string): Promise<VaultEntry[]> {
  const parsed = JSON.parse(raw);
  const salt = fromB64(parsed.salt);
  const iv = fromB64(parsed.iv);
  const data = fromB64(parsed.data);
  const key = await deriveAesKey(pin, salt);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return JSON.parse(new TextDecoder().decode(plain)) as VaultEntry[];
}
function generateStrongPassword(len = 18): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*_-+=';
  const rnd = new Uint32Array(len);
  crypto.getRandomValues(rnd);
  return Array.from(rnd, v => chars[v % chars.length]).join('');
}

export default function TechOpsSuite({
  initialTab = 'council',
  onClose,
  onSpeak,
}: {
  initialTab?: TechTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<TechTab>(initialTab);
  const [err, setErr] = useState('');

  // ── #11 ÇOKLU AI KONSEYİ ──
  const [cQ, setCQ] = useState('');
  const [cBusy, setCBusy] = useState(false);
  const [cOut, setCOut] = useState<CouncilResult | null>(null);

  // ── #12 STARK ŞİFRELİ KASA ──
  const [vaultExists, setVaultExists] = useState(() => !!localStorage.getItem(VAULT_KEY));
  const [vaultPin, setVaultPin] = useState('');
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [revealId, setRevealId] = useState<string | null>(null);
  const [vTitle, setVTitle] = useState('');
  const [vUser, setVUser] = useState('');
  const [vPass, setVPass] = useState('');
  const [vNote, setVNote] = useState('');
  const [vMsg, setVMsg] = useState('');

  // ── #13 AĞ, HIZ & TABLET SENSÖR RADARI ──
  const [netBusy, setNetBusy] = useState(false);
  const [netStats, setNetStats] = useState<{ pingMs: number; jitterMs: number; mbps: number; ip: string; bolge: string } | null>(null);
  const [uptimeInput, setUptimeInput] = useState('https://jarvis-gorkem.cloud.run, https://github.com, https://google.com');
  const [uptimeBusy, setUptimeBusy] = useState(false);
  const [uptimeRes, setUptimeRes] = useState<{ url: string; ok: boolean; status: number; ms: number; hata?: string }[]>([]);
  const [orient, setOrient] = useState<{ a: number; b: number; g: number }>({ a: 0, b: 0, g: 0 });
  const [accel, setAccel] = useState<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });
  const [battery, setBattery] = useState<{ pct: number; charging: boolean } | null>(null);
  const [touches, setTouches] = useState(0);

  // ── #15 GÖRSEL OTOMASYON AKIŞ EDİTÖRÜ ──
  const [flows, setFlows] = useState<AutomationFlow[]>([]);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [flowName, setFlowName] = useState('Yeni Stark Akışı');
  const [blocks, setBlocks] = useState<FlowBlock[]>([
    { id: 'b1', tip: 'hava', ayar: 'İzmir' },
    { id: 'b2', tip: 'kur', ayar: 'USD,EUR' },
    { id: 'b3', tip: 'ai_ozet', ayar: 'Kısa günlük özet çıkar' },
    { id: 'b4', tip: 'sesli_oku', ayar: '' },
  ]);
  const [runBusy, setRunBusy] = useState<string | null>(null);
  const [runTrace, setRunTrace] = useState<{ flowAd: string; adimlar: { tip: FlowBlockType; cikti: string }[]; sesMetni: string } | null>(null);

  useEffect(() => {
    setErr('');
    if (tab === 'flows') loadFlows();
  }, [tab]);

  // Live hardware sensors for #13
  useEffect(() => {
    if (tab !== 'net') return;
    const onOrient = (e: DeviceOrientationEvent) => {
      setOrient({
        a: Math.round(e.alpha || 0),
        b: Math.round(e.beta || 0),
        g: Math.round(e.gamma || 0),
      });
    };
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity || e.acceleration;
      if (g) {
        setAccel({
          x: Math.round((g.x || 0) * 10) / 10,
          y: Math.round((g.y || 0) * 10) / 10,
          z: Math.round((g.z || 0) * 10) / 10,
        });
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('devicemotion', onMotion);
    if ((navigator as any).getBattery) {
      (navigator as any).getBattery().then((b: any) => {
        setBattery({ pct: Math.round((b.level || 0) * 100), charging: !!b.charging });
      }).catch(() => {});
    }
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [tab]);

  // ── #11 Handlers ──
  const runCouncil = async (qOverride?: string) => {
    const soru = (qOverride ?? cQ).trim();
    if (!soru) return setErr('Konseye sorulacak kararı veya soruyu yazın.');
    setErr('');
    setCQ(soru);
    setCBusy(true);
    try {
      const r = await fetch('/api/council/debate', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ soru }),
      });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || 'Konsey oturumu başarısız.');
      setCOut(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setCBusy(false);
    }
  };

  // ── #12 Vault Handlers ──
  const unlockOrCreateVault = async () => {
    if (vaultPin.trim().length < 4) return setErr('Ana PIN en az 4 karakter olmalıdır.');
    setErr('');
    setVMsg('');
    const existing = localStorage.getItem(VAULT_KEY);
    try {
      if (!existing) {
        const enc = await encryptVault(vaultPin, []);
        localStorage.setItem(VAULT_KEY, enc);
        setVaultExists(true);
        setEntries([]);
        setUnlockedPin(vaultPin);
        setVaultPin('');
        setVMsg('Yeni AES-256 şifreli kasa oluşturuldu.');
      } else {
        const dec = await decryptVault(vaultPin, existing);
        setEntries(dec);
        setUnlockedPin(vaultPin);
        setVaultPin('');
      }
    } catch {
      setErr('PIN hatalı — kasa açılamadı.');
    }
  };

  const persistVault = async (next: VaultEntry[]) => {
    if (!unlockedPin) return;
    const enc = await encryptVault(unlockedPin, next);
    localStorage.setItem(VAULT_KEY, enc);
    setEntries(next);
  };

  const addVaultEntry = async () => {
    if (!vTitle.trim() || !vPass.trim()) return setErr('Başlık ve şifre/sır alanı zorunludur.');
    setErr('');
    const item: VaultEntry = {
      id: crypto.randomUUID().slice(0, 10),
      baslik: vTitle.trim(),
      kullanici: vUser.trim(),
      sifre: vPass.trim(),
      not: vNote.trim(),
      tarih: new Date().toLocaleDateString('tr-TR'),
    };
    await persistVault([item, ...entries]);
    setVTitle(''); setVUser(''); setVPass(''); setVNote('');
    setVMsg('Kayıt AES-256 ile cihazda şifrelendi ✓');
  };

  const deleteVaultEntry = async (id: string) => {
    await persistVault(entries.filter(e => e.id !== id));
  };

  const lockVault = () => {
    setUnlockedPin(null);
    setEntries([]);
    setRevealId(null);
    setVMsg('Kasa kilitlendi.');
  };

  // ── #13 Network Handlers ──
  const runSpeedTest = async () => {
    setErr('');
    setNetBusy(true);
    try {
      const rtts: number[] = [];
      let ip = '-';
      let bolge = '-';
      for (let i = 0; i < 4; i++) {
        const t0 = performance.now();
        const r = await fetch(`/api/net/ping?t=${Date.now()}_${i}`, { headers: authHeaders(), cache: 'no-store' });
        const d = await r.json();
        rtts.push(performance.now() - t0);
        if (d?.ip) ip = d.ip;
        if (d?.bolge) bolge = d.bolge;
      }
      const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
      const jitter = rtts.reduce((a, b) => a + Math.abs(b - avg), 0) / rtts.length;

      const dl0 = performance.now();
      const blobRes = await fetch(`/api/net/speed-blob?t=${Date.now()}`, { headers: authHeaders(), cache: 'no-store' });
      const buf = await blobRes.arrayBuffer();
      const dlSec = Math.max(0.01, (performance.now() - dl0) / 1000);
      const mbps = (buf.byteLength * 8) / (dlSec * 1_000_000);

      setNetStats({
        pingMs: Math.round(avg),
        jitterMs: Math.round(jitter),
        mbps: Math.round(mbps * 10) / 10,
        ip,
        bolge,
      });
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setNetBusy(false);
    }
  };

  const runUptime = async () => {
    const urls = uptimeInput.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
    if (!urls.length) return;
    setUptimeBusy(true);
    try {
      const r = await fetch('/api/net/uptime', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      const d = await r.json();
      if (d?.ok) setUptimeRes(d.sonuclar || []);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setUptimeBusy(false);
    }
  };

  // ── #15 Flow Handlers ──
  const loadFlows = async () => {
    try {
      const r = await fetch('/api/flows', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) setFlows(d.akislar || []);
    } catch {}
  };

  const addBlock = (tip: FlowBlockType) => {
    setBlocks(prev => [...prev, { id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, tip, ayar: '' }]);
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    setBlocks(prev => {
      const j = idx + dir;
      if (j < 0 || j >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[j]] = [copy[j], copy[idx]];
      return copy;
    });
  };

  const saveFlow = async () => {
    if (!flowName.trim() || blocks.length === 0) return setErr('Akış adı ve en az 1 blok gerekli.');
    setErr('');
    const r = await fetch('/api/flows', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editId, ad: flowName, bloklar: blocks }),
    });
    const d = await r.json();
    if (d?.ok) {
      setFlows(d.akislar || []);
      setEditId(undefined);
    }
  };

  const deleteFlow = async (id: string) => {
    const r = await fetch(`/api/flows/${id}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) setFlows(d.akislar || []);
  };

  const runFlow = async (flow: AutomationFlow) => {
    setErr('');
    setRunBusy(flow.id);
    try {
      const r = await fetch(`/api/flows/${flow.id}/run`, { method: 'POST', headers: authHeaders() });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || 'Akış çalıştırılamadı.');
      setRunTrace({ flowAd: flow.ad, adimlar: d.adimlar || [], sesMetni: d.sesMetni || '' });
      if (d.sesMetni) onSpeak?.(d.sesMetni);
      loadFlows();
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setRunBusy(null);
    }
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark İleri Teknoloji ve Otomasyon Süiti">
      <div className="cmd-header">
        <div className="cmd-title">🤖 STARK MARK VIII · İLERİ TEKNOLOJİ &amp; OTOMASYON</div>
        <button className="cmd-close" onClick={onClose}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'council' ? 'active' : ''}`} onClick={() => setTab('council')}>🧬 Çoklu AI Konseyi</button>
        <button className={`cmd-tab ${tab === 'vault' ? 'active' : ''}`} onClick={() => setTab('vault')}>🔐 Şifreli Kasa</button>
        <button className={`cmd-tab ${tab === 'net' ? 'active' : ''}`} onClick={() => setTab('net')}>📡 Ağ &amp; Sensör Radarı</button>
        <button className={`cmd-tab ${tab === 'flows' ? 'active' : ''}`} onClick={() => setTab('flows')}>🧩 Görsel Akış Editörü</button>
      </div>

      <div className="cmd-body">
        {err && <div className="cmd-card" style={{ borderColor: '#f87171', color: '#fecaca' }}>⚠️ {err}</div>}

        {/* ═══ #11 ÇOKLU AI KONSEYİ ═══ */}
        {tab === 'council' && (
          <>
            <div className="cmd-card">
              <h3>🧬 Çoklu AI Konseyi (3 Uzman Paralel Tartışma → Ortak Karar)</h3>
              <textarea
                className="cmd-textarea"
                rows={3}
                value={cQ}
                onChange={e => setCQ(e.target.value)}
                placeholder="Büyük bir karar, iş fikri, yatırım veya teknik ikilem yazın..."
              />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {COUNCIL_PRESETS.map((p, i) => (
                  <button key={i} className="cmd-btn" style={{ fontSize: 11.5 }} onClick={() => runCouncil(p)}>
                    ⚡ {p.slice(0, 44)}...
                  </button>
                ))}
              </div>
              <button className="cmd-btn primary" style={{ marginTop: 10 }} disabled={cBusy} onClick={() => runCouncil()}>
                {cBusy ? '🧬 3 uzman paralel tartışıyor...' : '⚖️ Konseyi Topla'}
              </button>
            </div>

            {cOut && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 12 }}>
                  {cOut.uyeler.map((u, i) => (
                    <div key={i} className="cmd-card" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <strong style={{ color: '#7dd3fc' }}>{u.ikon} {u.rol}</strong>
                        <span className="cmd-badge">Güven %{u.guven}</span>
                      </div>
                      <p style={{ fontSize: 13.5, lineHeight: 1.5, margin: 0, color: '#e2e8f0' }}>{u.gorus}</p>
                    </div>
                  ))}
                </div>

                <div className="cmd-card" style={{ borderColor: '#fbbf24', boxShadow: '0 0 24px rgba(251,191,36,0.16)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3 style={{ color: '#fde68a', margin: 0 }}>⚖️ Konsey Ortak Kararı</h3>
                    <button className="cmd-btn gold" onClick={() => onSpeak?.(cOut.konusma || cOut.karar)}>🔊 Kararı Dinle</button>
                  </div>
                  <p style={{ lineHeight: 1.58, color: '#fffbeb' }}>{cOut.karar}</p>
                  {cOut.aksiyonlar.length > 0 && (
                    <div>
                      <div className="cmd-badge">🎯 Somut Aksiyonlar</div>
                      <ol style={{ paddingLeft: 20, marginTop: 6 }}>
                        {cOut.aksiyonlar.map((a, i) => <li key={i}>{a}</li>)}
                      </ol>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* ═══ #12 STARK ŞİFRELİ KASA (ZERO-KNOWLEDGE AES-GCM 256) ═══ */}
        {tab === 'vault' && (
          <>
            {!unlockedPin ? (
              <div className="cmd-card" style={{ maxWidth: 460, margin: '12px auto', textAlign: 'center' }}>
                <h3>🔐 Stark Zero-Knowledge Şifreli Kasa</h3>
                <p style={{ fontSize: 12.5, color: '#94a3b8' }}>
                  Verileriniz <b>PBKDF2 (100.000 tur) + AES-GCM 256-bit</b> ile yalnızca bu cihazda şifrelenir; sunucuya asla gönderilmez.
                </p>
                <input
                  className="cmd-input"
                  type="password"
                  value={vaultPin}
                  onChange={e => setVaultPin(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && unlockOrCreateVault()}
                  placeholder={vaultExists ? 'Ana Kasa PIN kodunuzu girin' : 'Yeni Ana Kasa PIN kodu belirleyin (min 4 karakter)'}
                  style={{ marginBottom: 10, textAlign: 'center' }}
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                  <button className="cmd-btn primary" onClick={unlockOrCreateVault}>
                    {vaultExists ? '🔓 Kasayı Aç' : '🛡️ Yeni Kasa Oluştur'}
                  </button>
                </div>
                {vMsg && <div style={{ marginTop: 10, fontSize: 12.5, color: '#4ade80' }}>{vMsg}</div>}
              </div>
            ) : (
              <>
                <div className="cmd-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3>🔓 Kasa Açık ({entries.length} şifreli kayıt)</h3>
                    <button className="cmd-btn" onClick={lockVault}>🔒 Kasayı Kilitle</button>
                  </div>
                  <div className="cmd-form-grid" style={{ marginTop: 8 }}>
                    <input className="cmd-input" value={vTitle} onChange={e => setVTitle(e.target.value)} placeholder="Başlık (ör. Banka / Sunucu / API)" />
                    <input className="cmd-input" value={vUser} onChange={e => setVUser(e.target.value)} placeholder="Kullanıcı adı / E-posta" />
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input className="cmd-input" style={{ flex: 1 }} value={vPass} onChange={e => setVPass(e.target.value)} placeholder="Şifre veya gizli anahtar" />
                      <button className="cmd-btn gold" onClick={() => setVPass(generateStrongPassword())}>🎲 Üret</button>
                    </div>
                    <input className="cmd-input" value={vNote} onChange={e => setVNote(e.target.value)} placeholder="Kısa not (isteğe bağlı)" />
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                    <button className="cmd-btn primary" onClick={addVaultEntry}>💾 Şifrele &amp; Kaydet</button>
                    {vMsg && <span style={{ fontSize: 12.5, color: '#4ade80' }}>{vMsg}</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {entries.map(e => (
                    <div key={e.id} className="cmd-card" style={{ marginBottom: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <strong style={{ color: '#7dd3fc' }}>{e.baslik}</strong>
                          {e.kullanici && <span style={{ marginLeft: 8, fontSize: 12.5, color: '#94a3b8' }}>{e.kullanici}</span>}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="cmd-btn" onClick={() => setRevealId(revealId === e.id ? null : e.id)}>
                            {revealId === e.id ? '🙈 Gizle' : '👁️ Göster'}
                          </button>
                          <button className="cmd-btn gold" onClick={() => { navigator.clipboard?.writeText(e.sifre); setVMsg(`${e.baslik} kopyalandı ✓`); }}>📋 Kopyala</button>
                          <button className="cmd-btn" onClick={() => deleteVaultEntry(e.id)}>🗑️</button>
                        </div>
                      </div>
                      <div style={{ fontFamily: 'monospace', marginTop: 6, color: '#fde68a', fontSize: 13 }}>
                        {revealId === e.id ? e.sifre : '••••••••••••••••'}
                      </div>
                      {e.not && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{e.not}</div>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {/* ═══ #13 AĞ, HIZ & TABLET SENSÖR RADARI ═══ */}
        {tab === 'net' && (
          <>
            <div className="cmd-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h3>⚡ Gerçek Hız, Ping &amp; Jitter Ölçümü</h3>
                <button className="cmd-btn primary" disabled={netBusy} onClick={runSpeedTest}>
                  {netBusy ? '📡 Ölçülüyor...' : '⚡ Hız & Ping Testi Başlat'}
                </button>
              </div>
              <div className="cmd-kpis" style={{ marginTop: 10 }}>
                <div className="cmd-kpi"><span>İndirme Hızı</span><strong>{netStats ? `${netStats.mbps} Mbps` : '—'}</strong></div>
                <div className="cmd-kpi"><span>Ping (RTT)</span><strong>{netStats ? `${netStats.pingMs} ms` : '—'}</strong></div>
                <div className="cmd-kpi"><span>Jitter</span><strong>{netStats ? `${netStats.jitterMs} ms` : '—'}</strong></div>
                <div className="cmd-kpi"><span>Sunucu / IP</span><strong style={{ fontSize: 13 }}>{netStats ? `${netStats.bolge}` : '—'}</strong></div>
              </div>
              {netStats && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 6 }}>Görünen IP: {netStats.ip}</div>}
            </div>

            <div className="cmd-form-grid">
              <div className="cmd-card">
                <h3>🌐 Site Uptime Monitörü</h3>
                <textarea className="cmd-textarea" rows={2} value={uptimeInput} onChange={e => setUptimeInput(e.target.value)} />
                <button className="cmd-btn gold" style={{ marginTop: 8 }} disabled={uptimeBusy} onClick={runUptime}>
                  {uptimeBusy ? 'Kontrol ediliyor...' : '🔍 Siteleri Kontrol Et'}
                </button>
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {uptimeRes.map((u, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 8px', borderRadius: 8, background: 'rgba(15,23,42,0.72)' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.ok ? '🟢' : '🔴'} {u.url}</span>
                      <b style={{ color: u.ok ? '#4ade80' : '#f87171', whiteSpace: 'nowrap', marginLeft: 8 }}>
                        {u.ok ? `${u.status} · ${u.ms} ms` : (u.hata || `HTTP ${u.status}`)}
                      </b>
                    </div>
                  ))}
                </div>
              </div>

              <div className="cmd-card">
                <h3>📱 Canlı Tablet Sensör Laboratuvarı</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12.5 }}>
                  <div style={{ padding: 8, borderRadius: 8, background: 'rgba(15,23,42,0.7)' }}>
                    <div style={{ color: '#7dd3fc' }}>Jiroskop (°)</div>
                    <b>α:{orient.a} · β:{orient.b} · γ:{orient.g}</b>
                  </div>
                  <div style={{ padding: 8, borderRadius: 8, background: 'rgba(15,23,42,0.7)' }}>
                    <div style={{ color: '#7dd3fc' }}>İvmeölçer (m/s²)</div>
                    <b>X:{accel.x} · Y:{accel.y} · Z:{accel.z}</b>
                  </div>
                  <div style={{ padding: 8, borderRadius: 8, background: 'rgba(15,23,42,0.7)' }}>
                    <div style={{ color: '#7dd3fc' }}>Ekran &amp; DPR</div>
                    <b>{window.screen.width}×{window.screen.height} @{window.devicePixelRatio.toFixed(1)}x</b>
                  </div>
                  <div style={{ padding: 8, borderRadius: 8, background: 'rgba(15,23,42,0.7)' }}>
                    <div style={{ color: '#7dd3fc' }}>Batarya / Ağ</div>
                    <b>{battery ? `%${battery.pct}${battery.charging ? ' ⚡' : ''}` : 'N/A'} · {navigator.onLine ? 'Online' : 'Offline'}</b>
                  </div>
                </div>
                <div
                  onTouchStart={e => setTouches(e.touches.length)}
                  onTouchMove={e => setTouches(e.touches.length)}
                  onTouchEnd={e => setTouches(e.touches.length)}
                  onPointerDown={() => setTouches(t => Math.max(1, t))}
                  onPointerUp={() => setTouches(0)}
                  style={{
                    marginTop: 10,
                    padding: 14,
                    borderRadius: 10,
                    textAlign: 'center',
                    border: '1px dashed rgba(56,189,248,0.45)',
                    background: 'rgba(8,20,38,0.7)',
                    userSelect: 'none',
                    touchAction: 'none',
                    fontSize: 12.5,
                  }}
                >
                  ✋ Çoklu Dokunmatik Test Alanı — Aktif Temas: <b style={{ color: '#38bdf8' }}>{touches}</b>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ═══ #15 GÖRSEL OTOMASYON AKIŞ EDİTÖRÜ ═══ */}
        {tab === 'flows' && (
          <>
            <div className="cmd-card">
              <h3>🧩 Görsel Düğüm Zinciri Oluşturucu</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <input className="cmd-input" style={{ flex: 1, minWidth: 200 }} value={flowName} onChange={e => setFlowName(e.target.value)} placeholder="Akış adı (ör. Akşam Brifingim)" />
                <button className="cmd-btn primary" onClick={saveFlow}>💾 Akışı Kaydet</button>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {(Object.keys(BLOCK_META) as FlowBlockType[]).map(t => (
                  <button key={t} className="cmd-btn" style={{ fontSize: 12 }} onClick={() => addBlock(t)}>
                    + {BLOCK_META[t].ikon} {BLOCK_META[t].label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {blocks.map((b, idx) => {
                  const meta = BLOCK_META[b.tip];
                  return (
                    <div key={b.id}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 10px', borderRadius: 10, background: 'rgba(12,24,46,0.82)', border: `1px solid ${meta.color}` }}>
                        <span style={{ fontWeight: 700, color: meta.color, minWidth: 130 }}>{idx + 1}. {meta.ikon} {meta.label}</span>
                        <input
                          className="cmd-input"
                          style={{ flex: 1 }}
                          value={b.ayar}
                          onChange={e => setBlocks(prev => prev.map(x => x.id === b.id ? { ...x, ayar: e.target.value } : x))}
                          placeholder={meta.placeholder}
                        />
                        <button className="cmd-btn" onClick={() => moveBlock(idx, -1)}>↑</button>
                        <button className="cmd-btn" onClick={() => moveBlock(idx, 1)}>↓</button>
                        <button className="cmd-btn" onClick={() => setBlocks(prev => prev.filter(x => x.id !== b.id))}>✕</button>
                      </div>
                      {idx < blocks.length - 1 && (
                        <div style={{ textAlign: 'center', color: '#38bdf8', fontSize: 12, lineHeight: '14px' }}>↓</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="cmd-card">
              <h3>⚡ Kayıtlı Otomasyon Akışları</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {flows.map(f => (
                  <div key={f.id} style={{ padding: 10, borderRadius: 10, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(56,189,248,0.25)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <strong>{f.ad}</strong>
                        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                          {f.bloklar.map(b => `${BLOCK_META[b.tip]?.ikon || ''} ${BLOCK_META[b.tip]?.label || b.tip}`).join(' → ')}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="cmd-btn primary" disabled={runBusy === f.id} onClick={() => runFlow(f)}>
                          {runBusy === f.id ? '⏳ Çalışıyor...' : '▶ Çalıştır'}
                        </button>
                        <button className="cmd-btn" onClick={() => { setEditId(f.id); setFlowName(f.ad); setBlocks(f.bloklar); }}>✏️ Düzenle</button>
                        <button className="cmd-btn" onClick={() => deleteFlow(f.id)}>🗑️</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {runTrace && (
              <div className="cmd-card" style={{ borderColor: '#4ade80' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h3>✅ Çalışma İzlemesi · {runTrace.flowAd}</h3>
                  {runTrace.sesMetni && <button className="cmd-btn gold" onClick={() => onSpeak?.(runTrace.sesMetni)}>🔊 Dinle</button>}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                  {runTrace.adimlar.map((a, i) => (
                    <div key={i} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(6,28,44,0.8)', fontSize: 13 }}>
                      <b style={{ color: BLOCK_META[a.tip]?.color || '#7dd3fc' }}>{BLOCK_META[a.tip]?.ikon} {BLOCK_META[a.tip]?.label}:</b> {a.cikti}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
