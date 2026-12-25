// Jarvis Sunum Stüdyosu: istenen konu ve tarzda yapılandırılmış çok slaytlı sunum üretimi + kalıcı kayıt
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { CHAT_MODEL, MOCK, routellm, type ChatResponse } from './routellm.js';

const VERI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const SUNUM_DOSYA = path.join(VERI, 'sunumlar.json');

export type SunumTarzi = 'stark' | 'kurumsal' | 'minimal' | 'cyberpunk' | 'akademik' | 'sinematik';

export interface SunumSlayt {
  tur: 'kapak' | 'icerik' | 'istatistik' | 'karsilastirma' | 'zaman' | 'kapanis';
  baslik: string;
  altBaslik?: string;
  maddeler?: string[];
  metrikler?: { etiket: string; deger: string; oran?: number }[];
  sutunlar?: { baslik: string; maddeler: string[] }[];
  adimlar?: { yil: string; baslik: string; aciklama: string }[];
  not: string;
}

export interface Sunum {
  id: string;
  konu: string;
  baslik: string;
  altBaslik: string;
  tarz: SunumTarzi;
  olusturuldu: string;
  slaytlar: SunumSlayt[];
}

const TARZ_ACIKLAMA: Record<SunumTarzi, string> = {
  stark: 'Iron Man / Stark Industries yüksek teknoloji HUD üslubu: net, çarpıcı, vizyoner ve sayısal verili',
  kurumsal: 'Modern üst düzey yönetici sunumu: profesyonel, stratejik, ölçülebilir iş değeri odaklı',
  minimal: 'Apple keynote tarzı minimalist anlatım: kısa çarpıcı başlıklar, az ama öz cümleler',
  cyberpunk: 'Fütüristik cyberpunk tarzı: cesur, ileri görüşlü, yenilikçi ve enerjik ton',
  akademik: 'Akademik ve bilimsel üslup: kanıt temelli, kavramsal derinlik, net çıkarımlar',
  sinematik: 'Hikâyeleştirici sinematik anlatım: güçlü sahne kurgusu, etkileyici benzetmeler ve doruk noktası',
};

function oku(): Sunum[] {
  try {
    const j = JSON.parse(fs.readFileSync(SUNUM_DOSYA, 'utf8'));
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

function yaz(liste: Sunum[]) {
  fs.mkdirSync(VERI, { recursive: true });
  fs.writeFileSync(SUNUM_DOSYA, JSON.stringify(liste.slice(0, 20), null, 2));
}

function demoSunum(konu: string, tarz: SunumTarzi, adet: number): Sunum {
  const slaytlar: SunumSlayt[] = [
    {
      tur: 'kapak',
      baslik: konu,
      altBaslik: `${tarz.toLocaleUpperCase('tr')} Sunum · Jarvis Sunum Stüdyosu`,
      not: `Hoş geldiniz. Bugün ${konu} konusunu net veriler ve modern bir bakış açısıyla ele alacağız.`,
    },
    {
      tur: 'icerik',
      baslik: 'Temel Çerçeve ve Vizyon',
      altBaslik: 'Neden şimdi önemli?',
      maddeler: [
        `${konu} alanında hızla değişen dinamikler yeni fırsatlar oluşturuyor.`,
        'Doğru strateji ve odaklanma ile sürdürülebilir avantaj sağlanabilir.',
        'Kullanıcı deneyimi ve ölçülebilir sonuçlar başarının anahtarıdır.',
      ],
      not: 'İlk bölümde konunun neden tam şu anda kritik önem taşıdığını üç ana eksende özetliyoruz.',
    },
    {
      tur: 'istatistik',
      baslik: 'Öne Çıkan Göstergeler',
      altBaslik: 'Hedef ve etki dağılımı',
      metrikler: [
        { etiket: 'Verimlilik Artışı', deger: '%84', oran: 84 },
        { etiket: 'Hız Kazanımı', deger: '3.2x', oran: 76 },
        { etiket: 'Benimsenme Oranı', deger: '%91', oran: 91 },
      ],
      not: 'Rakamlar tablonun ne kadar net olduğunu gösteriyor; yüksek benimsenme ve belirgin hız kazanımı öne çıkıyor.',
    },
    {
      tur: 'karsilastirma',
      baslik: 'Geleneksel Yaklaşım vs. Yeni Nesil',
      sutunlar: [
        { baslik: 'Eski Yöntem', maddeler: ['Manuel ve yavaş süreçler', 'Yüksek hata ve zaman kaybı', 'Sınırlı ölçeklenebilirlik'] },
        { baslik: 'Yeni Yaklaşım', maddeler: ['Otomatik ve anlık akış', 'Yüksek tutarlılık ve hız', 'Her cihazda kesintisiz erişim'] },
      ],
      not: 'İki yaklaşımı yan yana koyduğumuzda fark özellikle hız ve sürdürülebilirlikte belirginleşiyor.',
    },
    {
      tur: 'zaman',
      baslik: 'Uygulama Yol Haritası',
      adimlar: [
        { yil: 'Aşama 1', baslik: 'Keşif & Analiz', aciklama: 'Hedeflerin ve temel gereksinimlerin netleştirilmesi.' },
        { yil: 'Aşama 2', baslik: 'Prototip & Test', aciklama: 'Hızlı doğrulama ve kullanıcı geri bildirimleriyle iyileştirme.' },
        { yil: 'Aşama 3', baslik: 'Ölçekleme', aciklama: 'Tam kapasite yayılım ve sürekli izleme.' },
      ],
      not: 'Yol haritamız üç net aşamadan oluşuyor: keşif, hızlı doğrulama ve ölçekleme.',
    },
    {
      tur: 'kapanis',
      baslik: 'Teşekkürler & Sorular',
      altBaslik: `${konu} · Özet Çıkarım`,
      maddeler: ['Net vizyonla başla, ölçerek ilerle.', 'Sorularınızı ve fikirlerinizi paylaşabilirsiniz.'],
      not: 'Dinlediğiniz için teşekkür ederim. Şimdi sorularınızı yanıtlamaktan memnuniyet duyarım.',
    },
  ];
  return {
    id: randomUUID().slice(0, 8),
    konu,
    baslik: konu,
    altBaslik: 'Jarvis tarafından hazırlandı',
    tarz,
    olusturuldu: new Date().toISOString(),
    slaytlar: slaytlar.slice(0, Math.max(4, Math.min(adet, slaytlar.length))),
  };
}

function jsonAyikla(metin: string): any {
  const temiz = metin.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const ilk = temiz.indexOf('{');
  const son = temiz.lastIndexOf('}');
  if (ilk < 0 || son <= ilk) throw new Error('Geçerli sunum JSON yanıtı üretilemedi');
  return JSON.parse(temiz.slice(ilk, son + 1));
}

export async function sunumOlustur(istek: {
  konu: string;
  tarz?: SunumTarzi;
  slaytSayisi?: number;
  ekTalimat?: string;
}): Promise<Sunum> {
  const konu = String(istek.konu || '').trim().slice(0, 220);
  if (!konu) throw new Error('Sunum konusu boş olamaz');
  const gecerliTarzlar: SunumTarzi[] = ['stark', 'kurumsal', 'minimal', 'cyberpunk', 'akademik', 'sinematik'];
  const tarz: SunumTarzi = gecerliTarzlar.includes(istek.tarz as SunumTarzi) ? (istek.tarz as SunumTarzi) : 'stark';
  const slaytSayisi = Math.max(4, Math.min(12, Number(istek.slaytSayisi) || 7));
  const ek = String(istek.ekTalimat || '').trim().slice(0, 400);

  if (MOCK) {
    const s = demoSunum(konu, tarz, slaytSayisi);
    yaz([s, ...oku()]);
    return s;
  }

  const sistem = `Sen dünyanın en iyi sunum tasarımcısı ve konuşma yazarısın. Türkçe, akıcı, etkileyici ve bilgi dolu bir sunum üret.
Seçilen tarz: ${tarz} — ${TARZ_ACIKLAMA[tarz]}.
YALNIZCA geçerli bir JSON nesnesi döndür (başka hiçbir açıklama veya markdown yazma).
JSON şeması:
{
  "baslik": "Çarpıcı kısa ana başlık",
  "altBaslik": "Kısa açıklayıcı alt başlık",
  "slaytlar": [
    {
      "tur": "kapak" | "icerik" | "istatistik" | "karsilastirma" | "zaman" | "kapanis",
      "baslik": "Slayt başlığı",
      "altBaslik": "İsteğe bağlı kısa alt başlık",
      "maddeler": ["Kısa vurucu madde 1", "Madde 2", "Madde 3", "Madde 4"],
      "metrikler": [{"etiket": "Kısa etiket", "deger": "%78 veya 4.5x", "oran": 78}],
      "sutunlar": [{"baslik": "Sol Sütun", "maddeler": ["..."]}, {"baslik": "Sağ Sütun", "maddeler": ["..."]}],
      "adimlar": [{"yil": "2024 / Adım 1", "baslik": "Başlık", "aciklama": "Kısa açıklama"}],
      "not": "Sunucunun bu slaytta sesli okuyacağı doğal, akıcı 2-3 cümlelik Türkçe anlatım metni"
    }
  ]
}
Kurallar:
- Tam olarak ${slaytSayisi} slayt üret. İlk slayt "kapak", son slayt "kapanis" olsun.
- Aradaki slaytlarda mutlaka en az bir "istatistik" (3 metrikli), bir "karsilastirma" (2 sütunlu) ve bir "zaman" (3-4 adımlı) slaytı çeşitlendirerek kullan.
- Her slaytın "not" alanı mutlaka dolu, doğal ve sesli okunmaya uygun olsun.`;

  const kullanici = `Konu: ${konu}\nTarz: ${tarz}\nSlayt sayısı: ${slaytSayisi}${ek ? `\nEk istek: ${ek}` : ''}`;

  const resp = await routellm<ChatResponse>('/chat/completions', {
    model: CHAT_MODEL,
    messages: [
      { role: 'system', content: sistem },
      { role: 'user', content: kullanici },
    ],
    temperature: 0.7,
    max_tokens: 3500,
  });
  const content = String(resp?.choices?.[0]?.message?.content ?? '');

  const ham = jsonAyikla(content);
  const gecerliTurler = new Set(['kapak', 'icerik', 'istatistik', 'karsilastirma', 'zaman', 'kapanis']);
  const slaytlar: SunumSlayt[] = (Array.isArray(ham?.slaytlar) ? ham.slaytlar : [])
    .slice(0, 14)
    .map((s: any, i: number, arr: any[]) => ({
      tur: gecerliTurler.has(s?.tur) ? s.tur : i === 0 ? 'kapak' : i === arr.length - 1 ? 'kapanis' : 'icerik',
      baslik: String(s?.baslik || `Slayt ${i + 1}`).slice(0, 120),
      ...(s?.altBaslik ? { altBaslik: String(s.altBaslik).slice(0, 160) } : {}),
      ...(Array.isArray(s?.maddeler) ? { maddeler: s.maddeler.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 6) } : {}),
      ...(Array.isArray(s?.metrikler) ? { metrikler: s.metrikler.slice(0, 4).map((m: any) => ({ etiket: String(m?.etiket || ''), deger: String(m?.deger || ''), oran: Math.max(5, Math.min(100, Number(m?.oran) || 70)) })) } : {}),
      ...(Array.isArray(s?.sutunlar) ? { sutunlar: s.sutunlar.slice(0, 2).map((c: any) => ({ baslik: String(c?.baslik || ''), maddeler: (Array.isArray(c?.maddeler) ? c.maddeler : []).map((x: any) => String(x)).slice(0, 5) })) } : {}),
      ...(Array.isArray(s?.adimlar) ? { adimlar: s.adimlar.slice(0, 5).map((a: any) => ({ yil: String(a?.yil || ''), baslik: String(a?.baslik || ''), aciklama: String(a?.aciklama || '') })) } : {}),
      not: String(s?.not || s?.baslik || '').slice(0, 600),
    }));

  if (!slaytlar.length) throw new Error('Sunum slaytları oluşturulamadı');

  const sunum: Sunum = {
    id: randomUUID().slice(0, 8),
    konu,
    baslik: String(ham?.baslik || konu).slice(0, 120),
    altBaslik: String(ham?.altBaslik || 'Jarvis Sunum Stüdyosu').slice(0, 180),
    tarz,
    olusturuldu: new Date().toISOString(),
    slaytlar,
  };
  yaz([sunum, ...oku()]);
  return sunum;
}

export function sunumRouter() {
  const r = Router();
  r.get('/api/sunum/liste', (_req, res) => res.json({ sunumlar: oku() }));
  r.post('/api/sunum/olustur', async (req, res) => {
    try {
      const sunum = await sunumOlustur({
        konu: req.body?.konu,
        tarz: req.body?.tarz,
        slaytSayisi: req.body?.slaytSayisi,
        ekTalimat: req.body?.ekTalimat,
      });
      res.json({ ok: true, sunum, sunumlar: oku() });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: String(e?.message || e) });
    }
  });
  r.delete('/api/sunum/:id', (req, res) => {
    const id = String(req.params.id || '');
    const yeni = oku().filter(s => s.id !== id);
    yaz(yeni);
    res.json({ ok: true, sunumlar: yeni });
  });
  return r;
}
