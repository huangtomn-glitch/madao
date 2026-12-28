// 数学/噪声/工具
export function hash1(n){ const s=Math.sin(n*127.1+311.7)*43758.5453123; return s-Math.floor(s); }
export function clamp(v,a,b){ return v<a?a:v>b?b:v; }
export function smoothstep(a,b,x){ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); }
export function lerp(a,b,t){ return a+(b-a)*t; }
export function easeInOut(t){ return t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2; }
export function easeOut(t){ return 1-Math.pow(1-t,3); }
export function easeIn(t){ return t*t*t; }
// 更平滑的 ease（五次）
export function easeInOutQuint(t){ return t<0.5?16*t*t*t*t*t:1-Math.pow(-2*t+2,5)/2; }
