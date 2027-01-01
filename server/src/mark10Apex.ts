// ⚡ STARK MARK X · APEX EDITION — FULL-DUPLEX SES · GENERATIVE UI · SKILL.md MAĞAZASI · OTONOM WEB AJANI
// 2026 GitHub & YouTube araştırmalarından (OpenUI, AG-UI, OpenJarvis, OpenClaw, Gemini Live Barge-in, ankitjha67/JARVIS)
// ilham alan amiral gemisi yetenek motoru.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { getMarkets, getWeatherForCity } from './dashboard.js';
import { cihazKomutGonder } from './deviceHub.js';
import { injectionTemizle } from './hermes.js';
import { bilimselHesapla } from './mark9Engine.js';
import { guvenliGenelUrl, webAra, webSayfaOku } from './mcp.js';
import { getNews } from './news.js';
import { memoryForPrompt } from './profile.js';
import { yedekSohbetModelleri } from './providers.js';
import {
  CHAT_MODEL,
  MOCK,
  PROVIDER,
  RouteLLMError,
  modelBozukIsaretle,
  modelBozukMu,
  routellmStream,
  type ChatMessage,
} from './routellm.js';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const GENUI_DOSYA = path.join(VERI_DIZIN, 'genui.json');
const SKILLS_DOSYA = path.join(VERI_DIZIN, 'mark10_skills.json');

function readJson<T>(file: string, fallback: T): T {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {}
  return fallback;
}
function writeJson(file: string, data: unknown) {
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch {}
}

async function llm(messages: ChatMessage[], opts?: { maxTokens?: number; temp?: number; fast?: boolean }): Promise<string> {
  const adaylar = [CHAT_MODEL, ...yedekSohbetModelleri(PROVIDER, CHAT_MODEL)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: opts?.maxTokens ?? 1800,
        temperature: opts?.temp ?? 0.35,
        ...(opts?.fast ? { reasoning_effort: 'minimal' } : {}),
      });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Yapay zekâ yanıtı alınamadı.');
}

// ════════════════════════════════════════════════════════════════
// 1. 🎙️ FULL-DUPLEX GERÇEK ZAMANLI SESLİ GÖRÜŞME (Söz Kesmeli / Barge-In)
// ════════════════════════════════════════════════════════════════
export async function duplexSesTuru(opts: {
  mesaj: string;
  gecmis?: { rol: 'user' | 'jarvis'; metin: string }[];
}) {
  const t0 = Date.now();
  const q = opts.mesaj.trim().slice(0, 700);
  const low = q.toLocaleLowerCase('tr');
  const araclar: string[] = [];
  const canliVeri: string[] = [];

  // Ultra-hızlı ön araç tespiti (LLM turu harcamadan paralel veri çek!)
  const jobs: Promise<void>[] = [];
  if (/(hava|s[ıi]cakl[ıi]k|ya[ğg]mur|derece)/i.test(low)) {
    jobs.push(
      getWeatherForCity().then(w => {
        if (w) {
          araclar.push('Hava Durumu');
          canliVeri.push(`Canlı Hava (${w.city}): ${Math.round(w.temp)}°C, ${w.description}, rüzgâr ${w.wind} km/s`);
        }
      }).catch(() => {}),
    );
  }
  if (/(dolar|euro|sterlin|kur|piyasa)/i.test(low)) {
    jobs.push(
      getMarkets().then(m => {
        if (m?.items?.length) {
          araclar.push('Canlı Kurlar');
          canliVeri.push('Kurlar: ' + m.items.map(i => `${i.code} ${i.value.toFixed(2)} TL`).join(', '));
        }
      }).catch(() => {}),
    );
  }
  if (/(haber|g[üu]ndem|son\s+dakika|ne\s+oldu)/i.test(low)) {
    jobs.push(
      getNews({ limit: 5 }).then(n => {
        if (n?.items?.length) {
          araclar.push('Canlı Haberler');
          canliVeri.push('Son Haberler: ' + n.items.slice(0, 4).map(h => h.title).join(' | '));
        }
      }).catch(() => {}),
    );
  }
  if (/(telefonumu\s+(bul|[çc]ald[ıi]r)|telefonu\s+[çc]ald[ıi]r)/i.test(low)) {
    cihazKomutGonder({ targetId: 'tip:telefon', fromId: 'duplex', fromAd: 'Jarvis Canlı Arama', action: 'ring', payload: {} });
    araclar.push('Telefon Çaldırma');
    canliVeri.push('İşlem: Telefon bulma alarmı tetiklendi.');
  }
  if (/[\d]+\s*([+\-*/^]|usd|eur|km|mil|gb)/i.test(low)) {
    jobs.push(
      bilimselHesapla(q).then(c => {
        if (c?.ok) {
          araclar.push('Hesap Motoru');
          canliVeri.push(`Kesin Hesap Sonucu: ${c.sonuc}`);
        }
      }).catch(() => {}),
    );
  }
  if (/(ara[şs]t[ıi]r|nedir|kimdir|son\s+s[üu]r[üu]m|2026)/i.test(low) && jobs.length === 0) {
    jobs.push(
      webAra(q, 3).then(hits => {
        if (hits.length) {
          araclar.push('Canlı Web');
          canliVeri.push('Web Sonuçları: ' + hits.map(h => `${h.baslik}: ${h.ozet}`).join(' | '));
        }
      }).catch(() => {}),
    );
  }
  await Promise.all(jobs);

  if (MOCK) {
    return {
      ok: true,
      yanit: `Sizi canlı duyuyorum efendim. "${q}" isteğinizi aldım${canliVeri.length ? ` — ${canliVeri[0]}` : ''}. İstediğiniz an sözümü kesebilirsiniz.`,
      araclar,
      ms: Date.now() - t0,
    };
  }

  const gecmis = Array.isArray(opts.gecmis) ? opts.gecmis.slice(-8) : [];
  const aktifSkills = aktifMark10BecerilerPrompt();
  const sys =
    'Sen Tony Stark’ın gerçek zamanlı telefon görüşmesindeki JARVIS’sin. Kullanıcıyla kesintisiz, doğal, hızlı sesli sohbet ediyorsun.\n' +
    'KURALLAR:\n' +
    '- Markdown, madde işareti, yıldız, emoji, kod bloğu KULLANMA. Sadece doğrudan sesle okunacak 1–3 akıcı, karizmatik Türkçe cümle yaz.\n' +
    '- "efendim" diye hitap et, dalkavukluk yapma, net ve zeki ol.\n' +
    '- Varsa aşağıdaki CANLI VERİLERİ kesin kaynak olarak kullan.\n' +
    (canliVeri.length ? `\n[CANLI VERİLER]\n${canliVeri.join('\n')}\n` : '') +
    (aktifSkills ? `\n[AKTİF BECERİLER]\n${aktifSkills}\n` : '') +
    `\n[HAFIZA ÖZETİ]\n${memoryForPrompt().slice(0, 600)}`;

  const msgs: ChatMessage[] = [
    { role: 'system', content: sys },
    ...gecmis.map(g => ({ role: (g.rol === 'user' ? 'user' : 'assistant') as 'user' | 'assistant', content: g.metin.slice(0, 300) })),
    { role: 'user', content: q },
  ];

  const yanit = (await llm(msgs, { maxTokens: 210, temp: 0.3, fast: true }))
    .replace(/[*#`_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { ok: true, yanit, araclar, ms: Date.now() - t0 };
}

// ════════════════════════════════════════════════════════════════
// 2. 🎨 GENERATIVE UI CANVAS (OpenUI / AG-UI 2026 Konsepti)
// ════════════════════════════════════════════════════════════════
export interface GenUiApp {
  id: string;
  baslik: string;
  istek: string;
  ozet: string;
  html: string;
  tarih: string;
}

export function genUiListele(): GenUiApp[] {
  return readJson<GenUiApp[]>(GENUI_DOSYA, []);
}

export function genUiSil(id: string): GenUiApp[] {
  const next = genUiListele().filter(x => x.id !== id);
  writeJson(GENUI_DOSYA, next);
  return next;
}

export async function generativeUiUret(opts: { istek: string; oncekiHtml?: string }) {
  const istek = opts.istek.trim().slice(0, 600);
  if (MOCK) {
    const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>body{margin:0;background:#050b16;color:#e2e8f0;font-family:system-ui,sans-serif;padding:24px}h2{color:#5ef2ff}.card{background:#0c192f;border:1px solid #1e4b7a;border-radius:14px;padding:18px;max-width:520px;margin:auto}input{width:100%;accent-color:#5ef2ff}</style></head><body><div class="card"><h2>⚡ ${istek}</h2><p>Demo Generative UI bileşeni hazır. Gerçek AI anahtarı bağlıyken her komut için tamamen etkileşimli grafikler, simülatörler ve paneller anlık üretilir.</p><label>Etkileşimli Değer: <b id="v">50</b></label><input type="range" min="0" max="100" value="50" oninput="document.getElementById('v').textContent=this.value"></div></body></html>`;
    const item: GenUiApp = { id: crypto.randomUUID().slice(0, 10), baslik: istek.slice(0, 50), istek, ozet: 'Demo etkileşimli arayüz üretildi.', html, tarih: new Date().toISOString() };
    writeJson(GENUI_DOSYA, [item, ...genUiListele()].slice(0, 16));
    return { ok: true, app: item, liste: genUiListele() };
  }

  const refineNote = opts.oncekiHtml
    ? `\n\nMEVCUT HTML ARAYÜZÜNÜ GELİŞTİR/GÜNCELLE (sıfırdan bozma, kullanıcının yeni isteğini ekle):\n${opts.oncekiHtml.slice(0, 9000)}`
    : '';

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen dünya standartlarında bir Generative UI (OpenUI / Stark HUD) tasarım mühendisisin. Kullanıcının isteğine özel, TAMAMEN TEK DOSYA, HARİCİ CDN KULLANMAYAN, SIFIR HATA veren etkileşimli HTML5 + CSS + Vanilla JS mikro-uygulaması/arayüzü üret.\n' +
        'TASARIM KURALLARI:\n' +
        '- Modern koyu Stark teması: arka plan #050b16, kartlar rgba(12,24,46,0.9), vurgular #5ef2ff (camgöbeği) ve #f5c86b (altın), yuvarlatılmış köşeler, responsive dokunmatik dostu kontroller.\n' +
        '- Statik metin değil GERÇEK ETKİLEŞİM üret: kaydırıcılar (range), butonlar, canlı hesaplamalar, SVG/Canvas grafikler veya animasyonlu simülasyonlar çalışsın!\n' +
        '- Tüm etiketler Türkçe olsun.\n' +
        '- Çıktıyı SADECE şu JSON formatında ver: {"baslik":"Kısa başlık","ozet":"1 cümle açıklama","html":"<!doctype html>...</html>"}',
    },
    { role: 'user', content: `Üretilecek etkileşimli arayüz: ${istek}${refineNote}` },
  ], { maxTokens: 3200, temp: 0.35 });

  const p = extractJson(raw) as any;
  let html = typeof p?.html === 'string' ? p.html.trim() : '';
  if (!html) {
    const m = /```html([\s\S]*?)```/i.exec(raw);
    html = m ? m[1].trim() : raw;
  }
  if (!/<html|<body|<div/i.test(html)) throw new Error('Etkileşimli HTML arayüzü oluşturulamadı.');

  const item: GenUiApp = {
    id: crypto.randomUUID().slice(0, 10),
    baslik: String(p?.baslik || istek).slice(0, 64),
    istek,
    ozet: String(p?.ozet || 'Etkileşimli Stark arayüzü oluşturuldu.').slice(0, 220),
    html,
    tarih: new Date().toISOString(),
  };
  const liste = [item, ...genUiListele()].slice(0, 16);
  writeJson(GENUI_DOSYA, liste);
  return { ok: true, app: item, liste };
}

// ════════════════════════════════════════════════════════════════
// 3. 🧩 SKILL.md BECERİ MAĞAZASI (OpenJarvis / OpenClaw Konsepti)
// ════════════════════════════════════════════════════════════════
export interface Mark10Skill {
  id: string;
  ad: string;
  ikon: string;
  kategori: string;
  aciklama: string;
  talimat: string;
  aktif: boolean;
  kaynak: 'yerlesik' | 'ozel' | 'github';
}

const DEFAULT_SKILLS: Mark10Skill[] = [
  {
    id: 'sk-feynman',
    ad: 'Feynman Öğretmeni',
    ikon: '🧠',
    kategori: 'Eğitim',
    aciklama: 'Karmaşık bilim ve teknik konuları günlük benzetmelerle sıfırdan kristal netliğinde öğretir.',
    talimat: 'Karmaşık bir kavram anlatırken Richard Feynman tekniğini kullan: önce 10 yaşındaki birinin anlayacağı somut benzetme kur, sonra teknik mekanizmayı ver, en sonda tek soruluk mini kontrol yap.',
    aktif: false,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-code-reviewer',
    ad: 'Acımasız Kod Mühendisi',
    ikon: '⚔️',
    kategori: 'Yazılım',
    aciklama: 'Kod sorularında performans darboğazlarını, güvenlik açıklarını ve temiz mimariyi doğrudan yakalar.',
    talimat: 'Yazılım ve mimari sorularında kıdemli Staff Engineer gibi davran: gereksiz övgü yapma, kenar durumları, karmaşıklık (Big-O) ve doğrudan kopyalanıp çalışan üretim kalitesinde kod ver.',
    aktif: true,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-viral-script',
    ad: 'Viral Reels & Shorts Senarist',
    ikon: '🎬',
    kategori: 'İçerik',
    aciklama: 'İlk 2 saniye kancalı (hook), yüksek izlenme tutma oranlı kısa video senaryoları yazar.',
    talimat: 'Video/içerik fikirlerinde ilk 2 saniyelik merak kancası, hızlı tempo görsel akış ve akılda kalan kapanış çağrısı üret.',
    aktif: false,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-yks-coach',
    ad: 'Sınav & Hız Stratejisti',
    ikon: '🎓',
    kategori: 'Eğitim',
    aciklama: 'Matematik, fizik ve sınav sorularında en hızlı çözüm kısayollarını ve tuzak uyarılarını gösterir.',
    talimat: 'Ders/sınav sorularında adım adım net çözümün yanında pratik zaman kazandıran kısa yolu ve sık yapılan hata tuzağını belirt.',
    aktif: false,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-finance-analyst',
    ad: 'Yatırım & Bilanço Analisti',
    ikon: '📊',
    kategori: 'Finans',
    aciklama: 'Ekonomi, kur ve teknoloji şirketlerini risk/getiri ve makro çerçeveyle analiz eder.',
    talimat: 'Finans ve ekonomi sorularında rakamsal, soğukkanlı ve risk odaklı analiz yap; yatırım tavsiyesi olmadığını kısaca not düş.',
    aktif: false,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-cyber-defense',
    ad: 'Siber Savunma Uzmanı',
    ikon: '🛡️',
    kategori: 'Güvenlik',
    aciklama: 'Şüpheli link, gizlilik, parola hijyeni ve savunma mimarilerinde proaktif koruma sunar.',
    talimat: 'Güvenlik ve gizlilik konularında savunma öncelikli (Blue Team) en iyi pratikleri, sıfır güven (Zero Trust) ilkelerini uygula.',
    aktif: false,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-ui-director',
    ad: 'Stark UI/UX Tasarım Direktörü',
    ikon: '🎨',
    kategori: 'Tasarım',
    aciklama: 'Arayüz fikirlerinde tipografi, renk hiyerarşisi, mikro-animasyon ve ergonomi standartlarını uygular.',
    talimat: 'Tasarım ve ürün önerilerinde estetik, okunabilirlik, kontrast ve akıcı kullanıcı deneyimini öne çıkar.',
    aktif: false,
    kaynak: 'yerlesik',
  },
  {
    id: 'sk-polyglot',
    ad: 'Anlık Çok Dilli Tercüman',
    ikon: '🌍',
    kategori: 'Dil',
    aciklama: 'Doğal deyimlerle İngilizce, Almanca, Japonca vb. çeviri ve telaffuz ipuçları verir.',
    talimat: 'Çeviri istendiğinde birebir robot çeviri değil doğal ana dil ifadesini, ton farkını ve kısa telaffuz ipucunu ver.',
    aktif: false,
    kaynak: 'yerlesik',
  },
];

export function becerileriAl(): Mark10Skill[] {
  const saved = readJson<Mark10Skill[] | null>(SKILLS_DOSYA, null);
  if (!saved || !Array.isArray(saved) || saved.length === 0) return DEFAULT_SKILLS;
  // Yeni yerleşik beceriler varsa ekle
  const ids = new Set(saved.map(s => s.id));
  const merged = [...saved, ...DEFAULT_SKILLS.filter(d => !ids.has(d.id))];
  return merged;
}

export function beceriDurumDegistir(id: string, aktif: boolean): Mark10Skill[] {
  const list = becerileriAl().map(s => (s.id === id ? { ...s, aktif } : s));
  writeJson(SKILLS_DOSYA, list);
  return list;
}

export function beceriEkle(item: { ad: string; ikon?: string; kategori?: string; aciklama?: string; talimat: string; kaynak?: 'ozel' | 'github' }): Mark10Skill[] {
  const list = becerileriAl();
  const yeni: Mark10Skill = {
    id: `sk-${crypto.randomUUID().slice(0, 8)}`,
    ad: item.ad.trim().slice(0, 56) || 'Özel Beceri',
    ikon: (item.ikon || '⚡').slice(0, 4),
    kategori: (item.kategori || 'Özel').slice(0, 24),
    aciklama: (item.aciklama || item.talimat.slice(0, 110)).slice(0, 160),
    talimat: item.talimat.trim().slice(0, 1200),
    aktif: true,
    kaynak: item.kaynak || 'ozel',
  };
  const next = [yeni, ...list].slice(0, 40);
  writeJson(SKILLS_DOSYA, next);
  return next;
}

export function beceriSil(id: string): Mark10Skill[] {
  const next = becerileriAl().filter(s => s.id !== id);
  writeJson(SKILLS_DOSYA, next);
  return next;
}

export async function beceriGithubdanYukle(url: string) {
  let rawUrl = url.trim();
  // github.com/owner/repo/blob/branch/path → raw.githubusercontent.com
  const blobM = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i.exec(rawUrl);
  if (blobM) rawUrl = `https://raw.githubusercontent.com/${blobM[1]}/${blobM[2]}/${blobM[3]}`;
  const u = guvenliGenelUrl(rawUrl);
  if (!u || !/(raw\.githubusercontent\.com|gist\.githubusercontent\.com|github\.com)/i.test(u.hostname)) {
    throw new Error('Yalnızca geçerli GitHub SKILL.md / Markdown adresleri desteklenir.');
  }
  const r = await fetch(u.href, { signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(`GitHub dosyası okunamadı (HTTP ${r.status}).`);
  const md = (await r.text()).slice(0, 6000);
  const { temiz } = injectionTemizle(md);
  const nameM = /^name:\s*(.+)$/im.exec(temiz) || /^#\s+(.+)$/m.exec(temiz);
  const descM = /^description:\s*(.+)$/im.exec(temiz);
  const ad = (nameM?.[1] || u.pathname.split('/').pop() || 'GitHub Becerisi').replace(/['"]/g, '').trim();
  const aciklama = (descM?.[1] || 'GitHub SKILL.md üzerinden içe aktarıldı.').replace(/['"]/g, '').trim();
  const body = temiz.replace(/^---[\s\S]*?---/, '').trim().slice(0, 1100);
  const beceriler = beceriEkle({ ad, ikon: '🐙', kategori: 'GitHub', aciklama, talimat: body || temiz.slice(0, 900), kaynak: 'github' });
  return { ok: true, beceriler };
}

/** Aktif Mark X becerilerini sistem promptuna enjekte edilecek kompakt metne çevirir. */
export function aktifMark10BecerilerPrompt(): string {
  const aktifler = becerileriAl().filter(s => s.aktif);
  if (!aktifler.length) return '';
  return aktifler.map(s => `- ${s.ad}: ${s.talimat}`).join('\n');
}

// ════════════════════════════════════════════════════════════════
// 4. 🌐 OTONOM ÇOK ADIMLI WEB TARAYICI AJANI (OpenClaw Konsepti)
// ════════════════════════════════════════════════════════════════
export async function otonomWebAjaniCalistir(gorev: string) {
  const q = gorev.trim().slice(0, 500);
  const adimlar: { adim: string; durum: 'ok' | 'uyari'; detay: string }[] = [];

  // 1) Arama sorguları planla
  let sorgular = [q];
  if (!MOCK) {
    try {
      const planRaw = await llm([
        { role: 'system', content: 'Verilen web araştırma görevi için 2 kısa, yüksek isabetli arama sorgusu üret. SADECE JSON: {"sorgular":["sorgu 1","sorgu 2"]}' },
        { role: 'user', content: q },
      ], { maxTokens: 160, temp: 0.2 });
      const pj = extractJson(planRaw) as any;
      if (Array.isArray(pj?.sorgular) && pj.sorgular.length) {
        sorgular = pj.sorgular.map(String).slice(0, 2);
      }
    } catch {}
  }
  adimlar.push({ adim: '1. Strateji Planlandı', durum: 'ok', detay: `Sorgular: ${sorgular.join(' · ')}` });

  // 2) Canlı web araması
  const allHits = (await Promise.all(sorgular.map(s => webAra(s, 4)))).flat();
  const uniqueHits: { baslik: string; url: string; ozet: string }[] = [];
  for (const h of allHits) {
    if (!uniqueHits.some(x => x.url === h.url)) uniqueHits.push(h);
  }
  adimlar.push({ adim: '2. Canlı Web Tarandı', durum: uniqueHits.length ? 'ok' : 'uyari', detay: `${uniqueHits.length} benzersiz kaynak bulundu.` });

  // 3) En iyi 3 web sayfasını gerçekten ziyaret edip içeriğini oku
  const targets = uniqueHits.slice(0, 3);
  const pages = await Promise.all(
    targets.map(async t => {
      const p = await webSayfaOku(t.url, 2600);
      if (!p.ok) return { baslik: t.baslik, url: t.url, metin: t.ozet, ok: false };
      const { temiz } = injectionTemizle(p.metin);
      return { baslik: p.baslik || t.baslik, url: p.url, metin: temiz, ok: true };
    }),
  );
  const okCount = pages.filter(p => p.ok).length;
  adimlar.push({ adim: '3. Web Sayfaları Okundu', durum: okCount ? 'ok' : 'uyari', detay: `${okCount}/${targets.length} sayfa içerikleri ayrıştırıldı.` });

  if (MOCK) {
    return {
      ok: true,
      gorev: q,
      adimlar,
      kaynaklar: targets.map(t => ({ baslik: t.baslik, url: t.url })),
      ozet: `"${q}" için ${uniqueHits.length} kaynak tarandı. Gerçek AI anahtarı bağlıyken tam karşılaştırma tablosu ve kesin karar sentezlenir.`,
      tablo: [{ secenek: 'Örnek A', arti: 'Yüksek performans', eksi: 'Maliyet', puan: '9/10' }],
      karar: 'Demo modunda otonom web taraması tamamlandı.',
      konusma: 'Otonom web ajanı taramayı tamamladı efendim.',
    };
  }

  // 4) Sentez, karşılaştırma tablosu ve kesin karar
  const context = pages.map((p, i) => `KAYNAK ${i + 1}: ${p.baslik} (${p.url})\n${p.metin.slice(0, 2000)}`).join('\n\n---\n\n');
  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen Otonom Web Tarayıcı Ajanısın. Gerçekten ziyaret edip okuduğun web sayfalarından doğrulanmış, somut, karşılaştırmalı Türkçe rapor üret.\n' +
        'SADECE geçerli JSON döndür:\n' +
        '{"ozet":"3 cümle net yönetici özeti","tablo":[{"secenek":"Seçenek/Ürün/Proje","arti":"En güçlü yönü","eksi":"Zayıf yönü/dikkat","puan":"8.5/10"}],"karar":"Kesin, somut nihai öneri (2-3 cümle)","konusma":"1-2 cümle Jarvis sesli brifingi"}',
    },
    { role: 'user', content: `Görev: ${q}\n\nOKUNAN WEB SAYFALARI:\n${context || '(Doğrudan bilgi sentezi yap)'}` },
  ], { maxTokens: 1400, temp: 0.25 });

  const p = extractJson(raw) as any;
  adimlar.push({ adim: '4. Karar & Tablo Sentezlendi', durum: 'ok', detay: 'Karşılaştırmalı rapor ve kesin öneri hazır.' });

  return {
    ok: true,
    gorev: q,
    adimlar,
    kaynaklar: pages.map(x => ({ baslik: x.baslik, url: x.url })),
    ozet: String(p?.ozet || raw).slice(0, 800),
    tablo: Array.isArray(p?.tablo) ? p.tablo.slice(0, 6) : [],
    karar: String(p?.karar || '').slice(0, 600),
    konusma: String(p?.konusma || 'Otonom web araştırmanız tamamlandı efendim.').slice(0, 260),
  };
}
