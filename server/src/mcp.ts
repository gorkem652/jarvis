// Hermes MCP (Model Context Protocol) İstemcisi + Canlı Web Arama & Sayfa Okuyucu
// - SSRF korumalı (özel IP / metadata / localhost erişimleri engelli)
// - Uzak HTTP JSON-RPC MCP sunucularına bağlanır, tools/list ile araçları otomatik keşfeder, tools/call ile çalıştırır
import crypto from 'node:crypto';

export interface McpAracBilgi {
  ad: string;
  aciklama: string;
  sema?: Record<string, unknown>;
}

export interface McpSunucu {
  id: string;
  ad: string;
  url: string;
  token?: string;
  aktif: boolean;
  araclar: McpAracBilgi[];
  sonKontrol: string | null;
  hata?: string;
}

export interface WebAramaSonucu {
  baslik: string;
  url: string;
  ozet: string;
}

export interface WebSayfaSonucu {
  ok: boolean;
  url: string;
  baslik: string;
  metin: string;
  hash: string;
  hata?: string;
}

/** SSRF koruması: yalnızca genel internet http/https adreslerine izin ver */
export function guvenliGenelUrl(ham: string): URL | null {
  try {
    const u = new URL(ham.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '0.0.0.0' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h === 'metadata.google.internal' ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^169\.254\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.startsWith('[') ||
      h.includes(':')
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

function htmlTemizle(html: string): { baslik: string; metin: string } {
  const titleM = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const baslik = (titleM?.[1] || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  const metin = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  return { baslik, metin };
}

/** Canlı web sayfasını okur (SSRF korumalı, temiz metin + değişim takibi için SHA-1 hash) */
export async function webSayfaOku(hamUrl: string, maxKarakter = 5500): Promise<WebSayfaSonucu> {
  const u = guvenliGenelUrl(hamUrl);
  if (!u) {
    return { ok: false, url: hamUrl, baslik: '', metin: '', hash: '', hata: 'Geçersiz veya engelli (yerel/özel) URL.' };
  }
  try {
    const r = await fetch(u.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; JarvisMarkV/5.2; +https://jarvis-gorkem.cloud.run)',
        Accept: 'text/html,application/json,text/plain;q=0.9,*/*;q=0.8',
        'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.7',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      return { ok: false, url: u.toString(), baslik: '', metin: '', hash: '', hata: `HTTP ${r.status}` };
    }
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const raw = (await r.text()).slice(0, 200_000);
    const { baslik, metin } = ct.includes('html') ? htmlTemizle(raw) : { baslik: u.hostname, metin: raw.replace(/\s+/g, ' ').trim() };
    const kirpilmis = metin.slice(0, maxKarakter);
    const hash = crypto.createHash('sha1').update(kirpilmis.slice(0, 2000)).digest('hex').slice(0, 12);
    return { ok: true, url: u.toString(), baslik: baslik || u.hostname, metin: kirpilmis, hash };
  } catch (e: any) {
    return { ok: false, url: u.toString(), baslik: '', metin: '', hash: '', hata: String(e?.message || 'Bağlantı hatası').slice(0, 160) };
  }
}

/** Canlı web araması (DuckDuckGo Lite HTML + Türkçe Wikipedia yedek) */
export async function webAra(sorgu: string, limit = 6): Promise<WebAramaSonucu[]> {
  const q = sorgu.trim();
  if (!q) return [];
  const sonuclar: WebAramaSonucu[] = [];

  try {
    const r = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=tr-tr`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.7',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (r.ok) {
      const html = await r.text();
      const bloklar = html.split(/class="result\s/g).slice(1, limit + 4);
      for (const b of bloklar) {
        const linkM = /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(b);
        if (!linkM) continue;
        let href = linkM[1];
        const uddg = /uddg=([^&]+)/.exec(href);
        if (uddg) {
          try { href = decodeURIComponent(uddg[1]); } catch { /* */ }
        }
        const baslik = htmlTemizle(linkM[2]).metin;
        const ozetM = /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/i.exec(b);
        const ozet = ozetM ? htmlTemizle(ozetM[1]).metin : '';
        if (baslik && href.startsWith('http')) {
          sonuclar.push({ baslik, url: href, ozet });
        }
        if (sonuclar.length >= limit) break;
      }
    }
  } catch { /* Wikipedia yedeğine geç */ }

  if (sonuclar.length < 3) {
    const extras = await Promise.all([
      fetch(
        `https://tr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=3`,
        { signal: AbortSignal.timeout(5_000) },
      )
        .then(r => (r.ok ? r.json() : null))
        .then((wj: any): WebAramaSonucu[] =>
          (wj?.query?.search ?? []).map((item: any) => ({
            baslik: String(item.title || ''),
            url: `https://tr.wikipedia.org/wiki/${encodeURIComponent(String(item.title || '').replace(/\s+/g, '_'))}`,
            ozet: htmlTemizle(String(item.snippet || '')).metin,
          })),
        )
        .catch(() => [] as WebAramaSonucu[]),
      fetch(
        `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&hitsPerPage=3&tags=story`,
        { signal: AbortSignal.timeout(5_000) },
      )
        .then(r => (r.ok ? r.json() : null))
        .then((hj: any): WebAramaSonucu[] =>
          (hj?.hits ?? [])
            .filter((h: any) => h?.title && (h?.url || h?.objectID))
            .map((h: any) => ({
              baslik: String(h.title),
              url: String(h.url || `https://news.ycombinator.com/item?id=${h.objectID}`),
              ozet: `HN (${h.points ?? 0} puan · ${h.num_comments ?? 0} yorum)`,
            })),
        )
        .catch(() => [] as WebAramaSonucu[]),
      fetch(
        `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=3`,
        { headers: { 'User-Agent': 'JarvisMarkIX/1.0', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(5_000) },
      )
        .then(r => (r.ok ? r.json() : null))
        .then((gj: any): WebAramaSonucu[] =>
          (gj?.items ?? []).map((repo: any) => ({
            baslik: `GitHub: ${repo.full_name} (⭐ ${repo.stargazers_count})`,
            url: String(repo.html_url || ''),
            ozet: String(repo.description || '').slice(0, 180),
          })),
        )
        .catch(() => [] as WebAramaSonucu[]),
    ]);
    for (const grp of extras) {
      for (const item of grp) {
        if (item.baslik && item.url && !sonuclar.some(s => s.url === item.url)) sonuclar.push(item);
      }
    }
  }

  return sonuclar.slice(0, limit);
}

// ================================================================== MCP JSON-RPC 2.0 İSTEMCİSİ

async function mcpRpc(url: string, token: string | undefined, method: string, params: Record<string, unknown> = {}): Promise<any> {
  const u = guvenliGenelUrl(url);
  if (!u) throw new Error('Geçersiz veya yerel MCP sunucu adresi.');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;

  const r = await fetch(u.toString(), {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw new Error(`MCP HTTP ${r.status}: ${t.slice(0, 140)}`);
  }
  const ct = (r.headers.get('content-type') || '').toLowerCase();
  const raw = await r.text();
  // Streamable HTTP MCP bazen text/event-stream (data: {...}) döndürür
  let parsed: any = null;
  if (ct.includes('event-stream') || raw.trim().startsWith('event:') || raw.trim().startsWith('data:')) {
    for (const line of raw.split('\n')) {
      if (line.startsWith('data:')) {
        try {
          const j = JSON.parse(line.slice(5).trim());
          if (j?.result !== undefined || j?.error !== undefined) parsed = j;
        } catch { /* */ }
      }
    }
  } else {
    parsed = JSON.parse(raw);
  }
  if (!parsed) throw new Error('MCP sunucusundan geçerli JSON-RPC yanıtı alınamadı.');
  if (parsed.error) throw new Error(String(parsed.error.message || JSON.stringify(parsed.error)).slice(0, 180));
  return parsed.result;
}

export async function mcpAraclariKesfet(url: string, token?: string): Promise<McpAracBilgi[]> {
  try {
    await mcpRpc(url, token, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'jarvis-mark-v-hermes', version: '5.2.0' },
    });
  } catch { /* stateless MCP sunucuları initialize gerektirmeyebilir */ }

  const res = await mcpRpc(url, token, 'tools/list', {});
  const tools = Array.isArray(res?.tools) ? res.tools : [];
  return tools.slice(0, 40).map((t: any) => ({
    ad: String(t.name || ''),
    aciklama: String(t.description || '').slice(0, 220),
    sema: typeof t.inputSchema === 'object' ? t.inputSchema : undefined,
  })).filter((t: McpAracBilgi) => t.ad);
}

export async function mcpAracCalistir(sunucu: McpSunucu, aracAdi: string, argumanlar: Record<string, unknown> = {}): Promise<string> {
  const res = await mcpRpc(sunucu.url, sunucu.token, 'tools/call', { name: aracAdi, arguments: argumanlar });
  if (Array.isArray(res?.content)) {
    return res.content
      .map((c: any) => (typeof c?.text === 'string' ? c.text : JSON.stringify(c)))
      .join('\n')
      .slice(0, 5000);
  }
  return JSON.stringify(res ?? {}).slice(0, 5000);
}
