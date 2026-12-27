import * as THREE from 'three';
import type { Villager } from './architecture';
import { local,market,beds } from '../plan';
import {stepHeight as level} from '../travel';
import { interior } from '../rooms';

type Point=[number,number];
// Routes follow the two quays, the courtyard, market aisles and field path.
// Short circuits keep quest hosts near their landmarks while people browse.
const routes:Record<number,Point[]>={
  5:[[-2.75,5.15],[-1.64,4.5],[-2.28,3.4],[-3.86,3.9],[-4.28,5.12]],
  41:[[-3.39,14.8],[-2.59,13.36],[-3.43,12.75],[-3.45,13.84]],
  42:[[-15.8,7.31],[-17.38,6.87],[-17.36,5.57],[-14.68,5.84],[-14.31,6.86]],
  13:[[.3,4.18],[3.4,2.66],[4.55,-.43],[3.19,-3.5],[.04,-5.1],[-3.3,-3.74],[-4.55,-.39],[-3.42,2.24]],
  17:[[.87,28.05],[.44,31.52],[-3.26,33.06],[-5.15,33.89],[-2.58,33.92],[-.79,32.81],[-.8,28.6],[-.63,24.36],[.73,24.91]],
  19:[[-4.85,6.4],[-5.46,1.61],[-5.19,-3.41],[-4.1,-6.23],[.84,-6.9],[5.15,-4.69],[5.61,2.8],[3.66,5.87],[.13,6.27]],
  25:[[-3.06,11.83],[-2.85,9.23],[-1.09,9.53],[-1.57,11.59],[-2.53,12.57]],
  26:[[5.09,10.3],[6.78,8.75],[8.61,7.85],[12.51,6.14],[16.16,6.19],[15.43,6.98],[11.81,6.88],[9.51,8.29],[7.56,9.94],[6.4,10.78]],
  27:[[-3.35,17.19],[-3.63,19.45],[-5.48,21.3],[-5.36,22.42],[-2.39,21.45],[-2.51,18.55]],
  28:[[3.46,17.45],[3.31,19.18],[2.16,20.91],[2.2,18.46],[3.03,16.28]],
  61:[[1.28,15.35],[1.4,9.08],[2.1,7.53],[2.37,9.41],[2.41,14.51],[1.08,22.89],[-.19,23.57],[-.33,21.7]],
  62:[[.53,15.55],[.65,9.03],[2.05,6.79],[2.97,9.26],[3.07,14.53],[1.81,23.27],[-.32,24.34],[-1.1,21.49]],
  63:[[-1.64,20.84],[-2.08,17.38],[-1.51,13.59],[-.43,10.86],[-.45,15.83],[-.81,19.64]],
  64:[[-10.26,12.94],[-11.52,8.65],[-13.27,6.46],[-11.32,7.78],[-10.91,10.49],[-9.77,12.64],[-7.42,17.03],[-7.79,18.91],[-8.97,16.21]],
  65:[[2.88,23.31],[.06,25.13],[-.63,29.31],[.08,35.48],[.34,38.4],[1.09,36.39],[.65,27.84],[1.16,25.4]],
  66:[[4.32,31.97],[1.58,32.58],[.28,34.71],[.14,37.89],[1.14,37.67],[1.56,34.2],[3.44,32.87],[5.76,31.92]],
  67:[[-31.9,1.67],[-32.96,-2.61],[-31.87,-6.81],[-31.02,-7.7],[-32.3,-3.3],[-31.62,.63],[-30.12,3.35],[-31.07,3.42]],
  68:[[-35.4,5.46],[-39.96,5.85],[-38.47,6.46],[-33.74,6.79],[-31.62,5.93]],
  31:[[-24.2,6.55],[-20.2,6.55],[-18.9,6],[-20.2,5.49],[-28.43,5.49],[-30.1,5.96],[-28.43,6.55]],
  32:[[-25.6,-9.44],[-29.19,-9.47],[-31.06,-8.95],[-29.21,-8.53],[-19.88,-8.53],[-18,-9.02],[-19.82,-9.44]],
  33:[[13.16,-9.67],[13.83,-16.94],[12.77,-22.28],[12.96,-31.43],[12.3,-32.88],[12.09,-22.41],[13.14,-15.02],[12.74,-10.3]]
};

// Lantern lighting, the last preparations, then New Year greetings.
export function festivalPhase(time:number):0|1|2 {
  return (Math.floor(Math.max(0,time)/120)%3) as 0|1|2;
}

// Each shift has a different errand along a familiar route. A stop is
// expressed as a percent of the route and the object that caught the eye.
type Stop=[number,number,number];
const stops:Record<number,Stop[]>={
  5:[[.27,0,-.4],[.62,0,-14.6],[.82,-7.8,2.8]],
  41:[[.33,-5.85,10.7],[.8,-5.35,16],[.16,0,15]],
  42:[[.26,-23,6],[.5,-24,2],[.81,0,-.4]],
  13:[[.24,0,-.4],[.51,0,-12],[.65,0,-.4]],
  17:[[.23,-10,33],[.56,0,45],[.88,0,26]],
  19:[[.14,-13,-2],[.41,0,-14],[.76,0,0]],
  25:[[.22,-6,11],[.58,0,0],[.82,-6,11]],
  26:[[.19,12,12],[.47,21,14],[.81,12,-2]],
  27:[[.12,-5,16],[.44,-11,22],[.69,0,27]],
  28:[[.22,6,16],[.46,6,21],[.91,0,0]],
  61:[[.28,0,0],[.46,6,16],[.81,0,27]],
  62:[[.28,0,0],[.46,6,16],[.81,0,27]],
  63:[[.2,-5,16],[.49,-6,11],[.8,0,26]],
  64:[[.21,-15,12],[.48,-16,12],[.77,-11,22]],
  65:[[.21,10,31],[.51,0,45],[.86,0,27]],
  66:[[.2,10,31],[.47,0,45],[.79,10,31]],
  67:[[.14,-37,-4],[.4,-24,-9],[.84,-24,6]],
  68:[[.22,-42,6],[.61,-36,15],[.92,-24,6]],
  31:[[.18,-24,14],[.51,-24,-2],[.76,-37,-4]],
  32:[[.17,-24,-15],[.5,-24,6],[.82,0,-14]],
  33:[[.21,22,-17],[.51,4,-29],[.75,0,-12]]
};

const groups=new WeakMap<THREE.Object3D,THREE.Group[]>();
function clear(x:number,z:number){
  return !interior(x,z,.31).blocked&&x*x+(z+.4)**2>8.2
    && !beds.some(([a,b,r])=>(a-x)**2+(b-z)**2<(r+.42)**2);
}

export function walk(actor:Villager,seed:number){
  const g=actor.group,data=g.userData;
  data.resident=seed;
  data.soleLevel=level;
  const stall=market[seed-21];
  if(stall){
    const [x,z]=local(stall,-.12,-.155);
    g.position.set(x,level(x,z),z);g.rotation.y=stall.rotationY;
    return (time:number,_dt:number,reduced:boolean)=>{
      const phase=data.festivalPhase=festivalPhase(time);
      data.activity=phase===2?'greeting':'serving';
      if(!reduced)g.rotation.y=stall.rotationY+Math.sin(time*.85+seed)*.24+[-.16,.18,0][phase];
      actor.update?.(time,0,reduced);
    };
  }
  const owner=g.parent??g,peers=groups.get(owner)??[];
  if(!peers.length)groups.set(owner,peers);
  peers.push(g);
  const curve=new THREE.CatmullRomCurve3(routes[seed].map(([x,z])=>new THREE.Vector3(x,0,z)),true);
  const length=curve.getLength(),host=[5,41,42].includes(seed);
  const pace=host?.52:[13,17,19,28,65].includes(seed)?1.24:seed===62?.91:.78+.083*(seed%4);
  let metres=0,weight=0,wait=0,phase=0,stopping=true;
  const p=new THREE.Vector3(),dir=new THREE.Vector3(),toward=new THREE.Vector3();
  curve.getPointAt(0,p);curve.getTangentAt(0,dir);
  g.position.set(p.x,level(p.x,p.z),p.z);
  g.rotation.y=Math.atan2(dir.x,dir.z);
  data.gait=0;
  return (time:number,dt:number,reduced:boolean)=>{
    const shift=data.festivalPhase=festivalPhase(time);
    if(phase!==shift){phase=shift;wait=0;stopping=true;}
    const [fraction,x,z]=stops[seed][phase];
    const goal=fraction*length;
    if(reduced||data.engaged){
      data.activity=data.engaged?'talking':'resting';
      weight=reduced?0:THREE.MathUtils.damp(weight,0,14,dt);
      if(data.engaged){wait=0;stopping=false;}
      actor.update?.(time,weight,reduced);
      return;
    }
    wait=Math.max(0,wait-dt);
    const moving=wait===0;
    const speed=pace*[1,1.13,.92][phase];
    const left=stopping&&goal>=metres?goal-metres:length;
    // Look a fraction of a step ahead. On a hairpin the actor first
    // transfers weight onto the inside foot, and then moves forward.
    curve.getTangentAt(((metres+.215)%length)/length,toward);
    const dot=toward.x*Math.sin(g.rotation.y)+toward.z*Math.cos(g.rotation.y);
    const throttle=.064+.936*THREE.MathUtils.smoothstep(dot,-.31,.97);
    const step=moving?Math.min(left,dt*speed*throttle*Math.min(1,.2+left*3)):0;
    metres+=step;
    if(metres>=length){metres-=length;stopping=true;}
    if(step===left&&stopping){
      wait=(host?2.5:1.6)+(seed%5)*.33+phase*.6;
      stopping=false;
    }
    data.activity=wait>0?['watching','preparing','greeting'][phase]:'walking';
    curve.getPointAt(metres/length,p);curve.getTangentAt(metres/length,dir);
    const origin=g.position;
    // Predict approaching neighbours and share a small sidestep. Advance
    // along the tangent while easing back toward the surveyed centreline.
    const drift=1-Math.exp(-dt*4);
    let px=p.x+(1-drift)*(origin.x-p.x+step*dir.x);
    let pz=p.z+(1-drift)*(origin.z-p.z+step*dir.z);
    for(const other of peers){
      if(other===g)continue;
      const dx=px-other.position.x,dz=pz-other.position.z,d2=dx*dx+dz*dz;
      if(d2>1.55)continue;
      const dist=Math.sqrt(d2)||.001;
      const gap=.315*(other.scale.y+g.scale.y);
      const ahead=-(dx*dir.x+dz*dir.z);
      if(ahead>0&&moving){
        const side=dx*dir.z-dz*dir.x;
        const yieldBy=dt*(1.26-dist)*Math.max(0,1-Math.abs(side)/(gap+.14));
        const nudge=(side<-.04?-1:1)*yieldBy;
        px+=dir.z*nudge;pz-=dir.x*nudge;
      }
      if(dist<gap){
        px+=dx*(gap/dist-1);pz+=dz*(gap/dist-1);
      }
    }
    if((px-p.x)**2+(pz-p.z)**2>.001&&!clear(px,pz)){px=p.x;pz=p.z;}
    const ex=px-origin.x,ez=pz-origin.z;
    const distance=Math.hypot(ex,ez);
    const travel=Math.min(distance,dt*speed*1.46);
    if(distance>0){px=origin.x+travel*ex/distance;pz=origin.z+travel*ez/distance;}
    const y=level(px,pz);
    origin.set(px,THREE.MathUtils.damp(origin.y,y,32,dt),pz);
    const look=wait>0?Math.atan2(x-px,z-pz):Math.atan2(toward.x+.58*dir.x,toward.z+.58*dir.z);
    const angle=look-g.rotation.y;
    const limit=(host?2.66:3.67)*dt;
    const turn=THREE.MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle))*
      (1-Math.exp(-dt*(wait>0?4:8))),-limit,limit);
    g.rotation.y+=turn;
    const side=Math.sin(g.rotation.y),front=Math.cos(g.rotation.y);
    data.grade=(seed===31||seed===32)?
      (level(px+.12*side,pz+.12*front)-level(px-.12*side,pz-.12*front))/.24:0;
    // Include the arc travelled by the supporting leg in the cadence.
    // Feet alternate on the spot as well as while rounding a corner.
    data.gait+=(travel/g.scale.y+.314*Math.abs(turn))*Math.PI*2;
    weight=THREE.MathUtils.damp(weight,Math.min(1,travel/Math.max(.001,dt*speed)),14,dt);
    actor.update?.(time,weight,false);
  };
}
