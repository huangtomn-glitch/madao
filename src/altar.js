// 深渊祭坛：圆形石坛 + 井筒（R=22、深 70）+ 岩壁 + 下垂锁链 + 封印法阵 + 石缝
import * as THREE from "../vendor/three.module.js";
import { NOISE } from "./glsl.js";
import { makeRng } from "./prng.js";

const WELL_R = 22, WELL_D = 70;

export function makeAltar(){
  const group = new THREE.Group();

  // ---------- 圆形祭坛台面（环，内半径 = 井口 22） ----------
  const rockMat = new THREE.ShaderMaterial({
    uniforms:{ uTime:{value:0}, uFlash:{value:0}, uGlow:{value:0} },
    vertexShader:`varying vec3 vW; varying vec3 vN; varying vec3 vL;
      void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); vL=position; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader:`
      uniform float uTime, uFlash, uGlow; varying vec3 vW; varying vec3 vN; varying vec3 vL;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        float ndl = max(dot(n, normalize(vec3(-0.3,0.8,-0.5))),0.0);
        float rock = fbm3(vW*0.35);
        float fine = vn3(vW*1.9);
        vec3 base = vec3(0.014,0.016,0.022)*(0.45+0.9*rock)*(0.8+0.4*fine);
        vec3 col = base*(0.25+0.9*ndl);
        float crack = pow(1.0-abs(fbm3(vW*0.6+vec3(0.0,0.0,3.3))*2.0-1.0), 4.0);
        col += vec3(0.30,0.06,0.70)*crack*uGlow*0.10;
        col += vec3(0.20,0.18,0.40)*uFlash*ndl*0.5;
        gl_FragColor = vec4(col,1.0);
      }`
  });
  const disc = new THREE.Mesh(new THREE.RingGeometry(WELL_R, 60, 96, 8), rockMat);
  disc.rotation.x = -Math.PI/2; disc.position.y = 0;
  group.add(disc);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(60, 64, 2.6, 96, 1, true), rockMat);
  step.position.y = -1.3; group.add(step);

  // ---------- 井筒：真实粗糙岩壁（R=22，深 70，向下） ----------
  // 用带噪声位移的圆柱面（BufferGeometry）——表面凹凸不平
  function makeWellWall(){
    const ROWS = 64, SEG = 128;
    const pos = [], idx = [], nor = [];
    const rng = makeRng(555);
    for (let j=0;j<=ROWS;j++){
      const ty = j/ROWS;                       // 0 井口 → 1 井底
      const y = -ty * WELL_D;
      // 越往下略收窄（漏斗感）
      const rBase = WELL_R * (1.0 - 0.25*Math.pow(ty,1.5));
      for (let i=0;i<=SEG;i++){
        const a = i/SEG*Math.PI*2;
        // 岩壁凹凸：沿角+深度的噪声
        const n = Math.sin(a*7.0 + ty*9.0)*0.6 + Math.sin(a*17.0 - ty*23.0)*0.35
                + Math.sin(a*31.0 + ty*41.0)*0.18;
        const r = rBase + n * 0.55;
        pos.push(Math.cos(a)*r, y, Math.sin(a)*r);
      }
    }
    const STRIDE = SEG+1;
    for (let j=0;j<ROWS;j++) for (let i=0;i<SEG;i++){
      const a = j*STRIDE+i, b = a+1, c = a+STRIDE, d = c+1;
      idx.push(a,c,b, b,c,d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos,3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const wellGeo = makeWellWall();
  const wellMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms:{ uTime:{value:0}, uFlash:{value:0}, uGlow:{value:0} },
    vertexShader:`varying vec3 vW; varying vec3 vN; varying float vY;
      void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); vY=position.y; gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader:`
      uniform float uTime, uFlash, uGlow; varying vec3 vW; varying vec3 vN; varying float vY;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        float ndl = max(dot(n, normalize(vec3(0.0,0.9,-0.4))), 0.0);
        float rock = fbm3(vW*0.45);
        float fine = vn3(vW*3.0);
        float strata = smoothstep(0.35, 0.75, fbm3(vec3(vW.x*0.18, vW.y*0.9, vW.z*0.18)));
        vec3 base = mix(vec3(0.030,0.035,0.048), vec3(0.115,0.125,0.160), rock*0.6 + fine*0.4 + strata*0.5);
        vec3 col = base * (0.35 + 1.25*ndl);
        // 岩缝紫光
        float crack = pow(1.0-abs(fbm3(vW*0.7+vec3(1.7,0.0,3.3))*2.0-1.0), 4.0);
        col += vec3(0.34,0.07,0.75)*crack*(0.02 + uGlow*0.9)*0.7;
        col += vec3(0.18,0.16,0.38)*uFlash*ndl*0.5;
        // 井底更暗
        float depthDark = smoothstep(-10.0, -66.0, vY);
        col *= mix(1.0, 0.42, depthDark);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const well = new THREE.Mesh(wellGeo, wellMat);
  well.frustumCulled = false;
  group.add(well);

  // 井底（黑暗）
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(WELL_R*0.78, 48), wellMat);
  bottom.rotation.x = -Math.PI/2; bottom.position.y = -WELL_D; group.add(bottom);

  // ---------- 下垂玄铁锁链（井壁垂下，15 条） ----------
  const chainMat = new THREE.ShaderMaterial({
    uniforms:{ uFlash:{value:0} },
    vertexShader:`varying vec3 vW; varying vec3 vN;
      void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader:`uniform float uFlash; varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 n=normalize(vN);
        float ndl=max(dot(n,normalize(vec3(-0.3,0.7,-0.6))),0.0);
        vec3 col = vec3(0.022,0.024,0.032)*(0.3+0.9*ndl);
        col += vec3(0.35,0.30,0.65)*uFlash*ndl*0.5;
        gl_FragColor=vec4(col,1.0);
      }`
  });
  const linkGeo = new THREE.TorusGeometry(0.42, 0.10, 6, 12);
  const HANG = 15, PER = 26;
  const links = new THREE.InstancedMesh(linkGeo, chainMat, HANG*PER);
  const d = new THREE.Object3D(); const rng = makeRng(31337);
  let li=0;
  for (let c=0;c<HANG;c++){
    const a = c/HANG*Math.PI*2 + 0.12;
    const rr = WELL_R*0.82 - 1.0;
    for (let k=0;k<PER;k++){
      const y = -2.0 - k*(WELL_D*0.62/PER) + Math.sin(k*0.7+c)*0.1;
      d.position.set(Math.cos(a)*rr, y, Math.sin(a)*rr);
      d.rotation.set(Math.PI/2, k*0.5, a + Math.PI/2);
      d.scale.setScalar(1.0);
      d.updateMatrix(); links.setMatrixAt(li++, d.matrix);
    }
  }
  links.frustumCulled=false;
  group.add(links);

  // ---------- 井口放射锁链（祭坛台面上，从井口向外的短链） ----------
  const linkGeo2 = new THREE.TorusGeometry(0.26, 0.07, 6, 10);
  const RAD_N = 12*40;
  const radial = new THREE.InstancedMesh(linkGeo2, chainMat, RAD_N);
  let ri=0;
  for (let c=0;c<12;c++){
    const a = c/12*Math.PI*2;
    for (let k=0;k<40;k++){
      const rr = WELL_R + 1.5 + k*0.45;
      const xx = Math.cos(a)*rr, zz = Math.sin(a)*rr;
      const y = -0.30 + Math.sin(k*0.6+c)*0.05;
      d.position.set(xx, y, zz);
      d.rotation.set(Math.PI/2, k*0.55, a + Math.PI/2);
      d.scale.setScalar(1.0);
      d.updateMatrix(); radial.setMatrixAt(ri++, d.matrix);
    }
  }
  radial.frustumCulled=false; group.add(radial);
  group.userData = { rockMat, chainMat, links, well, disc, step, radial, wellMat };

  // ---------- 封印法阵（12.2 出现 → 13.2 撞碎）：细锐多层符文线框 ----------
  const sealMat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
    uniforms:{ uTime:{value:0}, uAlpha:{value:1}, uHit:{value:0} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      uniform float uTime, uAlpha, uHit; varying vec2 vUv;
      ${NOISE}
      void main(){
        vec2 p = vUv*2.0-1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        // —— 细锐圆环（线宽极窄）——
        float line = 0.0;
        float w = 0.0016;
        line += smoothstep(w, 0.0, abs(r-0.95));
        line += smoothstep(w*0.9, 0.0, abs(r-0.86));
        line += smoothstep(w*0.8, 0.0, abs(r-0.62));
        line += smoothstep(w*0.7, 0.0, abs(r-0.34));
        // 刻度：72 条径向短线
        float seg = fract(a/6.2831*72.0);
        float tick = smoothstep(0.46, 0.5, abs(seg-0.5)) * smoothstep(w*2.5,0.0,abs(r-0.925));
        line += tick*0.85;
        // 内圈刻度（更密）
        float seg2 = fract(a/6.2831*36.0);
        float tick2 = smoothstep(0.47, 0.5, abs(seg2-0.5)) * smoothstep(w*2.0,0.0,abs(r-0.74));
        line += tick2*0.6;
        // 星形（5 角 + 7 角）
        float star = 0.0;
        {
          float k=5.0; float rr = 0.30 + 0.30*abs(sin(a*k + uTime*0.04));
          star += smoothstep(w, 0.0, abs(r-rr))*0.85;
          float k2=7.0; float rr2 = 0.26 + 0.36*abs(sin(a*k2 - uTime*0.03 + 0.7));
          star += smoothstep(w, 0.0, abs(r-rr2))*0.7;
        }
        // 旋转的细琐符点（沿环 24 个符块）
        float rune = 0.0;
        float seg3 = a/6.2831*24.0;
        float bin = floor(seg3);
        float bx = fract(seg3)-0.5;
        float by = (r - 0.50)/0.09;
        if (abs(bx) < 0.18 && abs(by) < 0.8) {
          float h = h21(vec2(bin, 7.0));
          if (h > 0.35) {
            // 简单线段符：横/竖/斜
            float m1 = smoothstep(0.06,0.0,abs(by)) * step(abs(bx),0.16);
            float m2 = smoothstep(0.06,0.0,abs(bx)) * step(abs(by),0.5) * step(0.5, h21(vec2(bin,2.0)));
            rune += (m1 + m2) * 0.9;
          }
        }
        // 击中时扩散的环
        float hit = smoothstep(0.012, 0.0, abs(r - (0.1+uHit*0.92))) * uHit * 3.0;
        float v = (line + star*0.9 + rune*0.9 + hit);
        v *= smoothstep(1.0, 0.985, r);
        vec3 col = mix(vec3(0.30,0.62,1.0), vec3(0.60,0.30,1.0), smoothstep(0.15,0.9,r));
        col += vec3(0.95,0.90,1.0)*hit;
        gl_FragColor = vec4(col, clamp(v,0.0,1.0)*uAlpha);
      }`
  });
  const seal = new THREE.Group();
  for (let i=0;i<2;i++){
    const m = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), sealMat.clone());
    m.material.uniforms.uTime = sealMat.uniforms.uTime;
    m.material.uniforms.uHit = sealMat.uniforms.uHit;
    m.material.uniforms.uAlpha = sealMat.uniforms.uAlpha;
    m.rotation.x = -Math.PI/2;
    m.rotation.z = i*0.55;
    m.position.y = 0.1*i;
    m.renderOrder = 20;
    seal.add(m);
  }
  seal.position.set(0, 68, 0);
  group.userData.seal = seal;
  return group;
}

// ---------- 井底石缝：Voronoi 裂纹平面 ----------
export function makeStoneCrackPlane(){
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{ uTime:{value:0}, uGlow:{value:0}, uT:{value:0} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      uniform float uTime, uGlow; varying vec2 vUv;
      ${NOISE}
      void main(){
        vec2 p = vUv*8.0;
        vec2 vor = voronoi2(p);
        float edge = vor.y - vor.x;
        float crack = smoothstep(0.06, 0.0, edge);
        float pulse = 0.5+0.5*sin(uTime*1.6 + uGlow*3.0);
        vec3 col = vec3(0.42,0.12,0.92)*crack*pulse*uGlow;
        gl_FragColor = vec4(col, crack*pulse*uGlow*0.85);
      }`
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(30,30), mat);
  m.rotation.x = -Math.PI/2;
  m.renderOrder = 12;
  return m;
}
