// 🎯 Mark VI Kask Vizörü · Canlı Nesne Kilitleme & Anlık Teknik Analiz (Gemini Vision)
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
} from './routellm.js';

export type VisorMode = 'genel' | 'fiyat' | 'kalori' | 'ceviri';

export interface VisorSonuc {
  ad: string;
  kategori: string;
  guven: number;
  ozet: string;
  metrikler: { k: string; v: string }[];
  /** [ymin, xmin, ymax, xmax] 0..1 normalize */
  kutu: [number, number, number, number] | null;
  konusma: string;
}

const MODE_NOT: Record<VisorMode, string> = {
  genel: 'Nesnenin tam adını, markasını/modelini (varsa), ne işe yaradığını, tahmini malzeme/özelliklerini ve dikkat çekici teknik bilgisini ver.',
  fiyat: 'Nesnenin marka/modelini tespit et; Türkiye piyasa tahmini fiyat aralığını (TL), üretim kalitesini ve muadil/öne çıkan özelliğini ver.',
  kalori: 'Yiyecek/içeceği tanı; tahmini porsiyon kalori (kcal), protein/karbonhidrat/yağ gramajını ve sağlık notunu ver.',
  ceviri: 'Görüntüdeki tüm yabancı metinleri/tabelaları/etiketleri eksiksiz Türkçe’ye çevir ve bağlamını kısaca açıkla.',
};

const SISTEM = `Sen Iron Man Mark VI kaskının içindeki Jarvis AR Vizör Tarayıcısısın.
Kullanıcın Görkem kamerasını bir nesneye/ortama doğrulttu ve nişangâhın işaret ettiği hedefi anlık teknik kart olarak analiz etmeni istiyor.

SADECE geçerli bir JSON döndür (kod bloğu veya ekstra metin ekleme):
{
  "ad": "Kısa net başlık (ör. Apple AirPods Pro 2, Türk Kahvesi, BMW M4, İngilizce Uyarı Tabelası)",
  "kategori": "TEKNOLOJİ | YİYECEK | ARAÇ | KİTAP | METİN | NESNE | KİŞİ | ORTAM",
  "guven": 92,
  "ozet": "1-2 kısa, vurucu Türkçe teknik cümle.",
  "metrikler": [
    { "k": "Kısa etiket (ör. TAHMİNİ FİYAT)", "v": "Kısa değer (ör. ~9.500 TL)" },
    { "k": "Etiket 2", "v": "Değer 2" },
    { "k": "Etiket 3", "v": "Değer 3" },
    { "k": "Etiket 4", "v": "Değer 4" }
  ],
  "box_2d": [ymin, xmin, ymax, xmax],
  "konusma": "Jarvis sesiyle söylenecek 1-2 kısa, karizmatik Türkçe cümle ('efendim' hitabıyla)."
}
Not: box_2d 0–1000 tamsayı koordinatındadır ve hedef nesneyi sıkıca sarar.`;

function normalizeBox(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map(Number);
  if (!nums.every(Number.isFinite)) return null;
  const scale = nums.some(n => n > 1.0) ? 1000 : 1;
  const y0 = Math.max(0.02, Math.min(0.98, Math.min(nums[0], nums[2]) / scale));
  const x0 = Math.max(0.02, Math.min(0.98, Math.min(nums[1], nums[3]) / scale));
  const y1 = Math.max(y0 + 0.04, Math.min(0.98, Math.max(nums[0], nums[2]) / scale));
  const x1 = Math.max(x0 + 0.04, Math.min(0.98, Math.max(nums[1], nums[3]) / scale));
  return [y0, x0, y1, x1];
}

export async function visorTara(opts: {
  imageBase64: string;
  mimeType?: string;
  targetX?: number;
  targetY?: number;
  mode?: VisorMode;
}): Promise<VisorSonuc> {
  const mode: VisorMode = opts.mode && opts.mode in MODE_NOT ? opts.mode : 'genel';
  const tx = Math.round((opts.targetX ?? 0.5) * 1000);
  const ty = Math.round((opts.targetY ?? 0.5) * 1000);

  if (MOCK) {
    return {
      ad: 'Demo Hedef Kilitlendi',
      kategori: 'TEKNOLOJİ',
      guven: 96,
      ozet: 'Mark VI vizör simülasyon modunda aktif. Canlı yapay zekâ anahtarı bağlıyken gerçek nesneleri tanır.',
      metrikler: [
        { k: 'MOD', v: mode.toUpperCase() },
        { k: 'HEDEF', v: `X:${tx} Y:${ty}` },
        { k: 'DURUM', v: 'KİLİTLİ' },
        { k: 'TARAMA', v: 'DEMO' },
      ],
      kutu: [0.28, 0.3, 0.72, 0.7],
      konusma: 'Vizör demo modunda hedefe kilitlendi efendim.',
    };
  }

  const clean = opts.imageBase64.replace(/^data:[^;]+;base64,/, '');
  const mime = opts.mimeType || 'image/jpeg';
  const dataUrl = `data:${mime};base64,${clean}`;

  const messages: ChatMessage[] = [
    { role: 'system', content: SISTEM },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: dataUrl } },
        {
          type: 'text',
          text: `Nişangâh konumu (0-1000): X=${tx}, Y=${ty}. Tarama modu: ${mode.toUpperCase()}. ${MODE_NOT[mode]} Öncelikle nişangâhın tam üzerindeki veya en yakınındaki ana nesneyi analiz et.`,
        },
      ],
    },
  ];

  const baseModel = PHOTO_MODEL || CHAT_MODEL;
  const adaylar = [baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));

  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: 620, temperature: 0.2, reasoning_effort: 'minimal' });
      const parsed = extractJson(r.content) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== 'object') continue;
      const metrikler = Array.isArray(parsed.metrikler)
        ? parsed.metrikler
            .filter((x): x is { k?: unknown; v?: unknown } => !!x && typeof x === 'object')
            .slice(0, 4)
            .map(x => ({ k: String(x.k ?? 'BİLGİ').slice(0, 24), v: String(x.v ?? '—').slice(0, 42) }))
        : [];
      return {
        ad: String(parsed.ad ?? 'Nesne Analizi').slice(0, 64),
        kategori: String(parsed.kategori ?? 'NESNE').toUpperCase().slice(0, 20),
        guven: Math.max(40, Math.min(99, Math.round(Number(parsed.guven) || 88))),
        ozet: String(parsed.ozet ?? 'Hedef nesne tarandı.').slice(0, 240),
        metrikler: metrikler.length ? metrikler : [{ k: 'MOD', v: mode.toUpperCase() }],
        kutu: normalizeBox(parsed.box_2d ?? parsed.kutu),
        konusma: String(parsed.konusma ?? `${parsed.ad ?? 'Hedef'} tanımlandı efendim.`).slice(0, 240),
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Vizör taraması başarısız oldu.');
}

// ════════════════════════════════════════════════════════════════
// 👁️ CANLI GÖRÜŞ · ANLIK MASA & NESNE TANIMA (Google Asistan / Gemini Live Hızı)
// ════════════════════════════════════════════════════════════════
export interface LiveVisionResult {
  nesne: string;
  guven: number;
  /** [ymin, xmin, ymax, xmax] 0..1 normalize */
  kutu: [number, number, number, number] | null;
  konusma: string;
}

const CANLI_SISTEM = `Sen JARVIS'in ultra hızlı canlı gözüsün. Görkem'in kamerada gösterdiği ana nesneyi/yazıyı/ekranı anında tanı.
Kurallar:
- Elde tutulan veya ortadaki ana nesneyi (elektronik kart, marka/model, kitap, yiyecek, yazı, soru) net tanı.
- Sesli okunacak 1-2 kısa, doğal Türkçe cümle kur ("efendim" hitabı, Markdown/liste yok).
SADECE tek satır JSON döndür:
{"nesne":"max 4 kelime","guven":93,"box_2d":[ymin,xmin,ymax,xmax],"konusma":"1-2 kısa Türkçe cümle"}
box_2d 0-1000 tamsayı koordinatındadır.`;

export async function canliGorusAnaliz(opts: {
  imageBase64: string;
  soru?: string;
  gecmis?: { rol: 'user' | 'jarvis'; metin: string }[];
  otoAlgila?: boolean;
}): Promise<LiveVisionResult> {
  const soru = (opts.soru || '').trim().slice(0, 500);
  if (MOCK) {
    return {
      nesne: 'Canlı Demo Hedef',
      guven: 94,
      kutu: [0.22, 0.26, 0.78, 0.74],
      konusma: soru
        ? `Canlı görüş demo modunda efendim; "${soru}" sorunuz alındı, gerçek yapay zekâ anahtarı bağlıyken gösterdiğiniz nesneyi anında tanırım.`
        : 'Kameraya gösterdiğiniz nesne kilitlendi efendim.',
    };
  }

  const clean = opts.imageBase64.replace(/^data:[^;]+;base64,/, '');
  const dataUrl = `data:image/jpeg;base64,${clean}`;
  const gecmis = Array.isArray(opts.gecmis) ? opts.gecmis.slice(-4) : [];

  const promptText = soru
    ? soru
    : opts.otoAlgila
      ? 'Kamerada gösterilen ana nesneyi 1-2 kısa cümleyle hemen söyle.'
      : 'Şu an kamerada ne görüyorsun? Ana nesneyi 1-2 kısa cümleyle söyle.';

  const messages: ChatMessage[] = [
    { role: 'system', content: CANLI_SISTEM },
    ...gecmis.map(g => ({
      role: (g.rol === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: String(g.metin || '').slice(0, 220),
    })),
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: dataUrl } },
        { type: 'text', text: promptText },
      ],
    },
  ];

  const baseModel = PHOTO_MODEL || CHAT_MODEL;
  const adaylar = [baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));

  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: 180,
        temperature: 0.15,
        reasoning_effort: 'minimal',
      });
      const raw = (r.content || '').trim();
      if (!raw) continue;
      const parsed = extractJson(raw) as Record<string, unknown> | null;
      if (parsed && typeof parsed === 'object') {
        return {
          nesne: String(parsed.nesne ?? parsed.ad ?? 'Canlı Hedef').slice(0, 52),
          guven: Math.max(45, Math.min(99, Math.round(Number(parsed.guven) || 91))),
          kutu: normalizeBox(parsed.box_2d ?? parsed.kutu),
          konusma: String(parsed.konusma ?? parsed.ozet ?? raw).replace(/[*#`]/g, '').slice(0, 320),
        };
      }
      return {
        nesne: 'Canlı Görüş',
        guven: 88,
        kutu: null,
        konusma: raw.replace(/[*#`]/g, '').slice(0, 320),
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Canlı görüş analizi alınamadı.');
}

// ════════════════════════════════════════════════════════════════
// ⚡ GOOGLE ASİSTAN HIZINDA TEK-GEÇİŞLİ HIZLI ASİSTAN & EKRAN YANITI
// ════════════════════════════════════════════════════════════════
const AGIR_ARAC_RE = /\b(e-?posta|mail|takvim|toplant[ıi]\s+ekle|g[öo]rev\s+(ekle|sil)|hat[ıi]rlat[ıi]c[ıi]\s+kur|alarm\s+kur|youtube|spotify|m[üu]zik\s+(a[çc]|[çc]al)|[şs]ark[ıi]\s+[çc]al|kitapl[ıi]k|telefonumu\s+(bul|[çc]ald[ıi]r)|bilgisayar[ıi]m[ıi]|cihaz|uygulama\s+a[çc]|ayarlar[ıi]\s+a[çc]|kod\s+yaz|sunum\s+haz[ıi]rla|web\s+ajan|derin\s+ara[şs]t[ıi]r|ış[ıi]klar[ıi]|lambay[ıi]|klima)\b/i;

export function agirAracGerekliMi(text: string): boolean {
  return AGIR_ARAC_RE.test(text || '');
}

const HIZLI_ASISTAN_SISTEM = `Sen JARVIS'sin — Google Asistan hızında, anlık ve keskin bir kişisel yapay zekâ asistanısın.
Kurallar:
- Doğrudan cevabı ver: 1-3 kısa, doğal Türkçe cümle ("efendim" hitabı, Markdown/yıldız/liste yok, doğrudan sesle okunacak).
- Ekran görüntüsü veya ekran metni eklendiyse ekrandaki içeriği, soruyu, uygulamayı, yazıyı veya nesneyi anında okuyup doğrudan yanıtla.
- Varsa [CANLI BİLGİ] verilerini kesin kaynak olarak kullan.`;

export async function hizliAsistanYanit(opts: {
  soru: string;
  image?: string;
  screenText?: string;
  canliBilgi?: string[];
  gecmis?: { role: string; text: string }[];
}): Promise<{ yanit: string; ms: number; model: string }> {
  const t0 = Date.now();
  const soru = (opts.soru || '').trim() || 'Ekrandaki görüntüyü kısaca özetle ve önemli detayı söyle.';
  if (MOCK) {
    return {
      yanit: `Hızlı asistan demo modunda efendim: "${soru.slice(0, 80)}" alındı.`,
      ms: Date.now() - t0,
      model: 'demo',
    };
  }

  const nowTr = new Date().toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const sys =
    HIZLI_ASISTAN_SISTEM +
    `\n[ŞU AN (Türkiye)]: ${nowTr}` +
    (opts.canliBilgi?.length ? `\n[CANLI BİLGİ]\n${opts.canliBilgi.join('\n')}` : '');

  const userText = opts.screenText
    ? `${soru}\n\n[Ekrandaki metin]: ${opts.screenText.slice(0, 1200)}`
    : soru;

  const userContent: ChatMessage['content'] = opts.image
    ? [
        { type: 'image_url', image_url: { url: opts.image } },
        { type: 'text', text: userText },
      ]
    : userText;

  const gecmis = Array.isArray(opts.gecmis) ? opts.gecmis.slice(-4) : [];
  const messages: ChatMessage[] = [
    { role: 'system', content: sys },
    ...gecmis
      .filter(m => m.text && (m.role === 'user' || m.role === 'assistant'))
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.text.slice(0, 220),
      })),
    { role: 'user', content: userContent },
  ];

  const baseModel = opts.image ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));

  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: 220,
        temperature: 0.2,
        reasoning_effort: 'minimal',
      });
      const yanit = (r.content || '').replace(/[*#`_~]/g, '').replace(/\s+/g, ' ').trim();
      if (yanit) return { yanit, ms: Date.now() - t0, model: r.model || model };
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Hızlı asistan yanıtı alınamadı.');
}

