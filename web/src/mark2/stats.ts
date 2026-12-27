// Mark 2'nin istemci göstergeleri: hepsi bu cihazdan gerçek ölçüm. Tarayıcı bir değeri vermiyorsa null
// döner ve gösterge "yok" der (tahmin yok).
import { useEffect, useState } from 'react';
import { headers } from '../lib/api';

export interface TabletTelemetry {
  cihaz: string;
  android: string;
  cpuYuzde: number;
  cekirdek: number;
  ramKullanilanGb: number;
  ramToplamGb: number;
  ramYuzde: number;
  diskKullanilanGb: number | null;
  diskToplamGb: number | null;
  diskYuzde: number | null;
  pilYuzde: number | null;
  sarjOluyor: boolean;
  sicaklikC: number | null;
}

export interface ClientStats {
  fps: number | null;
  /** JS yığını (MB) — yalnızca Chromium */
  heapMb: number | null;
  heapLimitMb: number | null;
  /** 0..1 */
  battery: number | null;
  charging: boolean | null;
  /** Mbps (Network Information API; Safari'de yok) */
  downlink: number | null;
  rtt: number | null;
  netType: string | null;
  /** Bu sekme kaç sn'dir açık */
  uptime: number;
  screen: string;
  /** Android APK köprüsünden gelen gerçek tablet donanım verisi (CPU/RAM/Pil/Sıcaklık) */
  tablet: TabletTelemetry | null;
}

type Batt = { level: number; charging: boolean; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };
type Conn = { downlink?: number; rtt?: number; effectiveType?: string; addEventListener?(t: string, f: () => void): void };

function readTabletTelemetry(): TabletTelemetry | null {
  try {
    const raw = (window as any).JarvisAndroid?.cihazTelemetriAl?.();
    if (!raw || typeof raw !== 'string') return null;
    const j = JSON.parse(raw);
    if (typeof j?.ramToplamGb !== 'number' || j.ramToplamGb <= 0) return null;
    return {
      cihaz: String(j.cihaz || 'Android Tablet'),
      android: String(j.android || 'Android'),
      cpuYuzde: Math.max(0, Math.min(100, Number(j.cpuYuzde) || 0)),
      cekirdek: Math.max(1, Number(j.cekirdek) || navigator.hardwareConcurrency || 8),
      ramKullanilanGb: Number(j.ramKullanilanGb) || 0,
      ramToplamGb: Number(j.ramToplamGb) || 0,
      ramYuzde: Math.max(0, Math.min(100, Number(j.ramYuzde) || 0)),
      diskKullanilanGb: typeof j.diskKullanilanGb === 'number' ? j.diskKullanilanGb : null,
      diskToplamGb: typeof j.diskToplamGb === 'number' ? j.diskToplamGb : null,
      diskYuzde: typeof j.diskYuzde === 'number' ? j.diskYuzde : null,
      pilYuzde: typeof j.pilYuzde === 'number' ? j.pilYuzde : null,
      sarjOluyor: Boolean(j.sarjOluyor),
      sicaklikC: typeof j.sicaklikC === 'number' ? j.sicaklikC : null,
    };
  } catch {
    return null;
  }
}

let lastPushAt = 0;
function pushTabletTelemetry(t: TabletTelemetry | null) {
  if (!t) return;
  const now = Date.now();
  if (now - lastPushAt < 8_000) return;
  lastPushAt = now;
  fetch('/api/pc/cihaz-telemetri', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers() },
    body: JSON.stringify(t),
  }).catch(() => {});
}

const t0 = performance.now();

export function useClientStats(): ClientStats {
  const [s, setS] = useState<ClientStats>(() => {
    const tablet = readTabletTelemetry();
    pushTabletTelemetry(tablet);
    return {
      fps: null, heapMb: null, heapLimitMb: null, battery: null, charging: null, downlink: null, rtt: null, netType: null, uptime: 0,
      screen: `${screen.width}×${screen.height}`,
      tablet,
    };
  });

  useEffect(() => {
    let frames = 0;
    let raf = 0;
    const tick = () => { frames++; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    let last = performance.now();
    let batt: Batt | null = null;
    let ticks = 0;
    const nav = navigator as Navigator & { getBattery?: () => Promise<Batt>; connection?: Conn };

    const sample = () => {
      ticks++;
      const now = performance.now();
      const fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
      const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      const c = nav.connection;
      const tablet = ticks % 2 === 1 ? readTabletTelemetry() : undefined;
      if (tablet) pushTabletTelemetry(tablet);
      setS(p => ({
        ...p,
        fps: document.visibilityState === 'visible' ? fps : p.fps,
        heapMb: mem ? Math.round(mem.usedJSHeapSize / 1048576) : null,
        heapLimitMb: mem ? Math.round(mem.jsHeapSizeLimit / 1048576) : null,
        battery: batt ? batt.level : (tablet?.pilYuzde != null ? tablet.pilYuzde / 100 : p.battery),
        charging: batt ? batt.charging : (tablet ? tablet.sarjOluyor : p.charging),
        downlink: c?.downlink ?? null,
        rtt: c?.rtt ?? null,
        netType: c?.effectiveType ?? null,
        uptime: Math.round((now - t0) / 1000),
        screen: `${screen.width}×${screen.height}`,
        tablet: tablet !== undefined ? tablet : p.tablet,
      }));
    };
    nav.getBattery?.().then(b => { batt = b; sample(); }).catch(() => {});
    const id = setInterval(sample, 1000);
    return () => { cancelAnimationFrame(raf); clearInterval(id); };
  }, []);
  return s;
}

/** Her saniye yenilenen saat */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const uptimeLabel = (s: number) => (s < 3600 ? `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}` : `${Math.floor(s / 3600)} sa ${pad2(Math.floor((s % 3600) / 60))} dk`);
