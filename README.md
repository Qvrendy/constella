# Constella · 一个名字，一张星图

[![test](https://github.com/Qvrendy/constella/actions/workflows/test.yml/badge.svg)](https://github.com/Qvrendy/constella/actions/workflows/test.yml)
[![release](https://img.shields.io/github/v/release/Qvrendy/constella)](https://github.com/Qvrendy/constella/releases)
[![license](https://img.shields.io/github/license/Qvrendy/constella)](./LICENSE)

把任何一个名字（你的 GitHub ID、昵称、一句中文、一个 emoji）变成一张**只属于它**的星图海报。

规则只有一条：**同一个名字，永远是同一张图。** 名字 → 哈希 → 种子 → 星座连线、配色、星云位置，全程确定性生成，没有任何随机数参与。

<p align="center">
  <img src="docs/preview-night.jpg" width="45%" alt="夜图：Qvrendy 的星图" />
  <img src="docs/preview-paper.jpg" width="45%" alt="纸白：Qvrendy 的星图" />
</p>

<p align="center"><sub>同一个名字「Qvrendy」：左边夜图，右边纸白。星点位置完全一致 —— 换的只是渲染器，不是星空。</sub></p>

## 视频介绍

<p align="center">
  <a href="https://b23.tv/9jyS4UK">
    <img src="docs/video-cover.jpg" width="100%" alt="Constella：一个名字，一张星图｜项目介绍视频封面" />
  </a>
</p>

<p align="center">
  <strong><a href="https://b23.tv/9jyS4UK">▶ 在哔哩哔哩观看：Constella——把一个名字，变成一片星空</a></strong>
</p>

<p align="center"><sub>一个名字，一张星图。看看它如何把名字变成一片独一无二、却始终如一的星空。</sub></p>

- 零依赖，纯前端，一个静态页面
- 两种版本：**夜图**（发光星点、会呼吸）和 **纸白**（冷暖墨线、静止、可打印）
- 三种画幅：**3:4 海报**、**1:1 头像**、**9:16 手机壁纸**
- **多人合图**：逗号分隔 2–4 个名字，每人一颗带名字的主星，各自的小卫星群连成一张共同的星座
- 可下载 **PNG**（无损，印刷用）或 **JPG**（q0.92，分享用），可直接分享链接
- 星点会缓慢呼吸；系统开了「减少动态效果」就自动静止
- 深色海报布局，手机和桌面都排得下

## 在线看

https://qvrendy.github.io/constella/

带名字直接进：`?n=你的名字`，例如 [`?n=Qvrendy`](https://qvrendy.github.io/constella/?n=Qvrendy)。
纸白版加 `&v=paper`，例如 [`?n=Qvrendy&v=paper`](https://qvrendy.github.io/constella/?n=Qvrendy&v=paper)。

合图用逗号隔开 2–4 个名字：`?n=小明,小红,阿三`，例如
[`?n=Qvrendy,半夜三点,Vega`](https://qvrendy.github.io/constella/?n=Qvrendy,%E5%8D%8A%E5%A4%9C%E4%B8%89%E7%82%B9,Vega)
—— 三人成三角、四人成菱形，每人一颗带自己名字的主星。

画幅加 `&a=`：`&a=square`（1:1 头像）、`&a=story`（9:16 壁纸）。例如
[`?n=Qvrendy&a=square`](https://qvrendy.github.io/constella/?n=Qvrendy&a=square)、
[`?n=Qvrendy&a=story`](https://qvrendy.github.io/constella/?n=Qvrendy&a=story)。

## 三种画幅

<p align="center">
  <img src="docs/preview-square.jpg" width="30%" alt="1:1 头像" />
  <img src="docs/preview-story.jpg" width="28%" alt="9:16 壁纸" />
  <img src="docs/preview-night.jpg" width="30%" alt="3:4 海报" />
</p>

<p align="center"><sub>1:1 头像 · 9:16 壁纸 · 3:4 海报 —— 同一颗种子，只是取景不同。</sub></p>

## 导出体积

同一张图，两种格式差 14 倍：

| | 海报 2400×3200 | 头像 2400×2400 | 壁纸 1728×3072 |
| --- | --- | --- | --- |
| 夜图 PNG | 9.3 MB | 7.3 MB | 7.4 MB |
| 纸白 PNG | 11.8 MB | 9.2 MB | 8.5 MB |
| 夜图 JPG | 0.69 MB | 0.53 MB | 0.61 MB |
| 纸白 JPG | 0.85 MB | 0.66 MB | 0.74 MB |

PNG 压不动不是因为画得复杂，是因为**颗粒和渐变抖动让几乎每个像素都不一样**，PNG 的预测滤波完全失效。实测过把颗粒块从 1×1 放大到 6×6，也只从 11.8 MB 降到 9.5 MB —— 收益太小，不如直接给 JPG。

## 本地跑

ES module 不能用 `file://` 打开，需要起一个静态服务器（内置了一个，零依赖）：

```bash
node tools/serve.mjs          # http://localhost:4173
node tests/design.test.js     # 跑测试（15 个用例）
```

## 它是怎么生成的

| 步骤 | 做法 | 为什么 |
| --- | --- | --- |
| 归一化 | 合并空白、去首尾、按码点限长 40 | 不切坏 emoji，`Qvrendy` 和 `  Qvrendy ` 得到同一张图 |
| 哈希 | FNV-1a 32 位（按 UTF-8 字节） | 纯整数运算，浏览器和 Node 结果完全一致 |
| 随机流 | mulberry32，用不同 salt 派生多条独立流 | 同一实现、跨平台，绝不出现"刷新一次变一张" |
| 构图 | 星点沿倾斜的星云带做正态分布，构图角度由种子决定 | 比均匀撒点更像真实星空 |
| 连线 | 主星取最小生成树，再补几条短边 | MST 天然不交叉，看起来就是星座而不是连线题 |
| 配色 | OKLCH 取色，出界时二分收窄彩度 | 感知均匀、不脏；硬 clamp 会把高彩度压成灰 |
| 底图 | 星云光斑放在画面四周 + 一条压扁的银河带 | 中间留给星座，不被自己的光晕糊掉 |
| 纸白版 | 同一份设计对象，换一个渲染器 | 种子只由名字决定，所以两种版本是同一片星空；纸色锁暖米白、墨色锁冷蓝紫，避免名字的色相把纸带成绿色 |
| 合图 | 2 人相对、3 人三角、4 人菱形，每人一颗主星 + 自己的卫星群 | 名字顺序参与种子，所以「谁在 C 位」是有意义的；单人路径完全没动，老链接不会变 |
| 画幅 | 星点永远在 1200×1600 设计空间里，再由 scale/offset 映射到目标画幅 | 换画幅只换取景，不重算星位；海报画幅是恒等映射，所以老图逐像素不变 |

同一套种子还派生出一组纯装饰的天文坐标（`R.A. 16h03m / DEC +05°`），也是确定的。

## 目录

```
index.html          页面
styles.css          样式
src/core.js         归一化 / FNV-1a / mulberry32 / 文件名清洗（纯函数，可测）
src/color.js        OKLCH → sRGB，含色域收窄
src/design.js       名字 → 星点、连线、调色板（纯函数，可测）
src/group.js        2–4 个名字 → 合图（纯函数，可测）
src/layout.js       三种画幅的尺寸与排版（纯数据 + 纯函数，可测）
src/ink.js          纸白版的纸与墨（纯函数，可测）
src/grain.js        纸纹 / 颗粒纹理
src/draw.js         夜图渲染器（发光、呼吸）
src/draw-paper.js   纸白渲染器（墨线、静止）
src/app.js          交互、版本切换、DPR 适配、PNG 导出
tools/serve.mjs     本地静态服务器
tests/design.test.js
```

## 许可

MIT
