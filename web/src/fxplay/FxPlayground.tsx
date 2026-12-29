// 🎮 Stark Efekt Oyun Alanı · 7 Etkileşimli Gerçek Zamanlı Görsel Efekt
// 1) GPU Akışkan Plazma · 2) Dr. Strange Ayna Boyutu · 3) Yüz Takipli 3B Iron Man Kaskı
// 4) 45K Yıldızlı Galaksi Kum Havuzu · 5) Gojo Domain Expansion & Super Saiyan Aura
// 6) Dijital Toz Çözülme · 7) 3B Sıvı Metal / Ferrofluid Küre (Ses & Dokunuş Tepkili)
import { useEffect, useRef, useState } from 'react';
import { createArmorEngine, type ArmorController } from './armorFx';
import { createDomainEngine, type AnimeMode, type DomainController } from './domainFx';
import { createDustEngine, type DustController, type DustStyle } from './dustFx';
import { createFerroEngine, type FerroController, type FerroTheme } from './ferroFx';
import { createFluidEngine, type FluidController, type FluidPalette } from './fluidFx';
import { createGalaxyEngine, type GalaxyController } from './galaxyFx';
import { createMirrorEngine, type MirrorController } from './mirrorFx';
import './fxplay.css';

export type FxModeId = 'fluid' | 'mirror' | 'armor' | 'galaxy' | 'domain' | 'dust' | 'ferro';

const FX_MODES: { id: FxModeId; ikon: string; ad: string; ipucu: string }[] = [
  { id: 'fluid', ikon: '🌊', ad: 'Sıvı Plazma', ipucu: 'Ekranda parmaklarını veya S Pen’i sürükle — ses açıksa baslarla patlar!' },
  { id: 'mirror', ikon: '🪞', ad: 'Ayna Boyutu', ipucu: 'Sürükleyerek odanı ve gerçekliği kristal prizmalara katla!' },
  { id: 'armor', ikon: '🦾', ad: 'Iron Man Zırh', ipucu: 'Ön kameraya bak: 3B Mark VI kask yüzüne kilitlenir, kafanla döner!' },
  { id: 'galaxy', ikon: '🌌', ad: '45K Galaksi', ipucu: 'İki parmakla çift kara delik oluştur, Big Bang patlat veya galaksi çarpıştır!' },
  { id: 'domain', ikon: '⚡', ad: 'Domain / Aura', ipucu: 'Ekrana dokun: Gojo Sonsuz Boşluk şoku veya Super Saiyan altın aurası!' },
  { id: 'dust', ikon: '✨', ad: 'Dijital Toz', ipucu: 'Elini salla ya da parmağını kaydır: görüntün 14.400 parçacığa dağılıp geri toplanır!' },
  { id: 'ferro', ikon: '🧲', ad: 'Sıvı Metal', ipucu: 'Parmağını yaklaştır veya mikrofonu aç: manyetik cıva dikenleri sesinle dans eder!' },
];

export default function FxPlayground({ initialMode = 'fluid', onClose }: { initialMode?: FxModeId; onClose: () => void }) {
  const [mode, setMode] = useState<FxModeId>(initialMode);
  const [status, setStatus] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);

  // Efekt özel ayar durumları
  const [fluidPal, setFluidPal] = useState<FluidPalette>('altin');
  const [mirrorFold, setMirrorFold] = useState(0.65);
  const [blackHole, setBlackHole] = useState(false);
  const [animeMode, setAnimeMode] = useState<AnimeMode>('domain');
  const [dustStyle, setDustStyle] = useState<DustStyle>('altin');
  const [ferroTheme, setFerroTheme] = useState<FerroTheme>('obsidyen');

  const stageRef = useRef<HTMLDivElement>(null);
  const fluidRef = useRef<FluidController | null>(null);
  const mirrorRef = useRef<MirrorController | null>(null);
  const armorRef = useRef<ArmorController | null>(null);
  const galaxyRef = useRef<GalaxyController | null>(null);
  const domainRef = useRef<DomainController | null>(null);
  const dustRef = useRef<DustController | null>(null);
  const ferroRef = useRef<FerroController | null>(null);

  // Seçili efekti temizçe başlat ve değişince tamamen temizle
  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;
    host.innerHTML = '';
    setStatus(null);

    fluidRef.current = null;
    mirrorRef.current = null;
    armorRef.current = null;
    galaxyRef.current = null;
    domainRef.current = null;
    dustRef.current = null;
    ferroRef.current = null;

    let dispose = () => {};
    if (mode === 'fluid') {
      const c = createFluidEngine(host);
      c.setPalette(fluidPal);
      fluidRef.current = c;
      dispose = c.dispose;
    } else if (mode === 'mirror') {
      const c = createMirrorEngine(host);
      c.setFold(mirrorFold);
      mirrorRef.current = c;
      dispose = c.dispose;
    } else if (mode === 'armor') {
      const c = createArmorEngine(host, s => setStatus(s));
      armorRef.current = c;
      dispose = c.dispose;
    } else if (mode === 'galaxy') {
      const c = createGalaxyEngine(host);
      c.setBlackHole(blackHole);
      galaxyRef.current = c;
      dispose = c.dispose;
    } else if (mode === 'domain') {
      const c = createDomainEngine(host);
      c.setMode(animeMode);
      domainRef.current = c;
      dispose = c.dispose;
    } else if (mode === 'dust') {
      const c = createDustEngine(host);
      c.setStyle(dustStyle);
      dustRef.current = c;
      dispose = c.dispose;
    } else if (mode === 'ferro') {
      const c = createFerroEngine(host);
      c.setTheme(ferroTheme);
      ferroRef.current = c;
      dispose = c.dispose;
    }

    return () => {
      dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Canlı mikrofon FFT (Sıvı Plazma & Sıvı Metal Ferrofluid için müzik/ses tepkisi!)
  useEffect(() => {
    if (!micOn) {
      fluidRef.current?.setAudioBoost(0);
      ferroRef.current?.setAudio(0, 0);
      return;
    }
    let dead = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (dead) return;
          raf = requestAnimationFrame(tick);
          analyser.getByteFrequencyData(bins);
          let bass = 0;
          for (let i = 0; i < 10; i++) bass += bins[i];
          bass = bass / (10 * 255);
          let mid = 0;
          for (let i = 10; i < 42; i++) mid += bins[i];
          mid = mid / (32 * 255);
          fluidRef.current?.setAudioBoost(bass);
          ferroRef.current?.setAudio(bass * 1.45, mid * 1.2);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        setMicOn(false);
        setStatus('Mikrofon izni alınamadı.');
      }
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t => t.stop());
      ctx?.close().catch(() => {});
    };
  }, [micOn, mode]);

  const activeDef = FX_MODES.find(m => m.id === mode) ?? FX_MODES[0];

  return (
    <div className="fxp-root" role="dialog" aria-label="Stark Efekt Oyun Alanı">
      <div ref={stageRef} className="fxp-stage" />

      <header className="fxp-top">
        <div className="fxp-brand">
          <span>STARK EFEKT OYUN ALANI</span>
          <h2>{activeDef.ikon} {activeDef.ad}</h2>
        </div>

        <div className="fxp-ctrl">
          {mode === 'fluid' && (
            <>
              {(['altin', 'neon', 'kozmik', 'zumrut'] as FluidPalette[]).map(p => (
                <button
                  key={p}
                  className={`fxp-btn${fluidPal === p ? ' on' : ''}`}
                  onClick={() => { setFluidPal(p); fluidRef.current?.setPalette(p); }}
                >
                  {p.toUpperCase()}
                </button>
              ))}
              <button className="fxp-btn gold" onClick={() => fluidRef.current?.supernova(0.5, 0.5)}>💥 SÜPERNOVA</button>
              <button className={`fxp-btn${micOn ? ' on' : ''}`} onClick={() => setMicOn(v => !v)}>🎙️ SES</button>
              <button className="fxp-btn" onClick={() => fluidRef.current?.clear()}>🗑</button>
            </>
          )}

          {mode === 'mirror' && (
            <>
              <label className="fxp-slider">
                Kırılma
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.01}
                  value={mirrorFold}
                  onChange={e => { const v = Number(e.target.value); setMirrorFold(v); mirrorRef.current?.setFold(v); }}
                />
              </label>
              <button className="fxp-btn gold" onClick={() => mirrorRef.current?.shatterPulse()}>💥 CAM KIR</button>
              <button className="fxp-btn" onClick={() => mirrorRef.current?.flipCamera()}>🔄 KAMERA</button>
            </>
          )}

          {mode === 'armor' && (
            <>
              <button className="fxp-btn gold" onClick={() => armorRef.current?.suitUp()}>⚡ ZIRHI GİY</button>
              <button className="fxp-btn" onClick={() => armorRef.current?.toggleMask()}>🎭 VİZÖR AÇ/KAPA</button>
            </>
          )}

          {mode === 'galaxy' && (
            <>
              <button
                className={`fxp-btn${blackHole ? ' on' : ''}`}
                onClick={() => { const n = !blackHole; setBlackHole(n); galaxyRef.current?.setBlackHole(n); }}
              >
                🕳️ KARA DELİK
              </button>
              <button className="fxp-btn gold" onClick={() => galaxyRef.current?.bigBang()}>💥 BIG BANG</button>
              <button className="fxp-btn" onClick={() => galaxyRef.current?.collideGalaxies()}>🌌 ÇARPIŞTIR</button>
            </>
          )}

          {mode === 'domain' && (
            <>
              <button
                className={`fxp-btn${animeMode === 'domain' ? ' on' : ''}`}
                onClick={() => { setAnimeMode('domain'); domainRef.current?.setMode('domain'); }}
              >
                🔮 SONSUZ BOŞLUK
              </button>
              <button
                className={`fxp-btn${animeMode === 'saiyan' ? ' on' : ''}`}
                onClick={() => { setAnimeMode('saiyan'); domainRef.current?.setMode('saiyan'); }}
              >
                🔥 SUPER SAIYAN
              </button>
              <button className="fxp-btn gold" onClick={() => domainRef.current?.triggerBurst()}>⚡ PATLAT</button>
            </>
          )}

          {mode === 'dust' && (
            <>
              {(['altin', 'matrix', 'gercek'] as DustStyle[]).map(s => (
                <button
                  key={s}
                  className={`fxp-btn${dustStyle === s ? ' on' : ''}`}
                  onClick={() => { setDustStyle(s); dustRef.current?.setStyle(s); }}
                >
                  {s.toUpperCase()}
                </button>
              ))}
              <button className="fxp-btn gold" onClick={() => dustRef.current?.scatterAll()}>💨 TOZA DAĞIT</button>
            </>
          )}

          {mode === 'ferro' && (
            <>
              {(['obsidyen', 'civa', 'plazma'] as FerroTheme[]).map(t => (
                <button
                  key={t}
                  className={`fxp-btn${ferroTheme === t ? ' on' : ''}`}
                  onClick={() => { setFerroTheme(t); ferroRef.current?.setTheme(t); }}
                >
                  {t.toUpperCase()}
                </button>
              ))}
              <button className={`fxp-btn${micOn ? ' on' : ''}`} onClick={() => setMicOn(v => !v)}>🎙️ SES/MÜZİK</button>
              <button className="fxp-btn gold" onClick={() => ferroRef.current?.pulse()}>⚡ NABIZ</button>
            </>
          )}

          <button className="fxp-btn close" onClick={onClose}>✕ KAPAT</button>
        </div>
      </header>

      <div className="fxp-hint">{status || activeDef.ipucu}</div>

      <footer className="fxp-dock">
        {FX_MODES.map(m => (
          <button
            key={m.id}
            className={`fxp-tab${m.id === mode ? ' on' : ''}`}
            onClick={() => setMode(m.id)}
          >
            <span>{m.ikon}</span>
            <b>{m.ad}</b>
          </button>
        ))}
      </footer>
    </div>
  );
}
