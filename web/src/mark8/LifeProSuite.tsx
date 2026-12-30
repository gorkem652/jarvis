// ⚡ STARK MARK VIII — YAŞAM, FİNANS, SEYAHAT, SÖZLEŞME & SAĞLIK SÜİTİ (#6-#10)
import { useEffect, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import '../command/command.css';
import '../mark7/starkSuite.css';

export type LifeTab = 'meeting' | 'contract' | 'finance' | 'travel' | 'health';

interface MeetingResult {
  baslik: string;
  ozet: string;
  anahtarNoktalar: string[];
  aksiyonlar: string[];
  sinavSorulari: string[];
  konusma: string;
}

interface ContractResult {
  riskSkoru: number;
  ozet: string;
  maddeler: { madde: string; seviye: 'kirmizi' | 'sari' | 'yesil'; aciklama: string; oneri: string }[];
  degistirListesi: string[];
  konusma: string;
}

interface FinanceData {
  kurlar: { USD: number; EUR: number; GBP: number; ALTIN: number };
  varliklar: { id: string; ad: string; tur: string; miktar: number; guncelBirimTl: number; toplamTl: number }[];
  islemler: { id: string; baslik: string; tip: 'gelir' | 'gider'; tutarTl: number; kategori: string; tarih: string }[];
  hedef: { ad: string; hedefTl: number; aylikBirikimTl: number };
  ozet: { netDeger: number; toplamGelir: number; toplamGider: number; nakitAkisi: number; kalanHedef: number; tahminiAy: number | null };
}

interface TravelPlan {
  baslik: string;
  ozet: string;
  butceDagilimi: { kalem: string; tutar: string }[];
  duraklar: { gun: number; saat: string; ad: string; not: string; lat: number; lon: number }[];
  ifadeler: string[];
  konusma: string;
}

interface HealthData {
  hedefKcal: number;
  bugunKcal: number;
  bugunProtein: number;
  bugunKarb: number;
  bugunYag: number;
  bugunYakilan: number;
  ogunler: { id: string; ad: string; kcal: number; protein: number; karb: number; yag: number; not: string; tarih: string }[];
  antrenmanlar: { id: string; hareket: string; tekrar: number; sureSn: number; yakilanKcal: number; tarih: string }[];
}

const TL = (n: number) => `${Math.round(n).toLocaleString('tr-TR')} ₺`;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result || ''));
    r.onerror = () => rej(new Error('Dosya okunamadı'));
    r.readAsDataURL(file);
  });
}

function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export default function LifeProSuite({
  initialTab = 'meeting',
  onClose,
  onSpeak,
}: {
  initialTab?: LifeTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
}) {
  const [tab, setTab] = useState<LifeTab>(initialTab);
  const [err, setErr] = useState('');

  // ── #6 CANLI DERS / TOPLANTI NOT MÜHENDİSİ ──
  const [meetTitle, setMeetTitle] = useState('Ders / Toplantı Kaydı');
  const [meetText, setMeetText] = useState('');
  const [meetRec, setMeetRec] = useState(false);
  const [meetSec, setMeetSec] = useState(0);
  const [meetBusy, setMeetBusy] = useState(false);
  const [meetOut, setMeetOut] = useState<MeetingResult | null>(null);
  const recogRef = useRef<any>(null);
  const meetRecRef = useRef(false);

  // ── #7 SÖZLEŞME & BELGE RİSK AVUKATI ──
  const [conText, setConText] = useState('');
  const [conImg, setConImg] = useState<string | null>(null);
  const [conBusy, setConBusy] = useState(false);
  const [conOut, setConOut] = useState<ContractResult | null>(null);

  // ── #8 FİNANS & PORTFÖY ──
  const [fin, setFin] = useState<FinanceData | null>(null);
  const [finBusy, setFinBusy] = useState(false);
  const [aAd, setAAd] = useState('');
  const [aTur, setATur] = useState('USD');
  const [aMiktar, setAMiktar] = useState('');
  const [aBirim, setABirim] = useState('');
  const [txBaslik, setTxBaslik] = useState('');
  const [txTip, setTxTip] = useState<'gelir' | 'gider'>('gider');
  const [txTutar, setTxTutar] = useState('');
  const [txKat, setTxKat] = useState('Genel');
  const [gAd, setGAd] = useState('');
  const [gHedef, setGHedef] = useState('');
  const [gAylik, setGAylik] = useState('');

  // ── #9 SEYAHAT & HARİTALI ROTA ──
  const [trCity, setTrCity] = useState('Roma');
  const [trDays, setTrDays] = useState(3);
  const [trBudget, setTrBudget] = useState('Orta');
  const [trInterest, setTrInterest] = useState('Tarih, yerel yemek, manzara');
  const [trBusy, setTrBusy] = useState(false);
  const [trPlan, setTrPlan] = useState<TravelPlan | null>(null);

  // ── #10 KAMERA FORM SAYACI & BESLENME KOÇU ──
  const [health, setHealth] = useState<HealthData | null>(null);
  const [mealText, setMealText] = useState('');
  const [mealImg, setMealImg] = useState<string | null>(null);
  const [mealBusy, setMealBusy] = useState(false);
  const [exercise, setExercise] = useState('Şınav');
  const [camOn, setCamOn] = useState(false);
  const [reps, setReps] = useState(0);
  const [workSec, setWorkSec] = useState(0);
  const [motionLvl, setMotionLvl] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  // Cleanup on unmount or tab leave
  useEffect(() => {
    setErr('');
    if (tab !== 'meeting' && meetRecRef.current) stopMeetingRec();
    if (tab !== 'health' && camOn) stopCamera();
    if (tab === 'finance') loadFinance();
    if (tab === 'health') loadHealth();
  }, [tab]);

  useEffect(() => () => {
    stopMeetingRec();
    stopCamera();
  }, []);

  // Timer for meeting recording
  useEffect(() => {
    if (!meetRec) return;
    const t = setInterval(() => setMeetSec(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [meetRec]);

  // Timer for workout
  useEffect(() => {
    if (!camOn) return;
    const t = setInterval(() => setWorkSec(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [camOn]);

  // ── #6 Handlers ──
  const startMeetingRec = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setErr('Bu tarayıcıda canlı ses tanıma desteklenmiyor; metni elle yapıştırabilirsiniz.');
      return;
    }
    setErr('');
    const r = new SR();
    r.lang = 'tr-TR';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e: any) => {
      let added = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) added += `${e.results[i][0].transcript.trim()} `;
      }
      if (added.trim()) setMeetText(prev => (prev ? `${prev}\n${added.trim()}` : added.trim()));
    };
    r.onerror = () => {};
    r.onend = () => {
      if (meetRecRef.current) {
        try { r.start(); } catch {}
      }
    };
    try {
      r.start();
      recogRef.current = r;
      meetRecRef.current = true;
      setMeetRec(true);
    } catch {
      setErr('Mikrofon başlatılamadı — tarayıcı iznini kontrol edin.');
    }
  };

  const stopMeetingRec = () => {
    meetRecRef.current = false;
    setMeetRec(false);
    try { recogRef.current?.stop(); } catch {}
    recogRef.current = null;
  };

  const runMeetingNotes = async () => {
    if (!meetText.trim()) return setErr('Önce kayıt alın veya ders/toplantı metni girin.');
    setErr('');
    setMeetBusy(true);
    try {
      const r = await fetch('/api/meeting/notes', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: meetTitle, transkript: meetText }),
      });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || 'Not üretilemedi.');
      setMeetOut(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setMeetBusy(false);
    }
  };

  const exportMeetingMd = () => {
    if (!meetOut) return;
    const md = [
      `# ${meetOut.baslik}`,
      '',
      '## Yönetici Özeti',
      meetOut.ozet,
      '',
      '## Anahtar Noktalar',
      ...meetOut.anahtarNoktalar.map(x => `- ${x}`),
      '',
      '## Aksiyon Maddeleri',
      ...meetOut.aksiyonlar.map(x => `- [ ] ${x}`),
      '',
      '## Sınav / Tekrar Soruları',
      ...meetOut.sinavSorulari.map((x, i) => `${i + 1}. ${x}`),
    ].join('\n');
    downloadFile(`${meetOut.baslik.replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ_-]+/g, '_')}.md`, md, 'text/markdown;charset=utf-8');
  };

  // ── #7 Handlers ──
  const runContract = async () => {
    if (!conText.trim() && !conImg) return setErr('Sözleşme metni yapıştırın veya belge fotoğrafı yükleyin.');
    setErr('');
    setConBusy(true);
    try {
      const r = await fetch('/api/contract/analyze', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ metin: conText, imageBase64: conImg || undefined }),
      });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || 'Analiz başarısız.');
      setConOut(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setConBusy(false);
    }
  };

  // ── #8 Handlers ──
  const loadFinance = async () => {
    setFinBusy(true);
    try {
      const r = await fetch('/api/finance', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) {
        setFin(d);
        setGAd(d.hedef?.ad || 'Yatırım Hedefi');
        setGHedef(String(d.hedef?.hedefTl || 250000));
        setGAylik(String(d.hedef?.aylikBirikimTl || 15000));
      }
    } catch {}
    finally { setFinBusy(false); }
  };

  const addAsset = async () => {
    if (!Number(aMiktar)) return;
    const r = await fetch('/api/finance/asset', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ad: aAd || aTur, tur: aTur, miktar: Number(aMiktar), birimFiyatTl: aBirim ? Number(aBirim) : undefined }),
    });
    const d = await r.json();
    if (d?.ok) { setFin(d); setAAd(''); setAMiktar(''); setABirim(''); }
  };

  const delAsset = async (id: string) => {
    const r = await fetch(`/api/finance/asset/${id}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) setFin(d);
  };

  const addTx = async () => {
    if (!txBaslik.trim() || !Number(txTutar)) return;
    const r = await fetch('/api/finance/tx', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ baslik: txBaslik, tip: txTip, tutarTl: Number(txTutar), kategori: txKat }),
    });
    const d = await r.json();
    if (d?.ok) { setFin(d); setTxBaslik(''); setTxTutar(''); }
  };

  const delTx = async (id: string) => {
    const r = await fetch(`/api/finance/tx/${id}`, { method: 'DELETE', headers: authHeaders() });
    const d = await r.json();
    if (d?.ok) setFin(d);
  };

  const saveGoal = async () => {
    const r = await fetch('/api/finance/goal', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ad: gAd, hedefTl: Number(gHedef), aylikBirikimTl: Number(gAylik) }),
    });
    const d = await r.json();
    if (d?.ok) setFin(d);
  };

  // ── #9 Handlers ──
  const runTravel = async () => {
    if (!trCity.trim()) return setErr('Şehir veya ülke yazın.');
    setErr('');
    setTrBusy(true);
    try {
      const r = await fetch('/api/travel/plan', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ sehir: trCity, gun: trDays, butce: trBudget, ilgi: trInterest }),
      });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || 'Rota oluşturulamadı.');
      setTrPlan(d);
      if (d.konusma) onSpeak?.(d.konusma);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setTrBusy(false);
    }
  };

  const exportTravelHtml = () => {
    if (!trPlan) return;
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${trPlan.baslik}</title><style>body{font-family:system-ui,sans-serif;background:#070d19;color:#e2e8f0;padding:24px;max-width:760px;margin:auto}h1{color:#38bdf8}h2{color:#fbbf24;margin-top:22px}.card{background:#111c30;border:1px solid #1e3a5f;border-radius:12px;padding:12px;margin:8px 0}</style></head><body><h1>✈️ ${trPlan.baslik}</h1><p>${trPlan.ozet}</p><h2>Bütçe</h2>${trPlan.butceDagilimi.map(b => `<div class="card"><b>${b.kalem}:</b> ${b.tutar}</div>`).join('')}<h2>Günlük Rota</h2>${trPlan.duraklar.map(d => `<div class="card"><b>Gün ${d.gun} · ${d.saat} — ${d.ad}</b><br>${d.not}</div>`).join('')}<h2>Yerel İfadeler</h2><ul>${trPlan.ifadeler.map(i => `<li>${i}</li>`).join('')}</ul></body></html>`;
    downloadFile(`${trCity.replace(/\s+/g, '_')}_Stark_Rehber.html`, html, 'text/html;charset=utf-8');
  };

  // ── #10 Handlers ──
  const loadHealth = async () => {
    try {
      const r = await fetch('/api/health-coach', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) setHealth(d);
    } catch {}
  };

  const startCamera = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 320, height: 240 }, audio: false });
      streamRef.current = stream;
      setCamOn(true);
      setReps(0);
      setWorkSec(0);
      setTimeout(() => {
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        v.play().catch(() => {});

        const probe = document.createElement('canvas');
        probe.width = 64;
        probe.height = 48;
        const pctx = probe.getContext('2d', { willReadFrequently: true });
        let prevFrame: Uint8ClampedArray | null = null;
        let phase: 'up' | 'down' = 'up';
        let lastRepAt = 0;
        let smoothY = 24;

        const loop = () => {
          if (!streamRef.current || !pctx || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            pctx.drawImage(videoRef.current, 0, 0, 64, 48);
            const cur = pctx.getImageData(0, 0, 64, 48).data;
            if (prevFrame) {
              let diffSum = 0;
              let weightedY = 0;
              let weight = 0;
              for (let y = 0; y < 48; y++) {
                for (let x = 0; x < 64; x++) {
                  const idx = (y * 64 + x) * 4;
                  const d = Math.abs(cur[idx] - prevFrame[idx]) + Math.abs(cur[idx + 1] - prevFrame[idx + 1]) + Math.abs(cur[idx + 2] - prevFrame[idx + 2]);
                  if (d > 48) {
                    diffSum += d;
                    weightedY += y * d;
                    weight += d;
                  }
                }
              }
              const energy = Math.min(100, Math.round(diffSum / 6500));
              setMotionLvl(energy);
              if (weight > 12000) {
                const cy = weightedY / weight;
                smoothY = smoothY * 0.72 + cy * 0.28;
                const now = performance.now();
                if (phase === 'up' && smoothY > 27.5 && energy > 12) {
                  phase = 'down';
                } else if (phase === 'down' && smoothY < 22.5 && now - lastRepAt > 750) {
                  phase = 'up';
                  lastRepAt = now;
                  setReps(n => n + 1);
                }
              }
            }
            prevFrame = new Uint8ClampedArray(cur);
          }
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      }, 60);
    } catch {
      setErr('Ön kamera açılamadı — tarayıcı kamera iznini kontrol edin.');
    }
  };

  const stopCamera = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCamOn(false);
    setMotionLvl(0);
  };

  const saveWorkout = async () => {
    if (reps < 1) return;
    const r = await fetch('/api/health-coach/workout', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ hareket: exercise, tekrar: reps, sureSn: Math.max(10, workSec) }),
    });
    const d = await r.json();
    if (d?.ok && d.durum) {
      setHealth(d.durum);
      onSpeak?.(`${reps} tekrar ${exercise} kaydedildi, harika iş efendim!`);
      setReps(0);
      setWorkSec(0);
    }
  };

  const scanMeal = async () => {
    if (!mealText.trim() && !mealImg) return setErr('Yemek adı yazın veya tabak fotoğrafı seçin.');
    setErr('');
    setMealBusy(true);
    try {
      const r = await fetch('/api/health-coach/meal', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ metin: mealText, imageBase64: mealImg || undefined }),
      });
      const d = await r.json();
      if (!d?.ok) throw new Error(d?.error || 'Kalori analizi yapılamadı.');
      if (d.durum) setHealth(d.durum);
      setMealText('');
      setMealImg(null);
      if (d.ogun) onSpeak?.(`${d.ogun.ad}, yaklaşık ${d.ogun.kcal} kalori olarak kaydedildi.`);
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally {
      setMealBusy(false);
    }
  };

  // SVG Route Map helper for #9 Travel
  const renderTravelMap = (stops: TravelPlan['duraklar']) => {
    const valid = stops.filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lon) && (s.lat !== 0 || s.lon !== 0));
    if (valid.length === 0) return null;
    const lats = valid.map(s => s.lat);
    const lons = valid.map(s => s.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const latSpan = Math.max(0.01, maxLat - minLat);
    const lonSpan = Math.max(0.01, maxLon - minLon);
    const pts = valid.map((s, i) => ({
      ...s,
      idx: i + 1,
      x: 50 + ((s.lon - minLon) / lonSpan) * 520,
      y: 205 - ((s.lat - minLat) / latSpan) * 160,
    }));
    const dayColor = (g: number) => ['#38bdf8', '#fbbf24', '#4ade80', '#f472b6', '#c084fc'][(g - 1) % 5];
    return (
      <div className="cmd-card" style={{ padding: 10 }}>
        <div style={{ fontSize: 12, color: '#7dd3fc', marginBottom: 6 }}>🗺️ Canlı Koordinatlı Rota Haritası ({pts.length} durak)</div>
        <svg viewBox="0 0 620 245" style={{ width: '100%', height: 220, background: 'radial-gradient(circle at 50% 45%, #0c1d36, #040914)', borderRadius: 10, border: '1px solid rgba(56,189,248,0.28)' }}>
          {[40, 100, 160, 220].map(y => <line key={y} x1="0" y1={y} x2="620" y2={y} stroke="rgba(56,189,248,0.08)" />)}
          {[100, 220, 340, 460, 580].map(x => <line key={x} x1={x} y1="0" x2={x} y2="245" stroke="rgba(56,189,248,0.08)" />)}
          <polyline
            fill="none"
            stroke="rgba(56,189,248,0.65)"
            strokeWidth="2.5"
            strokeDasharray="6 4"
            points={pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          />
          {pts.map(p => (
            <g key={p.idx}>
              <circle cx={p.x} cy={p.y} r="12" fill={dayColor(p.gun)} fillOpacity="0.22" stroke={dayColor(p.gun)} strokeWidth="2" />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">{p.idx}</text>
              <text x={p.x} y={p.y - 16} textAnchor="middle" fill="#e2e8f0" fontSize="9.5">{p.ad.slice(0, 18)}</text>
            </g>
          ))}
        </svg>
      </div>
    );
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Yaşam ve Üretkenlik Süiti">
      <div className="cmd-header">
        <div className="cmd-title">⚡ STARK MARK VIII · YAŞAM &amp; ÜRETKENLİK</div>
        <button className="cmd-close" onClick={onClose}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'meeting' ? 'active' : ''}`} onClick={() => setTab('meeting')}>🎙️ Ders &amp; Toplantı</button>
        <button className={`cmd-tab ${tab === 'contract' ? 'active' : ''}`} onClick={() => setTab('contract')}>📄 Sözleşme Avukatı</button>
        <button className={`cmd-tab ${tab === 'finance' ? 'active' : ''}`} onClick={() => setTab('finance')}>💰 Finans &amp; Portföy</button>
        <button className={`cmd-tab ${tab === 'travel' ? 'active' : ''}`} onClick={() => setTab('travel')}>✈️ Seyahat Mimarı</button>
        <button className={`cmd-tab ${tab === 'health' ? 'active' : ''}`} onClick={() => setTab('health')}>🏋️ Spor &amp; Beslenme</button>
      </div>

      <div className="cmd-body">
        {err && (
          <div className="cmd-card" style={{ borderColor: '#f87171', color: '#fecaca' }}>⚠️ {err}</div>
        )}

        {/* ═══ #6 CANLI DERS / TOPLANTI NOT MÜHENDİSİ ═══ */}
        {tab === 'meeting' && (
          <>
            <div className="cmd-card">
              <h3>🎙️ Canlı Ders &amp; Toplantı Kaydedici</h3>
              <div className="cmd-form-grid" style={{ marginBottom: 8 }}>
                <input className="cmd-input" value={meetTitle} onChange={e => setMeetTitle(e.target.value)} placeholder="Oturum başlığı (ör. Fizik Dersi / Ekip Toplantısı)" />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {!meetRec ? (
                    <button className="cmd-btn gold" onClick={startMeetingRec}>🔴 Canlı Dinlemeyi Başlat</button>
                  ) : (
                    <button className="cmd-btn" style={{ borderColor: '#f87171', color: '#fecaca' }} onClick={stopMeetingRec}>
                      ⏹ Durdur ({Math.floor(meetSec / 60)}:{String(meetSec % 60).padStart(2, '0')})
                    </button>
                  )}
                  <button className="cmd-btn" onClick={() => { setMeetText(''); setMeetOut(null); setMeetSec(0); }}>Temizle</button>
                </div>
              </div>
              <textarea
                className="cmd-textarea"
                rows={6}
                value={meetText}
                onChange={e => setMeetText(e.target.value)}
                placeholder="Mikrofonu açtığınızda konuşmalar burada anlık yazılır veya ders/toplantı metninizi doğrudan yapıştırabilirsiniz..."
              />
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button className="cmd-btn primary" disabled={meetBusy} onClick={runMeetingNotes}>
                  {meetBusy ? '⏳ Notlar mühendislik ediliyor...' : '✨ Özet, Aksiyon & Sınav Soruları Çıkar'}
                </button>
              </div>
            </div>

            {meetOut && (
              <div className="cmd-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h3>📘 {meetOut.baslik}</h3>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="cmd-btn" onClick={() => onSpeak?.(meetOut.konusma || meetOut.ozet)}>🔊 Dinle</button>
                    <button className="cmd-btn gold" onClick={exportMeetingMd}>⬇ Markdown İndir</button>
                  </div>
                </div>
                <p style={{ lineHeight: 1.55, color: '#e0f2fe' }}>{meetOut.ozet}</p>
                <div className="cmd-form-grid" style={{ marginTop: 10 }}>
                  <div>
                    <div className="cmd-badge">🔑 Anahtar Noktalar</div>
                    <ul style={{ paddingLeft: 18, marginTop: 6 }}>{meetOut.anahtarNoktalar.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </div>
                  <div>
                    <div className="cmd-badge">✅ Aksiyon Maddeleri</div>
                    <ul style={{ paddingLeft: 18, marginTop: 6 }}>{meetOut.aksiyonlar.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </div>
                </div>
                {meetOut.sinavSorulari.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div className="cmd-badge">🎓 Sınav &amp; Tekrar Soruları</div>
                    <ol style={{ paddingLeft: 20, marginTop: 6 }}>{meetOut.sinavSorulari.map((q, i) => <li key={i} style={{ marginBottom: 4 }}>{q}</li>)}</ol>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ═══ #7 SÖZLEŞME & BELGE RİSK AVUKATI ═══ */}
        {tab === 'contract' && (
          <>
            <div className="cmd-card">
              <h3>📄 Sözleşme &amp; Belge Risk Tarayıcısı</h3>
              <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 0 }}>
                Kira, iş, abonelik veya gizlilik sözleşmesi metnini yapıştırın ya da fotoğrafını yükleyin. (Bilgilendirme amaçlıdır, resmi hukuki danışmanlık yerine geçmez.)
              </p>
              <textarea
                className="cmd-textarea"
                rows={5}
                value={conText}
                onChange={e => setConText(e.target.value)}
                placeholder="Sözleşme maddelerini buraya yapıştırın..."
              />
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
                <label className="cmd-btn" style={{ cursor: 'pointer' }}>
                  📷 Belge Fotoğrafı Yükle
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async e => {
                      const f = e.target.files?.[0];
                      if (f) setConImg(await fileToDataUrl(f));
                    }}
                  />
                </label>
                {conImg && <span className="cmd-badge">✓ Fotoğraf eklendi</span>}
                {conImg && <button className="cmd-btn" onClick={() => setConImg(null)}>Kaldır</button>}
                <button className="cmd-btn primary" disabled={conBusy} onClick={runContract}>
                  {conBusy ? '⚖️ Maddeler inceleniyor...' : '⚖️ Risk Analizi Başlat'}
                </button>
              </div>
            </div>

            {conOut && (
              <div className="cmd-card">
                <div className="m7-risk-meter">
                  <div className={`m7-risk-ring ${conOut.riskSkoru >= 65 ? 'danger' : conOut.riskSkoru >= 35 ? 'warn' : ''}`}>
                    {conOut.riskSkoru}
                  </div>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>Risk Skoru: {conOut.riskSkoru} / 100</div>
                    <div style={{ fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.5 }}>{conOut.ozet}</div>
                  </div>
                  <button className="cmd-btn" onClick={() => onSpeak?.(conOut.konusma || conOut.ozet)}>🔊 Sesli Uyarı</button>
                </div>

                {conOut.maddeler.map((m, i) => {
                  const col = m.seviye === 'kirmizi' ? '#f87171' : m.seviye === 'yesil' ? '#4ade80' : '#fbbf24';
                  const icon = m.seviye === 'kirmizi' ? '🔴' : m.seviye === 'yesil' ? '🟢' : '🟡';
                  return (
                    <div key={i} className="cmd-card" style={{ borderColor: col, marginBottom: 8 }}>
                      <div style={{ fontWeight: 700, color: col }}>{icon} {m.madde}</div>
                      <div style={{ fontSize: 13, marginTop: 4 }}>{m.aciklama}</div>
                      {m.oneri && <div style={{ fontSize: 12.5, color: '#7dd3fc', marginTop: 4 }}>💡 Öneri: {m.oneri}</div>}
                    </div>
                  );
                })}

                {conOut.degistirListesi.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div className="cmd-badge">✍️ İmzalamadan Önce Değiştir</div>
                    <ul style={{ paddingLeft: 18, marginTop: 6 }}>
                      {conOut.degistirListesi.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ═══ #8 KİŞİSEL FİNANS & PORTFÖY KOMUTA MERKEZİ ═══ */}
        {tab === 'finance' && (
          <>
            <div className="cmd-kpis">
              <div className="cmd-kpi"><span>Net Portföy</span><strong>{fin ? TL(fin.ozet.netDeger) : '...'}</strong></div>
              <div className="cmd-kpi"><span>Nakit Akışı</span><strong style={{ color: (fin?.ozet.nakitAkisi ?? 0) >= 0 ? '#4ade80' : '#f87171' }}>{fin ? TL(fin.ozet.nakitAkisi) : '...'}</strong></div>
              <div className="cmd-kpi"><span>Hedefe Kalan</span><strong>{fin ? TL(fin.ozet.kalanHedef) : '...'}</strong></div>
              <div className="cmd-kpi"><span>Hedef Süresi</span><strong>{fin?.ozet.tahminiAy != null ? `${fin.ozet.tahminiAy} Ay` : '—'}</strong></div>
            </div>

            {fin && (
              <div className="cmd-card" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5, color: '#7dd3fc' }}>
                <span>💵 USD: <b>{fin.kurlar.USD.toFixed(2)} ₺</b></span>
                <span>💶 EUR: <b>{fin.kurlar.EUR.toFixed(2)} ₺</b></span>
                <span>💷 GBP: <b>{fin.kurlar.GBP.toFixed(2)} ₺</b></span>
                <span>🪙 Gram Altın (tahmini): <b>{fin.kurlar.ALTIN.toLocaleString('tr-TR')} ₺</b></span>
                <button className="cmd-btn" style={{ marginLeft: 'auto' }} disabled={finBusy} onClick={loadFinance}>↻ Yenile</button>
              </div>
            )}

            <div className="cmd-form-grid">
              <div className="cmd-card">
                <h3>🏦 Varlık Ekle (Otomatik Kur Değerlemeli)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input className="cmd-input" value={aAd} onChange={e => setAAd(e.target.value)} placeholder="Varlık adı (ör. Dolar Birikim)" />
                  <select className="cmd-input" value={aTur} onChange={e => setATur(e.target.value)}>
                    {['TL', 'USD', 'EUR', 'GBP', 'ALTIN', 'KRIPTO', 'HISSE'].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input className="cmd-input" type="number" value={aMiktar} onChange={e => setAMiktar(e.target.value)} placeholder="Miktar" />
                  <input className="cmd-input" type="number" value={aBirim} onChange={e => setABirim(e.target.value)} placeholder="Özel birim ₺ (isteğe bağlı)" />
                </div>
                <button className="cmd-btn primary" style={{ marginTop: 8 }} onClick={addAsset}>+ Portföye Ekle</button>
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(fin?.varliklar || []).map(v => (
                    <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, background: 'rgba(15,23,42,0.7)', padding: '6px 10px', borderRadius: 8 }}>
                      <span><b>{v.ad}</b> ({v.miktar} {v.tur})</span>
                      <span>
                        <b style={{ color: '#4ade80', marginRight: 8 }}>{TL(v.toplamTl)}</b>
                        <button className="cmd-btn" onClick={() => delAsset(v.id)}>✕</button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="cmd-card">
                <h3>💸 Gelir / Gider Kaydı</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input className="cmd-input" value={txBaslik} onChange={e => setTxBaslik(e.target.value)} placeholder="Açıklama (ör. Maaş / Market)" />
                  <select className="cmd-input" value={txTip} onChange={e => setTxTip(e.target.value as 'gelir' | 'gider')}>
                    <option value="gider">Gider (-)</option>
                    <option value="gelir">Gelir (+)</option>
                  </select>
                  <input className="cmd-input" type="number" value={txTutar} onChange={e => setTxTutar(e.target.value)} placeholder="Tutar (₺)" />
                  <input className="cmd-input" value={txKat} onChange={e => setTxKat(e.target.value)} placeholder="Kategori" />
                </div>
                <button className="cmd-btn gold" style={{ marginTop: 8 }} onClick={addTx}>+ İşlem Kaydet</button>
                <div style={{ marginTop: 10, maxHeight: 170, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(fin?.islemler || []).map(tx => (
                    <div key={tx.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, background: 'rgba(15,23,42,0.7)', padding: '6px 10px', borderRadius: 8 }}>
                      <span>{tx.tip === 'gelir' ? '🟢' : '🔴'} {tx.baslik} <small style={{ opacity: 0.65 }}>({tx.kategori})</small></span>
                      <span>
                        <b style={{ color: tx.tip === 'gelir' ? '#4ade80' : '#f87171', marginRight: 8 }}>{tx.tip === 'gelir' ? '+' : '-'}{TL(tx.tutarTl)}</b>
                        <button className="cmd-btn" onClick={() => delTx(tx.id)}>✕</button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="cmd-card">
              <h3>🎯 Hedef Simülatörü</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                <input className="cmd-input" value={gAd} onChange={e => setGAd(e.target.value)} placeholder="Hedef adı" />
                <input className="cmd-input" type="number" value={gHedef} onChange={e => setGHedef(e.target.value)} placeholder="Hedef Tutar (₺)" />
                <input className="cmd-input" type="number" value={gAylik} onChange={e => setGAylik(e.target.value)} placeholder="Aylık Birikim (₺)" />
                <button className="cmd-btn primary" onClick={saveGoal}>Hesapla &amp; Kaydet</button>
              </div>
            </div>
          </>
        )}

        {/* ═══ #9 OTONOM SEYAHAT & HARİTALI ROTA MİMARİSİ ═══ */}
        {tab === 'travel' && (
          <>
            <div className="cmd-card">
              <h3>✈️ Otonom Seyahat &amp; Haritalı Rota Mimarı</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                <input className="cmd-input" value={trCity} onChange={e => setTrCity(e.target.value)} placeholder="Şehir veya Ülke" />
                <input className="cmd-input" type="number" min={1} max={10} value={trDays} onChange={e => setTrDays(Number(e.target.value) || 1)} placeholder="Gün" />
                <input className="cmd-input" value={trBudget} onChange={e => setTrBudget(e.target.value)} placeholder="Bütçe (Ekonomik / Orta / Lüks)" />
                <input className="cmd-input" value={trInterest} onChange={e => setTrInterest(e.target.value)} placeholder="İlgi alanları" />
              </div>
              <button className="cmd-btn primary" style={{ marginTop: 10 }} disabled={trBusy} onClick={runTravel}>
                {trBusy ? '🗺️ Koordinatlı rota çiziliyor...' : '✈️ Rota & Cep Rehberi Oluştur'}
              </button>
            </div>

            {trPlan && (
              <>
                <div className="cmd-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <h3>🌍 {trPlan.baslik}</h3>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="cmd-btn" onClick={() => onSpeak?.(trPlan.konusma || trPlan.ozet)}>🔊 Dinle</button>
                      <button className="cmd-btn gold" onClick={exportTravelHtml}>⬇ Cep Rehberi İndir (HTML)</button>
                    </div>
                  </div>
                  <p style={{ color: '#cbd5e1' }}>{trPlan.ozet}</p>
                  <div className="cmd-kpis">
                    {trPlan.butceDagilimi.map((b, i) => (
                      <div key={i} className="cmd-kpi"><span>{b.kalem}</span><strong>{b.tutar}</strong></div>
                    ))}
                  </div>
                </div>

                {renderTravelMap(trPlan.duraklar)}

                <div className="cmd-card">
                  <h3>📅 Gün Gün Rota</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {trPlan.duraklar.map((d, i) => (
                      <div key={i} style={{ padding: '8px 12px', borderRadius: 10, background: 'rgba(12,24,46,0.75)', border: '1px solid rgba(56,189,248,0.22)' }}>
                        <div style={{ fontWeight: 700, color: '#7dd3fc' }}>#{i + 1} · Gün {d.gun} · {d.saat} — {d.ad}</div>
                        <div style={{ fontSize: 13, color: '#e2e8f0', marginTop: 2 }}>{d.not}</div>
                      </div>
                    ))}
                  </div>
                  {trPlan.ifadeler.length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <div className="cmd-badge">🗣️ Yerel Hayatta Kalma İfadeleri</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        {trPlan.ifadeler.map((f, i) => <span key={i} className="cmd-badge">{f}</span>)}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* ═══ #10 KAMERA FORM SAYACI & BESLENME KOÇU ═══ */}
        {tab === 'health' && (
          <>
            <div className="cmd-kpis">
              <div className="cmd-kpi"><span>Bugün Alınan</span><strong>{health?.bugunKcal ?? 0} / {health?.hedefKcal ?? 2300} kcal</strong></div>
              <div className="cmd-kpi"><span>Protein</span><strong>{health?.bugunProtein ?? 0} g</strong></div>
              <div className="cmd-kpi"><span>Karb / Yağ</span><strong>{health?.bugunKarb ?? 0}g / {health?.bugunYag ?? 0}g</strong></div>
              <div className="cmd-kpi"><span>Yakılan</span><strong style={{ color: '#4ade80' }}>{health?.bugunYakilan ?? 0} kcal</strong></div>
            </div>

            <div className="m7-coach-grid">
              <div className="cmd-card">
                <h3>🏋️ Kamera Tekrar Sayacı</h3>
                <div className="m7-cam-box" style={{ marginBottom: 8 }}>
                  <video ref={videoRef} playsInline muted />
                  <div className="m7-cam-hud">
                    <span>Tekrar: <b>{reps}</b></span>
                    <span>Hareket: {motionLvl}%</span>
                  </div>
                </div>
                <select className="cmd-input" value={exercise} onChange={e => setExercise(e.target.value)} style={{ marginBottom: 8 }}>
                  <option value="Şınav">Şınav</option>
                  <option value="Squat">Squat</option>
                  <option value="Mekik">Mekik</option>
                  <option value="Jumping Jack">Jumping Jack</option>
                </select>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {!camOn ? (
                    <button className="cmd-btn primary" onClick={startCamera}>📷 Kamerayı Aç</button>
                  ) : (
                    <button className="cmd-btn" onClick={stopCamera}>⏹ Kapat</button>
                  )}
                  <button className="cmd-btn" onClick={() => setReps(r => r + 1)}>+1</button>
                  <button className="cmd-btn gold" disabled={reps < 1} onClick={saveWorkout}>💾 Kaydet ({reps})</button>
                </div>
              </div>

              <div className="cmd-card">
                <h3>🍽️ Yemek Fotoğrafı &amp; Kalori Tarayıcı</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1, minWidth: 180 }}
                    value={mealText}
                    onChange={e => setMealText(e.target.value)}
                    placeholder="Ne yediniz? (ör. 200g ızgara tavuk, pilav, salata)"
                  />
                  <label className="cmd-btn" style={{ cursor: 'pointer' }}>
                    📸 Tabak Fotoğrafı
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async e => {
                        const f = e.target.files?.[0];
                        if (f) setMealImg(await fileToDataUrl(f));
                      }}
                    />
                  </label>
                </div>
                {mealImg && <div className="cmd-badge" style={{ marginBottom: 8 }}>✓ Yemek fotoğrafı hazır</div>}
                <button className="cmd-btn primary" disabled={mealBusy} onClick={scanMeal}>
                  {mealBusy ? '🔬 Makrolar hesaplanıyor...' : '✨ Kalori & Makro Hesapla'}
                </button>

                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                  {(health?.ogunler || []).slice(0, 8).map(o => (
                    <div key={o.id} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(15,23,42,0.72)', fontSize: 12.5 }}>
                      <b>{o.ad}</b> — <span style={{ color: '#fbbf24' }}>{o.kcal} kcal</span> (P:{o.protein}g · K:{o.karb}g · Y:{o.yag}g)
                      <div style={{ color: '#94a3b8', fontSize: 11.5 }}>{o.not}</div>
                    </div>
                  ))}
                  {(health?.antrenmanlar || []).slice(0, 5).map(a => (
                    <div key={a.id} style={{ padding: '7px 10px', borderRadius: 8, background: 'rgba(6,44,34,0.55)', fontSize: 12.5 }}>
                      🏋️ <b>{a.hareket}</b> · {a.tekrar} tekrar ({a.sureSn} sn) · <span style={{ color: '#4ade80' }}>-{a.yakilanKcal} kcal</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
