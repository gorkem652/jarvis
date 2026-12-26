// Hermes İzole Kod Çalıştırma Kum Havuzu (JavaScript & Python)
// - JavaScript: node:vm izole bağlamında (fs/process/require/fetch yok, 4 sn zaman aşımı)
// - Python: python3 -I (izole mod), boş ortam değişkenleri, geçici çalışma dizini, tehlikeli modül filtresi, 5 sn sınır
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

export type SandboxDil = 'js' | 'python';

export interface SandboxSonuc {
  ok: boolean;
  dil: SandboxDil;
  cikti: string;
  hata?: string;
  sureMs: number;
}

const MAX_CIKTI = 16_000;
const YASAKLI_PY = /\b(subprocess|socket|urllib|requests|httpx|aiohttp|http\.client|ftplib|smtplib|ctypes|cffi|pty|fcntl|signal|multiprocessing|shutil|pathlib|importlib|__import__|execfile|compile|open\s*\(\s*['"]\/(?:etc|proc|opt|home|root|var))/i;
const YASAKLI_OS_PY = /\bos\s*\.\s*(system|popen|exec\w*|spawn\w*|remove|unlink|rmdir|chmod|chown|environ|getenv|listdir|walk|fork|kill)/i;

function kirp(s: string): string {
  return s.length > MAX_CIKTI ? s.slice(0, MAX_CIKTI) + '\n… [çıktı kırpıldı]' : s;
}

export function jsKumHavuzu(kod: string): SandboxSonuc {
  const t0 = Date.now();
  const satirlar: string[] = [];
  const log = (...args: unknown[]) => {
    satirlar.push(
      args
        .map(a => {
          if (typeof a === 'string') return a;
          try {
            return JSON.stringify(a);
          } catch {
            return String(a);
          }
        })
        .join(' '),
    );
  };
  const baglam = vm.createContext({
    console: { log, warn: log, error: log, info: log },
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
  });
  try {
    const script = new vm.Script(`"use strict";\n${kod}`, { filename: 'hermes-sandbox.js' });
    const sonuc = script.runInContext(baglam, { timeout: 4000 });
    if (sonuc !== undefined) {
      satirlar.push(typeof sonuc === 'string' ? sonuc : JSON.stringify(sonuc, null, 2));
    }
    return {
      ok: true,
      dil: 'js',
      cikti: kirp(satirlar.join('\n').trim() || '(çıktı yok)'),
      sureMs: Date.now() - t0,
    };
  } catch (e: any) {
    return {
      ok: false,
      dil: 'js',
      cikti: kirp(satirlar.join('\n').trim()),
      hata: String(e?.message || e).slice(0, 400),
      sureMs: Date.now() - t0,
    };
  }
}

export async function pythonKumHavuzu(kod: string): Promise<SandboxSonuc> {
  const t0 = Date.now();
  if (YASAKLI_PY.test(kod) || YASAKLI_OS_PY.test(kod)) {
    return {
      ok: false,
      dil: 'python',
      cikti: '',
      hata: 'Güvenlik politikası: sistem komutları, ağ erişimi ve hassas dosya okumaları kum havuzunda engellidir.',
      sureMs: Date.now() - t0,
    };
  }
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-sbx-'));
  const dosya = path.join(gecici, 'main.py');
  fs.writeFileSync(dosya, kod, 'utf8');

  return new Promise<SandboxSonuc>(resolve => {
    let stdout = '';
    let stderr = '';
    let bitti = false;
    const temizle = () => {
      try { fs.rmSync(gecici, { recursive: true, force: true }); } catch { /* */ }
    };
    const bitir = (s: SandboxSonuc) => {
      if (bitti) return;
      bitti = true;
      temizle();
      resolve(s);
    };

    const p = spawn('python3', ['-I', '-B', dosya], {
      cwd: gecici,
      env: { PYTHONIOENCODING: 'utf-8' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => {
      try { p.kill('SIGKILL'); } catch { /* */ }
      bitir({
        ok: false,
        dil: 'python',
        cikti: kirp(stdout.trim()),
        hata: 'Zaman aşımı (5 sn sınırı aşıldı).',
        sureMs: Date.now() - t0,
      });
    }, 5000);

    p.stdout.on('data', d => {
      if (stdout.length < MAX_CIKTI + 1000) stdout += String(d);
    });
    p.stderr.on('data', d => {
      if (stderr.length < 4000) stderr += String(d);
    });
    p.on('error', (err: any) => {
      clearTimeout(timer);
      const eksik = err?.code === 'ENOENT';
      bitir({
        ok: false,
        dil: 'python',
        cikti: '',
        hata: eksik
          ? 'Bu bulut ortamında Python3 kurulu değil; JavaScript (JS) kum havuzunu kullanabilirsiniz.'
          : String(err?.message || err),
        sureMs: Date.now() - t0,
      });
    });
    p.on('close', code => {
      clearTimeout(timer);
      bitir({
        ok: code === 0,
        dil: 'python',
        cikti: kirp(stdout.trim() || (code === 0 ? '(çıktı yok)' : '')),
        hata: code === 0 ? undefined : (stderr.trim().slice(0, 500) || `Çıkış kodu: ${code}`),
        sureMs: Date.now() - t0,
      });
    });
  });
}

export async function kumHavuzuCalistir(dil: SandboxDil, kod: string): Promise<SandboxSonuc> {
  const temiz = String(kod || '').trim();
  if (!temiz) return { ok: false, dil, cikti: '', hata: 'Çalıştırılacak kod boş.', sureMs: 0 };
  if (temiz.length > 20_000) return { ok: false, dil, cikti: '', hata: 'Kod en fazla 20.000 karakter olabilir.', sureMs: 0 };
  if (dil === 'python') return pythonKumHavuzu(temiz);
  return jsKumHavuzu(temiz);
}
