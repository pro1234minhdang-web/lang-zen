import * as T from 'three';

type Arm={root:T.Group;pivot:T.Bone;elbow:T.Bone};
type Sleeve={first:number;count:number;side:number};
const N=36, pitch=45;
const {sin,cos,PI}=Math;
const {lerp,smoothstep}=T.MathUtils;

/** The 44-column front/back pattern continues around the arm, with a hole
 * on each side. The first sleeve loops bridge directly onto the open edges.
 * Nothing is capped inside the shoulder. At most two bones influence a point. */
export function raglan(chest:T.Group,cloth:T.BufferGeometry,mat:T.Material,arms:Arm[],
  width:number,depth:number,cuff:number,longRobe:boolean){
  const base=new T.Bone();base.name='Yoke';chest.add(base);
  const rig:T.Bone[]=[base];
  const p=Array.from(cloth.attributes.position.array);
  const uv=Array.from(cloth.attributes.uv.array);
  const inner=cloth.attributes.position.count;
  const indices:number[]=[],joints:number[]=[],weights:number[]=[];
  const sleeves:Sleeve[]=[];
  const at=(i:number,j:number)=>i+j*pitch;
  for(let i=0;i<inner;i++){joints.push(0,0,0,0);weights.push(1,0,0,0)}
  const tri=cloth.index!.array;

  // Remove the complete 10 x 8 grid quad patch, preserving any sewn panels
  // and their shared waist indices below.
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i],b=tri[i+1],c=tri[i+2];
    const column=Math.min(a%pitch,b%pitch,c%pitch);
    const row=Math.floor(Math.min(a,b,c)/pitch);
    if(row>=1&&row<9&&((column>=6&&column<16)||(column>=28&&column<38)))continue;
    indices.push(a,b,c);
  }
  // Continue the first row up to the standing collar. The rolled return
  // disappears beneath the neckline and closes the view down into the coat.
  const collar=width>.985?1.035:1;
  let last=0;
  for(const [y,rx,rz] of [[.514,.064,.066],[.524,.061,.064],[.545,.059,.062],
    [.55,.059,.062],[.552,.0584,.0612],[.552,.0565,.0595],[.55,.055,.058],
    [.535,.052,.056],[.519,.046,.047],[.51,.037,.042]]){
    const start=p.length/3;
    for(let i=0;i<45;i++){
      const a=(i/44-.5)*PI*2;
      p.push(rx*sin(a)*collar,y,rz*cos(a)*collar);
      uv.push((longRobe?0:.5)+.009+.482*i/44,.93+(y-.51)*1.251);
      joints.push(0,0,0,0);weights.push(1,0,0,0);
      if(i<44)indices.push(start+i,last+i,start+i+1,last+i,last+i+1,start+i+1);
    }
    last=start;
  }
  const relax:number[]=[];
  for(const [which,arm] of arms.entries()){
    const side=which?1:-1,mid=22+side*11;
    const j=rig.length;
    rig.push(arm.pivot,arm.elbow);
    const shoulder=Math.abs(arm.root.position.x);
    const seam:number[]=[];
    const edge=(x:number,y:number)=>seam.push(at(mid+side*x,y));
    for(let i=5;i<9;i++)edge(5,i);
    for(let i=5;i>-5;i--)edge(i,9);
    for(let i=9;i>1;i--)edge(-5,i);
    for(let i=-5;i<5;i++)edge(i,1);
    for(let i=1;i<5;i++)edge(5,i);
    // The underarm seam and rounded outer edge descend at different rates
    // so the arm can rise without drawing a spike out of the shoulder.
    const deltoid=[
      [.112,.487,.147,.305,.075], [.139,.479,.147,.299,.075],
      [.167,.468,.146,.293,.073], [.191,.454,.145,.287,.071],
      [.211,.435,.143,.281,.068], [.225,.41,.141,.275,.066],
      [.233,.379,.139,.268,.064], [.237,.342,.138,.261,.062],
      [.239,.303,.136,.251,.06], [.239,.272,.136,.239,.058],
      [.238,.232,.136,.232,.057],
    ];
    let previous=seam;
    const first=p.length/3;
    function close(){
      const start=p.length/3-N, row:number[]=[];
      for(let k=0;k<N;k++){
        const next=(k+1)%N,a=previous[k],b=previous[next],c=start+k,d=start+next;
        if(side===1)indices.push(a,c,b,c,d,b);
        else indices.push(a,b,c,c,b,d);
        row.push(c);
      }
      previous=row;
    }
    // A continuous jacquard grain wraps from the front of the torso over
    // the shoulder. In particular the dorsal UV discontinuity is elsewhere.
    function vertex(x:number,y:number,z:number,c:number,a:number,b:number,weight:number){
      p.push(x*side,y,z);
      const tx=longRobe?.25:.75;
      const v=1-smoothstep(y,-.152,.507);
      uv.push(tx+side*(.124-.067*c),.985-.467*v);
      joints.push(a,b,0,0);weights.push(1-weight,weight,0,0);
    }
    relax.push(...seam);
    for(let r=0;r<deltoid.length;r++){
      const [ox,oy,ix,iy,rad]=deltoid[r],k=(r+1)/deltoid.length;
      for(let i=0;i<N;i++){
        const a=(i/N-.5)*2*PI,s=sin(a),c=cos(a),f=.5+.5*s;
        const weight=smoothstep(k,0,1)*lerp(1-.31*(1-k),1+.19*(1-k),f);
        const last=smoothstep(k,.5,1);
        const x=lerp(lerp(ix,ox,f)*width,shoulder+s*.051*cuff,last);
        const y=lerp(iy,oy,f);
        const z=c*rad*lerp(depth,cuff,smoothstep(k,0,1))-.002*(1-k);
        if(r<3)relax.push(p.length/3);
        vertex(x,y,z,c,0,j,Math.min(1,weight));
      }
      close();
    }
    // The bend has extra concentric loops but stays full at the elbow.
    const profile=[
      [.192,.050,.056],[.22,.049,.054],[.241,.048,.053],[.257,.048,.053],
      [.268,.048,.054],[.279,.049,.054],[.291,.049,.054],[.303,.049,.053],
      [.316,.049,.053],[.33,.049,.054],[.356,.048,.053],[.388,.046,.051],
      [.429,.043,.047],[.462,.04,.044],[.488,.038,.042],[.508,.038,.042],
      [.522,.039,.043],[.533,.04,.044],[.539,.041,.045],[.543,.041,.045],
      [.546,.039,.043],[.547,.032,.034],[.536,.031,.032],
    ];
    for(const [h,rx,rz] of profile){
      for(let i=0;i<N;i++){
        const a=(i/N-.5)*2*PI,s=sin(a),c=cos(a);
        const elbow=Math.exp(-(((h-.289)/.047)**2));
        const tuck=.022*sin(169*h+1.7*s+.24)*elbow*(.8+.47*c);
        const folds=1+tuck+.011*sin(6*a-h*4)*smoothstep(h,.21,.32)+.019*cos(133*h-2*s)*Math.exp(-(((h-.49)/.021)**2));
        vertex(shoulder+rx*cuff*s*folds,arm.root.position.y-h,rz*cuff*c*folds,c,j,j+1,smoothstep(h,.208,.37));
      }
      close();
    }
    sleeves.push({first,count:deltoid.length+profile.length,side});
  }
  // Relax the corners of the rectangular opening in the tangent flow of
  // neighbouring loops. Vertices along the collar and the placket stay fixed.
  const adjacency=new Map(relax.map(v=>[v,new Set<number>()]));
  for(let i=0;i<indices.length;i+=3){
    for(let k=0;k<3;k++){
      const connected=adjacency.get(indices[i+k]);
      if(connected)connected.add(indices[i+(k+1)%3]).add(indices[i+(k+2)%3]);
    }
  }
  const scratch=p.slice();
  for(let step=0;step<6;step++){
    for(const [v,links] of adjacency)for(let d=0;d<3;d++){
      let sum=0;
      for(const other of links)sum+=p[3*other+d];
      scratch[3*v+d]=lerp(p[3*v+d],sum/links.size,step%2?-.21:.63);
    }
    for(const v of relax)for(let d=0;d<3;d++)p[3*v+d]=scratch[3*v+d];
  }
  cloth.setIndex(indices);
  cloth.setAttribute('position',new T.Float32BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
  cloth.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  cloth.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  cloth.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  cloth.deleteAttribute('normal');
  cloth.computeVertexNormals();
  const normals=cloth.attributes.normal;
  const v=new T.Vector3(),w=v.clone();
  for(const [begin,end] of [[0,cloth.userData.dressPattern??inner-45],[inner,last]]){
    for(let a=begin;a<=end;a+=pitch){
      v.fromBufferAttribute(normals,a).add(w.fromBufferAttribute(normals,a+44)).normalize();
      normals.setXYZ(a,v.x,v.y,v.z);normals.setXYZ(a+44,v.x,v.y,v.z);
    }
  }
  cloth.userData.sleeves={n:N,sleeves,inner};
  const top=new T.SkinnedMesh(cloth,mat);
  chest.add(top);top.name=longRobe?'Áo dài':'fitted bodice';
  top.receiveShadow=top.castShadow=true;
  chest.updateWorldMatrix(true,true);
  const skeleton=new T.Skeleton(rig);
  top.bind(skeleton);
  top.boundingSphere=new T.Sphere(new T.Vector3(0,.025,0),1.018);
  cloth.addEventListener('dispose',()=>skeleton.dispose());
  return top;
}
