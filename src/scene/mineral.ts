import * as T from 'three';
import { mulberry32 } from './assets';

/** Periodic gradient noise with smooth, first-derivative-continuous seams. */
function grain(n:number,seed:number){
  const random=mulberry32(seed);
  const field=Float32Array.from({length:n*n},()=>random()*2*Math.PI);
  const dx=field.map(Math.cos),dy=field.map(Math.sin);
  function sample(ix:number,iy:number,x:number,y:number){
    const index=(ix%n)+(iy%n)*n;
    return dx[index]*(x-ix)+dy[index]*(y-iy);
  }
  const curve=(x:number)=>x*x*x*(x*(x*6-15)+10);
  return (u:number,v:number)=>{
    const x=u*n,y=v*n,ix=Math.floor(x),iy=Math.floor(y),tx=curve(x-ix),ty=curve(y-iy);
    return (1-ty)*((1-tx)*sample(ix,iy,x,y)+tx*sample(ix+1,iy,x,y))+
      ty*((1-tx)*sample(ix,iy+1,x,y)+tx*sample(ix+1,iy+1,x,y));
  };
}

/** One metre repeat. Marble and fired-clay chips in a pale, honed base.
 * Linear roughness and slope remain distinct from the sRGB pigment. */
export function aggregate(){
  const n=512,seed=17491,random=mulberry32(seed);
  const fields=[4,12,24,69,178].map(k=>grain(k,seed+k));
  const color=new Uint8ClampedArray(n*n*4),orm=new Uint8ClampedArray(n*n*4);
  const elevations=new Float32Array(n*n);
  const index=(x:number,y:number)=>((x+n)%n)+((y+n)%n)*n;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=index(i,j),u=i/n,v=j/n;
    const fbm=fields.reduce((v0,f,o)=>v0+f(u,v)*(.71**o),0);
    const noise=random()-.5,shade=fbm*24+noise*18;
    color.set([196+shade,184+shade,158+shade,255],4*k);
    orm.set([255,107+shade*.74,0,255],4*k);
    elevations[k]=fbm*.14+noise*.08;
  }
  const stone=[[139,126,101],[111,109,94],[177,113,81],[213,199,168],[236,226,211],[167,173,146]];
  for(let chip=0;chip<5100;chip++){
    const x=Math.round(random()*n),y=Math.round(random()*n),r=.58+Math.pow(random(),3)*4.4;
    const a=random()*Math.PI,co=Math.cos(a),si=Math.sin(a),slant=random()-.5;
    const [red,green,blue]=stone[Math.floor(random()*stone.length)];
    const rough=44+random()*37;
    for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){
      const u=i*co-j*si,v=j*co+i*si;
      if(Math.abs(u+v*.27)>r*.8||Math.abs(v+slant*u)>r*.735||Math.abs(u-v)>r*.885)continue;
      const k=index(x+i,y+j),shade=(random()-.5)*13;
      color.set([red+shade,green+shade,blue+shade,255],4*k);
      orm[k*4+1]=rough;
      elevations[k]*=.22;elevations[k]+=.042;
    }
  }
  const normal=new Uint8ClampedArray(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=elevations[index(i-1,j)]-elevations[index(i+1,j)];
    const y=elevations[index(i,j-1)]-elevations[index(i,j+1)];
    const s=127/Math.sqrt(x*x+y*y+1);
    normal.set([128+x*s,128+y*s,128+s,255],4*index(i,j));
  }
  function wrap(data:Uint8ClampedArray){
    const t=new T.DataTexture(new Uint8Array(data.buffer),n,n);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.anisotropy=4;
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
    return t;
  }
  const map=wrap(color),roughnessMap=wrap(orm),normalMap=wrap(normal);
  map.colorSpace=T.SRGBColorSpace;
  const finish=new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:1});
  finish.name='Đá mài';
  finish.addEventListener('dispose',()=>{map.dispose();roughnessMap.dispose();normalMap.dispose()});
  return finish;
}
