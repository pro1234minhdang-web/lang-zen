import { hillside } from '../travel';
import * as THREE from 'three';
import type { StoneKit } from './scans';
import { springGarden } from './springGarden';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ridgeHeight } from '../rooms';
import { mulberry32, TAU } from './assets';
import type { SceneMaterials } from './architecture';
import type { LanternSystem } from './lanterns';
import type { Joinery } from './joinery';

type Surface={map:THREE.Texture,normalMap:THREE.Texture};
export function highlands(scene:THREE.Scene,m:SceneMaterials,kit:Joinery,lamps:LanternSystem,sheets:Surface[],scans:StoneKit){
  const {sin,cos,pow}=Math;
  const rng=mulberry32(8041);
  const stone=new THREE.MeshStandardMaterial({...sheets[6],roughness:.95,side:THREE.DoubleSide,
    color:'#a5b3c5',emissiveMap:sheets[6].map,emissive:'#627a96',emissiveIntensity:.36,vertexColors:true});
  const track=scans.scree;
  // Sculpt closed limestone pinnacles with irregular vertical flutes, ledges,
  // a flared foot and tilted summit. The moss follows the shelf angles.
  const p:number[]=[],uv:number[]=[],colors:number[]=[],idx:number[]=[];
  for(let i=0;i<63;i++){
    const a=TAU*i/63+.034*rng(),r=68+rng()*19;
    const cz=r*sin(a),cx=r*cos(a)+(cos(a)>.69?28*Math.max(0,cos(a))**8:0);
    const radius=5+rng()*8,h=10+22*rng()**1.5;
    const lean=(rng()-.5)*6,base=p.length/3;
    const levels=21,n=36;
    for(let j=0;j<=levels;j++){
      const t=j/levels;
      for(let k=0;k<=n;k++){
        const b=k/n*TAU;
        const strata=.09*cos(5*b+4*t+i)+.047*sin(11*b+t*4)+.033*cos(17*b-9*t+i);
        const shelf=.038*sin(26*t+i)+.023*cos(40*t+b);
        const scale=(1.34-.84*t**.51+strata+shelf)*pow(1-t**7,.44);
        const y=-1.8+h*t+Math.min(t,1-t)*3.6*sin(3*b+i);
        p.push(cx+scale*radius*cos(b)+lean*t,y,cz+scale*radius*sin(b)+2*t);
        uv.push(k/n*4,3*t);
        const tone=.39+.62*t+.18*strata;
        const moss=(j>17||shelf>.035);
        colors.push(tone*(moss?.48:.93),tone,tone*(moss?.56:1.03));
        const q=base+j*(n+1)+k;
        if(j<levels&&k<n)idx.push(q,q+n+1,q+1,q+1,q+n+1,q+n+2);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  const peaks=new THREE.Mesh(geo,stone);peaks.name='Karst';scene.add(peaks);

  // The same grade controls the walking camera, road bed, posts and lookout.
  const rise=(x:number)=>ridgeHeight(x,-2);
  const slope=new THREE.PlaneGeometry(1,1,94,46);
  const pos=slope.attributes.position,shade:number[]=[];
  for(let i=0;i<pos.count;i++){
    const x=47.5+pos.getX(i)*35,z=-2-pos.getY(i)*22;
    const y=hillside(x,z);
    pos.setXYZ(i,x,y,z);slope.attributes.uv.setXY(i,x/6,z/5);
    shade.push(.74,.98,.79);
  }
  slope.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));slope.computeVertexNormals();
  scene.add(new THREE.Mesh(slope,stone));
  const road=new THREE.PlaneGeometry(1,1,202,26);
  const rp=road.attributes.position;
  for(let i=0;i<rp.count;i++){
    const x=42.89+rp.getX(i)*27.3,z=-2-rp.getY(i)*(3.42+.16*sin(x));
    rp.setXYZ(i,x,rise(x)+.018+.005*cos(5*z)*sin(x*3)+scans.height(x/3,-z/3),z);
    road.attributes.uv.setXY(i,x/3,-z/3);
  }
  road.computeVertexNormals();
  const walk=new THREE.Mesh(road,track);walk.receiveShadow=true;walk.name='Đường lên núi';scene.add(walk);
  const riser=new THREE.Mesh(new THREE.BoxGeometry(.44,.154,3.38),m.woodDark);
  riser.position.set(56.41,6.972,-2);scene.add(riser);
  const deck=new THREE.Group();
  scene.add(deck);
  const beam=(a:THREE.Vector3,b:THREE.Vector3,r:number,mat:THREE.Material)=>{
    const node=new THREE.Mesh(new THREE.CylinderGeometry(r,r,a.distanceTo(b),9),mat);
    node.position.lerpVectors(a,b,.5);node.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());deck.add(node);
  };
  for(const side of [-1,1]){
    const z=-2+1.59*side;
    for(let j=0;j<=12;j++){
      const x=35+j*1.75,y=rise(x),lit=j%3===0;
      beam(new THREE.Vector3(x,y-.34,z),new THREE.Vector3(x,y+(lit?2.75:.99),z),lit?.084:.061,m.woodDark);
      if(j<12)for(const lift of [.43,.85]){
        beam(new THREE.Vector3(x,y+lift,z),new THREE.Vector3(x+1.75,rise(x+1.75)+lift,z),.037,m.bambooPole);
      }
      if(lit){
        beam(new THREE.Vector3(x,y+2.62,z),new THREE.Vector3(x,y+2.62,z-side*.48),.043,m.wood);
        lamps.anchorAt(deck,x,y+2.61,z-side*.38,{scale:.49,color:side>0?'gold':'red'});
      }
    }
  }
  for(let i=0;i<25;i++){
    const geo=new RoundedBoxGeometry(6,.224,.275,1,.013);
    const uv=geo.attributes.uv;
    for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getY(k)*.18+i*.173,uv.getX(k)*2.8);
    const plank=new THREE.Mesh(geo,i%7===0?m.woodDark:m.wood);
    plank.position.set(59.5,7.005,-5.36+i*.28);plank.receiveShadow=true;deck.add(plank);
  }
  for(const side of [-1,1]){
    const z=-2+side*3.37;
    for(const x of [56.72,59.45,62.24])kit.install(deck,'Column',x,7.09,z,.76,.355,.76);
    for(const h of [7.57,8.073])beam(new THREE.Vector3(56.7,h,z),new THREE.Vector3(62.28,h,z),.069,m.woodRed);
    kit.install(deck,'Chair',60.7,7.12,-2+side*1.83,1,1,1,-1.57);
  }
  for(const side of [-1,1]){
    for(const h of [7.57,8.073])beam(new THREE.Vector3(62.2,h,-2+side*3.37),new THREE.Vector3(62.2,h,-2+side*1.345),.069,m.woodRed);
    beam(new THREE.Vector3(62.2,7.07,-2+side*1.345),new THREE.Vector3(62.2,8.206,-2+side*1.345),.083,m.woodDark);
  }
  springGarden(scene,m,kit,lamps,stone,scans);
}
