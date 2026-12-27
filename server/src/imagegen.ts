// Jarvis Mark VI · Görsel Üretimi (Google Gemini Native Image + RouteLLM) & Gerçek Fotoğraf Arama (Wikimedia/Wikipedia)
// Kullanıcı bir görsel/fotoğraf/çizim istediğinde ASLA YouTube videosu yerine gerçek yüksek çözünürlüklü görsel sunar!
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_KEY, IMAGE_MODEL, MOCK, PROVIDER, routellm, type ChatResponse } from './routellm.js';
import type { Photo } from './types.js';

export const IMG_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'img');

const inflight = new Map<string, Promise<Photo | null>>();

const SYMBOLIC_PROMPT = (q: string) =>
  `Symbolic, abstract editorial illustration of: ${q}. Dark cinematic background with cyan (#4de1ff) and amber accents. ` +
  'No real people, no faces, no recognizable persons, no logos, no text, no letters, no news event scene.';

const FREEFORM_PROMPT = (q: string) =>
  `Create a high-resolution, visually stunning, clean image of: ${q}. Crisp lighting, detailed composition, no watermarks.`;

/** Google Gemini yerel görsel üretim API'si (Gemini 3.x image → 2.5 fallback). */
async function geminiGorselUret(prompt: string): Promise<{ buf: Buffer; ext: 'png' | 'jpg'; model: string } | null> {
  if (PROVIDER.id !== 'gemini' || !API_KEY) return null;
  const adaylar = [...new Set([IMAGE_MODEL, 'gemini-3.1-flash-image-preview', 'gemini-3-pro-image-preview', 'gemini-2.5-flash-image', 'gemini-2.0-flash-exp-image-generation'].filter(Boolean))];
  for (const model of adaylar) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(API_KEY)}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!r.ok) {
        console.warn(`[görsel] ${model} HTTP ${r.status}`);
        continue;
      }
      const j: any = await r.json();
      const parts: any[] = j?.candidates?.[0]?.content?.parts ?? [];
      for (const p of parts) {
        const inline = p.inlineData ?? p.inline_data;
        if (inline?.data) {
          const mime = String(inline.mimeType ?? inline.mime_type ?? 'image/png');
          const ext: 'png' | 'jpg' = /jpeg|jpg/i.test(mime) ? 'jpg' : 'png';
          return { buf: Buffer.from(inline.data, 'base64'), ext, model };
        }
      }
    } catch (e: any) {
      console.warn(`[görsel] ${model} hata:`, String(e?.message || e).slice(0, 100));
    }
  }
  return null;
}

/** Aynı istem için diskteki görseli döndürür ya da bir kez üretir. */
export function generateImage(query: string, opts?: { freeform?: boolean }): Promise<Photo | null> {
  const q = query.trim();
  if (MOCK || !q) return Promise.resolve(null);
  const freeform = Boolean(opts?.freeform);
  const modelKey = IMAGE_MODEL || (PROVIDER.id === 'gemini' ? 'gemini-2.5-flash-image' : '');
  if (!modelKey) return Promise.resolve(null);

  const hash = createHash('sha1').update(`${modelKey}\u0000${freeform ? 'F' : 'S'}\u0000${q.toLowerCase()}`).digest('hex').slice(0, 20);
  for (const ext of ['png', 'jpg'] as const) {
    const f = `${hash}.${ext}`;
    if (fs.existsSync(path.join(IMG_DIR, f))) {
      return Promise.resolve({ url: `/api/genimg/${f}`, credit: 'Gemini · yapay zeka', kind: 'temsili' });
    }
  }

  let job = inflight.get(hash);
  if (!job) {
    job = (async () => {
      const t0 = Date.now();
      const prompt = freeform ? FREEFORM_PROMPT(q) : SYMBOLIC_PROMPT(q);
      try {
        if (PROVIDER.id === 'gemini') {
          const res = await geminiGorselUret(prompt);
          if (!res) return null;
          const file = `${hash}.${res.ext}`;
          fs.mkdirSync(IMG_DIR, { recursive: true });
          fs.writeFileSync(path.join(IMG_DIR, file), res.buf);
          console.log(`[görsel] ${res.model} · "${q.slice(0, 50)}" · ${Date.now() - t0} ms`);
          return { url: `/api/genimg/${file}`, credit: 'Gemini · yapay zeka', kind: 'temsili' };
        }
        const r = await routellm<ChatResponse & { choices: { message: { images?: { image_url?: { url?: string }; url?: string }[] } }[] }>('/chat/completions', {
          model: modelKey,
          modalities: ['image'],
          messages: [{ role: 'user', content: prompt }],
        });
        const img = r.choices?.[0]?.message?.images?.[0];
        const url = img?.image_url?.url ?? img?.url ?? '';
        const m = /^data:image\/(\w+);base64,(.+)$/.exec(url);
        if (!m) throw new Error('görsel gelmedi');
        const ext = /jpeg|jpg/i.test(m[1]) ? 'jpg' : 'png';
        const file = `${hash}.${ext}`;
        fs.mkdirSync(IMG_DIR, { recursive: true });
        fs.writeFileSync(path.join(IMG_DIR, file), Buffer.from(m[2], 'base64'));
        console.log(`[görsel] ${modelKey} · "${q.slice(0, 50)}" · ${Date.now() - t0} ms`);
        return { url: `/api/genimg/${file}`, credit: 'yapay zeka', kind: 'temsili' };
      } catch (e: any) {
        console.warn(`[görsel] ${modelKey} · "${q.slice(0, 50)}" · başarısız: ${String(e?.message || e).slice(0, 100)}`);
        return null;
      } finally {
        inflight.delete(hash);
      }
    })();
    inflight.set(hash, job);
  }
  return job;
}

const webImgCache = new Map<string, Photo | null>();

export function getCachedWebImage(query: string): Photo | null | undefined {
  const key = query.trim().toLowerCase();
  return key && webImgCache.has(key) ? webImgCache.get(key) : undefined;
}

/** Ücretsiz, anahtarsız gerçek fotoğraf araması: Wikipedia (TR/EN paralel) + Wikimedia Commons (yüksek çözünürlük). */
export async function searchWebImage(query: string): Promise<Photo | null> {
  const q = query.trim();
  if (!q) return null;
  const key = q.toLowerCase();
  if (webImgCache.has(key)) return webImgCache.get(key)!;

  const headers = { 'User-Agent': 'JarvisMarkVI/6.5 (https://jarvis-gorkem.cloud.run)' };
  const wikiAra = async (lang: 'tr' | 'en'): Promise<Photo | null> => {
    try {
      const u =
        `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4` +
        `&prop=pageimages&piprop=thumbnail|original&pithumbsize=1200&format=json&origin=*`;
      const r = await fetch(u, { headers, signal: AbortSignal.timeout(3_500) });
      if (!r.ok) return null;
      const j: any = await r.json();
      const pages = Object.values(j?.query?.pages ?? {}) as any[];
      pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
      for (const p of pages) {
        const src = p?.thumbnail?.source || p?.original?.source || '';
        if (src && /\.(jpe?g|png|webp)(\?|$)/i.test(src) && !/flag_of|coat_of_arms|map|icon|logo/i.test(src)) {
          return { url: src, credit: `Wikipedia · ${p.title || q}`, kind: 'wiki' };
        }
      }
    } catch {}
    return null;
  };

  // 1) Wikipedia TR ve EN paralel arama (sıralı beklemeyi kaldırır)
  const [trFoto, enFoto] = await Promise.all([wikiAra('tr'), wikiAra('en')]);
  let photo: Photo | null = trFoto ?? enFoto;

  // 2) Wikimedia Commons dosya araması
  if (!photo) {
    try {
      const u =
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6` +
        `&prop=imageinfo&iiprop=url|mime&iiurlwidth=1200&format=json&origin=*`;
      const r = await fetch(u, { headers, signal: AbortSignal.timeout(3_500) });
      if (r.ok) {
        const j: any = await r.json();
        const pages = Object.values(j?.query?.pages ?? {}) as any[];
        pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
        for (const p of pages) {
          const info = p?.imageinfo?.[0];
          const mime = String(info?.mime || '');
          const src = info?.thumburl || info?.url || '';
          if (src && /^image\/(jpeg|png|webp)$/i.test(mime)) {
            photo = { url: src, credit: 'Wikimedia Commons', kind: 'wiki' };
            break;
          }
        }
      }
    } catch {}
  }

  webImgCache.set(key, photo);
  return photo;
}

/** Kullanıcı görsel/fotoğraf/çizim istediğinde en uygun görseli üretir veya gerçek fotoğraf bulur. */
export async function gorselBulVeyaUret(konu: string, cizimIsteniyorMu: boolean): Promise<Photo | null> {
  if (cizimIsteniyorMu) {
    const ai = await generateImage(konu, { freeform: true });
    if (ai) return ai;
    return searchWebImage(konu);
  }
  // Fotoğraf/görsel göster: önce gerçek yüksek çözünürlüklü fotoğraf ara, yoksa Gemini ile üret!
  const gercek = await searchWebImage(konu);
  if (gercek) return gercek;
  return generateImage(konu, { freeform: true });
}
