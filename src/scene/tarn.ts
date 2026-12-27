import type {Sight} from './sight';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { frostGrade,tarn } from '../reaches';
import { Carpenter,tiledSlope } from './exteriors';
import { board,waySign } from './pass';
import { cloudPines } from './rime';
import { mulberry32,TAU } from './assets';
import type { SceneMaterials } from './architecture';
import type { StoneKit } from './scans';
import type { LanternSystem } from './lanterns';

const pi=Math.PI;
const {x:cx,z:cz,deck:y,width,depth,ice}=tarn;
const {sin,cos,abs,sqrt}=Math;
type P=[number,number,number];
function ground(x:number,z:number){
  const a=Math.max(0,abs(x-cx)-7.04),b=Math.max(0,abs(z-cz)-6.32);
  const rim=Math.min(1,Math.hypot(a,b)/8.82);
  const bowl=Math.hypot((x-cx)*2/width,(z-cz)*2/depth);
  const shoulder=1-T.MathUtils.smoothstep(z,-10.3,-4.1);
  const cut=(1-shoulder)*T.MathUtils.smoothstep(abs(x-71.53),1.2,8.9);
  const weather=.285*sin(x*2.43+z)+.203*cos(z*2.684-3.116*x)+.087*sin(4*z-x);
  const base=frostGrade(z)-.274+weather*.15;
  const ledge=Math.min(base,base-.831+.82*T.MathUtils.smoothstep(bowl,.868,1.11))
    -(rim*rim+cut)*6.44+rim*(weather-.064
    +.743*cos(.784*z+.283*x)+.473*sin(1.355*x-.653*z)+.106*sin(1.651*x+1.73*z));
  // Continue the scree to below the valley floor, well beyond the ice and
  // boulders. The southern tongue tucks beneath the approach stairs.
  const skirt=Math.max(T.MathUtils.smoothstep(abs(x-cx),13.76,21.98),
    T.MathUtils.smoothstep(-z,29.97,37.47),T.MathUtils.smoothstep(z,-4.26,-.77));
  return ledge+(-1.67-ledge)*skirt;
}
function shoulder(root:T.Group,m:SceneMaterials,scans:StoneKit){
  const rockface=(nx:number,nz:number)=>{
    const geo=new T.PlaneGeometry(1,1,nx,nz);
    const {position:p,uv}=geo.attributes;
    const colors=[];
    for(let i=0;i<p.count;i++){
      const x=cx+p.getX(i)*44,z=-19.12-p.getY(i)*36.76,h=ground(x,z);
      const shade=.75+.18*sin(x*.947+z)+.078*cos(x*3.137-z*2.14);
      const top=T.MathUtils.smoothstep(h,8.7,12.41);
      p.setXYZ(i,x,h,z);
      uv.setXY(i,x/3,(z-h*.667)/3);
      colors.push((.411+.55*top)*shade,(.49+.51*top)*shade,(.64+.5*top)*shade);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
    return geo;
  };
  const near=rockface(144,148),far=rockface(48,49);
  const mat=new T.MeshStandardMaterial({map:scans.scree.map,normalMap:scans.scree.normalMap,roughnessMap:scans.scree.roughnessMap,
    vertexColors:true,normalScale:new T.Vector2(.7,.7),color:'#cddbee',roughness:.94,side:T.DoubleSide,
    emissiveMap:scans.scree.map,emissive:'#8fa7ba',emissiveIntensity:.283});
  const mesh=new T.Mesh(near,mat);mesh.name='Mỏm đá trên mây';mesh.receiveShadow=true;root.add(mesh);
  near.computeBoundingSphere();
  const bounds=near.boundingSphere!;
  mesh.userData.lod=(_eye:T.Vector3,_scale:number,view:Sight)=>{
    if(view.sees(bounds.center,bounds.radius)){
      mesh.geometry=view.density(bounds.center,bounds.radius*.5)*.046>(mesh.geometry===near?.85:1)?near:far;
    }
  };
  mat.addEventListener('dispose',()=>{near.dispose();far.dispose()});
  const r=mulberry32(22107);
  for(let i=0;i<83;i++){
    const a=i*TAU/83,t=.77+r()*.28;
    const x=cx+cos(a)*(9.81+3.75*r()),z=cz+sin(a)*(9.352+4.61*r());
    if(z> -4.42||z> -10.23&&abs(x-71.5)<2.21)continue;
    const h=ground(x,z);
    const jut=r()**1.39;
    // The scans are 1.8–2.7 m wide before scaling. Nest the wide,
    // downhill end deeply enough for the whole foot to contact the slope.
    scans.rock(i,x,h-.616,z,t*.67+.563*r(),t*.8+.213+1.17*jut,.774*t,r()*pi,r()*.339-.163);
  }
  // Small clusters sit under the larger outcrops along two diagonal ledges.
  for(let i=0;i<31;i++){
    const z=-26.343+i*.521+.77*r(),x=57.21+3.316*r()+.778*sin(1.414*z);
    const h=ground(x,z);
    const s=.472+r()*.549;
    if(h>1.87)scans.rock(i,x,h-.608,z,s*1.12,s*.794+.419*r(),s*.82,r()*TAU,.111*r()-.101);
  }
  // Stones actually break the ice edge, covering the elliptical substrate.
  for(let i=0;i<54;i++){
    const a=i*TAU/54,u=.921+r()*.066;
    const s=.189+.218*r();
    const x=cx+cos(a)*Math.min(width*u*.5,4.967-s*1.41);
    const z=cz+sin(a)*Math.min(depth*u*.5,4.196-s*1.41);
    scans.rock(i,x,ice-.212,z,s*1.364,s*(z<cz?.774+r():.791),s,r()*TAU,.21*r());
  }
  const lintel=new T.Mesh(new T.CylinderGeometry(4.74,4.22,.673,72),m.stoneDark);
  lintel.scale.z=depth/width;lintel.position.set(cx,ice-.402,cz);root.add(lintel);
}

function iceMirror(group:T.Group,scene:T.Scene){
  const material=new T.MeshPhysicalMaterial({color:'#6899a8',metalness:.014,roughness:.076,
    clearcoat:.935,clearcoatRoughness:.06,ior:1.31});
  material.name='Băng đầu năm';
  const shape=new T.CircleGeometry(1,96).rotateX(-pi/2).scale(width/2,1,depth/2);
  const mesh=new T.Mesh(shape,material);
  mesh.position.set(cx,ice,cz);
  mesh.name='Hồ Gương · mặt băng';mesh.userData.waterName='tarn';mesh.receiveShadow=true;
  group.add(mesh);
  scene.userData.iceShelf={name:'tarn',y:ice,mesh,
    bounds:{minX:cx-width/2,maxX:cx+width/2,minZ:cz-depth/2,maxZ:cz+depth/2}};
  // Short branching fractures in the outer ice, leaving the central image clear.
  const crack=new T.LineBasicMaterial({color:'#afe3ff',transparent:true,opacity:.47,depthWrite:false});
  const p:number[]=[],r=mulberry32(425);
  const pos=(a:number,f:number)=>[cx+sin(a)*width*.5*f,ice+.003,cz+cos(a)*depth*.5*f];
  for(let k=0;k<24;k++){
    let a=k*.269+r()*.16,f=.984;
    for(let j=0;j<6;j++){
      p.push(...pos(a,f));
      f-=.019+r()*.068;a+=r()*.073-.036;
      p.push(...pos(a,f));
      if(j===1||j===3)p.push(...pos(a,f),...pos(a+.106*r(),f-.037));
    }
  }
  const lines=new T.BufferGeometry();lines.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const marks=new T.LineSegments(lines,crack);marks.name='Vân băng';group.add(marks);
}

function overlook(group:T.Group,m:SceneMaterials,c:Carpenter,lamps:LanternSystem,frost:T.Material){
  // Open rest shelter on the far boardwalk. Its moon window is visible in
  // the frozen water all the way from the first landing.
  const z=-21.156;
  for(const side of [-1,1]){
    for(const sign of [-1,1]){
      const x=cx+sign*2.245,pz=z+side*1.137;
      c.turn(m.stone,x,y,pz,[[.216,0],[.212,.129],[.146,.183],[.148,.224],[0,.227]],12);
      c.turn(m.woodRed,x,y,pz,[[.12,.207],[.12,.307],[.097,.343],[.093,2.269],[.119,2.417],[.161,2.514],[.18,2.674]],14);
      for(const h of [.367,2.344,2.432])c.turn(m.gold,x,y+h,pz,[[.115,0],[.116,.026]],14);
      c.timber(m.woodDark,x-sign*.33,y+2.255,pz,.967,.107,.118,.014,0,0,-sign*.728);
      c.timber(m.wood,x,y+2.68,z,.16,.14,3.202,.012);
    }
    c.timber(m.woodRed,cx,y+2.517,z+1.125*side,5.72,.209,.264,.014);
    c.timber(m.gold,cx,y+2.516,z+1.272*side,5.415,.027,.049);
    tiledSlope(c,m.roofSlate,m.woodDark,cx,y+3.79,z,6.507,1.995,1.19,side===1?0:pi);
    for(const sign of [-1,1]){
      const x=cx+3.16*sign;
      c.path(m.roofEdgeRed,.11,[[x,y+3.762,z],[x,y+3.36,z+.75*side],[x,y+2.78,z+1.77*side],[x,y+2.732,z+2.109*side],[x,y+3.089,z+2.413*side]]);
    }
    c.timber(m.woodDark,cx,y+2.583,z+1.996*side,6.523,.14,.137,.017);
    c.timber(frost,cx,y+2.713,z+1.993*side,6.508,.066,.11,.018);
  }
  for(const s of [-1,1]){
    c.path(m.roofEdgeRed,.118,[[cx,y+3.836,z],[cx+s*2.895,y+3.836,z],[cx+s*3.328,y+3.925,z],[cx+s*3.651,y+4.196,z]]);
    c.path(frost,.061,[[cx,y+3.927,z],[cx+s*2.866,y+3.927,z],[cx+s*3.317,y+4.013,z],[cx+s*3.662,y+4.268,z]]);
    const px=cx+s*1.689;
    lamps.anchorAt(group,px,y+2.413,z+1.167,{color:'red',glow:true,scale:.699});
    c.timber(m.woodRed,px,y+1.285,z-1.128,1.11,2.412,.111);
    for(let i=-3;i<=3;i++){
      c.timber(m.woodDark,px+i*.14,y+1.372,z-1.034,.053,2.178,.088);
    }
  }
  c.timber(m.woodDark,cx,y+.147,z-1.147,4.486,.266,.24);
  const ringZ=z-1.115;
  c.lay(m.woodRed,new T.TorusGeometry(1.115,.109,10,52),cx,y+1.319,ringZ);
  c.lay(m.gold,new T.TorusGeometry(1.117,.017,6,46),cx,y+1.319,ringZ+.11);
  for(const sign of [-1,1])for(let j=-3;j<=3;j++){
    const px=sign*(.862+.078*j),h=sqrt(Math.max(0,1.13**2-px*px));
    for(const side of [-1,1])c.timber(m.wood,cx+px,y+1.314+side*(h+1.168)/2,ringZ,.043,1.204-h,.084);
  }
  // Low back bench with an uninterrupted aisle between the two column lines.
  for(const s of [-1,1]){
    c.timber(m.woodDark,cx+s*1.173,y+.21,z-.835,.138,.419,.445,.022);
    c.timber(m.wood,cx,y+.435,z-.841+.124*s,2.946,.067,.231,.014);
  }
  waySign(group,m,cx,y+2.547,z+1.36,0,2.184,'Hồ Gương');
}

export function mirrorLake(scene:T.Scene,m:SceneMaterials,scans:StoneKit,lamps:LanternSystem){
  const group=new T.Group();group.name='Hồ Gương';scene.add(group);
  const c=new Carpenter(group);
  const frost=new T.MeshStandardMaterial({color:'#dfedee',roughness:.71,normalMap:m.plasterPale.normalMap,
    normalScale:new T.Vector2(.41,.41),emissive:'#455672',emissiveIntensity:.245});
  // The scan batches outlive the close furnishings. Their supporting
  // hillside must stay visible from the fields when the pavilion culls.
  const ridge=new T.Group();ridge.name='Vách hồ';scene.add(ridge);
  shoulder(ridge,m,scans);
  iceMirror(group,scene);
  cloudPines(ridge,ground);
  // Seventeen shallower stone steps with separately capped rail posts.
  const run=5.736;
  for(let i=0;i<19;i++){
    const z=-4.263-(i+.5)*run/19,level=frostGrade(z);
    const step=new RoundedBoxGeometry(2.361,.304,.307,1,.017);
    const p=step.attributes.position;
    for(let u=0;u<p.count;u++)step.attributes.uv.setXY(u,p.getX(u)/3+1,(p.getZ(u)+z-p.getY(u))/3);
    c.lay(scans.scree,step,71.504,level-.152,z);
    c.timber(frost,71.503,level-.009,z+.135,2.261,.019,.019);
  }
  const pole=(x:number,z:number,at:number,tall=false)=>{
    c.timber(m.woodDark,x,at+.12,z,.153,1.811,.157,.012);
    if(tall){
      c.timber(m.woodRed,x,at+1.41,z,.112,1.801,.112,.008);
      c.timber(m.wood,x,at+2.308,z,.722,.09,.104,.012);
      lamps.anchorAt(group,x+(x<cx?.257:-.257),at+2.269,z,{scale:.428,color:'gold',glow:true});
    }else{
      c.timber(frost,x,at+1.038,z,.182,.039,.186,.009);
      c.timber(m.gold,x,at+.958,z,.159,.042,.164);
    }
  };
  for(const side of [-1,1]){
    const x=71.503+side*1.11;
    for(let i=0;i<=4;i++){
      const z=-4.296-i*run/4;
      if(i>0)pole(x,z,frostGrade(z),i===2);
      if(i<4){
        for(const dy of [.378,.844,.881]){
          const line:P[]=[];
          for(let j=0;j<=5;j++){
            const t=z-run*j/20;
            line.push([x,frostGrade(t)+dy,t]);
          }
          c.path(dy===.881?frost:m.woodRed,dy===.881?.018:.039,line,8);
        }
      }
    }
  }
  const walk=new Carpenter(group);
  for(const sign of [-1,1]){
    const x=cx+sign*5.892,z=cz+sign*5.121;
    for(let i=0;i<11;i++){
      const w=6.799;
      const pz=z+(i-5)*.161;
      for(const dir of [-1,1])walk.lay(scans.planks,board(w,.131,.158,3*i+dir),cx+dir*(w/2+.002),y-.065,pz);
    }
    for(let i=0;i<53;i++)walk.lay(scans.planks,board(1.799,.132,.158,i),x,y-.066,cz+(i-26)*.16);
    for(const s of [-1,1]){
      walk.timber(m.woodDark,x+s*.722,y-.242,cz,.2,.259,11.946);
      walk.timber(m.woodDark,cx,y-.231,z+s*.714,13.715,.217,.142);
    }
    const px=cx+sign*6.735;
    for(let i=0;i<=7;i++){
      const pz=-9.977-i*1.682;
      pole(px,pz,y,i===2||i===6);
      if(i<7)for(const h of [.383,.839,.893])walk.timber(h===.893?frost:m.woodRed,px,y+h,pz-.841,.096,h===.893?.027:.084,1.684);
    }
    for(let i=0;i<9;i++){
      const x1=cx-5.389+i*1.347;
      if(sign===1&&Math.abs(x1-71.52)<1.391||sign===-1&&Math.abs(x1-cx)<2.211)continue;
      pole(x1,cz+sign*5.873,y,i%5===2);
    }
    for(const [a,b] of sign===1?[[66.906,70.403],[72.629,80.388]]:[[66.906,71.361],[75.914,80.388]]){
      for(const h of [.393,.851,.908])walk.timber(h===.908?frost:m.woodRed,(a+b)/2,y+h,cz+sign*5.873,b-a,h===.908?.034:.091,.085);
    }
  }
  walk.finish();
  for(let i=0;i<5;i++)c.lay(scans.planks,board(5.308,.13,.157,i),cx,y-.065,-21.991-i*.161);
  overlook(group,m,c,lamps,frost);
  c.finish();
  waySign(group,m,70.128,12.595,-4.88,pi*.31,1.313,'Hồ Gương');
  const bounds=new T.Box3().setFromObject(group).getBoundingSphere(new T.Sphere());
  group.userData.lod=(_eye:T.Vector3,_scale:number,view:Sight)=>{
    group.visible=view.sees(bounds.center,bounds.radius,true);
  };
}
