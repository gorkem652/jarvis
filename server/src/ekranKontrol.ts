// Jarvis Mark V · Android Ekran Kontrol AI Planlayıcısı (POST /api/asistan/ekran-kontrol)
// Tablet ekranındaki canlı UI öğelerini (paket, butonlar, metin alanları, koordinatlar) alır ve
// kullanıcının görevini tamamlamak için bir sonraki kesin dokunma/yazma/kaydırma/uygulama eylemini döndürür.
import { CHAT_MODEL, MOCK, PROVIDER, routellm, type ChatResponse } from './routellm.js';

export interface EkranKontrolIstek {
  gorev: string;
  paket: string;
  ekranW: number;
  ekranH: number;
  ogeler: unknown[];
  gecmisAdimlar: string[];
  adimNo: number;
}

export interface EkranKontrolYanit {
  durum: 'devam' | 'bitti' | 'onay_gerekli' | 'hata';
  aciklama: string;
  eylem?: {
    tip: 'tap' | 'type' | 'swipe' | 'open_app' | 'back' | 'home' | 'recents' | 'notifications' | 'wait';
    index?: number;
    x?: number;
    y?: number;
    hedef?: string;
    metin?: string;
    enter?: boolean;
    yon?: 'asagi' | 'yukari' | 'sola' | 'saga';
    uygulama?: string;
    ms?: number;
  };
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

/** Tek adımlık çok net komutlarda (0 ms gecikme) LLM beklemeden anında eylem döndür */
function hizliKomutCoz(gorev: string, adimNo: number): EkranKontrolYanit | null {
  if (adimNo > 1) return null;
  const t = gorev.trim().toLocaleLowerCase('tr');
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
  // Sadece tek bir uygulamayı açma ("YouTube'u aç", "Spotify aç", "Ayarları aç")
  const acM = /^([a-zA-Z0-9çğıöşüÇĞİÖŞÜ\s]{2,25}?)(?:'?[ıiuü]?[ny]?[ıiuü])?\s+(?:uygulamas[ıi]n[ıi]\s+)?a[çc]$/i.exec(gorev.trim());
  if (acM && !/(ara|yaz|izle|dinle|gönder|çöz|tıkla|gir|ve\s)/i.test(gorev)) {
    const app = acM[1].trim();
    return { durum: 'bitti', aciklama: `${app} açılıyor efendim.`, eylem: { tip: 'open_app', uygulama: app } };
  }
  return null;
}

export async function ekranEylemiPlanla(istek: EkranKontrolIstek): Promise<EkranKontrolYanit> {
  const hizli = hizliKomutCoz(istek.gorev, istek.adimNo);
  if (hizli) return hizli;
  if (MOCK) {
    return { durum: 'hata', aciklama: 'Ekran kontrolü için yapay zekâ beyni (Gemini) aktif olmalı.' };
  }
  if (istek.adimNo > 6) {
    return { durum: 'bitti', aciklama: 'Maksimum adım sayısına ulaşıldı, ekran kontrolü durduruldu.' };
  }

  const ogelerKisa = JSON.stringify((istek.ogeler || []).slice(0, 60)).slice(0, 5500);
  const gecmis = (istek.gecmisAdimlar || []).slice(-6).join(' → ') || 'yok';

  const model = PROVIDER.id === 'gemini' ? 'gemini-2.5-flash' : CHAT_MODEL;
  const resp = await routellm<ChatResponse>('/chat/completions', {
    model,
    temperature: 0.1,
    max_tokens: 320,
    messages: [
      {
        role: 'system',
        content:
          'Sen Jarvis Mark V Android Ekran Kontrol Ajanısın. Kullanıcının Samsung tabletinde görevi tamamlamak için SADECE TEK bir sonraki adımı JSON olarak döndür (başka metin yazma).\n' +
          'JSON ŞEMASI:\n' +
          '{"durum":"devam"|"bitti"|"onay_gerekli"|"hata", "aciklama":"kısa Türkçe açıklama", "eylem":{"tip":"tap"|"type"|"swipe"|"open_app"|"back"|"home"|"recents"|"notifications"|"wait", "index":sayi, "x":sayi, "y":sayi, "hedef":"metin", "metin":"yazılacak yazı", "enter":true, "yon":"asagi"|"yukari"|"sola"|"saga", "uygulama":"Uygulama Adı", "ms":800}}\n' +
          'KURALLAR:\n' +
          '1. İstenen uygulama açık değilse önce {"tip":"open_app","uygulama":"..."} yap ve durum:"devam" dön (sadece açma istenmişse durum:"bitti").\n' +
          '2. Ekrandaki öğelerde ("ogeler") uygun buton veya arama kutusu varsa onun "i" değerini "index" olarak ver.\n' +
          '3. Yazı yazarken "type" eylemine hedef EditText\'in "index"ini ve "enter":true ekle.\n' +
          '4. Görev ekranda zaten tamamlandıysa eylem vermeden durum:"bitti" dön.\n' +
          '5. GÜVENLİK: Ödeme, satın alma, para gönderme, hesap silme veya başkasına mesajı nihai olarak gönderme aşamasında eylem yapma, durum:"onay_gerekli" dönüp kullanıcıdan onay iste.',
      },
      {
        role: 'user',
        content:
          `Görev: ${istek.gorev}\n` +
          `Adım: ${istek.adimNo}/6 · Önceki adımlar: ${gecmis}\n` +
          `Aktif uygulama paketi: ${istek.paket || 'bilinmiyor'} · Ekran: ${istek.ekranW}x${istek.ekranH}\n` +
          `Ekrandaki öğeler:\n${ogelerKisa}`,
      },
    ],
  });

  const raw = String(resp.choices?.[0]?.message?.content ?? '').trim();
  const parsed = jsonAyikla(raw);
  if (!parsed || !parsed.durum) {
    return { durum: 'hata', aciklama: 'Ekran adımı çözümlenemedi.' };
  }
  return {
    durum: ['devam', 'bitti', 'onay_gerekli', 'hata'].includes(parsed.durum) ? parsed.durum : 'bitti',
    aciklama: String(parsed.aciklama || 'Tamamlandı').slice(0, 180),
    eylem: parsed.eylem && typeof parsed.eylem === 'object' ? parsed.eylem : undefined,
  };
}
