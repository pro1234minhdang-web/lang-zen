import * as T from 'three';
import { addWind } from './architecture';
import { mulberry32 } from './assets';
import { leafLight } from './lookdev';

const V=T.Vector3;
type Plant=[x:number,y:number,z:number,scale:number];
/** Fern pinnae grow in pairs along an arched rachis. Each leaflet is folded,
 * with its own central rib, a darker root and a lighter tip. */
function fronds(pairs:number){
  const pos:number[]=[],colors:number[]=[],faces:number[]=[],rand=mulberry32(751);
  function tip(point:T.Vector3,light:number){
    pos.push(...point.toArray());colors.push(light*.86,light,light*.75);
    return pos.length/3-1;
  }
  for(let n=0;n<8;n++){
    const a=n*2.39996,small=n>5?.77:1,l=(.581+rand()*.36)*small;
    const rad=new V(Math.cos(a),0,Math.sin(a)),tangent=new V(rad.z,0,-rad.x);
    const rise=.33+rand()*.29,bend=.24+rand()*.14;
    const point=(t:number)=>rad.clone().multiplyScalar((.38+t*.62)*t*l)
      .add(new V(0,small*(rise*Math.sin(t*1.91)-bend*t**3),0)).addScaledVector(tangent,.071*Math.sin(n+t*3)*t);
    let prev=0;
    for(let j=0;j<=pairs+1;j++){
      const t=j/(pairs+1),s=.009*(1-.74*t);
      const y=point(t);
      const idx=tip(y.clone().addScaledVector(tangent,-s),.58+.78*t);
      tip(y.clone().addScaledVector(tangent,s),.61+.63*t);
      if(j)faces.push(prev,prev+1,idx,prev+1,idx+1,idx);
      prev=idx;
      if(j<1)continue;
      for(const side of [-1,1]){
        const base=point(t-.02);
        const len=(.06+.189*Math.sin(Math.PI*Math.pow(t,.64)))*small;
        const axis=tangent.clone().multiplyScalar(side*len*.818).addScaledVector(rad,.068+t*.061);
        axis.y=.039+.04*rand()-.096*t;
        const width=(.029+.008*rand())*small*(pairs<6?1.55:1);
        const mid=base.clone().addScaledVector(axis,.394);
        const q=tip(base,.49+t*.25);
        tip(mid.clone().addScaledVector(rad,width),.79+t*.23);
        tip(mid.clone().add(new V(0,.022,0)),1.29);
        tip(mid.clone().addScaledVector(rad,-width),.62+t*.3);
        tip(base.add(axis),1.18+.19*rand());
        faces.push(q,q+1,q+2,q,q+2,q+3,q+1,q+4,q+2,q+2,q+4,q+3);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(faces);geo.computeVertexNormals();return geo;
}

export function ferns(group:T.Object3D,plants:Plant[]){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84,
    emissive:'#1b2914',emissiveIntensity:.26});
  addWind(mat,.011,1.62);leafLight(mat);
  const batch=new T.InstancedMesh(fronds(9),mat,plants.length),o=new T.Object3D(),rand=mulberry32(375);
  batch.name='Dương xỉ';
  plants.forEach(([x,y,z,s],i)=>{
    o.position.set(x,y,z);o.rotation.set(.16*rand()-.08,rand()*6.28,.19*rand()-.09);
    o.scale.set(s,s*(.77+rand()*.59),s*(.85+.26*rand()));o.updateMatrix();
    batch.setMatrixAt(i,o.matrix);
    batch.setColorAt(i,new T.Color(['#6e914a','#9aab52','#57814c','#789c56','#5f935b'][i%5]));
  });
  batch.receiveShadow=true;batch.userData.deviation=.018;
  batch.userData.coarse=fronds(3);
  group.add(batch);
}
