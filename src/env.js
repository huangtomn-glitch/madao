// 环境：乌云穹顶、雷暴天、玄武暗峰、云海、残剑荒冢、石碑、灰烬
import * as THREE from "../vendor/three.module.js";
import { NOISE } from "./glsl.js";
import { makeRng } from "./prng.js";

// ---------- 1. 天空穹顶：FBM 雷暴乌云 + 紫色裂口雷光 ----------
export function makeStormSky(){
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime:{value:0}, uFlash:{value:0}, uFlashDir:{value:new THREE.Vector3(0,0.35,-1).normalize()}, uT:{value:0} },
    vertexShader:`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * viewMatrix * vec4(position+vec3(0.0),1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader:`
      uniform float uTime, uFlash, uT; uniform vec3 uFlashDir; varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        // 天空底色：极暗墨蓝到青黑
        vec3 zen = vec3(0.012, 0.017, 0.030);
        vec3 hor = vec3(0.040, 0.050, 0.075);
        vec3 col = mix(hor, zen, smoothstep(-0.05, 0.55, h));
        // 乌云层：把方向压成平面再取 fbm，双层动画
        vec2 uv = d.xz / max(h + 0.22, 0.07);
        float t = uTime;
        float c1 = fbm2(uv*0.60 + vec2(t*0.011, t*0.004));
        float c2 = fbm2(uv*1.35 + vec2(9.3 - t*0.017, 4.1 + t*0.006) + c1*0.9);
        float c3 = fbm2(uv*3.10 + vec2(-t*0.02, 2.7) + c2*0.6);
        float mass = c1*0.55 + c2*0.32 + c3*0.18;
        mass = smoothstep(0.34, 0.72, mass);
        // 云顶受天光（冷青）照亮的边缘
        float rim = smoothstep(0.40,0.62,mass) * (1.0-smoothstep(0.60,0.80,mass));
        vec3 cloudDark = vec3(0.018,0.021,0.030);
        vec3 cloudLit  = vec3(0.075,0.088,0.115);
        vec3 cloud = mix(cloudDark, cloudLit, rim*0.9);
        // 云中不祥的紫红裂隙（魔气渗透）
        float vein = pow(1.0 - abs(vn2(uv*0.9+vec2(t*0.02,1.7))*2.0-1.0), 6.0);
        cloud += vec3(0.32,0.06,0.55) * vein * 0.10 * smoothstep(0.0,0.4,h);
        float cover = mass * smoothstep(-0.02, 0.18, h);
        col = mix(col, cloud, cover*0.96);
        // 雷光：沿某方向暴亮（闪电时）
        float fd = max(dot(d, normalize(uFlashDir)), 0.0);
        col += vec3(0.55,0.50,1.0) * pow(fd, 6.0) * uFlash * 0.22;
        col += vec3(0.55,0.50,1.0) * pow(fd, 2.0) * uFlash * 0.10;
        // 云被雷光照亮的体积感
        col += vec3(0.25,0.22,0.55) * uFlash * cover * 0.22;
        // 地平线以下：黑
        col = mix(col, vec3(0.008,0.010,0.014), smoothstep(0.0,-0.12,h));
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 32), mat);
  m.frustumCulled=false; m.renderOrder=-20;
  m.material.uniforms.uTime.value=0;
  return m;
}

// ---------- 2. 玄武暗峰：程序化锯齿山脉（单层多边形网格） ----------
export function makeMountains(){
  const rng = makeRng(777);
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime:{value:0}, uFlash:{value:0}, uFog:{value:new THREE.Color(0x0a0d14)} },
    side: THREE.DoubleSide,
    vertexShader:`
      attribute float aH; varying vec3 vW; varying vec3 vN; varying float vH;
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0);
        vW = wp.xyz; vN = normalize(mat3(modelMatrix)*normal); vH = aH;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader:`
      uniform float uTime, uFlash; uniform vec3 uFog; varying vec3 vW; varying vec3 vN; varying float vH;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        vec3 col = vec3(0.016,0.020,0.032);
        // 山体受天光（冷青）由顶向下渐暗
        float up = max(n.y,0.0);
        float light = 0.5 + 0.5*dot(n, normalize(vec3(-0.55,0.35,-0.75)));
        col += vec3(0.032,0.042,0.066) * light * smoothstep(0.0,0.9,vH);
        // 岩面噪声
        float rock = fbm3(vW*0.02);
        col *= 0.55 + 0.9*rock;
        // 雷光侧照
        col += vec3(0.35,0.32,0.65) * uFlash * pow(max(dot(n, normalize(vec3(0.4,0.5,-0.8))),0.0), 3.0) * 0.8;
        // 山脚雾
        float fog = smoothstep(0.0, 0.65, vH);
        col = mix(vec3(0.012,0.016,0.028), col, fog);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  // 环形山脉：围绕世界中心的一圈锯齿轮廓
  function ridge(radius, height, segs, jag, yBase, seed){
    const r = makeRng(seed);
    const pos=[]; const idx=[]; const aH=[];
    const rows=24;
    for(let i=0;i<=segs;i++){
      const a=i/segs*Math.PI*2;
      const jagged = (0.35 + 0.65*Math.pow(r(),0.7));
      const peak = height*(0.55 + 0.45*Math.sin(a*3.0+seed)*0.5);
      for(let j=0;j<=rows;j++){
        const t=j/rows;                    // 0 底部 → 1 山脊
        const rr = radius*(1.0 - 0.10*t) ;
        const y = yBase + t*t*height*jagged;
        const x = Math.cos(a)*rr + Math.sin(t*9.0+a*7.0)*jag*(1-t)*0.0;
        const z = Math.sin(a)*rr;
        pos.push(x,y,z); aH.push(t);
      }
    }
    for(let i=0;i<segs;i++)for(let j=0;j<rows;j++){
      const a=i*(rows+1)+j, b=a+rows+1, c=a+1, d=b+1;
      idx.push(a,c,b, b,c,d);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("aH", new THREE.Float32BufferAttribute(aH,1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  for (let k=0;k<4;k++){
    const g = ridge(2600 + k*1100, 330 + k*110, 140, 0, -30 - k*40, 11+k*7);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    group.add(m);
  }
  return group;
}

// ---------- 3. 云海：多层水平板 + 体积感 ----------
export function makeCloudSea(){
  const group = new THREE.Group();
  const mats=[];
  const layers = [
    { y:-30, s:0.030, speed:0.030, bright:1.00, scale:1.0 },
    { y:-70, s:0.021, speed:0.021, bright:0.88, scale:1.6 },
    { y:-150, s:0.014, speed:0.014, bright:0.76, scale:2.4 },
    { y:-260, s:0.010, speed:0.009, bright:0.64, scale:3.4 },
    { y:-420, s:0.007, speed:0.006, bright:0.52, scale:4.8 },
  ];
  for (const L of layers){
    const mat = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{ uTime:{value:0}, uY:{value:L.y}, uFlash:{value:0}, uBright:{value:L.bright}, uScale:{value:L.s}, uSpeed:{value:L.speed}, uSize:{value:L.scale} },
      vertexShader:`varying vec2 vUv; varying vec3 vW;
        void main(){ vUv = uv; vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader:`
        uniform float uTime, uFlash, uBright, uScale, uSpeed, uY; varying vec2 vUv; varying vec3 vW;
        ${NOISE}
        void main(){
          vec2 p = (vW.xz) * uScale;
          float t = uTime * uSpeed;
          float c1 = fbm2(p*0.55 + vec2(t, t*0.35));
          float c2 = fbm2(p*1.5 + vec2(-t*1.4, 2.9) + c1*1.1);
          float worley = worley3(vec3(p*1.8, t*0.5));
          float mass = c1*0.55 + c2*0.35 + (1.0-worley)*0.25;
          mass = smoothstep(0.30, 0.80, mass);
          float lit = smoothstep(0.30,0.60,mass)*(1.0-smoothstep(0.62,0.9,mass));
          // 压暗：上限不超过 0.14
          vec3 dark = vec3(0.018,0.024,0.038);
          vec3 mid  = vec3(0.050,0.062,0.085);
          vec3 hi   = vec3(0.105,0.120,0.140);
          vec3 col = mix(dark, mid, lit);
          col = mix(col, hi, smoothstep(0.75,0.97,c2)*0.55);
          col += vec3(0.10,0.09,0.22)*uFlash*0.16*lit;
          col *= uBright;
          col = min(col, vec3(0.14));
          float al = mass*0.92;
          gl_FragColor = vec4(col, al);
        }`
    });
    // 尺度放大 4 倍（平面 ×4）
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(36000*L.scale, 36000*L.scale, 1, 1), mat);
    plane.rotation.x = -Math.PI/2;
    plane.position.y = L.y;
    plane.frustumCulled = false;
    plane.renderOrder = 5;
    mats.push(mat);
    group.add(plane);
  }
  group.userData.mats = mats;
  return group;
}

// ---------- 3.5 荒原地形：真实起伏网格（中心挖半径 22 的深渊口） ----------
export function makeTerrain(){
  const rng = makeRng(9182);
  const R = 260, SEG = 220, HOLE = 22;
  const pos = [], idx = [], uv = [];
  // 极坐标网格（避开中心圆口）
  const rings = 96, sectors = 160;
  for (let ri=0; ri<=rings; ri++){
    const t = ri/rings;
    const r = HOLE + (R-HOLE) * Math.pow(t, 1.35);
    for (let si=0; si<=sectors; si++){
      const a = si/sectors*Math.PI*2;
      const x = Math.cos(a)*r, z = Math.sin(a)*r;
      // 起伏：大波 + 小噪
      const h = 0.55*Math.sin(x*0.08)*Math.cos(z*0.07)
              + 0.30*Math.sin(x*0.19+1.3)*Math.sin(z*0.17+0.4)
              + Math.max(0, 1.6*Math.pow(t, 3)) * (Math.sin(x*0.05)*Math.cos(z*0.06));
      const y = h - 0.25 + (t<0.06 ? (0.06-t)*8 : 0);  // 井口边缘略微抬高
      pos.push(x, y, z);
      uv.push(x*0.05, z*0.05);
    }
  }
  const STRIDE = sectors+1;
  for (let ri=0; ri<rings; ri++) for (let si=0; si<sectors; si++){
    const a = ri*STRIDE + si, b = a+1, c = a+STRIDE, d = c+1;
    idx.push(a,c,b, b,c,d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    uniforms:{ uTime:{value:0}, uFlash:{value:0}, uFog:{value:new THREE.Color(0x0a0d14)}, uGlow:{value:0} },
    vertexShader:`varying vec3 vW; varying vec3 vN;
      void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader:`
      uniform float uTime, uFlash, uGlow; uniform vec3 uFog; varying vec3 vW; varying vec3 vN;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        float ndl = max(dot(n, normalize(vec3(-0.35, 0.55, -0.75))), 0.0);
        float rock = fbm3(vW*0.35);
        float fine = vn3(vW*2.4);
        // 亮度 0.015-0.05 区间
        vec3 base = mix(vec3(0.015,0.017,0.024), vec3(0.050,0.055,0.070), rock*0.7 + fine*0.3);
        vec3 col = base * (0.35 + 1.1*ndl);
        // 雷光
        col += vec3(0.10,0.09,0.22) * uFlash * (0.2+0.8*ndl) * 0.5;
        // 井口边缘的紫色微光（裂缝渗出）
        float r = length(vW.xz);
        float rim = smoothstep(46.0, 24.0, r) * smoothstep(18.0, 22.0, r);
        col += vec3(0.30,0.06,0.70) * rim * uGlow * 0.6;
        // 指数雾融进远山
        float d = length(vW.xz);
        float fogF = 1.0 - exp(-d * 0.0018);
        col = mix(col, uFog*1.6, clamp(fogF,0.0,1.0));
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// ---------- 4. 残剑荒冢 / 石碑（实例化） ----------
export function makeGraveyard(){
  const rng = makeRng(424242);
  const group = new THREE.Group();
  // 共享材质：玄铁
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime:{value:0}, uFlash:{value:0}, uFogColor:{value:new THREE.Color(0x0a0d14)} },
    vertexShader:`
      attribute float aSeed; varying vec3 vW; varying vec3 vN; varying float vSeed; varying float vH;
      void main(){
        vec4 wp = instanceMatrix * vec4(position,1.0);
        wp = modelMatrix * wp;
        vW = wp.xyz; vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); vSeed = aSeed; vH = position.y*0.5+0.5;
        gl_Position = projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader:`
      uniform float uTime, uFlash; uniform vec3 uFogColor; varying vec3 vW; varying vec3 vN; varying float vSeed; varying float vH;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        // 粗糙玄铁：低反射，带锈蚀与泥沙
        float ndl = max(dot(n, normalize(vec3(-0.4,0.6,-0.7))), 0.0);
        vec3 base = vec3(0.026,0.029,0.038);
        float rust = fbm3(vW*3.0 + vSeed*7.0);
        base = mix(base, vec3(0.055,0.035,0.022), smoothstep(0.55,0.8,rust)*0.7);
        vec3 col = base*(0.35 + 1.1*ndl);
        // 天光反射
        vec3 H = normalize(normalize(vec3(-0.4,0.6,-0.7)) + V);
        float spec = pow(max(dot(n,H),0.0), 24.0);
        col += vec3(0.5,0.6,0.8)*spec*0.16;
        // 雷光
        col += vec3(0.4,0.36,0.7)*uFlash*pow(max(dot(n, normalize(vec3(0.4,0.5,-0.8))),0.0),2.0)*0.4;
        // 地下暗角
        col *= 0.35 + 0.65*smoothstep(0.0,0.5,vH);
        float dist = length(vW - cameraPosition);
        float fog = smoothstep(50.0, 900.0, dist);
        col = mix(col, uFogColor, fog);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  // 残剑：细长单刃刀片 + 残护手（让荒原上的不是“钉子”而是断刀）
  const bladeGeo = new THREE.BoxGeometry(0.16, 2.6, 0.03, 1, 5, 1);
  bladeGeo.translate(0, 1.3, 0);
  {
    const p = bladeGeo.attributes.position;
    for (let i=0;i<p.count;i++){
      const y = p.getY(i);
      // 顶部收尖（刃尖）+ 中部开始向一侧偏刃
      if (y > 1.9){ p.setX(i, p.getX(i)*0.12 + 0.03); }
      // 一侧开刃：让截面变成不对称楔形（宽面朝 -X）
      if (p.getX(i) < -0.02) p.setZ(i, p.getZ(i)*0.35);
    }
    p.needsUpdate=true; bladeGeo.computeVertexNormals();
  }
  // 护手（小横档）+ 柄首残块，作为第二个 instance 组会太贵 —— 改成合并到 bladeGeo 里：
  {
    const hw = new THREE.BoxGeometry(0.62, 0.07, 0.10, 1, 1, 1);
    hw.translate(0, 0.16, 0);
    const hw2 = new THREE.BoxGeometry(0.14, 0.34, 0.10, 1, 1, 1);
    hw2.translate(0, -0.05, 0);
    // 手动合并（简单数组拼接）
    const geos = [bladeGeo, hw, hw2];
    const pos=[], nor=[], idx=[];
    let off = 0;
    for (const g of geos){
      const gp = g.attributes.position, gn = g.attributes.normal, gi = g.index;
      for (let i=0;i<gp.count;i++){ pos.push(gp.getX(i), gp.getY(i), gp.getZ(i)); nor.push(gn.getX(i), gn.getY(i), gn.getZ(i)); }
      for (let i=0;i<gi.count;i++) idx.push(gi.getX(i)+off);
      off += gp.count;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
    mg.setAttribute("normal", new THREE.Float32BufferAttribute(nor,3));
    mg.setIndex(idx);
    mg.computeVertexNormals();
    // 让落地的是“柄”这端：整体上移 0.5
    mg.translate(0, 1.1, 0);
    bladeGeo.copy(mg);
  }
  // 黑石碑：厚板 + 削角顶（不规则石碑，不再是圆锥桩）
  const stoneGeo = (() => {
    const w = 0.62, h = 2.0, d = 0.34, cut = 0.26;
    const shp = new THREE.Shape();
    shp.moveTo(-w/2, 0); shp.lineTo(w/2, 0); shp.lineTo(w/2, h - cut);
    shp.lineTo(w/2 - cut*0.8, h); shp.lineTo(-w/2 + cut, h - cut*0.35);
    shp.lineTo(-w/2, h - cut); shp.closePath();
    const g = new THREE.ExtrudeGeometry(shp, { depth: d, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 1 });
    g.translate(0, 0, -d/2);
    // 让面法线朝外
    g.computeVertexNormals();
    return g;
  })();
  const bladeMat = mat.clone(); bladeMat.uniforms = mat.uniforms;
  const stoneMat = mat.clone(); stoneMat.uniforms = mat.uniforms;
  const BLADES = 900, STONES = 190;
  const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, BLADES);
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, STONES);
  const d=new THREE.Object3D();
  const seedAttr = new Float32Array(BLADES+STONES);
  for (let i=0;i<BLADES;i++){
    const a = rng()*Math.PI*2, r = 26 + Math.pow(rng(),0.55)*130;
    d.position.set(Math.cos(a)*r, 0, Math.sin(a)*r);
    d.rotation.set((rng()-0.5)*0.55, rng()*Math.PI*2, (rng()-0.5)*0.75);
    const s = 0.55 + rng()*1.5; const broken = rng() < 0.4 ? 0.45 + rng()*0.35 : 1.0; d.scale.set(s*0.85, s*broken, s*0.85);
    d.updateMatrix(); blades.setMatrixAt(i, d.matrix);
    seedAttr[i] = rng();
  }
  for (let i=0;i<STONES;i++){
    const a = rng()*Math.PI*2, r = 30 + Math.pow(rng(),0.6)*150;
    d.position.set(Math.cos(a)*r, 0, Math.sin(a)*r);
    d.rotation.set((rng()-0.5)*0.22, rng()*Math.PI*2, (rng()-0.5)*0.2);
    const s=0.7+rng()*2.0; d.scale.set(s, s*(0.75+rng()*0.9), s*(0.8+rng()*0.4));
    d.updateMatrix(); stones.setMatrixAt(i, d.matrix);
    seedAttr[BLADES+i] = rng();
  }
  blades.frustumCulled=false; stones.frustumCulled=false;
  blades.renderOrder=0; stones.renderOrder=0;
  // 把 seed 绑进几何（用 attribute 简单附着）
  const sb = new THREE.InstancedBufferAttribute(seedAttr.subarray(0,BLADES),1);
  const ss = new THREE.InstancedBufferAttribute(seedAttr.subarray(BLADES),1);
  bladeGeo.setAttribute("aSeed", sb); stoneGeo.setAttribute("aSeed", ss);
  group.add(blades); group.add(stones);
  group.userData.mat = mat;
  group.userData.mats = [bladeMat, stoneMat];
  return group;
}

// ---------- 5. 灰烬/尘埃：GPU 实例化点（用小的 quad 粒子） ----------
export function makeAsh(count=6000){
  const rng = makeRng(5150);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count*3), ph = new Float32Array(count), sz = new Float32Array(count);
  for (let i=0;i<count;i++){
    pos[i*3]=(rng()-0.5)*120; pos[i*3+1]=rng()*60; pos[i*3+2]=(rng()-0.5)*120;
    ph[i]=rng(); sz[i]=0.02+rng()*0.06;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos,3));
  geo.setAttribute("aPh", new THREE.BufferAttribute(ph,1));
  geo.setAttribute("aSz", new THREE.BufferAttribute(sz,1));
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{ uTime:{value:0}, uWind:{value:new THREE.Vector3(4,0,2)}, uInt:{value:1.0} },
    vertexShader:`attribute float aPh; attribute float aSz; uniform float uTime; uniform vec3 uWind; varying float vPh;
      void main(){
        vPh = aPh;
        vec3 p = position;
        p.x += uWind.x*uTime*(0.3+aPh*0.7);
        p.y += sin(uTime*0.5+aPh*31.0)*1.2 + uWind.y*uTime;
        p.z += uWind.z*uTime*(0.3+aPh*0.7);
        p.x = mod(p.x+60.0,120.0)-60.0;
        p.y = mod(p.y,60.0);
        p.z = mod(p.z+60.0,120.0)-60.0;
        vec4 mv = viewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = aSz * 900.0 / max(-mv.z, 1.0);
      }`,
    fragmentShader:`uniform float uInt; varying float vPh;
      void main(){
        vec2 c = gl_PointCoord-0.5;
        float d = length(c);
        float a = smoothstep(0.5,0.0,d);
        vec3 col = vec3(0.25,0.22,0.24);
        gl_FragColor = vec4(col*a*uInt, a*0.5*uInt);
      }`
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled=false;
  return pts;
}
