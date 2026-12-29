// Ses tanıma (STT) RouteLLM'den: tarayıcının Web Speech API'si iPhone'da güvenilir değil, yalnızca yedek.
// Ölçüm (5 Ekim 2026): /audio/transcriptions RouteLLM'de yok (404). Ses girdili sohbet modelleri arasında
// gemini-2.5-flash 2,7 sn'de birebir doğru yazdı; gemini-2.5-pro 9 sn; gpt-audio-1.5 metni bozdu.
import { API_KEY, BASE_URL, MOCK, PROVIDER, STT_MODEL, beyinDinle, routellm, yetki, type ChatResponse } from './routellm.js';
import { yedekSohbetModelleri } from './providers.js';

export { STT_MODEL };
/** Sunucuda ses tanıma var mı (yoksa istemci tarayıcının ses tanımasını kullanır) */
export const sttVar = () => !MOCK && !!PROVIDER.stt && !!STT_MODEL;
// Sağlayıcının yeteneği biliniyorsa doğrudan o yol; Abacus'ta /audio/transcriptions yok, ilk denemede öğrenilir
let transcriptionsEndpoint: boolean | null = null;
beyinDinle(() => { transcriptionsEndpoint = PROVIDER.stt === 'transcriptions' ? true : PROVIDER.stt === 'chat-audio' && PROVIDER.id !== 'abacus' ? false : null; });

/** MediaRecorder MIME türü → RouteLLM input_audio biçimi */
export function audioFormat(mime: string): string | null {
  const m = mime.toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return null;
}

/** Gemini native generateContent için temiz MIME türü (codec eki olmadan) */
function geminiAudioMime(mime: string, format: string): string {
  const temiz = mime.split(';')[0].trim().toLowerCase();
  if (temiz.startsWith('audio/')) return temiz;
  if (format === 'webm') return 'audio/webm';
  if (format === 'm4a') return 'audio/mp4';
  if (format === 'ogg') return 'audio/ogg';
  if (format === 'wav') return 'audio/wav';
  return 'audio/mpeg';
}

/**
 * "Jarvis"in yanlış duyulmuş biçimleri (cümlenin başında, hitap olarak). Yalnızca gerçek bir Türkçe kelime olmayanlar:
 * "Ceviz" ya da "Charlie" gerçek kelime olabilir, onları sistem talimatı bağlamdan anlar.
 */
const YANLIS_HITAP = /^(\s*(?:hey\s+)?)(?:cervis|cerviz|çarvis|çarviz|şarvis|carvis|carviz|jervis|jerviz|jarviz|jarvıs|jarus|jarvus|garvis|javis|jarves|jarbis|ciervis|carves)(?=[\s,.!?]|$)/iu;
export const hitapDuzelt = (text: string) => text.replace(YANLIS_HITAP, '$1Jarvis');

/** Ses tanımaya verilen bağlam: konuşmanın son mesajları (kısa) */
export function sttIstemi(baglam: string[]): string {
  const temel = 'Bu Türkçe ses kaydını kelimesi kelimesine yazıya dök. Sadece duyduğun konuşmayı yaz; tırnak, açıklama, madde işareti ya da başlık ekleme. Kayıtta konuşma yoksa veya sessizse tamamen BOŞ bırak.\n' +
    'Konuşan kişi "Jarvis" adlı yapay zekâ asistanıyla konuşuyor ("Ceviz", "Charlie", "Cervis" değil "Jarvis"); bazen de "Ultron" veya "Friday" der.';
  const son = baglam.filter(Boolean).slice(-4).map(s => `- ${s.slice(0, 200)}`).join('\n');
  return son ? `${temel}\nKonuşmanın son mesajları (sadece bağlam içindir, ses yoksa asla tekrar etme):\n${son}` : temel;
}

function sttTemizle(raw: string, baglam: string[]): string {
  // Model bazen {"text": "..."} biçiminde dönüyor
  let text = (/^\{\s*"(?:text|transcript(?:ion)?)"\s*:\s*"([\s\S]*)"\s*\}$/.exec(raw)?.[1] ?? raw).replace(/^["“]|["”]$/g, '').trim();
  // Sessiz kayıtta model bazen kendi talimatını ya da önceki mesaj listesini geri döndürüyor
  const f = text.toLocaleLowerCase('tr');
  if (/kelimesi kelimesine|yazıya dök|duyduğun (metni|konuşmayı)|konuşma yok|ses yok|son mesajları|tamamen boş|^\W*$/.test(f)) text = '';
  if (text && baglam.some(b => { const t = b.trim().toLocaleLowerCase('tr'); return t.length > 5 && f.includes(t); })) text = '';
  return hitapDuzelt(text);
}

/** Gemini yerel ucu audio/webm, ogg, mp4, wav biçimlerinin tamamını doğrudan destekler (OpenAI uyumlu uç webm'i reddeder) */
async function geminiNativeStt(audio: Buffer, mimeType: string, baglam: string[]): Promise<{ raw: string; model: string }> {
  const adaylar = [...new Set([STT_MODEL, 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].filter(Boolean))].slice(0, 4);
  const base = PROVIDER.id === 'vertex' && BASE_URL ? BASE_URL.replace(/\/+$/, '') : 'https://generativelanguage.googleapis.com/v1beta/models';
  let sonHata = 'Gemini STT hatası';
  for (const model of adaylar) {
    const r = await fetch(`${base}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
      signal: AbortSignal.timeout(8_500),
      body: JSON.stringify({
        generationConfig: { temperature: 0 },
        contents: [
          {
            parts: [
              { inlineData: { mimeType, data: audio.toString('base64') } },
              { text: sttIstemi(baglam) },
            ],
          },
        ],
      }),
    }).catch(() => null);
    if (r?.ok) {
      const j: any = await r.json().catch(() => ({}));
      const raw = (j?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p?.text ?? '').join('').trim();
      return { raw, model };
    }
    const status = r?.status ?? 0;
    const body = r ? await r.text().catch(() => '') : 'bağlantı yok';
    sonHata = `Gemini STT HTTP ${status}: ${body.slice(0, 160)}`;
    if (status === 401 || status === 403) break;
  }
  throw new Error(sonHata);
}

export async function transcribe(audio: Buffer, mime: string, baglam: string[] = []): Promise<{ text: string; model: string; ms: number }> {
  if (!sttVar()) throw new Error('sunucuda ses tanıma yok');
  const t0 = Date.now();
  const format = audioFormat(mime);
  if (!format) throw new Error(`desteklenmeyen ses biçimi: ${mime}`);

  if (PROVIDER.id === 'gemini' || PROVIDER.id === 'vertex') {
    const { raw, model } = await geminiNativeStt(audio, geminiAudioMime(mime, format), baglam);
    return { text: sttTemizle(raw, baglam), model, ms: Date.now() - t0 };
  }

  if (transcriptionsEndpoint !== false) {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), `kayit.${format}`);
    form.append('model', STT_MODEL);
    form.append('language', 'tr');
    form.append('prompt', ['Jarvis', 'Ultron', ...baglam.slice(-2)].join('. ').slice(0, 600));
    const r = await fetch(`${BASE_URL}/audio/transcriptions`, { method: 'POST', headers: yetki(), body: form }).catch(() => null);
    if (r?.ok) {
      transcriptionsEndpoint = true;
      const j: any = await r.json();
      return { text: hitapDuzelt(String(j.text ?? '').trim()), model: STT_MODEL, ms: Date.now() - t0 };
    }
    if (PROVIDER.stt === 'transcriptions') throw new Error(`ses tanıma HTTP ${r?.status ?? 'bağlantı yok'}`);
    transcriptionsEndpoint = false;
  }

  const resp = await routellm<ChatResponse>('/chat/completions', {
    model: STT_MODEL,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'input_audio', input_audio: { data: audio.toString('base64'), format } },
          { type: 'text', text: sttIstemi(baglam) },
        ],
      },
    ],
  });
  const raw = String(resp.choices?.[0]?.message?.content ?? '').trim();
  return { text: sttTemizle(raw, baglam), model: resp.model ?? STT_MODEL, ms: Date.now() - t0 };
}
