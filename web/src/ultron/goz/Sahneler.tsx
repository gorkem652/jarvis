// Ultron'un Gözü · film sahneleri: kamera duvarı, sinyal alarmı, kokpit göstergesi.
// Hepsi gerçek veriyle: duvardaki yayınlar şu an canlı (sunucu denetler), sinyal gerçek bir askerî uçağın ADS-B kaydı.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Kamera, TvUlke, UcakHedefi } from '../api';
import { efekt } from './efekt';

const saat = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const sahneBul = (r: HTMLElement | null) => r?.closest('.ug-sahne') ?? document.querySelector('.ug-sahne');

/** Esc ile kapanma (yakalama aşamasında: kilit bırakılmasın) */
function useEsc(f: () => void) {
  const ref = useRef(f); ref.current = f;
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); ref.current(); } };
    window.addEventListener('keydown', d, true);
    return () => window.removeEventListener('keydown', d, true);
  }, []);
}

/** Dünya TV oynatıcısı: kürede bir ülkenin adına tıklanınca tvgarden.world üzerinden o ülkedeki TÜM canlı TV kanallarını yüksek kalitede açar */
export function UlkeTvModal({
  ulke, ulkeler, url, onUlkeSec, onKapat,
}: {
  ulke: TvUlke | null; ulkeler: TvUlke[]; url: string;
  onUlkeSec(kod: string): void; onKapat(): void;
}) {
  const [an, setAn] = useState(saat());
  const kok = useRef<HTMLDivElement>(null);
  const [sahne, setSahne] = useState<Element | null>(null);
  useEsc(onKapat);
  useEffect(() => { setSahne(sahneBul(kok.current)); }, []);
  useEffect(() => { const i = setInterval(() => setAn(saat()), 1000); return () => clearInterval(i); }, []);

  const hedefUrl = ulke?.tvgardenUrl || url || 'https://tvgarden.world/';
  const icerik = (
    <div className="ug-tv" role="dialog" aria-label="Dünya TV">
      <header className="ug-tv-ust">
        <div className="ug-tv-baslik">
          <b>DÜNYA TV · TVGARDEN</b>
          <span>{ulke ? `${ulke.ad.toLocaleUpperCase('tr')} · TÜM KANALLAR (HD)` : 'TÜM DÜNYA KANALLARI'}</span>
        </div>
        <select
          className="ug-tv-sec"
          aria-label="Ülke seç"
          value={ulke?.kod ?? ''}
          onChange={e => e.target.value && onUlkeSec(e.target.value)}
        >
          {ulkeler.map(u => <option key={u.kod} value={u.kod}>{u.ad}</option>)}
        </select>
        <i>{an}</i>
        <button className="ug-tv-kapat" onClick={onKapat}>KAPAT ✕</button>
      </header>

      <div className="ug-tv-ekran">
        <iframe
          key={hedefUrl}
          src={hedefUrl}
          title={ulke ? `${ulke.ad} Canlı TV — tvgarden.world` : 'Dünya TV — tvgarden.world'}
          referrerPolicy="no-referrer"
          allowFullScreen
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        />
      </div>

      <footer className="ug-tv-alt">
        <span>Kaynak: tvgarden.world · {ulke ? `${ulke.ad} tüm kanallar` : 'Dünya geneli'} · oynatıcıdan tam ekran ve en yüksek kalite seçilebilir.</span>
        <a href={hedefUrl} target="_blank" rel="noopener noreferrer">TVGARDEN'DA AÇ ↗</a>
      </footer>
    </div>
  );
  return <div ref={kok} hidden>{sahne && createPortal(icerik, sahne)}</div>;
}

/** Google Maps etkileşimli harita/uydu/trafik/360° sokak görünümü */
export function HaritaModal({
  yer, baslangicMod = 'h', onAra, onKapat,
}: {
  yer: string; baslangicMod?: 'h' | 'm' | 'p' | 't' | 's'; onAra(yeniYer: string): void; onKapat(): void;
}) {
  const [mod, setMod] = useState<'h' | 'm' | 'p' | 't' | 's'>(baslangicMod);
  const [girdi, setGirdi] = useState(yer);
  const [konum, setKonum] = useState<{ lat: number; lon: number } | null>(null);
  const [an, setAn] = useState(saat());
  const kok = useRef<HTMLDivElement>(null);
  const [sahne, setSahne] = useState<Element | null>(null);
  useEsc(onKapat);
  useEffect(() => { setSahne(sahneBul(kok.current)); }, []);
  useEffect(() => { const i = setInterval(() => setAn(saat()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { setGirdi(yer); }, [yer]);
  useEffect(() => { setMod(baslangicMod); }, [baslangicMod]);

  const sorgu = yer.trim() || 'İzmir';
  useEffect(() => {
    let iptal = false;
    fetch(`/api/ultron/goz/yer?ad=${encodeURIComponent(sorgu)}`)
      .then(r => r.json())
      .then((d: { yer?: { lat: number; lon: number } | null }) => { if (!iptal) setKonum(d?.yer ? { lat: d.yer.lat, lon: d.yer.lon } : null); })
      .catch(() => { if (!iptal) setKonum(null); });
    return () => { iptal = true; };
  }, [sorgu]);

  const embedUrl =
    mod === 't'
      ? `https://maps.google.com/maps?q=${encodeURIComponent(sorgu)}&t=m&layer=t&z=13&ie=UTF8&iwloc=&output=embed`
      : mod === 's' && konum
        ? `https://maps.google.com/maps?q=&layer=c&cbll=${konum.lat},${konum.lon}&cbp=12,0,0,0,0&ie=UTF8&output=svembed`
        : `https://maps.google.com/maps?q=${encodeURIComponent(sorgu)}&t=${mod === 's' ? 'h' : mod}&z=${mod === 's' ? 18 : 15}&ie=UTF8&iwloc=&output=embed`;
  const disUrl =
    mod === 's' && konum
      ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${konum.lat},${konum.lon}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(sorgu)}`;

  const icerik = (
    <div className="ug-tv ug-harita" role="dialog" aria-label="Google Maps">
      <header className="ug-tv-ust">
        <div className="ug-tv-baslik">
          <b>ULTRON · GOOGLE MAPS</b>
          <span>{sorgu.toLocaleUpperCase('tr')}{mod === 't' ? ' · TRAFİK' : mod === 's' ? ' · 360° SOKAK' : ''}</span>
        </div>
        <form
          className="ug-harita-ara"
          onSubmit={e => { e.preventDefault(); if (girdi.trim()) onAra(girdi.trim()); }}
        >
          <input
            value={girdi}
            onChange={e => setGirdi(e.target.value)}
            placeholder="Yer, sokak veya mekan ara…"
            aria-label="Haritada yer ara"
          />
          <button type="submit">ARA</button>
        </form>
        <div className="ug-harita-mod">
          <button className={mod === 'h' ? 'on' : ''} onClick={() => setMod('h')}>🛰 UYDU</button>
          <button className={mod === 'm' ? 'on' : ''} onClick={() => setMod('m')}>🗺 HARİTA</button>
          <button className={mod === 't' ? 'on' : ''} onClick={() => setMod('t')}>🚦 TRAFİK</button>
          <button className={mod === 's' ? 'on' : ''} onClick={() => setMod('s')}>👁 360° SOKAK</button>
          <button className={mod === 'p' ? 'on' : ''} onClick={() => setMod('p')}>⛰ ARAZİ</button>
        </div>
        <i>{an}</i>
        <button className="ug-tv-kapat" onClick={onKapat}>KAPAT ✕</button>
      </header>

      <div className="ug-tv-ekran">
        <iframe
          key={`${sorgu}-${mod}-${konum ? `${konum.lat.toFixed(3)},${konum.lon.toFixed(3)}` : '0'}`}
          src={embedUrl}
          title={`${sorgu} — Google Maps`}
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          loading="eager"
        />
      </div>

      <footer className="ug-tv-alt">
        <span>Google Maps · uydu, canlı trafik veya 360° sokak görünümü arasında tek dokunuşla geç.</span>
        <a href={disUrl} target="_blank" rel="noopener noreferrer">{mod === 's' ? '360° STREET VIEW AÇ ↗' : "GOOGLE MAPS'TE AÇ ↗"}</a>
      </footer>
    </div>
  );
  return <div ref={kok} hidden>{sahne && createPortal(icerik, sahne)}</div>;
}

/** Kamera duvarı: canlı yayınlar karıncalanmayla tek tek açılır. Hücreye tıkla → o kameraya kilitlen. */
export function KameraDuvari({ kameralar, durum, onSec, onKapat }: { kameralar: Kamera[]; durum: 'yukleniyor' | 'tamam' | 'yok' | 'anahtar' | 'hata'; onSec(k: Kamera): void; onKapat(): void }) {
  const [acilan, setAcilan] = useState(0);
  const [an, setAn] = useState(saat());
  const kok = useRef<HTMLDivElement>(null);
  const [sahne, setSahne] = useState<Element | null>(null);
  useEsc(onKapat);
  useEffect(() => { setSahne(sahneBul(kok.current)); }, []);
  useEffect(() => { const i = setInterval(() => setAn(saat()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (durum !== 'tamam') return;
    setAcilan(0);
    const z: number[] = [];
    kameralar.forEach((_, i) => z.push(window.setTimeout(() => { setAcilan(i + 1); efekt.statik(); if (i === kameralar.length - 1) setTimeout(() => efekt.kilit(), 500); }, 500 + i * 420)));
    return () => z.forEach(clearTimeout);
  }, [kameralar, durum]);
  const icerik = (
    <div className="ug-duvar" role="dialog" aria-label="Kamera duvarı">
      <header>
        <b>GÖZ AĞI</b>
        <span>{durum === 'tamam' ? `${kameralar.length} CANLI AKIŞ · ${acilan < kameralar.length ? 'BAĞLANIYOR…' : 'HEPSİ ŞU AN CANLI'}` : durum === 'yukleniyor' ? 'AKIŞLAR ARANIYOR…' : durum === 'anahtar' ? 'YOUTUBE_API_KEY TANIMLI DEĞİL' : durum === 'yok' ? 'ŞU AN CANLI YAYIN YOK' : 'BAĞLANTI HATASI'}</span>
        <i>{an}</i>
        <button onClick={onKapat}>KAPAT ✕</button>
      </header>
      <div className="ug-duvar-izgara" data-n={Math.max(1, kameralar.length)}>
        {(durum === 'tamam' ? kameralar : Array.from({ length: 9 }, () => null)).map((k, i) => (
          <div key={k?.id ?? i} className={`ug-duvar-hucre${k && i < acilan ? ' acik' : ''}`}>
            <div className="ug-kam-statik" />
            {k && i < acilan && k.canliOynatici && <iframe src={`${k.canliOynatici}&controls=0`} title={k.ad} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen allow="autoplay; encrypted-media; picture-in-picture; fullscreen" tabIndex={-1} />}
            <div className="ug-duvar-tarama" />
            <span className="sol-ust">CAM-{String(i + 1).padStart(2, '0')}</span>
            <span className="sag-ust">{an}</span>
            {k && <span className="sol-alt">{(k.sehir ?? k.ad).split(',')[0].toLocaleUpperCase('tr')}</span>}
            {k && i < acilan && <span className="sag-alt">● CANLI</span>}
            {k && <button className="ug-duvar-sec" onClick={() => onSec(k)} aria-label={`${k.ad} kamerasına kilitlen`} />}
          </div>
        ))}
      </div>
      <footer>Canlı yayınlar: YouTube · kanal sahiplerine aittir · konumların bir kısmı başlıktan tahminidir</footer>
    </div>
  );
  return <div ref={kok} hidden>{sahne && createPortal(icerik, sahne)}</div>;
}

/** Sinyal alarmı: ekran kırmızı yanıp söner, yazı daktiloyla gelir, sonra küre hedefe kilitlenir */
export interface Sinyal { no: number; cs: string; tanim: string | null; bolge: string; irtifa: number | null; hiz: number | null; kesif: boolean }
export function SinyalAlarmi({ s, onBitti }: { s: Sinyal; onBitti(): void }) {
  const satirlar = [
    s.kesif ? 'KEŞİF SİNYALİ YAKALANDI' : 'ASKERÎ SİNYAL YAKALANDI',
    `${s.cs || 'ÇAĞRI KODU YOK'}${s.tanim ? ' · ' + s.tanim.toLocaleUpperCase('tr') : ''}`,
    `${s.bolge.toLocaleUpperCase('tr')}${s.irtifa != null ? ` · ${s.irtifa.toLocaleString('tr-TR')} M` : ''}${s.hiz != null ? ` · ${s.hiz} KM/SA` : ''}`,
  ];
  const [n, setN] = useState(0);
  const ref = useRef(onBitti); ref.current = onBitti;
  useEffect(() => {
    efekt.alarm();
    const tum = satirlar.join('\n').length;
    let i = 0;
    const iv = setInterval(() => { i += 1; setN(i); if (i % 3 === 0) efekt.tik(); if (i >= tum) clearInterval(iv); }, 28);
    const bit = setTimeout(() => ref.current(), 3600);
    return () => { clearInterval(iv); clearTimeout(bit); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.no]);
  let kalan = n;
  return (
    <div className="ug-sinyal" key={s.no} aria-live="assertive">
      <div className="ug-sinyal-kutu">
        {satirlar.map((x, i) => { const g = x.slice(0, Math.max(0, kalan)); kalan -= x.length + 1; return <p key={i} className={i === 0 ? 'baslik' : ''}>{g}{g.length < x.length && g.length > 0 ? <i>▌</i> : null}</p>; })}
      </div>
    </div>
  );
}

/** Kokpit çerçevesi: ön cam, dikmeler, torpido ve sönük ekranlar (yatay ve dikey için ayrı çizim) */
const CAM_Y = 'M330,62 L1590,62 Q1680,64 1712,140 L1830,800 Q1838,858 1780,866 Q960,790 140,866 Q82,858 90,800 L208,140 Q240,64 330,62 Z';
const CAM_D = 'M150,250 L930,250 Q1000,252 1012,330 L1050,1490 Q1052,1556 990,1562 Q540,1490 90,1562 Q28,1556 30,1490 L68,330 Q80,252 150,250 Z';
function KokpitCerceve() {
  const cizim = (cam: string, w: number, h: number, yatay: boolean) => (
    <svg className={`ug-kokpit-cerceve ${yatay ? 'yatay' : 'dikey'}`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`kc-g-${w}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#161a20" /><stop offset="0.55" stopColor="#0b0e12" /><stop offset="1" stopColor="#040506" /></linearGradient>
        <linearGradient id={`kc-y-${w}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0.18" stopColor="#fff" stopOpacity="0" /><stop offset="0.3" stopColor="#cfe3ff" stopOpacity="0.07" /><stop offset="0.36" stopColor="#fff" stopOpacity="0" /><stop offset="0.62" stopColor="#fff" stopOpacity="0" /><stop offset="0.66" stopColor="#cfe3ff" stopOpacity="0.04" /><stop offset="0.7" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <filter id={`kc-b-${w}`} x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="16" /></filter>
        <clipPath id={`kc-c-${w}`}><path d={cam} /></clipPath>
      </defs>
      {/* Cam: kenarda iç gölge, üstünde ince yansıma şeridi */}
      <g clipPath={`url(#kc-c-${w})`}>
        <path d={cam} fill="none" stroke="#000" strokeOpacity="0.85" strokeWidth="70" filter={`url(#kc-b-${w})`} />
        <rect width={w} height={h} fill={`url(#kc-y-${w})`} />
      </g>
      {/* Gövde: cam deliği açık (evenodd) */}
      <path d={`M0,0 H${w} V${h} H0 Z ${cam}`} fillRule="evenodd" fill={`url(#kc-g-${w})`} />
      <path d={cam} fill="none" stroke="#3a424d" strokeWidth="3" />
      <path d={cam} fill="none" stroke="#000" strokeWidth="9" strokeOpacity="0.5" transform={yatay ? 'translate(0 5)' : 'translate(0 6)'} />
      {yatay && <>
        {/* Yan dikmeler */}
        <path d="M512,62 L424,838 L446,836 L536,62 Z" fill="#0d1014" stroke="#2c333c" strokeWidth="2" />
        <path d="M1408,62 L1496,838 L1474,836 L1384,62 Z" fill="#0d1014" stroke="#2c333c" strokeWidth="2" />
        {/* Torpido: sönük çok işlevli ekranlar ve ışıklar */}
        <path d="M140,866 Q960,790 1780,866" fill="none" stroke="#5a6470" strokeOpacity="0.35" strokeWidth="2" />
        {[[470, 905], [1250, 905]].map(([x, y]) => (
          <g key={x}><rect x={x} y={y} width="200" height="120" rx="6" fill="#020403" stroke="#252b33" strokeWidth="3" />
            <path d={`M${x + 16},${y + 84} q40,-36 84,-12 t84,-30`} fill="none" stroke="#5cff9a" strokeOpacity="0.35" strokeWidth="2" />
            <line x1={x + 16} y1={y + 100} x2={x + 184} y2={y + 100} stroke="#5cff9a" strokeOpacity="0.18" /></g>
        ))}
        {[[700, 900, '#5cff9a'], [728, 900, '#5cff9a'], [756, 900, '#ffb340'], [1164, 900, '#5cff9a'], [1192, 900, '#ff4a3a'], [1220, 900, '#5cff9a']].map(([x, y, c]) => <circle key={`${x}`} className="ug-kokpit-led" cx={x as number} cy={y as number} r="4" fill={c as string} />)}
      </>}
      {!yatay && <path d="M90,1562 Q540,1490 990,1562" fill="none" stroke="#5a6470" strokeOpacity="0.35" strokeWidth="2" />}
    </svg>
  );
  return <>{cizim(CAM_Y, 1920, 1080, true)}{cizim(CAM_D, 1080, 1920, false)}</>;
}

const PUSULA = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
/** Kokpit göstergesi: ufuk çizgisi, yön şeridi, hız ve irtifa kutuları */
export function KokpitHud({ h, onCik }: { h: UcakHedefi; onCik(): void }) {
  const yon = h.yon ?? 0;
  const serit = Array.from({ length: 13 }, (_, i) => Math.round(yon / 10) * 10 + (i - 6) * 10);
  const rota = h.kart.rota;
  return (
    <div className="ug-kokpit" aria-hidden={false}>
      <div className="ug-kokpit-gok" />
      <KokpitCerceve />
      <div className="ug-kokpit-serit" style={{ ['--kay' as string]: `${((yon % 10) / 10) * 100}%` }}>
        {serit.map(d => { const x = ((d % 360) + 360) % 360; return <span key={d}>{x % 45 === 0 ? PUSULA[x / 45] : x % 30 === 0 ? String(x / 10).padStart(2, '0') : '·'}</span>; })}
        <b>{String(Math.round(yon)).padStart(3, '0')}°</b>
      </div>
      <div className="ug-kokpit-ufuk" />
      <div className="ug-kokpit-isaret"><i /><i /><i /></div>
      <div className="ug-kokpit-kutu sol"><small>HIZ</small><b>{h.hiz != null ? h.hiz : '—'}</b><small>KM/SA</small></div>
      <div className="ug-kokpit-kutu sag"><small>İRTİFA</small><b>{h.irtifa != null ? h.irtifa.toLocaleString('tr-TR') : '—'}</b><small>METRE</small></div>
      <div className="ug-kokpit-alt">
        <span>KOKPİT · {h.kart.kod || h.hex.toUpperCase()}{h.kart.baslik ? ` · ${h.kart.baslik.toLocaleUpperCase('tr')}` : ''}</span>
        {rota && <span>{rota.kalkis.sehir.toLocaleUpperCase('tr')} → {rota.varis.sehir.toLocaleUpperCase('tr')}</span>}
        <button onClick={onCik}>KOKPİTTEN ÇIK</button>
      </div>
    </div>
  );
}

/**
 * Uyanış perdesi. 0: karanlıkta uyuyan göz · 1: göz açılır (söz ya da alkış) · dal: göz ekrana dalar, perde kalkar.
 * Sonraki aşamalar (küre büyür, şerit, paneller) perdenin altında olur; perde dokunuşları ve vuruş dalgasını taşır.
 */
const UYANIS_YAZI = ['ULTRON · BEKLEMEDE', 'GÖZ AÇILIYOR'];
export function UyanisPerdesi({ asama, dal, vurus, onIlerle }: { asama: number; dal: boolean; vurus: number; onIlerle(): void }) {
  return (
    <div className={`ug-uyanis a${Math.min(asama, 1)}${dal ? ' dal' : ''}`} onPointerDown={e => { e.stopPropagation(); onIlerle(); }}>
      <div className="ug-uyanis-karanlik" />
      {asama === 1 && !dal && <div className="ug-uyanis-flas" />}
      <div className="ug-uyanis-goz" aria-hidden>
        <i className="halka dis" /><i className="halka ic" />
        <div className="goz-kapak"><i className="iris" /><i className="bebek" /></div>
      </div>
      <p className="ug-uyanis-yazi" key={Math.min(asama, 1)}>{UYANIS_YAZI[Math.min(asama, 1)]}</p>
      {vurus > 0 && <><i className="ug-uyanis-vurus" key={`v${vurus}`} /><div className="ug-uyanis-flas kisa" key={`f${vurus}`} /></>}
      {asama < 5 && <p className="ug-uyanis-ipucu gelistirici">{asama === 0 ? 'ALKIŞLA' : 'ŞIKLAT'} · {asama >= 1 ? `${Math.max(0, 5 - Math.max(asama, 1))} ŞIKLATMA KALDI · ` : ''}BOŞLUK · Esc ATLA</p>}
    </div>
  );
}
