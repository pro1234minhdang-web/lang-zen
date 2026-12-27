import type {Sight} from './sight';
import * as T from 'three';
import {TAU,mulberry32} from './assets';
import {Herbarium as Shape,up,radial,V} from './botanicalMesh';
import {leafLight,layer} from './lookdev';
import type {WaterBody} from './fluidMesh';

const {PI,sin,cos,max,abs}=Math;
const tint=(hex:string)=>new T.Color(hex);
const stem=tint('#658433'),yellow=tint('#ffc648'),pollen=tint('#fab427');

// Water lotus leaves are peltate. Sixteen raised veins spread from a
// depressed central navel, and the scalloped rim catches the light.
function plate(lod:number,upturned:boolean){
  const g=new Shape();
  const near=lod===0;
  const count=near?80:32,rings=near?9:4,lift=upturned?.197:.016;
  const green=tint(upturned?'#407557':'#367764');
  function surface(a:number,t:number){
    const radius=(upturned?.255:.314)*t*(1+.057*cos(3*a)+.052*sin(5*a)+.023*cos(13*a+t));
    const p=radial(a).multiplyScalar(radius);
    p.y=lift+.013*t+(upturned?.104:.043)*t*t+.007*cos(16*a-.41*t)*t+
      (.012*sin(5*a)+.036*cos(a+.096))*t**3;
    return p;
  }
  for(let i=0;i<=rings;i++)for(let j=0;j<=count;j++){
    const t=i===0?.001:i/rings,a=TAU*j/count;
    const rib=cos(16*a-.41*t);
    g.vertex(surface(a,t),green,j/count,t,.771+.146*rib+.384*t);
    if(i&&j)g.band((i-1)*(count+1),j-1,count);
  }
  g.limb([new V(.068,-.558,-.077),new V(-.025,-.146,.017),new V(0,lift,0)],[.009,.0078,.009],6,stem);
  if(near){
    const vein=tint('#85aa67');
    for(let i=0;i<16;i++){
      const points=T.MathUtils.degToRad(22.5*i);
      const path=[.016,.213,.43,.68,.88].map(f=>surface(points+.025*f,f));
      g.limb(path,[.0038,.0029,.0024,.0014,.0003],3,vein);
    }
    const center=new V(0,lift+.004,0);
    g.limb([center.clone().addScaledVector(up,-.005),center,center.clone().addScaledVector(up,.004)],[.016,.012,.001],12,tint('#a1bc68'));
  }
  return g.finish();
}

function flower(lod:number,phase:number){
  const g=new Shape(),rng=mulberry32(774+phase);
  const open=phase===2,bud=phase===0,near=lod===0;
  const center=new V(0,bud?.536:open?.278:.394,0);
  const end=center.clone().addScaledVector(up,.016);
  g.limb([new V(.086,-.587,.063),new V(.041,-.081,.024),new V(-.009,.11,.007),center,end],
    [.0092,.0079,.0076,.012,.026],near?8:4,stem,.073);
  const pale=tint('#ffe2d6'),tip=tint('#de366b'),inner=tint('#fff1c2');
  const rays=bud?10:open?27:23;
  for(let i=0;i<rays;i++){
    const a=i*2.39996+.046*rng(),t=i/rays;
    const axis=radial(a),tan=radial(a+PI/2);
    const sep=i<5;
    const spread=(bud?.018:open?.158-.126*t:.092-.082*t)*(.951+rng()*.131);
    const rise=(bud?.153:open?.047+.105*t:.101+.068*t)*(.947+rng()*.129);
    const n=g.index;
    const steps=near?8:4,bands=near?6:2;
    const rosy=tip.clone().lerp(pale,rng()*.414);
    for(let j=0;j<=steps;j++){
      const u=j/steps;
      const shoulder=Math.pow(max(.001,sin(PI*Math.pow(u,.827))),.736);
      const width=(bud?.027:.05-.018*t)*shoulder;
      const swell=(bud?.029:.038)*shoulder;
      const c=sep&&bud?stem.clone().lerp(rosy,.932*u):inner.clone().lerp(pale,Math.min(1,u*3)).lerp(rosy,.823*u**1.44);
      for(let k=0;k<=bands;k++){
        const r=k*2/bands-1;
        const offset=width*r;
        const v=center.clone()
          .addScaledVector(axis,.008+u*spread+swell*(1-.537*t)-width*.297*r*r)
          .addScaledVector(tan,offset+.009*u*u*sin(i))
          .addScaledVector(up,.013*t+rise*u-.018*shoulder+.012*shoulder*r*r);
        g.vertex(v,c,k/bands,u,(.551+.763*Math.sqrt(u)+.078*cos(k*PI))*(1-.167*abs(r)));
        if(j&&k)g.band(n+(j-1)*(bands+1),k-1,bands);
      }
    }
  }
  if(!bud){
    const pod=center.clone().addScaledVector(up,.071);
    g.limb([center,pod.clone().addScaledVector(up,-.015),pod,pod.clone().addScaledVector(up,.002)],
      [.012,.022,.031,.0001],near?18:8,yellow);
    if(near)for(let j=0;j<11;j++){
      const seed=pod.clone().addScaledVector(radial(j*2.4),.025*Math.sqrt(j/11));
      g.limb([seed,seed.clone().addScaledVector(up,.0036),seed.clone().addScaledVector(up,.0041)],[.0028,.0027,.0003],5,stem);
    }
    for(let i=0;i<(near?50:14);i++){
      const a=i*2.4;
      const root=end.clone().addScaledVector(radial(a),.021);
      const head=root.clone().addScaledVector(radial(a),.012+.012*sin(i)).addScaledVector(up,.037+.017*rng());
      g.limb([root,head,head.clone().addScaledVector(up,.0061)],[.0008,.00233,.0006],3,pollen);
    }
  }
  return g.finish();
}

type Location={x:number;z:number;size:number;a:number;kind:number};
function patches(area:string){
  const lake=area==='spring-pond',rand=mulberry32(lake?4712:2961);
  const seeds:Location[]=[];
  const centers=lake?[[41.73,12.594],[43.921,13.628],[40.32,17.663],[42.052,18.817],[43.631,17.827]]:
    [[-26.665,9.61],[-22.204,11.334],[-26.862,14.014],[-22.339,16.24],[-26.82,19.818],[-22.274,22.952],
     [-22.184,.218],[-26.732,-4.41],[-26.766,-15.315],[-22.463,-20.139],[-26.589,39.174]];
  centers.forEach(([x,z],i)=>{
    for(let j=0;j<10;j++){
      const a=TAU*rand(),r=j<2?j*.486:.579+rand()*.524;
      const u=x+sin(a)*r,v=z+cos(a)*r;
      const kind=j===0?(i%3===1?3:4):j===1?2:j%4?0:1;
      if(lake&&(abs(v-15.254)<1.561||Math.hypot((u-42.05)/3.077,(v-15.496)/4.991)>.823))continue;
      if(!lake&&(abs(u+24.5)>2.76||abs(u+24.5)<1.613))continue;
      if(seeds.some(s=>(s.x-u)**2+(s.z-v)**2<(s.kind>1||kind>1?.352:.475)**2))continue;
      seeds.push({x:u,z:v,size:.779+.323*rand(),kind,a});
    }
  });
  return seeds;
}

/** Batched even while floating. Use the solved local tangent rather than
 * rotating a collection of flat discs through the water. */
export function waterGarden(scene:T.Scene,water:WaterBody[],low:boolean){
  const greens=new T.MeshStandardMaterial({name:'Lá sen',roughness:.451,vertexColors:true,side:T.DoubleSide});
  const silk=new T.MeshStandardMaterial({name:'Sen hồng',roughness:.614,vertexColors:true,side:T.DoubleSide});
  leafLight(greens);leafLight(silk);
  for(const m of [greens,silk])layer(m,'lotus-silk-'+m.name,s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*${m===greens?'.157':'.317'};
    `);
  });
  const graphics=[0,1,2,3,4].map(i=>[0,1].map(l=>i<2?plate(l,i===1):flower(l,i-2)));
  const group=new T.Group();group.name='Đầm sen';
  const all=water.filter(w=>w.name==='river'||w.name==='spring-pond').flatMap(w=>patches(w.name).map(p=>({...p,w})));
  const batches=graphics.map((pair,i)=>pair.map(g=>{
    const count=all.filter(p=>p.kind===i).length;
    const m=new T.InstancedMesh(g,i<2?greens:silk,count);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false;
    m.count=0;m.receiveShadow=true;
    group.add(m);
    return m;
  }));
  const pivot=new T.Object3D(),normal=new V();
  const info=scene.userData.lotus={sites:all.map(p=>[p.x,p.z,p.kind,p.w.name]),counts:[0,0]};
  const point=new V();group.userData.lod=(_p:T.Vector3,_scale:number,view:Sight)=>update(view);
  scene.add(group);
  function update(view?:Sight){
    for(const pair of batches)for(const m of pair)m.count=0;
    info.counts.fill(0);
    for(const p of all){
      const {x,z,kind,w}=p;
      point.set(x,w.y,z);
      if(view&&!view.sees(point,.54))continue;
      const level=view&&view.density(point,.21)*p.size*.01<(low?1.18:1)?1:0;
      const m=batches[kind][level];
      pivot.position.set(x,w.heightAt(x,z),z);
      const k=kind===0?.4:1.8;
      normal.set(w.heightAt(x-.2,z)-w.heightAt(x+.2,z),k,w.heightAt(x,z-.2)-w.heightAt(x,z+.2)).normalize();
      pivot.quaternion.setFromUnitVectors(up,normal);
      pivot.rotateY(p.a);pivot.scale.setScalar(p.size);pivot.updateMatrix();
      m.setMatrixAt(m.count++,pivot.matrix);
      info.counts[level]++;
    }
    for(const pair of batches)for(const m of pair){
      m.visible=!!m.count;
      if(m.count)m.instanceMatrix.needsUpdate=true;
    }
  }
  update();
}

/** Creased paper sides of the floating lights. The template uses the same
 * long Y axis and hull centre as the eight buoyant folds in festival.ts. */
export function foldedPaper(){
  const geo=new Shape();
  const tint=new T.Color(1,.836,.752),bright=new T.Color(1,1.6,1.4);
  for(let i=0;i<=6;i++){
    const t=i/6,y=t*2-1;
    const half=(.374+.922*sin(PI*t**.86))*(1-.687*t**7);
    for(let j=0;j<=4;j++){
      const q=(j-2)*.5;
      const x=(.78-abs(q))*.991+.16*t-.26*sin(t*PI);
      geo.vertex(new V(x,y+.21*(1-abs(q))*t**3,q*half),i===6||j===2?bright:tint,j/4,t,.641+.528*t);
      if(j&&i)geo.band((i-1)*5,j-1,4);
    }
  }
  return geo.finish();
}
