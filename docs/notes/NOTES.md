# 魔刀千刃 · 工程笔记

## 现状（2026-12-28）

- 成片：32.00s / 1920×1080 / 30fps，产物在 `out/`（帧序列与 mp4 已 gitignore）。
- 源：`src/` 12 个模块共 ~2.7k 行；无构建、无测试，只有一个 `validate.mjs`。
- 运行方式：本机 Chrome（`--remote-debugging-port=9334`）跑 `index.html`，CDP 调 `window.renderFrame(t)`。

## 关键时间点（抽帧必看）

6.3 / 7.8 / 8.8 / 9.4 / 12.0 / 14.4 / 17.6 / 22.3 / 23.4 / 27.6 / 31.0

## 常用命令

```bash
cd ~/agent-lab/madao
node validate.mjs                 # 碎片几何自检
node shot.mjs 6.3 8.8 14.4        # CDP 截图 → shots/
node render.mjs video 30          # 需要 9334 上有 Chrome
node audio_render.mjs
```

## 详见

- 文件地图：`docs/notes/map.md`
- 踩坑：`docs/notes/pitfalls.md`
- 进度：`docs/notes/progress.md`
