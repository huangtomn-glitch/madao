// 后期：Three.js 官方 EffectComposer + RenderPass + UnrealBloomPass + OutputPass
//      + 最终调色 Pass（瞬态色差 / 暗角 / 颗粒 / 冲击闪白）
//  ACESFilmicToneMapping 与 SRGBColorSpace 由 OutputPass 统一处理
import * as THREE from "../vendor/three.module.js";
import { EffectComposer } from "../vendor/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../vendor/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "../vendor/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "../vendor/addons/postprocessing/ShaderPass.js";

const QUAD_VS = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// 最终调色（在 OutputPass 之后，输入已是 sRGB 显示色）
const GRADE_FS = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uRes;
  uniform float uTime, uFlash, uChroma, uVignette, uGrain, uExposure;
  uniform vec3 uFlashCol;
  varying vec2 vUv;

  vec3 sampleScene(vec2 uv, float ca){
    vec2 d = uv - 0.5;
    float r2 = dot(d,d);
    float k = ca * (0.004 + 0.02*r2);
    if (ca <= 0.0001) return texture2D(tDiffuse, uv).rgb;
    float rr = texture2D(tDiffuse, uv + d*k).r;
    float gg = texture2D(tDiffuse, uv).g;
    float bb = texture2D(tDiffuse, uv - d*k).b;
    return vec3(rr, gg, bb);
  }
  void main(){
    vec2 uv = vUv;
    vec2 c = uv - 0.5;
    float r = length(c);
    vec3 col = sampleScene(uv, uChroma);
    // 仅极轻微的边缘暗角（中心 100% 锐利，不做全屏景深模糊）
    col *= 1.0 - uVignette * smoothstep(0.42, 1.12, r*1.35);
    // 冲击闪白
    col += uFlashCol * uFlash * (0.16 + 0.85*pow(max(0.0, 1.0-r*1.4), 2.0));
    // 曝光
    col *= uExposure;
    // 调色：暗部偏冷靛，亮部微紫
    float l = dot(col, vec3(0.2126,0.7152,0.0722));
    col = mix(col, col*vec3(0.86,0.94,1.12), 0.45*(1.0-l));
    col = mix(col, col*vec3(1.08,0.96,1.10), 0.25*l);
    col = mix(col, col*col*(3.0-2.0*col), 0.18);
    // 颗粒
    float g = (fract(sin(dot(uv*uRes, vec2(12.9898,78.233)) + uTime*13.0)*43758.5453) - 0.5);
    col += g * uGrain;
    gl_FragColor = vec4(clamp(col,0.0,1.0), 1.0);
  }
`;

export function makePost(renderer, W, H){
  // 官方 EffectComposer（HalfFloat 内部缓冲，支持 HDR）
  const composer = new EffectComposer(renderer);
  composer.setSize(W, H);

  const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera(60, W/H, 0.02, 12000));
  composer.addPass(renderPass);

  // 官方 UnrealBloomPass（真二维分离模糊）threshold 0.85 / strength 0.65 / radius 0.35
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.65, 0.35, 0.85);
  composer.addPass(bloom);

  // 官方 OutputPass：ACESFilmicToneMapping + SRGBColorSpace
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // 最终调色
  const gradeMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(W, H) }, uTime: { value: 0 },
      uFlash: { value: 0 }, uChroma: { value: 0 }, uVignette: { value: 0.45 },
      uGrain: { value: 0.03 }, uExposure: { value: 1.0 },
      uFlashCol: { value: new THREE.Color(0.72, 0.52, 1.0) },
    },
    vertexShader: QUAD_VS, fragmentShader: GRADE_FS, depthTest: false, depthWrite: false,
  });
  const gradePass = new ShaderPass(gradeMat);
  composer.addPass(gradePass);

  return {
    composer, renderPass, bloom, outputPass, gradePass,
    get mFinal(){ return gradePass; },
    setScene(s, c){ renderPass.scene = s; renderPass.camera = c; },
    updateSize(w, h){ composer.setSize(w, h); },
    render(){ composer.render(); },
    W, H,
  };
}
