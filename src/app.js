import { buildDesign, CANVAS } from './design.js';
import { drawBackground, drawStars, drawPoster } from './draw.js';

const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('poster'),
  name: $('name'),
  form: $('controls'),
  shuffle: $('shuffle'),
  download: $('download'),
  copy: $('copy'),
  hint: $('hint'),
  loading: $('loading'),
  repo: $('repo'),
};

const NAMES = [
  'Qvrendy',
  'qiuru',
  'Silent Orbit',
  '半夜三点',
  'Cassini',
  '纸飞机',
  'Vega',
  '南方信号',
  'a quiet star',
  '第三颗行星',
  'Kite',
  '回声',
  'Null Island',
  '未命名',
];

const state = {
  design: null,
  t0: performance.now(),
  raf: 0,
  static: null,
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

function readNameFromUrl() {
  const p = new URLSearchParams(location.search);
  return p.get('n') || '';
}

function syncUrl(name) {
  const url = new URL(location.href);
  url.searchParams.set('n', name);
  history.replaceState(null, '', url);
}

/** 画布按容器尺寸 × DPR 分配物理像素，绘制坐标系永远是 1200×1600。 */
function resize() {
  const rect = els.canvas.getBoundingClientRect();
  if (!rect.width) return 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = (rect.width * dpr) / CANVAS.w;
  const w = Math.round(CANVAS.w * scale);
  const h = Math.round(CANVAS.h * scale);
  if (els.canvas.width !== w || els.canvas.height !== h) {
    els.canvas.width = w;
    els.canvas.height = h;
  }
  return scale;
}

function paintStatic(scale) {
  const off = document.createElement('canvas');
  off.width = els.canvas.width;
  off.height = els.canvas.height;
  const ctx = off.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawBackground(ctx, state.design);
  state.static = off;
}

function paintFrame(ctx, scale, t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  if (state.static) ctx.drawImage(state.static, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawStars(ctx, state.design, t);
}

function loop() {
  state.raf = requestAnimationFrame(loop);
  const ctx = els.canvas.getContext('2d');
  const scale = els.canvas.width / CANVAS.w;
  const t = (performance.now() - state.t0) / 1000;
  paintFrame(ctx, scale, t);
}

function startLoop() {
  cancelAnimationFrame(state.raf);
  if (state.reduced) {
    const ctx = els.canvas.getContext('2d');
    paintFrame(ctx, els.canvas.width / CANVAS.w, 0);
    return;
  }
  state.raf = requestAnimationFrame(loop);
}

function render(name, { updateUrl = true } = {}) {
  const clean = name.trim() || 'anonymous';
  state.design = buildDesign(clean);
  state.t0 = performance.now();
  els.name.value = state.design.name === 'anonymous' ? '' : state.design.name;
  document.title = `${state.design.name} · Constella`;

  const scale = resize();
  if (scale) paintStatic(scale);
  startLoop();

  if (updateUrl) syncUrl(clean);
  els.loading.classList.add('is-hidden');
}

function flash(msg) {
  els.hint.textContent = msg;
  els.hint.classList.add('ok');
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    els.hint.textContent = '同名同图，永不变更';
    els.hint.classList.remove('ok');
  }, 2200);
}

/** 导出 2400×3200 的 PNG，2 倍于设计稿，够印刷小样。 */
function download() {
  if (!state.design) return;
  const scale = 2;
  const off = document.createElement('canvas');
  off.width = CANVAS.w * scale;
  off.height = CANVAS.h * scale;
  const ctx = off.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawPoster(ctx, state.design, 0.9);

  off.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    const safe = state.design.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 40) || 'constella';
    a.href = URL.createObjectURL(blob);
    a.download = `constella-${safe}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    flash('已保存 PNG');
  }, 'image/png');
}

async function copyLink() {
  const url = new URL(location.href);
  if (state.design) url.searchParams.set('n', state.design.name);
  try {
    await navigator.clipboard.writeText(url.toString());
    flash('链接已复制');
  } catch {
    flash('复制失败，请手动复制地址栏');
  }
}

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  render(els.name.value);
});

els.shuffle.addEventListener('click', () => {
  let next = els.name.value;
  for (let i = 0; i < 12 && next === els.name.value; i += 1) {
    next = NAMES[Math.floor(Math.random() * NAMES.length)];
  }
  render(next);
});

els.download.addEventListener('click', download);
els.copy.addEventListener('click', copyLink);

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const scale = resize();
    if (scale && state.design) {
      paintStatic(scale);
      startLoop();
    }
  }, 140);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelAnimationFrame(state.raf);
  else startLoop();
});

// 启动
render(readNameFromUrl() || 'Qvrendy');
els.repo.href = 'https://github.com/Qvrendy/constella';
