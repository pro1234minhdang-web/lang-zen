// The spring and the octagonal tea pavilion sit below the main ridge.
// Waypoint at the lip of the basin, facing the falling water.
export const spring={x:42.8,z:9.39,yaw:0,pitch:-.12};
export const pavilion={x:48.6,z:12.8};
const rect=(minX:number,maxX:number,minZ:number,maxZ:number)=>({minX,maxX,minZ,maxZ});
export const hillAreas=[
  rect(25,29,5.4,10.2),rect(26.2,34.9,8.14,10.36),rect(33.99,35.29,0,9.53),
  rect(34.3,48.68,7.94,9.77),rect(41.46,44.15,7.2,9.95),
  rect(34.11,36.74,9.4,16.18),rect(35,47.1,14.25,16.25),
  rect(46.41,49.68,8.62,15.92),rect(46.21,50.92,10.48,15.09)
];
export const hillBoxes=[
  rect(41.13,44.34,5.07,7.42),rect(48.08,49.12,12.28,13.32),
  rect(49.59,50.13,12.45,13.12),rect(47.07,47.61,12.46,13.11)
];
export const hillCircles=[
  {x:60.7,z:-.17,radius:.29},{x:60.7,z:-3.83,radius:.29},
  ...Array.from({length:8},(_,i)=>{
    const a=(i+.5)*Math.PI/4;
    return {x:pavilion.x+Math.sin(a)*2.25,z:pavilion.z+Math.cos(a)*2.25,radius:.179};
  })
];

export function hillHeight(x:number,z:number){
  if(x>=56.5&&x<=62.5&&z>=-5.34&&z<=1.34)return 7.117;
  const r=Math.hypot(x-pavilion.x,z-pavilion.z);
  if(r<2.79)return .375;
  if(r<3.04)return .205;
  if(z>13.95&&z<16.55&&x>=38.8&&x<=45.4)return .059+.43*Math.sin(Math.PI*(x-38.8)/6.6);
  if(x>41.14&&x<44.46&&z>7.05&&z<9.8)return .118;
  return 0;
}
