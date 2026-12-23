// Uçtan uca Jarvis sohbet + bilgisayar kontrolü entegrasyon testi (runJarvis → sahneler + dosya + görev).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-e2e-'));
process.env.JARVIS_WORKSPACE = path.join(tmp, 'calisma');
process.env.GOREV_DOSYA = path.join(tmp, 'gorevler.json');
process.env.MOCK = '1';

const { runJarvis } = await import('./agent.js');
const PC = await import('./pc.js');

let ok = 0, fail = 0;
const t = (ad: string, kosul: unknown, ek?: unknown) => {
  if (kosul) { ok++; console.log(`✓ ${ad}`); } else { fail++; console.log(`✗ ${ad}`, ek ?? ''); }
};

const ask = (text: string) =>
  runJarvis({ text, history: [], device: 'masaustu', prevDevice: null, photoMode: 'haber', progress: () => {} });

const r1 = await ask('Sistem durumu nedir?');
t('runJarvis("Sistem durumu nedir?"): canlı CPU sahnesi ve detay döner',
  r1.sahneler.length >= 1 && /İşlemci kullanımı yüzde/.test(r1.sahneler[0].ses) && r1.sahneler[0].gorsel.tip === 'sayi',
  r1.sahneler[0],
);

const r2 = await ask('Görev ekle: Saat 19:00 kod incelemesi');
t('runJarvis("Görev ekle: ..."): görevi ekler ve sesli onaylar',
  r2.sahneler.length === 1 && PC.gorevListele().some(g => g.baslik.includes('kod incelemesi')),
  r2.sahneler[0],
);

const r3 = await ask('merhaba.md dosyası oluştur içine Selam Jarvis yaz');
t('runJarvis("merhaba.md dosyası oluştur ..."): dosyayı diske yazar',
  r3.sahneler.length === 1 && PC.dosyaOku('merhaba.md').icerik.includes('Selam Jarvis'),
  r3.sahneler[0],
);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${ok} uçtan uca sohbet testi geçti${fail ? `, ${fail} BAŞARISIZ` : ''}.`);
process.exit(fail ? 1 : 0);
