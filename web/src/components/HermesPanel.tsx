// Jarvis Mark VI · Hermes Komuta Merkezi (Tam Sürüm)
// 1) Profiller, Beceriler & Çapraz Oturum Hafıza Araması
// 2) Paralel 3 Alt Ajan (Swarm)
// 3) Zamanlanmış Otomasyonlar, Web Değişim Takibi & Heartbeat
// 4) İzole Kod Çalıştırma Kum Havuzu (JS & Python Sandbox)
// 5) MCP Eklenti Sunucuları & Canlı Web Arama / Sayfa Okuyucu
// 6) Çoklu Kanallar (Telegram, Discord, Slack, WhatsApp, Webhook, Home Assistant) & Güvenlik
import { useEffect, useState } from 'react';
import { authHeaders, headers } from '../lib/api';
import './hermes-panel.css';

export interface HermesProfil {
  id: string;
  ad: string;
  ikon: string;
  aciklama: string;
  talimat: string;
  notlar: string[];
}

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

export interface HermesOtomasyon {
  id: string;
  ad: string;
  komut: string;
  tur: 'gunluk' | 'saatlik' | 'takip';
  saat?: string;
  aralikDk?: number;
  takipUrl?: string;
  aktif: boolean;
  telegramGonder: boolean;
  sonCalisma: string | null;
  sonCikti: string | null;
  calismaSayisi: number;
}

export interface AltAjanAdim {
  ajan: string;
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

export interface McpSunucu {
  id: string;
  ad: string;
  url: string;
  aktif: boolean;
  araclar: { ad: string; aciklama: string }[];
  sonKontrol: string | null;
  hata?: string;
}

interface HermesDurum {
  aktifProfilId: string;
  profiller: HermesProfil[];
  beceriler: HermesBeceri[];
  otomasyonlar: HermesOtomasyon[];
  altAjanGecmisi: AltAjanKayit[];
  mcpSunucular: McpSunucu[];
  guvenlik: { otoOgrenme: boolean; injectionKoruma: boolean; telegramKilidi: boolean; sandboxAcik: boolean; mcpAcik: boolean };
  istatistik: { ogrenilenBeceri: number; ogrenilenHafiza: number; calisanOtomasyon: number; altAjanGorevi: number; telegramMesaji: number; sandboxCalisma: number; mcpCagrisi: number };
  hafizaSayisi: number;
  beyin?: { saglayici: string; model: string; demo: boolean };
  telegram: { aktif: boolean; botAdi: string; izinliChatId: string; sonMesajAt: string | null; tokenVar: boolean };
  kanallar?: {
    discordVar: boolean;
    slackVar: boolean;
    genelWebhookVar: boolean;
    whatsapp: { aktif: boolean; phoneNumberId: string; hedefNumara: string; webhookUrl: string; verifyToken: string; tokenVar: boolean };
    homeAssistant: { aktif: boolean; url: string; tokenVar: boolean };
  };
}

interface AramaSonucu {
  tur: 'hafiza' | 'beceri' | 'sohbet' | 'otomasyon';
  baslik: string;
  icerik: string;
  tarih?: string;
}

type Sekme = 'beceriler' | 'altajan' | 'otomasyon' | 'sandbox' | 'mcp' | 'kanallar';

const ORNEK_JS = `// İzole JS Kum Havuzu — örnek sayısal integral (∫₀¹ x² dx)
const N = 10000;
let sum = 0;
for (let i = 0; i < N; i++) {
  const x = (i + 0.5) / N;
  sum += x * x * (1 / N);
}
console.log("Yaklaşık integral:", sum.toFixed(6), "Kesin (1/3):", (1 / 3).toFixed(6));`;

const ORNEK_PY = `# İzole Python Kum Havuzu — örnek Fibonacci & ortalama
fib = [1, 1]
for _ in range(10):
    fib.append(fib[-1] + fib[-2])
print("Fibonacci:", fib)
print("Toplam:", sum(fib))`;

export function HermesPanel({
  onKapat,
  canliAdimlar,
  onMesaj,
}: {
  onKapat(): void;
  canliAdimlar?: AltAjanAdim[] | null;
  onMesaj?(m: string): void;
}) {
  const [sekme, setSekme] = useState<Sekme>('beceriler');
  const [durum, setDurum] = useState<HermesDurum | null>(null);
  const [bildirim, setBildirim] = useState<{ text: string; err?: boolean } | null>(null);

  // Profiller & Beceriler & Geçmiş Arama
  const [araQ, setAraQ] = useState('');
  const [araSonuc, setAraSonuc] = useState<AramaSonucu[] | null>(null);
  const [beceriAd, setBeceriAd] = useState('');
  const [beceriTetik, setBeceriTetik] = useState('');
  const [beceriTalimat, setBeceriTalimat] = useState('');
  const [yeniProfAd, setYeniProfAd] = useState('');
  const [yeniProfTalimat, setYeniProfTalimat] = useState('');
  const [profNot, setProfNot] = useState('');

  // Alt Ajanlar
  const [ajanGorev, setAjanGorev] = useState('');
  const [ajanCalisiyor, setAjanCalisiyor] = useState(false);
  const [seciliRapor, setSeciliRapor] = useState<AltAjanKayit | null>(null);

  // Otomasyonlar & Heartbeat
  const [otoIfade, setOtoIfade] = useState('');
  const [otoUrl, setOtoUrl] = useState('');
  const [otoTelegram, setOtoTelegram] = useState(true);
  const [otoCalisiyorId, setOtoCalisiyorId] = useState<string | null>(null);
  const [acikOtoCikti, setAcikOtoCikti] = useState<string | null>(null);
  const [heartbeat, setHeartbeat] = useState<any>(null);

  // Kod Kum Havuzu (Sandbox)
  const [sbxDil, setSbxDil] = useState<'js' | 'python'>('js');
  const [sbxKod, setSbxKod] = useState(ORNEK_JS);
  const [sbxCikti, setSbxCikti] = useState<{ ok: boolean; cikti: string; hata?: string; sureMs: number } | null>(null);
  const [sbxMesgul, setSbxMesgul] = useState(false);

  // MCP & Canlı Web
  const [mcpAd, setMcpAd] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpToken, setMcpToken] = useState('');
  const [mcpMesgul, setMcpMesgul] = useState(false);
  const [webQ, setWebQ] = useState('');
  const [webSonuc, setWebSonuc] = useState<{ baslik: string; url: string; ozet: string }[] | null>(null);
  const [sayfaUrl, setSayfaUrl] = useState('');
  const [sayfaMetin, setSayfaMetin] = useState<string | null>(null);

  // Kanallar & Telegram & Home Assistant
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgMesgul, setTgMesgul] = useState(false);
  const [discordUrl, setDiscordUrl] = useState('');
  const [slackUrl, setSlackUrl] = useState('');
  const [genelUrl, setGenelUrl] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waToken, setWaToken] = useState('');
  const [waNumara, setWaNumara] = useState('');
  const [haUrl, setHaUrl] = useState('');
  const [haToken, setHaToken] = useState('');
  const [haCihazlar, setHaCihazlar] = useState<{ id: string; ad: string; durum: string }[] | null>(null);

  const uyari = (text: string, err = false) => {
    setBildirim({ text, err });
    if (!err) onMesaj?.(text);
  };

  const yukle = async () => {
    try {
      const r = await fetch('/api/hermes/durum', { headers: authHeaders() });
      if (!r.ok) throw new Error('Hermes durumu alınamadı');
      const d = (await r.json()) as HermesDurum;
      setDurum(d);
      if (!seciliRapor && d.altAjanGecmisi.length) setSeciliRapor(d.altAjanGecmisi[0]);
      if (d.kanallar?.whatsapp.phoneNumberId) setWaPhoneId(d.kanallar.whatsapp.phoneNumberId);
      if (d.kanallar?.whatsapp.hedefNumara) setWaNumara(d.kanallar.whatsapp.hedefNumara);
      if (d.kanallar?.homeAssistant.url) setHaUrl(d.kanallar.homeAssistant.url);
    } catch (e: any) {
      uyari(e?.message || 'Bağlantı hatası', true);
    }
  };

  useEffect(() => { void yukle(); }, []);

  // ---------- Profiller ----------
  const profilSec = async (id: string) => {
    const r = await fetch('/api/hermes/profil/sec', { method: 'POST', headers: headers(), body: JSON.stringify({ id }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) {
      setDurum(j.durum);
      const p = j.durum.profiller.find((x: HermesProfil) => x.id === id);
      uyari(`👤 Aktif profil: ${p?.ikon || ''} ${p?.ad || id}`);
    }
  };

  const profilOlustur = async () => {
    if (!yeniProfAd.trim() || !yeniProfTalimat.trim()) return uyari('Profil adı ve talimatı yazın.', true);
    const r = await fetch('/api/hermes/profil', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ ad: yeniProfAd.trim(), talimat: yeniProfTalimat.trim() }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return uyari(j.error || 'Profil oluşturulamadı', true);
    setDurum(j.durum);
    setYeniProfAd('');
    setYeniProfTalimat('');
    uyari(`👤 Yeni profil oluşturuldu ve seçildi: ${j.profil.ad}`);
  };

  const profilNotuEkle = async () => {
    if (!profNot.trim()) return;
    const r = await fetch('/api/hermes/profil/not', { method: 'POST', headers: headers(), body: JSON.stringify({ not: profNot.trim() }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) {
      setDurum(j.durum);
      setProfNot('');
      uyari('📝 Profile özel not eklendi.');
    }
  };

  // ---------- Beceriler & Arama ----------
  const gecmisteAra = async () => {
    if (!araQ.trim()) { setAraSonuc(null); return; }
    try {
      const r = await fetch(`/api/hermes/ara?q=${encodeURIComponent(araQ.trim())}`, { headers: authHeaders() });
      const j = await r.json();
      setAraSonuc(j.sonuclar || []);
    } catch { uyari('Arama yapılamadı', true); }
  };

  const beceriEkle = async () => {
    if (!beceriAd.trim() || !beceriTalimat.trim()) return uyari('Beceri adı ve talimatını yazın.', true);
    const r = await fetch('/api/hermes/beceri', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ ad: beceriAd, tetikleyiciler: beceriTetik, talimat: beceriTalimat }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return uyari(j.error || 'Eklenemedi', true);
    setDurum(j.durum);
    setBeceriAd(''); setBeceriTetik(''); setBeceriTalimat('');
    uyari(`🧠 Yeni beceri eklendi: ${j.beceri.ad}`);
  };

  const beceriDurum = async (id: string, aktif: boolean) => {
    const r = await fetch(`/api/hermes/beceri/${encodeURIComponent(id)}`, { method: 'PATCH', headers: headers(), body: JSON.stringify({ aktif }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const beceriSil = async (id: string) => {
    const r = await fetch(`/api/hermes/beceri/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  // ---------- Alt Ajanlar ----------
  const altAjanBaslat = async () => {
    if (ajanGorev.trim().length < 3 || ajanCalisiyor) return;
    setAjanCalisiyor(true);
    setBildirim(null);
    try {
      const r = await fetch('/api/hermes/alt-ajan', { method: 'POST', headers: headers(), body: JSON.stringify({ gorev: ajanGorev.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Alt ajanlar çalıştırılamadı');
      setDurum(j.durum);
      setSeciliRapor(j.kayit);
      setAjanGorev('');
      uyari(`🤖 3 paralel alt ajan raporu ${Math.round((j.kayit.sureMs || 0) / 1000)} sn'de tamamladı!`);
    } catch (e: any) { uyari(e?.message || 'Hata oluştu', true); }
    finally { setAjanCalisiyor(false); }
  };

  // ---------- Otomasyon & Heartbeat ----------
  const otomasyonKur = async () => {
    if (otoIfade.trim().length < 4) return uyari('Örn: Her sabah 08:30 gündem ve dolar özeti çıkar', true);
    const r = await fetch('/api/hermes/otomasyon/dogal', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ ifade: otoIfade.trim(), takipUrl: otoUrl.trim(), telegramGonder: otoTelegram }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return uyari(j.error || 'Otomasyon kurulamadı', true);
    setDurum(j.durum);
    setOtoIfade(''); setOtoUrl('');
    uyari(`⏰ Otomasyon kuruldu: ${j.otomasyon.ad}`);
  };

  const otomasyonCalistir = async (id: string) => {
    setOtoCalisiyorId(id);
    try {
      const r = await fetch(`/api/hermes/otomasyon/${encodeURIComponent(id)}/calistir`, { method: 'POST', headers: headers() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Çalıştırılamadı');
      setDurum(j.durum);
      setAcikOtoCikti(id);
      uyari(`✓ Otomasyon çalıştırıldı: ${j.otomasyon.ad}`);
    } catch (e: any) { uyari(e?.message || 'Hata', true); }
    finally { setOtoCalisiyorId(null); }
  };

  const otomasyonToggle = async (id: string, aktif: boolean) => {
    const r = await fetch(`/api/hermes/otomasyon/${encodeURIComponent(id)}`, { method: 'PATCH', headers: headers(), body: JSON.stringify({ aktif }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const otomasyonSil = async (id: string) => {
    const r = await fetch(`/api/hermes/otomasyon/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const heartbeatKontrol = async () => {
    const r = await fetch('/api/hermes/heartbeat', { headers: authHeaders() });
    if (r.ok) setHeartbeat(await r.json());
  };

  // ---------- Kod Kum Havuzu ----------
  const kodCalistir = async () => {
    if (!sbxKod.trim() || sbxMesgul) return;
    setSbxMesgul(true);
    try {
      const r = await fetch('/api/hermes/sandbox', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ dil: sbxDil, kod: sbxKod }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setSbxCikti({ ok: false, cikti: '', hata: j.error || 'Çalıştırılamadı', sureMs: 0 });
      } else {
        setSbxCikti({ ok: j.ok, cikti: j.cikti || '', hata: j.hata, sureMs: j.sureMs || 0 });
        if (j.durum) setDurum(j.durum);
      }
    } catch (e: any) {
      setSbxCikti({ ok: false, cikti: '', hata: e?.message || 'Hata', sureMs: 0 });
    } finally {
      setSbxMesgul(false);
    }
  };

  // ---------- MCP & Canlı Web ----------
  const mcpBagla = async () => {
    if (!mcpAd.trim() || !mcpUrl.trim()) return uyari('MCP sunucu adı ve URL gerekli.', true);
    setMcpMesgul(true);
    try {
      const r = await fetch('/api/hermes/mcp', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ ad: mcpAd.trim(), url: mcpUrl.trim(), token: mcpToken.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'MCP bağlanamadı');
      setDurum(j.durum);
      setMcpAd(''); setMcpUrl(''); setMcpToken('');
      uyari(`🔌 MCP bağlandı: ${j.sunucu.ad} (${j.sunucu.araclar?.length ?? 0} araç keşfedildi!)`);
    } catch (e: any) { uyari(e?.message || 'MCP hatası', true); }
    finally { setMcpMesgul(false); }
  };

  const mcpYenile = async (id: string) => {
    const r = await fetch(`/api/hermes/mcp/${encodeURIComponent(id)}/yenile`, { method: 'POST', headers: headers() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) { setDurum(j.durum); uyari(`✓ MCP araçları güncellendi (${j.aracSayisi} araç).`); }
    else uyari(j.error || 'Yenilenemedi', true);
  };

  const mcpSil = async (id: string) => {
    const r = await fetch(`/api/hermes/mcp/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const canliWebAra = async () => {
    if (!webQ.trim()) return;
    const r = await fetch(`/api/hermes/web/ara?q=${encodeURIComponent(webQ.trim())}`, { headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    setWebSonuc(j.sonuclar || []);
  };

  const canliSayfaOku = async () => {
    if (!sayfaUrl.trim()) return;
    setSayfaMetin('Sayfa okunuyor…');
    const r = await fetch('/api/hermes/web/oku', { method: 'POST', headers: headers(), body: JSON.stringify({ url: sayfaUrl.trim() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setSayfaMetin(`Hata: ${j.hata || j.error || 'Okunamadı'}`);
    else setSayfaMetin(`${j.baslik}\n${'─'.repeat(32)}\n${j.metin}`);
  };

  // ---------- Güvenlik & Kanallar ----------
  const guvenlikGuncelle = async (patch: Partial<HermesDurum['guvenlik']>) => {
    const r = await fetch('/api/hermes/guvenlik', { method: 'POST', headers: headers(), body: JSON.stringify(patch) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) setDurum(j.durum);
  };

  const telegramBagla = async () => {
    if (!tgToken.trim()) return uyari('BotFather token yapıştırın.', true);
    setTgMesgul(true);
    try {
      const r = await fetch('/api/hermes/telegram/bagla', { method: 'POST', headers: headers(), body: JSON.stringify({ token: tgToken.trim(), izinliChatId: tgChatId.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.hata || j.error || 'Bağlanamadı');
      setDurum(j.durum); setTgToken('');
      uyari(`📡 @${j.botAdi} 7/24 Webhook ile bağlandı! Telegram'da bota /start yaz.`);
    } catch (e: any) { uyari(e?.message || 'Telegram hatası', true); }
    finally { setTgMesgul(false); }
  };

  const telegramTest = async () => {
    setTgMesgul(true);
    try {
      const r = await fetch('/api/hermes/telegram/test', { method: 'POST', headers: headers() });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Gönderilemedi');
      uyari('✓ Test mesajı Telegram\'a gönderildi!');
    } catch (e: any) { uyari(e?.message || 'Hata', true); }
    finally { setTgMesgul(false); }
  };

  const telegramKopart = async () => {
    const r = await fetch('/api/hermes/telegram/kopart', { method: 'POST', headers: headers() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) { setDurum(j.durum); uyari('Telegram bağlantısı kaldırıldı.'); }
  };

  const kanallariKaydet = async (payload: Record<string, unknown>, mesaj: string) => {
    const r = await fetch('/api/hermes/kanallar', { method: 'POST', headers: headers(), body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.durum) { setDurum(j.durum); uyari(mesaj); }
    else uyari(j.error || 'Kaydedilemedi', true);
  };

  const kanallariTestEt = async () => {
    const r = await fetch('/api/hermes/kanallar/test', { method: 'POST', headers: headers() });
    const j = await r.json().catch(() => ({}));
    if (r.ok) uyari(`✓ Test bildirimi gönderildi: ${(j.gonderilen || []).join(', ')}`);
    else uyari(j.error || 'Aktif kanal yok', true);
  };

  const haDurumGetir = async () => {
    const r = await fetch('/api/hermes/ha/durum', { headers: authHeaders() });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.cihazlar) { setHaCihazlar(j.cihazlar); uyari(`🏠 ${j.cihazlar.length} Home Assistant cihazı bulundu.`); }
    else uyari(j.hata || j.error || 'Home Assistant bağlanamadı', true);
  };

  const haToggle = async (entityId: string) => {
    const domain = entityId.split('.')[0];
    const r = await fetch('/api/hermes/ha/servis', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ domain, service: 'toggle', entityId }),
    });
    if (r.ok) { uyari(`🏠 ${entityId} değiştirildi.`); void haDurumGetir(); }
    else uyari('Komut gönderilemedi', true);
  };

  const aktifProfil = durum?.profiller.find(p => p.id === durum.aktifProfilId) ?? durum?.profiller[0];
  const aktifAdimlar = ajanCalisiyor && canliAdimlar?.length ? canliAdimlar : seciliRapor?.adimlar ?? null;

  return (
    <div className="hm-backdrop" onClick={e => { if (e.target === e.currentTarget) onKapat(); }}>
      <div className="hm-modal">
        <div className="hm-head">
          <div className="hm-title">
            <h2>⚡ HERMES KOMUTA MERKEZİ</h2>
            <span>
              {durum?.beyin ? `Beyin: ${durum.beyin.saglayici} (${durum.beyin.model}) · ` : ''}
              {aktifProfil ? `Profil: ${aktifProfil.ikon} ${aktifProfil.ad}` : 'Tam Otonom Hermes Motoru'}
            </span>
          </div>
          {durum && (
            <div className="hm-stats">
              <span className="hm-pill">🧠 {durum.beceriler.filter(b => b.aktif).length} beceri</span>
              <span className="hm-pill">🔌 {durum.mcpSunucular.reduce((a, s) => a + s.araclar.length, 0)} MCP</span>
              <span className="hm-pill">⏰ {durum.otomasyonlar.filter(o => o.aktif).length} görev</span>
              <span className={`hm-pill${durum.telegram.aktif ? ' ok' : ''}`}>
                📡 {durum.telegram.aktif ? `@${durum.telegram.botAdi}` : 'Kanallar'}
              </span>
            </div>
          )}
          <button className="hm-close" onClick={onKapat}>✕ Kapat</button>
        </div>

        <div className="hm-tabs">
          <button className={`hm-tab${sekme === 'beceriler' ? ' on' : ''}`} onClick={() => setSekme('beceriler')}>🧠 Profiller & Beceriler</button>
          <button className={`hm-tab${sekme === 'altajan' ? ' on' : ''}`} onClick={() => setSekme('altajan')}>🤖 Alt Ajanlar</button>
          <button className={`hm-tab${sekme === 'otomasyon' ? ' on' : ''}`} onClick={() => { setSekme('otomasyon'); void heartbeatKontrol(); }}>⏰ Otomasyon & Takip</button>
          <button className={`hm-tab${sekme === 'sandbox' ? ' on' : ''}`} onClick={() => setSekme('sandbox')}>🧪 Kod Kum Havuzu</button>
          <button className={`hm-tab${sekme === 'mcp' ? ' on' : ''}`} onClick={() => setSekme('mcp')}>🔌 MCP & Web</button>
          <button className={`hm-tab${sekme === 'kanallar' ? ' on' : ''}`} onClick={() => setSekme('kanallar')}>📡 Kanallar & Güvenlik</button>
        </div>

        <div className="hm-body">
          {bildirim && <div className={`hm-msg${bildirim.err ? ' err' : ''}`}>{bildirim.text}</div>}

          {/* ---------------- SEKME 1: PROFİLLER, BECERİLER & GEÇMİŞ ---------------- */}
          {sekme === 'beceriler' && (
            <>
              <div className="hm-card">
                <h3>👤 İzole Çalışma Profilleri (Persona & Bağlam)</h3>
                <div className="hm-profiles">
                  {(durum?.profiller ?? []).map(p => (
                    <button
                      key={p.id}
                      className={`hm-prof-btn${durum?.aktifProfilId === p.id ? ' on' : ''}`}
                      onClick={() => void profilSec(p.id)}
                    >
                      <span>{p.ikon}</span>
                      <span>{p.ad}</span>
                    </button>
                  ))}
                </div>
                {aktifProfil && (
                  <div className="hm-item">
                    <div className="hm-muted"><strong>Aktif Talimat:</strong> {aktifProfil.talimat}</div>
                    {aktifProfil.notlar.length > 0 && (
                      <div className="hm-muted"><strong>Profil Notları:</strong> {aktifProfil.notlar.join(' · ')}</div>
                    )}
                    <div className="hm-row">
                      <input className="hm-input" value={profNot} onChange={e => setProfNot(e.target.value)} onKeyDown={e => e.key === 'Enter' && void profilNotuEkle()} placeholder={`"${aktifProfil.ad}" profiline özel not ekle…`} />
                      <button className="hm-btn ghost" onClick={() => void profilNotuEkle()}>+ Not</button>
                    </div>
                  </div>
                )}
                <div className="hm-row">
                  <input className="hm-input" value={yeniProfAd} onChange={e => setYeniProfAd(e.target.value)} placeholder="Yeni profil adı (örn: İngilizce Koçu)" />
                  <input className="hm-input" value={yeniProfTalimat} onChange={e => setYeniProfTalimat(e.target.value)} placeholder="Bu profilde Jarvis nasıl davransın?" />
                  <button className="hm-btn" onClick={() => void profilOlustur()}>+ Profil Oluştur</button>
                </div>
              </div>

              <div className="hm-card">
                <h3>🔍 Çapraz Oturum Hafıza & Sohbet Arama</h3>
                <div className="hm-row">
                  <input className="hm-input" value={araQ} onChange={e => setAraQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && void gecmisteAra()} placeholder="Eski sohbetler, kalıcı hafıza ve becerilerde ara…" />
                  <button className="hm-btn" onClick={() => void gecmisteAra()}>Ara</button>
                  {araSonuc && <button className="hm-btn ghost" onClick={() => { setAraQ(''); setAraSonuc(null); }}>Temizle</button>}
                </div>
                {araSonuc && (
                  <div className="hm-list">
                    {!araSonuc.length && <div className="hm-muted">Eşleşen kayıt bulunamadı.</div>}
                    {araSonuc.map((s, i) => (
                      <div key={i} className="hm-item">
                        <div className="hm-item-top">
                          <span className="hm-tag">{s.baslik}</span>
                          {s.tarih && <span className="hm-muted">{s.tarih.slice(0, 10)}</span>}
                        </div>
                        <div className="hm-muted">{s.icerik}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="hm-card">
                <h3>➕ Yeni Kalıcı Beceri Öğret & Öğrenilmiş Beceriler ({durum?.beceriler.length ?? 0})</h3>
                <div className="hm-row">
                  <input className="hm-input" value={beceriAd} onChange={e => setBeceriAd(e.target.value)} placeholder="Beceri adı" />
                  <input className="hm-input" value={beceriTetik} onChange={e => setBeceriTetik(e.target.value)} placeholder="Tetikleyici kelimeler (virgülle)" />
                </div>
                <textarea className="hm-textarea" value={beceriTalimat} onChange={e => setBeceriTalimat(e.target.value)} placeholder="Jarvis bu durumda ne yapmalı?" />
                <button className="hm-btn" style={{ alignSelf: 'flex-start' }} onClick={() => void beceriEkle()}>🧠 Beceri Kaydet</button>
                <div className="hm-list">
                  {(durum?.beceriler ?? []).map(b => (
                    <div key={b.id} className="hm-item">
                      <div className="hm-item-top">
                        <div className="hm-item-title">
                          <span>{b.ad}</span>
                          <span className={`hm-tag${b.kaynak === 'oto' ? ' oto' : b.kaynak === 'kullanici' ? ' ok' : ''}`}>
                            {b.kaynak === 'oto' ? 'OTO ÖĞRENİLDİ' : b.kaynak === 'kullanici' ? 'SENİN KURALIN' : 'HAZIR'}
                          </span>
                          <span className="hm-tag">{b.kullanim}×</span>
                        </div>
                        <div className="hm-row">
                          <button className={`hm-switch${b.aktif ? ' on' : ''}`} onClick={() => void beceriDurum(b.id, !b.aktif)}>{b.aktif ? 'Aktif' : 'Pasif'}</button>
                          <button className="hm-btn danger" onClick={() => void beceriSil(b.id)}>Sil</button>
                        </div>
                      </div>
                      <div className="hm-muted">{b.talimat}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------------- SEKME 2: PARALEL ALT AJANLAR ---------------- */}
          {sekme === 'altajan' && (
            <>
              <div className="hm-card">
                <h3>🤖 3 Paralel Alt Ajan (Canlı Web + Haber + Wiki + Analiz + Strateji)</h3>
                <div className="hm-row">
                  <input className="hm-input" value={ajanGorev} onChange={e => setAjanGorev(e.target.value)} onKeyDown={e => e.key === 'Enter' && void altAjanBaslat()} placeholder='Örn: "2026 en iyi yapay zeka modelleri karşılaştırması"' />
                  <button className="hm-btn" disabled={ajanCalisiyor} onClick={() => void altAjanBaslat()}>
                    {ajanCalisiyor ? '⏳ 3 Ajan Çalışıyor…' : '🚀 Başlat'}
                  </button>
                </div>
                {aktifAdimlar && (
                  <div className="hm-agents-grid">
                    {aktifAdimlar.map((a, i) => (
                      <div key={i} className={`hm-agent-box ${a.durum}`}>
                        <div className="hm-item-top">
                          <strong style={{ fontSize: 12.5 }}>{a.baslik}</strong>
                          <span className={`hm-tag${a.durum === 'tamam' ? ' ok' : a.durum === 'calisiyor' ? ' oto' : ''}`}>
                            {a.durum === 'tamam' ? `${Math.round(a.ms / 100) / 10}s ✓` : a.durum}
                          </span>
                        </div>
                        <div className="hm-muted">{a.ozet.slice(0, 140)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {seciliRapor && (
                <div className="hm-card">
                  <h3>📊 Yönetici Raporu · {seciliRapor.gorev} ({Math.round(seciliRapor.sureMs / 1000)} sn)</h3>
                  <div className="hm-report">{seciliRapor.rapor}</div>
                </div>
              )}
              {(durum?.altAjanGecmisi.length ?? 0) > 1 && (
                <div className="hm-card">
                  <h3>🗂 Önceki Raporlar</h3>
                  <div className="hm-list">
                    {durum!.altAjanGecmisi.map(k => (
                      <div key={k.id} className="hm-item" style={{ cursor: 'pointer' }} onClick={() => setSeciliRapor(k)}>
                        <div className="hm-item-top">
                          <span className="hm-item-title">{k.gorev}</span>
                          <span className="hm-muted">{k.tarih.slice(0, 16).replace('T', ' ')}</span>
                        </div>
                        <div className="hm-muted">{k.kisaOzet.slice(0, 160)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ---------------- SEKME 3: OTOMASYONLAR, WEB TAKİP & HEARTBEAT ---------------- */}
          {sekme === 'otomasyon' && (
            <>
              <div className="hm-card">
                <h3>💓 Sistem Sağlığı (Heartbeat Monitor)</h3>
                <div className="hm-row">
                  <span className="hm-pill ok">● Bulut Aktif</span>
                  {heartbeat && (
                    <>
                      <span className="hm-pill">🧠 {heartbeat.beyin?.model}</span>
                      <span className="hm-pill">👤 {heartbeat.aktifProfil}</span>
                      <span className="hm-pill">🧪 Sandbox: {heartbeat.sandboxAcik ? 'Açık' : 'Kapalı'}</span>
                      <span className="hm-pill">📡 Kanallar: {heartbeat.aktifKanallar?.length ? heartbeat.aktifKanallar.join(', ') : 'Yalnızca HUD'}</span>
                    </>
                  )}
                  <button className="hm-btn ghost" onClick={() => void heartbeatKontrol()}>↻ Yenile</button>
                </div>
              </div>

              <div className="hm-card">
                <h3>⏰ Yeni Zamanlanmış Otomasyon veya Web Değişim Takibi Kur</h3>
                <div className="hm-row">
                  <input className="hm-input" value={otoIfade} onChange={e => setOtoIfade(e.target.value)} onKeyDown={e => e.key === 'Enter' && void otomasyonKur()} placeholder='Örn: "Her sabah 08:30 gündem ve dolar özeti" veya "Her 2 saatte bu siteyi takip et"' />
                  <button className="hm-btn" onClick={() => void otomasyonKur()}>+ Kur</button>
                </div>
                <input className="hm-input" value={otoUrl} onChange={e => setOtoUrl(e.target.value)} placeholder="İsteğe bağlı: değişiklik izlenecek web sitesi URL'si (https://...)" />
                <label className="hm-muted" style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={otoTelegram} onChange={e => setOtoTelegram(e.target.checked)} />
                  Bağlı kanallara (Telegram / Discord / Slack / WhatsApp) otomatik rapor gönder
                </label>
              </div>

              <div className="hm-card">
                <h3>📋 Aktif Görevler ({durum?.otomasyonlar.length ?? 0})</h3>
                <div className="hm-list">
                  {!(durum?.otomasyonlar.length) && <div className="hm-muted">Henüz otomasyon yok.</div>}
                  {(durum?.otomasyonlar ?? []).map(o => (
                    <div key={o.id} className="hm-item">
                      <div className="hm-item-top">
                        <div className="hm-item-title">
                          <span>{o.ad}</span>
                          <span className="hm-tag">{o.tur === 'gunluk' ? `Her gün ${o.saat || '09:00'}` : `Her ${o.aralikDk || 120} dk`}</span>
                          {o.takipUrl && <span className="hm-tag oto">🌐 URL Takip</span>}
                          <span className="hm-tag ok">{o.calismaSayisi}×</span>
                        </div>
                        <div className="hm-row">
                          <button className="hm-btn" disabled={otoCalisiyorId === o.id} onClick={() => void otomasyonCalistir(o.id)}>
                            {otoCalisiyorId === o.id ? '⏳…' : '▶ Şimdi Çalıştır'}
                          </button>
                          <button className={`hm-switch${o.aktif ? ' on' : ''}`} onClick={() => void otomasyonToggle(o.id, !o.aktif)}>{o.aktif ? 'Açık' : 'Durdu'}</button>
                          <button className="hm-btn danger" onClick={() => void otomasyonSil(o.id)}>Sil</button>
                        </div>
                      </div>
                      <div className="hm-muted">{o.komut}{o.takipUrl ? ` · ${o.takipUrl}` : ''}</div>
                      {o.sonCikti && (
                        <>
                          <button className="hm-btn ghost" style={{ alignSelf: 'flex-start', padding: '5px 10px', fontSize: 11.5 }} onClick={() => setAcikOtoCikti(acikOtoCikti === o.id ? null : o.id)}>
                            {acikOtoCikti === o.id ? '▲ Raporu Gizle' : `▼ Son Raporu Göster (${o.sonCalisma?.slice(11, 16) || ''})`}
                          </button>
                          {acikOtoCikti === o.id && <div className="hm-report">{o.sonCikti}</div>}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ---------------- SEKME 4: İZOLE KOD KUM HAVUZU ---------------- */}
          {sekme === 'sandbox' && (
            <div className="hm-card">
              <h3>🧪 İzole Kod Çalıştırma Kum Havuzu (JavaScript & Python)</h3>
              <div className="hm-muted">
                Dosya sistemi, ağ ve gizli anahtarlardan tamamen izole çalışır (4-5 sn süre sınırı). Jarvis sohbet sırasında zor sayısal hesaplar için de bu kum havuzunu otomatik kullanabilir.
              </div>
              <div className="hm-row">
                <button className={`hm-switch${sbxDil === 'js' ? ' on' : ''}`} onClick={() => { setSbxDil('js'); if (sbxKod === ORNEK_PY) setSbxKod(ORNEK_JS); }}>JavaScript (Node VM)</button>
                <button className={`hm-switch${sbxDil === 'python' ? ' on' : ''}`} onClick={() => { setSbxDil('python'); if (sbxKod === ORNEK_JS) setSbxKod(ORNEK_PY); }}>Python 3 (-I İzole)</button>
                <button className="hm-btn" disabled={sbxMesgul} onClick={() => void kodCalistir()}>
                  {sbxMesgul ? '⏳ Çalışıyor…' : '▶ Kum Havuzunda Çalıştır'}
                </button>
              </div>
              <textarea className="hm-code" value={sbxKod} onChange={e => setSbxKod(e.target.value)} spellCheck={false} />
              {sbxCikti && (
                <div className="hm-report">
                  {sbxCikti.ok ? `✓ Tamamlandı (${sbxCikti.sureMs} ms)\n\n${sbxCikti.cikti}` : `✕ Hata (${sbxCikti.sureMs} ms): ${sbxCikti.hata}\n${sbxCikti.cikti}`}
                </div>
              )}
            </div>
          )}

          {/* ---------------- SEKME 5: MCP SUNUCULARI & CANLI WEB ---------------- */}
          {sekme === 'mcp' && (
            <>
              <div className="hm-card">
                <h3>🔌 MCP (Model Context Protocol) Eklenti Sunucusu Bağla</h3>
                <div className="hm-muted">Herhangi bir uzak HTTP/JSON-RPC MCP sunucusunu bağla; Jarvis araçları otomatik keşfedip sohbet sırasında çağırır.</div>
                <div className="hm-row">
                  <input className="hm-input" value={mcpAd} onChange={e => setMcpAd(e.target.value)} placeholder="Sunucu adı (örn: Notion / GitHub / Özel)" />
                  <input className="hm-input" value={mcpUrl} onChange={e => setMcpUrl(e.target.value)} placeholder="MCP HTTPS URL (https://...)" />
                  <input className="hm-input" type="password" style={{ maxWidth: 200 }} value={mcpToken} onChange={e => setMcpToken(e.target.value)} placeholder="Bearer Token (isteğe bağlı)" />
                  <button className="hm-btn" disabled={mcpMesgul} onClick={() => void mcpBagla()}>
                    {mcpMesgul ? 'Keşfediliyor…' : '+ Bağla & Keşfet'}
                  </button>
                </div>
                <div className="hm-list">
                  {!(durum?.mcpSunucular.length) && <div className="hm-muted">Henüz bağlı MCP sunucusu yok.</div>}
                  {(durum?.mcpSunucular ?? []).map(s => (
                    <div key={s.id} className="hm-item">
                      <div className="hm-item-top">
                        <div className="hm-item-title">
                          <span>🔌 {s.ad}</span>
                          <span className="hm-tag ok">{s.araclar.length} araç</span>
                        </div>
                        <div className="hm-row">
                          <button className="hm-btn ghost" onClick={() => void mcpYenile(s.id)}>↻ Yenile</button>
                          <button className="hm-btn danger" onClick={() => void mcpSil(s.id)}>Kaldır</button>
                        </div>
                      </div>
                      <div className="hm-muted">{s.url}</div>
                      {s.araclar.length > 0 && (
                        <div className="hm-muted">Araçlar: {s.araclar.map(a => a.ad).join(', ')}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="hm-card">
                <h3>🌐 Canlı Web Arama & Sayfa Okuyucu</h3>
                <div className="hm-row">
                  <input className="hm-input" value={webQ} onChange={e => setWebQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && void canliWebAra()} placeholder="Canlı web araması yap…" />
                  <button className="hm-btn" onClick={() => void canliWebAra()}>🔍 Web'de Ara</button>
                </div>
                {webSonuc && (
                  <div className="hm-list">
                    {webSonuc.map((w, i) => (
                      <div key={i} className="hm-item">
                        <div className="hm-item-top">
                          <span className="hm-item-title">{w.baslik}</span>
                          <button className="hm-btn ghost" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => { setSayfaUrl(w.url); }}>URL'yi Oku</button>
                        </div>
                        <div className="hm-muted">{w.ozet} · {w.url}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="hm-row">
                  <input className="hm-input" value={sayfaUrl} onChange={e => setSayfaUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && void canliSayfaOku()} placeholder="Okunacak web sayfası adresi (https://...)" />
                  <button className="hm-btn" onClick={() => void canliSayfaOku()}>📄 Sayfayı Oku</button>
                </div>
                {sayfaMetin && <div className="hm-report">{sayfaMetin}</div>}
              </div>
            </>
          )}

          {/* ---------------- SEKME 6: ÇOKLU KANALLAR, HOME ASSISTANT & GÜVENLİK ---------------- */}
          {sekme === 'kanallar' && (
            <>
              <div className="hm-card">
                <h3>📡 Telegram 7/24 Webhook Köprüsü</h3>
                {durum?.telegram.aktif ? (
                  <div className="hm-item">
                    <div className="hm-item-top">
                      <div className="hm-item-title">
                        <span>🟢 @{durum.telegram.botAdi}</span>
                        <span className="hm-tag ok">{durum.telegram.izinliChatId ? `🔒 ID: ${durum.telegram.izinliChatId}` : 'İlk /start bekleniyor'}</span>
                      </div>
                      <div className="hm-row">
                        <button className="hm-btn" disabled={tgMesgul} onClick={() => void telegramTest()}>✉ Test</button>
                        <button className="hm-btn danger" onClick={() => void telegramKopart()}>Kes</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="hm-row">
                    <input className="hm-input" type="password" value={tgToken} onChange={e => setTgToken(e.target.value)} placeholder="@BotFather Token" />
                    <input className="hm-input" style={{ maxWidth: 180 }} value={tgChatId} onChange={e => setTgChatId(e.target.value)} placeholder="Chat ID (opsiyonel)" />
                    <button className="hm-btn" disabled={tgMesgul} onClick={() => void telegramBagla()}>{tgMesgul ? '…' : '📡 Bağla'}</button>
                  </div>
                )}
              </div>

              <div className="hm-card">
                <h3>💬 Discord · Slack · Genel Webhook (IFTTT / E-posta / SMS)</h3>
                <div className="hm-row">
                  <input className="hm-input" value={discordUrl} onChange={e => setDiscordUrl(e.target.value)} placeholder={durum?.kanallar?.discordVar ? '🟢 Discord Webhook kayıtlı (değiştirmek için yapıştır)' : 'Discord Webhook URL'} />
                  <button className="hm-btn ghost" onClick={() => void kanallariKaydet({ discordWebhook: discordUrl }, 'Discord webhook güncellendi.')}>Kaydet</button>
                </div>
                <div className="hm-row">
                  <input className="hm-input" value={slackUrl} onChange={e => setSlackUrl(e.target.value)} placeholder={durum?.kanallar?.slackVar ? '🟢 Slack Webhook kayıtlı' : 'Slack Incoming Webhook URL'} />
                  <button className="hm-btn ghost" onClick={() => void kanallariKaydet({ slackWebhook: slackUrl }, 'Slack webhook güncellendi.')}>Kaydet</button>
                </div>
                <div className="hm-row">
                  <input className="hm-input" value={genelUrl} onChange={e => setGenelUrl(e.target.value)} placeholder={durum?.kanallar?.genelWebhookVar ? '🟢 Genel Webhook kayıtlı' : 'IFTTT / Make / Zapier / E-posta Webhook URL'} />
                  <button className="hm-btn ghost" onClick={() => void kanallariKaydet({ genelWebhook: genelUrl }, 'Genel webhook güncellendi.')}>Kaydet</button>
                </div>
                <button className="hm-btn" style={{ alignSelf: 'flex-start' }} onClick={() => void kanallariTestEt()}>🔔 Tüm Aktif Kanallara Test Gönder</button>
              </div>

              <div className="hm-card">
                <h3>📱 WhatsApp Cloud API (7/24 Webhook)</h3>
                <div className="hm-row">
                  <input className="hm-input" value={waPhoneId} onChange={e => setWaPhoneId(e.target.value)} placeholder="Phone Number ID" />
                  <input className="hm-input" value={waNumara} onChange={e => setWaNumara(e.target.value)} placeholder="Telefon (905xxxxxxxxx)" />
                  <input className="hm-input" type="password" value={waToken} onChange={e => setWaToken(e.target.value)} placeholder={durum?.kanallar?.whatsapp.tokenVar ? 'Token kayıtlı' : 'Meta Access Token'} />
                  <button className="hm-btn" onClick={() => void kanallariKaydet({ whatsapp: { phoneNumberId: waPhoneId, hedefNumara: waNumara, accessToken: waToken } }, 'WhatsApp ayarları kaydedildi.')}>Kaydet</button>
                </div>
                {durum?.kanallar?.whatsapp.webhookUrl && (
                  <div className="hm-muted">
                    Webhook URL: <code>{durum.kanallar.whatsapp.webhookUrl}</code> · Verify Token: <code>{durum.kanallar.whatsapp.verifyToken}</code>
                  </div>
                )}
              </div>

              <div className="hm-card">
                <h3>🏠 Home Assistant Akıllı Ev Köprüsü</h3>
                <div className="hm-row">
                  <input className="hm-input" value={haUrl} onChange={e => setHaUrl(e.target.value)} placeholder="Home Assistant URL (https://...ui.nabu.casa)" />
                  <input className="hm-input" type="password" value={haToken} onChange={e => setHaToken(e.target.value)} placeholder={durum?.kanallar?.homeAssistant.tokenVar ? 'Token kayıtlı' : 'Long-Lived Access Token'} />
                  <button className="hm-btn" onClick={() => void kanallariKaydet({ homeAssistant: { url: haUrl, token: haToken } }, 'Home Assistant kaydedildi.')}>Bağla</button>
                  <button className="hm-btn ghost" onClick={() => void haDurumGetir()}>Cihazları Tara</button>
                </div>
                {haCihazlar && (
                  <div className="hm-list">
                    {haCihazlar.map(c => (
                      <div key={c.id} className="hm-item">
                        <div className="hm-item-top">
                          <span className="hm-item-title">{c.ad} <span className="hm-tag">{c.durum}</span></span>
                          <button className="hm-btn ghost" onClick={() => void haToggle(c.id)}>Aç / Kapat</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="hm-card">
                <h3>🛡️ Güvenlik & İzin Kontrolleri</h3>
                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🧠 Kapalı Öğrenme Döngüsü (Oto-Beceri & Oto-Hafıza)</div>
                    <div className="hm-muted">Sohbet ettikçe beceri ve hafızayı arka planda otomatik geliştirir.</div>
                  </div>
                  <button className={`hm-switch${durum?.guvenlik.otoOgrenme ? ' on' : ''}`} onClick={() => void guvenlikGuncelle({ otoOgrenme: !durum?.guvenlik.otoOgrenme })}>{durum?.guvenlik.otoOgrenme ? 'AÇIK' : 'KAPALI'}</button>
                </div>
                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🛡️ Prompt-Injection Koruması</div>
                    <div className="hm-muted">Web sayfaları ve dış mesajlardaki gizli komut saldırılarını filtreler.</div>
                  </div>
                  <button className={`hm-switch${durum?.guvenlik.injectionKoruma ? ' on' : ''}`} onClick={() => void guvenlikGuncelle({ injectionKoruma: !durum?.guvenlik.injectionKoruma })}>{durum?.guvenlik.injectionKoruma ? 'AÇIK' : 'KAPALI'}</button>
                </div>
                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🧪 İzole Kod Kum Havuzu (Sandbox)</div>
                    <div className="hm-muted">Jarvis'in ve panelin izole JS/Python kod çalıştırmasına izin ver.</div>
                  </div>
                  <button className={`hm-switch${durum?.guvenlik.sandboxAcik ? ' on' : ''}`} onClick={() => void guvenlikGuncelle({ sandboxAcik: !durum?.guvenlik.sandboxAcik })}>{durum?.guvenlik.sandboxAcik ? 'AÇIK' : 'KAPALI'}</button>
                </div>
                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🔌 Harici MCP Araç İzinleri</div>
                    <div className="hm-muted">Jarvis'in bağlı uzak MCP sunucularındaki araçları çağırmasına izin ver.</div>
                  </div>
                  <button className={`hm-switch${durum?.guvenlik.mcpAcik ? ' on' : ''}`} onClick={() => void guvenlikGuncelle({ mcpAcik: !durum?.guvenlik.mcpAcik })}>{durum?.guvenlik.mcpAcik ? 'AÇIK' : 'KAPALI'}</button>
                </div>
                <div className="hm-toggle">
                  <div>
                    <div className="hm-item-title">🔒 Telegram Sahip Kilidi (Allowlist)</div>
                    <div className="hm-muted">Botu yalnızca senin sohbet kimliğine kilitler.</div>
                  </div>
                  <button className={`hm-switch${durum?.guvenlik.telegramKilidi ? ' on' : ''}`} onClick={() => void guvenlikGuncelle({ telegramKilidi: !durum?.guvenlik.telegramKilidi })}>{durum?.guvenlik.telegramKilidi ? 'KİLİTLİ' : 'SERBEST'}</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
