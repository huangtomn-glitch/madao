// 魔刀千刃 · 主程序：场景装配、时间线、后期、播放器
import * as THREE from "../vendor/three.module.js";
import { NOISE } from "./glsl.js";
import { makeStormSky, makeMountains, makeCloudSea, makeGraveyard, makeAsh, makeTerrain } from "./env.js";
import { buildShards } from "./geo.js";
import { makeBladeField, makeBladeBody, makeHilt, fieldState, BLADE_LEN } from "./blade.js";
import { makeAltar, makeStoneCrackPlane } from "./altar.js";
import { cameraAt } from "./cam.js";
import { makePost } from "./post.js";
import { makeAnamorphicBar, makeShockRing, makeLightning, makeWhipRibbon, makeTipSparks, makeBackHalo } from "./fx.js";
import { Sound } from "./audio.js";
import { clamp, smoothstep, lerp } from "./mdutil.js";
const gsap = window.gsap;

const W = 1920, H = 1080;
const DURATION = 32.0;

let renderer, scene, camera, post, sound;
let sky, mountains, cloudSea, graveyard, ash, bladeField, bladeBody, hilt, altar, crackPlane, ward, terrain, whipRibbon, tipSparks;
let fxBar, fxRing, fxBolt1, fxBolt2, backHalo;
let gl;
let cloth = [];
let state = { t:0, playing:false, muted:false, last:0 };

// 雷击（闪电）事件表：时间 → 强度
const FLASHES = [
  { t:1.2, p:0.55 }, { t:3.0, p:0.7 }, { t:5.1, p:0.9 },
  { t:9.6, p:1.0 }, { t:9.75, p:0.6 }, { t:10.4, p:0.5 },
  { t:13.5, p:1.0 }, { t:13.62, p:0.7 }, { t:14.3, p:0.8 }, { t:15.2, p:0.7 },
  { t:17.5, p:0.85 }, { t:17.62, p:0.5 }, { t:18.2, p:0.45 }, { t:19.0, p:0.4 }, { t:20.1, p:0.35 },
  { t:25.0, p:0.3 }, { t:27.5, p:0.2 },
];
function flashAt(t){
  let f = 0;
  for (const e of FLASHES){
    const d = t - e.t;
    if (d >= 0 && d < 0.9){
      // 快速上冲 + 指数衰减 + 余震
      const k = d < 0.03 ? d/0.03 : Math.exp(-(d-0.03)*13.0);
      f = Math.max(f, e.p * k * (0.8 + 0.2*Math.sin(d*70)));
    }
  }
  return f;
}

const shards = buildShards(20261227);

window.init = async () => {
  window.__dbg = {};
  const canvas = document.getElementById("gl");
  renderer = new THREE.WebGLRenderer({ canvas, antialias:false, alpha:false, powerPreference:"high-performance", preserveDrawingBuffer:true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  gl = renderer.getContext();

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, W/H, 0.02, 12000);

  sky = makeStormSky(); scene.add(sky);
  // 环境贴图：程序化 Studio 棚（冷蓝顶光条 + 幽紫侧光带 + 银白锐边反射条）
  {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    // 暗底
    envScene.background = new THREE.Color(0x05070c);
    // 冷蓝顶光条（顶部大面片，略前倾）
    const topBar = new THREE.Mesh(new THREE.PlaneGeometry(40, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 5.5, 8.5), side: THREE.DoubleSide }));
    topBar.position.set(0, 18, 0); topBar.rotation.x = Math.PI/2; envScene.add(topBar);
    // 幽紫侧光带（右侧竖条）
    const sideBar = new THREE.Mesh(new THREE.PlaneGeometry(3, 24),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.7, 4.5), side: THREE.DoubleSide }));
    sideBar.position.set(16, 0, 0); sideBar.rotation.y = -Math.PI/2; envScene.add(sideBar);
    // 银白锐边反射条（左前细条，模拟金属锐边高光）
    const rimBar = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 30),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(7.0, 9.0, 13.0), side: THREE.DoubleSide }));
    rimBar.position.set(-14, 2, 10); rimBar.rotation.y = Math.PI*0.75; envScene.add(rimBar);
    // 背后冷蓝柔光
    // 侧前方小柔光卡：给正面朝镜头的金属面（柄首/护手）一点可反射的亮度
    const frontCard = new THREE.Mesh(new THREE.PlaneGeometry(8, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 3.6, 5.0), side: THREE.DoubleSide }));
    frontCard.position.set(-2, 2, -16); envScene.add(frontCard);
    const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(24, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.8, 1.8), side: THREE.DoubleSide }));
    backGlow.position.set(-8, 6, -16); backGlow.rotation.y = Math.PI; envScene.add(backGlow);
    const rt = pm.fromScene(envScene, 0.04, 1, 200);
    scene.environment = rt.texture;
    scene.environmentIntensity = 1.35;
  }
  mountains = makeMountains(); scene.add(mountains);
  cloudSea = makeCloudSea(); scene.add(cloudSea);
  graveyard = makeGraveyard(); scene.add(graveyard);
  ash = makeAsh(5000); scene.add(ash);
  terrain = makeTerrain(); scene.add(terrain.mesh);
  altar = makeAltar();
  scene.add(altar);
  if (altar.userData.seal) altar.userData.seal.position.set(0, 72, 0);
  scene.add(altar.userData.seal);

  fxBar = makeAnamorphicBar(); scene.add(fxBar.mesh);
  fxRing = makeShockRing(); scene.add(fxRing.mesh);
  fxBolt1 = makeLightning(); fxBolt1.mesh.position.set(-26, 190, 6); scene.add(fxBolt1.mesh);
  fxBolt2 = makeLightning(); fxBolt2.mesh.position.set(24, 190, 8); fxBolt2.mesh.scale.set(0.8,1.0,1.0); scene.add(fxBolt2.mesh);
  whipRibbon = makeWhipRibbon(); scene.add(whipRibbon.mesh);
  tipSparks = makeTipSparks(); scene.add(tipSparks.pts);
  backHalo = makeBackHalo(); scene.add(backHalo.mesh);
  crackPlane = makeStoneCrackPlane();
  crackPlane.position.set(0, -60.5, 0);
  scene.add(crackPlane);

  bladeField = makeBladeField(shards);
  scene.add(bladeField.mesh);
  bladeBody = makeBladeBody();
  scene.add(bladeBody.mesh);

  hilt = makeHilt();
  scene.add(hilt);

  // 高光点光源（随刀）
  const keyLight = new THREE.DirectionalLight(0x7f9fff, 2.0); keyLight.position.set(-0.4,0.6,-0.7);
  scene.add(keyLight);
  const fill = new THREE.HemisphereLight(0x223355, 0x08080c, 0.5); scene.add(fill);
  // 井底补光（微距段用）
  const wellLight = new THREE.PointLight(0x9a8cff, 0.0, 160, 1.1); wellLight.position.set(-3.0, -50.0, -8.0); scene.add(wellLight);
  const wellRim = new THREE.PointLight(0x6fd0ff, 0.0, 160, 1.1); wellRim.position.set(7.5, -55.0, 3.0); scene.add(wellRim);
  // 终景轮廓光：刀身下方冷青逆光，把暗铁刃口从暗云海里勾出来
  const rimLight = new THREE.PointLight(0x8fb8ff, 0.0, 60, 1.2); rimLight.position.set(1.0, 114.0, 4.0); scene.add(rimLight);
  window.__rimLight = rimLight;
  // 微距段补光：刀前上方冷白点光，照出柄首雕纹/握柄缠绳/护手符纹
  const macroFill = new THREE.PointLight(0xcfe0ff, 0.0, 40, 1.4); macroFill.position.set(-1.0, 122.6, -3.0); scene.add(macroFill);
  window.__macroFill = macroFill;
  window.__wellRim = wellRim;
  window.__wellLight = wellLight;
  window.__keyLight = keyLight;

  post = makePost(renderer, W, H);

  sound = new Sound();
  // 按钮
  bindUI();
  // 静态渲染一帧
  window.renderFrame(0);
  window.__scene = scene; window.__camera = camera; window.__renderer = renderer; window.__post = post; window.THREE = THREE;
  window.__bodyMat = bladeBody.mat;
  window.__debug = { sky, mountains, cloudSea, graveyard, terrain, altar, bladeField, bladeBody, hilt, gsapTimeline };
  renderer.setClearColor(0x04060b, 1);
  return "ok";
};

// ---------- 世界变换：刀整体在哪 ----------
// 刀中心位置随分镜变化
function bladeTransform(t){
  const M = new THREE.Matrix4();
  const pos = new THREE.Vector3(); const quat = new THREE.Quaternion(); const scale = new THREE.Vector3(1,1,1);
  let hiltVisible = false, hiltPos = new THREE.Vector3();
  if (t < 9.4){
    // 井底：刀竖直插在深渊底部石台（刀尖朝下，露在井口之下 70m 处仍是黑暗井壁环绕）
    pos.set(0.0, -57.0 + 4.0 + 0.9, 0.0);          // 刃尖没入石台，刀身 + 刀柄全在井底
    quat.setFromEuler(new THREE.Euler(0, 0, Math.PI)); // 刀尖朝下
  } else if (t < 13.5){
    pos.set(0.0, lerp(-57.0, 120.0, smoothstep(9.4, 13.5, t)), 0.0);
    quat.identity();
  } else if (t < 17.5){
    pos.set(0.0, 120.0, 0.0); quat.identity();
  } else if (t < 21.5){
    // 合刀：竖直悬空、刀尖朝下（绕 Z 转 180°）
    pos.set(0.0, 120.0, 0.0);
    quat.setFromEuler(new THREE.Euler(0,0,Math.PI));
  } else if (t < 25.0){
    // 微距段：水平横悬，刀柄朝左(-X) 刀尖朝右(+X) → 绕 Z 转 -90°
    pos.set(0.0, 120.0, 0.0);
    quat.setFromEuler(new THREE.Euler(0,0,-Math.PI/2));
  } else {
    // 25-32：缓慢旋转到水平（刀柄左、刀尖右），并有轻微悬浮
    const u = smoothstep(25.0, 27.2, t);
    const ang = lerp(-Math.PI/2, -Math.PI/2 - 0.18, u) + Math.sin(t*0.55)*0.012;
    pos.set(0.0, 120.0 + Math.sin(t*0.8)*0.06, 0.0);
    quat.setFromEuler(new THREE.Euler(Math.sin(t*0.4)*0.02, 0, ang));
  }
  M.compose(pos, quat, scale);
  hiltVisible = true;
  return { M, pos, quat, hiltVisible };
}


// ---------- GSAP 主时间轴：一次性注册关键帧，按绝对时间 seek → 任意帧可复现 ----------
let TL = null;
function buildTimeline(){
  const o = { emissive: 0.0, env: 1.35, clearcoat: 0.35, keyInt: 0.0, rimInt: 0.0, wake: 0.0 };
  const tl = gsap.timeline({ paused: true });
  tl.to(o, { keyInt: 1.0, rimInt: 1.0, duration: 1.2, ease: "power2.inOut" }, 5.8);
  tl.to(o, { wake: 1.0, duration: 1.6, ease: "power2.out" }, 6.8);
  tl.to(o, { emissive: 0.85, duration: 1.8, ease: "power3.out" }, 6.8);
  tl.to(o, { emissive: 3.4, duration: 0.5, ease: "power4.out" }, 9.45);
  tl.to(o, { emissive: 0.8, duration: 1.2, ease: "power2.inOut" }, 13.5);
  tl.to(o, { emissive: 2.8, duration: 0.08, ease: "power4.out" }, 17.5);
  tl.to(o, { emissive: 0.45, keyInt: 0.85, rimInt: 0.85, duration: 1.0, ease: "power2.inOut" }, 21.5);
  tl.to(o, { emissive: 0.30, keyInt: 0.55, rimInt: 0.55, duration: 2.0, ease: "power2.inOut" }, 25.0);
  tl.to(o, { env: 1.35, duration: 0.01 }, 0);
  tl.to(o, { env: 0.70, duration: 1.4, ease: "power2.inOut" }, 5.8);
  tl.to(o, { env: 1.35, duration: 1.0, ease: "power2.inOut" }, 19.5);
  tl.to(o, { env: 1.15, duration: 2.0, ease: "power1.inOut" }, 25.0);
  TL = { tl, o };
  return TL;
}
function gsapTimeline(t){
  if (!TL) buildTimeline();
  TL.tl.seek(Math.max(0, Math.min(DURATION, t)), false);
  return TL.o;
}

// ---------- 主渲染 ----------
window.renderFrame = (t) => {
  t = clamp(t, 0, DURATION);
  const cam = cameraAt(t);
  camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
  const tgt = new THREE.Vector3(cam.target[0], cam.target[1], cam.target[2]);
  camera.up.set(0,1,0);
  camera.lookAt(tgt);
  if (Math.abs(cam.roll) > 1e-4) camera.rotateZ(cam.roll);
  camera.fov = cam.fov + (cam.fovKick||0)*0.0;
  camera.aspect = W/H; camera.updateProjectionMatrix();

  const flash = flashAt(t);
  const fs = fieldState(t);
  const bt = bladeTransform(t);
  // 井底 6-9.5：压低环境反射强度，避免平刀面把摄影棚柔光板映成一条白杠；其余时间 1.35
  scene.environmentIntensity = (t>=5.8 && t<9.4) ? 0.22 : (t<9.8 ? 0.22 + (t-9.4)/0.4*1.13 : 1.35);

  // 环境更新
  sky.material.uniforms.uTime.value = t;
  sky.material.uniforms.uFlash.value = flash * 0.55;
  for (const m of cloudSea.userData.mats){ m.uniforms.uTime.value = t; m.uniforms.uFlash.value = flash * 0.6; }
  mountains.traverse(o=>{ if (o.material && o.material.uniforms){ o.material.uniforms.uTime.value = t; o.material.uniforms.uFlash.value = flash * 0.6; } });
  graveyard.userData.mats.forEach(m=>{ m.uniforms.uTime.value = t; m.uniforms.uFlash.value = flash; });
  ash.material.uniforms.uTime.value = t;

  // 所有场景物体常驻可见（不再靠隐藏规避遮挡）
  renderer.setClearColor(0x04060b, 1);
  // 井底补光：微距段（6-9.5）打开
  if (window.__keyLight) window.__keyLight.intensity = (t>=5.8 && t<9.8) ? 2.2 : 1.4;
  if (window.__wellLight) window.__wellLight.intensity = (t>=5.8 && t<9.8) ? 7.0 : 0.0;
  if (window.__wellRim) window.__wellRim.intensity = (t>=5.8 && t<9.8) ? 7.0 : 0.0;
  if (window.__rimLight) window.__rimLight.intensity = (t>=21.5) ? 26.0 : 0.0;
  if (window.__macroFill) window.__macroFill.intensity = (t>=21.5 && t<25.0) ? 30.0 : 0.0;
  // 祭坛/裂缝
  const glowA = clamp((t-6.6)/1.6,0,1);     // 石缝微弱紫光
  if (terrain){ terrain.mat.uniforms.uTime.value = t; terrain.mat.uniforms.uFlash.value = flash; terrain.mat.uniforms.uGlow.value = glowA; }
  if (cloudSea && cloudSea.userData.mats) for (const m of cloudSea.userData.mats){ m.uniforms.uTime.value = t; m.uniforms.uFlash.value = flash; }
  altar.userData.rockMat.uniforms.uTime.value = t;
  altar.userData.rockMat.uniforms.uFlash.value = flash;
  altar.userData.rockMat.uniforms.uGlow.value = glowA*0.8 + flash*0.4;
  altar.userData.chainMat.uniforms.uFlash.value = flash;
  crackPlane.material.uniforms.uTime.value = t;
  crackPlane.material.uniforms.uGlow.value = glowA * 0.45;
  // 封印法阵（12.2 出现 → 13.2 被撞碎）
  const sealOn = clamp((t-11.6)/0.8, 0, 1);
  const sealHit = clamp((t-12.9)/0.6, 0, 1);
  altar.userData.seal.visible = sealOn > 0.001;
  altar.userData.seal.traverse(o=>{ if (o.material && o.material.uniforms){ o.material.uniforms.uTime.value = t; o.material.uniforms.uAlpha.value = sealOn*(1-sealHit); o.material.uniforms.uHit.value = sealHit; } });

  // ---- 合刀爆发特效 ----
  {
    const d = t - 17.5;
    const barOn = (t >= 17.5 && t < 18.6) ? Math.exp(-Math.max(0,d)*4.5) : 0;
    fxBar.mesh.visible = barOn > 0.01;
    fxBar.mat.uniforms.uAlpha.value = barOn * 0.55;
    fxBar.mat.uniforms.uTime.value = t;
    fxBar.mesh.scale.set(1, 0.6 + barOn*1.4, 1);
    const ringOn = (t >= 17.5 && t < 20.6) ? Math.max(0, 1 - d/3.0) : 0;
    fxRing.mesh.visible = ringOn > 0.01;
    fxRing.mat.uniforms.uAlpha.value = ringOn * 0.6;
    fxRing.mat.uniforms.uR.value = d;
    const rr = 8 + d*46;
    fxRing.mesh.scale.set(rr, rr, 1);
    const boltOn = (t >= 17.5 && t < 19.6) ? Math.exp(-Math.max(0,d)*2.2) : 0;
    const flick = (Math.sin(t*90)>0 || Math.sin(t*37+2)>0.4) ? 1 : 0.25;
    fxBolt1.mesh.visible = fxBolt2.mesh.visible = boltOn > 0.02;
    fxBolt1.mat.uniforms.uAlpha.value = boltOn*flick;
    fxBolt2.mat.uniforms.uAlpha.value = boltOn*flick*0.8;
    fxBolt1.mat.uniforms.uTime.value = fxBolt2.mat.uniforms.uTime.value = t;
  }

  // 长鞭能量带 + 刀尖碎屑
  if (whipRibbon){
    const rm = whipRibbon.mat.uniforms;
    rm.uTime.value = t; rm.uWhipLen.value = 60.0; rm.uWhipYaw.value = 0;
    rm.uCrescent.value = fs.crescent;
    rm.uAlpha.value = (t>=13.25 && t<16.6) ? clamp((t-13.25)/0.4,0,1) * (1-clamp((t-15.9)/0.6,0,1)) : 0;
    whipRibbon.mesh.visible = rm.uAlpha.value > 0.005;
    whipRibbon.mesh.position.set(0, 120, 0);
  }
  if (tipSparks){
    const sm = tipSparks.mat.uniforms;
    sm.uTime.value = t;
    sm.uAlpha.value = (t>=25.0) ? clamp((t-25.0)/1.2,0,1) : 0;
    tipSparks.pts.visible = t>=25.0;
    // 刀尖世界位置（刀水平朝 +X，刀中心 0,120；刀尖在 +X 4.0）
    const tipOff = new THREE.Vector3(BLADE_LEN/2, 0, 0).applyQuaternion(bt.quat).add(bt.pos);
    sm.uTip.value.copy(tipOff);
  }
  // 终景背光晕：25s 后淡入 0.55（极轻，只为托出刀的剪影）
  if (backHalo){
    const ha = (t >= 24.6) ? clamp((t - 24.6) / 1.4, 0, 1) * 0.55 : 0.0;
    backHalo.mat.uniforms.uAlpha.value = ha;
    backHalo.mat.uniforms.uTime.value = t;
    backHalo.mesh.visible = ha > 0.002;
  }
  // 千刃着色器 uniform
  const bu = bladeField.mat.uniforms;
  bu.uTime.value = t; bu.uT.value = t;
  bu.uExplode.value = fs.explode; bu.uCloud.value = fs.cloud; bu.uWhip.value = fs.whip;
  bu.uCrescent.value = fs.crescent; bu.uCollapse.value = fs.collapse; bu.uAssemble.value = fs.assemble;
  bu.uFlash.value = flash;
  bu.uKeyInt.value = (t>=5.8 && t<9.8) ? 1.0 : 0.0;
  bu.uRimInt.value = (t>=5.8 && t<9.8) ? 1.0 : 0.0;
  bu.uBase.value.copy(bt.M);
  // 散开时世界中心 = 刀中心位置（碎片聚在刀附近、随刀上升）
  bu.uCenter.value.set(0, bt.pos.y, 0);
  // 微距段：6.8 前几乎无光，6.8→9 逐渐点亮脉络，9.4 全亮
  let crack = (t < 6.8 ? 0.02 : clamp((t-6.8)/1.6, 0, 1)*0.7) + (t>9.4?0.5:0);
  if (t>=21.5 && t<25.0) crack = 0.45;   // 微距：缝隙里微弱呼吸
  if (t>=25.0) crack = 0.35;
  if (t>=16.1 && t<17.45) crack *= 0.55;
  bu.uCrack.value = crack;
  let glow = clamp((t-9.4)/0.5,0,1)*0.9 + (t>17.5?0.4:0);
  if (t>=21.5) glow = 0.5;
  if (t>=17.5 && t<19.0) glow = 0.35;
  // 坍缩回归段（16.1–17.45）：收掉刃口发光，让黑铁刃面在合刀前保持暗铁质感
  if (t>=16.1 && t<17.45) glow *= 0.35;
  bu.uGlow.value = glow;
  bu.uSeam.value = (0.55 + 0.45*Math.sin(t*2.0)) * (t>=21.5?0.5:1.0);
  bu.uSpin.value = t*0.9;
  bu.uWhipYaw.value = 0;
  bu.uWhipArc.value = fs.crescent;

  // ---- GSAP 驱动的 PBR 刀身参数（emissiveIntensity 呼吸/唤醒）；uniforms 同步供后期调用 ----
  const gs = gsapTimeline(t);
  const bmat = bladeBody.mat;
  bmat.emissiveIntensity = gs.emissive;
  bmat.envMapIntensity = gs.env;
  bmat.clearcoat = gs.clearcoat;
  if (bladeBody.uniforms) {
    bladeBody.uniforms.uTime.value = t;
    bladeBody.uniforms.uKeyInt.value = gs.keyInt;
    bladeBody.uniforms.uRimInt.value = gs.rimInt;
    bladeBody.uniforms.uCrack.value = bu.uCrack.value;
    bladeBody.uniforms.uGlow.value = bu.uGlow.value;
    bladeBody.uniforms.uSeam.value = bu.uSeam.value;
  }
  // 护手符文 / 吞口“柒”字 的激活亮度
  {
    const gd = hilt.userData;
    const act = clamp((t - 6.8) / 0.9, 0, 1);
    const pulse = 0.75 + 0.25 * Math.sin(t * 3.0);
    gd.qiMat.opacity = 0.25 + 0.75 * act * pulse;
    gd.runeMat.opacity = (0.12 + 0.88 * clamp((t - 7.1) / 0.8, 0, 1)) * (0.7 + 0.3 * pulse);
    if (t >= 25.0) { gd.runeMat.opacity *= 0.55; gd.qiMat.opacity *= 0.8; }
  }

  // 刀身本体（聚合态真实网格）与碎片场（散开态）切换
  const agg = Math.max(1 - fs.explode * (1 - fs.collapse), fs.assemble);
  bladeBody.mesh.visible = agg > 0.5;
  bladeField.mesh.visible = agg <= 0.5;
  // bladeBody 位于刀几何中心（y∈[-4,4]），直接用刀中心而非刀根
  {
    bladeBody.mesh.position.copy(bt.pos);
    bladeBody.mesh.quaternion.copy(bt.quat);
    const bu2 = bladeBody.uniforms;
    bu2.uTime.value = t;
    bu2.uFlash.value = flash;
    bu2.uCrack.value = bu.uCrack.value;
    bu2.uGlow.value = bu.uGlow.value;
    bu2.uSeam.value = bu.uSeam.value;
    bu2.uKeyInt.value = bu.uKeyInt.value;
    bu2.uRimInt.value = bu.uRimInt.value;
    bu2.uKeyPos.value.copy(bu.uKeyPos.value);
    bu2.uKeyCol.value.copy(bu.uKeyCol.value);
    bu2.uRimPos.value.copy(bu.uRimPos.value);
    bu2.uRimCol.value.copy(bu.uRimCol.value);
  }
  // hilt 全程挂载（0-9.4 井底插刀时可见、17.5-32 悬空可见）
  hilt.visible = true;
  {
    const root = new THREE.Vector3(0, -BLADE_LEN/2, 0).applyQuaternion(bt.quat).add(bt.pos);
    hilt.position.copy(root);
    hilt.quaternion.copy(bt.quat);
    const tas = hilt.userData.tassel;
    const p = tas.geometry.attributes.position;
    for (let i=0;i<p.count;i++){
      const y = p.getY(i);
      p.setX(i, Math.sin(y*9.0 + t*7.0)*0.05*Math.abs(y));
      p.setZ(i, Math.cos(y*7.0 + t*5.5)*0.04*Math.abs(y));
    }
    p.needsUpdate = true;
  }

  // 摄像机抖动
  if (cam.shake > 0.001){
    const s = cam.shake;
    camera.position.x += (Math.sin(t*97.0)+Math.sin(t*57.0))*0.012*s;
    camera.position.y += (Math.sin(t*83.0+1.3)+Math.sin(t*61.0))*0.012*s;
    camera.rotateZ(Math.sin(t*71.0)*0.004*s);
  }
  // 相机 fov 冲击（17.5 爆发瞬间）
  if (cam.fovKick > 0.001) camera.fov += cam.fovKick*3.0;
  camera.updateProjectionMatrix();

  // ---- 官方后期链路：RenderPass → UnrealBloomPass → OutputPass → 最终调色 ----
  post.setScene(scene, camera);
  // 动态 Bloom：爆发/雷击瞬间略强，微距与终景收一点
  const bloomKick = (t >= 9.5 && t < 9.8) ? 1.35 : ((t >= 17.5 && t < 17.9) ? 1.5 : 1.0);
  // 微距刀尖段（24.4-25.0）把 Bloom 收一点，避免刀尖纯白溢出
  const tipCalm = (t >= 24.3 && t < 25.0) ? 0.55 : 1.0;
  const calm = ((t >= 25.0) ? 0.8 : 1.0) * tipCalm;
  post.bloom.strength = 0.65 * bloomKick * calm;
  const fu = post.mFinal.uniforms;
  fu.uTime.value = t;
  fu.uFlash.value = (flash * (t>=17.5 && t<17.8 ? 0.28 : 0.0)) + (t>=25.0&&t<25.2?0.2:0.0)
    + (t>=9.5 && t<9.95 ? 0.45*Math.exp(-(t-9.5)*9.0) : 0.0);
  // 色差：默认 0，仅在 9.5s 雷击与 17.5s 合刀瞬间各触发 0.3s
  const chromaKick = (t>=9.5 && t<9.8) ? (1-(t-9.5)/0.3) : ((t>=17.5 && t<17.8) ? (1-(t-17.5)/0.3) : 0);
  fu.uChroma.value = chromaKick * 0.9;
  fu.uVignette.value = 0.45;
  fu.uGrain.value = 0.03;
  fu.uExposure.value = (t < 9.5 ? 1.35 : (t >= 25.0 ? 1.15 : 1.0)) * (t>=17.5 && t<17.95 ? 0.9 : 1.0);
  post.render();

  // ---- 更新音频（连续层） ----
  if (sound && sound.ok) sound.update(t, 0, cam);

  // 记录
  window.__lastT = t;
  return "ok";
};

// ---------- UI ----------
let ui = {};
function bindUI(){
  const $ = (id)=>document.getElementById(id);
  ui.play = $("btn-play"); ui.mute = $("btn-mute"); ui.seek = $("seek"); ui.time = $("time");
  ui.secs = [...document.querySelectorAll(".sec")];
  ui.fs = $("btn-fs"); ui.hud = $("hud");
  ui.play.onclick = ()=> togglePlay();
  ui.mute.onclick = ()=>{ state.muted = !state.muted; if (sound) sound.setMuted(state.muted); ui.mute.textContent = state.muted ? "🔇" : "🔊"; ui.mute.classList.toggle("active", state.muted); };
  ui.seek.oninput = ()=>{ state.t = Number(ui.seek.value); window.renderFrame(state.t); syncUI(); };
  ui.secs.forEach(b=> b.onclick = ()=> seekTo(Number(b.dataset.t)));
  ui.fs.onclick = ()=>{
    const el = document.getElementById("stage");
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen && el.requestFullscreen();
  };
  // 全屏状态同步按钮高亮
  document.addEventListener("fullscreenchange", ()=> ui.fs.classList.toggle("active", !!document.fullscreenElement));
  // 快捷键：空格 播放/暂停 · M 静音 · F 全屏 · H 隐藏界面
  window.addEventListener("keydown", (e)=>{
    if (e.code === "Space"){ e.preventDefault(); togglePlay(); }
    else if (e.code === "KeyM"){ e.preventDefault(); ui.mute.click(); }
    else if (e.code === "KeyF"){ e.preventDefault(); ui.fs.click(); }
    else if (e.code === "KeyH"){ e.preventDefault(); ui.hud.classList.toggle("hide"); }
  });
  // 同步进度条
  setInterval(()=>{ if (state.playing){ syncUI(); } }, 50);
}
// 进度条 / 时间 / 章节高亮 统一刷新
const SECTION_T = [0, 6, 9.5, 13.5, 17.5, 21.5, 25, 32];
function syncUI(){
  if (!ui.seek) return;
  if (document.activeElement !== ui.seek) ui.seek.value = state.t;
  ui.time.textContent = state.t.toFixed(2) + "s";
  // 当前章节高亮
  let cur = 0;
  for (let i=0;i<SECTION_T.length-1;i++) if (state.t >= SECTION_T[i]) cur = i;
  ui.secs.forEach((b,i)=> b.classList.toggle("active", i === cur));
}
async function togglePlay(){
  if (!sound.ok) { await sound.init(); }
  state.playing = !state.playing;
  document.getElementById("btn-play").textContent = state.playing ? "⏸" : "▶";
  document.getElementById("btn-play").classList.toggle("active", state.playing);
  if (state.playing){
    state.last = performance.now();
    requestAnimationFrame(tick);
  }
}
function seekTo(t){
  state.t = t;
  syncUI();
  window.renderFrame(t);
}
function tick(now){
  if (!state.playing) return;
  const dt = Math.min((now - state.last)/1000, 0.1);
  state.last = now;
  state.t += dt;
  if (state.t > DURATION) state.t = 0;
  window.renderFrame(state.t);
  requestAnimationFrame(tick);
}
window.seekTo = seekTo;
window.togglePlay = togglePlay;
