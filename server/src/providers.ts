// Yapay zekâ sağlayıcıları. Jarvis'in bütün model çağrıları OpenAI uyumlu tek bir kapıdan geçer
// (/chat/completions, /models, /audio/transcriptions, /audio/speech); sağlayıcı = adres + anahtar + model seçimi.
// Model adları zamanla değiştiği için sabit ad yerine TERCİH KALIPLARI tutulur: bağlantı testinde sağlayıcının
// /models listesinden kalıba uyan en yeni model seçilir; liste alınamazsa `varsayilan` kullanılır.
//
// Yetenekler:
//   stt: 'transcriptions' (Whisper türü /audio/transcriptions) · 'chat-audio' (ses girdili sohbet modeli) ·
//        null (sunucuda ses tanıma yok: tarayıcının kendi ses tanıması kullanılır)
//   tts: 'speech' (/audio/speech) · 'chat-audio' (Abacus'un ses çıkışlı modelleri, ses kataloğu) ·
//        null (sağlayıcıda seslendirme yok: ElevenLabs anahtarı varsa o, yoksa tarayıcı sesi)

export type SaglayiciId = 'ollama' | 'abacus' | 'openai' | 'gemini' | 'vertex' | 'groq' | 'anthropic' | 'openrouter' | 'ozel';
export type Rol = 'chat' | 'vision' | 'stt' | 'tts';

export interface Saglayici {
  id: SaglayiciId;
  ad: string;
  /** Kurulum ekranındaki tek satır */
  aciklama: string;
  /** Kart istemeyen ücretsiz katmanı var */
  ucretsiz: boolean;
  /** API anahtarı istemez (yerel Ollama vb.) */
  anahtarsiz?: boolean;
  baseUrl: string;
  /** Anahtarın alındığı sayfa */
  anahtarAdresi: string;
  stt: 'transcriptions' | 'chat-audio' | null;
  tts: 'speech' | 'chat-audio' | 'gemini-tts' | null;
  /** /models listesinden seçim: her rol için kalıplar, öncelik sırasıyla (aynı kalıbın içinde en yeni ad) */
  tercih: Partial<Record<Rol, RegExp[]>>;
  /** Liste alınamazsa */
  varsayilan: Partial<Record<Rol, string>>;
  /** Seslendirme sesleri (tts: 'speech' | 'gemini-tts') */
  sesler?: string[];
  /** Varsayılan ek başlıklar (Anthropic'in OpenAI uyumlu ucu x-api-key de bekler) */
  basliklar?: (anahtar: string) => Record<string, string>;
  /** Kullanıcı adres girer (özel / Ollama) */
  adresGirilir?: boolean;
  /** Sağlayıcıya özel: görsel üretim modeli (yalnızca Abacus) */
  gorselUretim?: string;
}

/** Ollama adresine /v1 yazılmadıysa (ör. http://localhost:11434) otomatik ekler */
export function adresDuzelt(id: string | undefined, adres: string): string {
  const temiz = adres.trim().replace(/\/+$/, '');
  if (!temiz) return '';
  if (id === 'ollama' && !/\/v1$/i.test(temiz)) return `${temiz}/v1`;
  return temiz;
}

export const SAGLAYICILAR: Saglayici[] = [
  {
    id: 'ollama', ad: 'Ollama (Yerel)', ucretsiz: true, anahtarsiz: true, adresGirilir: true,
    aciklama: 'Tamamen yerel ve ücretsiz. Bilgisayarınızdaki Ollama servisiyle anahtarsız çalışır (veriler cihazdan çıkmaz).',
    baseUrl: 'http://localhost:11434/v1',
    anahtarAdresi: '',
    stt: null, tts: null,
    tercih: {
      chat: [/^qwen3/, /^qwen2\.5/, /^llama3\.3/, /^llama3\.2/, /^llama3\.1/, /^llama3/, /^gemma3/, /^gemma2/, /^mistral/, /^deepseek-r1/],
      vision: [/llava/, /llama3\.2-vision/, /qwen2\.5vl/, /gemma3/, /minicpm-v/],
    },
    varsayilan: { chat: 'llama3.2' },
  },
  {
    id: 'gemini', ad: 'Google Gemini', ucretsiz: true,
    aciklama: 'Ücretsiz anahtar (kart istemez). Türkçe sohbet, görüntü, ses tanıma ve doğal Türkçe erkek seslendirme dahil.',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    anahtarAdresi: 'https://aistudio.google.com/apikey',
    stt: 'chat-audio', tts: 'gemini-tts',
    tercih: {
      chat: [/^gemini-\d+(\.\d+)?-flash$/],
      vision: [/^gemini-\d+(\.\d+)?-flash$/],
      stt: [/^gemini-\d+(\.\d+)?-flash-lite$/, /^gemini-\d+(\.\d+)?-flash$/],
      tts: [/^gemini-3\.1-flash-tts-preview$/, /^gemini-3\.8-flash-tts$/, /^gemini-3\.8-flash-lite-tts$/, /^gemini-2\.5-flash-preview-tts$/],
    },
    varsayilan: { chat: 'gemini-3.5-flash-lite', vision: 'gemini-3.5-flash-lite', stt: 'gemini-3.5-flash-lite', tts: 'gemini-3.1-flash-tts-preview' },
    sesler: ['Charon', 'Orus', 'Fenrir', 'Enceladus', 'Puck', 'Kore', 'Aoede'],
    gorselUretim: 'gemini-2.5-flash-image',
  },
  {
    id: 'vertex', ad: 'Google Cloud (Vertex AI)', ucretsiz: true,
    aciklama: 'Google Cloud Console / Vertex AI API anahtarı (AQ. veya AIza...). Yüksek kota, sohbet, görüntü, ses tanıma ve Türkçe seslendirme.',
    baseUrl: 'https://aiplatform.googleapis.com/v1/publishers/google/models',
    anahtarAdresi: 'https://console.cloud.google.com/vertex-ai/studio/settings/api-keys',
    stt: 'chat-audio', tts: 'gemini-tts',
    tercih: {
      chat: [/^gemini-\d+(\.\d+)?-flash$/],
      vision: [/^gemini-\d+(\.\d+)?-flash$/],
      stt: [/^gemini-\d+(\.\d+)?-flash-lite$/, /^gemini-\d+(\.\d+)?-flash$/],
      tts: [/^gemini-2\.5-flash-preview-tts$/, /^gemini-3\.1-flash-tts-preview$/],
    },
    varsayilan: { chat: 'gemini-3.5-flash-lite', vision: 'gemini-3.5-flash-lite', stt: 'gemini-3.5-flash-lite', tts: 'gemini-3.1-flash-tts-preview' },
    sesler: ['Charon', 'Orus', 'Fenrir', 'Enceladus', 'Puck', 'Kore', 'Aoede'],
  },
  {
    id: 'groq', ad: 'Groq', ucretsiz: true,
    aciklama: 'Ücretsiz anahtar, çok hızlı cevap ve ücretsiz ses tanıma (Whisper); seslendirme tarayıcıdan.',
    baseUrl: 'https://api.groq.com/openai/v1',
    anahtarAdresi: 'https://console.groq.com/keys',
    stt: 'transcriptions', tts: null,
    tercih: {
      chat: [/^openai\/gpt-oss-120b$/, /^llama-3\.3-70b-versatile$/, /llama.*70b/],
      vision: [/llama-4-maverick/, /llama-4-scout/],
      stt: [/^whisper-large-v3-turbo$/, /^whisper-large-v3$/],
    },
    varsayilan: { chat: 'llama-3.3-70b-versatile', vision: 'meta-llama/llama-4-scout-17b-16e-instruct', stt: 'whisper-large-v3-turbo' },
  },
  {
    id: 'openai', ad: 'OpenAI', ucretsiz: false,
    aciklama: 'Ücretli. Sohbet, görüntü, ses tanıma ve doğal seslendirme tek anahtarla.',
    baseUrl: 'https://api.openai.com/v1',
    anahtarAdresi: 'https://platform.openai.com/api-keys',
    stt: 'transcriptions', tts: 'speech',
    tercih: {
      chat: [/^gpt-5(\.\d+)?-mini$/, /^gpt-4\.1-mini$/, /^gpt-4o-mini$/],
      vision: [/^gpt-5(\.\d+)?-mini$/, /^gpt-4\.1-mini$/, /^gpt-4o-mini$/],
      stt: [/^gpt-4o-mini-transcribe$/, /^whisper-1$/],
      tts: [/^gpt-4o-mini-tts$/, /^tts-1$/],
    },
    varsayilan: { chat: 'gpt-4o-mini', vision: 'gpt-4o-mini', stt: 'whisper-1', tts: 'gpt-4o-mini-tts' },
    sesler: ['onyx', 'ash', 'echo', 'fable', 'alloy', 'nova', 'coral', 'sage', 'shimmer'],
  },
  {
    id: 'anthropic', ad: 'Anthropic Claude', ucretsiz: false,
    aciklama: 'Ücretli. Güçlü sohbet ve görüntü; ses tanıma ve seslendirme tarayıcıdan.',
    baseUrl: 'https://api.anthropic.com/v1',
    anahtarAdresi: 'https://console.anthropic.com/settings/keys',
    stt: null, tts: null,
    tercih: { chat: [/^claude-sonnet-\d/, /^claude-.*sonnet/, /^claude-haiku-\d/, /^claude-.*haiku/], vision: [/^claude-sonnet-\d/, /^claude-.*sonnet/] },
    varsayilan: { chat: 'claude-sonnet-5-5', vision: 'claude-sonnet-5-5' },
    basliklar: anahtar => ({ 'x-api-key': anahtar, 'anthropic-version': '2023-06-01' }),
  },
  {
    id: 'openrouter', ad: 'OpenRouter', ucretsiz: false,
    aciklama: 'Tek anahtarla yüzlerce model (bazıları ücretsiz). Seslendirme tarayıcıdan.',
    baseUrl: 'https://openrouter.ai/api/v1',
    anahtarAdresi: 'https://openrouter.ai/keys',
    stt: null, tts: null,
    tercih: {},
    varsayilan: { chat: 'openrouter/auto', vision: 'openrouter/auto' },
    basliklar: () => ({ 'HTTP-Referer': 'https://github.com/gorkemyorulmaz/jarvis', 'X-Title': 'Jarvis' }),
  },
  {
    id: 'abacus', ad: 'Abacus.AI RouteLLM', ucretsiz: false,
    aciklama: 'Ücretli (ChatLLM aboneliği). Her soruyu en uygun modele yönlendirir; ses modelleri ve görsel üretim dahil.',
    baseUrl: 'https://routellm.abacus.ai/v1',
    anahtarAdresi: 'https://apps.abacus.ai/chatllm/admin/profile',
    stt: 'chat-audio', tts: 'chat-audio',
    tercih: {},
    varsayilan: { chat: 'route-llm', vision: 'gemini-3.8-flash', stt: 'gemini-2.5-flash' },
    gorselUretim: 'flux2',
  },
  {
    id: 'ozel', ad: 'Özel (OpenAI uyumlu)', ucretsiz: false,
    aciklama: 'OpenAI uyumlu herhangi bir servis (DeepSeek, Mistral, Together, yerel Ollama …): adres ve model elle.',
    baseUrl: '', anahtarAdresi: '', adresGirilir: true,
    stt: null, tts: null,
    tercih: {},
    varsayilan: {},
  },
];

export const saglayici = (id: string | undefined | null): Saglayici | undefined => SAGLAYICILAR.find(s => s.id === id);

/** Sürüm sayılarına göre en yeni model öne (tarih ekleri sürüm sayılmaz) */
function yeniSirala(a: string, b: string) {
  const sayilar = (m: string) => (m.match(/\d+(\.\d+)?/g) ?? []).map(Number).filter(n => n < 1000);
  const x = sayilar(a), y = sayilar(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
  return a.length - b.length;
}

/**
 * /models listesinden rol için model: kalıplar öncelik sırasıyla; aynı kalıba uyanlardan sürümü en yeni olan
 * (adın sayıları büyükten küçüğe karşılaştırılır: gemini-3.5-flash > gemini-2.5-flash). Uyan yoksa varsayılan.
 */
export function modelSec(s: Saglayici, rol: Rol, liste: string[]): string | undefined {
  // Sohbet/görüntü için deneme, hafif ve ses türevleri elenir; ses rollerinde kalıp zaten ses modelini adlandırır
  const sesRolu = rol === 'stt' || rol === 'tts';
  for (const re of s.tercih[rol] ?? []) {
    const uyan = liste.filter(m => re.test(m) && (sesRolu || !/preview|exp|lite|nano|audio|realtime|search|tts|transcribe/i.test(m))).sort(yeniSirala);
    if (uyan.length) return uyan[0];
  }
  return s.varsayilan[rol];
}

const GEMINI_YEDEK = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-helium'];
const GEMINI_SOHBET_DISI = /embedding|imagen|image|nano-banana|veo|tts|audio|realtime|aqa|bison|learnlm|robotics|computer-use|deep-research|live|transcribe|decision/i;

/** Birincil sohbet modeli yoğun (503) ya da erişilemezse denenebilecek yedek sohbet modelleri */
export function yedekSohbetModelleri(s: Saglayici, birincil: string, liste: string[] = []): string[] {
  const adaylar: string[] = [];
  const ekle = (m?: string) => { if (m && m !== birincil && !adaylar.includes(m)) adaylar.push(m); };

  if (s.id === 'vertex') {
    const vYedek = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.0-flash'];
    (liste.length ? liste : vYedek).forEach(ekle);
    vYedek.forEach(ekle);
    return adaylar.slice(0, 5);
  }

  if (s.id === 'gemini') {
    const sohbet = liste.filter(m => /^gemini-/i.test(m) && !GEMINI_SOHBET_DISI.test(m));
    const lite = sohbet.filter(m => /^gemini-\d+(\.\d+)?-flash-lite$/i.test(m)).sort(yeniSirala);
    const flash = sohbet.filter(m => /^gemini-\d+(\.\d+)?-flash$/i.test(m)).sort(yeniSirala);
    const digerFlash = sohbet.filter(m => /flash/i.test(m)).sort(yeniSirala);
    const helium = sohbet.find(m => m === 'gemini-helium');
    const pro = sohbet.filter(m => /^gemini-\d+(\.\d+)?-pro$/i.test(m)).sort(yeniSirala);
    // Önce en hızlı ve yüksek kotalı flash-lite, ardından flash ve helium
    ekle(lite[0]);
    ekle(lite[1]);
    ekle(flash[0]);
    ekle(sohbet.find(m => m === 'gemini-3-flash-preview') ?? digerFlash[0]);
    ekle(helium);
    for (const g of [lite, flash, digerFlash, pro]) g.forEach(ekle);
    if (!liste.length) GEMINI_YEDEK.forEach(ekle);
    return adaylar.slice(0, 5);
  }

  for (const re of s.tercih.chat ?? []) {
    liste
      .filter(m => re.test(m) && !/preview|exp|audio|realtime|search|tts|transcribe/i.test(m))
      .sort(yeniSirala)
      .forEach(ekle);
  }
  ekle(s.varsayilan.chat);
  return adaylar.slice(0, 4);
}

/** /models cevabından model kimlikleri (Gemini "models/gemini-…" yazar: önek atılır) */
export const modelKimlikleri = (j: unknown): string[] => {
  const d = (j as { data?: { id?: unknown }[] })?.data ?? (j as { models?: { id?: unknown; name?: unknown }[] })?.models ?? [];
  return [...new Set(d.map(m => String((m as { id?: unknown }).id ?? (m as { name?: unknown }).name ?? '').replace(/^models\//, '')).filter(Boolean))];
};
