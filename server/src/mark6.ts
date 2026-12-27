// Jarvis Mark VI · Stüdyo Motoru:
// 2) 🎙️ Jarvis & Friday Podcast Stüdyosu (PDF / URL / YouTube / Konu → ikili Türkçe diyalog + çift ses MP3)
// 3) 📚 Akıllı PDF, Flashcard & Deneme Koçu (SM-2 Aralıklı Tekrar + Yanlış Defteri + Firestore)
// 4) 🧠 Etkileşimli Zihin Haritası (Mind Map) Stüdyosu (AI üretim + dal genişletme)
// 5) ⚡ Tek Komutluk Makro Rutinler (Ders Modu / Sabah Başlat / Gece Modu / Oyun Modu + Özel Makrolar)
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bulutHemenKaydet } from './bulut.js';
import { getWeatherForCity } from './dashboard.js';
import { canliFinansGetir } from './ekstralar.js';
import { dogalOtomasyonOlustur, hermesOku, hermesYaz } from './hermes.js';
import { webSayfaOku } from './mcp.js';
import { getNews } from './news.js';
import { API_KEY, CHAT_MODEL, MOCK, PROVIDER, aktifSohbetAdaylari, chatWithFallback, modelBozukIsaretle } from './routellm.js';
import { synthesize, type VoiceSel } from './tts.js';

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const PODCAST_DOSYA = path.join(DATA_DIR, 'podcasts.json');
const DERS_DOSYA = path.join(DATA_DIR, 'ders-kocu.json');
const ZIHIN_DOSYA = path.join(DATA_DIR, 'zihin-haritalari.json');
const MAKRO_DOSYA = path.join(DATA_DIR, 'makrolar.json');

function dosyaOku<T>(yol: string, varsayilan: T): T {
  try {
    return JSON.parse(fs.readFileSync(yol, 'utf8')) as T;
  } catch {
    return varsayilan;
  }
}

function dosyaYaz(yol: string, veri: unknown) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(yol, JSON.stringify(veri, null, 2));
  bulutHemenKaydet();
}

function jsonAyikla(text: string): any | null {
  if (!text) return null;
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const a = cleaned.indexOf('{');
  const b = cleaned.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(cleaned.slice(a, b + 1));
  } catch {
    return null;
  }
}

/** PDF base64 verisini aktif Gemini yerel multimodal API ile (otomatik model yedekli) doğrudan okur. */
async function geminiPdfVeyaMetinIleJson(sistem: string, kullaniciMetin: string, pdfDataUrl?: string, maxTokens = 3200): Promise<any> {
  if (MOCK) throw new Error('Yapay zekâ beyni (Gemini) aktif değil.');

  const pdfVar = typeof pdfDataUrl === 'string' && pdfDataUrl.includes('base64,');
  if (pdfVar && PROVIDER.id === 'gemini' && API_KEY) {
    const b64 = pdfDataUrl!.slice(pdfDataUrl!.indexOf('base64,') + 7).trim();
    const adaylar = aktifSohbetAdaylari();
    let sonHata = 'Gemini PDF okuma hatası';
    for (const model of adaylar) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(API_KEY)}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: sistem }] },
          contents: [
            {
              role: 'user',
              parts: [
                { inline_data: { mime_type: 'application/pdf', data: b64 } },
                { text: kullaniciMetin },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: maxTokens,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(55_000),
      });
      const text = await r.text();
      if (!r.ok) {
        sonHata = `Gemini PDF okuma hatası (${r.status}): ${text.slice(0, 180)}`;
        if (r.status === 404 || r.status === 429 || r.status === 503) {
          modelBozukIsaretle(model);
          continue;
        }
        throw new Error(sonHata);
      }
      const j = JSON.parse(text);
      const out = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('\n') || '';
      const parsed = jsonAyikla(out);
      if (!parsed) throw new Error('PDF içeriğinden yapısal JSON çıkarılamadı.');
      return parsed;
    }
    throw new Error(sonHata);
  }

  const resp = await chatWithFallback({
    model: CHAT_MODEL,
    temperature: 0.35,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: sistem },
      { role: 'user', content: kullaniciMetin },
    ],
  });
  const out = String(resp.choices?.[0]?.message?.content ?? '');
  const parsed = jsonAyikla(out);
  if (!parsed) throw new Error('Yapay zekâ yanıtı çözümlenemedi.');
  return parsed;
}

async function youtubeOzetiAl(url: string): Promise<string> {
  const m = /(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/.exec(url);
  const vid = m?.[1];
  if (!vid) return `YouTube bağlantısı: ${url}`;
  const parcalar: string[] = [`YouTube Video ID: ${vid}`, `URL: ${url}`];
  try {
    const oembed = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}&format=json`, {
      signal: AbortSignal.timeout(8000),
    });
    if (oembed.ok) {
      const j: any = await oembed.json();
      if (j.title) parcalar.push(`Başlık: ${j.title}`);
      if (j.author_name) parcalar.push(`Kanal: ${j.author_name}`);
    }
  } catch {}
  const ytKey = process.env.YOUTUBE_API_KEY || '';
  if (ytKey) {
    try {
      const r = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${vid}&key=${encodeURIComponent(ytKey)}`,
        { signal: AbortSignal.timeout(8000) },
      );
      if (r.ok) {
        const j: any = await r.json();
        const sn = j?.items?.[0]?.snippet;
        if (sn?.title) parcalar.push(`Tam Başlık: ${sn.title}`);
        if (sn?.description) parcalar.push(`Açıklama:\n${String(sn.description).slice(0, 2500)}`);
      }
    } catch {}
  }
  return parcalar.join('\n');
}

// ==================== 2. JARVİS & FRİDAY PODCAST STÜDYOSU ====================

export interface PodcastSatir {
  konusmaci: 'jarvis' | 'friday';
  metin: string;
}

export interface PodcastKayit {
  id: string;
  baslik: string;
  kaynakTipi: 'konu' | 'url' | 'youtube' | 'pdf';
  kaynakOzet: string;
  stil: 'hizli' | 'derin' | 'sinav' | 'tartisma';
  ozet: string;
  anahtarNoktalar: string[];
  diyalog: PodcastSatir[];
  tahminiSureSn: number;
  tarih: string;
}

export function podcastListele(): PodcastKayit[] {
  return dosyaOku<PodcastKayit[]>(PODCAST_DOSYA, []);
}

export function podcastAl(id: string): PodcastKayit | null {
  return podcastListele().find(p => p.id === id) || null;
}

export function podcastSil(id: string): boolean {
  const list = podcastListele();
  const next = list.filter(p => p.id !== id);
  if (next.length === list.length) return false;
  dosyaYaz(PODCAST_DOSYA, next);
  return true;
}

export async function podcastUret(girdi: {
  kaynakTipi: 'konu' | 'url' | 'youtube' | 'pdf';
  icerik: string;
  dosyaAdi?: string;
  stil?: 'hizli' | 'derin' | 'sinav' | 'tartisma';
}): Promise<PodcastKayit> {
  const stil = (['hizli', 'derin', 'sinav', 'tartisma'].includes(girdi.stil || '') ? girdi.stil : 'hizli') as PodcastKayit['stil'];
  const hedefTur = stil === 'derin' ? '14-18' : stil === 'tartisma' ? '12-16' : '10-14';
  const stilNot: Record<PodcastKayit['stil'], string> = {
    hizli: '2 dakikalık akıcı, öz, kulaklıkta dinlemesi çok keyifli sohbet.',
    derin: '3-4 dakikalık derinlemesine, örneklerle zenginleştirilmiş kapsamlı yayın.',
    sinav: 'YKS / sınav odaklı; formülleri, tuzakları ve akılda kalıcı ipuçlarını konuşarak pekiştirin.',
    tartisma: 'Jarvis mantık/risk tarafını, Friday yenilik/fırsat tarafını savunan canlı tartışma.',
  };

  let kaynakMetni = girdi.icerik.trim();
  let pdfDataUrl: string | undefined;
  let kaynakOzet = girdi.dosyaAdi || girdi.icerik.slice(0, 90);

  if (girdi.kaynakTipi === 'pdf') {
    pdfDataUrl = girdi.icerik;
    kaynakMetni = `Ekli PDF dosyasını ("${girdi.dosyaAdi || 'Ders Notu.pdf'}") baştan sona oku ve bu içeriği iki sunuculu akıcı bir Türkçe podcast bölümüne dönüştür.`;
    kaynakOzet = girdi.dosyaAdi || 'PDF Belgesi';
  } else if (girdi.kaynakTipi === 'url') {
    const sayfa = await webSayfaOku(kaynakMetni, 5500);
    kaynakOzet = sayfa.ok ? sayfa.baslik : kaynakMetni;
    kaynakMetni = sayfa.ok ? `Web Sayfası (${sayfa.baslik}):\n${sayfa.metin}` : `Web bağlantısı: ${kaynakMetni}`;
  } else if (girdi.kaynakTipi === 'youtube') {
    kaynakMetni = await youtubeOzetiAl(kaynakMetni);
    kaynakOzet = kaynakMetni.split('\n').find(l => l.startsWith('Başlık:'))?.replace('Başlık:', '').trim() || girdi.icerik.slice(0, 70);
  }

  const sistem =
    'Sen NotebookLM kalitesinde çalışan Jarvis & Friday Türkçe Podcast Yapımcısısın.\n' +
    'İki sunucu var:\n' +
    '- "jarvis" (erkek sesi): Tok, analitik, sakin, esprili, büyük resmi kuran baş sunucu.\n' +
    '- "friday" (kadın sesi): Enerjik, meraklı, dinleyici adına akıllı sorular soran ve somut örnekler veren ortak sunucu.\n' +
    `Üslup: ${stilNot[stil]}\n` +
    `Toplam ${hedefTur} doğal diyalog turu yaz. Her tur 1-3 akıcı Türkçe cümle olsun (seslendirmeye uygun; parantez içi sahne yönergesi, markdown veya yıldız KULLANMA!).\n` +
    'SADECE geçerli JSON döndür:\n' +
    '{"baslik":"Çarpıcı Türkçe Podcast Başlığı","ozet":"2 cümlelik bölüm özeti","anahtarNoktalar":["Nokta 1","Nokta 2","Nokta 3","Nokta 4"],"diyalog":[{"konusmaci":"jarvis","metin":"..."},{"konusmaci":"friday","metin":"..."}]}';

  const parsed = await geminiPdfVeyaMetinIleJson(sistem, kaynakMetni, pdfDataUrl, 3400);
  const diyalog: PodcastSatir[] = Array.isArray(parsed.diyalog)
    ? parsed.diyalog
        .filter((d: any) => d && typeof d.metin === 'string' && d.metin.trim())
        .slice(0, 22)
        .map((d: any, idx: number) => ({
          konusmaci: String(d.konusmaci || '').toLowerCase() === 'friday' ? 'friday' : idx % 2 === 1 && !d.konusmaci ? 'friday' : 'jarvis',
          metin: String(d.metin).replace(/[*_#`]/g, '').trim().slice(0, 420),
        }))
    : [];

  if (!diyalog.length) throw new Error('Podcast diyaloğu üretilemedi.');
  const toplamKar = diyalog.reduce((s, d) => s + d.metin.length, 0);
  const kayit: PodcastKayit = {
    id: randomUUID().slice(0, 10),
    baslik: String(parsed.baslik || kaynakOzet || 'Jarvis & Friday Özel Yayını').slice(0, 110),
    kaynakTipi: girdi.kaynakTipi,
    kaynakOzet: kaynakOzet.slice(0, 110),
    stil,
    ozet: String(parsed.ozet || '').slice(0, 320),
    anahtarNoktalar: Array.isArray(parsed.anahtarNoktalar) ? parsed.anahtarNoktalar.map(String).slice(0, 6) : [],
    diyalog,
    tahminiSureSn: Math.max(45, Math.round(toplamKar / 13.5)),
    tarih: new Date().toISOString(),
  };

  const liste = [kayit, ...podcastListele()].slice(0, 18);
  dosyaYaz(PODCAST_DOSYA, liste);
  return kayit;
}

export async function podcastParcaSesi(konusmaci: 'jarvis' | 'friday', metin: string): Promise<{ buf: Buffer; mime: string } | null> {
  const temiz = metin.replace(/[*_#`]/g, '').trim().slice(0, 600);
  if (!temiz) return null;
  const sel: VoiceSel =
    konusmaci === 'friday'
      ? { model: 'gemini-3.1-flash-tts-preview', voice: 'Kore', speed: 1.04 }
      : { model: 'gemini-3.1-flash-tts-preview', voice: 'Orus', speed: 1.04 };
  const s = await synthesize(temiz, sel, `podcast-${konusmaci}`, false);
  return s;
}

export async function podcastTamMp3(id: string): Promise<{ buf: Buffer; baslik: string } | null> {
  const p = podcastAl(id);
  if (!p) return null;
  const parcalar: Buffer[] = [];
  for (let i = 0; i < p.diyalog.length; i += 3) {
    const grup = p.diyalog.slice(i, i + 3);
    const sesler = await Promise.all(grup.map(g => podcastParcaSesi(g.konusmaci, g.metin).catch(() => null)));
    for (const s of sesler) {
      if (s?.buf?.length) parcalar.push(s.buf);
    }
  }
  if (!parcalar.length) return null;
  return { buf: Buffer.concat(parcalar), baslik: p.baslik };
}

// ==================== 3. AKILLI PDF, FLASHCARD & DENEME KOÇU ====================

export interface FormulKart {
  ad: string;
  formul: string;
  aciklama: string;
}

export interface Flashcard {
  id: string;
  on: string;
  arka: string;
  etiket: string;
  aralikGun: number;
  kolaylik: number;
  tekrarTarihi: string;
  dogru: number;
  yanlis: number;
}

export interface DenemeSoru {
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

export interface DersSeti {
  id: string;
  baslik: string;
  kaynakTipi: 'konu' | 'not' | 'pdf';
  ozet: string;
  formuller: FormulKart[];
  kartlar: Flashcard[];
  sorular: DenemeSoru[];
  olusturuldu: string;
}

export interface DersVerisi {
  setler: DersSeti[];
  istatistik: {
    cozulenSoru: number;
    dogruSoru: number;
    calisilanKart: number;
  };
}

function dersOku(): DersVerisi {
  return dosyaOku<DersVerisi>(DERS_DOSYA, {
    setler: [],
    istatistik: { cozulenSoru: 0, dogruSoru: 0, calisilanKart: 0 },
  });
}

function dersYaz(v: DersVerisi) {
  dosyaYaz(DERS_DOSYA, v);
}

function gunEkleIso(gun: number): string {
  const d = new Date(Date.now() + gun * 86_400_000);
  return d.toISOString();
}

export function dersDurum() {
  const v = dersOku();
  const simdi = Date.now();
  const bekleyenKartlar: Array<{ setId: string; setBaslik: string; kart: Flashcard }> = [];
  const yanlisSorular: Array<{ setId: string; setBaslik: string; soru: DenemeSoru; zamaniGeldi: boolean }> = [];

  for (const s of v.setler) {
    for (const k of s.kartlar) {
      if (new Date(k.tekrarTarihi).getTime() <= simdi) {
        bekleyenKartlar.push({ setId: s.id, setBaslik: s.baslik, kart: k });
      }
    }
    for (const q of s.sorular) {
      if (q.yanlisSayisi > 0) {
        const zamaniGeldi = !q.tekrarTarihi || new Date(q.tekrarTarihi).getTime() <= simdi;
        yanlisSorular.push({ setId: s.id, setBaslik: s.baslik, soru: q, zamaniGeldi });
      }
    }
  }

  return {
    setler: v.setler,
    istatistik: v.istatistik,
    bekleyenKartSayisi: bekleyenKartlar.length,
    yanlisSoruSayisi: yanlisSorular.length,
    bekleyenKartlar: bekleyenKartlar.slice(0, 30),
    yanlisSorular: yanlisSorular.slice(0, 30),
  };
}

export async function dersSetiUret(girdi: {
  baslik?: string;
  kaynakTipi: 'konu' | 'not' | 'pdf';
  icerik: string;
  dosyaAdi?: string;
  kartSayisi?: number;
  soruSayisi?: number;
}): Promise<DersSeti> {
  const kartN = Math.max(4, Math.min(14, Number(girdi.kartSayisi || 8)));
  const soruN = Math.max(4, Math.min(12, Number(girdi.soruSayisi || 6)));
  const pdfDataUrl = girdi.kaynakTipi === 'pdf' ? girdi.icerik : undefined;
  const userText =
    girdi.kaynakTipi === 'pdf'
      ? `Ekli ders notu/kitap PDF'ini ("${girdi.dosyaAdi || 'Ders.pdf'}") incele. ${kartN} adet flashcard, ${soruN} adet 4 şıklı deneme sorusu, önemli formüller ve özet çıkar.`
      : `Konu / Ders Notu:\n${girdi.icerik.slice(0, 8000)}\n\nBu içerikten ${kartN} adet flashcard, ${soruN} adet 4 şıklı YKS/sınav kalitesinde deneme sorusu, önemli formüller ve özet çıkar.`;

  const sistem =
    'Sen Jarvis Mark VI Akıllı Ders, Flashcard ve Deneme Koçusun (Türkiye YKS / lise / üniversite müfredatına hakim).\n' +
    'SADECE geçerli JSON döndür:\n' +
    '{\n' +
    '  "baslik": "Konu Başlığı",\n' +
    '  "ozet": "3-5 cümlelik akılda kalıcı Türkçe konu özeti",\n' +
    '  "formuller": [{"ad":"Kural/Formül Adı","formul":"Net formül veya anahtar eşitlik","aciklama":"Ne zaman kullanılır (kısa)"}],\n' +
    '  "kartlar": [{"on":"Soru / Kavram","arka":"Kısa ve net cevap","etiket":"Alt konu"}],\n' +
    '  "sorular": [{"soru":"Sınav sorusu metni","secenekler":["A şıkkı","B şıkkı","C şıkkı","D şıkkı"],"dogruIndex":0,"aciklama":"Adım adım çözüm açıklaması","konu":"Alt konu"}]\n' +
    '}';

  const parsed = await geminiPdfVeyaMetinIleJson(sistem, userText, pdfDataUrl, 3800);
  const simdiIso = new Date().toISOString();
  const set: DersSeti = {
    id: randomUUID().slice(0, 10),
    baslik: String(girdi.baslik || parsed.baslik || girdi.dosyaAdi || 'Yeni Ders Seti').slice(0, 90),
    kaynakTipi: girdi.kaynakTipi,
    ozet: String(parsed.ozet || '').slice(0, 800),
    formuller: Array.isArray(parsed.formuller)
      ? parsed.formuller.slice(0, 12).map((f: any) => ({
          ad: String(f.ad || 'Formül').slice(0, 70),
          formul: String(f.formul || '').slice(0, 160),
          aciklama: String(f.aciklama || '').slice(0, 180),
        }))
      : [],
    kartlar: Array.isArray(parsed.kartlar)
      ? parsed.kartlar.slice(0, 16).map((k: any) => ({
          id: randomUUID().slice(0, 8),
          on: String(k.on || '').slice(0, 220),
          arka: String(k.arka || '').slice(0, 320),
          etiket: String(k.etiket || 'Genel').slice(0, 40),
          aralikGun: 0,
          kolaylik: 2.5,
          tekrarTarihi: simdiIso,
          dogru: 0,
          yanlis: 0,
        }))
      : [],
    sorular: Array.isArray(parsed.sorular)
      ? parsed.sorular.slice(0, 14).map((q: any) => ({
          id: randomUUID().slice(0, 8),
          soru: String(q.soru || '').slice(0, 420),
          secenekler: Array.isArray(q.secenekler) ? q.secenekler.map(String).slice(0, 5) : ['A', 'B', 'C', 'D'],
          dogruIndex: Math.max(0, Math.min(4, Number(q.dogruIndex) || 0)),
          aciklama: String(q.aciklama || '').slice(0, 420),
          konu: String(q.konu || 'Genel').slice(0, 50),
          yanlisSayisi: 0,
          dogruSayisi: 0,
        }))
      : [],
    olusturuldu: simdiIso,
  };

  const v = dersOku();
  v.setler = [set, ...v.setler].slice(0, 20);
  dersYaz(v);
  return set;
}

export function dersSetiSil(id: string): boolean {
  const v = dersOku();
  const onceki = v.setler.length;
  v.setler = v.setler.filter(s => s.id !== id);
  if (v.setler.length === onceki) return false;
  dersYaz(v);
  return true;
}

/** SM-2 Aralıklı Tekrar değerlendirmesi (1=Bilemedim, 2=Zor, 3=İyi, 4=Kolay) */
export function kartDegerlendir(setId: string, kartId: string, puan: 1 | 2 | 3 | 4) {
  const v = dersOku();
  const set = v.setler.find(s => s.id === setId);
  const kart = set?.kartlar.find(k => k.id === kartId);
  if (!kart) return null;

  if (puan === 1) {
    kart.yanlis++;
    kart.aralikGun = 1;
    kart.kolaylik = Math.max(1.3, kart.kolaylik - 0.25);
  } else if (puan === 2) {
    kart.dogru++;
    kart.aralikGun = Math.max(1, Math.round((kart.aralikGun || 1) * 1.3));
    kart.kolaylik = Math.max(1.4, kart.kolaylik - 0.1);
  } else if (puan === 3) {
    kart.dogru++;
    kart.aralikGun = kart.aralikGun <= 1 ? 3 : Math.round(kart.aralikGun * kart.kolaylik);
  } else {
    kart.dogru++;
    kart.aralikGun = kart.aralikGun <= 1 ? 6 : Math.round(kart.aralikGun * (kart.kolaylik + 0.35));
    kart.kolaylik = Math.min(3.2, kart.kolaylik + 0.15);
  }
  kart.tekrarTarihi = gunEkleIso(kart.aralikGun);
  v.istatistik.calisilanKart++;
  dersYaz(v);
  return kart;
}

/** Deneme sorusu cevabı kaydeder; yanlışsa aralıklı tekrar tarihine (Firestore Yanlış Defteri) atar. */
export function soruCevapKaydet(setId: string, soruId: string, dogruMu: boolean) {
  const v = dersOku();
  const set = v.setler.find(s => s.id === setId);
  const soru = set?.sorular.find(q => q.id === soruId);
  if (!soru) return null;

  v.istatistik.cozulenSoru++;
  if (dogruMu) {
    v.istatistik.dogruSoru++;
    soru.dogruSayisi++;
    if (soru.yanlisSayisi > 0) {
      // Yanlış defterinde tekrar doğru yaptıysa aralığı uzat (3 gün -> 7 gün -> temizle)
      if (soru.dogruSayisi >= 2) {
        soru.yanlisSayisi = 0;
        soru.tekrarTarihi = undefined;
      } else {
        soru.tekrarTarihi = gunEkleIso(4);
      }
    }
  } else {
    soru.yanlisSayisi++;
    soru.tekrarTarihi = gunEkleIso(1); // Yarın tekrar karşına çıkar!
  }
  dersYaz(v);
  return soru;
}

// ==================== 4. ETKİLEŞİMLİ ZİHİN HARİTASI (MİND MAP) STÜDYOSU ====================

export interface ZihinAltDal {
  id: string;
  baslik: string;
  not: string;
}

export interface ZihinDal {
  id: string;
  baslik: string;
  ikon: string;
  renk: string;
  not: string;
  altDallar: ZihinAltDal[];
}

export interface ZihinHaritasi {
  id: string;
  baslik: string;
  kok: string;
  altBaslik: string;
  dallar: ZihinDal[];
  tarih: string;
}

const HUD_RENKLER = ['#38e8ff', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#60a5fa'];

export function zihinListele(): ZihinHaritasi[] {
  return dosyaOku<ZihinHaritasi[]>(ZIHIN_DOSYA, []);
}

export function zihinSil(id: string): boolean {
  const list = zihinListele();
  const next = list.filter(h => h.id !== id);
  if (next.length === list.length) return false;
  dosyaYaz(ZIHIN_DOSYA, next);
  return true;
}

export async function zihinHaritasiUret(konu: string): Promise<ZihinHaritasi> {
  const sistem =
    'Sen Jarvis Mark VI Zihin Haritası & Diyagram Mimarısın. Verilen konu için öğrenmesi çok kolay, net, hiyerarşik bir Türkçe zihin haritası üret.\n' +
    'Tam olarak 5 veya 6 ana dal, her ana dalın altında 3-4 kısa ve vurucu alt dal oluştur.\n' +
    'SADECE geçerli JSON döndür:\n' +
    '{\n' +
    '  "baslik": "Harita Başlığı",\n' +
    '  "kok": "Merkez Kavram (2-4 kelime)",\n' +
    '  "altBaslik": "Tek satırlık özet",\n' +
    '  "dallar": [\n' +
    '    {\n' +
    '      "baslik": "Ana Dal (2-4 kelime)",\n' +
    '      "ikon": "tek emoji",\n' +
    '      "not": "Bu dalın 1-2 cümlelik açıklaması",\n' +
    '      "altDallar": [{"baslik": "Alt kavram", "not": "Kısa açıklama veya formül"}]\n' +
    '    }\n' +
    '  ]\n' +
    '}';

  const parsed = await geminiPdfVeyaMetinIleJson(sistem, `Konu: ${konu.slice(0, 400)}`, undefined, 2600);
  const dallar: ZihinDal[] = Array.isArray(parsed.dallar)
    ? parsed.dallar.slice(0, 7).map((d: any, i: number) => ({
        id: `d_${i + 1}_${randomUUID().slice(0, 4)}`,
        baslik: String(d.baslik || `Dal ${i + 1}`).slice(0, 50),
        ikon: String(d.ikon || '⚡').slice(0, 4),
        renk: HUD_RENKLER[i % HUD_RENKLER.length],
        not: String(d.not || '').slice(0, 260),
        altDallar: Array.isArray(d.altDallar)
          ? d.altDallar.slice(0, 6).map((a: any, j: number) => ({
              id: `a_${i + 1}_${j + 1}_${randomUUID().slice(0, 4)}`,
              baslik: String(a.baslik || '').slice(0, 55),
              not: String(a.not || '').slice(0, 220),
            }))
          : [],
      }))
    : [];

  if (!dallar.length) throw new Error('Zihin haritası dalları oluşturulamadı.');
  const harita: ZihinHaritasi = {
    id: randomUUID().slice(0, 10),
    baslik: String(parsed.baslik || konu).slice(0, 80),
    kok: String(parsed.kok || konu).slice(0, 45),
    altBaslik: String(parsed.altBaslik || '').slice(0, 140),
    dallar,
    tarih: new Date().toISOString(),
  };

  dosyaYaz(ZIHIN_DOSYA, [harita, ...zihinListele()].slice(0, 20));
  return harita;
}

export async function zihinDaliGenislet(haritaId: string, dalId: string): Promise<ZihinHaritasi | null> {
  const list = zihinListele();
  const h = list.find(x => x.id === haritaId);
  const dal = h?.dallar.find(d => d.id === dalId);
  if (!h || !dal) return null;

  const parsed = await geminiPdfVeyaMetinIleJson(
    'Sen Jarvis Mark VI Zihin Haritası Uzmanısın. Verilen ana dal için mevcut alt dallara ek olarak 3 yeni, daha derin alt kavram/örnek üret. SADECE JSON döndür: {"yeniAltDallar":[{"baslik":"...","not":"..."}]}',
    `Harita: ${h.kok} · Ana Dal: ${dal.baslik} (${dal.not}) · Mevcut alt dallar: ${dal.altDallar.map(a => a.baslik).join(', ')}`,
    undefined,
    900,
  );
  const yeniler = Array.isArray(parsed.yeniAltDallar) ? parsed.yeniAltDallar : [];
  for (const y of yeniler.slice(0, 3)) {
    if (y?.baslik) {
      dal.altDallar.push({
        id: `a_${randomUUID().slice(0, 6)}`,
        baslik: String(y.baslik).slice(0, 55),
        not: String(y.not || '').slice(0, 220),
      });
    }
  }
  dosyaYaz(ZIHIN_DOSYA, list);
  return h;
}

// ==================== 5. TEK KOMUTLUK MAKRO RUTİNLER ====================

export interface MakroAdim {
  tip:
    | 'hermes_profil'
    | 'pomodoro'
    | 'android_uygulama'
    | 'brifing'
    | 'muzik'
    | 'stand_modu'
    | 'sabah_otomasyon'
    | 'kure_ac'
    | 'mesaj';
  deger?: string;
}

export interface MakroRutin {
  id: string;
  ad: string;
  ikon: string;
  tetikleyiciler: string[];
  aciklama: string;
  adimlar: MakroAdim[];
  yerlesik?: boolean;
  sonCalisma?: string;
}

const VARSAYILAN_MAKROLAR: MakroRutin[] = [
  {
    id: 'ders_modu',
    ad: 'Ders Modu',
    ikon: '📚',
    tetikleyiciler: ['ders modu', 'ders modunu aç', 'ders çalışacağım', 'çalışma modu'],
    aciklama: 'Hermes\'i YKS/Ders profiline alır, 25 dk Pomodoro başlatır, tablette Samsung Notes\'u açar.',
    adimlar: [
      { tip: 'hermes_profil', deger: 'yks' },
      { tip: 'pomodoro', deger: '25' },
      { tip: 'android_uygulama', deger: 'Samsung Notes' },
    ],
    yerlesik: true,
  },
  {
    id: 'sabah_baslat',
    ad: 'Sabah Başlat',
    ikon: '☀️',
    tetikleyiciler: ['sabah başlat', 'sabah modu', 'güne başla', 'günaydın modu'],
    aciklama: 'Canlı hava durumu + piyasa + 3 maddelik gündem brifingini sesli okur ve müziğini açar.',
    adimlar: [
      { tip: 'brifing', deger: '3' },
      { tip: 'muzik', deger: 'Spotify' },
    ],
    yerlesik: true,
  },
  {
    id: 'gece_modu',
    ad: 'Gece Modu',
    ikon: '🌙',
    tetikleyiciler: ['gece modu', 'gece moduna geç', 'iyi geceler modu', 'uyku modu'],
    aciklama: 'Başucu Stand Modu\'na geçer ve ertesi sabah 08:00 için otomatik sabah brifingini kurar.',
    adimlar: [
      { tip: 'sabah_otomasyon', deger: '08:00' },
      { tip: 'stand_modu', deger: '1' },
    ],
    yerlesik: true,
  },
  {
    id: 'oyun_modu',
    ad: 'Oyun & Co-Pilot Modu',
    ikon: '🎮',
    tetikleyiciler: ['oyun modu', 'oyun modunu aç', 'efootball modu', 'silver palace modu'],
    aciklama: 'Yüzen Jarvis Küresi + Canlı Çeviri / Oyun Co-Pilotunu aktifleştirir.',
    adimlar: [
      { tip: 'hermes_profil', deger: 'genel' },
      { tip: 'kure_ac', deger: '1' },
    ],
    yerlesik: true,
  },
];

export function makrolariListele(): MakroRutin[] {
  const kayitli = dosyaOku<MakroRutin[]>(MAKRO_DOSYA, []);
  if (!kayitli.length) {
    dosyaYaz(MAKRO_DOSYA, VARSAYILAN_MAKROLAR);
    return VARSAYILAN_MAKROLAR;
  }
  const mevcutIds = new Set(kayitli.map(m => m.id));
  const eksik = VARSAYILAN_MAKROLAR.filter(v => !mevcutIds.has(v.id));
  if (eksik.length) {
    const birlesik = [...kayitli, ...eksik];
    dosyaYaz(MAKRO_DOSYA, birlesik);
    return birlesik;
  }
  return kayitli;
}

export function makroKaydet(m: Omit<MakroRutin, 'id'> & { id?: string }): MakroRutin {
  const list = makrolariListele();
  const id = m.id?.trim() || `makro_${randomUUID().slice(0, 6)}`;
  const yeni: MakroRutin = {
    id,
    ad: String(m.ad || 'Özel Makro').slice(0, 50),
    ikon: String(m.ikon || '⚡').slice(0, 4),
    tetikleyiciler: Array.isArray(m.tetikleyiciler) && m.tetikleyiciler.length ? m.tetikleyiciler.map(String) : [String(m.ad || '').toLowerCase()],
    aciklama: String(m.aciklama || '').slice(0, 200),
    adimlar: Array.isArray(m.adimlar) ? m.adimlar.slice(0, 8) : [],
    yerlesik: false,
  };
  const idx = list.findIndex(x => x.id === id);
  if (idx >= 0) list[idx] = { ...list[idx], ...yeni };
  else list.push(yeni);
  dosyaYaz(MAKRO_DOSYA, list);
  return yeni;
}

export function makroSil(id: string): boolean {
  const list = makrolariListele();
  const hedef = list.find(m => m.id === id);
  if (!hedef || hedef.yerlesik) return false;
  dosyaYaz(MAKRO_DOSYA, list.filter(m => m.id !== id));
  return true;
}

export interface MakroCalismaSonuc {
  ok: boolean;
  makro: MakroRutin;
  uygulananlar: string[];
  sesMetni: string;
  brifingMetni?: string;
  istemciAksiyonlar: {
    pomodoroDk?: number;
    androidUygulama?: string;
    standModu?: boolean;
    kureyiAc?: boolean;
    muzikUygulama?: string;
  };
}

export async function makroCalistir(idVeyaAd: string): Promise<MakroCalismaSonuc> {
  const list = makrolariListele();
  const low = idVeyaAd.trim().toLocaleLowerCase('tr');
  const makro =
    list.find(m => m.id === idVeyaAd) ||
    list.find(m => m.ad.toLocaleLowerCase('tr') === low) ||
    list.find(m => m.tetikleyiciler.some(t => low.includes(t.toLocaleLowerCase('tr'))));

  if (!makro) {
    throw new Error(`"${idVeyaAd}" ile eşleşen makro bulunamadı.`);
  }

  const uygulananlar: string[] = [];
  const istemciAksiyonlar: MakroCalismaSonuc['istemciAksiyonlar'] = {};
  let brifingMetni = '';

  for (const adim of makro.adimlar) {
    if (adim.tip === 'hermes_profil') {
      const hv = hermesOku();
      const hedef = hv.profiller.find(p => p.id === adim.deger || p.ad.toLocaleLowerCase('tr').includes((adim.deger || '').toLocaleLowerCase('tr')));
      if (hedef) {
        hv.aktifProfilId = hedef.id;
        hermesYaz(hv);
        uygulananlar.push(`Hermes profili → ${hedef.ad}`);
      }
    } else if (adim.tip === 'pomodoro') {
      const dk = Math.max(5, Math.min(90, Number(adim.deger || 25)));
      istemciAksiyonlar.pomodoroDk = dk;
      uygulananlar.push(`${dk} dk Pomodoro sayacı başlatıldı`);
    } else if (adim.tip === 'android_uygulama' && adim.deger) {
      istemciAksiyonlar.androidUygulama = adim.deger;
      uygulananlar.push(`Uygulama açılıyor: ${adim.deger}`);
    } else if (adim.tip === 'stand_modu') {
      istemciAksiyonlar.standModu = true;
      uygulananlar.push('Başucu Stand Modu açıldı');
    } else if (adim.tip === 'kure_ac') {
      istemciAksiyonlar.kureyiAc = true;
      uygulananlar.push('Yüzen Jarvis Küresi aktifleştirildi');
    } else if (adim.tip === 'muzik') {
      istemciAksiyonlar.muzikUygulama = adim.deger || 'Spotify';
      uygulananlar.push(`Müzik başlatılıyor (${istemciAksiyonlar.muzikUygulama})`);
    } else if (adim.tip === 'sabah_otomasyon') {
      const saat = adim.deger || '08:00';
      const hv = hermesOku();
      const varMi = hv.otomasyonlar.some(o => o.ad.toLowerCase().includes('sabah brifing'));
      if (!varMi) {
        await dogalOtomasyonOlustur(`Her sabah ${saat} hava durumu, piyasa ve 3 maddelik gündem brifingi hazırla`).catch(() => {});
      }
      uygulananlar.push(`Yarın ${saat} sabah brifingi otomasyonu kuruldu`);
    } else if (adim.tip === 'brifing') {
      const [hava, haber, piyasa] = await Promise.all([
        getWeatherForCity().catch(() => null),
        getNews({ limit: 3 }).catch(() => null),
        canliFinansGetir().catch(() => ({ kalemler: [] as any[], guncelleme: '' })),
      ]);
      const parcalar: string[] = [];
      if (hava) parcalar.push(`${hava.city} ${Math.round(hava.temp)} derece, ${hava.description}.`);
      const kurlar = (piyasa?.kalemler || [])
        .slice(0, 3)
        .map((k: any) => `${k.ad} ${k.fiyat}`)
        .join(', ');
      if (kurlar) parcalar.push(`Piyasalarda ${kurlar}.`);
      const basliklar = (haber?.items || []).slice(0, 3).map((h: any, i: number) => `${i + 1}. ${h.title}`);
      if (basliklar.length) parcalar.push(`Gündemde öne çıkanlar: ${basliklar.join(' ')}`);
      brifingMetni = parcalar.join(' ') || 'Günaydın efendim, sistemleriniz hazır.';
      uygulananlar.push('Canlı hava + piyasa + 3 maddelik gündem brifingi alındı');
    }
  }

  makro.sonCalisma = new Date().toISOString();
  dosyaYaz(MAKRO_DOSYA, list);

  const sesMetni =
    brifingMetni ||
    `${makro.ad} aktif efendim. ${uygulananlar.slice(0, 3).join(', ')}.`;

  return {
    ok: true,
    makro,
    uygulananlar,
    sesMetni,
    brifingMetni: brifingMetni || undefined,
    istemciAksiyonlar,
  };
}
