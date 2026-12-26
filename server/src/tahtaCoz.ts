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

export interface TahtaAdim {
  no: number;
  baslik: string;
  formul: string;
  aciklama: string;
  renk: 'cyan' | 'amber' | 'green' | 'magenta';
}

export interface TahtaIsaret {
  x: number;
  y: number;
  etiket: string;
}

export interface TahtaYazimAlani {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TahtaCozum {
  baslik: string;
  soruOzeti: string;
  adimlar: TahtaAdim[];
  sonuc: string;
  konusma: string;
  isaret: TahtaIsaret | null;
  yazimAlani: TahtaYazimAlani;
}

const SISTEM_PROMPTU = `Sen Jarvis Mark IV'ün Görsel S-Pen Tahta Öğretmenisin. Kullanıcın Görkem Yorulmaz tabletinde (Samsung Galaxy Tab S12 Ultra) soru bankası, PDF, ders notu veya herhangi bir uygulama açıkken ekranını sana gösteriyor.

GÖREVİN:
1. Görüntüdeki soruyu / denklemi / metni TÜM işaretleri, kesirleri, üsleri ve şıklarıyla (A, B, C, D, E) eksiksiz oku.
2. Önce çözümü kafanda kesin olarak doğrula; kesinlikle hatalı işlem yapma.
3. Cevabı SADECE geçerli bir JSON nesnesi olarak döndür (kod bloğu veya ek metin yazma).

JSON ŞEMASI:
{
  "baslik": "Kısa başlık (ör. AYT Matematik · 1. Soru)",
  "soruOzeti": "Sorunun çok kısa özeti (ör. a/(x+a) + b/(x+b) = 1 denkleminin kökler çarpımı)",
  "adimlar": [
    {
      "no": 1,
      "baslik": "Adımın kısa adı (2-4 kelime, ör. Payda Eşitleme)",
      "formul": "Gerçek matematiksel yazım! Kesirlerde \\frac{pay}{payda}, karekökte \\sqrt{ifade}, üslerde x^2 veya x^{n}, indiste x_1, çarpımda ·, eksi için −, ok için ⇒ kullan. Her satır kısa ve net olsun; gerekirse \\n ile 2 satıra böl.",
      "aciklama": "Bu adımda ne yaptığımızın çok net 1 cümlelik açıklaması (en fazla 85 karakter).",
      "renk": "cyan | amber | green | magenta"
    }
  ],
  "sonuc": "Kesin sonuç (ör. A) −a·b)",
  "konusma": "Jarvis sesiyle seslendirilecek doğal Türkçe özet (2-4 kısa cümle, 'efendim' hitabıyla; içinde \\frac veya LaTeX kodu OLMASIN, kulağa doğal gelsin).",
  "isaret": {
    "x": 0.24,
    "y": 0.72,
    "etiket": "A"
  },
  "yazimAlani": {
    "x": 0.56,
    "y": 0.14,
    "w": 0.40,
    "h": 0.74
  }
}

KURALLAR:
- "adimlar" 3 ile 6 adım arasında olsun. Her adım gerçek bir öğretmenin tahtaya veya S-Pen ile sorunun yanına yazacağı gibi açık, temiz, formüllü olsun! ASLA "x kare eksi a x" diye yazıyla formül yazma; "formul" alanında gerçek matematiksel gösterim (x^2 − ax − ab = 0, \\frac{a}{x+a}) kullan.
- Son adımın rengi "green" olsun. Diğer adımlarda "cyan" ve "amber" dönüşümlü kullan.
- "isaret": Ekranda çoktan seçmeli şık (A, B, C, D, E) varsa doğru şıkkın ekrandaki yaklaşık merkez konumunu 0.0–1.0 aralığında normalize (x: soldan sağa, y: yukarıdan aşağıya) ver ki S-Pen o şıkkı kırmızı/mavi daire içine alsın! Şık yoksa null ver.
- "yazimAlani": Ekranda soruyu kapatmayan en uygun boş alanın (genellikle sağ boşluk, alt boşluk veya kenar) 0.0–1.0 normalize kutusu.
- Eğer ekranda matematik sorusu değil de sözel soru, paragraf, kod, yabancı dil veya uygulama varsa aynı şemada madde madde açık, öğretici adımlar ve net sonuç ver.
- JSON içinde ters eğik çizgileri mutlaka çift kaçır: "\\\\frac{a}{x+a}" ve "\\\\sqrt{x}".`;

function clamp01(v: unknown, def: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(0.02, Math.min(0.98, n));
}

function temizleRenk(v: unknown, sonMu: boolean): TahtaAdim['renk'] {
  if (v === 'cyan' || v === 'amber' || v === 'green' || v === 'magenta') return v;
  return sonMu ? 'green' : 'cyan';
}

function duzeltTahtaJson(ham: any, fallbackMetin: string): TahtaCozum {
  const baslik = typeof ham?.baslik === 'string' && ham.baslik.trim() ? ham.baslik.trim().slice(0, 90) : 'Jarvis · S-Pen Çözüm';
  const soruOzeti = typeof ham?.soruOzeti === 'string' ? ham.soruOzeti.trim().slice(0, 180) : '';
  const sonuc = typeof ham?.sonuc === 'string' && ham.sonuc.trim() ? ham.sonuc.trim().slice(0, 120) : '';
  const konusma =
    typeof ham?.konusma === 'string' && ham.konusma.trim()
      ? ham.konusma.trim().slice(0, 700)
      : sonuc
        ? `Soruyu adım adım tahtaya yazdım efendim. Doğru sonuç: ${sonuc}.`
        : fallbackMetin.slice(0, 500) || 'Çözümü tahtaya yazdım efendim.';

  const hamAdimlar = Array.isArray(ham?.adimlar) ? ham.adimlar : [];
  const adimlar: TahtaAdim[] = [];
  for (let i = 0; i < Math.min(8, hamAdimlar.length); i++) {
    const a = hamAdimlar[i];
    if (!a || typeof a !== 'object') continue;
    const formul = typeof a.formul === 'string' ? a.formul.trim().slice(0, 260) : '';
    const aciklama = typeof a.aciklama === 'string' ? a.aciklama.trim().slice(0, 180) : '';
    const aBaslik = typeof a.baslik === 'string' && a.baslik.trim() ? a.baslik.trim().slice(0, 55) : `Adım ${adimlar.length + 1}`;
    if (!formul && !aciklama) continue;
    adimlar.push({
      no: adimlar.length + 1,
      baslik: aBaslik,
      formul: formul || aciklama,
      aciklama: formul ? aciklama : '',
      renk: temizleRenk(a.renk, i === hamAdimlar.length - 1),
    });
  }

  if (!adimlar.length) {
    const parcalar: string[] = String(fallbackMetin || konusma)
      .split(/\n+|(?<=[.!?])\s+/)
      .map((s: string) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    parcalar.forEach((p: string, idx: number) => {
      adimlar.push({
        no: idx + 1,
        baslik: idx === parcalar.length - 1 ? 'Sonuç' : `Adım ${idx + 1}`,
        formul: p.slice(0, 180),
        aciklama: '',
        renk: idx === parcalar.length - 1 ? 'green' : idx % 2 === 0 ? 'cyan' : 'amber',
      });
    });
  }

  let isaret: TahtaIsaret | null = null;
  if (ham?.isaret && typeof ham.isaret === 'object' && Number.isFinite(Number(ham.isaret.x)) && Number.isFinite(Number(ham.isaret.y))) {
    isaret = {
      x: clamp01(ham.isaret.x, 0.25),
      y: clamp01(ham.isaret.y, 0.72),
      etiket: typeof ham.isaret.etiket === 'string' ? ham.isaret.etiket.trim().slice(0, 16) : '✓',
    };
  }

  const ya = ham?.yazimAlani && typeof ham.yazimAlani === 'object' ? ham.yazimAlani : null;
  const x = clamp01(ya?.x, 0.54);
  const y = clamp01(ya?.y, 0.14);
  const w = Math.max(0.28, Math.min(0.92 - x, Number(ya?.w) || 0.42));
  const h = Math.max(0.32, Math.min(0.92 - y, Number(ya?.h) || 0.74));

  return {
    baslik,
    soruOzeti,
    adimlar,
    sonuc: sonuc || (adimlar.at(-1)?.formul ?? 'Tamamlandı'),
    konusma,
    isaret,
    yazimAlani: { x, y, w, h },
  };
}

export function tahtaSorusuMu(metin: string, gorselVar: boolean): boolean {
  if (gorselVar) return true;
  const s = metin.toLocaleLowerCase('tr');
  return /\b(çöz|coz|tahta|denklem|türev|turev|integral|limit|logaritma|polinom|kökler|kokler|faktöriyel|trigonometri|olasılık|geometri|matris|formül|formul|hesapla|ispat|adım adım|adim adim)\b/.test(s)
    || /[=+\-*/^√∫∑]/.test(s);
}

export async function tahtaCoz(opts: {
  soru: string;
  image?: string;
  screenText?: string;
}): Promise<TahtaCozum> {
  if (MOCK) {
    return {
      baslik: 'Demo Modu · Tahta Çözümü',
      soruOzeti: opts.soru || 'Ekran sorusu',
      adimlar: [
        { no: 1, baslik: 'Beyin Bağlantısı', formul: 'Ayarlar → Beyin', aciklama: 'Gerçek soru çözümü için Gemini veya OpenAI anahtarı aktif olmalı.', renk: 'amber' },
      ],
      sonuc: 'Demo Modu',
      konusma: 'Şu an demo modundayım efendim, ayarlardan yapay zeka beynini bağlayabilirsiniz.',
      isaret: null,
      yazimAlani: { x: 0.54, y: 0.14, w: 0.42, h: 0.72 },
    };
  }

  const baseModel = opts.image ? PHOTO_MODEL || CHAT_MODEL : CHAT_MODEL;
  const adaylar = [baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)].filter((m, i, a) => !!m && a.indexOf(m) === i);
  const sira = adaylar.filter(m => !modelBozukMu(m));
  const modeller = sira.length ? sira : adaylar;

  const istekMetni = [
    opts.soru?.trim() || 'Ekrandaki ana soruyu dikkatlice oku, S-Pen ile adım adım formüllerle çöz ve doğru şıkkı işaretle.',
    opts.screenText ? `\n[Ekrandan okunan ek metin]\n${opts.screenText.slice(0, 2000)}` : '',
  ].filter(Boolean).join('\n');

  const userContent: string | ContentPart[] = opts.image
    ? [
        { type: 'image_url', image_url: { url: opts.image } },
        { type: 'text', text: istekMetni },
      ]
    : istekMetni;

  const messages: ChatMessage[] = [
    { role: 'system', content: SISTEM_PROMPTU },
    { role: 'user', content: userContent },
  ];

  let sonHata: unknown = null;
  for (const model of modeller) {
    const t0 = Date.now();
    try {
      const r = await routellmStream({
        model,
        messages,
        temperature: 0.15,
        max_tokens: 1800,
      });
      const raw = r.content.trim();
      const parsed = extractJson(raw);
      console.log(`[tahta] ${model} · ${Date.now() - t0} ms · ${parsed ? 'JSON OK' : 'ham metin'}`);
      return duzeltTahtaJson(parsed, raw);
    } catch (e: any) {
      sonHata = e;
      const msg = String(e?.message || e);
      console.warn(`[tahta] ${model} başarısız (${Date.now() - t0} ms): ${msg.slice(0, 140)}`);
      if (e instanceof RouteLLMError && (e.status === 404 || e.status === 400 || e.status === 429 || e.status === 503 || e.status === 504)) {
        modelBozukIsaretle(model);
      } else if (/zaman aşımı|abort|timeout/i.test(msg)) {
        modelBozukIsaretle(model);
      }
    }
  }
  throw sonHata instanceof Error ? sonHata : new Error('Tahta çözümü alınamadı');
}
