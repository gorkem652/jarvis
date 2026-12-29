// ✍️ Stark Karalama Tahtası · S Pen / Havada Çizim → Canlı 3B Model veya Çalışan Mini Uygulama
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
} from './routellm.js';

export type SketchTarget = '3d' | 'app';

export interface Sketch3DPart {
  ad: string;
  tip: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus';
  pos: [number, number, number];
  rot: [number, number, number];
  olcek: [number, number, number];
  renk: string;
  metal: number;
  parlak: boolean;
  anim?: 'spin' | 'bob' | 'pulse';
}

export interface SketchResult {
  hedef: SketchTarget;
  baslik: string;
  aciklama: string;
  parcalar?: Sketch3DPart[];
  html?: string;
}

const PROMPT_3D = `Sen Tony Stark'ın 3B Hologram Mühendisisin. Kullanıcı S Pen veya havada parmakla bir taslak çizdi.
Çizimi tanı ve onu Three.js ile anında çizilebilecek, zengin, estetik, çok parçalı bir 3B modele dönüştür!

SADECE geçerli bir JSON döndür (kod bloğu, markdown veya açıklama ekleme):
{
  "baslik": "Kısa model adı (ör. Fütüristik Uzay Gemisi, Spor Araba, Kılıç, Oda Planı)",
  "aciklama": "1 kısa Türkçe özet cümlesi.",
  "parcalar": [
    {
      "ad": "Parça adı",
      "tip": "box | cylinder | sphere | cone | torus",
      "pos": [0, 0, 0],
      "rot": [0, 0, 0],
      "olcek": [1.2, 0.5, 2.0],
      "renk": "#f0be6a",
      "metal": 0.85,
      "parlak": false,
      "anim": "spin"
    }
  ]
}
KURALLAR:
- En az 8, en fazla 34 parça üret ki model gerçekten detaylı, tanınabilir ve havalı görünsün!
- Tüm koordinatlar [-2.5, +2.5] aralığında ve model merkeze (0,0,0) oturtulmuş olsun.
- "rot" radyan cinsindendir; "olcek" pozitif sayılar ([0.05..3.5]).
- "parlak": true motor alevi, far, ekran, enerji çekirdeği gibi parlayan parçalar için kullan.
- "anim" opsiyoneldir: "spin" (tekerlek/pervane/halka), "bob" (yüzen parça), "pulse" (enerji çekirdeği).`;

const PROMPT_APP = `Sen Jarvis Mark VI'nın Canlı Uygulama Üreticisisin. Kullanıcı S Pen veya parmakla bir uygulama arayüzü, oyun, hesap makinesi, zamanlayıcı, enstrüman, çizelge veya araç taslağı çizdi.
Bu taslağı TEK PARÇA, dış bağımlılıksız, anında çalışan, tıklanabilir ve görsel olarak büyüleyici bir HTML5 + CSS + JavaScript mini uygulamasına dönüştür!

SADECE geçerli bir JSON döndür:
{
  "baslik": "Uygulama adı",
  "aciklama": "1 kısa Türkçe açıklama.",
  "html": "<!doctype html><html>...</html>"
}
KURALLAR:
- "html" içinde hiçbir harici CDN, resim veya font linki OLMASIN; tüm CSS ve JS tek dosyada çalışsın.
- Koyu AMOLED arka plan (#06090f), sıcak altın (#f0be6a) ve camgöbeği (#5ef2ff) vurgularla modern, dokunmatiğe uyumlu büyük düğmeli tasarım yap.
- Tüm düğmeler, hesaplamalar, ses/animasyon veya oyun kuralları GERÇEKTEN çalışsın (boş placeholder bırakma!).`;

const VALID_TIPS = new Set(['box', 'cylinder', 'sphere', 'cone', 'torus']);
const num3 = (v: unknown, def: [number, number, number], min: number, max: number): [number, number, number] => {
  if (!Array.isArray(v) || v.length < 3) return def;
  return [0, 1, 2].map(i => {
    const n = Number(v[i]);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def[i];
  }) as [number, number, number];
};

function demo3D(): SketchResult {
  return {
    hedef: '3d',
    baslik: 'Stark Konsept Drone (Demo)',
    aciklama: 'Çiziminiz 4 rotorlu 3B holografik drone modeline dönüştürüldü.',
    parcalar: [
      { ad: 'Ana Gövde', tip: 'box', pos: [0, 0, 0], rot: [0, 0, 0], olcek: [1.3, 0.32, 1.8], renk: '#3b4252', metal: 0.9, parlak: false },
      { ad: 'Çekirdek', tip: 'sphere', pos: [0, 0.2, 0.1], rot: [0, 0, 0], olcek: [0.45, 0.28, 0.45], renk: '#5ef2ff', metal: 0.3, parlak: true, anim: 'pulse' },
      ...([-1, 1].flatMap(sx => [-1, 1].map(sz => ({
        ad: 'Rotor',
        tip: 'torus' as const,
        pos: [sx * 1.15, 0.12, sz * 1.15] as [number, number, number],
        rot: [Math.PI / 2, 0, 0] as [number, number, number],
        olcek: [0.42, 0.42, 0.12] as [number, number, number],
        renk: '#f0be6a',
        metal: 0.9,
        parlak: true,
        anim: 'spin' as const,
      })))),
    ],
  };
}

export async function cizimiCanlandir(opts: {
  imageBase64: string;
  mimeType?: string;
  hedef: SketchTarget;
  not?: string;
}): Promise<SketchResult> {
  const hedef: SketchTarget = opts.hedef === 'app' ? 'app' : '3d';
  if (MOCK) {
    if (hedef === '3d') return demo3D();
    return {
      hedef: 'app',
      baslik: 'Stark Demo Sayaç',
      aciklama: 'Demo modunda örnek çalışan uygulama oluşturuldu.',
      html: '<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#05080f;color:#f0be6a;font-family:sans-serif"><div style="text-align:center"><h1 id="n" style="font-size:72px;margin:0">0</h1><button onclick="n.textContent=+n.textContent+1" style="margin-top:16px;padding:14px 28px;font-size:20px;border-radius:12px;border:none;background:#f0be6a;color:#111;font-weight:700">+1 ARTIR</button></div></body></html>',
    };
  }

  const clean = opts.imageBase64.replace(/^data:[^;]+;base64,/, '');
  const mime = opts.mimeType || 'image/png';
  const dataUrl = `data:${mime};base64,${clean}`;
  const notText = opts.not?.trim() ? `Kullanıcı notu: "${opts.not.trim()}". ` : '';

  const messages: ChatMessage[] = [
    { role: 'system', content: hedef === '3d' ? PROMPT_3D : PROMPT_APP },
    {
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: dataUrl } },
        {
          type: 'text',
          text: `${notText}Bu karalamayı analiz et ve ${hedef === '3d' ? 'detaylı çok parçalı 3B Three.js model JSON’una' : 'eksiksiz çalışan etkileşimli tek dosya HTML5 uygulamasına'} dönüştür.`,
        },
      ],
    },
  ];

  const baseModel = PHOTO_MODEL || CHAT_MODEL;
  const adaylar = [baseModel, ...yedekSohbetModelleri(PROVIDER, baseModel)]
    .filter((m, i, a) => !!m && a.indexOf(m) === i && !modelBozukMu(m));

  let lastErr: unknown = null;
  for (const model of adaylar.slice(0, 4)) {
    try {
      const r = await routellmStream({
        model,
        messages,
        max_tokens: hedef === 'app' ? 4096 : 2200,
        temperature: 0.35,
      });
      const parsed = extractJson(r.content) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== 'object') {
        // HTML doğrudan döndüyse kurtar
        if (hedef === 'app' && /<html|<body|<div/i.test(r.content)) {
          const stripped = r.content.replace(/^```html\s*/i, '').replace(/```\s*$/, '').trim();
          return { hedef: 'app', baslik: opts.not?.trim() || 'Canlı Uygulama', aciklama: 'Çiziminiz çalışan uygulamaya dönüştürüldü.', html: stripped };
        }
        continue;
      }

      if (hedef === '3d') {
        const rawParts = Array.isArray(parsed.parcalar) ? parsed.parcalar : [];
        const parcalar: Sketch3DPart[] = rawParts.slice(0, 40).map((p: Record<string, unknown>, idx: number) => ({
          ad: String(p.ad ?? `Parça ${idx + 1}`).slice(0, 36),
          tip: VALID_TIPS.has(String(p.tip)) ? (String(p.tip) as Sketch3DPart['tip']) : 'box',
          pos: num3(p.pos, [0, 0, 0], -4, 4),
          rot: num3(p.rot, [0, 0, 0], -6.3, 6.3),
          olcek: num3(p.olcek, [0.8, 0.8, 0.8], 0.04, 4.5),
          renk: /^#[0-9a-fA-F]{6}$/.test(String(p.renk ?? '')) ? String(p.renk) : '#f0be6a',
          metal: Math.max(0, Math.min(1, Number(p.metal ?? 0.7))),
          parlak: Boolean(p.parlak),
          anim: p.anim === 'spin' || p.anim === 'bob' || p.anim === 'pulse' ? p.anim : undefined,
        }));
        if (!parcalar.length) continue;
        return {
          hedef: '3d',
          baslik: String(parsed.baslik ?? '3B Model').slice(0, 64),
          aciklama: String(parsed.aciklama ?? 'Çiziminiz 3B modele dönüştürüldü.').slice(0, 200),
          parcalar,
        };
      }

      const html = String(parsed.html ?? '').trim();
      if (!html) continue;
      return {
        hedef: 'app',
        baslik: String(parsed.baslik ?? 'Canlı Uygulama').slice(0, 64),
        aciklama: String(parsed.aciklama ?? 'Çiziminiz çalışan uygulamaya dönüştürüldü.').slice(0, 200),
        html,
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof RouteLLMError && (e.status === 400 || e.status === 404)) modelBozukIsaretle(model);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Çizim dönüştürülemedi.');
}
