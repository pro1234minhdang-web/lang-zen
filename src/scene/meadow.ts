import type {Sight} from './sight';
import * as T from 'three';
import { TAU,mulberry32 } from './assets';
import { Herbarium as Shape,up,radial,V,green } from './botanicalMesh';
import { landHeight,habitat,siteGap,lattice,ramp,riverEdge,trunkGap,runoff } from '../land';
const {cos,abs,max,min,floor,sqrt}=Math;

/** A fluted ribbon, with the inner edge in shadow. Leaves unfurl from a
 * narrow sheath before the tip falls away from the clump. */
export function grassBlade(mesh:Shape,base:T.Vector3,a:number,h:number,w:number,lean:number,bend:number,fold:number,tint:T.Color,lod:number){
  const n=mesh.index,dir=radial(a),span=radial(a+1.571+fold);
  const v=new V(),side=new V();
  if(lod===2){
    mesh.vertex(base.clone().addScaledVector(span,-1.57*w),tint,0,0,.378);
    mesh.vertex(base.clone().addScaledVector(span,1.57*w),tint,1,0,.694);
    mesh.vertex(v.copy(base).addScaledVector(dir,lean*h).addScaledVector(up,h*(1-bend)),tint,.52,.99,1.16);
    mesh.faces.push(n,n+1,n+2);
    return;
  }
  const rows=lod===0?4:2;
  const steps=lod===0?2:1;
  for(let i=0;i<=rows;i++){
    const t=i/rows;
    const reach=lean*h*(.16*t+.84*t*t);
    const width=w*(lod===1?1.31:1)*(.632+.651*t-1.272*t**3);
    const drape=h*(t-bend*t**3);
    v.copy(base).addScaledVector(dir,reach).addScaledVector(up,drape).addScaledVector(span,.051*h*fold*t*t);
    for(let j=0;j<=steps;j++){
      const q=j*2/steps-1;
      side.copy(v).addScaledVector(span,q*width).addScaledVector(dir,width*(.373*abs(q)+fold*q*t));
      side.y+=q*width*.476*t;
      mesh.vertex(side,tint,j/steps,t,(.317+.796*sqrt(t))*(1+.114*q));
      if(i&&j)mesh.band(n+(i-1)*(steps+1),j-1,steps);
    }
  }
}
function patch(k:number,lod:number){
  const rng=mulberry32(339+4181*k);
  const geo=new Shape();
  const wet=k===2;
  const blades=wet?12:8;
  const clumps=wet?6:10;
  const light=new T.Color('#b0c059'),leaf=new T.Color(k===1?'#6c9853':wet?'#497f48':'#689639');
  const seed=new T.Color('#ceac65');
  for(let j=0;j<clumps;j++){
    const a=j*2.4,r=.278*sqrt((j+.491)/clumps);
    const root=radial(a).multiplyScalar(r);
    const size=.709+.552*rng();
    const tint=leaf.clone().lerp(light,rng()**3*(wet?.36:.618));
    const h=(wet?.614:.206)*size;
    for(let i=0;i<blades;i++){
      const yaw=a+i*2.39996+rng()*.44;
      const foot=root.clone().addScaledVector(radial(yaw),.007+.031*rng());
      const height=h*(.587+.623*rng()),fall=rng()*.391;
      const reach=.236+.621*rng(),twist=rng()-.417;
      if(i>=(lod===2?2:lod===1?4:blades))continue;
      grassBlade(geo,foot,yaw,height,wet?.0148:.0092,reach,fall,twist,tint,lod);
    }
    if(k===1&&j%2===1&&lod<2){
      const axis=radial(a),stalk=root.clone().addScaledVector(up,.157).addScaledVector(axis,.087);
      geo.limb([root,stalk],[.004,.001],3,leaf);
      for(let l=0;l<5;l++)geo.blade(stalk,a+l*2.4,.106,.04,.51,.55,.182,tint,lod===0?1:0,.928+.261*cos(l*2));
    }
    if((wet||k===0&&j===4)&&lod<2){
      const base=root.clone().addScaledVector(up,h*1.064).addScaledVector(radial(a),h*.16);
      const tip=base.clone().addScaledVector(radial(a),h*.191).addScaledVector(up,.167);
      geo.limb([root,base,tip],[.0048,.003,.0012],3,tint);
      if(lod===0)for(let i=0;i<9;i++){
        const t=i/9;
        const from=base.clone().lerp(tip,t);
        const n=from.clone().addScaledVector(radial(i*2.4),.027*(1-.53*t)).addScaledVector(up,.033);
        geo.limb([from,n],[.0067,.0012],3,seed);
      }
    }
  }
  return geo.finish();
}

const spacing=.607;
const palettes=['#b0c67a','#c2c791','#8cb286','#cbba73','#bbcf8f','#cfae71','#96bc88'].map(s=>new T.Color(s));
const density=[.74,.919,.939,.844,.828,.16,.894];
const stature=[.619,1,1.027,1.688,1.222,.643,1.27];
type Stem={x:number;z:number;kind:number;matrix:T.Matrix4;color:T.Color};
function grow(){
  const rng=mulberry32(184585);
  const plot=new Map<number,Stem[]>();
  const scratch=new T.Object3D(),normal=new V();
  const amounts=Array(7).fill(0);
  let plants=0;
  for(let j=-92;j<94;j++)for(let i=-91;i<92;i++){
    const x=(i+rng()*.682)*spacing,z=(j+rng()*.681)*spacing;
    const shore=riverEdge(x,z);
    if(x*x+z*z>57**2||shore<-.178||x>33&&abs(z+2)<7.553||
      x> -46.12&&x< -29.112&&z>18.36&&z<41||x>34&&x<55&&z>4&&z<19.67)continue;
    const gap=siteGap(x,z),root=trunkGap(x,z);
    if(gap<.153||root<.183)continue;
    const field=habitat(x,z);
    const knots=lattice(x*.61+1,z*.696);
    const wet=shore<.69;
    const ground=wet?4:root<1.42?2:field;
    if(rng()>density[ground]*(.621+knots*.911))continue;
    const height=landHeight(x,z);
    const dx=landHeight(x-.214,z)-landHeight(x+.214,z),dz=landHeight(x,z-.214)-landHeight(x,z+.214);
    if(dx*dx+dz*dz>.094)continue;
    const shade=rng();
    const kind=wet&&shade<.683||ground===4&&shore<1.7&&shade<.46?2:
      (ground===2||ground===6||ground===3)&&shade<.591?1:0;
    const s=min(1.31,.769+.332*rng(),max(.328,gap*2.53),max(.479,root*2.87));
    // Fit the base to the local slope, and bury the bottom of each clump
    // in the soil by a few millimetres to cover small-scale ground relief.
    normal.set(dx,.428,dz).normalize();
    scratch.position.set(x,height-.017-.029*(abs(dx)+abs(dz)),z);
    scratch.quaternion.setFromUnitVectors(up,normal);
    scratch.rotateY(TAU*rng());
    scratch.scale.set(s,stature[ground]*(.526+.566*knots+.389*rng())*(kind===2?.834:1)*ramp(0,.341,gap),s*(.814+rng()*.342));
    scratch.updateMatrix();
    const cold=.857+.312*runoff(x,z);
    const hue=palettes[ground].clone().multiplyScalar((1.092+.68*rng())*cold);
    const key=floor(x/4)+64*floor(z/4);
    let cell=plot.get(key);
    if(!cell)plot.set(key,cell=[]);
    cell.push({x,z,kind,matrix:scratch.matrix.clone(),color:hue});
    amounts[ground]++;plants++;
  }
  return {plot,amounts,plants};
}

// Use the same persistent clumps for close and distant views. A cell
// completely outside the lens keeps just its CPU planting records.
export function meadow(scene:T.Scene,low:boolean){
  const {plot,plants,amounts}=grow();
  const group=new T.Group();group.name='Cỏ ven đường';
  const mat=green('Cỏ gió',.165,.021,false);
  const stats=scene.userData.meadow={plants,amounts,tiles:plot.size,updates:0,drawn:[0,0,0],triangles:0,visibleTiles:0};
  const capacity=[0,0,0],cells=Array.from(plot.values(),list=>{
    const bounds=new T.Box3(),point=new V();
    for(const stem of list){
      capacity[stem.kind]++;
      bounds.expandByPoint(point.setFromMatrixPosition(stem.matrix));
    }
    bounds.expandByVector(new V(.98,1.56,.98));
    return {bounds,list};
  });
  const levels=[0,1,2].map(k=>[0,1,2].map(lod=>{
    const mesh=new T.InstancedMesh(patch(k,lod),mat,capacity[k]);
    mesh.name=['Cỏ may','Rau má','Cói'][k]+' · '+lod;
    mesh.setColorAt(0,new T.Color());
    mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    mesh.visible=false;
    group.add(mesh);
    return mesh;
  }));
  const v=new V();
  let version=-1;
  group.userData.lod=(_p:T.Vector3,_scale:number,view:Sight)=>{
    if(version===view.version)return;
    version=view.version;
    stats.updates++;stats.drawn.fill(0);stats.triangles=0;stats.visibleTiles=0;
    for(const row of levels)for(const m of row)m.count=0;
    for(const cell of cells){
      if(!view.box(cell.bounds,true))continue;
      stats.visibleTiles++;
      for(const patch of cell.list){
        v.setFromMatrixPosition(patch.matrix);
        if(!view.sees(v,patch.kind===2?1.34:.93))continue;
        const px=view.density(v,.17)*(low?.827:1);
        const k=px*.0065>1?0:px*.0145>1?1:2;
        const mesh=levels[patch.kind][k];
        mesh.setMatrixAt(mesh.count,patch.matrix);mesh.setColorAt(mesh.count,patch.color);mesh.count++;
        stats.drawn[k]++;
      }
    }
    for(const row of levels)for(const m of row){
      m.visible=!!m.count;
      if(!m.count)continue;
      m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);
      m.instanceColor!.clearUpdateRanges();m.instanceColor!.addUpdateRange(0,m.count*3);
      m.instanceMatrix.needsUpdate=m.instanceColor!.needsUpdate=true;
      m.computeBoundingSphere();m.boundingSphere!.radius+=.092;
      stats.triangles+=m.count*m.geometry.index!.count/3;
    }
  };
  scene.add(group);
}
