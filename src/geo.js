// 刀身与护手的几何：真实单刃微弧刀身（聚合态）、Voronoi 碎片数据、八边形护手
import * as THREE from "../vendor/three.module.js";
import { makeRng } from "./prng.js";

export const BLADE_LEN = 8.0;          // 刀身世界长度（刀根 y=-4 → 刀尖 y=+4）

// ---------- 刀身轮廓：单刃（刀背直、刃口弧）、刀尖斜切 ----------
export function bladeHalfWidth(v){
  const t = Math.min(1, Math.max(0, v));
  let w = 0.26 * (1 - 0.35*Math.pow(t, 1.15));
  const tipStart = 0.82;
  if (t > tipStart){
    const k = (t - tipStart) / (1 - tipStart);
    w *= (1 - 0.97*Math.pow(k, 1.55));
  }
  return Math.max(w, 0.0008);
}
export function bladeCenterX(v){
  return 0.10 * Math.sin(v * Math.PI * 0.92) - 0.02 * v;
}

// ---------- 聚合态刀身网格：真实五边形单刃截面 + 硬边棱线（按面拆分顶点法线） ----------
//  截面（顺时针，刀背 → 上镐筋 → 刃锋 → 下镐筋 → 背面）：
//       A 刀背厚棱 (x = 背, z = ±T)  B 上镐筋 (x = 脊, z = +T)
//       C 刃锋 (x = 刃, z = 0)        D 下镐筋 (x = 脊, z = -T)  E 背面
//  UV：u=0 刀背 → u=1 刃锋；v 沿刀长 0→1
export function makeBladeBodyGeometry(){
  const NV = 120;
  const HALF_T = 0.045;           // 刀身厚 0.09
  const pts = [];                 // 每环 5 个截面点
  for (let i=0; i<=NV; i++){
    const v = i / NV;
    const y = (v - 0.5) * BLADE_LEN;
    const cx = bladeCenterX(v);
    const hw = bladeHalfWidth(v);
    const spine = cx - hw, edge = cx + hw;
    const T = HALF_T * (0.55 + 0.45*(1 - v*0.7));   // 朝刀尖收薄
    const ridge = spine + (edge - spine) * 0.42;    // 镐筋位置
    pts.push([
      { x: spine, y, z:  T, u: 0.0,  v, nx: -0.35, nz:  0.94 },  // A 上背棱
      { x: ridge, y, z:  T, u: 0.52, v, nx: 0.0,  nz:  1.0  },   // B 上镐筋
      { x: edge,  y, z:  0, u: 1.0,  v, nx: 0.55, nz:  0.84 },   // C 刃锋
      { x: ridge, y, z: -T, u: 0.52, v, nx: 0.0,  nz: -1.0  },   // D 下镐筋
      { x: spine, y, z: -T, u: 0.0,  v, nx: -0.35, nz: -0.94 },  // E 下背棱
    ]);
  }
  const pos = [], nrm = [], uv = [], idx = [];
  const face = (i0, i1, i2, n0, n1, n2) => {
    // 每个三角面独立顶点 → 硬边（法线不做平滑）
    const base = pos.length / 3;
    pos.push(i0.x, i0.y, i0.z, i1.x, i1.y, i1.z, i2.x, i2.y, i2.z);
    nrm.push(n0[0], n0[1], n0[2], n1[0], n1[1], n1[2], n2[0], n2[1], n2[2]);
    uv.push(i0.u, i0.v, i1.u, i1.v, i2.u, i2.v);
    idx.push(base, base + 1, base + 2);
  };
  // 2 个面（上：A-B-C，下：C-D-E）之间的面法线：叉积
  const crossN = (p0, p1, p2) => {
    const ax = p1.x - p0.x, ay = p1.y - p0.y, az = p1.z - p0.z;
    const bx = p2.x - p0.x, by = p2.y - p0.y, bz = p2.z - p0.z;
    let nx = ay*bz - az*by, ny = az*bx - ax*bz, nz = ax*by - ay*bx;
    const L = Math.hypot(nx, ny, nz) || 1;
    return [nx/L, ny/L, nz/L];
  };
  for (let i=0; i<NV; i++){
    const a = pts[i], b = pts[i+1];
    // 上表面：A-B 与 B-C 为两个独立面（硬边）
    for (let k=0; k<2; k++){
      const A0={x:a[k].x,y:a[k].y,z:a[k].z,u:a[k].u,v:a[k].v}, A1={x:a[k+1].x,y:a[k+1].y,z:a[k+1].z,u:a[k+1].u,v:a[k+1].v};
      const B0={x:b[k].x,y:b[k].y,z:b[k].z,u:b[k].u,v:b[k].v}, B1={x:b[k+1].x,y:b[k+1].y,z:b[k+1].z,u:b[k+1].u,v:b[k+1].v};
      const n = crossN(A0, A1, B0);
      const nn = [n[0], n[1], n[2]];
      if (nn[2] < 0) { nn[0]=-nn[0]; nn[1]=-nn[1]; nn[2]=-nn[2]; }
      face(A0, B0, A1, nn, nn, nn);
      face(A1, B0, B1, nn, nn, nn);
    }
    // 下表面：C-D 与 D-E（法线朝 -Z）
    for (let k=2; k<4; k++){
      const A0={x:a[k].x,y:a[k].y,z:a[k].z,u:a[k].u,v:a[k].v}, A1={x:a[k+1].x,y:a[k+1].y,z:a[k+1].z,u:a[k+1].u,v:a[k+1].v};
      const B0={x:b[k].x,y:b[k].y,z:b[k].z,u:b[k].u,v:b[k].v}, B1={x:b[k+1].x,y:b[k+1].y,z:b[k+1].z,u:b[k+1].u,v:b[k+1].v};
      const n = crossN(A0, B0, A1);
      const nn = [n[0], n[1], n[2]];
      if (nn[2] > 0) { nn[0]=-nn[0]; nn[1]=-nn[1]; nn[2]=-nn[2]; }
      face(A0, B0, A1, nn, nn, nn);
      face(A1, B0, B1, nn, nn, nn);
    }
    // 刀背（E-A，朝 -X）
    {
      const A0={x:a[4].x,y:a[4].y,z:a[4].z,u:0,v:a[4].v}, B0={x:b[4].x,y:b[4].y,z:b[4].z,u:0,v:b[4].v};
      const A1={x:a[0].x,y:a[0].y,z:a[0].z,u:0.02,v:a[0].v}, B1={x:b[0].x,y:b[0].y,z:b[0].z,u:0.02,v:b[0].v};
      const n = crossN(A0, B0, A1);
      const nn = [n[0], n[1], n[2]];
      if (nn[0] > 0) { nn[0]=-nn[0]; nn[1]=-nn[1]; nn[2]=-nn[2]; }
      face(A0, B0, A1, nn, nn, nn);
      face(A1, B0, B1, nn, nn, nn);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ---------- 握柄：椭圆截面（0.24 × 0.34）+ 14 组交叉菱形立体缠绳 ----------
export function makeGripGeometry(){
  const SEG = 14, ROWS = 48, LEN = 2.15;
  const pos = [], nrm = [], uv = [], idx = [];
  // 椭圆截面 rx=0.17（宽方向）, rz=0.12（厚方向）→ 直径 0.34 × 0.24
  for (let j=0; j<=ROWS; j++){
    const v = j / ROWS;
    const y = (0.5 - v) * LEN;
    // 轻微收腰（柄中部略细）
    const k = 1.0 - 0.08 * Math.sin(v * Math.PI);
    for (let i=0; i<=SEG; i++){
      const a = i / SEG * Math.PI * 2;
      const nx = Math.cos(a), nz = Math.sin(a);
      pos.push(nx * 0.17 * k, y, nz * 0.12 * k);
      nrm.push(nx, 0, nz);
      uv.push(i / SEG, v);
    }
  }
  const STRIDE = SEG + 1;
  for (let j=0; j<ROWS; j++) for (let i=0; i<SEG; i++){
    const a = j*STRIDE+i, b = a+1, c = a+STRIDE, d = c+1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function makeWrapGeometry(){
  // 14 组交叉菱形缠绳：两组螺旋反向缠绕（+1 / -1），形成菱形网格的立体凸起
  const TURNS = 14, SEG_PER = 30, RINGS = 6;
  const pos = [], nrm = [], uv = [], idx = [];
  const LEN = 2.15, R = 0.022;
  const addTube = (dirSign, turns) => {
    const TT = turns || TURNS;
    const n = TT * SEG_PER;
    for (let s=0; s<=n; s++){
      const t = s / n;                    // 0..1 沿柄长
      const theta = dirSign > 0 ? t * TT * Math.PI * 2 : -t * TT * Math.PI * 2 + 0.35;
      const y = (0.5 - t) * LEN;
      const k = dirSign > 0 ? 1.02 : 1.075;   // 反向那组略高一层，交错时压在上面（菱形立体感）
      const cx = Math.cos(theta) * 0.17 * k, cz = Math.sin(theta) * 0.12 * k;
      // 截面法向（椭圆的法向近似）
      const nx = Math.cos(theta), nz = Math.sin(theta);
      const tx = -Math.sin(theta) * 0.17, ty = -LEN / (TT*Math.PI*2), tz = Math.cos(theta) * 0.12;
      const tl = Math.hypot(tx, ty, tz) || 1;
      const T = [tx/tl, ty/tl, tz/tl];
      const N = [nx, 0, nz];
      const B = [T[1]*N[2]-T[2]*N[1], T[2]*N[0]-T[0]*N[2], T[0]*N[1]-T[1]*N[0]];
      for (let r=0; r<=RINGS; r++){
        const a = r / RINGS * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const px = cx + N[0]*ca*R + B[0]*sa*R;
        const py = y  + N[1]*ca*R + B[1]*sa*R;
        const pz = cz + N[2]*ca*R + B[2]*sa*R;
        pos.push(px, py, pz);
        nrm.push(N[0]*ca + B[0]*sa, N[1]*ca + B[1]*sa, N[2]*ca + B[2]*sa);
        uv.push(t * TT, r / RINGS);
      }
    }
    const RS = RINGS + 1;
    for (let s=0; s<n; s++) for (let r=0; r<RINGS; r++){
      const a = s*RS+r, b = a+1, c = a+RS, d = c+1;
      idx.push(a, c, b, b, c, d);
    }
  };
  // 两组反向：正向 14 圈、反向 21 圈 → 交点错开形成菱形网格（同圈数会重合看不出交叉）
  addTube(1, 14); addTube(-1, 21);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ---------- 碎片几何：薄锐菱形/三角薄片（不是矩形砖块） ----------
export function makeShardGeometry(){
  const p = [
    [-0.50, -0.10,  0.000],
    [ 0.02, -0.50,  0.035],
    [ 0.50,  0.05,  0.000],
    [ 0.12,  0.50,  0.030],
    [-0.08,  0.05,  0.055],
    [ 0.00, -0.02, -0.055],
  ];
  const faces = [
    4, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0,
    5, 1, 0, 5, 2, 1, 5, 3, 2, 5, 0, 3,
  ];
  const pos = new Float32Array(faces.length*3);
  for (let i=0;i<faces.length;i++){ const q=p[faces[i]]; pos[i*3]=q[0]; pos[i*3+1]=q[1]; pos[i*3+2]=q[2]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- 千片 Voronoi 剖分 ----------
const N = 1000, ROWS = 90, COLS = 11;
export function buildShards(seed=20261227){
  const rng = makeRng(seed);
  const seeds = new Float32Array(N*2);
  for (let i=0;i<N;i++){
    const v = (Math.floor(i/COLS)+0.5)/ROWS;
    const s = ((i%COLS)+0.5)/COLS*2-1;
    seeds[i*2]   = THREE.MathUtils.clamp(v + (rng()-0.5)*1.1/ROWS, 0.001, 0.999);
    seeds[i*2+1] = THREE.MathUtils.clamp(s + (rng()-0.5)*1.1/(COLS*0.5), -0.99, 0.99);
  }
  const cells = [];
  for (let r=0;r<ROWS;r++) for (let c=0;c<COLS;c++){
    const v = (r+0.5)/ROWS, s = ((c+0.5)/COLS*2-1);
    let best=0, bd=1e9;
    for (let i=0;i<N;i++){
      const dv=(seeds[i*2]-v), ds=(seeds[i*2+1]-s)*0.32;
      const d = dv*dv + ds*ds;
      if (d<bd){ bd=d; best=i; }
    }
    cells.push({r,c,beat:best});
  }
  const R = new Float32Array(N*4).fill(0);
  const any = new Uint8Array(N);
  for (const m of cells){
    const i=m.beat;
    if (!any[i]){ R[i*4]=m.r; R[i*4+1]=m.r; R[i*4+2]=m.c; R[i*4+3]=m.c; any[i]=1; }
    else { R[i*4]=Math.min(R[i*4],m.r); R[i*4+1]=Math.max(R[i*4+1],m.r); R[i*4+2]=Math.min(R[i*4+2],m.c); R[i*4+3]=Math.max(R[i*4+3],m.c); }
  }
  for (let i=0;i<N;i++){
    if (!any[i]){
      const r = Math.min(ROWS-1, Math.floor(i/COLS)), c = i%COLS;
      R[i*4]=r; R[i*4+1]=r; R[i*4+2]=c; R[i*4+3]=c;
    }
  }
  const S = {
    N,
    cx:new Float32Array(N), cy:new Float32Array(N),
    sx:new Float32Array(N), sy:new Float32Array(N), sz:new Float32Array(N),
    ax:new Float32Array(N), ay:new Float32Array(N), az:new Float32Array(N),
    spin:new Float32Array(N), ph:new Float32Array(N),
    ox:new Float32Array(N), oy:new Float32Array(N), oz:new Float32Array(N),
    wv:new Float32Array(N),
    edgeX:new Float32Array(N), edgeY:new Float32Array(N),
  };
  for (let i=0;i<N;i++){
    const v0=R[i*4]/ROWS, v1=(R[i*4+1]+1)/ROWS;
    const s0=(R[i*4+2]/COLS)*2-1, s1=((R[i*4+3]+1)/COLS)*2-1;
    const vc=(v0+v1)/2, sc=(s0+s1)/2;
    const w0=bladeHalfWidth(v0), w1=bladeHalfWidth(v1);
    const xa=bladeCenterX(vc)+sc*0.5*(w0+w1);
    S.cx[i]=xa; S.cy[i]=vc;
    S.sx[i]=(s1-s0)*0.5*(w0+w1)*0.95 + 0.0015;
    S.sy[i]=(v1-v0)*1.0*0.95 + 0.001;
    S.sz[i]=0.004 + rng()*0.002;
    let ax=rng()*2-1, ay=rng()*2-1, az=rng()*2-1;
    const L=Math.hypot(ax,ay,az)||1; ax/=L; ay/=L; az/=L;
    S.ax[i]=ax; S.ay[i]=ay; S.az[i]=az;
    S.spin[i]=(0.5+rng()*2.5)*(rng()<0.5?-1:1);
    S.ph[i]=rng();
    const th=rng()*Math.PI*2, u=rng()*2-1, rr=Math.sqrt(1-u*u);
    const rad=0.45+rng()*0.85;
    S.ox[i]=Math.cos(th)*rr*rad*1.4; S.oy[i]=u*rad*1.2; S.oz[i]=Math.sin(th)*rr*rad*1.4;
    S.wv[i]=vc;
    S.edgeX[i]=bladeHalfWidth(vc); S.edgeY[i]=vc;
  }
  return S;
}

// ---------- 八角刀镡：实心双层倒角暗铁八角盘（宽 1.15，厚 0.14，无穿通孔） ----------
export function makeGuardGeometry(){
  const W = 1.15, Hh = 0.72, T = 0.10;
  const rOut = Math.min(W, Hh) * 0.5 * 1.0;
  // 外八角（扁平椭圆八角）+ 内层台（双层阶梯倒角）
  const mkOct = (rx, ry) => {
    const pts = [];
    for (let k=0; k<8; k++){
      const a = k/8*Math.PI*2 + Math.PI/8;
      pts.push([Math.cos(a)*rx, Math.sin(a)*ry]);
    }
    return pts;
  };
  const shape = new THREE.Shape();
  mkOct(W*0.5, Hh*0.5).forEach(([x,y],i)=> i===0 ? shape.moveTo(x,y) : shape.lineTo(x,y));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth:T, bevelEnabled:true, bevelSegments:3, bevelSize:0.055, bevelThickness:0.04, curveSegments:2 });
  g.translate(0,0,-T/2);
  g.rotateX(Math.PI/2);
  return g;
}

// 护手外层凸台（双层结构的第二层）
export function makeGuardPlateGeometry(){
  const W = 0.86, Hh = 0.54, T = 0.05;
  const shape = new THREE.Shape();
  const pts = [];
  for (let k=0; k<8; k++){
    const a = k/8*Math.PI*2 + Math.PI/8;
    pts.push([Math.cos(a)*W*0.5, Math.sin(a)*Hh*0.5]);
  }
  pts.forEach(([x,y],i)=> i===0 ? shape.moveTo(x,y) : shape.lineTo(x,y));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth:T, bevelEnabled:true, bevelSegments:2, bevelSize:0.02, bevelThickness:0.018, curveSegments:2 });
  g.translate(0,0,-T/2);
  g.rotateX(Math.PI/2);
  return g;
}

// 柄首：重铁多面雕纹（八角双锥 + 环箍）
export function makePommelGeometry(){
  // 重铁多面雕纹柄首：八角鼓身 + 前端八角尖锥（多面受光，微距下能见棱线）
  const body = new THREE.CylinderGeometry(0.20, 0.235, 0.26, 8, 1, false);
  const cap = new THREE.ConeGeometry(0.20, 0.16, 8, 1);
  body.rotateX(Math.PI/2); cap.rotateX(Math.PI/2);
  body.translate(0, 0, 0.0); cap.translate(0, 0, 0.21);
  // 合并
  const parts = [body, cap];
  const pos = [], nrm = [], idx = [];
  let off = 0;
  for (const g of parts) {
    const gp = g.attributes.position, gn = g.attributes.normal, gi = g.index;
    const arr = gi ? gi.array : null;
    for (let i = 0; i < gp.count; i++) { pos.push(gp.getX(i), gp.getY(i), gp.getZ(i)); nrm.push(gn.getX(i), gn.getY(i), gn.getZ(i)); }
    if (arr) for (let i = 0; i < arr.length; i++) idx.push(arr[i] + off);
    else for (let i = 0; i < gp.count; i++) idx.push(i + off);
    off += gp.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  out.setIndex(idx);
  return out;
}
