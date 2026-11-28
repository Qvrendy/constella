import { buildDesign, CANVAS } from './design.js';
import { buildGroupDesign, parseNames } from './group.js';
import { safeFileName } from './core.js';
import * as night from './draw.js';
import * as paper from './draw-paper.js';

// 两个渲染器，同一份设计对象。换的只是画法，不是星空。
const RENDERERS = { night, paper };
const VARIANTS = Object.keys(RENDERERS);

const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('poster'),
  name: $('name'),
  form: $('controls'),
  shuffle: $('shuffle'),
  download: $('download'),
  openimg: $('openimg'),
  copy: $('copy'),
  hint: $('hint'),
  loading: $('loading'),
  repo: $('repo'),
  variants: document.querySelectorAll('[data-variant]'),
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
  names: [],
  variant: 'night',
  t0: performance.now(),
  raf: 0,
  static: null,
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  // 预生成的高清 PNG：点按钮时才能同步触发下载，不丢用户手势
  pngUrl: null,
  pngName: null,
  pngFor: null,
};

const params = new URLSearchParams(location.search);

function readFromUrl() {
  const v = params.get('v');
  return {
    name: params.get('n') || '',
    variant: VARIANTS.includes(v) ? v : 'night',
  };
}

function syncUrl() {
  const url = new URL(location.href);
  url.searchParams.set('n', state.names.join(','));
  if (state.variant === 'night') url.searchParams.delete('v');
  else url.searchParams.set('v', state.variant);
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

const renderer = () => RENDERERS[state.variant] ?? night;
// 纸白版是静止的：纸上不闪
const animates = () => state.variant === 'night' && !state.reduced;

function paintStatic(scale) {
  const off = document.createElement('canvas');
  off.width = els.canvas.width;
  off.height = els.canvas.height;
  const ctx = off.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  renderer().drawBackground(ctx, state.design);
  state.static = off;
}

function paintFrame(ctx, scale, t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  if (state.static) ctx.drawImage(state.static, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  renderer().drawStars(ctx, state.design, t);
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
  if (!animates()) {
    const ctx = els.canvas.getContext('2d');
    paintFrame(ctx, els.canvas.width / CANVAS.w, 0);
    return;
  }
  state.raf = requestAnimationFrame(loop);
}

function render(raw, { updateUrl = true } = {}) {
  const parsed = parseNames(raw);
  state.names = parsed.length ? parsed : ['anonymous'];
  // 两个以上名字走合图，单个名字完全沿用原来的路径
  state.design =
    state.names.length > 1 ? buildGroupDesign(state.names) : buildDesign(state.names[0]);
  state.t0 = performance.now();
  els.name.value =
    state.names.length > 1
      ? state.names.join(', ')
      : state.names[0] === 'anonymous'
        ? ''
        : state.names[0];
  document.title = `${state.design.name} · Constella`;

  const scale = resize();
  if (scale) paintStatic(scale);
  startLoop();

  if (updateUrl) syncUrl();
  els.loading.classList.add('is-hidden');
  // 后台把高清图准备好，点下载时才能同步触发
  preparePng();
}

function setVariant(variant, { updateUrl = true } = {}) {
  if (!VARIANTS.includes(variant) || variant === state.variant) return;
  state.variant = variant;
  for (const btn of els.variants) {
    btn.setAttribute('aria-selected', String(btn.dataset.variant === variant));
  }
  const scale = resize();
  if (scale && state.design) {
    paintStatic(scale);
    startLoop();
    if (updateUrl) syncUrl();
    preparePng();
  }
}

function flash(msg, kind = 'ok') {
  els.hint.textContent = msg;
  els.hint.classList.remove('ok', 'err');
  els.hint.classList.add(kind);
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => {
    els.hint.textContent = '同名同图，永不变更';
    els.hint.classList.remove('ok', 'err');
  }, 2600);
}

/**
 * 预生成 2400×3200 的 PNG（2 倍于设计稿）。
 * 关键在"提前"：toBlob 是异步的，等到回调里再 a.click()，
 * 浏览器眼中的用户手势可能已经过期，下载会被静默拦掉。
 * 所以渲染好、存成 blob URL，点按钮时同步触发。
 */
function preparePng() {
  if (!state.design) return;
  const design = state.design;
  const variant = state.variant;
  const key = `${variant}:${design.name}`;
  if (state.pngUrl) {
    URL.revokeObjectURL(state.pngUrl);
    state.pngUrl = null;
  }
  state.pngFor = key;
  const suffix = variant === 'night' ? '' : `-${variant}`;
  state.pngName = `constella-${safeFileName(design.name)}${suffix}.png`;

  try {
    const scale = 2;
    const off = document.createElement('canvas');
    off.width = CANVAS.w * scale;
    off.height = CANVAS.h * scale;
    const ctx = off.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    RENDERERS[variant].drawPoster(ctx, design, 0.9);
    off.toBlob((blob) => {
      if (!blob) {
        flash('导出失败：浏览器没能生成 PNG', 'err');
        return;
      }
      // 生成期间名字或版本被换掉了，这份就作废
      if (state.pngFor !== key) return;
      state.pngUrl = URL.createObjectURL(blob);
    }, 'image/png');
  } catch (e) {
    flash(`导出准备失败：${e.message}`, 'err');
  }
}

function triggerDownload(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  // 不支持 download 属性的浏览器会开新标签页，至少能看到图
  a.target = '_blank';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function download() {
  if (!state.design) return;
  if (!state.pngUrl) {
    preparePng();
    flash('高清图还在生成，一秒后再点一次');
    return;
  }
  try {
    triggerDownload(state.pngUrl, state.pngName);
    flash('已开始下载，检查你的下载文件夹');
  } catch (e) {
    flash(`下载失败：${e.message}，点「打开图片」另存`, 'err');
  }
}

/** 兜底通道：直接把图开在新标签页，任何浏览器都能右键另存。 */
function openImage() {
  if (!state.pngUrl) {
    preparePng();
    flash('高清图还在生成，一秒后再点一次');
    return;
  }
  const win = window.open(state.pngUrl, '_blank', 'noopener');
  if (!win) flash('新标签页被拦截了，允许弹窗后重试', 'err');
}

async function copyLink() {
  const url = new URL(location.href);
  url.searchParams.set('n', state.names.join(','));
  if (state.variant === 'night') url.searchParams.delete('v');
  else url.searchParams.set('v', state.variant);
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

for (const btn of els.variants) {
  btn.addEventListener('click', () => setVariant(btn.dataset.variant));
}

els.download.addEventListener('click', download);
els.openimg.addEventListener('click', openImage);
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
const initial = readFromUrl();
state.variant = initial.variant;
render(initial.name || 'Qvrendy', { updateUrl: !initial.name });
for (const btn of els.variants) {
  btn.setAttribute('aria-selected', String(btn.dataset.variant === state.variant));
}
els.repo.href = 'https://github.com/Qvrendy/constella';
