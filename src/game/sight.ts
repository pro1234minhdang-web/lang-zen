import {doorAngle,floorLevel,rooms,type Room} from '../rooms';
import {layout,type Piece} from '../furnitureBounds';
import {floraSolids,landHeight} from '../land';
import {market} from '../plan';
import {PATH_LIGHTS} from '../trails';

type Position={x:number;y:number;z:number};
const {sin,cos,abs,min,max}=Math;
const sides=[-1,1];
const heights:Partial<Record<Piece,number>>={
  column:5,altar:2.1,drum:1.74,loom:1.63,drapes:1.98,porcelain:2.12,library:2.22,
  textiles:2.08,staples:2.24,bakery:2.27,spices:2.11,vessels:2.1,kitchen:2.02,
  divan:1.04,bed:.77,peach:1.63,grocer:1.32,offering:1.49,cakes:1.42,prep:1.14
};

// Segment against a box in the asset's frame, including the entry and exit
// heights. Only opaque parts are blockers. A bench, open doorway or the gap
// under a lintel is not a solid wall. Avoid traversing rendered triangles.
function box(x:number,z:number,y:number,dx:number,dz:number,dy:number,
             w:number,d:number,bottom:number,top:number,angle=0){
  if(angle){
    const c=cos(angle),s=sin(angle),u=x*c-z*s,du=dx*c-dz*s;
    z=x*s+z*c;x=u;dz=dx*s+dz*c;dx=du;
  }
  let lo=.0001,hi=.9999;
  if(abs(dx)<1e-8){if(abs(x)>w)return false}
  else{
    const a=(-w-x)/dx,b=(w-x)/dx;
    lo=max(lo,min(a,b));hi=min(hi,max(a,b));
    if(lo>hi)return false;
  }
  if(abs(dz)<1e-8){if(abs(z)>d)return false}
  else{
    const a=(-d-z)/dz,b=(d-z)/dz;
    lo=max(lo,min(a,b));hi=min(hi,max(a,b));
    if(lo>hi)return false;
  }
  const a=y+lo*dy,b=y+hi*dy;
  return max(a,b)>=bottom&&min(a,b)<=top;
}

function throughRoom(h:Room,origin:Position,dx:number,dz:number,dy:number,handle?:Room){
  const c=cos(h.rotationY??0),s=sin(h.rotationY??0);
  const a=origin.x-h.x,b=origin.z-h.z;
  const x=a*c-b*s,z=a*s+b*c,y=origin.y,u=dx*c-dz*s,v=dx*s+dz*c;
  const w=h.width/2,d=h.depth/2,base=floorLevel(h),top=h.height*(h.stories??1);
  const half=(h.doorWidth??1.6)/2,lintel=h.doorHeight??2.55;
  const t=z-d;
  if(h.grand){
    for(const m of [2.08,4.9,7.05])for(const sign of sides)
      if(box(x-m*sign,t-.766,y,u,v,dy,.215,.215,.32,4.5))return false;
  }
  if(!box(x,z,y,u,v,dy,w+.16,d+.17,0,top+.32))return true;
  if(box(x,z+d,y,u,v,dy,w,.108,0,top)||
    box(x,t,y,u,v,dy,w,.112,lintel,top)||
    box(x,z,y,u,v,dy,w,d,top-.083,top+.19))return false;
  const f=doorAngle(h.door?.progress??0);
  for(const sign of sides){
    if(box(x-sign*w,z,y,u,v,dy,.105,d,0,top)||
       box(x-sign*(w+half)*.5,t,y,u,v,dy,(w-half)*.5,.108,0,top))return false;
    // The same hinge and easing function used by the collision and render
    // paths. A moving leaf still blocks the line until it really clears.
    if(h!==handle&&h.door&&box(x-sign*half*(1-.5*cos(f)),t-.012+half*.5*sin(f),
      y,u,v,dy,half*.5,.048,base,lintel,-sign*f))return false;
  }
  if(h.seed===21){
    if(box(x,z+2.24,y,u,v,dy,4.85,.253,base,base+1.09))return false;
  }else for(const q of layout(h.seed??0,w,d)){
    const height=heights[q.kind];
    if(!height||q.loft)continue;
    const du=x-q.x,dv=z-q.z;
    // An object can be its own interaction endpoint.
    if(box(du+u,dv+v,y+dy,0,0,0,q.w/2,q.d/2,base,base+height,q.yaw))continue;
    if(box(du,dv,y,u,v,dy,q.w/2,q.d/2,base,base+height,q.yaw))return false;
  }
  return true;
}

/** True when an eye-level ray reaches the selected point. Walking blockers
 * include low details, so treating all of them as opaque would hide visible
 * envelopes, seats, and the potter's wheel. Use the actual height instead. */
export function reachable(eye:Position,x:number,y:number,z:number,handle?:Room){
  const dx=x-eye.x,dz=z-eye.z,dy=y-eye.y;
  const left=min(eye.x,x),right=max(eye.x,x),near=min(eye.z,z),far=max(eye.z,z);
  const span=dx*dx+dz*dz;
  if(span<.0001)return true;
  const post=(cx:number,cz:number,r:number,top:number)=>{
    if(cx+r<left||cx-r>right||cz+r<near||cz-r>far)return false;
    const ax=cx-eye.x,az=cz-eye.z,t=max(0,min(1,(ax*dx+az*dz)/span));
    return (ax-t*dx)**2+(az-t*dz)**2<r*r&&eye.y+t*dy<top;
  };
  // The raised apricot bed is wide and low. Only the fluted trunk and its
  // thick central fork hide a view of the far side, never the whole bed.
  if(left<1.2&&right>-1.2&&near<1&&far>-1.6){
    const t=max(0,min(1,(-eye.x*dx-(eye.z+.4)*dz)/span));
    const h=eye.y+t*dy;
    if(post(h>2.4?.073:-.096,-.4,max(.44,1.013-.109*h),7.36))return false;
  }
  if(near<27.29&&far>26.32)for(const px of [-4.75,-1.95,1.95,4.75]){
    if(box(eye.x-px,eye.z-26.8,eye.y,dx,dz,dy,.339,.35,0,4.57))return false;
  }
  for(const h of rooms){
    const span=(h.width+h.depth)*.5+(h.grand?2:0);
    if(h.x+span<left||h.x-span>right||h.z+span<near||h.z-span>far)continue;
    if(!throughRoom(h,eye,dx,dz,dy,handle))return false;
  }
  for(const m of market){
    if(m.x+2.6<left||m.x-2.6>right||m.z+2.6<near||m.z-2.6>far)continue;
    const c=cos(m.rotationY),s=sin(m.rotationY),a=eye.x-m.x,b=eye.z-m.z;
    const u=a*c-b*s,v=a*s+b*c,du=dx*c-dz*s,dv=dx*s+dz*c;
    if(box(u,v+.82,eye.y,du,dv,dy,1.56,.056,.595,2.246)||
       box(u,v-.72,eye.y,du,dv,dy,1.69,.4,0,1.08)||
       box(u,v,eye.y,du,dv,dy,1.89,1.13,2.55,2.81))return false;
    for(const sign of sides)for(const end of sides)
      if(box(u-sign*1.7,v-end*.86,eye.y,du,dv,dy,.065,.065,0,2.63))return false;
  }
  for(const a of floraSolids){
    if(a.x+a.radius<left||a.x-a.radius>right||a.z+a.radius<near||a.z-a.radius>far)continue;
    if(post(a.x,a.z,a.radius*.86,landHeight(a.x,a.z)+max(2.1,9*a.radius)))return false;
  }
  for(const [a,b] of PATH_LIGHTS)if(post(a,b,.073,3.41))return false;
  return true;
}
