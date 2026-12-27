/** Quán Zen's floor plan is shared by furniture, collision and the visitor's eye. */
export const tables=[
  {x:3.74,z:-2.104,kind:'Song',round:true,name:'Bàn Mai'},
  {x:-3.8,z:-2.111,kind:'Sen',round:false,name:'Bàn Đào'},
  {x:3.89,z:.407,kind:'Sen',round:false,name:'Bàn Trúc'},
  {x:-3.72,z:.435,kind:'Song',round:true,name:'Bàn Sen'},
] as const;
export const seats=tables.flatMap(({x,z,kind,name,round},i)=>[-1,1].map(side=>({
  id:'tea-'+(i*2+(side===1?2:1)),label:name,x,z:45+z+side*(round?.841:.814),
  yaw:side===1?0:Math.PI,kind,
})));
export type Seat=typeof seats[number];
export function diningBlocked(x:number,z:number,r:number){
  // Guest side of the curved counter. The two wings house the pantry and cooler.
  if(z>=1.985-r&&Math.abs(x)<4.83+r||z>=2.36-r)return true;
  if(Math.abs(x)>5.29-r&&z>1.27-r)return true;
  for(const t of tables){
    const dx=Math.abs(x-t.x),dz=Math.abs(z-t.z);
    if(t.round?dx*dx+dz*dz<(.54+r)**2:dx<.739+r&&dz<.455+r)return true;
  }
  return seats.some(s=>Math.abs(s.x-x)<.283+r&&Math.abs(s.z-45-z)<.294+r);
}

export function seatAhead(x:number,z:number,fx:number,fz:number){
  if(Math.abs(x)>5.83||z<41.65||z>47.38)return;
  let selected:Seat|undefined,best=Infinity;
  for(const s of seats){
    const dx=s.x-x,dz=s.z-z,dist=Math.hypot(dx,dz);
    // Approach alongside the chair. Avoid pulling the visitor over a table or through a wall.
    if(dist>2.36||Math.abs(dz)>.92||Math.abs(dx)<.44)continue;
    const dot=(dx*fx+dz*fz)/dist;
    if(dot<.603)continue;
    const score=dist+3.5*(1-dot);
    if(score<best){selected=s;best=score}
  }
  return selected;
}
