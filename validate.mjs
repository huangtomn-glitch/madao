import { makeShardGeometry, buildShards, makeGuardGeometry } from './src/geo.js';
const S = buildShards();
console.log('shards', S.N, 'sx range', Math.min(...S.sx).toFixed(3), Math.max(...S.sx).toFixed(3));
console.log('sy range', Math.min(...S.sy).toFixed(3), Math.max(...S.sy).toFixed(3));
const bad = [...S.sx].filter(v=>!isFinite(v)||v<=0).length + [...S.sy].filter(v=>!isFinite(v)||v<=0).length;
console.log('bad sizes', bad);
const g = makeShardGeometry();
g.computeBoundingBox();
console.log('shard bbox', g.boundingBox.min.toArray(), g.boundingBox.max.toArray());
