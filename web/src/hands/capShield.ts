// 🛡️ Kaptan Amerika %100 Opak Fırçalanmış Metalik Vibranyum Kalkanı (saydam değil — gerçek metal dokusu)
// Referans tasarım: dıştan içe koyu metalik kırmızı · fırçalanmış gümüş · koyu metalik kırmızı · metalik kobalt mavi +
// 10 fasetli 3B kabartma gümüş yıldız, eşmerkezli tornalanmış fırça izleri, konik anizotropik metal parlaması ve kubbe yansıması.

const TAU = Math.PI * 2;

function drawConicRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOut: number,
  rIn: number,
  stops: [number, string][],
  angle = -Math.PI * 0.62,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rOut, 0, TAU);
  if (rIn > 0) ctx.arc(cx, cy, rIn, 0, TAU, true);
  ctx.closePath();

  const cg = ctx.createConicGradient(angle, cx, cy);
  for (const [p, col] of stops) cg.addColorStop(p, col);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.restore();
}

/** 512×512 yüksek çözünürlüklü, %100 opak, fırçalanmış metalik Kaptan Amerika kalkanı dokusu (bir kez üretilir) */
export function buildCapShieldSprite(size = 512): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.46; // dış kenar gölgesi için hafif pay

  // 1) Kalkanın arkasındaki yumuşak 3B derinlik gölgesi (arka plandan netçe koparır)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = size * 0.045;
  ctx.shadowOffsetY = size * 0.012;
  ctx.fillStyle = '#240204';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Tüm kalkan yüzeyini daireye kırp
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.clip();

  // 2) Anizotropik fırçalanmış metalik halkalar (konik ışık bantlarıyla gerçek tornalanmış metal hissi)
  const redStops: [number, string][] = [
    [0.00, '#5a0206'],
    [0.09, '#a9080f'],
    [0.18, '#ef1b24'],
    [0.23, '#ff6a70'],
    [0.27, '#c20a11'],
    [0.37, '#4a0205'],
    [0.49, '#88050b'],
    [0.60, '#530206'],
    [0.70, '#c60b12'],
    [0.75, '#f2262e'],
    [0.82, '#8b050b'],
    [0.92, '#3d0104'],
    [1.00, '#5a0206'],
  ];

  const silverStops: [number, string][] = [
    [0.00, '#585e67'],
    [0.10, '#a4acb6'],
    [0.19, '#e7edf3'],
    [0.23, '#ffffff'],
    [0.28, '#b4bcc6'],
    [0.38, '#535962'],
    [0.49, '#8d959f'],
    [0.60, '#5b616b'],
    [0.71, '#cfd6df'],
    [0.75, '#f6f9fc'],
    [0.83, '#8f97a2'],
    [0.92, '#494f58'],
    [1.00, '#585e67'],
  ];

  const blueStops: [number, string][] = [
    [0.00, '#041238'],
    [0.10, '#0a338c'],
    [0.19, '#1b60d4'],
    [0.23, '#4e96ff'],
    [0.28, '#0c3da3'],
    [0.40, '#04143f'],
    [0.54, '#082c7d'],
    [0.68, '#1755c2'],
    [0.75, '#3b82f2'],
    [0.84, '#082a75'],
    [0.94, '#030f30'],
    [1.00, '#041238'],
  ];

  const r1 = R * 0.785;
  const r2 = R * 0.585;
  const r3 = R * 0.395;

  drawConicRing(ctx, cx, cy, R, r1, redStops);
  drawConicRing(ctx, cx, cy, r1, r2, silverStops);
  drawConicRing(ctx, cx, cy, r2, r3, redStops);
  drawConicRing(ctx, cx, cy, r3, 0, blueStops);

  // 3) İnce tornalanmış eşmerkezli fırça çizgileri (metal mikro dokusu)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.lineWidth = Math.max(0.7, size / 520);
  for (let i = 0; i < 165; i++) {
    const rr = (0.04 + rand() * 0.95) * R;
    const bright = rand() > 0.45;
    ctx.strokeStyle = bright
      ? `rgba(255,255,255,${(0.025 + rand() * 0.055).toFixed(3)})`
      : `rgba(0,0,0,${(0.035 + rand() * 0.065).toFixed(3)})`;
    const a0 = rand() * TAU;
    const span = 0.7 + rand() * 3.8;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, a0, a0 + span);
    ctx.stroke();
  }

  // 4) Halkalar arası işlenmiş metalik oluklar (derin koyu kanal + ince parlak pah)
  for (const rg of [r1, r2, r3]) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.lineWidth = size * 0.0055;
    ctx.beginPath();
    ctx.arc(cx, cy, rg, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = size * 0.0022;
    ctx.beginPath();
    ctx.arc(cx, cy, rg + size * 0.0032, 0, TAU);
    ctx.stroke();
  }

  // 5) 3B kubbe eğriliği gölgelemesi (dış kenarlara doğru kavisli koyulaşma + üstte parlak kubbe yansıması)
  const domeShade = ctx.createRadialGradient(cx - R * 0.12, cy - R * 0.24, R * 0.05, cx, cy, R);
  domeShade.addColorStop(0.00, 'rgba(255, 255, 255, 0.14)');
  domeShade.addColorStop(0.45, 'rgba(255, 255, 255, 0.02)');
  domeShade.addColorStop(0.76, 'rgba(0, 0, 0, 0.12)');
  domeShade.addColorStop(0.94, 'rgba(0, 0, 0, 0.40)');
  domeShade.addColorStop(1.00, 'rgba(0, 0, 0, 0.68)');
  ctx.fillStyle = domeShade;
  ctx.fillRect(0, 0, size, size);

  // Üst lambadan gelen yumuşak kavisli metalik parlama (referans fotoğraftaki üst parlaklık)
  const topSpec = ctx.createRadialGradient(cx + R * 0.04, cy - R * 0.66, R * 0.02, cx + R * 0.04, cy - R * 0.56, R * 0.42);
  topSpec.addColorStop(0.0, 'rgba(255, 248, 236, 0.62)');
  topSpec.addColorStop(0.32, 'rgba(255, 242, 224, 0.22)');
  topSpec.addColorStop(1.0, 'rgba(255, 240, 220, 0)');
  ctx.fillStyle = topSpec;
  ctx.fillRect(0, 0, size, size);

  // 6) Merkezdeki 5 köşeli 3B kabartma (10 fasetli) fırçalanmış gümüş yıldız
  const starOut = r3 * 0.945;
  const starIn = starOut * 0.382;
  const outerPts: [number, number][] = [];
  const innerPts: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const aOut = -Math.PI / 2 + (i * TAU) / 5;
    const aIn = aOut + TAU / 10;
    outerPts.push([cx + Math.cos(aOut) * starOut, cy + Math.sin(aOut) * starOut]);
    innerPts.push([cx + Math.cos(aIn) * starIn, cy + Math.sin(aIn) * starIn]);
  }

  // Yıldızın mavi zemin üzerindeki kabartma gölgesi
  ctx.save();
  ctx.shadowColor = 'rgba(0, 6, 24, 0.78)';
  ctx.shadowBlur = size * 0.018;
  ctx.shadowOffsetY = size * 0.006;
  ctx.fillStyle = '#8b949e';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    if (i === 0) ctx.moveTo(outerPts[i][0], outerPts[i][1]);
    else ctx.lineTo(outerPts[i][0], outerPts[i][1]);
    ctx.lineTo(innerPts[i][0], innerPts[i][1]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Her bir yıldız kolu için iki eğimli metalik faset (aydınlık sol yüz + gölgeli sağ yüz)
  const lightDirX = -0.35;
  const lightDirY = -0.94;
  for (let i = 0; i < 5; i++) {
    const tip = outerPts[i];
    const prevIn = innerPts[(i + 4) % 5];
    const nextIn = innerPts[i];

    // Sol/aydınlık faset: merkez → uç → önceki iç köşe
    const nx1 = (prevIn[0] + tip[0]) * 0.5 - cx;
    const ny1 = (prevIn[1] + tip[1]) * 0.5 - cy;
    const len1 = Math.hypot(nx1, ny1) || 1;
    const dot1 = (nx1 / len1) * lightDirX + (ny1 / len1) * lightDirY;
    const lum1 = Math.round(182 + dot1 * 56);

    const g1 = ctx.createLinearGradient(cx, cy, tip[0], tip[1]);
    g1.addColorStop(0, `rgb(${Math.min(255, lum1 + 32)},${Math.min(255, lum1 + 36)},${Math.min(255, lum1 + 42)})`);
    g1.addColorStop(1, `rgb(${Math.max(105, lum1 - 16)},${Math.max(112, lum1 - 12)},${Math.max(122, lum1 - 4)})`);
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tip[0], tip[1]);
    ctx.lineTo(prevIn[0], prevIn[1]);
    ctx.closePath();
    ctx.fill();

    // Sağ/gölgeli faset: merkez → uç → sonraki iç köşe
    const nx2 = (nextIn[0] + tip[0]) * 0.5 - cx;
    const ny2 = (nextIn[1] + tip[1]) * 0.5 - cy;
    const len2 = Math.hypot(nx2, ny2) || 1;
    const dot2 = (nx2 / len2) * lightDirX + (ny2 / len2) * lightDirY;
    const lum2 = Math.round(128 + dot2 * 44);

    const g2 = ctx.createLinearGradient(cx, cy, tip[0], tip[1]);
    g2.addColorStop(0, `rgb(${Math.min(235, lum2 + 28)},${Math.min(240, lum2 + 32)},${Math.min(248, lum2 + 38)})`);
    g2.addColorStop(1, `rgb(${Math.max(66, lum2 - 22)},${Math.max(72, lum2 - 18)},${Math.max(82, lum2 - 12)})`);
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tip[0], tip[1]);
    ctx.lineTo(nextIn[0], nextIn[1]);
    ctx.closePath();
    ctx.fill();
  }

  // Yıldızın keskin dış metalik kenar çizgisi + sırt vurgusu
  ctx.strokeStyle = 'rgba(245, 250, 255, 0.55)';
  ctx.lineWidth = size * 0.0024;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    if (i === 0) ctx.moveTo(outerPts[i][0], outerPts[i][1]);
    else ctx.lineTo(outerPts[i][0], outerPts[i][1]);
    ctx.lineTo(innerPts[i][0], innerPts[i][1]);
  }
  ctx.closePath();
  ctx.stroke();

  // Dış metalik pah kenarı
  ctx.strokeStyle = 'rgba(255, 215, 215, 0.28)';
  ctx.lineWidth = size * 0.004;
  ctx.beginPath();
  ctx.arc(cx, cy, R - size * 0.002, 0, TAU);
  ctx.stroke();

  ctx.restore();
  return cv;
}

/** Kalkanı sahneye %100 OPAK (source-over, sıfır saydamlık) + el hareketine duyarlı canlı metalik yansımayla çizer */
export function drawCapShield(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  roll: number,
  k: number,
  now: number,
  sprite: HTMLCanvasElement,
) {
  if (k <= 0.01) return;
  // Hızlı, tok metalik açılış ölçeği (saydamlaşmak yerine ölçekle açılır/kapanır!)
  const t = Math.min(1, Math.max(0, k));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const spring = t >= 1 ? 1 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  const scale = Math.max(0.05, spring);
  const drawR = r * scale;
  const drawSize = drawR / 0.46;

  g.save();
  g.globalCompositeOperation = 'source-over';
  // Saydam olmasın: tam opak metal (yalnızca kapanmanın son %12'sinde temiz kesim)
  g.globalAlpha = t < 0.12 ? t / 0.12 : 1;
  g.translate(x, y);
  g.rotate(roll * 0.35);

  // 1) Ana %100 opak fırçalanmış metalik kalkan
  g.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);

  // 2) El eğimine ve zamana tepki veren canlı metalik parıltı yansıması (kalkan dairesine kırpılı)
  g.beginPath();
  g.arc(0, 0, drawR, 0, TAU);
  g.clip();
  const sweepAng = -0.55 + roll * 0.75 + Math.sin(now * 0.0016) * 0.14;
  g.rotate(sweepAng);
  const sheen = g.createLinearGradient(-drawR, -drawR * 0.35, drawR, drawR * 0.35);
  sheen.addColorStop(0.00, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.38, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.49, 'rgba(255,252,245,0.22)');
  sheen.addColorStop(0.54, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1.00, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(-drawR, -drawR, drawR * 2, drawR * 2);

  g.restore();
}
