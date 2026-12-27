import * as T from 'three';
import {mulberry32,TAU} from './assets';
import {Herbarium as Shape,V,up,radial} from './botanicalMesh';
import {harvest} from './gardenAssets';
import {bedLevels,type Planting} from './botany';
import {layer} from './lookdev';

type Kind='Chanh'|'Luu'|'Cam'|'Buoi'|'Dua';
const {sin,cos,PI,abs,pow,max}=Math;
const names={Chanh:'Chanh vàng',Luu:'Lựu',Cam:'Quýt',Buoi:'Bưởi',Dua:'Dưa hấu'};
const colors={Chanh:'#fff6d9',Luu:'#ffece1',Cam:'#ff8b17',Buoi:'#cfcc42',Dua:'#508240'};

function skin(){
  const rng=mulberry32(5205),n=128,data=new Uint8Array(n*n*4);
  const height=Float32Array.from({length:n*n},()=>rng()**6);
  const at=(x:number,y:number)=>height[(y+n)%n*n+(x+n)%n];
  const v=new V();
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    v.set(at(i-1,j)-at(i+1,j),at(i,j-1)-at(i,j+1),1.14).normalize();
    const p=(j*n+i)*4;
    data[p]=128+126*v.x;data[p+1]=128+126*v.y;data[p+2]=128+126*v.z;data[p+3]=255;
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
const pores=skin();
const peel=new T.MeshStandardMaterial({name:'Vỏ quả',vertexColors:true,roughness:.49,
  normalMap:pores,normalScale:new T.Vector2(.321,.321),side:T.DoubleSide});
layer(peel,'citrus-oil',s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=diffuseColor.rgb*.092;
  `);
});
const stock=new Map<Kind,T.BufferGeometry[]>();
function round(kind:Kind,lod:number){
  const melon=kind==='Dua',pomelo=kind==='Buoi';
  const g=new Shape(),n=[40,18,9][lod],m=[24,12,6][lod];
  const color=new T.Color(colors[kind]),rind=new T.Color('#234d36');
  for(let i=0;i<=m;i++){
    const t=i/m,a=PI*t,y=cos(a);
    const phi=sin(a),dimple=pow(abs(y),16);
    const width=pow(max(.0001,phi),melon?.951:.889)*(pomelo?1-.192*y-.078*y*y:1);
    for(let k=0;k<=n;k++){
      const b=TAU*k/n;
      const s=sin(10*b+1.22*y+.68*sin(16*t)+.39*cos(7*b-11*t))*.5+.5;
      const tone=melon?color.clone().lerp(rind,Math.min(1,s*s*1.25)):color;
      const rib=1-.018*cos(9*b+.431*t)*(.31+.69*dimple)-.014*cos(b*3+.86);
      const h=y*(1-(melon?.032:.127)*dimple)+.017*cos(b*4+.6)*width;
      const q=new V(sin(b)*width*rib,h,cos(b)*width*rib);
      g.vertex(q,tone,k/n*3,t*2,(.911+.226*y)*(.981+.066*sin(3*b+7*t)-.136*dimple));
      if(k&&i)g.band((i-1)*(n+1),k-1,n,true);
    }
  }
  const top=new V(0,melon?.961:.854,0);
  const twig=new V(.061,melon?1.08:1.068,.014);
  const green=new T.Color(pomelo?'#48783a':'#29633f');
  if(lod!==2){
    g.limb([top,new V(.007,1.004,.029),twig],[.083,.053,.039],7,new T.Color('#887836'),.138);
    for(let j=0;j<5;j++)g.blade(top.clone().addScaledVector(up,.064),j*TAU/5,.161,.044,.247,.446,.179,green,lod?0:1);
    if(!melon){
      for(let j=0;j<(pomelo?2:1);j++){
        const a=.986+2.128*j;
        const end=twig.clone().addScaledVector(radial(a),.232).addScaledVector(up,.052);
        g.limb([twig,end],[.027,.013],5,green);
        g.blade(end,a,j?.814:1.052,j?.227:.314,j?.292:.183,.418,j?.383:-.319,green,lod===0?2:1);
      }
    }
  }
  return g.finish();
}
function template(kind:Kind){
  if(!stock.has(kind)){
    stock.set(kind,[0,1,2].map(l=>kind==='Luu'||kind==='Chanh'?harvest.get(kind+l)!.geometry:round(kind,l)));
  }
  return stock.get(kind)!;
}
function marketFruit(parent:T.Group,seed:number){
  const dummy=new T.Object3D(),rand=mulberry32(seed);
  const batches=new Map<Kind,Planting[]>();
  function place(kind:Kind,x:number,y:number,z:number,r:number,level=0){
    const bucket=batches.get(kind)??[];
    const scan=kind==='Luu'||kind==='Chanh';
    const squeeze=kind==='Dua'?1.119:kind==='Buoi'?1.045:.91;
    const factor=scan?r/(kind==='Chanh'?.0343:.0575):r;
    dummy.scale.set(factor,scan?factor:factor*squeeze,factor);
    dummy.rotation.set((rand()-.5)*.363,TAU*rand(),(rand()-.5)*.383,'YXZ');
    if(kind==='Chanh')dummy.rotation.x=PI*.46+.176*rand();
    dummy.position.set(x,y,z);dummy.updateMatrix();
    const tone=new T.Color().setRGB(1,.789+.281*rand(),.732+.288*rand()).multiplyScalar(.861+rand()*.211+level*.062);
    bucket.push({matrix:dummy.matrix.clone(),tint:tone});
    batches.set(kind,bucket);
  }
  function build(){
    for(const [kind,items] of batches){
      const mat=harvest.get(kind+'0')?.material??peel;
      const group=bedLevels(names[kind],template(kind),mat,items,[.0044,.0112],true);
      group.userData.produce=kind;
      parent.add(group);
    }
  }
  return {place,build};
}

// A split-cane basket. The splints actually weave over and under the
// uprights. The inner tray supports the bottom layer of fruit.
let basket:T.BufferGeometry|undefined;
const cane=new T.MeshStandardMaterial({name:'Mây đan',vertexColors:true,roughness:.814,side:T.DoubleSide});
function weave(){
  if(basket)return basket;
  const g=new Shape(),buff=new T.Color('#d6a457'),dark=new T.Color('#a87239');
  const n=46;
  for(let i=0;i<n;i++){
    const ray=radial(i*TAU/n);
    const p=ray.clone().multiplyScalar(.257);
    const tip=ray.clone().multiplyScalar(.342).addScaledVector(up,.16);
    g.limb([p,p.clone().lerp(tip,.5).addScaledVector(ray,.013),tip],[.009,.009,.007],5,buff);
  }
  for(let j=0;j<10;j++){
    const base=g.index;
    for(let k=0;k<=n*3;k++){
      const a=TAU*k/(n*3);
      for(let i=0;i<=2;i++){
        const t=(j+.43*i)/10;
        const length=.256+.086*t+.013*sin(PI*t)+.0106*cos(a*n*.5+PI*j)+.0025*sin(i*1.571);
        const v=radial(a).multiplyScalar(length).addScaledVector(up,.159*t+.004);
        g.vertex(v,j%3===2?buff:dark,k/23,j*.036+i*.015,.719+.402*sin(i*PI/2)+.091*cos(a*22));
        if(i&&k)g.band(base+(k-1)*3,i-1,2);
      }
    }
  }
  g.limb([new V(),new V(0,.018,0),new V(0,.024,0),new V(0,.026,0)],
    [.257,.266,.262,.0001],48,dark);
  for(const [y,r] of [[.156,.337],[.167,.343],[.013,.269]]){
    const points=Array.from({length:81},(_,i)=>radial(i*TAU/80).multiplyScalar(r).addScaledVector(up,y));
    g.limb(points,points.map(()=>.009),6,buff);
  }
  basket=g.finish();
  return basket;
}

export function goods(group:T.Group,full:boolean){
  const {place,build}=marketFruit(group,441);
  const y=1.084,z=.709;
  for(const j of full?[-1,0,1]:[1]){
    const x=j*1.048;
    const basket=new T.Mesh(weave(),cane);
    basket.position.set(x,y,z);basket.castShadow=basket.receiveShadow=true;
    group.add(basket);
    function circle(kind:Kind,num:number,dist:number,cy:number,r:number,turn:number){
      for(let i=0;i<num;i++){
        const a=turn+TAU*i/num;
        place(kind,x+dist*sin(a),y+cy,z+dist*cos(a),r,cy>.17?1:0);
      }
    }
    if(j===-1){
      circle('Dua',3,.144,.157,.121,.168);
      place('Dua',x,y+.362,z,.113,1);
    }else if(j===1&&full){
      circle('Buoi',6,.197,.117,.093,.49);
      circle('Buoi',1,0,.118,.095,.351);
      circle('Luu',6,.117,.234,.061,.49+PI/6);
      circle('Luu',1,0,.237,.057,0);
    }else{
      circle('Cam',13,.218,.074,.051,.03);
      circle('Cam',7,.115,.073,.049,.337);
      circle('Cam',1,0,.073,.048,0);
      circle('Luu',10,.183,.156,.055,.172);
      circle('Chanh',6,.091,.135,.037,.453);
      circle('Chanh',1,0,.128,.034,0);
      circle('Cam',7,.126,.226,.05,.468);
      circle('Cam',1,0,.219,.053,0);
    }
  }
  build();
}

// A second arrangement for low bowls, with the darker fruit behind the
// citrus. The bowl radius controls both the contact points and fruit size.
export function offering(group:T.Group,x:number,y:number,z:number,r:number,style:number){
  const {place,build}=marketFruit(group,915+style*31);
  const kind:Kind=style===0?'Luu':style===1?'Cam':'Buoi';
  for(let i=0;i<7;i++){
    const a=i*TAU/7;
    place(kind,x+r*.567*sin(a),y+.473*r,z+r*.567*cos(a),.233*r);
  }
  place(kind,x,y+.413*r,z,.239*r);
  for(let i=0;i<3;i++){
    const a=i*TAU/3+.48;
    place(style===1?'Chanh':'Cam',x+.312*r*sin(a),y+.743*r,z+.312*r*cos(a),r*(style===1?.173:.216),1);
  }
  build();
}
export function teaTray(parent:T.Group){
  const {place,build}=marketFruit(parent,124);
  for(let j=0;j<2;j++){
    for(let i=0;i<6;i++){
      const kind:Kind=i<2?'Buoi':i<4?'Luu':'Cam';
      const r=i<2?.091:i<4?.068:.056;
      const h=i<2?.097:i<4?.068:.051;
      place(kind,-4.304+i*.191,1.594+h,2.349+j*.206,r);
    }
  }
  for(let i=0;i<4;i++)place('Chanh',-3.496+i*.079,1.63,2.451,.034);
  build();
}
export function teaBowl(group:T.Group,x:number,y:number,z:number){
  const {place,build}=marketFruit(group,417);
  const r=.096;
  for(let i=0;i<6;i++)place('Cam',x+r*sin(i*TAU/6),y+.084,z+r*cos(i*TAU/6),.046);
  place('Luu',x,y+.096,z,.051);
  place('Chanh',x-.037,y+.156,z,.036,1);
  build();
}
