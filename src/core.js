// 纯函数层：名字 -> 种子 -> 随机数流。不含 DOM，可直接在 node 里测试。

const encoder = new TextEncoder();

/** 把用户输入收拾干净：合并空白、去首尾、限长 40 个字符（按码点，别把 emoji 切坏）。 */
export function normalizeName(raw) {
  const collapsed = String(raw ?? '').replace(/\s+/gu, ' ').trim();
  const chars = Array.from(collapsed).slice(0, 40);
  const out = chars.join('');
  return out.length ? out : 'anonymous';
}

/** FNV-1a 32 位，按 UTF-8 字节算，中文和 emoji 也能稳定出同一个值。 */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (const byte of encoder.encode(str)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 同一个名字 + 不同 salt，得到互不相关的种子。 */
export function seedOf(name, salt = '') {
  return fnv1a(`${salt}\u0000${name}`);
}

export function toHex(hash) {
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

/** mulberry32：小、快、够随机，而且是纯整数运算，跨平台结果一致。 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 给 rng 包几个好用的方法，省得到处写乘法。 */
export function makeRng(seed) {
  const next = mulberry32(seed);
  const rng = {
    next,
    float: (min, max) => min + next() * (max - min),
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    /** Box-Muller，正态分布：星云带的松散感全靠它。 */
    gauss: () => {
      let u = 0;
      let v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
  return rng;
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function round(v, digits = 4) {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** 名字转成安全的文件名：保留字母数字下划线连字符，其余换成 -，并限长。 */
export function safeFileName(name, fallback = 'anon') {
  const chars = Array.from(String(name ?? ''));
  const cleaned = chars
    .map((ch) => (/[\p{L}\p{N}_-]/u.test(ch) ? ch : '-'))
    .join('')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return Array.from(cleaned).slice(0, 40).join('') || fallback;
}
