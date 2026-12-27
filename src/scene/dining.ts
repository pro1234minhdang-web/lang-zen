import { teaBowl,teaTray } from './produce';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import asset from './teahouse.glb?inline';
import { aggregate } from './mineral';
import { tables,seats } from '../cafe';
import { Carpenter } from './exteriors';
import type { MaterialLibrary,TextureLibrary } from './assets';
import type { SceneMaterials } from './architecture';

const pi=Math.PI;
const furniture=new Map<string,T.Object3D>();
export const diningReady=new GLTFLoader().loadAsync(asset).then(({scene})=>{
  scene.updateMatrixWorld();
  for(const id of ['Sen','Song','DenMay']){
    const o=scene.getObjectByName(id);
    if(!o)throw Error('Quán Zen · missing '+id);
    furniture.set(id,o);
  }
});

type Mat=T.Material;
type Point=[number,number,number];
function painted(w:number,h:number,paint:(g:CanvasRenderingContext2D)=>void){
  const paper=document.createElement('canvas');paper.width=w;paper.height=h;
  const g=paper.getContext('2d')!;paint(g);
  const map=new T.CanvasTexture(paper);map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;
  return map;
}

function placard(c:Carpenter,wood:Mat,gold:Mat,x:number,y:number,z:number,w:number,h:number,lines:string[],light=false){
  c.timber(wood,x,y,z,w+.103,h+.105,.082,.018);
  for(const s of [-1,1]){
    c.timber(gold,x+s*(w/2+.012),y,z-.042,.016,h+.027,.009);
    c.timber(gold,x,y+s*(h/2+.01),z-.042,w+.027,.016,.009);
  }
  const W=640,H=Math.round(W*h/w);
  const map=painted(W,H,g=>{
    g.fillStyle=light?'#e9cc91':'#102e2b';g.fillRect(0,0,W,H);
    const ink=light?'#532814':'#ffe7b7';
    const spacing=H/(lines.length+.22);
    g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle';
    for(const [i,line] of lines.entries()){
      g.font=(i?'500 ':'bold ')+Math.round(spacing*(i?.465:.68))+'px '+(i?'"Be Vietnam Pro",sans-serif':'Georgia,serif');
      g.fillText(line,W/2,(i+.597)*spacing,W*.875);
    }
    if(lines.length>1){
      g.fillStyle=light?'#ab6331':'#c7954c';g.fillRect(134,spacing*1.124,372,3);
      g.translate(320,spacing*1.124);g.rotate(pi/4);g.fillRect(-10,-10,20,20);
    }
  });
  const mat=new T.MeshBasicMaterial({map,toneMapped:false,color:light?'#f5edd4':'#fef0da'});
  mat.addEventListener('dispose',()=>map.dispose());
  c.lay(mat,new T.PlaneGeometry(w,h),x,y,z-.042,0,pi);
}

// Inlaid cement tiles with a four-fold leaf rosette. Each is a separate
// chamfered piece. The glaze pigment follows the three-dimensional edge.
function tiles(c:Carpenter,m:SceneMaterials){
  const map=painted(256,256,g=>{
    g.fillStyle='#e7d49f';g.fillRect(0,0,256,256);
    g.translate(128,128);
    for(let k=0;k<4;k++){
      g.rotate(pi/2);
      g.fillStyle='#245454';g.beginPath();g.arc(128,128,67,0,pi*2);g.fill();
      g.fillStyle='#b67a43';g.beginPath();g.arc(128,128,39,0,pi*2);g.fill();
      g.fillStyle='#22413e';g.beginPath();g.moveTo(0,-15);
      g.bezierCurveTo(-58,-48,-14,-74,0,-113);g.bezierCurveTo(14,-74,58,-48,0,-15);g.fill();
      g.fillStyle='#80ab86';g.beginPath();g.ellipse(0,-62,6,24,0,0,pi*2);g.fill();
      g.fillStyle='#ac6533';g.beginPath();g.ellipse(-39,-39,7,21,-pi/4,0,pi*2);g.fill();
    }
    g.fillStyle='#a8451d';g.beginPath();g.arc(0,0,17,0,pi*2);g.fill();
  });
  const tile=new T.MeshStandardMaterial({map,normalMap:m.plasterCream.normalMap,
    normalScale:new T.Vector2(.088,.088),roughness:.44,color:'#eedbbb'});
  tile.addEventListener('dispose',()=>map.dispose());
  const piece=new RoundedBoxGeometry(.331,.04,.331,1,.005);
  const {position:p,uv}=piece.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/.331+.5,p.getZ(i)/.331+.5);
  c.timber(m.stoneDark,0,.414,-.79,1.738,.041,5.471);
  for(let j=0;j<16;j++)for(let i=-2;i<=2;i++)c.lay(tile,piece.clone(),i*.336,.424,-3.31+j*.336);
  for(const s of [-1,1])c.timber(m.gold,.859*s,.434,-.79,.023,.02,5.37,.004);
}

export function furnishZen(group:T.Group,lib:MaterialLibrary,tex:TextureLibrary,m:SceneMaterials,trim:Mat,brass:Mat){
  const room=new T.Group();
  room.name='Quán Zen · phòng trà';group.add(room);
  const c=new Carpenter(room);
  const elm=lib.standard('Gỗ du',{map:tex.wood,normalMap:tex.normalWood,normalScale:new T.Vector2(.35,.35),color:'#bf966b',roughness:.48});
  const jade=lib.standard('Sơn then xanh',{normalMap:tex.normalWood,normalScale:new T.Vector2(.32,.32),color:'#286457',emissive:'#0d302b',emissiveIntensity:.35,roughness:.31});
  const straw=lib.standard('Mây tre',{map:m.basket.map,normalMap:m.basket.normalMap,color:'#ffdc89',roughness:.77,side:T.DoubleSide});
  const pillow=lib.standard('Gối thêu',{map:m.clothCream.map,normalMap:m.clothCream.normalMap,color:'#ffe9ab',roughness:.84});
  const cushion=lib.standard('Gối ngọc',{map:m.clothCream.map,normalMap:m.clothCream.normalMap,color:'#479889',roughness:.89});
  const enamel=aggregate();
  const lamp=lib.standard('Lụa tơ',{color:'#ffcb65',emissive:'#ffbb50',emissiveIntensity:3.14,map:m.clothCream.map,roughness:.75,side:T.DoubleSide});
  const gold=lib.standard('Viền đồng',{color:'#e6a94f',metalness:.59,roughness:.35,emissive:'#83440b',emissiveIntensity:.33});
  const finish:Record<string,Mat>={elm,lacquer:jade,reed:straw,brass,piping:m.banhString,cotton:pillow,light:lamp};
  function place(id:string,x:number,y:number,z:number,yaw:number,scale=1,cloth?:Mat){
    const matrix=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(scale,scale,scale)).setPosition(x,y,z);
    furniture.get(id)!.traverse(n=>{
      if(!(n instanceof T.Mesh))return;
      const name=n.material.name;
      const mat=name==='cotton'&&cloth?cloth:finish[name];
      if(!mat)throw Error('Quán Zen · material '+name);
      const geo=(n.geometry as T.BufferGeometry).clone();
      for(const key of Object.keys(geo.attributes))if(!['uv','normal','position'].includes(key))geo.deleteAttribute(key);
      c.lay(mat,geo.applyMatrix4(n.matrixWorld).applyMatrix4(matrix));
    });
  }
  function pendant(x:number,y:number,z:number,s=1){
    const top=6.07-Math.abs(x)*3/7.1;
    c.timber(trim,x,(y+.39*s+top)/2,z,.019,top-y-.39*s,.019);
    place('DenMay',x,y,z,0,s);
  }
  function ellipse(mat:Mat,x:number,y:number,z:number,a:number,b:number,d:number,yaw=0,tilt=0){
    c.lay(mat,new T.SphereGeometry(1,10,7).scale(a,b,d),x,y,z,tilt,yaw);
  }
  function leaf(x:number,y:number,z:number,yaw:number,length:number,w:number,angle:number,mat:Mat=m.leafOrchard){
    const geo=new T.PlaneGeometry(1,1,2,5);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)*2,t=p.getY(i)+.5;
      p.setXYZ(i,u*w*Math.pow(Math.sin(pi*t),.7),length*(Math.sin(t*pi)*.15-.098*Math.abs(u)*Math.sin(t*pi)),length*t);
    }
    geo.computeVertexNormals();c.lay(mat,geo,x,y,z,angle,yaw);
  }
  function flowers(x:number,y:number,z:number,h:number,vase:Mat){
    const s=h;
    c.turn(vase,x,y,z,[[.073*s,0],[.084*s,.01*s],[.147*s,.118*s],[.133*s,.187*s],[.065*s,.25*s],[.048*s,.348*s],[.061*s,.366*s],[.047*s,.366*s],[.04*s,.343*s],[.049*s,.261*s]],22);
    c.turn(gold,x,y,z,[[.059*s,.359*s],[.061*s,.366*s]],20);
    for(let i=0;i<3;i++){
      const a=i*2*pi/3+.71,rx=s*.17*Math.sin(a),rz=s*.12*Math.cos(a),ht=s*(.608+i*.135);
      c.path(m.leafTree,.007*s,[[x,y+.24*s,z],[x+rx*.12,y+.36*s,z+rz*.12],[x+rx*.37,y+ht*.75,z+rz*.44],[x+rx,y+ht,z+rz]],7);
      leaf(x+rx*.3,y+ht*.717,z+rz*.37,a+.76,s*.268,s*.067,-.132);
      ellipse(m.riceGold,x+rx,y+ht+.03*s,z+rz,.038*s,.04*s,.038*s);
      for(let j=0;j<7;j++){
        const yaw=2*pi*j/7;
        leaf(x+rx,y+ht,z+rz,yaw,.132*s,.048*s,-.63-(j%2)*.37,m.lotusPink);
      }
    }
  }
  function fruitDish(x:number,y:number,z:number){
    c.turn(m.ceramicCream,x,y,z,[[.092,0],[.097,.014],[.169,.046],[.198,.087],[.197,.096],[.187,.094],[.147,.045],[.088,.027],[0,.026]],24);
    c.turn(brass,x,y,z,[[.198,.084],[.198,.093]],24);
    teaBowl(room,x,y,z);
  }
  function kettle(x:number,y:number,z:number){
    c.turn(brass,x,y,z,[[.103,0],[.115,.024],[.157,.047],[.184,.114],[.177,.184],[.133,.227],[.094,.251],[.112,.266],[.086,.293],[0,.304]],28);
    c.turn(trim,x,y+.304,z,[[.021,0],[.035,.022],[.03,.04],[0,.048]]);
    c.path(trim,.013,[[x-.162,y+.193,z],[x-.161,y+.371,z],[x,y+.455,z],[x+.161,y+.371,z],[x+.162,y+.193,z]]);
    const pts:Point[]=[[x+.137,y+.087,z-.058],[x+.224,y+.136,z-.091],[x+.268,y+.253,z-.107],[x+.327,y+.264,z-.128]];
    c.path(brass,.027,pts);
    c.lay(trim,new T.CircleGeometry(.019,14),x+.328,y+.264,z-.128,0,1.909);
  }
  function snacks(x:number,y:number,z:number){
    c.timber(elm,x,y+.012,z,.51,.024,.295,.012);
    for(let k=-1;k<=1;k++){
      const px=x+k*.15;
      c.turn(k?m.ceramicBlue:m.ceramicCream,px,y+.024,z,[[.04,0],[.047,.009],[.072,.034],[.072,.044],[.063,.044],[.043,.017],[0,.015]],16);
      for(let i=0;i<9;i++){
        const a=i*2.4,r=Math.sqrt(i)*.016;
        ellipse(k===-1?m.riceGold:k?m.pomelo:m.ceramicRed,px+Math.sin(a)*r,y+.07-r*.32,z+Math.cos(a)*r,.012,.009,.024,a,.22);
      }
    }
  }
  tiles(c,m);
  for(const [i,t] of tables.entries()){
    const {x,z,round}=t;
    if(round){
      c.turn(jade,x,.44,z,[[.253,0],[.282,.024],[.272,.063],[.133,.106],[.099,.179],[.065,.347],[.084,.479],[.197,.631],[.204,.663]],24);
      for(const [y,r] of [[.505,.275],[.647,.097],[.961,.119]])c.turn(brass,x,y,z,[[r,0],[r,.014]],24);
      c.turn(elm,x,1.08,z,[[0,0],[.46,0],[.505,.027],[.528,.04],[.539,.076],[.526,.094],[0,.094]],36);
      c.turn(brass,x,1.08,z,[[.537,.059],[.54,.072]],36);
      c.turn(straw,x,1.174,z,[[.345,0],[.345,.007],[0,.007]],28);
    }else{
      for(const s of [-1,1]){
        const u=x+s*.522;
        for(const f of [-1,1])c.timber(trim,u,.76,z+f*.283,.091,.68,.082,.012,f*.13,0,-s*.126);
        c.timber(jade,u,.65,z,.074,.066,.65,.011);
        c.timber(gold,u,1.06,z,.123,.046,.75,.009);
        c.timber(trim,x,1.032,z+s*.288,1.032,.138,.055,.012);
      }
      c.timber(trim,x,.651,z,1.111,.047,.046,.009);
      c.timber(elm,x,1.13,z,1.478,.088,.91,.024);
      c.timber(brass,x,1.134,z,1.481,.009,.913);
      c.timber(straw,x,1.177,z,1.196,.007,.455,.003);
      for(const s of [-1,1])c.timber(jade,x+s*.553,1.181,z,.018,.004,.454);
    }
    if(i===0){snacks(x,1.181,z-.106);flowers(x+.107,1.181,z+.133,.51,m.ceramicBlue)}
    if(i===1){fruitDish(x-.254,1.181,z);flowers(x+.279,1.181,z,.81,m.ceramicCream)}
    if(i===2){snacks(x+.237,1.181,z);kettle(x-.317,1.181,z+.032)}
    if(i===3){fruitDish(x,1.181,z)}
    pendant(x,2.664+(i%2)*.113,z,1.33);
  }
  for(const s of seats)place(s.kind,s.x,.44,s.z-45,pi+s.yaw,1,s.kind==='Sen'?cushion:pillow);

  // Rear wall. A fluted, round-ended cabinet with a solid stone lip.
  const zz=2.728;
  const slab=(mat:Mat,y:number,w:number,h:number,d:number,r:number)=>{
    const outline=new T.Shape();
    const a=w/2,b=d/2;
    outline.moveTo(-a+r,-b);outline.lineTo(a-r,-b);outline.quadraticCurveTo(a,-b,a,-b+r);
    outline.lineTo(a,b-r);outline.quadraticCurveTo(a,b,a-r,b);outline.lineTo(-a+r,b);
    outline.quadraticCurveTo(-a,b,-a,b-r);outline.lineTo(-a,-b+r);outline.quadraticCurveTo(-a,-b,-a+r,-b);
    const solid=new T.ExtrudeGeometry(outline,{depth:h,curveSegments:6,bevelEnabled:true,bevelSegments:1,bevelSize:.009,bevelThickness:.007});
    c.lay(mat,solid,0,y,zz,-pi/2);
  };
  slab(trim,.439,9.03,.118,1.133,.394);
  slab(jade,.556,9.302,.774,1.242,.412);
  slab(gold,1.304,9.365,.047,1.348,.417);
  slab(elm,1.348,9.584,.071,1.451,.431);
  slab(enamel,1.42,9.586,.042,1.452,.433);
  c.timber(brass,0,.579,2.098,8.614,.015,.024);
  for(let i=-45;i<=45;i++)c.timber(i%6?jade:elm,i*.093,.946,2.095,.042,.688,.042,.008);
  for(const side of [-1,1]){
    for(let i=1;i<=7;i++){
      const a=i*pi/16;
      c.timber(jade,side*(4.243+.417*Math.sin(a)),.946,2.51-.422*Math.cos(a),.04,.691,.041,0,0,-side*a);
    }
    // A hanging round light over the service ledges, separated from the main aisle.
    pendant(side*3.122,3.129,2.17,.83);
    c.timber(m.plasterCream,side*4.527,2.396,3.394,3.05,2.65,.156);
    c.timber(jade,side*4.543,1.052,3.237,3.04,1.27,.305);
    for(const end of [-1,1]){
      c.timber(elm,side*4.525+end*1.502,2.142,3.272,.118,2.962,.309,.014);
    }
    c.timber(trim,side*4.525,3.614,3.299,3.116,.103,.327,.019);
    c.timber(elm,side*4.529,1.674,3.183,3.054,.085,.461,.017);
    c.timber(brass,side*4.529,1.679,2.951,3.019,.017,.014);
    // High planters in the corners soften the blind ends of the window seats.
    const px=side*5.636,pz=1.879;
    c.turn(m.ceramicBlue,px,.438,pz,[[.192,0],[.21,.042],[.287,.156],[.268,.412],[.218,.509],[.255,.538],[.249,.568],[.219,.568],[.209,.51]],18);
    c.turn(m.soil,px,.965,pz,[[.217,0],[0,.001]],18);
    for(let i=0;i<19;i++)leaf(px,.959,pz,i*2.4,.781+.322*Math.sin(4*i),.089+.026*Math.sin(i),-.31-(i%5)*.275);
  }
  placard(c,trim,gold,4.19,2.621,3.207,1.207,1.33,['Trà thơm','Sen Tây Hồ','Nhài đầu xuân','Gừng mật ong']);
  placard(c,trim,gold,-4.202,2.614,3.207,1.221,1.317,['Nước quả','Quất và sả','Mơ ngâm','Chanh hoa bưởi'],true);
  // Lidded bamboo tea tins with turned shoulders and small embossed bands.
  for(let k=0;k<5;k++){
    const x=4.978+k%3*.357,y=1.717+(k>2?.696:0),h=.325+.061*((k+1)%3);
    if(k===3)c.timber(trim,5.393,2.378,3.177,1.207,.068,.452,.009);
    c.turn(k%2?straw:elm,x,y,3.17,[[.131,0],[.143,.026],[.143,h],[.14,h+.022],[0,h+.022]],16);
    c.turn(jade,x,y,3.17,[[.145,h*.74],[.149,h],[.137,h+.024],[0,h+.024]],16);
    c.turn(brass,x,y,3.17,[[.146,h*.74],[.146,h*.777]],16);
  }
  kettle(3.121,1.469,2.438);
  snacks(3.88,1.469,2.406);
  flowers(2.381,1.469,2.719,1.23,m.ceramicCream);
  // Fruit counter with slanted slatted trays, citrus, and tall infusion bottles.
  c.timber(elm,-3.82,1.531,2.461,1.226,.124,.56,.018);
  for(const s of [-1,1]){
    c.timber(trim,-3.82+s*.594,1.608,2.461,.036,.113,.562,.009);
    c.timber(trim,-3.82,1.618,2.461+s*.261,1.193,.061,.032,.008);
  }
  teaTray(room);
  for(let i=0;i<3;i++){
    const x=-2.982+.288*i,h=.352+(1-i%2)*.104;
    c.turn([m.ceramicBlue,m.ceramicCream,jade][i],x,1.47,2.675,[[.093,0],[.107,.027],[.104,h*.59],[.098,h*.7],[.046,h*.81],[.045,h],[.053,h+.016],[.037,h+.024]],20);
    c.turn(elm,x,1.47+h,2.675,[[.036,0],[.036,.064],[0,.064]],12);
    c.turn(straw,x,1.47+h*.244,2.675,[[.108,0],[.107,.076]],20);
  }
  flowers(-5.427,1.718,3.162,1.467,m.ceramicRed);
  // The screen uses a moon gate and a fan of radiating split cane. Keep
  // the vessels absent. An empty physical socket marks each future display.
  c.timber(jade,0,2.305,3.291,6.128,2.642,.247);
  c.timber(jade,0,3.91,3.291,5.716,.766,.213);
  c.timber(trim,0,4.331,3.293,5.865,.136,.328,.019);
  for(let i=-16;i<=16;i++)c.timber(elm,i*.172,2.828,3.141,.036,2.898,.07);
  const cy=2.061;
  function halo(r:number,w:number,mat:Mat,z:number){
    c.lay(mat,new T.TorusGeometry(r,w,7,48,pi),0,cy,z);
    for(const s of [-1,1])c.timber(mat,s*r,cy-.344,z,w*1.975,.689,w*2);
  }
  c.lay(jade,new T.CircleGeometry(2.174,56,0,pi),0,cy,3.092,0,pi);
  c.timber(jade,0,1.744,3.134,4.284,.653,.086);
  for(const [r,w,mat,z] of [[2.155,.054,elm,3.033],[2.081,.018,gold,3.032],[1.397,.013,gold,3.056],
    [1.438,.029,elm,3.046],[.763,.043,elm,3.034]] as const)halo(r,w,mat,z);
  for(let i=1;i<24;i++){
    const a=i*pi/24;
    c.timber(i%4?straw:brass,1.417*Math.cos(a),cy+1.417*Math.sin(a),3.062,1.347,i%4?.018:.049,.032,0,0,0,a);
  }
  placard(c,trim,gold,0,2.937,2.916,2.698,.553,['Góc trưng bày']);
  for(let i=0;i<6;i++){
    const x=(2.5-i)*.613,ht=[.105,.18,.241,.241,.18,.105][i],z=2.348+.023*(i-2.5)**2;
    c.turn(trim,x,1.469,z,[[.178,0],[.178,.023],[.149,.046],[.113,ht*.56],[.143,ht-.029],[.18,ht-.016],[.18,ht],[0,ht]],24);
    c.turn(brass,x,1.469+ht,z,[[.18,-.015],[.182,.002],[.156,.009],[.154,.001]],32);
    c.turn(pillow,x,1.469+ht,z,[[.141,.001],[.141,.006],[0,.006]],24);
    const socket=new T.Group();
    socket.name='CupSlot-0'+(i+1);
    socket.position.set(x,1.475+ht,z);
    socket.rotation.y=pi;
    socket.userData={cupSlot:true,maxRadius:.137};
    room.add(socket);
  }
  c.finish();
  // These parts live under the solid, shadow-casting roof.
  for(const o of room.children)if(o instanceof T.Mesh){
    o.castShadow=false;
    o.name='Phòng trà · '+(o.material.name||'chi tiết');
  }
  room.userData.dining=true;
  room.userData.center=[0,45];
}
