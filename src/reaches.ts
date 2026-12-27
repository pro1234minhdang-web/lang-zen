import type { Path } from './plan';

// Region coordinates in metres, shared by the modeller, atlas, player and guide.
export const kiln={x:-40.15,z:22.76,spacing:2.04};
export const chimney={x:-42.48,z:32.51,y:8.42};
export const wharf={x:-27.81,z:35.48};
export const spanZ=28.4;
export const bell={x:73.55,z:-2};
export const tarn={x:73.64,z:-15.9,width:9.82,depth:8.68,deck:12.647,ice:12.307};
export function frostGrade(z:number){return 10.237+2.41*ease(4.76,9.94,-z);}
export const reachPaths:Path[]=[
  [2.17,[-30.64,16.32],[-30.31,20.91],[-30.22,25.84],[-30.73,28.4],[-30.37,32.97],[-29.8,35.48]],
  [2.29,[-30.37,20.7],[-33.78,20.51],[-36.68,20.86],[-38.45,22.6],[-38.53,26.8],[-38.55,31.56]],
  [2.58,[-38.6,28.4],[-34.89,28.4],[-31.2,28.4],[-17.79,28.4],[-15.84,27.09],[-12.09,26.68]],
  [1.86,[-34.6,28.44],[-34.67,34.14]],
  [1.88,[-30.57,32.63],[-32.44,31.38],[-34.65,31.59]],
  [2.28,[59.84,-2],[64,-2],[68,-2],[73.52,-2]],
  [2.11,[71.5,-2],[71.5,-10.78],[73.64,-10.78]],
  [1.7,[73.64,-10.78],[67.74,-10.78],[67.74,-20.97],[79.54,-20.97],[79.54,-10.78],[73.64,-10.78]]
];
export const reachStops=[
  {id:'kiln',label:'Lò Bầu',x:-37.391,z:kiln.z,yaw:Math.PI/2,pitch:.002},
  {id:'wharf',label:'Bến Gốm',x:-28.26,z:33.384,yaw:-2.291,pitch:-.534},
  {id:'tilebridge',label:'Cầu Ngói',x:-24.5,z:spanZ,yaw:1.57,pitch:-.12},
  {id:'ice',label:'Hồ Gương',x:73.56,z:-10.536,yaw:.009,pitch:-.312},
  {id:'pass',label:'Đèo Mây',x:70.36,z:-1.86,yaw:-1.526,pitch:.093}
];
const rect=(minX:number,maxX:number,minZ:number,maxZ:number)=>({minX,maxX,minZ,maxZ});
export const reachAreas=[
  rect(-39.58,-29.49,19.1,32.3),rect(-38.32,-29.49,31,39.85),
  rect(-31.5,-17.4,spanZ-1.02,spanZ+1.02),
  rect(-30.4,-27.48,34.69,36.31),rect(-28.61,-27.49,32.65,38.3),
  rect(61.1,71.45,-3.08,-.92),rect(70.16,75.19,-4.16,.16),
  rect(70.804,72.218,-10.637,-3.798),
  rect(67.156,80.129,-11.4,-10.143),rect(67.156,80.129,-21.587,-20.372),
  rect(67.156,68.372,-21.333,-10.32),rect(78.908,80.129,-21.333,-10.32)
];
export const reachBoxes=[
  rect(-35.94,-31.78,23.03,24.06), // kiln furniture
  rect(-39.82,-39.05,24.46,25.98),rect(-39.99,-39.11,29.5,30.67),
  rect(-34.17,-31.92,25.06,25.69),
  rect(-38.3,-36.09,32.6,33.64),rect(-31.78,-31.32,32.23,33.2),
  rect(72.206,74.85,-4.24,-3.65)
];
export const reachPoles=[[-35.94,22.41],[-31.78,22.41],[-35.94,25.96],[-31.78,25.96],[-31.22,30.13],
  [-30.94,38.02],[-37.52,26.8],[-37.6,30.6],[-32.14,19.3],[-35.69,19.47]];
export const reachCircles=reachPoles.map(([x,z])=>({x,z,radius:.19})).concat([
  {x:bell.x,z:bell.z,radius:.63},{x:bell.x,z:-.78,radius:.18},{x:bell.x,z:-3.22,radius:.18}
]);
function ease(a:number,b:number,x:number){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);
}
export function slope(x:number,z:number){
  return 1.47*ease(20.8,31,z)*(1-ease(-37.83,-34.32,x))*(1-ease(31.9,34.12,z));
}
export function spanLevel(x:number){
  const t=Math.min(1,Math.abs(x+24.5)/6.9);
  return .064+.922*Math.cos(t*Math.PI/2)**1.17;
}
export function stairRise(x:number){
  return 7.117+3.12*ease(62.47,70.18,x);
}
export function reachHeight(x:number,z:number){
  if(x>66.7&&z< -4.24)return frostGrade(z);
  if(x>61.75&&z>=-4.3&&z<.34)return stairRise(x);
  if(Math.abs(z-spanZ)<=1.803&&Math.abs(x+24.5)<=6.9)return spanLevel(x);
  if(Math.abs(z-wharf.z)<.96&&x>=-30.43&&x< -27.38)return .051+.462*ease(-30.38,-28.77,x);
  if(Math.abs(z-wharf.z)<3.063&&x>=-28.891&&x<=-27.169)return .513;
  if(x< -29.185&&x> -46.072&&z>=18.551&&z<40.843){
    const edge=Math.min(x+46.1,-29.16-x,z-18.45,40.875-z);
    return Math.max(0,.042+slope(x,z)-.23*(1-ease(0,.64,edge)));
  }
  return 0;
}
