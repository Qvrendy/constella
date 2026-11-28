// 把一个名字变成一个完整的画面设计。纯函数：同样的名字 -> 逐字节相同的设计。

import { clamp, makeRng, normalizeName, seedOf, toHex } from './core.js';
import { oklchToSrgb255, rotateHue } from './color.js';

export const CANVAS = { w: 1200, h: 1600 };
const MARGIN = 92;

/** 星云带的三种构图：横躺、斜穿、竖立。让不同名字的气质不一样。 */
const BAND_ANGLES = [
  [-0.26, 0.26],
  [-0.75, -0.35],
  [1.15, 1.6],
];

export function pickPalette(rng, hue) {
  const scheme = rng.int(0, 2);
  const shift =
    scheme === 0 ? [0, 150, -60] : scheme === 1 ? [0, 30, 200] : [0, 180, 90];

  const h = (i) => rotateHue(hue, shift[i]);
  // 深空永远偏冷：不管名字给的是什么色相，底色都往蓝紫拉，避免暖色名字变成一片土褐
  const cool = rotateHue(hue, 205);

  return {
    bg: oklchToSrgb255(0.12, 0.03, cool),
    bgDeep: oklchToSrgb255(0.058, 0.024, cool),
    // 星云要"高彩度 + 低透明度"，才会像光而不是像脏
    nebulae: [
      oklchToSrgb255(0.58, 0.19, h(1)),
      oklchToSrgb255(0.44, 0.17, cool),
      oklchToSrgb255(0.62, 0.13, h(2)),
    ],
    main: oklchToSrgb255(0.985, 0.018, h(0)),
    glow: oklchToSrgb255(0.76, 0.16, h(0) + 12),
    mid: oklchToSrgb255(0.88, 0.05, h(1)),
    dust: oklchToSrgb255(0.82, 0.07, h(2)),
    line: oklchToSrgb255(0.66, 0.11, h(0) + 40),
    ink: oklchToSrgb255(0.95, 0.012, cool),
    inkDim: oklchToSrgb255(0.72, 0.02, cool),
    accent: oklchToSrgb255(0.82, 0.14, h(1)),
  };
}

/** 在一条倾斜的带子里撒点：u 沿带方向，v 是垂直方向的松散偏移。 */
function bandPoint(rng, angle, spread) {
  const cx = CANVAS.w / 2;
  const cy = CANVAS.h / 2 - 40;
  const u = rng.float(-0.44, 0.44) * CANVAS.w;
  const v = rng.gauss() * spread;
  const dx = u * Math.cos(angle) - v * Math.sin(angle);
  const dy = u * Math.sin(angle) + v * Math.cos(angle);
  return {
    x: clamp(cx + dx, MARGIN, CANVAS.w - MARGIN),
    y: clamp(cy + dy, MARGIN, CANVAS.h - MARGIN),
  };
}

function makeStar(rng, angle, spread, kind) {
  const p = bandPoint(rng, angle, spread);
  const base =
    kind === 'main'
      ? { r: rng.float(2.1, 3.6), a: rng.float(0.85, 1) }
      : kind === 'mid'
        ? { r: rng.float(1.1, 2.1), a: rng.float(0.4, 0.85) }
        : { r: rng.float(0.7, 1.7), a: rng.float(0.2, 0.55) };
  return {
    ...p,
    ...base,
    phase: rng.float(0, Math.PI * 2),
    speed: rng.float(0.4, 1.5),
    // 少量亮星带十字星芒，画面才有"亮点"
    flare: kind === 'main' && rng.chance(0.28),
  };
}

/** 最小生成树（Prim）：星座线走 MST 最自然，不会出现乱交叉的长线。 */
function mstEdges(points) {
  const n = points.length;
  if (n < 2) return [];
  const inTree = new Array(n).fill(false);
  const best = new Array(n).fill(Infinity);
  const from = new Array(n).fill(-1);
  const edges = [];
  best[0] = 0;

  for (let step = 0; step < n; step += 1) {
    let pick = -1;
    for (let i = 0; i < n; i += 1) {
      if (!inTree[i] && (pick === -1 || best[i] < best[pick])) pick = i;
    }
    if (pick === -1) break;
    inTree[pick] = true;
    if (from[pick] >= 0) {
      const a = from[pick];
      const d = Math.hypot(points[a].x - points[pick].x, points[a].y - points[pick].y);
      edges.push({ a, b: pick, d });
    }
    for (let i = 0; i < n; i += 1) {
      if (inTree[i]) continue;
      const d = Math.hypot(points[pick].x - points[i].x, points[pick].y - points[i].y);
      if (d < best[i]) {
        best[i] = d;
        from[i] = pick;
      }
    }
  }
  return edges;
}

/** MST 太"瘦"，补几条短边，看起来才像真正的星座。 */
function addLoops(edges, points, rng) {
  const n = points.length;
  const seen = new Set(edges.map((e) => (e.a < e.b ? `${e.a}-${e.b}` : `${e.b}-${e.a}`)));
  const out = [...edges];
  const loops = Math.max(1, Math.round(n * 0.28));
  for (let k = 0; k < loops; k += 1) {
    const a = rng.int(0, n - 1);
    let bestB = -1;
    let bestD = Infinity;
    for (let b = 0; b < n; b += 1) {
      if (b === a || seen.has(a < b ? `${a}-${b}` : `${b}-${a}`)) continue;
      const d = Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
      if (d < bestD) {
        bestD = d;
        bestB = b;
      }
    }
    if (bestB >= 0 && bestD < CANVAS.w * 0.24) {
      seen.add(a < bestB ? `${a}-${bestB}` : `${bestB}-${a}`);
      out.push({ a, b: bestB, d: bestD });
    }
  }
  return out;
}

export function buildDesign(rawName) {
  const name = normalizeName(rawName);
  const seed = seedOf(name);
  const rng = makeRng(seedOf(name, 'design'));
  const hue = seed % 360;

  const [aMin, aMax] = BAND_ANGLES[rng.int(0, BAND_ANGLES.length - 1)];
  const angle = rng.float(aMin, aMax);
  const spread = rng.float(95, 190);

  const nMain = rng.int(15, 22);
  const main = Array.from({ length: nMain }, () => makeStar(rng, angle, spread, 'main'));
  const mid = Array.from({ length: rng.int(46, 72) }, () =>
    makeStar(rng, angle, spread * 1.55, 'mid'),
  );
  const dust = Array.from({ length: rng.int(460, 720) }, () => {
    const s = makeStar(rng, angle, spread * 2.2, 'dust');
    // 一半尘埃铺满整张画布，否则带外的天空会空得发假
    if (rng.chance(0.55)) {
      s.x = rng.float(24, CANVAS.w - 24);
      s.y = rng.float(24, CANVAS.h - 24);
    }
    return s;
  });

  const edges = addLoops(mstEdges(main), main, rng)
    .map((e) => ({
      a: e.a,
      b: e.b,
      w: clamp(1.7 - (e.d / CANVAS.w) * 3.4, 0.55, 1.7),
      alpha: clamp(1.05 - (e.d / CANVAS.w) * 1.9, 0.28, 0.85),
    }))
    .sort((p, q) => q.d - p.d);

  return {
    name,
    seed,
    hashHex: toHex(seed),
    angle,
    palette: pickPalette(rng, hue),
    stars: { main, mid, dust },
    edges,
    // 纯装饰用的天文坐标，由种子推导，也是确定的
    coords: {
      ra: `${String(seed % 24).padStart(2, '0')}h${String((seed >>> 8) % 60).padStart(2, '0')}m`,
      dec: `${(seed >>> 16) & 1 ? '+' : '-'}${String((seed >>> 17) % 90).padStart(2, '0')}°`,
    },
    meta: {
      chars: Array.from(name).length,
    },
  };
}
