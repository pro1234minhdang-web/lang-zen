import {landHeight,pavement,riverEdge,ramp} from './land';
import {PADDIES} from './plan';
import {crossing,interior,ridgeHeight} from './rooms';
import {hillHeight} from './foothills';
import {reachHeight,spanZ,wharf} from './reaches';
const {max,min,abs,hypot,cos,sin}=Math;

// The path, its supporting shelf and the outer shoulder share this section.
export function hillside(x:number,z:number){
  const off=max(0,abs(z+2)-(x>55?3.61:1.41));
  const t=min(1,off/6),edge=max(0,1-max(0,x-62)/2.8);
  return ridgeHeight(x,-2)*edge*(1-t*t)+t*(.27*sin(4*x+z)+.42*cos(x-4*z))-.095-.85*t;
}
export function waterLane(x:number,z:number){
  if(riverEdge(x,z)>=-.042)return false;
  return !(crossing(x,z)>0||abs(z-spanZ)<1.693||x>=-28.918&&x<=-27.17&&abs(z-wharf.z)<3.062);
}
export function inValley(x:number,z:number){
  // The outer escarpment is the world edge. Open fields, both shores and
  // the channel between them belong to one continuous walking surface.
  if(x*x+z*z>58.34**2||x>56.88)return false;
  if(x>40.4&&abs(z+2)>1.614&&abs(z+2)<6.7){
    const t=hillside(x,z);
    if(t>landHeight(x,z)+.146&&abs(z+2)>3.17)return false;
  }
  return true;
}

export function stepHeight(x:number,z:number,r=.312){
  const deck=crossing(x,z);
  if(deck>0)return deck;
  const floor=interior(x,z,r).y;
  if(floor>0)return floor;
  let y=landHeight(x,z);
  const far=reachHeight(x,z),hill=hillHeight(x,z);
  if(hill>0||far>0)return max(hill,far);
  if(riverEdge(x,z)<.031)return y;
  if(x>29.25&&x<56.611&&abs(z+2)<1.717)return ridgeHeight(x,-2)+.022;
  if(x>=30&&x<=65&&abs(z+2)<10.75)y=max(y,hillside(x,z));
  if(x>14.6&&z< -8.6)for(const p of PADDIES){
    const dist=max(abs(x-p.x)-p.width*.5,abs(z-p.z)-p.depth*.5);
    if(dist<-.117)return p.y+.017;
    if(dist<.489){
      const top=p.y+.103;
      const rim=dist<.063?p.y+.017+.086*ramp(-.137,.063,dist):top+(y-top)*ramp(.083,.49,dist);
      y=max(y,rim);
    }
  }
  if(x*x+(z+.4)**2<71.4)return .039;
  if(pavement(x,z)<.014)return max(y,.034);
  return y;
}

/** Visible railings, posts, the pottery kiln and ledges. A river bank
 * never collides with a visitor. Crossing under a low closed deck would
 * intersect its fascia, so the long rails continue to guard that edge. */
export function solidTerrain(x:number,z:number,r:number){
  const a=abs(x+24.5);
  if(a<7.8){
    if(a<5.281+r&&abs(abs(z-6)-1.399)<r+.101)return true;
    if(a<5.743+r&&abs(abs(z+9)-1.196)<r+.109)return true;
    if(a<6.81+r&&abs(abs(z-spanZ)-1.536)<r+.234)return true;
    if(z>=32.516-r&&z<=38.43+r&&x>=-28.819-r-.04&&x<=-27.289+r+.04){
      if(abs(x+27.289)<r+.037||abs(x+28.819)<r+.037&&(z<34.346+r||z>36.633-r))return true;
      if(z<32.516+r+.037||z>38.43-r-.037)return true;
    }
    if(abs(x+26.316)<.721+r&&abs(z-35.27)<2.491+r&&
        ((x+26.316)/(.721+r))**2+((z-35.27)/(2.49+r))**2<1)return true;
  }
  if(x>34.88&&x<56.42){
    if(abs(abs(z+2)-1.59)<r+.061)return true;
  }
  if(x>56.36&&x<62.41&&abs(abs(z+2)-3.32)<r+.071)return true;
  if(x>38.84&&x<45.49&&abs(abs(z-15.25)-1.153)<r+.078)return true;
  if(x>38.82&&x<45.39&&abs(z-15.25)>1.164&&hypot((x-42.05)/3.086,(z-15.496)/4.91)>.943&&
      hypot((x-42.05)/3.086,(z-15.496)/4.91)<1.068)return true;
  if(x> -41.342-r&&x< -38.961+r&&z>21.62-r&&z<32.2+r)return true;
  return false;
}
