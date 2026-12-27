import type { HouseOptions } from './scene/architecture';
import { diningBlocked } from './cafe';
import { furnitureBlocked } from './furnitureBounds';
import { local, market, plots, relative } from './plan';

export type Room=HouseOptions & { door?:{open:boolean; progress:number} };
export const rooms:Room[]=[];
export const roomId=(h:Room)=>plots.find(p=>p.seed===h.seed)?.id??(h.seed===21?'quan':'dinh');
export const doorstep=(h:Room,offset=0)=>local(h,0,h.depth/2+offset);
export const floorLevel=(h:Room)=>h.seed===21?.44:h.grand?.32:.144;
export function doorAngle(progress:number){
  return Math.PI*.5*progress*progress*(3-2*progress);
}

// A leaf sweeps a quarter circle into the room. Keep the user clear of
// both sweeps when operating the door from inside or across the threshold.
export function canSwing(h:Room,x:number,z:number){
  const [u,v]=relative(h,x,z),half=(h.doorWidth??1.6)*.5;
  return v>=h.depth/2+.36 || Math.hypot(Math.max(0,half-Math.abs(u)),v-h.depth/2)>half+.365;
}
export function interior(x:number,z:number,r:number){
  for(const m of market){
    const [u,v]=relative(m,x,z);
    if(Math.abs(u)<1.85+r&&Math.abs(v)<1.13+r)return {blocked:true,y:0};
  }
  for(const h of rooms){
    const [u,v]=relative(h,x,z),w=h.width*.5,d=h.depth*.5,a=Math.abs(u),t=v-d;
    if(h.grand&&t>-.3&&a<8.72&&(t>r+.08||a>w+r)&&t<(a<4.6?3.17:2.8)){
      const column=[2.08,4.9,7.05].some(c=>Math.hypot(c-a,t-.76)<r+.24);
      const top=a<8.3&&t>-.1&&t<=2.4;
      return {blocked:column,y:top?.32:a<4.6?.18:.162};
    }
    if(a>w+r||v< -d-r||t>2)continue;
    const quan=h.seed===21;
    if(t>r+.08){
      if(quan&&a<2.4&&t<=1.65)return {blocked:false,y:t>.6?.18:.36};
      if(a<(h.doorWidth??1.6)/2+.45&&t<.97)return {blocked:false,y:t>.48?.08:.14};
      continue;
    }
    const half=(h.doorWidth??1.6)/2;
    const wall=a>w-r-.18||v< -d+r+.18||(t> -r-.18&&a>half-r-.08);
    // Circle vs rotating door segment, mirrored into the right half.
    const angle=doorAngle(h.door?.progress??0),c=Math.cos(angle),s=Math.sin(angle);
    const q=Math.min(half,Math.max(0,(half-a)*c-t*s));
    const leaf=(a-half+q*c)**2+(t+q*s-.012)**2<(r+.055)**2;
    const furniture=quan ? diningBlocked(-u,-v,r)
      : furnitureBlocked(h.seed??0,u,v,r,w,d);
    return {blocked:wall||leaf||furniture,y:h.grand?.32:t<.11?floorLevel(h):floorLevel(h)*.72};
  }
  return {blocked:false,y:0};
}
export function ridgeHeight(x:number,z:number){
  if(z>2.8||z< -6.8||x<35)return 0;
  const t=Math.min(1,(x-35)/23);
  return 7.1*t*t*(3-2*t);
}
export function crossing(x:number,z:number){
  const offset=Math.abs(x+24.5);
  if(offset<6.693&&Math.abs(z-6)<1.542){
    if(offset<=5.2)return .46+2.16*Math.cos(Math.PI*offset/10.4);
    // The four stone approach treads, with a small sole-width blend.
    let h=.46;
    for(let j=1;j<4;j++)h-=.106*Math.min(1,Math.max(0,(offset-5.2-j*.373+.061)/.122));
    return h;
  }
  if(offset<6.67&&Math.abs(z+9)<1.35){
    return offset<=5.24?.46+.44*Math.cos(Math.PI*offset/10.48):.46*(6.67-offset)/1.43;
  }
  return 0;
}
