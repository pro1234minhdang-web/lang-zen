import * as T from 'three';
import { relief } from './leafSurface';
import { layer } from './lookdev';
import type { OrchardTreeSpec, GroveSpec } from './architecture';
import { mulberry32,TAU } from './assets';
import { Herbarium as Shape,green,V,up,radial } from './botanicalMesh';
import { kumquat } from './kumquat';
import { groveBark } from './gardenAssets';
import { bedLevels,type Planting } from './botany';
import { landHeight,siteGap,trunkGap,eaveGap,treeSite,riverEdge,registerTrunk,floraSolids } from '../land';

const {sin,cos,PI,min,max}=Math;
const color=(hex:string)=>new T.Color(hex);
const species=['Xoài','Nhãn','Đa','Chuối','Tre','Giáng hương','Quất'];
function crown(kind:number,detail:number){
  const rand=mulberry32(13513+kind*1339);
  const wood=new Shape(),leaves=new Shape();
  const close=!detail,mid=detail===1,far=detail===2;
  const fig=kind===2,longan=kind===1,tall=kind===5;
  const X=[.063,-.22,.13,0,0,.218][kind],Z=[.317,-.184,-.26,0,0,.151][kind];
  const tint=color(fig?'#d0c3a6':longan?'#ccbba3':'#e5d9c7');
  const leaf=color(['#488451','#66964b','#487552','','','#487e54'][kind]);
  const fresh=color(fig?'#84ae6b':longan?'#b0bc51':'#98b145');
  const rise=tall?4.873:fig?2.167:longan?2.654:2.376;
  const girth=tall?.292:fig?.442:longan?.217:.244;
  const shift=new V(X,0,Z);
  const base=new V(0,-.213,0),fork=new V(X,rise,Z);
  const v=(x:number,y:number,z:number)=>new V(x,y,z);
  const n=close?24:mid?11:6;
  const p=[base,v(-X*.184,.028,-Z*.14),v(-X*.118,.19,-Z*.07),v(X*.37,.63,.061),v(X*.63,rise*.518,-Z*.161),
    v(X*1.143,rise*.804,Z*.742),fork,v(X*1.466,rise+.497,Z+.04)];
  const leader=p[7].clone().addScaledVector(up,.738).addScaledVector(radial(1.773),.295);
  const bud=leader.clone().addScaledVector(up,1.537).addScaledVector(radial(.89),.222);
  wood.bough([...p,leader,bud],[1.74,1.59,1.31,1.082,.922,.879,.853,.61,.342,.016].map(t=>t*girth),n,tint,.108,.94,close?4:mid?2:1);
  // The sinuous root fan and projecting buttresses leave no visible pole end.
  const flare=fig?10:7;
  for(let i=0;i<flare;i++){
    const a=TAU*i/flare+rand()*.431,reach=(fig?1.388:.901)*(.76+rand()*.26);
    const side=radial(a);
    const root=[p[4].clone(),p[3].clone().addScaledVector(side,girth*.62),
      side.clone().multiplyScalar(girth*1.12).addScaledVector(up,.236),
      radial(a+.12).multiplyScalar(reach*.682).addScaledVector(up,.062),
      radial(a+.249*(i%2?1:-1)).multiplyScalar(reach).addScaledVector(up,-.178)];
    if(!far)wood.bough(root,[.25,.512,.454,.254,.044].map(t=>t*girth),close?11:5,tint,.101,1,close?3:1);
    if(close){
      const toe=radial(a-.274).multiplyScalar(reach*.941).addScaledVector(up,-.092);
      wood.limb([root[2],root[3].clone().lerp(toe,.32),toe],[girth*.19,girth*.131,.01],6,tint,.186);
    }
  }
  // Grow from a crooked shoot. Longan has opposite leaflets along a
  // rachis. On mango, a flush of long drooping leaves spirals around the
  // terminal bud. The younger tips redden in the light.
  const fan=(base:T.Vector3,az:number,seed:number,tier:number)=>{
    const rng=mulberry32(seed);
    const flush=rng(),bronze=kind===0&&flush>.913;
    const c=leaf.clone().lerp(bronze?color('#c87b49'):fresh,flush**3*.624).multiplyScalar(.749+tier*.393);
    const count=longan?5:fig?6:5;
    for(let j=0;j<count;j++){
      const a=az+2.399963*j+.391*rng();
      const h=(longan?.568:fig?.592:.601)*(.816+.526*rng());
      const axis=radial(a),lateral=radial(a+Math.PI/2);
      const start=base.clone(),elev=(j===0?.563:.138)+.247*rng()-.176*(j%2);
      const end=base.clone().addScaledVector(axis,h*(j===0?.611:1)).addScaledVector(up,elev);
      const center=start.clone().lerp(end,.461).addScaledVector(up,.096).addScaledVector(lateral,.052*cos(j+seed));
      const hue=c.clone().multiplyScalar((j===0?1.109:.765)+.281*rng());
      // Skip fine twig rings in the distant crown, keep the same extremities.
      if(!far)wood.limb(mid?[start,end]:[start,center,end],mid?[.013,.003]:[.015,.0071,.0027],3,tint,.04);
      else if(j<4)wood.limb([start,start.clone().lerp(end,.724)],[.013,.004],3,tint);
      const num=longan?10:fig?7:8;
      for(let q=0;q<num;q++){
        const r0=rng(),r1=rng(),r2=rng(),r3=rng(),r4=rng();
        if(far&&(j>=4||q!==1&&q!==4&&q!==num-1)||mid&&q%4===0)continue;
        const t=longan?.177+.819*Math.floor(q/2)/4:.117+.861*q/(num-1);
        const point=far?start.clone().lerp(end,t*.724):mid?start.clone().lerp(end,t):
          t<.461?start.clone().lerp(center,t/.461):center.clone().lerp(end,(t-.461)/.539);
        const side=q%2===0?1:-1;
        const yaw=a+(longan?side*(1.196-.504*t):Math.sin(q*2.4+seed)*1.338)+.367*(r0-.5);
        const size=(.827+.441*r1)*(far?1.566:mid?1.093:1);
        const span=(longan?.288:fig?.343:tall?.365:.453)*size;
        const wide=(longan?.053:fig?.109:tall?.081:.074)*(far?1.877:mid?1.189:1);
        const lift=(longan?.376:fig?.26:.374)+.624*(r2-.528)+(t-.5)*.244;
        const roll=(r3-.517)*1.212;
        const effect=far?-2:mid?(q%3===1?-2:0):1;
        leaves.blade(point,yaw,span,wide,lift,fig?.446:longan?.518:tall?.58:.794,roll,hue,effect,.88+.244*r4);
      }
    }
  };
  fan(bud,.89,16123+kind,.81);
  const arms=fig?9:7,span=fig?2.19:tall?1.689:longan?1.99:2.083;
  for(let i=0;i<arms;i++){
    const az=2.399963*i+.114*rand(),side=i%2===1?-1:1;
    const t=i/(arms-1);
    const start=t<.42?p[5].clone().lerp(p[6],.377+t*1.29):
      p[6].clone().lerp(p[7],(t-.42)*1.243);
    const run=(.861+.173*rand())*(1-.517*t*t)*span;
    const tip=radial(az).multiplyScalar(run).add(shift).addScaledVector(up,rise+.807+t*(tall?3.468:longan?2.151:1.856));
    const elbow=start.clone().lerp(tip,.371).addScaledVector(radial(az-.91*side),.213).addScaledVector(up,.21);
    const knot=start.clone().lerp(tip,.72).addScaledVector(radial(az+.784*side),.167).addScaledVector(up,-.052);
    const collar=start.clone().lerp(elbow,.29).addScaledVector(up,.067);
    const heel=start.clone().addScaledVector(up,-girth*.327);
    // Let the branch emerge through a flared collar embedded in the bole.
    const reach=[heel,collar,elbow,knot,tip];
    wood.bough(reach,[girth*.647,girth*.526,girth*.357,girth*.168,.014],close?14:mid?7:4,tint,.088,1,close?4:mid?2:1);
    if(close){
      const streak=radial(az);
      const ridge=heel.clone().addScaledVector(streak,girth*.634);
      wood.bough([heel.clone().addScaledVector(up,-.37).addScaledVector(streak,girth*.608),ridge,
        collar.clone().addScaledVector(streak,girth*.18).addScaledVector(up,-girth*.274),elbow],
        [.29,.327,.332,.176].map(x=>x*girth),7,tint,.09);
    }
    if(fig&&!far&&i<6){
      // Pendulous aerial roots begin on visible branches, with irregular
      // taper above the ground. No second trunk across a nearby path.
      for(let j=0;j<4;j++){
        const root=elbow.clone().lerp(knot,.169*j);
        const end=root.clone().addScaledVector(up,-(.421+.379*sin(j*.54+i)+.674*(i%3)/2));
        end.x+=.063*sin(i+j);end.z+=.068*cos(j*4);
        const mid=root.clone().lerp(end,.624).addScaledVector(radial(i+j),.057);
        wood.bough([root,mid,end],[.023,.011,.0024],5,tint,.042,1,close?3:1);
      }
    }
    // A second, outward fork at each bend. Six tips, staggered in height.
    const offsets=[-1.206,1.168,-.712,.731,-.123,.189];
    for(let k=0;k<offsets.length;k++){
      const root=k<2?elbow:k<4?knot:tip;
      const a=az+offsets[k]+.168*(rand()-.5);
      const delta=.542+rand()*.561;
      const target=root.clone().addScaledVector(radial(a),delta).addScaledVector(up,(k===5?.777:k<2?.182:.036)+rand()*.488);
      const origin=root.clone().lerp(target,.536).addScaledVector(radial(a-.913),.137).addScaledVector(up,.096);
      if(!far)wood.bough([root,origin,target],[.052*(1-k*.086),.024,.005],close?7:3,tint,.068,1,close?3:1);
      else wood.limb([root,target],[.047,.013],3,tint);
      fan(target,a,3431*kind+1731*i+47*k,t);
      if(k%2===0&&(!far||k===2))fan(origin,a+(k===2?.671:-.661),5937*kind+1234*i+73*k,t*.7);
    }
  }
  return [wood.finish(),leaves.finish()];
}

function banana(detail:number){
  const trunk=new Shape(),fronds=new Shape();
  const close=detail===0,far=detail===2;
  const stem=color('#abb865'),edge=color('#8c5c2d');
  const normal=color('#659942'),sunny=color('#b1be52');
  for(let plant=0;plant<2;plant++){
    const origin=plant?new V(.519,-.094,-.302):new V(0,-.131,0);
    const size=plant?.59:1;
    const top=origin.clone().addScaledVector(new V(.146,2.837,.123),size);
    const path=[origin,origin.clone().lerp(top,.174),origin.clone().lerp(top,.734),top];
    trunk.limb(path,[.226,.18,.126,.092].map(t=>t*size),close?16:7,stem,.112);
    if(!far)for(let i=0;i<9;i++){
      const a=i*2.39996,dir=radial(a);
      const n=trunk.index;
      for(let j=0;j<6;j++){
        const t=j/5;
        for(let k=0;k<=4;k++){
          const f=t*(.67+.31*sin(i))*(1-.026*(k-2)**2);
          const r=(.205-.094*f+max(0,t-.658)**2*(.218+.21*cos(i)))*size;
          const p=origin.clone().lerp(top,f).addScaledVector(radial(a+(k-2)*.218),r).addScaledVector(dir,t**6*.123);
          p.y+=.026*k-.052;
          trunk.vertex(p,edge.clone().lerp(stem,.17+.52*t),k*.071,t*1.3,.92+.16*cos(k*3.15));
          if(j&&k)trunk.band(n+(j-1)*5,k-1,4,false);
        }
      }
    }
    const count=plant?8:14;
    for(let i=0;i<count;i++){
      const a=i*2.39996+plant;
      const dir=radial(a),side=radial(a+PI/2);
      const r=i/count,elev=-.583+1.81*r;
      const base=top.clone().addScaledVector(up,-.25*(1-r)*size);
      const length=(1.775+.434*sin(a*1.57)+.331*cos(i*5.99))*size;
      const light=normal.clone().lerp(sunny,r*r*.649);
      const line=(t:number)=>base.clone()
        .addScaledVector(dir,length*(t*cos(elev)+.21*t*t))
        .addScaledVector(up,length*(t*(sin(elev)+.5)-.564*t*t))
        .addScaledVector(side,length*(t*t*.181*cos(i*.642)));
      const steps=far?6:close?31:12;
      trunk.limb(Array.from({length:7},(_,j)=>line(j/6)),[.038,.031,.023,.014,.011,.005,.001].map(t=>t*size),far?3:6,sunny);
      for(const s of [-1,1]){
        const n=fronds.index;
        const width=close?4:2;
        for(let j=0;j<=steps;j++){
          const t=.131+.866*j/steps;
          const taper=sin(PI*((t-.131)/.869)**.842)**.584;
          // A tear stops short of the midrib, giving broad, wind-split tips.
          const split=!far&&j>2&&j<steps-1&&((j*31+i*17+s*6)%7===0||j===steps-3&&i%3===0);
          const span=.39*taper*size*(.94+.12*sin(47*t+i+s));
          for(let k=0;k<=width;k++){
            const u=k/width;
            const reach=(split&&k>1?.23:1)*span;
            const v=line(t).addScaledVector(side,s*reach*u).addScaledVector(dir,.12*reach*u+.045*sin(i*11+t*26)*u*u);
            v.y+=reach*(u*(.46+s*.19*sin(i))-.577*u*u+.054*u*cos(t*46+s));
            const tint=k?light:sunny;
            fronds.vertex(v,tint,.5+.493*u*s,t,(.661+.4*t)*(1-.12*u+.073*sin(86*t)));
            if(k&&j)fronds.band(n+(j-1)*(width+1),k-1,width,s>0);
          }
        }
      }
    }
    if(!plant&&!far){
      const stem=[top,new V(.62,2.75,.21),new V(.861,2.49,.327),new V(.871,1.758,.316)];
      fronds.limb(stem,[.046,.039,.027,.011],6,normal);
      for(let tier=0;tier<4;tier++)for(let i=0;i<7;i++){
        const q=new V(.86,2.322-tier*.113,.32);
        const d=radial(i*TAU/7+tier*.52).multiplyScalar(.174-tier*.013);
        fronds.limb([q,q.clone().addScaledVector(d,.91),q.clone().addScaledVector(d,1.137).addScaledVector(up,.072),
          q.clone().addScaledVector(d,.98).addScaledVector(up,.156)],[.026,.033,.025,.003],close?6:3,sunny,.123);
      }
      const bloom=stem[3];
      fronds.limb([bloom,bloom.clone().addScaledVector(up,-.071),bloom.clone().addScaledVector(up,-.182),bloom.clone().addScaledVector(up,-.273)],
        [.021,.071,.052,.001],10,color('#98345e'),.07);
    }
  }
  return [trunk.finish(),fronds.finish()];
}
function bamboo(detail:number){
  const stems=new Shape(),fans=new Shape();
  const far=detail===2,near=detail===0;
  const rind=color('#95aa53'),edge=color('#dad67c'),shade=color('#567f3f');
  const h=6.73,step=h/17;
  const spine=(y:number)=>new V(.017*sin(y*2.01)+.014*y*y,y,.081*sin(y*.74)+.0017*y*y);
  const diameter=(y:number)=>.076-.0041*y-.038*(y/h)**4;
  const path:T.Vector3[]=[],radius:number[]=[];
  for(let i=0;i<=17;i++){
    const y=i*step;
    path.push(spine(y));radius.push(diameter(y));
    if(!far&&i>0&&i<17){
      const track=[y-.027,y-.012,y+.002,y+.01,y+.028];
      const rad=[1.011,1.113,1.139,1.092,1.016].map(k=>diameter(y)*k);
      stems.limb(track.map(spine),rad,near?10:5,i%3===0?edge:rind,.022);
      if(near)stems.limb([spine(y-.006),spine(y+.002)],[1.164,1.162].map(k=>diameter(y)*k),10,edge,.013);
    }
    if(i<5||i>16)continue;
    const a=i*2.4;
    const origin=spine(y),span=(.64+.213*cos(a))*(1-.44*(i/17)**2);
    const d=radial(a);
    const elbow=origin.clone().addScaledVector(d,span*.45).addScaledVector(up,.381);
    const tip=origin.clone().addScaledVector(d,span).addScaledVector(up,.47+.163*cos(i*1.86));
    stems.limb([origin,elbow,tip],[.017,.009,.003],near?5:3,rind);
    for(let j=0;j<(far?1:3);j++){
      const root=j?elbow:tip;
      const yaw=a+[-.16,1.14,-1.25][j];
      const twig=root.clone().addScaledVector(radial(yaw),.371).addScaledVector(up,.027+.21*sin(a*5+j));
      if(!far)stems.limb([root,twig],[.009,.002],3,shade);
      const amount=far?4:near?9:6;
      for(let k=0;k<amount;k++){
        const p=root.clone().lerp(twig,far?.07:k/amount);
        const len=.346+.093*sin(i*19+k*6.87);
        const da=.779*(k%2?1:-1)+.13*cos(k);
        fans.blade(p,yaw+da,len*(far?1.338:1),far?.065:near?.03:.044,.328+.214*sin(k+i),.644,.31*sin(k*.734),
          k%4===1?rind:shade,near?1:far?-1:0,.92+.103*sin(i+k));
      }
    }
  }
  stems.limb(path,radius,near?10:6,rind,.037);
  return [stems.finish(),fans.finish()];
}

const highlandFruit=[
  [36,-6.8,.89],[38,2.8,.83],[33,-6.9,.81],[49.86,18.388,.96],
  [55.23,11.64,1.186],[53.8,17.53,1.055],[45.3,20.488,.907],
];
const highlandBamboo=[[40,4.638],[45.667,5.211],[38.541,11.26],[46.07,18.21],[50.624,8.273],[51.277,17.82],[53.62,11.7],[36.9,18.76]];
const halfWidth=[4.12,3.68,4.45,3.16,1.91,3.68,1.36];
const radius=[.271,.242,.481,.224,.077,.331,.123];
const roots=[.86,.77,1.236,1.003,.202,.88,.346];
export function plantCanopies(scene:T.Scene,specs:OrchardTreeSpec[],groves:GroveSpec[],low:boolean){
  const rand=mulberry32(625384),patches=species.map(()=>[] as Planting[]);
  const sprout=new T.Object3D();
  const report=scene.userData.forest={missed:0,nominal:0,moved:0,
    counts:species.map(()=>0),models:[] as {name:string;wood:number[];leaf:number[]}[],
    plants:floraSolids};
  function suitable(x:number,z:number,kind:number,scale:number){
    const r=roots[kind]*scale;
    if(!treeSite(x,z,r,halfWidth[kind]*scale)||siteGap(x,z)<r+.164||
      eaveGap(x,z)<halfWidth[kind]*scale||trunkGap(x,z)<(kind===4?.44:1.749)*scale)return false;
    const y=landHeight(x,z);
    for(let d=0;d<4;d++){
      if(Math.abs(y-landHeight(x+r*.83*sin(d*PI/2),z+r*.83*cos(d*PI/2)))>.196*scale)return false;
    }
    return true;
  }
  function place(x:number,z:number,kind:number,scale:number,gold=false){
    const yaw=rand()*TAU;
    const spread=scale*(.893+rand()*.104),height=scale*(.962+rand()*.087);
    const y=landHeight(x,z);
    sprout.position.set(x,y-(kind===4?.065:0),z);
    sprout.scale.set(spread,height,spread*(.927+rand()*.078));
    sprout.rotation.set(0,yaw,0);sprout.updateMatrix();
    const tint=color(gold?'#ffc071':rand()<.39?'#dff4fd':'#fffbdf').multiplyScalar(.89+rand()*.287);
    patches[kind].push({matrix:sprout.matrix.clone(),tint});
    registerTrunk(x,z,spread*radius[kind],species[kind]);
    if(kind===3){
      const p=new V(.519,0,-.302).applyMatrix4(sprout.matrix);
      registerTrunk(p.x,p.z,.147*spread,'Chuối con');
    }
    report.counts[kind]++;
  }
  function plant(x:number,z:number,kind:number,scale:number,gold=false,limit=75){
    report.nominal++;
    // Keep a tree on its own bank, within its original block. A failed
    // search leaves a gap instead of forcing a crown into the nearest roof.
    for(let j=0;j<limit;j++){
      const angle=2.39996323*j+x*.817+z*.63;
      const d=.782*Math.sqrt(j);
      const u=x+d*cos(angle),v=z+d*sin(angle);
      if((u+24.5)*(x+24.5)<0||!suitable(u,v,kind,scale))continue;
      if(j>0)report.moved++;
      place(u,v,kind,scale,gold);
      return [u,v];
    }
    report.missed++;
  }
  for(const [i,spec] of [...specs,...highlandFruit.map(([x,z,scale])=>({x,z,scale}))].entries()){
    const kind=[0,1,2,3,1,0,3,1,0,2,1,3,0][i%13];
    if(!plant(spec.x,spec.z,kind,min(1.29,max(.829,spec.scale*.946)))&&Math.hypot(spec.x,spec.z)<41){
      plant(spec.x,spec.z,6,.886+rand()*.19,false,33);
    }
  }
  for(const [x,z] of [[-18.681,15.862],[-18.294,21.589],[-17.579,24.035],[18.151,13.822],
    [25.782,11.809],[12.047,22.778],[-13.869,29.082],[6.987,37.862],[-7.112,37.671],
    [-33.79,10.393],[-35.61,8.591],[-35.794,11.275],[18.682,9.62]]){
    plant(x,z,6,.841+.305*rand(),false,12);
  }
  for(const spec of [...groves,...highlandBamboo.map(([x,z],i)=>({x,z,count:8+i%4,scale:.808+rand()*.424,gold:i%4===1}))]){
    const s=spec.scale;
    const centre=plant(spec.x,spec.z,4,s,spec.gold,46);
    if(!centre)continue;
    let count=1;
    for(let i=0;i<42&&count<spec.count;i++){
      const a=2.39996*i;
      const d=(.392+.776*rand())*s;
      const x=centre[0]+d*sin(a),z=centre[1]+d*cos(a);
      const size=(.692+.384*rand())*s;
      if(eaveGap(x,z)<halfWidth[4]*size||siteGap(x,z)<.39||trunkGap(x,z)<.237||
         riverEdge(x,z)<.429||Math.abs(landHeight(x,z)-landHeight(centre[0],centre[1]))>.153)continue;
      place(x,z,4,size,spec.gold&&count%4!==2);count++;
    }
  }
  // Broadleaf windbreak on the valley rim. Irregular arcs leave views up
  // to the ridge and two open gaps along the river.
  for(let i=0;i<80;i++){
    const a=TAU*(i+rand()*.551)/80;
    const d=40+10*rand()+2.21*sin(5*a);
    const k=i%5===1?0:i%5===3?1:5;
    plant(sin(a)*d,cos(a)*d,k,.867+rand()*.417,false,36);
  }
  const leaf=green('Tán cây',.127,.014,true);
  const shade=relief(green('Lá vườn',.147,.014,false));
  const plantain=relief(green('Lá chuối',.163,.021,false),true);
  const cane=new T.MeshStandardMaterial({name:'Thân bẹ',roughness:.622,vertexColors:true,side:T.DoubleSide});
  layer(cane,'grove-sheaths',s=>{
    s.vertexShader='varying vec2 culm;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nculm=uv;');
    s.fragmentShader='varying vec2 culm;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float grain=(.049*sin(201.*culm.x+sin(culm.y*12.))+.041*cos(culm.x*332.+7.*culm.y));
      diffuseColor.rgb*=1.+grain*(1.-smoothstep(.002,.02,fwidth(culm.x)));
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.187,.189,.136);
    `);
  });
  patches.forEach((patch,kind)=>{
    if(!patch.length)return;
    const tiers=[0,1,2].map(lod=>kind===6?kumquat(lod):kind===4?bamboo(lod):kind===3?banana(lod):crown(kind,lod));
    const name=species[kind];
    report.models.push({name,wood:tiers.map(t=>t[0].index!.count/3),leaf:tiers.map(t=>t[1].index!.count/3)});
    const stem=bedLevels(name+' · thân',tiers.map(t=>t[0]),kind===3||kind===4?cane:groveBark,patch,[.0117,.0337],true);
    const foliage=bedLevels(name+' · tán',tiers.map(t=>t[1]),leaf,patch,[.0094,.0291]);
    const close=foliage.children[0] as T.InstancedMesh;
    close.material=kind===3?plantain:shade;
    if(!low&&kind!==4)foliage.children[1].castShadow=true;
    if(kind===6){
      const peel=new T.MeshStandardMaterial({name:'Quất chín',vertexColors:true,roughness:.406,side:T.DoubleSide,emissive:'#cb6813',emissiveIntensity:.188});
      scene.add(bedLevels('Quất · quả',tiers.map(t=>t[2]),peel,patch,[.0067,.0178]));
    }
    scene.add(stem,foliage);
  });
}
