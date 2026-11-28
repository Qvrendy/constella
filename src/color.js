// OKLCH -> sRGB。用感知均匀的色彩空间，星图才不会像随机 RGB 那样脏。

import { clamp } from './core.js';

export function oklchToLinearSrgb(L, C, Hdeg) {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** 线性光 -> gamma 编码的 sRGB，返回 0..1。 */
function encodeChannel(x) {
  const v = clamp(x, 0, 1);
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
}

function inGamut([r, g, b], eps = 1e-4) {
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * 出界就二分收窄彩度，而不是硬 clamp —— 硬 clamp 会把高彩度的颜色压成灰，
 * 这正是很多生成艺术看起来"脏"的原因。
 */
export function oklchToSrgb255(L, C, H) {
  const l = clamp(L, 0, 1);
  let c = Math.max(0, C);
  if (!inGamut(oklchToLinearSrgb(l, c, H))) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinearSrgb(l, mid, H))) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  const linear = oklchToLinearSrgb(l, c, H);
  return linear.map((x) => Math.round(encodeChannel(x) * 255));
}

export function rgba([r, g, b], alpha = 1) {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function toHex([r, g, b]) {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** 色相环上转一圈，超出的部分自己绕回来。 */
export function rotateHue(h, delta) {
  return (((h + delta) % 360) + 360) % 360;
}
