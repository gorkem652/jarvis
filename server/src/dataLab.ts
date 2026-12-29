// ⚡ 4. Kendi Kendini İyileştiren Mühendislik & Veri Analiz Motoru (Self-Healing Data Lab)
// CSV, JSON, metin, kod veya fotoğraf/fatura/tablo görüntüsü alır → gerçek JS/Python analiz kodu yazar →
// sandbox'ta çalıştırır → hata alırsa 3 tura kadar KENDİ KODUNU ONARIR → doğrulanmış KPI, grafik, tablo ve What-If senaryoları üretir!
import { extractJson } from './agent.js';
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
import { kumHavuzuCalistir, type SandboxDil } from './sandbox.js';

export interface DataLabResult {
  baslik: string;
  ozet: string;
  dil: SandboxDil;
  iyilestirmeSayisi: number;
  kpi: { k: string; v: string }[];
  grafik: { baslik: string; tip: 'bar' | 'line'; birim: string; ogeler: { ad: string; deger: number }[] } | null;
  tablo: { basliklar: string[]; satirlar: string[][] } | null;
  kod: string;
  cikti: string;
  senaryolar: string[];
  konusma: string;
}

async function llm(messages: ChatMessage[], image = false, maxTokens = 1900): Promise<string> {
  const base = image ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [base, ...yedekSohbetModelleri(PROVIDER, base)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: maxTokens, temperature: 0.15 });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Analiz yanıtı alınamadı.');
}

export async function veriAnalizEt(opts: {
  soru: string;
  veriMetni?: string;
  dosyaAdi?: string;
  imageBase64?: string;
  dil?: SandboxDil;
}): Promise<DataLabResult> {
  const dil: SandboxDil = opts.dil === 'python' ? 'python' : 'js';
  const soru = (opts.soru || 'Bu veriyi kapsamlı analiz et, temel metrikleri ve grafikleri hesapla.').trim().slice(0, 700);

  if (MOCK) {
    return {
      baslik: 'Demo Veri & Mühendislik Analizi',
      ozet: 'Demo modunda örnek hesaplama çalıştırıldı. Gerçek beyin bağlıyken yüklediğiniz veriler sandbox içinde gerçek kodla analiz edilir.',
      dil,
      iyilestirmeSayisi: 0,
      kpi: [
        { k: 'TOPLAM', v: '142.500 TL' },
        { k: 'ORTALAMA', v: '23.750 TL' },
        { k: 'BÜYÜME', v: '+%18.4' },
        { k: 'DOĞRULAMA', v: 'Sandbox ✓' },
      ],
      grafik: { baslik: 'Aylık Dağılım (Demo)', tip: 'bar', birim: 'TL', ogeler: [{ ad: 'Oca', deger: 18500 }, { ad: 'Şub', deger: 21200 }, { ad: 'Mar', deger: 24800 }, { ad: 'Nis', deger: 28900 }] },
      tablo: { basliklar: ['Kalem', 'Değer', 'Pay'], satirlar: [['A Kalemi', '62.000', '%43.5'], ['B Kalemi', '48.500', '%34.0'], ['C Kalemi', '32.000', '%22.5']] },
      kod: 'const vals = [18500, 21200, 24800, 28900];\nconsole.log({ toplam: vals.reduce((a,b)=>a+b,0) });',
      cikti: '{ "toplam": 93400 }',
      senaryolar: ['Gelirler %20 artarsa yıllık kâr ne olur?', 'En yüksek 2 gider kalemi %15 kısılırsa ne kadar tasarruf edilir?'],
      konusma: 'Veri analizi demo modunda tamamlandı efendim.',
    };
  }

  let veri = (opts.veriMetni || '').trim().slice(0, 14_000);

  // Eğer fotoğraf / fatura / ekran görüntüsü yüklendiyse önce Vision ile ham veriyi çıkar
  if (opts.imageBase64 && /^data:image\/(jpeg|png|webp);base64,/.test(opts.imageBase64)) {
    const content: ContentPart[] = [
      { type: 'image_url', image_url: { url: opts.imageBase64 } },
      { type: 'text', text: `Bu görüntüdeki TÜM sayıları, tabloları, kalemleri, tarihleri ve formülleri eksiksiz CSV veya yapılandırılmış metin olarak çıkar. Kullanıcı sorusu: ${soru}` },
    ];
    const extracted = await llm([
      { role: 'system', content: 'Sen yüksek hassasiyetli OCR & Veri Çıkarıcısın. Görüntüdeki tüm sayısal ve tablosal verileri eksiksiz metin/CSV olarak yaz.' },
      { role: 'user', content },
    ], true, 1600);
    veri = (veri ? veri + '\n\n' : '') + extracted;
  }

  // Kendini iyileştiren kod üretim + sandbox çalıştırma döngüsü (en fazla 3 tur!)
  let kod = '';
  let cikti = '';
  let sonHata = '';
  let iyilestirmeSayisi = 0;

  for (let tur = 1; tur <= 3; tur++) {
    const userPrompt =
      `Kullanıcı Sorusu / Simülasyon: ${soru}\n` +
      (opts.dosyaAdi ? `Dosya: ${opts.dosyaAdi}\n` : '') +
      `Ham Veri:\n${veri || '(Harici dosya verilmedi — sorudaki senaryoyu gerçek matematik/mühendislik formülleriyle simüle et)'}\n` +
      (sonHata ? `\nÖNCEKİ DENEMEDE HATA ALINDI — BU HATAYI DÜZELT:\n${sonHata}\nHatalı Kod:\n${kod}` : '');

    const rawCode = await llm([
      {
        role: 'system',
        content: `Sen Jarvis Self-Healing Veri & Mühendislik Kodlayıcısısın.
SADECE doğrudan çalışacak saf ${dil === 'python' ? 'Python 3 (yalnızca standart kütüphane: math, statistics, json, csv)' : 'JavaScript (strict mode, require/import/fetch YOK)'} kodu yaz!
Markdown çiti veya açıklama yazma.
Veriyi kodun içine göm, TÜM toplam, ortalama, büyüme, regresyon veya mühendislik hesaplarını GERÇEK kodla yap ve en sonda tek bir yapılandırılmış JSON nesnesi yazdır (${dil === 'python' ? 'print(json.dumps(sonuc, ensure_ascii=False, indent=2))' : 'console.log(JSON.stringify(sonuc, null, 2))'}).`,
      },
      { role: 'user', content: userPrompt },
    ], false, 1600);

    kod = rawCode.replace(/^```(?:js|javascript|python|py)?\s*/i, '').replace(/```\s*$/, '').trim();
    const sbx = await kumHavuzuCalistir(dil, kod);
    if (sbx.ok) {
      cikti = sbx.cikti;
      iyilestirmeSayisi = tur - 1;
      break;
    }
    sonHata = sbx.hata || 'Çalışma zamanı hatası';
    iyilestirmeSayisi = tur;
  }

  // Çalıştırılmış doğrulanmış çıktıdan görsel grafik + tablo + What-If senaryoları üret
  const rawSynth = await llm([
    {
      role: 'system',
      content: `Sen Jarvis Veri Görselleştirme & Mühendislik Analistisin. Sandbox'ta ÇALIŞTIRILMIŞ doğrulanmış çıktıya göre SADECE geçerli JSON döndür:
{
  "baslik": "Kısa net analiz başlığı",
  "ozet": "2-3 cümlelik net sonuç ve yorum (yalnızca doğrulanmış sayıları kullan!).",
  "kpi": [
    { "k": "METRİK 1", "v": "Değer" },
    { "k": "METRİK 2", "v": "Değer" },
    { "k": "METRİK 3", "v": "Değer" },
    { "k": "METRİK 4", "v": "Değer" }
  ],
  "grafik": {
    "baslik": "Grafik Başlığı",
    "tip": "bar | line",
    "birim": "TL / % / adet",
    "ogeler": [{ "ad": "Etiket", "deger": 120 }]
  },
  "tablo": {
    "basliklar": ["Sütun 1", "Sütun 2", "Sütun 3"],
    "satirlar": [["...", "...", "..."]]
  },
  "senaryolar": [
    "Tek tıkla çalıştırılacak What-If simülasyon sorusu 1",
    "What-If sorusu 2",
    "What-If sorusu 3"
  ],
  "konusma": "Jarvis sesiyle 2 cümlelik net özet ('efendim' hitabıyla)."
}`,
    },
    {
      role: 'user',
      content: `Soru: ${soru}\n\n[SANDBOX DOĞRULANMIŞ ÇIKTI]\n${cikti || sonHata}\n\n[HAM VERİ ÖZETİ]\n${veri.slice(0, 2000)}`,
    },
  ], false, 1800);

  const p = extractJson(rawSynth) as Record<string, any> | null;
  const kpi = Array.isArray(p?.kpi)
    ? p!.kpi.slice(0, 4).map((x: any) => ({ k: String(x?.k ?? 'METRİK').slice(0, 24), v: String(x?.v ?? '—').slice(0, 32) }))
    : [{ k: 'DURUM', v: cikti ? 'Doğrulandı ✓' : 'Uyarı' }];

  const grafik = p?.grafik && Array.isArray(p.grafik.ogeler) && p.grafik.ogeler.length
    ? {
        baslik: String(p.grafik.baslik ?? 'Grafik'),
        tip: (p.grafik.tip === 'line' ? 'line' : 'bar') as 'bar' | 'line',
        birim: String(p.grafik.birim ?? ''),
        ogeler: p.grafik.ogeler
          .slice(0, 10)
          .map((o: any) => ({ ad: String(o?.ad ?? '—').slice(0, 22), deger: Number(o?.deger) || 0 }))
          .filter((o: { deger: number }) => Number.isFinite(o.deger)),
      }
    : null;

  const tablo = p?.tablo && Array.isArray(p.tablo.basliklar) && Array.isArray(p.tablo.satirlar) && p.tablo.satirlar.length
    ? {
        basliklar: p.tablo.basliklar.slice(0, 6).map(String),
        satirlar: p.tablo.satirlar.slice(0, 12).map((r: any) => (Array.isArray(r) ? r.slice(0, 6).map(String) : [String(r)])),
      }
    : null;

  return {
    baslik: String(p?.baslik ?? 'Veri & Mühendislik Analizi').slice(0, 72),
    ozet: String(p?.ozet ?? cikti.slice(0, 300) ?? 'Analiz tamamlandı.'),
    dil,
    iyilestirmeSayisi,
    kpi,
    grafik,
    tablo,
    kod,
    cikti: cikti || `Hata: ${sonHata}`,
    senaryolar: Array.isArray(p?.senaryolar) ? p.senaryolar.slice(0, 3).map(String) : [],
    konusma: String(p?.konusma ?? 'Veri analizi sandbox doğrulamasıyla tamamlandı efendim.').slice(0, 240),
  };
}
