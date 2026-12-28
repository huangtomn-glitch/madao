// 确定性伪随机（xorshift32），供几何与碎片生成用
export function makeRng(seed=0x9e3779b9){
  let s = seed>>>0 || 1;
  return function(){
    s ^= s<<13; s>>>=0; s ^= s>>>17; s ^= s<<5; s>>>=0;
    return s/4294967296;
  };
}
