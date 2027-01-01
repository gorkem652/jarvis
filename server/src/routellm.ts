import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adresDuzelt, saglayici, type Rol, type Saglayici, type SaglayiciId } from './providers.js';
import { VERTEX_MODELLER, vertexGenerateContent, vertexStreamContent } from './vertex.js';

// Beyin ayarı: hangi sağlayıcı, hangi anahtar, hangi modeller. Kaynak sırası:
//   1) server/data/beyin.json (Ayarlar → Beyin'den kaydedilir; gizli, git'e girmez)
//   2) .env: AI_PROVIDER + AI_API_KEY (+ AI_BASE_URL), geriye uyum için ABACUS_API_KEY
//   3) hiçbiri: DEMO modu (hazır cevaplar + ücretsiz gerçek veriler)
// Değerler `export let`: uygulama çalışırken sağlayıcı değişince bütün modüller yeni değeri okur (ESM canlı bağ).

export interface BeyinAyari {
  saglayici: SaglayiciId;
  anahtar: string;
  /** Yalnızca özel sağlayıcıda zorunlu */
  adres?: string;
  modeller?: Partial<Record<Rol, string>>;
}
interface BeyinDosyasi extends Partial<BeyinAyari> { demo?: boolean; guncellendi?: string }

export const BEYIN_DOSYA = process.env.BEYIN_DOSYA || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'beyin.json');

export let PROVIDER: Saglayici = saglayici('abacus')!;
export let BASE_URL = '';
export let API_KEY = '';
export let CHAT_MODEL = '';
/** Kamera ve kitaplık taraması */
export let VISION_MODEL = '';
/** Sohbette gönderilen fotoğraf (Abacus'ta varsayılan CHAT_MODEL: route-llm görsel girdiyi kendisi yönlendirir) */
export let PHOTO_MODEL = '';
/** Boş = sunucuda ses tanıma yok (tarayıcının ses tanıması) */
export let STT_MODEL = '';
/** /audio/speech modeli (OpenAI) */
export let TTS_MODEL = '';
/** Temsili görsel üretimi; boş = kapalı */
export let IMAGE_MODEL = '';
export let MOCK = true;
/** Ayar nereden geldi */
export let KAYNAK: 'dosya' | 'env' | 'demo' | 'yok' = 'yok';

const dinleyiciler: (() => void)[] = [];
/** Sağlayıcı değişince (önbellekler sıfırlansın); kayıt anında bir kez de çalışır */
export const beyinDinle = (fn: () => void) => { dinleyiciler.push(fn); fn(); };

function envAyari(): BeyinAyari | null {
  const e = process.env;
  const m = { chat: e.CHAT_MODEL, vision: e.VISION_MODEL, stt: e.STT_MODEL, tts: undefined as string | undefined };
  const envSag = saglayici(e.AI_PROVIDER);
  if ((e.AI_API_KEY && (envSag || e.AI_BASE_URL)) || envSag?.anahtarsiz) {
    const id = envSag?.id ?? 'ozel';
    // Abacus'ta TTS_MODEL ses kataloğundaki modeldir (tts.ts okur); /audio/speech'te ise modelin kendisi
    if (saglayici(id)?.tts === 'speech') m.tts = e.TTS_MODEL;
    // Eski .env'deki Abacus model adları başka sağlayıcıda çalışmaz
    for (const k of ['chat', 'vision', 'stt'] as const) if (/^route-llm/i.test(m[k] ?? '')) m[k] = undefined;
    return { saglayici: id, anahtar: e.AI_API_KEY || '', adres: e.AI_BASE_URL, modeller: m };
  }
  if (e.ABACUS_API_KEY) return { saglayici: 'abacus', anahtar: e.ABACUS_API_KEY, adres: e.ROUTELLM_BASE_URL, modeller: m };
  return null;
}

export function beyinDosyasi(): BeyinDosyasi | null {
  try { return JSON.parse(fs.readFileSync(BEYIN_DOSYA, 'utf8')); } catch { return null; }
}

/** Ayarı uygular (null = demo). Model boşsa sağlayıcının varsayılanı. */
export function beyinUygula(cfg: BeyinAyari | null, kaynak: typeof KAYNAK) {
  const s = (cfg && saglayici(cfg.saglayici)) || saglayici('abacus')!;
  const m = cfg?.modeller ?? {};
  const v = s.varsayilan;
  PROVIDER = s;
  API_KEY = cfg?.anahtar?.trim() ?? '';
  BASE_URL = adresDuzelt(s.id, cfg?.adres?.trim() || s.baseUrl);
  const duzeltGemini = (ad: string) =>
    s.id === 'gemini' && /^(gemini-4-neon|gemini-4-hydrogen|gemini-helium|gemini-2\.5-flash|gemini-2\.0-flash)$/i.test(ad) ? 'gemini-3.5-flash-lite' : ad;
  const hamChat = m.chat || v.chat || '';
  CHAT_MODEL = duzeltGemini(hamChat);
  // Sohbet modeli görüntü de anlıyorsa (Gemini, OpenAI, Claude) seçilen sohbet modeli; ayrı görüntü modeli varsa (Groq, Abacus) o
  const hamVis = m.vision || (v.vision && v.vision !== v.chat ? v.vision : CHAT_MODEL);
  VISION_MODEL = duzeltGemini(hamVis);
  PHOTO_MODEL = s.id === 'abacus' ? m.vision || CHAT_MODEL : VISION_MODEL;
  const hamStt = s.stt ? m.stt || v.stt || '' : '';
  STT_MODEL = duzeltGemini(hamStt);
  TTS_MODEL = s.tts === 'speech' || s.tts === 'gemini-tts' ? m.tts || v.tts || '' : '';
  IMAGE_MODEL = s.gorselUretim ? process.env.IMAGE_MODEL ?? s.gorselUretim : '';
  MOCK = process.env.MOCK === '1' || (!API_KEY && !s.anahtarsiz) || !BASE_URL || !CHAT_MODEL;
  KAYNAK = MOCK ? (kaynak === 'yok' ? 'yok' : 'demo') : kaynak;
  for (const fn of dinleyiciler) { try { fn(); } catch { /* dinleyici hatası ayarı bozmaz */ } }
}

/** Dosya → env → demo */
export function beyinYukle() {
  const d = beyinDosyasi();
  if (d?.demo) return beyinUygula(null, 'demo');
  if (d?.saglayici && (d.anahtar || saglayici(d.saglayici)?.anahtarsiz)) return beyinUygula({ anahtar: '', ...d } as BeyinAyari, 'dosya');
  const e = envAyari();
  beyinUygula(e, e ? 'env' : 'yok');
}

/** Ayarı kaydeder ve hemen uygular. `null` = demoyu seç (anahtar silinir). */
export function beyinKaydet(cfg: BeyinAyari | null) {
  fs.mkdirSync(path.dirname(BEYIN_DOSYA), { recursive: true });
  const veri: BeyinDosyasi = cfg ? { ...cfg, guncellendi: new Date().toISOString() } : { demo: true, guncellendi: new Date().toISOString() };
  fs.writeFileSync(BEYIN_DOSYA, JSON.stringify(veri, null, 2), { mode: 0o600 });
  beyinYukle();
}

/** Kurulum ekranındaki ayarı siler: .env'e döner */
export function beyinSifirla() {
  fs.rmSync(BEYIN_DOSYA, { force: true });
  beyinYukle();
}

/** Sağlayıcının istediği başlıklar (Anthropic: x-api-key + sürüm; anahtarsız Ollama'da boş Authorization gönderilmez) */
export const yetki = (anahtar = API_KEY, s = PROVIDER): Record<string, string> => ({
  ...(anahtar ? { Authorization: `Bearer ${anahtar}` } : {}),
  ...s.basliklar?.(anahtar),
});

beyinYukle();

export class RouteLLMError extends Error {
  constructor(public status: number, public body: string) {
    super(`Model servisi ${status}: ${body.slice(0, 300)}`);
  }
}

export async function routellm<T = any>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  if (PROVIDER.id === 'vertex' && path === '/chat/completions' && body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    const model = String(b.model || CHAT_MODEL || 'gemini-2.5-flash');
    const r = await vertexGenerateContent({ baseUrl: BASE_URL, apiKey: API_KEY, model, body: b });
    if (!r.ok || !r.response) throw new RouteLLMError(r.status, r.errorText || 'Vertex AI hatası');
    return r.response as unknown as T;
  }
  const res = await fetch(BASE_URL + path, {
    method,
    headers: { ...yetki(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new RouteLLMError(res.status, text);
  return JSON.parse(text) as T;
}

/** Çalışmayan/takılan modelleri 15 dakika soğumaya alır; her soruda 35 sn beklemeyi önler */
const bozukModeller = new Map<string, number>();
const BOZUK_SURE_MS = 15 * 60_000;
export function modelBozukIsaretle(m: string) {
  if (m) bozukModeller.set(m, Date.now() + BOZUK_SURE_MS);
}
export function modelBozukMu(m: string): boolean {
  const son = bozukModeller.get(m);
  if (!son) return false;
  if (Date.now() > son) {
    bozukModeller.delete(m);
    return false;
  }
  return true;
}
beyinDinle(() => bozukModeller.clear());

/**
 * Gemini 3/4/Helium modelleri varsayılan olarak 'high' düşünme bütçesiyle başlar (ilk token 3-6 sn sürer).
 * Normal sohbette 'minimal' (Helium / Flash-Lite) veya 'low' (Hydrogen / 3.8 Flash) ilk tokenı ~0.4-0.8 sn'ye indirir;
 * derin analiz / problem çözme sorularında 'low' hızlı ama ayrıntılı muhakeme sağlar.
 */
export function geminiReasoningEffort(model: string, derinMi = false): 'minimal' | 'low' | undefined {
  if ((PROVIDER.id !== 'gemini' && PROVIDER.id !== 'vertex') || !model) return undefined;
  if (derinMi) {
    return /^gemini-(helium|4-|3(\.\d+)?-|2\.5-)/i.test(model) ? 'low' : undefined;
  }
  if (/^(gemini-helium|gemini-.*flash-lite|gemini-2\.5-flash)$/i.test(model)) return 'minimal';
  if (/^gemini-(4-|3(\.\d+)?-|2\.5-)/i.test(model)) return 'minimal';
  return undefined;
}

/** Güncel aktif Gemini/Vertex aday listesi: en hızlı ve yüksek kotalı modellerden başlayarak otomatik yedeklenir. */
export function aktifSohbetAdaylari(tercih?: string): string[] {
  const ilk = tercih || CHAT_MODEL || (PROVIDER.id === 'vertex' ? 'gemini-2.5-flash' : 'gemini-3.5-flash-lite');
  if (PROVIDER.id === 'vertex') {
    const tekil = [...new Set([ilk, CHAT_MODEL, ...VERTEX_MODELLER].filter(Boolean))];
    const saglam = tekil.filter(m => !modelBozukMu(m));
    return saglam.length ? saglam : tekil;
  }
  if (PROVIDER.id !== 'gemini') return [ilk];
  const ham = [
    /^(gemini-2\.5-flash|gemini-2\.0-flash)$/i.test(ilk) ? 'gemini-3.5-flash-lite' : ilk,
    CHAT_MODEL,
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
    'gemini-3-flash-preview',
    'gemini-helium',
  ].filter(Boolean);
  const tekil = [...new Set(ham)];
  const saglam = tekil.filter(m => !modelBozukMu(m));
  return saglam.length ? saglam : tekil;
}

function geminiBodyHazirla(body: Record<string, unknown>, model?: string): Record<string, unknown> {
  const hedef = model || (typeof body.model === 'string' ? body.model : CHAT_MODEL);
  if ((PROVIDER.id !== 'gemini' && PROVIDER.id !== 'vertex') || 'reasoning_effort' in body) return model ? { ...body, model } : body;
  const effort = geminiReasoningEffort(hedef, false);
  return effort ? { ...body, ...(model ? { model } : {}), reasoning_effort: effort } : (model ? { ...body, model } : body);
}

/** Otomatik model yedekli /chat/completions çağrısı (Lens, Ekran Kontrol, Podcast, Ders, Zihin, Hermes). */
export async function chatWithFallback(body: Record<string, unknown> & { model?: string }): Promise<ChatResponse> {
  const adaylar = aktifSohbetAdaylari(body.model);
  let sonHata: unknown = null;
  for (const model of adaylar) {
    const payload = geminiBodyHazirla(body, model);
    try {
      return await routellm<ChatResponse>('/chat/completions', payload);
    } catch (e: any) {
      sonHata = e;
      const st = e instanceof RouteLLMError ? e.status : 0;
      if (st === 400 && 'reasoning_effort' in payload && /reasoning_effort|thinking/i.test(e.body)) {
        try {
          const { reasoning_effort: _drop, ...temiz } = payload as Record<string, unknown>;
          return await routellm<ChatResponse>('/chat/completions', temiz);
        } catch (e2: any) {
          sonHata = e2;
        }
      }
      if (st === 404 || st === 429 || st === 503 || st === 400) {
        modelBozukIsaretle(model);
        continue;
      }
      throw e;
    }
  }
  throw sonHata ?? new Error('Uygun yapay zekâ modeli bulunamadı.');
}

export interface StreamResult {
  content: string;
  tool_calls: NonNullable<ChatMessage['tool_calls']>;
  extra_content?: unknown;
  model: string | null;
  /** İsteğin gönderilmesinden ilk içerik/araç parçasına kadar geçen süre */
  firstTokenMs: number | null;
  totalMs: number;
}

/**
 * Akışlı sohbet isteği (`stream: true`). İçerik geldikçe `onContent` çağrılır; araç çağrıları parçalardan birleştirilir.
 * Sahne JSON'u bu sayede tamamı bitmeden okunmaya başlar (ilk sahne hazır olunca TTS'i başlar).
 */
export async function routellmStream(body: object, onContent?: (delta: string, full: string) => void, signal?: AbortSignal): Promise<StreamResult> {
  if (PROVIDER.id === 'vertex') {
    const b = geminiBodyHazirla(body as Record<string, unknown>);
    const model = String(b.model || CHAT_MODEL || 'gemini-2.5-flash');
    try {
      return await vertexStreamContent({ baseUrl: BASE_URL, apiKey: API_KEY, model, body: b, onContent, signal });
    } catch (e: any) {
      if (typeof e?.status === 'number') throw new RouteLLMError(e.status, String(e.body || e.message));
      throw e;
    }
  }
  const payload = geminiBodyHazirla(body as Record<string, unknown>);
  const t0 = performance.now();
  const ilkBaytAc = new AbortController();
  const ilkBaytTimer = setTimeout(() => ilkBaytAc.abort(new DOMException('İlk yanıt zaman aşımı', 'TimeoutError')), 5_500);
  const timeout = AbortSignal.timeout(38_000);
  const combined = signal ? AbortSignal.any([signal, timeout, ilkBaytAc.signal]) : AbortSignal.any([timeout, ilkBaytAc.signal]);
  let res: Response;
  try {
    res = await fetch(BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: { ...yetki(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, stream: true }),
      signal: combined,
    });
  } catch (e) {
    clearTimeout(ilkBaytTimer);
    throw e;
  }
  if (!res.ok || !res.body) {
    clearTimeout(ilkBaytTimer);
    const errText = await res.text();
    // Eğer seçilen model reasoning_effort parametresini reddederse parametreyi kaldırıp anında tekrar dene
    if (res.status === 400 && payload.reasoning_effort && /reasoning_effort|thinking/i.test(errText)) {
      const { reasoning_effort: _drop, ...temiz } = payload;
      return routellmStream({ ...temiz, reasoning_effort: undefined }, onContent, signal);
    }
    throw new RouteLLMError(res.status, errText);
  }
  const dec = new TextDecoder();
  let buf = '';
  let content = '';
  let model: string | null = null;
  let firstTokenMs: number | null = null;
  let extraContent: unknown;
  const calls: { id: string; index?: number; name: string; args: string; extra_content?: unknown }[] = [];
  const jsonTamMi = (s: string) => {
    const t = s.trim();
    if (!t.startsWith('{') || !t.endsWith('}')) return false;
    try { JSON.parse(t); return true; } catch { return false; }
  };
  try {
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      clearTimeout(ilkBaytTimer);
      buf += dec.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let j: any;
      try { j = JSON.parse(data); } catch { continue; }
      model ??= j.model ?? null;
      const d = j.choices?.[0]?.delta ?? {};
      if (d.extra_content !== undefined) extraContent = d.extra_content;
      if ((d.content || d.tool_calls) && firstTokenMs === null) firstTokenMs = Math.round(performance.now() - t0);
      for (const tc of d.tool_calls ?? []) {
        const hasIndex = typeof tc.index === 'number';
        let target: (typeof calls)[number] | undefined;

        if (tc.id) {
          target = calls.find(c => c.id === tc.id);
          if (!target) {
            // Gemini paralel araç çağrılarında index'i göndermeyebilir veya hepsinde 0 döndürebilir:
            // Farklı bir id gelirse mevcut dolu yuvanın üstüne yazma, yeni çağrı aç.
            if (hasIndex && calls[tc.index] && !calls[tc.index].id && !calls[tc.index].name) {
              target = calls[tc.index];
            } else {
              target = { id: tc.id, ...(hasIndex ? { index: tc.index } : {}), name: '', args: '' };
              calls.push(target);
            }
          }
        } else {
          // Devam parçası (id yok): index eşleşen son yuvayı bul; ancak yeni bir fonksiyon adı + önceki args zaten tam JSON ise yeni çağrı başlat
          const aday = hasIndex
            ? [...calls].reverse().find(c => c.index === tc.index) ?? calls[tc.index]
            : calls[calls.length - 1];
          if (aday && tc.function?.name && aday.name && (!aday.args || jsonTamMi(aday.args))) {
            target = { id: '', ...(hasIndex ? { index: tc.index } : {}), name: '', args: '' };
            calls.push(target);
          } else if (aday) {
            target = aday;
          } else {
            target = { id: '', ...(hasIndex ? { index: tc.index } : {}), name: '', args: '' };
            calls.push(target);
          }
        }

        if (tc.id) target.id = tc.id;
        if (tc.function?.name) target.name += tc.function.name;
        if (tc.function?.arguments) target.args += tc.function.arguments;
        if (tc.extra_content !== undefined) target.extra_content = tc.extra_content;
      }
      if (typeof d.content === 'string' && d.content) {
        content += d.content;
        onContent?.(d.content, content);
      }
    }
    }
  } finally {
    clearTimeout(ilkBaytTimer);
  }
  return {
    content,
    tool_calls: calls.filter(c => c && c.name).map((c, i) => ({
      id: c.id || `call_${i}`,
      type: 'function' as const,
      function: { name: c.name, arguments: c.args.trim() || '{}' },
      ...(c.extra_content !== undefined ? { extra_content: c.extra_content } : {}),
    })),
    ...(extraContent !== undefined ? { extra_content: extraContent } : {}),
    model,
    firstTokenMs,
    totalMs: Math.round(performance.now() - t0),
  };
}

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'input_audio'; input_audio: { data: string; format: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null | ContentPart[];
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string }; extra_content?: unknown }[];
  extra_content?: unknown;
  tool_call_id?: string;
}

export interface ChatResponse {
  model?: string;
  choices: {
    message: ChatMessage & {
      audio?: { data: string };
      audios?: { id: string; data: string; expires_at: number; transcript: string }[];
    };
    finish_reason: string;
  }[];
}
