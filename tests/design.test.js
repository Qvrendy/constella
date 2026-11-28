import { test } from 'node:test';
import assert from 'node:assert/strict';

import { fnv1a, makeRng, mulberry32, normalizeName, safeFileName, seedOf, toHex } from '../src/core.js';
import { oklchToSrgb255, rotateHue } from '../src/color.js';
import { inkPalette } from '../src/ink.js';
import { buildDesign, CANVAS } from '../src/design.js';

test('normalizeName 收拢空白并限长', () => {
  assert.equal(normalizeName('  a   b  '), 'a b');
  assert.equal(normalizeName(''), 'anonymous');
  assert.equal(normalizeName('   '), 'anonymous');
  assert.equal(normalizeName(null), 'anonymous');
  assert.equal(Array.from(normalizeName('星'.repeat(100))).length, 40);
});

test('normalizeName 不切坏 emoji', () => {
  const s = normalizeName('🌟'.repeat(50));
  assert.equal(Array.from(s).length, 40);
  assert.equal(s, '🌟'.repeat(40));
});

test('fnv1a 与参考值一致', () => {
  assert.equal(fnv1a('a'), 0xe40c292c);
  assert.equal(fnv1a('foobar'), 0xbf9cf968);
  assert.equal(fnv1a(''), 0x811c9dc5);
});

test('同一字符串的种子稳定，salt 不同则分离', () => {
  assert.equal(seedOf('Qvrendy'), seedOf('Qvrendy'));
  assert.notEqual(seedOf('Qvrendy'), seedOf('qvrendy'));
  assert.notEqual(seedOf('Qvrendy', 'a'), seedOf('Qvrendy', 'b'));
});

test('toHex 固定 8 位大写', () => {
  assert.equal(toHex(0x1), '00000001');
  assert.match(toHex(fnv1a('x')), /^[0-9A-F]{8}$/);
});

test('safeFileName 只留安全字符，且不产生连续连字符', () => {
  assert.equal(safeFileName('Qvrendy'), 'Qvrendy');
  assert.equal(safeFileName('半夜三点'), '半夜三点');
  assert.equal(safeFileName('a b/c:d*e'), 'a-b-c-d-e');
  assert.equal(safeFileName('  ***  '), 'anon');
  assert.equal(safeFileName(''), 'anon');
  assert.equal(safeFileName(null), 'anon');
  assert.equal(safeFileName('🌟'), 'anon');
  assert.ok(Array.from(safeFileName('x'.repeat(99))).length <= 40);
});

test('mulberry32 落在 [0,1)，同种子同序列', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 200; i += 1) {
    const v = a();
    assert.ok(v >= 0 && v < 1);
    assert.equal(v, b());
  }
});

test('makeRng 的区间与取整不越界', () => {
  const rng = makeRng(7);
  for (let i = 0; i < 500; i += 1) {
    const f = rng.float(-3, 5);
    assert.ok(f >= -3 && f <= 5);
    const n = rng.int(2, 4);
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 4);
  }
});

test('OKLCH 转 sRGB 永远给出合法字节', () => {
  for (let h = 0; h < 360; h += 17) {
    for (const [L, C] of [
      [0.135, 0.032],
      [0.98, 0.02],
      [0.7, 0.4],
      [1, 0.5],
      [0, 0],
    ]) {
      for (const v of oklchToSrgb255(L, C, h)) {
        assert.ok(Number.isInteger(v) && v >= 0 && v <= 255, `${L}/${C}/${h} -> ${v}`);
      }
    }
  }
});

test('高彩度会自动收窄而不是溢出', () => {
  const vivid = oklchToSrgb255(0.62, 0.4, 145);
  assert.ok(vivid.every((v) => v >= 0 && v <= 255));
});

test('rotateHue 环绕', () => {
  assert.equal(rotateHue(350, 20), 10);
  assert.equal(rotateHue(10, -20), 350);
  assert.equal(rotateHue(0, 0), 0);
});

test('设计对同一个名字完全确定', () => {
  const a = buildDesign('Qvrendy');
  const b = buildDesign('  Qvrendy  ');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.stars.main, buildDesign('qvrendy').stars.main);
});

test('星点都落在画布安全区内', () => {
  for (const name of ['Qvrendy', '半夜三点', '🌟', 'a'.repeat(40)]) {
    const d = buildDesign(name);
    for (const layer of ['main', 'mid', 'dust']) {
      for (const s of d.stars[layer]) {
        assert.ok(s.x >= 0 && s.x <= CANVAS.w, `${layer} x=${s.x}`);
        assert.ok(s.y >= 0 && s.y <= CANVAS.h, `${layer} y=${s.y}`);
        assert.ok(s.r > 0 && s.a > 0);
      }
    }
  }
});

test('星数与调色板都在设计范围内', () => {
  for (let i = 0; i < 40; i += 1) {
    const d = buildDesign(`seed-${i}`);
    assert.ok(d.stars.main.length >= 15 && d.stars.main.length <= 22);
    assert.ok(d.stars.mid.length >= 46 && d.stars.mid.length <= 72);
    assert.ok(d.stars.dust.length >= 460 && d.stars.dust.length <= 720);
    assert.equal(d.meta.chars, Array.from(d.name).length);
    assert.match(d.hashHex, /^[0-9A-F]{8}$/);
    assert.match(d.coords.ra, /^\d{2}h\d{2}m$/);
    assert.match(d.coords.dec, /^[+-]\d{2}°$/);
  }
});

test('星座图是连通的，且没有自环 / 重复边', () => {
  for (const name of ['Qvrendy', 'Constella', '未命名', 'x']) {
    const d = buildDesign(name);
    const n = d.stars.main.length;
    const seen = new Set();
    const adj = new Map(Array.from({ length: n }, (_, i) => [i, []]));

    for (const e of d.edges) {
      assert.ok(e.a >= 0 && e.a < n && e.b >= 0 && e.b < n, '索引越界');
      assert.notEqual(e.a, e.b, '出现自环');
      const key = e.a < e.b ? `${e.a}-${e.b}` : `${e.b}-${e.a}`;
      assert.ok(!seen.has(key), `重复边 ${key}`);
      seen.add(key);
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
      assert.ok(e.w > 0 && e.alpha > 0);
    }

    const stack = [0];
    const visited = new Set([0]);
    while (stack.length) {
      const cur = stack.pop();
      for (const nb of adj.get(cur)) {
        if (!visited.has(nb)) {
          visited.add(nb);
          stack.push(nb);
        }
      }
    }
    assert.equal(visited.size, n, `${name} 的星座线没有连成一棵树`);
    assert.ok(d.edges.length >= n - 1, '至少要有生成树的边数');
  }
});

test('纸白版配色：纸够亮、墨够暗、每个通道合法', () => {
  const mean = ([r, g, b]) => (r + g + b) / 3;
  for (let i = 0; i < 30; i += 1) {
    const ink = inkPalette(seedOf(`paper-${i}`));
    for (const [k, v] of Object.entries(ink)) {
      assert.ok(Array.isArray(v) && v.length === 3, `ink.${k} 不是三元组`);
      assert.ok(v.every((c) => Number.isInteger(c) && c >= 0 && c <= 255), `ink.${k} 通道非法`);
    }
    // 纸必须亮到能打印，墨必须暗到看得清
    assert.ok(mean(ink.paper) > 200, `纸太暗: ${mean(ink.paper)}`);
    assert.ok(mean(ink.paperDeep) > 190);
    assert.ok(mean(ink.ink) < 110, `墨太浅: ${mean(ink.ink)}`);
    assert.ok(mean(ink.ink) < mean(ink.paper) - 100, '墨和纸的对比度不够');
    // 纸比墨亮：保证是"白纸黑字"而不是反过来
    assert.ok(mean(ink.paper) > mean(ink.ink));
  }
});

test('纸白版配色对同一名字是确定的', () => {
  assert.deepEqual(inkPalette(seedOf('Qvrendy')), inkPalette(seedOf('Qvrendy')));
  assert.notDeepEqual(inkPalette(seedOf('Qvrendy')), inkPalette(seedOf('qvrendy')));
});

test('调色板每个色都是可渲染的 CSS 颜色', () => {
  const d = buildDesign('Qvrendy');
  for (const [k, v] of Object.entries(d.palette)) {
    if (Array.isArray(v) && v.length === 3 && typeof v[0] === 'number') {
      assert.ok(v.every((c) => c >= 0 && c <= 255), `palette.${k}`);
    }
  }
  assert.ok(Array.isArray(d.palette.nebulae) && d.palette.nebulae.length >= 2);
});
