// Ultron Ekstra Modülleri: Dünya Canlı Radyoları, Canlı Yağmur/Fırtına Radarı (RainViewer) ve Özel Alarm Kuralları.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { gozKuralEkle, gozKuralSil, gozKurallar, gozRadar, gozRadyo, type RadarVeri, type RadyoIstasyon, type TvUlke, type UltronKural } from '../api';

const saat = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const sahneBul = (el: HTMLElement | null) => el?.closest('.ug') ?? null;

function useEsc(onKapat: () => void) {
  const ref = useRef(onKapat); ref.current = onKapat;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); ref.current(); } };
    window.addEventListener('keydown', f, true);
    return () => window.removeEventListener('keydown', f, true);
  }, []);
}

/** Dünya Canlı Radyoları (Radio Browser API · 78+ ülke, canlı akış oynatıcısı) */
export function RadyoModal({
  ulkeler, baslangicKod, onKapat,
}: {
  ulkeler: TvUlke[]; baslangicKod: string; onKapat(): void;
}) {
  const [kod, setKod] = useState(baslangicKod || 'TR');
  const [ara, setAra] = useState('');
  const [istasyonlar, setIstasyonlar] = useState<RadyoIstasyon[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [calan, setCalan] = useState<RadyoIstasyon | null>(null);
  const [durum, setDurum] = useState<'bosta' | 'yukleniyor' | 'caliyor' | 'hata'>('bosta');
  const [an, setAn] = useState(saat());
  const audioRef = useRef<HTMLAudioElement>(null);
  const kok = useRef<HTMLDivElement>(null);
  const [sahne, setSahne] = useState<Element | null>(null);

  useEsc(onKapat);
  useEffect(() => { setSahne(sahneBul(kok.current)); }, []);
  useEffect(() => { const i = setInterval(() => setAn(saat()), 1000); return () => clearInterval(i); }, []);
  useEffect(() => () => { audioRef.current?.pause(); }, []);

  useEffect(() => {
    let iptal = false;
    setYukleniyor(true);
    gozRadyo(kod, ara)
      .then(r => { if (!iptal) setIstasyonlar(r.istasyonlar ?? []); })
      .catch(() => { if (!iptal) setIstasyonlar([]); })
      .finally(() => { if (!iptal) setYukleniyor(false); });
    return () => { iptal = true; };
  }, [kod, ara]);

  const cal = (s: RadyoIstasyon) => {
    const a = audioRef.current;
    if (!a) return;
    if (calan?.id === s.id && durum === 'caliyor') {
      a.pause();
      setDurum('bosta');
      return;
    }
    setCalan(s);
    setDurum('yukleniyor');
    a.src = s.url;
    a.play()
      .then(() => setDurum('caliyor'))
      .catch(() => setDurum('hata'));
  };

  const seciliUlke = ulkeler.find(u => u.kod === kod);

  const icerik = (
    <div className="ug-tv ug-radyo" role="dialog" aria-label="Dünya Canlı Radyoları">
      <header className="ug-tv-ust">
        <div className="ug-tv-baslik">
          <b>ULTRON · DÜNYA RADYO</b>
          <span>{seciliUlke ? `${seciliUlke.ad.toLocaleUpperCase('tr')} (${kod})` : kod}</span>
        </div>
        <select className="ug-tv-ulke" value={kod} onChange={e => setKod(e.target.value)} aria-label="Ülke seç">
          {(ulkeler.length ? ulkeler : [{ kod: 'TR', ad: 'Türkiye', lat: 39, lon: 35, tvgardenUrl: '' }]).map(u => (
            <option key={u.kod} value={u.kod}>{u.ad} ({u.kod})</option>
          ))}
        </select>
        <form className="ug-harita-ara" onSubmit={e => e.preventDefault()}>
          <input value={ara} onChange={e => setAra(e.target.value)} placeholder="İstasyon ara…" aria-label="Radyo istasyonu ara" />
        </form>
        <i>{an}</i>
        <button className="ug-tv-kapat" onClick={onKapat}>KAPAT ✕</button>
      </header>

      <div className="ug-radyo-bar">
        <audio ref={audioRef} controls onPlaying={() => setDurum('caliyor')} onError={() => setDurum('hata')} onPause={() => { if (durum === 'caliyor') setDurum('bosta'); }} />
        <div className="ug-radyo-bilgi">
          <b>{calan ? calan.ad : 'Bir istasyon seçin'}</b>
          <span>
            {durum === 'caliyor' ? '● CANLI ÇALIYOR' : durum === 'yukleniyor' ? 'BAĞLANIYOR…' : durum === 'hata' ? 'BU AKIŞ TARAYICIDA AÇILAMADI · BAŞKA İSTASYON SEÇİN' : `${istasyonlar.length} istasyon hazır`}
          </span>
        </div>
      </div>

      <div className="ug-radyo-liste">
        {yukleniyor && <div className="ug-radyo-bos">İstasyonlar taranıyor…</div>}
        {!yukleniyor && !istasyonlar.length && <div className="ug-radyo-bos">Bu ülkede aktif radyo bulunamadı.</div>}
        {istasyonlar.map(s => (
          <button
            key={s.id}
            className={`ug-radyo-kart${calan?.id === s.id ? ' on' : ''}`}
            onClick={() => cal(s)}
          >
            <div className="ug-radyo-ad">
              <span>{calan?.id === s.id && durum === 'caliyor' ? '🔊' : '📻'}</span>
              <b>{s.ad}</b>
            </div>
            <div className="ug-radyo-meta">
              {s.codec && <i>{s.codec}</i>}
              {s.bitrate > 0 && <i>{s.bitrate} kbps</i>}
              {s.etiket && <span>{s.etiket}</span>}
            </div>
          </button>
        ))}
      </div>

      <footer className="ug-tv-alt">
        <span>Radio Browser · dünya genelinde ücretsiz canlı radyo akışları. Radyo açıkken Ultron arka plan sesi otomatik susar.</span>
      </footer>
    </div>
  );
  return <div ref={kok} hidden>{sahne && createPortal(icerik, sahne)}</div>;
}

/** Web Mercator koordinat → karo (tile) numarası */
function latLonToTile(lat: number, lon: number, z: number) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { x, y, n };
}

const RADAR_BOLGELER = [
  { ad: 'Türkiye', lat: 39.0, lon: 35.2, z: 5 },
  { ad: 'İzmir & Ege', lat: 38.42, lon: 27.14, z: 7 },
  { ad: 'İstanbul & Marmara', lat: 41.01, lon: 28.98, z: 7 },
  { ad: 'Avrupa', lat: 48.5, lon: 14.0, z: 4 },
  { ad: 'Dünya', lat: 28.0, lon: 20.0, z: 2 },
];

/** Canlı Yağmur / Fırtına Radarı (RainViewer · animasyonlu yağış ve fırtına takibi) */
export function RadarModal({ onKapat }: { onKapat(): void }) {
  const [veri, setVeri] = useState<RadarVeri | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [kareIdx, setKareIdx] = useState(0);
  const [oyna, setOyna] = useState(true);
  const [bolge, setBolge] = useState(RADAR_BOLGELER[0]);
  const [an, setAn] = useState(saat());
  const kok = useRef<HTMLDivElement>(null);
  const [sahne, setSahne] = useState<Element | null>(null);

  useEsc(onKapat);
  useEffect(() => { setSahne(sahneBul(kok.current)); }, []);
  useEffect(() => { const i = setInterval(() => setAn(saat()), 1000); return () => clearInterval(i); }, []);

  useEffect(() => {
    gozRadar()
      .then(v => { setVeri(v); setKareIdx(Math.max(0, v.kareler.length - 1)); })
      .catch(e => setHata((e as Error).message));
  }, []);

  useEffect(() => {
    if (!oyna || !veri?.kareler.length) return;
    const iv = setInterval(() => setKareIdx(i => (i + 1) % veri.kareler.length), 650);
    return () => clearInterval(iv);
  }, [oyna, veri]);

  const kare = veri?.kareler[kareIdx] ?? null;
  const merkez = latLonToTile(bolge.lat, bolge.lon, bolge.z);
  const sutunlar = [-2, -1, 0, 1, 2];
  const satirlar = [-1, 0, 1];
  const kareSaat = kare ? new Date(kare.time * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '—';

  const icerik = (
    <div className="ug-tv ug-radar" role="dialog" aria-label="Canlı Yağmur ve Fırtına Radarı">
      <header className="ug-tv-ust">
        <div className="ug-tv-baslik">
          <b>ULTRON · YAĞMUR & FIRTINA RADARI</b>
          <span>{bolge.ad.toLocaleUpperCase('tr')} · {kareSaat}</span>
        </div>
        <div className="ug-harita-mod">
          {RADAR_BOLGELER.map(b => (
            <button key={b.ad} className={bolge.ad === b.ad ? 'on' : ''} onClick={() => setBolge(b)}>{b.ad}</button>
          ))}
        </div>
        <i>{an}</i>
        <button className="ug-tv-kapat" onClick={onKapat}>KAPAT ✕</button>
      </header>

      <div className="ug-radar-alan">
        {hata && <div className="ug-radyo-bos">Radar verisi alınamadı: {hata}</div>}
        {!hata && (
          <div className="ug-radar-izgara">
            {satirlar.map(dy =>
              sutunlar.map(dx => {
                const tx = ((merkez.x + dx) % merkez.n + merkez.n) % merkez.n;
                const ty = Math.max(0, Math.min(merkez.n - 1, merkez.y + dy));
                const base = `https://basemaps.cartocdn.com/dark_all/${bolge.z}/${tx}/${ty}.png`;
                const rain = veri && kare ? `${veri.host}${kare.path}/256/${bolge.z}/${tx}/${ty}/6/1_1.png` : null;
                return (
                  <div key={`${dx}-${dy}-${bolge.z}`} className="ug-radar-karo">
                    <img src={base} alt="" draggable={false} />
                    {rain && <img className="yagis" src={rain} alt="" draggable={false} />}
                  </div>
                );
              }),
            )}
          </div>
        )}
      </div>

      <footer className="ug-tv-alt ug-radar-alt">
        <div className="ug-radar-kontrol">
          <button onClick={() => setOyna(o => !o)}>{oyna ? '⏸ DURAKLAT' : '▶ OYNAT'}</button>
          <input
            type="range"
            min={0}
            max={Math.max(0, (veri?.kareler.length ?? 1) - 1)}
            value={kareIdx}
            onChange={e => { setOyna(false); setKareIdx(Number(e.target.value)); }}
            aria-label="Radar zaman çizelgesi"
          />
          <span>{kareSaat} ({kareIdx + 1}/{veri?.kareler.length ?? 0})</span>
        </div>
        <span className="ug-radar-lejant">🟦 Hafif · 🟨 Orta · 🟥 Fırtına · Kaynak: RainViewer</span>
      </footer>
    </div>
  );
  return <div ref={kok} hidden>{sahne && createPortal(icerik, sahne)}</div>;
}

/** Özel Ultron Alarm & Takip Kuralları (deprem, uçuş, gemi) */
export function AlarmKuralModal({
  varsayilanSehir, kurallar, onGuncelle, onKapat,
}: {
  varsayilanSehir: string; kurallar: UltronKural[]; onGuncelle(liste: UltronKural[]): void; onKapat(): void;
}) {
  const [tip, setTip] = useState<'deprem' | 'ucak' | 'gemi'>('deprem');
  const [sehir, setSehir] = useState(varsayilanSehir || 'İzmir');
  const [minMag, setMinMag] = useState('3.5');
  const [yaricap, setYaricap] = useState('250');
  const [kod, setKod] = useState('');
  const [kayit, setKayit] = useState(false);
  const kok = useRef<HTMLDivElement>(null);
  const [sahne, setSahne] = useState<Element | null>(null);

  useEsc(onKapat);
  useEffect(() => { setSahne(sahneBul(kok.current)); }, []);
  useEffect(() => {
    gozKurallar().then(r => onGuncelle(r.kurallar ?? [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ekle = async (e: React.FormEvent) => {
    e.preventDefault();
    setKayit(true);
    try {
      const r = await gozKuralEkle(
        tip === 'deprem'
          ? { tip: 'deprem', sehir, minMag: Number(minMag) || 3.5, yaricapKm: Number(yaricap) || 250 }
          : { tip, kod },
      );
      onGuncelle(r.kurallar ?? []);
      setKod('');
    } finally {
      setKayit(false);
    }
  };

  const sil = async (id: string) => {
    const r = await gozKuralSil(id).catch(() => null);
    if (r) onGuncelle(r.kurallar ?? []);
  };

  const icerik = (
    <div className="ug-tv ug-kurallar" role="dialog" aria-label="Ultron Alarm Kuralları">
      <header className="ug-tv-ust">
        <div className="ug-tv-baslik">
          <b>ULTRON · ALARM & TAKİP KURALLARI</b>
          <span>{kurallar.length} AKTİF KURAL</span>
        </div>
        <button className="ug-tv-kapat" onClick={onKapat}>KAPAT ✕</button>
      </header>

      <div className="ug-kural-govde">
        <form className="ug-kural-form" onSubmit={ekle}>
          <div className="ug-harita-mod">
            <button type="button" className={tip === 'deprem' ? 'on' : ''} onClick={() => setTip('deprem')}>🌋 DEPREM ALARMI</button>
            <button type="button" className={tip === 'ucak' ? 'on' : ''} onClick={() => setTip('ucak')}>✈ UÇAK TAKİBİ</button>
            <button type="button" className={tip === 'gemi' ? 'on' : ''} onClick={() => setTip('gemi')}>🚢 GEMİ TAKİBİ</button>
          </div>
          {tip === 'deprem' ? (
            <div className="ug-kural-alanlar">
              <label>Şehir<input value={sehir} onChange={e => setSehir(e.target.value)} placeholder="İzmir" /></label>
              <label>Min. Büyüklük (M)<input type="number" step="0.1" min="1.5" max="8" value={minMag} onChange={e => setMinMag(e.target.value)} /></label>
              <label>Yarıçap (km)<input type="number" step="10" min="30" max="2000" value={yaricap} onChange={e => setYaricap(e.target.value)} /></label>
            </div>
          ) : (
            <div className="ug-kural-alanlar">
              <label>{tip === 'ucak' ? 'Uçuş Çağrı Kodu (ör. THY1979)' : 'Gemi Adı veya MMSI'}
                <input value={kod} onChange={e => setKod(e.target.value)} placeholder={tip === 'ucak' ? 'THY...' : 'MMSI / Gemi adı'} required />
              </label>
            </div>
          )}
          <button type="submit" className="ug-kural-ekle" disabled={kayit}>{kayit ? 'KAYDEDİLİYOR…' : '+ KURAL EKLE'}</button>
        </form>

        <div className="ug-kural-liste">
          {!kurallar.length && <div className="ug-radyo-bos">Henüz alarm kuralı yok. Yukarıdan deprem, uçuş veya gemi alarmı ekleyebilirsin.</div>}
          {kurallar.map(k => (
            <div key={k.id} className="ug-kural-satir">
              <div>
                <b>{k.tip === 'deprem' ? '🌋' : k.tip === 'ucak' ? '✈' : '🚢'} {k.baslik}</b>
                <span>Küre verisi her yenilendiğinde otomatik denetlenir ve eşleşirse Ultron sesli alarm verir.</span>
              </div>
              <button onClick={() => sil(k.id)}>SİL</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
  return <div ref={kok} hidden>{sahne && createPortal(icerik, sahne)}</div>;
}
