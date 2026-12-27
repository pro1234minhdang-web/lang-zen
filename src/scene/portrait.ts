import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import auricleUrl from './auricle.glb?inline';
import * as T from 'three';
import { mulberry32 } from './assets';
import { grid } from './tailor';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const earParts:T.BufferGeometry[]=[];
export const portraitReady=new GLTFLoader().loadAsync(auricleUrl).then(({scene})=>{
  for(const name of ['TaiXa','Tai']){
    const shell=scene.getObjectByName(name) as T.Mesh;
    if(!shell?.geometry.attributes.uv||!shell.geometry.attributes.color)throw Error('Auricle '+name);
    earParts.push(shell.geometry);
  }
});

// Sample the same cheek on this actor's atlas for both the ear and temple.
// Vertex colour carries the occlusion between the fork and the outer rim.
export function auricle(features:number[],s:number,detail:boolean){
  const [cx,,eye,,,,width]=features;
  const g=earParts[+detail].clone(),{uv,color}=g.attributes,tone:number[]=[];
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(cx+s*(width*.607+24*(.5-uv.getX(i))))/1536,
      1-(eye+59+38*(.5-uv.getY(i)))/1024);
    tone.push(color.getX(i)*.946,color.getY(i)*.933,color.getZ(i)*.94);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tone,3));
  return g;
}

const {sin,PI,max,min,floor}=Math;
// Bilinear lookup in a parametric net, including the animated positions.
function net(g:T.BufferGeometry) {
  const [w,h]=g.userData.rings as number[];
  const p=g.attributes.position;
  const a=new T.Vector3(),b=a.clone(),c=b.clone();
  return (u:number,v:number,out=new T.Vector3())=>{
    const x=T.MathUtils.clamp(u,0,.999999)*w,y=T.MathUtils.clamp(v,0,.999999)*h;
    const i=floor(x)+floor(y)*(w+1);
    out.fromBufferAttribute(p,i).lerp(a.fromBufferAttribute(p,i+1),x%1);
    b.fromBufferAttribute(p,i+w+1).lerp(c.fromBufferAttribute(p,i+w+2),x%1);
    return out.lerp(b,y%1);
  };
}

// Real crescent-section locks, drawn across the fitted scalp. The bends and
// taper of the silhouette depend on the part, age, hair tie and haircut.
export function comb(hair:T.BufferGeometry,grey:boolean,seed:number,full:boolean,loose:boolean){
  const sample=net(hair),rng=mulberry32(33519+seed);
  const locks:T.BufferGeometry[]=[];
  for(const sign of [-1,1])for(let i=0;i<(full?39:11);i++){
    const n=i/(full?39:11),root=.005+n*.28+rng()*.009;
    const end=(.13+rng()*.063)*(loose?.747:1),drop=.003+.007*rng();
    const bulge=(.0016+(i%3===0?.0021:.00073))*(grey?.82:loose?1.24:1);
    const light=.62+rng()*.55,shift=1.4*rng(),thin=i%4===3;
    const radius=(thin?.0014:.004+rng()*.0032)*(full?1:1.5);
    const values:number[]=[];
    const part=grid(4,full?17:10,(u,t)=>{
      const a=root+end*Math.pow(t,1.25)+.003*sin(PI*t*2+shift);
      const tilt=sign*(a+radius/Math.max(.23,a*2.1)*sin(PI*t)*(u-.5));
      const p=sample(.5+tilt,1-t*.83);
      const normal=new T.Vector3(p.x,(p.y-.145)*1.052,p.z+.014).normalize();
      const side=new T.Vector3(normal.z,0,-normal.x).normalize();
      const envelope=sin(PI*t)**.62;
      const offset=bulge*envelope*sin(u*PI)-.00053+.00032*sin(t*7);
      p.addScaledVector(normal,offset).addScaledVector(side,(u-.5)*radius*.96*envelope);
      if(t<.25&&n<.64){
        const slip=(.25-t)**2*16;
        p.y-=slip*drop*(thin?.49:.069);
        p.z+=slip*(thin?.0012:.00064);
      }
      const tint=light*(.52+.56*sin(u*PI)+.086*rng());
      values.push(tint,tint,tint*(grey?.991:.978));
      return [p.x,p.y,p.z,root+radius*u,t];
    });
    part.setAttribute('color',new T.Float32BufferAttribute(values,3));
    locks.push(part);
  }
  // Let individual sections taper over the nape rather than leaving one
  // sharp edge running all the way from the ear to the base of the skull.
  const count=full?18:9;
  for(const sign of [-1,1])for(let i=0;i<count;i++){
    const v=(i+rng()*.53)/count,angle=.308+.19*v;
    const start=.53+.24*rng(),sweep=(loose?-.011:.065)*(1-v)*(.57+.43*rng());
    const half=(i%3?.006:.011)*18/count,drop=(.004+rng()*.012)*(loose?.61:1);
    const tint=.58+rng()*.58,values:number[]=[];
    const part=grid(3,9,(u,t)=>{
      const width=half*(2*u-1)*sin(PI*t)**.68;
      const a=angle+sweep*(1-t)+width+.004*sin(t*5.4+i);
      const p=sample(.5+sign*a,Math.min(1,start+t*(1.088-start)));
      const n=new T.Vector3(p.x,0,p.z+.009).normalize();
      p.addScaledVector(n,(.0012+.0016*sin(PI*u))*sin(PI*t)-.00014);
      p.y-=drop*T.MathUtils.smoothstep(t,.715,1);
      p.x-=sign*drop*.39*t**4;
      const tone=tint*(.77+.36*sin(u*PI));
      values.push(tone,tone,tone);
      return [p.x,p.y,p.z,angle+u*half,t];
    });
    part.setAttribute('color',new T.Float32BufferAttribute(values,3));
    locks.push(part);
  }
  const g=mergeGeometries(locks);
  for(const piece of locks)piece.dispose();
  return g;
}

function findPoint(mesh:T.BufferGeometry,x:number,y:number){
  const {uv,position:p}=mesh.attributes;
  const [w,h]=mesh.userData.rings as number[];
  let best=Infinity,near=0;
  for(let i=0;i<uv.count;i++){
    if(p.getZ(i)<.041)continue;
    const dx=uv.getX(i)*1536-x,dy=(1-uv.getY(i))*1024-y;
    const d=dx*dx+dy*dy;
    if(d<best){best=d;near=i}
  }
  const u=near%(w+1),v=floor(near/(w+1));
  const du=uv.getX(near+1)-uv.getX(near-1);
  const dv=uv.getY(near+w+1)-uv.getY(near-w-1);
  return [(u+T.MathUtils.clamp((x/1536-uv.getX(near))*2/du,-1,1))/w,
    (v+T.MathUtils.clamp((1-y/1024-uv.getY(near))*2/dv,-1,1))/h];
}

export function expression(head:T.Group,skin:T.BufferGeometry,marks:number[],id:number){
  const [cx,,eye,,mouth,,,sep]=marks;
  const sample=net(skin);
  const glints=new T.MeshBasicMaterial({color:'#ffeccd',transparent:true,opacity:.79,depthWrite:false});
  const pupil=new T.SphereGeometry(1,8,5);
  const eyes=[-1,1].map(sign=>{
    const [x,y]=findPoint(skin,cx+sign*sep-2,eye-2);
    const gleam=new T.Mesh(pupil,glints);
    gleam.name='Catchlight';
    head.add(gleam);
    return {gleam,x,y};
  });
  // Upper teeth sit behind the lip fold. The same animated lip vertices
  // provide their height limit so they never protrude through closed lips.
  const [width,height]=skin.userData.rings as number[];
  const [mid,row]=findPoint(skin,cx,mouth);
  const line=skin.userData.lipRow??Math.round(row*height);
  const mat=new T.MeshStandardMaterial({name:'Enamel',color:'#c5af99',roughness:.55,side:T.DoubleSide});
  const edge=grid(30,3,(u,v)=>[u,v,0,u,v]);edge.deleteAttribute('normal');
  const enamel=new T.Mesh(edge,mat);
  enamel.userData.portraitDetail=true;enamel.name='Răng';enamel.frustumCulled=false;head.add(enamel);
  const upper=new T.Vector3(),lower=new T.Vector3();
  const att=edge.attributes.position;
  function talk(open:number){
    const active=open>.174;
    enamel.visible=active;
    if(!active)return;
    for(let i=0;i<=30;i++){
      const t=(i-15)/15;
      const x=mid+t*(id===1?6.8:5.18)/width;
      sample(x,(line-1)/height,upper);sample(x,(line+1)/height,lower);
      const h=min(.00374,max(0,upper.y-lower.y-.0006)*.432)*(1-t*t);
      for(let j=0;j<4;j++){
        const v=j/3;
        att.setXYZ(i+31*j,upper.x,upper.y-h*(v-.118*Number(i%5===0))+.00014,
          upper.z+.00094+.00053*sin(v*PI)-.00024*Number(i%5===0));
      }
    }
    att.needsUpdate=true;edge.computeVertexNormals();
  }
  function blink(close:number,gaze:number){
    for(const {x,y,gleam} of eyes){
      gleam.visible=close<.71;
      if(!gleam.visible)continue;
      sample(x+.0046*gaze,y,gleam.position);gleam.position.z+=.00041;
      const size=(id===1?.00079:.00064)*(1-close);
      gleam.scale.set(size,size*.88,size*.61);
    }
  }
  return {talk,blink};
}
