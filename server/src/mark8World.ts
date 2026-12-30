// 🌌 STARK MARK VIII — DÜNYA, ZAMAN, SANAT & KONSEY MOTORU
//  #1 🌍 3B Canlı Dünya İstihbarat Küresi (USGS Depremler + ISS + Ülke/Konum Brifingi)
//  #3 ⏳ Zaman Makinesi (Tarih & Gelecek Simülatörü + Karakter Sohbeti + Alternatif Tarih)
//  #4 🎨 S-Pen Canlı AI Sanat Stüdyosu (Eskiz → Fotogerçekçi / Anime / 3B / Mimari Render)
//  #11 🧬 Çoklu AI Konseyi (Mühendis · Stratejist · Şeytanın Avukatı → Ortak Karar)
import { extractJson } from './agent.js';
import { gorselBulVeyaUret } from './imagegen.js';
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
  type ContentPart,
} from './routellm.js';

async function llm(messages: ChatMessage[], opts?: { maxTokens?: number; temp?: number; image?: boolean }): Promise<string> {
  const base = opts?.image ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [base, ...yedekSohbetModelleri(PROVIDER, base)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: opts?.maxTokens ?? 1600,
        temperature: opts?.temp ?? 0.4,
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
// #1 🌍 3B CANLI DÜNYA İSTİHBARAT KÜRESİ
// ════════════════════════════════════════════════════════════════
export interface QuakeItem {
  id: string;
  yer: string;
  buyukluk: number;
  lat: number;
  lon: number;
  derinlikKm: number;
  zaman: string;
}

export async function dunyaCanliVeri() {
  const [quakes, iss] = await Promise.all([
    fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', {
      signal: AbortSignal.timeout(5500),
      headers: { 'User-Agent': 'JarvisMarkVIII/1.0' },
    })
      .then(r => (r.ok ? r.json() : null))
      .then((j: any): QuakeItem[] =>
        (Array.isArray(j?.features) ? j.features : [])
          .slice(0, 35)
          .map((f: any) => ({
            id: String(f.id || Math.random()),
            yer: String(f.properties?.place || 'Bilinmeyen bölge'),
            buyukluk: Number(f.properties?.mag || 0),
            lon: Number(f.geometry?.coordinates?.[0] || 0),
            lat: Number(f.geometry?.coordinates?.[1] || 0),
            derinlikKm: Number(f.geometry?.coordinates?.[2] || 0),
            zaman: new Date(Number(f.properties?.time || Date.now())).toISOString(),
          }))
          .filter((q: QuakeItem) => Number.isFinite(q.lat) && Number.isFinite(q.lon)),
      )
      .catch(() => [] as QuakeItem[]),
    fetch('https://api.wheretheiss.at/v1/satellites/25544', { signal: AbortSignal.timeout(4500) })
      .then(r => (r.ok ? r.json() : null))
      .then((j: any) =>
        j && Number.isFinite(Number(j.latitude))
          ? {
              lat: Number(j.latitude),
              lon: Number(j.longitude),
              irtifaKm: Math.round(Number(j.altitude || 420)),
              hizKms: Math.round(Number(j.velocity || 27600)),
            }
          : null,
      )
      .catch(() => null),
  ]);

  // Güneşin dik düştüğü nokta (gündüz/gece terminatörü için)
  const now = new Date();
  const dayOfYear = Math.floor((now.getTime() - new Date(now.getUTCFullYear(), 0, 0).getTime()) / 86_400_000);
  const declDeg = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
  const subSolarLon = (12 - utcHours) * 15;

  return {
    ok: true,
    zaman: now.toISOString(),
    gunes: { lat: declDeg, lon: subSolarLon },
    iss,
    depremler: quakes,
  };
}

export async function dunyaBolgeBrifingi(opts: { lat: number; lon: number; yer?: string }) {
  const lat = Number(opts.lat || 41.01);
  const lon = Number(opts.lon || 28.97);
  const [meteo, geo] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,wind_speed_10m,weather_code&timezone=auto`, {
      signal: AbortSignal.timeout(4500),
    })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null),
    !opts.yer
      ? fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&zoom=5&accept-language=tr`, {
          headers: { 'User-Agent': 'JarvisMarkVIII/1.0' },
          signal: AbortSignal.timeout(4500),
        })
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  const bolgeAdi =
    opts.yer?.trim() ||
    geo?.address?.country ||
    geo?.display_name?.split(',').slice(-2).join(', ').trim() ||
    `${lat.toFixed(1)}°, ${lon.toFixed(1)}°`;
  const temp = meteo?.current?.temperature_2m != null ? `${Math.round(meteo.current.temperature_2m)}°C` : 'Bilinmiyor';
  const wind = meteo?.current?.wind_speed_10m != null ? `${Math.round(meteo.current.wind_speed_10m)} km/s` : '';
  const tz = meteo?.timezone || 'UTC';
  let yerelSaat = '';
  try {
    yerelSaat = new Date().toLocaleTimeString('tr-TR', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  } catch {}

  if (MOCK) {
    return {
      ok: true,
      bolge: bolgeAdi,
      yerelSaat,
      hava: `${temp}${wind ? ` · rüzgâr ${wind}` : ''}`,
      ozet: `${bolgeAdi} için demo istihbarat özeti hazırlandı.`,
      maddeler: ['Stratejik konum ve güncel hava verisi alındı.', 'Gerçek AI beyni bağlıyken ekonomi, kültür ve güvenlik özeti üretilir.'],
      konusma: `${bolgeAdi} bölgesinde hava ${temp} efendim.`,
    };
  }

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen Jarvis Küresel İstihbarat analistisin. Verilen ülke/bölge ve koordinat için kısa, çarpıcı Türkçe istihbarat brifingi ver.\n' +
        'SADECE geçerli JSON döndür: {"ozet":"2 cümle stratejik/ekonomik/coğrafi özet","maddeler":["madde 1","madde 2","madde 3"],"konusma":"1-2 cümle Jarvis sesli brifingi"}',
    },
    { role: 'user', content: `Bölge: ${bolgeAdi} (${lat.toFixed(2)}, ${lon.toFixed(2)})\nYerel saat: ${yerelSaat || 'bilinmiyor'}\nCanlı hava: ${temp} ${wind}` },
  ], { maxTokens: 600, temp: 0.3 });

  const p = extractJson(raw) as any;
  return {
    ok: true,
    bolge: bolgeAdi,
    yerelSaat,
    hava: `${temp}${wind ? ` · ${wind}` : ''}`,
    ozet: String(p?.ozet || raw).slice(0, 500),
    maddeler: Array.isArray(p?.maddeler) ? p.maddeler.map(String).slice(0, 4) : [],
    konusma: String(p?.konusma || `${bolgeAdi} için güncel hava ${temp} efendim.`).slice(0, 240),
  };
}

// ════════════════════════════════════════════════════════════════
// #3 ⏳ ZAMAN MAKİNESİ (TARİH & GELECEK SİMÜLATÖRÜ)
// ════════════════════════════════════════════════════════════════
export async function zamanMakinesiBaslat(hedef: string) {
  const h = hedef.trim().slice(0, 240);
  if (MOCK) {
    return {
      ok: true,
      donem: h,
      karakter: 'Nikola Tesla',
      unvan: 'Elektrik ve Alternatif Akım Mucidi',
      atmosfer: 'Laboratuvarda mavi ark kıvılcımları çakıyor, havada ozon kokusu var.',
      ilkMesaj: `Hoş geldin genç dostum! ${h} zaman diliminde seni görmek şaşırtıcı. Gelecekten hangi soruları getirdin?`,
      alternatifler: ['Alternatif akım yerine doğru akım kazansaydı ne olurdu?', 'Wardenclyffe Kulesi tamamlansaydı dünya nasıl değişirdi?'],
      gorselUrl: null as string | null,
    };
  }

  const [raw, foto] = await Promise.all([
    llm([
      {
        role: 'system',
        content:
          'Sen Jarvis Zaman Makinesi simülasyon yönetmenisin. Kullanıcının seçtiği tarihe veya geleceğe sürükleyici bir giriş sahnesi ve o dönemin ikonik bir karakterini oluştur.\n' +
          'SADECE geçerli JSON döndür: {"donem":"Dönem başlığı","karakter":"Karakterin adı","unvan":"Kısa unvanı","atmosfer":"2 cümle duyusal ortam tasviri","ilkMesaj":"Karakterin kullanıcıya doğrudan ilk konuşması (2-3 cümle, dönemin ruhuyla)","alternatifler":["Ya X farklı olsaydı? 1","Ya Y olsaydı? 2","Ya Z olsaydı? 3"]}',
      },
      { role: 'user', content: `Zaman yolculuğu hedefi: ${h}` },
    ], { maxTokens: 900, temp: 0.6 }),
    gorselBulVeyaUret(`${h} historical cinematic atmosphere`, false).catch(() => null),
  ]);

  const p = extractJson(raw) as any;
  return {
    ok: true,
    donem: String(p?.donem || h).slice(0, 90),
    karakter: String(p?.karakter || 'Zaman Rehberi').slice(0, 70),
    unvan: String(p?.unvan || 'Dönem Tanığı').slice(0, 100),
    atmosfer: String(p?.atmosfer || '').slice(0, 400),
    ilkMesaj: String(p?.ilkMesaj || `Merhaba, ${h} dönemine hoş geldin!`).slice(0, 500),
    alternatifler: Array.isArray(p?.alternatifler) ? p.alternatifler.map(String).slice(0, 3) : [],
    gorselUrl: foto?.url || null,
  };
}

export async function zamanMakinesiSohbet(opts: {
  donem: string;
  karakter: string;
  unvan: string;
  gecmis: { rol: 'user' | 'char'; metin: string }[];
  mesaj: string;
  alternatifMi?: boolean;
}) {
  if (MOCK) {
    return {
      ok: true,
      yanit: `${opts.karakter}: "${opts.mesaj}" harika bir soru! O dönemde bunu başarabilmek insanlık tarihini tamamen değiştirirdi.`,
    };
  }
  const sys = opts.alternatifMi
    ? `Sen Jarvis Alternatif Tarih Simülatörüsün. "${opts.donem}" döneminde "${opts.mesaj}" gerçekleşseydi tarihin/geleceğin 3 aşamada nasıl dallanacağını etkileyici ve mantıklı biçimde Türkçe anlat (max 5 cümle).`
    : `Sen ${opts.donem} döneminden ${opts.karakter} (${opts.unvan}) karakterisin. Tamamen o karakterin ağzından, dönemin ruhuna uygun, etkileyici ve akıcı Türkçe yanıt ver (2-4 cümle).`;

  const msgs: ChatMessage[] = [
    { role: 'system', content: sys },
    ...opts.gecmis.slice(-8).map(g => ({ role: (g.rol === 'user' ? 'user' : 'assistant') as 'user' | 'assistant', content: g.metin })),
    { role: 'user', content: opts.mesaj.slice(0, 800) },
  ];
  const yanit = await llm(msgs, { maxTokens: 600, temp: 0.65 });
  return { ok: true, yanit };
}

// ════════════════════════════════════════════════════════════════
// #4 🎨 S-PEN CANLI AI SANAT STÜDYOSU
// ════════════════════════════════════════════════════════════════
const STIL_PROMPT: Record<string, string> = {
  fotogerçekçi: 'ultra-realistic 8k photography, dramatic studio lighting, sharp focus, realistic textures',
  anime: 'masterpiece Japanese anime key visual, vibrant cel shading, Makoto Shinkai lighting, crisp linework',
  pixar3d: 'high-end 3D animated cinema render, soft subsurface scattering, volumetric studio light, octane render',
  siberpunk: 'neon cyberpunk concept art, rain reflections, holographic glow, futuristic obsidian and cyan-gold aesthetic',
  mimari: 'luxury modern architectural visualization render, daylight glass and concrete, ArchDaily award quality',
  cizgiroman: 'Marvel comic book ink and vibrant color illustration, bold dynamic shadows, heroic composition',
};

export async function sanatEskizRender(opts: { imageBase64: string; stil: string; not?: string }) {
  const stilKey = STIL_PROMPT[opts.stil] ? opts.stil : 'fotogerçekçi';
  if (MOCK) {
    return { ok: true, stil: stilKey, aciklama: 'Demo modunda çiziminiz işlendi.', prompt: opts.not || 'Demo', url: opts.imageBase64 };
  }

  const content: ContentPart[] = [
    { type: 'image_url', image_url: { url: opts.imageBase64 } },
    {
      type: 'text',
      text: `Bu el çizimi eskizdeki nesneleri, kompozisyonu ve pozisyonu dikkatlice analiz et. ${opts.not ? `Kullanıcı notu: ${opts.not}. ` : ''}Çizimin tam olarak ne gösterdiğini koruyarak "${stilKey}" stilinde (${STIL_PROMPT[stilKey]}) harika bir görsel üretim İngilizce promptu ve kısa Türkçe açıklama yaz.\nSADECE geçerli JSON döndür: {"aciklama":"1 cümle Türkçe açıklama","enPrompt":"detailed English image generation prompt preserving the exact sketch subject and layout"}`,
    },
  ];
  const raw = await llm([
    { role: 'system', content: 'Sen uzman bir konsept sanatçısı ve görsel yönetmensin. Sadece geçerli JSON döndür.' },
    { role: 'user', content },
  ], { maxTokens: 500, temp: 0.35, image: true });

  const p = extractJson(raw) as any;
  const enPrompt = String(p?.enPrompt || `${opts.not || 'futuristic artwork'}, ${STIL_PROMPT[stilKey]}`).slice(0, 420);
  const foto = await gorselBulVeyaUret(enPrompt, true);
  if (!foto?.url) throw new Error('Görsel üretilemedi — lütfen tekrar deneyin.');
  return {
    ok: true,
    stil: stilKey,
    aciklama: String(p?.aciklama || 'Eskiziniz seçili sanat stiline dönüştürüldü.').slice(0, 260),
    prompt: enPrompt,
    url: foto.url,
  };
}

// ════════════════════════════════════════════════════════════════
// #11 🧬 ÇOKLU AI KONSEYİ (3 UZMAN + ORTAK KARAR)
// ════════════════════════════════════════════════════════════════
export async function aiKonseyCalistir(soru: string) {
  const q = soru.trim().slice(0, 900);
  if (MOCK) {
    return {
      ok: true,
      soru: q,
      uyeler: [
        { rol: 'Baş Mühendis', ikon: '⚙️', gorus: 'Teknik fizibilite yüksek; aşamalı mimari ile risk azaltılmalı.', guven: 88 },
        { rol: 'Stratejist', ikon: '♟️', gorus: 'Zamanlama avantajı var; ilk 90 gün odak metrikleri netleştirilmeli.', guven: 84 },
        { rol: 'Şeytanın Avukatı', ikon: '🔥', gorus: 'Gizli maliyet ve varsayım hatalarına karşı B planı şart.', guven: 79 },
      ],
      karar: 'Konsey oy birliğiyle kontrollü pilot adımla başlanmasını ve 30 gün sonra metriklerle ölçeklenmesini öneriyor.',
      aksiyonlar: ['Küçük ölçekli test ile doğrula', 'Bütçe tavanı belirle', '30 günlük ölçüm kontrol noktası koy'],
      konusma: 'Çoklu AI konseyi kararını verdi efendim. Kontrollü pilot adımla ilerlemeniz öneriliyor.',
    };
  }

  const uzmanlar = [
    { rol: 'Baş Mühendis', ikon: '⚙️', sys: 'Sen acımasız derecede gerçekçi, sayısal ve teknik düşünen Baş Mühendissin. Sadece teknik fizibilite, mimari, uygulama zorlukları ve somut veriler açısından 3-4 cümle keskin Türkçe görüş ver.' },
    { rol: 'Stratejist', ikon: '♟️', sys: 'Sen uzun vadeli oyun teorisi ve fırsat analizi yapan Stratejistsin. Rekabet avantajı, zamanlama, büyüme ve büyük resim açısından 3-4 cümle keskin Türkçe görüş ver.' },
    { rol: 'Şeytanın Avukatı', ikon: '🔥', sys: 'Sen Şeytanın Avukatısın. Bu fikrin/kararın neden başarısız olabileceğini, gizli tuzakları, kör noktaları ve en kötü senaryoyu 3-4 cümleyle acımasızca ortaya koy.' },
  ];

  const uyeler = await Promise.all(
    uzmanlar.map(async u => {
      const gorus = await llm([
        { role: 'system', content: u.sys },
        { role: 'user', content: q },
      ], { maxTokens: 420, temp: 0.45 });
      return { rol: u.rol, ikon: u.ikon, gorus: gorus.slice(0, 700), guven: 80 + Math.floor(Math.random() * 15) };
    }),
  );

  const sentezRaw = await llm([
    {
      role: 'system',
      content:
        'Sen Çoklu AI Konseyi Başkanısın. 3 uzmanın görüşünü sentezleyip çelişkileri çöz ve kesin, uygulanabilir tek bir ortak karar çıkar.\n' +
        'SADECE geçerli JSON döndür: {"karar":"3-4 cümle net nihai karar","aksiyonlar":["adım 1","adım 2","adım 3"],"konusma":"Jarvis sesli konsey özeti (1-2 cümle)"}',
    },
    {
      role: 'user',
      content: `Soru: ${q}\n\n` + uyeler.map(u => `${u.rol}: ${u.gorus}`).join('\n\n'),
    },
  ], { maxTokens: 800, temp: 0.25 });

  const s = extractJson(sentezRaw) as any;
  return {
    ok: true,
    soru: q,
    uyeler,
    karar: String(s?.karar || sentezRaw).slice(0, 1000),
    aksiyonlar: Array.isArray(s?.aksiyonlar) ? s.aksiyonlar.map(String).slice(0, 5) : [],
    konusma: String(s?.konusma || 'Konsey ortak kararını tamamladı efendim.').slice(0, 260),
  };
}
