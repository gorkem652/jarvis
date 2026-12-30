// ⚡ STARK MARK VIII — GERÇEK HAYAT, ÜRETKENLİK & OTOMASYON MOTORU
//  #6 🎙️ Canlı Ders / Toplantı Kaydedici & Not Mühendisi
//  #7 📄 Sözleşme & Belge Risk Avukatı
//  #8 💰 Kişisel Finans & Portföy Komuta Merkezi (Canlı Kurlarla Değerleme)
//  #9 ✈️ Otonom Seyahat & Haritalı Rota Mimarisi
//  #10 🏋️ Sağlık, Antrenman & Beslenme Koçu (Vision Kalori + Kamera Tekrar Kaydı)
//  #13 📡 Ağ Uptime / Ping Kontrolü
//  #15 🧩 Görsel Otomasyon Akış Motoru (Düğüm Tabanlı Zincir)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { getMarkets, getWeatherForCity } from './dashboard.js';
import { githubDurumAl, takvimGetir } from './ecosystem.js';
import { getNews } from './news.js';
import { yedekSohbetModelleri } from './providers.js';
import {
  CHAT_MODEL,
  MOCK,
  PHOTO_MODEL,
  PROVIDER,
  RouteLLMError,
  modelBozukIsaretle,
  modelBozukMu,
  routellmStream,
  type ChatMessage,
  type ContentPart,
} from './routellm.js';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

function readJson<T>(file: string, fallback: T): T {
  try {
    const p = path.join(VERI_DIZIN, file);
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')) as T;
  } catch {}
  return fallback;
}
function writeJson(file: string, data: unknown) {
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(path.join(VERI_DIZIN, file), JSON.stringify(data, null, 2), 'utf8');
  } catch {}
}

async function llm(messages: ChatMessage[], opts?: { maxTokens?: number; temp?: number; image?: boolean }): Promise<string> {
  const base = opts?.image ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [base, ...yedekSohbetModelleri(PROVIDER, base)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: opts?.maxTokens ?? 1800, temperature: opts?.temp ?? 0.25 });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Yapay zekâ yanıtı alınamadı.');
}

// ════════════════════════════════════════════════════════════════
// #6 🎙️ CANLI DERS / TOPLANTI NOT MÜHENDİSİ
// ════════════════════════════════════════════════════════════════
export async function toplantiNotuUret(baslik: string, transkript: string) {
  const t = transkript.trim().slice(0, 24_000);
  if (MOCK) {
    return {
      ok: true,
      baslik: baslik || 'Ders / Toplantı Özeti',
      ozet: 'Demo modunda kayıt özetlendi. Gerçek AI beyni bağlıyken kapsamlı özet, görevler ve sınav soruları üretilir.',
      anahtarNoktalar: ['Kayıt metni işlendi', 'Ana başlıklar çıkarıldı'],
      aksiyonlar: ['Notları gözden geçir', 'Eksik soruları tamamla'],
      sinavSorulari: ['Bu oturumdaki en kritik kavram nedir?'],
      konusma: 'Toplantı notlarınız özetlendi efendim.',
    };
  }
  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen üst düzey bir ders & toplantı not mühendisisin. Verilen canlı konuşma dökümünden tertemiz, yapılandırılmış Türkçe çalışma/toplantı raporu çıkar.\n' +
        'SADECE geçerli JSON döndür: {"baslik":"...","ozet":"3-4 cümle net yönetici özeti","anahtarNoktalar":["..."],"aksiyonlar":["..."],"sinavSorulari":["Soru 1 + kısa cevap","Soru 2 + kısa cevap","Soru 3 + kısa cevap"],"konusma":"1-2 cümle sesli özet"}',
    },
    { role: 'user', content: `Başlık: ${baslik || 'Oturum'}\n\nKonuşma Dökümü:\n${t}` },
  ], { maxTokens: 1600, temp: 0.25 });
  const p = extractJson(raw) as any;
  return {
    ok: true,
    baslik: String(p?.baslik || baslik || 'Oturum Notu').slice(0, 100),
    ozet: String(p?.ozet || raw).slice(0, 1000),
    anahtarNoktalar: Array.isArray(p?.anahtarNoktalar) ? p.anahtarNoktalar.map(String).slice(0, 10) : [],
    aksiyonlar: Array.isArray(p?.aksiyonlar) ? p.aksiyonlar.map(String).slice(0, 8) : [],
    sinavSorulari: Array.isArray(p?.sinavSorulari) ? p.sinavSorulari.map(String).slice(0, 6) : [],
    konusma: String(p?.konusma || 'Ders ve toplantı notlarınız hazır efendim.').slice(0, 260),
  };
}

// ════════════════════════════════════════════════════════════════
// #7 📄 SÖZLEŞME & BELGE RİSK AVUKATI
// ════════════════════════════════════════════════════════════════
export async function sozlesmeAnalizEt(opts: { metin?: string; imageBase64?: string }) {
  const metin = (opts.metin || '').trim().slice(0, 24_000);
  const gorselVar = typeof opts.imageBase64 === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(opts.imageBase64);
  if (MOCK) {
    return {
      ok: true,
      riskSkoru: 42,
      ozet: 'Demo belgede orta düzey dikkat edilmesi gereken hükümler tespit edildi.',
      maddeler: [
        { madde: 'Tek Taraflı Fesih / Ceza', seviye: 'kirmizi', aciklama: 'Tek taraflı yüksek cayma bedeli içeriyor olabilir.', oneri: 'Karşılıklı ve makul üst sınır ekletin.' },
        { madde: 'Otomatik Yenileme', seviye: 'sari', aciklama: 'Bildirim süresi kaçırılırsa sözleşme otomatik uzayabilir.', oneri: '15 gün önceden yazılı bildirim şartı ekleyin.' },
      ],
      degistirListesi: ['Cayma bedeline üst sınır koydurun', 'Gizli ek ücret maddelerini netleştirin'],
      konusma: 'Sözleşme incelendi efendim. İmzalamadan önce iki kritik maddeyi gözden geçirmeniz önerilir.',
    };
  }

  const userContent: string | ContentPart[] = gorselVar
    ? [
        { type: 'text', text: `Bu sözleşme/belge görüntüsünü ve varsa metni hukuki risk, gizli ceza şartı, tek taraflı yükümlülük ve tüketici/kiracı/çalışan hakları açısından incele.\n${metin}` },
        { type: 'image_url', image_url: { url: opts.imageBase64! } },
      ]
    : `Bu sözleşme/belge metnini gizli tuzaklar, yüksek cezai şartlar, tek taraflı fesih, depozito/ödeme ve sorumluluk riskleri açısından incele:\n\n${metin}`;

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen keskin gözlü bir sözleşme & belge risk analistisin (bilgilendirme amaçlı, resmi avukatlık yerine geçmez notuyla).\n' +
        'SADECE geçerli JSON döndür:\n' +
        '{"riskSkoru":0-100,"ozet":"2-3 cümle genel değerlendirme","maddeler":[{"madde":"Kısa madde başlığı","seviye":"kirmizi"|"sari"|"yesil","aciklama":"Sade Türkçe risk açıklaması","oneri":"Nasıl değiştirilmeli?"}],"degistirListesi":["İmzalamadan önce değiştir 1","..."],"konusma":"1-2 cümle sesli uyarı"}',
    },
    { role: 'user', content: userContent },
  ], { maxTokens: 1800, temp: 0.2, image: gorselVar });

  const p = extractJson(raw) as any;
  return {
    ok: true,
    riskSkoru: Math.max(0, Math.min(100, Math.round(Number(p?.riskSkoru ?? 35)))),
    ozet: String(p?.ozet || raw).slice(0, 700),
    maddeler: Array.isArray(p?.maddeler)
      ? p.maddeler.slice(0, 10).map((m: any) => ({
          madde: String(m?.madde || 'Madde'),
          seviye: m?.seviye === 'kirmizi' ? 'kirmizi' : m?.seviye === 'yesil' ? 'yesil' : 'sari',
          aciklama: String(m?.aciklama || ''),
          oneri: String(m?.oneri || ''),
        }))
      : [],
    degistirListesi: Array.isArray(p?.degistirListesi) ? p.degistirListesi.map(String).slice(0, 6) : [],
    konusma: String(p?.konusma || 'Belge risk analizi tamamlandı efendim.').slice(0, 260),
  };
}

// ════════════════════════════════════════════════════════════════
// #8 💰 KİŞİSEL FİNANS & PORTFÖY KOMUTA MERKEZİ
// ════════════════════════════════════════════════════════════════
export interface PortfolioAsset {
  id: string;
  ad: string;
  tur: 'TL' | 'USD' | 'EUR' | 'GBP' | 'ALTIN' | 'KRIPTO' | 'HISSE';
  miktar: number;
  birimFiyatTl?: number;
}
export interface FinanceTx {
  id: string;
  baslik: string;
  tip: 'gelir' | 'gider';
  tutarTl: number;
  kategori: string;
  tarih: string;
}
interface FinanceStore {
  varliklar: PortfolioAsset[];
  islemler: FinanceTx[];
  hedef: { ad: string; hedefTl: number; aylikBirikimTl: number };
}

const DEFAULT_FIN: FinanceStore = {
  varliklar: [],
  islemler: [],
  hedef: { ad: 'Teknoloji / Yatırım Hedefi', hedefTl: 250000, aylikBirikimTl: 15000 },
};

export async function finansDurumAl() {
  const s = readJson<FinanceStore>('finance.json', DEFAULT_FIN);
  const mk = await getMarkets().catch(() => null);
  const usd = mk?.items?.find(i => i.code === 'USD')?.value || 36.5;
  const eur = mk?.items?.find(i => i.code === 'EUR')?.value || 39.5;
  const gbp = mk?.items?.find(i => i.code === 'GBP')?.value || 46.2;
  const gramAltin = Math.round(usd * 88); // Yaklaşık ons/31.1035 tahmini, kullanıcı özel fiyat girebilir

  const degerli = s.varliklar.map(v => {
    const birim =
      v.tur === 'TL' ? 1
      : v.tur === 'USD' ? usd
      : v.tur === 'EUR' ? eur
      : v.tur === 'GBP' ? gbp
      : v.tur === 'ALTIN' ? (v.birimFiyatTl || gramAltin)
      : (v.birimFiyatTl || 1);
    return { ...v, guncelBirimTl: Math.round(birim * 100) / 100, toplamTl: Math.round(v.miktar * birim) };
  });

  const netDeger = degerli.reduce((a, b) => a + b.toplamTl, 0);
  const toplamGelir = s.islemler.filter(x => x.tip === 'gelir').reduce((a, b) => a + b.tutarTl, 0);
  const toplamGider = s.islemler.filter(x => x.tip === 'gider').reduce((a, b) => a + b.tutarTl, 0);
  const kalanHedef = Math.max(0, (s.hedef?.hedefTl || 0) - netDeger);
  const tahminiAy = s.hedef?.aylikBirikimTl > 0 ? Math.ceil(kalanHedef / s.hedef.aylikBirikimTl) : null;

  return {
    ok: true,
    kurlar: { USD: usd, EUR: eur, GBP: gbp, ALTIN: gramAltin },
    varliklar: degerli,
    islemler: s.islemler.slice(0, 40),
    hedef: s.hedef,
    ozet: { netDeger, toplamGelir, toplamGider, nakitAkisi: toplamGelir - toplamGider, kalanHedef, tahminiAy },
  };
}

export function finansVarlikEkle(v: Omit<PortfolioAsset, 'id'>) {
  const s = readJson<FinanceStore>('finance.json', DEFAULT_FIN);
  s.varliklar.unshift({
    id: crypto.randomUUID().slice(0, 10),
    ad: v.ad.trim().slice(0, 60) || v.tur,
    tur: v.tur,
    miktar: Number(v.miktar) || 0,
    birimFiyatTl: v.birimFiyatTl ? Number(v.birimFiyatTl) : undefined,
  });
  writeJson('finance.json', s);
}
export function finansVarlikSil(id: string) {
  const s = readJson<FinanceStore>('finance.json', DEFAULT_FIN);
  s.varliklar = s.varliklar.filter(x => x.id !== id);
  writeJson('finance.json', s);
}
export function finansIslemEkle(tx: Omit<FinanceTx, 'id' | 'tarih'>) {
  const s = readJson<FinanceStore>('finance.json', DEFAULT_FIN);
  s.islemler.unshift({
    id: crypto.randomUUID().slice(0, 10),
    baslik: tx.baslik.trim().slice(0, 80) || 'İşlem',
    tip: tx.tip === 'gelir' ? 'gelir' : 'gider',
    tutarTl: Math.max(0, Number(tx.tutarTl) || 0),
    kategori: tx.kategori.trim().slice(0, 40) || 'Genel',
    tarih: new Date().toISOString(),
  });
  writeJson('finance.json', s);
}
export function finansIslemSil(id: string) {
  const s = readJson<FinanceStore>('finance.json', DEFAULT_FIN);
  s.islemler = s.islemler.filter(x => x.id !== id);
  writeJson('finance.json', s);
}
export function finansHedefKaydet(hedef: { ad: string; hedefTl: number; aylikBirikimTl: number }) {
  const s = readJson<FinanceStore>('finance.json', DEFAULT_FIN);
  s.hedef = {
    ad: hedef.ad.trim().slice(0, 80) || 'Hedef',
    hedefTl: Math.max(0, Number(hedef.hedefTl) || 0),
    aylikBirikimTl: Math.max(0, Number(hedef.aylikBirikimTl) || 0),
  };
  writeJson('finance.json', s);
}

// ════════════════════════════════════════════════════════════════
// #9 ✈️ OTONOM SEYAHAT & HARİTALI ROTA MİMARİSİ
// ════════════════════════════════════════════════════════════════
export async function seyahatPlanla(opts: { sehir: string; gun: number; butce: string; ilgi: string }) {
  const gun = Math.max(1, Math.min(10, Number(opts.gun || 3)));
  if (MOCK) {
    return {
      ok: true,
      baslik: `${opts.sehir} ${gun} Günlük Stark Rotası`,
      ozet: 'Demo seyahat planı oluşturuldu.',
      butceDagilimi: [
        { kalem: 'Konaklama', tutar: '14.000 TL' },
        { kalem: 'Yeme-İçme', tutar: '8.500 TL' },
        { kalem: 'Ulaşım & Müze', tutar: '6.000 TL' },
      ],
      duraklar: [
        { gun: 1, saat: '09:30', ad: 'Tarihi Merkez', not: 'Sabah yürüyüşü ve kahve', lat: 41.8902, lon: 12.4922 },
        { gun: 1, saat: '14:00', ad: 'Ana Müze', not: 'Önceden bilet al', lat: 41.9029, lon: 12.4534 },
      ],
      ifadeler: ['Merhaba / Teşekkürler', 'Hesap lütfen'],
      konusma: `${opts.sehir} için ${gun} günlük seyahat rotanız hazır efendim.`,
    };
  }

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen lüks ve pratik bir küresel seyahat mimarısın. Gerçek coğrafi koordinatlı (lat/lon) saat saat rota, bütçe dağılımı ve yerel ifadeler üret.\n' +
        'SADECE geçerli JSON döndür:\n' +
        '{"baslik":"...","ozet":"2 cümle genel strateji","butceDagilimi":[{"kalem":"Konaklama","tutar":"..."},{"kalem":"Ulaşım","tutar":"..."},{"kalem":"Yeme-İçme","tutar":"..."},{"kalem":"Aktiviteler","tutar":"..."}],"duraklar":[{"gun":1,"saat":"09:30","ad":"Yer adı","not":"Kısa öneri","lat":41.89,"lon":12.49}],"ifadeler":["Yerel ifade = Türkçe anlamı"],"konusma":"1-2 cümle sesli özet"}',
    },
    { role: 'user', content: `Hedef: ${opts.sehir}\nSüre: ${gun} gün\nBütçe: ${opts.butce || 'Orta'}\nİlgi alanları: ${opts.ilgi || 'Kültür, gastronomi, manzara'}` },
  ], { maxTokens: 2000, temp: 0.35 });

  const p = extractJson(raw) as any;
  return {
    ok: true,
    baslik: String(p?.baslik || `${opts.sehir} ${gun} Günlük Plan`).slice(0, 90),
    ozet: String(p?.ozet || '').slice(0, 500),
    butceDagilimi: Array.isArray(p?.butceDagilimi) ? p.butceDagilimi.slice(0, 6) : [],
    duraklar: Array.isArray(p?.duraklar)
      ? p.duraklar.slice(0, 24).map((d: any) => ({
          gun: Number(d?.gun || 1),
          saat: String(d?.saat || '10:00'),
          ad: String(d?.ad || 'Durak'),
          not: String(d?.not || ''),
          lat: Number(d?.lat || 0),
          lon: Number(d?.lon || 0),
        }))
      : [],
    ifadeler: Array.isArray(p?.ifadeler) ? p.ifadeler.map(String).slice(0, 6) : [],
    konusma: String(p?.konusma || `${opts.sehir} rotanız hazır efendim.`).slice(0, 240),
  };
}

// ════════════════════════════════════════════════════════════════
// #10 🏋️ SAĞLIK, ANTRENMAN & BESLENME KOÇU
// ════════════════════════════════════════════════════════════════
export interface MealLog { id: string; ad: string; kcal: number; protein: number; karb: number; yag: number; not: string; tarih: string }
export interface WorkoutLog { id: string; hareket: string; tekrar: number; sureSn: number; yakilanKcal: number; tarih: string }
interface HealthStore { hedefKcal: number; ogunler: MealLog[]; antrenmanlar: WorkoutLog[] }

export function saglikDurumAl() {
  const s = readJson<HealthStore>('health.json', { hedefKcal: 2300, ogunler: [], antrenmanlar: [] });
  const bugun = new Date().toISOString().slice(0, 10);
  const bugunOgun = s.ogunler.filter(o => o.tarih.startsWith(bugun));
  const bugunAnt = s.antrenmanlar.filter(a => a.tarih.startsWith(bugun));
  return {
    ok: true,
    hedefKcal: s.hedefKcal,
    bugunKcal: bugunOgun.reduce((a, b) => a + b.kcal, 0),
    bugunProtein: bugunOgun.reduce((a, b) => a + b.protein, 0),
    bugunKarb: bugunOgun.reduce((a, b) => a + b.karb, 0),
    bugunYag: bugunOgun.reduce((a, b) => a + b.yag, 0),
    bugunYakilan: bugunAnt.reduce((a, b) => a + b.yakilanKcal, 0),
    ogunler: s.ogunler.slice(0, 25),
    antrenmanlar: s.antrenmanlar.slice(0, 25),
  };
}

export async function yemekAnalizVeEkle(opts: { metin?: string; imageBase64?: string }) {
  const gorselVar = typeof opts.imageBase64 === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(opts.imageBase64);
  let ad = (opts.metin || 'Öğün').slice(0, 60);
  let kcal = 450;
  let protein = 28;
  let karb = 42;
  let yag = 16;
  let not = 'Dengeli porsiyon.';

  if (!MOCK) {
    const content: string | ContentPart[] = gorselVar
      ? [{ type: 'text', text: `Bu yemek fotoğrafının (ve not: ${opts.metin || '-'}) kalori, protein, karbonhidrat ve yağ miktarını gerçekçi tahmin et.` }, { type: 'image_url', image_url: { url: opts.imageBase64! } }]
      : `Bu öğünün kalori, protein, karbonhidrat ve yağ değerlerini tahmin et: ${opts.metin}`;
    const raw = await llm([
      { role: 'system', content: 'Sen beslenme uzmanısın. SADECE geçerli JSON döndür: {"ad":"Yemek adı","kcal":sayi,"protein":sayi,"karb":sayi,"yag":sayi,"not":"1 kısa beslenme yorumu"}' },
      { role: 'user', content },
    ], { maxTokens: 350, temp: 0.2, image: gorselVar });
    const p = extractJson(raw) as any;
    ad = String(p?.ad || ad).slice(0, 70);
    kcal = Math.max(0, Math.round(Number(p?.kcal || 400)));
    protein = Math.max(0, Math.round(Number(p?.protein || 20)));
    karb = Math.max(0, Math.round(Number(p?.karb || 35)));
    yag = Math.max(0, Math.round(Number(p?.yag || 12)));
    not = String(p?.not || not).slice(0, 180);
  }

  const s = readJson<HealthStore>('health.json', { hedefKcal: 2300, ogunler: [], antrenmanlar: [] });
  const item: MealLog = { id: crypto.randomUUID().slice(0, 10), ad, kcal, protein, karb, yag, not, tarih: new Date().toISOString() };
  s.ogunler.unshift(item);
  writeJson('health.json', s);
  return { ok: true, ogun: item, durum: saglikDurumAl() };
}

export function antrenmanEkle(opts: { hareket: string; tekrar: number; sureSn: number }) {
  const s = readJson<HealthStore>('health.json', { hedefKcal: 2300, ogunler: [], antrenmanlar: [] });
  const tekrar = Math.max(1, Math.round(Number(opts.tekrar || 1)));
  const sureSn = Math.max(1, Math.round(Number(opts.sureSn || 30)));
  const yakilanKcal = Math.max(5, Math.round(tekrar * 0.45 + sureSn * 0.1));
  const item: WorkoutLog = {
    id: crypto.randomUUID().slice(0, 10),
    hareket: opts.hareket.trim().slice(0, 50) || 'Antrenman',
    tekrar,
    sureSn,
    yakilanKcal,
    tarih: new Date().toISOString(),
  };
  s.antrenmanlar.unshift(item);
  writeJson('health.json', s);
  return { ok: true, antrenman: item, durum: saglikDurumAl() };
}

// ════════════════════════════════════════════════════════════════
// #13 📡 AĞ UPTIME KONTROLÜ
// ════════════════════════════════════════════════════════════════
const OZEL_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|172\.(1[6-9]|2\d|3[01])\.)/i;
export async function uptimeKontrol(urls: string[]) {
  const list = urls.slice(0, 6);
  const sonuclar = await Promise.all(
    list.map(async raw => {
      let u = raw.trim();
      if (!u) return null;
      if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
      try {
        const parsed = new URL(u);
        if (OZEL_HOST.test(parsed.hostname)) return { url: u, ok: false, status: 0, ms: 0, hata: 'Yerel ağ engellendi' };
        const t0 = Date.now();
        const r = await fetch(parsed.href, { method: 'GET', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'JarvisNetRadar/1.0' } });
        return { url: parsed.href, ok: r.ok, status: r.status, ms: Date.now() - t0 };
      } catch (e: any) {
        return { url: u, ok: false, status: 0, ms: 0, hata: String(e?.message || e).slice(0, 80) };
      }
    }),
  );
  return { ok: true, sonuclar: sonuclar.filter(Boolean) };
}

// ════════════════════════════════════════════════════════════════
// #15 🧩 GÖRSEL OTOMASYON AKIŞ MOTORU (DÜĞÜM ZİNCİRİ)
// ════════════════════════════════════════════════════════════════
export type FlowBlockType = 'hava' | 'kur' | 'haber' | 'takvim' | 'github' | 'ai_ozet' | 'sesli_oku';

export interface AutomationFlow {
  id: string;
  ad: string;
  bloklar: { id: string; tip: FlowBlockType; ayar: string }[];
  sonCalisma?: string;
}

const DEFAULT_FLOWS: AutomationFlow[] = [
  {
    id: 'flow-sabah',
    ad: 'Sabah Stark Komuta Akışı',
    bloklar: [
      { id: 'b1', tip: 'hava', ayar: 'İzmir' },
      { id: 'b2', tip: 'kur', ayar: 'USD,EUR' },
      { id: 'b3', tip: 'haber', ayar: 'teknoloji' },
      { id: 'b4', tip: 'ai_ozet', ayar: 'Tek paragraf enerjik sabah özeti çıkar' },
      { id: 'b5', tip: 'sesli_oku', ayar: '' },
    ],
  },
];

export function akislariListele(): AutomationFlow[] {
  return readJson<AutomationFlow[]>('flows.json', DEFAULT_FLOWS);
}

export function akisKaydet(flow: Omit<AutomationFlow, 'id'> & { id?: string }): AutomationFlow[] {
  const list = akislariListele();
  const item: AutomationFlow = {
    id: flow.id || crypto.randomUUID().slice(0, 10),
    ad: flow.ad.trim().slice(0, 80) || 'Yeni Otomasyon Akışı',
    bloklar: (Array.isArray(flow.bloklar) ? flow.bloklar : []).slice(0, 10),
    sonCalisma: flow.sonCalisma,
  };
  const next = [item, ...list.filter(x => x.id !== item.id)].slice(0, 20);
  writeJson('flows.json', next);
  return next;
}

export function akisSil(id: string): AutomationFlow[] {
  const next = akislariListele().filter(x => x.id !== id);
  writeJson('flows.json', next);
  return next;
}

export async function akisCalistir(id: string) {
  const list = akislariListele();
  const flow = list.find(f => f.id === id);
  if (!flow) throw new Error('Otomasyon akışı bulunamadı.');

  const baglam: string[] = [];
  const adimlar: { tip: FlowBlockType; cikti: string }[] = [];
  let sesMetni = '';

  for (const b of flow.bloklar) {
    let cikti = '';
    if (b.tip === 'hava') {
      const w = await getWeatherForCity(b.ayar || 'İzmir').catch(() => null);
      cikti = w ? `${w.city}: ${Math.round(w.temp)}°C (${w.description})` : 'Hava alınamadı';
    } else if (b.tip === 'kur') {
      const m = await getMarkets().catch(() => null);
      cikti = m?.items?.map(i => `${i.code}: ${i.value.toFixed(2)} TL`).join(' · ') || 'Kur alınamadı';
    } else if (b.tip === 'haber') {
      const n = await getNews({ query: b.ayar || undefined, limit: 4 }).catch(() => null);
      cikti = n?.items?.slice(0, 3).map(h => h.title).join(' | ') || 'Haber alınamadı';
    } else if (b.tip === 'takvim') {
      const t = await takvimGetir().catch(() => null);
      cikti = t?.etkinlikler?.slice(0, 3).map(e => e.baslik).join(', ') || 'Yaklaşan etkinlik yok';
    } else if (b.tip === 'github') {
      const g = await githubDurumAl().catch(() => null);
      cikti = g?.commitler?.[0] ? `${g.repo?.ad}: ${g.commitler[0].sha} ${g.commitler[0].mesaj}` : 'GitHub verisi yok';
    } else if (b.tip === 'ai_ozet') {
      const girdi = baglam.join('\n');
      if (MOCK) {
        cikti = `Demo AI Sentezi: ${girdi.slice(0, 220)}`;
      } else {
        cikti = await llm([
          { role: 'system', content: 'Sen Jarvis otomasyon sentezleyicisisin. Önceki bloklardan gelen canlı verileri kullanıcının talimatına göre kısa, akıcı Türkçe özetle.' },
          { role: 'user', content: `Talimat: ${b.ayar || 'Kısa özet çıkar'}\n\nVeriler:\n${girdi}` },
        ], { maxTokens: 500, temp: 0.35 });
      }
    } else if (b.tip === 'sesli_oku') {
      sesMetni = baglam[baglam.length - 1] || 'Akış tamamlandı efendim.';
      cikti = 'Jarvis sesli okuma tetiklendi ✓';
    }
    baglam.push(`[${b.tip.toUpperCase()}] ${cikti}`);
    adimlar.push({ tip: b.tip, cikti });
  }

  flow.sonCalisma = new Date().toISOString();
  writeJson('flows.json', list);
  return { ok: true, flow, adimlar, sesMetni: sesMetni || baglam[baglam.length - 1] || '' };
}
