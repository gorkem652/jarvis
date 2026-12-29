// Jarvis Mark VI · Hibrit Ekran & Oyun Ajanı + Jarvis Lens + Canlı Çeviri & Co-Pilot
// - POST /api/asistan/ekran-kontrol: Tam otonom tablet kontrolü + sıra tabanlı oyun oynatma + eFootball AI-Maç döngüsü + Silver Palace menü/dedektif rutini
// - POST /api/asistan/lens: S-Pen "Daire İçine Al" (Tanımla / Çevir / Özetle / S-Pen Çöz)
// - POST /api/asistan/ekran-cevir: Şeffaf canlı çeviri kutuları + video/oyun yorumu + Silver Palace Dedektif & Build Co-Pilot + eFootball Kadro Koçu
import { CHAT_MODEL, MOCK, PHOTO_MODEL, PROVIDER, chatWithFallback, type ChatMessage, type ContentPart } from './routellm.js';
import { tahtaCoz } from './tahtaCoz.js';

export type EkranAjanMod = 'genel' | 'sira_tabanli' | 'efootball_ai' | 'silver_palace_rutin';

export interface EkranKontrolIstek {
  gorev: string;
  mod?: EkranAjanMod;
  paket: string;
  ekranW: number;
  ekranH: number;
  ogeler: unknown[];
  goruntu?: string;
  gecmisAdimlar: string[];
  adimNo: number;
}

export interface EkranKontrolEylem {
  tip:
    | 'tap'
    | 'double_tap'
    | 'long_press'
    | 'drag'
    | 'draw_circle'
    | 'draw_text'
    | 'type'
    | 'swipe'
    | 'open_app'
    | 'open_settings'
    | 'back'
    | 'home'
    | 'recents'
    | 'notifications'
    | 'wait';
  index?: number;
  x?: number;
  y?: number;
  r?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  hedef?: string;
  metin?: string;
  enter?: boolean;
  yon?: 'asagi' | 'yukari' | 'sola' | 'saga';
  uygulama?: string;
  ayar?: string;
  ms?: number;
}

export interface EkranKontrolYanit {
  durum: 'devam' | 'bitti' | 'onay_gerekli' | 'hata';
  aciklama: string;
  eylem?: EkranKontrolEylem;
  onerilenBeklemeMs?: number;
}

export interface LensIstek {
  goruntu: string;
  mod: 'tanimla' | 'cevir' | 'ozetle' | 'coz';
  soru?: string;
}

export interface LensYanit {
  ok: boolean;
  mod: string;
  baslik: string;
  ozet: string;
  cevirme?: string;
  detay: string;
  etiketler: string[];
  sesMetni: string;
  tahta?: unknown;
}

export interface CeviriKutu {
  x: number;
  y: number;
  w: number;
  h: number;
  orijinal: string;
  turkce: string;
}

export interface EkranCevirIstek {
  goruntu: string;
  mod: 'cevir' | 'yorumla' | 'silver_palace' | 'efootball';
  soru?: string;
}

export interface EkranCevirYanit {
  ok: boolean;
  mod: string;
  baslik: string;
  ozet: string;
  kutular: CeviriKutu[];
  oneriler: string[];
  ipuclari: string[];
  sesMetni: string;
}

function jsonAyikla(text: string): any | null {
  if (!text) return null;
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const a = cleaned.indexOf('{');
  const b = cleaned.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(cleaned.slice(a, b + 1));
  } catch {
    return null;
  }
}

function clamp01(v: unknown, def = 0.5): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(0.01, Math.min(0.99, n));
}

/** 0..1 veya 0..1000 normalize koordinat gelirse gerçek ekran pikseline çevirir. */
function koordinePiksel(v: unknown, boyut: number): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return undefined;
  if (n > 0 && n <= 1.0) return Math.round(n * boyut);
  return Math.round(Math.min(boyut - 2, n));
}

function eylemNormalize(raw: any, ekranW: number, ekranH: number): EkranKontrolEylem | undefined {
  if (!raw || typeof raw !== 'object' || typeof raw.tip !== 'string') return undefined;
  const e: EkranKontrolEylem = { ...raw };
  if (Array.isArray(raw.box_2d) && raw.box_2d.length === 4) {
    const b = raw.box_2d.map(Number);
    if (b.every(Number.isFinite)) {
      const olcek = b.some((n: number) => n > 1.0) ? 1000 : 1;
      const ymin = Math.min(b[0], b[2]) / olcek;
      const ymax = Math.max(b[0], b[2]) / olcek;
      const xmin = Math.min(b[1], b[3]) / olcek;
      const xmax = Math.max(b[1], b[3]) / olcek;
      e.x = Math.round(((xmin + xmax) / 2) * ekranW);
      e.y = Math.round(((ymin + ymax) / 2) * ekranH);
      if (raw.tip === 'draw_circle' && e.r == null) {
        e.r = Math.max(24, Math.round((Math.max(xmax - xmin, ymax - ymin) / 2) * Math.min(ekranW, ekranH)));
      }
    }
  }
  if (raw.x != null && e.x == null) e.x = koordinePiksel(raw.x, ekranW);
  else if (raw.x != null && !Array.isArray(raw.box_2d)) e.x = koordinePiksel(raw.x, ekranW);
  if (raw.y != null && e.y == null) e.y = koordinePiksel(raw.y, ekranH);
  else if (raw.y != null && !Array.isArray(raw.box_2d)) e.y = koordinePiksel(raw.y, ekranH);
  if (raw.x1 != null) e.x1 = koordinePiksel(raw.x1, ekranW);
  if (raw.y1 != null) e.y1 = koordinePiksel(raw.y1, ekranH);
  if (raw.x2 != null) e.x2 = koordinePiksel(raw.x2, ekranW);
  if (raw.y2 != null) e.y2 = koordinePiksel(raw.y2, ekranH);
  return e;
}

const MOD_MAX_ADIM: Record<EkranAjanMod, number> = {
  genel: 20,
  sira_tabanli: 25,
  efootball_ai: 30,
  silver_palace_rutin: 12,
};

export interface EkranAjanKayit {
  zaman: string;
  gorev: string;
  adimNo: number;
  paket: string;
  durum: EkranKontrolYanit['durum'];
  aciklama: string;
  eylemTip?: string;
}
const sonAjanKayitlari: EkranAjanKayit[] = [];
export function ekranAjanLogAl(): EkranAjanKayit[] {
  return [...sonAjanKayitlari];
}
function ajanKaydet(istek: EkranKontrolIstek, yanit: EkranKontrolYanit) {
  sonAjanKayitlari.unshift({
    zaman: new Date().toISOString(),
    gorev: istek.gorev.slice(0, 120),
    adimNo: istek.adimNo,
    paket: istek.paket || '',
    durum: yanit.durum,
    aciklama: yanit.aciklama.slice(0, 180),
    eylemTip: yanit.eylem?.tip,
  });
  if (sonAjanKayitlari.length > 40) sonAjanKayitlari.length = 40;
}

/** Tek adımlık çok net komutlarda (0 ms gecikme) LLM beklemeden anında eylem döndür */
function hizliKomutCoz(gorev: string, adimNo: number, mod: EkranAjanMod): EkranKontrolYanit | null {
  if (adimNo > 1 || mod !== 'genel') return null;
  const t = gorev.trim().toLocaleLowerCase('tr');
  if (/(wi-?fi|kablosuz|internet)\s*(ayar|men[üu]|a[çc])/.test(t) || /^(wi-?fi)\s*a[çc]$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Wi-Fi ayarlarını açıyorum efendim.', eylem: { tip: 'open_settings', ayar: 'wifi' } };
  }
  if (/bluetooth/.test(t) && /(ayar|a[çc]|gir|g[öo]ster)/.test(t)) {
    return { durum: 'bitti', aciklama: 'Bluetooth ayarlarını açıyorum efendim.', eylem: { tip: 'open_settings', ayar: 'bluetooth' } };
  }
  if (/(ekran|parlakl[ıi]k|gezinme)\s*(ayar|men[üu])/.test(t)) {
    return { durum: 'bitti', aciklama: 'Ekran ayarlarını açıyorum efendim.', eylem: { tip: 'open_settings', ayar: 'ekran' } };
  }
  if (/(ses|bildirim\s*ses)\s*ayar/.test(t)) {
    return { durum: 'bitti', aciklama: 'Ses ayarlarını açıyorum efendim.', eylem: { tip: 'open_settings', ayar: 'ses' } };
  }
  if (/(pil|batarya)\s*ayar/.test(t)) {
    return { durum: 'bitti', aciklama: 'Pil ayarlarını açıyorum efendim.', eylem: { tip: 'open_settings', ayar: 'pil' } };
  }
  if (/(konum|gps)\s*ayar/.test(t)) {
    return { durum: 'bitti', aciklama: 'Konum ayarlarını açıyorum efendim.', eylem: { tip: 'open_settings', ayar: 'konum' } };
  }
  if (/^(geri\s*git|bir\s*geri|geri\s*d[öo]n)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Geri gidiyorum efendim.', eylem: { tip: 'back' } };
  }
  if (/^(ana\s*ekran[ae]?\s*(d[öo]n|git)|home)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Ana ekrana dönüyorum efendim.', eylem: { tip: 'home' } };
  }
  if (/^(son\s*uygulamalar[ıi]?\s*a[çc]|uygulama\s*ge[çc]i[şs])$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Son uygulamaları açıyorum.', eylem: { tip: 'recents' } };
  }
  if (/^(bildirimleri?\s*a[çc]|bildirim\s*paneli)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Bildirim panelini açıyorum.', eylem: { tip: 'notifications' } };
  }
  if (/^(a[şs]a[ğg][ıi]\s*kayd[ıi]r|kayd[ıi]r)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Aşağı kaydırıyorum.', eylem: { tip: 'swipe', yon: 'asagi' } };
  }
  if (/^(yukar[ıi]\s*kayd[ıi]r)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Yukarı kaydırıyorum.', eylem: { tip: 'swipe', yon: 'yukari' } };
  }
  if (/^(sola\s*kayd[ıi]r)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Sola kaydırıyorum.', eylem: { tip: 'swipe', yon: 'sola' } };
  }
  if (/^(sa[ğg]a\s*kayd[ıi]r)$/.test(t)) {
    return { durum: 'bitti', aciklama: 'Sağa kaydırıyorum.', eylem: { tip: 'swipe', yon: 'saga' } };
  }
  const acM = /^([a-zA-Z0-9çğıöşüÇĞİÖŞÜ\s]{2,28}?)(?:'?[ıiuü]?[ny]?[ıiuü])?\s+(?:uygulamas[ıi]n[ıi]\s+)?a[çc]$/i.exec(gorev.trim());
  if (acM && !/(ara|yaz|izle|dinle|gönder|çöz|tıkla|gir|oyna|ve\s)/i.test(gorev)) {
    const app = acM[1].trim();
    return { durum: 'bitti', aciklama: `${app} açılıyor efendim.`, eylem: { tip: 'open_app', uygulama: app } };
  }
  return null;
}

function modTalimati(mod: EkranAjanMod): string {
  if (mod === 'sira_tabanli') {
    return (
      'MOD: OTONOM SIRA TABANLI OYUN OYNATICI (Satranç, Kart, Bulmaca, Kelime, Strateji, 2048, Sudoku vb.).\n' +
      '- Ekran görüntüsünü (varsa) dikkatle analiz edip EN İYİ hamleyi hesapla.\n' +
      '- Satrançta veya kart sürüklemede "drag" (x1,y1 → x2,y2, 0.0–1.0 arası normalize koordinat) ya da kaynak+hedef "tap" kullan.\n' +
      '- Hamle sırası rakipteyse veya animasyon sürüyorsa {"tip":"wait","ms":1800} verip durum:"devam" dön.\n' +
      '- Oyun bitti (Kazandın / Kaybettin / Mat) ekranı gelince durum:"bitti" dön ve sonucu Türkçe söyle.'
    );
  }
  if (mod === 'efootball_ai') {
    return (
      'MOD: eFootball AI-MAÇ & ÖDÜL YARDIMCISI (SADECE Yapay Zekâ Kontrollü Maç ve Menü Otomasyonu).\n' +
      '- KESİN KURAL: Canlı PvP maç içi sanal joystick/pas/şut enjeksiyonu ASLA yapma! Online PvP maçı görürsen durum:"onay_gerekli" dön.\n' +
      '- Görevin: Etkinlik/Tur ekranlarında "Yapay Zekâ Kontrollü / AI-Controlled" maçını başlatmak, maç oynanırken {"tip":"wait","ms":6500} ile beklemek, maç bitince "İleri / Devam / Ödülü Al / Sonraki Maç" butonlarına tıklamak (0.0–1.0 normalize koordinat kullan).\n' +
      '- Gelen kutusu / günlük giriş ödülü varsa topla. Tüm ödüller veya hedef maç tamamlanınca durum:"bitti" dön.'
    );
  }
  if (mod === 'silver_palace_rutin') {
    return (
      'MOD: Silver Palace MENÜ & ŞEHİR MÜLKÜ YARDIMCISI (Güvenli Rutin — Dövüş Makrosu YOK!).\n' +
      '- KESİN KURAL: Aktif aksiyon dövüşü / parry / dodge ekranı görürsen dokunma yapma, durum:"onay_gerekli" dönüp oyuncuyu uyar.\n' +
      '- Şehir Mülkü (City Property) pasif gelir toplama, günlük ödül/posta alma veya Kanıt Tahtası (Evidence Board) / dedektiflik menülerinde güvenli tıklamalar yap (0.0–1.0 normalize koordinat kullan).\n' +
      '- Gerçek para / gacha harcaması (Pull / Satın Al) görürsen KESİNLİKLE durum:"onay_gerekli" dön.'
    );
  }
  return (
    'MOD: TAM OTONOM TABLET EKRAN AJANI (GÖR → KARAR VER → UYGULA → DOĞRULA).\n' +
    '- Kullanıcının tablette istediği çok adımlı gerçek görevi (WhatsApp mesaj hazırlama, YouTube/Spotify arama ve oynatma, Trendyol/Hepsiburada ürün karşılaştırma, Chrome araştırma, ayar değiştirme, harita rota açma vb.) adım adım tamamla.\n' +
    '- Hedef uygulama henüz açık değilse ilk adımda {"tip":"open_app","uygulama":"..."} ile doğrudan o uygulamayı aç (WhatsApp, YouTube, Spotify, Trendyol, Chrome, Haritalar, Saat, Notlar).\n' +
    '- Ekrandaki öğelerde ("ogeler") uygun öğe varsa "index" ver; görsel hedef varsa ekran görüntüsünden 0–1000 arası box_2d veya 0.0–1.0 arası x,y ver.\n' +
    '- Her adımda önceki adımların etkisini yeni ekrandan DOĞRULA; aynı başarısız tıklamayı tekrarlama, gerekirse alternatif öğe veya "swipe"/"back" dene.\n' +
    '- SAMSUNG NOTES KESİN KURALI: Aktif paket "com.samsung.android.app.notes" ise kullanıcı açıkça "kaydır" demedikçe ASLA "swipe" veya "drag" kullanma! İşaretleme/yuvarlak içine alma için {"tip":"draw_circle","x":...,"y":...}, yazı/çözüm yazmak için {"tip":"draw_text","x":...,"y":...,"metin":"..."} kullan.\n' +
    '- KRİTİK GÜVENLİK KAPISI: WhatsApp/SMS/e-posta "Gönder" butonuna basmadan, "Satın Al / Öde / Onayla / Siparişi Tamamla / Sil / Para Gönder" işlemi yapmadan HEMEN ÖNCE dur, metni veya sepeti hazırla ve durum:"onay_gerekli" dönerek kullanıcıdan onay iste!'
  );
}

export async function ekranEylemiPlanla(istek: EkranKontrolIstek): Promise<EkranKontrolYanit> {
  const mod: EkranAjanMod = ['genel', 'sira_tabanli', 'efootball_ai', 'silver_palace_rutin'].includes(istek.mod as any)
    ? (istek.mod as EkranAjanMod)
    : 'genel';
  const hizli = hizliKomutCoz(istek.gorev, istek.adimNo, mod);
  if (hizli) { ajanKaydet(istek, hizli); return hizli; }
  if (MOCK) {
    const r: EkranKontrolYanit = { durum: 'hata', aciklama: 'Ekran kontrolü için yapay zekâ beyni (Gemini) aktif olmalı.' };
    ajanKaydet(istek, r);
    return r;
  }
  const maxAdim = MOD_MAX_ADIM[mod];
  if (istek.adimNo > maxAdim) {
    const r: EkranKontrolYanit = { durum: 'bitti', aciklama: `Maksimum adım sayısına (${maxAdim}) ulaşıldı, ekran ajanı durduruldu.` };
    ajanKaydet(istek, r);
    return r;
  }

  const ekranW = Math.max(200, Number(istek.ekranW || 1200));
  const ekranH = Math.max(200, Number(istek.ekranH || 1920));
  const ogelerKisa = JSON.stringify((istek.ogeler || []).slice(0, 60)).slice(0, 5000);
  const gecmis = (istek.gecmisAdimlar || []).slice(-8).join(' → ') || 'yok';
  const gorselVar = typeof istek.goruntu === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(istek.goruntu);

  const model = gorselVar ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const userText =
    `Görev: ${istek.gorev}\n` +
    `Adım: ${istek.adimNo}/${maxAdim} · Önceki adımlar: ${gecmis}\n` +
    `Aktif uygulama paketi: ${istek.paket || 'bilinmiyor'} · Ekran: ${ekranW}x${ekranH}\n` +
    `Ekrandaki erişilebilirlik öğeleri:\n${ogelerKisa}`;

  const userContent: string | ContentPart[] = gorselVar
    ? [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: istek.goruntu! } },
      ]
    : userText;

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'Sen Jarvis Mark VI Android Hibrit Ekran & Oyun Ajanısın. Samsung Galaxy Tab S12 Ultra tablette görevi tamamlamak için SADECE TEK bir sonraki adımı geçerli JSON olarak döndür (kod bloğu veya başka yazı yazma).\n' +
        modTalimati(mod) +
        '\nJSON ŞEMASI:\n' +
        '{"durum":"devam"|"bitti"|"onay_gerekli"|"hata", "aciklama":"kısa Türkçe açıklama", "onerilenBeklemeMs":1200, "eylem":{"tip":"tap"|"double_tap"|"long_press"|"drag"|"draw_circle"|"draw_text"|"type"|"swipe"|"open_app"|"open_settings"|"back"|"home"|"recents"|"notifications"|"wait", "index":sayi, "box_2d":[ymin,xmin,ymax,xmax], "x":0.5, "y":0.5, "x1":0.3, "y1":0.7, "x2":0.6, "y2":0.4, "hedef":"buton yazısı", "metin":"yazılacak yazı", "enter":true, "yon":"asagi"|"yukari"|"sola"|"saga", "uygulama":"Uygulama Adı", "ayar":"wifi", "ms":1500}}\n' +
        'KOORDİNAT KURALI: Görsel hedefler için tercihen 0–1000 arası box_2d:[ymin,xmin,ymax,xmax] ver (veya 0.00–1.00 arası x,y; sol boşluklar dahil tüm ekran genişliğine göre!).',
    },
    { role: 'user', content: userContent },
  ];

  const resp = await chatWithFallback({
    model,
    temperature: 0.12,
    max_tokens: 380,
    messages,
  });

  const raw = String(resp.choices?.[0]?.message?.content ?? '').trim();
  const parsed = jsonAyikla(raw);
  if (!parsed || !parsed.durum) {
    const r: EkranKontrolYanit = { durum: 'hata', aciklama: 'Ekran adımı çözümlenemedi.' };
    ajanKaydet(istek, r);
    return r;
  }
  const eylem = eylemNormalize(parsed.eylem, ekranW, ekranH);
  const bekle = Number(parsed.onerilenBeklemeMs);
  const yanit: EkranKontrolYanit = {
    durum: ['devam', 'bitti', 'onay_gerekli', 'hata'].includes(parsed.durum) ? parsed.durum : 'bitti',
    aciklama: String(parsed.aciklama || 'Tamamlandı').slice(0, 200),
    eylem,
    onerilenBeklemeMs: Number.isFinite(bekle) ? Math.max(600, Math.min(10_000, bekle)) : undefined,
  };
  ajanKaydet(istek, yanit);
  return yanit;
}

/** 1. ÖZELLİK: Jarvis Lens — S-Pen / Parmak ile "Daire İçine Al" analizi */
export async function lensAnaliz(istek: LensIstek): Promise<LensYanit> {
  if (MOCK) {
    return {
      ok: false,
      mod: istek.mod,
      baslik: 'Beyin Bağlı Değil',
      ozet: 'Jarvis Lens için Gemini beyninin aktif olması gerekiyor.',
      detay: '',
      etiketler: [],
      sesMetni: 'Jarvis Lens için yapay zekâ beynini bağlamalısınız efendim.',
    };
  }
  if (istek.mod === 'coz') {
    const tahta = await tahtaCoz({
      image: istek.goruntu,
      soru: istek.soru || 'Daire içine alınan bu soruyu adım adım çöz',
    });
    return {
      ok: true,
      mod: 'coz',
      baslik: tahta.baslik,
      ozet: tahta.sonuc,
      detay: tahta.soruOzeti,
      etiketler: ['S-Pen Çözüm', tahta.sonuc],
      sesMetni: tahta.konusma,
      tahta,
    };
  }

  const modPrompt: Record<string, string> = {
    tanimla:
      'Kullanıcı tablet ekranında bir nesneyi, metni, grafiği, ürünü veya kavramı daire içine aldı. Ne olduğunu kesin olarak tanımla, ne işe yaradığını / önemli bilgilerini Türkçe anlat.',
    cevir:
      'Kullanıcı ekranın bir bölgesini daire içine alıp Türkçeye çevirmeni istedi. Bölgedeki TÜM yabancı metni eksiksiz ve doğal Türkçeye çevir; gerekiyorsa deyim veya teknik terimi kısaca açıkla.',
    ozetle:
      'Kullanıcı bir paragrafı, grafiği veya ders notunu daire içine aldı. En kritik noktaları 3-4 kısa maddede Türkçe özetle.',
  };

  const resp = await chatWithFallback({
    model: PHOTO_MODEL || CHAT_MODEL,
    temperature: 0.2,
    max_tokens: 700,
    messages: [
      {
        role: 'system',
        content:
          'Sen Jarvis Mark VI Lens (Daire İçine Al) görsel zekâsısın. ' +
          (modPrompt[istek.mod] || modPrompt.tanimla) +
          '\nSADECE geçerli JSON döndür:\n' +
          '{"baslik":"Kısa başlık","ozet":"1-2 cümlelik net ana cevap","cevirme":"çeviri metni (çevir modundaysa)","detay":"Madde madde detaylı Türkçe açıklama (max 500 karakter)","etiketler":["etiket1","etiket2"],"sesMetni":"Jarvis erkek sesiyle okunacak 1-2 akıcı Türkçe cümle"}',
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: istek.soru?.trim() || `Mod: ${istek.mod}. Daire içine alınan bu bölgeyi analiz et.` },
          { type: 'image_url', image_url: { url: istek.goruntu } },
        ],
      },
    ],
  });

  const parsed = jsonAyikla(String(resp.choices?.[0]?.message?.content ?? '')) || {};
  return {
    ok: true,
    mod: istek.mod,
    baslik: String(parsed.baslik || 'Jarvis Lens Analizi').slice(0, 80),
    ozet: String(parsed.ozet || 'Bölge analiz edildi.').slice(0, 320),
    cevirme: parsed.cevirme ? String(parsed.cevirme).slice(0, 900) : undefined,
    detay: String(parsed.detay || parsed.cevirme || parsed.ozet || '').slice(0, 900),
    etiketler: Array.isArray(parsed.etiketler) ? parsed.etiketler.map(String).slice(0, 5) : [],
    sesMetni: String(parsed.sesMetni || parsed.ozet || 'Analiz tamamlandı efendim.').slice(0, 320),
  };
}

/** 6. ÖZELLİK: Canlı Ekran Çevirisi (şeffaf HUD kutuları) + Video/Oyun Yorumu + Silver Palace & eFootball Co-Pilot */
export async function ekranCanliCevirVeYorumla(istek: EkranCevirIstek): Promise<EkranCevirYanit> {
  if (MOCK) {
    return {
      ok: false,
      mod: istek.mod,
      baslik: 'Beyin Kapalı',
      ozet: 'Canlı ekran çevirisi ve oyun yardımcısı için Gemini beynini bağlayın.',
      kutular: [],
      oneriler: [],
      ipuclari: [],
      sesMetni: 'Canlı ekran yardımcısı için yapay zekâ beynini aktif etmelisiniz efendim.',
    };
  }

  let sistem = '';
  if (istek.mod === 'cevir') {
    sistem =
      'Sen Jarvis Mark VI Canlı Ekran Çevirmenisin. Ekrandaki yabancı dildeki (İngilizce, Japonca vb.) TÜM önemli metin bloklarını, diyalogları, altyazıları veya menü başlıklarını bul, Türkçeye çevir ve ekrandaki normalize (0.00–1.00) konumlarını döndür.\n' +
      'SADECE geçerli JSON döndür:\n' +
      '{"baslik":"Canlı Ekran Çevirisi","ozet":"Ekrandaki ana içeriğin 1 cümlelik Türkçe özeti","kutular":[{"x":0.10,"y":0.72,"w":0.80,"h":0.14,"orijinal":"...","turkce":"..."}],"oneriler":[],"ipuclari":[],"sesMetni":"En önemli diyalog veya altyazının kısa Türkçe okunuşu"}\n' +
      'En fazla 10 kutu ver; x,y sol-üst köşe, w,h genişlik/yükseklik (0.0–1.0 arası). Çok küçük dekoratif ikonları atla, okunabilir metinleri eksiksiz çevir.';
  } else if (istek.mod === 'silver_palace') {
    sistem =
      'Sen Jarvis Mark VI · Silver Palace Dedektif & Taktik Co-Pilotusun (Viktorya dönemi açık dünya dedektif aksiyon RPG\'si — sıfır ban riskli salt-okunur ekran danışmanı).\n' +
      'Ekrana bakıp ne olduğunu anla:\n' +
      '- Suç mahalli / Kanıt Tahtası (Evidence Board) / Tanık Sorgusu / Dallanan Diyalog ise: İngilizce metinleri Türkçeye çevir, çelişkileri yakala ve hangi çıkarımı / şıkkı seçmesi gerektiğini net söyle.\n' +
      '- Karakter / Build / Reactor Attribute (Ignis, Glacies, Fulmen, Gravitas, Radiatio, Alba, Ferrugo) / Takım ekranıysa: en iyi 4\'lü sinerjiyi, ekipman önceliğini ve Stun → Execution rotasyonunu öner.\n' +
      '- Şehir Mülkü (City Property) / Vitality / Günlük görev ekranıysa: öncelikli yapılacakları listele.\n' +
      'SADECE geçerli JSON döndür:\n' +
      '{"baslik":"Silver Palace · Co-Pilot","ozet":"2 cümlelik net Türkçe teşhis ve karar önerisi","kutular":[{"x":0.1,"y":0.75,"w":0.8,"h":0.12,"orijinal":"varsa kritik diyalog","turkce":"Türkçe çeviri"}],"oneriler":["Somut öneri 1","Somut öneri 2","Somut öneri 3"],"ipuclari":["Kritik ipucu / çelişki 1","İpucu 2"],"sesMetni":"Oyuncuya kulaklıktan söylenecek 2 kısa net Türkçe cümle"}';
  } else if (istek.mod === 'efootball') {
    sistem =
      'Sen Jarvis Mark VI · eFootball Taktik & Kadro Başantrenörüsün.\n' +
      'Ekrandaki eFootball kadrosuna, dizilişine, teknik direktör oyun tarzına, etkinlik/AI maç ekranına veya oyuncu kartına bak:\n' +
      '- Kadro ekranıysa zayıf mevkileri, en iyi dizilişi (4-2-1-3, 4-1-2-3 vb.), oyuncu tarzı uyumunu ve antrenman/progression önerisini ver.\n' +
      '- Etkinlik ekranıysa AI Kontrollü Maç ile hangi ödülleri kasmanın en kârlı olduğunu söyle.\n' +
      'SADECE geçerli JSON döndür:\n' +
      '{"baslik":"eFootball · Taktik Koçu","ozet":"2 cümlelik net Türkçe değerlendirme","kutular":[],"oneriler":["Taktik önerisi 1","Kadro/diziliş önerisi 2","Ödül/antrenman önerisi 3"],"ipuclari":["Güçlü yön veya kritik uyarı"],"sesMetni":"2 kısa net Türkçe antrenör tavsiyesi"}';
  } else {
    sistem =
      'Sen Jarvis Mark VI Canlı Video & Oyun Yorumcususun. Kullanıcının tablet ekranında açık olan oyunu, videoyu, grafiği veya belgeyi anında Türkçe yorumla; varsa ekrandaki yabancı yazıyı çevir ve en iyi sonraki adımı söyle.\n' +
      'SADECE geçerli JSON döndür:\n' +
      '{"baslik":"Canlı Ekran Yorumu","ozet":"2-3 cümlelik akıcı Türkçe yorum","kutular":[],"oneriler":["Öneri 1","Öneri 2"],"ipuclari":["Dikkat çeken detay"],"sesMetni":"Jarvis erkek sesiyle okunacak 2 kısa Türkçe cümle"}';
  }

  const resp = await chatWithFallback({
    model: PHOTO_MODEL || CHAT_MODEL,
    temperature: 0.2,
    max_tokens: 950,
    messages: [
      { role: 'system', content: sistem },
      {
        role: 'user',
        content: [
          { type: 'text', text: istek.soru?.trim() || `Mod: ${istek.mod}. Bu ekranı incele.` },
          { type: 'image_url', image_url: { url: istek.goruntu } },
        ],
      },
    ],
  });

  const parsed = jsonAyikla(String(resp.choices?.[0]?.message?.content ?? '')) || {};
  const kutular: CeviriKutu[] = Array.isArray(parsed.kutular)
    ? parsed.kutular
        .filter((k: any) => k && typeof k.turkce === 'string' && k.turkce.trim())
        .slice(0, 12)
        .map((k: any) => ({
          x: clamp01(k.x, 0.08),
          y: clamp01(k.y, 0.7),
          w: Math.max(0.12, Math.min(0.95, Number(k.w) || 0.78)),
          h: Math.max(0.04, Math.min(0.45, Number(k.h) || 0.1)),
          orijinal: String(k.orijinal || '').slice(0, 180),
          turkce: String(k.turkce || '').slice(0, 220),
        }))
    : [];

  return {
    ok: true,
    mod: istek.mod,
    baslik: String(parsed.baslik || 'Jarvis Canlı Analiz').slice(0, 80),
    ozet: String(parsed.ozet || 'Ekran incelendi efendim.').slice(0, 420),
    kutular,
    oneriler: Array.isArray(parsed.oneriler) ? parsed.oneriler.map(String).slice(0, 5) : [],
    ipuclari: Array.isArray(parsed.ipuclari) ? parsed.ipuclari.map(String).slice(0, 5) : [],
    sesMetni: String(parsed.sesMetni || parsed.ozet || 'Analiz hazır efendim.').slice(0, 360),
  };
}
