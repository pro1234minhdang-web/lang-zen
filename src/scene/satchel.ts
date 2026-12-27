import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import satchelUrl from './satchel.glb?inline';
import {pendant} from './pendant';

const V=T.Vector3;
const {sin,cos,PI,max,min,abs}=Math;
const leather=new Map<string,T.BufferGeometry>();
export const satchelReady=new GLTFLoader().loadAsync(satchelUrl).then(({scene})=>{
  for(const name of ['Case','Brocade','Clasp']){
    const source=scene.getObjectByName(name) as T.Mesh;
    if(!source.geometry.attributes.uv||!source.geometry.attributes.color)throw Error(name);
    leather.set(name,source.geometry);
  }
});

// 114 mm of alternating warp and weft. The normal detail and thread
// roughness follow the same pattern, on both the webbing and the flap.
function weave(){
  const n=128,normal=new Uint8Array(n*n*4),tone=new Uint8Array(normal.length);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(j*n+i)*4;
    const cross=!!((Math.floor(i/4)+Math.floor(j/4))%2);
    const a=(cross?j:i)*PI*.5;
    const fiber=sin(a+.4)*.76+.24*sin(i*7.3+j*.85);
    const r=24*fiber*(cross?.92:1);
    normal.set([128+(cross?5:r),128+(cross?r:4),252,255],k);
    const value=227+14*cos(a)+7*sin(i*75.3+j*63.2);
    tone.set([value,value,value,255],k);
  }
  function texture(a:Uint8Array){
    const t=new T.DataTexture(a,n,n,T.RGBAFormat);
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
    t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.needsUpdate=true;
    return t;
  }
  return {map:texture(tone),normalMap:texture(normal)};
}

// Find attachment points on the actual garment in bind space. Store each
// hit as an interpolation of three skinned vertices, so the edge of the
// strap follows the raglan seam even when the arm rises in greeting.
function overShoulder(coat:T.SkinnedMesh,fit:number){
  const g=coat.geometry,index=g.index!,pos=g.attributes.position;
  const ids=g.attributes.skinIndex,weights=g.attributes.skinWeight;
  const a=new V(),b=new V(),c=new V(),point=new V(),temp=new V(),ray=new T.Ray();
  const jig=coat.skeleton;
  const transforms=jig.bones.map(()=>new T.Matrix4());
  const inv=new T.Matrix4();
  const pins=Array.from({length:25},(_,i)=>{
    const t=i/24,angle=-.53+t*(PI+1.06);
    const x=(.103-.092*Math.pow(2*t-1,2)-.013*t*t)*fit;
    ray.origin.set(x,.377,0);
    ray.direction.set(0,sin(angle),cos(angle));
    const v=new T.Vector3(),indices=[0,0,0];
    let distance=Infinity;
    for(let j=0;j<index.count;j+=3){
      const u=index.getX(j),s=index.getX(j+1),w=index.getX(j+2);
      if(pos.getY(u)<.22||pos.getX(u)<-.04)continue;
      if(!ray.intersectTriangle(a.fromBufferAttribute(pos,u),b.fromBufferAttribute(pos,s),
        c.fromBufferAttribute(pos,w),false,point))continue;
      const r=point.distanceTo(ray.origin);
      if(r>=distance)continue;
      distance=r;indices[0]=u;indices[1]=s;indices[2]=w;
      T.Triangle.getBarycoord(point,a,b,c,v);
    }
    if(!isFinite(distance))throw Error('Ép quai · '+i);
    const direction=ray.direction.clone(),output=new V(),target=new V();
    return ()=>{
      output.set(0,0,0);
      for(let j=0;j<3;j++){
        const k=indices[j],t=v.getComponent(j);
        target.fromBufferAttribute(pos,k);
        temp.copy(target).applyMatrix4(transforms[ids.getX(k)]);
        output.addScaledVector(temp,t*weights.getX(k));
        if(weights.getY(k))output.addScaledVector(temp.copy(target).applyMatrix4(transforms[ids.getY(k)]),t*weights.getY(k));
      }
      return output.addScaledVector(direction,.0071+.0036*max(0,sin(angle))**2);
    };
  });
  return (line:T.Vector3[],base:number)=>{
    const parent=coat.parent!;
    parent.updateWorldMatrix(true,false);
    inv.copy(parent.matrixWorld).invert();
    for(let j=0;j<transforms.length;j++){
      const bone=jig.bones[j];
      bone.updateWorldMatrix(true,false);
      transforms[j].multiplyMatrices(inv,bone.matrixWorld).multiply(jig.boneInverses[j]).multiply(coat.bindMatrix);
    }
    for(let j=0;j<pins.length;j++)line[j+base].copy(pins[j]());
  };
}

// The longer, rear section wraps the flank and ends in the second ring.
// A continuous rounded cross-section carries a narrow woven border.
function webbing(root:T.Group,coat:T.SkinnedMesh,fit:number,cloth:T.MeshStandardMaterial,body:T.Group){
  const shoulder=overShoulder(coat,fit);
  const front=14,back=front+24,end=back+22;
  const line=Array.from({length:end+1},()=>new V());
  const section=[
    [-1,0,.57],[-.955,.76,.825],[-.89,1,1.72],[-.789,1,1.65],[-.68,1,.895],
    [0,1,.87],[.68,1,.895],[.789,1,1.65],[.89,1,1.72],[.955,.76,.825],
    [1,0,.57],[.921,-1,.68],[-.921,-1,.68]
  ];
  const cols=section.length,n=cols*line.length;
  const g=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const normals=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
  const shades:T.Color[]=section.map(([_s,_r,t])=>new T.Color(t>1?'#e4af73':'#a55531').multiplyScalar(t));
  const color:number[]=[],uv:number[]=[],idx:number[]=[];
  for(let j=0;j<=end;j++)for(let k=0;k<cols;k++){
    color.push(...shades[k].toArray());
    uv.push(.111*(section[k][0]+1),j*.1667);
    const a=j*cols+k,b=j*cols+(k+1)%cols;
    if(j<end)idx.push(a,b,a+cols,b,b+cols,a+cols);
  }
  g.setIndex(idx);
  g.setAttribute('position',pos);g.setAttribute('normal',normals);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.boundingSphere=new T.Sphere(new V(0,.256,0),.408);
  const mesh=new T.Mesh(g,cloth);
  mesh.receiveShadow=true;mesh.name='Quai đeo';root.add(mesh);
  const pins=[new V(),new V()];
  const dir=new V(),width=new V(),normal=new V(),axis=new V(),u=new V(),w=new V();
  const controls=Array.from({length:9},()=>new V());
  const path=new T.CatmullRomCurve3(controls,false,'centripetal');
  const stats=mesh.userData.webbing={length:0,sag:0,shoulder:[front,back],width:cols};
  function shape(swing:T.Vector3){
    body.updateMatrix();
    for(let i=0;i<2;i++)pins[i].set(i===0?.098:-.098,.086,0).applyMatrix4(body.matrix);
    shoulder(line,front);
    const start=line[front],v=pins[0];
    for(let i=0;i<front;i++){
      const t=i/front,f=4*t*(1-t);
      const p=line[i].lerpVectors(v,start,t);
      p.z+=.002*f;p.x-=f*.013;
    }
    controls[0].copy(line[back]);
    controls[1].set(-.031*fit,.279,-.123);
    controls[2].set(-.073*fit,.243,-.113);
    controls[3].set(-.115*fit,.205,-.09);
    controls[4].set(-.153*fit,.176,-.051);
    controls[5].set(-.17*fit,.156,.004);
    controls[6].set(-.171*fit,.142,.041);
    controls[7].copy(pins[1]).add(u.set(.004,.024,-.018));
    controls[8].copy(pins[1]);
    for(let i=back+1;i<=end;i++)path.getPoint((i-back)/(end-back),line[i]);
    // Distribute the bend over the weave, avoiding a crease at a
    // sewing-pattern boundary. The first and last rows stay on the rings.
    for(let k=0;k<3;k++){
      u.copy(line[0]);
      for(let j=1;j<end;j++){
        w.copy(line[j]);
        line[j].multiplyScalar(.58).addScaledVector(u,.21).addScaledVector(line[j+1],.21);
        u.copy(w);
      }
    }
    stats.length=0;stats.sag=swing.y;
    for(let j=0;j<=end;j++){
      const p=line[j];
      if(j)stats.length+=p.distanceTo(line[j-1]);
      dir.subVectors(line[min(j+1,end)],line[max(j-1,0)]).normalize();
      const top=T.MathUtils.smoothstep(j,front+4,back-4),dorsal=T.MathUtils.smoothstep(j,back,end-3);
      normal.set(.13+.33*sin(PI*top)-.99*dorsal,1.06*sin(PI*top),cos(PI*top)+dorsal);
      width.crossVectors(dir,normal).normalize();
      if(j>0&&width.dot(axis)<0)width.negate();
      if(j>0)width.lerp(axis,.27).projectOnPlane(dir).normalize();
      axis.copy(width);
      normal.crossVectors(width,dir).normalize();
      const taper=T.MathUtils.smoothstep(min(j,end-j),0,3);
      for(let k=0;k<cols;k++){
        const [f,h]=section[k],id=j*cols+k;
        u.copy(p).addScaledVector(width,(.0068+.0059*taper)*f).addScaledVector(normal,.00163*h);
        w.copy(normal).multiplyScalar(h).addScaledVector(width,f**9).normalize();
        pos.setXYZ(id,u.x,u.y,u.z);normals.setXYZ(id,w.x,w.y,w.z);
      }
    }
    pos.needsUpdate=normals.needsUpdate=true;
  }
  return shape;
}

export function carrySatchel(actor:T.Group,chest:T.Group,coat:T.SkinnedMesh,fit:number,seed:number){
  const finish=weave(),tea=seed===41;
  const cloth=new T.MeshStandardMaterial({...finish,roughnessMap:finish.map,roughness:.77,side:T.DoubleSide,
    color:tea?'#fff2e8':'#e8d8c2',vertexColors:true,emissive:'#451b0d',emissiveIntensity:.137});
  const flap=new T.MeshStandardMaterial({...finish,roughnessMap:finish.map,roughness:.89,side:T.DoubleSide,
    color:tea?'#87342d':'#295765',vertexColors:true,emissive:tea?'#710a0d':'#052834',emissiveIntensity:.14});
  const brass=new T.MeshStandardMaterial({roughness:.306,metalness:.684,vertexColors:true,
    emissive:'#482608',emissiveIntensity:.27});
  const body=new T.Group();
  body.name='satchel';body.rotation.order='YXZ';chest.add(body);
  cloth.addEventListener('dispose',()=>{finish.map.dispose();finish.normalMap.dispose()});
  for(const [name,mat] of [['Case',cloth],['Brocade',flap],['Clasp',brass]] as const){
    const o=new T.Mesh(leather.get(name)!,mat);o.name=name;
    o.receiveShadow=true;body.add(o);
  }
  const rest=new V(-.113*fit,tea?.021:.015,.162);
  const physics=pendant(chest,rest,71,7.46,.046);
  const band=webbing(chest,coat,fit,cloth,body);
  const u=new V(),inv=new T.Matrix4();
  const clothPos=coat.geometry.attributes.position;
  const seam=coat.geometry.userData.dressPattern as number;
  function solve(dt:number,sleep:boolean){
    if(actor.userData.coarsePose){physics(0,true);return}
    const d=physics(dt,sleep);
    const across=T.MathUtils.clamp(.69*d.x+.46*d.z,-.027,.032);
    const fore=max(-.007,.71*d.z-.52*d.x);
    body.rotation.set(-.076-fore*1.4,-.664+across*3.4,across*3.3-d.y*.48);
    body.position.copy(rest);
    body.position.x+=.79*across-.5*fore;
    body.position.y+=max(-.009,min(.014,d.y*.416))+across*across*3;
    body.position.z+=.67*across+.82*fore;
    body.updateMatrix();inv.copy(body.matrix).invert();
    // Collide the lining with the actual moving front panel and waist.
    // A rising knee can lift the case even when the torso is stationary.
    let overlap=0;
    for(let j=seam-45*6;j<seam+45+23*4;j++){
      u.fromBufferAttribute(clothPos,j).applyMatrix4(inv);
      if(abs(u.x)>.096||abs(u.y)>.075||u.z<-.114)continue;
      const minDepth=.038;
      overlap=max(overlap,u.z+minDepth);
    }
    if(overlap>0){
      u.set(0,0,overlap).applyQuaternion(body.quaternion);
      body.position.add(u);
    }
    band(d);
  }
  solve(0,true);
  return solve;
}
