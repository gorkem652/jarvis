// ⚡ STARK KOMUTA MERKEZİ
// 4 Gerçek İşlevsel Sistem Tek Merkezde:
//  1) 🧠 Otonom Görev Komutanı (4 Ajanlı Canlı SSE + Stark İstihbarat Raporu)
//  2) ⚡ Veri & Kod Lab (Kendini İyileştiren JS/Python Sandbox + Vision OCR + What-If)
//  3) 📱 Tam Otonom Tablet Ajanı (Gör → Karar Ver → Uygula → Doğrula + Güvenlik Kapısı)
//  4) 🔗 Gerçek Hayat Ekosistemi (Mail · Takvim · GitHub · PC Tek Beyinde)
import { useEffect, useMemo, useRef, useState } from 'react';
import { headers as authHeaders } from '../lib/api';
import './command.css';

export type CommandTab = 'mission' | 'studio' | 'datalab' | 'tablet' | 'eco';

type StudioMode = 'web' | 'python' | 'js' | 'source';

interface StudioProject {
  id: string;
  baslik: string;
  ozet: string;
  mod: StudioMode;
  dosyaAdi: string;
  surum: number;
  kod: string;
  cikti?: string;
  iyilestirmeSayisi: number;
  sonIstek: string;
  tarih: string;
  konusma: string;
}

const STUDIO_PRESETS: { label: string; mod: StudioMode; istek: string }[] = [
  {
    label: '🚀 3B Uzay Savaşı Oyunu',
    mod: 'web',
    istek: 'Three.js ile neon yıldızlı 3B uzay savaşı oyunu yap. Dokunmatik joystick + ateş butonu + klavye desteği, düşman dalgaları, lazer ses efektleri, can barı, kombo skoru ve yeniden başlat butonu olsun.',
  },
  {
    label: '🏎️ Neon Drift Yarışı',
    mod: 'web',
    istek: 'Cyberpunk gece temalı akıcı dokunmatik kontrollü araba yarışı oyunu yap. Turbo nitro, trafik engelleri, hız göstergesi, en yüksek skor kaydı ve sentetik motor/drift sesleri olsun.',
  },
  {
    label: '♟️ Yapay Zekâlı Satranç',
    mod: 'web',
    istek: 'Tam kurallı, şık altın-siyah Stark temalı satranç oyunu yap. Geçerli hamle vurguları, yapay zekâ rakip (minimax), hamle geri alma ve şah-mat algılama olsun.',
  },
  {
    label: '🎛️ Stark Beat Maker & Synth',
    mod: 'web',
    istek: 'Web Audio API ile çalışan 16 adımlı davul sequencer + neon piyano/synth pad uygulaması yap. BPM ayarı, hazır ritim şablonları ve canlı ses dalgası görselleştirici olsun.',
  },
];

function injectErrorBridge(html: string): string {
  const bridge = `<script>(function(){function s(m){try{parent.postMessage({type:'jarvis-studio-err',msg:String(m).slice(0,500)},'*');}catch(e){}}window.addEventListener('error',function(e){s((e.message||'Hata')+(e.lineno?' (satır '+e.lineno+')':''));});window.addEventListener('unhandledrejection',function(e){s('Promise: '+(e.reason&&e.reason.message?e.reason.message:e.reason));});})();</script>`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, m => `${m}${bridge}`);
  return `${bridge}${html}`;
}

function downloadTextFile(filename: string, content: string) {
  const mime = filename.endsWith('.html') ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface MissionStepEvent {
  ajan: 'planlayici' | 'arastirmaci' | 'muhendis' | 'tasarimci';
  ad: string;
  durum: 'calisiyor' | 'tamam' | 'hata';
  detay: string;
}

interface ChartData {
  baslik: string;
  tip?: 'bar' | 'line';
  birim: string;
  ogeler: { ad: string; deger: number }[];
}

interface MissionDossier {
  id: string;
  tarih: string;
  hedef: string;
  baslik: string;
  ozet: string;
  guvenPuani: number;
  metrikler: { k: string; v: string; not?: string }[];
  tablo: { basliklar: string[]; satirlar: string[][] } | null;
  grafik: ChartData | null;
  bulgular: string[];
  aksiyonPlani: string[];
  kaynaklar: { baslik: string; url: string }[];
  kod: string;
  kodCiktisi: string;
  konusma: string;
  adimlar: MissionStepEvent[];
}

interface DataLabResult {
  baslik: string;
  ozet: string;
  dil: 'js' | 'python';
  iyilestirmeSayisi: number;
  kpi: { k: string; v: string }[];
  grafik: ChartData | null;
  tablo: { basliklar: string[]; satirlar: string[][] } | null;
  kod: string;
  cikti: string;
  senaryolar: string[];
  konusma: string;
}

interface TabletLogItem {
  zaman: string;
  mod: string;
  gorev: string;
  adimNo: number;
  paket: string;
  durum: string;
  eylemTip?: string;
  hedef?: string;
  aciklama: string;
}

interface MailItem {
  uid: number;
  kimden: string;
  konu: string;
  tarih: string;
  okunmamis: boolean;
  ozet: string;
}

interface CalendarEvent {
  id: string;
  baslik: string;
  baslangic: string;
  bitis?: string;
  konum?: string;
  kaynak: 'ics' | 'yerel';
}

interface EcoStatus {
  ayar: {
    imapHost: string;
    imapPort: number;
    imapUser: string;
    imapPassVar: boolean;
    calendarIcsUrl: string;
    calendarIcsVar: boolean;
    githubUser: string;
    githubRepo: string;
    githubTokenVar: boolean;
    driveFolderUrl: string;
  };
  takvim: { ok: boolean; icsBagli: boolean; etkinlikler: CalendarEvent[]; hata?: string };
  github: {
    ok: boolean;
    error?: string;
    repo: { ad: string; aciklama: string; yildiz: number; dal: string; guncellendi: string; url: string } | null;
    commitler: { sha: string; mesaj: string; yazar: string; tarih: string }[];
    sorunlar: { no: number; baslik: string; pr: boolean; url: string }[];
  };
  pc: {
    sistem: { hostname: string; platform: string; cpuYuzde: number; ramYuzde: number; ramKullanilanGb: number; ramToplamGb: number; pilYuzde?: number | null } | null;
    acikGorev: number;
    dosyaSayisi: number;
    sonDosyalar: { ad: string; yol: string; tip: string }[];
  };
}

interface CommandCenterProps {
  initialTab?: CommandTab;
  onClose: () => void;
  onSpeak?: (text: string) => void;
  onSendChat?: (text: string) => void;
}

const MISSION_PRESETS = [
  '2026 en iyi amiral gemisi telefonları karşılaştır, fiyat/performans ve kamera raporu çıkar',
  '100.000 TL bütçeyle 12 aylık temkinli vs dengeli yatırım senaryosu simüle et',
  '3 günlük İstanbul teknoloji, gastronomi ve kültür rotası + günlük bütçe planı',
  'NVIDIA Blackwell vs AMD MI350 vs Google TPU 2026 yapay zekâ çip karşılaştırması',
];

const SAMPLE_CSV = `Ay,Gelir_TL,Gider_TL,Yatirim_TL
Ocak,54000,31200,12000
Şubat,58500,33400,14000
Mart,62000,29800,18500
Nisan,66500,35100,19000
Mayıs,71000,34200,23000
Haziran,76000,37800,25500`;

const TABLET_PRESETS = [
  { label: '▶️ YouTube Ara', gorev: 'YouTube uygulamasını aç ve arama kısmına Iron Man Jarvis sahneleri yazıp ara' },
  { label: '💬 WhatsApp Hazırla', gorev: 'WhatsApp uygulamasını aç, son sohbete gir ve mesaj kutusuna "Merhaba, 10 dakikaya oradayım" yaz ama GÖNDERMEDEN benden onay iste' },
  { label: '🛒 Trendyol Ara', gorev: 'Trendyol uygulamasını aç ve mekanik klavye araması yapıp ilk sonuçları listele' },
  { label: '🎵 Spotify Çal', gorev: 'Spotify uygulamasını aç ve odaklanma müzikleri arat' },
  { label: '📝 Samsung Notes', gorev: 'Samsung Notes uygulamasını aç' },
  { label: '📶 Wi-Fi Ayarları', gorev: 'Wi-Fi ayarlarını aç' },
];

const AGENT_META: { key: MissionStepEvent['ajan']; icon: string; title: string }[] = [
  { key: 'planlayici', icon: '🧭', title: 'Strateji Planlayıcı' },
  { key: 'arastirmaci', icon: '🌐', title: 'Canlı Araştırmacı' },
  { key: 'muhendis', icon: '⚙️', title: 'Kod Mühendisi' },
  { key: 'tasarimci', icon: '📊', title: 'İstihbarat Tasarımcı' },
];

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

function downloadDossierHtml(d: MissionDossier) {
  const kpiHtml = d.metrikler
    .map(m => `<div class="kpi"><div class="k">${escapeHtml(m.k)}</div><div class="v">${escapeHtml(m.v)}</div>${m.not ? `<div class="n">${escapeHtml(m.not)}</div>` : ''}</div>`)
    .join('');
  const tblHtml = d.tablo
    ? `<table><thead><tr>${d.tablo.basliklar.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${d.tablo.satirlar.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : '';
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${escapeHtml(d.baslik)} — Stark Dossier</title>
<style>body{font-family:Inter,system-ui,sans-serif;background:#070b14;color:#eef4ff;max-width:920px;margin:0 auto;padding:32px;line-height:1.55}
h1{color:#f0be6a;letter-spacing:.04em}h2{color:#5ef2ff;margin-top:26px;font-size:15px;text-transform:uppercase;letter-spacing:.08em}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:16px 0}
.kpi{background:#0f172a;border:1px solid rgba(240,190,106,.35);border-radius:12px;padding:12px}
.k{font-size:11px;color:#f0be6a;text-transform:uppercase}.v{font-size:20px;font-weight:800;margin-top:4px}.n{font-size:11px;color:#94a3b8}
table{width:100%;border-collapse:collapse;margin:14px 0}th,td{padding:9px 11px;border:1px solid #1e293b;text-align:left}th{background:#111c33;color:#f6d58f}
a{color:#7dd3fc}pre{background:#04070d;padding:12px;border-radius:10px;overflow:auto;color:#bae6fd;font-size:12px}</style></head>
<body><h1>⚡ ${escapeHtml(d.baslik)}</h1><p><strong>Hedef:</strong> ${escapeHtml(d.hedef)} · <strong>Güven:</strong> %${d.guvenPuani} · ${new Date(d.tarih).toLocaleString('tr-TR')}</p>
<p>${escapeHtml(d.ozet)}</p><div class="kpis">${kpiHtml}</div>${tblHtml}
<h2>Kilit Bulgular</h2><ul>${d.bulgular.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
<h2>Aksiyon Planı</h2><ol>${d.aksiyonPlani.map(a => `<li>${escapeHtml(a)}</li>`).join('')}</ol>
${d.kaynaklar.length ? `<h2>Doğrulanmış Kaynaklar</h2><ul>${d.kaynaklar.map(k => `<li><a href="${escapeHtml(k.url)}">${escapeHtml(k.baslik)}</a></li>`).join('')}</ul>` : ''}
${d.kodCiktisi ? `<h2>Doğrulanmış Sandbox Hesabı</h2><pre>${escapeHtml(d.kodCiktisi)}</pre>` : ''}
</body></html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stark-dossier-${d.id.slice(0, 8)}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function StarkChart({ chart }: { chart: ChartData }) {
  const items = chart.ogeler.filter(o => Number.isFinite(o.deger)).slice(0, 10);
  if (!items.length) return null;
  const max = Math.max(...items.map(i => Math.abs(i.deger)), 1);
  const w = 640;
  const h = 210;
  const padL = 16;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  if (chart.tip === 'line' && items.length >= 2) {
    const pts = items.map((it, idx) => {
      const x = padL + (idx / (items.length - 1)) * innerW;
      const y = padT + innerH - (Math.max(0, it.deger) / max) * innerH;
      return { x, y, ...it };
    });
    const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaD = `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
    return (
      <div className="cmd-chart-box">
        <div className="cmd-chart-title">📈 {chart.baslik} {chart.birim ? `(${chart.birim})` : ''}</div>
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
          <defs>
            <linearGradient id="cmdLineGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5ef2ff" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#5ef2ff" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaD} fill="url(#cmdLineGrad)" />
          <path d={pathD} fill="none" stroke="#5ef2ff" strokeWidth="2.8" strokeLinejoin="round" />
          {pts.map((p, idx) => (
            <g key={idx}>
              <circle cx={p.x} cy={p.y} r="4.5" fill="#f0be6a" stroke="#04070d" strokeWidth="1.5" />
              <text x={p.x} y={p.y - 9} textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="700">
                {p.deger.toLocaleString('tr-TR')}
              </text>
              <text x={p.x} y={h - 10} textAnchor="middle" fill="#94a3b8" fontSize="11">
                {p.ad.slice(0, 12)}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  const slot = innerW / items.length;
  const barW = Math.min(54, slot * 0.58);
  return (
    <div className="cmd-chart-box">
      <div className="cmd-chart-title">📊 {chart.baslik} {chart.birim ? `(${chart.birim})` : ''}</div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="cmdBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f6d58f" />
            <stop offset="100%" stopColor="#c47f1c" />
          </linearGradient>
        </defs>
        {items.map((it, idx) => {
          const bh = Math.max(4, (Math.abs(it.deger) / max) * innerH);
          const x = padL + idx * slot + (slot - barW) / 2;
          const y = padT + innerH - bh;
          return (
            <g key={idx}>
              <rect x={x} y={y} width={barW} height={bh} rx="6" fill="url(#cmdBarGrad)" />
              <text x={x + barW / 2} y={y - 6} textAnchor="middle" fill="#fff4d6" fontSize="11" fontWeight="700">
                {it.deger.toLocaleString('tr-TR')}
              </text>
              <text x={x + barW / 2} y={h - 10} textAnchor="middle" fill="#94a3b8" fontSize="11">
                {it.ad.slice(0, 12)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function CommandCenter({ initialTab = 'mission', onClose, onSpeak, onSendChat }: CommandCenterProps) {
  const [tab, setTab] = useState<CommandTab>(initialTab);

  // ── 1) OTONOM GÖREV KOMUTANI STATE ──
  const [missionInput, setMissionInput] = useState('');
  const [missionBusy, setMissionBusy] = useState(false);
  const [missionErr, setMissionErr] = useState('');
  const [missionSteps, setMissionSteps] = useState<Record<string, MissionStepEvent>>({});
  const [dossier, setDossier] = useState<MissionDossier | null>(null);
  const [history, setHistory] = useState<MissionDossier[]>([]);
  const [showMissionCode, setShowMissionCode] = useState(false);

  // ── 2) VERİ & KOD LAB STATE ──
  const [labQ, setLabQ] = useState('');
  const [labData, setLabData] = useState('');
  const [labFileName, setLabFileName] = useState('');
  const [labImage, setLabImage] = useState('');
  const [labLang, setLabLang] = useState<'js' | 'python'>('js');
  const [labBusy, setLabBusy] = useState(false);
  const [labErr, setLabErr] = useState('');
  const [labRes, setLabRes] = useState<DataLabResult | null>(null);
  const [showLabCode, setShowLabCode] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── 3) OTONOM TABLET AJANI STATE ──
  const [tabletGoal, setTabletGoal] = useState('');
  const [tabletMsg, setTabletMsg] = useState('');
  const [tabletLogs, setTabletLogs] = useState<TabletLogItem[]>([]);

  // ── 4) EKOSİSTEM STATE ──
  const [ecoSub, setEcoSub] = useState<'mail' | 'calendar' | 'github' | 'pc' | 'settings'>('github');
  const [ecoStatus, setEcoStatus] = useState<EcoStatus | null>(null);
  const [ecoLoading, setEcoLoading] = useState(false);
  const [mails, setMails] = useState<MailItem[]>([]);
  const [mailBagli, setMailBagli] = useState(false);
  const [mailHata, setMailHata] = useState('');
  const [mailDrafts, setMailDrafts] = useState<Record<number, string>>({});
  const [draftBusyUid, setDraftBusyUid] = useState<number | null>(null);
  const [newEvTitle, setNewEvTitle] = useState('');
  const [newEvTime, setNewEvTime] = useState('');
  const [newEvLoc, setNewEvLoc] = useState('');
  const [planBusy, setPlanBusy] = useState(false);
  const [dayPlan, setDayPlan] = useState('');
  const [cfgForm, setCfgForm] = useState({
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    imapUser: '',
    imapPass: '',
    calendarIcsUrl: '',
    githubUser: 'gorkem652',
    githubRepo: 'gorkem652/jarvis',
    githubToken: '',
    driveFolderUrl: '',
  });
  const [cfgSavedMsg, setCfgSavedMsg] = useState('');

  const androidBridge = useMemo(() => (typeof window !== 'undefined' ? (window as any).JarvisAndroid : null), []);
  const erisimAcik = useMemo(() => {
    try { return Boolean(androidBridge?.erisimAktifMi?.()); } catch { return false; }
  }, [androidBridge, tab]);

  // Geçmiş görevleri yükle
  useEffect(() => {
    fetch('/api/mission/list', { headers: authHeaders() })
      .then(r => r.json())
      .then(d => {
        if (d?.ok && Array.isArray(d.missions)) {
          setHistory(d.missions);
          if (d.missions.length && !dossier) setDossier(d.missions[0]);
        }
      })
      .catch(() => {});
  }, []);

  // Tablet sekmesindeyken adım denetim günlüğünü canlı çek
  useEffect(() => {
    if (tab !== 'tablet') return;
    let alive = true;
    const load = () => {
      fetch('/api/tablet/ajan-log', { headers: authHeaders() })
        .then(r => r.json())
        .then(d => { if (alive && d?.ok && Array.isArray(d.kayitlar)) setTabletLogs(d.kayitlar); })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 2600);
    return () => { alive = false; clearInterval(id); };
  }, [tab]);

  // Ekosistem durumunu yükle
  const loadEcoStatus = async () => {
    setEcoLoading(true);
    try {
      const r = await fetch('/api/eco/status', { headers: authHeaders() });
      const d = await r.json();
      if (d?.ok) {
        setEcoStatus(d);
        setCfgForm(prev => ({
          ...prev,
          imapHost: d.ayar.imapHost || 'imap.gmail.com',
          imapPort: d.ayar.imapPort || 993,
          imapUser: d.ayar.imapUser || '',
          imapPass: '',
          calendarIcsUrl: d.ayar.calendarIcsVar ? '(bağlı)' : '',
          githubUser: d.ayar.githubUser || 'gorkem652',
          githubRepo: d.ayar.githubRepo || 'gorkem652/jarvis',
          githubToken: '',
          driveFolderUrl: d.ayar.driveFolderUrl || '',
        }));
      }
    } catch {}
    setEcoLoading(false);
  };

  const loadMails = async () => {
    setMailHata('');
    try {
      const r = await fetch('/api/eco/mail?limit=8', { headers: authHeaders() });
      const d = await r.json();
      setMailBagli(Boolean(d.bagli));
      setMails(Array.isArray(d.mesajlar) ? d.mesajlar : []);
      if (d.hata) setMailHata(d.hata);
    } catch (e: any) {
      setMailHata(String(e?.message || e));
    }
  };

  useEffect(() => {
    if (tab === 'eco') {
      void loadEcoStatus();
    }
  }, [tab]);

  useEffect(() => {
    if (tab === 'eco' && ecoSub === 'mail') {
      void loadMails();
    }
  }, [tab, ecoSub]);

  // ── 1) OTONOM GÖREV BAŞLAT (Canlı SSE) ──
  const runMission = async (goalOverride?: string) => {
    const hedef = (goalOverride ?? missionInput).trim();
    if (!hedef || missionBusy) return;
    if (goalOverride) setMissionInput(goalOverride);
    setMissionBusy(true);
    setMissionErr('');
    setMissionSteps({});
    setShowMissionCode(false);

    try {
      const res = await fetch('/api/mission/run?stream=1', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ hedef }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let evName = 'message';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trimEnd();
          if (!line) { evName = 'message'; continue; }
          if (line.startsWith('event:')) { evName = line.slice(6).trim(); continue; }
          if (line.startsWith('data:')) {
            try {
              const payload = JSON.parse(line.slice(5).trim());
              if (evName === 'step' && payload?.ajan) {
                setMissionSteps(prev => ({ ...prev, [payload.ajan]: payload }));
              } else if (evName === 'done' && payload?.dossier) {
                setDossier(payload.dossier);
                setHistory(prev => [payload.dossier, ...prev.filter(x => x.id !== payload.dossier.id)].slice(0, 20));
              } else if (evName === 'error') {
                setMissionErr(payload?.error || 'Görev sırasında hata oluştu.');
              }
            } catch {}
          }
        }
      }
    } catch (e: any) {
      setMissionErr(String(e?.message || e));
    } finally {
      setMissionBusy(false);
    }
  };

  // ── 2) VERİ & KOD LAB ÇALIŞTIR ──
  const onLabFile = (file?: File | null) => {
    if (!file) return;
    setLabFileName(file.name);
    if (file.type.startsWith('image/')) {
      const fr = new FileReader();
      fr.onload = () => setLabImage(String(fr.result || ''));
      fr.readAsDataURL(file);
    } else {
      setLabImage('');
      const fr = new FileReader();
      fr.onload = () => setLabData(String(fr.result || '').slice(0, 120_000));
      fr.readAsText(file, 'utf-8');
    }
  };

  const runDataLab = async (soruOverride?: string) => {
    const soru = (soruOverride ?? labQ).trim() || 'Bu veriyi kapsamlı şekilde analiz et, kilit metrikleri ve grafiği çıkar.';
    if (soruOverride) setLabQ(soruOverride);
    if (labBusy) return;
    setLabBusy(true);
    setLabErr('');
    setShowLabCode(false);
    try {
      const r = await fetch('/api/datalab/analyze', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          soru,
          dosyaAdi: labFileName || undefined,
          veriMetni: labData || undefined,
          imageBase64: labImage || undefined,
          dil: labLang,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setLabRes(d);
    } catch (e: any) {
      setLabErr(String(e?.message || e));
    } finally {
      setLabBusy(false);
    }
  };

  // ── 3) OTONOM TABLET GÖREVİ BAŞLAT ──
  const launchTabletMission = (gorevOverride?: string) => {
    const gorev = (gorevOverride ?? tabletGoal).trim();
    if (!gorev) return;
    if (gorevOverride) setTabletGoal(gorevOverride);

    if (androidBridge?.oyunAjanBaslat) {
      try {
        androidBridge.oyunAjanBaslat('genel', gorev);
        setTabletMsg(`🚀 Otonom Tablet Ajanı başlatıldı: "${gorev}". Kritik gönderim/ödeme/silme adımlarında otomatik onay soracaktır.`);
        return;
      } catch (e: any) {
        setTabletMsg(`Android köprüsü hatası: ${String(e?.message || e)}`);
        return;
      }
    }
    if (onSendChat) {
      onSendChat(`Tablette şu görevi otonom yap: ${gorev}`);
      setTabletMsg('📡 Görev Jarvis ana beynine iletildi (tablet bağlantısı üzerinden yürütülecek).');
    } else {
      setTabletMsg('Bu özellik doğrudan Samsung Galaxy Tab S12 Ultra (Jarvis Mark VI APK) içinde çalışır.');
    }
  };

  // ── 4) EKOSİSTEM AKSİYONLARI ──
  const generateDraft = async (m: MailItem) => {
    setDraftBusyUid(m.uid);
    try {
      const r = await fetch('/api/eco/mail/draft', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ gonderen: m.kimden, konu: m.konu, ozet: m.ozet }),
      });
      const d = await r.json();
      if (d?.ok && d.taslak) setMailDrafts(prev => ({ ...prev, [m.uid]: d.taslak }));
    } catch {}
    setDraftBusyUid(null);
  };

  const addCalendarEvent = async () => {
    if (!newEvTitle.trim()) return;
    const baslangic = newEvTime ? new Date(newEvTime).toISOString() : new Date(Date.now() + 3600_000).toISOString();
    await fetch('/api/eco/calendar', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ baslik: newEvTitle.trim(), baslangic, konum: newEvLoc.trim() || undefined }),
    });
    setNewEvTitle('');
    setNewEvTime('');
    setNewEvLoc('');
    void loadEcoStatus();
  };

  const deleteCalendarEvent = async (id: string) => {
    await fetch(`/api/eco/calendar/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    void loadEcoStatus();
  };

  const runSmartDayPlan = async () => {
    setPlanBusy(true);
    try {
      const r = await fetch('/api/eco/calendar/plan', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ istek: 'Bugünkü ve yarınki boşluklarıma göre yüksek verimli, mola dengeli saat saat plan çıkar.' }),
      });
      const d = await r.json();
      if (d?.ok) setDayPlan(d.plan || '');
    } catch {}
    setPlanBusy(false);
  };

  const saveEcoConfig = async () => {
    setCfgSavedMsg('');
    const r = await fetch('/api/eco/config', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(cfgForm),
    });
    const d = await r.json();
    if (d?.ok) {
      setCfgSavedMsg('✓ Ekosistem ayarları güvenli şekilde kaydedildi.');
      void loadEcoStatus();
    } else {
      setCfgSavedMsg(`Hata: ${d?.error || 'Kaydedilemedi'}`);
    }
  };

  // ── 5) STARK KOD STÜDYOSU STATE & HANDLERS ──
  const [studioPrompt, setStudioPrompt] = useState('');
  const [studioEdit, setStudioEdit] = useState('');
  const [studioMode, setStudioMode] = useState<StudioMode>('web');
  const [studioBusy, setStudioBusy] = useState(false);
  const [studioErr, setStudioErr] = useState('');
  const [studioProjects, setStudioProjects] = useState<StudioProject[]>([]);
  const [activeProj, setActiveProj] = useState<StudioProject | null>(null);
  const [studioView, setStudioView] = useState<'preview' | 'split' | 'code'>('preview');
  const [studioFull, setStudioFull] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [runtimeErr, setRuntimeErr] = useState('');
  const [fixBusy, setFixBusy] = useState(false);
  const [ghBusy, setGhBusy] = useState(false);
  const [ghMsg, setGhMsg] = useState<{ ok: boolean; text: string; url?: string } | null>(null);
  const autoFixedRef = useRef<string>('');

  useEffect(() => {
    fetch('/api/studio/projects', { headers: authHeaders() })
      .then(r => r.json())
      .then(d => {
        if (d?.ok && Array.isArray(d.projeler)) {
          setStudioProjects(d.projeler);
          if (d.projeler.length && !activeProj) setActiveProj(d.projeler[0]);
        }
      })
      .catch(() => {});
  }, []);

  const runStudioFix = async (proj: StudioProject, errText: string) => {
    if (fixBusy) return;
    setFixBusy(true);
    setStudioErr('');
    try {
      const r = await fetch('/api/studio/fix', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ projeId: proj.id, kod: proj.kod, hata: errText }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setActiveProj(d.proje);
      setStudioProjects(prev => [d.proje, ...prev.filter(x => x.id !== d.proje.id)]);
      setRuntimeErr('');
      setFrameKey(k => k + 1);
    } catch (e: any) {
      setStudioErr(`Onarım hatası: ${String(e?.message || e)}`);
    } finally {
      setFixBusy(false);
    }
  };

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.type === 'jarvis-studio-err' && typeof ev.data.msg === 'string') {
        const msg = ev.data.msg.slice(0, 400);
        setRuntimeErr(msg);
        if (activeProj && activeProj.mod === 'web' && autoFixedRef.current !== `${activeProj.id}:${activeProj.surum}`) {
          autoFixedRef.current = `${activeProj.id}:${activeProj.surum}`;
          void runStudioFix(activeProj, msg);
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [activeProj, fixBusy]);

  const runStudioBuild = async (opts?: { istek?: string; mod?: StudioMode; iterate?: boolean }) => {
    const iterate = Boolean(opts?.iterate && activeProj);
    const istek = (opts?.istek ?? (iterate ? studioEdit : studioPrompt)).trim();
    if (!istek || studioBusy) return;
    const mod = opts?.mod ?? (iterate ? activeProj!.mod : studioMode);
    if (!iterate && opts?.istek) setStudioPrompt(opts.istek);
    if (!iterate && opts?.mod) setStudioMode(opts.mod);

    setStudioBusy(true);
    setStudioErr('');
    setRuntimeErr('');
    setGhMsg(null);
    try {
      const r = await fetch('/api/studio/build', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          istek,
          mod,
          mevcutId: iterate ? activeProj!.id : undefined,
          mevcutKod: iterate ? activeProj!.kod : undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setActiveProj(d.proje);
      setStudioProjects(prev => [d.proje, ...prev.filter(x => x.id !== d.proje.id)]);
      if (iterate) setStudioEdit('');
      setFrameKey(k => k + 1);
      setStudioView(d.proje.mod === 'web' ? 'preview' : 'code');
    } catch (e: any) {
      setStudioErr(String(e?.message || e));
    } finally {
      setStudioBusy(false);
    }
  };

  const pushStudioGithub = async () => {
    if (!activeProj || ghBusy) return;
    setGhBusy(true);
    setGhMsg(null);
    try {
      const r = await fetch('/api/studio/github', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ projeId: activeProj.id }),
      });
      const d = await r.json();
      if (d?.ok) {
        setGhMsg({ ok: true, text: 'GitHub deposuna başarıyla yüklendi!', url: d.url });
      } else {
        setGhMsg({ ok: false, text: d?.error || 'GitHub yükleme başarısız.' });
      }
    } catch (e: any) {
      setGhMsg({ ok: false, text: String(e?.message || e) });
    } finally {
      setGhBusy(false);
    }
  };

  const deleteStudioProject = async (id: string) => {
    await fetch(`/api/studio/projects/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeaders() });
    setStudioProjects(prev => {
      const next = prev.filter(p => p.id !== id);
      if (activeProj?.id === id) setActiveProj(next[0] || null);
      return next;
    });
  };

  return (
    <div className="cmd-overlay" role="dialog" aria-label="Stark Komuta Merkezi">
      <div className="cmd-header">
        <div className="cmd-brand">
          <div className="cmd-logo">⚡</div>
          <div>
            <div className="cmd-title">STARK KOMUTA MERKEZİ</div>
            <div className="cmd-sub">Görev Komutanı · Kod Stüdyosu · Veri Lab · Tablet Ajanı · Ekosistem</div>
          </div>
        </div>
        <button className="cmd-close" onClick={onClose}>✕ Kapat</button>
      </div>

      <div className="cmd-tabs">
        <button className={`cmd-tab ${tab === 'mission' ? 'active' : ''}`} onClick={() => setTab('mission')}>
          🧠 Görev Komutanı
        </button>
        <button className={`cmd-tab ${tab === 'studio' ? 'active' : ''}`} onClick={() => setTab('studio')}>
          💻 Kod Stüdyosu
        </button>
        <button className={`cmd-tab ${tab === 'datalab' ? 'active' : ''}`} onClick={() => setTab('datalab')}>
          ⚡ Veri &amp; Kod Lab
        </button>
        <button className={`cmd-tab ${tab === 'tablet' ? 'active' : ''}`} onClick={() => setTab('tablet')}>
          📱 Otonom Tablet
        </button>
        <button className={`cmd-tab ${tab === 'eco' ? 'active' : ''}`} onClick={() => setTab('eco')}>
          🔗 Ekosistem
        </button>
      </div>

      <div className="cmd-body">
        {/* ═══════════════════ 1) OTONOM GÖREV KOMUTANI ═══════════════════ */}
        {tab === 'mission' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>🧠 4 Ajanlı Otonom Görev Komutanı</span>
                <span className="cmd-badge cyan">Canlı Web + Sandbox Kod</span>
              </div>
              <textarea
                className="cmd-textarea"
                placeholder="Büyük bir görev verin: ör. '2026 elektrikli SUV modellerini Türkiye fiyatlarıyla karşılaştır, 5 yıllık toplam maliyeti hesaplayıp raporla...'"
                value={missionInput}
                onChange={e => setMissionInput(e.target.value)}
              />
              <div className="cmd-row" style={{ marginTop: 10 }}>
                <button className="cmd-btn" disabled={missionBusy || !missionInput.trim()} onClick={() => runMission()}>
                  {missionBusy ? '⏳ 4 Ajan Çalışıyor…' : '🚀 Otonom Görevi Başlat'}
                </button>
                {dossier && (
                  <>
                    <button className="cmd-btn secondary sm" onClick={() => onSpeak?.(dossier.konusma || dossier.ozet)}>
                      🔊 Sesli Brifing
                    </button>
                    <button className="cmd-btn ghost sm" onClick={() => downloadDossierHtml(dossier)}>
                      ⬇ Raporu İndir (HTML)
                    </button>
                  </>
                )}
              </div>
              <div className="cmd-chips">
                {MISSION_PRESETS.map((p, i) => (
                  <button key={i} className="cmd-chip" disabled={missionBusy} onClick={() => runMission(p)}>
                    ✦ {p}
                  </button>
                ))}
              </div>
            </div>

            {(missionBusy || Object.keys(missionSteps).length > 0) && (
              <div className="cmd-agents">
                {AGENT_META.map(a => {
                  const st = missionSteps[a.key];
                  return (
                    <div key={a.key} className={`cmd-agent ${st?.durum || ''}`}>
                      <div className="cmd-agent-head">
                        <span>{a.icon} {a.title}</span>
                        <span>{st?.durum === 'tamam' ? '✓' : st?.durum === 'calisiyor' ? '●' : st?.durum === 'hata' ? '!' : '○'}</span>
                      </div>
                      <div className="cmd-agent-det">{st?.detay || (missionBusy ? 'Sırasını bekliyor…' : 'Hazır')}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {missionErr && <div className="cmd-error">⚠ {missionErr}</div>}

            {dossier && (
              <div className="cmd-card">
                <div className="cmd-section-title">
                  <span>📑 STARK İSTİHBARAT RAPORU</span>
                  <div className="cmd-row" style={{ gap: 6 }}>
                    <span className="cmd-badge ok">Güven %{dossier.guvenPuani}</span>
                    <span className="cmd-badge">{new Date(dossier.tarih).toLocaleDateString('tr-TR')}</span>
                  </div>
                </div>
                <h2 style={{ margin: '4px 0 8px', fontSize: 20, color: '#fff4d6' }}>{dossier.baslik}</h2>
                <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: '#dbe6f5' }}>{dossier.ozet}</p>

                {dossier.metrikler?.length > 0 && (
                  <div className="cmd-kpis">
                    {dossier.metrikler.map((m, i) => (
                      <div key={i} className="cmd-kpi">
                        <div className="cmd-kpi-k">{m.k}</div>
                        <div className="cmd-kpi-v">{m.v}</div>
                        {m.not && <div className="cmd-kpi-n">{m.not}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {dossier.grafik && <StarkChart chart={dossier.grafik} />}

                {dossier.tablo && dossier.tablo.basliklar?.length > 0 && (
                  <div className="cmd-table-wrap">
                    <table className="cmd-table">
                      <thead>
                        <tr>{dossier.tablo.basliklar.map((h, i) => <th key={i}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {dossier.tablo.satirlar.map((row, ri) => (
                          <tr key={ri}>{row.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="cmd-two-col" style={{ marginTop: 12 }}>
                  {dossier.bulgular?.length > 0 && (
                    <div>
                      <div className="cmd-section-title"><span>🔍 Kilit Bulgular</span></div>
                      <ul className="cmd-list">{dossier.bulgular.map((b, i) => <li key={i}>{b}</li>)}</ul>
                    </div>
                  )}
                  {dossier.aksiyonPlani?.length > 0 && (
                    <div>
                      <div className="cmd-section-title"><span>🎯 Aksiyon Planı</span></div>
                      <ol className="cmd-list">{dossier.aksiyonPlani.map((a, i) => <li key={i}>{a}</li>)}</ol>
                    </div>
                  )}
                </div>

                {dossier.kaynaklar?.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div className="cmd-section-title"><span>🌐 Doğrulanmış Kaynaklar ({dossier.kaynaklar.length})</span></div>
                    <div className="cmd-sources">
                      {dossier.kaynaklar.map((k, i) => (
                        <a key={i} className="cmd-source-link" href={k.url} target="_blank" rel="noreferrer">
                          ↗ {k.baslik || k.url}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {(dossier.kod || dossier.kodCiktisi) && (
                  <div style={{ marginTop: 14 }}>
                    <button className="cmd-btn ghost sm" onClick={() => setShowMissionCode(v => !v)}>
                      {showMissionCode ? '▾ Hesaplama Kodunu Gizle' : '▸ Doğrulanmış Sandbox Hesabını Göster'}
                    </button>
                    {showMissionCode && (
                      <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
                        {dossier.kodCiktisi && <pre className="cmd-code">{dossier.kodCiktisi}</pre>}
                        {dossier.kod && <pre className="cmd-code">{dossier.kod}</pre>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {history.length > 1 && (
              <div className="cmd-card">
                <div className="cmd-section-title"><span>🗂 Geçmiş İstihbarat Raporları ({history.length})</span></div>
                <div className="cmd-chips">
                  {history.slice(0, 10).map(h => (
                    <button
                      key={h.id}
                      className="cmd-chip"
                      style={dossier?.id === h.id ? { borderColor: '#f0be6a', color: '#fff4d6' } : undefined}
                      onClick={() => setDossier(h)}
                    >
                      📑 {h.baslik.slice(0, 48)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══════════════════ 2) KENDİNİ İYİLEŞTİREN VERİ & KOD LAB ═══════════════════ */}
        {tab === 'datalab' && (
          <>
            <div className="cmd-card cyan">
              <div className="cmd-section-title">
                <span>⚡ Kendini İyileştiren Mühendislik &amp; Veri Lab</span>
                <span className="cmd-badge ok">Otomatik 3x Hata Onarımı</span>
              </div>

              <div className="cmd-drop">
                <div className="cmd-row">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,.json,.txt,.md,.js,.ts,.py,image/*"
                    style={{ display: 'none' }}
                    onChange={e => onLabFile(e.target.files?.[0])}
                  />
                  <button className="cmd-btn secondary sm" onClick={() => fileRef.current?.click()}>
                    📂 Dosya / Fatura / Tablo Fotoğrafı Yükle
                  </button>
                  <button
                    className="cmd-btn ghost sm"
                    onClick={() => {
                      setLabImage('');
                      setLabFileName('ornek_butce.csv');
                      setLabData(SAMPLE_CSV);
                      setLabQ('6 aylık net tasarruf oranını, aylık trendi ve yıllık projeksiyonu hesapla');
                    }}
                  >
                    📊 Örnek Bütçe CSV Yükle
                  </button>
                  {labFileName && <span className="cmd-badge">{labFileName}</span>}
                </div>
                {labImage && <img src={labImage} alt="Yüklenen görsel" className="cmd-img-thumb" />}
              </div>

              <textarea
                className="cmd-textarea"
                style={{ minHeight: 86, fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}
                placeholder="CSV, JSON, tablo, kod veya ham veriyi buraya yapıştırabilirsiniz (isteğe bağlı — sadece soru veya fotoğraf da yeterli)..."
                value={labData}
                onChange={e => setLabData(e.target.value)}
              />

              <div className="cmd-row" style={{ marginTop: 10 }}>
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder="Ne hesaplayayım? (ör. 'Bileşik getiri simülasyonu yap' veya 'Faturadaki KDV ve en pahalı kalemleri çıkar')"
                  value={labQ}
                  onChange={e => setLabQ(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && runDataLab()}
                />
                <select className="cmd-select" style={{ width: 120 }} value={labLang} onChange={e => setLabLang(e.target.value as 'js' | 'python')}>
                  <option value="js">JavaScript</option>
                  <option value="python">Python</option>
                </select>
                <button className="cmd-btn" disabled={labBusy} onClick={() => runDataLab()}>
                  {labBusy ? '⚙️ Kod Yazılıp Doğrulanıyor…' : '⚡ Analiz Et'}
                </button>
              </div>
            </div>

            {labErr && <div className="cmd-error">⚠ {labErr}</div>}

            {labRes && (
              <div className="cmd-card">
                <div className="cmd-section-title">
                  <span>🔬 DOĞRULANMIŞ ANALİZ SONUCU</span>
                  <div className="cmd-row" style={{ gap: 6 }}>
                    <span className="cmd-badge cyan">{labRes.dil.toUpperCase()} Sandbox</span>
                    <span className="cmd-badge ok">
                      {labRes.iyilestirmeSayisi === 0
                        ? '✓ İlk denemede doğrulandı'
                        : `🛠 ${labRes.iyilestirmeSayisi}x otomatik kendini onardı`}
                    </span>
                    <button className="cmd-btn ghost sm" onClick={() => onSpeak?.(labRes.konusma || labRes.ozet)}>
                      🔊 Dinle
                    </button>
                  </div>
                </div>
                <h2 style={{ margin: '4px 0 8px', fontSize: 19, color: '#fff4d6' }}>{labRes.baslik}</h2>
                <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.55, color: '#dbe6f5' }}>{labRes.ozet}</p>

                {labRes.kpi?.length > 0 && (
                  <div className="cmd-kpis">
                    {labRes.kpi.map((k, i) => (
                      <div key={i} className="cmd-kpi">
                        <div className="cmd-kpi-k">{k.k}</div>
                        <div className="cmd-kpi-v">{k.v}</div>
                      </div>
                    ))}
                  </div>
                )}

                {labRes.grafik && <StarkChart chart={labRes.grafik} />}

                {labRes.tablo && labRes.tablo.basliklar?.length > 0 && (
                  <div className="cmd-table-wrap">
                    <table className="cmd-table">
                      <thead><tr>{labRes.tablo.basliklar.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                      <tbody>
                        {labRes.tablo.satirlar.map((row, ri) => (
                          <tr key={ri}>{row.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {labRes.senaryolar?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div className="cmd-section-title"><span>🧪 Tek Dokunuşla What-If Simülasyonları</span></div>
                    <div className="cmd-chips">
                      {labRes.senaryolar.map((s, i) => (
                        <button key={i} className="cmd-chip" disabled={labBusy} onClick={() => runDataLab(s)}>
                          ⚡ {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ marginTop: 14 }}>
                  <button className="cmd-btn ghost sm" onClick={() => setShowLabCode(v => !v)}>
                    {showLabCode ? '▾ Çalıştırılan Kodu Gizle' : '▸ Çalıştırılan Kodu & Ham Çıktıyı Göster'}
                  </button>
                  {showLabCode && (
                    <div style={{ marginTop: 8, display: 'grid', gap: 8 }}>
                      <pre className="cmd-code">{labRes.kod}</pre>
                      {labRes.cikti && <pre className="cmd-code">{labRes.cikti}</pre>}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══════════════════ 3) TAM OTONOM TABLET AJANI ═══════════════════ */}
        {tab === 'tablet' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>📱 Tam Otonom Tablet Ajanı (Gör → Karar Ver → Uygula → Doğrula)</span>
                {androidBridge ? (
                  <span className={`cmd-badge ${erisimAcik ? 'ok' : 'warn'}`}>
                    {erisimAcik ? '✓ Tab S12 Ultra Erişilebilirlik Aktif' : '⚠ Erişilebilirlik İzni Gerekli'}
                  </span>
                ) : (
                  <span className="cmd-badge cyan">Web Önizleme · APK ile Canlı</span>
                )}
              </div>

              <div className="cmd-row" style={{ marginBottom: 10 }}>
                <span style={{ fontSize: 12.5, color: 'rgba(203, 218, 242, 0.8)' }}>
                  🛡 <strong>Güvenlik Kapısı Aktif:</strong> WhatsApp/SMS gönderme, ödeme/satın alma ve silme işlemlerinden hemen önce ajan otomatik durur ve sizden onay ister.
                </span>
                {androidBridge && !erisimAcik && (
                  <button className="cmd-btn secondary sm" onClick={() => androidBridge.erisimAyarAc?.()}>
                    ⚙️ Erişilebilirlik İznini Aç
                  </button>
                )}
              </div>

              <div className="cmd-row">
                <input
                  className="cmd-input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder="Tablette ne yapayım? (ör. 'Trendyol'da Samsung kılıf ara ve en çok puanlıları sırala')"
                  value={tabletGoal}
                  onChange={e => setTabletGoal(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && launchTabletMission()}
                />
                <button className="cmd-btn" disabled={!tabletGoal.trim()} onClick={() => launchTabletMission()}>
                  🤖 Ajanı Başlat
                </button>
              </div>

              <div className="cmd-chips">
                {TABLET_PRESETS.map((p, i) => (
                  <button key={i} className="cmd-chip" onClick={() => launchTabletMission(p.gorev)}>
                    {p.label}
                  </button>
                ))}
              </div>

              {tabletMsg && (
                <div style={{ marginTop: 10, padding: '9px 12px', borderRadius: 10, background: 'rgba(94, 242, 255, 0.09)', border: '1px solid rgba(94, 242, 255, 0.3)', fontSize: 13, color: '#cffafe' }}>
                  {tabletMsg}
                </div>
              )}
            </div>

            <div className="cmd-card">
              <div className="cmd-section-title">
                <span>📡 Canlı Adım Denetim Günlüğü (Son {tabletLogs.length} Adım)</span>
                <span className="cmd-badge">Maks. 20 Adım / Görev</span>
              </div>
              {tabletLogs.length === 0 ? (
                <div style={{ fontSize: 13, color: 'rgba(148, 163, 184, 0.85)', padding: '12px 0' }}>
                  Henüz otonom tablet adımı kaydı yok. Yukarıdan bir görev başlattığınızda ajanın her ekran okuma, tıklama ve doğrulama adımı burada canlı görünür.
                </div>
              ) : (
                tabletLogs.map((l, i) => (
                  <div key={i} className="cmd-log-item">
                    <div className="cmd-row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                      <div className="cmd-row" style={{ gap: 7 }}>
                        <span className={`cmd-badge ${l.durum === 'onay_gerekli' ? 'warn' : l.durum === 'hata' ? 'err' : l.durum === 'bitti' ? 'ok' : 'cyan'}`}>
                          {l.durum.toUpperCase()}
                        </span>
                        <strong style={{ fontSize: 13 }}>Adım #{l.adimNo}</strong>
                        {l.eylemTip && <span className="cmd-badge">{l.eylemTip}{l.hedef ? ` · ${l.hedef}` : ''}</span>}
                      </div>
                      <span style={{ fontSize: 11.5, color: '#94a3b8' }}>{new Date(l.zaman).toLocaleTimeString('tr-TR')}</span>
                    </div>
                    <div style={{ fontSize: 13, color: '#e2e8f0' }}>{l.aciklama}</div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
                      Görev: {l.gorev} {l.paket ? `· ${l.paket}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* ═══════════════════ 4) GERÇEK HAYAT EKOSİSTEMİ ═══════════════════ */}
        {tab === 'eco' && (
          <>
            <div className="cmd-subtabs">
              <button className={`cmd-btn sm ${ecoSub === 'github' ? '' : 'ghost'}`} onClick={() => setEcoSub('github')}>🐙 GitHub</button>
              <button className={`cmd-btn sm ${ecoSub === 'mail' ? '' : 'ghost'}`} onClick={() => setEcoSub('mail')}>📧 E-Posta</button>
              <button className={`cmd-btn sm ${ecoSub === 'calendar' ? '' : 'ghost'}`} onClick={() => setEcoSub('calendar')}>📅 Takvim &amp; Plan</button>
              <button className={`cmd-btn sm ${ecoSub === 'pc' ? '' : 'ghost'}`} onClick={() => setEcoSub('pc')}>💻 PC Köprüsü</button>
              <button className={`cmd-btn sm ${ecoSub === 'settings' ? '' : 'ghost'}`} onClick={() => setEcoSub('settings')}>⚙️ Bağlantı Ayarları</button>
              <button className="cmd-btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => { void loadEcoStatus(); if (ecoSub === 'mail') void loadMails(); }}>
                {ecoLoading ? '⏳' : '↻ Yenile'}
              </button>
            </div>

            {ecoSub === 'github' && (
              <div className="cmd-card">
                <div className="cmd-section-title">
                  <span>🐙 Canlı GitHub Komuta Merkezi</span>
                  {ecoStatus?.github?.repo && (
                    <a className="cmd-source-link" href={ecoStatus.github.repo.url} target="_blank" rel="noreferrer">
                      ↗ {ecoStatus.github.repo.ad}
                    </a>
                  )}
                </div>
                {ecoStatus?.github?.error && <div className="cmd-error">⚠ {ecoStatus.github.error}</div>}
                {ecoStatus?.github?.repo && (
                  <>
                    <div className="cmd-kpis">
                      <div className="cmd-kpi"><div className="cmd-kpi-k">DEPO</div><div className="cmd-kpi-v" style={{ fontSize: 15 }}>{ecoStatus.github.repo.ad}</div></div>
                      <div className="cmd-kpi"><div className="cmd-kpi-k">ANA DAL</div><div className="cmd-kpi-v">{ecoStatus.github.repo.dal}</div></div>
                      <div className="cmd-kpi"><div className="cmd-kpi-k">YILDIZ</div><div className="cmd-kpi-v">★ {ecoStatus.github.repo.yildiz}</div></div>
                      <div className="cmd-kpi"><div className="cmd-kpi-k">AÇIK ISSUE/PR</div><div className="cmd-kpi-v">{ecoStatus.github.sorunlar.length}</div></div>
                    </div>
                    <div className="cmd-two-col">
                      <div>
                        <div className="cmd-section-title"><span>📝 Son Commitler</span></div>
                        {ecoStatus.github.commitler.map(c => (
                          <div key={c.sha} className="cmd-event-item">
                            <div className="cmd-row" style={{ justifyContent: 'space-between' }}>
                              <span className="cmd-badge cyan">{c.sha}</span>
                              <span style={{ fontSize: 11, color: '#94a3b8' }}>{c.tarih ? new Date(c.tarih).toLocaleDateString('tr-TR') : ''}</span>
                            </div>
                            <div style={{ fontSize: 13, marginTop: 5, color: '#f1f5f9' }}>{c.mesaj}</div>
                            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>{c.yazar}</div>
                          </div>
                        ))}
                      </div>
                      <div>
                        <div className="cmd-section-title"><span>🎯 Açık Issue &amp; PR</span></div>
                        {ecoStatus.github.sorunlar.length === 0 ? (
                          <div style={{ fontSize: 13, color: '#94a3b8' }}>Açık issue veya pull request bulunmuyor.</div>
                        ) : (
                          ecoStatus.github.sorunlar.map(s => (
                            <div key={s.no} className="cmd-event-item">
                              <span className={`cmd-badge ${s.pr ? 'cyan' : 'warn'}`}>{s.pr ? 'PR' : 'ISSUE'} #{s.no}</span>
                              <a href={s.url} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 5, color: '#e2e8f0', fontSize: 13, textDecoration: 'none' }}>
                                {s.baslik} ↗
                              </a>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {ecoSub === 'mail' && (
              <div className="cmd-card">
                <div className="cmd-section-title">
                  <span>📧 Gerçek Gelen Kutusu (IMAP) &amp; AI Yanıt Taslağı</span>
                  <span className={`cmd-badge ${mailBagli ? 'ok' : 'warn'}`}>{mailBagli ? '✓ Bağlı' : 'Bağlantı Bekliyor'}</span>
                </div>
                {mailHata && (
                  <div className="cmd-error">
                    {mailHata}{' '}
                    <button className="cmd-btn ghost sm" style={{ marginLeft: 8 }} onClick={() => setEcoSub('settings')}>
                      ⚙️ Ayarları Aç
                    </button>
                  </div>
                )}
                {mails.map(m => (
                  <div key={m.uid} className={`cmd-mail-item ${m.okunmamis ? 'unread' : ''}`}>
                    <div className="cmd-row" style={{ justifyContent: 'space-between' }}>
                      <strong style={{ fontSize: 13.5, color: '#fff4d6' }}>{m.konu}</strong>
                      <span style={{ fontSize: 11.5, color: '#94a3b8' }}>{new Date(m.tarih).toLocaleString('tr-TR')}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#7dd3fc', marginTop: 2 }}>{m.kimden}</div>
                    {m.ozet && <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 6, lineHeight: 1.45 }}>{m.ozet}</div>}
                    <div className="cmd-row" style={{ marginTop: 8 }}>
                      <button className="cmd-btn secondary sm" disabled={draftBusyUid === m.uid} onClick={() => generateDraft(m)}>
                        {draftBusyUid === m.uid ? '⏳ Yazılıyor…' : '✨ AI Yanıt Taslağı Üret'}
                      </button>
                    </div>
                    {mailDrafts[m.uid] && (
                      <div style={{ marginTop: 8 }}>
                        <pre className="cmd-code">{mailDrafts[m.uid]}</pre>
                        <button
                          className="cmd-btn ghost sm"
                          style={{ marginTop: 6 }}
                          onClick={() => navigator.clipboard?.writeText(mailDrafts[m.uid])}
                        >
                          📋 Taslağı Kopyala
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {ecoSub === 'calendar' && (
              <>
                <div className="cmd-card">
                  <div className="cmd-section-title">
                    <span>📅 Takvim (ICS Canlı + Yerel)</span>
                    <button className="cmd-btn sm" disabled={planBusy} onClick={runSmartDayPlan}>
                      {planBusy ? '⏳ Planlanıyor…' : '✨ Günü Akıllı Planla'}
                    </button>
                  </div>
                  <div className="cmd-form-grid" style={{ marginBottom: 12 }}>
                    <input className="cmd-input" placeholder="Yeni etkinlik başlığı…" value={newEvTitle} onChange={e => setNewEvTitle(e.target.value)} />
                    <input className="cmd-input" type="datetime-local" value={newEvTime} onChange={e => setNewEvTime(e.target.value)} />
                    <input className="cmd-input" placeholder="Konum (isteğe bağlı)" value={newEvLoc} onChange={e => setNewEvLoc(e.target.value)} />
                    <button className="cmd-btn secondary" disabled={!newEvTitle.trim()} onClick={addCalendarEvent}>+ Etkinlik Ekle</button>
                  </div>

                  {dayPlan && (
                    <div style={{ marginBottom: 14 }}>
                      <div className="cmd-section-title"><span>✨ Jarvis Günlük Zaman Planı</span></div>
                      <pre className="cmd-code" style={{ color: '#fef3c7' }}>{dayPlan}</pre>
                    </div>
                  )}

                  {(ecoStatus?.takvim?.etkinlikler || []).length === 0 ? (
                    <div style={{ fontSize: 13, color: '#94a3b8' }}>Yaklaşan etkinlik yok. Yukarıdan ekleyebilir veya Ayarlar’dan Google/Outlook .ics linkini bağlayabilirsiniz.</div>
                  ) : (
                    (ecoStatus?.takvim?.etkinlikler || []).map(ev => (
                      <div key={ev.id} className="cmd-event-item">
                        <div className="cmd-row" style={{ justifyContent: 'space-between' }}>
                          <div>
                            <span className={`cmd-badge ${ev.kaynak === 'ics' ? 'cyan' : ''}`} style={{ marginRight: 8 }}>{ev.kaynak.toUpperCase()}</span>
                            <strong style={{ fontSize: 13.5 }}>{ev.baslik}</strong>
                          </div>
                          <div className="cmd-row" style={{ gap: 8 }}>
                            <span style={{ fontSize: 12, color: '#f6d58f' }}>{new Date(ev.baslangic).toLocaleString('tr-TR')}</span>
                            {ev.kaynak === 'yerel' && (
                              <button className="cmd-btn danger sm" onClick={() => deleteCalendarEvent(ev.id)}>Sil</button>
                            )}
                          </div>
                        </div>
                        {ev.konum && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>📍 {ev.konum}</div>}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {ecoSub === 'pc' && (
              <div className="cmd-card">
                <div className="cmd-section-title"><span>💻 PC &amp; Cihaz Telemetri Köprüsü</span></div>
                {ecoStatus?.pc?.sistem ? (
                  <div className="cmd-kpis">
                    <div className="cmd-kpi"><div className="cmd-kpi-k">CİHAZ</div><div className="cmd-kpi-v" style={{ fontSize: 15 }}>{ecoStatus.pc.sistem.hostname}</div><div className="cmd-kpi-n">{ecoStatus.pc.sistem.platform}</div></div>
                    <div className="cmd-kpi"><div className="cmd-kpi-k">CPU</div><div className="cmd-kpi-v">%{ecoStatus.pc.sistem.cpuYuzde}</div></div>
                    <div className="cmd-kpi"><div className="cmd-kpi-k">RAM</div><div className="cmd-kpi-v">%{ecoStatus.pc.sistem.ramYuzde}</div><div className="cmd-kpi-n">{ecoStatus.pc.sistem.ramKullanilanGb}/{ecoStatus.pc.sistem.ramToplamGb} GB</div></div>
                    <div className="cmd-kpi"><div className="cmd-kpi-k">AÇIK GÖREV</div><div className="cmd-kpi-v">{ecoStatus.pc.acikGorev}</div></div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: '#94a3b8' }}>Sistem telemetrisi bekleniyor…</div>
                )}
                {ecoStatus?.pc?.sonDosyalar?.length ? (
                  <div style={{ marginTop: 12 }}>
                    <div className="cmd-section-title"><span>📁 Çalışma Alanı Dosyaları ({ecoStatus.pc.dosyaSayisi})</span></div>
                    <div className="cmd-chips">
                      {ecoStatus.pc.sonDosyalar.map((f, i) => (
                        <span key={i} className="cmd-chip">{f.tip === 'klasor' ? '📁' : '📄'} {f.ad}</span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {ecoSub === 'settings' && (
              <div className="cmd-card gold">
                <div className="cmd-section-title"><span>⚙️ Ekosistem Bağlantı Ayarları (Güvenli Saklama)</span></div>
                <div className="cmd-form-grid">
                  <div>
                    <label className="cmd-label">IMAP Sunucusu</label>
                    <input className="cmd-input" value={cfgForm.imapHost} onChange={e => setCfgForm({ ...cfgForm, imapHost: e.target.value })} placeholder="imap.gmail.com" />
                  </div>
                  <div>
                    <label className="cmd-label">E-Posta Adresi</label>
                    <input className="cmd-input" value={cfgForm.imapUser} onChange={e => setCfgForm({ ...cfgForm, imapUser: e.target.value })} placeholder="ornek@gmail.com" />
                  </div>
                  <div>
                    <label className="cmd-label">Uygulama Şifresi (App Password)</label>
                    <input
                      className="cmd-input"
                      type="password"
                      value={cfgForm.imapPass}
                      onChange={e => setCfgForm({ ...cfgForm, imapPass: e.target.value })}
                      placeholder={ecoStatus?.ayar?.imapPassVar ? '•••••••• (kayıtlı)' : '16 haneli Gmail App Password'}
                    />
                  </div>
                  <div>
                    <label className="cmd-label">Takvim Gizli .ics Linki</label>
                    <input className="cmd-input" value={cfgForm.calendarIcsUrl} onChange={e => setCfgForm({ ...cfgForm, calendarIcsUrl: e.target.value })} placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" />
                  </div>
                  <div>
                    <label className="cmd-label">GitHub Deposu (owner/repo)</label>
                    <input className="cmd-input" value={cfgForm.githubRepo} onChange={e => setCfgForm({ ...cfgForm, githubRepo: e.target.value })} placeholder="gorkem652/jarvis" />
                  </div>
                  <div>
                    <label className="cmd-label">GitHub Token (Özel depolar için isteğe bağlı)</label>
                    <input
                      className="cmd-input"
                      type="password"
                      value={cfgForm.githubToken}
                      onChange={e => setCfgForm({ ...cfgForm, githubToken: e.target.value })}
                      placeholder={ecoStatus?.ayar?.githubTokenVar ? '•••••••• (kayıtlı)' : 'ghp_...'}
                    />
                  </div>
                </div>
                <div className="cmd-row" style={{ marginTop: 14 }}>
                  <button className="cmd-btn" onClick={saveEcoConfig}>💾 Bağlantıları Kaydet</button>
                  {cfgSavedMsg && <span style={{ fontSize: 13, color: '#86efac' }}>{cfgSavedMsg}</span>}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══════════════════ 5) 💻 STARK KOD STÜDYOSU ═══════════════════ */}
        {tab === 'studio' && (
          <>
            <div className="cmd-card gold">
              <div className="cmd-section-title">
                <span>💻 Stark Kod Stüdyosu · AI Yazılım Mühendisi</span>
                <span className="cmd-badge ok">Canlı Çalıştır + Oto-Onarım + GitHub</span>
              </div>

              <textarea
                className="cmd-textarea"
                placeholder="Ne kodlayayım? Ör: 'Dokunmatik kontrollü 3B uzay savaşı oyunu yap', 'Kişisel bütçe takip uygulaması kodla', 'Python ile şifre üretici script yaz'..."
                value={studioPrompt}
                onChange={e => setStudioPrompt(e.target.value)}
              />

              <div className="cmd-row" style={{ marginTop: 10 }}>
                <select className="cmd-select" style={{ width: 230 }} value={studioMode} onChange={e => setStudioMode(e.target.value as StudioMode)}>
                  <option value="web">🎮 Canlı Oyun / Web / 3B Uygulama</option>
                  <option value="python">🐍 Python Script (Sandbox Testli)</option>
                  <option value="js">⚡ JavaScript (Sandbox Testli)</option>
                  <option value="source">📦 Diğer Dil (Kotlin / C++ / Unity / React)</option>
                </select>
                <button className="cmd-btn" disabled={studioBusy || !studioPrompt.trim()} onClick={() => runStudioBuild()}>
                  {studioBusy ? '⚙️ Kodlanıyor & Hazırlanıyor…' : '🚀 Sıfırdan Kodla'}
                </button>
              </div>

              <div className="cmd-chips">
                {STUDIO_PRESETS.map((p, i) => (
                  <button
                    key={i}
                    className="cmd-chip"
                    disabled={studioBusy}
                    onClick={() => runStudioBuild({ istek: p.istek, mod: p.mod, iterate: false })}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {studioErr && <div className="cmd-error">⚠ {studioErr}</div>}

            {activeProj && (
              <div className="cmd-card">
                <div className="cmd-section-title">
                  <span>🚀 {activeProj.baslik}</span>
                  <div className="cmd-row" style={{ gap: 6 }}>
                    <span className="cmd-badge cyan">v{activeProj.surum}</span>
                    <span className="cmd-badge">{activeProj.dosyaAdi}</span>
                    {activeProj.iyilestirmeSayisi > 0 && (
                      <span className="cmd-badge ok">🛠 {activeProj.iyilestirmeSayisi}x onarıldı</span>
                    )}
                  </div>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: 13.5, color: '#cbd5e1' }}>{activeProj.ozet}</p>

                <div className="cmd-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <div className="cmd-row" style={{ gap: 6 }}>
                    {activeProj.mod === 'web' && (
                      <>
                        <button className={`cmd-btn sm ${studioView === 'preview' ? '' : 'ghost'}`} onClick={() => setStudioView('preview')}>👁 Canlı</button>
                        <button className={`cmd-btn sm ${studioView === 'split' ? '' : 'ghost'}`} onClick={() => setStudioView('split')}>◫ Bölünmüş</button>
                        <button className={`cmd-btn sm ${studioView === 'code' ? '' : 'ghost'}`} onClick={() => setStudioView('code')}>💻 Kod</button>
                        <button className="cmd-btn secondary sm" onClick={() => setStudioFull(true)}>⛶ Tam Ekran Oyna</button>
                        <button className="cmd-btn ghost sm" onClick={() => { setRuntimeErr(''); setFrameKey(k => k + 1); }}>↻ Yenile</button>
                      </>
                    )}
                  </div>
                  <div className="cmd-row" style={{ gap: 6 }}>
                    <button className="cmd-btn ghost sm" onClick={() => onSpeak?.(activeProj.konusma || activeProj.ozet)}>🔊</button>
                    <button className="cmd-btn ghost sm" onClick={() => navigator.clipboard?.writeText(activeProj.kod)}>📋 Kopyala</button>
                    <button className="cmd-btn ghost sm" onClick={() => downloadTextFile(activeProj.dosyaAdi, activeProj.kod)}>⬇ İndir</button>
                    <button className="cmd-btn secondary sm" disabled={ghBusy} onClick={pushStudioGithub}>
                      {ghBusy ? '⏳' : '🐙 GitHub’a At'}
                    </button>
                  </div>
                </div>

                {ghMsg && (
                  <div className={ghMsg.ok ? 'cmd-badge ok' : 'cmd-error'} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span>{ghMsg.text}</span>
                    {ghMsg.url && (
                      <a href={ghMsg.url} target="_blank" rel="noreferrer" style={{ color: '#fff', marginLeft: 10 }}>
                        GitHub’da Aç ↗
                      </a>
                    )}
                  </div>
                )}

                {(runtimeErr || fixBusy) && (
                  <div className="cmd-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span>{fixBusy ? '🛠 Canlı hata yakalandı — Jarvis kodu otomatik onarıyor…' : `⚠ Çalışma hatası: ${runtimeErr}`}</span>
                    {!fixBusy && runtimeErr && (
                      <button className="cmd-btn sm" onClick={() => runStudioFix(activeProj, runtimeErr)}>
                        🛠 Tek Tıkla Onar
                      </button>
                    )}
                  </div>
                )}

                <div className={`cmd-studio-stage ${activeProj.mod === 'web' && studioView === 'split' ? 'split' : ''}`}>
                  {activeProj.mod === 'web' && (studioView === 'preview' || studioView === 'split') && (
                    <div className={`cmd-studio-frame-wrap ${studioFull ? 'full' : ''}`}>
                      {studioFull && (
                        <button className="cmd-studio-full-exit" onClick={() => setStudioFull(false)}>
                          ✕ Tam Ekrandan Çık
                        </button>
                      )}
                      <iframe
                        key={`${activeProj.id}-${activeProj.surum}-${frameKey}`}
                        title={activeProj.baslik}
                        className="cmd-studio-iframe"
                        sandbox="allow-scripts allow-pointer-lock"
                        srcDoc={injectErrorBridge(activeProj.kod)}
                      />
                    </div>
                  )}

                  {(activeProj.mod !== 'web' || studioView === 'code' || studioView === 'split') && (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {activeProj.cikti && (
                        <div>
                          <div className="cmd-section-title"><span>▶ Sandbox Doğrulama Çıktısı</span></div>
                          <pre className="cmd-code" style={{ color: '#86efac' }}>{activeProj.cikti}</pre>
                        </div>
                      )}
                      <div>
                        <div className="cmd-section-title"><span>📄 Kaynak Kod ({activeProj.kod.length.toLocaleString('tr-TR')} karakter)</span></div>
                        <pre className="cmd-code" style={{ maxHeight: 440 }}>{activeProj.kod}</pre>
                      </div>
                    </div>
                  )}
                </div>

                {/* Mevcut proje üzerinde sonsuz iteratif geliştirme */}
                <div className="cmd-row" style={{ marginTop: 12 }}>
                  <input
                    className="cmd-input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Mevcut proje üzerinde geliştir: ör. 'Zorluğu artır, boss ekle, ses efektlerini güçlendir, temayı neon kırmızı yap'..."
                    value={studioEdit}
                    onChange={e => setStudioEdit(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && runStudioBuild({ iterate: true })}
                  />
                  <button className="cmd-btn" disabled={studioBusy || !studioEdit.trim()} onClick={() => runStudioBuild({ iterate: true })}>
                    {studioBusy ? '⏳ Güncelleniyor…' : '✨ Üzerinde Geliştir'}
                  </button>
                </div>
              </div>
            )}

            {studioProjects.length > 0 && (
              <div className="cmd-card">
                <div className="cmd-section-title"><span>🗂 Kayıtlı Projelerim ({studioProjects.length})</span></div>
                <div className="cmd-chips">
                  {studioProjects.map(p => (
                    <div key={p.id} className="cmd-row" style={{ gap: 4 }}>
                      <button
                        className="cmd-chip"
                        style={activeProj?.id === p.id ? { borderColor: '#f0be6a', color: '#fff4d6' } : undefined}
                        onClick={() => {
                          setActiveProj(p);
                          setRuntimeErr('');
                          setGhMsg(null);
                          setStudioView(p.mod === 'web' ? 'preview' : 'code');
                        }}
                      >
                        {p.mod === 'web' ? '🎮' : p.mod === 'python' ? '🐍' : p.mod === 'js' ? '⚡' : '📦'} {p.baslik.slice(0, 36)} (v{p.surum})
                      </button>
                      <button className="cmd-btn danger sm" style={{ padding: '4px 8px' }} onClick={() => deleteStudioProject(p.id)} title="Sil">✕</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
