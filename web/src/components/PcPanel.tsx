// Bilgisayar Kontrolü, Görevler ve Çalışma Alanı Dosya Yöneticisi HUD Paneli.
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { headers } from '../lib/api';
import './pc.css';

export type PcSekme = 'sistem' | 'gorevler' | 'dosyalar';
export type GorevOncelik = 'dusuk' | 'normal' | 'kritik';

export interface SurecBilgi { pid: number; ad: string; cpu: number; ram: number }
export interface SistemTelemetri {
  hostname: string;
  platform: string;
  surum: string;
  mimari: string;
  acikKalma: string;
  cpuModel: string;
  cekirdek: number;
  cpuYuzde: number;
  ramYuzde: number;
  ramKullanilanGb: number;
  ramToplamGb: number;
  diskYuzde: number | null;
  diskKullanilanGb: number | null;
  diskToplamGb: number | null;
  surecler: SurecBilgi[];
  zaman: string;
}

export interface Gorev {
  id: string;
  baslik: string;
  oncelik: GorevOncelik;
  tamam: boolean;
  zaman?: string;
  eklendi: string;
}

export interface DosyaOge {
  ad: string;
  yol: string;
  klasor: boolean;
  boyut: number;
  guncellendi: string;
}

export interface PcState {
  sistem: SistemTelemetri;
  gorevler: Gorev[];
  dosyalar: { kok: string; klasor: string; ogeler: DosyaOge[] };
  uygulamalar: { id: string; ad: string; ikon: string; web: boolean }[];
  bildirim?: string;
  olay?: 'url_ac' | 'panel_ac';
  url?: string;
  ad?: string;
  sekme?: PcSekme;
}

export const getPc = (): Promise<PcState | null> =>
  fetch('/api/pc', { headers: headers() }).then(r => (r.ok ? r.json() : null)).catch(() => null);

export const getPcSistem = (): Promise<SistemTelemetri | null> =>
  fetch('/api/pc/sistem', { headers: headers() }).then(r => (r.ok ? r.json() : null)).catch(() => null);

export const pcGorevToggle = (id: string) =>
  fetch(`/api/pc/gorev/${encodeURIComponent(id)}`, { method: 'PATCH', headers: headers(), body: '{}' });

function barSinif(yuzde: number | null) {
  if (yuzde == null) return '';
  return yuzde >= 85 ? ' bad' : yuzde >= 65 ? ' warn' : '';
}

export function PcPanel({
  pc,
  initialTab = 'sistem',
  onClose,
  onUpdate,
  flash,
}: {
  pc: PcState;
  initialTab?: PcSekme;
  onClose(): void;
  onUpdate(yeni: PcState): void;
  flash(m: string): void;
}) {
  const [sekme, setSekme] = useState<PcSekme>(initialTab);
  const [gorevBaslik, setGorevBaslik] = useState('');
  const [gorevOncelik, setGorevOncelik] = useState<GorevOncelik>('normal');
  const [gorevZaman, setGorevZaman] = useState('');

  const [seciliYol, setSeciliYol] = useState('');
  const [dosyaAdi, setDosyaAdi] = useState('');
  const [dosyaIcerik, setDosyaIcerik] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);

  useEffect(() => { setSekme(initialTab); }, [initialTab]);

  // Panel açıkken donanım telemetrisini 3 saniyede bir canlı yenile
  useEffect(() => {
    const id = setInterval(() => {
      getPc().then(yeni => yeni && onUpdate(yeni));
    }, 3000);
    return () => clearInterval(id);
  }, [onUpdate]);

  // Dosyalar sekmesine ilk girişte ilk dosyayı otomatik göster
  useEffect(() => {
    if (sekme === 'dosyalar' && !dosyaAdi && pc.dosyalar.ogeler.length) {
      const ilk = pc.dosyalar.ogeler.find(o => !o.klasor);
      if (ilk) dosyaSec(ilk.yol);
    }
  }, [sekme]);

  const uygulamaBaslat = async (hedef: string) => {
    const r = await fetch('/api/pc/uygulama', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ hedef }),
    }).then(res => res.json()).catch(() => null);
    if (r?.acUrl) window.open(r.acUrl, '_blank', 'noopener,noreferrer');
    if (r?.ileti) flash(r.ileti);
  };

  const gorevEkle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gorevBaslik.trim()) return;
    const r = await fetch('/api/pc/gorev', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ baslik: gorevBaslik.trim(), oncelik: gorevOncelik, zaman: gorevZaman.trim() }),
    });
    if (r.ok) {
      setGorevBaslik('');
      setGorevZaman('');
      const y = await getPc();
      if (y) onUpdate(y);
    }
  };

  const gorevSil = async (id: string) => {
    await fetch(`/api/pc/gorev/${encodeURIComponent(id)}`, { method: 'DELETE', headers: headers() });
    const y = await getPc();
    if (y) onUpdate(y);
  };

  const dosyaSec = async (yol: string) => {
    setYukleniyor(true);
    try {
      const r = await fetch(`/api/pc/dosya?yol=${encodeURIComponent(yol)}`, { headers: headers() });
      if (r.ok) {
        const j = await r.json();
        setSeciliYol(j.yol);
        setDosyaAdi(j.yol);
        setDosyaIcerik(j.icerik ?? '');
      }
    } finally {
      setYukleniyor(false);
    }
  };

  const yeniDosya = () => {
    setSeciliYol('');
    setDosyaAdi('yeni-not.md');
    setDosyaIcerik('# Yeni Not\n\n');
  };

  const dosyaKaydet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dosyaAdi.trim()) return;
    const r = await fetch('/api/pc/dosya', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ yol: dosyaAdi.trim(), icerik: dosyaIcerik }),
    });
    if (r.ok) {
      setSeciliYol(dosyaAdi.trim());
      flash(`Dosya kaydedildi: ${dosyaAdi.trim()}`);
      const y = await getPc();
      if (y) onUpdate(y);
    }
  };

  const seciliDosyayiSil = async () => {
    if (!seciliYol) return;
    await fetch(`/api/pc/dosya?yol=${encodeURIComponent(seciliYol)}`, { method: 'DELETE', headers: headers() });
    setSeciliYol('');
    setDosyaAdi('');
    setDosyaIcerik('');
    const y = await getPc();
    if (y) onUpdate(y);
  };

  const s = pc.sistem;
  const acikGorevSayisi = pc.gorevler.filter(g => !g.tamam).length;

  return (
    <motion.div className="pc-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="pc-frame" initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10 }} onClick={e => e.stopPropagation()}>
        <i className="corner tl" /><i className="corner tr" /><i className="corner bl" /><i className="corner br" />
        <header className="pc-head">
          <span className="pc-title">BİLGİSAYAR & GÖREV KONTROLÜ</span>
          <span className="pc-host">{s.hostname} · {s.platform} ({s.mimari})</span>
          <span className="hp-sp" />
          <button className="vp-close" onClick={onClose} aria-label="Kapat">✕</button>
        </header>

        <nav className="pc-tabs" aria-label="Bilgisayar sekmeleri">
          <button className={sekme === 'sistem' ? 'on' : ''} onClick={() => setSekme('sistem')}>
            DONANIM & UYGULAMALAR
          </button>
          <button className={sekme === 'gorevler' ? 'on' : ''} onClick={() => setSekme('gorevler')}>
            GÖREVLER ({acikGorevSayisi})
          </button>
          <button className={sekme === 'dosyalar' ? 'on' : ''} onClick={() => setSekme('dosyalar')}>
            ÇALIŞMA ALANI DOSYALARI ({pc.dosyalar.ogeler.length})
          </button>
        </nav>

        <div className="pc-body">
          {sekme === 'sistem' && (
            <>
              <div className="pc-metrics">
                <div className="pc-mcard">
                  <header><span>İŞLEMCİ (CPU)</span><span>{s.cekirdek} Çekirdek</span></header>
                  <strong>%{s.cpuYuzde}</strong>
                  <div className={'pc-mbar' + barSinif(s.cpuYuzde)}><i style={{ width: `${Math.min(100, s.cpuYuzde)}%` }} /></div>
                  <span className="pc-sub" title={s.cpuModel}>{s.cpuModel}</span>
                </div>
                <div className="pc-mcard">
                  <header><span>BELLEK (RAM)</span><span>{s.ramKullanilanGb} / {s.ramToplamGb} GB</span></header>
                  <strong>%{s.ramYuzde}</strong>
                  <div className={'pc-mbar' + barSinif(s.ramYuzde)}><i style={{ width: `${Math.min(100, s.ramYuzde)}%` }} /></div>
                  <span className="pc-sub">Aktif sistem belleği</span>
                </div>
                <div className="pc-mcard">
                  <header><span>DİSK DEPOLAMA</span><span>{s.diskKullanilanGb ?? '—'} / {s.diskToplamGb ?? '—'} GB</span></header>
                  <strong>{s.diskYuzde != null ? `%${s.diskYuzde}` : '—'}</strong>
                  <div className={'pc-mbar' + barSinif(s.diskYuzde)}><i style={{ width: `${Math.min(100, s.diskYuzde ?? 0)}%` }} /></div>
                  <span className="pc-sub">Açık kalma: {s.acikKalma}</span>
                </div>
              </div>

              <div className="pc-sec-h">Hızlı Uygulama & Araç Başlatıcı</div>
              <div className="pc-apps">
                {pc.uygulamalar.map(u => (
                  <button key={u.id} className="pc-app-btn" onClick={() => uygulamaBaslat(u.id)}>
                    <span>{u.ad}</span>
                    <small>{u.web ? 'WEB' : 'YEREL'}</small>
                  </button>
                ))}
              </div>

              {s.surecler.length > 0 && (
                <>
                  <div className="pc-sec-h">Aktif Süreçler (En Yüksek Kaynak Kullanımı)</div>
                  <div className="pc-procs">
                    <div className="pc-proc-row head"><span>PID</span><span>SÜREÇ</span><span>CPU</span><span>RAM</span></div>
                    {s.surecler.map(p => (
                      <div key={p.pid} className="pc-proc-row">
                        <span>{p.pid}</span>
                        <span>{p.ad}</span>
                        <span>%{p.cpu}</span>
                        <span>%{p.ram}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {sekme === 'gorevler' && (
            <>
              <form className="pc-task-form" onSubmit={gorevEkle}>
                <input
                  className="grow"
                  value={gorevBaslik}
                  onChange={e => setGorevBaslik(e.target.value)}
                  placeholder="Yeni görev veya hatırlatma ekle…"
                />
                <input
                  className="time"
                  value={gorevZaman}
                  onChange={e => setGorevZaman(e.target.value)}
                  placeholder="Zaman (ör. 18:00)"
                />
                <select value={gorevOncelik} onChange={e => setGorevOncelik(e.target.value as GorevOncelik)}>
                  <option value="normal">Normal</option>
                  <option value="kritik">Kritik</option>
                  <option value="dusuk">Düşük</option>
                </select>
                <button type="submit" className="pc-btn">+ EKLE</button>
              </form>

              <div className="pc-task-list">
                {pc.gorevler.map(g => (
                  <div key={g.id} className={'pc-task-item' + (g.tamam ? ' done' : '')}>
                    <button className="pc-check" onClick={() => pcGorevToggle(g.id)} aria-label="Durumu değiştir">
                      {g.tamam ? '✓' : ''}
                    </button>
                    <span className="pc-task-t">{g.baslik}</span>
                    {g.zaman && <span className="pc-badge">{g.zaman}</span>}
                    {g.oncelik === 'kritik' && <span className="pc-badge kritik">KRİTİK</span>}
                    <button className="pc-del" onClick={() => gorevSil(g.id)} aria-label="Görevi sil">✕</button>
                  </div>
                ))}
                {!pc.gorevler.length && <p className="muted small">Henüz kayıtlı görev yok.</p>}
              </div>
            </>
          )}

          {sekme === 'dosyalar' && (
            <div className="pc-files-wrap">
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span className="pc-sec-h">calisma-alani/</span>
                  <button type="button" className="pc-btn ghost" style={{ padding: '3px 10px', fontSize: 12 }} onClick={yeniDosya}>+ Yeni</button>
                </div>
                <div className="pc-file-list">
                  {pc.dosyalar.ogeler.map(o => (
                    <button
                      key={o.yol}
                      type="button"
                      className={'pc-file-row' + (seciliYol === o.yol ? ' on' : '')}
                      onClick={() => !o.klasor && dosyaSec(o.yol)}
                    >
                      <span>{o.klasor ? `📁 ${o.ad}` : o.ad}</span>
                      {!o.klasor && <small>{o.boyut} B</small>}
                    </button>
                  ))}
                </div>
              </div>

              <form className="pc-file-form" onSubmit={dosyaKaydet}>
                <input
                  value={dosyaAdi}
                  onChange={e => setDosyaAdi(e.target.value)}
                  placeholder="Dosya adı (ör. plan.md, otomasyon.py)"
                  spellCheck={false}
                />
                <textarea
                  value={yukleniyor ? 'Yükleniyor…' : dosyaIcerik}
                  onChange={e => setDosyaIcerik(e.target.value)}
                  placeholder="Dosya içeriği…"
                  spellCheck={false}
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  {seciliYol && (
                    <button type="button" className="pc-btn danger" onClick={seciliDosyayiSil}>Dosyayı Sil</button>
                  )}
                  <button type="submit" className="pc-btn">Kaydet</button>
                </div>
              </form>
            </div>
          )}
        </div>

        <p className="pc-hint">
          Sesle de yönetebilirsiniz: "Jarvis, sistem durumu nedir?", "Görev ekle: Yarın 14:00 toplantı", "plan.md dosyası oluştur içine hedefleri yaz", "VS Code aç".
        </p>
      </motion.div>
    </motion.div>
  );
}
