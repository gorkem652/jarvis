// Ayarlar → Beyin: sağlayıcı seçimi, anahtar testi, kaydetme ve demo.
// Anahtar hiçbir cevapta tam olarak dönmez (yalnızca son 4 hanesi); kayıt server/data/beyin.json'da (git'e girmez).
// ACCESS_TOKEN yoksa ayarı yalnızca bu bilgisayardan (localhost) değiştirmek mümkün: aynı ağdaki biri anahtarı değiştiremesin.
import { Router, type Request, type Response } from 'express';
import { SAGLAYICILAR, adresDuzelt, modelKimlikleri, modelSec, saglayici, yedekSohbetModelleri, type Rol, type Saglayici } from './providers.js';
import {
  API_KEY, BASE_URL, CHAT_MODEL, KAYNAK, MOCK, PROVIDER, STT_MODEL, TTS_MODEL, VISION_MODEL, IMAGE_MODEL,
  beyinDosyasi, beyinKaydet, beyinSifirla, yetki, type BeyinAyari,
} from './routellm.js';
import { GEMINI_NATIVE_BASE_URL, VERTEX_BASE_URL, VERTEX_MODELLER, vertexGenerateContent } from './vertex.js';

const ROLLER: Rol[] = ['chat', 'vision', 'stt', 'tts'];

export const maskele = (k: string) => (k ? `••••${k.slice(-4)}` : '');

/** Geçici sunucu yoğunluğu / erişilemezlik (503, 502, 504 veya Gemini "high demand") */
export const yogunlukHatasi = (status: number | null, govde = ''): boolean =>
  status === 503 || status === 502 || status === 504 || /high demand|overloaded|UNAVAILABLE|temporarily unavailable/i.test(govde);

/** Kurulum ekranına giden sağlayıcı listesi (kalıplar ve başlık fonksiyonları dışarı çıkmaz) */
const herkeseAcik = (s: Saglayici) => ({
  id: s.id, ad: s.ad, aciklama: s.aciklama, ucretsiz: s.ucretsiz, anahtarsiz: !!s.anahtarsiz,
  baseUrl: s.baseUrl, anahtarAdresi: s.anahtarAdresi,
  stt: !!s.stt, tts: !!s.tts, adresGirilir: !!s.adresGirilir, varsayilan: s.varsayilan,
});

export function beyinDurumu() {
  return {
    saglayicilar: SAGLAYICILAR.map(herkeseAcik),
    aktif: {
      saglayici: PROVIDER.id, ad: PROVIDER.ad, kaynak: KAYNAK, demo: MOCK,
      anahtar: maskele(API_KEY), adres: PROVIDER.adresGirilir || PROVIDER.id === 'vertex' ? BASE_URL : '',
      modeller: { chat: CHAT_MODEL, vision: VISION_MODEL, stt: STT_MODEL, tts: TTS_MODEL },
      yetenek: { stt: !MOCK && !!STT_MODEL, tts: !MOCK && !!PROVIDER.tts, gorselUretim: !MOCK && !!IMAGE_MODEL },
    },
    // Kurulum ekranı ilk açılışta yalnızca hiç ayar yokken gösterilir
    kurulumGerekli: KAYNAK === 'yok' && !beyinDosyasi(),
  };
}

/** Sağlayıcı hata kodu → kullanıcıya söylenecek cümle */
export function hataCumlesi(status: number | null, govde = '', model = '', saglayiciId = ''): string {
  if (status === null) {
    if (saglayiciId === 'ollama') {
      return 'Yerel Ollama servisine ulaşılamadı. Bilgisayarınızda "ollama serve" çalıştığından ve model indirdiğinizden (ör. ollama pull llama3.2) emin olun.';
    }
    return 'Servise ulaşılamadı. İnternet bağlantısını ve (özel sağlayıcıda) adresi kontrol edin.';
  }
  // Gemini geçersiz anahtarda 400 + "API key not valid" döndürüyor
  if (status === 401 || status === 403 || /api.?key|invalid.{0,20}(key|token)|unauthori[sz]ed|authentication/i.test(govde)) {
    if (saglayiciId === 'vertex') {
      return 'Google Cloud API anahtarı reddedildi veya projede Vertex AI / Generative Language API etkin değil. Cloud Console’dan anahtarı ve API izinlerini kontrol edin.';
    }
    return 'Anahtar geçersiz ya da bu servise yetkisi yok. Anahtarı yeniden kopyalayın.';
  }
  if (status === 429) return 'Kota doldu ya da çok sık istek gönderildi (ücretsiz katman sınırı). Biraz bekleyip tekrar deneyin.';
  if (status === 402) return 'Hesapta kredi yok. Sağlayıcının faturalandırma sayfasından kredi ekleyin ya da ücretsiz bir sağlayıcı seçin.';
  if (status === 404) {
    if (saglayiciId === 'ollama') return `Model Ollama'da bulunamadı${model ? `: ${model}` : ''}. Terminalde "ollama pull ${model || 'llama3.2'}" komutuyla indirin.`;
    return `Model bulunamadı${model ? `: ${model}` : ''}. Model listesinden başka birini seçin.`;
  }
  if (yogunlukHatasi(status, govde)) {
    return `${model ? `${model} ` : 'Model '}şu an yoğun (HTTP ${status}, geçici sunucu yoğunluğu). Anahtarınız geçerli olabilir; başka bir model seçip tekrar deneyin.`;
  }
  return `Servis hata verdi (HTTP ${status})${govde ? `: ${govde.replace(/\s+/g, ' ').slice(0, 160)}` : ''}`;
}

export interface TestSonucu {
  ok: boolean;
  hata?: string;
  /** Anahtar geçerli olsa da yedek modele geçildiyse ya da geçici yoğunluk varsa bilgilendirme */
  uyari?: string;
  ms?: number;
  /** Sağlayıcının model listesi (alınabildiyse) */
  modeller: string[];
  /** Rol başına önerilen model */
  secilen: Partial<Record<Rol, string>>;
  /** Otomatik tespit edilen çalışan uç nokta (ör. Google Cloud Vertex vs Generative Language) */
  adres?: string;
  cevap?: string;
}

interface SohbetDenemesi {
  ok: boolean;
  model: string;
  cevap?: string;
  status: number | null;
  govde: string;
}

/** Bağlantı testi: model listesi + tek cümlelik gerçek bir sohbet isteği (anahtarın gerçekten çalıştığını gösterir). */
export async function beyinTest(cfg: BeyinAyari, f: typeof fetch = fetch): Promise<TestSonucu> {
  const s = saglayici(cfg.saglayici);
  if (!s) return { ok: false, hata: 'Bilinmeyen sağlayıcı', modeller: [], secilen: {} };
  const adres = adresDuzelt(s.id, cfg.adres?.trim() || s.baseUrl);
  if (!adres) return { ok: false, hata: 'Servis adresini girin (ör. https://api.deepseek.com/v1)', modeller: [], secilen: {} };
  if (!cfg.anahtar?.trim() && !s.anahtarsiz) return { ok: false, hata: 'Anahtarı yapıştırın', modeller: [], secilen: {} };
  const t0 = Date.now();

  // Google Cloud Console (Vertex AI Express & Native Gemini API):
  // Hem Vertex AI Express (aiplatform.googleapis.com) hem de Cloud Console Gemini API (generativelanguage.googleapis.com) anahtarlarını otomatik algılar!
  if (s.id === 'vertex') {
    const key = cfg.anahtar.trim();
    const ilkModel = cfg.modeller?.chat || s.varsayilan.chat || 'gemini-2.5-flash';
    const adayModeller = [...new Set([ilkModel, ...VERTEX_MODELLER])];
    const uclar = [...new Set([adres, VERTEX_BASE_URL, GEMINI_NATIVE_BASE_URL])];
    let sonStatus: number | null = null;
    let sonGovde = '';
    let sonModel = ilkModel;

    for (const uc of uclar) {
      for (const model of adayModeller.slice(0, 4)) {
        sonModel = model;
        const r = await vertexGenerateContent({
          baseUrl: uc,
          apiKey: key,
          model,
          body: { messages: [{ role: 'user', content: 'Yalnızca "Hazırım efendim." yaz.' }] },
          signal: AbortSignal.timeout(7_500),
          fetchFn: f,
        }).catch(() => ({ ok: false, status: 0, response: undefined, errorText: 'bağlantı zaman aşımı' as string }));

        if (r.ok && r.response) {
          const cevap = String(r.response.choices?.[0]?.message?.content ?? '').trim().slice(0, 80);
          const secilen: Partial<Record<Rol, string>> = {
            chat: model,
            vision: cfg.modeller?.vision || model,
            stt: cfg.modeller?.stt || model,
            tts: cfg.modeller?.tts || s.varsayilan.tts,
          };
          const uyari = uc === GEMINI_NATIVE_BASE_URL
            ? 'Google Cloud Console anahtarınız Generative Language API üzerinden doğrulandı.'
            : model !== ilkModel
              ? `${ilkModel} yerine çalışan ${model} otomatik seçildi.`
              : undefined;
          return {
            ok: true,
            ms: Date.now() - t0,
            modeller: VERTEX_MODELLER,
            secilen,
            adres: uc,
            cevap: cevap || 'Hazırım efendim.',
            uyari,
          };
        }
        sonStatus = r.status || null;
        sonGovde = r.errorText || '';
        // 401/403 bu uç noktada yetki yok demek -> aynı uçta diğer modelleri denemeye gerek yok, sonraki uca geç!
        if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key|invalid/i.test(sonGovde))) break;
      }
    }
    return {
      ok: false,
      hata: hataCumlesi(sonStatus, sonGovde, sonModel, 'vertex'),
      modeller: VERTEX_MODELLER,
      secilen: { chat: ilkModel, vision: ilkModel, stt: ilkModel, tts: s.varsayilan.tts },
    };
  }

  const h = { ...yetki(cfg.anahtar?.trim() || '', s), 'Content-Type': 'application/json' };
  let liste: string[] = [];
  let listeAlindi = false;
  const listeSure = s.id === 'ollama' ? 10_000 : 5_000;
  const lr = await f(`${adres}/models`, { headers: h, signal: AbortSignal.timeout(listeSure) }).catch(() => null);
  if (lr?.ok) {
    listeAlindi = true;
    liste = modelKimlikleri(await lr.json().catch(() => ({})));
  } else if (lr) {
    const govde = await lr.text().catch(() => '');
    if (/Anahtar geçersiz/.test(hataCumlesi(lr.status, govde, '', s.id))) return { ok: false, hata: hataCumlesi(lr.status, govde, '', s.id), modeller: [], secilen: {} };
  } else if (s.id === 'ollama') {
    return { ok: false, hata: hataCumlesi(null, '', '', 'ollama'), modeller: [], secilen: {} };
  }

  if (s.id === 'ollama' && !liste.length && !cfg.modeller?.chat) {
    return { ok: false, hata: 'Ollama çalışıyor ancak yüklü model bulunamadı. Önce örneğin "ollama pull llama3.2" veya "ollama pull qwen2.5" çalıştırın.', modeller: [], secilen: {} };
  }

  const secilen: Partial<Record<Rol, string>> = {};
  for (const r of ROLLER) {
    const m = cfg.modeller?.[r] || (liste.length ? modelSec(s, r, liste) : s.varsayilan[r]);
    if (m) secilen[r] = m;
  }
  if (!s.stt) delete secilen.stt;
  if (s.tts !== 'speech' && s.tts !== 'gemini-tts') delete secilen.tts;
  if (!secilen.chat) return { ok: false, hata: 'Sohbet modelini seçin', modeller: liste, secilen };

  const sohbetDene = async (model: string, sureMs: number, ustSignal?: AbortSignal): Promise<SohbetDenemesi> => {
    const signal = ustSignal ? AbortSignal.any([AbortSignal.timeout(sureMs), ustSignal]) : AbortSignal.timeout(sureMs);
    const cr = await f(`${adres}/chat/completions`, {
      method: 'POST', headers: h, signal,
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Yalnızca "Hazırım efendim." yaz.' }] }),
    }).catch(() => null);
    if (cr?.ok) {
      const j = await cr.json().catch(() => null);
      const cevap = String(j?.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim().slice(0, 80);
      return { ok: true, model, cevap, status: cr.status, govde: '' };
    }
    const status = cr?.status ?? null;
    const govde = cr ? await cr.text().catch(() => '') : '';
    return { ok: false, model, status, govde };
  };

  const ilkChat = secilen.chat;
  const ilkSure = s.id === 'ollama' ? 45_000 : 4_500;
  const ilk = await sohbetDene(ilkChat, ilkSure);
  if (ilk.ok) {
    return { ok: true, ms: Date.now() - t0, modeller: liste.slice(0, 400), secilen, cevap: ilk.cevap };
  }

  const ilkCumle = hataCumlesi(ilk.status, ilk.govde, ilkChat, s.id);
  if ((ilk.status === null && !listeAlindi) || /Anahtar geçersiz/.test(ilkCumle) || ilk.status === 402) {
    return { ok: false, hata: ilkCumle, modeller: liste.slice(0, 400), secilen };
  }

  // Birincil model yoğun/yavaş/erişilemezse yedek modelleri paralel yarıştır (toplam süre ~9 sn'yi geçmesin)
  const denemeler: SohbetDenemesi[] = [ilk];
  const yedekDene = ilk.status === null || yogunlukHatasi(ilk.status, ilk.govde) || ilk.status === 429 || ilk.status === 404 || ilk.status === 500;
  const yedekler = yedekDene ? yedekSohbetModelleri(s, ilkChat, liste).slice(0, 3) : [];
  if (yedekler.length) {
    const ctrl = new AbortController();
    const yedekSure = s.id === 'ollama' ? 45_000 : 4_500;
    const kazanan = await new Promise<SohbetDenemesi | null>(resolve => {
      let kalan = yedekler.length;
      let bitti = false;
      for (const aday of yedekler) {
        sohbetDene(aday, yedekSure, ctrl.signal).then(res => {
          denemeler.push(res);
          if (res.ok && !bitti) {
            bitti = true;
            ctrl.abort();
            resolve(res);
            return;
          }
          if (--kalan === 0 && !bitti) resolve(null);
        });
      }
    });
    if (kazanan) {
      secilen.chat = kazanan.model;
      if (s.id === 'gemini') {
        if (secilen.vision === ilkChat) secilen.vision = kazanan.model;
        if (secilen.stt === ilkChat) secilen.stt = kazanan.model;
      }
      const uyari = `${ilkChat} şu an yoğun/yavaş olduğu için otomatik olarak ${kazanan.model} seçildi.`;
      return { ok: true, ms: Date.now() - t0, modeller: liste.slice(0, 400), secilen, cevap: kazanan.cevap, uyari };
    }
  }

  // /models çağrısı anahtarı doğruladıysa ve tüm denemeler yalnızca geçici yoğunluk/zaman aşımı yüzünden takıldıysa
  // anahtar geçerlidir: kullanıcı yine de kaydedebilsin ve isterse başka model seçsin.
  const hepsiYogun = denemeler.every(d => d.status === null || yogunlukHatasi(d.status, d.govde));
  if (listeAlindi && liste.length > 0 && hepsiYogun) {
    return {
      ok: true,
      ms: Date.now() - t0,
      modeller: liste.slice(0, 400),
      secilen,
      uyari: `Anahtarınız doğrulandı (${liste.length} model listelendi), ancak ${ilkChat} şu an geçici olarak yoğun/yavaş yanıt veriyor${ilk.status ? ` (HTTP ${ilk.status})` : ''}. Bu şekilde kaydedebilir ya da aşağıdan başka bir model seçebilirsiniz.`,
    };
  }

  return { ok: false, hata: ilkCumle, modeller: liste.slice(0, 400), secilen };
}

/** ACCESS_TOKEN yoksa yalnızca bu bilgisayardan (Vite vekili de Host başlığını korur) */
function yereldenMi(req: Request) {
  const ip = req.socket.remoteAddress ?? '';
  const host = String(req.headers.host ?? '').replace(/:\d+$/, '');
  return /^(::1|127\.|::ffff:127\.)/.test(ip) && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);
}

/** İstekteki ayar: anahtar boşsa ve sağlayıcı aynıysa kayıtlı anahtar kullanılır (yeniden yapıştırmak gerekmez) */
function istektenAyar(b: any): BeyinAyari | null {
  const s = saglayici(b?.saglayici);
  if (!s) return null;
  const anahtar = String(b.anahtar ?? '').trim() || (s.id === PROVIDER.id ? API_KEY : '');
  const modeller: Partial<Record<Rol, string>> = {};
  for (const r of ROLLER) if (typeof b.modeller?.[r] === 'string' && b.modeller[r].trim()) modeller[r] = b.modeller[r].trim().slice(0, 120);
  const hamAdres = s.adresGirilir
    ? String(b.adres ?? '').trim().slice(0, 300)
    : (s.id === 'vertex' && (b.adres === VERTEX_BASE_URL || b.adres === GEMINI_NATIVE_BASE_URL) ? String(b.adres) : undefined);
  const adres = hamAdres ? adresDuzelt(s.id, hamAdres) : undefined;
  if (adres && !/^https?:\/\//.test(adres)) return null;
  return { saglayici: s.id, anahtar, adres, modeller };
}

export function beyinRouter(o: { korumali: boolean; degisti: () => void }) {
  const r = Router();
  const izin = (req: Request, res: Response) => {
    if (o.korumali || yereldenMi(req)) return true;
    res.status(403).json({ error: 'Beyin ayarı yalnızca Jarvis\'in çalıştığı bilgisayardan değiştirilebilir (ya da ACCESS_TOKEN tanımlayın).' });
    return false;
  };

  r.get('/api/beyin', (_req, res) => res.json(beyinDurumu()));

  r.post('/api/beyin/test', async (req, res) => {
    if (!izin(req, res)) return;
    const cfg = istektenAyar(req.body);
    if (!cfg) return res.status(400).json({ ok: false, hata: 'Geçersiz sağlayıcı ya da adres' });
    const sonuc = await beyinTest(cfg);
    console.log(`[beyin/test] ${cfg.saglayici} · ok=${sonuc.ok} · ${sonuc.ms ?? 0} ms · model=${sonuc.secilen.chat ?? '-'}${sonuc.uyari ? ' · uyari' : ''}${sonuc.hata ? ` · ${sonuc.hata.slice(0, 80)}` : ''}`);
    res.json(sonuc);
  });

  r.post('/api/beyin', async (req, res) => {
    if (!izin(req, res)) return;
    const cfg = istektenAyar(req.body);
    const s = cfg ? saglayici(cfg.saglayici) : undefined;
    if (!cfg || (!cfg.anahtar && !s?.anahtarsiz)) return res.status(400).json({ error: 'Sağlayıcı ve anahtar gerekli' });
    if (!cfg.modeller?.chat && !s?.varsayilan.chat) return res.status(400).json({ error: 'Sohbet modelini seçin' });
    beyinKaydet(cfg);
    console.log(`[beyin] ${PROVIDER.ad} · sohbet ${CHAT_MODEL} · görüntü ${VISION_MODEL} · ses tanıma ${STT_MODEL || 'tarayıcı'} · ${API_KEY ? `anahtar ${maskele(API_KEY)}` : 'anahtarsız'}`);
    o.degisti();
    res.json(beyinDurumu());
  });

  r.post('/api/beyin/demo', (req, res) => {
    if (!izin(req, res)) return;
    beyinKaydet(null);
    console.log('[beyin] demo modu seçildi');
    o.degisti();
    res.json(beyinDurumu());
  });

  // Uygulamadaki ayarı siler; .env'deki ayar (varsa) geri gelir
  r.delete('/api/beyin', (req, res) => {
    if (!izin(req, res)) return;
    beyinSifirla();
    console.log(`[beyin] uygulama ayarı silindi · ${MOCK ? 'demo' : `${PROVIDER.ad} (.env)`}`);
    o.degisti();
    res.json(beyinDurumu());
  });

  return r;
}
