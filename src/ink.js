// 纸白版的用色：同一份种子，只换"墨"和"纸"的色调。纯函数，可测。

import { oklchToSrgb255, rotateHue } from './color.js';

export function inkPalette(seed) {
  const hue = seed % 360;
  // 不给色相自由发挥：纸锁在暖米白区间（65–91），墨锁在冷蓝紫区间（215–285）。
  // 名字只决定在这两个区间里落在哪一点，所以永远像"纸和墨"，不会变成绿茶色纸张。
  const paperHue = 78 + (hue % 26) - 13;
  const inkHue = 250 + (hue % 70) - 35;

  return {
    paper: oklchToSrgb255(0.968, 0.014, paperHue),
    paperDeep: oklchToSrgb255(0.925, 0.02, paperHue),
    ink: oklchToSrgb255(0.2, 0.026, inkHue),
    inkSoft: oklchToSrgb255(0.44, 0.018, inkHue),
    inkFaint: oklchToSrgb255(0.64, 0.014, inkHue),
    // 晕染几乎不带彩，只留一点灰调，否则纸会像被茶泼过
    wash: oklchToSrgb255(0.855, 0.008, rotateHue(inkHue, 30)),
    accent: oklchToSrgb255(0.5, 0.09, rotateHue(hue, 20)),
  };
}
