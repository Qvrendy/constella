// 渲染层：只认 canvas 2d context，不碰 DOM 事件，方便单独调。

import { CANVAS } from './design.js';
import { makeRng, seedOf } from './core.js';
import { rgba } from './color.js';

const MARGIN = 92;
const FRAME = 56;
const SERIF = '"Georgia", "Songti SC", "Noto Serif SC", "STSong", serif';
const MONO = '"SF Mono", ui-monospace, "Cascadia Code", Consolas, "Noto Sans Mono", monospace';

function setSpacing(ctx, value) {
  // letterSpacing 是较新的属性，不支持时静默跳过
  try {
    ctx.letterSpacing = value;
  } catch {
    /* ignore */
  }
}

/** 星云只沿四周分布：中间留给星座，不然会被自己的光晕糊掉。 */
function nebulaBlobs(design) {
  const rng = makeRng(seedOf(design.name, 'nebula'));
  const start = rng.float(0, Math.PI * 2);
  return design.palette.nebulae.map((color, i) => {
    const a = start + i * 2.15 + rng.float(-0.4, 0.4);
    const dist = rng.float(0.52, 0.78) * CANVAS.w;
    return {
      color,
      x: CANVAS.w / 2 + Math.cos(a) * dist,
      y: CANVAS.h / 2 + Math.sin(a) * dist * 1.15,
      r: rng.float(0.32, 0.52) * CANVAS.w,
      a: rng.float(0.09, 0.16),
    };
  });
}

let grainCache = null;

/** 颗粒噪点：让渐变不出现"塑料带"，也顺手盖住 8 位色的色阶。 */
function grainPattern(ctx, design, level = 0.05) {
  if (!grainCache) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    const rng = makeRng(seedOf(design.name, 'grain'));
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (rng.next() - 0.5) * 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grainCache = { canvas: c, level };
  }
  return ctx.createPattern(grainCache.canvas, 'repeat');
}

/** 底层：天空、星云、尘埃、连线、边框、文字。画一次就够，不需要每帧重画。 */
export function drawBackground(ctx, design) {
  const p = design.palette;
  const { w, h } = CANVAS;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, rgba(p.bgDeep));
  sky.addColorStop(0.55, rgba(p.bg));
  sky.addColorStop(1, rgba(p.bgDeep));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 银河带：沿星座方向压扁的一层柔光，星点因此像"浮在光里"而不是撒在黑底上
  const bandColor = p.nebulae[1];
  ctx.save();
  ctx.translate(w / 2, h * 0.44);
  ctx.rotate(design.angle);
  ctx.scale(1, 0.3);
  const galaxy = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.56);
  galaxy.addColorStop(0, rgba(bandColor, 0.17));
  galaxy.addColorStop(0.45, rgba(bandColor, 0.07));
  galaxy.addColorStop(1, rgba(bandColor, 0));
  ctx.fillStyle = galaxy;
  ctx.fillRect(-w, -w, w * 2, w * 2);
  ctx.restore();

  for (const blob of nebulaBlobs(design)) {
    const g = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
    g.addColorStop(0, rgba(blob.color, blob.a));
    g.addColorStop(0.45, rgba(blob.color, blob.a * 0.3));
    g.addColorStop(1, rgba(blob.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // 尘埃星：永远静止，负责质感
  ctx.save();
  for (const s of design.stars.dust) {
    ctx.fillStyle = rgba(p.dust, s.a * 0.6);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawEdges(ctx, design);

  // 底部的暗色渐隐，保证文字压得住
  const scrim = ctx.createLinearGradient(0, h * 0.62, 0, h);
  scrim.addColorStop(0, rgba(p.bgDeep, 0));
  scrim.addColorStop(1, rgba(p.bgDeep, 0.82));
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, w, h);

  const vig = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.18, w / 2, h * 0.5, h * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  drawGrain(ctx, design);
  drawChrome(ctx, design);
}

function drawGrain(ctx, design) {
  const pattern = grainPattern(ctx, design);
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = 0.032;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
  ctx.restore();
}

function drawEdges(ctx, design) {
  const p = design.palette;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = rgba(p.glow, 0.45);
  ctx.shadowBlur = 5;
  for (const e of design.edges) {
    const a = design.stars.main[e.a];
    const b = design.stars.main[e.b];
    ctx.strokeStyle = rgba(p.line, e.alpha * 0.5);
    ctx.lineWidth = e.w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function mainStar(ctx, design, s, t) {
  const p = design.palette;
  const tw = 0.7 + 0.3 * Math.sin(t * s.speed + s.phase);
  const r = s.r * (0.94 + 0.06 * Math.sin(t * s.speed * 1.7 + s.phase));
  const glowR = r * (6.5 + 2.5 * tw);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, glowR);
  g.addColorStop(0, rgba(p.main, 0.9 * tw));
  g.addColorStop(0.18, rgba(p.glow, 0.42 * tw));
  g.addColorStop(0.5, rgba(p.glow, 0.12 * tw));
  g.addColorStop(1, rgba(p.glow, 0));
  ctx.fillStyle = g;
  ctx.fillRect(s.x - glowR, s.y - glowR, glowR * 2, glowR * 2);

  if (s.flare) {
    ctx.strokeStyle = rgba(p.main, 0.3 * tw);
    ctx.lineWidth = 0.7;
    const len = r * 11;
    ctx.beginPath();
    ctx.moveTo(s.x - len, s.y);
    ctx.lineTo(s.x + len, s.y);
    ctx.moveTo(s.x, s.y - len * 0.7);
    ctx.lineTo(s.x, s.y + len * 0.7);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = rgba(p.main, s.a * tw);
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
}

function midStar(ctx, design, s, t) {
  const p = design.palette;
  const tw = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
  ctx.fillStyle = rgba(p.mid, s.a * tw * 0.9);
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.r * (0.9 + 0.1 * tw), 0, Math.PI * 2);
  ctx.fill();
}

/** 会呼吸的部分。t 是秒。 */
export function drawStars(ctx, design, t = 0) {
  for (const s of design.stars.mid) midStar(ctx, design, s, t);
  for (const s of design.stars.main) mainStar(ctx, design, s, t);
}

function fitFont(ctx, text, maxWidth, startSize, weight, family) {
  let size = startSize;
  for (let i = 0; i < 40; i += 1) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth || size <= 26) break;
    size *= 0.94;
  }
  return size;
}

/** 边框、题注、坐标。这些让画面从"一坨星星"变成"一张海报"。 */
function drawChrome(ctx, design) {
  const p = design.palette;
  const { w, h } = CANVAS;

  ctx.strokeStyle = rgba(p.ink, 0.13);
  ctx.lineWidth = 1;
  ctx.strokeRect(FRAME, FRAME, w - FRAME * 2, h - FRAME * 2);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = rgba(p.inkDim, 0.85);
  ctx.font = `500 17px ${MONO}`;
  setSpacing(ctx, '0.34em');
  ctx.textAlign = 'left';
  ctx.fillText('C O N S T E L L A', MARGIN, MARGIN + 30);

  ctx.textAlign = 'right';
  ctx.fillText(`SEED ${design.hashHex}`, w - MARGIN, MARGIN + 30);
  setSpacing(ctx, '0em');

  // 名字
  const name = design.name;
  const maxW = w - MARGIN * 2;
  const size = fitFont(ctx, name, maxW, 116, 400, SERIF);
  setSpacing(ctx, '0.02em');
  ctx.fillStyle = rgba(p.ink, 0.97);
  ctx.textAlign = 'left';
  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillText(name, MARGIN, 1408);
  setSpacing(ctx, '0em');

  ctx.fillStyle = rgba(p.inkDim, 0.9);
  ctx.font = `400 21px ${MONO}`;
  setSpacing(ctx, '0.12em');
  ctx.fillText(
    `${design.meta.chars} CHAR${design.meta.chars > 1 ? 'S' : ''}  ·  ONE NAME, ONE SKY`,
    MARGIN,
    1448,
  );

  ctx.strokeStyle = rgba(p.ink, 0.14);
  ctx.beginPath();
  ctx.moveTo(MARGIN, 1478);
  ctx.lineTo(w - MARGIN, 1478);
  ctx.stroke();

  ctx.fillStyle = rgba(p.accent, 0.8);
  ctx.font = `400 18px ${MONO}`;
  ctx.fillText(`R.A. ${design.coords.ra}`, MARGIN, 1512);
  ctx.textAlign = 'right';
  ctx.fillStyle = rgba(p.inkDim, 0.75);
  ctx.fillText(`DEC ${design.coords.dec}`, w - MARGIN, 1512);
  setSpacing(ctx, '0em');
}

/** 一次性画完（静态底 + 当前时刻的星）。导出 PNG 用这个。 */
export function drawPoster(ctx, design, t = 0) {
  drawBackground(ctx, design);
  drawStars(ctx, design, t);
}
