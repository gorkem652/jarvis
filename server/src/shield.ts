// 🛡️ #3 Stark Siber & Dolandırıcılık Kalkanı (Adli Analiz Motoru)
// Şüpheli link (yönlendirme zinciri, punycode, HTTPS, USOM/oltalama analizi),
// SMS/WhatsApp mesajı ve fatura/dekont/ilan görselini inceleyip 0–100 Tehlike Skoru çıkarır.
import { extractJson } from './agent.js';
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

export interface ShieldCheck {
  ad: string;
  durum: 'temiz' | 'uyari' | 'tehlike';
  detay: string;
}

export interface ShieldReport {
  skor: number; // 0 (tamamen güvenli) - 100 (kesin tehlikeli)
  karar: 'GÜVENLİ' | 'ŞÜPHELİ' | 'TEHLİKELİ';
  baslik: string;
  ozet: string;
  kontroller: ShieldCheck[];
  kirmiziBayraklar: string[];
  tavsiye: string;
  yonlendirmeZinciri: string[];
  konusma: string;
}

const OZEL_IP_RX = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|::1|172\.(1[6-9]|2\d|3[01])\.)/i;
const KISALTICI_RX = /(^|\.)(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|is\.gd|shorturl\.at|linktr\.ee|rebrand\.ly)$/i;
const RISKLI_TLD_RX = /\.(xyz|top|tk|ml|ga|cf|gq|click|buzz|work|icu|monster|rest|surf|loan|cam)$/i;

async function linkOtopsi(rawUrl: string): Promise<{
  kontroller: ShieldCheck[];
  zincir: string[];
  sayfaBaslik: string;
  hamSkor: number;
}> {
  const kontroller: ShieldCheck[] = [];
  const zincir: string[] = [];
  let sayfaBaslik = '';
  let hamSkor = 0;

  let cur = rawUrl.trim();
  if (!/^https?:\/\//i.test(cur)) cur = `https://${cur}`;

  let parsed: URL;
  try {
    parsed = new URL(cur);
  } catch {
    return {
      kontroller: [{ ad: 'URL Biçimi', durum: 'tehlike', detay: 'Geçersiz veya bozuk bağlantı biçimi.' }],
      zincir: [rawUrl],
      sayfaBaslik: '',
      hamSkor: 60,
    };
  }

  if (OZEL_IP_RX.test(parsed.hostname)) {
    return {
      kontroller: [{ ad: 'Ağ Güvenliği', durum: 'uyari', detay: 'Yerel/özel ağ adresi dışarıdan taranamaz.' }],
      zincir: [parsed.href],
      sayfaBaslik: '',
      hamSkor: 35,
    };
  }

  // Protokol kontrolü
  if (parsed.protocol === 'https:') {
    kontroller.push({ ad: 'HTTPS Şifreleme', durum: 'temiz', detay: 'Bağlantı HTTPS kullanıyor.' });
  } else {
    kontroller.push({ ad: 'HTTPS Şifreleme', durum: 'tehlike', detay: 'Şifresiz HTTP bağlantısı — şifre/kart girilmemeli.' });
    hamSkor += 28;
  }

  // Punycode / Homograph kontrolü
  if (/xn--/i.test(parsed.hostname)) {
    kontroller.push({ ad: 'Taklit Alan Adı (Punycode)', durum: 'tehlike', detay: `IDN/Punycode tespit edildi: ${parsed.hostname}` });
    hamSkor += 35;
  }

  // Kısaltıcı veya riskli TLD
  if (KISALTICI_RX.test(parsed.hostname)) {
    kontroller.push({ ad: 'Link Kısaltıcı', durum: 'uyari', detay: 'Hedef adresi gizleyen kısaltıcı servis kullanılmış.' });
    hamSkor += 15;
  }
  if (RISKLI_TLD_RX.test(parsed.hostname)) {
    kontroller.push({ ad: 'Alan Adı Uzantısı', durum: 'uyari', detay: `Oltalama kampanyalarında sık kullanılan uzantı (${parsed.hostname}).` });
    hamSkor += 18;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname)) {
    kontroller.push({ ad: 'Doğrudan IP Adresi', durum: 'tehlike', detay: 'Alan adı yerine ham IP adresi kullanılıyor.' });
    hamSkor += 30;
  }
  if (parsed.username || rawUrl.includes('@')) {
    kontroller.push({ ad: 'URL Gizleme (@)', durum: 'tehlike', detay: 'URL içinde kullanıcı adı/@ hilesi tespit edildi.' });
    hamSkor += 35;
  }

  // Güvenli yönlendirme zinciri takibi (en fazla 4 hop)
  zincir.push(parsed.href);
  let activeUrl = parsed.href;
  for (let hop = 0; hop < 4; hop++) {
    try {
      const u = new URL(activeUrl);
      if (OZEL_IP_RX.test(u.hostname)) break;
      const r = await fetch(activeUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'JarvisShield/1.0' },
        signal: AbortSignal.timeout(4_500),
      });
      const loc = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && loc) {
        activeUrl = new URL(loc, activeUrl).href;
        zincir.push(activeUrl);
        continue;
      }
      const ctype = r.headers.get('content-type') || '';
      if (ctype.includes('text/html')) {
        const html = (await r.text()).slice(0, 12_000);
        const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
        if (m?.[1]) sayfaBaslik = m[1].replace(/\s+/g, ' ').trim().slice(0, 120);
      }
      break;
    } catch {
      kontroller.push({ ad: 'Erişim Kontrolü', durum: 'uyari', detay: 'Hedef sunucu yanıt vermedi veya bağlantıyı kesti.' });
      break;
    }
  }

  if (zincir.length > 2) {
    kontroller.push({ ad: 'Yönlendirme Zinciri', durum: 'uyari', detay: `${zincir.length - 1} kez başka adrese yönlendirdi.` });
    hamSkor += 12;
  }

  return { kontroller, zincir, sayfaBaslik, hamSkor };
}

async function llm(messages: ChatMessage[], image = false): Promise<string> {
  const base = image ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [base, ...yedekSohbetModelleri(PROVIDER, base)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({ model, messages, max_tokens: 1400, temperature: 0.15 });
      if (r.content?.trim()) return r.content.trim();
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Kalkan analizi yapılamadı.');
}

export async function kalkanAnalizEt(opts: {
  url?: string;
  metin?: string;
  imageBase64?: string;
}): Promise<ShieldReport> {
  const url = (opts.url || '').trim().slice(0, 1200);
  const metin = (opts.metin || '').trim().slice(0, 4000);
  const gorselVar = typeof opts.imageBase64 === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(opts.imageBase64);

  const otopsi = url ? await linkOtopsi(url) : { kontroller: [], zincir: [], sayfaBaslik: '', hamSkor: 0 };

  if (MOCK) {
    const skor = Math.min(100, otopsi.hamSkor || 25);
    return {
      skor,
      karar: skor >= 65 ? 'TEHLİKELİ' : skor >= 30 ? 'ŞÜPHELİ' : 'GÜVENLİ',
      baslik: 'Demo Adli Güvenlik Taraması',
      ozet: 'Demo modunda temel teknik kontroller çalıştırıldı. Gerçek AI beyni bağlıyken tam sosyal mühendislik ve görsel sahtecilik analizi yapılır.',
      kontroller: otopsi.kontroller.length ? otopsi.kontroller : [{ ad: 'Ön Kontrol', durum: 'temiz', detay: 'Belirgin anormallik yok.' }],
      kirmiziBayraklar: [],
      tavsiye: 'Bilmediğiniz kaynaklardan gelen bağlantılara kart/şifre bilgisi girmeyin.',
      yonlendirmeZinciri: otopsi.zincir,
      konusma: `Tarama tamamlandı efendim. Tehlike skoru yüzde ${skor}.`,
    };
  }

  const teknikOzet = [
    url ? `Hedef URL: ${url}` : '',
    otopsi.zincir.length > 1 ? `Yönlendirme Zinciri: ${otopsi.zincir.join(' → ')}` : '',
    otopsi.sayfaBaslik ? `Sayfa Başlığı: ${otopsi.sayfaBaslik}` : '',
    otopsi.kontroller.length ? `Teknik Kontroller: ${JSON.stringify(otopsi.kontroller)}` : '',
    metin ? `Metin / Mesaj:\n${metin}` : '',
    gorselVar ? 'Ekli Görsel: Fatura, dekont, ilan, mesaj ekran görüntüsü veya fotoğraf — sahtecilik/düzenleme/font uyumsuzluğu/AI üretim izi/oltalama açısından adli incele.' : '',
  ].filter(Boolean).join('\n\n');

  const userContent: string | ContentPart[] = gorselVar
    ? [{ type: 'text', text: teknikOzet }, { type: 'image_url', image_url: { url: opts.imageBase64! } }]
    : teknikOzet;

  const raw = await llm([
    {
      role: 'system',
      content:
        'Sen Jarvis Stark Siber & Dolandırıcılık Kalkanı adli güvenlik uzmanısın (savunma amaçlı).\n' +
        'Verilen URL teknik otopsisini, SMS/WhatsApp metnini ve/veya görseli (dekont/fatura/ilan/fotoğraf) titizlikle incele.\n' +
        'SADECE geçerli JSON döndür:\n' +
        '{"skor":0-100,"karar":"GÜVENLİ"|"ŞÜPHELİ"|"TEHLİKELİ","baslik":"kısa teşhis başlığı","ozet":"2-3 cümle net analiz","ekKontroller":[{"ad":"...","durum":"temiz"|"uyari"|"tehlike","detay":"..."}],"kirmiziBayraklar":["madde1"],"tavsiye":"kullanıcının şimdi ne yapması gerektiği","konusma":"Jarvis sesli uyarısı (1-2 cümle)"}',
    },
    { role: 'user', content: userContent },
  ], gorselVar);

  const parsed = extractJson(raw) as any;
  const aiSkor = Number(parsed?.skor);
  const skor = Math.max(0, Math.min(100, Number.isFinite(aiSkor) ? Math.round(Math.max(aiSkor, otopsi.hamSkor)) : otopsi.hamSkor));
  const karar: ShieldReport['karar'] = skor >= 65 ? 'TEHLİKELİ' : skor >= 30 ? 'ŞÜPHELİ' : 'GÜVENLİ';
  const ek: ShieldCheck[] = Array.isArray(parsed?.ekKontroller)
    ? parsed.ekKontroller.slice(0, 6).map((c: any) => ({
        ad: String(c?.ad || 'Analiz'),
        durum: c?.durum === 'tehlike' ? 'tehlike' : c?.durum === 'uyari' ? 'uyari' : 'temiz',
        detay: String(c?.detay || '').slice(0, 220),
      }))
    : [];

  return {
    skor,
    karar,
    baslik: String(parsed?.baslik || 'Adli Güvenlik Raporu').slice(0, 100),
    ozet: String(parsed?.ozet || 'İnceleme tamamlandı.').slice(0, 700),
    kontroller: [...otopsi.kontroller, ...ek],
    kirmiziBayraklar: Array.isArray(parsed?.kirmiziBayraklar) ? parsed.kirmiziBayraklar.map(String).slice(0, 8) : [],
    tavsiye: String(parsed?.tavsiye || 'Şüpheli işlemlerde resmî kanaldan doğrulama yapın.').slice(0, 400),
    yonlendirmeZinciri: otopsi.zincir,
    konusma: String(parsed?.konusma || `Adli analiz tamamlandı efendim. Risk skoru yüz üzerinden ${skor}, karar ${karar}.`).slice(0, 260),
  };
}
