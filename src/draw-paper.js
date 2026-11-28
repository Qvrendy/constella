// 纸白版渲染器：同一份设计（同样的种子、同样的星点、同样的连线），
// 换成墨与纸的语法。没有光晕、没有闪烁 —— 纸上不会发光。

import { ASPECTS } from './layout.js';
import { inkPalette } from './ink.js';
import { rgba } from './color.js';
import { makeRng, seedOf } from './core.js';
import { grainPattern } from './grain.js';

const SERIF = '"Georgia", "Songti SC", "Noto Serif SC", "STSong", serif';
const MONO = '"SF Mono", ui-monospace, "Cascadia Code", Consolas, "Noto Sans Mono", monospace';

function setSpacing(ctx, value) {
  try {
    ctx.letterSpacing = value;
  } catch {
    /* 老浏览器忽略 */
  }
}

/** 进入设计坐标系（1200×1600）。 */
function enterDesign(ctx, L) {
  ctx.save();
  ctx.translate(L.offsetX, L.offsetY);
  ctx.scale(L.scale, L.scale);
  return () => ctx.restore();
}

/** 纸面上的水渍/晕染，位置由种子决定，每个名字不一样但永远一样。 */
function washes(design, L) {
  const rng = makeRng(seedOf(design.name, 'paper-wash'));
  const start = rng.float(0, Math.PI * 2);
  return [0, 1].map((i) => {
    const a = start + i * 2.4;
    const dist = rng.float(0.3, 0.6) * L.w;
    return {
      x: L.w / 2 + Math.cos(a) * dist,
      y: L.h / 2 + Math.sin(a) * dist,
      r: rng.float(0.34, 0.58) * L.w,
      a: rng.float(0.05, 0.1),
    };
  });
}

function drawEdges(ctx, design, ink) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const e of design.edges) {
    const a = design.stars.main[e.a];
    const b = design.stars.main[e.b];
    ctx.strokeStyle = rgba(ink.ink, 0.34 + e.alpha * 0.5);
    ctx.lineWidth = Math.max(0.7, e.w * 0.9);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrain(ctx, design, L) {
  const pattern = grainPattern(ctx, `paper:${design.name}`);
  if (!pattern) return;
  ctx.save();
  // multiply：白纸上的灰点只会压暗，不会发亮
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, L.w, L.h);
  ctx.restore();
}

export function drawBackground(ctx, design, L = ASPECTS.poster) {
  const ink = inkPalette(design.seed);
  const { w, h } = L;

  const paper = ctx.createLinearGradient(0, 0, 0, h);
  paper.addColorStop(0, rgba(ink.paper));
  paper.addColorStop(0.62, rgba(ink.paper));
  paper.addColorStop(1, rgba(ink.paperDeep));
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);

  // 沿星座方向的一层极淡晕染，让星点不是浮在死白上
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.translate(w / 2, h * 0.44);
  ctx.rotate(design.angle);
  ctx.scale(1, 0.34);
  const band = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.6);
  band.addColorStop(0, rgba(ink.wash, 0.34));
  band.addColorStop(0.5, rgba(ink.wash, 0.14));
  band.addColorStop(1, rgba(ink.wash, 0));
  ctx.fillStyle = band;
  ctx.fillRect(-w, -w, w * 2, w * 2);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (const blob of washes(design, L)) {
    const g = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
    g.addColorStop(0, rgba(ink.wash, blob.a * 1.6));
    g.addColorStop(1, rgba(ink.wash, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // 尘埃 + 连线：在设计坐标系里，跟着画幅缩放/裁切
  const leave = enterDesign(ctx, L);

  ctx.save();
  for (const s of design.stars.dust) {
    ctx.fillStyle = rgba(ink.ink, s.a * 0.26);
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(0.45, s.r * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawEdges(ctx, design, ink);
  leave();

  // 边缘一点点暖色压角，像纸被翻过
  const vig = ctx.createRadialGradient(w / 2, h * 0.5, h * 0.34, w / 2, h * 0.5, h * 0.85);
  vig.addColorStop(0, rgba(ink.paperDeep, 0));
  vig.addColorStop(1, rgba(ink.paperDeep, 0.3));
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawGrain(ctx, design, L);
  drawChrome(ctx, design, ink, L);
}

function drawStarsFor(ctx, design, ink) {
  for (const s of design.stars.mid) {
    ctx.fillStyle = rgba(ink.ink, 0.45 + s.a * 0.4);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 0.92, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of design.stars.main) {
    // 印在纸上的星：实心墨点 + 一圈极淡的晕，像手工刻的
    ctx.strokeStyle = rgba(ink.ink, 0.14);
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 2.7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = rgba(ink.ink, 0.95);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 1.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // 合图：每个名字标在自己的主星下面
  if (design.annotations?.length) {
    ctx.save();
    ctx.font = `500 20px ${MONO}`;
    ctx.textAlign = 'center';
    setSpacing(ctx, '0.1em');
    // 纸上的标签用纸色描边，压住墨线与星点
    ctx.shadowColor = rgba(ink.paper, 0.95);
    ctx.shadowBlur = 5;
    ctx.fillStyle = rgba(ink.ink, 0.88);
    for (const a of design.annotations) {
      ctx.fillText(a.text, a.x, a.y);
    }
    ctx.restore();
  }
}

/** 纸白版是静止的：纸上没有闪烁。参数 t 保留只为接口一致。 */
export function drawStars(ctx, design, _t = 0, L = ASPECTS.poster) {
  const leave = enterDesign(ctx, L);
  drawStarsFor(ctx, design, inkPalette(design.seed));
  leave();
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

function drawChrome(ctx, design, ink, L) {
  const { w, h, margin: M, frame: F } = L;

  // 双线边框：外粗内细，印刷品的做法
  ctx.strokeStyle = rgba(ink.ink, 0.34);
  ctx.lineWidth = 1.1;
  ctx.strokeRect(F, F, w - F * 2, h - F * 2);
  ctx.strokeStyle = rgba(ink.ink, 0.12);
  ctx.lineWidth = 0.6;
  ctx.strokeRect(F + 9, F + 9, w - (F + 9) * 2, h - (F + 9) * 2);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = rgba(ink.inkFaint);
  ctx.font = `500 17px ${MONO}`;
  setSpacing(ctx, '0.34em');
  ctx.textAlign = 'left';
  ctx.fillText('C O N S T E L L A', M, M + 30);
  ctx.textAlign = 'right';
  ctx.fillText(`SEED ${design.hashHex}`, w - M, M + 30);
  setSpacing(ctx, '0em');

  // 头部细线
  ctx.strokeStyle = rgba(ink.ink, 0.14);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(M, M + 56);
  ctx.lineTo(w - M, M + 56);
  ctx.stroke();

  const title = design.displayName ?? design.name;
  const maxW = w - M * 2;
  const size = fitFont(ctx, title, maxW, L.titleSize, 400, SERIF);
  setSpacing(ctx, '0.02em');
  ctx.fillStyle = rgba(ink.ink, 0.96);
  ctx.textAlign = 'left';
  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillText(title, M, L.titleY);
  setSpacing(ctx, '0em');

  const subtitle =
    design.subtitle ??
    `${design.meta.chars} CHAR${design.meta.chars > 1 ? 'S' : ''}  ·  ONE NAME, ONE SKY`;
  ctx.fillStyle = rgba(ink.inkSoft);
  ctx.font = `400 ${L.metaSize}px ${MONO}`;
  setSpacing(ctx, '0.12em');
  ctx.fillText(subtitle, M, L.metaY);

  ctx.strokeStyle = rgba(ink.ink, 0.2);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(M, L.ruleY);
  ctx.lineTo(w - M, L.ruleY);
  ctx.stroke();

  if (L.showCoords && L.coordsY) {
    ctx.fillStyle = rgba(ink.accent, 0.85);
    ctx.font = `400 18px ${MONO}`;
    ctx.fillText(`R.A. ${design.coords.ra}`, M, L.coordsY);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(ink.inkFaint);
    ctx.fillText(`DEC ${design.coords.dec}`, w - M, L.coordsY);
  }
  setSpacing(ctx, '0em');
}

export function drawPoster(ctx, design, _t = 0, L = ASPECTS.poster) {
  drawBackground(ctx, design, L);
  drawStars(ctx, design, _t, L);
}
