// 合刀爆发特效：横向宽银幕强光条 + 冲击波环 + 雷电
import * as THREE from "../vendor/three.module.js";
import { NOISE } from "./glsl.js";

// 横向强光条（变形宽银幕炫光）—— 3D 空间中的一条细长发光带，贴在 y=120 横穿世界
export function makeAnamorphicBar(){
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
    uniforms: { uAlpha:{value:0}, uTime:{value:0} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      uniform float uAlpha, uTime; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.0-1.0;
        // 水平长条：y 很窄，x 很长；中间亮、两端渐隐
        float core = exp(-pow(p.y*7.0, 2.0));
        float tail = exp(-pow(p.y*2.2, 2.0)) * 0.35;
        float along = exp(-pow(p.x*1.3, 2.0));
        float streak = core + tail;
        vec3 col = mix(vec3(0.75,0.55,1.0), vec3(1.0,0.95,1.0), core);
        float a = clamp(streak*along, 0.0, 1.0) * uAlpha * 0.55;
        gl_FragColor = vec4(col * a * 1.6, a);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 14), mat);
  mesh.position.set(0, 120, 0);
  mesh.renderOrder = 30;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// 冲击波环（水平圆环，随时间扩散）
export function makeShockRing(){
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
    uniforms: { uAlpha:{value:0}, uR:{value:0} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      uniform float uAlpha, uR; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.0-1.0;
        float r = length(p);
        float ring = exp(-pow((r-0.82)*14.0, 2.0));
        float glow = exp(-pow((r-0.82)*4.0, 2.0)) * 0.3;
        float a = clamp(ring + glow, 0.0, 1.0) * smoothstep(1.0, 0.98, r) * uAlpha;
        vec3 col = mix(vec3(0.35,0.25,0.85), vec3(0.9,0.85,1.0), ring);
        gl_FragColor = vec4(col * a * 1.4, a);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1), mat);
  mesh.rotation.x = -Math.PI/2;
  mesh.position.set(0, 119.6, 0);
  mesh.renderOrder = 25;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// 雷电（竖直折线带，2 条）
export function makeLightning(){
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
    uniforms: { uAlpha:{value:0}, uTime:{value:0} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      uniform float uAlpha, uTime; varying vec2 vUv;
      ${NOISE}
      void main(){
        float x = abs(vUv.x - 0.5);
        float n = vn2(vec2(vUv.y*14.0 + uTime*3.0, 3.1));
        float core = exp(-pow(x*26.0, 2.0));
        float branch = exp(-pow(abs(vUv.x - 0.5 - (n-0.5)*0.25)*18.0, 2.0)) * 0.5;
        float a = clamp(core + branch, 0.0, 1.0) * uAlpha;
        vec3 col = mix(vec3(0.45,0.35,1.0), vec3(0.95,0.9,1.0), core);
        gl_FragColor = vec4(col * a * 1.5, a);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 160, 1, 24), mat);
  mesh.position.set(0, 180, 0);
  mesh.renderOrder = 28;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// ---------------------------------------------------------------
// 长鞭态：紫电能量核心带（沿 whip 曲线跟随，Additive Ribbon）
// 与 blade.js 的 vertex shader 用同一 whip 曲线公式，保证贴合
// ---------------------------------------------------------------
export function makeWhipRibbon(){
  const N = 220;                    // 沿曲线的段数
  // 生成两条边（belt）的顶点：u=0..1 沿曲线，v=±width
  const pos = new Float32Array((N+1)*2*3);
  const uv  = new Float32Array((N+1)*2*2);
  const idx = [];
  for (let i=0;i<=N;i++){
    const u = i/N;
    uv[i*4+0]=u; uv[i*4+1]=0;
    uv[i*4+2]=u; uv[i*4+3]=1;
  }
  for (let i=0;i<N;i++){
    const a=i*2, b=a+1, c=a+2, d=a+3;
    idx.push(a,c,b, b,c,d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos,3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv,2));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
    uniforms: { uTime:{value:0}, uAlpha:{value:0}, uWhipLen:{value:60.0}, uWhipYaw:{value:0}, uCrescent:{value:0} },
    vertexShader: /* glsl */`
      uniform float uTime, uWhipLen, uWhipYaw, uCrescent;
      varying vec2 vUv; varying float vArc;
      void main(){
        float s = uv.x;
        float x = (s - 0.5) * uWhipLen;
        float arc = sin(s*3.14159) * 0.55;
        float y = arc * 4.0 - 1.5*s;
        float cy=cos(uWhipYaw), sy=sin(uWhipYaw);
        vec3 p = vec3(x*cy, y, -x*sy);
        // 月牙：y += 9*sin(s*pi)，z += 1.2*sin(s*2pi)
        p.y += uCrescent * 9.0 * sin(s*3.14159);
        p.z += uCrescent * 1.2 * sin(s*3.14159*2.0);
        // 横向 +-width（在屏幕空间近似用 y 方向甩开）
        float w = 0.55 + 0.35*sin(s*3.14159);
        p.y += (uv.y*2.0-1.0) * w * 1.4;
        vUv = uv; vArc = sin(s*3.14159);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime, uAlpha; varying vec2 vUv; varying float vArc;
      ${NOISE}
      void main(){
        float core = exp(-pow((vUv.y-0.5)*9.0, 2.0));
        float halo = exp(-pow((vUv.y-0.5)*2.4, 2.0)) * 0.45;
        float along = vArc;
        float n = vn2(vec2(vUv.x*26.0 - uTime*3.0, vUv.y*4.0 + uTime*1.3));
        float streak = 0.55 + 0.45*n;
        float a = clamp((core + halo) * along * streak, 0.0, 1.0) * uAlpha * 0.8;
        vec3 col = mix(vec3(0.35,0.22,0.95), vec3(0.85,0.72,1.0), core);
        gl_FragColor = vec4(col * a * 1.5, a);
      }
    `
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 26;
  return { mesh, mat };
}

// ---------------------------------------------------------------
// 25-32s：8 枚环绕刀尖的玄铁碎屑 + 微弱电弧
// ---------------------------------------------------------------
export function makeTipSparks(){
  const N = 8;
  const g = new THREE.BufferGeometry();
  const seeds = new Float32Array(N*4);   // 相位、半径、速度、大小
  for (let i=0;i<N;i++){
    seeds[i*4]   = i/N*Math.PI*2 + (i%3)*0.5;
    seeds[i*4+1] = 0.55 + (i%4)*0.28;
    seeds[i*4+2] = 0.5 + (i%3)*0.35;
    seeds[i*4+3] = 0.05 + (i%4)*0.02;
  }
  const pos = new Float32Array(N*3);
  g.setAttribute("position", new THREE.BufferAttribute(pos,3));
  const mat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms: { uTime:{value:0}, uAlpha:{value:0}, uTip:{value:new THREE.Vector3(4,120,0)} },
    vertexShader: /* glsl */`
      uniform float uTime; uniform vec3 uTip; uniform float uAlpha;
      attribute vec4 aSeed;
      varying float vA;
      void main(){
        float ang = aSeed.x + uTime * aSeed.z * 0.9;
        float rad = aSeed.y;
        vec3 p = uTip + vec3(cos(ang)*rad, sin(ang*1.3 + aSeed.x)*rad*0.55, sin(ang)*rad);
        vA = 0.55 + 0.45*sin(uTime*3.0 + aSeed.x*4.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSeed.w * 420.0 / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime; varying float vA;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        float core = exp(-pow(d*9.0,2.0));
        float halo = exp(-pow(d*3.0,2.0))*0.4;
        float a = clamp(core+halo,0.0,1.0)*vA;
        vec3 col = mix(vec3(0.45,0.30,0.95), vec3(0.85,0.8,1.0), core);
        gl_FragColor = vec4(col*a*1.6, a);
      }
    `
  });
  g.setAttribute("aSeed", new THREE.BufferAttribute(seeds,4));
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 27;
  return { pts, mat };
}

// 终景背光晕：刀身后方一块柔和的冷蓝天光，让黑铁刀身与暗云海分出轮廓
export function makeBackHalo(){
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uAlpha, uTime; varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float d = length(vec2(p.x * 0.62, p.y * 1.25));
        float glow = exp(-pow(d * 2.1, 2.0));
        float wide = exp(-pow(d * 1.1, 2.0)) * 0.35;
        vec3 col = mix(vec3(0.16, 0.24, 0.42), vec3(0.42, 0.55, 0.78), glow);
        float a = clamp(glow + wide, 0.0, 1.0) * uAlpha;
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 20), mat);
  mesh.position.set(0.5, 121.0, -7.0);
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  return { mesh, mat };
}
