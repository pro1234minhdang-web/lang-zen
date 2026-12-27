// Metres, with positive Z down the festival street. The front normal of a
// building is local +Z. The map, renderer, doors and navigation share this plan.
export interface Plot {id:string;seed:number;x:number;z:number;rotationY:number}
export const plots:Plot[]=[
  {id:'taphoa',seed:11,x:-11.65,z:21.8,rotationY:1.89},
  {id:'trabanh',seed:12,x:11.9,z:12.45,rotationY:-1.97},
  {id:'nhaco',seed:13,x:-12.8,z:-1.5,rotationY:1.33},
  {id:'hieusach',seed:14,x:11.9,z:-2.6,rotationY:-1.29},
  {id:'bepque',seed:15,x:-15.55,z:12.1,rotationY:1.72},
  {id:'gom',seed:16,x:21.4,z:13.76,rotationY:-2.61},
  {id:'vuondao',seed:17,x:-36.95,z:-3.65,rotationY:1.28},
  {id:'trachieu',seed:18,x:-36.1,z:14.85,rotationY:1.99},
  {id:'nepxua',seed:19,x:-10.25,z:33.2,rotationY:1.37},
  {id:'lua',seed:20,x:10.1,z:30.75,rotationY:-1.28},
  {id:'nhalo',seed:22,x:-34.7,z:36.62,rotationY:Math.PI}
];
// Offset the ceramic planters from the gate openings and set the northern
// pair on the porch stones, between (rather than inside) the timber posts.
export const festivalJars=[-1,1].flatMap(side=>[
  {x:5.67*side,z:25.956,y:.024,radius:.458},
  {x:5.986*side,z:-9.493,y:.32,radius:.458}
]);
export const market=[
  {id:'stall-banhchung',x:-5.85,z:10.7,rotationY:1.78,theme:'banhchung',label:'Bánh chưng',stripeA:'#b62022',stripeB:'#f3d69b',seed:31},
  {id:'stall-dao',x:5.78,z:15.72,rotationY:-1.7,theme:'peach',label:'Cành đào',stripeA:'#d8506d',stripeB:'#ffe1cb',seed:37},
  {id:'stall-fruit',x:-5.35,z:16,rotationY:1.48,theme:'fruit',label:'Quả ngày Tết',stripeA:'#d79a2a',stripeB:'#9e1d20',seed:43},
  {id:'stall-lucky',x:5.64,z:21.1,rotationY:-1.38,theme:'lucky',label:'Phong bao',stripeA:'#b62022',stripeB:'#f1c75b',seed:47}
] as const;
export interface Location {x:number;z:number;rotationY?:number}
export function local(site:Location,u:number,v:number):[number,number]{
  const a=site.rotationY??0,c=Math.cos(a),s=Math.sin(a);
  return [site.x+c*u+s*v, site.z-s*u+c*v];
}
export function relative(site:Location,x:number,z:number):[number,number]{
  const a=site.rotationY??0,c=Math.cos(a),s=Math.sin(a);
  return [(x-site.x)*c-(z-site.z)*s,(x-site.x)*s+(z-site.z)*c];
}
export type Path=[number,...[number,number][]];
// Walking loops and spurs. First value is the finished path width.
export const lanes:Path[]=[
  [6.8,[0,8],[.43,12],[-.27,17],[-.57,21],[0,26.8],[0,30.1],[.69,35.8],[0,40.06]],
  [2.94,[-5.4,5.9],[-9.2,6],[-13.1,5.76],[-19.54,6]],
  [2.1,[-17.75,6],[-18.15,-.3],[-17.9,-6.9],[-18.76,-9],[-19.75,-9]],
  [2.54,[-18.2,-9],[-13.7,-8.57],[-8.21,-8.6],[-3.2,-7.9],[0,-8.2],[8.34,-8.68],[12.87,-9.21],[14.35,-7.76],[17.9,-5.51],[19.24,4.98]],
  [2.74,[-14.37,6],[-11.61,8.54],[-10.38,13.08],[-8.44,16.59],[-7.24,20.43],[-4.49,22.34],[-1,22.91]],
  [2.43,[-10.55,13.02],[-8.5,13.23],[-6.6,13.37],[-2,13.35]],
  [2.51,[1.4,10.5],[5.27,10.57],[8.57,9.29],[11.73,6.27],[16.66,6.44],[19.38,10.56]],
  [2.08,[2,22.8],[5.1,24.01],[8.8,21.63],[9.4,17.31],[8.69,11.2],[8.54,9.2]],
  [2.24,[-7.09,33.74],[-4.87,33.77],[-.7,32.24],[3.37,31.63],[7.39,31.68]],
  [1.85,[-16,18.4],[-12.25,26.57],[-6.09,29.5],[-4.9,33.7],[-3.5,37.21],[0,39]],
  [2.03,[-41.56,6],[-38.71,9.26],[-34.25,10.3],[-32.14,13.36],[-30.5,16.42]],
  [2.18,[-30.74,6],[-32.19,1.47],[-32.52,-2.5],[-31.86,-6.17],[-30.46,-9],[-29.45,-9]],
  [1.95,[-32.16,-8.94],[-38,-9.41],[-42.6,-8],[-43.6,-2.55],[-42.1,2.34],[-40,5.98]],
  [1.58,[13.22,-8.9],[13.58,-15],[12.57,-21.5],[12.93,-30.65],[12.85,-38]]
];
export const beds:[number,number,number][]=[
  [-7.03,-4.95,1.32],[6.88,-5.09,1.13],[-7.8,2.82,1.16],[7.73,2.2,1.15],
  [-9.42,10.5,.84],[8.63,15.65,.91],[-4.99,31.2,1],[4.8,34.3,1.27],
  [-33.68,3.56,.98],[-39.36,1.25,1.19],[14.9,1.64,1.18],[16.33,10.14,1.17],
  [-12.22,-6.11,.91],[-15.6,24,1.2]
];

interface PaddyDef {
  x: number;
  z: number;
  width: number;
  depth: number;
  y: number;
  gold: boolean;
}

export const PADDIES: readonly PaddyDef[] = [
  { x: 20, z: -13, width: 8.5, depth: 6.5, y: 0.06, gold: false },
  { x: 30, z: -12.8, width: 10, depth: 6.5, y: 0.12, gold: true },
  { x: 41, z: -13, width: 9, depth: 7, y: 0.2, gold: false },
  { x: 20, z: -22, width: 10, depth: 9, y: 0.2, gold: true },
  { x: 32.5, z: -23.5, width: 12, depth: 10, y: 0.34, gold: true },
  { x: 45, z: -24, width: 9, depth: 10, y: 0.45, gold: false },
  { x: 22, z: -35, width: 16, depth: 10.5, y: 0.55, gold: true },
  { x: 39, z: -37, width: 14, depth: 11, y: 0.72, gold: true },
];

