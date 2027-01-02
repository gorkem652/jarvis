import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runJarvis } from './agent.js';
import { setTabletKontrolYayinci } from './tools.js';
import { BRIEF_OPENING, BRIEF_TRIGGER } from './brief.js';
import { buildDashboard, getMarkets, getWeatherForCity } from './dashboard.js';
import { getNews } from './news.js';
import { gorselBulVeyaUret, IMG_DIR } from './imagegen.js';
import { beyinYukle, CHAT_MODEL, KAYNAK, MOCK, PROVIDER, VISION_MODEL } from './routellm.js';
import { hitapDuzelt, sttVar, transcribe, STT_MODEL } from './stt.js';
import { beyinRouter } from './beyin.js';
import { gokNote, gokRouter, initGok, setGokRequest, type GokBaglam } from './gok.js';
import { bekciRouter, initBekci } from './bekci/index.js';
import { baslat as toplantiBaslat, initToplanti, otomatikTartisma, toplantiBeyinDegisti, toplantiRouter } from './toplanti/index.js';
import { initSahne, sahneRouter } from './sahne/index.js';
import { initUltron, ultronRouter } from './ultron/index.js';
import {
  BROWSER, DEFAULT_RATE, clampRate, defaultVoice, isRoutedModel, loadCatalog, preview, providerVoices, synthesize, ttsEnabled, voiceId, warmOpening,
  type VoiceSel,
} from './tts.js';
import { knownImageUrls, type PhotoMode } from './photos.js';
import { DEFAULT_WAKE, greetingPeriod, health, mergeWake, type WakeConfig } from './wake.js';
import { addMemory, getMemory, getProfile, removeMemory, saveProfile } from './profile.js';
import { markBlocked } from './youtube.js';
import { CAMERA_ENABLED, cameraRouter, initCameras, onClientClosed } from './camera.js';
import { control, homeState, initHome, type DeviceId, type HomeAction } from './home.js';
import { initPc, pcRouter } from './pc.js';
import { initLibrary, libraryRouter } from './library.js';
import { libraryPartsRouter } from './libraryParts.js';
import { initLab, labNote, setLabRequest } from './lab.js';
import { initNewsCenter, newsCenterRouter } from './newsCenter.js';
import { advisorRouter, initAdvisor, kitapSohbetiNotu } from './bookAdvisor.js';
import { ELEVEN_MODEL, ELEVEN_MODEL_LABEL, elevenReady, elevenUsage, elevenVoices, isEleven } from './eleven.js';
import type { Device, StoredMessage } from './types.js';
import { GucDenetleyici, HizSiniri, OnayTakibi, type GucEylem, type GucOlay } from './guc.js';
import { OlayTamponu } from './olaylar.js';
import { ekranAnahtariGecerli, ekraniDogrula } from './ekranDogrula.js';
import { gundemCalisiyor, gundemDedektifi, gundemDurdur, viralAvi } from './gundem/akis.js';
import { atolyeRouter, initAtolye } from './atolye/index.js';
import { ekstralarRouter } from './ekstralar.js';
import { sunumRouter } from './sunum.js';
import { yuzlerRouter } from './yuzler.js';
import { tahtaCoz, tahtaSorusuMu } from './tahtaCoz.js';
import { ekranAjanLogAl, ekranCanliCevirVeYorumla, ekranEylemiPlanla, lensAnaliz } from './ekranKontrol.js';
import { agirAracGerekliMi, canliGorusAnaliz, hizliAsistanYanit, visorTara, type VisorMode } from './visorScan.js';
import { radarGetir } from './radar.js';
import { cizimiCanlandir, type SketchTarget } from './starkSketch.js';
import { gorevleriListele, otonomGorevCalistir } from './missionControl.js';
import { veriAnalizEt } from './dataLab.js';
import {
  ekosistemAyarKaydet,
  ekosistemGenelDurum,
  githubDurumAl,
  mailOku,
  mailTaslakUret,
  takvimAkilliPlanla,
  takvimEtkinlikEkle,
  takvimEtkinlikSil,
  takvimGetir,
} from './ecosystem.js';
import {
  studioGithubaAt,
  studioHataOnar,
  studioProjeSil,
  studioProjeUret,
  studioProjeleriListele,
  type StudioMode,
} from './codeStudio.js';
import { beyinAgiGetir, beyinNotEkle, beyinNotSil, beyinSorgula } from './brainGraph.js';
import { kalkanAnalizEt } from './shield.js';
import {
  cihazHeartbeat,
  cihazKomutAl,
  cihazKomutGonder,
  cihazSonucKaydet,
  cihazlariListele,
  initDeviceHub,
  iotCihazEkle,
  iotCihazSil,
  iotCihazTetikle,
  pcAgentScriptUret,
  type HubDeviceType,
  type RemoteAction,
} from './deviceHub.js';
import {
  bilimselHesapla,
  cadListele,
  cadParcaTasarla,
  cadSil,
  githubVeYoutubeArastir,
  proaktifOneriUret,
  youtubeVideoOzetle,
} from './mark9Engine.js';
import {
  beceriDurumDegistir,
  beceriEkle,
  beceriGithubdanYukle,
  beceriSil,
  becerileriAl,
  duplexSesTuru,
  genUiListele,
  genUiSil,
  generativeUiUret,
  otonomWebAjaniCalistir,
} from './mark10Apex.js';
import {
  belgeEkle,
  belgeSil,
  belgeleriListele,
  belgelereSor,
  canliOrtakCizimAnaliz,
  karakterOdasiKonus,
  lifeOsKayitEkle,
  lifeOsOzetUret,
  mcpAracCagir,
  mcpSunucuEkleVeKesfet,
  mcpSunucuSil,
  mcpSunuculariAl,
  oyun3BUret,
  personaDurumDegistir,
  personaEkle,
  personaSil,
  personalariAl,
  sosyalNabizTara,
  youtubeVideoQuiz,
} from './omegaCore.js';
import {
  anlikCevir,
  arOlcumVeKatPlani,
  bildirimDurumuAl,
  bildirimOdakDegistir,
  bildirimOzetOku,
  bildirimSiniflandir,
  kopruAyarAl,
  kopruAyarKaydet,
  kopruMesajGonder,
  kopruUzaktanKomutIsle,
  panoAiIslem,
  panodanSil,
  panoyaEkle,
  panoyuAl,
} from './omegaBridge.js';
import {
  initSentinels,
  kocKarnesiUret,
  kocTuru,
  nobetciEkle,
  nobetciListele,
  nobetciSil,
  nobetcileriTara,
  starkBrifingUret,
  videoSenaryoUret,
  type CoachMode,
  type SentinelType,
} from './mark7Suite.js';
import {
  aiKonseyCalistir,
  dunyaBolgeBrifingi,
  dunyaCanliVeri,
  sanatEskizRender,
  zamanMakinesiBaslat,
  zamanMakinesiSohbet,
} from './mark8World.js';
import {
  akisCalistir,
  akisKaydet,
  akisSil,
  akislariListele,
  antrenmanEkle,
  finansDurumAl,
  finansHedefKaydet,
  finansIslemEkle,
  finansIslemSil,
  finansVarlikEkle,
  finansVarlikSil,
  saglikDurumAl,
  seyahatPlanla,
  sozlesmeAnalizEt,
  toplantiNotuUret,
  uptimeKontrol,
  yemekAnalizVeEkle,
} from './mark8Life.js';
import {
  dersDurum,
  dersSetiSil,
  dersSetiUret,
  kartDegerlendir,
  makroCalistir,
  makroKaydet,
  makrolariListele,
  makroSil,
  podcastAl,
  podcastListele,
  podcastParcaSesi,
  podcastSil,
  podcastTamMp3,
  podcastUret,
  soruCevapKaydet,
  zihinDaliGenislet,
  zihinHaritasiUret,
  zihinListele,
  zihinSil,
} from './mark6.js';
import { altAjanCalistir, hermesRouter, konusmadanOgren } from './hermes.js';
import { BULUT_MODU, bulutBaslat, bulutDurumYaniti, bulutEslestirmeYaniti, bulutOturumKapat, bulutOturumKur, bulutUygulamaKontrol, bulutUygulamaOturum, bulutYetkiKontrol } from './bulut.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || '';
const DATA_FILE = path.join(__dirname, '..', 'data', 'state.json');
const DEVICES: Device[] = ['masaustu', 'tablet', 'telefon'];

// ---------- Kalıcı durum (tek konuşma, tüm cihazlarda ortak) ----------
interface State {
  messages: StoredMessage[];
  photoMode: PhotoMode;
  /** Ekran: mark1 (sade) · mark2 (yoğun HUD); tüm cihazlarda ortak */
  ui?: 'mark1' | 'mark2';
  lastClient: string | null;
  lastDevice: Device | null;
  /** Seslendiren: Ayarlar'dan seçilir, tüm cihazlarda ortak. .env yalnızca varsayılan. */
  voice?: VoiceSel;
  /** "Jarvis efekti": sahne geçiş sesi */
  sfx?: boolean;
  /** İki alkışla uyanma ayarları (tüm cihazlarda ortak) */
  wake?: WakeConfig;
}
function loadState(): State {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return { messages: [], photoMode: 'haber', lastClient: null, lastDevice: null };
  }
}
const state = loadState();
function saveState() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify({ ...state, messages: state.messages.slice(-100) }, null, 2));
}

// ---------- Ses seçimi ----------
{ const w = defaultVoice().warning; if (w) console.warn(`[tts] UYARI: ${w}`); }
/**
 * Seçili ses şu anki beyinde çalışır mı? Tarayıcı sesi ve ElevenLabs her zaman; sağlayıcı sesi yalnızca o sağlayıcı
 * seslendirme sunuyorsa ve ses onun listesindeyse (Gemini'ye geçince eski gpt-audio sesi cümleleri sessiz bırakmasın).
 */
function validVoice(v: VoiceSel | undefined): v is VoiceSel {
  if (!v || typeof v.model !== 'string' || typeof v.voice !== 'string') return false;
  if (v.model === BROWSER) return MOCK || PROVIDER.tts !== 'gemini-tts';
  // ElevenLabs: anahtar varsa ve ses kimliği biçimi doğruysa (sesler hesaptan gelir, npm run voices'tan değil)
  if (isEleven(v.model)) return elevenReady() && /^[A-Za-z0-9]{8,40}$/.test(v.voice);
  if (isRoutedModel(v.model) || MOCK || !PROVIDER.tts) return false;
  if (PROVIDER.tts === 'gemini-tts') return /^gemini-.*tts/i.test(v.model) && (PROVIDER.sesler ?? []).includes(v.voice);
  const list = providerVoices();
  // Abacus'ta katalog hiç ölçülmediyse (npm run voices) .env'deki ses kabul edilir
  return (PROVIDER.tts === 'chat-audio' && !list.length) || list.some(c => c.model === v.model && c.voice === v.voice);
}
if (state.voice && !validVoice(state.voice)) console.warn(`[tts] Kayıtlı ses bu beyinde yok (${voiceId(state.voice)}); varsayılan ses kullanılıyor.`);
/** Kayıtlı ses silinmez: başka beyne geçip dönünce seçim geri gelir. */
const currentVoice = (): VoiceSel => (validVoice(state.voice) ? state.voice : defaultVoice().sel);
const sfx = () => state.sfx ?? true;
const wakeCfg = (): WakeConfig => mergeWake(DEFAULT_WAKE, state.wake ?? {});

/** Karşılama cümleleri seçili sesle önceden üretilip diske yazılır: uyanışta ağ beklemeden çalsın. */
function warmGreetings(v: VoiceSel = currentVoice()) {
  if (!ttsEnabled(v) || PROVIDER.tts === 'gemini-tts') return;
  const g = wakeCfg().greetings;
  for (const [period, text] of Object.entries(g)) {
    synthesize(text, v, `karşılama (${period})`, true).catch(() => {});
  }
}

// ---------- SSE: cihazlar arası anlık senkron ----------
/** role 'camera': Jarvis'in gözü olan cihaz (eski iPhone); ekran cihazı sayılmaz (presence, karşılama vb.) */
interface Client { id: string; device: Device; role: 'screen' | 'camera'; res: Response }
interface PollClient { id: string; device: Device; role: 'screen' | 'camera'; at: number }
const clients = new Map<string, Client>();
const pollClients = new Map<string, PollClient>();
const POLL_TTL_MS = 15_000;
function temizlePoll() {
  const t = Date.now();
  let silindi = false;
  for (const [k, v] of pollClients) {
    if (t - v.at > POLL_TTL_MS) {
      pollClients.delete(k);
      onClientClosed(k);
      silindi = true;
    }
  }
  if (silindi) broadcast({ type: 'presence', online: presence() });
}
setInterval(temizlePoll, 8000).unref?.();

/** Olaylar kimlikli gönderilir; önemli olanlar (uyanış, uyku, güç) yeniden bağlanan istemciye tekrar gönderilir */
const olayTamponu = new OlayTamponu();
function broadcast(event: object) {
  const data = olayTamponu.ekle(event as { type?: string });
  for (const c of clients.values()) c.res.write(data);
}
/** Yalnızca tek bir istemciye (WebRTC sinyali, kamera komutları) */
function sendTo(clientId: string, event: object): boolean {
  const c = clients.get(clientId);
  if (c) {
    c.res.write(`data: ${JSON.stringify(event)}\n\n`);
    return true;
  }
  if (pollClients.has(clientId)) {
    olayTamponu.hedefeEkle(clientId, event);
    return true;
  }
  return false;
}
function presence() {
  const t = Date.now();
  return DEVICES.filter(d =>
    [...clients.values()].some(c => c.device === d && c.role === 'screen') ||
    [...pollClients.values()].some(c => t - c.at <= POLL_TTL_MS && c.device === d && c.role === 'screen'),
  );
}
initCameras({ broadcast, sendTo });
initHome(broadcast);
initDeviceHub(broadcast);
initPc(broadcast);
initLab(broadcast);
initGok(broadcast);
initBekci(broadcast);
initToplanti(broadcast, { jarvisSes: () => currentVoice() });
initSahne(broadcast, { jarvisSes: () => currentVoice() });
initUltron({ jarvisSes: () => currentVoice(), broadcast });
initNewsCenter(broadcast);
initAdvisor(broadcast);
initLibrary(broadcast);
initAtolye(broadcast);
setTabletKontrolYayinci(broadcast);
bulutBaslat({
  beyinYenile: () => {
    beyinYukle();
    toplantiBeyinDegisti();
  },
  durumYenile: () => {
    Object.assign(state, loadState());
  },
});

const app = express();
app.use(express.json({ limit: '20mb' })); // kamera fotoğrafı + PDF yükleme (Podcast & Ders Koçu)

app.get('/api/bulut/durum', (_req, res) => res.json(bulutDurumYaniti()));
app.post('/api/bulut/oturum', bulutOturumKur);
app.post('/api/bulut/cikis', bulutOturumKapat);
app.post('/api/bulut/uygulama-oturum', bulutUygulamaOturum);
app.get('/api/bulut/uygulama-kontrol', bulutUygulamaKontrol);
app.use('/api', bulutYetkiKontrol);

// İsteğe bağlı erişim koruması (tünel/deploy için önerilir)
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (!ACCESS_TOKEN) return next();
  if (req.path === '/bulut/durum') return next();
  const t = req.header('x-jarvis-token') || (req.query.token as string);
  if (t === ACCESS_TOKEN) return next();
  // Jarvis Ekran (Mac uygulaması, ⌥⌘J): yalnızca ekran doğrulamayı tetikleyebilir, kendi anahtarıyla
  if (req.path === '/ekran/dogrula' && ekranAnahtariGecerli(req.header('x-jarvis-ekran'))) return next();
  res.status(401).json({ error: 'yetkisiz' });
});

const asDevice = (d: unknown): Device => (DEVICES.includes(d as Device) ? (d as Device) : 'masaustu');

app.get('/api/events', (req, res) => {
  const id = String(req.query.client || Math.random());
  const device = asDevice(req.query.device);
  const role = req.query.role === 'camera' ? 'camera' : 'screen';
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n: bağlandı\n\n');
  // Kopup yeniden bağlanan istemci: son gördüğü kimlikten sonraki önemli olaylar (kaçırılan uyanış/uyku) tekrar gönderilir
  const hamSon = Number(req.header('last-event-id') || req.query.son || 0);
  const sonId = hamSon > olayTamponu.sonId ? 0 : hamSon;
  for (const veri of olayTamponu.sonrakiler(sonId)) res.write(veri);
  clients.set(id, { id, device, role, res });
  broadcast({ type: 'presence', online: presence() });
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(ping);
    // Aynı istemci yeniden bağlandıysa eski bağlantının kapanışı yenisini silmesin
    if (clients.get(id)?.res !== res) return;
    clients.delete(id);
    onClientClosed(id);
    broadcast({ type: 'presence', online: presence() });
  });
});

// Akışlı (SSE) yanıt desteklemeyen önizleme ortamları için kesintisiz JSON yoklama ucu
app.get('/api/events/poll', (req, res) => {
  const id = String(req.query.client || 'anon');
  const device = asDevice(req.query.device);
  const role = req.query.role === 'camera' ? 'camera' : 'screen';
  const son = Number(req.query.son ?? -1);
  const yeniMi = !pollClients.has(id);
  pollClients.set(id, { id, device, role, at: Date.now() });
  if (yeniMi) broadcast({ type: 'presence', online: presence() });
  res.setHeader('Cache-Control', 'no-store');
  if (son < 0) {
    return res.json({ sonId: olayTamponu.sonId, olaylar: [{ type: 'presence', online: presence() }] });
  }
  return res.json(olayTamponu.poll(son, id));
});

const uiMode = () => state.ui ?? 'mark2';
const settingsEvent = () => ({ type: 'settings', photoMode: state.photoMode, voice: currentVoice(), sfx: sfx(), wake: wakeCfg(), ui: uiMode() });

app.get('/api/state', (_req, res) => {
  res.json({
    messages: state.messages.slice(-50),
    photoMode: state.photoMode,
    lastDevice: state.lastDevice,
    tts: ttsEnabled(currentVoice()),
    voice: currentVoice(),
    sfx: sfx(),
    wake: wakeCfg(),
    ui: uiMode(),
    camera: { enabled: CAMERA_ENABLED, vision: VISION_MODEL },
    // Sunucuda ses tanıma yoksa istemci doğrudan tarayıcının ses tanımasını kullanır
    stt: sttVar(),
    beyin: { saglayici: PROVIDER.id, ad: PROVIDER.ad, kaynak: KAYNAK },
    // El Kontrolü yüz HUD etiketi ("AD · TANINDI"); ad repoda değil .env'de
    userName: process.env.USER_NAME || '',
    mock: MOCK,
    model: CHAT_MODEL,
    online: presence(),
  });
});

// ---------- Sabah panosu ----------
const lastModel = () => [...state.messages].reverse().find(m => m.reply?.model)?.reply?.model ?? CHAT_MODEL;
const dashboard = () => buildDashboard({ devices: presence(), model: lastModel() });

app.get('/api/dashboard', async (_req, res) => {
  try {
    res.json(await dashboard());
  } catch (e: any) {
    console.error('Pano hatası:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

// 5 dakikada bir tüm açık cihazlara taze pano (kaynakların kendi önbellekleri 10 dk).
setInterval(() => {
  if (!clients.size && !pollClients.size) return;
  dashboard()
    .then(data => broadcast({ type: 'dashboard', data }))
    .catch(e => console.warn('Pano yayınlanamadı:', e));
}, 5 * 60_000).unref();
if (!BULUT_MODU) setTimeout(() => { void dashboard().catch(() => {}); }, 1500).unref();

// ---------- Seslendiren ----------
app.get('/api/voices', async (_req, res) => {
  const list = providerVoices().map(({ id, model, voice, label, provider, f0, wpm }) => ({
    id, model, voice, label, provider, wpm,
    f0: f0?.length ? Math.round(f0.reduce((a, b) => a + b, 0) / f0.length) : null,
  }));
  // ElevenLabs hesabındaki sesler (anahtar varsa)
  const [eleven, usage] = await Promise.all([elevenVoices(), elevenUsage()]);
  const elevenList = eleven.map(v => ({
    id: `${ELEVEN_MODEL}:${v.voice_id}`,
    model: ELEVEN_MODEL,
    voice: v.voice_id,
    label: `${v.name.split(/\s+[-–]\s+/)[0]} · ${ELEVEN_MODEL_LABEL[ELEVEN_MODEL] ?? ELEVEN_MODEL}`,
    provider: 'ElevenLabs',
    wpm: null,
    f0: null,
  }));
  res.json({ voices: [...elevenList, ...list], current: currentVoice(), tested: loadCatalog().length, eleven: usage });
});

app.get('/api/voices/preview', async (req, res) => {
  const [model, voice] = String(req.query.id || '').split(':');
  const sel = { model, voice, speed: DEFAULT_RATE };
  if (!model || !voice || model === BROWSER || !validVoice(sel)) return res.status(400).json({ error: 'geçersiz ses' });
  const s = await preview(sel).catch(() => null);
  if (!s) return res.status(502).json({ error: 'önizleme üretilemedi' });
  res.setHeader('Content-Type', s.mime);
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.end(s.buf);
});

app.post('/api/settings', (req, res) => {
  if (req.body.photoMode === 'haber' || req.body.photoMode === 'video') state.photoMode = req.body.photoMode;
  if (typeof req.body.sfx === 'boolean') state.sfx = req.body.sfx;
  if (req.body.ui === 'mark1' || req.body.ui === 'mark2') state.ui = req.body.ui;
  if (req.body.voice) {
    const v = req.body.voice;
    const sel: VoiceSel = { model: String(v.model ?? ''), voice: String(v.voice ?? ''), speed: clampRate(Number(v.speed ?? currentVoice().speed)) };
    if (!validVoice(sel)) return res.status(400).json({ error: 'Bu ses doğrulanmış listede yok (npm run voices)' });
    const changed = voiceId(sel) !== voiceId(currentVoice());
    state.voice = sel;
    console.log(`[tts] seslendiren: ${voiceId(sel)} · hız ${sel.speed}${changed ? ' (yeni cevaptan itibaren)' : ''}`);
    if (changed) {
      warmOpening(sel).catch(() => {});
      warmGreetings(sel);
    }
  }
  if (req.body.wake) {
    const before = JSON.stringify(wakeCfg().greetings);
    state.wake = mergeWake(wakeCfg(), req.body.wake);
    gucUykuAyari();
    if (JSON.stringify(state.wake.greetings) !== before) warmGreetings();
  }
  saveState();
  broadcast(settingsEvent());
  res.json({ ok: true, voice: currentVoice(), sfx: sfx() });
});

// ---------- Kamera cihazları (WebRTC sinyali, aralıklı kare, kameraya_bak) ----------
app.use(cameraRouter());

// ---------- Beyin (sağlayıcı + anahtar; Ayarlar → Beyin) ----------
app.use(gokRouter());
app.use(bekciRouter());
app.use(toplantiRouter());
app.use(sahneRouter());
app.use(ultronRouter());
app.use(beyinRouter({
  korumali: !!ACCESS_TOKEN || BULUT_MODU,
  degisti: () => {
    const v = currentVoice();
    console.log(`[tts] seslendiren: ${voiceId(v)}`);
    if (ttsEnabled(v)) { warmOpening(v).catch(() => {}); warmGreetings(v); }
    toplantiBeyinDegisti();
    broadcast({ type: 'beyin' });
    broadcast(settingsEvent());
  },
}));

// ---------- Kitaplık (El Kontrolü: raf haritası, kapak, özet, notlar) ----------
app.use(advisorRouter());
app.use(libraryPartsRouter());
app.use(libraryRouter());
app.use(newsCenterRouter(() => state.photoMode));

// ---------- Akıllı ev & Bilgisayar kontrolü ----------
app.use(pcRouter());
app.get('/api/home', (_req, res) => res.json(homeState()));
app.post('/api/home/:id', (req, res) => {
  const r = control(req.params.id as DeviceId, req.body as HomeAction);
  if ('hata' in r) return res.status(400).json({ error: r.hata });
  res.json(homeState());
});

// ---------- Profil (Hakkımda) ve hafıza ----------
app.get('/api/profile', (_req, res) => res.json({ profile: getProfile(), memory: getMemory() }));
app.post('/api/profile', (req, res) => {
  if (typeof req.body?.text !== 'string' || !req.body.text.trim()) return res.status(400).json({ error: 'tanıtım boş olamaz' });
  const p = saveProfile(req.body.text);
  console.log(`[profil] güncellendi · ${p.text.length} karakter`);
  res.json({ profile: p });
});
app.post('/api/memory', (req, res) => {
  const item = addMemory(String(req.body?.text ?? ''));
  if (!item) return res.status(400).json({ error: 'not boş ya da zaten var' });
  console.log(`[hafıza] elle eklendi [${item.id}] ${item.text}`);
  res.json({ item, memory: getMemory() });
});
app.delete('/api/memory/:id', (req, res) => {
  const item = removeMemory(req.params.id);
  if (!item) return res.status(404).json({ error: 'not bulunamadı' });
  console.log(`[hafıza] elle silindi [${item.id}] ${item.text}`);
  res.json({ memory: getMemory() });
});

// Oynatıcı "sahibi bu sitede oynatılmasını engelledi" dedi (oEmbed bunu göremiyor; ör. LaLiga): bir daha önerilmesin
app.post('/api/video-blocked', (req, res) => {
  const id = String(req.body?.id ?? '');
  markBlocked(id);
  console.log(`[youtube] Jarvis içinde oynamıyor (kod ${req.body?.code ?? '?'}): ${id}`);
  res.json({ ok: true });
});

// ---------- İki alkışla uyanma ----------
// Saat senkronu: istemci gidiş-dönüş süresinin yarısını düşerek sunucu saatine göre ofsetini hesaplar.
app.get('/api/time', (_req, res) => res.json({ now: Date.now() }));

// Açılış sekansındaki sistem kontrolleri: hepsi gerçek ölçüm.
app.get('/api/health', async (_req, res) => res.json(await health(presence())));

// Dinleyici cihaz çift alkışı duydu → tüm cihazlar "dikkat" (ya da süre doldu → geri uykuya)
app.post('/api/attention', (req, res) => {
  const end = req.body?.end === true;
  console.log(`[uyanış] ${end ? 'dikkat bitti' : 'çift alkış → dikkat'}${req.body?.heard ? ` · duyulan: "${String(req.body.heard).slice(0, 60)}"` : ''}`);
  broadcast(end ? { type: 'attention_end' } : { type: 'attention', ms: 4000, by: asDevice(req.body?.device) });
  res.json({ ok: true });
});

// Uyanış: tüm cihazlar açılış sekansını aynı anda (sunucu zamanı + 350 ms) başlatır.
/** Sabah özeti günde bir kez: günün ilk, öğleden önceki uyanışında */
let sabahGunu = '';
/** Uyanışı yayınlar (tüm cihazlar aynı anda); ek alanlar (uzaktan güç kimliği, hedef cihaz) olaya eklenir */
function uyanisYayinla(via: string, heard?: string, ek: Record<string, unknown> = {}) {
  const cfg = wakeCfg();
  const gun = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const saat = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hour12: false }));
  const sabah = !!cfg.sabahOzeti && sabahGunu !== gun && saat < 13;
  if (sabah) sabahGunu = gun;
  const period = greetingPeriod();
  const at = Date.now() + 350;
  console.log(`[uyanış] ${via} · sekans ${new Date(at).toISOString().slice(11, 23)} · karşılama (${period}) ${cfg.greeter} cihazından${heard ? ` · duyulan: "${heard.slice(0, 60)}"` : ''}`);
  broadcast({ type: 'wake', at, greeting: { period, text: cfg.greetings[period] }, greeter: cfg.greeter, brief: cfg.briefOnWake && !sabah, sabah, voice: currentVoice(), via, ...ek });
  return at;
}
app.post('/api/wake', (req, res) => {
  const at = uyanisYayinla(String(req.body?.via || 'test'), req.body?.heard ? String(req.body.heard) : undefined);
  res.json({ ok: true, at });
});

// ---------- Uzaktan Güç: tabletten sesle masaüstünün ekranını kapat / aç (guc.ts) ----------
const guc = new GucDenetleyici();
let kapakKapali = false;
const gucCfg = () => wakeCfg().uzaktanGuc;
const gucOlay = (o: Omit<GucOlay, 'type'>) => broadcast({ type: 'guc-durum', ...o });
const onayTakibi = new OnayTakibi(
  o => broadcast(o),
  () => kapakKapali ? "Mac'in kapağı kapalı"
    : !presence().includes(gucCfg().hedef) ? 'Masaüstündeki Jarvis sayfası bağlı değil (sayfa kapalı ya da ağ kopuk)'
    : 'Ekran uyandı ama Jarvis sayfası görünür değil (kilit ekranı ya da başka bir pencere önde olabilir)',
);
const gucSinir = new HizSiniri(10, 60_000);
/** Sistem uykusu engeli yalnızca Uzaktan güç açıkken (kapalıyken Mac normal uyusun) */
function gucUykuAyari() {
  if (!guc.destekli) return;
  if (gucCfg().acik) guc.uykuyuEngelle(); else guc.uykuEngeliKaldir();
}
if (!guc.destekli) console.log(`[guc] devre dışı: ${guc.nedenDevreDisi}`);
gucUykuAyari();
process.on('exit', () => guc.kapat());
for (const sinyal of ['SIGINT', 'SIGTERM'] as const) process.once(sinyal, () => { guc.kapat(); process.exit(0); });

app.post('/api/guc', async (req, res) => {
  const eylem = req.body?.eylem as GucEylem;
  const kaynak = asDevice(req.body?.kaynak);
  if (eylem !== 'ac' && eylem !== 'kapat') return res.status(400).json({ error: "eylem 'ac' ya da 'kapat' olmalı" });
  if (!gucSinir.izinVer()) return res.status(429).json({ error: 'Çok sık: dakikada en fazla 10 komut' });
  if (!guc.destekli) return res.status(501).json({ error: guc.nedenDevreDisi });
  if (!gucCfg().acik) return res.status(403).json({ error: 'Uzaktan güç kapalı (Ayarlar → Uyanış → Uzaktan güç)' });
  const id = Math.random().toString(36).slice(2, 10);
  const hedef = gucCfg().hedef;
  const t0 = Date.now();
  if (eylem === 'kapat') {
    console.log(`[guc] kapat istendi (${kaynak})`);
    gucOlay({ id, eylem, durum: 'kapatiliyor', kaynak });
    // Önce hedef cihaz tam karanlık uyku ekranına geçer (son görüntü siyah kalsın), 1 sn sonra ekran kapanır
    broadcast({ type: 'sleep', hedef, karanlik: true, via: 'uzaktan' });
    res.json({ ok: true, id });
    setTimeout(() => {
      guc.ekraniKapat()
        .then(ms => { console.log(`[guc] kapat · ekran karartıldı ${ms} ms`); gucOlay({ id, eylem, durum: 'kapatildi', sureMs: Date.now() - t0, kaynak }); })
        .catch(e => { console.warn('[guc] kapat · hata:', (e as Error).message); gucOlay({ id, eylem, durum: 'hata', neden: (e as Error).message, kaynak }); });
    }, 1000);
    return;
  }
  console.log(`[guc] ac istendi (${kaynak})`);
  try {
    kapakKapali = await guc.kapakKapaliMi();
    const r = await guc.ekraniAc();
    console.log(`[guc] ac · ekran uyandırıldı ${r.uyandirmaMs} ms · ${guc.tarayici} öne getirildi ${r.oneGetirmeMs} ms`);
  } catch (e) {
    const neden = (e as Error).message;
    console.warn('[guc] ac · hata:', neden);
    gucOlay({ id, eylem, durum: 'hata', neden, kaynak });
    return res.status(409).json({ error: neden, id });
  }
  gucOlay({ id, eylem, durum: 'uyandiriliyor', kaynak });
  onayTakibi.basla(id, kaynak, t0);
  uyanisYayinla('uzaktan', undefined, { gucId: id, hedef, greeter: hedef });
  res.json({ ok: true, id });
});

// ---------- Ekrandaki gönderilerin doğruluk kontrolü (ekranDogrula.ts; Mac'te Jarvis Ekran uygulaması gerekir) ----------
let ekranMesgul = false;
app.post('/api/ekran/dogrula', async (req, res) => {
  if (ekranMesgul) return res.status(409).json({ error: 'Ekran zaten inceleniyor' });
  ekranMesgul = true;
  // Sonucu söyleyecek cihaz: isteği yapan; Mac kısayolundan geldiyse karşılayan cihaz (masaüstü)
  const konusan = req.body?.kaynak ? asDevice(req.body.kaynak) : wakeCfg().greeter;
  const ekran = req.body?.ekran === 'ana' ? 'ana' : 'fare';
  console.log(`[ekran] doğrulama istendi (${req.body?.via ?? konusan})`);
  try {
    const r = await ekraniDogrula({ ekran }, durum => broadcast({ type: 'ekran-dogrula', durum, konusan }));
    broadcast({ type: 'ekran-dogrula', durum: 'bitti', konusan, ozet: r.ozet, sonuclar: r.sonuclar.map(x => ({ hukum: x.hukum, iddia: x.gonderi.iddia, ozet: x.ozet, kaynaklar: x.kaynaklar })) });
    res.json(r);
  } catch (e) {
    const hata = (e as Error).message;
    console.warn('[ekran] hata:', hata);
    // İsteği bir Jarvis cihazı yaptıysa hatayı o kendisi söyler (çift ses olmasın); kısayoldan geldiyse olayla
    if (!req.body?.kaynak) broadcast({ type: 'ekran-dogrula', durum: 'hata', konusan, ozet: hata });
    res.status(502).json({ error: hata });
  } finally { ekranMesgul = false; }
});

// ---------- Gündem Dedektifi: X gündemi → siyasi olmayan başlıklar → tweetler → doğrulama kartları (gundem/) ----------
app.post('/api/gundem/basla', (req, res) => {
  if (gundemCalisiyor()) return res.status(409).json({ error: 'Gündem Dedektifi zaten çalışıyor' });
  const konusan = req.body?.kaynak ? asDevice(req.body.kaynak) : wakeCfg().greeter;
  const mod = req.body?.mod === 'viral' ? 'viral' : 'gundem';
  console.log(`[gündem] başlatıldı (${konusan}) · ${mod === 'viral' ? 'yalan avı' : 'gündem'}`);
  (mod === 'viral' ? viralAvi : gundemDedektifi)(konusan, o => broadcast(o)).catch(e => broadcast({ type: 'gundem', adim: 'hata', metin: (e as Error).message, konusan, mod }));
  res.json({ ok: true });
});
app.post('/api/gundem/durdur', (_req, res) => { gundemDurdur(); res.json({ ok: true }); });

// ---------- Kod Atölyesi: "Jarvis kendine şu özelliği ekle" → gerçek kod, gerçek test, onayla eklenir (atolye/) ----------
app.use(atolyeRouter(asDevice));
// ---------- Hatırlatıcılar & Canlı Finans/Altın/Kripto Alarmları ----------
app.use(ekstralarRouter(broadcast));
app.use(sunumRouter());
app.use(yuzlerRouter());
app.use(hermesRouter({
  broadcast,
  getMessages: () => state.messages,
  pushMessage: m => {
    state.messages.push(m);
    saveState();
  },
  soruSor: async text => {
    const reply = await runJarvis({
      text,
      device: 'telefon',
      prevDevice: state.lastDevice,
      history: state.messages.slice(-10),
      photoMode: state.photoMode,
      progress: () => {},
    });
    return reply.sahneler.map(s => s.ses).filter(Boolean).join(' ').trim() || 'Anlaşıldı efendim.';
  },
}));
app.get('/api/bulut/eslestir', bulutEslestirmeYaniti);

// Android Yüzen Küre & Varsayılan Asistan: Google Asistan hızında anlık görüş + sesli yanıt (gerekirse S-Pen tahta / tam ajan)
app.post('/api/asistan/sor', async (req, res) => {
  const hamText = hitapDuzelt(String(req.body?.text || '').trim().slice(0, 1200));
  const rawImage = typeof req.body?.image === 'string' && req.body.image.startsWith('data:image/') && req.body.image.length < 8_000_000
    ? req.body.image
    : undefined;
  const screenText = typeof req.body?.screenText === 'string' ? req.body.screenText.trim().slice(0, 2500) : '';
  const tahtaIstendi = req.body?.tahta === true || tahtaSorusuMu(hamText, !!rawImage);

  if (!hamText && !rawImage && !screenText) {
    return res.status(400).json({ ok: false, error: 'Soru veya ekran görüntüsü gerekli' });
  }

  const userMsg: StoredMessage = {
    role: 'user',
    text: rawImage ? `📸 [Ekran] ${hamText || 'Ekranı incele'}` : hamText,
    device: 'tablet',
    at: new Date().toISOString(),
  };

  if (tahtaIstendi) {
    try {
      const tahta = await tahtaCoz({ soru: hamText, image: rawImage, screenText });
      state.messages.push(userMsg);
      state.messages.push({
        role: 'assistant',
        text: `${tahta.baslik}: ${tahta.sonuc} — ${tahta.konusma}`,
        device: 'tablet',
        at: new Date().toISOString(),
      });
      saveState();
      return res.json({ ok: true, yanit: tahta.konusma, tahta });
    } catch (e: any) {
      console.warn('[asistan/tahta] hata, hızlı yanıta düşülüyor:', String(e?.message || e).slice(0, 140));
    }
  }

  const soru = hamText || 'Tabletimin ekranında ne görüyorsun? Kısaca ve net söyle.';

  // ⚡ GOOGLE ASİSTAN TURBO YOLU: normal ekran/ses sorularında 4000-token storyboard & araç zincirini atla (~0.6-1.3 sn!)
  if (!agirAracGerekliMi(soru)) {
    try {
      const low = soru.toLocaleLowerCase('tr');
      const canliBilgi: string[] = [];
      const jobs: Promise<void>[] = [];
      if (/(hava|s[ıi]cakl[ıi]k|ya[ğg]mur|derece)/i.test(low)) {
        jobs.push(
          getWeatherForCity().then(w => {
            if (w) canliBilgi.push(`Hava (${w.city}): ${Math.round(w.temp)}°C, ${w.description}, rüzgâr ${w.wind} km/s`);
          }).catch(() => {}),
        );
      }
      if (/(dolar|euro|sterlin|kur|piyasa)/i.test(low)) {
        jobs.push(
          getMarkets().then(m => {
            if (m?.items?.length) canliBilgi.push('Kurlar: ' + m.items.map(i => `${i.code} ${i.value.toFixed(2)} TL`).join(', '));
          }).catch(() => {}),
        );
      }
      if (/(haber|g[üu]ndem|son\s+dakika)/i.test(low)) {
        jobs.push(
          getNews({ limit: 4 }).then(n => {
            if (n?.items?.length) canliBilgi.push('Haberler: ' + n.items.slice(0, 3).map(h => h.title).join(' | '));
          }).catch(() => {}),
        );
      }
      if (/[\d]+\s*([+\-*/^]|usd|eur|km|mil|gb)/i.test(low)) {
        jobs.push(
          bilimselHesapla(soru).then(c => {
            if (c?.ok) canliBilgi.push(`Hesap: ${c.sonuc}`);
          }).catch(() => {}),
        );
      }
      if (jobs.length) await Promise.all(jobs);

      const hizli = await hizliAsistanYanit({
        soru,
        image: rawImage,
        screenText,
        canliBilgi,
        gecmis: state.messages.slice(-4),
      });
      state.messages.push(userMsg);
      state.messages.push({ role: 'assistant', text: hizli.yanit, device: 'tablet', at: new Date().toISOString() });
      saveState();
      return res.json({ ok: true, yanit: hizli.yanit, ms: hizli.ms, hizli: true });
    } catch (e: any) {
      console.warn('[asistan/hizli] hata, tam ajana düşülüyor:', String(e?.message || e).slice(0, 140));
    }
  }

  const tamSoru = screenText
    ? `${soru}\n\n[Tablet ekranındaki uygulama / metin bilgisi]\n${screenText}`
    : rawImage
      ? `${soru}\n\n[Not: Kullanıcının tablet ekranının anlık görüntüsü ekli. Ekrandaki soruları, yazıları veya uygulamayı doğrudan okuyup net, kısa ve anlaşılır yanıtla.]`
      : soru;

  const history = state.messages.slice(-10);
  state.messages.push(userMsg);
  try {
    const reply = await runJarvis({
      text: tamSoru,
      image: rawImage,
      device: 'tablet',
      prevDevice: state.lastDevice,
      photoMode: state.photoMode,
      history,
      progress: () => {},
    });
    const yanit = reply.sahneler.map(s => s.ses).filter(Boolean).join(' ').trim() || 'Anlaşıldı efendim.';
    const botMsg: StoredMessage = { role: 'assistant', text: yanit, reply, device: 'tablet', at: new Date().toISOString() };
    state.messages.push(botMsg);
    saveState();
    return res.json({ ok: true, yanit });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

// Jarvis Mark VI · Hibrit Ekran & Oyun Ajanı (Tam Otonom Tablet + Sıra Tabanlı Oyun + eFootball AI-Maç + Silver Palace Rutin)
app.post('/api/asistan/ekran-kontrol', async (req, res) => {
  const gorev = hitapDuzelt(String(req.body?.gorev || '').trim().slice(0, 600));
  if (!gorev) return res.status(400).json({ ok: false, error: 'Görev boş.' });
  try {
    const goruntu = typeof req.body?.goruntu === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(req.body.goruntu)
      ? req.body.goruntu
      : undefined;
    const plan = await ekranEylemiPlanla({
      gorev,
      mod: req.body?.mod,
      paket: String(req.body?.paket || ''),
      ekranW: Number(req.body?.ekranW || 1200),
      ekranH: Number(req.body?.ekranH || 1920),
      ogeler: Array.isArray(req.body?.ogeler) ? req.body.ogeler : [],
      goruntu,
      gecmisAdimlar: Array.isArray(req.body?.gecmisAdimlar) ? req.body.gecmisAdimlar.map(String) : [],
      adimNo: Math.max(1, Math.min(35, Number(req.body?.adimNo || 1))),
    });
    return res.json({ ok: true, ...plan });
  } catch (e: any) {
    return res.status(500).json({ ok: false, durum: 'hata', aciklama: String(e?.message || e).slice(0, 180) });
  }
});

// 1. ÖZELLİK: Jarvis Lens — S-Pen / Parmak "Daire İçine Al" görsel analizi
app.post('/api/asistan/lens', async (req, res) => {
  const goruntu = typeof req.body?.goruntu === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(req.body.goruntu)
    ? req.body.goruntu
    : '';
  if (!goruntu) return res.status(400).json({ ok: false, error: 'Kırpılmış görüntü gerekli.' });
  const mod = ['tanimla', 'cevir', 'ozetle', 'coz'].includes(req.body?.mod) ? req.body.mod : 'tanimla';
  try {
    const sonuc = await lensAnaliz({ goruntu, mod, soru: req.body?.soru ? String(req.body.soru) : undefined });
    return res.json(sonuc);
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

// 6. ÖZELLİK: Canlı Ekran Çevirisi (şeffaf HUD) + Video/Oyun Yorumu + Silver Palace & eFootball Co-Pilot
app.post('/api/asistan/ekran-cevir', async (req, res) => {
  const goruntu = typeof req.body?.goruntu === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(req.body.goruntu)
    ? req.body.goruntu
    : '';
  if (!goruntu) return res.status(400).json({ ok: false, error: 'Ekran görüntüsü gerekli.' });
  const mod = ['cevir', 'yorumla', 'silver_palace', 'efootball'].includes(req.body?.mod) ? req.body.mod : 'cevir';
  try {
    const sonuc = await ekranCanliCevirVeYorumla({ goruntu, mod, soru: req.body?.soru ? String(req.body.soru) : undefined });
    return res.json(sonuc);
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

// 🎯 Mark VI Kask Vizörü: canlı nesne kilitleme & teknik analiz
app.post('/api/visor/scan', async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  if (!imageBase64) return res.status(400).json({ ok: false, error: 'Görüntü gerekli.' });
  const mode = (['genel', 'fiyat', 'kalori', 'ceviri'].includes(req.body?.mode) ? req.body.mode : 'genel') as VisorMode;
  try {
    const sonuc = await visorTara({
      imageBase64,
      mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg',
      targetX: Number(req.body?.targetX ?? 0.5),
      targetY: Number(req.body?.targetY ?? 0.5),
      mode,
    });
    return res.json({ ok: true, sonuc });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// 👁️ Canlı Görüş · Anlık Masa & Nesne Tanıma (Gerçek Zamanlı Jarvis Gözü)
app.post('/api/vision/live', async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 4_000_000 ? req.body.imageBase64 : '';
  if (!imageBase64) return res.status(400).json({ ok: false, error: 'Kamera karesi gerekli.' });
  try {
    const sonuc = await canliGorusAnaliz({
      imageBase64,
      soru: typeof req.body?.soru === 'string' ? req.body.soru : '',
      gecmis: Array.isArray(req.body?.gecmis) ? req.body.gecmis : [],
      otoAlgila: Boolean(req.body?.otoAlgila),
    });
    return res.json({ ok: true, sonuc });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// 🛰️ Canlı Gökyüzü Radarı: gerçek ADS-B uçaklar + ISS + Starlink
app.get('/api/radar', async (req, res) => {
  try {
    const lat = Number(req.query?.lat ?? 41.0082);
    const lon = Number(req.query?.lon ?? 28.9784);
    const data = await radarGetir(lat, lon);
    return res.json(data);
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

// ✍️ Stark Karalama Tahtası: çizimi 3B modele veya çalışan HTML5 uygulamasına çevir
app.post('/api/sketch/transform', async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  if (!imageBase64) return res.status(400).json({ ok: false, error: 'Çizim görüntüsü gerekli.' });
  const hedef: SketchTarget = req.body?.hedef === 'app' ? 'app' : '3d';
  try {
    const sonuc = await cizimiCanlandir({
      imageBase64,
      mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/png',
      hedef,
      not: typeof req.body?.not === 'string' ? req.body.not : undefined,
    });
    return res.json({ ok: true, sonuc });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// ⚡ #1 OTONOM GÖREV KOMUTANI (Multi-Agent Mission Control + Canlı SSE Akışı)
app.get('/api/mission/list', (_req, res) => {
  return res.json({ ok: true, missions: gorevleriListele() });
});

app.post('/api/mission/run', async (req, res) => {
  const hedef = String(req.body?.hedef || '').trim().slice(0, 900);
  if (!hedef) return res.status(400).json({ ok: false, error: 'Görev hedefi boş olamaz.' });
  const wantStream = req.query?.stream === '1' || String(req.headers.accept || '').includes('text/event-stream');
  if (wantStream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    const send = (ev: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    try {
      const dossier = await otonomGorevCalistir(hedef, step => send('step', step));
      send('done', { ok: true, dossier });
    } catch (e: any) {
      send('error', { ok: false, error: String(e?.message || e).slice(0, 240) });
    } finally {
      if (!res.writableEnded) res.end();
    }
    return;
  }
  try {
    const dossier = await otonomGorevCalistir(hedef);
    return res.json({ ok: true, dossier });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 240) });
  }
});

// ⚡ #3 TAM OTONOM TABLET AJANI — Canlı Adım Denetim Günlüğü
app.get('/api/tablet/ajan-log', (_req, res) => {
  return res.json({ ok: true, kayitlar: ekranAjanLogAl() });
});

// ⚡ #4 KENDİ KENDİNİ İYİLEŞTİREN VERİ & MÜHENDİSLİK LAB
app.post('/api/datalab/analyze', async (req, res) => {
  const soru = String(req.body?.soru || '').trim().slice(0, 1200);
  const veriMetni = typeof req.body?.veriMetni === 'string' ? req.body.veriMetni.slice(0, 120_000) : undefined;
  const rawImg = typeof req.body?.imageBase64 === 'string'
    ? req.body.imageBase64
    : (typeof req.body?.gorselBase64 === 'string' ? req.body.gorselBase64 : undefined);
  const imageBase64 = rawImg && rawImg.length < 8_000_000 ? rawImg : undefined;
  if (!soru && !veriMetni && !imageBase64) {
    return res.status(400).json({ ok: false, error: 'Soru, veri dosyası veya görsel gerekli.' });
  }
  try {
    const sonuc = await veriAnalizEt({
      soru: soru || 'Bu veriyi kapsamlı şekilde analiz et, kilit metrikleri ve görsel grafiği çıkar.',
      dosyaAdi: typeof req.body?.dosyaAdi === 'string' ? req.body.dosyaAdi.slice(0, 120) : undefined,
      veriMetni,
      imageBase64,
      dil: req.body?.dil === 'python' ? 'python' : 'js',
    });
    return res.json({ ok: true, ...sonuc });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 240) });
  }
});

// ⚡ #6 GERÇEK HAYAT EKOSİSTEMİ (Mail · Takvim · GitHub · PC)
app.get('/api/eco/status', async (_req, res) => {
  try {
    return res.json(await ekosistemGenelDurum());
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

app.post('/api/eco/config', (req, res) => {
  try {
    const saved = ekosistemAyarKaydet(req.body && typeof req.body === 'object' ? req.body : {});
    return res.json({ ok: true, ayar: saved });
  } catch (e: any) {
    return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

app.get('/api/eco/mail', async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(20, Number(req.query?.limit || 8)));
    return res.json(await mailOku(limit));
  } catch (e: any) {
    return res.status(500).json({ ok: false, bagli: false, hata: String(e?.message || e).slice(0, 200), mesajlar: [] });
  }
});

app.post('/api/eco/mail/draft', async (req, res) => {
  try {
    const taslak = await mailTaslakUret(
      String(req.body?.gonderen || '').slice(0, 160),
      String(req.body?.konu || '').slice(0, 240),
      String(req.body?.ozet || '').slice(0, 1600),
      req.body?.talimat ? String(req.body.talimat).slice(0, 400) : undefined,
    );
    return res.json({ ok: true, taslak });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

app.get('/api/eco/calendar', async (_req, res) => {
  try {
    return res.json(await takvimGetir());
  } catch (e: any) {
    return res.status(500).json({ ok: false, icsBagli: false, hata: String(e?.message || e).slice(0, 200), etkinlikler: [] });
  }
});

app.post('/api/eco/calendar', (req, res) => {
  try {
    const baslik = String(req.body?.baslik || '').trim();
    if (!baslik) return res.status(400).json({ ok: false, error: 'Etkinlik başlığı gerekli.' });
    const ev = takvimEtkinlikEkle(
      baslik,
      String(req.body?.baslangic || new Date().toISOString()),
      req.body?.konum ? String(req.body.konum) : undefined,
    );
    return res.json({ ok: true, etkinlik: ev });
  } catch (e: any) {
    return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

app.delete('/api/eco/calendar/:id', (req, res) => {
  const ok = takvimEtkinlikSil(String(req.params.id || ''));
  return res.json({ ok });
});

app.post('/api/eco/calendar/plan', async (req, res) => {
  try {
    const plan = await takvimAkilliPlanla(req.body?.istek ? String(req.body.istek).slice(0, 500) : undefined);
    return res.json({ ok: true, plan });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) });
  }
});

app.get('/api/eco/github', async (_req, res) => {
  try {
    return res.json(await githubDurumAl());
  } catch (e: any) {
    return res.status(500).json({ ok: false, hata: String(e?.message || e).slice(0, 200) });
  }
});

// 💻 STARK KOD STÜDYOSU (AI Yazılım Mühendisi · Canlı Web/3B Oyun · İteratif Geliştirme · Auto-Fix · GitHub Push)
app.get('/api/studio/projects', (_req, res) => {
  return res.json({ ok: true, projeler: studioProjeleriListele() });
});

app.delete('/api/studio/projects/:id', (req, res) => {
  return res.json({ ok: studioProjeSil(String(req.params.id || '')) });
});

app.post('/api/studio/build', async (req, res) => {
  const istek = String(req.body?.istek || '').trim().slice(0, 1200);
  if (!istek) return res.status(400).json({ ok: false, error: 'Ne kodlanacağını yazın.' });
  const mod: StudioMode = ['web', 'python', 'js', 'source'].includes(req.body?.mod) ? req.body.mod : 'web';
  try {
    const proje = await studioProjeUret({
      istek,
      mod,
      mevcutId: typeof req.body?.mevcutId === 'string' ? req.body.mevcutId : undefined,
      mevcutKod: typeof req.body?.mevcutKod === 'string' ? req.body.mevcutKod : undefined,
    });
    return res.json({ ok: true, proje });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 240) });
  }
});

app.post('/api/studio/fix', async (req, res) => {
  const kod = String(req.body?.kod || '');
  const hata = String(req.body?.hata || '').trim();
  if (!kod || !hata) return res.status(400).json({ ok: false, error: 'Kod ve hata mesajı gerekli.' });
  try {
    const proje = await studioHataOnar({
      projeId: typeof req.body?.projeId === 'string' ? req.body.projeId : undefined,
      kod,
      hata,
    });
    return res.json({ ok: true, proje });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 240) });
  }
});

app.post('/api/studio/github', async (req, res) => {
  const projeId = String(req.body?.projeId || '').trim();
  if (!projeId) return res.status(400).json({ ok: false, error: 'Proje kimliği gerekli.' });
  try {
    return res.json(await studioGithubaAt(projeId));
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// 🌟 STARK MARK VII SUITE
// #1 🧠 3B İkinci Beyin (Knowledge Graph)
app.get('/api/brain/graph', (_req, res) => res.json({ ok: true, ...beyinAgiGetir() }));
app.post('/api/brain/add', (req, res) => {
  const baslik = String(req.body?.baslik || '').trim();
  const icerik = String(req.body?.icerik || '').trim();
  if (!baslik && !icerik) return res.status(400).json({ ok: false, error: 'Başlık veya içerik gerekli.' });
  const dugum = beyinNotEkle({
    baslik: baslik || icerik.slice(0, 48),
    icerik: icerik || baslik,
    kategori: req.body?.kategori === 'web' ? 'web' : 'not',
    etiketler: Array.isArray(req.body?.etiketler) ? req.body.etiketler.map(String) : undefined,
  });
  return res.json({ ok: true, dugum, ...beyinAgiGetir() });
});
app.delete('/api/brain/:id', (req, res) => {
  const ok = beyinNotSil(String(req.params.id || ''));
  return res.json({ ok, ...beyinAgiGetir() });
});
app.post('/api/brain/query', async (req, res) => {
  const soru = String(req.body?.soru || '').trim();
  if (!soru) return res.status(400).json({ ok: false, error: 'Soru boş olamaz.' });
  try {
    return res.json({ ok: true, ...(await beyinSorgula(soru)) });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// #2 🎬 Stark Video & Fragman Stüdyosu
app.post('/api/video/generate', async (req, res) => {
  const konu = String(req.body?.konu || '').trim();
  if (!konu) return res.status(400).json({ ok: false, error: 'Video fikri gerekli.' });
  try {
    const proje = await videoSenaryoUret(konu, Number(req.body?.sahneSayisi || 4));
    return res.json({ ok: true, proje });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// #3 🛡️ Stark Siber & Dolandırıcılık Kalkanı
app.post('/api/shield/scan', async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url : '';
  const metin = typeof req.body?.metin === 'string' ? req.body.metin : '';
  const imageBase64 = typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 8_000_000 ? req.body.imageBase64 : undefined;
  if (!url.trim() && !metin.trim() && !imageBase64) return res.status(400).json({ ok: false, error: 'Link, mesaj metni veya ekran görüntüsü gerekli.' });
  try {
    const rapor = await kalkanAnalizEt({ url, metin, imageBase64 });
    return res.json({ ok: true, rapor });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// #5 🎭 Canlı Konuşma, Dil & Mülakat Koçu
app.post('/api/coach/turn', async (req, res) => {
  const mod: CoachMode = ['ingilizce', 'mulakat', 'munazara', 'sinav'].includes(req.body?.mod) ? req.body.mod : 'ingilizce';
  const mesaj = String(req.body?.mesaj || '').trim();
  if (!mesaj) return res.status(400).json({ ok: false, error: 'Mesaj gerekli.' });
  try {
    const sonuc = await kocTuru({
      mod,
      konu: String(req.body?.konu || '').slice(0, 200),
      gecmis: Array.isArray(req.body?.gecmis) ? req.body.gecmis : [],
      mesaj,
    });
    return res.json({ ok: true, ...sonuc });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});
app.post('/api/coach/report', async (req, res) => {
  const mod: CoachMode = ['ingilizce', 'mulakat', 'munazara', 'sinav'].includes(req.body?.mod) ? req.body.mod : 'ingilizce';
  try {
    const karne = await kocKarnesiUret({
      mod,
      konu: String(req.body?.konu || '').slice(0, 200),
      gecmis: Array.isArray(req.body?.gecmis) ? req.body.gecmis : [],
      telemetri: {
        wpm: Number(req.body?.telemetri?.wpm || 0),
        dolguSayisi: Number(req.body?.telemetri?.dolguSayisi || 0),
        gozTemasiYuzde: Number(req.body?.telemetri?.gozTemasiYuzde || 0),
        durusYuzde: Number(req.body?.telemetri?.durusYuzde || 0),
        toplamSureSn: Number(req.body?.telemetri?.toplamSureSn || 0),
      },
    });
    return res.json({ ok: true, karne });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});

// #6 📡 Sinematik Stark Brifingi + Akıllı Nöbetçi Kurallar
app.get('/api/briefing/stark', async (_req, res) => {
  try {
    return res.json(await starkBrifingUret());
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});
app.get('/api/sentinel/rules', (_req, res) => res.json({ ok: true, kurallar: nobetciListele() }));
app.post('/api/sentinel/rules', (req, res) => {
  const tip: SentinelType = ['kur', 'hava', 'github', 'web'].includes(req.body?.tip) ? req.body.tip : 'kur';
  const kural = nobetciEkle({
    ad: String(req.body?.ad || 'Nöbetçi Kural'),
    tip,
    hedef: String(req.body?.hedef || ''),
    kosul: req.body?.kosul || 'ustunde',
    deger: String(req.body?.deger || ''),
  });
  return res.json({ ok: true, kural, kurallar: nobetciListele() });
});
app.delete('/api/sentinel/rules/:id', (req, res) => {
  const ok = nobetciSil(String(req.params.id || ''));
  return res.json({ ok, kurallar: nobetciListele() });
});
app.post('/api/sentinel/check', async (_req, res) => {
  try {
    return res.json({ ok: true, ...(await nobetcileriTara(broadcast)) });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) });
  }
});
initSentinels(broadcast);

// 🚀 STARK MARK VIII SUITE (14 Yeni Sistem: #1-#13 + #15)
app.get('/api/globe/live', async (_req, res) => {
  try { return res.json(await dunyaCanliVeri()); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) }); }
});
app.post('/api/globe/country', async (req, res) => {
  try {
    return res.json(await dunyaBolgeBrifingi({
      lat: Number(req.body?.lat ?? 41.01),
      lon: Number(req.body?.lon ?? 28.97),
      yer: typeof req.body?.yer === 'string' ? req.body.yer : undefined,
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) }); }
});

app.post('/api/timemachine/enter', async (req, res) => {
  const hedef = String(req.body?.hedef || '').trim();
  if (!hedef) return res.status(400).json({ ok: false, error: 'Zaman hedefi gerekli.' });
  try { return res.json(await zamanMakinesiBaslat(hedef)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) }); }
});
app.post('/api/timemachine/chat', async (req, res) => {
  try {
    return res.json(await zamanMakinesiSohbet({
      donem: String(req.body?.donem || ''),
      karakter: String(req.body?.karakter || 'Rehber'),
      unvan: String(req.body?.unvan || ''),
      gecmis: Array.isArray(req.body?.gecmis) ? req.body.gecmis : [],
      mesaj: String(req.body?.mesaj || ''),
      alternatifMi: Boolean(req.body?.alternatifMi),
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) }); }
});

app.post('/api/art/render', async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  if (!imageBase64) return res.status(400).json({ ok: false, error: 'Eskiz görüntüsü gerekli.' });
  try {
    return res.json(await sanatEskizRender({
      imageBase64,
      stil: String(req.body?.stil || 'fotogerçekçi'),
      not: typeof req.body?.not === 'string' ? req.body.not : undefined,
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/council/debate', async (req, res) => {
  const soru = String(req.body?.soru || '').trim();
  if (!soru) return res.status(400).json({ ok: false, error: 'Konsey sorusu gerekli.' });
  try { return res.json(await aiKonseyCalistir(soru)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/meeting/notes', async (req, res) => {
  const transkript = String(req.body?.transkript || '').trim();
  if (!transkript) return res.status(400).json({ ok: false, error: 'Toplantı/ders metni boş.' });
  try { return res.json(await toplantiNotuUret(String(req.body?.baslik || ''), transkript)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/contract/analyze', async (req, res) => {
  const metin = typeof req.body?.metin === 'string' ? req.body.metin : '';
  const imageBase64 = typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 8_000_000 ? req.body.imageBase64 : undefined;
  if (!metin.trim() && !imageBase64) return res.status(400).json({ ok: false, error: 'Belge metni veya fotoğrafı gerekli.' });
  try { return res.json(await sozlesmeAnalizEt({ metin, imageBase64 })); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/finance', async (_req, res) => {
  try { return res.json(await finansDurumAl()); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 200) }); }
});
app.post('/api/finance/asset', async (req, res) => {
  finansVarlikEkle({
    ad: String(req.body?.ad || ''),
    tur: req.body?.tur || 'TL',
    miktar: Number(req.body?.miktar || 0),
    birimFiyatTl: req.body?.birimFiyatTl ? Number(req.body.birimFiyatTl) : undefined,
  });
  return res.json(await finansDurumAl());
});
app.delete('/api/finance/asset/:id', async (req, res) => {
  finansVarlikSil(String(req.params.id || ''));
  return res.json(await finansDurumAl());
});
app.post('/api/finance/tx', async (req, res) => {
  finansIslemEkle({
    baslik: String(req.body?.baslik || ''),
    tip: req.body?.tip === 'gelir' ? 'gelir' : 'gider',
    tutarTl: Number(req.body?.tutarTl || 0),
    kategori: String(req.body?.kategori || 'Genel'),
  });
  return res.json(await finansDurumAl());
});
app.delete('/api/finance/tx/:id', async (req, res) => {
  finansIslemSil(String(req.params.id || ''));
  return res.json(await finansDurumAl());
});
app.post('/api/finance/goal', async (req, res) => {
  finansHedefKaydet({
    ad: String(req.body?.ad || 'Hedef'),
    hedefTl: Number(req.body?.hedefTl || 0),
    aylikBirikimTl: Number(req.body?.aylikBirikimTl || 0),
  });
  return res.json(await finansDurumAl());
});

app.post('/api/travel/plan', async (req, res) => {
  const sehir = String(req.body?.sehir || '').trim();
  if (!sehir) return res.status(400).json({ ok: false, error: 'Şehir/ülke gerekli.' });
  try {
    return res.json(await seyahatPlanla({
      sehir,
      gun: Number(req.body?.gun || 3),
      butce: String(req.body?.butce || ''),
      ilgi: String(req.body?.ilgi || ''),
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/health-coach', (_req, res) => res.json(saglikDurumAl()));
app.post('/api/health-coach/meal', async (req, res) => {
  try {
    return res.json(await yemekAnalizVeEkle({
      metin: typeof req.body?.metin === 'string' ? req.body.metin : undefined,
      imageBase64: typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 8_000_000 ? req.body.imageBase64 : undefined,
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.post('/api/health-coach/workout', (req, res) => {
  return res.json(antrenmanEkle({
    hareket: String(req.body?.hareket || 'Şınav'),
    tekrar: Number(req.body?.tekrar || 10),
    sureSn: Number(req.body?.sureSn || 30),
  }));
});

app.get('/api/net/ping', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    ok: true,
    ts: Date.now(),
    ip: String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(),
    bolge: process.env.K_SERVICE ? 'europe-west1 (Cloud Run)' : 'yerel',
  });
});
app.get('/api/net/speed-blob', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.end(Buffer.alloc(512 * 1024, 0x5a)); // 512 KB gerçek indirme testi paketi
});
app.post('/api/net/uptime', async (req, res) => {
  const urls = Array.isArray(req.body?.urls) ? req.body.urls.map(String) : [];
  return res.json(await uptimeKontrol(urls));
});

app.get('/api/flows', (_req, res) => res.json({ ok: true, akislar: akislariListele() }));
app.post('/api/flows', (req, res) => {
  const akislar = akisKaydet({
    id: typeof req.body?.id === 'string' ? req.body.id : undefined,
    ad: String(req.body?.ad || 'Yeni Akış'),
    bloklar: Array.isArray(req.body?.bloklar) ? req.body.bloklar : [],
  });
  return res.json({ ok: true, akislar });
});
app.delete('/api/flows/:id', (req, res) => res.json({ ok: true, akislar: akisSil(String(req.params.id || '')) }));
app.post('/api/flows/:id/run', async (req, res) => {
  try { return res.json(await akisCalistir(String(req.params.id || ''))); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

// 📡 STARK CİHAZ AĞI · ÇOKLU CİHAZ KONTROL MERKEZİ (Tablet → Telefon / PC / Tablet / IoT)
app.get('/api/devices', (_req, res) => res.json(cihazlariListele()));
app.post('/api/devices/heartbeat', (req, res) => {
  const id = String(req.body?.id || '').trim();
  if (!id) return res.status(400).json({ ok: false, error: 'Cihaz kimliği gerekli.' });
  const cihaz = cihazHeartbeat({
    id,
    ad: req.body?.ad,
    tip: req.body?.tip,
    platform: req.body?.platform,
    hasAndroidBridge: req.body?.hasAndroidBridge,
    hasAccessibility: req.body?.hasAccessibility,
    pilYuzde: req.body?.pilYuzde,
    sarjOluyor: req.body?.sarjOluyor,
    cpuYuzde: req.body?.cpuYuzde,
    ramYuzde: req.body?.ramYuzde,
  });
  return res.json({ ok: true, cihaz });
});
app.post('/api/devices/command', (req, res) => {
  const action = String(req.body?.action || '').trim() as RemoteAction;
  const allowed: RemoteAction[] = ['ring', 'speak', 'open_url', 'open_app', 'open_settings', 'agent_task', 'clipboard', 'camera_snap', 'pc_action', 'sleep', 'wake'];
  if (!allowed.includes(action)) return res.status(400).json({ ok: false, error: 'Geçersiz komut.' });
  const cmd = cihazKomutGonder({
    targetId: String(req.body?.targetId || 'all'),
    fromId: String(req.body?.fromId || 'tablet'),
    fromAd: String(req.body?.fromAd || 'Tablet'),
    action,
    payload: req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {},
  });
  return res.json({ ok: true, cmd });
});
app.get('/api/devices/poll', (req, res) => {
  const deviceId = String(req.query?.deviceId || '').trim();
  if (!deviceId) return res.status(400).json({ ok: false, error: 'deviceId gerekli.' });
  const tip = typeof req.query?.tip === 'string' ? (req.query.tip as HubDeviceType) : undefined;
  return res.json({ ok: true, komutlar: cihazKomutAl(deviceId, tip) });
});
app.post('/api/devices/result', (req, res) => {
  const sonuc = cihazSonucKaydet({
    cmdId: String(req.body?.cmdId || ''),
    deviceId: String(req.body?.deviceId || ''),
    deviceAd: typeof req.body?.deviceAd === 'string' ? req.body.deviceAd : undefined,
    action: typeof req.body?.action === 'string' ? req.body.action : undefined,
    ok: Boolean(req.body?.ok),
    mesaj: String(req.body?.mesaj || ''),
  });
  return res.json({ ok: true, sonuc });
});
app.post('/api/devices/iot', (req, res) => {
  const ad = String(req.body?.ad || '').trim();
  const url = String(req.body?.url || '').trim();
  if (!ad || !url) return res.status(400).json({ ok: false, error: 'Cihaz adı ve URL gerekli.' });
  const iotCihazlar = iotCihazEkle({
    ad,
    tur: req.body?.tur,
    url,
    method: req.body?.method,
    headersJson: req.body?.headersJson,
    bodyJson: req.body?.bodyJson,
    aciklama: req.body?.aciklama,
  });
  return res.json({ ok: true, iotCihazlar });
});
app.delete('/api/devices/iot/:id', (req, res) => {
  return res.json({ ok: true, iotCihazlar: iotCihazSil(String(req.params.id || '')) });
});
app.post('/api/devices/iot/:id/trigger', async (req, res) => {
  try { return res.json(await iotCihazTetikle(String(req.params.id || ''))); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.get('/api/devices/pc-agent.mjs', (req, res) => {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'jarvis-gorkem.cloud.run');
  const k = String(req.headers['x-jarvis-key'] || process.env.JARVIS_COMPANION_KEY || '').trim();
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="jarvis-pc-agent.mjs"');
  res.send(pcAgentScriptUret(`${proto}://${host}`, k));
});

// 🚀 STARK MARK IX — 3B CAD TASARIMCI (.STL) · GITHUB/YOUTUBE RADAR · BİLİMSEL HESAP · PROAKTİF HAFIZA
app.get('/api/cad', (_req, res) => res.json({ ok: true, tasarimlar: cadListele() }));
app.post('/api/cad/design', async (req, res) => {
  const istek = String(req.body?.istek || '').trim();
  if (!istek) return res.status(400).json({ ok: false, error: 'Tasarım tarifi boş olamaz.' });
  try {
    const tasarim = await cadParcaTasarla(istek);
    return res.json({ ok: true, tasarim, tasarimlar: cadListele() });
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.delete('/api/cad/:id', (req, res) => res.json({ ok: true, tasarimlar: cadSil(String(req.params.id || '')) }));

app.post('/api/research/tech', async (req, res) => {
  const konu = String(req.body?.konu || '').trim();
  if (!konu) return res.status(400).json({ ok: false, error: 'Araştırma konusu gerekli.' });
  try { return res.json(await githubVeYoutubeArastir(konu)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.post('/api/research/youtube', async (req, res) => {
  const girdi = String(req.body?.girdi || '').trim();
  if (!girdi) return res.status(400).json({ ok: false, error: 'YouTube linki veya konusu gerekli.' });
  try { return res.json(await youtubeVideoOzetle(girdi)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/calc', async (req, res) => {
  const ifade = String(req.body?.ifade || '').trim();
  if (!ifade) return res.status(400).json({ ok: false, error: 'İfade gerekli.' });
  try { return res.json(await bilimselHesapla(ifade)); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 180) }); }
});

app.get('/api/memory/proactive', async (_req, res) => {
  try { return res.json(await proaktifOneriUret()); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.post('/api/memory/add', (req, res) => {
  const item = addMemory(String(req.body?.not || ''));
  return res.json({ ok: !!item, item, hafiza: getMemory() });
});
app.delete('/api/memory/:id', (req, res) => {
  const removed = removeMemory(String(req.params.id || ''));
  return res.json({ ok: !!removed, hafiza: getMemory() });
});

// ⚡ STARK MARK X · APEX EDITION (Full-Duplex Ses · Generative UI · SKILL.md Mağazası · Otonom Web Ajanı)
app.post('/api/voice/duplex', async (req, res) => {
  const mesaj = String(req.body?.mesaj || '').trim();
  if (!mesaj) return res.status(400).json({ ok: false, error: 'Mesaj boş.' });
  try {
    return res.json(await duplexSesTuru({
      mesaj,
      gecmis: Array.isArray(req.body?.gecmis) ? req.body.gecmis : [],
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/genui', (_req, res) => res.json({ ok: true, liste: genUiListele() }));
app.post('/api/genui/generate', async (req, res) => {
  const istek = String(req.body?.istek || '').trim();
  if (!istek) return res.status(400).json({ ok: false, error: 'Arayüz isteği boş.' });
  try {
    return res.json(await generativeUiUret({
      istek,
      oncekiHtml: typeof req.body?.oncekiHtml === 'string' ? req.body.oncekiHtml : undefined,
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.delete('/api/genui/:id', (req, res) => res.json({ ok: true, liste: genUiSil(String(req.params.id || '')) }));

app.get('/api/skills-hub', (_req, res) => res.json({ ok: true, beceriler: becerileriAl() }));
app.post('/api/skills-hub/toggle', (req, res) => {
  const id = String(req.body?.id || '');
  return res.json({ ok: true, beceriler: beceriDurumDegistir(id, Boolean(req.body?.aktif)) });
});
app.post('/api/skills-hub/add', (req, res) => {
  const ad = String(req.body?.ad || '').trim();
  const talimat = String(req.body?.talimat || '').trim();
  if (!ad || !talimat) return res.status(400).json({ ok: false, error: 'Beceri adı ve talimatı gerekli.' });
  return res.json({
    ok: true,
    beceriler: beceriEkle({
      ad,
      ikon: req.body?.ikon,
      kategori: req.body?.kategori,
      aciklama: req.body?.aciklama,
      talimat,
    }),
  });
});
app.post('/api/skills-hub/import', async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (!url) return res.status(400).json({ ok: false, error: 'GitHub SKILL.md adresi gerekli.' });
  try { return res.json(await beceriGithubdanYukle(url)); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.delete('/api/skills-hub/:id', (req, res) => res.json({ ok: true, beceriler: beceriSil(String(req.params.id || '')) }));

app.post('/api/webagent/run', async (req, res) => {
  const gorev = String(req.body?.gorev || '').trim();
  if (!gorev) return res.status(400).json({ ok: false, error: 'Web ajanı görevi boş.' });
  try { return res.json(await otonomWebAjaniCalistir(gorev)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

// 🌌 J.A.R.V.I.S. OMEGA SUITE (21 Yeni Yetenek — MCP, Sosyal Nabız, Bilgi Grafiği RAG, Co-Draw, AR Ölçüm,
//    Çift Yönlü Tercüman, Karakter Odası, YT Quiz, Telegram/Discord/WA Köprü, Bildirim Süzgeci, Akıllı Pano, 3B Oyun, Life OS)
app.get('/api/omega/mcp/servers', (_req, res) => res.json({ ok: true, sunucular: mcpSunuculariAl() }));
app.post('/api/omega/mcp/discover', async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (!url) return res.status(400).json({ ok: false, error: 'MCP sunucu URL gerekli.' });
  try { return res.json(await mcpSunucuEkleVeKesfet({ ad: String(req.body?.ad || ''), url, authHeader: req.body?.authHeader })); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.post('/api/omega/mcp/call', async (req, res) => {
  try { return res.json(await mcpAracCagir({ serverId: String(req.body?.serverId || ''), toolName: String(req.body?.toolName || ''), args: req.body?.args })); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.delete('/api/omega/mcp/servers/:id', (req, res) => res.json({ ok: true, sunucular: mcpSunucuSil(String(req.params.id || '')) }));

app.post('/api/omega/pulse', async (req, res) => {
  const konu = String(req.body?.konu || '').trim();
  if (!konu) return res.status(400).json({ ok: false, error: 'Konu boş.' });
  try { return res.json(await sosyalNabizTara(konu)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/omega/docs', (_req, res) => res.json({ ok: true, ...belgeleriListele() }));
app.post('/api/omega/docs/add', async (req, res) => {
  try {
    return res.json(await belgeEkle({
      baslik: String(req.body?.baslik || ''),
      icerik: req.body?.icerik,
      url: req.body?.url,
      tur: req.body?.tur,
    }));
  } catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.delete('/api/omega/docs/:id', (req, res) => res.json(belgeSil(String(req.params.id || ''))));
app.post('/api/omega/docs/ask', async (req, res) => {
  const soru = String(req.body?.soru || '').trim();
  if (!soru) return res.status(400).json({ ok: false, error: 'Soru boş.' });
  try { return res.json(await belgelereSor(soru)); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/omega/codraw', async (req, res) => {
  const img = typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 5_000_000 ? req.body.imageBase64 : '';
  if (!img) return res.status(400).json({ ok: false, error: 'Çizim görüntüsü gerekli.' });
  try { return res.json(await canliOrtakCizimAnaliz({ imageBase64: img, hedef: req.body?.hedef })); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/omega/ar-measure', async (req, res) => {
  const img = typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.length < 5_000_000 ? req.body.imageBase64 : '';
  if (!img) return res.status(400).json({ ok: false, error: 'Oda/masa fotoğrafı gerekli.' });
  try { return res.json(await arOlcumVeKatPlani({ imageBase64: img, referansCm: Number(req.body?.referansCm || 30), not: req.body?.not })); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/omega/translate', async (req, res) => {
  const metin = String(req.body?.metin || '').trim();
  if (!metin) return res.status(400).json({ ok: false, error: 'Metin boş.' });
  try {
    return res.json(await anlikCevir({
      metin,
      kaynakDil: String(req.body?.kaynakDil || 'Türkçe'),
      hedefDil: String(req.body?.hedefDil || 'İngilizce'),
    }));
  } catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/omega/personas', (_req, res) => res.json({ ok: true, personalar: personalariAl() }));
app.post('/api/omega/personas/add', (req, res) => {
  const ad = String(req.body?.ad || '').trim();
  const rol = String(req.body?.rol || '').trim();
  if (!ad || !rol) return res.status(400).json({ ok: false, error: 'Ad ve rol gerekli.' });
  return res.json({ ok: true, personalar: personaEkle({ ad, rol, ikon: req.body?.ikon || '🎭', renk: req.body?.renk || '#38bdf8', sesPerde: Number(req.body?.sesPerde || 1), sesHiz: Number(req.body?.sesHiz || 1.05), aktif: true }) });
});
app.post('/api/omega/personas/toggle', (req, res) => res.json({ ok: true, personalar: personaDurumDegistir(String(req.body?.id || ''), Boolean(req.body?.aktif)) }));
app.delete('/api/omega/personas/:id', (req, res) => res.json({ ok: true, personalar: personaSil(String(req.params.id || '')) }));
app.post('/api/omega/personas/chat', async (req, res) => {
  const konu = String(req.body?.konu || '').trim();
  if (!konu) return res.status(400).json({ ok: false, error: 'Konu boş.' });
  try { return res.json(await karakterOdasiKonus(konu)); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/omega/yt-study', async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (!url) return res.status(400).json({ ok: false, error: 'YouTube linki veya konu gerekli.' });
  try { return res.json(await youtubeVideoQuiz(url)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/omega/bridge', (_req, res) => {
  const c = kopruAyarAl();
  res.json({ ok: true, ayar: { ...c, telegramToken: c.telegramToken ? '••••' + c.telegramToken.slice(-6) : '' } });
});
app.post('/api/omega/bridge/config', (req, res) => res.json({ ok: true, ayar: kopruAyarKaydet(req.body || {}) }));
app.post('/api/omega/bridge/send', async (req, res) => {
  try { return res.json(await kopruMesajGonder({ kanal: req.body?.kanal || 'telegram', metin: String(req.body?.metin || '') })); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.post('/api/omega/bridge/command', async (req, res) => {
  try { return res.json(await kopruUzaktanKomutIsle({ kanal: req.body?.kanal || 'telegram', metin: String(req.body?.metin || '') })); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/omega/notif', (_req, res) => res.json({ ok: true, durum: bildirimDurumuAl() }));
app.post('/api/omega/notif/focus', (req, res) => res.json({ ok: true, durum: bildirimOdakDegistir(Boolean(req.body?.odakModu)) }));
app.post('/api/omega/notif/triage', async (req, res) => {
  try { return res.json(await bildirimSiniflandir({ uygulama: String(req.body?.uygulama || ''), baslik: String(req.body?.baslik || ''), icerik: String(req.body?.icerik || '') })); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.get('/api/omega/notif/digest', async (_req, res) => res.json(await bildirimOzetOku()));

app.get('/api/omega/clip', (_req, res) => res.json({ ok: true, pano: panoyuAl() }));
app.post('/api/omega/clip', (req, res) => {
  try {
    const pano = panoyaEkle({
      tur: req.body?.tur,
      baslik: req.body?.baslik,
      icerik: String(req.body?.icerik || ''),
      dosyaAdi: req.body?.dosyaAdi,
      mime: req.body?.mime,
      kaynakCihaz: req.body?.kaynakCihaz,
    });
    return res.json({ ok: true, pano });
  } catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.delete('/api/omega/clip/:id', (req, res) => res.json({ ok: true, pano: panodanSil(String(req.params.id || '')) }));
app.post('/api/omega/clip/ai', async (req, res) => {
  try { return res.json(await panoAiIslem({ icerik: String(req.body?.icerik || ''), islem: req.body?.islem || 'ozetle' })); }
  catch (e: any) { return res.status(400).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.post('/api/omega/game3d', async (req, res) => {
  const istek = String(req.body?.istek || '').trim();
  if (!istek) return res.status(400).json({ ok: false, error: 'Oyun fikri boş.' });
  try { return res.json(await oyun3BUret(istek)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});

app.get('/api/omega/lifeos', async (_req, res) => {
  try { return res.json(await lifeOsOzetUret(state.messages)); }
  catch (e: any) { return res.status(500).json({ ok: false, error: String(e?.message || e).slice(0, 220) }); }
});
app.post('/api/omega/lifeos/log', (req, res) => {
  const metin = String(req.body?.metin || '').trim();
  if (!metin) return res.status(400).json({ ok: false, error: 'Kayıt metni boş.' });
  return res.json({ ok: true, kayitlar: lifeOsKayitEkle({ metin, kategori: req.body?.kategori, enerji: Number(req.body?.enerji || 8) }) });
});

// 2. ÖZELLİK: Jarvis & Friday Podcast Stüdyosu
app.get('/api/podcast', (_req, res) => res.json({ ok: true, podcasts: podcastListele() }));
app.post('/api/podcast', async (req, res) => {
  const kaynakTipi = ['konu', 'url', 'youtube', 'pdf'].includes(req.body?.kaynakTipi) ? req.body.kaynakTipi : 'konu';
  const icerik = String(req.body?.icerik || '').trim();
  if (!icerik) return res.status(400).json({ error: 'Konu, link veya PDF gerekli.' });
  try {
    const podcast = await podcastUret({
      kaynakTipi,
      icerik,
      dosyaAdi: req.body?.dosyaAdi ? String(req.body.dosyaAdi) : undefined,
      stil: req.body?.stil,
    });
    return res.json({ ok: true, podcast });
  } catch (e: any) {
    return res.status(500).json({ error: String(e?.message || e).slice(0, 220) });
  }
});
app.delete('/api/podcast/:id', (req, res) => res.json({ ok: podcastSil(String(req.params.id)) }));
app.post('/api/podcast/ses-parca', async (req, res) => {
  const konusmaci = req.body?.konusmaci === 'friday' ? 'friday' : 'jarvis';
  const metin = String(req.body?.metin || '').trim();
  if (!metin) return res.status(400).end();
  try {
    const s = await podcastParcaSesi(konusmaci, metin);
    if (!s) return res.status(503).end();
    res.setHeader('Content-Type', s.mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.end(s.buf);
  } catch {
    return res.status(503).end();
  }
});
app.get('/api/podcast/:id/mp3', async (req, res) => {
  try {
    const p = podcastAl(String(req.params.id));
    if (!p) return res.status(404).json({ error: 'Podcast bulunamadı' });
    const tam = await podcastTamMp3(p.id);
    if (!tam) return res.status(503).json({ error: 'Ses üretilemedi' });
    const ad = tam.baslik.replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ_-]+/g, '_').slice(0, 50) || 'jarvis-podcast';
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', `attachment; filename="${ad}.mp3"`);
    return res.end(tam.buf);
  } catch (e: any) {
    return res.status(500).json({ error: String(e?.message || e) });
  }
});

// 3. ÖZELLİK: Akıllı PDF, Flashcard & Deneme Koçu (SM-2 Aralıklı Tekrar)
app.get('/api/ders', (_req, res) => res.json({ ok: true, ...dersDurum() }));
app.post('/api/ders/uret', async (req, res) => {
  const kaynakTipi = ['konu', 'not', 'pdf'].includes(req.body?.kaynakTipi) ? req.body.kaynakTipi : 'konu';
  const icerik = String(req.body?.icerik || '').trim();
  if (!icerik) return res.status(400).json({ error: 'Konu, ders notu veya PDF gerekli.' });
  try {
    const set = await dersSetiUret({
      baslik: req.body?.baslik ? String(req.body.baslik) : undefined,
      kaynakTipi,
      icerik,
      dosyaAdi: req.body?.dosyaAdi ? String(req.body.dosyaAdi) : undefined,
      kartSayisi: req.body?.kartSayisi,
      soruSayisi: req.body?.soruSayisi,
    });
    return res.json({ ok: true, set, ...dersDurum() });
  } catch (e: any) {
    return res.status(500).json({ error: String(e?.message || e).slice(0, 220) });
  }
});
app.delete('/api/ders/:id', (req, res) => res.json({ ok: dersSetiSil(String(req.params.id)), ...dersDurum() }));
app.post('/api/ders/kart', (req, res) => {
  const puan = Math.max(1, Math.min(4, Number(req.body?.puan || 3))) as 1 | 2 | 3 | 4;
  const kart = kartDegerlendir(String(req.body?.setId || ''), String(req.body?.kartId || ''), puan);
  if (!kart) return res.status(404).json({ error: 'Kart bulunamadı' });
  return res.json({ ok: true, kart, ...dersDurum() });
});
app.post('/api/ders/soru', (req, res) => {
  const soru = soruCevapKaydet(String(req.body?.setId || ''), String(req.body?.soruId || ''), Boolean(req.body?.dogruMu));
  if (!soru) return res.status(404).json({ error: 'Soru bulunamadı' });
  return res.json({ ok: true, soru, ...dersDurum() });
});

// 4. ÖZELLİK: Etkileşimli Zihin Haritası (Mind Map) Stüdyosu
app.get('/api/zihin', (_req, res) => res.json({ ok: true, haritalar: zihinListele() }));
app.post('/api/zihin', async (req, res) => {
  const konu = String(req.body?.konu || '').trim();
  if (!konu) return res.status(400).json({ error: 'Konu gerekli.' });
  try {
    const harita = await zihinHaritasiUret(konu);
    return res.json({ ok: true, harita, haritalar: zihinListele() });
  } catch (e: any) {
    return res.status(500).json({ error: String(e?.message || e).slice(0, 220) });
  }
});
app.post('/api/zihin/:id/genislet', async (req, res) => {
  try {
    const harita = await zihinDaliGenislet(String(req.params.id), String(req.body?.dalId || ''));
    if (!harita) return res.status(404).json({ error: 'Harita veya dal bulunamadı.' });
    return res.json({ ok: true, harita, haritalar: zihinListele() });
  } catch (e: any) {
    return res.status(500).json({ error: String(e?.message || e).slice(0, 220) });
  }
});
app.delete('/api/zihin/:id', (req, res) => res.json({ ok: zihinSil(String(req.params.id)), haritalar: zihinListele() }));

// 5. ÖZELLİK: Tek Komutluk Makro Rutinler
app.get('/api/makro', (_req, res) => res.json({ ok: true, makrolar: makrolariListele() }));
app.post('/api/makro', (req, res) => {
  const makro = makroKaydet(req.body || {});
  return res.json({ ok: true, makro, makrolar: makrolariListele() });
});
app.delete('/api/makro/:id', (req, res) => res.json({ ok: makroSil(String(req.params.id)), makrolar: makrolariListele() }));
app.post('/api/makro/calistir', async (req, res) => {
  const idVeyaAd = String(req.body?.id || req.body?.ad || '').trim();
  if (!idVeyaAd) return res.status(400).json({ error: 'Makro adı veya kimliği gerekli.' });
  try {
    const sonuc = await makroCalistir(idVeyaAd);
    broadcast({ type: 'mark6_makro', sonuc });
    return res.json(sonuc);
  } catch (e: any) {
    return res.status(404).json({ error: String(e?.message || e) });
  }
});

// Masaüstü sayfası uyanış olayını görünürken aldı: kanıt
app.post('/api/guc/onay', (req, res) => {
  const ok = onayTakibi.onayla(String(req.body?.id ?? ''));
  res.json({ ok });
});

// Çekim öncesi kontrol listesi
app.get('/api/guc/durum', async (_req, res) => {
  const [kapak, koruyucu] = await Promise.all([guc.kapakKapaliMi(), guc.ekranKoruyucuSuresi()]);
  kapakKapali = kapak;
  res.json({
    destekli: guc.destekli, neden: guc.nedenDevreDisi, acik: gucCfg().acik, hedef: gucCfg().hedef, dinleyen: gucCfg().dinleyen,
    uykuEngeli: guc.uykuEngelliMi, kapakKapali: kapak, ekranKoruyucuSn: koruyucu,
    hedefBagli: presence().includes(gucCfg().hedef), dinleyenBagli: presence().includes(gucCfg().dinleyen),
    tarayici: guc.tarayici, sonSureMs: onayTakibi.sonSureMs, sonDurum: onayTakibi.sonDurum,
  });
});

app.post('/api/sleep', (_req, res) => {
  console.log('[uyanış] tüm cihazlar uykuya');
  broadcast({ type: 'sleep' });
  res.json({ ok: true });
});

app.post('/api/clear', (_req, res) => {
  state.messages = [];
  state.lastClient = null;
  state.lastDevice = null;
  saveState();
  broadcast({ type: 'cleared' });
  res.json({ ok: true });
});

// ---------- Sohbet: sahneler hazır oldukça akar ----------
let busy = false;
let busySince = 0;
app.post('/api/chat', async (req, res) => {
  // Tarayıcının ses tanımasından gelen metinde de yanlış duyulmuş hitap düzelir ("Cervis" → "Jarvis")
  const text = hitapDuzelt(String(req.body.text || '').trim().slice(0, 2000));
  const image = typeof req.body.image === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(req.body.image) ? req.body.image : undefined;
  const client = String(req.body.client || '');
  const device = asDevice(req.body.device);
  // Uzay Laboratuvarı açıksa ekrandaki durum (istemcinin gönderdiği JSON, en çok 24 KB; tarama sonuçları dahil)
  const labRaw = req.body.lab && typeof req.body.lab === 'object' ? JSON.stringify(req.body.lab) : '';
  const labOk = !!labRaw && labRaw.length <= 24_000;
  // Gece Gökyüzü Modu açıksa ekranın özeti (istemci hesaplar: katalog + astrometri çözümü)
  const gokRaw = req.body.gok && typeof req.body.gok === 'object' ? JSON.stringify(req.body.gok) : '';
  const gokOk = !!gokRaw && gokRaw.length <= 32_000 && Array.isArray(req.body.gok.yildizlar);
  if (!text && !image) return res.status(400).json({ error: 'boş mesaj' });
  // Karar sorusu ("Bu iş teklifini kabul edeyim mi?") → Jarvis ve Friday tartışır (Toplantı Odası)
  if (!image && otomatikTartisma(text)) {
    const m: StoredMessage = { role: 'user', text, device, at: new Date().toISOString() };
    state.messages.push(m);
    broadcast({ type: 'user', message: m, origin: client });
    void toplantiBaslat({ mod: 'tartisma', konu: text, origin: client }).catch(e => console.warn('[toplantı]', e));
    return res.json({ ok: true, toplanti: true });
  }
  if (busy && Date.now() - busySince > 45_000) busy = false;
  if (busy) return res.status(409).json({ error: 'Jarvis şu an başka bir cevabı hazırlıyor' });
  busy = true;
  busySince = Date.now();
  const t0 = Date.now();

  const prevDevice = state.lastDevice;
  if (state.lastClient && state.lastClient !== client && prevDevice && prevDevice !== device) {
    broadcast({ type: 'handoff', from: prevDevice, to: device, toClient: client });
  }
  state.lastClient = client;
  state.lastDevice = device;

  // Ses bu cevaba sabitlenir: cevap sürerken Ayarlar'dan değişse de bu cevap tek sesle biter.
  const voice = { ...currentVoice() };
  const replyId = randomUUID();
  const userMsg: StoredMessage = { role: 'user', text: image ? `📷 ${text || 'Bu ne?'}` : text, device, at: new Date().toISOString() };
  const history = state.messages.slice();
  state.messages.push(userMsg);
  broadcast({ type: 'user', message: userMsg, origin: client });
  // Açılışın sesi diskte hazır: brifing yazılmayı beklemeden Jarvis hemen cevap versin.
  if (BRIEF_TRIGGER.test(text)) broadcast({ type: 'opening', text: BRIEF_OPENING, voice, origin: client });

  let total = 0;
  let firstTts = false;
  setLabRequest(labOk ? { ctx: req.body.lab, client } : null);
  const lab = labOk ? labNote() : undefined;
  setGokRequest(gokOk ? { ctx: req.body.gok as GokBaglam, client } : null);
  const gok = gokNote();
  // Kitap sohbeti: { id, ilk } (istemci sohbet modundayken gönderir)
  const ks = req.body.kitapSohbeti;
  const kitapNotu = ks && typeof ks.id === 'string' ? kitapSohbetiNotu(ks.id, ks.ilk === true) ?? undefined : undefined;
  try {
    // "Derin araştır: ..." veya "Alt ajanlarla araştır ..." → 3 paralel Hermes alt ajanı!
    const derinM = !image ? /^(?:jarvis[,\s]+)?(?:derin\s+ara[şs]t[ıi]r|alt\s*ajan(?:lar(?:la)?)?\s*(?:ara[şs]t[ıi]r|analiz\s*et)|hermes\s+ara[şs]t[ıi]r)[:\s,-]*(.+)$/i.exec(text) : null;
    if (derinM && derinM[1].trim().length >= 3) {
      const konu = derinM[1].trim();
      broadcast({ type: 'progress', line: '🤖 Hermes 3 paralel alt ajanı başlattı…', origin: client });
      const kayit = await altAjanCalistir(konu, adimlar => {
        const biten = adimlar.filter(a => a.durum === 'tamam').length;
        broadcast({ type: 'progress', line: `🤖 Alt ajanlar: ${biten}/4 tamamlandı`, origin: client });
        broadcast({ type: 'hermes_alt_ajan', gorev: konu, adimlar });
      });
      const sahne = {
        ses: kayit.kisaOzet || 'Paralel alt ajan raporu hazır efendim.',
        gorsel: { tip: 'ikon' as const, ikon: 'sparkles' as const, baslik: 'Hermes Alt Ajan Raporu', alt: `${Math.round(kayit.sureMs / 1000)} sn · 3 paralel ajan` },
      };
      broadcast({ type: 'scene', replyId, index: 0, sahne, voice, origin: client });
      broadcast({ type: 'scene_end', replyId, count: 1, origin: client });
      const full = {
        id: replyId,
        sahneler: [sahne],
        detay: kayit.rapor,
        model: 'hermes-swarm (3× gemini-3.5)',
        router: 'hermes',
        tool_log: kayit.adimlar.map(a => `${a.baslik}: ${a.ms} ms`),
        device,
        created_at: kayit.tarih,
        voice,
      };
      const msg: StoredMessage = { role: 'assistant', text: sahne.ses, device, at: full.created_at, reply: full };
      state.messages.push(msg);
      saveState();
      broadcast({ type: 'reply', message: msg, origin: client });
      void konusmadanOgren(konu, kayit.kisaOzet, broadcast);
      return res.json({ ok: true, scenes: 1, message: msg });
    }

    // Tek Komutluk Makro Rutinler ("Ders Modu", "Sabah Başlat", "Gece Modu", "Oyun Modu")
    if (!image && text.length <= 65) {
      const lowTxt = text.toLocaleLowerCase('tr');
      const eslesenMakro = makrolariListele().find(m =>
        m.tetikleyiciler.some(t => lowTxt.includes(t.toLocaleLowerCase('tr'))),
      );
      if (eslesenMakro) {
        broadcast({ type: 'progress', line: `${eslesenMakro.ikon} ${eslesenMakro.ad} çalıştırılıyor…`, origin: client });
        const sonuc = await makroCalistir(eslesenMakro.id);
        broadcast({ type: 'mark6_makro', sonuc, origin: client });
        const sahne = {
          ses: sonuc.sesMetni,
          gorsel: {
            tip: 'kart' as const,
            baslik: `${eslesenMakro.ikon} ${eslesenMakro.ad}`,
            maddeler: sonuc.uygulananlar.slice(0, 5).map(u => ({ ikon: 'sparkles' as const, metin: u })),
          },
        };
        broadcast({ type: 'scene', replyId, index: 0, sahne, voice, origin: client });
        broadcast({ type: 'scene_end', replyId, count: 1, origin: client });
        const full = {
          id: replyId,
          sahneler: [sahne],
          detay: `**${eslesenMakro.ad}** çalıştırıldı:\n` + sonuc.uygulananlar.map(u => `- ${u}`).join('\n') + (sonuc.brifingMetni ? `\n\n${sonuc.brifingMetni}` : ''),
          model: 'mark6-makro',
          router: 'mark6',
          tool_log: sonuc.uygulananlar,
          device,
          created_at: new Date().toISOString(),
          voice,
        };
        const msg: StoredMessage = { role: 'assistant', text: sahne.ses, device, at: full.created_at, reply: full };
        state.messages.push(msg);
        saveState();
        broadcast({ type: 'reply', message: msg, origin: client });
        return res.json({ ok: true, scenes: 1, message: msg });
      }
    }

    // Zihin Haritası sesli kısayolu ("... zihin haritası çıkar" / "... şeması yap")
    const zihinM = !image ? /^(?:jarvis[,\s]+)?(.+?)\s+(?:zihin\s+haritas[ıi]|mind\s*map|kavram\s+haritas[ıi]|tepkimeleri\s+[şs]emas[ıi]|[şs]emas[ıi])\s*(?:[çc][ıi]kar|yap|olu[şs]tur|[çc]iz)?[.!?]*$/i.exec(text) : null;
    if (zihinM && zihinM[1].trim().length >= 3) {
      const konu = zihinM[1].trim();
      broadcast({ type: 'progress', line: `🧠 Zihin haritası çiziliyor: ${konu.slice(0, 36)}…`, origin: client });
      const harita = await zihinHaritasiUret(konu);
      broadcast({ type: 'mark6_zihin', harita, origin: client });
      const sahne = {
        ses: `${harita.baslik} zihin haritanız ${harita.dallar.length} ana dal ile çizildi efendim. Üzerine S-Pen ile not alabilir veya PNG indirebilirsiniz.`,
        gorsel: {
          tip: 'kart' as const,
          baslik: `🧠 ${harita.baslik}`,
          maddeler: harita.dallar.slice(0, 5).map(d => ({ ikon: 'sparkles' as const, metin: `${d.ikon} ${d.baslik}` })),
        },
      };
      broadcast({ type: 'scene', replyId, index: 0, sahne, voice, origin: client });
      broadcast({ type: 'scene_end', replyId, count: 1, origin: client });
      const full = {
        id: replyId,
        sahneler: [sahne],
        detay: `**${harita.baslik}**\n\n` + harita.dallar.map(d => `### ${d.ikon} ${d.baslik}\n${d.not}\n` + d.altDallar.map(a => `- **${a.baslik}:** ${a.not}`).join('\n')).join('\n\n'),
        model: 'mark6-zihin',
        router: 'mark6',
        tool_log: [`Zihin Haritası: ${harita.dallar.length} dal`],
        device,
        created_at: harita.tarih,
        voice,
      };
      const msg: StoredMessage = { role: 'assistant', text: sahne.ses, device, at: full.created_at, reply: full };
      state.messages.push(msg);
      saveState();
      broadcast({ type: 'reply', message: msg, origin: client });
      return res.json({ ok: true, scenes: 1, message: msg });
    }

    // 0 ms Android Tablet Sistem Ayarı & Hızlı Ekran Kontrolü (ana HUD sohbetinden de doğrudan çalışır!)
    if (!image && text.length <= 80) {
      const low = text.toLocaleLowerCase('tr').replace(/^(jarvis[,\s]+)/, '').trim();
      let hizliAksiyon: { islem: string; hedef?: string; mod?: string; gorev?: string; baslik: string; ses: string } | null = null;
      if (/(wi-?fi|kablosuz|internet)\s*(ayar|men[üu]|a[çc]|gir|g[öo]ster)/.test(low) || /^wi-?fi\s*a[çc]$/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'wifi', baslik: 'Wi-Fi Ayarları', ses: 'Wi-Fi ayarlarını açıyorum efendim.' };
      } else if (/bluetooth/.test(low) && /(ayar|a[çc]|gir|g[öo]ster)/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'bluetooth', baslik: 'Bluetooth Ayarları', ses: 'Bluetooth ayarlarını açıyorum efendim.' };
      } else if (/(ekran|parlakl[ıi]k|gezinme)\s*(ayar|men[üu])/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'ekran', baslik: 'Ekran Ayarları', ses: 'Ekran ayarlarını açıyorum efendim.' };
      } else if (/(ses|zil)\s*ayar/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'ses', baslik: 'Ses Ayarları', ses: 'Ses ayarlarını açıyorum efendim.' };
      } else if (/(pil|batarya)\s*ayar/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'pil', baslik: 'Pil Ayarları', ses: 'Pil ayarlarını açıyorum efendim.' };
      } else if (/(konum|gps)\s*ayar/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'konum', baslik: 'Konum Ayarları', ses: 'Konum ayarlarını açıyorum efendim.' };
      } else if (/^(tablet\s+)?ayarlar[ıi]n?[ıi]?\s*a[çc]$/.test(low)) {
        hizliAksiyon = { islem: 'ayar_ac', hedef: 'genel', baslik: 'Tablet Ayarları', ses: 'Tablet ayarlarını açıyorum efendim.' };
      } else if (/(daire\s*i[çc]ine\s*al|jarvis\s*lens)/.test(low)) {
        hizliAksiyon = { islem: 'lens', baslik: 'Jarvis Lens', ses: 'Jarvis Lens hazır efendim, S-Pen ile daire içine alabilirsiniz.' };
      } else if (/(ekran[ıi]\s*[çc]evir|canl[ıi]\s*[çc]evir)/.test(low)) {
        hizliAksiyon = { islem: 'canli_cevir', mod: 'cevir', baslik: 'Canlı Ekran Çevirisi', ses: 'Canlı ekran çevirisini başlatıyorum efendim.' };
      }
      if (hizliAksiyon) {
        broadcast({ type: 'tablet_kontrol', ...hizliAksiyon, origin: client });
        const sahne = {
          ses: hizliAksiyon.ses,
          gorsel: { tip: 'ikon' as const, ikon: 'sparkles' as const, baslik: hizliAksiyon.baslik, alt: 'Android 17 · Canlı Kontrol' },
        };
        broadcast({ type: 'scene', replyId, index: 0, sahne, voice, origin: client });
        broadcast({ type: 'scene_end', replyId, count: 1, origin: client });
        const full = {
          id: replyId,
          sahneler: [sahne],
          detay: hizliAksiyon.ses,
          model: 'mark6-tablet',
          router: 'mark6',
          tool_log: [`tablet_kontrol: ${hizliAksiyon.islem}`],
          device,
          created_at: new Date().toISOString(),
          voice,
        };
        const msg: StoredMessage = { role: 'assistant', text: sahne.ses, device, at: full.created_at, reply: full };
        state.messages.push(msg);
        saveState();
        broadcast({ type: 'reply', message: msg, origin: client });
        return res.json({ ok: true, scenes: 1, message: msg });
      }
    }

    // Doğrudan Görsel / Fotoğraf / Çizim İsteği (YouTube videosu YERİNE gerçek yüksek çözünürlüklü görsel!)
    if (!image && text.length <= 160 && !/\b(video|youtube|klip|fragman|izle|m[üu]zik|şark[ıi])\b/i.test(text)) {
      const gorselIster = /(g[öo]rsel(?:i|ini)?|foto[ğg]raf(?:[ıi]|ın[ıi])?|resim(?:i|ini)?|resm(?:i|ini)?|duvar\s*ka[ğg][ıi]d[ıi]|wallpaper)/i.test(text)
        && /(g[öo]ster|ver|bul|[çc]iz|olu[şs]tur|[üu]ret|yap|tasarla|getir|at|istiyorum|bakar\s*m[ıi]s[ıi]n|nas[ıi]l)/i.test(text);
      const direktCiz = /^(?:jarvis[,\s]+)?(?:bana\s+)?(.+?)\s+(?:[çc]iz|resmet|tasarla)[.!?]*$/i.test(text);
      if (gorselIster || direktCiz) {
        const cizimMi = /([çc]iz|olu[şs]tur|[üu]ret|tasarla|resmet|hayal|duvar\s*ka[ğg][ıi]d[ıi]|wallpaper|anime|karikat[üu]r|f[üu]t[üu]ristik)/i.test(text);
        const konu = text
          .replace(/^(?:jarvis[,\s]+)/i, '')
          .replace(/\b(bana|bir\s*tane|bitane|bir|l[üu]tfen|hakk[ıi]nda|ile\s+ilgili|g[öo]rsel(?:i|ini)?|foto[ğg]raf(?:[ıi]|ın[ıi])?|resm(?:i|ini)?|resim(?:i|ini)?|g[öo]ster(?:ir\s*misin)?|ver(?:ir\s*misin)?|bul(?:ur\s*musun)?|[çc]iz(?:er\s*misin)?|olu[şs]tur(?:ur\s*musun)?|[üu]ret(?:ir\s*misin)?|yap(?:ar\s*m[ıi]s[ıi]n)?|getir|at|istiyorum)\b/gi, ' ')
          .replace(/[?.!,]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim() || text.trim();
        broadcast({ type: 'progress', line: cizimMi ? `🎨 Görsel üretiliyor: ${konu.slice(0, 42)}…` : `🖼️ Görsel aranıyor: ${konu.slice(0, 42)}…`, origin: client });
        const foto = await gorselBulVeyaUret(konu, cizimMi);
        if (foto) {
          const baslik = konu.charAt(0).toLocaleUpperCase('tr') + konu.slice(1);
          const ses = foto.kind === 'temsili'
            ? `${baslik} görselini sizin için oluşturdum efendim, ekranda inceleyebilirsiniz.`
            : `${baslik} görselini buldum efendim, ekranda gösteriyorum.`;
          const sahne = {
            ses,
            gorsel: {
              tip: 'kisi_yer' as const,
              baslik: baslik.slice(0, 60),
              ozet: foto.credit,
              foto,
            },
          };
          broadcast({ type: 'scene', replyId, index: 0, sahne, voice, origin: client });
          broadcast({ type: 'scene_end', replyId, count: 1, origin: client });
          const full = {
            id: replyId,
            sahneler: [sahne],
            detay: `### 🖼️ ${baslik}\n\n![${baslik}](${foto.url})\n\n*Kaynak: ${foto.credit}*`,
            model: foto.kind === 'temsili' ? 'gemini-image' : 'wikimedia-image',
            router: 'mark6-gorsel',
            tool_log: [`gorsel_goster: ${foto.credit}`],
            device,
            created_at: new Date().toISOString(),
            voice,
          };
          const msg: StoredMessage = { role: 'assistant', text: ses, device, at: full.created_at, reply: full };
          state.messages.push(msg);
          saveState();
          broadcast({ type: 'reply', message: msg, origin: client });
          return res.json({ ok: true, scenes: 1, message: msg });
        }
      }
    }

    const reply = await runJarvis({
      text,
      image,
      lab,
      gok,
      kitapNotu,
      device,
      prevDevice,
      history,
      photoMode: state.photoMode,
      progress: line => broadcast({ type: 'progress', line, origin: client }),
      onScene: (index, sahne) => {
        total = index + 1;
        broadcast({ type: 'scene', replyId, index, sahne, voice, origin: client });
        // Sesi sahne gelir gelmez üret (aynı anda en fazla 3; istemcinin isteği bu işi paylaşır).
        synthesize(sahne.ses, voice, `sahne ${index + 1}`).then(s => {
          if (s && !firstTts) {
            firstTts = true;
            console.log(`[zaman] ilk TTS hazır · sahne ${index + 1} · ${Date.now() - t0} ms`);
          }
        }).catch(() => {});
      },
      onSceneUpdate: (index, foto) => broadcast({ type: 'scene_update', replyId, index, foto, origin: client }),
      onScenesDone: count => broadcast({ type: 'scene_end', replyId, count, origin: client }),
    });
    const full = { ...reply, id: replyId, voice };
    console.log(`[beyin] ${full.router} → ${full.model} · ${full.sahneler.length} sahne · ${Date.now() - t0} ms`);
    const msg: StoredMessage = { role: 'assistant', text: full.sahneler.map(s => s.ses).join(' '), device, at: full.created_at, reply: full };
    state.messages.push(msg);
    saveState();
    broadcast({ type: 'reply', message: msg, origin: client });
    // Hermes Kapalı Öğrenme Döngüsü: arka planda (0 ms gecikme) kalıcı hafıza ve beceri çıkarır
    void konusmadanOgren(text, msg.text, broadcast);
    res.json({ ok: true, scenes: total, message: msg });
  } catch (e: any) {
    console.error(e);
    broadcast({ type: 'error', error: String(e?.message || e), origin: client });
    res.status(500).json({ error: String(e?.message || e) });
  } finally {
    busy = false;
    setLabRequest(null);
    setGokRequest(null);
  }
});

// Sahne sesi. v = cevaba sabitlenmiş ses (model:voice); i/n yalnızca log için.
app.get('/api/tts', async (req, res) => {
  try {
    const [model, voice] = String(req.query.v || '').split(':');
    const sel: VoiceSel = model && voice ? { model, voice, speed: currentVoice().speed } : currentVoice();
    if (!validVoice(sel) || !ttsEnabled(sel)) return res.status(204).end();
    const label = req.query.i ? `sahne ${req.query.i}/${req.query.n ?? '?'}` : 'istek';
    // ElevenLabs: önceki/sonraki cümle bağlamı (tonlama cümleden cümleye kopmasın)
    const ctx = { prev: req.query.prev ? String(req.query.prev).slice(0, 500) : undefined, next: req.query.next ? String(req.query.next).slice(0, 500) : undefined };
    const speech = await synthesize(String(req.query.text || '').slice(0, 1000), sel, label, false, ctx);
    if (!speech) return res.status(503).end(); // istemci bir kez yeniden dener, olmazsa cevabın kalanı tarayıcı sesine geçer
    res.setHeader('Content-Type', speech.mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(speech.buf);
  } catch (e) {
    console.error('TTS hatası:', e);
    res.status(503).end();
  }
});

// ---------- Ses tanıma: MediaRecorder kaydı → RouteLLM ----------
app.post('/api/stt', express.raw({ type: ['audio/*', 'video/webm', 'video/mp4', 'application/octet-stream'], limit: '10mb' }), async (req, res) => {
  const mime = String(req.headers['content-type'] || '');
  if (!sttVar()) return res.status(501).json({ error: 'sunucuda ses tanıma yok', tarayici: true });
  if (!Buffer.isBuffer(req.body) || req.body.length < 400) return res.status(400).json({ error: 'kayıt boş' });
  try {
    // Bağlam: son konuşma (belirsiz kelime doğru seçilsin, "ağır gelmesi" → "yağmur gelmesi" olmasın)
    const r = await transcribe(req.body, mime, state.messages.slice(-4).map(m => m.text));
    console.log(`[stt] ${r.model} · ${mime.split(';')[0]} · ${Math.round(req.body.length / 1024)} KB · ${r.ms} ms · "${r.text.slice(0, 60)}"`);
    res.json(r);
  } catch (e: any) {
    console.warn(`[stt] ${STT_MODEL} başarısız: ${String(e?.message || e).slice(0, 120)}`);
    res.status(502).json({ error: 'ses yazıya çevrilemedi' });
  }
});

// İstemcinin ölçtüğü süreler (ilk ses çalmaya başladı vb.) sunucu loguna düşsün.
app.post('/api/metrics', (req, res) => {
  const { event, ms, detail } = req.body ?? {};
  if (typeof event === 'string' && typeof ms === 'number') console.log(`[zaman] istemci · ${event} · ${Math.round(ms)} ms${detail ? ' · ' + String(detail).slice(0, 80) : ''}`);
  res.json({ ok: true });
});

// Yapay zekayla üretilmiş görseller
app.get('/api/genimg/:file', (req, res) => {
  const file = path.basename(req.params.file);
  if (!/^[0-9a-f]{20}\.(png|jpg|webp)$/.test(file)) return res.status(404).end();
  res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  res.sendFile(path.join(IMG_DIR, file), err => err && res.status(404).end());
});

// Haber fotoğrafları için proxy (bazı siteler başka sitelerden gösterimi engelliyor)
app.get('/api/img', async (req, res) => {
  const u = String(req.query.u || '');
  if (!knownImageUrls.has(u)) return res.status(404).end();
  try {
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) return res.status(502).end();
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch {
    res.status(502).end();
  }
});

const JARVIS_SURUM = '7.0.0';
const ROMA = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
const MAJOR = Math.max(1, Number(JARVIS_SURUM.split('.')[0]) || 1);
const JARVIS_MARK = `Mark-${ROMA[MAJOR] || MAJOR}`;
const JARVIS_APK_AD = `Jarvis-${JARVIS_MARK}.apk`;

// Üretim: derlenmiş arayüzü aynı porttan sun (tek tünel yeterli)
const dist = path.join(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(dist)) {
  const apkGonder = (_req: express.Request, res: express.Response) => {
    const apk = path.join(dist, 'Jarvis.apk');
    if (!fs.existsSync(apk)) return res.status(404).send(`${JARVIS_APK_AD} bulunamadı`);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${JARVIS_APK_AD}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(apk);
  };
  app.get(`/${JARVIS_APK_AD}`, apkGonder);
  app.get('/Jarvis-Mark-VI.apk', apkGonder);
  app.get('/Jarvis-Mark-V.apk', apkGonder);
  app.get('/Jarvis-Mark-IV.apk', apkGonder);
  app.get('/Jarvis.apk', apkGonder);
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  const v = currentVoice();
  console.log(`Jarvis sunucusu: http://localhost:${PORT}  ${MOCK ? '(DEMO MODU — beyin yok; Ayarlar → Beyin)' : `(beyin: ${PROVIDER.ad} · ${CHAT_MODEL})`}`);
  console.log(`[tts] seslendiren: ${voiceId(v)} · STT: ${STT_MODEL || 'tarayıcı'}`);
  if (PROVIDER.tts === 'chat-audio' && !MOCK && !providerVoices().length) console.warn('[tts] Doğrulanmış ses kataloğu yok: `npm run voices` çalıştırın.');
  warmOpening(v).catch(e => console.warn('Açılış sesi hazırlanamadı:', e));
  warmGreetings(v);
});
