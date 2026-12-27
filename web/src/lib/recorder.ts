// Mikrofon kaydı (MediaRecorder) → sunucuda RouteLLM ile yazıya çevrilir. iPhone'da Web Speech API güvenilir
// olmadığı için asıl yol bu; Web Speech yalnızca yedek. Konuşma bitince (sessizlik) kendiliğinden durur.

export interface Recording { stop(): void }

export function recorderSupported() {
  return typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/** Tarayıcının kaydedebildiği ilk biçim: Chrome/Android webm, iPhone mp4. */
function pickMime(): string | undefined {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return undefined;
}

export async function startRecording(h: {
  /** Konuşma algılandıysa kayıt; hiç konuşulmadıysa null (boşuna istek gönderilmez).
   *  erkenGecerli: son onSessizlik kaydından sonra yeni konuşma olmadı (o kaydın yazısı kullanılabilir). */
  onStop(blob: Blob | null, bilgi?: { erkenGecerli: boolean }): void;
  /** Konuşma erkenMs kadar susunca o ana kadarki kayıt (her sessizlikte bir kez). Yazıya çevirmeyi tam sessizlik
   *  süresini beklemeden başlatmak için: kayıt sürer, konuşma devam ederse yenisi gelir. */
  onSessizlik?(blob: Blob): void;
  /** onSessizlik için bekleme (varsayılan 500 ms) */
  erkenMs?: number;
  onLevel?(level: number): void;
  /** Konuşma başladıktan sonra bu kadar sessizlikte dur (varsayılan 1400 ms) */
  silenceMs?: number;
  /** Hiç konuşma yoksa bu sürede vazgeç (varsayılan 6000 ms) */
  noSpeechMs?: number;
  /** En uzun kayıt (varsayılan 15000 ms) */
  maxMs?: number;
  /** Açık bir mikrofon akışı (alkış dinleyicisininki): yeniden izin/başlatma gecikmesi olmaz, kapatılmaz */
  stream?: MediaStream;
  /** Kullanıcı dokunuşuyla açılmış ses bağlamı. Dokunuşsuz (alkışla) başlayan kayıtta yeni bağlam askıda kalır ve
   *  seviye ölçülemez; verilmezse yenisi açılır. Verilen bağlam kapatılmaz. */
  ctx?: AudioContext;
}): Promise<Recording> {
  const silenceMs = h.silenceMs ?? 1200, noSpeechMs = h.noSpeechMs ?? 6500, maxMs = h.maxMs ?? 18000;
  const ownStream = !h.stream;
  const androidUyg = typeof (window as unknown as { JarvisAndroid?: unknown }).JarvisAndroid !== 'undefined';
  const stream = h.stream ?? (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !androidUyg, noiseSuppression: true, autoGainControl: true } }));
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };

  // Sessizlik algılama: konuşma başladıktan sonra 1,2 sn sessizlikte dur; 6,5 sn hiç konuşma yoksa vazgeç; en fazla 18 sn.
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = h.ctx ?? new AC();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  const source = ctx.createMediaStreamSource(stream);
  source.connect(analyser);
  // Bağlam askıdaysa seviye hep sıfır görünür: o durumda konuşma "duyulmuş" sayılır, kayıt süre sonunda gönderilir.
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  let blind = ctx.state !== 'running';
  const buf = new Uint8Array(analyser.fftSize);
  const t0 = performance.now();
  let heard = false;
  let maxRms = 0;
  let manualStop = false;
  let lastVoice = t0;
  let raf = 0;
  let stopped = false;
  let erkenSes = -1; // son erken kaydın alındığı konuşma anı (lastVoice); -1: yok
  const erkenMs = h.erkenMs ?? 550;

  const finish = (elle = false) => {
    if (stopped) return;
    stopped = true;
    if (elle) manualStop = true;
    cancelAnimationFrame(raf);
    if (rec.state !== 'inactive') {
      try { rec.stop(); } catch { /* yok say */ }
    } else {
      source.disconnect();
      if (ownStream) stream.getTracks().forEach(t => t.stop());
      if (!h.ctx) ctx.close().catch(() => {});
      (window as unknown as { JarvisAndroid?: { sesMedyaModu?: () => void } }).JarvisAndroid?.sesMedyaModu?.();
      h.onStop(null, { erkenGecerli: false });
    }
  };
  rec.onerror = () => finish(false);
  rec.onstop = () => {
    source.disconnect();
    if (ownStream) stream.getTracks().forEach(t => t.stop());
    if (!h.ctx) ctx.close().catch(() => {});
    (window as unknown as { JarvisAndroid?: { sesMedyaModu?: () => void } }).JarvisAndroid?.sesMedyaModu?.();
    const gecerli = (heard || manualStop || maxRms > 0.004) && chunks.length > 0;
    h.onStop(gecerli ? new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }) : null, { erkenGecerli: erkenSes === lastVoice });
  };

  const tick = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / buf.length);
    if (rms > maxRms) maxRms = rms;
    h.onLevel?.(Math.min(1, rms * 6));
    const now = performance.now();
    if (blind && ctx.state === 'running') { blind = false; heard = now - t0 > 900; lastVoice = now; }
    // Samsung tablet gibi uzak mikrofonlarda gürültü azaltma açıkken normal konuşma 0.006-0.011 RMS olabilir
    if (rms > 0.006 || blind) { heard = true; lastVoice = blind ? t0 : now; }
    // Parçalar 250 ms'de bir gelir: 550 ms sessizlikte konuşmanın sonu kayıttadır
    if (h.onSessizlik && heard && !blind && erkenSes !== lastVoice && now - lastVoice > erkenMs && chunks.length) {
      erkenSes = lastVoice;
      try { h.onSessizlik(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' })); } catch { /* yok say */ }
    }
    if ((heard && !blind && now - lastVoice > silenceMs) || (!heard && now - t0 > noSpeechMs) || now - t0 > (blind ? noSpeechMs : maxMs)) return finish(false);
    raf = requestAnimationFrame(tick);
  };
  rec.start(250);
  raf = requestAnimationFrame(tick);
  return { stop: () => finish(true) };
}
