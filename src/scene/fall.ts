import * as T from 'three';
import { mulberry32 } from './assets';
import type { Sight } from './sight';

// Transverse sections through a cupped mai petal or a drying lanceolate leaf.
// Both are folded along the vein. Warm transmitted colour on the thin back.
export function fallShape(leaf:boolean){
  const g=new T.BufferGeometry(),p:number[]=[],c:number[]=[],tri:number[]=[];
  const widths=leaf?[.008,.008,.081,.142,.173,.164,.123,.064,.008]:
    [.012,.117,.214,.305,.361,.368,.322,.231,.081];
  const across=[-1,-.53,-.073,0,.073,.53,1];
  for(let row=0;row<widths.length;row++){
    const v=row/(widths.length-1);
    for(const [col,u] of across.entries()){
      const bend=Math.sin(v*3.14159);
      const w=widths[row]*u*(1+.077*u*bend);
      p.push(w+.045*v*v,v-.5-.016*u*u,
        w*(v-.39)*.523 + .077*u*u*bend + .116*v*v - (leaf && !u ? .009 : 0));
      const rib=leaf&&col===3,light=(rib?1.28:.81)+.14*v+.073*Math.abs(u);
      c.push(light,light*(.68+.32*v),light*(.55+.45*v));
      if(row&&col){
        const n=row*across.length+col,k=n-across.length;
        tri.push(k-1,k,n,n,n-1,k-1);
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

export function fallMaterial(){
  const m=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,
    transparent:true,opacity:.963,depthWrite:false,toneMapped:false});
  m.forceSinglePass=true;
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(!gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.78,.52),.217);
    `);
  };
  return m;
}

export function shed(root:T.Group,mesh:T.InstancedMesh,tips:readonly T.Vector3[],leaf:boolean){
  const rng=mulberry32(leaf?407:307);
  const points=tips.filter(p=>p.y>3.65&&p.x*p.x+p.z*p.z<36);
  const origin=new T.Vector3(0,5.6,-.4);
  const seed=Array.from({length:mesh.count},(_,i)=>{
    const start=points[Math.floor(rng()*points.length)]??origin;
    const speed=leaf?.61+rng()*.49:.37+rng()*.461,roll=rng()*6.2832;
    return {start,offset:rng(),phase:i*2.399963+roll,roll,speed,
      slip:.17+rng()*.33,spin:1.25+rng()*2.09,size:leaf?.104+.074*rng():.044+.054*rng()};
  });
  const object=new T.Object3D(),turn=new T.Quaternion(),rest=new T.Quaternion(),rot=new T.Euler();
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.boundingSphere=new T.Sphere(origin,10.4);
  mesh.name=leaf?'Lá mai bay':'Mưa cánh mai';
  mesh.frustumCulled=true;
  root.add(mesh);
  let time=0,painted=-1,visible=true;
  function paint(){
    if(time===painted)return;
    painted=time;
    const breeze=.26*Math.sin(.792*time)+.17*Math.sin(1.67*time+1.89);
    const downwind=.14*Math.sin(1.024*time+1.28);
    for(let i=0;i<seed.length;i++){
      const a=seed[i],p=a.start;
      const fall=(p.y-.089)/a.speed,period=fall+.62;
      const phase=time/period+a.offset,cycle=Math.floor(phase);
      const t=(phase-cycle)*period,age=Math.min(t,fall),v=age/fall;
      const angle=a.phase+a.spin*age+cycle*1.91;
      const glide=T.MathUtils.smoothstep(age,0,.92);
      const slip=-Math.cos(angle)*a.slip/a.spin;
      const restWeight=T.MathUtils.smoothstep(age,fall-.41,fall);
      const wx=glide*(breeze+slip*Math.cos(a.roll)+.45*Math.sin(.872*age+a.phase+cycle));
      const wz=glide*(downwind+slip*Math.sin(a.roll)+.33*Math.cos(1.086*age+a.phase));
      // The tip is the release point. Only the travel below it is advected.
      const x=p.x+.48*v+wx,z=p.z+.123*v+wz;
      const floor=x*x+(z+.4)**2<5.6?.361:.089;
      const y=T.MathUtils.lerp(p.y,floor,v)+.029*Math.sin(2*angle)*glide*(1-restWeight);
      object.position.set(x,y,z);
      turn.setFromEuler(rot.set(angle,a.roll+.75*Math.sin(.634*age+a.phase),angle*.47,'YXZ'));
      rest.setFromEuler(rot.set(-1.57,a.roll,0,'YXZ'));
      object.quaternion.copy(turn).slerp(rest,restWeight);
      object.scale.setScalar(a.size*T.MathUtils.smoothstep(t,0,.27)*(1-T.MathUtils.smoothstep(t,period-.43,period)));
      object.updateMatrix();
      mesh.setMatrixAt(i,object.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  mesh.userData.lod=(_eye:T.Vector3,_grade:number,view:Sight)=>{
    visible=view.sees(origin,10.4);
    if(visible&&mesh.visible)paint();
  };
  return (now:number)=>{time=now;if(visible)paint()};
}