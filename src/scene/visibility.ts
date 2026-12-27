import { Sight } from './sight';
import { prepareHouses } from './rigid';
import { prepareStonework } from './stonework';
import * as T from 'three';
import {staticShadows} from './shadowModel';

import type {WaterBody} from './fluidMesh';
import {rooms} from '../rooms';
import {local,relative} from '../plan';

type Refresh=(eye:T.Vector3,scale:number,view:Sight)=>void;
export function installVisibility(scene:T.Scene,low:boolean,water:WaterBody[]){
  const surfaces=water.slice();
  if(scene.userData.iceShelf)surfaces.push(scene.userData.iceShelf);
  const view=new Sight(scene,low,surfaces);
  const metrics=scene.userData.viewBox={version:0,packed:0,available:0,rooms:0,houses:0,visible:0,fullRigs:0,proxies:0};
  const cast:T.Object3D[]=[];
  const refresh:Refresh[]=[],actors:Refresh[]=[],dispose=new Set<T.BufferGeometry>();
  const updates:T.InstancedMesh[]=[];
  const smallStone=new T.BoxGeometry(),simpleBloom=new T.IcosahedronGeometry(.99,0);
  const v=new T.Vector3(),matrix=new T.Matrix4();
  // A visible building must never change the scene's shader light count.
  // Move static bulbs out of culled subtrees without changing world pose.
  const bulbs:T.PointLight[]=[];
  scene.traverse(o=>{if(o instanceof T.PointLight&&o.parent!==scene)bulbs.push(o)});
  for(const bulb of bulbs)scene.attach(bulb);
  const repave=prepareStonework(scene);
  refresh.push(()=>repave(view));
  staticShadows(scene,low);
  prepareHouses(scene);
  scene.traverse(node=>{
    if(node.userData.lod)actors.push(node.userData.lod);
    if(node.userData.villager)cast.push(node);
    if(node.userData.building){
      const bounds=new T.Box3().setFromObject(node).expandByScalar(.29);
      const cover=bounds.getBoundingSphere(new T.Sphere());
      let casts=false;node.traverse(o=>{if(o.castShadow)casts=true});
      refresh.push(()=>{
        node.visible=view.box(bounds,true)||casts&&view.sees(cover.center,cover.radius,true);
        if(node.visible)metrics.houses++;
      });
    }
    if(node.name==='furniture'||node.userData.dining){
      const [x,z]=node.userData.center;
      const address=rooms.find(h=>h.x===x&&h.z===z);
      const bounds=new T.Box3().setFromObject(node);
      // A room may be plainly visible at the end of a long street. Retain
      // every item visible through the door or either open window lattice.
      // The restaurant also has side windows, so test its entire shell.
      if(address){
        const h=address,front=h.depth*.5;
        const portals=[0,-.31,.31].map(k=>{
          const r=k===0?(h.doorWidth??1.6)*.5:h.grand?.82:.61;
          const box=new T.Box3();
          for(const sign of [-1,1]){
            const [u,v]=local(h,k*h.width+sign*r,front);
            box.expandByPoint(new T.Vector3(u,sign>0?(k===0?h.doorHeight??2.55:2.95):(k===0?0:1.16),v));
          }
          return box.expandByScalar(.2);
        });
        refresh.push(eye=>{
          const [a,b]=relative(h,eye.x,eye.z);
          const inside=Math.abs(a)<h.width*.5+.24&&Math.abs(b)<front+.24;
          const through=b>front-.24&&portals.some(box=>view.box(box));
          node.visible=view.box(bounds,true)&&(inside||through||h.seed===21||eye.y>h.height-.1);
          if(node.visible)metrics.rooms++;
        });
      }else refresh.push(()=>{node.visible=view.box(bounds,true);if(node.visible)metrics.rooms++});
    }
    if(node instanceof T.InstancedMesh&&(node.userData.deviation||node.userData.coarse||node.name==='Timberwork'&&node.count>1))updates.push(node);
    if(node instanceof T.Mesh&&node.name==='road'&&!node.userData.stonework){
      // Each solid sett has 33 points. Beyond walking distance retain the
      // raised contour, corner cuts and joint shadow but skip bevel rings.
      const full=node.geometry as T.BufferGeometry;
      const count=full.attributes.position.count;
      if(count%33!==0)return;
      const indices:number[]=[];
      for(let base=0;base<count;base+=33)for(const i of [0,2,4,6]){
        const a=base+i,b=base+(i+2)%8;
        indices.push(a,a+24,b,b,a+24,b+24,a+24,base+32,b+24);
      }
      const far=new T.BufferGeometry();
      Object.entries(full.attributes).forEach(([k,attr])=>far.setAttribute(k,attr));
      far.setIndex(indices);
      full.computeBoundingBox();
      const bounds=full.boundingBox!.clone().applyMatrix4(node.matrixWorld);
      dispose.add(far);dispose.add(full);
      const centre=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3()).multiplyScalar(.5);
      refresh.push(()=>{
        if(!view.box(bounds,true))return;
        // Preserve bevel rings while their actual relief spans a pixel.
        node.geometry=view.density(centre,Math.max(extent.x,extent.z))*.0155>(node.geometry===full?.82:1)?full:far;
      });
    }
  });
  for(const src of updates){
    const count=src.count,error=src.userData.deviation??.018;
    metrics.available+=count;
    const cheap=src.userData.coarse;
    const farGeo=cheap==='bloom'?simpleBloom:cheap==='block'?smallStone:cheap;
    const far=farGeo?new T.InstancedMesh(farGeo,src.material,count):null;
    if(far){
      far.name=src.name+' · distance';
      far.position.copy(src.position);far.quaternion.copy(src.quaternion);far.scale.copy(src.scale);
      far.receiveShadow=src.receiveShadow;
      src.parent!.add(far);
      if(src.instanceColor)far.setColorAt(0,new T.Color());
    }
    const transforms=new Float32Array(src.instanceMatrix.array);
    const colors=src.instanceColor?new Float32Array(src.instanceColor.array):null;
    const positions=new Float32Array(count*3);
    const selection=new Uint8Array(count).fill(3);
    const radius=new Float32Array(count);
    if(!src.geometry.boundingSphere)src.geometry.computeBoundingSphere();
    const bounds=src.geometry.boundingSphere!;
    for(let i=0;i<count;i++){
      src.getMatrixAt(i,matrix);
      matrix.premultiply(src.matrixWorld);
      radius[i]=bounds.radius*matrix.getMaxScaleOnAxis();
      v.copy(bounds.center).applyMatrix4(matrix).toArray(positions,i*3);
    }
    src.frustumCulled=true;
    src.instanceMatrix.setUsage(T.DynamicDrawUsage);
    src.instanceColor?.setUsage(T.DynamicDrawUsage);
    refresh.push(()=>{
      let changed=false;
      for(let i=0;i<count;i++){
        v.fromArray(positions,3*i);
        const state=!view.sees(v,radius[i],src.castShadow)?2:
          !far||view.density(v,radius[i])*error>(selection[i]===1?.81:1.01)?1:0;
        if(state!==2)metrics.packed++;
        if(state!==selection[i]){selection[i]=state;changed=true}
      }
      if(!changed)return;
      src.count=0;if(far)far.count=0;
      for(let i=0;i<count;i++){
        if(selection[i]===2)continue;
        const dest=selection[i]===1?src:far;
        if(!dest)continue;
        const k=dest.count++;
        dest.instanceMatrix.array.set(transforms.subarray(i*16,i*16+16),k*16);
        if(colors)dest.instanceColor!.array.set(colors.subarray(i*3,i*3+3),k*3);
      }
      for(const mesh of [src,far])if(mesh){
        mesh.visible=mesh.count>0;
        if(mesh.visible){
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
          mesh.instanceMatrix.needsUpdate=true;
          if(mesh.instanceColor){
            mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);
            mesh.instanceColor.needsUpdate=true;
          }
          mesh.computeBoundingSphere();
        }
      }
    });
    delete src.userData.coarse;
  }
  let revision=-1;
  return {
    update(camera:T.PerspectiveCamera,height:number){
      const eye=camera.position;
      view.revise(camera,height);
      for(const update of actors)update(eye,1,view);
      metrics.visible=metrics.fullRigs=metrics.proxies=0;
      for(const person of cast){
        if(person.userData.onScreen)metrics.visible++;
        if(person.userData.coarsePose)metrics.proxies++;else metrics.fullRigs++;
      }
      if(revision===view.version)return;
      revision=metrics.version=view.version;
      metrics.packed=metrics.rooms=metrics.houses=0;
      for(const update of refresh)update(eye,1,view);
    },
    dispose(){dispose.forEach(g=>g.dispose())}
  };
}
