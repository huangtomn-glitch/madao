# 魔刀千刃 · 32s 程序化 CG 短片

纯前端代码生成的东方暗黑武侠玄幻 CG 短片：**Three.js + WebGL2 + GLSL Shader + GSAP**，
所有几何、贴图、PBR 材质、动画、特效与空间音效均由程序化代码生成，无 Blender、无外部 3D 模型。

> 32 秒 / 16:9 / 1920×1080 / 30fps

## 画面

- 暗黑法则：90% 环境保持墨黑、玄铁灰与冷靛青，电光紫 / 电芯白 / 青蓝只作点睛高光
- 刀身：手写 BufferGeometry 五边形单刃硬边网格（按面拆分法线）+ 2048×512 程序化 Voronoi PBR 四联贴图
  （map / roughnessMap / bumpMap / emissiveMap），MeshPhysicalMaterial metalness 0.94 / clearcoat 0.35
- 千刃：InstancedMesh × 1000 碎片，GPU 顶点着色器驱动 6 自由度轨迹、自旋、长鞭、坍缩与合刀
- 刀柄：八角刀镡（青蓝恶灵符文）、"柒"字吞口、交叉菱形缠绳握柄、多面柄首、暗紫丝绦
- 场景：荒原断剑阵 / 黑石碑 / 70m 深渊井壁与锁链 / 雷暴云海 / 玄武暗峰 / 封印法阵
- 后期：官方 EffectComposer + RenderPass + UnrealBloomPass + OutputPass + 调色 Pass，
  ACESFilmicToneMapping, SRGBColorSpace；仅在 9.5s / 17.5s 触发 0.3s 色差冲击
- 音效：Web Audio API 纯代码合成 + ConvolverNode 程序化卷积混响，与时间轴精确同步

## 分镜（32s）

| 时间 | 内容 |
|---|---|
| 0.0–6.0 | 神锻禁地 · 荒原贴地掠过 → 俯冲深渊祭坛 |
| 6.0–9.5 | 深渊死寂 · 魔刃苏醒（"柒"字点亮、Voronoi 魔气蔓延、锁链崩断） |
| 9.5–13.5 | 千刃解体 · 紫雷劈落 → 碎片龙卷冲天 → 撞碎封印法阵 |
| 13.5–17.5 | 散刃化鞭 · 百米碎刃长鞭 → 月牙斩击 → 风暴眼坍缩 |
| 17.5–21.5 | 合刀爆发 · 1000 片磁吸咬合 → 变形宽银幕强光 → 环形冲击波 |
| 21.5–25.0 | 极致微距巡礼 · 柄首 → 握柄 → 护手 → 刀身 → 刀尖 |
| 25.0–32.0 | 云海静悬 · 横悬终景，天地翻涌、魔刀静悬 |

## 运行

本地预览（需要浏览器支持 WebGL2）：

```bash
cd madao
python3 -m http.server 8899
# 打开 http://localhost:8899/index.html
```

渲染成片（需要带调试端口的 Chrome，默认 9334）：

```bash
node render.mjs video 30      # 逐帧渲染 → out/madao_silent.mp4
node audio_render.mjs         # 离线合成 → out/madao_audio.wav
ffmpeg -i out/madao_silent.mp4 -i out/madao_audio.wav \
  -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out/madao_1080p.mp4
```

## 目录

```
index.html          入口（生成器 + 播放器 UI）
src/main.js         场景装配、时间线、renderFrame、后期 uniform
src/blade.js        刀身 / 千刃 InstancedMesh / 刀柄装配
src/geo.js          五边形硬边刀身、护手、吞口、柄首、握柄、缠绳、碎片、丝绦
src/pbrtex.js       2048×512 程序化 Voronoi PBR 四联贴图
src/altar.js        荒原 / 祭坛 / 70m 深渊井壁 / 锁链 / 封印法阵
src/env.js          雷暴天空 / 玄武暗峰 / 云海 / 断剑荒原 / 黑石碑 / 尘埃
src/cam.js          六段分镜机位时间线
src/fx.js           光束 / 冲击环 / 闪电 / 长鞭光带 / 刀尖碎屑 / 背光晕
src/post.js         官方 EffectComposer + Bloom + OutputPass + 调色 Pass
src/audio.js        Web Audio 程序化音效（Convolver 混响）
src/glsl.js         Noise / FBM / Worley GLSL
render.mjs          逐帧渲染 + ffmpeg 合成
audio_render.mjs    离线渲染音频
```

## 依赖

- Three.js（vendor/ 内置，含 addons 后期 Pass）
- GSAP（vendor/gsap.min.js）
- Node.js + ffmpeg（仅离线渲染用）

## 文档

- `docs/prompts/` — 需求方给出的三段提示词原文（原始 32s 需求 / 6 项重构清单 / lookdev 规范），验收依据
- `docs/notes/` — 工程笔记（文件地图、踩坑、进度）
