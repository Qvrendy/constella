// 画幅：海报 3:4、头像 1:1、壁纸 9:16。
// 每个画幅自带一套排版参数；星点坐标永远在 1200×1600 的设计空间里，
// 由 scale/offset 适配到目标画幅 —— 所以同一名字的星座形状不变，只是取景不同。

export const ASPECTS = {
  poster: {
    id: 'poster',
    label: '3:4',
    name: '海报',
    w: 1200,
    h: 1600,
    // 设计空间 → 画幅空间：海报就是原尺寸，所以是恒等变换
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    frame: 56,
    margin: 92,
    titleY: 1408,
    metaY: 1448,
    ruleY: 1478,
    coordsY: 1512,
    titleSize: 116,
    metaSize: 21,
    showCoords: true,
    exportScale: 2,
  },
  square: {
    id: 'square',
    label: '1:1',
    name: '头像',
    w: 1200,
    h: 1200,
    // 裁切放大：取星座中心那一块，星点保持"大"，适合缩成头像也有东西看
    scale: 1.2,
    offsetX: -120,
    offsetY: -108,
    frame: 48,
    margin: 84,
    titleY: 1034,
    metaY: 1072,
    ruleY: 1094,
    coordsY: null,
    titleSize: 78,
    metaSize: 18,
    showCoords: false,
    exportScale: 2,
  },
  story: {
    id: 'story',
    label: '9:16',
    name: '壁纸',
    w: 1080,
    h: 1920,
    // 竖向留白更多：整体缩到 0.9、往下压，标题落在下方
    scale: 0.9,
    offsetX: 0,
    offsetY: 120,
    frame: 48,
    margin: 84,
    titleY: 1584,
    metaY: 1624,
    ruleY: 1650,
    coordsY: 1686,
    titleSize: 96,
    metaSize: 19,
    showCoords: true,
    exportScale: 1.6,
  },
};

export const ASPECT_IDS = Object.keys(ASPECTS);

export function getAspect(id) {
  return ASPECTS[id] ?? ASPECTS.poster;
}
