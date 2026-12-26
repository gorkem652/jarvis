// Jarvis Mark VI · Hermes Motoru:
// 1) Kendi Kendini Geliştiren Beceri Sistemi (Self-Improving Skills) & Kapalı Öğrenme Döngüsü
// 2) Çapraz Oturum Hafıza & Geçmiş Araması (Semantic/Keyword Recall)
// 3) Paralel Çoklu Alt Ajanlar (Araştırmacı + Analist + Stratejist → Sentez)
// 4) Doğal Dille Zamanlanmış Otomasyonlar & 7/24 Takip Modu (Cron & Monitor)
// 5) 7/24 Telegram Köprüsü (Cloud Run Webhook + Sahip Güvenlik Kilidi + Prompt-Injection Filtresi)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, type Request, type Response } from 'express';
import { CHAT_MODEL, MOCK, PROVIDER, routellm, type ChatMessage, type ChatResponse } from './routellm.js';
import { addMemory, getMemory, getProfile, memoryForPrompt } from './profile.js';
import { getNews } from './news.js';
import { getMarkets, getWeatherForCity } from './dashboard.js';
import { wikiLookup } from './wiki.js';
import { canliFinansGetir } from './ekstralar.js';
import { bulutHemenKaydet, bulutSahipYukle } from './bulut.js';
import { kumHavuzuCalistir, type SandboxDil } from './sandbox.js';
import { guvenliGenelUrl, mcpAracCalistir, mcpAraclariKesfet, webAra, webSayfaOku, type McpSunucu } from './mcp.js';
import type { StoredMessage } from './types.js';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const HERMES_DOSYA = path.join(VERI_DIZIN, 'hermes.json');
const KAMU_ADRES = (process.env.JARVIS_PUBLIC_URL || 'https://jarvis-gorkem.cloud.run').replace(/\/+$/, '');

export interface HermesBeceri {
  id: string;
  ad: string;
  aciklama: string;
  tetikleyiciler: string[];
  talimat: string;
  kullanim: number;
  kaynak: 'oto' | 'kullanici' | 'hazir';
  aktif: boolean;
  guncellendi: string;
}

export interface HermesProfil {
  id: string;
  ad: string;
  ikon: string;
  aciklama: string;
  talimat: string;
  notlar: string[];
  olusturuldu: string;
}

export interface HermesOtomasyon {
  id: string;
  ad: string;
  komut: string;
  tur: 'gunluk' | 'saatlik' | 'takip';
  /** HH:MM (Europe/Istanbul) */
  saat?: string;
  /** Saatlik / takip aralığı (dakika) */
  aralikDk?: number;
  /** İsteğe bağlı: değişiklik izlenecek web sitesi URL'si */
  takipUrl?: string;
  sonHash?: string | null;
  aktif: boolean;
  telegramGonder: boolean;
  sonCalisma: string | null;
  sonGun?: string | null;
  sonCikti: string | null;
  calismaSayisi: number;
  olusturuldu: string;
}

export interface AltAjanAdim {
  ajan: 'arastirmaci' | 'analist' | 'stratejist' | 'sentez';
  baslik: string;
  durum: 'bekliyor' | 'calisiyor' | 'tamam' | 'hata';
  ozet: string;
  ms: number;
}

export interface AltAjanKayit {
  id: string;
  gorev: string;
  rapor: string;
  kisaOzet: string;
  adimlar: AltAjanAdim[];
  sureMs: number;
  tarih: string;
}

export interface TelegramAyar {
  token: string;
  botAdi: string;
  gizli: string;
  izinliChatId: string;
  aktif: boolean;
  sonMesajAt: string | null;
}

export interface KanallarAyar {
  discordWebhook: string;
  slackWebhook: string;
  genelWebhook: string;
  whatsapp: {
    phoneNumberId: string;
    accessToken: string;
    hedefNumara: string;
    verifyToken: string;
    gizli: string;
    aktif: boolean;
  };
  homeAssistant: {
    url: string;
    token: string;
    aktif: boolean;
  };
}

export interface HermesGuvenlik {
  otoOgrenme: boolean;
  injectionKoruma: boolean;
  telegramKilidi: boolean;
  sandboxAcik: boolean;
  mcpAcik: boolean;
}

export interface HermesVeri {
  aktifProfilId: string;
  profiller: HermesProfil[];
  beceriler: HermesBeceri[];
  otomasyonlar: HermesOtomasyon[];
  altAjanGecmisi: AltAjanKayit[];
  mcpSunucular: McpSunucu[];
  telegram: TelegramAyar;
  kanallar: KanallarAyar;
  guvenlik: HermesGuvenlik;
  istatistik: {
    ogrenilenBeceri: number;
    ogrenilenHafiza: number;
    calisanOtomasyon: number;
    altAjanGorevi: number;
    telegramMesaji: number;
    sandboxCalisma: number;
    mcpCagrisi: number;
  };
}

const VARSAYILAN_PROFILLER: HermesProfil[] = [
  {
    id: 'genel',
    ad: 'Genel · Kişisel',
    ikon: '⚡',
    aciklama: 'Günlük kişisel asistan, gündem, piyasa ve genel sohbet.',
    talimat: 'Dengeli, hızlı ve samimi kişisel asistan tonunda yanıt ver.',
    notlar: [],
    olusturuldu: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'ders',
    ad: 'YKS / Ders Modu',
    ikon: '📚',
    aciklama: 'Matematik, fizik, kimya ve sınav hazırlığı için odaklanmış öğretmen profili.',
    talimat: 'Ders ve sınav sorularında önce temel kavram/formülü ver, adım adım net çöz, yapılan yaygın hatalara dikkat çek ve kısa tekrar sorusu öner.',
    notlar: [],
    olusturuldu: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'proje',
    ad: 'Yazılım & Proje',
    ikon: '💻',
    aciklama: 'Kodlama, sistem mimarisi, otomasyon ve teknik araştırma profili.',
    talimat: 'Teknik konularda doğrudan mimari, temiz kod, performans ve güvenlik odaklı net yanıtlar ver; sayısal hesaplarda kod kum havuzunu kullan.',
    notlar: [],
    olusturuldu: '2026-12-26T00:00:00.000Z',
  },
];

const VARSAYILAN_BECERILER: HermesBeceri[] = [
  {
    id: 'hazir-ayt',
    ad: 'AYT/YKS Adım Adım Çözüm',
    aciklama: 'Matematik, fizik ve kimya sorularını önce formül, sonra kısa adım, en son kontrol edilmiş kesin sonuçla anlatır.',
    tetikleyiciler: ['soru', 'çöz', 'matematik', 'integral', 'türev', 'limit', 'ayt', 'tyt', 'fizik', 'denklem'],
    talimat: 'Sorularda önce kullanılacak formülü tek cümlede belirt, ara işlemleri temiz adımlarla göster, sonucu mutlaka sağlamasını yaparak kesinleştir.',
    kullanim: 0,
    kaynak: 'hazir',
    aktif: true,
    guncellendi: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'hazir-ozet3',
    ad: '3 Maddelik Net Özet',
    aciklama: 'Uzun konuları veya haberleri gereksiz dolgu olmadan 3 keskin maddede özetler.',
    tetikleyiciler: ['özetle', 'kısaca', 'özet', 'maddeler', 'ne oldu', 'gündem'],
    talimat: 'Özet istendiğinde uzatmadan en kritik 3 noktayı net, somut ve rakamsal bilgilerle sun.',
    kullanim: 0,
    kaynak: 'hazir',
    aktif: true,
    guncellendi: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'hazir-kiyas',
    ad: 'Artı / Eksi Karar Analizi',
    aciklama: 'Seçenek karşılaştırmalarında artıları, eksileri ve net tavsiyeyi sunar.',
    tetikleyiciler: ['karşılaştır', 'hangisi', 'artı', 'eksi', 'mantıklı mı', 'farkı ne'],
    talimat: 'Karşılaştırmalarda her seçeneğin güçlü ve zayıf yönlerini dengeli ver, sonunda kullanıcı için tek cümlelik net bir öneri yap.',
    kullanim: 0,
    kaynak: 'hazir',
    aktif: true,
    guncellendi: '2026-12-26T00:00:00.000Z',
  },
];

function varsayilanVeri(): HermesVeri {
  return {
    aktifProfilId: 'genel',
    profiller: VARSAYILAN_PROFILLER.map(p => ({ ...p, notlar: [] })),
    beceriler: VARSAYILAN_BECERILER.map(b => ({ ...b })),
    otomasyonlar: [],
    altAjanGecmisi: [],
    mcpSunucular: [],
    telegram: { token: '', botAdi: '', gizli: '', izinliChatId: '', aktif: false, sonMesajAt: null },
    kanallar: {
      discordWebhook: '',
      slackWebhook: '',
      genelWebhook: '',
      whatsapp: { phoneNumberId: '', accessToken: '', hedefNumara: '', verifyToken: '', gizli: '', aktif: false },
      homeAssistant: { url: '', token: '', aktif: false },
    },
    guvenlik: { otoOgrenme: true, injectionKoruma: true, telegramKilidi: true, sandboxAcik: true, mcpAcik: true },
    istatistik: { ogrenilenBeceri: 0, ogrenilenHafiza: 0, calisanOtomasyon: 0, altAjanGorevi: 0, telegramMesaji: 0, sandboxCalisma: 0, mcpCagrisi: 0 },
  };
}

export function hermesOku(): HermesVeri {
  try {
    const raw = JSON.parse(fs.readFileSync(HERMES_DOSYA, 'utf8')) as Partial<HermesVeri>;
    const v = varsayilanVeri();
    const profiller = Array.isArray(raw.profiller) && raw.profiller.length ? raw.profiller : v.profiller;
    const aktifProfilId = raw.aktifProfilId && profiller.some(p => p.id === raw.aktifProfilId) ? raw.aktifProfilId : profiller[0].id;
    return {
      aktifProfilId,
      profiller,
      beceriler: Array.isArray(raw.beceriler) && raw.beceriler.length ? raw.beceriler : v.beceriler,
      otomasyonlar: Array.isArray(raw.otomasyonlar) ? raw.otomasyonlar : [],
      altAjanGecmisi: Array.isArray(raw.altAjanGecmisi) ? raw.altAjanGecmisi : [],
      mcpSunucular: Array.isArray(raw.mcpSunucular) ? raw.mcpSunucular : [],
      telegram: { ...v.telegram, ...(raw.telegram ?? {}) },
      kanallar: {
        ...v.kanallar,
        ...(raw.kanallar ?? {}),
        whatsapp: { ...v.kanallar.whatsapp, ...(raw.kanallar?.whatsapp ?? {}) },
        homeAssistant: { ...v.kanallar.homeAssistant, ...(raw.kanallar?.homeAssistant ?? {}) },
      },
      guvenlik: { ...v.guvenlik, ...(raw.guvenlik ?? {}) },
      istatistik: { ...v.istatistik, ...(raw.istatistik ?? {}) },
    };
  } catch {
    return varsayilanVeri();
  }
}

export function hermesYaz(v: HermesVeri) {
  fs.mkdirSync(VERI_DIZIN, { recursive: true });
  const temiz: HermesVeri = {
    ...v,
    profiller: v.profiller.slice(0, 12),
    beceriler: v.beceriler.slice(0, 60),
    otomasyonlar: v.otomasyonlar.slice(0, 30),
    altAjanGecmisi: v.altAjanGecmisi.slice(0, 15),
    mcpSunucular: v.mcpSunucular.slice(0, 15),
  };
  fs.writeFileSync(HERMES_DOSYA, JSON.stringify(temiz, null, 2), { mode: 0o600 });
  void bulutHemenKaydet();
}

/** Aktif izole profilin persona talimatını ve profile özel notlarını prompt için döndürür. */
export function aktifProfilPromptNotu(): string {
  const v = hermesOku();
  const p = v.profiller.find(x => x.id === v.aktifProfilId) ?? v.profiller[0];
  if (!p) return '';
  const notlar = p.notlar.length ? `\nProfil notları: ${p.notlar.slice(-8).join(' | ')}` : '';
  return `Aktif Çalışma Profili: ${p.ikon} ${p.ad} — ${p.talimat}${notlar}`;
}

/** Bağlı MCP sunucularındaki keşfedilmiş araçların özetini prompt için döndürür. */
export function mcpPromptNotu(): string {
  const v = hermesOku();
  if (!v.guvenlik.mcpAcik) return '';
  const aktifler = v.mcpSunucular.filter(s => s.aktif && s.araclar.length);
  if (!aktifler.length) return '';
  return aktifler
    .map(s => `- Sunucu [${s.ad}]: ` + s.araclar.slice(0, 12).map(a => `${a.ad} (${a.aciklama || 'araç'})`).join(', '))
    .join('\n');
}

/** Bağlı MCP sunucularından adıyla araç bulup çalıştırır. */
export async function mcpAracBulVeCalistir(aracAdi: string, argumanlar: Record<string, unknown> = {}): Promise<{ ok: boolean; sunucu?: string; cikti?: string; hata?: string }> {
  const v = hermesOku();
  if (!v.guvenlik.mcpAcik) return { ok: false, hata: 'MCP araçları Güvenlik ayarlarından kapalı.' };
  for (const s of v.mcpSunucular) {
    if (!s.aktif) continue;
    const hit = s.araclar.find(a => a.ad.toLowerCase() === aracAdi.trim().toLowerCase());
    if (hit) {
      try {
        const cikti = await mcpAracCalistir(s, hit.ad, argumanlar);
        v.istatistik.mcpCagrisi++;
        hermesYaz(v);
        return { ok: true, sunucu: s.ad, cikti };
      } catch (e: any) {
        return { ok: false, sunucu: s.ad, hata: String(e?.message || e) };
      }
    }
  }
  return { ok: false, hata: `"${aracAdi}" adlı bağlı MCP aracı bulunamadı.` };
}

/** Home Assistant REST köprüsü: cihaz durumlarını okur */
export async function homeAssistantDurum(): Promise<{ ok: boolean; cihazlar?: { id: string; ad: string; durum: string }[]; hata?: string }> {
  const v = hermesOku();
  const ha = v.kanallar.homeAssistant;
  if (!ha.aktif || !ha.url || !ha.token) return { ok: false, hata: 'Home Assistant bağlı değil (⚡ HERMES → Kanallar).' };
  const u = guvenliGenelUrl(ha.url);
  if (!u) return { ok: false, hata: 'Home Assistant için genel HTTPS/HTTP adresi gerekli (örn. Nabu Casa veya Cloudflare Tunnel).' };
  try {
    const r = await fetch(`${u.toString().replace(/\/+$/, '')}/api/states`, {
      headers: { Authorization: `Bearer ${ha.token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!r.ok) return { ok: false, hata: `Home Assistant HTTP ${r.status}` };
    const arr = (await r.json()) as any[];
    const cihazlar = (Array.isArray(arr) ? arr : [])
      .filter(x => /^(light|switch|climate|media_player|fan|cover|scene)\./.test(String(x?.entity_id || '')))
      .slice(0, 40)
      .map(x => ({
        id: String(x.entity_id),
        ad: String(x.attributes?.friendly_name || x.entity_id),
        durum: String(x.state || ''),
      }));
    return { ok: true, cihazlar };
  } catch (e: any) {
    return { ok: false, hata: String(e?.message || 'Bağlantı hatası') };
  }
}

/** Home Assistant REST köprüsü: servis çağırır (ör. light / turn_on / light.salon) */
export async function homeAssistantServis(domain: string, service: string, entityId: string): Promise<{ ok: boolean; hata?: string }> {
  const v = hermesOku();
  const ha = v.kanallar.homeAssistant;
  if (!ha.aktif || !ha.url || !ha.token) return { ok: false, hata: 'Home Assistant bağlı değil.' };
  const u = guvenliGenelUrl(ha.url);
  if (!u) return { ok: false, hata: 'Geçersiz Home Assistant adresi.' };
  try {
    const r = await fetch(`${u.toString().replace(/\/+$/, '')}/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ha.token}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({ entity_id: entityId }),
    });
    if (!r.ok) return { ok: false, hata: `Home Assistant HTTP ${r.status}` };
    return { ok: true };
  } catch (e: any) {
    return { ok: false, hata: String(e?.message || 'Servis hatası') };
  }
}

/** Tüm aktif bildirim kanallarına (Telegram + Discord + Slack + WhatsApp + Genel Webhook) mesaj yollar */
export async function kanallaraGonder(baslik: string, icerik: string): Promise<string[]> {
  const v = hermesOku();
  const tamMetin = `${baslik}\n\n${icerik}`.slice(0, 3800);
  const gonderilen: string[] = [];

  if (v.telegram.aktif && v.telegram.token && v.telegram.izinliChatId) {
    const ok = await telegramMesajGonder(v.telegram.token, v.telegram.izinliChatId, tamMetin).catch(() => false);
    if (ok) gonderilen.push('Telegram');
  }
  if (v.kanallar.discordWebhook) {
    const u = guvenliGenelUrl(v.kanallar.discordWebhook);
    if (u) {
      const r = await fetch(u.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({ content: tamMetin.slice(0, 1950) }),
      }).catch(() => null);
      if (r?.ok) gonderilen.push('Discord');
    }
  }
  if (v.kanallar.slackWebhook) {
    const u = guvenliGenelUrl(v.kanallar.slackWebhook);
    if (u) {
      const r = await fetch(u.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({ text: tamMetin.slice(0, 2900) }),
      }).catch(() => null);
      if (r?.ok) gonderilen.push('Slack');
    }
  }
  if (v.kanallar.whatsapp.aktif && v.kanallar.whatsapp.phoneNumberId && v.kanallar.whatsapp.accessToken && v.kanallar.whatsapp.hedefNumara) {
    const wa = v.kanallar.whatsapp;
    const r = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(wa.phoneNumberId)}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${wa.accessToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: wa.hedefNumara.replace(/[^\d]/g, ''),
        type: 'text',
        text: { body: tamMetin.slice(0, 3900) },
      }),
    }).catch(() => null);
    if (r?.ok) gonderilen.push('WhatsApp');
  }
  if (v.kanallar.genelWebhook) {
    const u = guvenliGenelUrl(v.kanallar.genelWebhook);
    if (u) {
      const r = await fetch(u.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({ source: 'jarvis-mark-v', title: baslik, text: icerik, at: new Date().toISOString() }),
      }).catch(() => null);
      if (r?.ok) gonderilen.push('Webhook');
    }
  }
  return gonderilen;
}

// ---------- Yardımcılar: Türkçe tokenlaştırma, JSON ayrıştırma, Prompt-Injection filtresi ----------
const STOP = new Set(['ve', 'veya', 'ile', 'için', 'bir', 'bu', 'şu', 'de', 'da', 'mi', 'mı', 'mu', 'mü', 'ne', 'nasıl', 'neden', 'ben', 'sen', 'bana', 'benim', 'jarvis', 'lütfen', 'hakkında', 'olarak', 'daha', 'çok', 'var', 'yok']);

function kelimeler(s: string): string[] {
  return s
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP.has(w));
}

function jsonAyikla(text: string): any | null {
  if (!text) return null;
  const temiz = text.replace(/```(?:json)?/gi, '');
  const a = temiz.indexOf('{');
  const b = temiz.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(temiz.slice(a, b + 1));
  } catch {
    return null;
  }
}

/** Harici metinlerden (Telegram / web) gelebilecek prompt-injection girişimlerini yumuşatır. */
export function injectionTemizle(metin: string): { temiz: string; uyari: boolean } {
  const v = hermesOku();
  if (!v.guvenlik.injectionKoruma) return { temiz: metin, uyari: false };
  const kalip = /(ignore\s+(all\s+)?previous\s+instructions|system\s+prompt|you\s+are\s+now\s+dan|önceki\s+talimatlar[ıi]\s+(unut|yoksay)|sistem\s+komutunu\s+göster|api\s*key.*yaz)/gi;
  const uyari = kalip.test(metin);
  const temiz = uyari ? metin.replace(kalip, '[filtrelendi]') : metin;
  return { temiz, uyari };
}

async function hizliLlm(messages: ChatMessage[], maxTokens = 900): Promise<string> {
  if (MOCK) return '';
  const model = PROVIDER.id === 'gemini' ? 'gemini-2.5-flash' : CHAT_MODEL;
  const resp = await routellm<ChatResponse>('/chat/completions', {
    model,
    messages,
    max_tokens: maxTokens,
    temperature: 0.3,
  });
  return String(resp.choices?.[0]?.message?.content ?? '').trim();
}

// ================================================================== 1. BECERİLER & ÖĞRENME DÖNGÜSÜ

/** Kullanıcının mesajına en uygun aktif becerileri seçer ve kullanım sayacını artırır. */
export function becerileriPromptIcin(kullaniciMetni: string): string {
  const v = hermesOku();
  const aktifler = v.beceriler.filter(b => b.aktif);
  if (!aktifler.length) return '(henüz aktif beceri yok)';
  const qWords = new Set(kelimeler(kullaniciMetni));
  const qLow = kullaniciMetni.toLocaleLowerCase('tr');

  const puanli = aktifler.map(b => {
    let puan = b.kaynak === 'kullanici' || b.kaynak === 'oto' ? 1.5 : 0.2;
    for (const t of b.tetikleyiciler) {
      const tl = t.toLocaleLowerCase('tr');
      if (tl && qLow.includes(tl)) puan += 4;
    }
    for (const w of kelimeler(`${b.ad} ${b.aciklama}`)) {
      if (qWords.has(w)) puan += 1.5;
    }
    return { b, puan };
  });

  puanli.sort((a, b) => b.puan - a.puan);
  const secilen = puanli.filter(x => x.puan >= 2).slice(0, 5);
  // Kullanıcının özel öğrettiği en son 2 beceri her zaman bağlamda kalsın
  for (const b of aktifler.filter(x => x.kaynak !== 'hazir').slice(0, 2)) {
    if (!secilen.some(s => s.b.id === b.id)) secilen.push({ b, puan: 1 });
  }

  let degisti = false;
  for (const s of secilen) {
    if (s.puan >= 3) {
      s.b.kullanim = (s.b.kullanim || 0) + 1;
      degisti = true;
    }
  }
  if (degisti) hermesYaz(v);

  if (!secilen.length) return '(bu soruyla eşleşen özel beceri yok)';
  return secilen
    .map(({ b }) => `- [${b.ad}] (${b.kaynak}, ${b.kullanim} kullanım): ${b.talimat}`)
    .join('\n');
}

const OGRENME_ISARETI = /(bundan\s+sonra|her\s+zaman|hep\s+(?:böyle|şöyle|şu)|unutma|aklında\s+tut|tercihim|sevdiğim|sevmem|ben\s+.*(?:severim|çalışıyorum|hazırlanıyorum|kullanıyorum)|tarzım|şöyle\s+anlat|böyle\s+özetle|kural\s+ekle|beceri\s+ekle)/i;

/**
 * Kapalı Öğrenme Döngüsü: Sohbet bittikten sonra arka planda çalışır (0 ms gecikme).
 * Kullanıcının öğrettiği tercihleri kalıcı hafızaya, tekrar kullanılabilir yöntemleri Beceri olarak kaydeder.
 */
export async function konusmadanOgren(
  soru: string,
  cevap: string,
  broadcast?: (e: object) => void,
): Promise<void> {
  if (MOCK) return;
  const v = hermesOku();
  if (!v.guvenlik.otoOgrenme) return;
  const soruTemiz = soru.trim();
  if (soruTemiz.length < 14) return;
  // Basit selamlaşma veya kısa sorularda gereksiz LLM çağrısı yapma
  const acikIsaret = OGRENME_ISARETI.test(soruTemiz);
  const uzunIs = soruTemiz.length >= 45 && cevap.length >= 120;
  if (!acikIsaret && !uzunIs) return;

  try {
    const mevcutAdlar = v.beceriler.map(b => `${b.id}: ${b.ad}`).join(', ');
    const ham = await hizliLlm([
      {
        role: 'system',
        content:
          'Sen Jarvis\'in Hermes Öz-Öğrenme Motorusun. Kullanıcının mesajı ve asistanın cevabından SADECE gerçekten uzun vadede işe yarayacak bir bilgi veya tekrar kullanılabilir beceri varsa çıkar. Yoksa boş bırak.\n' +
          'JSON döndür (başka metin yazma):\n' +
          '{"hafiza": "kısa kalıcı bilgi veya null", "beceri": {"guncelleId": "varsa mevcut beceri id veya null", "ad": "kısa ad", "aciklama": "tek cümle", "tetikleyiciler": ["kelime1", "kelime2"], "talimat": "Jarvis bu durumda ne yapmalı"} | null}\n' +
          'Kurallar:\n' +
          '- Sıradan tek seferlik sorular (hava durumu, saat, rastgele genel kültür) için {"hafiza":null,"beceri":null} döndür.\n' +
          '- Kullanıcı bir üslup/format/çalışma tercihi belirttiyse veya karmaşık bir iş akışı öğrettiyse beceri oluştur ya da mevcut beceriyi geliştir.\n' +
          `Mevcut beceriler: ${mevcutAdlar}`,
      },
      { role: 'user', content: `Kullanıcı: ${soruTemiz.slice(0, 600)}\nJarvis cevabı: ${cevap.slice(0, 600)}` },
    ], 350);

    const parsed = jsonAyikla(ham);
    if (!parsed) return;

    const guncel = hermesOku();
    let degisti = false;
    let ogrenilenAd = '';

    if (typeof parsed.hafiza === 'string' && parsed.hafiza.trim().length >= 6) {
      const eklenen = addMemory(parsed.hafiza.trim());
      if (eklenen) {
        guncel.istatistik.ogrenilenHafiza++;
        degisti = true;
        ogrenilenAd = `Hafıza: ${eklenen.text}`;
      }
    }

    if (parsed.beceri && typeof parsed.beceri === 'object' && parsed.beceri.ad && parsed.beceri.talimat) {
      const b = parsed.beceri;
      const guncelle = b.guncelleId ? guncel.beceriler.find(x => x.id === b.guncelleId) : undefined;
      if (guncelle) {
        guncelle.talimat = String(b.talimat).slice(0, 400);
        guncelle.aciklama = String(b.aciklama || guncelle.aciklama).slice(0, 180);
        if (Array.isArray(b.tetikleyiciler) && b.tetikleyiciler.length) {
          guncelle.tetikleyiciler = [...new Set([...guncelle.tetikleyiciler, ...b.tetikleyiciler.map(String)])].slice(0, 10);
        }
        guncelle.guncellendi = new Date().toISOString();
        degisti = true;
        ogrenilenAd = `Beceri güncellendi: ${guncelle.ad}`;
      } else if (!guncel.beceriler.some(x => x.ad.toLocaleLowerCase('tr') === String(b.ad).toLocaleLowerCase('tr'))) {
        const yeni: HermesBeceri = {
          id: 'sk_' + crypto.randomBytes(4).toString('hex'),
          ad: String(b.ad).trim().slice(0, 60),
          aciklama: String(b.aciklama || b.talimat).trim().slice(0, 180),
          tetikleyiciler: Array.isArray(b.tetikleyiciler) ? b.tetikleyiciler.map(String).slice(0, 8) : kelimeler(String(b.ad)).slice(0, 5),
          talimat: String(b.talimat).trim().slice(0, 400),
          kullanim: 1,
          kaynak: 'oto',
          aktif: true,
          guncellendi: new Date().toISOString(),
        };
        guncel.beceriler.unshift(yeni);
        guncel.istatistik.ogrenilenBeceri++;
        degisti = true;
        ogrenilenAd = `Yeni beceri öğrenildi: ${yeni.ad}`;
      }
    }

    if (degisti) {
      hermesYaz(guncel);
      console.log(`[hermes] ${ogrenilenAd}`);
      broadcast?.({ type: 'hermes_ogrendi', ozet: ogrenilenAd });
    }
  } catch (e) {
    console.warn('[hermes] oto-öğrenme atlandı:', e instanceof Error ? e.message : e);
  }
}

// ================================================================== 2. ÇAPRAZ OTURUM HAFIZA ARAMA

export interface AramaSonucu {
  tur: 'hafiza' | 'beceri' | 'sohbet' | 'otomasyon';
  baslik: string;
  icerik: string;
  tarih?: string;
  puan: number;
}

export function gecmisAra(sorgu: string, messages: StoredMessage[]): AramaSonucu[] {
  const tokens = kelimeler(sorgu);
  const low = sorgu.trim().toLocaleLowerCase('tr');
  if (!low) return [];
  const sonuclar: AramaSonucu[] = [];

  const skorla = (metin: string) => {
    const ml = metin.toLocaleLowerCase('tr');
    let p = ml.includes(low) ? 6 : 0;
    for (const t of tokens) if (ml.includes(t)) p += 2;
    return p;
  };

  for (const m of getMemory()) {
    const p = skorla(m.text);
    if (p > 0) sonuclar.push({ tur: 'hafiza', baslik: 'Kalıcı Hafıza', icerik: m.text, tarih: m.at, puan: p + 2 });
  }
  const v = hermesOku();
  for (const b of v.beceriler) {
    const p = skorla(`${b.ad} ${b.aciklama} ${b.talimat} ${b.tetikleyiciler.join(' ')}`);
    if (p > 0) sonuclar.push({ tur: 'beceri', baslik: `Beceri · ${b.ad}`, icerik: b.talimat, tarih: b.guncellendi, puan: p + 1.5 });
  }
  for (const o of v.otomasyonlar) {
    const p = skorla(`${o.ad} ${o.komut} ${o.sonCikti || ''}`);
    if (p > 0) sonuclar.push({ tur: 'otomasyon', baslik: `Otomasyon · ${o.ad}`, icerik: o.sonCikti || o.komut, tarih: o.sonCalisma || o.olusturuldu, puan: p + 1 });
  }
  for (const msg of messages.slice(-100)) {
    const p = skorla(msg.text || '');
    if (p > 0) {
      sonuclar.push({
        tur: 'sohbet',
        baslik: msg.role === 'user' ? 'Senin mesajın' : 'Jarvis cevabı',
        icerik: (msg.text || '').slice(0, 260),
        tarih: msg.at,
        puan: p,
      });
    }
  }

  return sonuclar.sort((a, b) => b.puan - a.puan).slice(0, 12);
}

/** Kullanıcı geçmişe gönderme yapıyorsa ilgili eski notları otomatik prompt'a ekler. */
export function gecmisBaglamNotu(kullaniciMetni: string, messages: StoredMessage[]): string {
  if (!/(geçen|daha önce|hatırlıyor|konuşmuştuk|demiştik|önceki|ne zaman|not aldım)/i.test(kullaniciMetni)) return '';
  const hits = gecmisAra(kullaniciMetni, messages).slice(0, 4);
  if (!hits.length) return '';
  return '\n[HERMES GEÇMİŞ TARAMA]\n' + hits.map(h => `- (${h.baslik}${h.tarih ? ' · ' + h.tarih.slice(0, 10) : ''}): ${h.icerik}`).join('\n');
}

// ================================================================== 3. PARALEL ÇOKLU ALT AJANLAR (SWARM)

export async function altAjanCalistir(
  gorev: string,
  onAdim?: (adimlar: AltAjanAdim[]) => void,
): Promise<AltAjanKayit> {
  const t0 = Date.now();
  const adimlar: AltAjanAdim[] = [
    { ajan: 'arastirmaci', baslik: '🔍 Araştırmacı Ajan', durum: 'calisiyor', ozet: 'Canlı haber, Wikipedia ve piyasa verileri taranıyor…', ms: 0 },
    { ajan: 'analist', baslik: '🧠 Analist Ajan', durum: 'calisiyor', ozet: 'Derin teknik analiz ve karşılaştırma hazırlanıyor…', ms: 0 },
    { ajan: 'stratejist', baslik: '⚡ Stratejist Ajan', durum: 'calisiyor', ozet: 'Riskler, fırsatlar ve eylem adımları değerlendiriliyor…', ms: 0 },
    { ajan: 'sentez', baslik: '✍️ Sentez Editörü', durum: 'bekliyor', ozet: 'Alt ajan raporlarını bekliyor…', ms: 0 },
  ];
  const bildir = () => onAdim?.(adimlar.map(a => ({ ...a })));
  bildir();

  // 1) Araştırmacı Ajan: Canlı gerçek kaynaklar (haberler + wikipedia + finans)
  const arastirmaIsi = (async () => {
    const bas = Date.now();
    try {
      const [haberler, wiki, webSonuc, finans] = await Promise.all([
        getNews({ query: gorev.slice(0, 80), limit: 6 }).catch(() => null),
        wikiLookup(gorev.split(/[.,!?]/)[0].slice(0, 60)).catch(() => null),
        webAra(gorev.slice(0, 100), 5).catch(() => []),
        /(dolar|euro|altın|btc|bitcoin|piyasa|ekonomi|borsa|kripto)/i.test(gorev)
          ? canliFinansGetir().catch(() => null)
          : Promise.resolve(null),
      ]);
      const parcalar: string[] = [];
      if (webSonuc.length) {
        parcalar.push('Canlı Web Sonuçları:\n' + webSonuc.map(w => `- ${w.baslik}: ${w.ozet} (${w.url})`).join('\n'));
      }
      if (haberler?.items?.length) {
        parcalar.push('Güncel Haberler:\n' + haberler.items.slice(0, 5).map(h => `- ${h.title} (${h.source})`).join('\n'));
      }
      if (wiki && 'ozet' in wiki && (wiki as any).ozet) {
        parcalar.push(`Wikipedia (${(wiki as any).baslik || ''}): ${String((wiki as any).ozet).slice(0, 450)}`);
      }
      if (finans?.kalemler?.length) {
        parcalar.push('Canlı Piyasa:\n' + finans.kalemler.map(k => `- ${k.ad}: ${k.fiyat} ${k.birim}`).join('\n'));
      }
      const hamVeri = parcalar.join('\n\n') || 'Doğrudan web/haber kaydı bulunamadı; genel bilgi kullanılacak.';
      const ozet = MOCK
        ? hamVeri.slice(0, 260)
        : await hizliLlm([
            { role: 'system', content: 'Sen Araştırmacı Ajansın. Verilen ham kaynakları ve konuyla ilgili doğrulanmış temel gerçekleri 4-5 kısa maddede Türkçe özetle. Veri uydurma.' },
            { role: 'user', content: `Görev: ${gorev}\n\nCanlı kaynaklar:\n${hamVeri}` },
          ], 420);
      adimlar[0].durum = 'tamam';
      adimlar[0].ozet = ozet || hamVeri.slice(0, 240);
      adimlar[0].ms = Date.now() - bas;
      bildir();
      return adimlar[0].ozet;
    } catch (e: any) {
      adimlar[0].durum = 'hata';
      adimlar[0].ozet = String(e?.message || 'Araştırma hatası').slice(0, 120);
      adimlar[0].ms = Date.now() - bas;
      bildir();
      return '';
    }
  })();

  // 2) Analist Ajan: Derin muhakeme, artı/eksi, rakamsal çerçeve
  const analistIsi = (async () => {
    const bas = Date.now();
    try {
      const sonuc = MOCK
        ? `Demo analiz: "${gorev}" için teknik değerlendirme.`
        : await hizliLlm([
            { role: 'system', content: 'Sen Analist Ajansın. Konuyu derinlemesine incele: temel dinamikler, güçlü/zayıf yönler ve somut kıyaslamaları 4-5 keskin maddede Türkçe yaz.' },
            { role: 'user', content: `Kullanıcı profili: ${getProfile().text.slice(0, 250)}\nGörev: ${gorev}` },
          ], 460);
      adimlar[1].durum = 'tamam';
      adimlar[1].ozet = sonuc;
      adimlar[1].ms = Date.now() - bas;
      bildir();
      return sonuc;
    } catch (e: any) {
      adimlar[1].durum = 'hata';
      adimlar[1].ozet = String(e?.message || 'Analiz hatası').slice(0, 120);
      adimlar[1].ms = Date.now() - bas;
      bildir();
      return '';
    }
  })();

  // 3) Stratejist Ajan: Riskler, kör noktalar ve uygulanabilir eylem planı
  const stratejistIsi = (async () => {
    const bas = Date.now();
    try {
      const sonuc = MOCK
        ? `Demo strateji: "${gorev}" için eylem adımları.`
        : await hizliLlm([
            { role: 'system', content: 'Sen Stratejist ve Doğrulayıcı Ajansın. Konudaki gizli riskleri, yaygın hataları ve kullanıcının hemen uygulayabileceği 3 somut adımı Türkçe yaz.' },
            { role: 'user', content: `Görev: ${gorev}\nKullanıcı hafızası:\n${memoryForPrompt().slice(0, 350)}` },
          ], 420);
      adimlar[2].durum = 'tamam';
      adimlar[2].ozet = sonuc;
      adimlar[2].ms = Date.now() - bas;
      bildir();
      return sonuc;
    } catch (e: any) {
      adimlar[2].durum = 'hata';
      adimlar[2].ozet = String(e?.message || 'Strateji hatası').slice(0, 120);
      adimlar[2].ms = Date.now() - bas;
      bildir();
      return '';
    }
  })();

  const [rArastirma, rAnaliz, rStrateji] = await Promise.all([arastirmaIsi, analistIsi, stratejistIsi]);

  // 4) Sentez Editörü: 3 ajanın raporunu net yönetici raporuna birleştir
  const sentezBas = Date.now();
  adimlar[3].durum = 'calisiyor';
  adimlar[3].ozet = '3 alt ajanın bulguları birleştiriliyor…';
  bildir();

  let rapor = '';
  let kisaOzet = '';
  try {
    const hamSentez = MOCK
      ? `### ${gorev}\n\n${rArastirma}\n\n${rAnaliz}\n\n${rStrateji}`
      : await hizliLlm([
          {
            role: 'system',
            content:
              'Sen Jarvis Mark VI Sentez Editörüsün. 3 paralel alt ajanın (Araştırmacı, Analist, Stratejist) bulgularını tek bir temiz, okunabilir Türkçe Markdown rapora dönüştür.\n' +
              'En başta "OZET:" satırıyla 2 cümlelik sesli okunacak yönetici özeti ver, ardından "RAPOR:" diyerek başlıklar ve maddeler hâlinde net raporu yaz.',
          },
          {
            role: 'user',
            content: `Görev: ${gorev}\n\n[ARAŞTIRMACI]\n${rArastirma}\n\n[ANALİST]\n${rAnaliz}\n\n[STRATEJİST]\n${rStrateji}`,
          },
        ], 1100);

    const ozetM = /OZET:\s*([^\n]+(?:\n(?!RAPOR:)[^\n]+)*)/i.exec(hamSentez);
    const raporM = /RAPOR:\s*([\s\S]+)/i.exec(hamSentez);
    kisaOzet = (ozetM?.[1] || hamSentez.slice(0, 220)).trim();
    rapor = (raporM?.[1] || hamSentez).trim();
    adimlar[3].durum = 'tamam';
    adimlar[3].ozet = 'Yönetici raporu tamamlandı.';
    adimlar[3].ms = Date.now() - sentezBas;
  } catch (e: any) {
    rapor = `### Araştırmacı\n${rArastirma}\n\n### Analist\n${rAnaliz}\n\n### Stratejist\n${rStrateji}`;
    kisaOzet = 'Alt ajan bulguları derlendi efendim.';
    adimlar[3].durum = 'hata';
    adimlar[3].ozet = String(e?.message || 'Sentez hatası').slice(0, 120);
    adimlar[3].ms = Date.now() - sentezBas;
  }
  bildir();

  const kayit: AltAjanKayit = {
    id: 'sw_' + crypto.randomBytes(4).toString('hex'),
    gorev,
    rapor,
    kisaOzet,
    adimlar,
    sureMs: Date.now() - t0,
    tarih: new Date().toISOString(),
  };

  const v = hermesOku();
  v.altAjanGecmisi.unshift(kayit);
  v.istatistik.altAjanGorevi++;
  hermesYaz(v);
  return kayit;
}

// ================================================================== 4. ZAMANLANMIŞ OTOMASYONLAR & TAKİP

function istanbulSaatBilgi() {
  const now = new Date();
  const gun = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const saatStr = now.toLocaleTimeString('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false });
  return { gun, saatStr, ms: now.getTime() };
}

export async function dogalOtomasyonOlustur(ifade: string, telegramGonder = true, takipUrl = ''): Promise<HermesOtomasyon> {
  const metin = ifade.trim().slice(0, 300);
  const urlEslesme = takipUrl.trim() || (metin.match(/https?:\/\/[^\s]+/i)?.[0] ?? '');
  let ad = metin.slice(0, 48);
  let komut = metin;
  let tur: 'gunluk' | 'saatlik' | 'takip' = urlEslesme ? 'takip' : 'gunluk';
  let saat: string | undefined = urlEslesme ? undefined : '09:00';
  let aralikDk: number | undefined = urlEslesme ? 60 : undefined;

  const saatM = metin.match(/\b(\d{1,2})[:.](\d{2})\b/) || metin.match(/saat\s+(\d{1,2})\b/i);
  const herSaatM = metin.match(/her\s+(\d+)\s*saat/i);
  const herDkM = metin.match(/her\s+(\d+)\s*(?:dk|dakika)/i);

  if (herSaatM) {
    tur = /takip|izle|kontrol|alarm/i.test(metin) || !!urlEslesme ? 'takip' : 'saatlik';
    aralikDk = Math.max(30, Math.min(720, Number(herSaatM[1]) * 60));
    saat = undefined;
  } else if (herDkM) {
    tur = 'takip';
    aralikDk = Math.max(15, Math.min(720, Number(herDkM[1])));
    saat = undefined;
  } else if (saatM) {
    tur = 'gunluk';
    saat = `${String(Math.min(23, Number(saatM[1]))).padStart(2, '0')}:${String(saatM[2] ? Math.min(59, Number(saatM[2])) : 0).padStart(2, '0')}`;
  } else if (/akşam/i.test(metin)) {
    saat = '21:00';
  } else if (/öğle/i.test(metin)) {
    saat = '12:30';
  } else if (/sabah/i.test(metin)) {
    saat = '08:30';
  }

  if (!MOCK) {
    try {
      const ham = await hizliLlm([
        {
          role: 'system',
          content:
            'Kullanıcının Türkçe otomasyon isteğini JSON\'a çevir (başka metin yok):\n' +
            '{"ad": "kısa başlık (en fazla 40 karakter)", "komut": "görev çalışınca Jarvis\'e verilecek net talimat", "tur": "gunluk"|"saatlik"|"takip", "saat": "HH:MM veya null", "aralikDk": sayi_veya_null}',
        },
        { role: 'user', content: metin },
      ], 220);
      const j = jsonAyikla(ham);
      if (j && j.ad && j.komut) {
        ad = String(j.ad).trim().slice(0, 50);
        komut = String(j.komut).trim().slice(0, 300);
        if (j.tur === 'gunluk' || j.tur === 'saatlik' || j.tur === 'takip') tur = j.tur;
        if (typeof j.saat === 'string' && /^\d{2}:\d{2}$/.test(j.saat)) saat = j.saat;
        if (typeof j.aralikDk === 'number' && j.aralikDk >= 15) aralikDk = Math.min(1440, Math.round(j.aralikDk));
      }
    } catch { /* regex ayrıştırması zaten hazır */ }
  }

  const yeni: HermesOtomasyon = {
    id: 'ot_' + crypto.randomBytes(4).toString('hex'),
    ad,
    komut,
    tur,
    saat: tur === 'gunluk' ? (saat || '09:00') : undefined,
    aralikDk: tur !== 'gunluk' ? (aralikDk || 120) : undefined,
    takipUrl: urlEslesme && guvenliGenelUrl(urlEslesme) ? urlEslesme : undefined,
    sonHash: null,
    aktif: true,
    telegramGonder,
    sonCalisma: null,
    sonGun: null,
    sonCikti: null,
    calismaSayisi: 0,
    olusturuldu: new Date().toISOString(),
  };

  const v = hermesOku();
  v.otomasyonlar.unshift(yeni);
  hermesYaz(v);
  return yeni;
}

export async function otomasyonCalistir(id: string, broadcast?: (e: object) => void): Promise<HermesOtomasyon | null> {
  const v = hermesOku();
  const oto = v.otomasyonlar.find(x => x.id === id);
  if (!oto) return null;

  // Canlı bağlam topla (hava + finans + haberler + varsa takip edilen web sayfası)
  const [hava, finans, haber, sayfa] = await Promise.all([
    /(hava|sıcaklık|brifing|sabah|özet)/i.test(oto.komut) ? getWeatherForCity().catch(() => null) : Promise.resolve(null),
    /(dolar|euro|altın|btc|bitcoin|piyasa|kur|ekonomi|brifing|sabah)/i.test(oto.komut) ? canliFinansGetir().catch(() => null) : Promise.resolve(null),
    /(haber|gündem|teknoloji|spor|dünya|brifing|sabah|özet)/i.test(oto.komut) ? getNews({ limit: 6 }).catch(() => null) : Promise.resolve(null),
    oto.takipUrl ? webSayfaOku(oto.takipUrl, 3200).catch(() => null) : Promise.resolve(null),
  ]);

  const baglam: string[] = [];
  if (hava) baglam.push(`Hava (${hava.city}): ${hava.temp}°C, ${hava.description}`);
  if (finans?.kalemler?.length) baglam.push('Canlı Piyasa: ' + finans.kalemler.map(k => `${k.ad} ${k.fiyat}${k.birim}`).join(' · '));
  if (haber?.items?.length) baglam.push('Gündem:\n' + haber.items.slice(0, 5).map(h => `- ${h.title} (${h.source})`).join('\n'));
  let sayfaDegisti = false;
  if (sayfa?.ok) {
    sayfaDegisti = !!oto.sonHash && oto.sonHash !== sayfa.hash;
    baglam.push(
      `Takip Edilen Sayfa (${sayfa.baslik} · ${sayfaDegisti ? 'DEĞİŞİKLİK ALGILANDI!' : oto.sonHash ? 'içerik aynı' : 'ilk okuma'}):\n${injectionTemizle(sayfa.metin).temiz.slice(0, 2200)}`,
    );
  }

  const cikti = MOCK
    ? `[Demo] ${oto.ad}: ${baglam.join(' | ') || 'Otomasyon çalıştırıldı.'}`
    : await hizliLlm([
        {
          role: 'system',
          content:
            'Sen Jarvis Mark VI Zamanlanmış Otomasyon motorusun. Aşağıdaki canlı verileri, aktif profili, hafızayı ve becerileri kullanarak kısa, keskin ve hemen okunabilir Türkçe rapor hazırla.\n' +
            `${aktifProfilPromptNotu()}\nKullanıcı: ${getProfile().text.slice(0, 300)}\nHafıza:\n${memoryForPrompt().slice(0, 400)}\nAktif Beceriler:\n${becerileriPromptIcin(oto.komut)}`,
        },
        {
          role: 'user',
          content: `Görev: ${oto.komut}\n\nCanlı veriler:\n${baglam.join('\n\n') || '(genel görev)'}`,
        },
      ], 700);

  const { gun } = istanbulSaatBilgi();
  const guncel = hermesOku();
  const hedef = guncel.otomasyonlar.find(x => x.id === id);
  if (!hedef) return null;
  hedef.sonCalisma = new Date().toISOString();
  hedef.sonGun = gun;
  if (sayfa?.ok) hedef.sonHash = sayfa.hash;
  hedef.sonCikti = (sayfaDegisti ? '🔔 Sayfada değişiklik algılandı!\n\n' : '') + (cikti || 'Tamamlandı.');
  hedef.calismaSayisi = (hedef.calismaSayisi || 0) + 1;
  guncel.istatistik.calisanOtomasyon++;
  hermesYaz(guncel);

  broadcast?.({ type: 'hermes_otomasyon', id: hedef.id, ad: hedef.ad, cikti: hedef.sonCikti });

  if (hedef.telegramGonder) {
    await kanallaraGonder(`⚡ Jarvis Otomasyon · ${hedef.ad}`, hedef.sonCikti).catch(() => {});
  }
  return hedef;
}

let zamanlayiciMesgul = false;
export async function vaktiGelenleriCalistir(broadcast?: (e: object) => void): Promise<number> {
  if (zamanlayiciMesgul) return 0;
  zamanlayiciMesgul = true;
  let sayac = 0;
  try {
    const v = hermesOku();
    const { gun, saatStr, ms } = istanbulSaatBilgi();
    for (const o of v.otomasyonlar) {
      if (!o.aktif) continue;
      let vakit = false;
      if (o.tur === 'gunluk') {
        const hedefSaat = o.saat || '09:00';
        if (o.sonGun !== gun && saatStr >= hedefSaat) vakit = true;
      } else {
        const aralikMs = Math.max(15, o.aralikDk || 120) * 60_000;
        const sonMs = o.sonCalisma ? new Date(o.sonCalisma).getTime() : 0;
        if (!sonMs || ms - sonMs >= aralikMs) vakit = true;
      }
      if (vakit) {
        await otomasyonCalistir(o.id, broadcast).catch(() => {});
        sayac++;
      }
    }
  } finally {
    zamanlayiciMesgul = false;
  }
  return sayac;
}

// ================================================================== 5. 7/24 TELEGRAM KÖPRÜSÜ (CLOUD RUN WEBHOOK)

export async function telegramMesajGonder(token: string, chatId: string | number, metin: string): Promise<boolean> {
  const parcalar: string[] = [];
  let kalan = metin.trim();
  while (kalan.length > 0) {
    parcalar.push(kalan.slice(0, 3900));
    kalan = kalan.slice(3900);
  }
  for (const p of parcalar) {
    const r = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ chat_id: chatId, text: p }),
    });
    if (!r.ok) return false;
  }
  return true;
}

export async function telegramBagla(token: string, izinliChatId = ''): Promise<{ ok: boolean; botAdi?: string; hata?: string; webhookUrl?: string }> {
  const temizToken = token.trim();
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(temizToken)) {
    return { ok: false, hata: 'Geçersiz Telegram Bot Token biçimi (BotFather\'dan aldığın anahtarı gir).' };
  }
  const meR = await fetch(`https://api.telegram.org/bot${encodeURIComponent(temizToken)}/getMe`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!meR?.ok) return { ok: false, hata: 'Telegram botuna bağlanılamadı; token hatalı olabilir.' };
  const meJ: any = await meR.json().catch(() => ({}));
  const botAdi = String(meJ?.result?.username || meJ?.result?.first_name || 'JarvisBot');

  const v = hermesOku();
  const gizli = v.telegram.gizli && v.telegram.gizli.length >= 24 ? v.telegram.gizli : crypto.randomBytes(20).toString('hex');
  const webhookUrl = `${KAMU_ADRES}/api/telegram/webhook/${gizli}`;

  const whR = await fetch(`https://api.telegram.org/bot${encodeURIComponent(temizToken)}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ url: webhookUrl, allowed_updates: ['message'] }),
  }).catch(() => null);
  const whJ: any = whR ? await whR.json().catch(() => ({})) : {};
  if (!whR?.ok || !whJ?.ok) {
    return { ok: false, hata: `Telegram webhook kurulamadı: ${whJ?.description || 'bağlantı hatası'}` };
  }

  v.telegram = {
    token: temizToken,
    botAdi,
    gizli,
    izinliChatId: izinliChatId.trim() || v.telegram.izinliChatId || '',
    aktif: true,
    sonMesajAt: v.telegram.sonMesajAt,
  };
  hermesYaz(v);
  return { ok: true, botAdi, webhookUrl };
}

export async function telegramKopart(): Promise<void> {
  const v = hermesOku();
  if (v.telegram.token) {
    await fetch(`https://api.telegram.org/bot${encodeURIComponent(v.telegram.token)}/deleteWebhook`, {
      method: 'POST',
      signal: AbortSignal.timeout(8_000),
    }).catch(() => {});
  }
  v.telegram = { token: '', botAdi: '', gizli: '', izinliChatId: '', aktif: false, sonMesajAt: null };
  hermesYaz(v);
}

// ================================================================== EXPRESS ROUTER

export function hermesRouter(deps: {
  broadcast: (e: object) => void;
  getMessages: () => StoredMessage[];
  pushMessage: (m: StoredMessage) => void;
  soruSor: (text: string) => Promise<string>;
}) {
  const r = Router();

  // Sıcak sunucuda dakikada bir zamanlanmış görevleri kontrol et
  setInterval(() => {
    void vaktiGelenleriCalistir(deps.broadcast).catch(() => {});
  }, 60_000).unref();

  const temizDurum = () => {
    const v = hermesOku();
    return {
      aktifProfilId: v.aktifProfilId,
      profiller: v.profiller,
      beceriler: v.beceriler,
      otomasyonlar: v.otomasyonlar,
      altAjanGecmisi: v.altAjanGecmisi,
      mcpSunucular: v.mcpSunucular.map(s => ({ ...s, token: undefined, tokenVar: !!s.token })),
      guvenlik: v.guvenlik,
      istatistik: v.istatistik,
      hafizaSayisi: getMemory().length,
      beyin: { saglayici: PROVIDER.ad, model: CHAT_MODEL, demo: MOCK },
      telegram: {
        aktif: v.telegram.aktif,
        botAdi: v.telegram.botAdi,
        izinliChatId: v.telegram.izinliChatId,
        sonMesajAt: v.telegram.sonMesajAt,
        tokenVar: !!v.telegram.token,
      },
      kanallar: {
        discordVar: !!v.kanallar.discordWebhook,
        slackVar: !!v.kanallar.slackWebhook,
        genelWebhookVar: !!v.kanallar.genelWebhook,
        whatsapp: {
          aktif: v.kanallar.whatsapp.aktif,
          phoneNumberId: v.kanallar.whatsapp.phoneNumberId,
          hedefNumara: v.kanallar.whatsapp.hedefNumara,
          webhookUrl: v.kanallar.whatsapp.gizli ? `${KAMU_ADRES}/api/whatsapp/webhook/${v.kanallar.whatsapp.gizli}` : '',
          verifyToken: v.kanallar.whatsapp.verifyToken,
          tokenVar: !!v.kanallar.whatsapp.accessToken,
        },
        homeAssistant: {
          aktif: v.kanallar.homeAssistant.aktif,
          url: v.kanallar.homeAssistant.url,
          tokenVar: !!v.kanallar.homeAssistant.token,
        },
      },
    };
  };

  r.get('/api/hermes/durum', (_req, res) => {
    // Cloud Run soğuk açılışta vakti gelmiş otomasyonları arka planda yakala
    void vaktiGelenleriCalistir(deps.broadcast).catch(() => {});
    res.json(temizDurum());
  });

  // --- Heartbeat / Sistem Sağlığı Kontrolü ---
  r.get('/api/hermes/heartbeat', (_req, res) => {
    const v = hermesOku();
    const aktifKanallar: string[] = [];
    if (v.telegram.aktif) aktifKanallar.push(`Telegram (@${v.telegram.botAdi})`);
    if (v.kanallar.discordWebhook) aktifKanallar.push('Discord');
    if (v.kanallar.slackWebhook) aktifKanallar.push('Slack');
    if (v.kanallar.whatsapp.aktif) aktifKanallar.push('WhatsApp');
    if (v.kanallar.genelWebhook) aktifKanallar.push('Genel Webhook');
    if (v.kanallar.homeAssistant.aktif) aktifKanallar.push('Home Assistant');
    res.json({
      ok: true,
      zaman: new Date().toISOString(),
      calismaSn: Math.round(process.uptime()),
      beyin: { saglayici: PROVIDER.ad, model: CHAT_MODEL, aktif: !MOCK },
      aktifProfil: v.profiller.find(p => p.id === v.aktifProfilId)?.ad || 'Genel',
      beceriSayisi: v.beceriler.filter(b => b.aktif).length,
      otomasyonSayisi: v.otomasyonlar.filter(o => o.aktif).length,
      mcpAracSayisi: v.mcpSunucular.filter(s => s.aktif).reduce((a, s) => a + s.araclar.length, 0),
      sandboxAcik: v.guvenlik.sandboxAcik,
      aktifKanallar,
      istatistik: v.istatistik,
    });
  });

  // --- Çoklu Profiller (Profile Isolation) ---
  r.post('/api/hermes/profil', (req, res) => {
    const ad = String(req.body?.ad || '').trim().slice(0, 40);
    const ikon = String(req.body?.ikon || '🎯').trim().slice(0, 4) || '🎯';
    const talimat = String(req.body?.talimat || '').trim().slice(0, 350);
    const aciklama = String(req.body?.aciklama || talimat).trim().slice(0, 140);
    if (!ad || !talimat) return res.status(400).json({ error: 'Profil adı ve talimatı gerekli.' });
    const v = hermesOku();
    const yeni: HermesProfil = {
      id: 'pr_' + crypto.randomBytes(4).toString('hex'),
      ad,
      ikon,
      aciklama,
      talimat,
      notlar: [],
      olusturuldu: new Date().toISOString(),
    };
    v.profiller.push(yeni);
    v.aktifProfilId = yeni.id;
    hermesYaz(v);
    res.json({ ok: true, profil: yeni, durum: temizDurum() });
  });

  r.post('/api/hermes/profil/sec', (req, res) => {
    const id = String(req.body?.id || '');
    const v = hermesOku();
    if (!v.profiller.some(p => p.id === id)) return res.status(404).json({ error: 'Profil bulunamadı.' });
    v.aktifProfilId = id;
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  r.post('/api/hermes/profil/not', (req, res) => {
    const not = String(req.body?.not || '').trim().slice(0, 200);
    if (!not) return res.status(400).json({ error: 'Not boş olamaz.' });
    const v = hermesOku();
    const p = v.profiller.find(x => x.id === (req.body?.profilId || v.aktifProfilId));
    if (!p) return res.status(404).json({ error: 'Profil bulunamadı.' });
    p.notlar = [...p.notlar, not].slice(-15);
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  r.delete('/api/hermes/profil/:id', (req, res) => {
    const v = hermesOku();
    if (req.params.id === 'genel') return res.status(400).json({ error: 'Varsayılan Genel profil silinemez.' });
    v.profiller = v.profiller.filter(p => p.id !== req.params.id);
    if (v.aktifProfilId === req.params.id) v.aktifProfilId = v.profiller[0]?.id || 'genel';
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  // --- Beceriler CRUD ---
  r.post('/api/hermes/beceri', (req, res) => {
    const ad = String(req.body?.ad || '').trim().slice(0, 60);
    const talimat = String(req.body?.talimat || '').trim().slice(0, 400);
    const aciklama = String(req.body?.aciklama || talimat).trim().slice(0, 180);
    const tetik = Array.isArray(req.body?.tetikleyiciler)
      ? req.body.tetikleyiciler.map(String).filter(Boolean).slice(0, 10)
      : String(req.body?.tetikleyiciler || '').split(/[,\s]+/).map(s => s.trim()).filter(s => s.length >= 2).slice(0, 10);
    if (!ad || !talimat) return res.status(400).json({ error: 'Beceri adı ve talimatı gerekli.' });
    const v = hermesOku();
    const yeni: HermesBeceri = {
      id: 'sk_' + crypto.randomBytes(4).toString('hex'),
      ad,
      aciklama,
      tetikleyiciler: tetik.length ? tetik : kelimeler(ad).slice(0, 5),
      talimat,
      kullanim: 0,
      kaynak: 'kullanici',
      aktif: true,
      guncellendi: new Date().toISOString(),
    };
    v.beceriler.unshift(yeni);
    hermesYaz(v);
    res.json({ ok: true, beceri: yeni, durum: temizDurum() });
  });

  r.patch('/api/hermes/beceri/:id', (req, res) => {
    const v = hermesOku();
    const b = v.beceriler.find(x => x.id === req.params.id);
    if (!b) return res.status(404).json({ error: 'Beceri bulunamadı' });
    if (typeof req.body?.aktif === 'boolean') b.aktif = req.body.aktif;
    if (typeof req.body?.talimat === 'string' && req.body.talimat.trim()) b.talimat = req.body.talimat.trim().slice(0, 400);
    b.guncellendi = new Date().toISOString();
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  r.delete('/api/hermes/beceri/:id', (req, res) => {
    const v = hermesOku();
    v.beceriler = v.beceriler.filter(x => x.id !== req.params.id);
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  // --- Çapraz Oturum Arama ---
  r.get('/api/hermes/ara', (req, res) => {
    const q = String(req.query.q || '').trim();
    res.json({ ok: true, sorgu: q, sonuclar: gecmisAra(q, deps.getMessages()) });
  });

  // --- İzole Kod Kum Havuzu (JavaScript & Python) ---
  r.post('/api/hermes/sandbox', async (req, res) => {
    const v = hermesOku();
    if (!v.guvenlik.sandboxAcik) return res.status(403).json({ error: 'Kod Kum Havuzu Güvenlik ayarlarından kapalı.' });
    const dil: SandboxDil = req.body?.dil === 'python' ? 'python' : 'js';
    const kod = String(req.body?.kod || '');
    const sonuc = await kumHavuzuCalistir(dil, kod);
    v.istatistik.sandboxCalisma++;
    hermesYaz(v);
    res.json({ ...sonuc, durum: temizDurum() });
  });

  // --- Canlı Web Arama & Sayfa Okuyucu ---
  r.get('/api/hermes/web/ara', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ error: 'Arama metni boş.' });
    const sonuclar = await webAra(q, 6);
    res.json({ ok: true, sonuclar });
  });

  r.post('/api/hermes/web/oku', async (req, res) => {
    const url = String(req.body?.url || '').trim();
    if (!url) return res.status(400).json({ error: 'URL gerekli.' });
    const s = await webSayfaOku(url, 5500);
    if (!s.ok) return res.status(400).json(s);
    const { temiz, uyari } = injectionTemizle(s.metin);
    res.json({ ...s, metin: temiz, injectionUyari: uyari });
  });

  // --- MCP (Model Context Protocol) İstemci Yönetimi ---
  r.post('/api/hermes/mcp', async (req, res) => {
    const ad = String(req.body?.ad || '').trim().slice(0, 50);
    const url = String(req.body?.url || '').trim();
    const token = String(req.body?.token || '').trim();
    if (!ad || !url) return res.status(400).json({ error: 'Sunucu adı ve URL gerekli.' });
    if (!guvenliGenelUrl(url)) return res.status(400).json({ error: 'Yalnızca genel HTTPS/HTTP MCP adreslerine izin verilir.' });
    try {
      const araclar = await mcpAraclariKesfet(url, token || undefined);
      const v = hermesOku();
      const yeni: McpSunucu = {
        id: 'mcp_' + crypto.randomBytes(4).toString('hex'),
        ad,
        url,
        token: token || undefined,
        aktif: true,
        araclar,
        sonKontrol: new Date().toISOString(),
      };
      v.mcpSunucular.unshift(yeni);
      hermesYaz(v);
      res.json({ ok: true, sunucu: { ...yeni, token: undefined }, durum: temizDurum() });
    } catch (e: any) {
      res.status(400).json({ error: String(e?.message || 'MCP sunucusuna bağlanılamadı') });
    }
  });

  r.post('/api/hermes/mcp/:id/yenile', async (req, res) => {
    const v = hermesOku();
    const s = v.mcpSunucular.find(x => x.id === req.params.id);
    if (!s) return res.status(404).json({ error: 'MCP sunucusu bulunamadı.' });
    try {
      s.araclar = await mcpAraclariKesfet(s.url, s.token);
      s.sonKontrol = new Date().toISOString();
      s.hata = undefined;
      hermesYaz(v);
      res.json({ ok: true, aracSayisi: s.araclar.length, durum: temizDurum() });
    } catch (e: any) {
      s.hata = String(e?.message || 'Yenilenemedi');
      hermesYaz(v);
      res.status(400).json({ error: s.hata });
    }
  });

  r.post('/api/hermes/mcp/:id/cagir', async (req, res) => {
    const v = hermesOku();
    if (!v.guvenlik.mcpAcik) return res.status(403).json({ error: 'MCP araçları kapalı.' });
    const s = v.mcpSunucular.find(x => x.id === req.params.id);
    if (!s) return res.status(404).json({ error: 'MCP sunucusu bulunamadı.' });
    const aracAdi = String(req.body?.arac || '').trim();
    const argumanlar = req.body?.argumanlar && typeof req.body.argumanlar === 'object' ? req.body.argumanlar : {};
    try {
      const cikti = await mcpAracCalistir(s, aracAdi, argumanlar);
      v.istatistik.mcpCagrisi++;
      hermesYaz(v);
      res.json({ ok: true, cikti, durum: temizDurum() });
    } catch (e: any) {
      res.status(400).json({ error: String(e?.message || 'Araç çağrısı başarısız') });
    }
  });

  r.delete('/api/hermes/mcp/:id', (req, res) => {
    const v = hermesOku();
    v.mcpSunucular = v.mcpSunucular.filter(x => x.id !== req.params.id);
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  // --- Paralel Alt Ajanlar (Swarm) ---
  r.post('/api/hermes/alt-ajan', async (req, res) => {
    const gorev = String(req.body?.gorev || '').trim().slice(0, 500);
    if (gorev.length < 3) return res.status(400).json({ error: 'Araştırılacak görevi yazın.' });
    try {
      const kayit = await altAjanCalistir(gorev, adimlar => {
        deps.broadcast({ type: 'hermes_alt_ajan', gorev, adimlar });
      });
      res.json({ ok: true, kayit, durum: temizDurum() });
    } catch (e: any) {
      res.status(500).json({ error: String(e?.message || 'Alt ajan hatası') });
    }
  });

  // --- Zamanlanmış Otomasyonlar & Web Takibi ---
  r.post('/api/hermes/otomasyon/dogal', async (req, res) => {
    const ifade = String(req.body?.ifade || '').trim();
    const takipUrl = String(req.body?.takipUrl || '').trim();
    const telegramGonder = req.body?.telegramGonder !== false;
    if (ifade.length < 4) return res.status(400).json({ error: 'Otomasyon talimatı çok kısa.' });
    try {
      const oto = await dogalOtomasyonOlustur(ifade, telegramGonder, takipUrl);
      res.json({ ok: true, otomasyon: oto, durum: temizDurum() });
    } catch (e: any) {
      res.status(500).json({ error: String(e?.message || 'Otomasyon oluşturulamadı') });
    }
  });

  r.post('/api/hermes/otomasyon/:id/calistir', async (req, res) => {
    try {
      const oto = await otomasyonCalistir(req.params.id, deps.broadcast);
      if (!oto) return res.status(404).json({ error: 'Otomasyon bulunamadı' });
      res.json({ ok: true, otomasyon: oto, durum: temizDurum() });
    } catch (e: any) {
      res.status(500).json({ error: String(e?.message || 'Çalıştırılamadı') });
    }
  });

  r.patch('/api/hermes/otomasyon/:id', (req, res) => {
    const v = hermesOku();
    const o = v.otomasyonlar.find(x => x.id === req.params.id);
    if (!o) return res.status(404).json({ error: 'Otomasyon bulunamadı' });
    if (typeof req.body?.aktif === 'boolean') o.aktif = req.body.aktif;
    if (typeof req.body?.telegramGonder === 'boolean') o.telegramGonder = req.body.telegramGonder;
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  r.delete('/api/hermes/otomasyon/:id', (req, res) => {
    const v = hermesOku();
    v.otomasyonlar = v.otomasyonlar.filter(x => x.id !== req.params.id);
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  r.post('/api/hermes/tetikle', async (_req, res) => {
    const calisan = await vaktiGelenleriCalistir(deps.broadcast);
    res.json({ ok: true, calisan });
  });

  // --- Güvenlik Ayarları ---
  r.post('/api/hermes/guvenlik', (req, res) => {
    const v = hermesOku();
    if (typeof req.body?.otoOgrenme === 'boolean') v.guvenlik.otoOgrenme = req.body.otoOgrenme;
    if (typeof req.body?.injectionKoruma === 'boolean') v.guvenlik.injectionKoruma = req.body.injectionKoruma;
    if (typeof req.body?.telegramKilidi === 'boolean') v.guvenlik.telegramKilidi = req.body.telegramKilidi;
    if (typeof req.body?.sandboxAcik === 'boolean') v.guvenlik.sandboxAcik = req.body.sandboxAcik;
    if (typeof req.body?.mcpAcik === 'boolean') v.guvenlik.mcpAcik = req.body.mcpAcik;
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  // --- Çoklu Kanallar (Discord, Slack, WhatsApp, Genel Webhook, Home Assistant) ---
  r.post('/api/hermes/kanallar', (req, res) => {
    const v = hermesOku();
    if (typeof req.body?.discordWebhook === 'string') {
      const s = req.body.discordWebhook.trim();
      v.kanallar.discordWebhook = s && guvenliGenelUrl(s) ? s : '';
    }
    if (typeof req.body?.slackWebhook === 'string') {
      const s = req.body.slackWebhook.trim();
      v.kanallar.slackWebhook = s && guvenliGenelUrl(s) ? s : '';
    }
    if (typeof req.body?.genelWebhook === 'string') {
      const s = req.body.genelWebhook.trim();
      v.kanallar.genelWebhook = s && guvenliGenelUrl(s) ? s : '';
    }
    if (req.body?.whatsapp && typeof req.body.whatsapp === 'object') {
      const w = req.body.whatsapp;
      if (typeof w.phoneNumberId === 'string') v.kanallar.whatsapp.phoneNumberId = w.phoneNumberId.trim();
      if (typeof w.accessToken === 'string' && w.accessToken.trim()) v.kanallar.whatsapp.accessToken = w.accessToken.trim();
      if (typeof w.hedefNumara === 'string') v.kanallar.whatsapp.hedefNumara = w.hedefNumara.trim();
      if (!v.kanallar.whatsapp.gizli) v.kanallar.whatsapp.gizli = crypto.randomBytes(16).toString('hex');
      if (!v.kanallar.whatsapp.verifyToken) v.kanallar.whatsapp.verifyToken = 'jrv_' + crypto.randomBytes(8).toString('hex');
      v.kanallar.whatsapp.aktif = Boolean(v.kanallar.whatsapp.phoneNumberId && v.kanallar.whatsapp.accessToken);
    }
    if (req.body?.homeAssistant && typeof req.body.homeAssistant === 'object') {
      const ha = req.body.homeAssistant;
      if (typeof ha.url === 'string') {
        const s = ha.url.trim();
        v.kanallar.homeAssistant.url = s && guvenliGenelUrl(s) ? s.replace(/\/+$/, '') : '';
      }
      if (typeof ha.token === 'string' && ha.token.trim()) v.kanallar.homeAssistant.token = ha.token.trim();
      v.kanallar.homeAssistant.aktif = Boolean(v.kanallar.homeAssistant.url && v.kanallar.homeAssistant.token);
    }
    hermesYaz(v);
    res.json({ ok: true, durum: temizDurum() });
  });

  r.post('/api/hermes/kanallar/test', async (_req, res) => {
    const gonderilen = await kanallaraGonder('⚡ Jarvis Mark VI · Kanal Testi', 'Tüm bağlı Hermes bildirim kanalları canlı ve hazır efendim!');
    if (!gonderilen.length) return res.status(400).json({ error: 'Hiçbir aktif kanal bulunamadı veya gönderim başarısız oldu.' });
    res.json({ ok: true, gonderilen });
  });

  r.get('/api/hermes/ha/durum', async (_req, res) => {
    const s = await homeAssistantDurum();
    if (!s.ok) return res.status(400).json(s);
    res.json(s);
  });

  r.post('/api/hermes/ha/servis', async (req, res) => {
    const domain = String(req.body?.domain || '').trim();
    const service = String(req.body?.service || '').trim();
    const entityId = String(req.body?.entityId || '').trim();
    if (!domain || !service || !entityId) return res.status(400).json({ error: 'domain, service ve entityId gerekli.' });
    const s = await homeAssistantServis(domain, service, entityId);
    if (!s.ok) return res.status(400).json(s);
    res.json(s);
  });

  // --- WhatsApp Cloud API 7/24 Webhook (Doğrulama + Gelen Mesaj) ---
  r.get('/api/whatsapp/webhook/:gizli', async (req, res) => {
    await bulutSahipYukle();
    const v = hermesOku();
    if (
      v.kanallar.whatsapp.gizli &&
      req.params.gizli === v.kanallar.whatsapp.gizli &&
      req.query['hub.verify_token'] === v.kanallar.whatsapp.verifyToken
    ) {
      return res.status(200).send(String(req.query['hub.challenge'] || ''));
    }
    return res.status(403).end();
  });

  r.post('/api/whatsapp/webhook/:gizli', async (req, res) => {
    try {
      await bulutSahipYukle();
      const v = hermesOku();
      const wa = v.kanallar.whatsapp;
      if (!wa.aktif || !wa.gizli || req.params.gizli !== wa.gizli) return res.status(403).end();
      const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
      const from = String(msg?.from || '').replace(/[^\d]/g, '');
      const text = String(msg?.text?.body || '').trim();
      if (!from || !text) return res.json({ ok: true });
      const izinli = wa.hedefNumara.replace(/[^\d]/g, '');
      if (izinli && from !== izinli) return res.json({ ok: true });
      const { temiz } = injectionTemizle(text);
      deps.pushMessage({ role: 'user', text: `💬 [WhatsApp] ${temiz}`, device: 'telefon', at: new Date().toISOString() });
      const yanit = await deps.soruSor(temiz);
      deps.pushMessage({ role: 'assistant', text: yanit, device: 'telefon', at: new Date().toISOString() });
      await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(wa.phoneNumberId)}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${wa.accessToken}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ messaging_product: 'whatsapp', to: from, type: 'text', text: { body: yanit.slice(0, 3900) } }),
      }).catch(() => {});
      void konusmadanOgren(temiz, yanit, deps.broadcast);
      return res.json({ ok: true });
    } catch {
      return res.json({ ok: true });
    }
  });

  // --- Telegram Bağlantı & Webhook ---
  r.post('/api/hermes/telegram/bagla', async (req, res) => {
    const token = String(req.body?.token || '');
    const izinliChatId = String(req.body?.izinliChatId || '');
    const sonuc = await telegramBagla(token, izinliChatId);
    if (!sonuc.ok) return res.status(400).json(sonuc);
    res.json({ ...sonuc, durum: temizDurum() });
  });

  r.post('/api/hermes/telegram/kopart', async (_req, res) => {
    await telegramKopart();
    res.json({ ok: true, durum: temizDurum() });
  });

  r.post('/api/hermes/telegram/test', async (_req, res) => {
    const v = hermesOku();
    if (!v.telegram.aktif || !v.telegram.token || !v.telegram.izinliChatId) {
      return res.status(400).json({ error: 'Önce Telegram botunu bağlayıp bota /start yazın.' });
    }
    const ok = await telegramMesajGonder(v.telegram.token, v.telegram.izinliChatId, '⚡ Jarvis Mark VI · Hermes Köprüsü canlı ve hazır efendim!');
    if (!ok) return res.status(502).json({ error: 'Telegram mesajı gönderilemedi.' });
    res.json({ ok: true });
  });

  // Cloud Run 7/24 Telegram Webhook (soğuk açılışta bile Firestore'u yükler!)
  r.post('/api/telegram/webhook/:gizli', async (req: Request, res: Response) => {
    try {
      await bulutSahipYukle();
      const v = hermesOku();
      const gelenGizli = String(req.params.gizli || '');
      if (!v.telegram.aktif || !v.telegram.gizli || gelenGizli !== v.telegram.gizli) {
        return res.status(403).json({ ok: false });
      }
      // Telegram'a hemen 200 dön ki tekrar yollamasın (Cloud Run'da yanıtı bitirip bekle)
      const msg = req.body?.message;
      const chatId = msg?.chat?.id ? String(msg.chat.id) : '';
      const rawText = String(msg?.text || '').trim();
      if (!chatId || !rawText) return res.json({ ok: true });

      // Sahip güvenlik kilidi (allowlist)
      if (!v.telegram.izinliChatId) {
        v.telegram.izinliChatId = chatId;
        hermesYaz(v);
      } else if (v.guvenlik.telegramKilidi && v.telegram.izinliChatId !== chatId) {
        await telegramMesajGonder(v.telegram.token, chatId, '🔒 Bu kişisel Jarvis Mark VI botu yalnızca sahibine açıktır.');
        return res.json({ ok: true });
      }

      v.telegram.sonMesajAt = new Date().toISOString();
      v.istatistik.telegramMesaji++;
      hermesYaz(v);

      const { temiz } = injectionTemizle(rawText);

      if (temiz === '/start') {
        await telegramMesajGonder(
          v.telegram.token,
          chatId,
          `⚡ Jarvis Mark VI · Hermes Köprüsü bağlandı efendim!\nSohbet ID kilitlendi: ${chatId}\n\nKomutlar:\n• Doğrudan istediğini sor (tablet hafızanla ortak!)\n• /arastir <konu> — 3 paralel alt ajanla derin analiz\n• /beceriler — Öğrenilen becerilerini gör\n• /otomasyon — Zamanlanmış görevlerini listele\n• /brifing — Anlık gündem & piyasa özeti`,
        );
        return res.json({ ok: true });
      }

      if (temiz === '/beceriler') {
        const liste = v.beceriler.filter(b => b.aktif).map((b, i) => `${i + 1}. ${b.ad} (${b.kaynak}, ${b.kullanim}×)`).join('\n') || 'Henüz beceri yok.';
        await telegramMesajGonder(v.telegram.token, chatId, `🧠 Aktif Becerilerin:\n\n${liste}`);
        return res.json({ ok: true });
      }

      if (temiz === '/otomasyon') {
        const liste = v.otomasyonlar.map((o, i) => `${i + 1}. ${o.aktif ? '🟢' : '⏸'} ${o.ad} (${o.tur === 'gunluk' ? `Her gün ${o.saat}` : `${o.aralikDk} dk`})`).join('\n') || 'Henüz otomasyon yok.';
        await telegramMesajGonder(v.telegram.token, chatId, `⏰ Zamanlanmış Otomasyonların:\n\n${liste}`);
        return res.json({ ok: true });
      }

      if (temiz.startsWith('/arastir ')) {
        const konu = temiz.slice(9).trim();
        await telegramMesajGonder(v.telegram.token, chatId, `🤖 3 paralel alt ajan "${konu}" üzerinde çalışmaya başladı…`);
        const kayit = await altAjanCalistir(konu);
        await telegramMesajGonder(v.telegram.token, chatId, `📊 Hermes Alt Ajan Raporu (${Math.round(kayit.sureMs / 1000)} sn)\n\n${kayit.rapor}`);
        return res.json({ ok: true });
      }

      const sorulacak = temiz === '/brifing' ? 'Kısa gündem, hava ve piyasa brifingi ver' : temiz;
      deps.pushMessage({ role: 'user', text: `📡 [Telegram] ${sorulacak}`, device: 'telefon', at: new Date().toISOString() });
      const yanit = await deps.soruSor(sorulacak);
      deps.pushMessage({ role: 'assistant', text: yanit, device: 'telefon', at: new Date().toISOString() });
      await telegramMesajGonder(v.telegram.token, chatId, yanit);
      void konusmadanOgren(sorulacak, yanit, deps.broadcast);
      void vaktiGelenleriCalistir(deps.broadcast).catch(() => {});
      return res.json({ ok: true });
    } catch (e) {
      console.warn('[telegram] webhook hatası:', e instanceof Error ? e.message : e);
      return res.json({ ok: true });
    }
  });

  return r;
}
