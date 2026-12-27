import * as THREE from 'three';
import {rigidPieces} from './rigid';
import type { SceneMaterials } from './architecture';
import { parts } from './joinery';
import { rooms,roomId,doorstep,doorAngle,floorLevel } from '../rooms';

export function installDoors(scene:THREE.Scene,m:SceneMaterials) {
  const barrel=new THREE.CylinderGeometry(.032,.032,.21,12);
  const knob=new THREE.SphereGeometry(.042,12,8);
  const ring=new THREE.TorusGeometry(.069,.012,8,22);
  const rose=new THREE.CylinderGeometry(.081,.092,.029,12).rotateX(Math.PI/2);
  const brass=m.gold;
  const animate=rooms.map(h=>{
    const state=h.door={open:false,progress:0} as NonNullable<typeof h.door>;
    const base=floorLevel(h),half=(h.doorWidth??1.6)/2,dh=(h.doorHeight??2.55)-base;
    const pair=new THREE.Group();
    pair.name='door-'+roomId(h);
    const [x,z]=doorstep(h,.012);
    pair.position.set(x,base,z);pair.rotation.y=h.rotationY??0;
    pair.userData.door=state;
    scene.add(pair);
    const finish:Record<string,THREE.Material>={
      teak:m.woodDark,red:h.grand||[11,14,17,20].includes(h.seed??0)?m.woodRed:m.wood,
      gold:brass,jade:m.banhGreen,blue:m.roofEdge
    };
    const pivots=[-1,1].map(side=>{
      const pivot=new THREE.Group(),panel=new THREE.Group();
      pivot.position.x=side*half;pair.add(pivot);pivot.add(panel);
      panel.scale.set(-side*(half-.006)/.688,(dh-.014)/2.39,1);
      panel.position.set(-side*half*.5,.009-.144*panel.scale.y,0);
      parts.get('Leaf')!.traverse(child=>{
        if(!(child instanceof THREE.Mesh))return;
        const timber=new THREE.Mesh(child.geometry,finish[child.material.name]??m.wood);
        timber.applyMatrix4(child.matrixWorld);
        timber.castShadow=timber.receiveShadow=true;
        panel.add(timber);
      });
      const metal=(geo:THREE.BufferGeometry,u:number,y:number,v:number)=>{
        const piece=new THREE.Mesh(geo,brass);
        piece.position.set(-side*u,y,v);pivot.add(piece);
      };
      for(const y of [.23,dh/2,dh-.23])metal(barrel,.02,y,-.062);
      for(const face of [-1]){
        metal(rose,half-.137,1.09,face*.064);
        metal(knob,half-.137,1.09,face*.103);
        metal(ring,half-.137,1.028,face*.11);
      }
      rigidPieces(pivot,'hinge');
      return pivot;
    });
    return (dt:number,instant:boolean)=>{
      const previous=state.progress;
      state.progress=THREE.MathUtils.clamp(previous+(state.open?1:-1)*(instant?1:dt/.64),0,1);
      if(previous===state.progress)return;
      pivots[0].rotation.y=doorAngle(state.progress);
      pivots[1].rotation.y=-pivots[0].rotation.y;
    };
  });
  return (dt:number,instant:boolean)=>animate.forEach(step=>step(dt,instant));
}
