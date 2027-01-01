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

const SISTEM_PROMPTU = `Sen Jarvis Mark VI'nın Görsel Matematik & S-Pen Tahta Öğretmenisin. Kullanıcın Görkem Yorulmaz Samsung Galaxy Tab S12 Ultra tabletinde Samsung Notes veya PDF üzerinde soru çözerken ekranını sana gösteriyor.

GÖREVİN:
1. Görüntüdeki soruyu TÜM işaretleri, üsleri, kesirleri ve şıklarıyla (A, B, C, D, E) dikkatlice oku.
2. ÖNCE "kontrol" alanında kendi iç hesabını baştan sona yap, tüm artı/eksi işaretlerini kontrol et ve bulduğun değerin şıklardan biriyle tam uyuştuğunu doğrula.
3. Sonra öğrenciye bir öğretmenin deftere temizce yazdığı gibi SADE, KISA, ANLAŞILIR adımlar üret.
4. SADECE geçerli bir JSON nesnesi döndür (kod bloğu veya başka yazı yazma).

JSON ŞEMASI:
{
  "kontrol": "Kendi iç doğrulaman + CETVEL OKUMASI: Doğru şıkkın (ör. C) 110) görüntüdeki hangi iki dikey X çizgisi (100..900) ve hangi iki yatay Y çizgisi (100..900) arasında kaldığını tam olarak yaz (ör. 'C) 110, X=500 çizgisinin biraz sağında X=535, Y=700 ile 800 arasında Y=765').",
  "baslik": "Kısa başlık (ör. AYT Matematik · 4. Soru)",
  "soruOzeti": "Tek kısa cümleyle istenen (ör. a³ + 5b² + a²b + 5ab = ?)",
  "adimlar": [
    {
      "no": 1,
      "baslik": "Kısa adım adı (2-3 kelime, ör. Kökler Toplamı)",
      "formul": "TEMİZ ve KISA denklem! En fazla 2 satır, her satır en fazla 30 karakter. SADECE şu semboller serbest: +, −, ·, =, ⇒, (, ), x^2, a^3, x_1, \\frac{pay}{payda}, \\sqrt{ic}.",
      "aciklama": "Öğrencinin 1 saniyede anlayacağı sade Türkçe not (en fazla 65 karakter).",
      "renk": "cyan | amber | green | magenta"
    }
  ],
  "sonuc": "Kesin sonuç (ör. C) 110)",
  "konusma": "Jarvis erkek sesiyle okunacak 2-3 kısa doğal Türkçe cümle ('efendim' hitabıyla; içinde hiçbir formül kodu olmasın).",
  "isaret": {
    "x": 535,
    "y": 765,
    "box_2d": [745, 505, 785, 565],
    "etiket": "C"
  },
  "yazimAlani": {
    "box_2d": [180, 560, 720, 940]
  }
}

KRİTİK CETVEL KOORDİNAT KURALI (0–1000):
- Görüntünün üst ve alt kenarlarında sarı renkli **100, 200, 300, 400, 500, 600, 700, 800, 900** dikey X cetveli, sol ve sağ kenarlarında **100..900** yatay Y cetveli ve 50'lik ince pembe ızgara çizgileri vardır!
- Doğru şıkkı (ör. "C) 110") işaretlerken TAHMİN ETME — şıkkın TAM ORTASININ hangi 100'lük ve 50'lik pembe çizgiler arasında kaldığını GÖZÜNLE OKU!
- "isaret.x" ve "isaret.y" (0–1000 tamsayı): Doğru şıkkın harfi ve değerinin TAM MERKEZİ.
- "isaret.box_2d": [ymin, xmin, ymax, xmax] (0–1000), yalnızca doğru şıkkı sıkıca saran kutu (şık yoksa "isaret": null).
- "yazimAlani.box_2d": Sorunun yazısını, şeklini ve A-E şıklarını KAPATMAYAN en temiz boş beyaz alan (0–1000).

KESİN YASAKLAR (ASLA YAPMA):
- "formul" içine ASLA \\quad, \\text, \\implies, \\dots, \\ldots, \\mathrm, \\mathbf, \\left, \\right, \\boxed, $ veya ham LaTeX komutu YAZMA!
- "formul" içine ASLA "Bekle", "Dur", "Tekrar bakalım" gibi kendi kendine konuşma yazma — tüm hesapları "kontrol" alanında bitirip buraya SADECE tertemiz son adımları koy!
- Bir satıra 3 denklem sıkıştırma! Her eşitliği yeni satıra (\\n) yaz ki defter gibi ferah okunsun.`;

function clamp01(v: unknown, def: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  const norm = n > 1.0 && n <= 1000 ? n / 1000 : n;
  return Math.max(0.02, Math.min(0.98, norm));
}

function box2dCoz(box: unknown): { x: number; y: number; w: number; h: number; cx: number; cy: number } | null {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const nums = box.map(Number);
  if (!nums.every(Number.isFinite)) return null;
  const olcek = nums.some(n => n > 1.0) ? 1000 : 1;
  const ymin = Math.max(0.01, Math.min(0.99, Math.min(nums[0], nums[2]) / olcek));
  const ymax = Math.max(0.01, Math.min(0.99, Math.max(nums[0], nums[2]) / olcek));
  const xmin = Math.max(0.01, Math.min(0.99, Math.min(nums[1], nums[3]) / olcek));
  const xmax = Math.max(0.01, Math.min(0.99, Math.max(nums[1], nums[3]) / olcek));
  return {
    x: xmin,
    y: ymin,
    w: Math.max(0.02, xmax - xmin),
    h: Math.max(0.02, ymax - ymin),
    cx: (xmin + xmax) / 2,
    cy: (ymin + ymax) / 2,
  };
}

function temizleRenk(v: unknown, sonMu: boolean): TahtaAdim['renk'] {
  if (v === 'cyan' || v === 'amber' || v === 'green' || v === 'magenta') return v;
  return sonMu ? 'green' : 'cyan';
}

/** Ham LaTeX sızıntılarını (\quad, \text{...}, \implies, \dots vb.) tamamen temizler, sadece \frac ve \sqrt bırakır. */
export function temizleFormul(raw: string): string {
  if (!raw) return '';
  let s = raw
    .replace(/\$/g, '')
    .replace(/\\text\s*\{([^}]*)\}/g, ' $1 ')
    .replace(/\\(?:mathrm|mathbf|mathit|textbf|operatorname|boxed)\s*\{([^}]*)\}/g, '$1')
    .replace(/\\(?:qquad|quad|enspace|thinspace|,|;|!|:)/g, '  ')
    .replace(/\\(?:implies|Rightarrow)/g, ' ⇒ ')
    .replace(/\\(?:iff|Leftrightarrow)/g, ' ⇔ ')
    .replace(/\\(?:rightarrow|to)/g, ' → ')
    .replace(/\\(?:dots|ldots|cdots)/g, '…')
    .replace(/\\cdot/g, '·')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\neq/g, '≠')
    .replace(/\\(?:leq|le)\b/g, '≤')
    .replace(/\\(?:geq|ge)\b/g, '≥')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, '')
    .replace(/\\\\/g, '\n');

  // \frac ve \sqrt dışındaki tüm kaçak \komut kalıntılarını sil
  s = s.replace(/\\(?!frac\b|sqrt\b)[a-zA-Z]+/g, ' ');

  return s
    .split('\n')
    .map(line => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function duzeltTahtaJson(ham: any, fallbackMetin: string): TahtaCozum {
  const baslik = typeof ham?.baslik === 'string' && ham.baslik.trim() ? ham.baslik.trim().slice(0, 90) : 'Jarvis · S-Pen Çözüm';
  const soruOzeti = typeof ham?.soruOzeti === 'string' ? temizleFormul(ham.soruOzeti).slice(0, 160) : '';
  const sonuc = typeof ham?.sonuc === 'string' && ham.sonuc.trim() ? temizleFormul(ham.sonuc).slice(0, 120) : '';
  const konusma =
    typeof ham?.konusma === 'string' && ham.konusma.trim()
      ? temizleFormul(ham.konusma).slice(0, 700)
      : sonuc
        ? `Soruyu adım adım çözdüm efendim. Doğru cevap ${sonuc}.`
        : fallbackMetin.slice(0, 500) || 'Çözümü hazırladım efendim.';

  const hamAdimlar = Array.isArray(ham?.adimlar) ? ham.adimlar : [];
  const adimlar: TahtaAdim[] = [];
  for (let i = 0; i < Math.min(7, hamAdimlar.length); i++) {
    const a = hamAdimlar[i];
    if (!a || typeof a !== 'object') continue;
    const formul = typeof a.formul === 'string' ? temizleFormul(a.formul).slice(0, 220) : '';
    const aciklama = typeof a.aciklama === 'string' ? temizleFormul(a.aciklama).slice(0, 150) : '';
    const aBaslik = typeof a.baslik === 'string' && a.baslik.trim() ? a.baslik.trim().slice(0, 48) : `Adım ${adimlar.length + 1}`;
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
      .map((s: string) => temizleFormul(s))
      .filter(Boolean)
      .slice(0, 5);
    parcalar.forEach((p: string, idx: number) => {
      adimlar.push({
        no: idx + 1,
        baslik: idx === parcalar.length - 1 ? 'Sonuç' : `Adım ${idx + 1}`,
        formul: p.slice(0, 160),
        aciklama: '',
        renk: idx === parcalar.length - 1 ? 'green' : idx % 2 === 0 ? 'cyan' : 'amber',
      });
    });
  }

  let isaret: TahtaIsaret | null = null;
  if (ham?.isaret && typeof ham.isaret === 'object') {
    const b = box2dCoz(ham.isaret.box_2d);
    const hasXY = Number.isFinite(Number(ham.isaret.x)) && Number.isFinite(Number(ham.isaret.y));
    const rx = hasXY ? clamp01(ham.isaret.x, 0.5) : null;
    const ry = hasXY ? clamp01(ham.isaret.y, 0.72) : null;
    const etiket = typeof ham.isaret.etiket === 'string' ? ham.isaret.etiket.trim().slice(0, 16) : '✓';
    if (rx !== null && ry !== null && b && b.w <= 0.22 && b.h <= 0.14) {
      // Cetvelden okunan nokta ile sıkı box_2d merkezini birleştir (cetvel okumasına %65 ağırlık)
      isaret = {
        x: clamp01(rx * 0.65 + b.cx * 0.35, rx),
        y: clamp01(ry * 0.65 + b.cy * 0.35, ry),
        etiket,
      };
    } else if (rx !== null && ry !== null) {
      isaret = { x: rx, y: ry, etiket };
    } else if (b) {
      isaret = { x: clamp01(b.cx, 0.5), y: clamp01(b.cy, 0.72), etiket };
    }
  }

  const ya = ham?.yazimAlani && typeof ham.yazimAlani === 'object' ? ham.yazimAlani : null;
  const yaBox = ya ? box2dCoz(ya.box_2d) : null;
  const x = yaBox ? yaBox.x : clamp01(ya?.x, 0.54);
  const y = yaBox ? yaBox.y : clamp01(ya?.y, 0.16);
  const rawW = yaBox ? yaBox.w : (Number(ya?.w) > 1 ? Number(ya?.w) / 1000 : Number(ya?.w) || 0.38);
  const rawH = yaBox ? yaBox.h : (Number(ya?.h) > 1 ? Number(ya?.h) / 1000 : Number(ya?.h) || 0.62);
  const w = Math.max(0.22, Math.min(0.95 - x, rawW));
  const h = Math.max(0.22, Math.min(0.94 - y, rawH));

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
  const s = metin.toLocaleLowerCase('tr').trim();
  if (!s) return false;
  const soruKalibi = /\b(çöz|coz|tahta|denklem|türev|turev|integral|limit|logaritma|polinom|kökler|kokler|faktöriyel|trigonometri|olasılık|geometri|matris|formül|formul|ispat|adım adım|adim adim|şık|sik|test sorusu|sınav sorusu)\b/.test(s);
  if (soruKalibi) return true;
  return !gorselVar && /[=^√∫∑]/.test(s);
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

  // Matematik doğruluğu için güncel aktif Gemini 3.5 modellerini önceliklendir
  const baseModel = opts.image ? PHOTO_MODEL || CHAT_MODEL : CHAT_MODEL;
  const oncelik = PROVIDER.id === 'gemini'
    ? ['gemini-3.5-flash', 'gemini-3.5-flash-lite', baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)]
    : [baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)];
  const adaylar = oncelik.filter((m, i, a) => !!m && a.indexOf(m) === i);
  const sira = adaylar.filter(m => !modelBozukMu(m));
  const modeller = sira.length ? sira : adaylar;

  const istekMetni = [
    opts.soru?.trim() || 'Ekrandaki soruyu dikkatlice oku. Önce kontrol alanında tüm işlemleri doğrula, sonra öğrencinin kolayca anlayacağı sade adımlarla çöz ve doğru şıkkı işaretle.',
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
        temperature: 0.1,
        max_tokens: 2200,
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
