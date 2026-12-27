import {indexLane} from './indexLane';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {Sight} from './sight';

const per=33;
// Packed by finish, without welding the UV islands or bevel normals.
// Each index template keeps the crowned surface and both edges of the joint.
function contour(skip:number){
  const out:number[]=[];
  for(let i=0;i<8;i+=skip){
    const a=i,b=(i+skip)%8;
    out.push(a,a+24,b,b,a+24,b+24,a+24,32,b+24);
  }
  return out;
}

export function prepareStonework(scene:T.Scene){
  const stats=scene.userData.courses={total:0,shown:0,precise:0,triangles:0};
  const byFinish=new Map<T.Material,T.Mesh[]>();
  for(const o of scene.children){
    if(!(o instanceof T.Mesh)||o.name!=='road'&&!o.name.startsWith('Sân đình · '))continue;
    if(o.geometry.attributes.position.count%per||!o.geometry.index||Array.isArray(o.material))continue;
    if(!byFinish.has(o.material))byFinish.set(o.material,[]);
    byFinish.get(o.material)!.push(o);
  }
  const combine:((view:Sight)=>void)[]=[];
  for(const [finish,pieces] of byFinish){
    const g=mergeGeometries(pieces.map(p=>{p.updateMatrix();return p.geometry.applyMatrix4(p.matrix)}));
    const indices=g.index!,pos=g.attributes.position;
    const full=Array.from(indices.array.subarray(0,56*3)),templates=[[],contour(2),contour(1),full];
    const n=pos.count/per,batches=new Map<number,{stones:number[];box:T.Box3;level:number}>();
    const p=new T.Vector3();
    for(let i=0;i<n;i++){
      p.fromBufferAttribute(pos,i*per+32);
      const key=Math.floor(p.x/2.5)*1000+Math.floor(p.z/2.5);
      if(!batches.has(key))batches.set(key,{stones:[],box:new T.Box3(),level:-1});
      const batch=batches.get(key)!;
      batch.stones.push(i);
      for(let k=0;k<8;k++)batch.box.expandByPoint(p.fromBufferAttribute(pos,i*per+k));
      batch.box.expandByPoint(p.fromBufferAttribute(pos,i*per+32));
    }
    const parts=Array.from(batches.values(),({stones,box,level})=>({
      stones,level,box,centre:box.getCenter(new T.Vector3()),size:box.getSize(new T.Vector3()).multiplyScalar(.5)
    }));
    const starts=Uint32Array.from({length:n},(_,i)=>i*per);
    const lanes=templates.map((pattern,k)=>{
      if(!k)return;
      const geom=k===3?g:new T.BufferGeometry();
      if(geom!==g){
        // The three lists share a single set of GPU vertex buffers.
        for(const [name,data] of Object.entries(g.attributes))geom.setAttribute(name,data);
        geom.setIndex(new T.BufferAttribute(indices.array instanceof Uint16Array?new Uint16Array(n*pattern.length):new Uint32Array(n*pattern.length),1));
      }
      const lane=indexLane(geom.index!.setUsage(T.DynamicDrawUsage),starts,pattern);
      const mesh=new T.Mesh(geom,finish);
      mesh.name='road';mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.userData.stonework=true;mesh.visible=false;
      scene.add(mesh);
      return {mesh,lane};
    });
    for(const o of pieces){o.removeFromParent();o.geometry.dispose()}
    stats.total+=n;
    combine.push(view=>{
      let dirty=false;
      for(const b of parts){
        const density=view.boxDensity(b.centre,b.size);
        const next=!view.box(b.box)?0:density*.0145>(b.level===3?.88:1.05)?3:
          density*.028>(b.level===2?.85:1.03)?2:1;
        if(next)stats.shown+=b.stones.length;
        if(next===3)stats.precise+=b.stones.length;
        stats.triangles+=b.stones.length*templates[next].length/3;
        if(b.level!==next){dirty=true;b.level=next}
      }
      if(!dirty)return;
      for(const b of parts)if(b.level){
        const lane=lanes[b.level]!.lane;
        for(const id of b.stones)lane.include(id);
      }
      for(const row of lanes)if(row){
        const count=row.lane.commit();
        row.mesh.visible=count>0;
        row.mesh.geometry.setDrawRange(0,count);
      }
    });
  }
  return (view:Sight)=>{
    stats.precise=stats.shown=stats.triangles=0;
    for(const pack of combine)pack(view);
  };
}
