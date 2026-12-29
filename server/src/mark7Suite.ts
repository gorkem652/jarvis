// 🌟 STARK MARK VII SUITE BACKEND:
// - #2 🎬 Stark Video & Fragman Stüdyosu (Senaryo + Gerçek Sahne Görselleri + Seslendirme)
// - #5 🎭 Canlı Konuşma, Dil & Mülakat Koçu (Etkileşimli Koçluk + Performans Karnesi)
// - #6 📡 Sinematik "Günaydın Efendim" Stark Brifingi + Akıllı Nöbetçi Kurallar (Proaktif İzleyici)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { buildDashboard, getMarkets, getWeatherForCity } from './dashboard.js';
import { githubDurumAl, takvimGetir } from './ecosystem.js';
import { gorselBulVeyaUret } from './imagegen.js';
import { webSayfaOku } from './mcp.js';
import { gorevListele } from './pc.js';
import { yedekSohbetModelleri } from './providers.js';
import { CHAT_MODEL, MOCK, PROVIDER, RouteLLMError, modelBozukIsaretle, modelBozukMu, routellmStream, type ChatMessage } from './routellm.js';

async function llm(messages: ChatMessage[], maxTokens = 2000, temp = 0.45): Promise<string> {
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
  throw lastErr instanceof Error ? lastErr : new Error('Yapay zekâ yanıtı alınamadı.');
}

// ════════════════════════════════════════════════════════════════
// #2 🎬 STARK VİDEO & FRAGMAN STÜDYOSU
// ════════════════════════════════════════════════════════════════
export interface VideoScene {
  no: number;
  baslik: string;
  anlatim: string;
  altyazi: string;
  gorselSorgu: string;
  gorselUrl: string | null;
  sureSn: number;
  kamera: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
  renk: string;
}

export interface VideoProject {
  id: string;
  baslik: string;
  ruhHali: 'epic' | 'cyber' | 'calm' | 'drama';
  sahneler: VideoScene[];
  tarih: string;
}

export async function videoSenaryoUret(konu: string, sahneSayisi = 4): Promise<VideoProject> {
  const temiz = konu.trim().slice(0, 500);
  const adet = Math.max(3, Math.min(6, sahneSayisi));

  if (MOCK) {
    return {
      id: crypto.randomUUID(),
      baslik: `Stark Fragman: ${temiz.slice(0, 36)}`,
      ruhHali: 'epic',
      tarih: new Date().toISOString(),
      sahneler: [
        { no: 1, baslik: 'Başlangıç', anlatim: 'Yeni bir çağ başlıyor. İnsanlık ufkun ötesine bakıyor.', altyazi: 'Yeni bir çağ başlıyor...', gorselSorgu: 'futuristic mars colony cinematic', gorselUrl: null, sureSn: 6, kamera: 'zoom-in', renk: '#f0be6a' },
        { no: 2, baslik: 'Yükseliş', anlatim: 'Yapay zekâ ve mühendislik sınırları yeniden çiziyor.', altyazi: 'Sınırlar yeniden çiziliyor', gorselSorgu: 'spacecraft orbit earth stars', gorselUrl: null, sureSn: 6, kamera: 'pan-right', renk: '#5ef2ff' },
        { no: 3, baslik: 'Gelecek', anlatim: 'Burası sadece başlangıç. Gelecek bizim elimizde.', altyazi: 'Gelecek bizim elimizde.', gorselSorgu: 'futuristic neon city skyline night', gorselUrl: null, sureSn: 6, kamera: 'zoom-out', renk: '#a78bfa' },
      ],
    };
  }

  const raw = await llm([
    {
      role: 'system',
      content:
        `Sen ödüllü bir sinematik fragman yönetmeni ve senaristsin. Kullanıcının fikrinden tam ${adet} sahnelik etkileyici bir kısa video senaryosu yaz.\n` +
        'SADECE geçerli JSON döndür:\n' +
        '{"baslik":"Sinematik başlık","ruhHali":"epic"|"cyber"|"calm"|"drama","sahneler":[{"baslik":"Sahne başlığı","anlatim":"Jarvis sesiyle okunacak vurucu 1-2 Türkçe cümle","altyazi":"Ekranda görünecek kısa çarpıcı altyazı","gorselSorgu":"İngilizce kısa sinematik fotoğraf/çizim araması (ör. mars red planet futuristic dome cinematic)","sureSn":6,"kamera":"zoom-in"|"zoom-out"|"pan-left"|"pan-right","renk":"#f0be6a"}]}',
    },
    { role: 'user', content: `Video fikri: ${temiz}` },
  ], 1800, 0.55);

  const parsed = extractJson(raw) as any;
  const hamSahneler: any[] = Array.isArray(parsed?.sahneler) ? parsed.sahneler.slice(0, adet) : [];
  if (!hamSahneler.length) throw new Error('Video sahneleri oluşturulamadı.');

  // Her sahne için gerçek fotoğraf veya yapay zekâ görselini paralel getir
  const sahneler: VideoScene[] = await Promise.all(
    hamSahneler.map(async (s, i) => {
      const sorgu = String(s?.gorselSorgu || temiz).slice(0, 140);
      const foto = await gorselBulVeyaUret(sorgu, false).catch(() => null);
      const kam: VideoScene['kamera'] = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right'].includes(s?.kamera)
        ? s.kamera
        : (['zoom-in', 'pan-right', 'zoom-out', 'pan-left'][i % 4] as VideoScene['kamera']);
      return {
        no: i + 1,
        baslik: String(s?.baslik || `Sahne ${i + 1}`).slice(0, 60),
        anlatim: String(s?.anlatim || '').slice(0, 260),
        altyazi: String(s?.altyazi || s?.anlatim || '').slice(0, 120),
        gorselSorgu: sorgu,
        gorselUrl: foto?.url || null,
        sureSn: Math.max(4, Math.min(10, Number(s?.sureSn || 6))),
        kamera: kam,
        renk: /^#[0-9a-f]{6}$/i.test(String(s?.renk || '')) ? String(s.renk) : ['#f0be6a', '#5ef2ff', '#a78bfa', '#fb7185'][i % 4],
      };
    }),
  );

  return {
    id: crypto.randomUUID(),
    baslik: String(parsed?.baslik || temiz.slice(0, 50)).slice(0, 80),
    ruhHali: ['epic', 'cyber', 'calm', 'drama'].includes(parsed?.ruhHali) ? parsed.ruhHali : 'epic',
    sahneler,
    tarih: new Date().toISOString(),
  };
}

// ════════════════════════════════════════════════════════════════
// #5 🎭 CANLI KONUŞMA, DİL & MÜLAKAT KOÇU
// ════════════════════════════════════════════════════════════════
export type CoachMode = 'ingilizce' | 'mulakat' | 'munazara' | 'sinav';

const COACH_SYS: Record<CoachMode, string> = {
  ingilizce: 'You are an elite, friendly English speaking coach. Reply naturally in clear English (2-3 sentences), keep the conversation engaging with 1 follow-up question, and include a tiny 1-line Turkish pronunciation/grammar tip at the end in parentheses if needed.',
  mulakat: 'Sen deneyimli bir teknoloji şirketi kıdemli mülakatçısısın. Adayın cevabını kısaca değerlendirip gerçekçi, derinleştirici bir sonraki mülakat sorusunu sor (Türkçe, net, profesyonel, max 3 cümle).',
  munazara: 'Sen keskin zekâlı bir münazara rakibisin. Kullanıcının argümanındaki zayıf noktayı nazikçe ama güçlü bir karşı tezle çürüt ve tartışmayı ateşleyen 1 soru sor (Türkçe, max 3 cümle).',
  sinav: 'Sen sözlü sınav hocasısın. Öğrencinin cevabının doğruluğunu kısaca belirtip konuyu ölçen bir sonraki sözlü sınav sorusunu sor (Türkçe, max 3 cümle).',
};

export async function kocTuru(opts: {
  mod: CoachMode;
  konu: string;
  gecmis: { rol: 'user' | 'coach'; metin: string }[];
  mesaj: string;
}): Promise<{ yanit: string; ipucu: string }> {
  if (MOCK) {
    return {
      yanit: opts.mod === 'ingilizce'
        ? 'Great start! Tell me more about your favorite technology project and why it excites you.'
        : 'Harika bir giriş! Bu konuda en zorlandığın teknik detayı biraz daha açar mısın?',
      ipucu: 'Cümle sonlarında kısa nefes arası vererek tempoyu dengeli tutabilirsin.',
    };
  }

  const msgs: ChatMessage[] = [
    {
      role: 'system',
      content:
        COACH_SYS[opts.mod] +
        `\nKonu/Rol: ${opts.konu || 'Genel pratik'}.\n` +
        'SADECE geçerli JSON döndür: {"yanit":"Koçun sesli söyleyeceği cevap","ipucu":"Kullanıcıya anlık 1 kısa koçluk ipucu (Türkçe)"}',
    },
    ...opts.gecmis.slice(-8).map(g => ({
      role: (g.rol === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: g.metin,
    })),
    { role: 'user', content: opts.mesaj.slice(0, 1200) },
  ];

  const raw = await llm(msgs, 500, 0.5);
  const parsed = extractJson(raw) as any;
  return {
    yanit: String(parsed?.yanit || raw).slice(0, 600),
    ipucu: String(parsed?.ipucu || 'Doğal ve akıcı ilerliyorsun.').slice(0, 220),
  };
}

export async function kocKarnesiUret(opts: {
  mod: CoachMode;
  konu: string;
  gecmis: { rol: 'user' | 'coach'; metin: string }[];
  telemetri: { wpm: number; dolguSayisi: number; gozTemasiYuzde: number; durusYuzde: number; toplamSureSn: number };
}) {
  if (MOCK) {
    return {
      genelPuan: 84,
      akicilik: 86,
      icerikGucu: 82,
      ozguven: Math.round((opts.telemetri.gozTemasiYuzde + opts.telemetri.durusYuzde) / 2) || 85,
      ozet: 'Demo değerlendirmesi: Duruşunuz ve göz temasınız güçlü, konuşma temponuz anlaşılır seviyede.',
      gucluYonler: ['Dengeli konuşma hızı', 'Kamerayla istikrarlı göz teması'],
      gelistirilecekler: ['Dolgu kelimeleri azaltın', 'Somut sayısal örnekler ekleyin'],
      egzersizPlani: ['Günde 3 dakika ayna/kamera karşısında 60 sn özet pratiği yapın.'],
      konusma: 'Seans tamamlandı efendim. Genel performans puanınız 100 üzerinden 84.',
    };
  }

  const transkript = opts.gecmis.map(g => `${g.rol === 'user' ? 'KULLANICI' : 'KOÇ'}: ${g.metin}`).join('\n').slice(0, 4000);
  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen üst düzey hitabet, dil ve mülakat performans analistisin. Seans dökümünü ve gerçek kamera/mikrofon ölçümlerini değerlendir.\n' +
        'SADECE geçerli JSON döndür:\n' +
        '{"genelPuan":0-100,"akicilik":0-100,"icerikGucu":0-100,"ozguven":0-100,"ozet":"2-3 cümle net değerlendirme","gucluYonler":["..."],"gelistirilecekler":["..."],"egzersizPlani":["..."],"konusma":"Jarvis sesli kapanış değerlendirmesi (1-2 cümle)"}',
    },
    {
      role: 'user',
      content: `Mod: ${opts.mod} · Konu: ${opts.konu}\nÖlçümler: Hız=${opts.telemetri.wpm} kelime/dk, Dolgu kelime=${opts.telemetri.dolguSayisi}, Göz teması=%${opts.telemetri.gozTemasiYuzde}, Duruş=%${opts.telemetri.durusYuzde}, Süre=${opts.telemetri.toplamSureSn} sn\n\nKonuşma Dökümü:\n${transkript}`,
    },
  ], 1100, 0.25);

  const p = extractJson(raw) as any;
  const clamp = (n: any, d = 78) => Math.max(0, Math.min(100, Number.isFinite(Number(n)) ? Math.round(Number(n)) : d));
  return {
    genelPuan: clamp(p?.genelPuan, 80),
    akicilik: clamp(p?.akicilik, 78),
    icerikGucu: clamp(p?.icerikGucu, 80),
    ozguven: clamp(p?.ozguven, Math.round((opts.telemetri.gozTemasiYuzde + opts.telemetri.durusYuzde) / 2) || 80),
    ozet: String(p?.ozet || 'Performans karnesi hazırlandı.').slice(0, 600),
    gucluYonler: Array.isArray(p?.gucluYonler) ? p.gucluYonler.map(String).slice(0, 5) : [],
    gelistirilecekler: Array.isArray(p?.gelistirilecekler) ? p.gelistirilecekler.map(String).slice(0, 5) : [],
    egzersizPlani: Array.isArray(p?.egzersizPlani) ? p.egzersizPlani.map(String).slice(0, 4) : [],
    konusma: String(p?.konusma || 'Performans karneniz hazır efendim.').slice(0, 260),
  };
}

// ════════════════════════════════════════════════════════════════
// #6 📡 SİNEMATİK STARK BRİFİNGİ + AKILLI NÖBETÇİ KURALLAR
// ════════════════════════════════════════════════════════════════
export async function starkBrifingUret() {
  const [dash, takvim, github] = await Promise.all([
    buildDashboard({ devices: ['tablet'], model: CHAT_MODEL }).catch(() => null),
    takvimGetir().catch(() => ({ ok: false, icsBagli: false, etkinlikler: [] })),
    githubDurumAl().catch(() => ({ ok: false, repo: null, commitler: [], sorunlar: [] })),
  ]);
  const acikGorevler = gorevListele().filter(g => !g.tamam);
  const saat = Number(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul', hour: '2-digit', hour12: false }));
  const selam = saat < 12 ? 'Günaydın Efendim' : saat < 18 ? 'İyi Günler Efendim' : 'İyi Akşamlar Efendim';

  const hava = dash?.weather
    ? `${dash.weather.city} ${Math.round(dash.weather.temp)}°C (${dash.weather.description})`
    : 'Hava verisi bekleniyor';
  const usd = dash?.markets?.items?.find(m => m.code === 'USD');
  const eur = dash?.markets?.items?.find(m => m.code === 'EUR');
  const piyasa = [
    usd ? `USD ${usd.value.toFixed(2)} TL` : '',
    eur ? `EUR ${eur.value.toFixed(2)} TL` : '',
  ].filter(Boolean).join(' · ') || 'Piyasa güncel';
  const mansetler = (dash?.news?.headlines || []).slice(0, 4).map(h => `${h.title} (${h.source})`);
  const yaklasan = takvim.etkinlikler.slice(0, 3).map(e => `${e.baslik} (${new Date(e.baslangic).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`);
  const sonCommit = github.commitler?.[0] ? `${github.commitler[0].sha}: ${github.commitler[0].mesaj}` : '';

  let metin = `${selam}. ${hava}. Piyasalarda ${piyasa}. ${yaklasan.length ? `Yaklaşan programınız: ${yaklasan.join(', ')}. ` : ''}${acikGorevler.length ? `${acikGorevler.length} açık göreviniz bulunuyor. ` : ''}${mansetler[0] ? `Günün öne çıkan başlığı: ${mansetler[0]}.` : ''}`;

  if (!MOCK) {
    try {
      const ai = await llm([
        {
          role: 'system',
          content:
            'Sen Tony Stark’ın yapay zekâsı Jarvis’sin. Verilen canlı telemetriden 45-60 saniyede okunacak, karizmatik, akıcı, sinematik tek paragraf Türkçe brifing metni yaz. Madde işareti kullanma, doğrudan seslendirilecek gibi doğal konuş.',
        },
        {
          role: 'user',
          content: `Selam: ${selam}\nHava: ${hava}\nPiyasa: ${piyasa}\nTakvim: ${yaklasan.join('; ') || 'Boş'}\nAçık Görev: ${acikGorevler.length}\nGitHub Son Commit: ${sonCommit || 'yok'}\nÖne Çıkan Haberler:\n${mansetler.join('\n')}`,
        },
      ], 450, 0.5);
      if (ai.length > 30) metin = ai;
    } catch {}
  }

  return {
    ok: true,
    selam,
    zaman: new Date().toISOString(),
    metin,
    kartlar: [
      { ikon: '🌤️', k: 'HAVA DURUMU', v: hava },
      { ikon: '📈', k: 'PİYASA', v: piyasa },
      { ikon: '📅', k: 'TAKVİM & GÖREV', v: `${yaklasan.length} etkinlik · ${acikGorevler.length} açık görev` },
      { ikon: '🐙', k: 'GITHUB', v: sonCommit || (github.repo?.ad ?? 'Bağlı') },
    ],
    mansetler,
    yaklasan,
  };
}

export type SentinelType = 'kur' | 'hava' | 'github' | 'web';

export interface SentinelRule {
  id: string;
  ad: string;
  tip: SentinelType;
  hedef: string; // ör: USD | EUR | GBP | İzmir | gorkem652/jarvis | https://...
  kosul: 'ustunde' | 'altinda' | 'icerir' | 'degisti';
  deger: string;
  aktif: boolean;
  sonDurum?: string;
  sonKontrol?: string;
  sonTetik?: string;
}

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const SENTINEL_DOSYA = path.join(VERI_DIZIN, 'sentinels.json');

let sentinelCache: SentinelRule[] | null = null;
function sentinelleriYukle(): SentinelRule[] {
  if (sentinelCache) return sentinelCache;
  try {
    if (fs.existsSync(SENTINEL_DOSYA)) {
      const p = JSON.parse(fs.readFileSync(SENTINEL_DOSYA, 'utf8'));
      if (Array.isArray(p)) { sentinelCache = p; return sentinelCache; }
    }
  } catch {}
  sentinelCache = [];
  return sentinelCache;
}
function sentinelleriKaydet(list: SentinelRule[]) {
  sentinelCache = list.slice(0, 30);
  try {
    fs.mkdirSync(VERI_DIZIN, { recursive: true });
    fs.writeFileSync(SENTINEL_DOSYA, JSON.stringify(sentinelCache, null, 2), 'utf8');
  } catch {}
}

export function nobetciListele(): SentinelRule[] {
  return sentinelleriYukle();
}

export function nobetciEkle(opts: { ad: string; tip: SentinelType; hedef: string; kosul: SentinelRule['kosul']; deger: string }): SentinelRule {
  const rule: SentinelRule = {
    id: crypto.randomUUID().slice(0, 10),
    ad: opts.ad.trim().slice(0, 90) || 'Yeni Nöbetçi Kural',
    tip: ['kur', 'hava', 'github', 'web'].includes(opts.tip) ? opts.tip : 'kur',
    hedef: opts.hedef.trim().slice(0, 300),
    kosul: ['ustunde', 'altinda', 'icerir', 'degisti'].includes(opts.kosul) ? opts.kosul : 'ustunde',
    deger: opts.deger.trim().slice(0, 160),
    aktif: true,
  };
  sentinelleriKaydet([rule, ...sentinelleriYukle()]);
  return rule;
}

export function nobetciSil(id: string): boolean {
  const prev = sentinelleriYukle();
  const next = prev.filter(r => r.id !== id);
  if (next.length === prev.length) return false;
  sentinelleriKaydet(next);
  return true;
}

export async function nobetcileriTara(broadcast?: (ev: object) => void): Promise<{
  kontrolEdilen: number;
  tetiklenenler: { id: string; ad: string; mesaj: string }[];
  kurallar: SentinelRule[];
}> {
  const kurallar = sentinelleriYukle();
  const aktifler = kurallar.filter(r => r.aktif);
  const tetiklenenler: { id: string; ad: string; mesaj: string }[] = [];
  const simdi = new Date().toISOString();

  let marketsCache: Awaited<ReturnType<typeof getMarkets>> | null = null;

  for (const r of aktifler) {
    try {
      let tetik = false;
      let mesaj = '';

      if (r.tip === 'kur') {
        marketsCache ??= await getMarkets().catch(() => null);
        const code = r.hedef.toUpperCase() || 'USD';
        const item = marketsCache?.items?.find(i => i.code === code);
        if (item) {
          const esik = Number(r.deger.replace(',', '.'));
          r.sonDurum = `${code}: ${item.value.toFixed(2)} TL`;
          if (Number.isFinite(esik)) {
            if (r.kosul === 'ustunde' && item.value >= esik) { tetik = true; mesaj = `${r.ad}: ${code} ${item.value.toFixed(2)} TL oldu (eşik ${esik} TL aşıldı)!`; }
            if (r.kosul === 'altinda' && item.value <= esik) { tetik = true; mesaj = `${r.ad}: ${code} ${item.value.toFixed(2)} TL seviyesine indi (eşik ${esik} TL)!`; }
          }
        }
      } else if (r.tip === 'hava') {
        const w = await getWeatherForCity(r.hedef || 'İzmir').catch(() => null);
        if (w) {
          r.sonDurum = `${w.city}: ${Math.round(w.temp)}°C · ${w.description}`;
          const aranan = r.deger.toLocaleLowerCase('tr');
          const aciklama = `${w.description}`.toLocaleLowerCase('tr');
          const esik = Number(r.deger.replace(',', '.'));
          if (r.kosul === 'icerir' && aranan && aciklama.includes(aranan)) { tetik = true; mesaj = `${r.ad}: ${w.city} hava durumu "${w.description}" (${Math.round(w.temp)}°C)!`; }
          if (r.kosul === 'ustunde' && Number.isFinite(esik) && w.temp >= esik) { tetik = true; mesaj = `${r.ad}: ${w.city} sıcaklığı ${Math.round(w.temp)}°C oldu!`; }
          if (r.kosul === 'altinda' && Number.isFinite(esik) && w.temp <= esik) { tetik = true; mesaj = `${r.ad}: ${w.city} sıcaklığı ${Math.round(w.temp)}°C'ye düştü!`; }
        }
      } else if (r.tip === 'github') {
        const gh = await githubDurumAl();
        if (gh.ok && gh.commitler[0]) {
          const yeni = `${gh.commitler[0].sha} · ${gh.sorunlar.length} açık`;
          if (r.sonDurum && r.sonDurum !== yeni && r.kosul === 'degisti') {
            tetik = true;
            mesaj = `${r.ad}: GitHub deposunda yeni değişiklik (${gh.commitler[0].mesaj})!`;
          }
          r.sonDurum = yeni;
        }
      } else if (r.tip === 'web' && /^https?:\/\//i.test(r.hedef)) {
        const s = await webSayfaOku(r.hedef, 3500);
        if (s.ok) {
          r.sonDurum = s.baslik.slice(0, 60) || 'Okundu';
          if (r.kosul === 'icerir' && r.deger && s.metin.toLocaleLowerCase('tr').includes(r.deger.toLocaleLowerCase('tr'))) {
            tetik = true;
            mesaj = `${r.ad}: "${r.deger}" ifadesi ${s.baslik || r.hedef} sayfasında tespit edildi!`;
          }
        }
      }

      r.sonKontrol = simdi;
      if (tetik) {
        r.sonTetik = simdi;
        tetiklenenler.push({ id: r.id, ad: r.ad, mesaj });
        broadcast?.({ type: 'sentinel_alert', id: r.id, ad: r.ad, mesaj, at: simdi });
      }
    } catch {}
  }

  sentinelleriKaydet(kurallar);
  return { kontrolEdilen: aktifler.length, tetiklenenler, kurallar };
}

let sentinelTimer: NodeJS.Timeout | null = null;
export function initSentinels(broadcast: (ev: object) => void) {
  if (sentinelTimer) clearInterval(sentinelTimer);
  sentinelTimer = setInterval(() => {
    if (sentinelleriYukle().some(r => r.aktif)) {
      void nobetcileriTara(broadcast);
    }
  }, 5 * 60_000);
}
