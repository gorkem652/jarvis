// Jarvis Mark V · Hermes Komuta Merkezi (Beceriler & Hafıza Arama · Paralel Alt Ajanlar · Otomasyonlar · Telegram & Güvenlik)
import { useEffect, useState } from 'react';
import { authHeaders, headers } from '../lib/api';
import './hermes-panel.css';

export interface HermesBeceri {
  id: string;
  ad: string;
  aciklama: string;
  tetikleyiciler: string[];
  talimat: string;
  kullanim: number;
  kaynak: 'oto' | 'kullanici' | 'hazir';
  aktif: boolean;
  guncellendi: string;
}

export interface HermesOtomasyon {
  id: string;
  ad: string;
  komut: string;
  tur: 'gunluk' | 'saatlik' | 'takip';
  saat?: string;
  aralikDk?: number;
  aktif: boolean;
  telegramGonder: boolean;
  sonCalisma: string | null;
  sonCikti: string | null;
  calismaSayisi: number;
}

export interface AltAjanAdim {
  ajan: string;
  baslik: string;
  durum: 'bekliyor' | 'calisiyor' | 'tamam' | 'hata';
  ozet: string;
  ms: number;
}

export interface AltAjanKayit {
  id: string;
  gorev: string;
  rapor: string;
  kisaOzet: string;
  adimlar: AltAjanAdim[];
  sureMs: number;
  tarih: string;
}

interface HermesDurum {
  beceriler: HermesBeceri[];
  otomasyonlar: HermesOtomasyon[];
  altAjanGecmisi: AltAjanKayit[];
  guvenlik: { otoOgrenme: boolean; injectionKoruma: boolean; telegramKilidi: boolean };
  istatistik: { ogrenilenBeceri: number; ogrenilenHafiza: number; calisanOtomasyon: number; altAjanGorevi: number; telegramMesaji: number };
  hafizaSayisi: number;
  telegram: { aktif: boolean; botAdi: string; izinliChatId: string; sonMesajAt: string | null; tokenVar: boolean };
}

interface AramaSonucu {
  tur: 'hafiza' | 'beceri' | 'sohbet' | 'otomasyon';
  baslik: string;
  icerik: string;
  tarih?: string;
}

type Sekme = 'beceriler' | 'altajan' | 'otomasyon' | 'telegram';

export function HermesPanel({
  onKapat,
  canliAdimlar,
  onMesaj,
}: {
  onKapat(): void;
  canliAdimlar?: AltAjanAdim[] | null;
  onMesaj?(m: string): void;
}) {
  const [sekme, setSekme] = useState<Sekme>('beceriler');
  const [durum, setDurum] = useState<HermesDurum | null>(null);
  const [bildirim, setBildirim] = useState<{ text: string; err?: boolean } | null>(null);

  // Beceriler & Geçmiş Arama
  const [araQ, setAraQ] = useState('');
  const [araSonuc, setAraSonuc] = useState<AramaSonucu[] | null>(null);
  const [beceriAd, setBeceriAd] = useState('');
  const [beceriTetik, setBeceriTetik] = useState('');
  const [beceriTalimat, setBeceriTalimat] = useState('');

  // Alt Ajanlar
  const [ajanGorev, setAjanGorev] = useState('');
  const [ajanCalisiyor, setAjanCalisiyor] = useState(false);
  const [seciliRapor, setSeciliRapor] = useState<AltAjanKayit | null>(null);

  // Otomasyonlar
  const [otoIfade, setOtoIfade] = useState('');
  const [otoTelegram, setOtoTelegram] = useState(true);
  const [otoCalisiyorId, setOtoCalisiyorId] = useState<string | null>(null);
  const [acikOtoCikti, setAcikOtoCikti] = useState<string | null>(null);

  // Telegram
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgMesgul, setTgMesgul] = useState(false);

  const uyari = (text: string, err = false) => {
    setBildirim({ text, err });
    if (!err) onMesaj?.(text);
  };

  const yukle = async () => {
    try {
      const r = await fetch('/api/hermes/durum', { headers: authHeaders() });
      if (!r.ok) throw new Error('Hermes durumu alınamadı');
      const d = (await r.json()) as HermesDurum;
      setDurum(d);
      if (!seciliRapor && d.altAjanGecmisi.length) setSeciliRapor(d.altAjanGecmisi[0]);
    } catch (e: any) {
      uyari(e?.message || 'Bağlantı hatası', true);
    }
  };

  useEffect(() => { void yukle(); }, []);

  const gecmisteAra = async () => {
    if (!araQ.trim()) { setAraSonuc(null); return; }
    try {
      const r = await fetch(`/api/hermes/ara?q=${encodeURIComponent(araQ.trim())}`, { headers: authHeaders() });
      const j = await r.json();
      setAraSonuc(j.sonuclar || []);
    } catch {
      uyari('Arama yapılamadı', true);
    }
  };

  const beceriEkle = async () => {
    if (!beceriAd.trim() || !beceriTalimat.trim()) return uyari('Beceri adı ve talimatını yazın.', true);
    const r = await fetch('/api/hermes/beceri', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ ad: beceriAd, tetikleyiciler: beceriTetik, talimat: beceriTalimat }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return uyari(j.error || 'Eklenemedi', true);
    setDurum(j.durum);
    setBeceriAd('');
    setBeceriTetik('');
    setBeceriTalimat('');
    uyari(`🧠 Yeni beceri eklendi: ${j.beceri.ad}`);
  };

  const beceriDurum = async (id: string, aktif: boolean) => {
    const r = await fetch(`/api/hermes/beceri/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify({ aktif }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const beceriSil = async (id: string) => {
    const r = await fetch(`/api/hermes/beceri/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const altAjanBaslat = async () => {
    if (ajanGorev.trim().length < 3 || ajanCalisiyor) return;
    setAjanCalisiyor(true);
    setBildirim(null);
    try {
      const r = await fetch('/api/hermes/alt-ajan', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ gorev: ajanGorev.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Alt ajanlar çalıştırılamadı');
      setDurum(j.durum);
      setSeciliRapor(j.kayit);
      setAjanGorev('');
      uyari(`🤖 3 paralel alt ajan raporu ${Math.round((j.kayit.sureMs || 0) / 1000)} sn'de tamamladı!`);
    } catch (e: any) {
      uyari(e?.message || 'Hata oluştu', true);
    } finally {
      setAjanCalisiyor(false);
    }
  };

  const otomasyonKur = async () => {
    if (otoIfade.trim().length < 4) return uyari('Örn: Her sabah 08:30 gündem ve dolar özeti çıkar', true);
    const r = await fetch('/api/hermes/otomasyon/dogal', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ ifade: otoIfade.trim(), telegramGonder: otoTelegram }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return uyari(j.error || 'Otomasyon kurulamadı', true);
    setDurum(j.durum);
    setOtoIfade('');
    uyari(`⏰ Otomasyon kuruldu: ${j.otomasyon.ad}`);
  };

  const otomasyonCalistir = async (id: string) => {
    setOtoCalisiyorId(id);
    try {
      const r = await fetch(`/api/hermes/otomasyon/${encodeURIComponent(id)}/calistir`, {
        method: 'POST',
        headers: headers(),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Çalıştırılamadı');
      setDurum(j.durum);
      setAcikOtoCikti(id);
      uyari(`✓ Otomasyon çalıştırıldı: ${j.otomasyon.ad}`);
    } catch (e: any) {
      uyari(e?.message || 'Hata', true);
    } finally {
      setOtoCalisiyorId(null);
    }
  };

  const otomasyonToggle = async (id: string, aktif: boolean) => {
    const r = await fetch(`/api/hermes/otomasyon/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify({ aktif }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const otomasyonSil = async (id: string) => {
    const r = await fetch(`/api/hermes/otomasyon/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const guvenlikGuncelle = async (patch: Partial<HermesDurum['guvenlik']>) => {
    const r = await fetch('/api/hermes/guvenlik', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(patch),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const telegramBagla = async () => {
    if (!tgToken.trim()) return uyari('BotFather token yapıştırın.', true);
    setTgMesgul(true);
    try {
      const r = await fetch('/api/hermes/telegram/bagla', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ token: tgToken.trim(), izinliChatId: tgChatId.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.hata || j.error || 'Bağlanamadı');
      setDurum(j.durum);
      setTgToken('');
      uyari(`📡 @${j.botAdi} 7/24 Webhook ile bağlandı! Telegram'da bota /start yaz.`);
    } catch (e: any) {
      uyari(e?.message || 'Telegram hatası', true);
    } finally {
      setTgMesgul(false);
    }
  };

  const telegramTest = async () => {
    setTgMesgul(true);
    try {
      const r = await fetch('/api/hermes/telegram/test', { method: 'POST', headers: headers() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Gönderilemedi');
      uyari('✓ Test mesajı Telegram\'a gönderildi!');
    } catch (e: any) {
      uyari(e?.message || 'Hata', true);
    } finally {
      setTgMesgul(false);
    }
  };

  const telegramKopart = async () => {
    const r = await fetch('/api/hermes/telegram/kopart', { method: 'POST', headers: headers() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) {
      setDurum(j.durum);
      uyari('Telegram bağlantısı kaldırıldı.');
    }
  };

  const aktifAdimlar = ajanCalisiyor && canliAdimlar?.length ? canliAdimlar : seciliRapor?.adimlar ?? null;

  return (
    <div className="hm-backdrop" onClick={e => { if (e.target === e.currentTarget) onKapat(); }}>
      <div className="hm-modal">
        <div className="hm-head">
          <div className="hm-title">
            <h2>⚡ HERMES KOMUTA MERKEZİ</h2>
            <span>Kendi kendini geliştiren beceriler · Paralel alt ajanlar · 7/24 otomasyon & Telegram</span>
          </div>
          {durum && (
            <div className="hm-stats">
              <span className="hm-pill">🧠 {durum.beceriler.filter(b => b.aktif).length} beceri</span>
              <span className="hm-pill">💾 {durum.hafizaSayisi} hafıza</span>
              <span className="hm-pill">⏰ {durum.otomasyonlar.filter(o => o.aktif).length} görev</span>
              <span className={`hm-pill${durum.telegram.aktif ? ' ok' : ''}`}>
                📡 {durum.telegram.aktif ? `@${durum.telegram.botAdi}` : 'Telegram kapalı'}
              </span>
            </div>
          )}
          <button className="hm-close" onClick={onKapat}>✕ Kapat</button>
        </div>

        <div className="hm-tabs">
          <button className={`hm-tab${sekme === 'beceriler' ? ' on' : ''}`} onClick={() => setSekme('beceriler')}>🧠 Beceriler & Hafıza</button>
          <button className={`hm-tab${sekme === 'altajan' ? ' on' : ''}`} onClick={() => setSekme('altajan')}>🤖 Paralel Alt Ajanlar</button>
          <button className={`hm-tab${sekme === 'otomasyon' ? ' on' : ''}`} onClick={() => setSekme('otomasyon')}>⏰ Zamanlanmış Otomasyonlar</button>
          <button className={`hm-tab${sekme === 'telegram' ? ' on' : ''}`} onClick={() => setSekme('telegram')}>📡 Telegram & Güvenlik</button>
        </div>

        <div className="hm-body">
          {bildirim && <div className={`hm-msg${bildirim.err ? ' err' : ''}`}>{bildirim.text}</div>}

          {/* ---------------- SEKME 1: BECERİLER & GEÇMİŞ HAFIZA ---------------- */}
          {sekme === 'beceriler' && (
            <>
              <div className="hm-card">
                <h3>🔍 Çapraz Oturum Hafıza & Sohbet Arama</h3>
                <div className="hm-row">
                  <input
                    className="hm-input"
                    value={araQ}
                    onChange={e => setAraQ(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && void gecmisteAra()}
                    placeholder="Eski sohbetler, kalıcı hafıza ve becerilerde ara… (örn: AYT, dolar, sunum)"
                  />
                  <button className="hm-btn" onClick={() => void gecmisteAra()}>Ara</button>
                  {araSonuc && <button className="hm-btn ghost" onClick={() => { setAraQ(''); setAraSonuc(null); }}>Temizle</button>}
                </div>
                {araSonuc && (
                  <div className="hm-list">
                    {!araSonuc.length && <div className="hm-muted">Eşleşen kayıt bulunamadı.</div>}
                    {araSonuc.map((s, i) => (
                      <div key={i} className="hm-item">
                        <div className="hm-item-top">
                          <span className="hm-item-title">
                            <span className="hm-tag">{s.baslik}</span>
                          </span>
                          {s.tarih && <span className="hm-muted">{s.tarih.slice(0, 10)}</span>}
                        </div>
                        <div className="hm-muted">{s.icerik}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="hm-card">
                <h3>➕ Jarvis'e Yeni Kalıcı Beceri Öğret</h3>
                <div className="hm-row">
                  <input className="hm-input" value={beceriAd} onChange={e => setBeceriAd(e.target.value)} placeholder="Beceri adı (örn: Fizik Formül Özeti)" />
                  <input className="hm-input" value={beceriTetik} onChange={e => setBeceriTetik(e.target.value)} placeholder="Tetikleyici kelimeler (virgülle: fizik, formül, sınav)" />
                </div>
                <textarea className="hm-textarea" value={beceriTalimat} onChange={e => setBeceriTalimat(e.target.value)} placeholder="Jarvis bu durumla karşılaşınca nasıl davranmalı?" />
                <div className="hm-row">
                  <button className="hm-btn" onClick={() => void beceriEkle()}>🧠 Beceri Kaydet</button>
                  <span className="hm-muted">Not: Sohbette "bundan sonra şöyle yap" dediğinde Jarvis bunları kendi kendine de öğrenir.</span>
                </div>
              </div>

              <div className="hm-card">
                <h3>📚 Öğrenilmiş Beceriler ({durum?.beceriler.length ?? 0})</h3>
                <div className="hm-list">
                  {(durum?.beceriler ?? []).map(b => (
                    <div key={b.id} className="hm-item">
                      <div className="hm-item-top">
                        <div className="hm-item-title">
                          <span>{b.ad}</span>
                          <span className={`hm-tag${b.kaynak === 'oto' ? ' oto' : b.kaynak === 'kullanici' ? ' ok' : ''}`}>
                            {b.kaynak === 'oto' ? 'OTO ÖĞRENİLDİ' : b.kaynak === 'kullanici' ? 'SENİN KURALIN' : 'HAZIR'}
                          </span>
                          <span className="hm-tag">{b.kullanim}× kullanıldı</span>
                        </div>
                        <div className="hm-row">
                          <button className={`hm-switch${b.aktif ? ' on' : ''}`} onClick={() => void beceriDurum(b.id, !b.aktif)}>
                            {b.aktif ? 'Aktif' : 'Pasif'}
                          </button>
                          <button className="hm-btn danger" onClick={() => void beceriSil(b.id)}>Sil</button>
                        </div>
                      </div>
                      <div className="hm-muted">{b.talimat}</div>
                      {b.tetikleyiciler.length > 0 && (
                        <div className="hm-muted">Tetikleyiciler: {b.tetikleyiciler.join(', ')}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------------- SEKME 2: PARALEL ALT AJANLAR ---------------- */}
          {sekme === 'altajan' && (
            <>
              <div className="hm-card">
                <h3>🤖 3 Paralel Alt Ajanla Derin Araştırma & Sentez</h3>
                <div className="hm-row">
                  <input
                    className="hm-input"
                    value={ajanGorev}
                    onChange={e => setAjanGorev(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && void altAjanBaslat()}
                    placeholder='Örn: "2026 yapay zeka işlemcilerini karşılaştır" veya sesle "Derin araştır: ..."'
                  />
                  <button className="hm-btn" disabled={ajanCalisiyor} onClick={() => void altAjanBaslat()}>
                    {ajanCalisiyor ? '⏳ 3 Ajan Çalışıyor…' : '🚀 Alt Ajanları Başlat'}
                  </button>
                </div>
                {aktifAdimlar && (
                  <div className="hm-agents-grid">
                    {aktifAdimlar.map((a, i) => (
                      <div key={i} className={`hm-agent-box ${a.durum}`}>
                        <div className="hm-item-top">
                          <strong style={{ fontSize: 12.5 }}>{a.baslik}</strong>
                          <span className={`hm-tag${a.durum === 'tamam' ? ' ok' : a.durum === 'calisiyor' ? ' oto' : ''}`}>
                            {a.durum === 'tamam' ? `${Math.round(a.ms / 100) / 10}s ✓` : a.durum === 'calisiyor' ? 'çalışıyor…' : a.durum}
                          </span>
                        </div>
                        <div className="hm-muted">{a.ozet.slice(0, 140)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {seciliRapor && (
                <div className="hm-card">
                  <h3>📊 Yönetici Raporu · {seciliRapor.gorev} ({Math.round(seciliRapor.sureMs / 1000)} sn)</h3>
                  <div className="hm-report">{seciliRapor.rapor}</div>
                </div>
              )}

              {(durum?.altAjanGecmisi.length ?? 0) > 1 && (
                <div className="hm-card">
                  <h3>🗂 Önceki Alt Ajan Raporları</h3>
                  <div className="hm-list">
                    {durum!.altAjanGecmisi.map(k => (
                      <div key={k.id} className="hm-item" style={{ cursor: 'pointer' }} onClick={() => setSeciliRapor(k)}>
                        <div className="hm-item-top">
                          <span className="hm-item-title">{k.gorev}</span>
                          <span className="hm-muted">{k.tarih.slice(0, 16).replace('T', ' ')} · {Math.round(k.sureMs / 1000)} sn</span>
                        </div>
                        <div className="hm-muted">{k.kisaOzet.slice(0, 180)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ---------------- SEKME 3: ZAMANLANMIŞ OTOMASYONLAR ---------------- */}
          {sekme === 'otomasyon' && (
            <>
              <div className="hm-card">
                <h3>⏰ Doğal Dille Yeni Otomasyon veya Takip Görevi Kur</h3>
                <div className="hm-row">
                  <input
                    className="hm-input"
                    value={otoIfade}
                    onChange={e => setOtoIfade(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && void otomasyonKur()}
                    placeholder='Örn: "Her sabah 08:30 gündem ve dolar özeti çıkar" veya "Her 2 saatte bir BTC ve altın takip et"'
                  />
                  <button className="hm-btn" onClick={() => void otomasyonKur()}>+ Kur</button>
                </div>
                <label className="hm-muted" style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={otoTelegram} onChange={e => setOtoTelegram(e.target.checked)} />
                  Telegram bağlıysa raporu otomatik Telegram'a da gönder
                </label>
              </div>

              <div className="hm-card">
                <h3>📋 Aktif Görevler ({durum?.otomasyonlar.length ?? 0})</h3>
                <div className="hm-list">
                  {!(durum?.otomasyonlar.length) && (
                    <div className="hm-muted">Henüz otomasyon yok. Yukarıya doğal Türkçe cümle yazarak ilk görevini kurabilirsin.</div>
                  )}
                  {(durum?.otomasyonlar ?? []).map(o => (
                    <div key={o.id} className="hm-item">
                      <div className="hm-item-top">
                        <div className="hm-item-title">
                          <span>{o.ad}</span>
                          <span className="hm-tag">
                            {o.tur === 'gunluk' ? `Her gün ${o.saat || '09:00'}` : `Her ${o.aralikDk || 120} dk · ${o.tur}`}
                          </span>
                          <span className="hm-tag ok">{o.calismaSayisi}× çalıştı</span>
                        </div>
                        <div className="hm-row">
                          <button
                            className="hm-btn"
                            disabled={otoCalisiyorId === o.id}
                            onClick={() => void otomasyonCalistir(o.id)}
                          >
                            {otoCalisiyorId === o.id ? '⏳ Çalışıyor…' : '▶ Şimdi Çalıştır'}
                          </button>
                          <button className={`hm-switch${o.aktif ? ' on' : ''}`} onClick={() => void otomasyonToggle(o.id, !o.aktif)}>
                            {o.aktif ? 'Açık' : 'Durduruldu'}
                          </button>
                          <button className="hm-btn danger" onClick={() => void otomasyonSil(o.id)}>Sil</button>
                        </div>
                      </div>
                      <div className="hm-muted">Komut: {o.komut}</div>
                      {o.sonCikti && (
                        <>
                          <button
                            className="hm-btn ghost"
                            style={{ alignSelf: 'flex-start', padding: '5px 10px', fontSize: 11.5 }}
                            onClick={() => setAcikOtoCikti(acikOtoCikti === o.id ? null : o.id)}
                          >
                            {acikOtoCikti === o.id ? '▲ Son Raporu Gizle' : `▼ Son Raporu Göster (${o.sonCalisma?.slice(11, 16) || ''})`}
                          </button>
                          {acikOtoCikti === o.id && <div className="hm-report">{o.sonCikti}</div>}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------------- SEKME 4: TELEGRAM 7/24 & GÜVENLİK ---------------- */}
          {sekme === 'telegram' && (
            <>
              <div className="hm-card">
                <h3>📡 7/24 Telegram Köprüsü (Tek Hafıza, Her Yerden Erişim)</h3>
                <div className="hm-muted">
                  1) Telegram'da <strong>@BotFather</strong> aç → <code>/newbot</code> yaz → verdiği token'ı aşağı yapıştır.<br />
                  2) "Bağla"ya basınca Cloud Run 7/24 Webhook otomatik kurulur (tablet kapalıyken bile Telegram'dan Jarvis'le konuşabilirsin).<br />
                  3) Bota ilk <code>/start</code> yazdığında sohbet kimliğin otomatik kilitlenir; başkası kullanamaz.
                </div>

                {durum?.telegram.aktif ? (
                  <div className="hm-item">
                    <div className="hm-item-top">
                      <div className="hm-item-title">
                        <span>🟢 Bağlı Bot: @{durum.telegram.botAdi}</span>
                        <span className="hm-tag ok">
                          {durum.telegram.izinliChatId ? `🔒 Kilitli ID: ${durum.telegram.izinliChatId}` : 'İlk /start bekleniyor'}
                        </span>
                      </div>
                      <div className="hm-row">
                        <button className="hm-btn" disabled={tgMesgul} onClick={() => void telegramTest()}>✉ Test Mesajı</button>
                        <button className="hm-btn danger" onClick={() => void telegramKopart()}>Bağlantıyı Kes</button>
                      </div>
                    </div>
                    <div className="hm-muted">
                      Telegram komutları: normal sohbet · <code>/arastir konu</code> (3 alt ajan) · <code>/brifing</code> · <code>/beceriler</code> · <code>/otomasyon</code>
                    </div>
                  </div>
                ) : (
                  <div className="hm-row">
                    <input
                      className="hm-input"
                      type="password"
                      value={tgToken}
                      onChange={e => setTgToken(e.target.value)}
                      placeholder="BotFather Token (örn: 123456:ABC-DEF...)"
                    />
                    <input
                      className="hm-input"
                      style={{ maxWidth: 210 }}
                      value={tgChatId}
                      onChange={e => setTgChatId(e.target.value)}
                      placeholder="Chat ID (isteğe bağlı)"
                    />
                    <button className="hm-btn" disabled={tgMesgul} onClick={() => void telegramBagla()}>
                      {tgMesgul ? 'Bağlanıyor…' : '📡 7/24 Webhook Bağla'}
                    </button>
                  </div>
                )}
              </div>

              <div className="hm-card">
                <h3>🛡️ Hermes Güvenlik & Öğrenme Kontrolleri</h3>
                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🧠 Kapalı Öğrenme Döngüsü (Oto-Beceri & Oto-Hafıza)</div>
                    <div className="hm-muted">Sohbet ettikçe tercihlerini ve yeni becerileri arka planda otomatik öğrenir.</div>
                  </div>
                  <button
                    className={`hm-switch${durum?.guvenlik.otoOgrenme ? ' on' : ''}`}
                    onClick={() => void guvenlikGuncelle({ otoOgrenme: !durum?.guvenlik.otoOgrenme })}
                  >
                    {durum?.guvenlik.otoOgrenme ? 'AÇIK' : 'KAPALI'}
                  </button>
                </div>

                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🛡️ Prompt-Injection Koruması</div>
                    <div className="hm-muted">Harici mesajlarda veya web verilerinde sistem talimatı ezme girişimlerini filtreler.</div>
                  </div>
                  <button
                    className={`hm-switch${durum?.guvenlik.injectionKoruma ? ' on' : ''}`}
                    onClick={() => void guvenlikGuncelle({ injectionKoruma: !durum?.guvenlik.injectionKoruma })}
                  >
                    {durum?.guvenlik.injectionKoruma ? 'AÇIK' : 'KAPALI'}
                  </button>
                </div>

                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🔒 Telegram Sahip Kilidi (Allowlist)</div>
                    <div className="hm-muted">Botu yalnızca senin Telegram sohbet kimliğine kilitler; yabancı mesajları reddeder.</div>
                  </div>
                  <button
                    className={`hm-switch${durum?.guvenlik.telegramKilidi ? ' on' : ''}`}
                    onClick={() => void guvenlikGuncelle({ telegramKilidi: !durum?.guvenlik.telegramKilidi })}
                  >
                    {durum?.guvenlik.telegramKilidi ? 'KİLİTLİ' : 'SERBEST'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
