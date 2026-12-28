// 共享 GLSL 片段：噪声 / 光照 / 颜色
export const NOISE = /* glsl */`
float h11(float n){ return fract(sin(n)*43758.5453123); }
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*vec3(127.1, 311.7, 74.7)); p += dot(p, p.yzx+19.19); return fract(p.x*p.y*p.z); }
vec3 h33(vec3 p){ return fract(sin(p*vec3(127.1,311.7,74.7))*43758.5453); }

float vn2(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float a=h21(i), b=h21(i+vec2(1,0)), c=h21(i+vec2(0,1)), d=h21(i+vec2(1,1));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float vn3(vec3 p){
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float n000=h31(i), n100=h31(i+vec3(1,0,0)), n010=h31(i+vec3(0,1,0)), n110=h31(i+vec3(1,1,0));
  float n001=h31(i+vec3(0,0,1)), n101=h31(i+vec3(1,0,1)), n011=h31(i+vec3(0,1,1)), n111=h31(i+vec3(1,1,1));
  return mix(mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y), mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y), f.z);
}
float fbm2(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*vn2(p); p=p*2.03+vec2(17.3,9.1); a*=0.5; } return s; }
float fbm3(vec3 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p*2.02+vec3(11.3,5.1,7.7); a*=0.5; } return s; }
// Worley（细胞）
float worley3(vec3 p){
  vec3 i=floor(p), f=fract(p); float m=1.0;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(float(x),float(y),float(z));
    vec3 o=h33(i+g);
    float d=length(g+o-f);
    m=min(m,d);
  }
  return m;
}
// 简易 ridged fbm（山脉/云边）
float ridge2(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ float n=1.0-abs(vn2(p)*2.0-1.0); s+=a*n*n; p=p*2.07+vec2(3.1,7.7); a*=0.5; } return s; }

// Voronoi 3D：返回 (F1, F2) 两个距离
vec2 voronoi3(vec3 p){
  vec3 i=floor(p), f=fract(p);
  float d1=8.0, d2=8.0;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(float(x),float(y),float(z));
    vec3 o=h33(i+g);
    vec3 r=g+o-f;
    float d=dot(r,r);
    if(d<d1){ d2=d1; d1=d; } else if(d<d2){ d2=d; }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
// 2D Voronoi：返回 (F1, F2)
vec2 voronoi2(vec2 p){
  vec2 i=floor(p), f=fract(p);
  float d1=8.0, d2=8.0;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec2 g=vec2(float(x),float(y));
    vec2 o=vec2(h21(i+g), h21(i+g+vec2(7.1,3.7)));
    vec2 r=g+o-f;
    float d=dot(r,r);
    if(d<d1){ d2=d1; d1=d; } else if(d<d2){ d2=d; }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
`;

// ACES filmic 近似（同 Three 的 ACESFilmicToneMapping 采样）
export const ACES = /* glsl */`
vec3 ACESFilm(vec3 x){
  const float a=2.51, b=0.03, c=2.43, d=0.59, e=0.14;
  return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0.0, 1.0);
}
// 暗黑东方调色：墨黑冷靛 + 紫色高光
vec3 gradeColor(vec3 c){
  float l = dot(c, vec3(0.2126,0.7152,0.0722));
  // 冷调：暗部偏靛青，高光略偏冷白
  vec3 shadow = vec3(0.012, 0.016, 0.030);
  vec3 high   = vec3(0.92, 0.95, 1.0);
  vec3 tint = mix(shadow, high, smoothstep(0.0, 1.0, l));
  c = mix(c, c*tint*2.2, 0.22);
  // 高光加到紫色（魔气）
  c += vec3(0.06,0.0,0.10) * pow(max(c.r, 0.0), 2.0) * 0.6;
  // 轻微 S 曲线
  c = mix(c, c*c*(3.0-2.0*c), 0.18);
  return c;
}
`;
