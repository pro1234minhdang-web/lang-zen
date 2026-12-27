import * as T from 'three';
import {PADDIES} from '../plan';
import {Herbarium as Shape,up,radial} from './botanicalMesh';
import {addWind,type SceneMaterials} from './architecture';
import {mulberry32,TAU} from './assets';
import {grassBlade} from './meadow';
import {bedLevels,type Planting} from './botany';
import {leafLight} from './lookdev';
import {loam} from './gardenAssets';
import {lattice} from '../land';
const {sin,cos,PI,floor}=Math;

function tuft(gold:boolean,lod:number){
  const geo=new Shape(),rng=mulberry32(53);
  const emerald=new T.Color(gold?'#a69d44':'#558036'),light=new T.Color(gold?'#ead661':'#8fb649');
  const straw=new T.Color(gold?'#dfb954':'#9fbc56'),grain=new T.Color(gold?'#ffe18a':'#bfca56');
  for(let j=0;j<10;j++){
    const a=j*2.399963;
    const foot=radial(a).multiplyScalar(.021+.039*rng());
    const blade=emerald.clone().lerp(light,rng()**1.64);
    const tilt=.081+.327*rng();
    const height=.586+.397*rng();
    const reach=tilt+.118*rng();
    if(lod===2&&j>6||lod===1&&j>7)continue;
    grassBlade(geo,foot,a,height,[.0123,.015,.0212][lod],reach,.612*tilt,sin(3.177*j),blade,lod);
    if(lod===0&&j%3===2){
      const stalk=foot.clone().addScaledVector(up,.272).addScaledVector(radial(a),.03);
      grassBlade(geo,stalk,a+.989,.446,.0108,.616,.418,.176,light,0);
    }
  }
  if(lod===2)return geo.finish();
  // Erect flag leaf, a curved rachis and bearing branches. Each spikelet
  // has a swollen hull and a pointed end. The mature heads bow farther.
  const branches=lod?1:2;
  for(let i=0;i<branches;i++){
    const a=1.731+i*2.37;
    const axis=radial(a);
    const root=axis.clone().multiplyScalar(.039);
    const joint=root.clone().addScaledVector(axis,.026).addScaledVector(up,.457);
    const base=joint.clone().addScaledVector(axis,.057).addScaledVector(up,.311+i*.091);
    const curve=(t:number)=>base.clone().addScaledVector(axis,.213*t).addScaledVector(up,.287*t-(gold?.338:.211)*t*t);
    const rachis=[root,joint,base,curve(.25),curve(.52),curve(.816),curve(1)];
    geo.limb(rachis,[.006,.0057,.004,.0043,.0036,.0025,.0011],lod?3:4,straw);
    grassBlade(geo,joint,a+2.176,.511,.014,.319,.062,.313,light,lod);
    const steps=lod?5:8;
    for(let k=0;k<steps;k++){
      const t=.11+.874*k/steps;
      const start=curve(t);
      const point=start.clone().addScaledVector(radial(a+k*2.39996),.054*(1-.65*t)).addScaledVector(axis,.036).addScaledVector(up,-.046-.042*t);
      if(lod===1){
        geo.limb([start,point],[.0092,.002],3,grain);
        continue;
      }
      geo.limb([start,point],[.002,.001],3,straw);
      for(let n=0;n<4;n++){
        const origin=start.clone().lerp(point,.32+n*.226);
        const tip=origin.clone().addScaledVector(radial(n*2.81+k),.012).addScaledVector(up,-.0147);
        const q=origin.clone().lerp(tip,.419);
        geo.limb([origin,q,tip],[.001,.00493,.0007],3,grain,.045,1,.779+.34*cos(n+3*t));
      }
    }
  }
  return geo.finish();
}
function riceSoil(){
  return new T.MeshStandardMaterial({name:'Đất bờ ruộng',map:loam[0],roughnessMap:loam[1],normalMap:loam[2],
    normalScale:new T.Vector2(.713,.713),roughness:.919,vertexColors:true,side:T.DoubleSide});
}

/** Continuous rounded embankment between each field and its surroundings.
 * Surface and edge use the same real-world pitch on the packed-soil maps. */
function bund(w:number,d:number,height:number,seed:number){
  const geo=new Shape(),n=5;
  const colors=['#735635','#9f8152','#bdb069','#bea366','#745941'].map(c=>new T.Color(c));
  const length=2*(w+d);
  const count=4*Math.ceil(length/.848);
  for(let i=0;i<=count;i++){
    const a=TAU*i/count;
    // Rounded rect sampled by perimeter rather than repeated corner boxes.
    const side=floor((i%count)/count*4),t=i/count*4%1;
    const bw=w*.5-.229,bd=d*.5-.229;
    const angle=side*PI/2;
    const sideT=Math.min(1,t/.88);
    const forward=radial(angle),across=radial(angle+PI/2);
    const extent=side%2?bd:bw;
    const outer=side%2?bw:bd;
    const point=forward.clone().multiplyScalar(outer).addScaledVector(across,(2*sideT-1)*extent);
    const edge=radial(angle+(t<=.88?0:PI/2*(t-.88)/.12));
    const place=point.clone().addScaledVector(edge,.229);
    const noise=lattice(seed+place.x*3,place.z*3);
    for(let k=0;k<n;k++){
      const sw=[.49,.231,.093,-.076,-.172][k];
      const amount=sw+.039*noise+.011*cos(a*37+k);
      const q=place.clone().addScaledVector(edge,amount);
      q.y=[-.252,height-.027,height+.11,height+.089,height-.053][k]+.028*(noise-.31);
      geo.vertex(q,colors[k],length*i/count/1.579,[0,height+.063,height+.191,height+.374,height+.551][k]/1.579,.869+.312*noise);
      if(i&&k)geo.band((i-1)*n,k-1,n-1,true);
    }
  }
  return geo.finish();
}
export function riceFields(scene:T.Scene,m:SceneMaterials,low:boolean){
  const stems=new T.MeshStandardMaterial({name:'Lúa',roughness:.697,side:T.DoubleSide,vertexColors:true,emissive:'#564c16',emissiveIntensity:.176});
  stems.defines={RICE_BLADE:1};
  addWind(stems,.069,1.682);
  leafLight(stems);
  const rng=mulberry32(808),soil=riceSoil(),dummy=new T.Object3D();
  const dry=PADDIES.map(()=>[] as Planting[]);
  const brown=[0,1,2].map(lod=>tuft(true,lod)),green=[0,1,2].map(lod=>tuft(false,lod));
  const sizes=scene.userData.rice={stands:0,cost:brown.map(g=>g.index!.count/3)};
  for(const [i,def] of PADDIES.entries()){
    const {x,z,y,width:w,depth:d,gold}=def;
    const topGeo=new T.PlaneGeometry(w-.151,d-.151).rotateX(-PI/2);
    const uv=topGeo.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*w/3.762,uv.getY(j)*d/3.762);
    const top=new T.Mesh(topGeo,gold?m.paddyGold:m.paddyGreen);
    top.receiveShadow=true;top.position.set(x,y+.016,z);
    const lip=new T.Mesh(bund(w,d,y,i),soil);
    lip.position.set(x,0,z);lip.receiveShadow=true;
    scene.add(top,lip);
    const spacing=low?.364:.284;
    const cols=floor((w-.54)/spacing),rows=floor((d-.54)/spacing);
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      const dx=((c+.397+.223*rng())/cols-.5)*(w-.551);
      const dz=((r+.412+.211*rng())/rows-.5)*(d-.55);
      dummy.position.set(x+dx,y+.012,z+dz);
      dummy.rotation.set((rng()-.5)*.095,rng()*TAU,(rng()-.5)*.118);
      const size=.793+.303*rng()+.146*lattice(dx,dz);
      dummy.scale.set(size,size*(.934+.175*rng()),size);
      dummy.updateMatrix();
      const tint=new T.Color('#fff5d7').multiplyScalar(.598+.251*rng()+.33*lattice(dx+.21*i,dz));
      dry[i].push({matrix:dummy.matrix.clone(),tint});
    }
    sizes.stands+=dry[i].length;
    scene.add(bedLevels('Ruộng '+(i+1),gold?brown:green,stems,dry[i],[.00373,.0122]));
  }
}
