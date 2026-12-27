import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {pendant} from './pendant';

const V=T.Vector3, tau=2*Math.PI, ease=T.MathUtils.smoothstep;
type Point=(u:number)=>T.Vector3;
type Region={start:number,count:number,side:number,fall:number,tip:T.Vector3,fringe:boolean};

// All loose parts occupy the end of the existing hair batch. We can update
// just their subrange, even when the cap has thousands of static comb marks.
export function looseHair(head:T.Object3D,staticLocks:T.BufferGeometry[],seed:number,
                          female:boolean,child:boolean,grey:boolean,hairColor:T.Color){
  const start=staticLocks.reduce((n,g)=>n+g.attributes.position.count,0);
  const pos:number[]=[],normal:number[]=[],uv:number[]=[],color:number[]=[],index:number[]=[];
  const regions:Region[]=[], bend:number[]=[], derivative:number[]=[];
  const tint=(n:number)=>new T.Color(n*1.12,n,n*.95);
  const dye=(hex:string)=>{
    const c=new T.Color(hex);
    return new T.Color(c.r/hairColor.r,c.g/hairColor.g,c.b/hairColor.b);
  };
  // A swept elliptic section. One phase per clump, never random neighbours
  // along a single fibre. UV.x goes across the lock for the temple shader.
  function lock(path:Point,width:(u:number)=>number,flatten:number,steps:number,sides:number,
                hue:T.Color,offset:number,from=0,to=1){
    const base=pos.length/3,across=new V(),out=new V(),axis=new V(0,0,1),n=new V();
    for(let j=0;j<=steps;j++){
      const u=j/steps,v=from+(to-from)*u,p=path(v);
      const tangent=path(Math.min(to,v+.0004)).sub(path(Math.max(from,v-.0004))).normalize();
      across.crossVectors(tangent,axis).normalize();
      out.crossVectors(tangent,across);
      const r=width(v);
      for(let k=0;k<=sides;k++){
        const a=tau*k/sides,c=Math.cos(a),s=Math.sin(a);
        n.copy(across).multiplyScalar(c).addScaledVector(out,s*flatten).multiplyScalar(r).add(p);
        pos.push(n.x,n.y,n.z);
        n.copy(across).multiplyScalar(c).addScaledVector(out,s/flatten).normalize();
        normal.push(n.x,n.y,n.z);
        const light=.89+.14*Math.cos(a*2+offset)+.042*Math.sin(a*3+offset);
        color.push(hue.r*light,hue.g*light,hue.b*light);
        uv.push(offset+.084*k/sides,v);
        const t=Math.max(0,v-.035)/.965;
        bend.push(t*t*(1.56-.56*t));derivative.push((3.12*t-1.68*t*t)/.965);
        if(j&&k){
          const i=base+j*(sides+1)+k;
          index.push(i-sides-2,i-sides-1,i-1,i-1,i-sides-1,i);
        }
      }
    }
  }
  const plait=[23,27,61,63,67].includes(seed);
  if(female&&(child||plait))for(const side of child?[-1,1]:[0]){
    const x=.056*side,y=.168,z=child?-.085:-.121;
    const fall=child?.171:.222+.101*(seed%3),turns=child?1.41:fall*7.78,sign=side||Math.sign(Math.sin(seed));
    const size=child?.72:1,begin=pos.length/3;
    const path=(v:number)=>new V(
      x+sign*(child?.055*v:.014*v+.019*Math.sin(v*4.6)*v),
      y-v*fall,z-(child?.031:.041)*Math.sin(v*2.0)-.008*v
    );
    // Three lobes passing alternately over and under each other. Gather
    // into a narrow silk binding, then fan out slightly at the tips.
    for(let k=0;k<3;k++){
      const end=1-.026*k,phi=k*tau/3;
      const centre=(v:number)=>{
        const a=phi+turns*tau*Math.min(v,.84);
        const gather=(1-.25*v)*(1-.83*ease(v,.715,.834));
        const ends=ease(v,.84,1);
        return path(v).add(new V(
          size*(.0167*Math.sin(a)*gather+.0043*(k-1)*ends+.005*sign*ends),0,
          size*(.0097*Math.sin(2*a)*gather+.003*Math.cos(phi)*ends-.009*ends)
        ));
      };
      lock(centre,v=>size*(.0138-.0037*v-.0031*ease(v,.75,.844))*(1-.985*ease(v,.866,end)),
           .87,Math.ceil(turns*18)+9,8,tint([.89,1.22,1.06][k]),k*1.29,0,end);
    }
    // Fine curved ends emerge from under the binding in unequal lengths.
    for(let k=0;k<7;k++){
      const phi=tau*k/7,end=.931+.066*Math.sin(2.36*k+.6)**2;
      lock(v=>{
        const w=ease(v,.84,end);
        return path(v).add(new V(size*((.005+.003*w)*Math.cos(phi)+sign*.009*w),0,
          size*(.004*Math.sin(phi)-.012*w)));
      },v=>size*.00168*(1-.98*ease(v,.866,end)),.62,6,4,tint(.98+.32*Math.cos(phi)),phi,.844,end);
    }
    const dy=(child?.0049:.0067)/fall;
    lock(path,v=>size*(.0121+.0005*Math.cos((v-.852)/dy*tau)),.91,8,12,dye(seed%2?'#a82635':'#39777c'),.39,.852-dy,.852+dy);
    for(const s of [-1,1]){
      const c=.852+dy*.74*s;
      lock(path,()=>size*.0129,.93,2,12,dye('#dfac55'),.17,c-dy*.115,c+dy*.115);
    }
    regions.push({start:begin,count:pos.length/3-begin,tip:path(1),side,fall,fringe:false});
  }
  if(female&&!child)for(const side of [-1,1]){
    const begin=pos.length/3;
    const fall=(grey?.067:.093)+.013*Math.sin(seed*1.7+side*1.3);
    const guide=(v:number,k=0)=>new V(
      side*(.064+.014*Math.sin(v*2.49)+.003*ease(v,0,.36)+.002*k*v),
      .184-v*fall,.043-.017*Math.sin(v*2.95)+.004*v*Math.sin(v*4.1+seed)+.004*k*(v-.22)
    );
    for(const k of [0,-1,1]){
      const end=k===-1?.76:k===1?.915:1;
      lock(v=>guide(v,k),v=>(k===0?.0035:.00136)*(1-.979*ease(v,.21,end)),
        .58,12,5,tint(1.1+.24*k),k*1.87,0,end);
    }
    regions.push({start:begin,count:pos.length/3-begin,tip:guide(1),side,fall,fringe:true});
  }
  if(!pos.length)return {geometry:mergeGeometries(staticLocks)};
  const moving=new T.BufferGeometry();
  moving.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  moving.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  moving.setAttribute('color',new T.Float32BufferAttribute(color,3));
  moving.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  moving.setIndex(index);
  const geometry=mergeGeometries([...staticLocks,moving]);
  const p=geometry.getAttribute('position') as T.BufferAttribute;
  const n=geometry.getAttribute('normal') as T.BufferAttribute;
  p.setUsage(T.DynamicDrawUsage);n.setUsage(T.DynamicDrawUsage);
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius+=.065;
  const rest=moving.attributes.position.array,norm=moving.attributes.normal.array;
  geometry.userData.locks=regions.map(r=>({offset:start+r.start,count:r.count,fringe:r.fringe}));
  const springs=regions.map(({tip,fringe,side,fall})=>
    pendant(head,tip,fringe?305+side*23:29/fall,fringe?14:9.1+side*.44,fringe?.011:fall*.185));
  let asleep=false;
  const update=(dt:number,pause:boolean,coarse:boolean)=>{
    if(asleep&&(pause||coarse))return;
    asleep=pause||coarse;
    for(let r=0;r<regions.length;r++){
      const {side,fringe,fall,start:lo,count}=regions[r];
      // A single guide per temple or braid. The three woven bundles and
      // their silk binding deform together. Pin roots and limit travel
      // towards the cheeks, the collar and the back.
      const d=springs[r](dt,asleep);
      const dx=fringe?side*Math.max(-.002,d.x*side):d.x;
      const dz=fringe?Math.max(-.006,d.z):Math.min(side?.011:.017,d.z);
      const lift=.55*(dx*dx+dz*dz)/fall;
      for(let i=lo,j=3*lo;i<lo+count;i++,j+=3){
        const w=bend[i],slope=derivative[i]/fall;
        p.setXYZ(start+i,rest[j]+w*dx,rest[j+1]+w*lift,rest[j+2]+w*dz);
        // Inverse transpose of the guide shear for highlights in motion.
        const x=norm[j],z=norm[j+2],y=(norm[j+1]+slope*(dx*x+dz*z))/(1-slope*lift);
        const f=1/Math.sqrt(x*x+y*y+z*z);
        n.setXYZ(start+i,x*f,y*f,z*f);
      }
    }
    p.clearUpdateRanges();n.clearUpdateRanges();
    p.addUpdateRange(start*3,rest.length);n.addUpdateRange(start*3,rest.length);
    p.needsUpdate=n.needsUpdate=true;
  };
  return {geometry,update};
}
