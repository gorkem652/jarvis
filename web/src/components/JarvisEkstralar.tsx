// Jarvis Tablet & Günlük Ekstra Modülleri:
// 1) S-Pen Beyaz Tahta & Anında Kamera Çözücü (BeyazTahta)
// 2) Sesli Hatırlatıcılar & Canlı Finans/Altın/Kripto Alarmları (HatirlaticiFinansModal + FinansSeridi)
// 3) Başucu / Masaüstü Iron Man Stand Modu (StandModu)
// 4) Eller Serbest "Hey Jarvis" Sürekli Dinleme (useHeyJarvis)
// 5) Doğal Türkçe sesli komut çözücü (ekstraKomutCoz)
import { useEffect, useRef, useState } from 'react';
import { authHeaders, headers, stt } from '../lib/api';
import type { CoreState, Dashboard } from '../lib/types';
import './jarvis-ekstralar.css';

export interface Hatirlatici {
  id: string;
  metin: string;
  zaman: number;
  tetiklendi: boolean;
}
export type FinansSembol = 'USD' | 'EUR' | 'ALTIN' | 'BTC';
export interface FinansKalem {
  sembol: FinansSembol;
  ad: string;
  fiyat: number;
  birim: '₺' | '$';
  degisim: number | null;
}
export interface FinansAlarm {
  id: string;
  sembol: FinansSembol;
  yon: 'ust' | 'alt';
  hedef: number;
  tetiklendi: boolean;
}

const hAuth = (): HeadersInit => authHeaders();
export const hatirlaticiGetir = () => fetch('/api/hatirlaticilar', { headers: hAuth() }).then(r => r.json() as Promise<{ hatirlaticilar: Hatirlatici[] }>);
export const hatirlaticiEkle = (body: { metin: string; dakika?: number; saniye?: number; saat?: string }) =>
  fetch('/api/hatirlaticilar', { method: 'POST', headers: headers(), body: JSON.stringify(body) }).then(r => r.json() as Promise<{ ok: boolean; hatirlatici?: Hatirlatici; hatirlaticilar?: Hatirlatici[] }>);
export const hatirlaticiSil = (id: string) =>
  fetch(`/api/hatirlaticilar/${encodeURIComponent(id)}`, { method: 'DELETE', headers: hAuth() }).then(r => r.json() as Promise<{ ok: boolean; hatirlaticilar?: Hatirlatici[] }>);

export const finansGetir = () => fetch('/api/finans', { headers: hAuth() }).then(r => r.json() as Promise<{ kalemler: FinansKalem[]; alarmlar: FinansAlarm[]; guncelleme?: string }>);
export const finansAlarmEkle = (body: { sembol: FinansSembol; yon: 'ust' | 'alt'; hedef: number }) =>
  fetch('/api/finans/alarm', { method: 'POST', headers: headers(), body: JSON.stringify(body) }).then(r => r.json() as Promise<{ ok: boolean; alarmlar?: FinansAlarm[] }>);
export const finansAlarmSil = (id: string) =>
  fetch(`/api/finans/alarm/${encodeURIComponent(id)}`, { method: 'DELETE', headers: hAuth() }).then(r => r.json() as Promise<{ ok: boolean; alarmlar?: FinansAlarm[] }>);

export type EkstraKomut =
  | { tip: 'tahta' }
  | { tip: 'hermes' }
  | { tip: 'stand'; acik: boolean }
  | { tip: 'sunum'; konu?: string; tarz?: 'stark' | 'kurumsal' | 'minimal' | 'cyberpunk' | 'akademik' | 'sinematik'; slaytSayisi?: number; otomatikBaslat?: boolean }
  | { tip: 'hatirlatici_panel'; sekme: 'hatirlatici' | 'finans' }
  | { tip: 'hatirlatici_ekle'; metin: string; dakika?: number; saniye?: number; saat?: string }
  | { tip: 'finans_alarm'; sembol: FinansSembol; yon: 'ust' | 'alt'; hedef: number };

/** Doğal Türkçe sesli komutlar: "15 dakika sonra hatırlat", "dolar 45'i geçerse haber ver", "sunum yap", "beyaz tahtayı aç", "stand modu", "hermes'i aç" */
export function ekstraKomutCoz(metin: string): EkstraKomut | null {
  const t = metin.trim().toLocaleLowerCase('tr');
  if (/(hermes(?:'?i|i)?\s*(a[çc]|g[öo]ster)|otomasyon\s*paneli|becerilerimi\s*g[öo]ster|telegram\s*ba[ğg]la)/.test(t)) return { tip: 'hermes' };
  if (/(sunum\s*(yap|haz[ıi]rla|olu[şs]tur|a[çc])|slayt\s*(yap|haz[ıi]rla|olu[şs]tur))/.test(t)) {
    const tarz =
      /cyberpunk|neon|siber/.test(t) ? 'cyberpunk'
        : /kurumsal|[şs]irket|i[şs]\s*plan|profesyonel/.test(t) ? 'kurumsal'
          : /minimal|sade|apple/.test(t) ? 'minimal'
            : /akademik|bilimsel|tez|ders/.test(t) ? 'akademik'
              : /sinematik|hikaye|dramatik/.test(t) ? 'sinematik'
                : 'stark';
    const sayiM = t.match(/\b(\d{1,2})\s*(slayt|sayfa)/);
    const slaytSayisi = sayiM ? Math.max(4, Math.min(12, Number(sayiM[1]))) : 7;
    const konu = metin
      .replace(/\b(jarvis|bana|l[üu]tfen|hakk[ıi]nda|üzerine|[üu]zerine|ile\s*ilgili|tarz[ıi]nda|stilinde|bir|sunum\s*(yap|haz[ıi]rla|olu[şs]tur|a[çc])|slayt\s*(yap|haz[ıi]rla|olu[şs]tur))\b/gi, ' ')
      .replace(/\b\d{1,2}\s*(slayt(l[ıi]k)?|sayfa(l[ıi]k)?)\b/gi, ' ')
      .replace(/\b(stark|hud|iron\s*man|cyberpunk|neon|kurumsal|minimal(ist)?|akademik|bilimsel|sinematik)\b/gi, ' ')
      .replace(/[.,!?]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { tip: 'sunum', konu: konu || undefined, tarz, slaytSayisi, otomatikBaslat: konu.length >= 2 };
  }
  if (/(beyaz\s*tahta|[çc]izim\s*tahta|s-?pen\s*tahta|tahtay[ıi]\s*a[çc])/.test(t)) return { tip: 'tahta' };
  if (/(stand\s*modu|ba[şs]ucu\s*modu|masa[üu]st[üu]\s*saat)/.test(t)) return { tip: 'stand', acik: !/kapat|[çc][ıi]k/.test(t) };
  if (/hat[ıi]rlat[ıi]c[ıi]lar[ıi]?\s*(a[çc]|g[öo]ster)|alarmlar[ıi]m/.test(t)) return { tip: 'hatirlatici_panel', sekme: 'hatirlatici' };
  if (/(finans\s*alarm|piyasa\s*alarm|d[öo]viz\s*alarm)[a-zıiuüöçşğ]*\s*(a[çc]|g[öo]ster)/.test(t)) return { tip: 'hatirlatici_panel', sekme: 'finans' };

  // "15 dakika sonra suyu kapat hatırlat" veya "saat 19:30'da toplantım var hatırlat"
  if (/hat[ıi]rlat|alarm\s*kur/.test(t)) {
    const dk = t.match(/(\d+)\s*(dakika|dk)\s*sonra/);
    const sn = t.match(/(\d+)\s*(saniye|sn)\s*sonra/);
    const sa = t.match(/(\d+)\s*saat\s*sonra/);
    const saat = t.match(/\b(\d{1,2})[:.](\d{2})\b/);
    const temiz = metin
      .replace(/\b\d+\s*(dakika|dk|saniye|sn|saat)\s*sonra\b/gi, '')
      .replace(/\bsaat\s*\d{1,2}[:.]\d{2}(?:'?[dtn][ae])?\b/gi, '')
      .replace(/\b(bana|lütfen|jarvis|hat[ıi]rlat(?:[ıi]r\s*m[ıi]s[ıi]n)?|alarm\s*kur)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || 'Hatırlatma';
    if (sn) return { tip: 'hatirlatici_ekle', metin: temiz, saniye: Number(sn[1]) };
    if (dk) return { tip: 'hatirlatici_ekle', metin: temiz, dakika: Number(dk[1]) };
    if (sa) return { tip: 'hatirlatici_ekle', metin: temiz, dakika: Number(sa[1]) * 60 };
    if (saat) return { tip: 'hatirlatici_ekle', metin: temiz, saat: `${saat[1].padStart(2, '0')}:${saat[2]}` };
  }

  // "dolar 45'i geçerse haber ver", "altın 5000 üstüne çıkınca alarm kur", "bitcoin 60000 altına inerse haber ver"
  if (/(haber\s*ver|alarm\s*kur|uyar)/.test(t)) {
    const symMatch = t.match(/\b(dolar|usd|euro|eur|alt[ıi]n|bitcoin|btc)\b/);
    const numMatch = t.match(/\b(\d+(?:[.,]\d+)?)\b/);
    if (symMatch && numMatch) {
      const ham = symMatch[1];
      const sembol: FinansSembol = /dolar|usd/.test(ham) ? 'USD' : /euro|eur/.test(ham) ? 'EUR' : /alt/.test(ham) ? 'ALTIN' : 'BTC';
      const hedef = Number(numMatch[1].replace(',', '.'));
      const yon: 'ust' | 'alt' = /(alt[ıi]na|d[üu][şs]er|iner|a[şs]a[ğg][ıi])/.test(t) ? 'alt' : 'ust';
      if (Number.isFinite(hedef) && hedef > 0) return { tip: 'finans_alarm', sembol, yon, hedef };
    }
  }
  return null;
}

// ---------------------------------------------------------------- 1. Eller Serbest "Hey Jarvis" Hook
const HEY_REGEX = /(?:hey\s+|ey\s+|ok\s+|alo\s+)?(?:jarvis|carvis|cervis|jarviz|jervis|jarvıs|çarvis|şarvis|garvis|javis)\b[\s,.:!?-]*(.*)$/i;

function heyMimeSec(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return undefined;
}

export function useHeyJarvis(
  aktif: boolean,
  duraklat: boolean,
  onKomut: (komut: string) => void,
  onUyan: () => void,
  onHata?: (mesaj: string) => void,
) {
  const komutRef = useRef(onKomut); komutRef.current = onKomut;
  const uyanRef = useRef(onUyan); uyanRef.current = onUyan;
  const hataRef = useRef(onHata); hataRef.current = onHata;
  const duraklatRef = useRef(duraklat); duraklatRef.current = duraklat;
  const sonTetik = useRef(0);

  useEffect(() => {
    if (!aktif || duraklat) return;
    let kapali = false;
    let rec: any = null;
    let yenidenTimer: number | null = null;
    let vadTemizle: (() => void) | null = null;

    const metniIsle = (metin: string): boolean => {
      const simdi = Date.now();
      if (simdi - sonTetik.current < 2200) return false;
      const m = metin.trim().match(HEY_REGEX);
      if (!m) return false;
      const kalan = (m[1] || '').trim();
      sonTetik.current = simdi;
      if (kalan.length >= 2) {
        komutRef.current(kalan);
      } else {
        uyanRef.current();
      }
      return true;
    };

    // Android WebView / Safari / Firefox için sessiz (bip sesi olmayan) Web Audio VAD + sunucu /api/stt dinleyici
    const vadBaslat = async () => {
      if (kapali) return;
      if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        hataRef.current?.('Bu cihazda sürekli mikrofon dinlemesi desteklenmiyor.');
        return;
      }
      let stream: MediaStream | null = null;
      let ctx: AudioContext | null = null;
      let mr: MediaRecorder | null = null;
      let aralik: number | null = null;
      let isleniyor = false;

      const temizle = () => {
        if (aralik !== null) { clearInterval(aralik); aralik = null; }
        try { if (mr && mr.state !== 'inactive') mr.stop(); } catch { /* */ }
        mr = null;
        stream?.getTracks().forEach(t => t.stop());
        stream = null;
        void ctx?.close().catch(() => {});
        ctx = null;
      };
      vadTemizle = temizle;

      try {
        const androidUyg = typeof (window as unknown as { JarvisAndroid?: unknown }).JarvisAndroid !== 'undefined';
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: !androidUyg, noiseSuppression: true, autoGainControl: true },
        });
      } catch (e: any) {
        if (kapali) return;
        const izin = e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError';
        hataRef.current?.(izin ? 'Mikrofon izni verilmediği için Hey Jarvis başlatılamadı.' : 'Hey Jarvis mikrofonu açılamadı.');
        return;
      }
      if (kapali) { temizle(); return; }

      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      if (ctx.state !== 'running') await ctx.resume().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const mime = heyMimeSec();

      let konusuyor = false;
      let konusmaBas = 0;
      let sonSes = 0;
      let parcalar: Blob[] = [];

      const kayitBaslat = () => {
        if (!stream || mr || kapali || duraklatRef.current) return;
        parcalar = [];
        try {
          const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
          r.ondataavailable = ev => { if (ev.data && ev.data.size) parcalar.push(ev.data); };
          r.onstop = () => {
            const p = parcalar;
            parcalar = [];
            mr = null;
            if (kapali || duraklatRef.current || isleniyor || !p.length) return;
            const blob = new Blob(p, { type: r.mimeType || mime || 'audio/webm' });
            if (blob.size < 900) return;
            isleniyor = true;
            stt(blob)
              .then(txt => { if (!kapali && !duraklatRef.current && txt) metniIsle(txt); })
              .catch(() => {})
              .finally(() => { isleniyor = false; });
          };
          r.start(250);
          mr = r;
        } catch {
          mr = null;
        }
      };

      const kayitDurdur = (iptal = false) => {
        if (!mr) return;
        if (iptal) parcalar = [];
        try { if (mr.state !== 'inactive') mr.stop(); } catch { mr = null; }
      };

      aralik = window.setInterval(() => {
        if (kapali) return;
        if (duraklatRef.current) {
          if (konusuyor) { konusuyor = false; kayitDurdur(true); }
          return;
        }
        if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        const rms = Math.sqrt(sum / buf.length);
        const now = performance.now();

        if (rms > 0.014) {
          sonSes = now;
          if (!konusuyor && !isleniyor) {
            konusuyor = true;
            konusmaBas = now;
            kayitBaslat();
          }
        } else if (konusuyor) {
          const sessizlik = now - sonSes;
          const toplam = now - konusmaBas;
          if (sessizlik > 850 || toplam > 5500) {
            konusuyor = false;
            kayitDurdur(toplam < 320);
          }
        }
      }, 90);
    };

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      void vadBaslat();
      return () => {
        kapali = true;
        vadTemizle?.();
      };
    }

    const srBaslat = () => {
      if (kapali || duraklatRef.current) return;
      try {
        rec = new SR();
        rec.lang = 'tr-TR';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev: any) => {
          if (duraklatRef.current) return;
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const res = ev.results[i];
            const metin = String(res[0]?.transcript || '').trim();
            if (res.isFinal && metniIsle(metin)) {
              try { rec.stop(); } catch { /* */ }
              return;
            }
          }
        };
        rec.onend = () => {
          if (!kapali && !duraklatRef.current) yenidenTimer = window.setTimeout(srBaslat, 600);
        };
        rec.onerror = (e: any) => {
          const err = e?.error;
          if (err === 'not-allowed') {
            kapali = true;
            hataRef.current?.('Mikrofon izni verilmediği için Hey Jarvis kapatıldı.');
            return;
          }
          if (err === 'network' || err === 'service-not-allowed' || err === 'language-not-supported') {
            try { rec.stop(); } catch { /* */ }
            rec = null;
            void vadBaslat();
          }
        };
        rec.start();
      } catch {
        if (!kapali && !duraklatRef.current) yenidenTimer = window.setTimeout(srBaslat, 1500);
      }
    };
    if (!duraklat) srBaslat();
    return () => {
      kapali = true;
      if (yenidenTimer) clearTimeout(yenidenTimer);
      try { rec?.stop(); } catch { /* */ }
      vadTemizle?.();
    };
  }, [aktif, duraklat]);
}

// ---------------------------------------------------------------- 2. S-Pen Beyaz Tahta & Anında Kamera Çözücü
const RENKLER = ['#eef7ff', '#38e8ff', '#ffd166', '#ff5a5f', '#4ade80'];

export function BeyazTahta({
  onGonder, onKapat,
}: {
  onGonder(soru: string, imageDataUrl: string): void;
  onKapat(): void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ciziyor = useRef(false);
  const gecmis = useRef<ImageData[]>([]);
  const [renk, setRenk] = useState(RENKLER[0]);
  const [kalinlik, setKalinlik] = useState(3.5);
  const [silgi, setSilgi] = useState(false);
  const [soru, setSoru] = useState('Bu çizimi/soruyu analiz et ve adım adım çöz.');

  const arkaPlanCiz = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#07111a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    c.width = Math.max(960, Math.round(rect.width * Math.min(2, window.devicePixelRatio || 1)));
    c.height = Math.max(540, Math.round(rect.height * Math.min(2, window.devicePixelRatio || 1)));
    const ctx = c.getContext('2d');
    if (ctx) arkaPlanCiz(ctx, c.width, c.height);
  }, []);

  const koordinat = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };

  const basla = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    c.setPointerCapture(e.pointerId);
    gecmis.current.push(ctx.getImageData(0, 0, c.width, c.height));
    if (gecmis.current.length > 20) gecmis.current.shift();
    ciziyor.current = true;
    const { x, y } = koordinat(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const ciz = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ciziyor.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = koordinat(e);
    const basinc = e.pointerType === 'pen' && e.pressure > 0 ? 0.5 + e.pressure * 1.4 : 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = silgi ? '#07111a' : renk;
    ctx.lineWidth = (silgi ? kalinlik * 5 : kalinlik) * basinc * (window.devicePixelRatio || 1);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const bitir = () => { ciziyor.current = false; };

  const geriAl = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    const prev = gecmis.current.pop();
    if (ctx && prev) ctx.putImageData(prev, 0, 0);
  };

  const temizle = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    gecmis.current.push(ctx.getImageData(0, 0, c.width, c.height));
    arkaPlanCiz(ctx, c.width, c.height);
  };

  const fotoYukle = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = canvasRef.current;
        const ctx = c?.getContext('2d');
        if (!c || !ctx) return;
        gecmis.current.push(ctx.getImageData(0, 0, c.width, c.height));
        arkaPlanCiz(ctx, c.width, c.height);
        const oran = Math.min(c.width / img.width, c.height / img.height);
        const w = img.width * oran;
        const h = img.height * oran;
        ctx.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const gonder = () => {
    const c = canvasRef.current;
    if (!c) return;
    const url = c.toDataURL('image/jpeg', 0.88);
    onGonder(soru.trim() || 'Bu görseli analiz et.', url);
    onKapat();
  };

  return (
    <div className="jx-overlay" role="dialog" aria-label="S-Pen Beyaz Tahta">
      <div className="jx-modal jx-tahta">
        <header className="jx-head">
          <div>
            <b>JARVİS · S-PEN BEYAZ TAHTA</b>
            <span>Kalemle çiz, soru yaz ya da kameradan çek — Jarvis anında analiz edip çözsün.</span>
          </div>
          <button className="jx-close" onClick={onKapat}>KAPAT ✕</button>
        </header>

        <div className="jx-tahta-arac">
          <div className="jx-renkler">
            {RENKLER.map(r => (
              <button key={r} className={`jx-renk${!silgi && renk === r ? ' on' : ''}`} style={{ background: r }} onClick={() => { setSilgi(false); setRenk(r); }} aria-label={`Renk ${r}`} />
            ))}
          </div>
          <input type="range" min={1.5} max={10} step={0.5} value={kalinlik} onChange={e => setKalinlik(Number(e.target.value))} title="Kalem kalınlığı" />
          <button className={silgi ? 'on' : ''} onClick={() => setSilgi(s => !s)}>🧽 SİLGİ</button>
          <button onClick={geriAl}>↩ GERİ AL</button>
          <button onClick={temizle}>🗑 TEMİZLE</button>
          <button onClick={() => fileRef.current?.click()}>📷 KAMERA / FOTO</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={e => { const f = e.target.files?.[0]; if (f) fotoYukle(f); e.target.value = ''; }} />
        </div>

        <div className="jx-tahta-tuval">
          <canvas ref={canvasRef} onPointerDown={basla} onPointerMove={ciz} onPointerUp={bitir} onPointerCancel={bitir} />
        </div>

        <footer className="jx-tahta-alt">
          <input value={soru} onChange={e => setSoru(e.target.value)} placeholder="Jarvis bu çizimle ne yapsın?" />
          <button className="jx-primary" onClick={gonder}>⚡ JARVİS'E SOR / ÇÖZ</button>
        </footer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 3. Hatırlatıcılar & Canlı Finans Modalı
export function HatirlaticiFinansModal({
  baslangicSekme = 'hatirlatici', onKapat, flash,
}: {
  baslangicSekme?: 'hatirlatici' | 'finans';
  onKapat(): void;
  flash(m: string): void;
}) {
  const [sekme, setSekme] = useState<'hatirlatici' | 'finans'>(baslangicSekme);
  const [hatirlar, setHatirlar] = useState<Hatirlatici[]>([]);
  const [kalemler, setKalemler] = useState<FinansKalem[]>([]);
  const [alarmlar, setAlarmlar] = useState<FinansAlarm[]>([]);
  const [metin, setMetin] = useState('');
  const [dakika, setDakika] = useState('15');
  const [saatGirdi, setSaatGirdi] = useState('');
  const [sembol, setSembol] = useState<FinansSembol>('USD');
  const [yon, setYon] = useState<'ust' | 'alt'>('ust');
  const [hedef, setHedef] = useState('');

  useEffect(() => {
    hatirlaticiGetir().then(r => setHatirlar(r.hatirlaticilar ?? [])).catch(() => {});
    finansGetir().then(r => { setKalemler(r.kalemler ?? []); setAlarmlar(r.alarmlar ?? []); }).catch(() => {});
  }, []);

  const hatirKaydet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metin.trim()) return;
    const r = await hatirlaticiEkle(saatGirdi ? { metin: metin.trim(), saat: saatGirdi } : { metin: metin.trim(), dakika: Number(dakika) || 15 });
    if (r.hatirlaticilar) setHatirlar(r.hatirlaticilar);
    setMetin('');
    setSaatGirdi('');
    flash('Hatırlatıcı kuruldu efendim.');
  };

  const alarmKaydet = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = Number(hedef.replace(',', '.'));
    if (!Number.isFinite(h) || h <= 0) return;
    const r = await finansAlarmEkle({ sembol, yon, hedef: h });
    if (r.alarmlar) setAlarmlar(r.alarmlar);
    setHedef('');
    flash(`${sembol} fiyat alarmı kuruldu.`);
  };

  return (
    <div className="jx-overlay" role="dialog" aria-label="Hatırlatıcılar ve Canlı Finans">
      <div className="jx-modal jx-panel">
        <header className="jx-head">
          <div className="jx-tabs">
            <button className={sekme === 'hatirlatici' ? 'on' : ''} onClick={() => setSekme('hatirlatici')}>⏰ HATIRLATICILAR ({hatirlar.filter(x => !x.tetiklendi).length})</button>
            <button className={sekme === 'finans' ? 'on' : ''} onClick={() => setSekme('finans')}>📈 CANLI FİNANS & ALARMLAR</button>
          </div>
          <button className="jx-close" onClick={onKapat}>KAPAT ✕</button>
        </header>

        {sekme === 'hatirlatici' ? (
          <div className="jx-body">
            <form className="jx-form" onSubmit={hatirKaydet}>
              <input value={metin} onChange={e => setMetin(e.target.value)} placeholder="Ne hatırlatayım? (ör. İlacını iç, toplantı başlıyor…)" required />
              <div className="jx-row">
                <div className="jx-chips">
                  {['5', '15', '30', '60'].map(d => (
                    <button type="button" key={d} className={!saatGirdi && dakika === d ? 'on' : ''} onClick={() => { setSaatGirdi(''); setDakika(d); }}>{d} dk</button>
                  ))}
                </div>
                <label className="jx-inline">Saat:<input type="time" value={saatGirdi} onChange={e => setSaatGirdi(e.target.value)} /></label>
                <button type="submit" className="jx-primary">+ KUR</button>
              </div>
            </form>
            <div className="jx-list">
              {!hatirlar.length && <div className="jx-empty">Aktif hatırlatıcı yok. Sesle de kurabilirsin: "15 dakika sonra suyu kapat hatırlat".</div>}
              {hatirlar.map(h => (
                <div key={h.id} className={`jx-item${h.tetiklendi ? ' done' : ''}`}>
                  <div>
                    <b>{h.tetiklendi ? '✓' : '⏰'} {h.metin}</b>
                    <span>{new Date(h.zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} · {h.tetiklendi ? 'Tamamlandı' : `${Math.max(1, Math.round((h.zaman - Date.now()) / 60_000))} dk kaldı`}</span>
                  </div>
                  <button onClick={() => hatirlaticiSil(h.id).then(r => r.hatirlaticilar && setHatirlar(r.hatirlaticilar))}>SİL</button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="jx-body">
            <div className="jx-finans-grid">
              {kalemler.map(k => (
                <div key={k.sembol} className="jx-fcard">
                  <span>{k.ad}</span>
                  <b>{k.fiyat.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} {k.birim}</b>
                  {k.degisim != null && <i className={k.degisim >= 0 ? 'up' : 'dn'}>{k.degisim >= 0 ? '▲' : '▼'} %{Math.abs(k.degisim).toFixed(2)}</i>}
                </div>
              ))}
            </div>
            <form className="jx-form" onSubmit={alarmKaydet}>
              <div className="jx-row">
                <select value={sembol} onChange={e => setSembol(e.target.value as FinansSembol)}>
                  <option value="USD">Dolar (USD/₺)</option>
                  <option value="EUR">Euro (EUR/₺)</option>
                  <option value="ALTIN">Gram Altın (₺)</option>
                  <option value="BTC">Bitcoin (BTC/$)</option>
                </select>
                <select value={yon} onChange={e => setYon(e.target.value as 'ust' | 'alt')}>
                  <option value="ust">Üstüne çıkınca</option>
                  <option value="alt">Altına inince</option>
                </select>
                <input value={hedef} onChange={e => setHedef(e.target.value)} placeholder="Hedef fiyat…" inputMode="decimal" required />
                <button type="submit" className="jx-primary">+ ALARM</button>
              </div>
            </form>
            <div className="jx-list">
              {!alarmlar.length && <div className="jx-empty">Fiyat alarmı yok. Örnek sesli komut: "Dolar 45'i geçerse haber ver".</div>}
              {alarmlar.map(a => (
                <div key={a.id} className={`jx-item${a.tetiklendi ? ' done' : ''}`}>
                  <div>
                    <b>{a.sembol} {a.yon === 'ust' ? '≥' : '≤'} {a.hedef.toLocaleString('tr-TR')}</b>
                    <span>{a.tetiklendi ? 'Tetiklendi ✓' : 'Canlı izleniyor (60 sn)'}</span>
                  </div>
                  <button onClick={() => finansAlarmSil(a.id).then(r => r.alarmlar && setAlarmlar(r.alarmlar))}>SİL</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 4. Canlı Finans Şeridi (HUD üst/alt şerit)
export function FinansSeridi({ kalemler, onTikla }: { kalemler: FinansKalem[]; onTikla(): void }) {
  if (!kalemler.length) return null;
  return (
    <button className="jx-ticker" onClick={onTikla} title="Canlı piyasa & fiyat alarmları">
      {kalemler.map(k => (
        <span key={k.sembol}>
          <b>{k.sembol}</b> {k.fiyat.toLocaleString('tr-TR', { maximumFractionDigits: k.sembol === 'BTC' ? 0 : 2 })}{k.birim}
          {k.degisim != null && <i className={k.degisim >= 0 ? 'up' : 'dn'}>{k.degisim >= 0 ? '+' : ''}{k.degisim.toFixed(1)}%</i>}
        </span>
      ))}
    </button>
  );
}

// ---------------------------------------------------------------- 5. Başucu / Masaüstü Stand Modu (Iron Man OLED HUD)
export function StandModu({
  dash, kalemler, heyJarvis, core, caption, onMic, onKapat,
}: {
  dash: Dashboard | null;
  kalemler: FinansKalem[];
  heyJarvis: boolean;
  core: CoreState;
  caption: string;
  onMic(): void;
  onKapat(): void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [parlaklik, setParlaklik] = useState(0.85);
  const [haberIdx, setHaberIdx] = useState(0);

  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(iv);
  }, []);

  const basliklar = dash?.news?.headlines ?? [];
  useEffect(() => {
    if (!basliklar.length) return;
    const iv = setInterval(() => setHaberIdx(i => (i + 1) % basliklar.length), 8000);
    return () => clearInterval(iv);
  }, [basliklar.length]);

  // Tablet standda dururken ekran kapanmasın (Wake Lock API)
  useEffect(() => {
    let lock: any = null;
    (navigator as any).wakeLock?.request?.('screen').then((l: any) => { lock = l; }).catch(() => {});
    return () => { lock?.release?.().catch(() => {}); };
  }, []);

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const tarih = now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const w = dash?.weather;
  const h = basliklar[haberIdx];

  return (
    <div className="jx-stand" style={{ opacity: parlaklik }}>
      <header className="jx-stand-ust">
        <span>JARVİS · MARK II · STAND MODU · GÖRKEM YORULMAZ</span>
        <div className="jx-stand-sag">
          <label title="Gece parlaklığı">☀<input type="range" min={0.25} max={1} step={0.05} value={parlaklik} onChange={e => setParlaklik(Number(e.target.value))} /></label>
          <button onClick={onKapat}>✕ ÇIK</button>
        </div>
      </header>

      <main className="jx-stand-orta">
        <div className="jx-stand-saat">
          <b>{hh}:{mm}</b>
          <small>:{ss}</small>
        </div>
        <div className="jx-stand-tarih">{tarih.toLocaleUpperCase('tr')}</div>
        {w && (
          <div className="jx-stand-hava">
            <span>{w.city.toLocaleUpperCase('tr')}</span>
            <b>{Math.round(w.temp)}°C</b>
            <span>{w.description}</span>
          </div>
        )}
        {kalemler.length > 0 && (
          <div className="jx-stand-finans">
            {kalemler.map(k => (
              <span key={k.sembol}><b>{k.ad}</b> {k.fiyat.toLocaleString('tr-TR', { maximumFractionDigits: k.sembol === 'BTC' ? 0 : 2 })} {k.birim}</span>
            ))}
          </div>
        )}
        {caption && <p className="jx-stand-soz">{caption}</p>}
        <button className={`jx-stand-mic${core === 'listening' ? ' on' : ''}`} onClick={onMic}>
          {core === 'listening' ? '◉ DİNLİYORUM…' : heyJarvis ? '🎙 "HEY JARVİS" AKTİF · VEYA DOKUN' : '🎙 KONUŞMAK İÇİN DOKUN'}
        </button>
      </main>

      {h && (
        <footer className="jx-stand-alt">
          <b>SON DAKİKA</b>
          <span>{h.title}</span>
          <i>{h.source}</i>
        </footer>
      )}
    </div>
  );
}
