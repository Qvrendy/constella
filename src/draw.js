// 渲染层：只认 canvas 2d context，不碰 DOM 事件，方便单独调。

import { ASPECTS } from './layout.js';
import { makeRng, seedOf } from './core.js';
import { rgba } from './color.js';
import { grainPattern } from './grain.js';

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

/** 进入设计坐标系（1200×1600）。星点、连线、标签都在这里面画。 */
function enterDesign(ctx, L) {
  ctx.save();
  ctx.translate(L.offsetX, L.offsetY);
  ctx.scale(L.scale, L.scale);
  return () => ctx.restore();
}

/** 星云只沿四周分布：中间留给星座，不然会被自己的光晕糊掉。 */
function nebulaBlobs(design, L) {
  const rng = makeRng(seedOf(design.name, 'nebula'));
  const start = rng.float(0, Math.PI * 2);
  return design.palette.nebulae.map((color, i) => {
    const a = start + i * 2.15 + rng.float(-0.4, 0.4);
    const dist = rng.float(0.52, 0.78) * L.w;
    return {
      color,
      x: L.w / 2 + Math.cos(a) * dist,
      y: L.h / 2 + Math.sin(a) * dist * 1.15,
      r: rng.float(0.32, 0.52) * L.w,
      a: rng.float(0.09, 0.16),
    };
  });
}

/** 底层：天空、星云、尘埃、连线、边框、文字。画一次就够，不需要每帧重画。 */
export function drawBackground(ctx, design, L = ASPECTS.poster) {
  const p = design.palette;
  const { w, h } = L;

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

  for (const blob of nebulaBlobs(design, L)) {
    const g = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
    g.addColorStop(0, rgba(blob.color, blob.a));
    g.addColorStop(0.45, rgba(blob.color, blob.a * 0.3));
    g.addColorStop(1, rgba(blob.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // 尘埃星 + 连线：这两个在设计坐标系里，跟着画幅一起缩放/裁切
  const leave = enterDesign(ctx, L);

  ctx.save();
  for (const s of design.stars.dust) {
    ctx.fillStyle = rgba(p.dust, s.a * 0.6);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawEdges(ctx, design);
  leave();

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

  drawGrain(ctx, design, L);
  drawChrome(ctx, design, L);
}

function drawGrain(ctx, design, L) {
  const pattern = grainPattern(ctx, `night:${design.name}`);
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = 0.032;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, L.w, L.h);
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
export function drawStars(ctx, design, t = 0, L = ASPECTS.poster) {
  const leave = enterDesign(ctx, L);
  for (const s of design.stars.mid) midStar(ctx, design, s, t);
  for (const s of design.stars.main) mainStar(ctx, design, s, t);
  drawAnnotations(ctx, design);
  leave();
}

/** 合图时每个名字标在自己的主星下面。 */
function drawAnnotations(ctx, design) {
  if (!design.annotations?.length) return;
  const p = design.palette;
  ctx.save();
  ctx.font = `500 20px ${MONO}`;
  ctx.textAlign = 'center';
  setSpacing(ctx, '0.1em');
  // 标签可能压在星点或连线上，加一层暗影保证可读
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = 9;
  ctx.fillStyle = rgba(p.ink, 0.9);
  for (const a of design.annotations) {
    ctx.fillText(a.text, a.x, a.y);
  }
  ctx.restore();
}

function fitFont(ctx, text, maxWidth, startSize, weight, family) {
  let size = startSize;
  for (let i = 0; i < 40; i += 1) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth || size <= 22) break;
    size *= 0.94;
  }
  return size;
}

/** 边框、题注、坐标。这些让画面从"一坨星星"变成"一张海报"。 */
function drawChrome(ctx, design, L) {
  const p = design.palette;
  const { w, h, margin: M, frame: F } = L;

  ctx.strokeStyle = rgba(p.ink, 0.13);
  ctx.lineWidth = 1;
  ctx.strokeRect(F, F, w - F * 2, h - F * 2);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = rgba(p.inkDim, 0.85);
  ctx.font = `500 17px ${MONO}`;
  setSpacing(ctx, '0.34em');
  ctx.textAlign = 'left';
  ctx.fillText('C O N S T E L L A', M, M + 30);

  ctx.textAlign = 'right';
  ctx.fillText(`SEED ${design.hashHex}`, w - M, M + 30);
  setSpacing(ctx, '0em');

  // 名字
  const title = design.displayName ?? design.name;
  const maxW = w - M * 2;
  const size = fitFont(ctx, title, maxW, L.titleSize, 400, SERIF);
  setSpacing(ctx, '0.02em');
  ctx.fillStyle = rgba(p.ink, 0.97);
  ctx.textAlign = 'left';
  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillText(title, M, L.titleY);
  setSpacing(ctx, '0em');

  const subtitle =
    design.subtitle ??
    `${design.meta.chars} CHAR${design.meta.chars > 1 ? 'S' : ''}  ·  ONE NAME, ONE SKY`;
  ctx.fillStyle = rgba(p.inkDim, 0.9);
  ctx.font = `400 ${L.metaSize}px ${MONO}`;
  setSpacing(ctx, '0.12em');
  ctx.fillText(subtitle, M, L.metaY);

  ctx.strokeStyle = rgba(p.ink, 0.14);
  ctx.beginPath();
  ctx.moveTo(M, L.ruleY);
  ctx.lineTo(w - M, L.ruleY);
  ctx.stroke();

  if (L.showCoords && L.coordsY) {
    ctx.fillStyle = rgba(p.accent, 0.8);
    ctx.font = `400 18px ${MONO}`;
    ctx.fillText(`R.A. ${design.coords.ra}`, M, L.coordsY);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(p.inkDim, 0.75);
    ctx.fillText(`DEC ${design.coords.dec}`, w - M, L.coordsY);
  }
  setSpacing(ctx, '0em');
}

/** 一次性画完（静态底 + 当前时刻的星）。导出 PNG 用这个。 */
export function drawPoster(ctx, design, t = 0, L = ASPECTS.poster) {
  drawBackground(ctx, design, L);
  drawStars(ctx, design, t, L);
}
