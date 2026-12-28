// 魔刀千刃：
//  - 聚合态：真实单刃刀身 Mesh（makeBladeBodyGeometry）+ Voronoi 碎裂裂纹 shader
//  - 散开态：1000 片薄菱形碎片 InstancedMesh（vertex shader 全 GPU 轨迹）
//  - 护手/吞口/握柄/柄首/丝绦
import * as THREE from "../vendor/three.module.js";
import { makeShardGeometry, buildShards, makeGuardGeometry, makeGuardPlateGeometry, makePommelGeometry, makeBladeBodyGeometry, makeGripGeometry, makeWrapGeometry, BLADE_LEN } from "./geo.js";
import { makeBladePBR } from "./pbrtex.js";
import { NOISE } from "./glsl.js";

export { BLADE_LEN };

// ---------- 形态参数 ----------
export function fieldState(t){
  const cl = (v)=>Math.max(0,Math.min(1,v));
  // 18 秒后（合刀完成）explode 归零 → 聚合态刀身网格接管
  const afterAssemble = cl((t-17.50)/0.06);
  return {
    explode: cl((t-9.42)/0.60) * (1 - afterAssemble),
    cloud:   cl((t-9.95)/1.25) * (1 - afterAssemble),
    whip:    cl((t-12.95)/1.25) * (1 - afterAssemble),
    crescent:cl((t-14.30)/1.30) * (1 - cl((t-15.95)/0.7)),
    collapse:cl((t-16.10)/1.40) * (1 - afterAssemble),
    assemble:cl((t-17.50)/0.04) * (1 - cl((t-17.62)/0.08)),
    form: t<13.3?0 : (t<15.6?1 : (t<17.5?2 : 3)),
  };
}

// =====================================================================
// 聚合态刀身：真实五边形单刃硬边网格 + 2K 程序化 PBR 四联贴图（MeshPhysicalMaterial）
// =====================================================================
export function makeBladeBody(){
  const geo = makeBladeBodyGeometry();
  const tex = makeBladePBR(20261227);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    roughnessMap: tex.roughnessMap,
    roughness: 1.0,                 // roughnessMap × roughness：0.22–0.38（贴图里已含）
    metalness: 0.94,
    bumpMap: tex.bumpMap,
    bumpScale: 0.04,
    emissiveMap: tex.emissiveMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.35,
  });
  // uniforms 兼容层：主程序按同名键写入
  const uniforms = {
    uTime: { value: 0 }, uFlash: { value: 0 }, uCrack: { value: 0 }, uGlow: { value: 0 },
    uSeam: { value: 0 }, uCrackAmp: { value: 1.0 },
    uKeyPos: { value: new THREE.Vector3(-2, -53, -8) }, uKeyCol: { value: new THREE.Color(0.55, 0.50, 1.0) }, uKeyInt: { value: 0.0 },
    uRimPos: { value: new THREE.Vector3(4, -55, 5) }, uRimCol: { value: new THREE.Color(0.55, 0.80, 1.0) }, uRimInt: { value: 0.0 },
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat, uniforms, tex };
}

// =====================================================================
// 千刃碎片字段（InstancedMesh）
// =====================================================================
export function makeBladeField(shards){
  const N = shards.N;
  const g = makeShardGeometry();
  const mk = (arr,n)=> new THREE.InstancedBufferAttribute(arr, n);
  const aPos=new Float32Array(N*3), aSize=new Float32Array(N*3), aAxis=new Float32Array(N*3), aOrb=new Float32Array(N*3);
  for (let i=0;i<N;i++){
    aPos[i*3]=shards.cx[i]; aPos[i*3+1]=shards.cy[i]-0.5; aPos[i*3+2]=0;
    aSize[i*3]=shards.sx[i]; aSize[i*3+1]=shards.sy[i]; aSize[i*3+2]=shards.sz[i];
    aAxis[i*3]=shards.ax[i]; aAxis[i*3+1]=shards.ay[i]; aAxis[i*3+2]=shards.az[i];
    aOrb[i*3]=shards.ox[i]; aOrb[i*3+1]=shards.oy[i]; aOrb[i*3+2]=shards.oz[i];
  }
  g.setAttribute("aPos", mk(aPos,3));
  g.setAttribute("aSize", mk(aSize,3));
  g.setAttribute("aAxis", mk(aAxis,3));
  g.setAttribute("aOrb", mk(aOrb,3));
  g.setAttribute("aSpin", mk(shards.spin,1));
  g.setAttribute("aPh", mk(shards.ph,1));
  g.setAttribute("aWv", mk(shards.wv,1));

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime:{value:0}, uT:{value:0},
      uExplode:{value:0}, uCloud:{value:0}, uWhip:{value:0}, uCrescent:{value:0}, uCollapse:{value:0}, uAssemble:{value:0},
      uFlash:{value:0}, uCrack:{value:0}, uGlow:{value:0}, uSeam:{value:0},
      uKeyPos:{value:new THREE.Vector3(-2,-53,-8)}, uKeyCol:{value:new THREE.Color(0.55,0.50,1.0)}, uKeyInt:{value:0.0},
      uRimPos:{value:new THREE.Vector3(4,-55,5)}, uRimCol:{value:new THREE.Color(0.55,0.80,1.0)}, uRimInt:{value:0.0},
      uBase:{value:new THREE.Matrix4()},
      uCenter:{value:new THREE.Vector3()},
      uBladeLen:{value:BLADE_LEN},
      uWhipLen:{value:60.0},
      uWhipYaw:{value:0},
      uWhipArc:{value:0},
      uSpin:{value:0},
      uBurst:{value:0},
    },
    vertexShader: /* glsl */`
      attribute vec3 aPos; attribute vec3 aSize; attribute vec3 aAxis; attribute vec3 aOrb;
      attribute float aSpin; attribute float aPh; attribute float aWv;
      uniform float uTime, uT, uExplode, uCloud, uWhip, uCrescent, uCollapse, uAssemble;
      uniform float uBladeLen, uWhipLen, uWhipYaw, uWhipArc, uSpin, uBurst;
      uniform mat4 uBase; uniform vec3 uCenter;
      varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vSeed; varying float vCres;

      mat3 axisRot(vec3 ax, float ang){
        float c=cos(ang), s=sin(ang), t=1.0-c;
        return mat3(t*ax.x*ax.x+c, t*ax.x*ax.y-s*ax.z, t*ax.x*ax.z+s*ax.y,
                    t*ax.x*ax.y+s*ax.z, t*ax.y*ax.y+c, t*ax.y*ax.z-s*ax.x,
                    t*ax.x*ax.z-s*ax.y, t*ax.y*ax.z+s*ax.x, t*ax.z*ax.z+c);
      }
      float ease(float x){ x=clamp(x,0.0,1.0); return x*x*(3.0-2.0*x); }

      void main(){
        vec3 lp = position * aSize * vec3(uBladeLen*2.2, uBladeLen*2.2, uBladeLen*2.2);
        vec3 agg = aPos * uBladeLen;

        // 云团态
        vec3 orb = aOrb * uBladeLen * 3.2;
        float sp = uSpin + aPh*2.0;
        float cs=cos(sp), ss=sin(sp);
        orb = vec3(orb.x*cs - orb.z*ss, orb.y*1.25, orb.x*ss + orb.z*cs);

        // 长鞭态
        vec3 whip;
        {
          float s = aWv;
          float x = (s - 0.5) * uWhipLen;
          float arc = sin(s*3.14159) * (0.55 + 0.35*uWhipArc);
          float y = arc * 4.0 - 1.5*s;
          float rr = 0.5 + 2.4*aPh * (1.0 - 0.4*s);
          float a2 = aPh*6.283 + uT*2.4;
          whip = vec3(x, y + sin(a2)*rr, sin(a2*0.8)*rr);
          float cy=cos(uWhipYaw), sy=sin(uWhipYaw);
          whip = vec3(whip.x*cy + whip.z*sy, whip.y, -whip.x*sy + whip.z*cy);
        }
        float kCres = ease(uCrescent);
        if (kCres > 0.0) {
          float sx2 = kCres * 3.2;
          lp.x *= 1.0 + sx2 * 0.9;
          lp.y *= 1.0 - kCres * 0.5;
        }
        whip.y += kCres * 9.0 * sin(aWv*3.14159);
        whip.z += kCres * 1.2 * sin(aWv*3.14159*2.0);

        float kCl = ease(uCloud), kWp = ease(uWhip), kCo = ease(uCollapse);
        vec3 rel = mix(agg, orb, kCl);
        rel = mix(rel, whip, kWp);
        rel = mix(rel, agg, kCo);

        // 自旋：只在散开时
        float spinAmt = uExplode * (1.0 - kCo*0.8) * (1.0 - uAssemble);
        float aggTilt = (1.0 - uExplode) * 0.016;
        mat3 R = axisRot(normalize(aAxis+1e-6), spinAmt * aSpin * 2.2 + aggTilt * (aPh - 0.5));
        vec3 v = R * lp;

        // ---- 世界位置 ----
        vec3 aggW = (uBase * vec4(agg + v, 1.0)).xyz;
        vec3 scatterW = uCenter + rel + v;
        vec3 wp = mix(aggW, scatterW, uExplode);
        wp = mix(wp, (uBase * vec4(agg + v, 1.0)).xyz, ease(uCollapse));
        wp = mix(wp, (uBase * vec4(agg + v, 1.0)).xyz, uAssemble);

        // ---- 法线：聚合态用 uBase 的旋转矩阵变换；散开态用 R ----
        // 关键修复：mat3(uBase) 保证横悬/倒竖时高光与掠射角轮廓光正确
        mat3 baseRot = mat3(uBase);
        vec3 nObj = normalize(R * normal);
        vec3 nWorld = normalize(mix(baseRot * nObj, normalize(nObj), uExplode));
        // 散开态（explode=1）用 R 旋转后的法线；聚合态（explode=0）用 baseRot
        nWorld = normalize(mix(baseRot * normalize(normal), normalize(R * normal), uExplode));

        vW = wp; vN = nWorld; vL = position; vSeed = aPh;
        vCres = kCres * (0.35 + 0.65 * sin(aWv * 3.14159));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime, uFlash, uCrack, uGlow, uSeam;
      uniform vec3 uKeyPos, uKeyCol; uniform float uKeyInt;
      uniform vec3 uRimPos, uRimCol; uniform float uRimInt;
      varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vSeed; varying float vCres;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        vec3 Ldir = normalize(vec3(-0.35, 0.55, -0.75));
        float ndl = max(dot(n, Ldir), 0.0);
        vec3 keyL = normalize(uKeyPos - vW);
        float keyNdl = max(dot(n, keyL), 0.0);
        vec3 rimL = normalize(uRimPos - vW);
        float rimNdl = max(dot(n, rimL), 0.0);
        float rim = pow(1.0 - max(dot(n, V), 0.0), 2.5) * rimNdl;
        float faceZ = smoothstep(0.5, 0.9, abs(n.z));
        float forge = vn3(vW*2.4 + vSeed*17.0)*0.55 + vn3(vW*9.0)*0.45;
        float rough = mix(0.55, 0.30, faceZ) + 0.18*vn3(vW*5.0 + vSeed*3.0);
        vec3 metal = vec3(0.052,0.058,0.074) * (0.6 + 0.8*forge);
        vec3 col = metal * (0.30 + 1.75*ndl) + metal * 3.4 * keyNdl * uKeyInt * uKeyCol;
        col += vec3(0.5,0.62,0.85) * rim * uRimInt * 1.6;
        vec3 H = normalize(Ldir + V);
        float specBroad = pow(max(dot(n,H),0.0), 18.0);
        float specSharp = pow(max(dot(n,H),0.0), 110.0);
        col += vec3(0.30,0.38,0.55) * specBroad * 0.12 * (1.0 - rough*0.5);
        col += vec3(0.70,0.80,1.0) * specSharp * 0.55 * faceZ;
        vec3 Rf = reflect(-V, n);
        float sky = smoothstep(-0.25, 0.85, Rf.y);
        col += vec3(0.045,0.06,0.095) * sky * (0.6 + 0.5*forge) * faceZ;
        float brush = pow(vn3(vec3(vW.x*4.0, vW.y*70.0, vW.z*4.0)), 3.0);
        col += vec3(0.18,0.22,0.30) * brush * 0.10 * faceZ;
        // 碎片边缘暗缝
        float edge = max(abs(vL.x), abs(vL.y));
        float seam = smoothstep(0.90, 0.998, edge);
        col *= 1.0 - seam * 0.55;
        float ridge = vn3(vW*1.6 + vSeed*11.0);
        float vein = pow(smoothstep(0.80, 0.985, ridge), 7.0);
        float pulse = 0.55 + 0.45*sin(uTime*1.8 + vSeed*6.2831);
        vec3 mag = mix(vec3(0.16,0.01,0.42), vec3(0.62,0.26,0.95), vein) * pulse;
        col += mag * vein * uCrack * 0.85;
        col += vec3(0.45,0.10,0.85) * seam * uSeam * 0.55;
        float edgeGlow = smoothstep(0.42, 0.50, vL.x);
        col += vec3(0.55,0.75,1.0) * edgeGlow * uGlow * 0.35;
        col += vec3(0.28,0.26,0.62) * uFlash * (0.12 + 0.88*ndl) * 0.18;
        col += vec3(0.65, 0.42, 1.0) * vCres * 1.1 * (0.6 + 0.4*sin(uTime*9.0 + vSeed*20.0));
        // 解体瞬间：碎片边缘被紫电点亮（爆发可读性）
        float burstGlow = smoothstep(9.4, 9.7, uTime) * (1.0 - smoothstep(10.0, 10.9, uTime));
        col += vec3(0.55, 0.35, 1.0) * burstGlow * (0.25 + 0.75 * edgeGlow) * 0.55;
        col += vec3(0.75, 0.65, 1.0) * burstGlow * pow(max(dot(n, V), 0.0), 6.0) * 0.45;
        col += vec3(0.95, 0.85, 1.2) * pow(vCres, 6.0) * 1.2;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.InstancedMesh(g, mat, N);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  for (let i=0;i<N;i++) mesh.setMatrixAt(i, m);
  mesh.instanceMatrix.needsUpdate = true;
  return { mesh, mat, N };
}

// =====================================================================
// 护手 / 吞口 / 握柄 / 柄首 / 丝绦
// =====================================================================
// 护手发光纹（青蓝恶灵纹）——用 canvas 画程序化回纹贴图
function makeRuneTexture(){
  const S = 512;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d");
  x.fillStyle = "#000"; x.fillRect(0,0,S,S);
  // 八边形回纹：沿外圈一圈折线
  x.strokeStyle = "#5fe3ff"; x.lineWidth = 5; x.shadowColor = "#5fe3ff"; x.shadowBlur = 12;
  const cx = S/2, cy = S/2, R = S*0.40;
  x.beginPath();
  for (let k=0;k<32;k++){
    const a = k/32*Math.PI*2 - Math.PI/2;
    const rr = (k%2===0) ? R : R*0.84;
    const px = cx + Math.cos(a)*rr, py = cy + Math.sin(a)*rr;
    k===0 ? x.moveTo(px,py) : x.lineTo(px,py);
  }
  x.closePath(); x.stroke();
  // 内圈回纹（方折）
  x.lineWidth = 4;
  x.beginPath();
  for (let k=0;k<24;k++){
    const a0 = k/24*Math.PI*2, a1 = (k+0.5)/24*Math.PI*2;
    const r0 = S*0.26, r1 = S*0.30;
    x.moveTo(cx+Math.cos(a0)*r0, cy+Math.sin(a0)*r0);
    x.lineTo(cx+Math.cos(a0)*r1, cy+Math.sin(a0)*r1);
    x.lineTo(cx+Math.cos(a1)*r1, cy+Math.sin(a1)*r1);
  }
  x.stroke();
  // 中央核心（放射符）
  x.lineWidth = 6; x.beginPath();
  for (let k=0;k<8;k++){
    const a = k/8*Math.PI*2;
    x.moveTo(cx + Math.cos(a)*S*0.10, cy + Math.sin(a)*S*0.10);
    x.lineTo(cx + Math.cos(a)*S*0.20, cy + Math.sin(a)*S*0.20);
  }
  x.stroke();
  x.fillStyle = "#8fefff";
  x.beginPath(); x.arc(cx, cy, S*0.055, 0, Math.PI*2); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// "柒" 字暗徽贴图（吞口上）
function makeQiTexture(){
  const S = 256;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d");
  x.fillStyle = "#000"; x.fillRect(0,0,S,S);
  x.fillStyle = "#7fe6ff";
  x.font = "bold 190px 'STKaiti','Kaiti SC','Songti SC',serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  x.shadowColor = "#7fe6ff"; x.shadowBlur = 18;
  x.fillText("柒", S/2, S/2 + 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeHilt(){
  const group = new THREE.Group();
  const iron = new THREE.MeshPhysicalMaterial({
    color: 0x10131a, metalness: 0.94, roughness: 0.30,
    clearcoat: 0.30, clearcoatRoughness: 0.25, envMapIntensity: 2.6,
  });

  // ---- 护手：实心八角 × 双层倒角（无穿通孔） ----
  const guard = new THREE.Mesh(makeGuardGeometry(), iron);
  guard.position.y = 0;
  const plate = new THREE.Mesh(makeGuardPlateGeometry(), iron);
  plate.position.y = 0.0; plate.scale.set(1, 1, 1.0);
  guard.add(plate);
  // 护手正反面发光恶灵纹（贴在护手表面，Additive 叠加，极细）
  const runeTex = makeRuneTexture();
  const runeMat = new THREE.MeshBasicMaterial({
    map: runeTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
    color: new THREE.Color(0x2fa8d8), opacity: 0.0,
  });
  const runeGeo = new THREE.PlaneGeometry(0.70, 0.66);
  const runeF = new THREE.Mesh(runeGeo, runeMat); runeF.position.set(0, 0, 0.096); runeF.renderOrder = 12;
  const runeB = new THREE.Mesh(runeGeo, runeMat); runeB.position.set(0, 0, -0.096); runeB.rotation.y = Math.PI; runeB.renderOrder = 12;
  guard.add(runeF, runeB);

  // ---- 吞口（鎺）：梯形暗铁套环，紧密咬合护手与刀根 ----
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.245, 0.42, 4, 1, false), iron);
  throat.rotation.y = Math.PI / 4;
  throat.scale.set(0.72, 1.0, 1.0);
  throat.position.y = 0.30;
  // “柒”字古篆暗徽（正面贴片）
  const qiTex = makeQiTexture();
  const qiMat = new THREE.MeshBasicMaterial({
    map: qiTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, color: new THREE.Color(0x7fe6ff), opacity: 0.0,
  });
  const qi = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), qiMat);
  qi.position.set(0, 0.30, 0.176); qi.renderOrder = 13;
  group.add(qi);

  // ---- 握柄：椭圆截面 0.24×0.34、长 2.15，暗黑磨损皮革 ----
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0a0b0e, metalness: 0.25, roughness: 0.78, envMapIntensity: 1.0,
  });
  const grip = new THREE.Mesh(makeGripGeometry(), gripMat);
  grip.position.y = -1.24;                       // 从护手向下

  // ---- 14 组交叉菱形立体缠绳（柄卷） ----
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0x11141c, metalness: 0.55, roughness: 0.52, envMapIntensity: 1.3,
  });
  const wrap = new THREE.Mesh(makeWrapGeometry(), wrapMat);
  wrap.position.y = -1.24;

  // ---- 柄首：重铁多面雕纹（八角双锥 + 环箍） ----
  const pommel = new THREE.Mesh(makePommelGeometry(), iron);
  pommel.position.y = -2.50;
  // 柄首朝向略偏转：微距下能同时看到侧面与锥面多面棱线（正对镜头只剩一块黑板）
  pommel.rotation.y = 0.6; pommel.rotation.x = 0.25;

  // ---- 丝绦：暗紫黑破损布条，顶点随风摆动 ----
  const tasselGeo = new THREE.PlaneGeometry(0.11, 1.0, 1, 18);
  tasselGeo.translate(0, -0.5, 0);
  const tasselMat = new THREE.MeshStandardMaterial({
    color: 0x150a24, metalness: 0.05, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.8,
  });
  const tassel = new THREE.Mesh(tasselGeo, tasselMat);
  tassel.position.set(0.02, -2.66, 0.0);

  group.add(guard, throat, grip, wrap, pommel, tassel);
  group.userData = { guard, plate, throat, grip, wrap, pommel, tassel, runeMat, qiMat, runeF, runeB };
  return group;
}
