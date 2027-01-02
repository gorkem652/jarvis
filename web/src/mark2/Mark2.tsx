// Mark 2: yoğun HUD ekranı. Mark 1 ile aynı durum ve veriyi kullanır, yalnızca görünüş farklıdır.
// İlke: ekrandaki her sayı gerçek bir kaynaktan gelir (TCMB, Open-Meteo, haber kaynakları, RouteLLM, bu cihaz).
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Visual } from '../components/Visuals';
import type { AgendaItem } from '../components/dashboard/agenda';
import { cityCoord } from '../data/cities';
import { DEVICE_LABEL, type CoreState, type Dashboard, type Device, type Gorsel, type JarvisReply, type Photo, type Sahne } from '../lib/types';
import { clockInfo } from '../lib/wake';
import { EclipseCore3D, EclipseWavePill } from './EclipseCore3D';
import { Globe, type GlobeMarker } from './Globe';
import { GyroCore3D } from './GyroCore3D';
import { headPose, onHeadPose, startHeadTracking, stopHeadTracking } from './headTracker';
import { HudCore } from './HudCore';
import { Orbit } from './Orbit';
import { PrismCore3D } from './PrismCore3D';
import { Box, DateDial, DayRuler, RingGauge, RoundButton, Row, WeatherDial } from './parts';
import { pad2, useClientStats, useNow } from './stats';
import type { HomeState } from '../components/HomePanel';
import type { PcSekme, PcState } from '../components/PcPanel';
import { FinansSeridi, type FinansKalem } from '../components/JarvisEkstralar';
import './mark2.css';

type HudTema = 'eclipse' | 'obsidian' | 'prizm' | 'klasik';
const HUD_TEMA_KEY = 'jarvis-hud-tema-v4';
const HUD_TEMA_SIRA: HudTema[] = ['eclipse', 'obsidian', 'prizm', 'klasik'];
const HUD_TEMA_ETIKET: Record<HudTema, string> = {
  eclipse: '🕳️ ECLIPSE',
  obsidian: '💠 3B HUD',
  prizm: '🔮 PRİZM HUD',
  klasik: '⚡ KLASİK',
};
function loadHudTema(): HudTema {
  try {
    const v = localStorage.getItem(HUD_TEMA_KEY);
    if (v === 'eclipse' || v === 'obsidian' || v === 'prizm' || v === 'klasik') return v;
    return 'eclipse';
  } catch {
    return 'eclipse';
  }
}

export interface Mark2Props {
  device: Device;
  online: Device[];
  connected: boolean;
  mock: boolean;
  /** DEMO / BEYİN rozetine basınca beyin kurulumu (Ollama, Gemini, Groq vb.) */
  onDemo?: () => void;
  model: string | null;
  dash: Dashboard | null;
  dashLoading?: boolean;
  core: CoreState;
  level: () => number;
  introAt: number | null;
  reply: JarvisReply | null;
  sceneIdx: number;
  visualScene: Sahne | null;
  visualKey: string;
  photo: Photo | null;
  photoSrc(url: string): string;
  speakingReply: boolean;
  agenda: AgendaItem[];
  caption: string;
  onClearCaption?: () => void;
  telemetry: string[];
  hl: string[];
  checks: ReactNode;
  panelKey: number;
  input: string;
  setInput(s: string): void;
  onSubmit(text: string): void;
  onMic(): void;
  onCamera(): void;
  /** Canlı kamera paneli (kamera cihazı) */
  onLiveCamera(): void;
  home: HomeState | null;
  onHome(): void;
  pc: PcState | null;
  onPc(sekme?: PcSekme): void;
  onHands(): void;
  onLibrary(): void;
  /** Gece Gökyüzü Modu */
  onSky(): void;
  /** Bekçi (mesaj denetimi) */
  onBekci(): void;
  /** Toplantı Odası (Jarvis + Friday + Ultron) */
  onToplanti(): void;
  /** Ultron (Savaş Modu / Ultron'un Gözü seçimi) */
  onUltron(): void;
  /** Tony Stark 3B Hologram Atölyesi */
  onStark?: () => void;
  /** Mark VI AR Kask Vizörü */
  onVisor?: () => void;
  /** Canlı Gökyüzü Radarı (Uçaklar + ISS + Starlink) */
  onRadar?: () => void;
  /** Stark Karalama Tahtası (Çiz → 3B / Çalışan Uygulama) */
  onSketch?: () => void;
  /** 🎮 Stark Efekt Oyun Alanı (7 etkileşimli görsel efekt) */
  onFxPlay?: () => void;
  /** ⚡ Stark Komuta Merkezi (Görev Komutanı, Kod Stüdyosu, Veri Lab, Otonom Tablet, Ekosistem) */
  onCommand?: (tab?: 'mission' | 'studio' | 'datalab' | 'tablet' | 'eco') => void;
  /** 🌟 Stark Mark VII Suite (3B İkinci Beyin, Video Stüdyosu, Siber Kalkan, 3B Fizik Lab, Canlı Koç, Brifing & Nöbetçi) */
  onMark7?: (tab?: 'brain' | 'video' | 'shield' | 'sim' | 'coach' | 'briefing') => void;
  /** 🌌 Stark Mark VIII — Dünya, Konser, Zaman Makinesi, S-Pen AI Sanat & 3B Holo-Oyunlar */
  onWorld?: (tab?: 'globe' | 'audio' | 'time' | 'art' | 'games') => void;
  /** ⚡ Stark Mark VIII — Yaşam & Üretkenlik (Toplantı, Sözleşme, Finans, Seyahat, Spor) */
  onLife?: (tab?: 'meeting' | 'contract' | 'finance' | 'travel' | 'health') => void;
  /** 🤖 Stark Mark VIII — İleri Teknoloji (Çoklu AI Konseyi, Şifreli Kasa, Ağ Radarı, Görsel Akışlar) */
  onTech?: (tab?: 'council' | 'vault' | 'net' | 'flows') => void;
  /** 📡 Stark Cihaz Ağı (Tabletten Telefon / PC / Tablet / IoT Kontrolü) */
  onDeviceHub?: () => void;
  /** 🚀 Stark Mark IX İnovasyon Lab (3B CAD .STL Tasarımcı, GitHub/YouTube Radar, Bilimsel Hesap, Proaktif Hafıza) */
  onMark9?: (tab?: 'cad' | 'radar' | 'tools' | 'memory') => void;
  /** ⚡ Stark Mark X Apex Edition (Canlı Söz Kesmeli Görüşme, Generative UI, SKILL.md Beceri Mağazası, Otonom Web Ajanı) */
  onMark10?: (tab?: 'duplex' | 'genui' | 'skills' | 'webagent') => void;
  /** 🌌 J.A.R.V.I.S. Omega — 21 Yeni Yetenek (5 Süit) */
  onOmegaIntel?: (tab?: 'mcp' | 'offline' | 'pulse' | 'rag') => void;
  onOmegaSense?: (tab?: 'gaze' | 'emotion' | 'codraw' | 'armeasure') => void;
  onOmegaMedia?: (tab?: 'translate' | 'music' | 'personas' | 'ytquiz') => void;
  onOmegaLink?: (tab?: 'bridge' | 'notif' | 'clip' | 'drive') => void;
  onOmegaCreate?: (tab?: 'game3d' | 'spatial' | 'circuit' | 'photo' | 'lifeos') => void;
  /** S-Pen Beyaz Tahta */
  onTahta?: () => void;
  /** Hatırlatıcılar & Canlı Finans Alarmları */
  onHatirlatici?: (sekme?: 'hatirlatici' | 'finans') => void;
  /** Başucu / Masaüstü Stand Modu */
  onStand?: () => void;
  /** Sunum Stüdyosu */
  onSunum?: () => void;
  /** Hermes Komuta Merkezi (Beceriler, Alt Ajanlar, Otomasyon, Telegram) */
  onHermes?: () => void;
  /** Jarvis Mark VI Stüdyosu (Podcast, PDF/Kart, Zihin Haritası, Makrolar, Oyun Ajanı) */
  onMark6?: (sekme?: 'podcast' | 'ders' | 'zihin' | 'makro' | 'oyun') => void;
  /** Aktif Pomodoro kalan saniye (Ders Modu makrosu) */
  pomodoroSn?: number;
  onPomodoroDurdur?: () => void;
  /** Eller serbest "Hey Jarvis" dinleme */
  heyJarvis?: boolean;
  onHeyJarvis?: () => void;
  /** Canlı piyasa şeridi */
  finans?: FinansKalem[];
  onStop(): void;
  onDrawer(d: 'detay' | 'gecmis' | 'ayarlar'): void;
  onSleep(): void;
}

const STATE_LABEL: Record<CoreState, string> = { idle: 'HAZIR', listening: 'DİNLİYOR', thinking: 'ANALİZ', speaking: 'KONUŞUYOR' };

/** Harita sahnesindeki noktalar (şehir adı → koordinat, wiki koordinatları) */
function mapPoints(g: Gorsel | undefined): GlobeMarker[] {
  if (!g || g.tip !== 'harita') return [];
  const pts: GlobeMarker[] = [];
  for (const c of g.sehirler) {
    const xy = cityCoord(c);
    if (xy) pts.push({ lon: xy[0], lat: xy[1], label: c, hot: true });
  }
  for (const p of g.noktalar ?? []) pts.push({ lon: p.lon, lat: p.lat, label: p.ad, hot: true });
  return pts;
}

const hhmm = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

export default function Mark2(p: Mark2Props) {
  const now = useNow(60_000);
  const st = useClientStats();
  const [hudTema, setHudTema] = useState<HudTema>(loadHudTema);
  const [headOn, setHeadOn] = useState(headPose.active);
  const [headLocked, setHeadLocked] = useState(headPose.locked);
  const [headSource, setHeadSource] = useState(headPose.source);
  const rootRef = useRef<HTMLDivElement>(null);
  const [srcAcik, setSrcAcik] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [srcFiltre, setSrcFiltre] = useState<'hepsi' | 'aktif' | 'kapali'>('hepsi');
  const [srcAra, setSrcAra] = useState('');

  useEffect(() => {
    const w = window as any;
    w.__jarvisMark2Back = () => {
      if (toolsOpen) { setToolsOpen(false); return true; }
      if (srcAcik) { setSrcAcik(false); return true; }
      return false;
    };
    return () => { delete w.__jarvisMark2Back; };
  }, [toolsOpen, srcAcik]);

  useEffect(() => {
    return onHeadPose(hp => {
      setHeadOn(hp.active);
      setHeadLocked(hp.locked);
      setHeadSource(hp.source);
    });
  }, []);

  // Kafa takibi açıkken HUD panelleri ve ızgara için çok katmanlı 3B pencere paralaksı
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (!headOn) {
      el.style.setProperty('--hx', '0');
      el.style.setProperty('--hy', '0');
      el.style.setProperty('--hz', '0');
      return;
    }
    let raf = 0;
    const tick = () => {
      el.style.setProperty('--hx', headPose.x.toFixed(4));
      el.style.setProperty('--hy', headPose.y.toFixed(4));
      el.style.setProperty('--hz', headPose.z.toFixed(4));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [headOn]);

  const toggleHeadTrack = () => {
    if (headPose.active) stopHeadTracking();
    else void startHeadTracking();
  };

  const toggleHudTema = () => {
    setHudTema(prev => {
      const next = HUD_TEMA_SIRA[(HUD_TEMA_SIRA.indexOf(prev) + 1) % HUD_TEMA_SIRA.length];
      try { localStorage.setItem(HUD_TEMA_KEY, next); } catch {}
      return next;
    });
  };
  const d = p.dash;
  const sys = d?.system;
  const clock = clockInfo();
  const hasVisual = p.speakingReply && !!p.visualScene;

  // Küre: harita sahnesinde o noktalara döner; yoksa hava şehri işaretli, kendi etrafında döner.
  const pts = useMemo(() => mapPoints(p.visualScene?.gorsel), [p.visualScene]);
  const home = d?.weather ? cityCoord(d.weather.city) : null;
  const markers: GlobeMarker[] = pts.length ? pts : home ? [{ lon: home[0], lat: home[1], label: d!.weather!.city }] : [];
  const focus: [number, number] | null = pts.length ? [pts[0].lon, pts[0].lat] : null;

  const ms = sys?.routellm_ms ?? null;
  const latTone = !sys?.routellm_ok || ms === null ? 'bad' : ms < 800 ? 'ok' : ms < 2000 ? 'warn' : 'bad';
  const src = d?.news;
  const curAgenda = p.agenda.findIndex(a => p.sceneIdx >= a.start && p.sceneIdx < a.end);
  const kaynakListesi = useMemo(() => {
    const q = srcAra.trim().toLocaleLowerCase('tr');
    return [...(src?.sources ?? [])]
      .sort((a, b) => Number(b.ok) - Number(a.ok) || b.count - a.count || a.name.localeCompare(b.name, 'tr'))
      .filter(s => {
        if (srcFiltre === 'aktif' && !s.ok) return false;
        if (srcFiltre === 'kapali' && s.ok) return false;
        if (q && !s.name.toLocaleLowerCase('tr').includes(q)) return false;
        return true;
      });
  }, [src?.sources, srcFiltre, srcAra]);

  // Öncelik: 1) Android APK'dan gelen gerçek tablet donanımı (Tab S12 Ultra), 2) Gerçek yerel PC (Cloud Run konteyneri değilse)
  const tablet = st.tablet;
  const sunucuHw = p.pc?.sistem ?? null;
  const bulutKonteyneriMi = !!sunucuHw && sunucuHw.platform === 'linux' && sunucuHw.ramToplamGb <= 4.5;
  const hw = tablet
    ? {
        platform: tablet.cihaz,
        acikKalma: tablet.android,
        cpuYuzde: tablet.cpuYuzde,
        cekirdek: tablet.cekirdek,
        ramYuzde: tablet.ramYuzde,
        ramKullanilanGb: tablet.ramKullanilanGb,
        ramToplamGb: tablet.ramToplamGb,
        diskYuzde: tablet.diskYuzde,
        diskKullanilanGb: tablet.diskKullanilanGb,
        diskToplamGb: tablet.diskToplamGb,
      }
    : bulutKonteyneriMi
      ? null
      : sunucuHw;
  const acikGorevler = (p.pc?.gorevler ?? []).filter(g => !g.tamam);

  return (
    <div ref={rootRef} className={`mk2${headOn ? ' m2-head3d' : ''}${hudTema === 'eclipse' ? ' m2-obsidian m2-eclipse' : hudTema === 'obsidian' ? ' m2-obsidian' : hudTema === 'prizm' ? ' m2-obsidian m2-prizm' : ''} m2-state-${p.core}${hasVisual ? ' with-visual' : ''}`}>
      <div className="m2-bg"><div className="m2-grid" /><div className="m2-rings-bg" /><div className="m2-vig" /></div>

      <header className="m2-top">
        <div className="m2-top-row">
          <div className="m2-src-anchor">
            <button
              className={`m2-src-tab${srcAcik ? ' open' : ''}`}
              onClick={() => setSrcAcik(v => !v)}
              aria-expanded={srcAcik}
              title="Tüm haber kaynaklarını ve canlı durumlarını göster"
            >
              <span className="m2-src-dot" />
              <span>KAYNAKLAR</span>
              <span className="m2-src-chev">{srcAcik ? '▴' : '▾'}</span>
            </button>
          </div>
          <DayRuler day={now.getDate()} month={now.getMonth()} year={now.getFullYear()} />
          <div className="m2-top-r">
            <button
              className={`m2-tema-btn m2-head-btn${headOn ? ' on' : ''}${headLocked ? ' locked' : ''}`}
              onClick={toggleHeadTrack}
              title="Gözlüksüz 3B Hologram: kafanı oynattıkça kara delik ve HUD gerçek 3B derinlikle kayar"
            >
              {headOn ? (headSource === 'gyro' ? '🧭 3B JİRO' : headLocked ? '👁️ 3B KİLİTLİ' : '👁️ 3B ARANIYOR') : '👁️ 3B HOLO'}
            </button>
            <button
              className="m2-tema-btn"
              onClick={toggleHudTema}
              title="4 HUD arasında geçiş yap: Eclipse (Kara Delik) → 3B HUD → Prizm HUD → Klasik HUD"
            >
              {HUD_TEMA_ETIKET[hudTema]}
            </button>
            <span className={'m2-link ' + (p.connected ? 'on' : 'off')}>{p.connected ? 'BAĞLI' : 'BAĞLANIYOR'}</span>
            {p.mock && <button className="m2-demo" onClick={p.onDemo} title="Ollama veya bulut beyin bağla">DEMO · OLLAMA / BEYİN BAĞLA</button>}
            {!p.mock && p.model && <button className="m2-brain m2-brain-btn" onClick={p.onDemo} title="Beyin ayarlarını aç">BEYİN · {p.model}</button>}
          </div>
        </div>

        <AnimatePresence>
          {srcAcik && (
            <>
              <motion.div
                className="m2-src-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSrcAcik(false)}
              />
              <motion.section
                className="m2-src-pop"
                aria-label="Haber Kaynakları"
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={{ duration: 0.18 }}
              >
                <div className="m2-src-pop-h">
                  <div>
                    <b>HABER KAYNAKLARI</b>
                    <span>{src ? `${src.sources_ok}/${src.sources_total} aktif · ${src.total} haber` : 'yükleniyor…'}</span>
                  </div>
                  <button className="m2-src-close" onClick={() => setSrcAcik(false)} aria-label="Kapat">✕</button>
                </div>
                <div className="m2-src-tools">
                  <div className="m2-src-pills">
                    <button className={srcFiltre === 'hepsi' ? 'on' : ''} onClick={() => setSrcFiltre('hepsi')}>
                      Tümü ({src?.sources_total ?? 0})
                    </button>
                    <button className={srcFiltre === 'aktif' ? 'on' : ''} onClick={() => setSrcFiltre('aktif')}>
                      Aktif ({src?.sources_ok ?? 0})
                    </button>
                    <button className={srcFiltre === 'kapali' ? 'on' : ''} onClick={() => setSrcFiltre('kapali')}>
                      Kapalı ({Math.max(0, (src?.sources_total ?? 0) - (src?.sources_ok ?? 0))})
                    </button>
                  </div>
                  <input
                    className="m2-src-search"
                    value={srcAra}
                    onChange={e => setSrcAra(e.target.value)}
                    placeholder="Kaynak ara…"
                  />
                </div>
                <div className="m2-src-grid">
                  {kaynakListesi.map(s => (
                    <div key={s.name} className={`m2-src-item ${s.ok ? 'ok' : 'bad'}`}>
                      <i />
                      <span className="m2-src-name">{s.name}</span>
                      <span className="m2-src-cnt">{s.ok ? `${s.count}` : 'yok'}</span>
                    </div>
                  ))}
                  {!kaynakListesi.length && (
                    <div className="m2-src-empty">{src ? 'Eşleşen kaynak bulunamadı' : 'Kaynaklar taranıyor…'}</div>
                  )}
                </div>
              </motion.section>
            </>
          )}
        </AnimatePresence>
        {((p.finans && p.finans.length > 0) || p.onHeyJarvis || typeof (window as any).JarvisAndroid?.kureyiDegistir === 'function') && (
          <div className="m2-top-sub">
            {p.finans && p.finans.length > 0 && <FinansSeridi kalemler={p.finans} onTikla={() => p.onHatirlatici?.('finans')} />}
            {typeof (window as any).JarvisAndroid?.kureyiDegistir === 'function' && (
              <button
                className="jx-hey-btn"
                onClick={() => (window as any).JarvisAndroid.kureyiDegistir()}
                title="Diğer uygulamaların üstünde Yüzen Jarvis Küresini aç/kapat"
              >
                🔵 YÜZEN KÜRE
              </button>
            )}
            {typeof (window as any).JarvisAndroid?.asistanAyarAc === 'function' && (
              <button
                className={`jx-hey-btn${(window as any).JarvisAndroid.asistanAktifMi?.() ? ' on' : ''}`}
                onClick={() => (window as any).JarvisAndroid.asistanAyarAc()}
                title="Ana ekran tuşuna basılı tutunca Jarvis açılsın (Varsayılan Dijital Asistan + Samsung Daire İçine Al ayarı)"
              >
                {(window as any).JarvisAndroid.asistanAktifMi?.() ? '⚡ ASİSTAN · AÇIK' : '⚡ ASİSTAN YAP'}
              </button>
            )}
            {typeof (window as any).JarvisAndroid?.erisimAyarAc === 'function' && (
              <button
                className={`jx-hey-btn${(window as any).JarvisAndroid.erisimAktifMi?.() ? ' on' : ''}`}
                onClick={() => (window as any).JarvisAndroid.erisimAyarAc()}
                title="Jarvis'in ekranına dokunup uygulama açıp kontrol etmesi için Erişilebilirlik iznini aç"
              >
                {(window as any).JarvisAndroid.erisimAktifMi?.() ? '🤖 EKRAN KONTROL · AÇIK' : '🤖 EKRAN KONTROL'}
              </button>
            )}
            {p.pomodoroSn && p.pomodoroSn > 0 ? (
              <button className="m6-pomo-pill" onClick={p.onPomodoroDurdur} title="Pomodoro sayacını durdur">
                ⏱ {Math.floor(p.pomodoroSn / 60)}:{String(p.pomodoroSn % 60).padStart(2, '0')} · DURDUR
              </button>
            ) : null}
            {typeof (window as any).JarvisAndroid?.lensBaslat === 'function' && (
              <button
                className="jx-hey-btn"
                onClick={() => (window as any).JarvisAndroid.lensBaslat()}
                title="S-Pen veya parmakla ekranda Daire İçine Al (Jarvis Lens)"
              >
                ⭕ LENS
              </button>
            )}
            {p.onMark6 && (
              <button className="jx-hey-btn" onClick={() => p.onMark6?.('podcast')} title="Podcast, PDF/Flashcard, Zihin Haritası, Makrolar ve Oyun Ajanı">
                ✨ MARK VII STÜDYO
              </button>
            )}
            {p.onMark6 && (
              <button className="jx-hey-btn" onClick={() => p.onMark6?.('makro')} title="Ders Modu, Sabah Başlat, Gece Modu, Oyun Modu">
                ⚡ MAKRO
              </button>
            )}
            {p.onHermes && (
              <button className="jx-hey-btn" onClick={p.onHermes} title="Hermes Komuta Merkezi (Beceriler, Alt Ajanlar, Otomasyon, Telegram)">
                ⚡ HERMES
              </button>
            )}
            {p.onHeyJarvis && (
              <button className={`jx-hey-btn${p.heyJarvis ? ' on' : ''}`} onClick={p.onHeyJarvis} title="Eller serbest 'Hey Jarvis' sürekli dinleme">
                {p.heyJarvis ? '🎙 HEY JARVİS · AÇIK' : '🎙 HEY JARVİS'}
              </button>
            )}
          </div>
        )}
      </header>

      <aside className="m2-left" key={'l' + p.panelKey}>
        <DateDial />
        <Box title="SİSTEM" meta={hw ? `${hw.platform.toLocaleUpperCase('tr')} · ${hw.acikKalma}` : DEVICE_LABEL[p.device].toLocaleUpperCase('tr')}>
          {p.mock
            ? <Row k="beyin" v="demo · beyin seçilmedi" tone="dim" />
            : <Row k="gecikme" v={ms !== null && sys?.routellm_ok ? `${ms} ms` : 'hazır'} frac={ms !== null ? 1 - Math.min(1, ms / 2500) : 0.7} tone={ms === null ? 'ok' : latTone} />}
          {tablet && tablet.pilYuzde != null && (
            <Row
              k="batarya"
              v={`%${tablet.pilYuzde}${tablet.sarjOluyor ? ' ⚡' : ''}${tablet.sicaklikC != null ? ` · ${tablet.sicaklikC.toFixed(1)}°C` : ''}`}
              frac={tablet.pilYuzde / 100}
              tone={tablet.pilYuzde < 20 && !tablet.sarjOluyor ? 'bad' : tablet.sicaklikC != null && tablet.sicaklikC >= 42 ? 'warn' : 'ok'}
            />
          )}
          {hw?.diskYuzde != null && (
            <Row k="depolama" v={`%${Math.round(hw.diskYuzde)} · ${hw.diskKullanilanGb}/${hw.diskToplamGb} GB`} frac={hw.diskYuzde / 100} tone={hw.diskYuzde > 88 ? 'bad' : hw.diskYuzde > 72 ? 'warn' : 'ok'} />
          )}
          <Row k="cihazlar" v={`${p.online.length}/3 · ${p.online.map(o => DEVICE_LABEL[o]).join(', ') || '—'}`} frac={p.online.length / 3} />
          <Row k="akış" v={p.connected ? 'canlı' : 'kopuk'} tone={p.connected ? 'ok' : 'bad'} />
        </Box>
        <div className="m2-rings">
          {hw ? (
            <>
              <RingGauge
                label="CPU"
                frac={Math.min(1, hw.cpuYuzde / 100)}
                value={Math.round(hw.cpuYuzde)}
                unit="%"
                sub={`${hw.cekirdek} çekirdek`}
                tone={hw.cpuYuzde >= 85 ? 'bad' : 'ok'}
              />
              <RingGauge
                label="RAM"
                frac={Math.min(1, hw.ramYuzde / 100)}
                value={Math.round(hw.ramYuzde)}
                unit="%"
                sub={`${hw.ramKullanilanGb}/${hw.ramToplamGb} GB`}
                tone={hw.ramYuzde >= 88 ? 'bad' : 'ok'}
              />
            </>
          ) : (
            <>
              <RingGauge
                label="GÜÇ"
                frac={st.battery}
                value={st.battery === null ? '—' : Math.round(st.battery * 100)}
                unit={st.battery === null ? undefined : '%'}
                sub={st.battery === null ? 'pil bilgisi yok' : st.charging ? 'şarj oluyor' : 'pilde'}
                tone={st.battery !== null && st.battery < 0.2 && !st.charging ? 'bad' : 'ok'}
              />
              <RingGauge
                label="AĞ"
                frac={st.downlink === null ? null : Math.min(1, st.downlink / 10)}
                value={st.downlink === null ? '—' : st.downlink}
                unit={st.downlink === null ? undefined : 'Mb'}
                sub={st.rtt !== null ? `gecikme ${st.rtt} ms` : clock.rtt !== null ? `sunucu ${clock.rtt} ms` : 'ölçüm yok'}
              />
            </>
          )}
        </div>
        {hudTema === 'eclipse' ? (
          <Box title="DÜNYA TELEMETRİSİ" meta={pts.length ? pts.map(x => x.label).join(' · ') : home ? `${d!.weather!.city} işaretli` : ''} className="m2-eclipse-globe-box">
            <div className="m2-globewrap m2-eclipse-globewrap">
              <Globe markers={markers} focus={focus} gold />
            </div>
          </Box>
        ) : (
          <Box title="GÖREVLER & PC" meta={`${acikGorevler.length} açık · ${p.pc?.dosyalar.ogeler.length ?? 0} dosya`} className="m2-home">
            <button className="m2-pc-open" onClick={() => p.onPc('gorevler')} aria-label="Bilgisayar ve görev panelini aç" />
            {acikGorevler.slice(0, 3).map(g => (
              <Row key={g.id} k={g.zaman || (g.oncelik === 'kritik' ? 'kritik' : 'görev')} v={g.baslik} tone={g.oncelik === 'kritik' ? 'warn' : 'ok'} />
            ))}
            {!acikGorevler.length && <Row k="görevler" v="tüm görevler tamamlandı ✓" tone="ok" />}
          </Box>
        )}
      </aside>

      <main className="m2-center">
        <div className="m2-stagewrap">
          <div className="m2-orbitwrap">
            {hudTema !== 'eclipse' && <Orbit d={d} hl={p.hl} dim={hasVisual || p.core === 'thinking'} />}
            {hudTema === 'eclipse' ? (
              <EclipseCore3D state={p.core} level={p.level} />
            ) : hudTema === 'obsidian' ? (
              <GyroCore3D state={p.core} level={p.level} />
            ) : hudTema === 'prizm' ? (
              <PrismCore3D state={p.core} level={p.level} />
            ) : (
              <HudCore state={p.core} level={p.level} introAt={p.introAt} info={{ scene: p.speakingReply && p.reply ? [p.sceneIdx, p.reply.sahneler.length] : null }} />
            )}
            {hudTema === 'eclipse' ? (
              <EclipseWavePill
                state={p.core}
                label={STATE_LABEL[p.core]}
                sub={
                  p.speakingReply && p.reply
                    ? `SAHNE ${pad2(p.sceneIdx + 1)}/${pad2(p.reply.sahneler.length)}`
                    : p.core === 'listening'
                      ? 'SİZİ DİNLİYORUM'
                      : p.core === 'thinking'
                        ? 'YANIT HAZIRLANIYOR'
                        : 'KOMUT BEKLENİYOR'
                }
                level={p.level}
              />
            ) : (
              <div className="m2-statelabel">
                <b>{STATE_LABEL[p.core]}</b>
                <span>{p.speakingReply && p.reply ? `SAHNE ${pad2(p.sceneIdx + 1)}/${pad2(p.reply.sahneler.length)}` : 'JARVIS · MARK VII · GÖRKEM YORULMAZ'}</span>
              </div>
            )}
            {p.checks}
          </div>
        </div>

        {/* Hologram çerçevesi: Eclipse'te Dünya sol altta olduğu için ortada yalnızca sahne fotoğrafı açıldığında görünür */}
        {(hudTema !== 'eclipse' || p.photo) && (
          <div className="m2-holo">
            <div className="m2-holo-h">
              <span>{p.photo ? 'GÖRÜNTÜ' : pts.length ? 'KONUM' : 'DÜNYA TELEMETRİSİ'}</span>
              <span className="m2-meta">{p.photo ? (p.photo.kind === 'temsili' ? 'temsili · yapay zeka' : p.photo.credit) : pts.length ? pts.map(x => x.label).join(' · ') : home ? `${d!.weather!.city} işaretli` : ''}</span>
            </div>
            <AnimatePresence mode="wait">
              {p.photo ? (
                <motion.div key={p.photo.url} className="m2-photo" initial={{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }} animate={{ opacity: 1, clipPath: 'inset(0 0 0% 0)' }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
                  <img src={p.photoSrc(p.photo.url)} alt="" onError={e => ((e.target as HTMLImageElement).style.display = 'none')} />
                  <i className="m2-scan" />
                </motion.div>
              ) : (
                <motion.div key="globe" className="m2-globewrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <Globe markers={markers} focus={focus} gold={hudTema === 'eclipse'} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Günlük: Eclipse modunda boşta orta sahneyi kapatmaz, yalnızca araç çalışırken görünür */}
        {(hudTema !== 'eclipse' || p.core === 'thinking' || (p.core === 'speaking' && p.telemetry.length > 0)) && (
          <div className="m2-log">
            <div className="m2-holo-h"><span>GÜNLÜK</span><span className="m2-meta">{p.telemetry.length ? `${p.telemetry.length} adım` : 'boşta'}</span></div>
            {(p.core === 'thinking' || p.core === 'speaking') && p.telemetry.slice(-6).map((l, i) => <div key={i} className="m2-logl">▸ {l}</div>)}
            {p.core === 'idle' && <div className="m2-logl dim">komut bekleniyor</div>}
            {p.core === 'listening' && <div className="m2-logl">▸ mikrofon açık</div>}
          </div>
        )}

        <AnimatePresence mode="wait">
          {hasVisual && (
            <motion.div key={p.visualKey} className="m2-visual" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.4 }}>
              <svg className="m2-visual-lead" viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 5H100" /></svg>
              <Visual g={p.visualScene!.gorsel} />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="m2-caption">
          <AnimatePresence mode="wait">
            {p.caption && (
              <motion.p key={p.caption} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
                <span className="who">{p.core === 'listening' ? 'SİZ' : 'JARVIS'} ▸</span> {p.caption}
                {p.core === 'idle' && p.onClearCaption && (
                  <button className="m2-cap-close" onClick={p.onClearCaption} title="Altyazıyı kapat" aria-label="Altyazıyı kapat">✕</button>
                )}
              </motion.p>
            )}
          </AnimatePresence>
          {p.speakingReply && p.reply && (
            <div className="m2-dots">{p.reply.sahneler.map((_, i) => <i key={i} className={i === p.sceneIdx ? 'on' : i < p.sceneIdx ? 'past' : ''} />)}</div>
          )}
        </div>
      </main>

      <aside className="m2-right" key={'r' + p.panelKey}>
        <WeatherDial w={d?.weather ?? null} highlight={p.hl.includes('weather')} loading={p.dashLoading} />
        {p.speakingReply && p.agenda.length > 0 ? (
          <Box title="AKIŞ" meta={`${Math.max(0, curAgenda) + 1}/${p.agenda.length}`} className="m2-list">
            {p.agenda.map((a, i) => (
              <div key={i} className={'m2-li' + (i === curAgenda ? ' on' : i < curAgenda ? ' past' : '')}>
                <span className="n">{pad2(i + 1)}</span>
                <span className="t">{a.title}</span>
              </div>
            ))}
          </Box>
        ) : (
          <Box title="GÜNDEM" meta={src ? `${src.total} haber` : p.dashLoading ? 'yükleniyor…' : ''} className="m2-list">
            {(src?.headlines ?? []).slice(0, 11).map((h, i) => (
              <div key={i} className="m2-li">
                <span className="n">{hhmm(h.published_at)}</span>
                <span className="t">{h.title}<em>{h.source}</em></span>
              </div>
            ))}
            {!src?.headlines.length && <div className="m2-li dim">{p.dashLoading ? 'haberler yükleniyor…' : 'haber alınamadı'}</div>}
          </Box>
        )}
      </aside>

      <footer className="m2-dock">
        <AnimatePresence>
          {toolsOpen && (
            <>
              <motion.div
                className="m2-tools-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setToolsOpen(false)}
              />
              <motion.section
                className="m2-tools-pop"
                aria-label="Jarvis Modülleri ve Araçlar"
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.97 }}
                transition={{ duration: 0.16 }}
              >
                <div className="m2-tools-h">
                  <b>MODÜLLER &amp; ARAÇLAR</b>
                  <button className="m2-src-close" onClick={() => setToolsOpen(false)} aria-label="Kapat">✕</button>
                </div>

                {(p.onOmegaIntel || p.onOmegaSense || p.onOmegaMedia || p.onOmegaLink || p.onOmegaCreate) && (
                  <div className="m2-tools-sec">
                    <span>🌌 J.A.R.V.I.S. OMEGA · 21 YENİ YETENEK</span>
                    <div className="m2-tools-grid">
                      {p.onOmegaIntel && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaIntel?.('mcp'); }}><i>🔌</i><b>Evrensel MCP</b><small>Dış araç &amp; sunucu bağla</small></button>}
                      {p.onOmegaIntel && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaIntel?.('offline'); }}><i>📶</i><b>Çevrimdışı AI</b><small>İnternetsiz yerel WebGPU</small></button>}
                      {p.onOmegaIntel && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaIntel?.('pulse'); }}><i>📡</i><b>Sosyal Nabız</b><small>HN · Reddit · Polymarket</small></button>}
                      {p.onOmegaIntel && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaIntel?.('rag'); }}><i>🗂️</i><b>Bilgi Grafiği</b><small>Belge &amp; notlarla sohbet</small></button>}
                      {p.onOmegaSense && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaSense?.('gaze'); }}><i>👁️</i><b>Göz Takibi</b><small>Bakışla kaydır &amp; odak</small></button>}
                      {p.onOmegaSense && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaSense?.('emotion'); }}><i>💓</i><b>Duygu &amp; Stres</b><small>Yüz + ses yorgunluk analizi</small></button>}
                      {p.onOmegaSense && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaSense?.('codraw'); }}><i>✏️</i><b>S-Pen Co-Draw</b><small>Canlı ok &amp; daire çizim koçu</small></button>}
                      {p.onOmegaSense && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaSense?.('armeasure'); }}><i>📐</i><b>AR 3B Ölçüm</b><small>Oda ölç &amp; kat planı çıkar</small></button>}
                      {p.onOmegaMedia && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaMedia?.('translate'); }}><i>🌐</i><b>Çift Tercüman</b><small>Yüz yüze anlık çeviri</small></button>}
                      {p.onOmegaMedia && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaMedia?.('music'); }}><i>🎵</i><b>Beat Stüdyosu</b><small>Synth + .WAV indir</small></button>}
                      {p.onOmegaMedia && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaMedia?.('personas'); }}><i>🎙️</i><b>Karakter Odası</b><small>Özel sesli çoklu karakter</small></button>}
                      {p.onOmegaMedia && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaMedia?.('ytquiz'); }}><i>🎬</i><b>YouTube Quiz</b><small>Zaman damgalı özet &amp; test</small></button>}
                      {p.onOmegaLink && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaLink?.('bridge'); }}><i>💬</i><b>WA/TG/DC Köprü</b><small>Mesajla uzaktan yönet</small></button>}
                      {p.onOmegaLink && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaLink?.('notif'); }}><i>🔔</i><b>Bildirim Kalkanı</b><small>Acil süzgeç &amp; odak modu</small></button>}
                      {p.onOmegaLink && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaLink?.('clip'); }}><i>📋</i><b>Akıllı Pano</b><small>Dosya &amp; metin ışınla</small></button>}
                      {p.onOmegaLink && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaLink?.('drive'); }}><i>🚗</i><b>Sürüş HUD</b><small>Dev eller-serbest mod</small></button>}
                      {p.onOmegaCreate && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaCreate?.('game3d'); }}><i>🕹️</i><b>3B Oyun Motoru</b><small>1 cümleyle Three.js oyun</small></button>}
                      {p.onOmegaCreate && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaCreate?.('spatial'); }}><i>🪟</i><b>3B Masaüstü</b><small>Kavisli hologram pencere</small></button>}
                      {p.onOmegaCreate && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaCreate?.('circuit'); }}><i>⚡</i><b>Devre &amp; Mantık</b><small>Ohm yasası + logic gate</small></button>}
                      {p.onOmegaCreate && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaCreate?.('photo'); }}><i>📸</i><b>AI Foto Lab</b><small>LUT · ışık · poster .PNG</small></button>}
                      {p.onOmegaCreate && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onOmegaCreate?.('lifeos'); }}><i>⏱️</i><b>Life OS</b><small>Günlük özet &amp; 3 öncelik</small></button>}
                    </div>
                  </div>
                )}

                {p.onMark10 && (
                  <div className="m2-tools-sec">
                    <span>⚡ STARK MARK X · APEX EDITION</span>
                    <div className="m2-tools-grid">
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark10?.('duplex'); }}><i>🎙️</i><b>Canlı Görüşme</b><small>Söz kesmeli full-duplex ses</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark10?.('genui'); }}><i>🎨</i><b>Generative UI</b><small>Anlık canlı arayüz &amp; simülatör</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark10?.('skills'); }}><i>🧩</i><b>Beceri Mağazası</b><small>SKILL.md · GitHub içe aktar</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark10?.('webagent'); }}><i>🌐</i><b>Web Ajanı</b><small>Sayfa gezen otonom araştırmacı</small></button>
                    </div>
                  </div>
                )}

                {p.onMark9 && (
                  <div className="m2-tools-sec">
                    <span>🚀 STARK MARK IX · İNOVASYON LAB</span>
                    <div className="m2-tools-grid">
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark9?.('cad'); }}><i>🛠️</i><b>3B CAD Tasarımcı</b><small>AI parça çiz · .STL indir</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark9?.('radar'); }}><i>🐙</i><b>GitHub &amp; YT Radar</b><small>Canlı repo &amp; video özeti</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark9?.('tools'); }}><i>🧮</i><b>Bilimsel Hesap</b><small>Kur · birim · çoklu sayaç</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark9?.('memory'); }}><i>🧠</i><b>Proaktif Hafıza</b><small>Oto-öğrenme &amp; öneriler</small></button>
                    </div>
                  </div>
                )}

                {p.onCommand && (
                  <div className="m2-tools-sec">
                    <span>⚡ STARK KOMUTA MERKEZİ</span>
                    <div className="m2-tools-grid">
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onCommand?.('mission'); }}><i>🧠</i><b>Görev Komutanı</b><small>4 ajanlı istihbarat raporu</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onCommand?.('studio'); }}><i>💻</i><b>Kod Stüdyosu</b><small>Canlı oyun &amp; uygulama kodla</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onCommand?.('datalab'); }}><i>⚡</i><b>Veri &amp; Kod Lab</b><small>Kendini onaran analiz</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onCommand?.('tablet'); }}><i>📱</i><b>Otonom Tablet</b><small>Gör · karar ver · uygula</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onCommand?.('eco'); }}><i>🔗</i><b>Ekosistem</b><small>Mail · Takvim · GitHub · PC</small></button>
                    </div>
                  </div>
                )}

                {p.onMark7 && (
                  <div className="m2-tools-sec">
                    <span>🌟 STARK MARK VII SUITE</span>
                    <div className="m2-tools-grid">
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark7?.('brain'); }}><i>🧠</i><b>3B İkinci Beyin</b><small>Nöral hafıza evreni</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark7?.('video'); }}><i>🎬</i><b>Video Stüdyosu</b><small>Fragman &amp; WebM indir</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark7?.('shield'); }}><i>🛡️</i><b>Siber Kalkan</b><small>Link &amp; dekont adli analiz</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark7?.('sim'); }}><i>🧬</i><b>3B Fizik Lab</b><small>4 canlı mühendislik deneyi</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark7?.('coach'); }}><i>🎭</i><b>Canlı Koç</b><small>Dil · Mülakat · Göz teması</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onMark7?.('briefing'); }}><i>📡</i><b>Stark Brifing</b><small>Günlük özet &amp; nöbetçiler</small></button>
                    </div>
                  </div>
                )}

                {p.onWorld && (
                  <div className="m2-tools-sec">
                    <span>🌌 DÜNYA &amp; HOLO-ARENA</span>
                    <div className="m2-tools-grid">
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onWorld?.('globe'); }}><i>🌍</i><b>3B Dünya Küresi</b><small>Deprem · ISS · İstihbarat</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onWorld?.('audio'); }}><i>🎵</i><b>3B Konser &amp; DJ</b><small>Mikrofon FFT + synth pad</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onWorld?.('time'); }}><i>⏳</i><b>Zaman Makinesi</b><small>Tarih &amp; gelecek sohbeti</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onWorld?.('art'); }}><i>🎨</i><b>S-Pen AI Sanat</b><small>Eskiz → 6 sanat stili</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onWorld?.('games'); }}><i>🎮</i><b>3B Holo-Oyunlar</b><small>Satranç &amp; Dünya Fethi</small></button>
                    </div>
                  </div>
                )}

                {p.onLife && (
                  <div className="m2-tools-sec">
                    <span>⚡ YAŞAM &amp; ÜRETKENLİK</span>
                    <div className="m2-tools-grid">
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onLife?.('meeting'); }}><i>🎙️</i><b>Ders &amp; Toplantı</b><small>Canlı not &amp; sınav sorusu</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onLife?.('contract'); }}><i>📄</i><b>Sözleşme Avukatı</b><small>0-100 risk &amp; madde analizi</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onLife?.('finance'); }}><i>💰</i><b>Finans &amp; Portföy</b><small>Canlı kur &amp; hedef simülasyonu</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onLife?.('travel'); }}><i>✈️</i><b>Seyahat Mimarı</b><small>Haritalı rota &amp; cep rehberi</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onLife?.('health'); }}><i>🏋️</i><b>Spor &amp; Beslenme</b><small>Kamera sayacı &amp; kalori</small></button>
                    </div>
                  </div>
                )}

                {p.onTech && (
                  <div className="m2-tools-sec">
                    <span>🤖 İLERİ TEKNOLOJİ &amp; OPS</span>
                    <div className="m2-tools-grid">
                      {p.onDeviceHub && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onDeviceHub?.(); }}><i>📲</i><b>Cihaz Ağı</b><small>Telefon · PC · Akıllı Ev kontrolü</small></button>}
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onTech?.('council'); }}><i>🧬</i><b>Çoklu AI Konseyi</b><small>3 uzman → ortak karar</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onTech?.('vault'); }}><i>🔐</i><b>Şifreli Kasa</b><small>AES-256 cihaz içi kasa</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onTech?.('net'); }}><i>📡</i><b>Ağ &amp; Sensör Lab</b><small>Hız · Ping · Uptime · Sensör</small></button>
                      <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onTech?.('flows'); }}><i>🧩</i><b>Görsel Akışlar</b><small>Blok tabanlı otomasyon</small></button>
                    </div>
                  </div>
                )}

                <div className="m2-tools-sec">
                  <span>STARK &amp; AR</span>
                  <div className="m2-tools-grid">
                    {p.onFxPlay && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onFxPlay?.(); }}><i>🎮</i><b>Efekt Oyun Alanı</b><small>7 canlı görsel efekt</small></button>}
                    {p.onStark && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onStark?.(); }}><i>🦾</i><b>Stark 3B</b><small>Parçalanabilir modeller</small></button>}
                    {p.onVisor && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onVisor?.(); }}><i>🎯</i><b>Mark VII Vizör</b><small>Canlı nesne kilitleme</small></button>}
                    {p.onRadar && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onRadar?.(); }}><i>🛰️</i><b>Gökyüzü Radarı</b><small>Uçaklar · ISS · Starlink</small></button>}
                    {p.onSketch && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onSketch?.(); }}><i>✍️</i><b>Çiz → 3B / App</b><small>S Pen &amp; havada çizim</small></button>}
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onSky(); }}><i>🌌</i><b>Gece Gökyüzü</b><small>Yıldız &amp; harita</small></button>
                  </div>
                </div>

                <div className="m2-tools-sec">
                  <span>YAPAY ZEKÂ &amp; STÜDYO</span>
                  <div className="m2-tools-grid">
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onToplanti(); }}><i>👥</i><b>Toplantı</b><small>Jarvis · Friday · Ultron</small></button>
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onUltron(); }}><i>🔴</i><b>Ultron</b><small>Savaş &amp; Göz modu</small></button>
                    {p.onTahta && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onTahta?.(); }}><i>📝</i><b>S-Pen Tahta</b><small>Soru çözümü</small></button>}
                    {p.onSunum && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onSunum?.(); }}><i>📊</i><b>Sunum</b><small>Otomatik slayt</small></button>}
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onLibrary(); }}><i>📚</i><b>Kitaplık</b><small>Raflar &amp; özetler</small></button>
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onSubmit('Devam et'); }}><i>⏭️</i><b>Devam Et</b><small>Brifingi sürdür</small></button>
                  </div>
                </div>

                <div className="m2-tools-sec">
                  <span>SİSTEM &amp; GÜNLÜK</span>
                  <div className="m2-tools-grid">
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onPc('sistem'); }}><i>💻</i><b>Bilgisayar</b><small>Görevler &amp; dosyalar</small></button>
                    {p.onHatirlatici && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onHatirlatici?.('hatirlatici'); }}><i>⏰</i><b>Alarm &amp; Finans</b><small>Hatırlatıcılar</small></button>}
                    <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onBekci(); }}><i>🛡️</i><b>Bekçi</b><small>Güvenlik denetimi</small></button>
                    {p.onStand && <button className="m2-tool-tile" onClick={() => { setToolsOpen(false); p.onStand?.(); }}><i>🌙</i><b>Stand Modu</b><small>Masaüstü ekranı</small></button>}
                  </div>
                </div>
              </motion.section>
            </>
          )}
        </AnimatePresence>

        <form className="m2-cmd" onSubmit={e => { e.preventDefault(); p.onSubmit(p.input); }}>
          <span className="m2-cmd-l">KOMUT</span>
          <input value={p.input} onChange={e => p.setInput(e.target.value)} placeholder="Jarvis'e yazın…" enterKeyHint="send" />
        </form>
        <div className="m2-btns">
          <RoundButton label="Geçmiş" onClick={() => p.onDrawer('gecmis')}><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10" /></svg></RoundButton>
          <RoundButton label="Fotoğraf" onClick={p.onCamera}><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></RoundButton>
          <RoundButton label="Kamera" onClick={p.onLiveCamera}><svg viewBox="0 0 24 24"><rect x="3" y="7" width="13" height="10" rx="2" /><path d="M16 11l5-3v8l-5-3z" /><circle cx="7" cy="10" r="1" /></svg></RoundButton>
          <RoundButton label="Brifing" onClick={() => p.onSubmit('Jarvis, aydınlat beni')}><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></svg></RoundButton>
          <RoundButton label={p.core === 'listening' ? 'Dinliyor' : 'Konuş'} onClick={p.onMic} big active={p.core === 'listening'}><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></RoundButton>
          <RoundButton label="Durdur" onClick={p.onStop} disabled={p.core !== 'speaking'}><svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" /></svg></RoundButton>
          <RoundButton label="El" onClick={p.onHands}><svg viewBox="0 0 24 24"><path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13M8 11.5a1.5 1.5 0 0 0-3 0V14a7 7 0 0 0 7 7h1a6 6 0 0 0 6-6V9.5a1.5 1.5 0 0 0-3 0" /></svg></RoundButton>
          <RoundButton label="Modüller" onClick={() => setToolsOpen(v => !v)} active={toolsOpen}><svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg></RoundButton>
          <RoundButton label="Ayarlar" onClick={() => p.onDrawer('ayarlar')}><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></svg></RoundButton>
        </div>
      </footer>
    </div>
  );
}
