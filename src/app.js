import { buildDesign } from './design.js';
import { buildGroupDesign, parseNames } from './group.js';
import { safeFileName } from './core.js';
import { ASPECT_IDS, getAspect } from './layout.js';
import * as night from './draw.js';
import * as paper from './draw-paper.js';

// 两个渲染器，同一份设计对象。换的只是画法，不是星空。
const RENDERERS = { night, paper };
const VARIANTS = Object.keys(RENDERERS);

const $ = (id) => document.getElementById(id);

const els = {
  shell: document.querySelector('.poster-shell'),
  canvas: $('poster'),
  name: $('name'),
  form: $('controls'),
  shuffle: $('shuffle'),
  download: $('download'),
  downloadJpg: $('downloadjpg'),
  openimg: $('openimg'),
  copy: $('copy'),
  hint: $('hint'),
  loading: $('loading'),
  repo: $('repo'),
  variants: document.querySelectorAll('[data-variant]'),
  aspects: document.querySelectorAll('[data-aspect]'),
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
  aspect: 'poster',
  t0: performance.now(),
  raf: 0,
  static: null,
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  // 预生成的高清图：点按钮时才能同步触发下载，不丢用户手势
  pngUrl: null,
  pngName: null,
  jpgUrl: null,
  jpgName: null,
  exportFor: null,
};

const params = new URLSearchParams(location.search);

function readFromUrl() {
  const v = params.get('v');
  const a = params.get('a');
  return {
    name: params.get('n') || '',
    variant: VARIANTS.includes(v) ? v : 'night',
    aspect: ASPECT_IDS.includes(a) ? a : 'poster',
  };
}

function syncUrl() {
  const url = new URL(location.href);
  url.searchParams.set('n', state.names.join(','));
  if (state.variant === 'night') url.searchParams.delete('v');
  else url.searchParams.set('v', state.variant);
  if (state.aspect === 'poster') url.searchParams.delete('a');
  else url.searchParams.set('a', state.aspect);
  history.replaceState(null, '', url);
}

const layout = () => getAspect(state.aspect);
const renderer = () => RENDERERS[state.variant] ?? night;
// 纸白版是静止的：纸上不闪
const animates = () => state.variant === 'night' && !state.reduced;

/** 画幅切换要同时改画布的 CSS 形状，否则会被拉伸。 */
function applyShell() {
  const L = layout();
  els.shell.style.aspectRatio = `${L.w} / ${L.h}`;
  // 高度最多占 72vh，宽度再受 92vw 限制
  els.shell.style.width = `min(92vw, ${((72 * L.w) / L.h).toFixed(2)}vh)`;
}

/** 画布按容器尺寸 × DPR 分配物理像素，绘制坐标系始终是画幅自身的 w×h。 */
function resize() {
  const L = layout();
  const rect = els.canvas.getBoundingClientRect();
  if (!rect.width) return 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = (rect.width * dpr) / L.w;
  const w = Math.round(L.w * scale);
  const h = Math.round(L.h * scale);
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
  renderer().drawBackground(ctx, state.design, layout());
  state.static = off;
}

function paintFrame(ctx, scale, t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  if (state.static) ctx.drawImage(state.static, 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  renderer().drawStars(ctx, state.design, t, layout());
}

function loop() {
  state.raf = requestAnimationFrame(loop);
  const ctx = els.canvas.getContext('2d');
  const L = layout();
  const scale = els.canvas.width / L.w;
  const t = (performance.now() - state.t0) / 1000;
  paintFrame(ctx, scale, t);
}

function startLoop() {
  cancelAnimationFrame(state.raf);
  if (!animates()) {
    const ctx = els.canvas.getContext('2d');
    paintFrame(ctx, els.canvas.width / layout().w, 0);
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

  applyShell();
  const scale = resize();
  if (scale) paintStatic(scale);
  startLoop();

  if (updateUrl) syncUrl();
  els.loading.classList.add('is-hidden');
  // 后台把高清图准备好，点下载时才能同步触发
  prepareExports();
}

function syncButtons() {
  for (const btn of els.variants) {
    btn.setAttribute('aria-selected', String(btn.dataset.variant === state.variant));
  }
  for (const btn of els.aspects) {
    btn.setAttribute('aria-selected', String(btn.dataset.aspect === state.aspect));
  }
}

function repaint() {
  applyShell();
  const scale = resize();
  if (!scale || !state.design) return;
  paintStatic(scale);
  startLoop();
  syncUrl();
  prepareExports();
}

function setVariant(variant) {
  if (!VARIANTS.includes(variant) || variant === state.variant) return;
  state.variant = variant;
  syncButtons();
  repaint();
}

function setAspect(aspect) {
  if (!ASPECT_IDS.includes(aspect) || aspect === state.aspect) return;
  state.aspect = aspect;
  syncButtons();
  repaint();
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
 * 预生成两份产物：PNG（无损，印刷用）和 JPEG（q0.92，分享用）。
 * PNG 体积压不下来 —— 实测纸白版 2400×3200 有 ~12 MB，因为颗粒和渐变抖动
 * 让每个像素都不同，PNG 的滤波几乎失效；同一张图存 JPEG 只有 ~0.85 MB。
 * 所以两条路都留：要印拿 PNG，要发人拿 JPG。
 *
 * 关键在"提前"：toBlob 是异步的，等到回调里再 a.click()，
 * 浏览器眼中的用户手势可能已经过期，下载会被静默拦掉。
 * 所以渲染好、存成 blob URL，点按钮时同步触发。
 */
function prepareExports() {
  if (!state.design) return;
  const design = state.design;
  const variant = state.variant;
  const L = layout();
  const key = `${variant}:${state.aspect}:${design.name}`;
  for (const k of ['pngUrl', 'jpgUrl']) {
    if (state[k]) {
      URL.revokeObjectURL(state[k]);
      state[k] = null;
    }
  }
  state.exportFor = key;
  const suffix =
    (variant === 'night' ? '' : `-${variant}`) + (state.aspect === 'poster' ? '' : `-${state.aspect}`);
  const base = `constella-${safeFileName(design.name)}${suffix}`;
  state.pngName = `${base}.png`;
  state.jpgName = `${base}.jpg`;

  try {
    const q = L.exportScale;
    const off = document.createElement('canvas');
    off.width = Math.round(L.w * q);
    off.height = Math.round(L.h * q);
    const ctx = off.getContext('2d');
    ctx.setTransform(q, 0, 0, q, 0, 0);
    RENDERERS[variant].drawPoster(ctx, design, 0.9, L);

    off.toBlob((blob) => {
      if (!blob) {
        flash('导出失败：浏览器没能生成 PNG', 'err');
        return;
      }
      // 生成期间名字、版本或画幅被换掉了，这份就作废
      if (state.exportFor !== key) return;
      state.pngUrl = URL.createObjectURL(blob);
    }, 'image/png');

    off.toBlob((blob) => {
      if (!blob || state.exportFor !== key) return;
      state.jpgUrl = URL.createObjectURL(blob);
    }, 'image/jpeg', 0.92);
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

function download(kind = 'png') {
  if (!state.design) return;
  const url = kind === 'jpg' ? state.jpgUrl : state.pngUrl;
  const name = kind === 'jpg' ? state.jpgName : state.pngName;
  if (!url) {
    prepareExports();
    flash('高清图还在生成，一秒后再点一次');
    return;
  }
  try {
    triggerDownload(url, name);
    flash(`已开始下载 ${name}`);
  } catch (e) {
    flash(`下载失败：${e.message}，点「打开图片」另存`, 'err');
  }
}

/** 兜底通道：直接把图开在新标签页，任何浏览器都能右键另存。 */
function openImage() {
  if (!state.pngUrl) {
    prepareExports();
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
  if (state.aspect === 'poster') url.searchParams.delete('a');
  else url.searchParams.set('a', state.aspect);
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
for (const btn of els.aspects) {
  btn.addEventListener('click', () => setAspect(btn.dataset.aspect));
}

els.download.addEventListener('click', () => download('png'));
els.downloadJpg.addEventListener('click', () => download('jpg'));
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
state.aspect = initial.aspect;
render(initial.name || 'Qvrendy', { updateUrl: !initial.name });
syncButtons();
els.repo.href = 'https://github.com/Qvrendy/constella';
