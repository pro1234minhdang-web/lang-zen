import * as T from 'three';
import type { Sight } from './sight';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import nurseryUrl from './nursery.glb?inline';
import { mulberry32 } from './assets';
import { addWind } from './architecture';
import { layer,leafLight } from './lookdev';
import { beds } from '../plan';

const kinds=['Hong','DaiDoa','Bach','DongTien'];
const nursery:T.BufferGeometry[][]=[];
export const nurseryReady=new GLTFLoader().loadAsync(nurseryUrl).then(({scene})=>{
  for(const key of kinds)nursery.push([0,1,2].map(lod=>{
    const src=scene.getObjectByName(key+'_'+lod) as T.Mesh;
    if(!src?.geometry.attributes.color||!src.geometry.attributes.uv)throw Error('Vườn ươm · '+key);
    return src.geometry;
  }));
});
export type Planting={matrix:T.Matrix4;tint:T.Color};
// The two error estimates are measured in model units. Keep at least a
// leaf or flowering silhouette in the lens, even at the far end of the lane.
export function bedLevels(name:string,g:T.BufferGeometry[],mat:T.Material,plants:Planting[],detail:[number,number],shadow=false){
  const group=new T.Group();group.name=name;
  const stats=group.userData.counts=[0,0,0];
  const sources=g.map((geo,i)=>{
    const mesh=new T.InstancedMesh(geo,mat,plants.length);
    mesh.name=name+' · '+i;mesh.receiveShadow=true;mesh.castShadow=shadow&&i===0;
    mesh.setColorAt(0,new T.Color());
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  });
  const states=new Int8Array(plants.length).fill(-1);
  let version=-1;
  const sizes=plants.map(p=>p.matrix.getMaxScaleOnAxis());
  const anchor=new T.Vector3(),sphere=new T.Sphere();
  // A conservative union for all detail levels, in plant-local coordinates.
  for(const mesh of sources){
    if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
    sphere.union(mesh.geometry.boundingSphere!);
  }
  const bounds=plants.map(p=>sphere.clone().applyMatrix4(p.matrix));
  const cover=new T.Sphere();
  for(const b of bounds)cover.union(b);
  const world=new T.Sphere();
  group.userData.lod=(_eye:T.Vector3,_scale:number,view:Sight)=>{
    if(version===view.version)return;
    version=view.version;
    group.updateWorldMatrix(true,false);
    const transform=group.matrixWorld;
    const scaleY=transform.getMaxScaleOnAxis();
    world.copy(cover).applyMatrix4(transform);
    const live=view.sees(world.center,world.radius+.15,shadow);
    group.visible=live;
    if(!live)return;
    let dirty=false;
    for(let i=0;i<plants.length;i++){
      const box=bounds[i],extent=box.radius*scaleY;
      anchor.copy(box.center).applyMatrix4(transform);
      let level=sources.length;
      if(view.sees(anchor,extent+.127,shadow)){
        const pixels=view.density(anchor,extent*.73)*sizes[i]*scaleY;
        level=pixels*detail[0]>(states[i]===0?.864:1.06)?0:
          pixels*detail[1]>(states[i]===1?.848:1.038)?1:2;
        if(level!==0&&!view.sees(anchor,extent+.127))level=sources.length;
      }
      if(states[i]!==level){states[i]=level;dirty=true}
    }
    if(!dirty)return;
    for(const m of sources)m.count=0;
    for(let i=0;i<plants.length;i++){
      const m=sources[states[i]];if(!m)continue;
      m.setMatrixAt(m.count,plants[i].matrix);m.setColorAt(m.count++,plants[i].tint);
    }
    for(let i=0;i<sources.length;i++){
      const m=sources[i];
      stats[i]=m.count;m.visible=!!m.count;
      if(m.visible){
        m.instanceMatrix.clearUpdateRanges();m.instanceColor!.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceColor!.addUpdateRange(0,m.count*3);
        m.instanceMatrix.needsUpdate=m.instanceColor!.needsUpdate=true;
        m.computeBoundingSphere();m.boundingSphere!.radius+=.1;
      }
    }
  };
  return group;
}

function petals(){
  const mat=new T.MeshStandardMaterial({name:'Cánh hoa',vertexColors:true,roughness:.69,side:T.DoubleSide});
  mat.defines={RICE_BLADE:1};
  addWind(mat,.017,1.407);
  leafLight(mat);
  layer(mat,'rays',s=>{
    s.vertexShader='varying vec2 vein;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vein=uv;');
    s.fragmentShader='varying vec2 vein;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float u=fract(vein.x)*2.-1.;
      float t=vein.y;
      float antialias=1.-smoothstep(.061,.36,fwidth(u));
      if(vein.x<1.00001){
        // Fine, radiating striae follow the petal rather than world space.
        float lines=.039*sin(24.2*u+1.2*t)+.046*cos(12.15*u+.31*t)-.023*sin(40.*u);
        diffuseColor.rgb*=1.095+lines*antialias;
        diffuseColor.rgb*=1.-.08*pow(abs(u),3.);
      }else if(vein.x<2.0001){
        float pair=abs(fract((t-.14*abs(u)-.04*u*u)*8.1)-.5);
        float rib=1.-smoothstep(.012,.083,abs(u));
        float veins=(1.-smoothstep(.0,.13,pair))*(1.-abs(u)*.82);
        diffuseColor.rgb*=1.01+antialias*(.343*veins+.42*rib);
      }
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*(vein.x<1.01?.146:.081);
    `);
  });
  return mat;
}

interface Vase {x:number;y:number;z:number;type:number;spread:number;height:number;count:number}
const orders=new WeakMap<T.Scene,Vase[]>();
export function arrange(scene:T.Scene,x:number,y:number,z:number,type:number,spread:number,height:number,count:number){
  const list=orders.get(scene)??[];
  list.push({x,y,z,type,spread,height,count});
  orders.set(scene,list);
}
export function plantBeds(scene:T.Scene){
  const rng=mulberry32(512);
  const turn=new T.Object3D();
  const stock:Planting[][]=kinds.map(()=>[]);
  const report:Record<string,number[]>={};
  const mat=petals();
  const schemes=[[0,2,1],[1,3,1],[2,0,2],[3,1,3],[0,3,2],[2,1,1]];
  for(const [i,[x,z,r]] of beds.entries()){
    const range=r-.231;
    const count=Math.round(range*range*78);
    const scheme=schemes[i%schemes.length];
    for(let j=0;j<count;j++){
      const a=j*2.399963+2.91*i;
      const rr=Math.sqrt((j+.37)/count);
      const px=x+Math.sin(a)*range*rr+(rng()-.5)*.055;
      const pz=z+Math.cos(a)*range*rr+(rng()-.5)*.055;
      const k=rng()>.736?(rng()>.24?scheme[1]:scheme[2]):scheme[0];
      const height=.753+.31*rng()+.24*(1.-rr)+.102*Math.sin(a*2.71);
      const size=.823+.239*rng();
      turn.position.set(px,.32,pz);
      turn.scale.set(size,height,size);
      turn.rotation.set((rng()-.5)*.16,rng()*Math.PI*2,(rng()-.5)*.16,'YXZ');
      turn.updateMatrix();
      const tint=new T.Color().setRGB(1.056,.864+.196*rng(),.761+.293*rng()).multiplyScalar(.842+.354*rng());
      stock[k].push({matrix:turn.matrix.clone(),tint});
    }
  }
  // A small footprint inside the neck of the vessel, a radial lean above
  // the rim. The same four sculpted varieties can be batched with the beds.
  for(const v of orders.get(scene)??[]){
    const start=rng()*6.283;
    for(let n=0;n<v.count;n++){
      const a=start+n*2.399963,r=Math.sqrt(n/v.count);
      const k=n%5===3?[2,3,0,1][v.type]:v.type;
      const size=v.height*(.77+rng()*.18);
      turn.position.set(v.x+Math.sin(a)*v.spread*r,v.y-.016,v.z+Math.cos(a)*v.spread*r);
      const narrow=v.spread<.093;
      turn.scale.set(size*(narrow?.922:1),v.height*(1.14-.27*r+.159*rng()),size);
      turn.rotation.set((.18+.291*rng())*r,a,0,'YXZ');
      turn.updateMatrix();
      const tint=new T.Color(1,.916+.116*rng(),.759+.303*rng()).multiplyScalar(.862+.289*rng());
      stock[k].push({matrix:turn.matrix.clone(),tint});
    }
  }
  const vessels=orders.get(scene)?.length??0;
  orders.delete(scene);
  for(const [i,plants] of stock.entries()){
    const group=bedLevels('Vườn cúc · '+kinds[i],nursery[i],mat,plants,[.00331,.0123]);
    report[kinds[i]]=group.userData.counts;scene.add(group);
  }
  scene.userData.botany={report,vessels};
}
