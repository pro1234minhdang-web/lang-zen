import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { beds,lanes,type Path } from '../plan';
import { crossing,doorstep,rooms } from '../rooms';
import type { SceneMaterials } from './architecture';
import { paving } from './surfaces';

export function districtPaths(){
  const paths:Path[]=[...lanes,
    [2.76,[7.75,5.5],[17.46,5.45],[28.9,5.5],[31.86,5.5]],
    [2.55,[29.05,6.21],[29.05,-7.48]],
    [2.87,[-42,6],[-35.89,6],[-29.6,6]],
    [1.8,[-30.47,-8.91],[-30.66,5.98],[-30.67,19.7]]
  ];
  for(const h of rooms){
    if(h.seed===21)continue;
    paths.push([h.grand?5.74:2.35,doorstep(h,.01),doorstep(h,h.grand?3.4:2.85)]);
  }
  return paths;
}

export function buildDistrict(scene:THREE.Scene,m:SceneMaterials,stone:THREE.MeshStandardMaterial){
  const pi=Math.PI,tau=2*pi;
  const rust=stone.clone(),pale=stone.clone(),basalt=stone.clone();
  rust.color.set('#dc9271');pale.color.set('#ffe4be');basalt.color.set('#867d82');
  const plaza=new THREE.Mesh(new THREE.CylinderGeometry(8.46,8.52,.084,112),m.stoneDark);
  plaza.position.set(0,-.073,-.4);plaza.receiveShadow=true;scene.add(plaza);
  // Concentric courses of individually chamfered tapered setts, with a
  // band of small contrasting stones at the edge and around the planter.
  const count=17;
  for(let k=0;k<count;k++){
    const r=2.13+(k+.5)*.372,band=[2,3,14,16].includes(k);
    const n=Math.ceil(r*tau/(band?.25:.58)),width=r*tau;
    const course=paving(width,.372,n,1,band?(k===3||k===16?rust:basalt):k%4===0?pale:stone,'road');
    const geo=course.geometry,p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)/r+(k%2)*pi/n,rad=r+p.getZ(i);
      p.setXYZ(i,rad*Math.sin(a),p.getY(i)+.014,rad*Math.cos(a)-.4);
    }
    geo.computeVertexNormals();course.name='Sân đình · '+k;scene.add(course);
    if(band){
      const trim=new THREE.Mesh(new THREE.TorusGeometry(r-.183,.018,6,n*2),m.gold);
      trim.rotation.x=-pi/2;trim.position.set(0,.035,-.4);scene.add(trim);
    }
  }

  const paths=districtPaths();
  // Bend the actual joint lines, edges and crowns of each stone around
  // the curve at constant arc length. Use the same sweep for its mortar.
  paths.forEach(([width,...points],j)=>{
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
    const len=curve.getLength(),samples=curve.getSpacedPoints(Math.ceil(len*14));
    const last=samples.length-1;
    const along=(geo:THREE.BufferGeometry,y:number,scale=1)=>{
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const t=THREE.MathUtils.clamp((p.getZ(i)/len+.5)*last,0,last);
        const k=Math.min(last-1,Math.floor(t)),f=t-k,a=samples[k],b=samples[k+1];
        const dx=b.x-a.x,dz=b.z-a.z,q=p.getX(i)*scale/Math.hypot(dx,dz);
        p.setXYZ(i,a.x+dx*f+dz*q,p.getY(i)+y,a.z+dz*f-dx*q);
      }
      geo.computeVertexNormals();
    };
    const h=j>=18?.021+(j-18)*.0009:.006+j*.00066;
    const slab=new THREE.PlaneGeometry(width,len,2,Math.ceil(len*3)).rotateX(-pi/2);
    along(slab,h-.005);
    const bed=new THREE.Mesh(slab,m.stoneDark);bed.receiveShadow=true;scene.add(bed);
    const edge=width>3?.3:.16;
    for(const sign of [-1,0,1]){
      const w=sign?edge:width-2*edge;
      const brick=paving(w,len,Math.max(1,Math.round(w/(sign?.36:.585))),Math.ceil(len/(sign?.51:.344)),
        sign?(j%3?basalt:rust):j>=18?rust:stone,'road');
      if(sign)brick.geometry.translate(sign*(width-edge)/2,.012,0);
      along(brick.geometry,h);scene.add(brick);
    }
  });

  const cube=new RoundedBoxGeometry(1,1,1,1,.058);
  const rod=new THREE.CylinderGeometry(.88,1,1,9);
  const soil=new THREE.CylinderGeometry(1,.996,1,32);
  const globe=new THREE.SphereGeometry(1,7,5);
  const temp=new THREE.Object3D();
  const series=new Map<THREE.BufferGeometry,Map<THREE.Material,THREE.Matrix4[]>>();
  function add(g:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rz=0,rx=0){
    temp.position.set(x,y,z);temp.scale.set(w,h,d);
    temp.rotation.set(rx,ry,rz,'YXZ');temp.updateMatrix();
    if(!series.has(g))series.set(g,new Map());
    const byMat=series.get(g)!;
    if(!byMat.has(mat))byMat.set(mat,[]);
    byMat.get(mat)!.push(temp.matrix.clone());
  }
  // Timber crossing. The walkway and collider use the same elevation,
  // including the sloped planks where it clears the river wall.
  const span=13.34,step=span/58;
  for(let i=0;i<58;i++){
    const x=-31.17+(i+.5)*step,h=crossing(x,-9);
    const slope=Math.atan((crossing(x+.08,-9)-crossing(x-.08,-9))/.16);
    add(cube,i%5?m.wood:m.woodDark,x,h-.062,-9,step/Math.cos(slope)-.005,.124,2.72,0,slope);
    for(const side of [-1,1]){
      const z=-9+side*1.196;
      add(cube,m.woodDark,x,h-.21,z,.27,.205,.205,0,slope);
      add(rod,m.gold,x,h+.002,z,.022,.012,.022);
      if(i<4||i>53)continue;
      for(const level of [.43,.89])add(cube,level>.5?m.woodRed:m.bambooPole,x,h+level,z,.26,.096,.116,0,slope);
      if((i-4)%7)continue;
      add(cube,m.woodDark,x,h+.366,z,.154,1.373,.154);
      add(cube,m.gold,x,h+.997,z,.18,.05,.18);
      add(globe,m.woodRed,x,h+1.1,z,.103,.135,.103);
      if(i>6&&i<50){
        add(rod,m.woodDark,x,-.68,z,.186,2.54,.18);
        add(rod,m.stoneWarm,x,-.15,z,.25,.6,.25);
      }
    }
  }
  // Low stone courses with staggered joints and planted chrysanthemums.
  for(const [x,z,r] of beds){
    const n=Math.round(tau*r/.42);
    for(let j=0;j<3;j++)for(let i=0;i<n;i++){
      const a=(i+j*.5)*tau/n;
      add(cube,j===2?m.stoneWarm:m.stoneDark,x+r*Math.sin(a),.06+j*.135,z+r*Math.cos(a),
        tau*r/n-.012,.13,j===2?.235:.18,a);
    }
    add(soil,m.soil,x,.164,z,r-.051,.319,r-.051);
  }
  for(const [g,mats] of series)for(const [mat,transforms] of mats){
    const mesh=new THREE.InstancedMesh(g,mat,transforms.length);
    transforms.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.castShadow=g!==globe;mesh.receiveShadow=true;
    if(g===globe){mesh.userData.coarse='bloom';mesh.userData.deviation=.011}
    if(g===cube){mesh.userData.coarse='block';mesh.userData.deviation=.017}
    if(g===rod&&mat===m.banhGreen){mesh.userData.deviation=.024;mesh.castShadow=false}
    scene.add(mesh);
  }
}
