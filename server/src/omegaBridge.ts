// 🌉 J.A.R.V.I.S. OMEGA BRIDGE — Canlı Çift Yönlü Tercüman · AR 3B Ölçüm/Kat Planı
//   · Telegram/Discord/WhatsApp Köprüsü · Akıllı Bildirim Süzgeci · Evrensel Pano & Dosya Işınlama
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractJson } from './agent.js';
import { cihazKomutGonder } from './deviceHub.js';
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
} from './routellm.js';

const VERI_DIZIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const BRIDGE_DOSYA = path.join(VERI_DIZIN, 'omega_bridge.json');
const NOTIF_DOSYA = path.join(VERI_DIZIN, 'omega_notifs.json');
const CLIP_DOSYA = path.join(VERI_DIZIN, 'omega_clipboard.json');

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

async function fastLlm(messages: ChatMessage[], opts?: { maxTokens?: number; temp?: number; vision?: boolean }): Promise<string> {
  const base = opts?.vision ? (PHOTO_MODEL || CHAT_MODEL) : CHAT_MODEL;
  const adaylar = [base, ...yedekSohbetModelleri(PROVIDER, base)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));
  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: opts?.maxTokens ?? 450,
        temperature: opts?.temp ?? 0.2,
        reasoning_effort: 'minimal',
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
// #8 📐 KAMERA İLE 3B ÖLÇÜM & KAT PLANI TARAYICI
// ════════════════════════════════════════════════════════════════
export async function arOlcumVeKatPlani(opts: { imageBase64: string; referansCm?: number; not?: string }) {
  const ref = Math.max(5, Math.min(500, Number(opts.referansCm) || 30));
  if (MOCK) {
    return {
      ok: true,
      alanTahmini: '14.5 m² (3.8 m × 3.8 m)',
      nesneler: [
        { ad: 'Çalışma Masası', genislikCm: 140, derinlikCm: 70, x: 20, y: 15, w: 42, h: 22 },
        { ad: 'Koltuk / Sandalye', genislikCm: 65, derinlikCm: 65, x: 34, y: 42, w: 18, h: 18 },
      ],
      duzenOnerisi: 'Masayı doğal ışığı yandan alacak şekilde konumlandırmanız ergonomiyi %30 artırır efendim.',
      konusma: 'Oda ölçümleri ve kat planı krokisi hazırlandı efendim.',
    };
  }
  const clean = opts.imageBase64.replace(/^data:[^;]+;base64,/, '');
  const raw = await fastLlm([
    {
      role: 'system',
      content: `Sen J.A.R.V.I.S. AR Mekân Ölçüm & İç Mimari Analistisin. Fotoğraftaki oda, masa veya nesnelerin boyutlarını görsel referanslarla (standart kapı 200cm, masa yüksekliği 75cm, A4 29.7cm ve kullanıcının verdiği referans) tahmin et ve 0-100 yüzdelik koordinatlarda 2B kat planı çıkar.
SADECE geçerli JSON döndür:
{
  "alanTahmini": "Ör. ~12.4 m² (3.6 m × 3.4 m) veya Masa 140×70 cm",
  "nesneler": [
    { "ad": "Masa", "genislikCm": 140, "derinlikCm": 70, "x": 15, "y": 12, "w": 44, "h": 24 }
  ],
  "duzenOnerisi": "2-3 kısa ergonomik / estetik yerleşim önerisi.",
  "konusma": "1-2 kısa sesli Türkçe özet (efendim hitabıyla)."
}`,
    },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${clean}` } },
        { type: 'text', text: `Referans ölçek ipucu: ~${ref} cm. ${opts.not || 'Ana nesneleri ölç ve kat planı çıkar.'}` },
      ],
    },
  ], { maxTokens: 700, temp: 0.2, vision: true });

  const parsed = (extractJson(raw) || {}) as Record<string, any>;
  return {
    ok: true,
    alanTahmini: String(parsed.alanTahmini || 'Tahmini ölçüm tamamlandı'),
    nesneler: Array.isArray(parsed.nesneler) ? parsed.nesneler.slice(0, 8) : [],
    duzenOnerisi: String(parsed.duzenOnerisi || raw.slice(0, 260)),
    konusma: String(parsed.konusma || 'Ölçüm ve kat planı hazır efendim.'),
  };
}

// ════════════════════════════════════════════════════════════════
// #9 🌐 ANLIK ÇİFT YÖNLÜ TERCÜMAN (0-DÜŞÜNME ULTRA HIZLI)
// ════════════════════════════════════════════════════════════════
export async function anlikCevir(opts: { metin: string; kaynakDil: string; hedefDil: string }) {
  const t0 = Date.now();
  const metin = opts.metin.trim().slice(0, 800);
  if (!metin) throw new Error('Çevrilecek metin boş.');
  if (MOCK) {
    return { ok: true, ceviri: `[${opts.hedefDil}] ${metin}`, ms: Date.now() - t0 };
  }
  const ceviri = await fastLlm([
    {
      role: 'system',
      content: `Sen anlık canlı tercümansın. Verilen konuşmayı ${opts.kaynakDil} dilinden ${opts.hedefDil} diline doğal, akıcı, konuşma dilinde çevir. SADECE çeviriyi yaz, açıklama veya tırnak ekleme.`,
    },
    { role: 'user', content: metin },
  ], { maxTokens: 260, temp: 0.15 });
  return { ok: true, ceviri: ceviri.replace(/^["']|["']$/g, '').trim(), ms: Date.now() - t0 };
}

// ════════════════════════════════════════════════════════════════
// #13 💬 WHATSAPP / TELEGRAM / DISCORD KÖPRÜSÜ (OPENCLAW TARZI)
// ════════════════════════════════════════════════════════════════
export interface BridgeConfig {
  telegramToken?: string;
  telegramChatId?: string;
  discordWebhook?: string;
  whatsappTelefon?: string;
  sonMesajlar: { id: string; kanal: 'telegram' | 'discord' | 'whatsapp'; yon: 'giden' | 'gelen'; metin: string; tarih: string }[];
}

export function kopruAyarAl(): BridgeConfig {
  return readJson<BridgeConfig>(BRIDGE_DOSYA, { sonMesajlar: [] });
}

export function kopruAyarKaydet(patch: Partial<BridgeConfig>): BridgeConfig {
  const cur = kopruAyarAl();
  const next: BridgeConfig = {
    ...cur,
    ...(patch.telegramToken !== undefined ? { telegramToken: patch.telegramToken.trim() } : {}),
    ...(patch.telegramChatId !== undefined ? { telegramChatId: patch.telegramChatId.trim() } : {}),
    ...(patch.discordWebhook !== undefined ? { discordWebhook: patch.discordWebhook.trim() } : {}),
    ...(patch.whatsappTelefon !== undefined ? { whatsappTelefon: patch.whatsappTelefon.replace(/[^\d+]/g, '') } : {}),
  };
  writeJson(BRIDGE_DOSYA, next);
  return { ...next, telegramToken: next.telegramToken ? '••••' + next.telegramToken.slice(-6) : '' };
}

export async function kopruMesajGonder(opts: { kanal: 'telegram' | 'discord' | 'whatsapp'; metin: string }) {
  const cfg = kopruAyarAl();
  const metin = opts.metin.trim().slice(0, 1500);
  if (!metin) throw new Error('Mesaj boş.');
  let acikUrl = '';

  if (opts.kanal === 'telegram') {
    if (!cfg.telegramToken || !cfg.telegramChatId) throw new Error('Önce Telegram Bot Token ve Chat ID kaydedin.');
    const r = await fetch(`https://api.telegram.org/bot${encodeURIComponent(cfg.telegramToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: cfg.telegramChatId, text: `🤖 J.A.R.V.I.S.: ${metin}` }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`Telegram HTTP ${r.status}`);
  } else if (opts.kanal === 'discord') {
    if (!cfg.discordWebhook || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(cfg.discordWebhook)) {
      throw new Error('Geçerli bir Discord Webhook URL kaydedin.');
    }
    const r = await fetch(cfg.discordWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'J.A.R.V.I.S.', content: metin }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) throw new Error(`Discord HTTP ${r.status}`);
  } else {
    const tel = (cfg.whatsappTelefon || '').replace(/[^\d]/g, '');
    acikUrl = tel ? `https://wa.me/${tel}?text=${encodeURIComponent(metin)}` : `https://wa.me/?text=${encodeURIComponent(metin)}`;
  }

  cfg.sonMesajlar = [
    { id: `bm-${crypto.randomUUID().slice(0, 8)}`, kanal: opts.kanal, yon: 'giden' as const, metin, tarih: new Date().toISOString() },
    ...cfg.sonMesajlar,
  ].slice(0, 30);
  writeJson(BRIDGE_DOSYA, cfg);
  return { ok: true, acikUrl, sonMesajlar: cfg.sonMesajlar };
}

export async function kopruUzaktanKomutIsle(opts: { kanal: 'telegram' | 'discord' | 'whatsapp'; metin: string }) {
  const cfg = kopruAyarAl();
  const metin = opts.metin.trim().slice(0, 600);
  const low = metin.toLocaleLowerCase('tr');
  let aksiyon = 'AI Yanıtı';
  if (/telefonu\s+[çc]ald[ıi]r|telefonumu\s+bul/.test(low)) {
    cihazKomutGonder({ targetId: 'tip:telefon', fromId: 'bridge', fromAd: `Köprü (${opts.kanal})`, action: 'ring', payload: {} });
    aksiyon = 'Telefon Bulma Alarmı Gönderildi';
  } else if (/pc|bilgisayar/.test(low) && /kilitle|lock/.test(low)) {
    cihazKomutGonder({ targetId: 'tip:masaustu', fromId: 'bridge', fromAd: `Köprü (${opts.kanal})`, action: 'pc_action', payload: { cmd: 'lock' } });
    aksiyon = 'PC Kilit Komutu Gönderildi';
  }
  const yanit = MOCK
    ? `Köprü komutu (${opts.kanal}) alındı: "${metin}" → ${aksiyon}.`
    : await fastLlm([
        { role: 'system', content: 'Sen J.A.R.V.I.S. uzaktan mesajlaşma köprüsüsün. Kısa, net 1-2 Türkçe cümleyle yanıt ver.' },
        { role: 'user', content: `Kanal: ${opts.kanal} | Yapılan işlem: ${aksiyon} | Mesaj: ${metin}` },
      ], { maxTokens: 180 });

  cfg.sonMesajlar = [
    { id: `bm-${crypto.randomUUID().slice(0, 8)}`, kanal: opts.kanal, yon: 'giden' as const, metin: yanit, tarih: new Date().toISOString() },
    { id: `bm-${crypto.randomUUID().slice(0, 8)}`, kanal: opts.kanal, yon: 'gelen' as const, metin, tarih: new Date().toISOString() },
    ...cfg.sonMesajlar,
  ].slice(0, 30);
  writeJson(BRIDGE_DOSYA, cfg);
  return { ok: true, aksiyon, yanit, sonMesajlar: cfg.sonMesajlar };
}

// ════════════════════════════════════════════════════════════════
// #14 🔔 AKILLI BİLDİRİM SÜZGECİ & ÖNCELİK KALKANI
// ════════════════════════════════════════════════════════════════
export interface NotifItem {
  id: string;
  uygulama: string;
  baslik: string;
  icerik: string;
  oncelik: 'acil' | 'normal' | 'gereksiz';
  neden: string;
  tarih: string;
}

interface NotifStore {
  odakModu: boolean;
  kayitlar: NotifItem[];
}

export function bildirimDurumuAl(): NotifStore {
  return readJson<NotifStore>(NOTIF_DOSYA, {
    odakModu: false,
    kayitlar: [
      { id: 'n-1', uygulama: 'Banka', baslik: '3D Secure Kodu', icerik: 'Onay kodunuz: 482910', oncelik: 'acil', neden: 'Güvenlik / Finans doğrulaması', tarih: new Date().toISOString() },
      { id: 'n-2', uygulama: 'Alışveriş', baslik: 'Büyük İndirim!', icerik: 'Sepetindeki ürünlerde %15 fırsat', oncelik: 'gereksiz', neden: 'Pazarlama / Promosyon', tarih: new Date().toISOString() },
    ],
  });
}

export function bildirimOdakDegistir(odakModu: boolean): NotifStore {
  const s = bildirimDurumuAl();
  s.odakModu = odakModu;
  writeJson(NOTIF_DOSYA, s);
  return s;
}

export async function bildirimSiniflandir(opts: { uygulama: string; baslik: string; icerik: string }) {
  const s = bildirimDurumuAl();
  const tam = `${opts.uygulama} ${opts.baslik} ${opts.icerik}`.toLocaleLowerCase('tr');
  let oncelik: NotifItem['oncelik'] = 'normal';
  let neden = 'Standart bildirim';

  if (/(acil|kod|doğrulama|otp|banka|anne|baba|hastane|sınav|teslim|arama|kargo geldi|güvenlik)/i.test(tam)) {
    oncelik = 'acil';
    neden = 'Kritik kişi, güvenlik veya zaman hassasiyetli';
  } else if (/(indirim|kampanya|fırsat|kupon|sepet|beğendi|takip etti|önerilen|reklam|promosyon)/i.test(tam)) {
    oncelik = 'gereksiz';
    neden = 'Promosyon / düşük öncelikli sosyal bildirim';
  } else if (!MOCK) {
    try {
      const r = await fastLlm([
        { role: 'system', content: 'Bildirimi sınıflandır. SADECE JSON: {"oncelik":"acil|normal|gereksiz","neden":"max 6 kelime"}' },
        { role: 'user', content: `${opts.uygulama}: ${opts.baslik} — ${opts.icerik}` },
      ], { maxTokens: 80 });
      const j = extractJson(r) as any;
      if (j?.oncelik && ['acil', 'normal', 'gereksiz'].includes(j.oncelik)) {
        oncelik = j.oncelik;
        neden = String(j.neden || neden).slice(0, 60);
      }
    } catch {}
  }

  const item: NotifItem = {
    id: `n-${crypto.randomUUID().slice(0, 8)}`,
    uygulama: opts.uygulama.trim().slice(0, 40) || 'Sistem',
    baslik: opts.baslik.trim().slice(0, 80),
    icerik: opts.icerik.trim().slice(0, 240),
    oncelik,
    neden,
    tarih: new Date().toISOString(),
  };
  s.kayitlar = [item, ...s.kayitlar].slice(0, 40);
  writeJson(NOTIF_DOSYA, s);
  return { ok: true, item, durum: s };
}

export async function bildirimOzetOku() {
  const s = bildirimDurumuAl();
  const acil = s.kayitlar.filter(k => k.oncelik === 'acil');
  const normal = s.kayitlar.filter(k => k.oncelik === 'normal');
  const gereksiz = s.kayitlar.filter(k => k.oncelik === 'gereksiz');
  const ozet = acil.length
    ? `${acil.length} acil bildiriminiz var efendim: ${acil.slice(0, 2).map(a => `${a.uygulama} (${a.baslik})`).join(', ')}. Ayrıca ${normal.length} normal ve ${gereksiz.length} susturulan bildirim bekliyor.`
    : `Acil bildiriminiz yok efendim; ${normal.length} normal ve ${gereksiz.length} önemsiz bildirim süzüldü.`;
  return { ok: true, ozet, sayilar: { acil: acil.length, normal: normal.length, gereksiz: gereksiz.length } };
}

// ════════════════════════════════════════════════════════════════
// #15 📋 EVRENSEL AKILLI PANO & DOSYA IŞINLAMA (TABLET ↔ TELEFON ↔ PC)
// ════════════════════════════════════════════════════════════════
export interface ClipItem {
  id: string;
  tur: 'metin' | 'kod' | 'link' | 'dosya';
  baslik: string;
  icerik: string;
  dosyaAdi?: string;
  mime?: string;
  kaynakCihaz: string;
  tarih: string;
}

export function panoyuAl(): ClipItem[] {
  return readJson<ClipItem[]>(CLIP_DOSYA, []);
}

export function panoyaEkle(opts: {
  tur?: ClipItem['tur'];
  baslik?: string;
  icerik: string;
  dosyaAdi?: string;
  mime?: string;
  kaynakCihaz?: string;
}): ClipItem[] {
  const icerik = String(opts.icerik || '').slice(0, 1_500_000);
  if (!icerik.trim()) throw new Error('Pano içeriği boş.');
  const autoTur: ClipItem['tur'] = opts.tur
    || (/^data:/.test(icerik) ? 'dosya' : /^https?:\/\//i.test(icerik.trim()) ? 'link' : /[{};()=>]/.test(icerik) ? 'kod' : 'metin');
  const item: ClipItem = {
    id: `clip-${crypto.randomUUID().slice(0, 8)}`,
    tur: autoTur,
    baslik: (opts.baslik || opts.dosyaAdi || icerik.slice(0, 48).replace(/\s+/g, ' ')).trim(),
    icerik,
    ...(opts.dosyaAdi ? { dosyaAdi: opts.dosyaAdi } : {}),
    ...(opts.mime ? { mime: opts.mime } : {}),
    kaynakCihaz: opts.kaynakCihaz || 'tablet',
    tarih: new Date().toISOString(),
  };
  const next = [item, ...panoyuAl()].slice(0, 30);
  writeJson(CLIP_DOSYA, next);
  return next;
}

export function panodanSil(id: string): ClipItem[] {
  const next = panoyuAl().filter(c => c.id !== id);
  writeJson(CLIP_DOSYA, next);
  return next;
}

export async function panoAiIslem(opts: { icerik: string; islem: 'cevir' | 'ozetle' | 'gorev' | 'acikla' }) {
  const map: Record<string, string> = {
    cevir: 'Bu metni doğal Türkçe veya İngilizceye (hangisi değilse diğerine) çevir.',
    ozetle: 'Bu metni 2-3 maddede ultra kısa özetle.',
    gorev: 'Bu metinden uygulanabilir net görev maddeleri çıkar.',
    acikla: 'Bu kod veya teknik metnin ne yaptığını sade Türkçe ile açıkla.',
  };
  if (MOCK) return { ok: true, sonuc: `[Demo ${opts.islem}] ${opts.icerik.slice(0, 120)}` };
  const sonuc = await fastLlm([
    { role: 'system', content: 'Sen J.A.R.V.I.S. Akıllı Pano asistanısın. Net, doğrudan ve kısa Türkçe yanıt ver.' },
    { role: 'user', content: `${map[opts.islem] || map.ozetle}\n\n${opts.icerik.slice(0, 4000)}` },
  ], { maxTokens: 450 });
  return { ok: true, sonuc };
}
