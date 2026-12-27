import * as T from 'three';
import { beds,market,PADDIES,type Path } from './plan';
import { rooms } from './rooms';
import { reachPaths,reachPoles } from './reaches';
import { PATH_LIGHTS,DESTINATIONS } from './trails';
import { mulberry32 } from './scene/assets';

const {min,max,abs,sqrt,sin,cos,floor,ceil,imul}=Math;
export const gridStep=.25, west=-72,north=-70,cols=697,rows=561;
const size=cols*rows,inv=1/gridStep;
const bed=new Float32Array(size),clear=new Float32Array(size),roof=new Float32Array(size);
const road=new Float32Array(size),trees=new Float32Array(size);
const moisture=new Float32Array(size),deposits=new Float32Array(size);
export const groundPixels=new Uint8Array(size*4);
export const drainage={drops:0,traces:0,eroded:0,deposit:0,deepest:0,wetCells:0};
export const floraSolids:{x:number;z:number;radius:number;kind:string}[]=[];
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
export const sat=(x:number)=>max(0,min(1,x));
export const ramp=(a:number,b:number,x:number)=>{
  const t=sat((x-a)/(b-a));return t*t*(3-2*t);
};
const rand=(x:number,z:number)=>{
  let i=imul(x,989237)^imul(z,551623);
  i=imul(i^(i>>>15),1566083941);return ((i^(i>>>13))>>>0)/4294967296;
};
export function lattice(x:number,z:number){
  const ix=floor(x),iz=floor(z),s=ramp(0,1,x-ix),t=ramp(0,1,z-iz);
  return lerp(lerp(rand(ix,iz),rand(ix+1,iz),s),lerp(rand(ix,iz+1),rand(ix+1,iz+1),s),t);
}
const index=(x:number,z:number)=>Math.round((x-west)*inv)+Math.round((z-north)*inv)*cols;
function sample(field:Float32Array,x:number,z:number){
  const a=max(0,min(cols-1.00001,(x-west)*inv)),b=max(0,min(rows-1.00001,(z-north)*inv));
  const c=floor(a),r=floor(b),i=c+cols*r,u=a-c,v=b-r;
  return lerp(lerp(field[i],field[i+1],u),lerp(field[i+cols],field[i+cols+1],u),v);
}
export const landHeight=(x:number,z:number)=>sample(bed,x,z);
export const pavement=(x:number,z:number)=>sample(road,x,z);
export const siteGap=(x:number,z:number)=>sample(clear,x,z);
export const eaveGap=(x:number,z:number)=>sample(roof,x,z);
export const trunkGap=(x:number,z:number)=>sample(trees,x,z);
export const runoff=(x:number,z:number)=>sample(moisture,x,z);
export const riverEdge=(x:number,z:number)=>max(abs(x+24.5)-4.1,abs(z-2)-48);

function stamp(field:Float32Array,x:number,z:number,r:number,d:(a:number,b:number)=>number){
  const i0=max(0,floor((x-r-west)*inv)),i1=min(cols-1,ceil((x+r-west)*inv));
  const j0=max(0,floor((z-r-north)*inv)),j1=min(rows-1,ceil((z+r-north)*inv));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const n=i+j*cols;
    field[n]=min(field[n],d(west+i*gridStep-x,north+j*gridStep-z));
  }
}
function disk(f:Float32Array,x:number,z:number,r:number){
  stamp(f,x,z,r+4,(a,b)=>sqrt(a*a+b*b)-r);
}
export function reservePot(x:number,z:number,r:number){disk(clear,x,z,r)}
function protect(x:number,z:number,u:number,v:number,yaw=0,crown=true){
  const s=sin(yaw),c=cos(yaw);
  function rect(a:number,b:number){
    const dx=abs(a*c-b*s)-u,dz=abs(a*s+b*c)-v;
    return dx<=0||dz<=0?max(dx,dz):sqrt(dx*dx+dz*dz);
  }
  const r=sqrt(u*u+v*v)+4;
  stamp(clear,x,z,r,rect);if(crown)stamp(roof,x,z,r,rect);
}
export function registerTrunk(x:number,z:number,r:number,kind:string){
  disk(trees,x,z,r);
  floraSolids.push({x,z,radius:r,kind});
}
function authorsPlan(paths:Path[]){
  clear.fill(12);roof.fill(14);trees.fill(16);road.fill(8);floraSolids.length=0;
  for(const h of rooms)protect(h.x,h.z,h.width*.5+.344,h.depth*.5+.392,h.rotationY);
  for(const s of market)protect(s.x,s.z,2.13,1.36,s.rotationY);
  for(const s of DESTINATIONS)protect(s.x,s.z,1.75,2.47);
  for(const {x,z,width,depth} of PADDIES)protect(x,z,width/2+.17,depth/2+.17,0,false);
  for(const [x,z,r] of beds)disk(clear,x,z,r+.146);
  for(const [x,z,r] of [[15.2,-6.2,1.076],[24.5,-27.6,.994],[50.2,-10.4,1.1],[5.9,1.55,.827]])disk(clear,x,z,r);
  for(const [x,z] of [[-19.25,3.55],[-19.25,8.45],[4.35,9.1]])reservePot(x,z,.357);
  for(const [x,z] of [...PATH_LIGHTS,...reachPoles])reservePot(x,z,.265);
  protect(-40.78,27.35,2.47,7.18);protect(-33.79,24.18,2.68,2.41);
  protect(-28.19,35.53,1.16,3.17);protect(-24.5,28.4,6.97,1.68);
  protect(48.6,12.8,2.88,2.88);protect(42.77,6.11,1.63,1.34);
  protect(42.15,12.21,3.22,2.76,0,false);
  protect(0,26.64,6.34,1.29);protect(0,40,7.1,.96);
  protect(0,45.5,9.56,5.8);
  protect(29,-7.68,1.09,.38);protect(22.46,2.1,1.29,1.29);
  protect(52,-2,19,1.46,0,false);protect(61,-2,5,4.63);
  protect(77,-11,13.5,16.9,0,false);
  disk(road,0,-.4,8.49);
  const garden:Path[]=[
    [2.06,[26,9.31],[34.65,9.28],[42.82,8.85],[48.59,8.88]],
    [1.92,[34.64,0],[34.7,9],[35.61,15.28],[47.11,15.28]],
    [2.3,[48.66,8.86],[48.66,15.35]],[13,[-.05,38.85],[0,41.1]],
  ];
  for(const [w,...line] of [...paths,...reachPaths,...garden]){
    const spline=new T.CatmullRomCurve3(line.map(([x,z])=>new T.Vector3(x,0,z)));
    const list=spline.getSpacedPoints(max(2,ceil(spline.getLength()/.69)));
    for(let i=1;i<list.length;i++){
      const from=list[i-1],dx=list[i].x-from.x,dz=list[i].z-from.z;
      const norm=1/max(1e-6,dx*dx+dz*dz);
      stamp(road,from.x,from.z,w*.5+3.12,(a,b)=>{
        const t=sat((a*dx+b*dz)*norm);a-=dx*t;b-=dz*t;
        return sqrt(a*a+b*b)-w*.5;
      });
    }
  }
  for(let i=0;i<size;i++)clear[i]=min(clear[i],road[i]);
}
function bank(x:number,z:number){
  const dx=abs(x+24.5)-4.1;
  const dz=abs(z-2)-48;
  const lip=max(dx,dz);
  if(lip>1.63)return -3;
  const bend=lattice(x*.72,z*.37)*.47+.124*sin(z*1.74+.3*x);
  const shore=lip+.349+bend;
  return -.717+.851*ramp(-1.46,.102,shore)+.038*ramp(-.106,.27,shore)-.25*ramp(.07,1.48,lip);
}
// Water follows the local bilinear gradient. Each droplet carries sediment
// until its capacity falls or it reaches a basin. Erode a compact footprint
// rather than digging a single-pixel trench down the centreline.
function erosion(){
  const random=mulberry32(889409);
  const count=19500;
  drainage.drops=count;drainage.traces=drainage.eroded=drainage.deposit=drainage.deepest=drainage.wetCells=0;
  moisture.fill(0);deposits.fill(0);
  const delta=(i:number,u:number,v:number,q:number)=>{
    const a=(1-u)*q,b=u*q;
    bed[i]+=a*(1-v);bed[i+1]+=b*(1-v);bed[i+cols]+=a*v;bed[i+cols+1]+=b*v;
    deposits[i]+=q;
  };
  for(let k=0;k<count;k++){
    let x=3+random()*(cols-7),z=3+random()*(rows-7),dx=0,dz=0,load=0,speed=.33,water=1;
    for(let t=0;t<35;t++){
      const a=floor(x),b=floor(z),i=a+b*cols,u=x-a,v=z-b;
      const h=bed[i],r=bed[i+1],s=bed[i+cols],j=bed[i+cols+1];
      dx=.286*dx-.714*lerp(r-h,j-s,v)*inv;
      dz=.286*dz-.714*lerp(s-h,j-r,u)*inv;
      const len=sqrt(dx*dx+dz*dz);
      if(len<1.e-6)break;
      dx/=len;dz/=len;
      x+=dx;z+=dz;
      if(x<2||z<2||x>=cols-3||z>=rows-3)break;
      const drop=lerp(lerp(h,r,u),lerp(s,j,u),v)-landHeight(west+x*gridStep,north+z*gridStep);
      const capacity=max(.0003,drop)*speed*water*1.06;
      moisture[i]+=water;drainage.traces++;
      if(drop<=0||load>capacity){
        const fill=drop<0?min(load,-drop):(load-capacity)*.331;
        delta(i,u,v,fill);
        load-=fill;drainage.deposit+=fill;
      }else{
        const cut=min(.018,drop*.48,(capacity-load)*.139);
        delta(i,u,v,-cut*.592);
        for(const off of [1,-1,cols,-cols])bed[i+off]-=cut*.102;
        load+=cut;drainage.eroded+=cut;drainage.deepest=max(drainage.deepest,cut);
      }
      speed=sqrt(max(.012,speed*speed+drop*4.21));water*=.947;
    }
    if(load>0){
      const i=floor(x)+floor(z)*cols;
      bed[i]+=load*.53;deposits[i]+=load*.53;drainage.deposit+=load*.53;
    }
  }
}

// Ecological tiles: short turf, open meadow, shaded understorey, tall herbs,
// river sedge, gravel, scrub. Incompatible neighbours are removed immediately
// after every collapse, including any changes propagated down the bank.
const ecoSize=2.8,mapCols=53,mapRows=46,num=mapCols*mapRows;
const habitats=new Uint8Array(num);
export const communities={tiles:num,decisions:0,reductions:0,contradictions:0,counts:Array(7).fill(0) as number[]};
export function habitat(x:number,z:number){
  const a=floor((x+65)/ecoSize),b=floor((z+64)/ecoSize);
  return a<0||a>=mapCols||b<0||b>=mapRows?5:habitats[a+b*mapCols];
}
const allowed=[
 [0,1,2,3,5],[0,1,2,3,4,5,6],[0,1,2,3,6],[0,1,2,3,4,6],[1,3,4,5],[0,1,4,5,6],[1,2,3,5,6],
].map(row=>row.reduce((s,t)=>s|(1<<t),0));
function collapse(){
  const rng=mulberry32(9217),mask=new Uint8Array(num),weights=new Float32Array(num*7);
  const compatible=new Uint8Array(128),entropy=new Float32Array(num);
  for(let i=0;i<128;i++)for(let j=0;j<7;j++)if(i&(1<<j))compatible[i]|=allowed[j];
  const queue:number[]=[];
  const update=(n:number,m:number)=>{
    if(!m){communities.contradictions++;m=2}
    mask[n]=m;queue.push(n);
    if(!(m&(m-1))){entropy[n]=Infinity;habitats[n]=31-Math.clz32(m);return;}
    let h=0,w=0;
    for(let j=0;j<7;j++)if(m&(1<<j)){const f=weights[7*n+j];w+=f;h+=f*Math.log(f)}
    entropy[n]=Math.log(w)-h/w+rng()*1e-5;
  };
  function propagate(){
    while(queue.length){
      const i=queue.pop()!,can=compatible[mask[i]];
      for(const n of [i-1,i+1,i-mapCols,i+mapCols]){
        if(n<0||n>=num||abs(n%mapCols-i%mapCols)>1)continue;
        const m=mask[n]&can;
        if(m!==mask[n]){communities.reductions++;update(n,m)}
      }
    }
  }
  communities.decisions=communities.reductions=communities.contradictions=0;
  communities.counts.fill(0);
  for(let n=0;n<num;n++){
    const x=(n%mapCols+.5)*ecoSize-65,z=(floor(n/mapCols)+.5)*ecoSize-64;
    const water=riverEdge(x,z),gap=siteGap(x,z);
    const near=ramp(4.9,.54,water),wild=ramp(.18,2.61,gap),run=runoff(x,z),depth=lattice(x*.109,z*.127);
    weights.set([1.7-.95*wild,1.3,.29+2.2*wild*depth,.59+run*1.58,1+4.9*near,.44+run*1.05,.18+wild*2.38*(1-depth)],7*n);
    // Open meadow can border every habitat. This guarantees a solution
    // even around a 1-cell road running between gravel and sedge.
    update(n,water<.04?0b0110010:near>.3?0b0111010:gap<.67?0b0100011:wild>.7?0b1101110:0b0101111);
  }
  propagate();
  for(let turn=0;turn<num;turn++){
    let i=-1,h=Infinity;
    for(let n=0;n<num;n++)if(entropy[n]<h){i=n;h=entropy[n]}
    if(i<0)break;
    let total=0;
    for(let j=0;j<7;j++)if(mask[i]&(1<<j))total+=weights[i*7+j];
    let pick=rng()*total;
    for(let j=0;j<7;j++)if((mask[i]&(1<<j))&&(pick-=weights[i*7+j])<=0){
      update(i,1<<j);communities.decisions++;propagate();break;
    }
  }
  for(let i=0;i<num;i++){
    const k=habitats[i];communities.counts[k]++;
    if(i%mapCols&&!(allowed[k]&(1<<habitats[i-1])))throw Error('East parcel');
    if(i>=mapCols&&!(allowed[k]&(1<<habitats[i-mapCols])))throw Error('North parcel');
  }
}
export function survey(paths:Path[],posts:readonly (readonly [number,number,...unknown[]])[],pots:readonly {x:number;z:number}[]){
  authorsPlan(paths);
  for(const [x,z] of posts)reservePot(x,z,.22);
  for(const p of pots)reservePot(p.x,p.z,.32);
  const hills=new Float32Array(size);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=west+i*gridStep,z=north+j*gridStep,n=i+cols*j;
    const a=lattice(x*.086,z*.093),b=lattice(7+x*.216,z*.216),c=lattice(x*.694,z*.709);
    const roll=.398*(a-.58)+.172*(b-.47)+.066*(c-.478)+.044*(rand(i,j)-.52);
    const distance=sqrt(x*x+z*z);
    const skyline=ramp(42,62,distance)*(1-ramp(46,57,x)*ramp(-14,-8,z)*ramp(12,5,z));
    const h=bed[n]=roll+skyline*(1.61+4.32*a+1.33*b+.381*c);
    hills[n]=h;
    if(abs(x+24.5)<8)bed[n]=min(bed[n],bank(x,z)>-2?bank(x,z):h);
  }
  erosion();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=west+i*gridStep,z=north+j*gridStep,n=i+cols*j;
    const edge=riverEdge(x,z),safe=ramp(.01,2.65,clear[n]);
    const wet=sat(.253*Math.log(1+moisture[n])+.085*deposits[n]);
    const normal=lerp(hills[n],bed[n],.812);
    const muted=1-ramp(30.2,36.74,x)*ramp(-13.6,-8.32,z)*ramp(24,16.46,z);
    let open=lerp(-.042,normal,muted*safe);
    // Extend the terraces into a gradual skirt. The abrupt artificial ridge
    // at the edges of a protected plot disappears, leaving room to walk.
    if(x>9&&z< -5){
      let nearest=99,level=0;
      for(const p of PADDIES){
        const u=abs(x-p.x)-p.width*.5,v=abs(z-p.z)-p.depth*.5;
        const d=max(0,u,v);
        if(d<nearest){nearest=d;level=p.y}
      }
      const y=Math.min(level-.047,.421);
      open=lerp(min(-.042,y-.252),open,ramp(.221,1.256,nearest));
      if(nearest>.221)open=min(open,level-.107+.313*nearest+.017*nearest**2);
    }
    const shore=bank(x,z);
    // The water mesh and terrain intersect inside its last column. There is
    // no separate vertical wall or hidden walk limit along either edge.
    bed[n]=edge>1.38?open:lerp(shore,open,ramp(.056,1.36,edge));
    if(edge>-.39&&clear[n]<.15)bed[n]=min(bed[n],-.034);
    moisture[n]=wet;if(wet>.34)drainage.wetCells++;
    const grit=ramp(1.385,-.064,edge)*.871+.12*wet;
    const dust=ramp(1.157,-.066,clear[n])*.86+.165*wet+.25*sat(deposits[n]*13);
    const slope=abs(hills[n]-hills[max(0,n-1)])+abs(hills[n]-hills[max(0,n-cols)]);
    const rock=sat(grit+ramp(.205,.559,slope)*ramp(29,55,abs(x)+abs(z)));
    const loam=sat(dust)*(1-rock);
    groundPixels[4*n]=Math.round(255*loam);
    groundPixels[4*n+1]=Math.round(255*rock);
    groundPixels[4*n+2]=Math.round(255*sat(wet+.6*ramp(.39,-.051,edge)));
    groundPixels[4*n+3]=255;
  }
  collapse();
}
export function treeSite(x:number,z:number,r:number,crown:number){
  const i=index(x,z);
  if(x< -60||x>63||z< -57||z>57||!Number.isFinite(clear[i]))return false;
  if(roof[i]<crown||clear[i]<r+.17||trees[i]<r+.324||riverEdge(x,z)<r+.16)return false;
  if(abs(z+2)<6.3&&x>37||x>30&&z>0&&z<17&&x<35.83)return false;
  if(Math.hypot(x,z)>54||landHeight(x,z)>3.48)return false;
  return true;
}
