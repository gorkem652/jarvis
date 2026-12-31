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
      const r = await routellmStream({ model, messages, max_tokens: 900, temperature: 0.25 });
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
// 👁️ CANLI GÖRÜŞ · ANLIK MASA & NESNE TANIMA (Gerçek Zamanlı Jarvis Gözü)
// ════════════════════════════════════════════════════════════════
export interface LiveVisionResult {
  nesne: string;
  guven: number;
  /** [ymin, xmin, ymax, xmax] 0..1 normalize */
  kutu: [number, number, number, number] | null;
  konusma: string;
}

const CANLI_SISTEM = `Sen Iron Man'deki JARVIS'in canlı kamera görüş sistemisin. Kullanıcın Görkem sana canlı kameradan elindeki nesneyi, masasını veya önündeki bir şeyi gösterip doğrudan konuşuyor.

KURALLAR:
- Görüntüye çok dikkatli bak: Özellikle kullanıcının elinde tuttuğu, kameraya yaklaştırdığı veya işaret ettiği ana nesneye odaklan.
- Elektronik kart (Raspberry Pi, Arduino, ESP32, sensör, kablo), telefon/tablet, kitap, yiyecek, marka/model, yazı veya matematik sorusu varsa doğrudan ve net tanımla.
- Yanıtın GERÇEK ZAMANLI SESLİ KONUŞMA için ultra kısa, akıcı ve karizmatik olsun: 1-2 cümle, Markdown yok, liste yok, doğrudan "efendim" diye hitap et. (Örn: "Elinizde küçük bir devre kartı tutuyorsunuz efendim, bir Raspberry Pi 4 veya tek kartlı bilgisayar modülüne benziyor.")
- Kullanıcı sadece sohbet/onay cümlesi söylüyorsa ("doğru, bu bir Raspberry Pi 4") önceki konuşmayı hatırla, görüntüyü de görerek doğal devam et.

SADECE geçerli JSON döndür:
{
  "nesne": "Kısa HUD etiketi (max 4 kelime, ör. Raspberry Pi 4)",
  "guven": 93,
  "box_2d": [ymin, xmin, ymax, xmax],
  "konusma": "1-2 kısa doğal Türkçe sesli yanıt cümlesi"
}
Not: box_2d 0-1000 tamsayı koordinatındadır ve odak nesneyi sarar.`;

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
  const gecmis = Array.isArray(opts.gecmis) ? opts.gecmis.slice(-6) : [];

  const promptText = soru
    ? soru
    : opts.otoAlgila
      ? 'Kullanıcı kameraya yeni bir nesne gösterdi. Elinde tuttuğu veya kameraya yaklaştırdığı ana nesnenin ne olduğunu 1-2 kısa cümleyle hemen söyle.'
      : 'Şu an kamerada ne görüyorsun? Özellikle eldeki veya ortadaki ana nesneyi 1-2 cümleyle söyle.';

  const messages: ChatMessage[] = [
    { role: 'system', content: CANLI_SISTEM },
    ...gecmis.map(g => ({
      role: (g.rol === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: String(g.metin || '').slice(0, 300),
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
      const r = await routellmStream({ model, messages, max_tokens: 340, temperature: 0.25 });
      const raw = (r.content || '').trim();
      if (!raw) continue;
      const parsed = extractJson(raw) as Record<string, unknown> | null;
      if (parsed && typeof parsed === 'object') {
        return {
          nesne: String(parsed.nesne ?? parsed.ad ?? 'Canlı Hedef').slice(0, 52),
          guven: Math.max(45, Math.min(99, Math.round(Number(parsed.guven) || 91))),
          kutu: normalizeBox(parsed.box_2d ?? parsed.kutu),
          konusma: String(parsed.konusma ?? parsed.ozet ?? raw).replace(/[*#`]/g, '').slice(0, 340),
        };
      }
      // JSON gelmezse bile anında metni seslendir
      return {
        nesne: 'Canlı Görüş',
        guven: 88,
        kutu: null,
        konusma: raw.replace(/[*#`]/g, '').slice(0, 340),
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Canlı görüş analizi alınamadı.');
}

