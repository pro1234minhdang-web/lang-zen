import * as T from 'three';
import {mulberry32,TAU} from './assets';
import {Herbarium as Shape,up,radial,V} from './botanicalMesh';

const {sin,cos}=Math;
const col=(s:string)=>new T.Color(s);

/** A pendent citrus, in metres, with a dimple and reflexed sepals.
 * Model the change of curvature at the shoulders rather than scaling a ball. */
export function quats(skin:Shape,base:T.Vector3,r:number,h:number,seed:number,hue:T.Color,lod:number){
  const n=skin.index;
  const rings=lod===0?[[.044,.87],[.153,.988],[.484,.936],[.864,.66],[.978,.326],[1,-.146],
    [.916,-.519],[.684,-.852],[.296,-.968],[.077,-.92],[.001,-.95]]:
    lod===1?[[.025,.911],[.738,.773],[1,.12],[.849,-.66],[.011,-.974]]:
    [[.001,1],[.98,.215],[.653,-.72],[.001,-1]];
  const seg=lod===0?12:lod===1?7:4;
  const c=new V();
  for(let i=0;i<rings.length;i++){
    const [width,y]=rings[i];
    for(let k=0;k<=seg;k++){
      const a=k*TAU/seg;
      const l=r*width*(1+.041*cos(a*2-seed)+.027*sin(a*3+seed*.32)+.017*sin(7*a+y));
      c.set(l*sin(a)+.053*r*y,h*(y-1),l*cos(a)).add(base);
      skin.vertex(c,hue,k/seg,(y+1)*.5,.882+.179*y+.036*sin(4*a+seed));
      if(i&&k)skin.band(n+(i-1)*(seg+1),k-1,seg,true);
    }
  }
  if(lod!==0)return;
  const stem=col('#688337');
  for(let i=0;i<5;i++){
    const d=radial(i*TAU/5+seed);
    const p=base.clone().addScaledVector(up,.05*r);
    const end=p.clone().addScaledVector(d,r*.345).addScaledVector(up,-.1*r);
    const side=radial(i*TAU/5+seed+Math.PI/2);
    const origin=p.clone().lerp(end,.537).addScaledVector(up,.044*r);
    const start=skin.index;
    skin.vertex(p,stem);
    skin.vertex(origin.clone().addScaledVector(side,.104*r),stem);
    skin.vertex(end,stem);skin.vertex(origin.addScaledVector(side,-.104*r),stem);
    skin.faces.push(start,start+1,start+2,start,start+2,start+3);
  }
}

export function kumquat(lod:number){
  const rng=mulberry32(156680);
  const branch=new Shape(),leaf=new Shape(),crop=new Shape();
  const w=col('#c3ae91'),moss=col('#6a8237');
  const root=[new V(.043,-.105,0),new V(0,.11,0),new V(-.114,.316,.052),new V(-.027,.587,.081),
    new V(.172,.787,-.019),new V(.084,1.163,-.084),new V(.094,1.434,-.07),new V(.229,1.791,.133),new V(.227,2.038,.12)];
  branch.bough(root,[.196,.115,.098,.074,.068,.047,.031,.021,.005],lod===0?13:6,w,.109,1.2,lod===0?3:1);
  for(let j=0;j<5;j++){
    const p=radial(j*2.4).multiplyScalar(.298).addScaledVector(up,-.043);
    const b=root[1].clone().lerp(p,.49);
    if(lod!==2)branch.limb([root[2],b,p],[.065,.057,.028],6,w,.219);
  }
  const dark=col('#356d34'),light=col('#75ac3d'),shoot=col('#b2c358');
  const orange=col('#ff9519'),gold=col('#ffc128'),green=col('#9cbe21');
  for(let i=0;i<14;i++){
    const u=i/14,az=2.39996*i+.24*sin(i);
    const j=3+Math.floor(i/3);
    const base=root[j].clone().lerp(root[j+1],(i%3)*.316);
    const d=radial(az),size=(.603+.264*rng())*(1-.484*u**3);
    const mid=base.clone().addScaledVector(d,.486*size).addScaledVector(up,.197+.159*sin(i));
    const tip=base.clone().addScaledVector(d,size).addScaledVector(up,.168+.124*cos(i));
    branch.limb([base,mid,tip],[.032-.012*u,.016,.004],lod===0?6:3,w,.097);
    for(let k=0;k<5;k++){
      const t=.27+k*.177,origin=t<.486?base.clone().lerp(mid,t/.486):mid.clone().lerp(tip,(t-.486)/.514);
      const a=az+(k%2?1.226:-1.047)*(.691+.4*rng());
      const end=origin.clone().addScaledVector(radial(a),.197+.167*rng()).addScaledVector(up,.087+.288*rng());
      const fresh=dark.clone().lerp(light,.113+.29*u+.54*rng()**2);
      const point=origin.clone().lerp(end,.62);
      branch.limb([origin,end],[.009,.003],3,w);
      const spin=rng();
      const amount=lod===0?13:lod===1?8:4;
      for(let l=0;l<amount;l++){
        const r=l/amount;
        const p=origin.clone().lerp(end,r);
        const angle=a+(l%2?1.244:-1.231)+.45*sin(4*l+spin*5);
        const q=l===amount-1&&i%2===1?shoot:fresh;
        leaf.blade(p,angle,(.131+.037*sin(14*l+spin))*(1+lod*.34),
          [.035,.05,.079][lod],.22+r*.411+.29*cos(i+l*4.378),.712,.441*sin(3*l+spin),q,1-lod,.913+.183*r);
      }
      if(rng()>.675&&k!==4)continue;
      const anchor=point.clone().addScaledVector(up,-.071);
      const diameter=.031+.013*rng();
      const tint=rng()<.187?green:orange.clone().lerp(gold,rng()*.981);
      branch.limb([point,anchor],[.0037,.0024],lod?3:4,moss);
      quats(crop,anchor,diameter,diameter*(.927+rng()*.163),i*7+k,tint,lod);
    }
  }
  return [branch.finish(),leaf.finish(),crop.finish()];
}
