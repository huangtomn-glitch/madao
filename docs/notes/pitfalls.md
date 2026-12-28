# 踩坑

- **单帧必须可复现**：`window.renderFrame(t)` 是唯一入口，不要加 `requestAnimationFrame` 累积状态；否则拖进度条和渲染对不上。
- **抽帧慢/黑**：CDP 页面刚 `location.reload()` 时 `window.__ready` 可能还没置位，等 `__ready` 再调 `renderFrame`，否则拿到的是上一帧/空帧。
- **终景白杠**：井底段（5.8–9.4s）`scene.environmentIntensity` 要压到 0.22，否则平刀面把摄影棚柔光板映成一条白杠。改回 1.35 会复发。
- **井底推镜过头**：9.4s 相机再近就只剩刀尖；当前 `z -12.6→-8.6, fov 48→41`。
- **相机穿井壁**：6.0–9.5s 相机半径必须 < 16；9.5s 后才允许拉到 34。
- **俯冲糊地面**：4.6s 后 `target y` 要往 -10 走（看进深渊口），否则画面全是地面。
- **法阵出画**：11.0–12.2s `sealAim` 会把 target 抬到 y≈70 并外拉 16，别删。
- **刀尖糊成白块**：24.9s 要 `zEnd` 外退 1.1 且 `fov` 只降到 27，别回到 22。
- **DAG 新星错误**：`makeWrapGeometry` 里 `const T = turns || TURNS` 会撞 `THREE` 简写；变量名已改 `TT`。
- **缠绳读出单螺旋**：两组圈数相同会在背面互相遮挡；当前 14 圈 + 21 圈反向。
- **`write_file` 覆盖已有文件**会被拒；要么先 `read_file` 全文，要么用 `patch`。
