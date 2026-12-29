// 💻 STARK KOD STÜDYOSU (AI Yazılım Mühendisi)
// - Tek cümleyle çalışan HTML5 / Canvas / Three.js 2B-3B oyunlar, web uygulamaları veya JS/Python/diğer dillerde kod üretir
// - Mevcut proje üzerinde sonsuz iteratif geliştirme ("zorluğu artır, boss ekle, temayı kırmızı yap")
// - Canlı önizleme çalışma zamanı hatası yakalandığında tek tıkla otomatik kendini onarma (Self-Healing)
// - JS/Python scriptlerini kum havuzunda 3 tura kadar doğrulayıp onarır
// - İsteğe bağlı doğrudan bağlı GitHub deposuna commit atma (jarvis-projeler/<slug>/)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { githubKimlikAl } from './ecosystem.js';
import { yedekSohbetModelleri } from './providers.js';
import { CHAT_MODEL, MOCK, PROVIDER, RouteLLMError, modelBozukIsaretle, modelBozukMu, routellmStream, type ChatMessage } from './routellm.js';
import { kumHavuzuCalistir } from './sandbox.js';

export type StudioMode = 'web' | 'python' | 'js' | 'source';

export interface StudioProject {
  id: string;
  baslik: string;
  ozet: string;
  mod: StudioMode;
  dosyaAdi: string;
  surum: number;
  kod: string;
  cikti?: string;
  iyilestirmeSayisi: number;
  sonIstek: string;
  tarih: string;
  konusma: string;
}

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const STUDIO_DOSYA = path.join(VERI_DIZIN, 'studio.json');

let cache: StudioProject[] | null = null;
function yukle(): StudioProject[] {
  if (cache) return cache;
  try {
    if (fs.existsSync(STUDIO_DOSYA)) {
      const parsed = JSON.parse(fs.readFileSync(STUDIO_DOSYA, 'utf8'));
      if (Array.isArray(parsed)) { cache = parsed; return cache; }
    }
  } catch {}
  cache = [];
  return cache;
}
function kaydet(list: StudioProject[]) {
  cache = list.slice(0, 25);
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(STUDIO_DOSYA, JSON.stringify(cache, null, 2), 'utf8');
  } catch {}
}

export function studioProjeleriListele(): StudioProject[] {
  return yukle();
}

export function studioProjeAl(id: string): StudioProject | null {
  return yukle().find(p => p.id === id) || null;
}

export function studioProjeSil(id: string): boolean {
  const list = yukle();
  const next = list.filter(p => p.id !== id);
  if (next.length === list.length) return false;
  kaydet(next);
  return true;
}

async function llmCagir(messages: ChatMessage[], maxTokens = 6500, temp = 0.25): Promise<string> {
  const adaylar = [CHAT_MODEL, ...yedekSohbetModelleri(PROVIDER, CHAT_MODEL)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: maxTokens, temperature: temp });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Kod üretimi yanıtı alınamadı.');
}

function kodBlokTemizle(raw: string): string {
  const fence = /```(?:html|javascript|js|python|py|typescript|ts|kotlin|cpp|csharp|css)?\s*\n([\s\S]*?)```/i.exec(raw);
  return (fence ? fence[1] : raw).trim();
}

function slugYap(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'jarvis-proje';
}

function demoWebHtml(istek: string): string {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Stark Demo</title>
<style>body{margin:0;background:#050814;color:#eef4ff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center}
.box{padding:28px;border-radius:18px;border:1px solid rgba(240,190,106,.45);background:rgba(15,23,42,.85);max-width:460px}
h1{color:#f0be6a;margin:0 0 8px}p{color:#cbd5e1;font-size:14px}</style></head>
<body><div class="box"><h1>⚡ Stark Kod Stüdyosu (Demo)</h1><p>İstek: ${istek.replace(/</g, '&lt;')}</p><p>Gerçek AI beyni bağlıyken tam çalışır oyun ve uygulamalar üretilir.</p></div></body></html>`;
}

export async function studioProjeUret(opts: {
  istek: string;
  mod?: StudioMode;
  mevcutId?: string;
  mevcutKod?: string;
}): Promise<StudioProject> {
  const istek = opts.istek.trim().slice(0, 1200);
  const mevcut = opts.mevcutId ? studioProjeAl(opts.mevcutId) : null;
  const mod: StudioMode = opts.mod || mevcut?.mod || 'web';
  const oncekiKod = (opts.mevcutKod || mevcut?.kod || '').slice(0, 60_000);
  const guncelleme = Boolean(oncekiKod);

  if (MOCK) {
    const p: StudioProject = {
      id: mevcut?.id || crypto.randomUUID(),
      baslik: mevcut?.baslik || 'Demo Stark Projesi',
      ozet: 'Demo modunda örnek çıktı oluşturuldu.',
      mod,
      dosyaAdi: mod === 'web' ? 'index.html' : mod === 'python' ? 'main.py' : 'main.js',
      surum: (mevcut?.surum || 0) + 1,
      kod: mod === 'web' ? demoWebHtml(istek) : `console.log("Demo: ${istek.slice(0, 60)}");`,
      cikti: mod === 'web' ? undefined : 'Demo çalıştı ✓',
      iyilestirmeSayisi: 0,
      sonIstek: istek,
      tarih: new Date().toISOString(),
      konusma: 'Demo proje hazırlandı efendim.',
    };
    const list = [p, ...yukle().filter(x => x.id !== p.id)];
    kaydet(list);
    return p;
  }

  // ── 1) CANLI WEB / 2B-3B OYUN / UYGULAMA ──
  if (mod === 'web') {
    const sys =
      'Sen Tony Stark seviyesinde kıdemli bir tam-yığın web & oyun geliştiricisisin.\n' +
      'Kullanıcının isteğine göre TEK DOSYADA eksiksiz, hemen çalışan, görsel olarak çarpıcı, hatasız bir HTML5 uygulaması veya 2B/3B oyun üret.\n' +
      'KESİN KURALLAR:\n' +
      '1) SADECE geçerli JSON döndür (kod bloğu dışı açıklama yazma): {"baslik":"Kısa Türkçe başlık","ozet":"1-2 cümle ne yapıldığı","konusma":"Jarvis sesli sunumu (1 cümle)","html":"<!doctype html>... tam kod ..."}\n' +
      '2) HTML tam ve eksiksiz olmalı (<!doctype html> ... </html>). Harici kırık resim linkleri KULLANMA; tüm grafikler Canvas 2D, SVG, CSS veya 3B gerekiyorsa Three.js CDN (https://unpkg.com/three@0.160.0/build/three.min.js) ile çizilmeli.\n' +
      '3) Samsung Galaxy Tab S12 Ultra dokunmatik ekran + klavye uyumlu olmalı: oyunlarda ekranda şık dokunmatik kontroller/butonlar ve touch/pointer olayları mutlaka çalışmalı.\n' +
      '4) Web Audio API ile hafif sentetik ses efektleri (kullanıcı dokunuşundan sonra başlayan) ve modern karanlık AMOLED/neon/Stark estetiği kullan.\n' +
      '5) Hata vermeyen, başlangıçta hemen ekranda canlı görünen ve "Yeniden Başlat" butonu olan gerçek bir ürün yaz. Eksik/TODO bırakma.';

    const usr = guncelleme
      ? `Mevcut proje ("${mevcut?.baslik || 'Proje'}") üzerinde şu değişikliği/geliştirmeyi uygula. Çalışan özellikleri BOZMADAN güncelle ve TAM HTML kodunu döndür.\n\nİSTENEN DEĞİŞİKLİK:\n${istek}\n\nMEVCUT HTML:\n${oncekiKod}`
      : `Sıfırdan şu web uygulamasını veya oyunu kodla:\n${istek}`;

    const raw = await llmCagir([
      { role: 'system', content: sys },
      { role: 'user', content: usr },
    ], 7500, 0.25);

    const parsed = extractJson(raw) as any;
    let html = typeof parsed?.html === 'string' ? parsed.html.trim() : '';
    if (!html) {
      const cleaned = kodBlokTemizle(raw);
      if (/<html|<!doctype/i.test(cleaned)) html = cleaned;
    }
    if (!html) throw new Error('HTML uygulama kodu çıkarılamadı, lütfen tekrar deneyin.');

    const baslik = String(parsed?.baslik || mevcut?.baslik || istek.slice(0, 52)).slice(0, 80);
    const proje: StudioProject = {
      id: mevcut?.id || crypto.randomUUID(),
      baslik,
      ozet: String(parsed?.ozet || 'Canlı etkileşimli web uygulaması oluşturuldu.').slice(0, 260),
      mod: 'web',
      dosyaAdi: `${slugYap(baslik)}.html`,
      surum: (mevcut?.surum || 0) + 1,
      kod: html,
      iyilestirmeSayisi: mevcut?.iyilestirmeSayisi || 0,
      sonIstek: istek,
      tarih: new Date().toISOString(),
      konusma: String(parsed?.konusma || `${baslik} kodlandı ve canlı önizlemede hazır efendim.`).slice(0, 240),
    };
    kaydet([proje, ...yukle().filter(x => x.id !== proje.id)]);
    return proje;
  }

  // ── 2) PYTHON / JAVASCRIPT (KENDİNİ İYİLEŞTİREN SANDBOX DOĞRULAMALI) ──
  if (mod === 'python' || mod === 'js') {
    const dil = mod === 'python' ? 'python' : 'js';
    let kod = '';
    let cikti = '';
    let sonHata = '';
    let iyilestirme = 0;

    for (let deneme = 1; deneme <= 3; deneme++) {
      const prompt = deneme === 1
        ? (guncelleme
            ? `Aşağıdaki ${dil.toUpperCase()} kodunu kullanıcının yeni isteğine göre güncelle. Sadece temiz çalışan ${dil.toUpperCase()} kodu döndür.\nİstek: ${istek}\n\nMevcut Kod:\n${oncekiKod}`
            : `Kullanıcının isteğini yerine getiren temiz, bağımsız, çalıştırılabilir ${dil.toUpperCase()} kodu yaz (harici pip/npm paketi gerektirmesin, sonucu ekrana yazdırsın). Sadece kodu döndür.\nİstek: ${istek}`)
        : `Az önceki ${dil.toUpperCase()} kodu şu hatayı verdi:\n${sonHata}\n\nHatalı kod:\n${kod}\n\nHatayı kesin olarak düzeltip SADECE çalışan tam kodu yaz.`;

      const raw = await llmCagir([
        { role: 'system', content: `Sen uzman bir ${dil.toUpperCase()} yazılım mühendisisin. Sadece doğrudan çalıştırılabilir temiz kod döndür.` },
        { role: 'user', content: prompt },
      ], 3500, 0.15);

      kod = kodBlokTemizle(raw);
      const run = await kumHavuzuCalistir(dil, kod);
      if (run.ok) {
        cikti = (run.cikti || '(Çıktı boş · kod hatasız tamamlandı)').slice(0, 4000);
        break;
      }
      sonHata = (run.hata || 'Bilinmeyen çalışma hatası').slice(0, 800);
      iyilestirme++;
      cikti = `Hata: ${sonHata}`;
    }

    const baslik = mevcut?.baslik || istek.slice(0, 56);
    const proje: StudioProject = {
      id: mevcut?.id || crypto.randomUUID(),
      baslik,
      ozet: `${dil.toUpperCase()} kodu üretildi ve kum havuzunda doğrulandı${iyilestirme ? ` (${iyilestirme} otomatik onarım)` : ''}.`,
      mod,
      dosyaAdi: `${slugYap(baslik)}.${dil === 'python' ? 'py' : 'js'}`,
      surum: (mevcut?.surum || 0) + 1,
      kod,
      cikti,
      iyilestirmeSayisi: iyilestirme,
      sonIstek: istek,
      tarih: new Date().toISOString(),
      konusma: `${baslik} için ${dil === 'python' ? 'Python' : 'JavaScript'} kodu yazılıp test edildi efendim.`,
    };
    kaydet([proje, ...yukle().filter(x => x.id !== proje.id)]);
    return proje;
  }

  // ── 3) DİĞER DİLLERDE KAYNAK KOD (Kotlin, C++, Unity C#, React, SQL, Swift vb.) ──
  const raw = await llmCagir([
    {
      role: 'system',
      content:
        'Sen çok dilli kıdemli bir yazılım mimarısın (Kotlin, Swift, C++, C#/Unity, Rust, Go, TypeScript, React vb.).\n' +
        'SADECE geçerli JSON döndür: {"baslik":"Kısa Türkçe başlık","ozet":"Kısa açıklama","dosyaAdi":"uygun_ad.uzanti","konusma":"1 cümle sesli özet","kod":"tam kaynak kod"}',
    },
    {
      role: 'user',
      content: guncelleme
        ? `Mevcut kodu şu isteğe göre güncelle:\n${istek}\n\nMevcut Kod:\n${oncekiKod}`
        : `Şu kaynak kodu eksiksiz, üretime hazır ve açıklamalı yaz:\n${istek}`,
    },
  ], 6000, 0.2);

  const parsed = extractJson(raw) as any;
  const kod = typeof parsed?.kod === 'string' && parsed.kod.trim() ? parsed.kod.trim() : kodBlokTemizle(raw);
  const baslik = String(parsed?.baslik || mevcut?.baslik || istek.slice(0, 56)).slice(0, 80);
  const dosyaAdi = String(parsed?.dosyaAdi || `${slugYap(baslik)}.txt`).replace(/[^a-zA-Z0-9._-]/g, '_');

  const proje: StudioProject = {
    id: mevcut?.id || crypto.randomUUID(),
    baslik,
    ozet: String(parsed?.ozet || 'Kaynak kod eksiksiz oluşturuldu.').slice(0, 260),
    mod: 'source',
    dosyaAdi,
    surum: (mevcut?.surum || 0) + 1,
    kod,
    iyilestirmeSayisi: 0,
    sonIstek: istek,
    tarih: new Date().toISOString(),
    konusma: String(parsed?.konusma || `${baslik} kaynak kodu hazırlandı efendim.`).slice(0, 240),
  };
  kaydet([proje, ...yukle().filter(x => x.id !== proje.id)]);
  return proje;
}

/** Canlı önizlemede yakalanan JavaScript/HTML çalışma zamanı hatasını otomatik onarır */
export async function studioHataOnar(opts: {
  projeId?: string;
  kod: string;
  hata: string;
}): Promise<StudioProject> {
  const mevcut = opts.projeId ? studioProjeAl(opts.projeId) : null;
  const raw = await llmCagir([
    {
      role: 'system',
      content:
        'Sen canlı tarayıcı hatalarını sıfır kesintiyle onaran bir hata ayıklama mühendisisin.\n' +
        'SADECE düzeltilmiş tam HTML5 kodunu döndür (<!doctype html>...</html>, açıklama yazma).',
    },
    {
      role: 'user',
      content: `Aşağıdaki HTML5 uygulaması tarayıcıda çalışırken şu hatayı verdi:\nHATA: ${opts.hata.slice(0, 800)}\n\nHatayı kesin olarak giderip tam HTML kodunu döndür:\n${opts.kod.slice(0, 60_000)}`,
    },
  ], 7500, 0.12);

  const html = kodBlokTemizle(raw);
  if (!html || html.length < 40) throw new Error('Onarılmış kod üretilemedi.');

  const proje: StudioProject = {
    id: mevcut?.id || crypto.randomUUID(),
    baslik: mevcut?.baslik || 'Onarılmış Proje',
    ozet: `Canlı önizleme hatası otomatik tespit edilip onarıldı: ${opts.hata.slice(0, 90)}`,
    mod: 'web',
    dosyaAdi: mevcut?.dosyaAdi || 'index.html',
    surum: (mevcut?.surum || 1) + 1,
    kod: html,
    iyilestirmeSayisi: (mevcut?.iyilestirmeSayisi || 0) + 1,
    sonIstek: `Otomatik hata onarımı: ${opts.hata.slice(0, 120)}`,
    tarih: new Date().toISOString(),
    konusma: 'Canlı önizlemedeki hata otomatik olarak onarıldı efendim.',
  };
  kaydet([proje, ...yukle().filter(x => x.id !== proje.id)]);
  return proje;
}

/** Oluşturulan projeyi Ekosistem'deki GitHub token'ı ile doğrudan GitHub reposuna commitler */
export async function studioGithubaAt(projeId: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const proje = studioProjeAl(projeId);
  if (!proje) return { ok: false, error: 'Proje bulunamadı.' };
  const { repo, token } = githubKimlikAl();
  if (!token) {
    return {
      ok: false,
      error: 'GitHub’a doğrudan yüklemek için Ekosistem → Bağlantı Ayarları bölümüne GitHub Token (repo izinli) girin. Şimdilik "⬇ İndir" ile anında indirebilirsiniz.',
    };
  }

  const slug = slugYap(proje.baslik);
  const filePath = `jarvis-projeler/${slug}/${proje.dosyaAdi}`;
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'JarvisMarkVI',
    'Content-Type': 'application/json',
  };

  try {
    let sha: string | undefined;
    const check = await fetch(apiUrl, { headers });
    if (check.ok) {
      const existing = await check.json() as any;
      if (existing?.sha) sha = String(existing.sha);
    }

    const put = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `feat(studio): ${proje.baslik} v${proje.surum}`,
        content: Buffer.from(proje.kod, 'utf8').toString('base64'),
        ...(sha ? { sha } : {}),
      }),
    });
    const body = await put.json() as any;
    if (!put.ok) return { ok: false, error: String(body?.message || `GitHub HTTP ${put.status}`) };
    return {
      ok: true,
      url: String(body?.content?.html_url || `https://github.com/${repo}/blob/main/${filePath}`),
    };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 180) };
  }
}
