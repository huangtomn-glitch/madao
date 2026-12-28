# 文件地图

| 文件 | 一行 | 常改的点 |
|---|---|---|
| `index.html` | 入口 + 加载 + 播放器 HUD | 加载文案、按钮 `data-t`、键盘快捷键 |
| `src/main.js` | 场景装配、`renderFrame(t)`、灯光、后期 uniform、GSAP 时间线 | 灯光 `t` 条件、`uCrack/uGlow`、`environmentIntensity`、bloom kick、色差/曝光 |
| `src/cam.js` | `cameraAt(t)` 六段机位 | 每段 `if (t < X)` 的 pos/target/fov/roll |
| `src/blade.js` | `fieldState(t)`、`makeBladeBody()`（PBR）、`makeBladeField()`（InstancedMesh×1000）、`makeHilt()` | 材质、发光纹理、碎片 shader uniforms |
| `src/geo.js` | 五边形硬边刀身、护手/吞口/柄首/握柄/缠绳/碎片/丝绦 | 几何尺寸、法线拆分、缠绳圈数 |
| `src/pbrtex.js` | 2048×512 Voronoi 四联 PBR 贴图 | 颜色、粗糙度、凹槽、能量纹 |
| `src/altar.js` | 荒原、祭坛、70m 井壁、锁链、封印法阵 | 井壁亮度、裂缝发光、法阵线框 |
| `src/env.js` | 天空、远峰、云海、地面、断剑、石碑、灰烬 | 亮度上限、雾、几何造型 |
| `src/fx.js` | 光束、冲击环、闪电、长鞭光带、刀尖碎屑、背光晕 | alpha、时间窗 |
| `src/post.js` | EffectComposer 链 + 调色 pass | bloom 参数、暗角、颗粒、色差 |
| `src/audio.js` | Web Audio 程序化音效 + Convolver | 各时间点触发 |
| `render.mjs` | 逐帧渲染 → mp4 | FPS、CRF、输出名 |
| `audio_render.mjs` | 离线音频 → wav | 采样率、时长 |
| `cdp.mjs` | CDP 连接封装 | 端口 9334 |

## 关键时间点（抽帧必看）

6.3 / 7.8 / 8.8 / 9.4 / 12.0 / 14.4 / 17.6 / 22.3 / 23.4 / 27.6 / 31.0
