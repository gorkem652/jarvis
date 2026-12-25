// El Kontrolü · efekt ayarları (⚙ menüsü ya da E tuşu). Bu cihazda saklanır (localStorage); çekimde istenmeyen
// efektler kapatılır, örneğin kitaplık sahnesinde ateş araya girmesin.
import { EFEKT_STILLERI, GEZEGENLER, type EfektStil, type GezegenTur } from './fx';

export interface ElAyar {
  ates: boolean;
  muhur: boolean;
  gezegen: boolean;
  patlat: boolean;
  simsek: boolean;
  iz: boolean;
  /** Basılı tutma kontrolleri: 👍 brifing, ✌️ hava/piyasa, ✊ sustur */
  kontroller: boolean;
  yuz: boolean;
  kitaplik: boolean;
  /** El raf bölgesindeyken ateş, iz ve şimşek çıkmasın (kitaba uzanırken araya girmesin) */
  rafSessiz: boolean;
  ses: boolean;
  /** Haber Modu açılışında motto seslendirilsin */
  haberMotto: boolean;
  /** Avuç içi ana efekt stili */
  efektStil: EfektStil;
  /** Eğlenceli hedef vurma mini-oyunu */
  hedefAvi: boolean;
  /** Çimdikle oluşan gezegen: sırayla (her çimdikte sonraki) ya da hep aynısı */
  gezegenTur: 'sirayla' | GezegenTur;
  /** Kitabı raftan koparma: elin kameraya yaklaşma oranı (0,22 = el %22 büyüyünce). Arka kamerada eli uzatırken ayarlanır. */
  cekmeEsigi: number;
}

type AcKapa = { [K in keyof ElAyar]: ElAyar[K] extends boolean ? K : never }[keyof ElAyar];

export const VARSAYILAN: ElAyar = { ates: true, muhur: true, gezegen: true, patlat: true, simsek: true, iz: true, kontroller: true, yuz: true, kitaplik: true, rafSessiz: true, ses: true, haberMotto: true, efektStil: 'repulsor', hedefAvi: false, gezegenTur: 'sirayla', cekmeEsigi: 0.22 };

/** Menüdeki sıra ve adlar */
export const AYAR_LISTESI: { k: AcKapa; ad: string; alt?: string }[] = [
  { k: 'ates', ad: '⚡ Avuç Efekti', alt: 'açık avuç (6 stil)' },
  { k: 'hedefAvi', ad: '🎯 Hedef Avı Oyunu', alt: 'hologram dronları vur' },
  { k: 'muhur', ad: '✋✋ Mühür', alt: 'iki açık el' },
  { k: 'gezegen', ad: '🤏 Gezegen / Kara Delik', alt: 'çimdik (8 tür)' },
  { k: 'patlat', ad: '✊→✋ Şok Dalgası', alt: 'yumruk açılınca patlama' },
  { k: 'simsek', ad: '☝️☝️ Şimşek', alt: 'iki işaret parmağı' },
  { k: 'iz', ad: '☝️ Plazma İzi', alt: 'tek işaret parmağı' },
  { k: 'kontroller', ad: '👍 ✌️ ✊ Jarvis komutları', alt: 'brifing, piyasa, sustur' },
  { k: 'yuz', ad: '◎ Yüz kilidi', alt: 'F' },
  { k: 'kitaplik', ad: '📚 Kitaplık', alt: 'kitap seç, çek, aç' },
  { k: 'rafSessiz', ad: '📚 Raf bölgesinde efekt yok', alt: 'kitaba uzanırken araya girmesin' },
  { k: 'ses', ad: '🔊 Efekt sesleri', alt: 'M' },
  { k: 'haberMotto', ad: '📰 Haber açılışında motto', alt: 'Jarvis seslendirir' },
];

const KEY = 'jarvis.el.ayar';

export function loadAyar(): ElAyar {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out = { ...VARSAYILAN };
    for (const k of AYAR_LISTESI.map(a => a.k)) if (typeof v[k] === 'boolean') out[k] = v[k];
    if (EFEKT_STILLERI.some(s => s.id === v.efektStil)) out.efektStil = v.efektStil;
    if (v.gezegenTur === 'sirayla' || GEZEGENLER.some(g => g.tur === v.gezegenTur)) out.gezegenTur = v.gezegenTur;
    if (typeof v.cekmeEsigi === 'number' && v.cekmeEsigi >= 0.08 && v.cekmeEsigi <= 0.6) out.cekmeEsigi = v.cekmeEsigi;
    return out;
  } catch {
    return { ...VARSAYILAN };
  }
}

export function saveAyar(a: ElAyar) {
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* gizli pencere: yalnızca bu oturum */ }
}
