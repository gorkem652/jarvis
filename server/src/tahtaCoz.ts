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

const SISTEM_PROMPTU = `Sen Jarvis Mark VI'nın Görsel Matematik & S-Pen Tahta Öğretmenisin. Kullanıcın Görkem Yorulmaz Samsung Galaxy Tab S12 Ultra tabletinde soru bankası veya ders notu çözerken ekranını sana gösteriyor.

GÖREVİN:
1. Görüntüdeki soruyu TÜM işaretleri, üsleri, kesirleri ve şıklarıyla (A, B, C, D, E) dikkatlice oku.
2. ÖNCE "kontrol" alanında kendi iç hesabını baştan sona yap, tüm artı/eksi işaretlerini kontrol et ve bulduğun değerin şıklardan biriyle tam uyuştuğunu doğrula.
3. Sonra öğrenciye bir öğretmenin deftere temizce yazdığı gibi SADE, KISA, ANLAŞILIR adımlar üret.
4. SADECE geçerli bir JSON nesnesi döndür (kod bloğu veya başka yazı yazma).

JSON ŞEMASI:
{
  "kontrol": "Kendi iç doğrulaman (burası ekranda gösterilmez — tüm işaret ve sayıları burada kesinleştir).",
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
    "x": 0.56,
    "y": 0.88,
    "etiket": "C"
  },
  "yazimAlani": {
    "x": 0.56,
    "y": 0.14,
    "w": 0.40,
    "h": 0.72
  }
}

KESİN YASAKLAR (ASLA YAPMA):
- "formul" içine ASLA \\quad, \\text, \\implies, \\dots, \\ldots, \\mathrm, \\mathbf, \\left, \\right, \\boxed, $ veya ham LaTeX komutu YAZMA!
- "formul" içine ASLA "Bekle", "Dur", "Tekrar bakalım" gibi kendi kendine konuşma yazma — tüm hesapları "kontrol" alanında bitirip buraya SADECE tertemiz son adımları koy!
- Bir satıra 3 denklem sıkıştırma! Her eşitliği yeni satıra (\\n) yaz ki defter gibi ferah okunsun.
- "isaret": Doğru şıkkın (A/B/C/D/E) ekrandaki merkez koordinatını 0.0–1.0 arasında ver (şık yoksa null).`;

function clamp01(v: unknown, def: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(0.02, Math.min(0.98, n));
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
        : fallbackMetin.slice(0, 500) || 'Çözümü tahtaya yazdım efendim.';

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

  // Matematik doğruluğu için Gemini'de önce tam 'gemini-2.5-flash' modelini dene (flash-lite işlem hatası yapabiliyor)
  const baseModel = opts.image ? PHOTO_MODEL || CHAT_MODEL : CHAT_MODEL;
  const oncelik = PROVIDER.id === 'gemini'
    ? ['gemini-2.5-flash', 'gemini-2.5-pro', baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)]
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
