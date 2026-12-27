// Run with Node 24 (native strip-types) from the project directory.
import { BufferAttribute } from 'three';
import assert from 'node:assert/strict';
import { indexLane } from '../src/scene/indexLane.ts';
let seed=773;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const [ArrayType,count,width] of [[Uint16Array,57,36],[Uint32Array,137,168],[Uint32Array,38,6144]]){
  const index=new BufferAttribute(new ArrayType(count*width),1);
  const gpu=new ArrayType(count*width);
  const pattern=Uint32Array.from({length:width},(_,i)=>i%33);
  const starts=Uint32Array.from({length:count},(_,i)=>i*64);
  const lane=indexLane(index,starts,pattern);
  let draw=0;
  for(let frame=0;frame<550;frame++){
    const fraction=[0,1,random(),.3,.874,.689,.5][frame%7];
    const selected=[];
    for(let id=0;id<count;id++)if(random()<fraction){
      selected.push(id);lane.include(id);lane.include(id);
    }
    draw=lane.commit();
    assert.equal(draw,selected.length*width);
    for(const {start,count} of index.updateRanges)
      gpu.set(index.array.subarray(start,start+count),start);
    index.clearUpdateRanges();
    const actual=[];
    for(let i=0;i<selected.length;i++){
      const offset=i*width,base=gpu[offset];
      actual.push(base/64);
      for(let j=0;j<width;j++)if(gpu[offset+j]!==base+pattern[j])throw Error('Invalid element');
    }
    assert.deepEqual(actual.sort((a,b)=>a-b),selected);
    for(const id of selected.reverse())lane.include(id);
    assert.equal(lane.commit(),draw);
    assert.equal(index.updateRanges.length,0);
  }
}
console.log('Stable index lists verified across 1,650 randomized transitions and repaints');
