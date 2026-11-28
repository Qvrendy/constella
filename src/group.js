// 合图：2–4 个名字，每人一颗主星，各自带小卫星，连成一张共同的星座。
// 单人走 design.js，这里只在名字数 > 1 时启用，所以单人海报完全不受影响。

import { CANVAS, pickPalette } from './design.js';
import { clamp, makeRng, normalizeName, seedOf, toHex } from './core.js';

const MARGIN = 100;
export const MAX_NAMES = 4;

const SEPARATORS = /[,，、|;；]/;

/** "小明, 小红、阿三" → ['小明', '小红', '阿三']，去空、去重、最多 4 个。 */
export function parseNames(raw) {
  const parts = String(raw ?? '')
    .split(SEPARATORS)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set();
  const out = [];
  for (const part of parts) {
    const name = normalizeName(part);
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length === MAX_NAMES) break;
  }
  return out;
}

/** 每个人的小卫星群：用他自己的种子，所以同一个人的形状永远属于他自己。 */
function satellitesFor(name, anchor, rng) {
  const own = makeRng(seedOf(name, 'satellite'));
  const count = own.int(2, 4);
  const base = own.float(0, Math.PI * 2);
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    const angle = base + (i / count) * Math.PI * 2 + own.float(-0.4, 0.4);
    const dist = own.float(95, 240);
    stars.push({
      x: clamp(anchor.x + Math.cos(angle) * dist, MARGIN * 0.6, CANVAS.w - MARGIN * 0.6),
      y: clamp(anchor.y + Math.sin(angle) * dist * 0.86, MARGIN * 0.8, CANVAS.h - 340),
      r: own.float(1.4, 2.6),
      a: own.float(0.55, 0.92),
      phase: own.float(0, Math.PI * 2),
      speed: own.float(0.4, 1.3),
      flare: false,
      of: name,
    });
  }
  return stars;
}

/** 环境星点：不参与连线，只负责让画面像一片天。 */
function ambience(rng, count, sizeMax) {
  return Array.from({ length: count }, () => ({
    x: rng.float(24, CANVAS.w - 24),
    y: rng.float(24, CANVAS.h - 24),
    r: rng.float(0.7, sizeMax),
    a: rng.float(0.2, 0.55),
    phase: rng.float(0, Math.PI * 2),
    speed: rng.float(0.4, 1.3),
    flare: false,
  }));
}

export function buildGroupDesign(rawNames) {
  const names = Array.isArray(rawNames) ? rawNames.slice(0, MAX_NAMES) : parseNames(rawNames);
  if (names.length < 2) throw new Error('合图至少需要两个名字');

  const seed = seedOf(names.join('\u0000'), 'group');
  const rng = makeRng(seedOf(names.join('\u0000'), 'group-layout'));
  const angle = rng.float(-0.22, 0.22);
  const palette = pickPalette(rng, seed % 360);

  const n = names.length;
  // 布局按人数成形：2 人对望、3 人三角、4 人菱形。比排成一条线更像"星座"
  const shape = {
    2: [[-1, 0], [1, 0]],
    3: [[0, -1], [-0.92, 0.6], [0.92, 0.6]],
    4: [[0, -1], [1, 0], [0, 1], [-1, 0]],
  }[n];
  const rx = n === 2 ? 430 : 340;
  const ry = n === 2 ? 62 : 300;
  const cy = CANVAS.h * 0.44;
  const rot = rng.float(-0.12, 0.12);
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);

  const anchors = names.map((name, i) => {
    const [u, v] = shape[i];
    const px = u * rx;
    const py = v * ry;
    return {
      name,
      x: clamp(CANVAS.w / 2 + px * cs - py * sn, MARGIN + 40, CANVAS.w - MARGIN - 40),
      y: clamp(cy + px * sn + py * cs + rng.gauss() * 24, MARGIN + 120, CANVAS.h - 420),
    };
  });

  const anchorsAsStars = anchors.map((a) => ({
    x: a.x,
    y: a.y,
    r: 3.4,
    a: 1,
    phase: rng.float(0, Math.PI * 2),
    speed: rng.float(0.5, 1.2),
    flare: rng.chance(0.55),
    of: a.name,
  }));

  const satellites = anchors.flatMap((a) => satellitesFor(a.name, a, rng));
  const main = [...anchorsAsStars, ...satellites];

  const edges = [];
  const push = (a, b) => edges.push({ a, b, w: 1.15, alpha: 0.7, d: 0 });
  // 主星按顺序串起来，像一条星座；3 个以上再补一条闭合边
  for (let i = 0; i < n - 1; i += 1) push(i, i + 1);
  if (n >= 3 && rng.chance(0.65)) push(0, n - 1);
  // 每人自己的小卫星连到自己的主星
  let cursor = n;
  for (let i = 0; i < n; i += 1) {
    const own = satellites.filter((s) => s.of === names[i]).length;
    for (let k = 0; k < own; k += 1) {
      push(i, cursor);
      cursor += 1;
    }
  }

  // 标签放在主星下方；太靠下就翻到上方，避免压到标题区
  const annotations = anchors.map((a) => ({
    x: a.x,
    y: a.y + 58 > CANVAS.h - 300 ? a.y - 32 : a.y + 62,
    text: a.name,
  }));

  return {
    name: names.join(' · '),
    displayName: names.join('  ·  '),
    subtitle: `${n} NAMES  ·  ONE SKY`,
    seed,
    hashHex: toHex(seed),
    angle,
    group: true,
    names,
    palette,
    stars: {
      main,
      mid: ambience(rng, rng.int(52, 74), 1.7),
      dust: ambience(rng, rng.int(480, 700), 1.3),
    },
    edges,
    annotations,
    coords: {
      ra: `${String(seed % 24).padStart(2, '0')}h${String((seed >>> 8) % 60).padStart(2, '0')}m`,
      dec: `${(seed >>> 16) & 1 ? '+' : '-'}${String((seed >>> 17) % 90).padStart(2, '0')}°`,
    },
    meta: { chars: n, group: true },
  };
}
