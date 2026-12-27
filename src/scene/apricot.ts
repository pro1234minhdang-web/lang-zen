import * as THREE from 'three';
import { mulberry32, TAU, type MaterialLibrary } from './assets';

const size=384;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const mix=THREE.MathUtils.lerp;

// Periodic elongated bark scales. All three channels are derived from the
// same height field so hollows stay dark as a lamp moves around the trunk.
export function weatheredBark(library:MaterialLibrary){
  const random=mulberry32(63872);
  const cells=Float32Array.from({length:256*256},random);
  function noise(u:number,v:number,nx:number,ny:number){
    const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y);
    const a=i&(nx-1),b=(i+1)&(nx-1),c=(j&(ny-1))*256,d=((j+1)&(ny-1))*256;
    const s=x-i,t=y-j,tx=s*s*(3-2*s),ty=t*t*(3-2*t);
    return mix(mix(cells[c+a],cells[c+b],tx),mix(cells[d+a],cells[d+b],tx),ty);
  }
  const albedo=new Uint8Array(size*size*4);
  const normal=new Uint8Array(albedo.length);
  const rough=new Uint8Array(albedo.length);
  const heights=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,k=y*size+x,p=k*4;
    const grit=random()-.5;
    const flecks=noise(u,v,128,64);
    const s=u+.057*noise(u,v,4,4)+.022*noise(u,v,16,8)+.01*noise(u,v,64,32)+.003*flecks;
    const t=v+.052*noise(u,v,8,8)+.013*noise(u,v,32,32);
    const broad=noise(s,t,32,8);
    const grain=noise(s+.021*broad,t,64,16);
    const chips=noise(s,t,128,32);
    const cut=clamp(1-Math.abs(.52-broad+.082*(grain-.5)+.026*grit)*9.4);
    const hairline=clamp(1-Math.abs(.49-grain)*14);
    const breaks=clamp((noise(s,t,32,64)-.67)*6);
    const fissure=.47*cut+.21*hairline+.13*breaks;
    const h=.43+.17*broad+.17*grain+.12*chips+.064*flecks+.062*grit-fissure;
    const shade=noise(u,v,8,8);
    const weather=clamp((noise(u,v,16,16)+.23*flecks+.2*grit-.812)*4.4);
    const value=54+h*101+26*shade-37*fissure+28*grit;
    heights[k]=h;
    albedo[p]=Math.max(25,value+6+weather*21);
    albedo[p+1]=Math.max(21,value-2+weather*31);
    albedo[p+2]=Math.max(17,value-14+weather*20+grit*6);
    albedo[p+3]=255;
    rough[p]=rough[p+1]=rough[p+2]=Math.min(255,242-42*h+28*grit+17*weather);
    rough[p+3]=255;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const p=(y*size+x)*4;
    const dx=(heights[y*size+(x+size-1)%size]-heights[y*size+(x+1)%size])*2.78;
    const dy=(heights[((y+size-1)%size)*size+x]-heights[((y+1)%size)*size+x])*2.78;
    const l=127/Math.sqrt(1+dx*dx+dy*dy);
    normal[p]=128+dx*l;normal[p+1]=128+dy*l;normal[p+2]=128+l;normal[p+3]=255;
  }
  function texture(bytes:Uint8Array){
    const t=new THREE.DataTexture(bytes,size,size);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.magFilter=THREE.LinearFilter;
    t.generateMipmaps=true;
    t.minFilter=THREE.LinearMipmapLinearFilter;
    t.anisotropy=2;
    t.needsUpdate=true;
    return t;
  }
  const map=texture(albedo),roughnessMap=texture(rough),normalMap=texture(normal);
  map.colorSpace=THREE.SRGBColorSpace;
  const mat=library.standard('bark',{map,normalMap,roughnessMap,roughness:1});
  mat.addEventListener('dispose',()=>{map.dispose();normalMap.dispose();roughnessMap.dispose()});
  return mat;
}

// Join normals across the duplicated UV seam without smoothing across
// branches or losing the shadows between raised folds of bark.
function finishSurface(g:THREE.BufferGeometry,sides:number,rows:number){
  g.computeVertexNormals();
  const n=g.attributes.normal,a=new THREE.Vector3(),b=new THREE.Vector3();
  for(let i=0;i<=rows;i++){
    const k=i*(sides+1);
    a.fromBufferAttribute(n,k).add(b.fromBufferAttribute(n,k+sides)).normalize();
    n.setXYZ(k,a.x,a.y,a.z);n.setXYZ(k+sides,a.x,a.y,a.z);
  }
  return g;
}

// Taper a curved limb along a parallel-transport frame. A swollen base runs
// back into the trunk, while the tip stays at the original blossom anchor.
function sweep(path:THREE.Vector3[],radii:number[],sides:number,steps:number,phase:number){
  const curve=new THREE.CatmullRomCurve3(path);
  const tube=new THREE.TubeGeometry(curve,steps,1,sides,false);
  const p=tube.attributes.position,n=tube.attributes.normal,uv=tube.attributes.uv;
  const length=curve.getLength();
  const scale=Math.max(1,Math.round(4*radii[0]));
  for(let j=0;j<=steps;j++){
    const t=j/steps,center=curve.getPointAt(t);
    const k=t*(radii.length-1),idx=Math.min(radii.length-2,Math.floor(k));
    const r=mix(radii[idx],radii[idx+1],k-idx);
    for(let i=0;i<=sides;i++){
      const ix=j*(sides+1)+i,a=i*TAU/sides;
      const radius=r*(1+.096*Math.cos(a*3+4*t+phase)+.055*Math.sin(a*5-2*t));
      p.setXYZ(ix,center.x+n.getX(ix)*radius,center.y+n.getY(ix)*radius,center.z+n.getZ(ix)*radius);
      uv.setXY(ix,phase-i/sides*scale,phase+t*length*.536);
    }
  }
  return finishSurface(tube,sides,steps);
}

export function curledBranch(a:THREE.Vector3,b:THREE.Vector3,r0:number,r1:number){
  const phase=8*b.x-3*b.z;
  const axis=b.clone().sub(a).normalize();
  const lateral=new THREE.Vector3(-axis.z,0,axis.x).normalize();
  const start=a.clone().addScaledVector(axis,-r0*.55);
  const end=b.clone().addScaledVector(axis,r1*.24);
  const path=[start];
  for(const t of [.19,.41,.62,.84]){
    const mid=a.clone().lerp(b,t);
    mid.addScaledVector(lateral,Math.sin(phase+6*t)*r0*.89);
    mid.y-=r0*Math.sin(Math.PI*t)*(.88+.47*Math.sin(phase+7*t));
    path.push(mid);
  }
  path.push(end);
  return sweep(path,[r0*1.46,r0*1.11,r0*.947,r0*.94,r1*1.084,r1],r0>.15?13:9,r0>.15?12:7,phase);
}

// A single continuous skin from the broad root plate to the last fork.
// Each buttress has its own height, twist and low spreading lateral roots.
export function rootFlare(spine:THREE.CatmullRomCurve3,radii:number[],seed:number){
  const rand=mulberry32(seed+994),sides=103,rows=50;
  const trunk=new THREE.CylinderGeometry(1,1,1,sides,rows,true);
  const pieces:THREE.BufferGeometry[]=[trunk];
  const shoulders=Array.from({length:8},(_,i)=>({
    a:(i+.378+rand()*.341)*TAU/8,
    twist:(rand()-.5)*.32,
    h:.86+rand()*1.36,
    w:.343+rand()*.219,
    r:.512+rand()*.303,
  }));
  const p=trunk.attributes.position,uv=trunk.attributes.uv;
  for(let j=0;j<=rows;j++){
    const t=(1-j/rows)**1.41;
    const k=t*5,idx=Math.min(4,Math.floor(k));
    const center=spine.getPoint(t);
    const y=center.y-.08*(1-t)**4;
    const base=mix(radii[idx],radii[idx+1],k-idx)*(.776+.224*Math.min(1,t*2.22));
    for(let i=0;i<=sides;i++){
      const a=TAU*i/sides,vi=j*(sides+1)+i;
      const theta=a+.142*Math.sin(y*1.691+a)+.073*Math.sin(2*a+y*3.232);
      let r=base*(1+.077*Math.sin(5*theta+2*t)+.053*Math.cos(9*theta-6*t)
        +.037*Math.sin(18*theta+2.13*y)+.021*Math.sin(33*theta-3.1*y));
      for(const root of shoulders){
        const delta=a-root.a-root.twist*y;
        const shape=clamp(1-(1-Math.cos(delta))*1.9/(root.w*root.w));
        const fade=clamp(1-center.y/root.h);
        r+=root.r*shape*shape*(.32*fade+.68*fade**3.8);
      }
      const knot=2*(1-Math.cos(a-.12))+(y-1.623)**2*.653;
      r+=.079*Math.exp(-((knot-.062)**2)*304)-.084*Math.exp(-knot*59);
      p.setXYZ(vi,center.x+r*Math.sin(a),y,center.z+r*Math.cos(a));
      uv.setXY(vi,i/sides*3+.026*Math.sin(theta*6+y*2),y*.526+.035*Math.cos(a*4+y));
    }
  }
  finishSurface(trunk,sides,rows);
  for(const {a,r,h,twist} of shoulders){
    const point=(distance:number,y:number,bend:number)=>new THREE.Vector3(
      distance*Math.sin(a+bend+twist*y),y,distance*Math.cos(a+bend+twist*y));
    const turn=(rand()-.5)*.42;
    const path=[point(.39,h*.513,0),point(.839,h*.235,0),point(1.147,.181,turn*.42),
      point(1.478,.136,turn*.836),point(1.714,.072,turn+.079),point(1.948,-.072,turn)];
    pieces.push(sweep(path,[r*.385,r*.339,r*.323,.164,.084,.022],11,12,a));
    for(const s of [-1,1]){
      pieces.push(sweep([path[2],point(1.393,.118,turn+s*.16),point(1.629,.052,turn+s*.29),
        point(1.826,-.067,turn+s*.343)],[.119,.094,.063,.014],7,7,a+s*.64));
    }
  }
  return pieces;
}
