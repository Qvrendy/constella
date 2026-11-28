import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildGroupDesign, MAX_NAMES, parseNames } from '../src/group.js';
import { buildDesign, CANVAS } from '../src/design.js';

test('parseNames 支持中英文分隔符并去重', () => {
  assert.deepEqual(parseNames('小明, 小红、阿三'), ['小明', '小红', '阿三']);
  assert.deepEqual(parseNames('a|b;c'), ['a', 'b', 'c']);
  assert.deepEqual(parseNames('a, a, b'), ['a', 'b']);
  assert.deepEqual(parseNames('  ,  , '), []);
  assert.deepEqual(parseNames('solo'), ['solo']);
});

test('parseNames 大小写去重但保留首次写法', () => {
  assert.deepEqual(parseNames('Vega, vega, VEGA'), ['Vega']);
});

test('parseNames 最多保留 4 个', () => {
  assert.equal(parseNames('a,b,c,d,e,f').length, MAX_NAMES);
  assert.deepEqual(parseNames('a,b,c,d,e'), ['a', 'b', 'c', 'd']);
});

test('合图至少要两个名字', () => {
  assert.throws(() => buildGroupDesign(['solo']), /至少/);
  assert.throws(() => buildGroupDesign([]), /至少/);
});

test('合图对同一组名字完全确定', () => {
  const a = buildGroupDesign(['Qvrendy', '半夜三点', 'Vega']);
  const b = buildGroupDesign(['Qvrendy', '半夜三点', 'Vega']);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.stars.main, buildGroupDesign(['Qvrendy', '半夜三点', 'Vega ']).stars.main);
  // 顺序不同就是不同的图，这是有意的：C位是有意义的
  assert.notDeepEqual(a.stars.main, buildGroupDesign(['半夜三点', 'Qvrendy', 'Vega']).stars.main);
});

test('合图：每人一颗带名字的主星，标签数等于名字数', () => {
  const names = ['Qvrendy', '半夜三点', 'Vega'];
  const d = buildGroupDesign(names);
  assert.equal(d.annotations.length, names.length);
  assert.equal(d.meta.chars, names.length);
  assert.match(d.subtitle, /3 NAMES/);
  for (const [i, name] of names.entries()) {
    assert.equal(d.annotations[i].text, name);
    assert.equal(d.stars.main[i].of, name, '前 N 颗必须是按顺序排列的主星');
    assert.equal(d.stars.main[i].r, 3.4);
  }
});

test('合图：每个名字有自己的卫星，且都连回自己那颗星', () => {
  const names = ['Alice', 'Bob', 'Carol'];
  const d = buildGroupDesign(names);
  const edges = d.edges;
  for (let i = 0; i < names.length; i += 1) {
    const satIdx = d.stars.main
      .map((s, idx) => (s.of === names[i] && s !== d.stars.main[i] ? idx : -1))
      .filter((idx) => idx >= 0);
    assert.ok(satIdx.length >= 1, `${names[i]} 没有卫星`);
    for (const idx of satIdx) {
      assert.ok(
        edges.some((e) => (e.a === i && e.b === idx) || (e.b === i && e.a === idx)),
        `${names[i]} 的卫星没有连回主星`,
      );
    }
  }
});

test('合图：星点都在画布内，标签不压标题区', () => {
  for (const names of [
    ['a', 'b'],
    ['Qvrendy', '半夜三点'],
    ['a', 'b', 'c'],
    ['a', 'b', 'c', 'd'],
  ]) {
    const d = buildGroupDesign(names);
    for (const layer of ['main', 'mid', 'dust']) {
      for (const s of d.stars[layer]) {
        assert.ok(s.x >= 0 && s.x <= CANVAS.w, `${layer} x=${s.x}`);
        assert.ok(s.y >= 0 && s.y <= CANVAS.h, `${layer} y=${s.y}`);
      }
    }
    for (const a of d.annotations) {
      assert.ok(a.y < 1380, `标签压到标题区: ${a.y}`);
    }
  }
});

test('合图：整张星座图是连通的', () => {
  for (const names of [
    ['a', 'b'],
    ['Qvrendy', '半夜三点', 'Vega'],
    ['a', 'b', 'c', 'd'],
  ]) {
    const d = buildGroupDesign(names);
    const n = d.stars.main.length;
    const adj = new Map(Array.from({ length: n }, (_, i) => [i, []]));
    for (const e of d.edges) {
      assert.ok(e.a >= 0 && e.a < n && e.b >= 0 && e.b < n, '边索引越界');
      assert.notEqual(e.a, e.b, '自环');
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      for (const nb of adj.get(stack.pop())) {
        if (!seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    assert.equal(seen.size, n, '合图里有孤立的星');
  }
});

test('单人海报的种子被锁死：老链接永远不变', () => {
  // 这两个值是线上已经发出去过的图，改任何生成逻辑都会让它们变化
  assert.equal(buildDesign('Qvrendy').hashHex, 'C437F7B2');
  assert.equal(buildDesign('半夜三点').hashHex, '80B552A9');
  assert.equal(buildDesign('Vega').hashHex, '7179F2C2');
});
