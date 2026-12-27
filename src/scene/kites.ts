import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SceneMaterials } from './architecture';

const pi=Math.PI,v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const dye=['#dd3526','#f9ae36','#137e81','#fff3c5'].map(c=>new T.Color(c));
const up=v(0,1,0);

// Paper is stretched over the two split bamboo spars. A narrow curved hem
// belongs to the panel, so there is no light leak along the joining edge.
function sail(offset:number){
  const p:number[]=[],c:number[]=[],tri:number[]=[];
  const n=9;
  for(let section=0;section<4;section++){
    const front=section===0||section===3,side=section<2?-1:1;
    const colour=dye[(section+offset)%4];
    for(let j=0;j<=n;j++){
      const a=j/n;
      for(let i=0;i<=n;i++){
        const b=i/n,x=side*.83*b,y=(front?.91:-1.17)*(1-b)*a;
        const z=.17*(1-b*b)*(1-a*a)+.067*Math.sin(pi*b)*Math.sin(pi*a);
        const hem=i===0||j===0||j===n;
        const warm=hem?dye[3]:colour;
        p.push(x,y,z);
        const tone=hem?.756:.866+.16*Math.sin(pi*(a+b)*2.);
        c.push(warm.r*tone,warm.g*tone,warm.b*tone);
        if(i&&j){
          const k=p.length/3-1,l=k-n-1;
          if((side===1)===front)tri.push(l-1,l,k,k,k-1,l-1);
          else tri.push(l-1,k,l,k,l-1,k-1);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

function spar(a:T.Vector3,b:T.Vector3,r:number){
  const d=b.clone().sub(a),middle=b.clone().lerp(a,.5);
  return new T.CylinderGeometry(r,r,d.length(),6)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize())).translate(...middle.toArray());
}

function tail(pivot:T.Group){
  const count=32,geo=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array((count+1)*6),3).setUsage(T.DynamicDrawUsage);
  const colour:number[]=[],index:number[]=[];
  for(let i=0;i<=count;i++){
    const tint=dye[(Math.floor(i/5)+1)%2];
    colour.push(tint.r,tint.g,tint.b,tint.r*.92,tint.g*.78,tint.b*.84);
    if(i)index.push(2*i-2,2*i-1,2*i,2*i,2*i-1,2*i+1);
  }
  geo.setAttribute('position',points);
  geo.setAttribute('color',new T.Float32BufferAttribute(colour,3));
  geo.setIndex(index);
  geo.boundingSphere=new T.Sphere(v(0,-2.24,0),2.55);
  const ribbon=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  ribbon.name='Dải đuôi';
  pivot.add(ribbon);
  const p=v(),dir=v(),cross=v();
  return (t:number)=>{
    p.set(0,-1.17,0);
    for(let i=0;i<=count;i++){
      const wave=2.83*t-i*.213,twist=.76*Math.sin(.58*wave)+.064*i;
      dir.set(.46*Math.sin(wave)+.16*Math.sin(3.55*t-.55*i),-.84+.21*Math.sin(wave*.49),-.46+.18*Math.cos(wave)).normalize();
      cross.set(Math.cos(twist),0,Math.sin(twist));
      cross.addScaledVector(dir,-cross.dot(dir)).normalize().multiplyScalar(.066-.019*i/count);
      points.setXYZ(i*2,p.x-cross.x,p.y-cross.y,p.z-cross.z);
      points.setXYZ(i*2+1,p.x+cross.x,p.y+cross.y,p.z+cross.z);
      p.addScaledVector(dir,.102);
    }
    points.needsUpdate=true;
  };
}

// The path follows gusts, with a fixed amount of line between roof and
// bridle. Solve the bowed string's arc length before placing the frame.
function tether(scene:T.Scene,start:T.Vector3,home:T.Vector3){
  const count=18,rest=start.distanceTo(home)+.035;
  const pos=new T.BufferAttribute(new Float32Array(3*(count+1)),3).setUsage(T.DynamicDrawUsage);
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',pos);
  const cord=new T.Line(geom,new T.LineBasicMaterial({color:'#f4cf99',opacity:.66,transparent:true,depthWrite:false}));
  cord.name='Dây diều';
  geom.boundingSphere=new T.Sphere(start.clone().lerp(home,.5),rest*.65+1.4);
  scene.add(cord);
  const u=v(),load=v(),p=v(),last=v();
  return (t:number,out:T.Vector3)=>{
    const gust=.68*Math.sin(.77*t)+.14*Math.sin(1.67*t);
    u.set(home.x+1.61*gust,home.y+.81*Math.sin(1.16*t)+.24*gust,home.z+.61*Math.cos(.72*t)).sub(start).normalize();
    load.set(.18*gust,-.36+.126*Math.cos(1.12*t),.114*Math.cos(.77*t));
    load.addScaledVector(u,-load.dot(u));
    let chord=rest;
    for(let pass=0;pass<3;pass++){
      let len=0;
      last.copy(start);
      for(let i=0;i<=count;i++){
        const f=i/count;
        p.copy(start).addScaledVector(u,chord*f).addScaledVector(load,4*f*(1-f));
        len+=p.distanceTo(last);last.copy(p);
        if(pass===2)pos.setXYZ(i,p.x,p.y,p.z);
      }
      chord+=rest-len;
    }
    pos.needsUpdate=true;
    out.copy(p);
  };
}

export function festivalKites(scene:T.Scene,m:SceneMaterials){
  const paper=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.87,color:0xffffff,emissive:0x171018});
  paper.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.52;');
  };
  const spars:T.BufferGeometry[]=[];
  for(let i=-8;i<8;i++){
    const cross=(t:number)=>v(.83*t,0,.17*(1-t*t)+.013);
    const spine=(t:number)=>v(0,(t>0?.91:1.17)*t,.17*(1-t*t)+.013);
    spars.push(spar(cross(i/8),cross((i+1)/8),.014),spar(spine(i/8),spine((i+1)/8),.012));
  }
  const bow=mergeGeometries(spars);
  spars.forEach(g=>g.dispose());
  function make(x:number,y:number,z:number,yaw:number,scale:number,phase:number){
    const pivot=new T.Group(),flying=y>4;
    pivot.name='diều';
    pivot.scale.setScalar(scale);
    pivot.add(new T.Mesh(sail(phase),paper),new T.Mesh(bow,m.wood));
    const eye=new T.Mesh(new T.TorusGeometry(.202,.025,6,28),m.goldBright);
    eye.position.z=.197;
    pivot.add(eye);
    scene.add(pivot);
    const tie=flying?v(0,.066,.447):v(0,.91,0);
    const bridle=new T.Object3D();
    bridle.position.copy(tie);bridle.name='Mấu diều';
    pivot.add(bridle);
    if(flying){
      const pieces=[spar(v(0,.64,.095),tie,.006),spar(v(0,-.48,.15),tie,.006)];
      pivot.add(new T.Mesh(mergeGeometries(pieces),m.banhString));
      pieces.forEach(g=>g.dispose());
    }else{
      const string=new T.Mesh(new T.CylinderGeometry(.009,.009,.431,6),m.banhString);
      string.position.set(x,y+.91*scale+.215,z);scene.add(string);
    }
    const fly=flying?tether(scene,v(32,4.086,5.5+(phase===1?-.86:.86)),v(x,y,z)):undefined;
    const flutter=flying?tail(pivot):undefined;
    const offset=v();
    return (time:number)=>{
      const t=time+phase*1.278;
      pivot.rotation.set(.13*Math.sin(.76*t),yaw+.134*Math.sin(.49*t),Math.sin(.968*t)*(flying?.261:.091),'YXZ');
      if(fly)fly(t,pivot.position);
      else pivot.position.set(x,y+.91*scale,z);
      offset.copy(tie).multiplyScalar(scale).applyQuaternion(pivot.quaternion);
      pivot.position.sub(offset);
      flutter?.(t);
    };
  }
  const motions=[make(32.3,1.94,5.5,-pi/2,.79,0),make(36,9,-6,-pi/3,1.18,1),make(29,11,-12,-.5,.96,2)];
  return (time:number)=>{for(const advance of motions)advance(time)};
}
