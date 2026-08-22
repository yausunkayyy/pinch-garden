# 捏指花园 · Pinch Garden

摄像头手势互动小游戏：捏一捏拇指和食指指尖，屏幕里就长出花草——
**左手捏 = 长草，右手捏 = 开花**，捏住不放持续生长；每株破土都会弹出一个
五声音阶音符（WebAudio 实时合成），并迸发一簇发光粒子。
**张开嘴巴，会从嘴里飞出小蜜蜂和小瓢虫**，它们会在花园里游荡、围着开好的花打转。
**摊开手掌，漫天飘雪**——单手半雪、双手全雪，雪落时偶尔叮一声风铃，握拳雪渐停。
草和花都种到 100% 后触发庆祝：白天主题浮出蓝天白云飞鸟，夜光主题浮出星空萤火虫。

参考：小红书 ClariFy 的「Pinch Garden」demo。

## 玩法

- 右上角可切换 **日/夜主题**（白天 = 扁平插画风；夜光 = 发光花草 + 玻璃铃音色）、静音、重置花园
- 手举得越高，音符越高（C 大调五声音阶，怎么捏都不难听）
- 没有摄像头：进入鼠标模式，按住拖动 = 开花，按住 Shift 拖动 = 长草，按住空格 = 放小蜜蜂，按住 S = 下雪

## 技术

- 纯静态页，原生 ES module，无构建、无 npm 依赖
- 手势识别：MediaPipe HandLandmarker（jsdelivr CDN ESM + 官方模型，浏览器本地推理），
  拇指尖-食指尖距离按手掌尺寸归一化 + 迟滞阈值判定捏合
- 张嘴识别：MediaPipe FaceLandmarker 的 jawOpen blendshape + 迟滞阈值，
  脸部模型后台加载，加载失败不影响捏合玩法
- 画面：Canvas 2D（植物生长动画、粒子、天空层），夜主题用 additive blending 发光
- 声音：WebAudio 振荡器合成（日 = 木琴拨弦，夜 = 非整数泛音玻璃铃 + 延迟回声）

## 运行

**在线体验：https://yausunkayyy.github.io/pinch-garden/**

摄像头需要安全上下文（HTTPS 或 localhost），直接双击 `index.html`（`file://`）
既开不了摄像头，ES module 也会被 CORS 拦住 —— 必须走 http/https。

本地开发：

```bash
python3 -m http.server 8800
# 打开 http://localhost:8800/
```

首次加载需联网拉取 MediaPipe 的 wasm 与模型（约 8MB），之后走浏览器缓存。

## 浏览器支持

Chrome / Edge / Safari 桌面版实测可用。需要允许摄像头权限；
手机浏览器可跑但前置摄像头视角较窄，捏合识别体感不如桌面。
