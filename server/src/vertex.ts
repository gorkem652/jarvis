// Google Cloud Console (Vertex AI Express & Native Gemini REST) bağdaştırıcısı.
// OpenAI biçimindeki sohbet, araç çağrısı (tool_calls), görsel (image_url) ve ses (input_audio)
// isteklerini doğrudan `aiplatform.googleapis.com/v1/publishers/google/models/...`
// (veya `generativelanguage.googleapis.com/v1beta/models/...`) native REST uç noktasına çevirir.
import type { ChatMessage, ChatResponse, ContentPart, StreamResult } from './routellm.js';

export const VERTEX_BASE_URL = 'https://aiplatform.googleapis.com/v1/publishers/google/models';
export const VERTEX_BETA_BASE_URL = 'https://aiplatform.googleapis.com/v1beta1/publishers/google/models';
export const GEMINI_NATIVE_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export const VERTEX_MODELLER = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
];

export function vertexProjectBaseUrl(projectId: string, location = 'global'): string {
  const pid = projectId.trim().replace(/[^a-zA-Z0-9._:-]/g, '');
  const loc = location.trim().replace(/[^a-zA-Z0-9-]/g, '') || 'global';
  const host = loc === 'global' ? 'aiplatform.googleapis.com' : `${loc}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${encodeURIComponent(pid)}/locations/${encodeURIComponent(loc)}/publishers/google/models`;
}

export function gecerliVertexAdresiMi(url: string): boolean {
  return (
    url === VERTEX_BASE_URL ||
    url === VERTEX_BETA_BASE_URL ||
    url === GEMINI_NATIVE_BASE_URL ||
    /^https:\/\/(?:[a-z0-9-]+-)?aiplatform\.googleapis\.com\/v1(?:beta1)?\/projects\/[a-zA-Z0-9._:-]+\/locations\/[a-z0-9-]+\/publishers\/google\/models$/.test(url)
  );
}

/** Google REST API JSON hata gövdesinden insan okunur kısa mesajı ayıklar (anahtar asla dönmez) */
export function googleHataMesajiAyikla(raw: string): string {
  const temiz = (raw || '').trim();
  if (!temiz) return '';
  try {
    const parsed = JSON.parse(temiz);
    const err = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    if (err) {
      const code = err.status || err.code || '';
      const msg = String(err.message || '').replace(/\s+/g, ' ').trim();
      return [code, msg].filter(Boolean).join(': ').slice(0, 260);
    }
  } catch {}
  return temiz.replace(/\s+/g, ' ').slice(0, 220);
}

function schemaTemizle(obj: any): any {
  if (Array.isArray(obj)) return obj.map(schemaTemizle);
  if (!obj || typeof obj !== 'object') return obj;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'additionalProperties' || k === '$schema' || k === 'strict' || k === 'default') continue;
    out[k] = schemaTemizle(v);
  }
  return out;
}

function dataUrlParcala(url: string): { mimeType: string; data: string } | null {
  const m = /^data:([^;,]+);base64,(.+)$/s.exec(url);
  if (!m) return null;
  return { mimeType: m[1], data: m[2] };
}

function contentPartCevir(p: ContentPart): Record<string, unknown> | null {
  if (p.type === 'text') return { text: p.text };
  if (p.type === 'image_url') {
    const parsed = dataUrlParcala(p.image_url?.url || '');
    if (parsed) return { inlineData: parsed };
    return null;
  }
  if (p.type === 'input_audio') {
    const fmt = (p.input_audio?.format || 'wav').toLowerCase();
    const mimeType = fmt === 'mp3' ? 'audio/mpeg' : fmt === 'ogg' ? 'audio/ogg' : fmt === 'webm' ? 'audio/webm' : `audio/${fmt}`;
    return { inlineData: { mimeType, data: p.input_audio.data } };
  }
  return null;
}

export function openaiToVertexBody(body: Record<string, unknown>): Record<string, unknown> {
  const messages = Array.isArray(body.messages) ? (body.messages as ChatMessage[]) : [];
  const systemParts: { text: string }[] = [];
  const contents: { role: 'user' | 'model'; parts: Record<string, unknown>[] }[] = [];
  const callIdToName = new Map<string, string>();

  const pushTurn = (role: 'user' | 'model', parts: Record<string, unknown>[]) => {
    if (!parts.length) return;
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push(...parts);
    } else {
      contents.push({ role, parts });
    }
  };

  for (const m of messages) {
    if (m.role === 'system') {
      const txt = typeof m.content === 'string'
        ? m.content
        : Array.isArray(m.content)
          ? m.content.filter((c): c is { type: 'text'; text: string } => c.type === 'text').map(c => c.text).join('\n')
          : '';
      if (txt.trim()) systemParts.push({ text: txt });
      continue;
    }

    if (m.role === 'user') {
      const parts: Record<string, unknown>[] = [];
      if (typeof m.content === 'string' && m.content) {
        parts.push({ text: m.content });
      } else if (Array.isArray(m.content)) {
        for (const p of m.content) {
          const conv = contentPartCevir(p);
          if (conv) parts.push(conv);
        }
      }
      pushTurn('user', parts);
      continue;
    }

    if (m.role === 'assistant') {
      const parts: Record<string, unknown>[] = [];
      if (typeof m.content === 'string' && m.content) parts.push({ text: m.content });
      if (Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          const fnName = tc.function?.name || '';
          if (!fnName) continue;
          if (tc.id) callIdToName.set(tc.id, fnName);
          let parsedArgs: Record<string, unknown> = {};
          try {
            const j = JSON.parse(tc.function.arguments || '{}');
            if (j && typeof j === 'object') parsedArgs = j;
          } catch {}
          parts.push({ functionCall: { name: fnName, args: parsedArgs } });
        }
      }
      pushTurn('model', parts);
      continue;
    }

    if (m.role === 'tool') {
      const fnName = (m.tool_call_id && callIdToName.get(m.tool_call_id)) || 'tool_result';
      const raw = typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '');
      let respObj: Record<string, unknown>;
      try {
        const parsed = JSON.parse(raw);
        respObj = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : { result: parsed };
      } catch {
        respObj = { result: raw };
      }
      pushTurn('user', [{ functionResponse: { name: fnName, response: respObj } }]);
    }
  }

  if (!contents.length) contents.push({ role: 'user', parts: [{ text: 'Merhaba' }] });

  const out: Record<string, unknown> = { contents };
  if (systemParts.length) out.systemInstruction = { parts: systemParts };

  const genCfg: Record<string, unknown> = {};
  if (typeof body.temperature === 'number') genCfg.temperature = body.temperature;
  if (typeof body.max_tokens === 'number') genCfg.maxOutputTokens = body.max_tokens;
  if (body.reasoning_effort === 'minimal' || body.reasoning_effort === 'none') {
    genCfg.thinkingConfig = { thinkingBudget: 0 };
  } else if (body.reasoning_effort === 'low') {
    genCfg.thinkingConfig = { thinkingBudget: 512 };
  }
  if (Object.keys(genCfg).length) out.generationConfig = genCfg;

  if (Array.isArray(body.tools) && body.tools.length) {
    const decls = (body.tools as any[])
      .map(t => t?.function)
      .filter(fn => fn && fn.name)
      .map(fn => ({
        name: String(fn.name),
        description: String(fn.description || ''),
        ...(fn.parameters ? { parameters: schemaTemizle(fn.parameters) } : {}),
      }));
    if (decls.length) out.tools = [{ functionDeclarations: decls }];
  }

  return out;
}

function vertexCandidatesToMessage(j: any): { content: string; tool_calls: NonNullable<ChatMessage['tool_calls']>; finish_reason: string } {
  const cand = j?.candidates?.[0];
  const parts: any[] = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
  let content = '';
  const tool_calls: NonNullable<ChatMessage['tool_calls']> = [];
  let callIdx = 0;

  for (const p of parts) {
    if (typeof p?.text === 'string' && !p?.thought) content += p.text;
    if (p?.functionCall?.name) {
      tool_calls.push({
        id: `vertex_call_${Date.now()}_${callIdx++}`,
        type: 'function',
        function: {
          name: String(p.functionCall.name),
          arguments: JSON.stringify(p.functionCall.args ?? {}),
        },
      });
    }
  }
  const finish_reason = tool_calls.length ? 'tool_calls' : String(cand?.finishReason || 'stop').toLowerCase();
  return { content, tool_calls, finish_reason };
}

export async function vertexGenerateContent(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  body: Record<string, unknown>;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; status: number; response?: ChatResponse; errorText?: string }> {
  const f = opts.fetchFn || fetch;
  const base = opts.baseUrl.replace(/\/+$/, '');
  const url = `${base}/${encodeURIComponent(opts.model)}:generateContent`;
  const vBody = openaiToVertexBody(opts.body);
  const res = await f(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
    body: JSON.stringify(vBody),
    signal: opts.signal,
  });
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 400 && opts.body.reasoning_effort && /thinking|budget|unknown name/i.test(text)) {
      const { reasoning_effort: _drop, ...temiz } = opts.body;
      return vertexGenerateContent({ ...opts, body: temiz });
    }
    return { ok: false, status: res.status, errorText: text };
  }
  const j = JSON.parse(text);
  const { content, tool_calls, finish_reason } = vertexCandidatesToMessage(j);
  const response: ChatResponse = {
    model: opts.model,
    choices: [
      {
        message: {
          role: 'assistant',
          content: content || null,
          ...(tool_calls.length ? { tool_calls } : {}),
        },
        finish_reason,
      },
    ],
  };
  return { ok: true, status: res.status, response };
}

export async function vertexStreamContent(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  body: Record<string, unknown>;
  onContent?: (delta: string, full: string) => void;
  signal?: AbortSignal;
}): Promise<StreamResult> {
  const t0 = performance.now();
  const base = opts.baseUrl.replace(/\/+$/, '');
  const url = `${base}/${encodeURIComponent(opts.model)}:streamGenerateContent?alt=sse`;
  const vBody = openaiToVertexBody(opts.body);

  const ilkBaytAc = new AbortController();
  const ilkBaytTimer = setTimeout(() => ilkBaytAc.abort(new DOMException('İlk yanıt zaman aşımı', 'TimeoutError')), 6_500);
  const timeout = AbortSignal.timeout(35_000);
  const combined = opts.signal ? AbortSignal.any([opts.signal, timeout, ilkBaytAc.signal]) : AbortSignal.any([timeout, ilkBaytAc.signal]);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
      body: JSON.stringify(vBody),
      signal: combined,
    });
  } catch (e) {
    clearTimeout(ilkBaytTimer);
    throw e;
  }

  if (!res.ok || !res.body) {
    clearTimeout(ilkBaytTimer);
    const errText = await res.text();
    if (res.status === 400 && opts.body.reasoning_effort && /thinking|budget|unknown name/i.test(errText)) {
      const { reasoning_effort: _drop, ...temiz } = opts.body;
      return vertexStreamContent({ ...opts, body: temiz });
    }
    const err: any = new Error(`Vertex AI ${res.status}: ${errText.slice(0, 300)}`);
    err.status = res.status;
    err.body = errText;
    throw err;
  }

  const dec = new TextDecoder();
  let buf = '';
  let content = '';
  let firstTokenMs: number | null = null;
  const tool_calls: NonNullable<ChatMessage['tool_calls']> = [];
  let callIdx = 0;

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
        const parts: any[] = Array.isArray(j?.candidates?.[0]?.content?.parts) ? j.candidates[0].content.parts : [];
        for (const p of parts) {
          if (typeof p?.text === 'string' && p.text && !p?.thought) {
            if (firstTokenMs === null) firstTokenMs = Math.round(performance.now() - t0);
            content += p.text;
            opts.onContent?.(p.text, content);
          }
          if (p?.functionCall?.name) {
            if (firstTokenMs === null) firstTokenMs = Math.round(performance.now() - t0);
            tool_calls.push({
              id: `vertex_call_${Date.now()}_${callIdx++}`,
              type: 'function',
              function: {
                name: String(p.functionCall.name),
                arguments: JSON.stringify(p.functionCall.args ?? {}),
              },
            });
          }
        }
      }
    }
  } finally {
    clearTimeout(ilkBaytTimer);
  }

  return {
    content,
    tool_calls,
    model: opts.model,
    firstTokenMs,
    totalMs: Math.round(performance.now() - t0),
  };
}
