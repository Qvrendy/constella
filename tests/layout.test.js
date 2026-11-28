import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ASPECTS, ASPECT_IDS, getAspect } from '../src/layout.js';
import { buildDesign, CANVAS } from '../src/design.js';

test('三个画幅齐全，未知画幅回退到海报', () => {
  assert.deepEqual(ASPECT_IDS, ['poster', 'square', 'story']);
  assert.equal(getAspect('square').id, 'square');
  assert.equal(getAspect('nope'), ASPECTS.poster);
  assert.equal(getAspect(undefined), ASPECTS.poster);
});

test('海报画幅必须和设计空间完全一致（老图不能变）', () => {
  const p = ASPECTS.poster;
  assert.equal(p.w, CANVAS.w);
  assert.equal(p.h, CANVAS.h);
  assert.equal(p.scale, 1);
  assert.equal(p.offsetX, 0);
  assert.equal(p.offsetY, 0);
});

test('每个画幅的排版都落在画布内', () => {
  for (const L of Object.values(ASPECTS)) {
    assert.ok(L.frame > 0 && L.frame < L.w / 2, `${L.id} frame`);
    assert.ok(L.margin > 0 && L.margin < L.w / 2, `${L.id} margin`);
    assert.ok(L.margin > L.frame, `${L.id} 文字不该压在边框上`);
    // 标题、副标题、分隔线都要留出边框的余量
    assert.ok(L.titleY < L.h - L.frame, `${L.id} titleY=${L.titleY}`);
    assert.ok(L.metaY < L.h - L.frame, `${L.id} metaY=${L.metaY}`);
    assert.ok(L.ruleY < L.h - L.frame, `${L.id} ruleY=${L.ruleY}`);
    assert.ok(L.metaY > L.titleY, `${L.id} 副标题应在标题下面`);
    assert.ok(L.ruleY > L.metaY, `${L.id} 分隔线应在副标题下面`);
    if (L.showCoords) assert.ok(L.coordsY > L.ruleY && L.coordsY < L.h - L.frame, `${L.id} coordsY`);
    else assert.equal(L.coordsY, null);
    assert.ok(L.exportScale >= 1.5 && L.exportScale <= 2.5, `${L.id} exportScale`);
  }
});

test('设计空间映射到各画幅后仍然是"满幅"的', () => {
  // 裁切类画幅（头像）必须覆盖整块画布，否则会露出背景
  for (const id of ['poster', 'square']) {
    const L = ASPECTS[id];
    const x0 = L.offsetX;
    const x1 = L.offsetX + CANVAS.w * L.scale;
    const y0 = L.offsetY;
    const y1 = L.offsetY + CANVAS.h * L.scale;
    assert.ok(x0 <= 0.5 && x1 >= L.w - 0.5, `${id} 横向没有覆盖`);
    assert.ok(y0 <= 0.5 && y1 >= L.h - 0.5, `${id} 纵向没有覆盖`);
  }
  // 壁纸是"上紧下松"：星图只占上半部分，标题压在最下面
  const s = ASPECTS.story;
  const starBottom = s.offsetY + CANVAS.h * s.scale;
  assert.ok(starBottom < s.titleY, '星图不该压到标题');
});

test('主星在各画幅里大多数仍然可见', () => {
  const d = buildDesign('Qvrendy');
  for (const L of Object.values(ASPECTS)) {
    const visible = d.stars.main.filter((s) => {
      const x = s.x * L.scale + L.offsetX;
      const y = s.y * L.scale + L.offsetY;
      return x >= 0 && x <= L.w && y >= 0 && y <= L.h;
    }).length;
    assert.ok(
      visible >= d.stars.main.length * 0.6,
      `${L.id} 只剩 ${visible}/${d.stars.main.length} 颗主星可见`,
    );
  }
});
