import * as T from 'three';
import { Carpenter,tiledSlope } from './exteriors';
import { waySign,board } from './pass';
import { ferns } from './undergrowth';
import { paving } from './surfaces';
import { mulberry32,TAU } from './assets';
import { chimney,kiln,reachPoles,slope } from '../reaches';
import type { SceneMaterials } from './architecture';
import type { StoneKit } from './scans';
import type { LanternSystem } from './lanterns';

const pi=Math.PI,{sin,cos}=Math;
const bronze='#d79b68';

function kilnCourt(group:T.Group,m:SceneMaterials,scan:StoneKit){
  const rand=mulberry32(307);
  const ground=new T.PlaneGeometry(16.94,22.43,122,164).rotateX(-pi/2);
  const p=ground.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)-37.63,z=p.getZ(i)+29.66;
    const u=x/3,v=-z/3;
    // Ease the outermost edges into the existing sward.
    const edge=Math.min(x+46.1,-29.16-x,z-18.45,40.875-z);
    const y=.013+scan.height(u,v)+slope(x,z)-.23*(1-T.MathUtils.smoothstep(edge,0,.64));
    p.setXYZ(i,x,y,z);ground.attributes.uv.setXY(i,u,v);
  }
  ground.computeVertexNormals();
  const terrace=new T.Mesh(ground,scan.scree);terrace.receiveShadow=true;terrace.name='Gravel court';group.add(terrace);
  const brick=m.stoneWarm.clone();
  brick.color.set('#d58c62');brick.vertexColors=true;
  const buff=brick.clone();buff.color.set('#efd8bf');
  // Wide terracotta treads across the clay ramp. Each course follows
  // the changing contour instead of intersecting the sloping earth.
  function lane(x:number,z:number,w:number,d:number,alongX=false,y=0,red=true,turn=0){
    const mat=red?brick:buff;
    const piece=paving(w,d,Math.round(w/.516),Math.round(d/.369),mat,'road');
    const geo=piece.geometry;geo.rotateY((alongX?pi/2:0)+turn);geo.translate(x,0,z);
    const a=geo.attributes.position;
    for(let i=0;i<a.count;i++)a.setY(i,a.getY(i)+.019+y+slope(a.getX(i),a.getZ(i)));
    geo.computeVertexNormals();group.add(piece);
  }
  lane(-30.379,26.019,1.944,14.02);
  lane(-34.7,31.003,1.805,5.581,false,.007);
  lane(-34.59,28.4,2.55,6.81,true,.013,false);
  lane(-34.08,20.79,1.917,6.13,true,.007);
  lane(-38.65,26.172,2.093,11.54,false,.018,false);
  lane(-15.24,27.458,2.24,5.965,true,.003,true,-.317);
  lane(-32.56,31.885,1.38,3.18,true,.004,false,-.38);
  const vegetation:[number,number,number,number][]=[];
  for(let i=0;i<38;i++){
    const z=20.22+i*.522,x=-45.316+rand()*.43;
    scan.rock(i,x,-.36+slope(x,z),z,.45+rand()*.65,.48+rand()*.66,.62,TAU*rand());
    vegetation.push([x+.496,slope(x,z),z,.66+rand()*.56]);
  }
  for(let i=0;i<14;i++){
    const x=-38.04+rand()*2.06,z=32.78+rand()*.913;
    const h=slope(x,z);
    scan.rock(i,x,h-.312,z,.33,.401+rand()*.48,.324,TAU*rand());
    vegetation.push([x,h-.059,z-.42,.57+rand()*.47]);
  }
  for(const [x,z] of reachPoles.slice(4))for(let i=0;i<3;i++){
    const a=TAU*i/3;
    vegetation.push([x+.269*sin(a),slope(x,z),z+.26*cos(a),.371+rand()*.416]);
  }
  ferns(group,vegetation);
}

function vaultRange(group:T.Group,m:SceneMaterials,lamps:LanternSystem){
  const rand=mulberry32(221);
  const blocks:{matrix:T.Matrix4;color:T.Color}[]=[];
  const tmp=new T.Object3D();
  const brickMat=new T.MeshStandardMaterial({map:m.plasterCream.map,normalMap:m.stone.normalMap,
    normalScale:new T.Vector2(.221,.221),roughness:.98});
  const fired=['#ad624a','#b37354','#b4674a','#c37e5b','#ca916c','#935342','#9d5644'];
  function brick(x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,tone=1,clay?:string){
    tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,0);
    tmp.scale.set(w,h,d);tmp.updateMatrix();
    blocks.push({matrix:tmp.matrix.clone(),color:new T.Color(clay??fired[Math.floor(rand()*fired.length)]).multiplyScalar(tone)});
  }
  const c=new Carpenter(group);
  const soot=new T.MeshStandardMaterial({map:m.stone.map,color:'#302427',roughness:.965});
  const amber=new T.MeshStandardMaterial({color:'#ff8822',emissive:'#ff4814',emissiveIntensity:2.95});
  amber.name='Lửa lò';
  const ochre=new T.MeshStandardMaterial({color:'#734632',map:m.plasterRose.map,roughness:.948});
  const {x,z,spacing}=kiln;
  // Five joined refractory barrel vaults climb the bank. Each has an inner
  // lining, a recessed fire mouth, radial voussoirs and a bound outer arc.
  for(let j=0;j<5;j++){
    const cz=z+j*spacing,base=.122+slope(x,cz),spring=base+1.11;
    const height=base+.18;
    c.timber(m.stoneWarm,x-2.18,height/2-.17,cz,4.298,height+.221,2.073);
    for(const side of [-1,1]){
      c.timber(ochre,x-2.078,base+.526,cz+side*.934,4.145,1.111,.237);
      for(let row=0;row<8;row++)for(let k=0;k<11;k++){
        const dx=.194+.385*k;
        if(j>0&&side<0||j<4&&side>0)continue;
        brick(x-dx,base+.069+.137*row,cz+side*1.011,.377,.13,.159,0,0,.85+.166*rand());
      }
    }
    // The half-cylinder outer shell is constructed as a UV grid, so the
    // bricks have a continuous soot backing inside every mortar joint.
    const shell=new T.PlaneGeometry(1,1,19,8),p=shell.attributes.position;
    for(let k=0;k<p.count;k++){
      const a=p.getX(k)*pi,t=p.getY(k)+.5;
      p.setXYZ(k,x-4.213*t,spring+.983*cos(a),cz+.983*sin(a));
    }
    shell.computeVertexNormals();ochre.side=T.DoubleSide;c.lay(ochre,shell);
    for(let k=0;k<12;k++)for(let u=0;u<21;u++){
      const a=pi*((u+.5)/21-.5);
      const rad=1.008+.009*rand();
      brick(x-.183-k*.351,spring+cos(a)*rad,cz+sin(a)*rad,.341,.169,.141,a,0,.84+.19*cos(a));
    }
    // Front elevation. Recess the hot zone 0.8 m behind its lining.
    const door=base+.786;
    for(let row=0;row<16;row++){
      const dy=(row+.5)*.13;
      const width=Math.sqrt(Math.max(0,1.01**2-Math.max(0,dy-1.11)**2));
      const hub=dy<.8?.698:Math.sqrt(Math.max(0,.71**2-(dy-.786)**2));
      if(width-hub<.06)continue;
      for(const s of [-1,1]){
        const n=Math.max(1,Math.round((width-hub)/.281)),step=(width-hub)/n;
        for(let k=0;k<n;k++)brick(x+.016+rand()*.019,base+dy,cz+s*(hub+step*(k+.5)),.214,.123,step-.009,0,0,.743+.346*rand());
      }
    }
    for(const side of [-1,1]){
      for(let i=0;i<6;i++)brick(x-.017,base+.066+i*.131,cz+side*.612,.493,.124,.148,0,0,.75);
      c.timber(soot,x-.583,base+.394,cz+side*.595,1.25,.831,.154);
    }
    for(let u=0;u<15;u++){
      const a=pi*((u+.5)/15-.5);
      brick(x+.106,door+.621*cos(a),cz+.621*sin(a),.291,u===7?.234:.176,.119,a,0,u===7?1.52:1.08);
      brick(x-.338,door+.616*cos(a),cz+.616*sin(a),.678,.172,.127,a,0,.386);
    }
    for(let i=0;i<24;i++){
      const a=pi*((i+.5)/24-.5);
      brick(x+.048,spring+1.003*cos(a),cz+1.003*sin(a),.233,.181,.125,a,0,.83);
    }
    c.timber(soot,x-1.301,base+.826,cz,.178,1.969,1.974);
    c.timber(soot,x-.462,base+.057,cz,1.693,.11,1.106);
    if(j===0){
      c.timber(soot,x-.989,base+.489,cz,.038,.748,.942);
      for(let k=0;k<13;k++){
        const off=rand()*.776-.388;
        c.lay(k%4?m.woodDark:amber,new T.CylinderGeometry(.045,.065,.683,8),x-.393+rand()*.238,base+.133+rand()*.154,cz+off,rand(),0,1.359+rand()*.37);
      }
      for(const t of [-.412,-.206,0,.206,.412])c.timber(m.roofEdge,x+.176,base+.27,cz+t,.049,.505,.031);
      c.timber(m.roofEdge,x+.176,base+.51,cz,.068,.047,1.187);
    }else{
      // Dry bricks seal a loaded chamber, apart from one sight port.
      for(let a=0;a<10;a++){
        const rad=Math.min(.53,Math.sqrt(Math.max(0,.54**2-Math.max(0,(a+.5)*.13-.79)**2)));
        for(let k=-1;k<=1;k++){
          if(k===0&&a===5)continue;
          brick(x-.088,base+.068+a*.13,cz+2*rad/3*k,.163,.125,2*rad/3-.008,0,0,.37+.18*rand());
        }
      }
      c.timber(amber,x-.263,base+.714,cz,.023,.119,.32);
    }
    for(const off of [.71,2.84]){
      c.path(m.roofEdge,.028,Array.from({length:21},(_,i)=>{
        const a=pi*(i/20-.5);
        return [x-off,spring+1.105*cos(a),cz+1.105*sin(a)];
      }),24);
      for(const sign of [-1,1])c.timber(m.roofEdge,x-off,base+.56,cz+sign*1.103,.064,1.144,.055);
    }
    // A rear masonry plug closes each arch behind the chamber.
    c.timber(ochre,x-4.094,base+.764,cz,.272,1.588,1.915);
    c.timber(ochre,x-4.133,base+1.733,cz,.233,.659,1.065);
  }
  const x0=chimney.x,z0=chimney.z;
  c.timber(m.stoneDark,x0,1.076,z0,2.16,2.238,1.667);
  c.turn(soot,x0,1.9,z0,[[.967,0],[.58,6.38],[.512,6.454],[.459,6.326],[.401,5.7],[0,5.7]],28);
  for(let j=0;j<45;j++){
    const r=.966-.0091*j+(j===41||j===44?.086:0),n=j>28?15:19;
    for(let k=0;k<n;k++){
      const a=(k+.5*(j%2))*TAU/n;
      brick(x0+r*sin(a),1.989+j*.143,z0+r*cos(a),TAU*r/n*.998,.137,.163,0,a,.965-.5*(j/45)**4);
    }
    if(j%11===3)c.lay(m.roofEdge,new T.TorusGeometry(r+.109,.039,6,32),x0,1.989+j*.143,z0,pi/2);
  }
  for(const [i,cz] of [25.2,30.12].entries()){
    const y=slope(-39.5,cz)+.154;
    for(let layer=0;layer<3;layer++)for(let k=0;k<5;k++){
      const pz=cz+.212*(k-2);
      c.lay(i?m.woodDark:m.wood,new T.CylinderGeometry(.089,.101,.724+rand()*.23,8),-39.634,y+layer*.186,pz,0,0,pi/2);
    }
    for(const side of [-1,1])c.timber(m.wood,-39.511,y+.227,cz+.548*side,.088,.775,.094);
  }
  const shape=new T.BoxGeometry(1,1,1);
  const uv=shape.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.42,uv.getY(i)*.21);
  const stack=new T.InstancedMesh(shape,brickMat,blocks.length);
  stack.name='Gạch chịu lửa';stack.castShadow=stack.receiveShadow=true;
  blocks.forEach((block,i)=>{stack.setMatrixAt(i,block.matrix);stack.setColorAt(i,block.color)});
  group.add(stack);
  for(const pz of [21.36,24.11]){
    c.timber(m.woodDark,-39.719,1.513,pz,.121,3.108,.152,.014);
    c.timber(m.woodDark,-39.804,2.746,pz,.624,.105,.121);
    lamps.anchorAt(group,-39.632,2.701,pz,{scale:.59,color:'gold',glow:true});
  }
  c.timber(m.woodDark,-39.719,3.056,kiln.z,.211,.168,3.34);
  waySign(group,m,-39.583,2.811,kiln.z,pi/2,2.082,'Lò Bầu','Năm bầu chung một ngọn lửa');
  c.finish();
  return amber;
}

function saggarHouse(group:T.Group,m:SceneMaterials,scans:StoneKit,lamps:LanternSystem){
  const c=new Carpenter(group);
  const x=-33.86,z=24.185;
  const biscuit=new T.MeshStandardMaterial({color:'#da9674',map:m.plasterCream.map,roughness:.963,normalMap:m.stone.normalMap,normalScale:new T.Vector2(.15,.15)});
  const wash=new T.MeshStandardMaterial({color:'#7caca6',roughness:.189,metalness:.08});
  for(const [px,pz] of reachPoles.slice(0,4)){
    const h=slope(px,pz);
    c.turn(m.stoneDark,px,h,pz,[[0,0],[.241,0],[.226,.138],[.163,.247],[.176,.311],[0,.312]],12);
    c.turn(m.wood,px,0,pz,[[.126,.276+h],[.112,2.567],[.153,2.694],[.147,2.853]],12);
  }
  for(const s of [-1,1]){
    const dx=x+s*2.08,dz=z+s*1.775;
    c.timber(m.woodDark,dx,2.871,z,.203,.217,4.405,.017);
    c.timber(m.woodDark,x,2.825,dz,5.122,.173,.195,.009);
    c.timber(m.wood,dx,3.38,z,.176,1.103,.176);
    c.timber(m.woodRed,x,2.768,z+s*2.397,5.493,.177,.139);
    for(const side of [-1,1]){
      c.timber(m.wood,dx,2.538,dz-side*.272,.107,.753,.106,.011,-side*.635);
      c.timber(m.woodDark,dx-s*.259,2.528,dz,.747,.116,.133,.011,0,0,s*-.695);
      lamps.anchorAt(group,dx-s*.45,2.737,dz+side*.259,{color:side>0?'gold':'red',scale:.455,glow:true});
    }
    for(let k=-3;k<=3;k++)c.timber(m.woodDark,x+k*.694,3.355,z+s*1.136,.133,.176,2.697,0,s*.455);
    tiledSlope(c,m.roofRed,m.woodDark,x,4.041,z,5.416,2.422,1.134,s<0?pi:0);
    c.path(m.roofEdge,.089,[[x+s*2.66,4.059,z],[x+s*2.66,3.431,z+s*1.311],[x+s*2.66,2.956,z+s*2.411]]);
  }
  c.timber(m.woodDark,x,3.812,z,5.491,.236,.206);
  c.timber(m.roofEdge,x,4.096,z,5.503,.129,.212);
  waySign(group,m,x,2.682,z+2.495,0,2.296,'Hiên hong gốm');
  // Glaze test tiles on string, bisque blanks on open slats, and the
  // kiln furniture (hollow stackable protective pots) ready for loading.
  for(const dx of [-1.892,0,1.892])c.timber(m.woodDark,x+dx,1.058,23.5,.099,2.008,.434);
  for(const y of [.373,.898,1.386,1.874]){
    for(let k=-1;k<=1;k++)c.lay(scans.planks,board(3.866,.047,.155,k),x,y,23.503+k*.167);
  }
  for(let k=0;k<7;k++){
    const px=x+.518*(k-3);
    c.turn(biscuit,px,.398,23.548,[[.01,0],[.208,0],[.224,.024],[.225,.353],[.194,.364],[.187,.076],[0,.046]],18);
    if(k<3){
      for(let n=0;n<=k;n++)c.turn(biscuit,px,.925+n*.069,23.532,[[.04,0],[.072,.009],[.182,.088],[.197,.114],[.173,.127],[.044,.034],[0,.033]],20);
    }else{
      const hue=k===3||k===4?m.ceramicBlue:k===5?biscuit:m.ceramicCream;
      c.turn(hue,px,.925,23.543,[[0,0],[.111,0],[.117,.024],[.187,.137],[.193,.221],[.165,.244],[.068,.265],[.051,.364],[.07,.397],[.029,.391],[.033,.249]],23);
    }
    for(let i=0;i<(k%4)+1;i++)c.turn(k%2?m.ceramicCream:biscuit,px,1.41+i*.067,23.527,
      [[0,0],[.101,.01],[.132,.1],[.165,.124],[.16,.133],[.129,.122],[.063,.038],[0,.044]],16);
    c.path(m.basket,.006,[[px,2.759,23.697],[px,2.331+.112*cos(k),23.697]],3);
    c.timber([m.ceramicBlue,m.ceramicCream,m.ceramicRed,biscuit][k%4],px,2.229+.112*cos(k),23.698,.147,.241,.034,.009,0,0,.125*cos(k));
  }
  for(const dx of [-.923,.923])for(const dz of [-.21,.21])c.timber(m.wood,x+.824+dx,.426,25.387+dz,.082,.843,.082);
  c.timber(m.woodDark,x+.824,.89,25.387,2.176,.117,.692,.023);
  for(let j=0;j<3;j++){
    const px=x+.323+j*.523;
    c.turn(j===1?m.ceramicBlue:biscuit,px,.953,25.34,[[0,0],[.114,0],[.159,.043],[.197,.102],[.201,.145],[.179,.167],[.163,.105],[0,.098]],23);
    c.turn(j===1?wash:j?m.woodRed:m.plasterCream,px,1.08,25.34,[[0,0],[.173,0],[.172,.009],[0,.009]],21);
    c.path(m.bambooPole,.012,[[px,1.082,25.363],[px+.073,1.151,25.513],[px+.166,1.238,25.754]],6);
    c.lay(m.hair,new T.SphereGeometry(1,7,5).scale(.033,.028,.056),px+.015,1.09,25.364);
  }
  c.finish();
}

export function kilnDistrict(scene:T.Scene,m:SceneMaterials,lamps:LanternSystem,scans:StoneKit){
  const group=new T.Group();group.name='Xóm lò';scene.add(group);
  kilnCourt(group,m,scans);
  const amber=vaultRange(group,m,lamps);
  saggarHouse(group,m,scans,lamps);
  const c=new Carpenter(group);
  for(const [i,[x,z]] of reachPoles.slice(4).entries()){
    const y=slope(x,z);
    c.turn(m.stoneDark,x,y,z,[[0,0],[.228,0],[.208,.132],[.165,.179],[.138,.509],[.148,.587],[0,.587]],9);
    c.turn(m.woodDark,x,y,z,[[.074,.46],[.079,2.75],[.108,2.753],[.081,2.87],[0,2.907]],10);
    c.timber(m.wood,x,y+2.606,z,.739,.079,.104);
    lamps.anchorAt(group,x+.287,y+2.56,z,{color:i%3?'red':'gold',glow:true,scale:.518});
  }
  waySign(group,m,-32.108,1.57,19.283,pi,2.482,'Xóm lò','Cầu Ngói  ·  Bến Gốm');
  waySign(group,m,-31.119,1.611,30.134,pi/2,2.156,'Lò Bầu','Bến Gốm  ·  Nhà giữ lò');
  c.finish();

  const hearth=new T.PointLight('#ff852f',9,6.375,2);
  hearth.name='Ánh lò';
  hearth.position.set(-39.886,1.057,kiln.z);scene.add(hearth);
  return (time:number)=>{
    const glow=1+.081*cos(8.716*time)+.108*sin(12.78*time)+.064*sin(17.29*time);
    const heat=group.userData.heat??1;
    hearth.intensity=6.23*glow*heat;
    amber.emissiveIntensity=1.36*glow*heat;
    return heat;
  };
}

export function localBounce(scene:T.Scene){
  const regions=[
    [-24.5,3.034,28.4,12],[-29.499,2.591,28.4,9],[-19.501,2.54,28.4,9],
    [-33.775,2.316,24.741,11.5],[-37.95,3.16,24.19,9],[-38.403,3.817,30.47,12],
    [-28.381,2.763,35.975,12.6],[-35.847,2.951,32.19,6.56],[-31.733,2.547,19.91,8.87],
    [64.98,11.26,-1.18,14],[71.88,12.68,-1.05,8.72],[42.27,2.68,8.29,4.6],
    [71.5,13.71,-7.44,6.01],[73.669,15.605,-20.449,22.6],[71.46,14.73,-10.367,5.4],
    [39.1,3.25,-1.28,5.92],[48.43,6.7,-2.03,5.83],[54.86,9.48,-1.65,5.57]
  ].map(([x,y,z,power])=>({place:new T.Vector3(x,y,z),power,distance:0}));
  const pool=[new T.PointLight(bronze,0,8),new T.PointLight('#ffce89',0,8)];
  for(const light of pool){light.name='Local lantern bounce';scene.add(light)}
  return (eye:T.Vector3)=>{
    for(const source of regions)source.distance=source.place.distanceTo(eye);
    regions.sort((a,b)=>a.distance-b.distance);
    for(const [i,light] of pool.entries()){
      const source=regions[i];light.position.copy(source.place);
      light.intensity=source.power*(1-T.MathUtils.smoothstep(source.distance,5.1,10));
    }
  };
}
