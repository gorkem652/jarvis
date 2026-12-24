import { OlayTamponu } from './olaylar.js';

let t = 1000;
const tampon = new OlayTamponu(60_000, 100, () => t);

let ok = 0, fail = 0;
const check = (ad: string, kosul: boolean, ek?: unknown) => {
  if (kosul) { ok++; console.log(`✓ ${ad}`); } else { fail++; console.log(`✗ ${ad}`, ek ?? ''); }
};

const ilk = tampon.poll(-1, 'c1');
check('ilk el sıkışma mevcut sonId döner, eski olayları tekrarlamaz', ilk.sonId === 0 && ilk.olaylar.length === 0);

tampon.ekle({ type: 'user', text: 'Sistem durumu nedir?' } as Record<string, unknown>);
tampon.ekle({ type: 'scene', index: 0, ses: 'Sistem stabil.' } as Record<string, unknown>);
tampon.hedefeEkle('c2', { type: 'camera_private' });
tampon.hedefeEkle('c1', { type: 'camera_mine' });

const p1 = tampon.poll(ilk.sonId, 'c1');
check('c1 genel yayınları ve kendisine özel olayı sırayla alır, c2 olayını almaz',
  p1.sonId === 4 && p1.olaylar.length === 3 && (p1.olaylar[2] as any).type === 'camera_mine',
  p1,
);

const p2 = tampon.poll(p1.sonId, 'c1');
check('yeni olay yoksa boş dizi döner', p2.sonId === 4 && p2.olaylar.length === 0);

console.log(`\n${ok} poll testi geçti${fail ? `, ${fail} BAŞARISIZ` : ''}.`);
process.exit(fail ? 1 : 0);
