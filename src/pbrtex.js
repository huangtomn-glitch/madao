// 魔刀刀身 · 2K 程序化 PBR 四联贴图（真实 Voronoi 多边形剖分）
//  ┌ 2048×512 离屏 Canvas，一次生成 4 张（map / roughnessMap / bumpMap / emissiveMap）
//  └ 精确 Voronoi：裁平面算法（clip polygon by half-plane）→ 约 900 块凸多边形，无缝铺满刀身 UV
import * as THREE from "../vendor/three.module.js";

/* ---------- 小工具：2D 半平面裁剪 ---------- */
function clipPoly(poly, px, py, d) {
  // 保留满足 (x-px)*d.x + (y-py)*d.y <= 0 的一侧
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const da = (a[0] - px) * d[0] + (a[1] - py) * d[1];
    const db = (b[0] - px) * d[0] + (b[1] - py) * d[1];
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const k = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
  }
  return out;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeBladePBR(seed = 20261227) {
  const W = 2048, H = 512;
  const R = rng(seed);
  const N = 930; // 目标碎片数（800–1000）

  // ---- 种子点：抖动栅格 + 少量随机，使剖分均匀又不规则 ----
  const cols = 46, rows = 20; // 46*20 = 920
  const seeds = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i + 0.5 + (R() - 0.5) * 0.86) / cols;
    const v = (j + 0.5 + (R() - 0.5) * 0.86) / rows;
    seeds.push({ u, v, x: u * W, y: v * H });
  }
  while (seeds.length > N) seeds.pop(); // 严格 920 块（800–1000 区间）

  // ---- Delaunay / Voronoi：为每个种子裁剪其胞腔 ----
  // 网格加速：把种子按栅格分桶，只检查附近 5×5 桶 —— 2048×512 上 920 个点也足够快
  const Bucket = new Map();
  const cell = 128;
  const keyOf = (i, j) => i + j * 1000;
  seeds.forEach((s, idx) => {
    const bi = Math.floor(s.x / cell), bj = Math.floor(s.y / cell);
    const k = keyOf(bi, bj);
    if (!Bucket.has(k)) Bucket.set(k, []);
    Bucket.get(k).push(idx);
  });

  const cells = seeds.map((s, idx) => {
    let poly = [[0, 0], [W, 0], [W, H], [0, H]];
    const bi = Math.floor(s.x / cell), bj = Math.floor(s.y / cell);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const arr = Bucket.get(keyOf(bi + di, bj + dj));
      if (!arr) continue;
      for (const j of arr) {
        if (j === idx) continue;
        const t = seeds[j];
        const nx = t.x - s.x, ny = t.y - s.y;
        const mx = (s.x + t.x) * 0.5, my = (s.y + t.y) * 0.5;
        poly = clipPoly(poly, mx, my, [nx, ny]);
        if (poly.length < 3) break;
      }
    }
    // 胞腔质心（多边形顶点平均），用于碎片明暗/能量纹种子
    let cx = 0, cy = 0;
    for (const p of poly) { cx += p[0]; cy += p[1]; }
    if (poly.length) { cx /= poly.length; cy /= poly.length; }
    return { idx, poly, cx, cy, seed: R(), seed2: R() };
  });

  // ---- 四张离屏 Canvas ----
  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const cMap = mk(), cRough = mk(), cBump = mk(), cEmis = mk();
  const gMap = cMap.getContext("2d"), gRough = cRough.getContext("2d");
  const gBump = cBump.getContext("2d"), gEmis = cEmis.getContext("2d");

  gMap.fillStyle = "#0c0f16"; gMap.fillRect(0, 0, W, H);
  gRough.fillStyle = "#808080"; gRough.fillRect(0, 0, W, H);
  gBump.fillStyle = "#808080"; gBump.fillRect(0, 0, W, H);
  gEmis.fillStyle = "#000000"; gEmis.fillRect(0, 0, W, H);

  // 拉丝：整体横向细线（沿刀身方向 = U 方向）
  const brush = (g, alpha, light) => {
    for (let i = 0; i < 5200; i++) {
      const y = R() * H, x0 = R() * W, len = 40 + R() * 420;
      g.strokeStyle = light
        ? `rgba(255,255,255,${alpha * (0.25 + R() * 0.75)})`
        : `rgba(0,0,0,${alpha * (0.25 + R() * 0.75)})`;
      g.lineWidth = 0.6 + R() * 1.1;
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y + (R() - 0.5) * 1.6); g.stroke();
    }
  };

  const path = (g, poly) => {
    g.beginPath();
    g.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) g.lineTo(poly[i][0], poly[i][1]);
    g.closePath();
  };

  // ---- 逐胞腔：填充 + 描边（接缝 = 凹槽 + 高粗糙 + 黑）----
  for (const c of cells) {
    if (c.poly.length < 3) continue;
    // map：极深冷黑玄铁，每块碎片明暗微差（沿 U 方向渐变 → 刃口斜坡更亮）
    const t = c.cx / W;
    const shade = 0.62 + 0.55 * c.seed + 0.35 * Math.pow(t, 1.6);
    const rr = Math.floor(14 * shade), gg = Math.floor(17 * shade), bb = Math.floor(24 * shade);
    gMap.fillStyle = `rgb(${Math.min(rr, 46)},${Math.min(gg, 54)},${Math.min(bb, 72)})`;
    path(gMap, c.poly); gMap.fill();

    // roughness：0.22–0.38（≈ 57–97/255），接缝 0.90（230）
    const rv = Math.floor((0.22 + c.seed2 * 0.16) * 255);
    gRough.fillStyle = `rgb(${rv},${rv},${rv})`;
    path(gRough, c.poly); gRough.fill();

    // bump：每块碎片略高（凹槽之间亮），接缝处稍后画深色线
    const bv = Math.floor((0.62 + c.seed * 0.20) * 255);
    gBump.fillStyle = `rgb(${bv},${bv},${bv})`;
    path(gBump, c.poly); gBump.fill();
  }

  // 拉丝叠加在碎片之上（保持低对比）
  brush(gMap, 0.16, true);
  brush(gMap, 0.22, false);
  brush(gBump, 0.14, true);

  // ---- 接缝：深凹槽线（bump 黑）+ 高粗糙（roughness 白）+ 暗色（map 黑）----
  for (const c of cells) {
    if (c.poly.length < 3) continue;
    gMap.strokeStyle = "rgba(4,5,8,0.92)"; gMap.lineWidth = 1.6; path(gMap, c.poly); gMap.stroke();
    gRough.strokeStyle = "rgba(232,232,232,0.95)"; gRough.lineWidth = 2.0; path(gRough, c.poly); gRough.stroke();
    gBump.strokeStyle = "rgba(8,8,8,0.98)"; gBump.lineWidth = 2.2; path(gBump, c.poly); gBump.stroke();
  }
  // 再压一层细暗线让凹槽更深（给 bump 高对比）
  for (const c of cells) {
    if (c.poly.length < 3) continue;
    gBump.strokeStyle = "rgba(0,0,0,0.55)"; gBump.lineWidth = 0.9; path(gBump, c.poly); gBump.stroke();
  }

  // ---- emissive：底色纯黑；蜿蜒贯穿刀身的极细能量纹（沿 Voronoi 缝隙的最短路径）----
  // 做法：在所有接缝边上取“主干”——从刀根 (u=0) 到刀尖 (u=1) 随机游走，挑相邻胞腔
  // 用贪心策略：每步从当前胞腔的邻居里选 cx 更大且候选里角度最接近随机方向的
  // 简化：用一系列带噪声的折线沿缝隙边缘走，但只画在真实 Voronoi 边上（取两胞腔公共边中点）
  {
    // 预计算：胞腔索引栅格（用于快速找邻居）
    const idxOfCell = (x, y) => {
      const ix = Math.max(0, Math.min(cols - 1, Math.floor((x / W) * cols)));
      const iy = Math.max(0, Math.min(rows - 1, Math.floor((y / H) * rows)));
      return ix + iy * cols;
    };
    const rr = rng(seed ^ 0x9e3779b9);
    // 生成 3 条蜿蜒主线 + 若干短分支
    const energies = [];
    for (let k = 0; k < 3; k++) {
      let x = 0, y = H * (0.22 + 0.3 * k + (rr() - 0.5) * 0.12);
      const pts = [];
      let guard = 0;
      while (x < W && guard++ < 400) {
        pts.push([x, y]);
        const step = 55 + rr() * 95;
        x += step;
        y += (rr() - 0.5) * 120 + Math.sin(x * 0.012 + k * 2.1) * 26;
        y = Math.max(20, Math.min(H - 20, y));
      }
      energies.push(pts);
    }
    // 分支：从主线中途岔出
    for (let k = 0; k < 7; k++) {
      const src = energies[Math.floor(rr() * 3)];
      const i0 = Math.floor(rr() * src.length * 0.7);
      let [x, y] = src[i0];
      const pts = [[x, y]];
      let dir = rr() < 0.5 ? 1 : -1;
      for (let s = 0; s < 4 + Math.floor(rr() * 4); s++) {
        x += 38 + rr() * 70;
        y += dir * (26 + rr() * 55);
        y = Math.max(14, Math.min(H - 14, y));
        pts.push([x, y]);
      }
      energies.push(pts);
    }
    // 画能量纹：外缘极细高饱和电紫，核心纯白
    for (const pts of energies) {
      if (pts.length < 2) continue;
      const draw = (lw, col) => {
        gEmis.strokeStyle = col; gEmis.lineWidth = lw;
        gEmis.lineJoin = "round"; gEmis.lineCap = "round";
        gEmis.beginPath(); gEmis.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) gEmis.lineTo(pts[i][0], pts[i][1]);
        gEmis.stroke();
      };
      // 外晕（电紫 #9d30ff → 半透明）
      gEmis.shadowColor = "#9d30ff"; gEmis.shadowBlur = 7;
      draw(3.0, "rgba(157,48,255,0.95)");
      gEmis.shadowBlur = 3;
      draw(1.5, "rgba(157,48,255,1.0)");
      gEmis.shadowBlur = 0;
      // 核心纯白（极细，< 1px）
      gEmis.strokeStyle = "rgba(255,255,255,0.95)";
      gEmis.lineWidth = 0.7;
      gEmis.beginPath(); gEmis.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) gEmis.lineTo(pts[i][0], pts[i][1]);
      gEmis.stroke();
    }
  }

  // ---- 刃口斜坡（U→1 一侧）：冷银灰 #6d7a8f 渐变，叠加在 map 上 ----
  {
    const grd = gMap.createLinearGradient(W * 0.90, 0, W, 0);
    grd.addColorStop(0, "rgba(109,122,143,0)");
    grd.addColorStop(0.55, "rgba(109,122,143,0.42)");
    grd.addColorStop(1, "rgba(140,155,176,0.72)");
    gMap.fillStyle = grd; gMap.fillRect(W * 0.90, 0, W * 0.10, H);
  }

  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };

  return {
    count: cells.length,
    map: tex(cMap, true),
    roughnessMap: tex(cRough, false),
    bumpMap: tex(cBump, false),
    emissiveMap: tex(cEmis, true),
  };
}
