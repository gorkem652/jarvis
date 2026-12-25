// Jarvis Sunum Stüdyosu: 6 tarzda yapay zekâ sunum üretimi, tam ekran oynatıcı, Jarvis sesli sunucu ve gerçek .pptx PowerPoint indirme
import { useEffect, useRef, useState } from 'react';
import { authHeaders, headers, ttsUrl } from '../lib/api';
import './sunum.css';

export type SunumTarzi = 'stark' | 'kurumsal' | 'minimal' | 'cyberpunk' | 'akademik' | 'sinematik';

export interface SunumSlayt {
  tur: 'kapak' | 'icerik' | 'istatistik' | 'karsilastirma' | 'zaman' | 'kapanis';
  baslik: string;
  altBaslik?: string;
  maddeler?: string[];
  metrikler?: { etiket: string; deger: string; oran?: number }[];
  sutunlar?: { baslik: string; maddeler: string[] }[];
  adimlar?: { yil: string; baslik: string; aciklama: string }[];
  not: string;
}

export interface Sunum {
  id: string;
  konu: string;
  baslik: string;
  altBaslik: string;
  tarz: SunumTarzi;
  olusturuldu: string;
  slaytlar: SunumSlayt[];
}

const TARZLAR: { id: SunumTarzi; ad: string; bg: string; fg: string; acc: string; card: string }[] = [
  { id: 'stark', ad: '⚡ Stark HUD', bg: '040D19', fg: 'E8F8FF', acc: '38E8FF', card: '0B2239' },
  { id: 'kurumsal', ad: '💼 Kurumsal', bg: '0B1B36', fg: 'F6F8FC', acc: 'F5B942', card: '162F56' },
  { id: 'minimal', ad: '⬜ Minimal', bg: 'FFFFFF', fg: '0F172A', acc: '2563EB', card: 'F1F5F9' },
  { id: 'cyberpunk', ad: '🌆 Cyberpunk', bg: '120624', fg: 'FDF2F8', acc: 'F43F9B', card: '240B42' },
  { id: 'akademik', ad: '🎓 Akademik', bg: 'FAF6EE', fg: '1C1917', acc: '9F1239', card: 'EFE6D5' },
  { id: 'sinematik', ad: '🎬 Sinematik', bg: '0D0908', fg: 'FFF7ED', acc: 'FB923C', card: '1F140E' },
];

export interface SunumBaslangic {
  konu?: string;
  tarz?: SunumTarzi;
  slaytSayisi?: number;
  otomatikBaslat?: boolean;
}

export function SunumModu({
  baslangic,
  onKapat,
}: {
  baslangic?: SunumBaslangic | null;
  onKapat(): void;
}) {
  const [konu, setKonu] = useState(baslangic?.konu ?? '');
  const [tarz, setTarz] = useState<SunumTarzi>(baslangic?.tarz ?? 'stark');
  const [slaytSayisi, setSlaytSayisi] = useState(baslangic?.slaytSayisi ?? 7);
  const [ekTalimat, setEkTalimat] = useState('');
  const [uretiyor, setUretiyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [liste, setListe] = useState<Sunum[]>([]);
  const [aktif, setAktif] = useState<Sunum | null>(null);
  const [idx, setIdx] = useState(0);
  const [tamEkran, setTamEkran] = useState(false);
  const [anlatiyor, setAnlatiyor] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const anlatiyorRef = useRef(false);
  const otoTetiklendi = useRef(false);

  const yukle = () => {
    fetch('/api/sunum/liste', { headers: authHeaders() })
      .then(r => (r.ok ? r.json() : { sunumlar: [] }))
      .then(j => {
        const arr: Sunum[] = j.sunumlar ?? [];
        setListe(arr);
        setAktif(prev => prev ?? arr[0] ?? null);
      })
      .catch(() => {});
  };

  useEffect(() => {
    yukle();
    return () => {
      anlatiyorRef.current = false;
      audioRef.current?.pause();
    };
  }, []);

  const olustur = async (ozel?: { konu: string; tarz: SunumTarzi; slaytSayisi: number }) => {
    const k = (ozel?.konu ?? konu).trim();
    if (!k) return;
    setUretiyor(true);
    setHata(null);
    durdurAnlatim();
    try {
      const r = await fetch('/api/sunum/olustur', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          konu: k,
          tarz: ozel?.tarz ?? tarz,
          slaytSayisi: ozel?.slaytSayisi ?? slaytSayisi,
          ekTalimat,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.sunum) throw new Error(j.error || `Sunum üretilemedi (HTTP ${r.status})`);
      setAktif(j.sunum);
      setListe(j.sunumlar ?? [j.sunum, ...liste]);
      setIdx(0);
    } catch (e: any) {
      setHata(e?.message || 'Sunum oluşturulamadı');
    } finally {
      setUretiyor(false);
    }
  };

  useEffect(() => {
    if (baslangic?.otomatikBaslat && baslangic.konu && !otoTetiklendi.current) {
      otoTetiklendi.current = true;
      void olustur({
        konu: baslangic.konu,
        tarz: baslangic.tarz ?? 'stark',
        slaytSayisi: baslangic.slaytSayisi ?? 7,
      });
    }
  }, [baslangic]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!aktif) return;
      if (e.key === 'Escape' && tamEkran) setTamEkran(false);
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') setIdx(i => Math.min(aktif.slaytlar.length - 1, i + 1));
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') setIdx(i => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aktif, tamEkran]);

  const durdurAnlatim = () => {
    anlatiyorRef.current = false;
    setAnlatiyor(false);
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
  };

  const jarvisAnlatsin = async (baslaIdx = idx) => {
    if (!aktif) return;
    if (anlatiyorRef.current) {
      durdurAnlatim();
      return;
    }
    anlatiyorRef.current = true;
    setAnlatiyor(true);
    for (let i = baslaIdx; i < aktif.slaytlar.length; i++) {
      if (!anlatiyorRef.current) break;
      setIdx(i);
      const metin = aktif.slaytlar[i].not || aktif.slaytlar[i].baslik;
      await new Promise<void>(resolve => {
        const a = new Audio(ttsUrl(metin));
        audioRef.current = a;
        a.onended = () => resolve();
        a.onerror = () => setTimeout(resolve, 1800);
        a.play().catch(() => setTimeout(resolve, 1800));
      });
      if (!anlatiyorRef.current) break;
      await new Promise(r => setTimeout(r, 450));
    }
    durdurAnlatim();
  };

  const pptxIndir = async () => {
    if (!aktif) return;
    const mod = await import('pptxgenjs');
    const PptxGenJS = mod.default;
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    pptx.title = aktif.baslik;
    pptx.author = 'Görkem Yorulmaz · Jarvis';
    const tema = TARZLAR.find(t => t.id === (aktif.tarz ?? tarz)) ?? TARZLAR[0];

    for (const s of aktif.slaytlar) {
      const slide = pptx.addSlide();
      slide.background = { color: tema.bg };
      if (s.not) slide.addNotes(s.not);

      if (s.tur === 'kapak' || s.tur === 'kapanis') {
        slide.addText(s.baslik, {
          x: 0.8, y: 1.8, w: 8.4, h: 1.4, fontSize: 34, bold: true, color: tema.fg, align: 'center',
        });
        if (s.altBaslik) {
          slide.addText(s.altBaslik, {
            x: 1.0, y: 3.3, w: 8.0, h: 0.7, fontSize: 16, color: tema.acc, align: 'center',
          });
        }
        if (s.maddeler?.length) {
          slide.addText(s.maddeler.map(m => `• ${m}`).join('\n'), {
            x: 1.5, y: 4.1, w: 7.0, h: 1.1, fontSize: 13, color: tema.fg, align: 'center',
          });
        }
        continue;
      }

      slide.addText(s.baslik, { x: 0.6, y: 0.45, w: 8.8, h: 0.65, fontSize: 24, bold: true, color: tema.acc });
      if (s.altBaslik) {
        slide.addText(s.altBaslik, { x: 0.6, y: 1.05, w: 8.8, h: 0.4, fontSize: 13, color: tema.fg });
      }

      if (s.tur === 'istatistik' && s.metrikler?.length) {
        const w = 8.4 / s.metrikler.length;
        s.metrikler.forEach((m, mi) => {
          const x = 0.6 + mi * (w + 0.2);
          slide.addShape(pptx.ShapeType.roundRect, { x, y: 1.85, w: w - 0.1, h: 2.8, fill: { color: tema.card }, line: { color: tema.acc, pt: 1 } });
          slide.addText(m.deger, { x, y: 2.15, w: w - 0.1, h: 0.9, fontSize: 30, bold: true, color: tema.acc, align: 'center' });
          slide.addText(m.etiket, { x: x + 0.1, y: 3.2, w: w - 0.3, h: 1.1, fontSize: 13, color: tema.fg, align: 'center' });
        });
      } else if (s.tur === 'karsilastirma' && s.sutunlar?.length) {
        s.sutunlar.forEach((col, ci) => {
          const x = 0.6 + ci * 4.5;
          slide.addShape(pptx.ShapeType.roundRect, { x, y: 1.65, w: 4.2, h: 3.5, fill: { color: tema.card }, line: { color: tema.acc, pt: 1 } });
          slide.addText(col.baslik, { x: x + 0.2, y: 1.8, w: 3.8, h: 0.5, fontSize: 16, bold: true, color: tema.acc });
          slide.addText(col.maddeler.map(m => `• ${m}`).join('\n\n'), { x: x + 0.2, y: 2.4, w: 3.8, h: 2.6, fontSize: 12.5, color: tema.fg, valign: 'top' });
        });
      } else if (s.tur === 'zaman' && s.adimlar?.length) {
        const w = 8.6 / s.adimlar.length;
        s.adimlar.forEach((a, ai) => {
          const x = 0.6 + ai * w;
          slide.addShape(pptx.ShapeType.roundRect, { x, y: 1.8, w: w - 0.18, h: 3.1, fill: { color: tema.card }, line: { color: tema.acc, pt: 1 } });
          slide.addText(a.yil, { x: x + 0.12, y: 1.95, w: w - 0.4, h: 0.4, fontSize: 12, bold: true, color: tema.acc });
          slide.addText(a.baslik, { x: x + 0.12, y: 2.4, w: w - 0.4, h: 0.5, fontSize: 14, bold: true, color: tema.fg });
          slide.addText(a.aciklama, { x: x + 0.12, y: 3.0, w: w - 0.4, h: 1.7, fontSize: 11.5, color: tema.fg, valign: 'top' });
        });
      } else if (s.maddeler?.length) {
        slide.addText(
          s.maddeler.map(m => ({ text: m, options: { bullet: true, breakLine: true, paraSpaceAfter: 10 } })),
          { x: 0.75, y: 1.7, w: 8.5, h: 3.5, fontSize: 16, color: tema.fg, valign: 'top' },
        );
      }
    }

    const dosya = `${aktif.baslik.toLowerCase().replace(/[^a-z0-9çğıöşü]+/gi, '-').slice(0, 40) || 'jarvis-sunum'}.pptx`;
    const android = (window as unknown as { JarvisAndroid?: { dosyaKaydet?: (ad: string, b64: string) => void } }).JarvisAndroid;
    if (android?.dosyaKaydet) {
      const b64 = (await pptx.write({ outputType: 'base64' })) as string;
      android.dosyaKaydet(dosya, b64);
      return;
    }
    await pptx.writeFile({ fileName: dosya });
  };

  const sil = async (id: string) => {
    const r = await fetch(`/api/sunum/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    const yeni: Sunum[] = j.sunumlar ?? liste.filter(x => x.id !== id);
    setListe(yeni);
    if (aktif?.id === id) {
      setAktif(yeni[0] ?? null);
      setIdx(0);
    }
  };

  const slayt = aktif?.slaytlar[idx] ?? null;
  const gorselTarz = aktif?.tarz ?? tarz;

  return (
    <div className="sn-overlay" onClick={e => { if (e.target === e.currentTarget && !tamEkran) { durdurAnlatim(); onKapat(); } }}>
      <div className="sn-modal">
        <header className="sn-head">
          <div className="sn-head-l">
            <b>📊 JARVİS SUNUM STÜDYOSU</b>
            <span>İstediğin tarzda sunum üret · Jarvis sesli anlatsın · PowerPoint (.pptx) indir</span>
          </div>
          <div className="sn-head-r">
            {aktif && (
              <>
                <button className={`sn-btn${anlatiyor ? ' speaking' : ' primary'}`} onClick={() => void jarvisAnlatsin(idx)}>
                  {anlatiyor ? '⏹ Anlatımı Durdur' : '🎙 Jarvis Anlatsın'}
                </button>
                <button className="sn-btn" onClick={() => setTamEkran(t => !t)}>⛶ Tam Ekran</button>
                <button className="sn-btn" onClick={() => void pptxIndir()}>📥 .pptx İndir</button>
              </>
            )}
            <button className="sn-btn close" onClick={() => { durdurAnlatim(); onKapat(); }}>KAPAT ✕</button>
          </div>
        </header>

        <div className="sn-body">
          <aside className="sn-side">
            <div>
              <label>Sunum Konusu</label>
              <input
                value={konu}
                onChange={e => setKonu(e.target.value)}
                placeholder="Örn: Yapay zekânın geleceği, Mars kolonisi…"
                onKeyDown={e => { if (e.key === 'Enter' && !uretiyor) void olustur(); }}
              />
            </div>

            <div>
              <label>Tasarım Tarzı</label>
              <div className="sn-tarz-grid">
                {TARZLAR.map(t => (
                  <button
                    key={t.id}
                    className={`sn-tarz${tarz === t.id ? ' on' : ''}`}
                    onClick={() => {
                      setTarz(t.id);
                      if (aktif) setAktif({ ...aktif, tarz: t.id });
                    }}
                  >
                    {t.ad}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label>Slayt Sayısı ({slaytSayisi})</label>
              <input type="range" min={4} max={12} value={slaytSayisi} onChange={e => setSlaytSayisi(Number(e.target.value))} />
            </div>

            <div>
              <label>Ek İstek (İsteğe Bağlı)</label>
              <textarea
                rows={2}
                value={ekTalimat}
                onChange={e => setEkTalimat(e.target.value)}
                placeholder="Örn: Genç kitleye uygun, bol örnekli, kısa cümleli…"
              />
            </div>

            <button className="sn-btn primary" disabled={uretiyor || !konu.trim()} onClick={() => void olustur()}>
              {uretiyor ? '⚡ Jarvis Sunumu Hazırlıyor…' : '✨ Sunum Oluştur'}
            </button>

            {hata && <div style={{ color: '#ffb4b6', fontSize: 12 }}>{hata}</div>}

            <div>
              <label>Kayıtlı Sunumlar ({liste.length})</label>
              <div className="sn-saved">
                {liste.map(s => (
                  <div
                    key={s.id}
                    className={`sn-saved-item${aktif?.id === s.id ? ' on' : ''}`}
                    onClick={() => { durdurAnlatim(); setAktif(s); setTarz(s.tarz); setIdx(0); }}
                  >
                    <div>
                      <b>{s.baslik}</b>
                      <small>{s.slaytlar.length} slayt · {s.tarz}</small>
                    </div>
                    <button onClick={e => { e.stopPropagation(); void sil(s.id); }} aria-label="Sil">✕</button>
                  </div>
                ))}
                {!liste.length && <div style={{ fontSize: 12, opacity: 0.6 }}>Henüz kayıtlı sunum yok.</div>}
              </div>
            </div>
          </aside>

          <main className="sn-main">
            {slayt && aktif ? (
              <>
                <div className="sn-stage-wrap">
                  <div className={`sn-slide sn-t-${gorselTarz}${tamEkran ? ' sn-fullscreen' : ''}`}>
                    <span className="sn-slide-no">{String(idx + 1).padStart(2, '0')} / {String(aktif.slaytlar.length).padStart(2, '0')}</span>
                    <span className="sn-slide-brand">JARVİS · {aktif.baslik}</span>

                    {(slayt.tur === 'kapak' || slayt.tur === 'kapanis') ? (
                      <div style={{ textAlign: 'center', maxWidth: 740, margin: '0 auto' }}>
                        <h1>{slayt.baslik}</h1>
                        {slayt.altBaslik && <p className="sub" style={{ color: 'var(--sn-acc)', opacity: 1 }}>{slayt.altBaslik}</p>}
                        {slayt.maddeler && slayt.maddeler.length > 0 && (
                          <ul className="sn-bullets" style={{ alignItems: 'center', marginTop: 18 }}>
                            {slayt.maddeler.map((m, i) => <li key={i}>{m}</li>)}
                          </ul>
                        )}
                      </div>
                    ) : (
                      <>
                        <h2 style={{ color: 'var(--sn-acc)' }}>{slayt.baslik}</h2>
                        {slayt.altBaslik && <p className="sub">{slayt.altBaslik}</p>}

                        {slayt.tur === 'istatistik' && slayt.metrikler?.length ? (
                          <div className="sn-metrics">
                            {slayt.metrikler.map((m, i) => (
                              <div key={i} className="sn-metric">
                                <b>{m.deger}</b>
                                <span>{m.etiket}</span>
                                <div className="sn-bar"><i style={{ width: `${m.oran ?? 75}%` }} /></div>
                              </div>
                            ))}
                          </div>
                        ) : slayt.tur === 'karsilastirma' && slayt.sutunlar?.length ? (
                          <div className="sn-cols">
                            {slayt.sutunlar.map((c, i) => (
                              <div key={i} className="sn-col">
                                <h3>{c.baslik}</h3>
                                <ul className="sn-bullets">
                                  {c.maddeler.map((m, j) => <li key={j}>{m}</li>)}
                                </ul>
                              </div>
                            ))}
                          </div>
                        ) : slayt.tur === 'zaman' && slayt.adimlar?.length ? (
                          <div className="sn-timeline">
                            {slayt.adimlar.map((a, i) => (
                              <div key={i} className="sn-step">
                                <small>{a.yil}</small>
                                <b>{a.baslik}</b>
                                <p>{a.aciklama}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <ul className="sn-bullets">
                            {(slayt.maddeler ?? []).map((m, i) => <li key={i}>{m}</li>)}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {tamEkran && (
                  <div className="sn-fs-bar">
                    <button className="sn-btn" disabled={idx === 0} onClick={() => setIdx(i => Math.max(0, i - 1))}>◀ Önceki</button>
                    <button className={`sn-btn${anlatiyor ? ' speaking' : ' primary'}`} onClick={() => void jarvisAnlatsin(idx)}>
                      {anlatiyor ? '⏹ Durdur' : '🎙 Jarvis Anlatsın'}
                    </button>
                    <button className="sn-btn" disabled={idx >= aktif.slaytlar.length - 1} onClick={() => setIdx(i => Math.min(aktif.slaytlar.length - 1, i + 1))}>Sonraki ▶</button>
                    <button className="sn-btn close" onClick={() => setTamEkran(false)}>Çık ✕</button>
                  </div>
                )}

                <div className="sn-controls">
                  <div className="sn-dots">
                    <button className="sn-btn" disabled={idx === 0} onClick={() => setIdx(i => Math.max(0, i - 1))}>◀</button>
                    {aktif.slaytlar.map((_, i) => (
                      <button key={i} className={`sn-dot${i === idx ? ' on' : ''}`} onClick={() => setIdx(i)}>{i + 1}</button>
                    ))}
                    <button className="sn-btn" disabled={idx >= aktif.slaytlar.length - 1} onClick={() => setIdx(i => Math.min(aktif.slaytlar.length - 1, i + 1))}>▶</button>
                  </div>
                  <div className="sn-note"><b>Konuşma Notu:</b>{slayt.not}</div>
                </div>
              </>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: 0.72, textAlign: 'center' }}>
                <div style={{ fontSize: 44 }}>📊</div>
                <b>Sol taraftan bir konu ve tarz seç, ya da Jarvis'e sesli söyle:</b>
                <span style={{ fontSize: 13 }}>"Jarvis bana yapay zekâ hakkında cyberpunk tarzında 8 slaytlık sunum yap"</span>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
