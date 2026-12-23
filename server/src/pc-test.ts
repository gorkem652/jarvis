// Bilgisayar kontrolü, çalışma alanı dosya yönetimi, görevler ve demo niyeti testleri.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-pc-'));
process.env.JARVIS_WORKSPACE = path.join(tmp, 'calisma');
process.env.GOREV_DOSYA = path.join(tmp, 'gorevler.json');

const PC = await import('./pc.js');
const M = await import('./mock.js');

let ok = 0, fail = 0;
const t = (ad: string, kosul: unknown, ek?: unknown) => {
  if (kosul) { ok++; console.log(`✓ ${ad}`); } else { fail++; console.log(`✗ ${ad}`, ek ?? ''); }
};

const sys = await PC.sistemDurumu();
t('sistemDurumu: CPU, RAM ve çekirdek gerçek sayı döner', sys.cekirdek >= 1 && sys.ramToplamGb > 0 && sys.cpuYuzde >= 0, sys);

const yazilan = PC.dosyaYaz('test-rapor.md', '# Merhaba Jarvis\nTest satırı');
t('dosyaYaz & dosyaOku: çalışma alanında dosya oluşturulur ve okunur', yazilan.ad === 'test-rapor.md' && PC.dosyaOku('test-rapor.md').icerik.includes('Merhaba Jarvis'));

let engellendi = false;
try { PC.dosyaOku('../gizli.txt'); } catch { engellendi = true; }
t('güvenlik: çalışma alanı dışına (../) erişim engellenir', engellendi);

const g = PC.gorevEkle('Yarın 14:00 Ollama testi', 'kritik', 'Yarın 14:00');
t('gorevEkle: kritik görev eklenir', g.oncelik === 'kritik' && PC.gorevListele().some(x => x.id === g.id));
const tamam = PC.gorevGuncelle('Ollama testi', true);
t('gorevGuncelle: başlık aramasıyla tamamlanır', !!tamam && tamam.tamam === true);

t('uygulamaCoz: VS Code ve YouTube tanınır', PC.uygulamaCoz('vs code aç')?.id === 'vscode' && PC.uygulamaCoz('youtube aç')?.id === 'youtube');

t('demoNiyet: sistem, görev, not, dosya, uygulama niyetleri ayrışır',
  M.demoNiyet('Jarvis, sistem durumu nedir?') === 'sistem' &&
  M.demoNiyet('Görev ekle: Saat 18:00 spor') === 'gorev' &&
  M.demoNiyet('Not al: Sunucu portu 8787') === 'not' &&
  M.demoNiyet('deneme.txt dosyası oluştur içine selam yaz') === 'dosya' &&
  M.demoNiyet('VS Code aç') === 'uygulama',
);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${ok} bilgisayar kontrol testi geçti${fail ? `, ${fail} BAŞARISIZ` : ''}.`);
process.exit(fail ? 1 : 0);
