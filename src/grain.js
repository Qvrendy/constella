// 纸纹 / 胶片颗粒：两个渲染器共用
//
// 关于 cell：颗粒曾被做成逐像素随机，结果 PNG 完全压不动
// （纸白版 2400×3200 导出到 12MB）—— 因为每个像素都不可预测，
// PNG 的滤波和行程编码全部失效。改成 cell×cell 的方块后，
// 视觉上更像纸纤维，文件却小了一个数量级。
let cache = null;

export function grainPattern(ctx, key, cell = 2) {
  const id = `${key}|${cell}`;
  if (!cache || cache.key !== id) {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    // 用固定字串做种子，保证同一个名字每次的纹理一致
    let h = 2166136261;
    for (const ch of key) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    let s = h >>> 0;
    const rand = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const v = 128 + (rand() - 0.5) * 255;
        for (let dy = 0; dy < cell && y + dy < size; dy += 1) {
          for (let dx = 0; dx < cell && x + dx < size; dx += 1) {
            const i = ((y + dy) * size + (x + dx)) * 4;
            img.data[i] = v;
            img.data[i + 1] = v;
            img.data[i + 2] = v;
            img.data[i + 3] = 255;
          }
        }
      }
    }
    g.putImageData(img, 0, 0);
    cache = { key: id, canvas: c };
  }
  return ctx.createPattern(cache.canvas, 'repeat');
}
