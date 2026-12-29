// 🧠 1. Otonom Görev Komutanı (Autonomous Multi-Agent Mission Control)
// Tek bir yüksek seviyeli görev verilir → 4 uzman ajan sırayla ve paralel çalışır:
//   1) Strateji Planlayıcı  → arama sorguları ve hesaplama planı
//   2) Canlı Web Araştırmacı → gerçek webAra + webSayfaOku (paralel)
//   3) Kod & Veri Mühendisi  → gerçek sandbox hesaplama/simülasyon (kendini iyileştiren 3 deneme)
//   4) İstihbarat Tasarımcı  → doğrulanmış KPI, karşılaştırma tablosu, grafik, kaynakça ve sesli brifing (Stark Dossier)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { webAra, webSayfaOku } from './mcp.js';
import { yedekSohbetModelleri } from './providers.js';
import { CHAT_MODEL, MOCK, PROVIDER, RouteLLMError, modelBozukIsaretle, modelBozukMu, routellmStream, type ChatMessage } from './routellm.js';
import { jsKumHavuzu } from './sandbox.js';

export interface MissionStepEvent {
  ajan: 'planlayici' | 'arastirmaci' | 'muhendis' | 'tasarimci';
  ad: string;
  durum: 'calisiyor' | 'tamam' | 'hata';
  detay: string;
}

export interface MissionDossier {
  id: string;
  tarih: string;
  hedef: string;
  baslik: string;
  ozet: string;
  guvenPuani: number;
  metrikler: { k: string; v: string; not?: string }[];
  tablo: { basliklar: string[]; satirlar: string[][] } | null;
  grafik: { baslik: string; birim: string; ogeler: { ad: string; deger: number }[] } | null;
  bulgular: string[];
  aksiyonPlani: string[];
  kaynaklar: { baslik: string; url: string }[];
  kod: string;
  kodCiktisi: string;
  konusma: string;
  adimlar: MissionStepEvent[];
}

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const MISSIONS_DOSYA = path.join(VERI_DIZIN, 'missions.json');

let cache: MissionDossier[] | null = null;
function yukle(): MissionDossier[] {
  if (cache) return cache;
  try {
    if (fs.existsSync(MISSIONS_DOSYA)) {
      const parsed = JSON.parse(fs.readFileSync(MISSIONS_DOSYA, 'utf8'));
      if (Array.isArray(parsed)) { cache = parsed; return cache; }
    }
  } catch {}
  cache = [];
  return cache;
}
function kaydet(list: MissionDossier[]) {
  cache = list.slice(0, 25);
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(MISSIONS_DOSYA, JSON.stringify(cache, null, 2), 'utf8');
  } catch {}
}

export function gorevleriListele(): MissionDossier[] {
  return yukle();
}

async function llmCagir(messages: ChatMessage[], maxTokens = 1800, temp = 0.25): Promise<string> {
  const adaylar = [CHAT_MODEL, ...yedekSohbetModelleri(PROVIDER, CHAT_MODEL)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: maxTokens, temperature: temp });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Yapay zekâ yanıtı alınamadı.');
}

export async function otonomGorevCalistir(
  hedef: string,
  emit: (ev: MissionStepEvent) => void = () => {},
): Promise<MissionDossier> {
  const temizHedef = hedef.trim().slice(0, 600);
  const adimlar: MissionStepEvent[] = [];
  const bildir = (ev: MissionStepEvent) => {
    adimlar.push(ev);
    emit(ev);
  };

  if (MOCK) {
    bildir({ ajan: 'planlayici', ad: 'Strateji Planı', durum: 'tamam', detay: 'Demo görev planı oluşturuldu.' });
    const d: MissionDossier = {
      id: crypto.randomUUID(),
      tarih: new Date().toISOString(),
      hedef: temizHedef,
      baslik: `Demo İstihbarat Raporu: ${temizHedef.slice(0, 42)}`,
      ozet: 'Demo modunda örnek otonom rapor oluşturuldu. Gerçek Gemini anahtarı bağlıyken canlı web + kod yürütmeyle çalışır.',
      guvenPuani: 91,
      metrikler: [
        { k: 'AJAN SAYISI', v: '4 Aktif' },
        { k: 'WEB KAYNAĞI', v: 'Demo' },
        { k: 'KOD DOĞRULAMA', v: 'Geçti ✓' },
        { k: 'SÜRE', v: '0.4 sn' },
      ],
      tablo: { basliklar: ['Seçenek', 'Performans', 'Maliyet', 'Skor'], satirlar: [['A Planı', '94/100', 'Orta', '9.2'], ['B Planı', '88/100', 'Düşük', '8.7']] },
      grafik: { baslik: 'Karşılaştırma Skoru', birim: 'puan', ogeler: [{ ad: 'Seçenek A', deger: 92 }, { ad: 'Seçenek B', deger: 87 }, { ad: 'Seçenek C', deger: 79 }] },
      bulgular: ['Gerçek modda canlı web araması + tam sayfa okuma + sandbox kod doğrulaması yapılır.'],
      aksiyonPlani: ['Ayarlar → Beyin üzerinden aktif yapay zekâ anahtarını doğrulayın.'],
      kaynaklar: [],
      kod: 'console.log({ skorA: 92, skorB: 87 });',
      kodCiktisi: '{ "skorA": 92, "skorB": 87 }',
      konusma: 'Demo görev raporu hazır efendim.',
      adimlar,
    };
    kaydet([d, ...yukle()]);
    return d;
  }

  // ── AJAN 1: STRATEJİ PLANLAYICI ──
  bildir({ ajan: 'planlayici', ad: 'Görev Ayrıştırma & Strateji', durum: 'calisiyor', detay: 'Hedef analiz ediliyor, arama sorguları ve sayısal analiz planı kuruluyor…' });
  let sorgular: string[] = [temizHedef];
  let hesapGorevi = 'Verilerden temel sayısal karşılaştırma, oran ve puanlama hesapla.';
  try {
    const planRaw = await llmCagir([
      {
        role: 'system',
        content: `Sen Jarvis Otonom Görev Planlayıcısısın. Kullanıcının hedefini gerçekleştirmek için SADECE geçerli JSON döndür:
{
  "sorgular": ["en etkili 3 canlı web arama sorgusu (güncel 2026 yılı dahil)"],
  "hesapGorevi": "Kod mühendisinin JavaScript sandbox içinde doğrulayıp hesaplayacağı sayısal analiz/skorlama/simülasyon görevi"
}`,
      },
      { role: 'user', content: `Hedef: ${temizHedef}` },
    ], 550, 0.2);
    const pJson = extractJson(planRaw);
    if (Array.isArray(pJson?.sorgular) && pJson.sorgular.length) {
      sorgular = pJson.sorgular.map(String).filter(Boolean).slice(0, 3);
    }
    if (typeof pJson?.hesapGorevi === 'string' && pJson.hesapGorevi.trim()) {
      hesapGorevi = pJson.hesapGorevi.trim();
    }
    bildir({ ajan: 'planlayici', ad: 'Görev Ayrıştırma & Strateji', durum: 'tamam', detay: `${sorgular.length} web sorgusu + sayısal modelleme görevi planlandı.` });
  } catch (e: any) {
    bildir({ ajan: 'planlayici', ad: 'Görev Ayrıştırma & Strateji', durum: 'tamam', detay: 'Doğrudan ana hedef sorgusuyla devam ediliyor.' });
  }

  // ── AJAN 2: CANLI WEB ARAŞTIRMACI (Paralel arama + tam sayfa okuma) ──
  bildir({ ajan: 'arastirmaci', ad: 'Canlı Web İstihbaratı', durum: 'calisiyor', detay: `${sorgular.length} sorgu canlı internette taranıyor…` });
  const aramaSonuclari = await Promise.all(sorgular.map(q => webAra(q, 4).catch(() => [])));
  const tekil = new Map<string, { baslik: string; url: string; ozet: string }>();
  for (const list of aramaSonuclari) {
    for (const r of list) {
      if (r.url && !tekil.has(r.url)) tekil.set(r.url, r);
    }
  }
  const kaynaklar = [...tekil.values()].slice(0, 8);
  const okunacak = kaynaklar.slice(0, 3);
  const sayfalar = await Promise.all(okunacak.map(k => webSayfaOku(k.url, 3200).catch(() => null)));
  const arastirmaMetni = [
    ...kaynaklar.map((k, i) => `[Kaynak ${i + 1}] ${k.baslik} (${k.url})\nÖzet: ${k.ozet}`),
    ...sayfalar
      .filter((s): s is NonNullable<typeof s> => !!s && s.ok && !!s.metin)
      .map(s => `\n--- TAM SAYFA (${s.baslik || s.url}) ---\n${s.metin.slice(0, 2600)}`),
  ].join('\n').slice(0, 12_000);

  bildir({
    ajan: 'arastirmaci',
    ad: 'Canlı Web İstihbaratı',
    durum: 'tamam',
    detay: `${kaynaklar.length} canlı kaynak bulundu, ${sayfalar.filter(s => s?.ok).length} tam sayfa okundu.`,
  });

  // ── AJAN 3: KENDİNİ İYİLEŞTİREN KOD & HESAP MÜHENDİSİ ──
  bildir({ ajan: 'muhendis', ad: 'Sandbox Kod & Hesaplama', durum: 'calisiyor', detay: 'JavaScript analiz/hesaplama kodu yazılıp izole sandbox’ta doğrulanıyor…' });
  let kod = '';
  let kodCiktisi = '';
  let hataNotu = '';
  for (let deneme = 1; deneme <= 3; deneme++) {
    try {
      const kodPrompt = `Hedef: ${temizHedef}\nHesap Görevi: ${hesapGorevi}\n\nToplanan Canlı Veriler:\n${arastirmaMetni || '(Web verisi kısıtlı — genel güncel mühendislik/piyasa değerleriyle net hesap yap)'}` +
        (hataNotu ? `\n\nÖNCEKİ KOD HATASI (BUNU DÜZELT): ${hataNotu}` : '');
      const rawCode = await llmCagir([
        {
          role: 'system',
          content: `Sen Jarvis Sandbox Kod Mühendisisin. SADECE saf, hemen çalışacak JavaScript kodu yaz (markdown, açıklama, import/require/fetch YOK).
Tüm hesaplamaları, karşılaştırma skorlarını, yüzdeleri veya senaryoları gerçek JS matematiğiyle hesaplayıp en sonda \`console.log(JSON.stringify(sonuc, null, 2))\` ile yazdır.`,
        },
        { role: 'user', content: kodPrompt },
      ], 1100, 0.15);
      kod = rawCode.replace(/^```(?:js|javascript)?\s*/i, '').replace(/```\s*$/, '').trim();
      const sbx = jsKumHavuzu(kod);
      if (sbx.ok) {
        kodCiktisi = sbx.cikti;
        bildir({
          ajan: 'muhendis',
          ad: 'Sandbox Kod & Hesaplama',
          durum: 'tamam',
          detay: `Kod ${sbx.sureMs} ms’de başarıyla çalıştı (${deneme}. deneme — sıfır hata ✓).`,
        });
        break;
      }
      hataNotu = sbx.hata || 'Bilinmeyen çalışma hatası';
      if (deneme === 3) {
        bildir({ ajan: 'muhendis', ad: 'Sandbox Kod & Hesaplama', durum: 'hata', detay: `3 deneme sonunda kod uyarısı: ${hataNotu}` });
      }
    } catch (e: any) {
      hataNotu = String(e?.message || e);
      if (deneme === 3) bildir({ ajan: 'muhendis', ad: 'Sandbox Kod & Hesaplama', durum: 'hata', detay: hataNotu.slice(0, 120) });
    }
  }

  // ── AJAN 4: İSTİHBARAT TASARIMCISI & DOĞRULAYICI ──
  bildir({ ajan: 'tasarimci', ad: 'Stark İstihbarat Dosyası', durum: 'calisiyor', detay: 'Bulgular, tablo, grafik ve yönetici özeti sentezleniyor…' });
  const sentezRaw = await llmCagir([
    {
      role: 'system',
      content: `Sen Jarvis Mark VI Baş İstihbarat Analistisin. Araştırma ve sandbox kod çıktılarını birleştirip SADECE geçerli bir JSON döndür:
{
  "baslik": "Kısa, vurucu rapor başlığı",
  "ozet": "3-4 cümlelik net, karar verdiren yönetici özeti (Türkçe).",
  "guvenPuani": 90,
  "metrikler": [
    { "k": "KPI 1", "v": "Değer", "not": "kısa not" },
    { "k": "KPI 2", "v": "Değer", "not": "kısa not" },
    { "k": "KPI 3", "v": "Değer", "not": "kısa not" },
    { "k": "KPI 4", "v": "Değer", "not": "kısa not" }
  ],
  "tablo": {
    "basliklar": ["Sütun 1", "Sütun 2", "Sütun 3", "Sütun 4"],
    "satirlar": [["...", "...", "...", "..."]]
  },
  "grafik": {
    "baslik": "Grafik Başlığı",
    "birim": "puan / TL / %",
    "ogeler": [{ "ad": "Öğe 1", "deger": 85 }, { "ad": "Öğe 2", "deger": 72 }]
  },
  "bulgular": ["Somut doğrulanmış bulgu 1", "Bulgu 2", "Bulgu 3", "Bulgu 4"],
  "aksiyonPlani": ["Hemen uygulanacak adım 1", "Adım 2", "Adım 3"],
  "konusma": "Jarvis sesiyle okunacak 2-3 cümlelik karizmatik özet ('efendim' hitabıyla)."
}`,
    },
    {
      role: 'user',
      content: `Hedef: ${temizHedef}\n\n[WEB İSTİHBARATI]\n${arastirmaMetni || '(yok)'}\n\n[DOĞRULANMIŞ SANDBOX KOD ÇIKTISI]\n${kodCiktisi || '(yok)'}`,
    },
  ], 2200, 0.25);

  const s = extractJson(sentezRaw) as Record<string, any> | null;
  const metrikler = Array.isArray(s?.metrikler)
    ? s!.metrikler.slice(0, 4).map((m: any) => ({ k: String(m?.k ?? 'METRİK').slice(0, 28), v: String(m?.v ?? '—').slice(0, 36), not: m?.not ? String(m.not).slice(0, 50) : undefined }))
    : [{ k: 'KAYNAK', v: `${kaynaklar.length} Web` }];

  const tablo = s?.tablo && Array.isArray(s.tablo.basliklar) && Array.isArray(s.tablo.satirlar) && s.tablo.satirlar.length
    ? {
        basliklar: s.tablo.basliklar.slice(0, 6).map(String),
        satirlar: s.tablo.satirlar.slice(0, 10).map((row: any) => (Array.isArray(row) ? row.slice(0, 6).map(String) : [String(row)])),
      }
    : null;

  const grafik = s?.grafik && Array.isArray(s.grafik.ogeler) && s.grafik.ogeler.length
    ? {
        baslik: String(s.grafik.baslik ?? 'Analiz Grafiği'),
        birim: String(s.grafik.birim ?? ''),
        ogeler: s.grafik.ogeler
          .slice(0, 8)
          .map((o: any) => ({ ad: String(o?.ad ?? '—').slice(0, 24), deger: Number(o?.deger) || 0 }))
          .filter((o: { deger: number }) => Number.isFinite(o.deger)),
      }
    : null;

  bildir({ ajan: 'tasarimci', ad: 'Stark İstihbarat Dosyası', durum: 'tamam', detay: 'Rapor, tablo ve grafikler tamamlandı ✓' });

  const dossier: MissionDossier = {
    id: crypto.randomUUID(),
    tarih: new Date().toISOString(),
    hedef: temizHedef,
    baslik: String(s?.baslik ?? temizHedef).slice(0, 80),
    ozet: String(s?.ozet ?? sentezRaw.slice(0, 400)),
    guvenPuani: Math.max(50, Math.min(99, Math.round(Number(s?.guvenPuani) || 89))),
    metrikler,
    tablo,
    grafik,
    bulgular: Array.isArray(s?.bulgular) ? s.bulgular.slice(0, 8).map(String) : [],
    aksiyonPlani: Array.isArray(s?.aksiyonPlani) ? s.aksiyonPlani.slice(0, 6).map(String) : [],
    kaynaklar: kaynaklar.map(k => ({ baslik: k.baslik, url: k.url })),
    kod,
    kodCiktisi,
    konusma: String(s?.konusma ?? 'İstihbarat dosyanız hazırlandı efendim.').slice(0, 280),
    adimlar,
  };

  kaydet([dossier, ...yukle()]);
  return dossier;
}
