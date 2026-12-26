// Jarvis Mark VI Stüdyosu — 5'i 1 Arada Komuta Merkezi:
// 1) 🎙️ Jarvis & Friday Podcast Stüdyosu (PDF / URL / YouTube / Konu + Dual Voice Player + MP3)
// 2) 📚 Akıllı PDF, Flashcard & Süreli Deneme Koçu (SM-2 Aralıklı Tekrar + Firestore Yanlış Defteri)
// 3) 🧠 Etkileşimli Zihin Haritası (Zoom/Pan + AI Dal Genişletme + S-Pen Çizim + PNG İndir)
// 4) ⚡ Tek Komutluk Makro Rutinler (Ders Modu / Sabah Başlat / Gece Modu / Oyun Modu + Özel Makrolar)
// 5) 🎮 Oyun & Ekran Ajanı (Jarvis Lens, Canlı Çeviri, eFootball AI-Maç, Silver Palace Dedektif Co-Pilot, Sıra Tabanlı Oyun)
import { useEffect, useMemo, useRef, useState } from 'react';
import { authHeaders } from '../lib/api';
import './mark6-studyosu.css';

const apiFetch = (url: string, init?: RequestInit) =>
  fetch(url, { ...init, headers: { ...authHeaders(), ...(init?.headers as Record<string, string> | undefined) } });

export type Mark6Sekme = 'podcast' | 'ders' | 'zihin' | 'makro' | 'oyun';

interface PodcastSatir { konusmaci: 'jarvis' | 'friday'; metin: string }
interface PodcastKayit {
  id: string;
  baslik: string;
  kaynakTipi: string;
  kaynakOzet: string;
  stil: string;
  ozet: string;
  anahtarNoktalar: string[];
  diyalog: PodcastSatir[];
  tahminiSureSn: number;
  tarih: string;
}

interface Flashcard {
  id: string;
  on: string;
  arka: string;
  etiket: string;
  aralikGun: number;
  tekrarTarihi: string;
  dogru: number;
  yanlis: number;
}
interface DenemeSoru {
  id: string;
  soru: string;
  secenekler: string[];
  dogruIndex: number;
  aciklama: string;
  konu: string;
  yanlisSayisi: number;
  dogruSayisi: number;
  tekrarTarihi?: string;
}
interface DersSeti {
  id: string;
  baslik: string;
  ozet: string;
  formuller: { ad: string; formul: string; aciklama: string }[];
  kartlar: Flashcard[];
  sorular: DenemeSoru[];
}

export interface ZihinHaritasi {
  id: string;
  baslik: string;
  kok: string;
  altBaslik: string;
  dallar: {
    id: string;
    baslik: string;
    ikon: string;
    renk: string;
    not: string;
    altDallar: { id: string; baslik: string; not: string }[];
  }[];
  tarih: string;
}

interface MakroRutin {
  id: string;
  ad: string;
  ikon: string;
  tetikleyiciler: string[];
  aciklama: string;
  adimlar: { tip: string; deger?: string }[];
  yerlesik?: boolean;
  sonCalisma?: string;
}

export interface Mark6StudyosuProps {
  ilkSekme?: Mark6Sekme;
  acikZihin?: ZihinHaritasi | null;
  onMakroSonuc?: (sonuc: any) => void;
  onMesaj?: (s: string) => void;
  onKapat: () => void;
}

const dosyaBase64Oku = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('Dosya okunamadı'));
    fr.readAsDataURL(file);
  });

export function Mark6Studyosu(p: Mark6StudyosuProps) {
  const [sekme, setSekme] = useState<Mark6Sekme>(p.ilkSekme || 'podcast');

  // ==================== 1. PODCAST STATE ====================
  const [podcastler, setPodcastler] = useState<PodcastKayit[]>([]);
  const [aktifPod, setAktifPod] = useState<PodcastKayit | null>(null);
  const [podTip, setPodTip] = useState<'konu' | 'url' | 'youtube' | 'pdf'>('konu');
  const [podStil, setPodStil] = useState<'hizli' | 'derin' | 'sinav' | 'tartisma'>('hizli');
  const [podGirdi, setPodGirdi] = useState('');
  const [podDosyaAd, setPodDosyaAd] = useState('');
  const [podYukleniyor, setPodYukleniyor] = useState(false);
  const [podCalisiyor, setPodCalisiyor] = useState(false);
  const [podSatirIdx, setPodSatirIdx] = useState(-1);
  const [podHiz, setPodHiz] = useState(1.0);
  const podAudioRef = useRef<HTMLAudioElement | null>(null);
  const podDurdurRef = useRef(false);
  const podCacheRef = useRef<Map<string, string>>(new Map());

  // ==================== 2. DERS KOÇU STATE ====================
  const [dersVeri, setDersVeri] = useState<{
    setler: DersSeti[];
    istatistik: { cozulenSoru: number; dogruSoru: number; calisilanKart: number };
    bekleyenKartSayisi: number;
    yanlisSoruSayisi: number;
    bekleyenKartlar: { setId: string; setBaslik: string; kart: Flashcard }[];
    yanlisSorular: { setId: string; setBaslik: string; soru: DenemeSoru; zamaniGeldi: boolean }[];
  }>({
    setler: [],
    istatistik: { cozulenSoru: 0, dogruSoru: 0, calisilanKart: 0 },
    bekleyenKartSayisi: 0,
    yanlisSoruSayisi: 0,
    bekleyenKartlar: [],
    yanlisSorular: [],
  });
  const [aktifSetId, setAktifSetId] = useState<string>('');
  const [dersAlt, setDersAlt] = useState<'ozet' | 'kart' | 'deneme' | 'tekrar'>('ozet');
  const [dersTip, setDersTip] = useState<'konu' | 'not' | 'pdf'>('konu');
  const [dersGirdi, setDersGirdi] = useState('');
  const [dersDosyaAd, setDersDosyaAd] = useState('');
  const [dersYukleniyor, setDersYukleniyor] = useState(false);
  const [kartIdx, setKartIdx] = useState(0);
  const [kartCevrili, setKartCevrili] = useState(false);
  const [quizCevaplar, setQuizCevaplar] = useState<Record<string, number>>({});
  const [quizKalanSn, setQuizKalanSn] = useState(0);

  // ==================== 3. ZİHİN HARİTASI STATE ====================
  const [haritalar, setHaritalar] = useState<ZihinHaritasi[]>([]);
  const [aktifHarita, setAktifHarita] = useState<ZihinHaritasi | null>(p.acikZihin || null);
  const [zihinKonu, setZihinKonu] = useState('');
  const [zihinYukleniyor, setZihinYukleniyor] = useState(false);
  const [seciliDalId, setSeciliDalId] = useState<string>('');
  const [haritaZoom, setHaritaZoom] = useState(1);
  const [kalemAcik, setKalemAcik] = useState(false);
  const [kalemRenk, setKalemRenk] = useState('#38e8ff');
  const penCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ciziyorRef = useRef(false);
  const sonNoktaRef = useRef<{ x: number; y: number } | null>(null);

  // ==================== 4. MAKRO STATE ====================
  const [makrolar, setMakrolar] = useState<MakroRutin[]>([]);
  const [makroCalisiyorId, setMakroCalisiyorId] = useState('');
  const [yeniMakroAd, setYeniMakroAd] = useState('');
  const [yeniMakroUyg, setYeniMakroUyg] = useState('Samsung Notes');
  const [yeniMakroPomo, setYeniMakroPomo] = useState('25');

  // ==================== 5. OYUN & EKRAN AJANI STATE ====================
  const [ajanGorev, setAjanGorev] = useState('');
  const [ekranAnalizMod, setEkranAnalizMod] = useState<'cevir' | 'silver_palace' | 'efootball' | 'yorumla'>('silver_palace');
  const [ekranSonuc, setEkranSonuc] = useState<any>(null);
  const [ekranYukleniyor, setEkranYukleniyor] = useState(false);

  const android = (window as any).JarvisAndroid;

  useEffect(() => {
    if (p.ilkSekme) setSekme(p.ilkSekme);
  }, [p.ilkSekme]);

  useEffect(() => {
    if (p.acikZihin) {
      setAktifHarita(p.acikZihin);
      setSekme('zihin');
    }
  }, [p.acikZihin]);

  useEffect(() => {
    void apiFetch('/api/podcast').then(r => r.json()).then(j => {
      if (Array.isArray(j.podcasts)) {
        setPodcastler(j.podcasts);
        if (j.podcasts[0]) setAktifPod(prev => prev || j.podcasts[0]);
      }
    }).catch(() => {});
    void apiFetch('/api/ders').then(r => r.json()).then(j => {
      if (j.ok) {
        setDersVeri(j);
        if (j.setler?.[0]) setAktifSetId(prev => prev || j.setler[0].id);
      }
    }).catch(() => {});
    void apiFetch('/api/zihin').then(r => r.json()).then(j => {
      if (Array.isArray(j.haritalar)) {
        setHaritalar(j.haritalar);
        if (j.haritalar[0]) setAktifHarita(prev => prev || j.haritalar[0]);
      }
    }).catch(() => {});
    void apiFetch('/api/makro').then(r => r.json()).then(j => {
      if (Array.isArray(j.makrolar)) setMakrolar(j.makrolar);
    }).catch(() => {});

    return () => {
      podDurdurRef.current = true;
      if (podAudioRef.current) {
        podAudioRef.current.pause();
        podAudioRef.current = null;
      }
    };
  }, []);

  // Süreli deneme sayacı
  useEffect(() => {
    if (quizKalanSn <= 0) return;
    const t = window.setInterval(() => setQuizKalanSn(s => (s > 1 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [quizKalanSn > 0]);

  // -------------------- Podcast İşlemleri --------------------
  const podParcaUrlAl = async (satir: PodcastSatir): Promise<string | null> => {
    const k = `${satir.konusmaci}:${satir.metin}`;
    const varMi = podCacheRef.current.get(k);
    if (varMi) return varMi;
    const r = await apiFetch('/api/podcast/ses-parca', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(satir),
    });
    if (!r.ok) return null;
    const blob = await r.blob();
    const u = URL.createObjectURL(blob);
    podCacheRef.current.set(k, u);
    return u;
  };

  const podcastDurdur = () => {
    podDurdurRef.current = true;
    setPodCalisiyor(false);
    if (podAudioRef.current) {
      podAudioRef.current.pause();
      podAudioRef.current = null;
    }
  };

  const podcastOynat = async (pod: PodcastKayit, baslangic = 0) => {
    podcastDurdur();
    podDurdurRef.current = false;
    setPodCalisiyor(true);
    for (let i = baslangic; i < pod.diyalog.length; i++) {
      if (podDurdurRef.current) break;
      setPodSatirIdx(i);
      const mevcut = pod.diyalog[i];
      // Sonraki satırı paralel ön-yükle: sıfır bekleme!
      if (i + 1 < pod.diyalog.length) void podParcaUrlAl(pod.diyalog[i + 1]).catch(() => {});
      const url = await podParcaUrlAl(mevcut).catch(() => null);
      if (podDurdurRef.current) break;
      if (!url) continue;
      await new Promise<void>(resolve => {
        const a = new Audio(url);
        a.playbackRate = podHiz;
        podAudioRef.current = a;
        a.onended = () => resolve();
        a.onerror = () => resolve();
        void a.play().catch(() => resolve());
      });
    }
    setPodCalisiyor(false);
  };

  const podcastOlustur = async () => {
    if (!podGirdi.trim() || podYukleniyor) return;
    setPodYukleniyor(true);
    try {
      const r = await apiFetch('/api/podcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kaynakTipi: podTip, icerik: podGirdi, dosyaAdi: podDosyaAd, stil: podStil }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Podcast üretilemedi');
      setPodcastler(prev => [j.podcast, ...prev]);
      setAktifPod(j.podcast);
      setPodGirdi('');
      setPodDosyaAd('');
      p.onMesaj?.(`🎙️ Podcast hazır: ${j.podcast.baslik}`);
      void podcastOynat(j.podcast, 0);
    } catch (e: any) {
      p.onMesaj?.(`Podcast hatası: ${e?.message || e}`);
    } finally {
      setPodYukleniyor(false);
    }
  };

  // -------------------- Ders Koçu İşlemleri --------------------
  const aktifSet = useMemo(() => dersVeri.setler.find(s => s.id === aktifSetId) || dersVeri.setler[0] || null, [dersVeri.setler, aktifSetId]);

  const dersSetOlustur = async () => {
    if (!dersGirdi.trim() || dersYukleniyor) return;
    setDersYukleniyor(true);
    try {
      const r = await apiFetch('/api/ders/uret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kaynakTipi: dersTip, icerik: dersGirdi, dosyaAdi: dersDosyaAd }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Ders seti üretilemedi');
      setDersVeri(j);
      setAktifSetId(j.set.id);
      setDersAlt('ozet');
      setKartIdx(0);
      setKartCevrili(false);
      setQuizCevaplar({});
      setDersGirdi('');
      setDersDosyaAd('');
      p.onMesaj?.(`📚 Ders seti hazır: ${j.set.baslik}`);
    } catch (e: any) {
      p.onMesaj?.(`Ders Koçu hatası: ${e?.message || e}`);
    } finally {
      setDersYukleniyor(false);
    }
  };

  const kartPuanla = async (setId: string, kartId: string, puan: 1 | 2 | 3 | 4) => {
    const r = await apiFetch('/api/ders/kart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ setId, kartId, puan }),
    });
    const j = await r.json();
    if (j.ok) {
      setDersVeri(j);
      setKartCevrili(false);
      setKartIdx(i => i + 1);
    }
  };

  const quizCevapla = async (setId: string, soru: DenemeSoru, secIdx: number) => {
    if (quizCevaplar[soru.id] != null) return;
    setQuizCevaplar(prev => ({ ...prev, [soru.id]: secIdx }));
    const dogruMu = secIdx === soru.dogruIndex;
    const r = await apiFetch('/api/ders/soru', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ setId, soruId: soru.id, dogruMu }),
    });
    const j = await r.json();
    if (j.ok) setDersVeri(j);
  };

  // -------------------- Zihin Haritası & S-Pen Çizim --------------------
  const zihinOlustur = async () => {
    if (!zihinKonu.trim() || zihinYukleniyor) return;
    setZihinYukleniyor(true);
    try {
      const r = await apiFetch('/api/zihin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ konu: zihinKonu }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Harita oluşturulamadı');
      setHaritalar(j.haritalar || []);
      setAktifHarita(j.harita);
      setSeciliDalId(j.harita.dallar?.[0]?.id || '');
      setZihinKonu('');
      penTemizle();
      p.onMesaj?.(`🧠 Zihin haritası hazır: ${j.harita.baslik}`);
    } catch (e: any) {
      p.onMesaj?.(`Zihin haritası hatası: ${e?.message || e}`);
    } finally {
      setZihinYukleniyor(false);
    }
  };

  const zihinDalGenislet = async (dalId: string) => {
    if (!aktifHarita || zihinYukleniyor) return;
    setZihinYukleniyor(true);
    try {
      const r = await apiFetch(`/api/zihin/${aktifHarita.id}/genislet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dalId }),
      });
      const j = await r.json();
      if (j.ok && j.harita) {
        setAktifHarita(j.harita);
        setHaritalar(j.haritalar || []);
        p.onMesaj?.('✨ Dal 3 yeni alt kavramla genişletildi!');
      }
    } finally {
      setZihinYukleniyor(false);
    }
  };

  const penTemizle = () => {
    const c = penCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
  };

  const penDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!kalemAcik) return;
    const c = penCanvasRef.current;
    if (!c) return;
    if (c.width !== c.clientWidth || c.height !== c.clientHeight) {
      c.width = c.clientWidth;
      c.height = c.clientHeight;
    }
    const r = c.getBoundingClientRect();
    ciziyorRef.current = true;
    sonNoktaRef.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    c.setPointerCapture(e.pointerId);
  };

  const penMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!kalemAcik || !ciziyorRef.current || !sonNoktaRef.current) return;
    const c = penCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const r = c.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    ctx.strokeStyle = kalemRenk;
    ctx.lineWidth = e.pointerType === 'pen' ? Math.max(2, (e.pressure || 0.5) * 5) : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sonNoktaRef.current.x, sonNoktaRef.current.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    sonNoktaRef.current = { x, y };
  };

  const penUp = () => {
    ciziyorRef.current = false;
    sonNoktaRef.current = null;
  };

  const haritaPngIndir = () => {
    if (!aktifHarita) return;
    const W = 1400;
    const H = 900;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;
    const n = Math.max(1, aktifHarita.dallar.length);
    aktifHarita.dallar.forEach((d, idx) => {
      const ang = (idx / n) * Math.PI * 2 - Math.PI / 2;
      const bx = cx + Math.cos(ang) * 260;
      const by = cy + Math.sin(ang) * 220;
      ctx.strokeStyle = d.renk;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(bx, by);
      ctx.stroke();

      d.altDallar.forEach((a, j) => {
        const spread = (j - (d.altDallar.length - 1) / 2) * 0.28;
        const ax = bx + Math.cos(ang + spread) * 195;
        const ay = by + Math.sin(ang + spread) * 140;
        ctx.strokeStyle = `${d.renk}88`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ax, ay);
        ctx.stroke();
        ctx.fillStyle = '#082038';
        ctx.strokeStyle = d.renk;
        ctx.fillRect(ax - 88, ay - 16, 176, 32);
        ctx.strokeRect(ax - 88, ay - 16, 176, 32);
        ctx.fillStyle = '#e6f8ff';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(a.baslik.slice(0, 24), ax, ay + 5);
      });

      ctx.fillStyle = '#07223d';
      ctx.strokeStyle = d.renk;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx - 96, by - 22, 192, 44, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${d.ikon} ${d.baslik}`.slice(0, 22), bx, by + 5);
    });

    ctx.fillStyle = '#0369a1';
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(aktifHarita.kok.slice(0, 20), cx, cy + 6);

    if (penCanvasRef.current && penCanvasRef.current.width > 0) {
      ctx.drawImage(penCanvasRef.current, 0, 0, W, H);
    }

    const dataUrl = canvas.toDataURL('image/png');
    const dosyaAd = `jarvis-zihin-${aktifHarita.kok.replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]+/g, '_').slice(0, 28)}.png`;
    if (typeof android?.dosyaKaydet === 'function') {
      android.dosyaKaydet(dosyaAd, dataUrl.split(',')[1] || '');
    } else {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = dosyaAd;
      a.click();
    }
    p.onMesaj?.(`📸 PNG kaydedildi: ${dosyaAd}`);
  };

  // -------------------- Makro İşlemleri --------------------
  const makroTetikle = async (id: string) => {
    setMakroCalisiyorId(id);
    try {
      const r = await apiFetch('/api/makro/calistir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Makro çalıştırılamadı');
      p.onMakroSonuc?.(j);
      p.onMesaj?.(`${j.makro.ikon} ${j.makro.ad} uygulandı!`);
    } catch (e: any) {
      p.onMesaj?.(`Makro hatası: ${e?.message || e}`);
    } finally {
      setMakroCalisiyorId('');
    }
  };

  const ozelMakroEkle = async () => {
    if (!yeniMakroAd.trim()) return;
    const r = await apiFetch('/api/makro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ad: yeniMakroAd.trim(),
        ikon: '🚀',
        aciklama: `${yeniMakroPomo} dk Pomodoro + ${yeniMakroUyg} açılışı`,
        adimlar: [
          ...(Number(yeniMakroPomo) > 0 ? [{ tip: 'pomodoro', deger: yeniMakroPomo }] : []),
          ...(yeniMakroUyg.trim() ? [{ tip: 'android_uygulama', deger: yeniMakroUyg.trim() }] : []),
        ],
      }),
    });
    const j = await r.json();
    if (j.ok) {
      setMakrolar(j.makrolar || []);
      setYeniMakroAd('');
      p.onMesaj?.(`⚡ Yeni makro kaydedildi: ${j.makro.ad}`);
    }
  };

  // -------------------- Tarayıcıdan Ekran Görüntüsü Analiz Yedeği --------------------
  const gorselYukleAnalizEt = async (file: File) => {
    setEkranYukleniyor(true);
    try {
      const dataUrl = await dosyaBase64Oku(file);
      const r = await apiFetch('/api/asistan/ekran-cevir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goruntu: dataUrl, mod: ekranAnalizMod }),
      });
      const j = await r.json();
      setEkranSonuc(j);
    } finally {
      setEkranYukleniyor(false);
    }
  };

  const aktifKartlar = aktifSet?.kartlar || [];
  const mevcutKart = aktifKartlar.length ? aktifKartlar[kartIdx % aktifKartlar.length] : null;
  const seciliDal = aktifHarita?.dallar.find(d => d.id === seciliDalId) || aktifHarita?.dallar[0] || null;

  return (
    <div className="m6-backdrop" onClick={e => e.target === e.currentTarget && p.onKapat()}>
      <div className="m6-shell">
        <header className="m6-head">
          <div className="m6-title">
            <span>⚡ JARVİS MARK VI · STÜDYO &amp; EKRAN AJANI</span>
            <span className="m6-badge">v6.0 · ANDROID 17 + S-PEN</span>
          </div>
          <button className="m6-close" onClick={p.onKapat}>✕ Kapat</button>
        </header>

        <nav className="m6-tabs">
          <button className={`m6-tab${sekme === 'podcast' ? ' on' : ''}`} onClick={() => setSekme('podcast')}>🎙️ Podcast Stüdyosu</button>
          <button className={`m6-tab${sekme === 'ders' ? ' on' : ''}`} onClick={() => setSekme('ders')}>
            📚 PDF, Kart &amp; Deneme {(dersVeri.bekleyenKartSayisi + dersVeri.yanlisSoruSayisi) > 0 ? `(${dersVeri.bekleyenKartSayisi + dersVeri.yanlisSoruSayisi})` : ''}
          </button>
          <button className={`m6-tab${sekme === 'zihin' ? ' on' : ''}`} onClick={() => setSekme('zihin')}>🧠 Zihin Haritası</button>
          <button className={`m6-tab${sekme === 'makro' ? ' on' : ''}`} onClick={() => setSekme('makro')}>⚡ Makro Rutinler</button>
          <button className={`m6-tab${sekme === 'oyun' ? ' on' : ''}`} onClick={() => setSekme('oyun')}>🎮 Lens, Çeviri &amp; Oyun Ajanı</button>
        </nav>

        <div className="m6-body">
          {/* ==================== 1. PODCAST STÜDYOSU ==================== */}
          {sekme === 'podcast' && (
            <>
              <div className="m6-card">
                <h3>🎙️ Jarvis (Erkek) &amp; Friday (Kadın) · NotebookLM Tarzı Türkçe Podcast Üret</h3>
                <div className="m6-row" style={{ marginBottom: 8 }}>
                  {([
                    ['konu', '📝 Konu / Ders'],
                    ['url', '🌐 Web Linki'],
                    ['youtube', '▶️ YouTube Linki'],
                    ['pdf', '📄 PDF Yükle'],
                  ] as const).map(([k, lbl]) => (
                    <button key={k} className={`m6-chip${podTip === k ? ' on' : ''}`} onClick={() => { setPodTip(k); setPodGirdi(''); setPodDosyaAd(''); }}>
                      {lbl}
                    </button>
                  ))}
                  <span style={{ opacity: 0.4 }}>|</span>
                  {([
                    ['hizli', '⚡ Hızlı (2 dk)'],
                    ['derin', '🔬 Derin (4 dk)'],
                    ['sinav', '🎯 Sınav'],
                    ['tartisma', '⚖️ Tartışma'],
                  ] as const).map(([k, lbl]) => (
                    <button key={k} className={`m6-chip${podStil === k ? ' on' : ''}`} onClick={() => setPodStil(k)}>
                      {lbl}
                    </button>
                  ))}
                </div>

                {podTip === 'pdf' ? (
                  <div className="m6-row">
                    <input
                      type="file"
                      accept="application/pdf"
                      className="m6-input"
                      onChange={async e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setPodDosyaAd(f.name);
                        setPodGirdi(await dosyaBase64Oku(f));
                      }}
                    />
                    {podDosyaAd && <span className="m6-badge">✓ {podDosyaAd}</span>}
                  </div>
                ) : (
                  <input
                    className="m6-input"
                    style={{ width: '100%' }}
                    value={podGirdi}
                    onChange={e => setPodGirdi(e.target.value)}
                    placeholder={
                      podTip === 'youtube'
                        ? 'YouTube video linkini yapıştır…'
                        : podTip === 'url'
                        ? 'Makale veya ders sayfası URL\'sini yapıştır…'
                        : 'Örn: Kuantum fiziği, Osmanlı yükselme dönemi, Türev uygulamaları…'
                    }
                  />
                )}
                <div className="m6-row" style={{ marginTop: 10 }}>
                  <button className="m6-btn pri" disabled={podYukleniyor || !podGirdi.trim()} onClick={podcastOlustur}>
                    {podYukleniyor ? '⏳ Jarvis & Friday yayını hazırlıyor…' : '🎙️ Podcast Oluştur & Dinle'}
                  </button>
                  {podcastler.slice(0, 4).map(pod => (
                    <button key={pod.id} className={`m6-chip${aktifPod?.id === pod.id ? ' on' : ''}`} onClick={() => { podcastDurdur(); setAktifPod(pod); setPodSatirIdx(-1); }}>
                      🎧 {pod.baslik.slice(0, 26)}
                    </button>
                  ))}
                </div>
              </div>

              {aktifPod && (
                <div className="m6-card">
                  <div className="m6-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                    <div>
                      <h3 style={{ marginBottom: 2 }}>🎧 {aktifPod.baslik}</h3>
                      <div style={{ fontSize: 12, opacity: 0.78 }}>{aktifPod.ozet} · ~{Math.round(aktifPod.tahminiSureSn / 60)} dk</div>
                    </div>
                    <div className="m6-row">
                      {podCalisiyor ? (
                        <button className="m6-btn bad" onClick={podcastDurdur}>⏹ Durdur</button>
                      ) : (
                        <button className="m6-btn pri" onClick={() => void podcastOynat(aktifPod, Math.max(0, podSatirIdx))}>▶ Oynat</button>
                      )}
                      <button className="m6-btn" onClick={() => setPodHiz(h => (h === 1 ? 1.25 : h === 1.25 ? 1.5 : 1))}>{podHiz}×</button>
                      <a className="m6-btn ok" href={`/api/podcast/${aktifPod.id}/mp3`} download style={{ textDecoration: 'none' }}>⬇ MP3 İndir</a>
                    </div>
                  </div>

                  <div className="m6-hosts">
                    <div className={`m6-host jarvis${podCalisiyor && aktifPod.diyalog[podSatirIdx]?.konusmaci === 'jarvis' ? ' speaking' : ''}`}>
                      <div className="m6-orb">⚡</div>
                      <div>
                        <div style={{ fontWeight: 700, color: '#5eeeff' }}>JARVİS</div>
                        <div style={{ fontSize: 11.5, opacity: 0.75 }}>Baş Sunucu · Erkek Sesi</div>
                      </div>
                    </div>
                    <div className={`m6-host friday${podCalisiyor && aktifPod.diyalog[podSatirIdx]?.konusmaci === 'friday' ? ' speaking' : ''}`}>
                      <div className="m6-orb">✦</div>
                      <div>
                        <div style={{ fontWeight: 700, color: '#f9a8d4' }}>FRİDAY</div>
                        <div style={{ fontSize: 11.5, opacity: 0.75 }}>Ortak Sunucu · Kadın Sesi</div>
                      </div>
                    </div>
                  </div>

                  <div className="m6-script">
                    {aktifPod.diyalog.map((s, idx) => (
                      <div
                        key={idx}
                        className={`m6-line${idx === podSatirIdx ? ' on' : ''}`}
                        onClick={() => void podcastOynat(aktifPod, idx)}
                      >
                        <b className={s.konusmaci === 'friday' ? 'f' : 'j'}>
                          {s.konusmaci === 'friday' ? 'FRİDAY' : 'JARVİS'}:
                        </b>{' '}
                        {s.metin}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ==================== 2. AKILLI PDF, FLASHCARD & DENEME KOÇU ==================== */}
          {sekme === 'ders' && (
            <>
              <div className="m6-card">
                <h3>📚 PDF veya Ders Notu Yükle → Özet, Formül, Flashcard &amp; Süreli Deneme</h3>
                <div className="m6-row" style={{ marginBottom: 8 }}>
                  {([['konu', '🎯 Konu Adı'], ['not', '📝 Ders Notu Yapıştır'], ['pdf', '📄 PDF Yükle']] as const).map(([k, lbl]) => (
                    <button key={k} className={`m6-chip${dersTip === k ? ' on' : ''}`} onClick={() => { setDersTip(k); setDersGirdi(''); setDersDosyaAd(''); }}>
                      {lbl}
                    </button>
                  ))}
                  <span className="m6-badge">
                    Firestore Aralıklı Tekrar · {dersVeri.istatistik.dogruSoru}/{dersVeri.istatistik.cozulenSoru} Doğru · {dersVeri.yanlisSoruSayisi} Yanlış Defterinde
                  </span>
                </div>

                {dersTip === 'pdf' ? (
                  <div className="m6-row">
                    <input
                      type="file"
                      accept="application/pdf"
                      className="m6-input"
                      onChange={async e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setDersDosyaAd(f.name);
                        setDersGirdi(await dosyaBase64Oku(f));
                      }}
                    />
                    {dersDosyaAd && <span className="m6-badge">✓ {dersDosyaAd}</span>}
                  </div>
                ) : dersTip === 'not' ? (
                  <textarea className="m6-textarea" value={dersGirdi} onChange={e => setDersGirdi(e.target.value)} placeholder="Ders notlarını buraya yapıştır…" />
                ) : (
                  <input className="m6-input" style={{ width: '100%' }} value={dersGirdi} onChange={e => setDersGirdi(e.target.value)} placeholder="Örn: AYT Kimya Organik Bileşikler, Fizik Elektrik & Manyetizma, Tarih Kurtuluş Savaşı…" />
                )}

                <div className="m6-row" style={{ marginTop: 10 }}>
                  <button className="m6-btn pri" disabled={dersYukleniyor || !dersGirdi.trim()} onClick={dersSetOlustur}>
                    {dersYukleniyor ? '⏳ PDF/Konu analiz ediliyor…' : '✨ Ders Seti + Flashcard + Deneme Üret'}
                  </button>
                  {dersVeri.setler.map(s => (
                    <button key={s.id} className={`m6-chip${aktifSet?.id === s.id ? ' on' : ''}`} onClick={() => { setAktifSetId(s.id); setKartIdx(0); setKartCevrili(false); }}>
                      📘 {s.baslik.slice(0, 26)}
                    </button>
                  ))}
                </div>
              </div>

              {aktifSet && (
                <div className="m6-card">
                  <div className="m6-row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                    <h3 style={{ margin: 0 }}>📘 {aktifSet.baslik}</h3>
                    <div className="m6-row">
                      <button className={`m6-chip${dersAlt === 'ozet' ? ' on' : ''}`} onClick={() => setDersAlt('ozet')}>📌 Özet &amp; Formüller</button>
                      <button className={`m6-chip${dersAlt === 'kart' ? ' on' : ''}`} onClick={() => setDersAlt('kart')}>🃏 Kartlar ({aktifSet.kartlar.length})</button>
                      <button className={`m6-chip${dersAlt === 'deneme' ? ' on' : ''}`} onClick={() => { setDersAlt('deneme'); if (!quizKalanSn) setQuizKalanSn(aktifSet.sorular.length * 75); }}>
                        ⏱️ Süreli Deneme ({aktifSet.sorular.length})
                      </button>
                      <button className={`m6-chip${dersAlt === 'tekrar' ? ' on' : ''}`} onClick={() => setDersAlt('tekrar')}>
                        🔁 Yanlış Defteri ({dersVeri.yanlisSoruSayisi})
                      </button>
                    </div>
                  </div>

                  {dersAlt === 'ozet' && (
                    <>
                      <p style={{ marginTop: 0, lineHeight: 1.55 }}>{aktifSet.ozet}</p>
                      <div className="m6-grid">
                        {aktifSet.formuller.map((f, i) => (
                          <div key={i} className="m6-card" style={{ background: 'rgba(3,14,28,0.85)' }}>
                            <div style={{ color: '#fbbf24', fontWeight: 700, fontSize: 12.5 }}>{f.ad}</div>
                            <div style={{ fontSize: 16, fontWeight: 700, color: '#5eeeff', margin: '6px 0' }}>{f.formul}</div>
                            <div style={{ fontSize: 12, opacity: 0.8 }}>{f.aciklama}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {dersAlt === 'kart' && mevcutKart && (
                    <div>
                      <div className={`m6-flash${kartCevrili ? ' back' : ''}`} onClick={() => setKartCevrili(v => !v)}>
                        <span className="m6-badge">{mevcutKart.etiket} · Kart {(kartIdx % aktifKartlar.length) + 1}/{aktifKartlar.length}</span>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{kartCevrili ? mevcutKart.arka : mevcutKart.on}</div>
                        <div style={{ fontSize: 12, opacity: 0.65 }}>{kartCevrili ? 'Aşağıdan ne kadar kolay hatırladığını seç (SM-2):' : 'Cevabı görmek için karta dokun'}</div>
                      </div>
                      {kartCevrili && (
                        <div className="m6-row" style={{ justifyContent: 'center', marginTop: 12 }}>
                          <button className="m6-btn bad" onClick={() => void kartPuanla(aktifSet.id, mevcutKart.id, 1)}>❌ Bilemedim (1 gün)</button>
                          <button className="m6-btn warn" onClick={() => void kartPuanla(aktifSet.id, mevcutKart.id, 2)}>😅 Zor (2 gün)</button>
                          <button className="m6-btn pri" onClick={() => void kartPuanla(aktifSet.id, mevcutKart.id, 3)}>👍 İyi (3+ gün)</button>
                          <button className="m6-btn ok" onClick={() => void kartPuanla(aktifSet.id, mevcutKart.id, 4)}>⚡ Çok Kolay (6+ gün)</button>
                        </div>
                      )}
                    </div>
                  )}

                  {dersAlt === 'deneme' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div className="m6-row" style={{ justifyContent: 'space-between' }}>
                        <span className="m6-badge">⏱️ Kalan Süre: {Math.floor(quizKalanSn / 60)}:{String(quizKalanSn % 60).padStart(2, '0')}</span>
                        <button className="m6-btn" onClick={() => { setQuizCevaplar({}); setQuizKalanSn(aktifSet.sorular.length * 75); }}>↺ Sınavı Sıfırla</button>
                      </div>
                      {aktifSet.sorular.map((q, qi) => {
                        const secilen = quizCevaplar[q.id];
                        return (
                          <div key={q.id} className="m6-card" style={{ background: 'rgba(3,13,26,0.85)' }}>
                            <div style={{ fontWeight: 700, marginBottom: 8 }}>{qi + 1}. {q.soru}</div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {q.secenekler.map((opt, oi) => {
                                const cls =
                                  secilen == null
                                    ? ''
                                    : oi === q.dogruIndex
                                    ? ' dogru'
                                    : oi === secilen
                                    ? ' yanlis'
                                    : '';
                                return (
                                  <button key={oi} className={`m6-quiz-opt${cls}`} onClick={() => void quizCevapla(aktifSet.id, q, oi)}>
                                    <b>{String.fromCharCode(65 + oi)})</b> {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {secilen != null && (
                              <div style={{ marginTop: 8, fontSize: 12.5, color: secilen === q.dogruIndex ? '#6ee7b7' : '#fca5a5' }}>
                                {secilen === q.dogruIndex ? '✓ Doğru!' : '✕ Yanlış — Firestore Yanlış Defterine eklendi, yarın tekrar sorulacak!'} · {q.aciklama}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {dersAlt === 'tekrar' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {dersVeri.yanlisSorular.length === 0 ? (
                        <div style={{ opacity: 0.75 }}>Harika! Şu an yanlış defterinde bekleyen soru yok.</div>
                      ) : (
                        dersVeri.yanlisSorular.map(({ setId, setBaslik, soru, zamaniGeldi }) => (
                          <div key={soru.id} className="m6-card" style={{ background: 'rgba(40,12,24,0.65)', borderColor: 'rgba(248,113,113,0.4)' }}>
                            <div className="m6-row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                              <span className="m6-badge">{setBaslik} · {soru.konu}</span>
                              <span className="m6-badge">{zamaniGeldi ? '🔔 Tekrar Zamanı Geldi' : `📅 Sonraki Tekrar: ${soru.tekrarTarihi?.slice(0, 10)}`}</span>
                            </div>
                            <div style={{ fontWeight: 700, marginBottom: 6 }}>{soru.soru}</div>
                            <div style={{ fontSize: 12.5, color: '#a7f3d0' }}>Doğru Cevap: {soru.secenekler[soru.dogruIndex]} — {soru.aciklama}</div>
                            <button className="m6-btn ok" style={{ marginTop: 8 }} onClick={() => void quizCevapla(setId, soru, soru.dogruIndex)}>
                              ✓ Şimdi Kavradım (Tekrarı İlerlet)
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* ==================== 3. ETKİLEŞİMLİ ZİHİN HARİTASI + S-PEN ==================== */}
          {sekme === 'zihin' && (
            <>
              <div className="m6-card">
                <div className="m6-row">
                  <input
                    className="m6-input"
                    style={{ flex: 1, minWidth: 220 }}
                    value={zihinKonu}
                    onChange={e => setZihinKonu(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && void zihinOlustur()}
                    placeholder="Örn: Osmanlı Duraklama Dönemi, Organik Kimya Tepkimeleri, Yapay Zekâ Mimarisi…"
                  />
                  <button className="m6-btn pri" disabled={zihinYukleniyor || !zihinKonu.trim()} onClick={zihinOlustur}>
                    {zihinYukleniyor ? '⏳ Çiziliyor…' : '🧠 Zihin Haritası Çıkar'}
                  </button>
                </div>
                {haritalar.length > 0 && (
                  <div className="m6-row" style={{ marginTop: 8 }}>
                    {haritalar.slice(0, 5).map(h => (
                      <button key={h.id} className={`m6-chip${aktifHarita?.id === h.id ? ' on' : ''}`} onClick={() => { setAktifHarita(h); setSeciliDalId(h.dallar[0]?.id || ''); penTemizle(); }}>
                        🗺️ {h.baslik.slice(0, 28)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {aktifHarita && (
                <div className="m6-card">
                  <div className="m6-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>🧠 {aktifHarita.baslik}</h3>
                      <div style={{ fontSize: 12, opacity: 0.75 }}>{aktifHarita.altBaslik}</div>
                    </div>
                    <div className="m6-row">
                      <button className="m6-btn" onClick={() => setHaritaZoom(z => Math.max(0.65, +(z - 0.15).toFixed(2)))}>−</button>
                      <button className="m6-btn" onClick={() => setHaritaZoom(1)}>{Math.round(haritaZoom * 100)}%</button>
                      <button className="m6-btn" onClick={() => setHaritaZoom(z => Math.min(1.8, +(z + 0.15).toFixed(2)))}>+</button>
                      <button className={`m6-btn${kalemAcik ? ' pri' : ''}`} onClick={() => setKalemAcik(v => !v)}>
                        ✏️ S-Pen Not: {kalemAcik ? 'AÇIK' : 'KAPALI'}
                      </button>
                      {kalemAcik && (
                        <>
                          {['#38e8ff', '#fbbf24', '#f472b6', '#34d399'].map(c => (
                            <button key={c} className="m6-chip" style={{ background: c, width: 22, height: 22, padding: 0, borderColor: kalemRenk === c ? '#fff' : 'transparent' }} onClick={() => setKalemRenk(c)} />
                          ))}
                          <button className="m6-btn" onClick={penTemizle}>🧹</button>
                        </>
                      )}
                      <button className="m6-btn ok" onClick={haritaPngIndir}>📸 PNG İndir</button>
                    </div>
                  </div>

                  <div className="m6-map-wrap">
                    <svg className="m6-map-svg" viewBox="0 0 1100 620" style={{ transform: `scale(${haritaZoom})`, transformOrigin: 'center' }}>
                      {aktifHarita.dallar.map((d, i) => {
                        const ang = (i / Math.max(1, aktifHarita.dallar.length)) * Math.PI * 2 - Math.PI / 2;
                        const cx = 550;
                        const cy = 310;
                        const bx = cx + Math.cos(ang) * 205;
                        const by = cy + Math.sin(ang) * 155;
                        const secili = seciliDal?.id === d.id;
                        return (
                          <g key={d.id}>
                            <line x1={cx} y1={cy} x2={bx} y2={by} stroke={d.renk} strokeWidth={secili ? 3.5 : 2} strokeOpacity={0.85} />
                            {d.altDallar.map((a, j) => {
                              const spread = (j - (d.altDallar.length - 1) / 2) * 0.34;
                              const ax = bx + Math.cos(ang + spread) * 155;
                              const ay = by + Math.sin(ang + spread) * 105;
                              return (
                                <g key={a.id}>
                                  <line x1={bx} y1={by} x2={ax} y2={ay} stroke={d.renk} strokeWidth={1.5} strokeOpacity={0.55} />
                                  <rect x={ax - 74} y={ay - 15} width={148} height={30} rx={8} fill="#061a30" stroke={d.renk} strokeOpacity={0.7} />
                                  <text x={ax} y={ay + 4} textAnchor="middle" fill="#dcf6ff" fontSize={11.5}>{a.baslik.slice(0, 21)}</text>
                                </g>
                              );
                            })}
                            <g style={{ cursor: 'pointer' }} onClick={() => setSeciliDalId(d.id)}>
                              <rect x={bx - 82} y={by - 20} width={164} height={40} rx={12} fill={secili ? '#0c3b64' : '#08233e'} stroke={d.renk} strokeWidth={secili ? 3 : 1.8} />
                              <text x={bx} y={by + 5} textAnchor="middle" fill="#ffffff" fontSize={13} fontWeight="bold">
                                {`${d.ikon} ${d.baslik}`.slice(0, 21)}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                      <circle cx={550} cy={310} r={66} fill="#0369a1" stroke="#38e8ff" strokeWidth={3.5} />
                      <text x={550} y={315} textAnchor="middle" fill="#ffffff" fontSize={15} fontWeight="bold">
                        {aktifHarita.kok.slice(0, 18)}
                      </text>
                    </svg>
                    <canvas
                      ref={penCanvasRef}
                      className="m6-map-pen"
                      style={{ pointerEvents: kalemAcik ? 'auto' : 'none', cursor: kalemAcik ? 'crosshair' : 'default' }}
                      onPointerDown={penDown}
                      onPointerMove={penMove}
                      onPointerUp={penUp}
                    />
                  </div>

                  {seciliDal && (
                    <div className="m6-card" style={{ marginTop: 10, background: 'rgba(4,16,32,0.88)', borderColor: seciliDal.renk }}>
                      <div className="m6-row" style={{ justifyContent: 'space-between' }}>
                        <h3 style={{ margin: 0, color: seciliDal.renk }}>{seciliDal.ikon} {seciliDal.baslik}</h3>
                        <button className="m6-btn pri" disabled={zihinYukleniyor} onClick={() => void zihinDalGenislet(seciliDal.id)}>
                          ✨ AI ile Bu Dalı Genişlet (+3 Alt Dal)
                        </button>
                      </div>
                      <p style={{ margin: '6px 0 10px', fontSize: 13 }}>{seciliDal.not}</p>
                      <div className="m6-grid">
                        {seciliDal.altDallar.map(a => (
                          <div key={a.id} style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(8,28,50,0.8)', border: `1px solid ${seciliDal.renk}55` }}>
                            <div style={{ fontWeight: 700, fontSize: 12.5 }}>{a.baslik}</div>
                            <div style={{ fontSize: 12, opacity: 0.8 }}>{a.not}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* ==================== 4. TEK KOMUTLUK MAKRO RUTİNLER ==================== */}
          {sekme === 'makro' && (
            <>
              <div className="m6-grid">
                {makrolar.map(m => (
                  <div key={m.id} className="m6-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <h3>{m.ikon} {m.ad}</h3>
                      <div style={{ fontSize: 12.5, opacity: 0.85, lineHeight: 1.45 }}>{m.aciklama}</div>
                      <div style={{ marginTop: 8, fontSize: 11, opacity: 0.65 }}>
                        Sesli komut: "{m.tetikleyiciler[0]}"
                      </div>
                    </div>
                    <button className="m6-btn pri" disabled={makroCalisiyorId === m.id} onClick={() => void makroTetikle(m.id)}>
                      {makroCalisiyorId === m.id ? '⏳ Çalıştırılıyor…' : `⚡ ${m.ad} Başlat`}
                    </button>
                  </div>
                ))}
              </div>

              <div className="m6-card">
                <h3>➕ Kendi Tek Komutluk Makronu Oluştur</h3>
                <div className="m6-row">
                  <input className="m6-input" value={yeniMakroAd} onChange={e => setYeniMakroAd(e.target.value)} placeholder="Makro adı (ör. Kodlama Modu)" />
                  <input className="m6-input" value={yeniMakroUyg} onChange={e => setYeniMakroUyg(e.target.value)} placeholder="Açılacak uygulama (Samsung Notes, Spotify…)" />
                  <input className="m6-input" style={{ width: 110 }} value={yeniMakroPomo} onChange={e => setYeniMakroPomo(e.target.value)} placeholder="Pomodoro dk" />
                  <button className="m6-btn ok" onClick={ozelMakroEkle}>💾 Kaydet</button>
                </div>
              </div>
            </>
          )}

          {/* ==================== 5. JARVİS LENS, CANLI ÇEVİRİ & OYUN AJANI ==================== */}
          {sekme === 'oyun' && (
            <>
              <div className="m6-grid">
                <div className="m6-card">
                  <h3>⭕ Jarvis Lens — Daire İçine Al (S-Pen)</h3>
                  <p style={{ fontSize: 12.5, opacity: 0.85, marginTop: 0 }}>
                    Herhangi bir uygulamada ekrandaki yazıyı, grafiği veya soruyu S-Pen ile daire içine al → anında tanımla, çevir veya çöz.
                  </p>
                  <button
                    className="m6-btn pri"
                    onClick={() => {
                      if (typeof android?.lensBaslat === 'function') {
                        android.lensBaslat();
                        p.onKapat();
                      } else {
                        p.onMesaj?.('⭕ Jarvis Lens tabletten Android APK yüzen küresi veya Ana Ekran tuşuyla doğrudan çalışır.');
                      }
                    }}
                  >
                    ⭕ Jarvis Lens Başlat
                  </button>
                </div>

                <div className="m6-card">
                  <h3>🌐 Canlı Şeffaf Çeviri &amp; Altyazı</h3>
                  <p style={{ fontSize: 12.5, opacity: 0.85, marginTop: 0 }}>
                    İngilizce video, PDF veya oyun ekranındaki metinleri Türkçeye çevirip dokunmayı engellemeyen şeffaf HUD katmanıyla üstüne yazar.
                  </p>
                  <button
                    className="m6-btn pri"
                    onClick={() => {
                      if (typeof android?.canliCevirBaslat === 'function') {
                        android.canliCevirBaslat('cevir');
                        p.onKapat();
                      } else {
                        p.onMesaj?.('🌐 Yüzen Küre → "🌐 Çevir" ile herhangi bir uygulamanın üstünde açabilirsin.');
                      }
                    }}
                  >
                    🌐 Canlı Ekran Çevirisi
                  </button>
                </div>

                <div className="m6-card">
                  <h3>🕵️ Silver Palace · Dedektif &amp; Build Co-Pilot</h3>
                  <p style={{ fontSize: 12.5, opacity: 0.85, marginTop: 0 }}>
                    Sıfır ban riski (salt-okunur görüş): Kanıt Tahtası (Evidence Board) çeviri &amp; çıkarım önerisi, Reactor build koçluğu + güvenli Şehir Mülkü rutini.
                  </p>
                  <div className="m6-row">
                    <button
                      className="m6-btn pri"
                      onClick={() => {
                        if (typeof android?.canliCevirBaslat === 'function') {
                          android.canliCevirBaslat('silver_palace');
                          p.onKapat();
                        } else {
                          p.onMesaj?.('🕵️ Yüzen Küre → "🎮 Oyun" → "Silver Palace Dedektif" ile oyun üstünde anında çalışır.');
                        }
                      }}
                    >
                      🕵️ Dedektif Co-Pilot
                    </button>
                    <button
                      className="m6-btn"
                      onClick={() => {
                        if (typeof android?.oyunAjanBaslat === 'function') {
                          android.oyunAjanBaslat('silver_palace_rutin', 'Silver Palace Şehir Mülkü ve günlük menü ödüllerini topla');
                          p.onKapat();
                        } else {
                          p.onMesaj?.('Android Erişilebilirlik açıkken tablette menü rutinini çalıştırır.');
                        }
                      }}
                    >
                      🏰 Mülk Rutini
                    </button>
                  </div>
                </div>

                <div className="m6-card">
                  <h3>⚽ eFootball · AI-Maç Farm &amp; Kadro Koçu</h3>
                  <p style={{ fontSize: 12.5, opacity: 0.85, marginTop: 0 }}>
                    PvP anti-cheat riskine girmeden: Yapay Zekâ Kontrollü Maç / ödül döngüsünü döndürür ve kadro ekranında diziliş/taktik önerisi verir.
                  </p>
                  <div className="m6-row">
                    <button
                      className="m6-btn pri"
                      onClick={() => {
                        if (typeof android?.oyunAjanBaslat === 'function') {
                          android.oyunAjanBaslat('efootball_ai', 'eFootball Yapay Zekâ Kontrollü etkinlik maçını başlat, bitince ödülleri al ve sıradaki AI maça geç');
                          p.onKapat();
                        } else {
                          p.onMesaj?.('⚽ Yüzen Küre → "🎮 Oyun" → "eFootball AI-Maç" ile tablette başlat.');
                        }
                      }}
                    >
                      ⚽ AI-Maç Döngüsü
                    </button>
                    <button
                      className="m6-btn"
                      onClick={() => {
                        if (typeof android?.canliCevirBaslat === 'function') {
                          android.canliCevirBaslat('efootball');
                          p.onKapat();
                        } else {
                          p.onMesaj?.('Kadro ekranındayken Yüzen Küre → eFootball Koç\'a bas.');
                        }
                      }}
                    >
                      📋 Kadro Analizi
                    </button>
                  </div>
                </div>
              </div>

              <div className="m6-card">
                <h3>🤖 Tam Otonom Ekran &amp; Sıra Tabanlı Oyun Ajanı (25 Adıma Kadar)</h3>
                <div className="m6-row">
                  <input
                    className="m6-input"
                    style={{ flex: 1, minWidth: 240 }}
                    value={ajanGorev}
                    onChange={e => setAjanGorev(e.target.value)}
                    placeholder="Örn: Satrançta en iyi hamleleri oyna / YouTube'u aç ve lofi ders müziği başlat…"
                  />
                  <button
                    className="m6-btn pri"
                    onClick={() => {
                      const g = ajanGorev.trim() || 'Ekrandaki sıra tabanlı oyunda en iyi hamleleri sırayla oyna';
                      if (typeof android?.oyunAjanBaslat === 'function') {
                        android.oyunAjanBaslat('sira_tabanli', g);
                        p.onKapat();
                      } else {
                        p.onMesaj?.('♟️ Bu mod Android APK yüklü tablette Yüzen Küre üzerinden ekranı görerek oynar.');
                      }
                    }}
                  >
                    ♟️ Oyunu Otonom Oyna
                  </button>
                  <button
                    className="m6-btn ok"
                    onClick={() => {
                      if (!ajanGorev.trim()) return;
                      if (typeof android?.oyunAjanBaslat === 'function') {
                        android.oyunAjanBaslat('genel', ajanGorev.trim());
                        p.onKapat();
                      } else {
                        p.onMesaj?.('🤖 Android Erişilebilirlik açıkken tablet ekranında otonom çalıştırır.');
                      }
                    }}
                  >
                    🤖 Tablette Uygula
                  </button>
                </div>
              </div>

              <div className="m6-card">
                <h3>🖼️ Ekran Görüntüsü Yükleyip Test Et (Silver Palace / eFootball / Çeviri)</h3>
                <div className="m6-row">
                  {([
                    ['silver_palace', '🕵️ Silver Palace'],
                    ['efootball', '⚽ eFootball'],
                    ['cevir', '🌐 Çevir'],
                    ['yorumla', '🎮 Yorumla'],
                  ] as const).map(([k, lbl]) => (
                    <button key={k} className={`m6-chip${ekranAnalizMod === k ? ' on' : ''}`} onClick={() => setEkranAnalizMod(k)}>
                      {lbl}
                    </button>
                  ))}
                  <input
                    type="file"
                    accept="image/*"
                    className="m6-input"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) void gorselYukleAnalizEt(f);
                    }}
                  />
                </div>
                {ekranYukleniyor && <div style={{ marginTop: 8 }}>⏳ Ekran görüntüsü analiz ediliyor…</div>}
                {ekranSonuc && (
                  <div style={{ marginTop: 10, padding: 10, borderRadius: 10, background: 'rgba(3,14,28,0.85)', border: '1px solid rgba(56,232,255,0.3)' }}>
                    <div style={{ fontWeight: 700, color: '#5eeeff' }}>{ekranSonuc.baslik}</div>
                    <p style={{ margin: '6px 0' }}>{ekranSonuc.ozet}</p>
                    {Array.isArray(ekranSonuc.oneriler) && ekranSonuc.oneriler.length > 0 && (
                      <ul style={{ margin: '6px 0', paddingLeft: 18 }}>
                        {ekranSonuc.oneriler.map((o: string, i: number) => <li key={i}>{o}</li>)}
                      </ul>
                    )}
                    {Array.isArray(ekranSonuc.kutular) && ekranSonuc.kutular.length > 0 && (
                      <div style={{ fontSize: 12, opacity: 0.9 }}>
                        {ekranSonuc.kutular.map((k: any, i: number) => (
                          <div key={i}>• <b>{k.turkce}</b> {k.orijinal ? `(${k.orijinal})` : ''}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
