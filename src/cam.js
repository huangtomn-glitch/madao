// 摄影机时间线：6 大分镜的运镜（位置/朝向/FOV/滚转）
// 坐标系：深渊祭坛在原点，刀在原点上方（刀根 y=-1.2，刀尖 y=+1.2）。云海在 y≈-1000 以下？
// 前段（0-6）：荒原 y≈+40；6-9.5 下探井底 y≈+2；9.5-13.5 冲出井口 y≈+70 上空；13.5-17.5 高空 y≈+120；
// 17.5-21.5 合刀悬空 y≈+110；21.5-25 微距；25-32 远景 y≈+140。
import { smoothstep, lerp, easeInOut, easeOut, easeIn, clamp } from "./mdutil.js";

function kf(keys, t, fn){
  // keys: [{t, v:[...]}], 线性/缓动插值
  if (t <= keys[0].t) return keys[0].v.slice();
  if (t >= keys[keys.length-1].t) return keys[keys.length-1].v.slice();
  for (let i=0;i<keys.length-1;i++){
    const a=keys[i], b=keys[i+1];
    if (t>=a.t && t<=b.t){
      const u = (t-a.t)/(b.t-a.t);
      const e = (b.ease||easeInOut)(u);
      return a.v.map((x,k)=> lerp(x, b.v[k], e));
    }
  }
  return keys[keys.length-1].v.slice();
}

export function cameraAt(t){
  // 返回 { pos:[x,y,z], target:[x,y,z], fov, roll, dof:0..1, shake, fovKick }
  // ---------- 0–6.0：荒原贴地高速掠过 → 俯冲入祭坛 ----------
  if (t < 6.0){
    // 从远处（x=-90,z=-120）贴地（y≈1.2）冲向祭坛，镜头侧倾逐渐加大
    const u = t/6.0;
    const e = easeIn(u);                    // 加速
    const x = lerp(-34, 4, e);
    const z = lerp(-56, -12, e);
    let y = lerp(1.6, 5.5, e);
    let roll = lerp(0, -0.42, smoothstep(0.25, 0.95, u));   // Dutch tilt
    // 6.0 前俯冲
    let tgtY = 1.0;
    if (t > 4.6){
      const d = (t-4.6)/1.4;                // 0→1
      const ed = easeIn(d);
      y = lerp(y, 3.2, ed);
      roll = lerp(roll, -0.62, ed);
      tgtY = lerp(1.0, -10.0, ed);          // 视线扎进深渊口，而不是糊在地面上
    }
    const target = [0, tgtY, 0];
    return { pos:[x,y,z], target, fov: 78, roll, dof:0.15, shake: 0.35*(t<5?1:0.4), fovKick:0, phase:"graveyard" };
  }
  // ---------- 6.0–9.5：深渊石坛底部，微距缓慢推进 ----------
  if (t < 9.5){
    const u = (t-6.0)/3.5;
    const e = easeInOut(u);
    // 井内缓慢微距推进：镜头在井筒内部（半径 < 16）。刀从刃尖 y≈-56.1 到柄首 y≈-46.0，全长 ~10
    // 起始中景（能装下整刀）→ 逐渐推近到刀身中段（刃口高光与缝纹特写）
    const x = lerp(6.4, 3.6, e);
    const y = lerp(-51.9, -52.6, e);
    const z = lerp(-12.6, -8.6, e);
    return { pos:[x,y,z], target:[0.0, -52.4, 0.0], fov: lerp(48, 41, e), roll: lerp(-0.05,0.02,e), dof: 0.30, shake: 0.04, fovKick:0, phase:"well" };
  }
  // ---------- 9.5–13.5：刀解体 → 螺旋冲天，镜头贴碎片上升 ----------
  if (t < 13.5){
    const u = (t-9.5)/4.0;
    // 先停在井底看解体（9.5–10.1），然后随碎片急速上升（10.1–12.4），最后冲出井口（12.4–13.5）
    if (t < 10.15){
      const e = (t-9.5)/0.65;
      return { pos:[lerp(2.0,-2.0,e), lerp(-52.0,-51.0,e), lerp(-11,-9,e)], target:[0, -52.0, 0], fov: 50, roll:0.04, dof:0.4, shake:0.25, fovKick:0, phase:"well" };
    }
    const uu = (t-10.15)/3.35;
    const e = easeInOut(uu);
    const bladeY = lerp(-57, 120, smoothstep(9.4, 13.5, t));
    const ang = 0.45 + uu*1.5;
    // 井内（y<0）半径 ≤15，出井口后放大到 34
    const inWell = bladeY < 0;
    const rad = inWell ? lerp(9.0, 14.0, uu*3) : lerp(18.0, 34.0, clamp(uu*1.2-0.3, 0, 1));
    const x = Math.cos(ang)*rad;
    const z = Math.sin(ang)*rad;
    const y = inWell ? lerp(bladeY-4, bladeY+2, uu*3) : bladeY - 10 + (bladeY-0)*0.06;
    // 12.2 前后法阵在 y=72 浮现：把视线抬向法阵，让整圈封印落进画面
    const sealAim = smoothstep(11.0, 12.2, t);
    const tgtY = lerp(bladeY + 1, 70.0, sealAim);
    const radOut = inWell ? rad : rad + sealAim * 16.0;
    return {
      pos:[Math.cos(ang)*radOut, y + sealAim*4.0, Math.sin(ang)*radOut],
      target:[0, tgtY, 0], fov: lerp(60,72,e), roll: lerp(0.04, 0.4, e) * (1 - sealAim*0.7),
      dof:0.35, shake: 0.55, fovKick:0, phase:"rise"
    };
  }
  // ---------- 13.5–17.5：高空千刃风暴，仰拍/穿梭 ----------
  if (t < 17.5){
    const u = (t-13.5)/4.0;
    // 相机在 y≈100 附近，仰拍刀/云；13.5-14.8 仰拍风暴，14.8-16.1 横移看长鞭斩击，16.1-17.5 推进锁定风暴眼
    if (t < 15.0){
      const e = easeInOut(u/1.5);
      // 仰拍风暴眼：镜头贴到碎片群下方 15~20 米，大片碎刃掠过镜头上方
      return { pos:[lerp(9, 3, e), lerp(106, 111, e), lerp(19, 14, e)], target:[0, 123, 0], fov: 74, roll: lerp(0.2,0.08,e), dof:0.3, shake:0.4, fovKick:0, phase:"sky" };
    }
    if (t < 16.2){
      const e = easeInOut((t-15.0)/1.2);
      // 横移穿行长鞭下方，仰角更大（y 更低、target 更高）
      return { pos:[lerp(-10, 10, e), lerp(108, 106, e), lerp(17, 13, e)], target:[0, 128, 0], fov: lerp(76, 74, e), roll: lerp(0.14, -0.12, e), dof:0.3, shake:0.45, fovKick:0, phase:"sky" };
    }
    const e = easeInOut((t-16.2)/1.3);
    // 16.1 碎片最高点顿停 → 34 米外推进锁定风暴眼
    return { pos:[lerp(22, 13, e), lerp(102, 114, e), lerp(22, 15, e)], target:[0, 122, 0], fov: lerp(76, 64, e), roll: lerp(-0.22, 0.0, e), dof:0.3, shake:0.35, fovKick:0, phase:"sky" };
  }
  // ---------- 17.5–21.5：合刀爆发，横向强光，高速后撤 ----------
  if (t < 21.5){
    const u = (t-17.5)/4.0;
    const e = easeOut(clamp(u/0.55,0,1));        // 瞬间后撤
    const pz = lerp(8, 26, e);
    const py = lerp(118, 124, e);
    return { pos:[0.5, py, pz], target:[0, 120, 0], fov: lerp(52, 58, e), roll: Math.sin(u*6.0)*0.06*(1-u), dof:0.25, shake:1.0*Math.exp(-u*4.0), fovKick:1.0*Math.exp(-u*5.0), phase:"burst" };
  }
  // ---------- 21.5–25.0：微距巡礼（柄首 → 握柄 → 护手 → 刀身 → 刀尖） ----------
  if (t < 25.0){
    const u = (t-21.5)/3.5;
    // 刀水平横悬 y=120：柄首 x=-6.5，握柄 -6.4..-4.1，护手 -4，刀身 -3.9..+4，刀尖 +4
    // 全程贴在刀的正前方（z ≈ -1.3），fov 30 → 每段填满画面，中心 100% 锐利
    const x = lerp(-6.6, 3.2, easeInOut(u));
    const y = lerp(120.06, 120.02, u);
    const zEnd = easeInOut(Math.max(0, (u - 0.84) / 0.16));
    const z = lerp(-1.25, -1.5, u) - zEnd * 1.1 + Math.sin(u * 11.0) * 0.02;
    // 最后 0.5 秒把视线移到刀尖
    const lookTip = easeInOut(Math.max(0, (u - 0.84) / 0.16));
    const tgtX = lerp(x + 0.15, 4.0, lookTip);
    return {
      pos:[x, y, z],
      target:[tgtX, y, 0],
      fov: lerp(32, 27, lookTip),
      roll: lerp(-0.03, 0.03, u),
      dof: 0.6, shake: 0.035, fovKick: 0, phase: "macro",
    };
  }
  // ---------- 25.0–32.0：拉远，刀横悬于云海之上 ----------
  {
    const u = (t-25.0)/7.0;
    const e = easeInOut(clamp(u/0.75,0,1));
    const e2 = easeInOut(clamp((u-0.55)/0.45,0,1));   // 最后 3 秒继续拉远
    // 刀横悬 y=120（刀柄左 -4.4、刀尖右 +4）；镜头从微距快速退出后稳稳拉远
    // 终景：刀横悬（柄左、尖右），镜头从微距快速退出后稳稳拉远；最后 3 秒再远一档
    const z = lerp(8.4, 14.5, e) + e2*8.5;
    const y = lerp(116.6, 117.2, e) + e2*0.8;
    const x = lerp(0.9, 0.0, e);
    // 机位略高于刀，平视：刀悬在云海与远峰之间的天光里，轮廓不与地面叠色
    return { pos:[x, y, z], target:[0, 120.4, 0], fov: lerp(42, 40, e), roll: 0, dof: 0.30, shake: 0.04, fovKick:0, phase:"final" };
  }
}
