import { offering } from './produce';
import { sprigs } from './trees';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import asset from './joinery.glb?inline';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { paving } from './surfaces';
import type { HouseOptions,SceneMaterials } from './architecture';
import type { LanternSystem } from './lanterns';
import { layout, type Fixture } from '../furnitureBounds';
import { floorLevel,rooms } from '../rooms';

export const parts=new Map<string,THREE.Object3D>();
export const kitReady=new GLTFLoader().loadAsync(asset).then(({scene})=>{
  scene.updateMatrixWorld();
  for(const name of ['Portal','Leaf','Column','Brace','Window','Finial','Chair','Settle','Planter']){
    const node=scene.getObjectByName(name);
    if(!node)throw Error('Missing joinery component '+name);
    parts.set(name,node);
  }
});
const pi=Math.PI;
const block=new THREE.BoxGeometry(),disc=new THREE.CylinderGeometry(1,1,1,24);
const orb=new THREE.SphereGeometry(1,10,7);
const pot=new THREE.LatheGeometry([[0,0],[.56,0],[.7,.07],[.98,.37],[1,.58],[.94,.69],[.61,.81],[.49,.91],[.57,.98],[.55,1],[.42,1],[.36,.92],[.38,.71]].map(([x,y])=>new THREE.Vector2(x,y)),20);
const band=new THREE.TorusGeometry(1,.045,5,20).rotateX(pi/2);
const cup=new THREE.LatheGeometry([[0,0],[.51,0],[.52,.11],[.72,.25],[.98,.84],[1,1],[.91,1],[.68,.37],[0,.24]].map(([x,y])=>new THREE.Vector2(x,y)),14);

type Maps={map:THREE.Texture,normalMap:THREE.Texture};
export function constructionKit(m:SceneMaterials,floor:THREE.Material,books:Maps,cane:Maps){
  const binding=new THREE.MeshStandardMaterial({...books,roughness:.67});
  const woven=new THREE.MeshStandardMaterial({...cane,color:'#dca765',roughness:.72});
  const covers=Array.from({length:8},(_,i)=>{
    const geometry=new RoundedBoxGeometry(1,1,1,1,.075);
    const uv=geometry.attributes.uv;
    for(let k=0;k<uv.count;k++)uv.setX(k,(i+.02+.96*uv.getX(k))/8);
    return geometry;
  });
  const top=new RoundedBoxGeometry(1.72,.085,.91,2,.018);
  const curl=new THREE.TorusGeometry(.128,.014,7,24,Math.PI*1.49).rotateZ(-.245*Math.PI);
  const leg=new THREE.LatheGeometry([[.069,0],[.074,.025],[.054,.062],[.039,.168],[.052,.267],[.047,.288],[.066,.327],[.052,.41],[.046,.51],[.073,.606],[.065,.677]].map(([x,y])=>new THREE.Vector2(x,y)),12);
  const leaf=new THREE.SphereGeometry(1,7,5);

  const finish:Record<string,THREE.Material>={teak:m.woodDark,red:m.woodRed,gold:m.gold,jade:woven,blue:m.roofEdge};

  type Batches=Map<THREE.BufferGeometry,Map<THREE.Material,THREE.Matrix4[]>>;
  const exterior:Batches=new Map();
  const interiors=new Map<THREE.Group,Batches>();
  const fixtureBatches=new WeakMap<THREE.Group,Batches>();
  const dummy=new THREE.Object3D();
  const place=(parent:THREE.Group,geo:THREE.BufferGeometry,mat:THREE.Material,
    x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,roll=0,local?:THREE.Matrix4)=>{
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,roll);
    dummy.updateMatrix();
    parent.updateWorldMatrix(true,false);
    const a=new THREE.Matrix4().multiplyMatrices(parent.matrixWorld,dummy.matrix);
    if(local)a.multiply(local);
    const batches=fixtureBatches.get(parent)??exterior;
    if(!batches.has(geo))batches.set(geo,new Map());
    const entry=batches.get(geo)!;
    if(!entry.has(mat))entry.set(mat,[]);
    entry.get(mat)!.push(a);
  };
  function install(parent:THREE.Group,name:string,x:number,y:number,z:number,sx=1,sy=1,sz=1,angle=0,accent:THREE.Material=m.woodRed){
    parts.get(name)!.traverse(n=>{
      if(n instanceof THREE.Mesh){
        const mat=n.material.name==='red'?accent:finish[n.material.name]??m.wood;
        place(parent,n.geometry,mat,x,y,z,sx,sy,sz,angle,0,n.matrixWorld);
      }
    });
  }
  const profile=(points:number[][],n=16)=>new THREE.LatheGeometry(points.map(([x,y])=>new THREE.Vector2(x,y)),n);
  const bevel=new RoundedBoxGeometry(1,1,1,1,.048);
  const cushion=new RoundedBoxGeometry(1,1,1,2,.16);
  const jar=profile([[0,0],[.66,0],[.67,.08],[.86,.15],[.9,.7],[.88,.76],[.62,.85],[.64,.94],[.73,.96],[.73,1],[.6,1],[.6,.82]]);
  const urn=profile([[0,0],[.54,0],[.5,.05],[.63,.12],[.94,.31],[1,.43],[.98,.54],[.71,.68],[.36,.76],[.33,.89],[.48,.98],[.44,1],[.38,1],[.29,.89],[.3,.74]],24);
  const cake=profile([[0,0],[.88,0],[1,.19],[.97,.84],[.9,1],[0,1]],18);
  const hoop=new THREE.TorusGeometry(1,.052,5,24);
  const fruitBowl=profile([[0,0],[.46,0],[.49,.15],[.81,.46],[1,.96],[.98,1],[.93,.96],[.69,.48],[.45,.28],[0,.21]],18);
  const burner=profile([[0,0],[.92,0],[1,.21],[.91,.79],[.79,.96],[.57,1],[.42,.9],[.37,.81],[0,.8]]);
  const ember=new THREE.MeshStandardMaterial({color:'#ffc971',emissive:'#ff681b',emissiveIntensity:2});
  const castIron=new THREE.MeshStandardMaterial({color:'#545561',roughness:.47,metalness:.42,roughnessMap:m.stone.map,normalMap:m.stone.normalMap, normalScale:new THREE.Vector2(.17,.17)});
  const linen=new THREE.MeshStandardMaterial({...cane,roughness:.91,color:'#edc896'});
  const paper=new THREE.MeshStandardMaterial({map:m.plasterCream.map,color:'#fff1c4',normalMap:m.plasterCream.normalMap,roughness:.94});
  const glaze=[m.ceramicBlue,m.ceramicCream,m.ceramicRed];
  const silk=[m.clothCream,m.clothRed,m.banhGreen,m.panGold,m.ceramicBlue];
  const spindle=new THREE.CylinderGeometry(1,1,1,14).rotateZ(pi/2);
  const sides=[-1,1];
  const sand=new THREE.MeshStandardMaterial({map:m.plasterGold.map,normalMap:m.stoneWarm.normalMap,color:'#ba5431',roughness:.93});
  const pageShape=new THREE.PlaneGeometry(.235,.332,10,2);
  const pagePos=pageShape.attributes.position;
  for(let j=0;j<pagePos.count;j++){
    pagePos.setZ(j,.031*Math.cos(10*pagePos.getX(j)));
  }
  pageShape.rotateX(-pi/2);pageShape.computeVertexNormals();
  const petal=new THREE.SphereGeometry(1,5,3);
  const handle=new THREE.TorusGeometry(1,.083,5,18,pi);
  const paperBack=new THREE.BoxGeometry(1,1,1);
  const lines=paperBack.attributes.uv;
  for(let k=0;k<lines.count;k++)lines.setY(k,lines.getY(k)*.086);
  const plank=m.wood.clone(),clayBrick=m.stoneWarm.clone(),slate=m.stone.clone();
  plank.color.set('#e2be8d');plank.roughness=.63;
  clayBrick.color.set('#d5855f');
  slate.color.set('#cec0b6');
  for(const finish of [plank,clayBrick,slate]){
    finish.vertexColors=true;
    finish.emissiveMap=finish.map;
    finish.emissive.set('#ffcc9e');
    finish.emissiveIntensity=.16;
  }
  const makeHub=(room:THREE.Group,q:Fixture,seed:number,contents:Batches,level:number)=>{
    const {kind,w,d}=q;
    const g=new THREE.Group();
    g.position.set(q.x,q.loft?3.221:level,q.z);g.rotation.y=q.yaw;
    fixtureBatches.set(g,contents);
    room.add(g);
    const box=(x:number,y:number,z:number,a:number,b:number,c:number,mat:THREE.Material=m.woodDark,round=false,angle=0)=>
      place(g,round?bevel:block,mat,x,y,z,a,b,c,angle);
    const round=(x:number,y:number,z:number,r:number,h:number,mat:THREE.Material,geo:THREE.BufferGeometry=disc)=>
      place(g,geo,mat,x,y,z,r,h,r);
    const bar=(x:number,y:number,z:number,r:number,l:number,mat:THREE.Material)=>
      place(g,spindle,mat,x,y,z,l,r,r);
    const pedestal=(x:number,y:number,z:number,r:number,h:number,mat:THREE.Material,shape:THREE.BufferGeometry=pot)=>{
      round(x,y,z,r,h,mat,shape);
      if(mat!==sand)round(x,y+h*.982,z,r*(shape===pot?.57:shape===urn?.45:.728),r*.72,m.gold,band);
    };
    const branch=(x:number,y:number,z:number,s:number,pink:boolean)=>{
      // A crooked stem, secondary twigs, pointed leaves and five-petal buds.
      const stick=(ax:number,ay:number,bx:number,by:number,r:number)=>{
        place(g,disc,m.bark,x+s*(ax+bx)/2,y+s*(ay+by)/2,z,s*r,s*Math.hypot(ax-bx,ay-by),s*r,0,Math.atan2(ax-bx,by-ay));
      };
      stick(0,-.11,.12,.61,.028);stick(.12,.61,-.08,1.15,.022);stick(-.08,1.15,.15,1.55,.014);
      const shoots=[];
      const turn=new THREE.Object3D();
      for(let j=0;j<7;j++){
        const t=j/7,a=j%2?1:-1;
        const rootX=t<.45?.1:t<.79?.1-(t-.45)*.42:-.025;
        const yy=.42+t*.97,xx=a*(.55-.19*t);
        stick(rootX,yy,xx,yy+.26,.012);
        turn.position.set(x+xx*s,y+(yy+.26)*s,z);
        turn.rotation.set(-.86,a*(1.26+.386*Math.sin(j)),.417*a,'YXZ');
        turn.scale.setScalar(s*(.397+.076*Math.cos(j*7.9)));turn.updateMatrix();
        shoots.push({matrix:turn.matrix.clone(),tint:new THREE.Color(1,.92+.076*Math.sin(j),1)});
      }
      sprigs(g,shoots,pink);
    };
    const foot=(x:number,z:number,height:number,size=1)=>{
      place(g,leg,m.wood,x,0,z,size,height/.677,size);
      round(x,height*.078,z,.066*size,.142*size,m.gold,band);
    };
    const table=(height:number,closed=false)=>{
      const a=w/2-.127,b=d/2-.114;
      for(const s of sides){
        for(const k of sides)foot(s*a,k*b,height-.067,Math.min(1.22,height*1.4));
        box(s*a,height*.299,0,.068,.045,b*2,m.wood);
        box(0,height-.143,s*b,w-.164,.134,.068,m.woodDark);
        if(height>.58){
          install(g,'Brace',s*a,height-.086,b,.28,.328,.53,s===1?pi:0);
          box(0,height-.096,s*(d*.5-.023),w-.064,.018,.018,m.gold);
        }
      }
      if(closed){
        box(0,height/2-.017,0,w-.254,height-.169,d-.18,m.woodDark,true);
        for(let i=0;i<4;i++){
          const x=(i-1.5)*(w-.36)/4;
          box(x,height*.47,d/2-.072,(w-.36)/4-.018,height-.245,.062,m.wood,true);
          box(x,height*.47,d/2-.038,(w-.36)/4-.089,height-.314,.028,woven,true);
          round(x,height*.639,d/2-.016,.029,.029,m.gold,orb);
        }
      }
      place(g,top,m.wood,0,height-.041,0,w/1.72,1,d/.91);
    };
    const basket=(x:number,y:number,z:number,r:number,fill:number)=>{
      round(x,y,z,r,r*.6,woven,fruitBowl);
      for(let j=0;j<3;j++)round(x,y+r*(.39+j*.103),z,r*(.865+.067*j),r,m.bambooPole,band);
      offering(g,x,y,z,r,fill);
    };
    const teaSet=(y:number)=>{
      box(0,y+.012,0,.84,.025,.56,m.woodRed,true);
      for(const s of sides){
        round(s*.298,y+.027,.121,.089,.096,m.ceramicCream,cup);
        round(s*.298,y+.108,.121,.074,.005,m.woodRed);
        round(s*.298,y+.032,.121,.112,.018,m.ceramicBlue,fruitBowl);
      }
      pedestal(0,y+.03,-.047,.151,.205,m.ceramicBlue);
      place(g,curl,m.bambooPole,0,y+.235,-.047,1,1,1);
      round(0,y+.235,-.047,.097,.031,m.gold,orb);
      round(0,y+.277,-.047,.021,.021,m.ceramicBlue,orb);
      place(g,disc,m.ceramicBlue,.169,y+.165,-.047,.036,.168,.036,0,-.91);
    };
    const cakes=(x:number,y:number,r:number,tiers:number)=>{
      for(let i=0;i<tiers;i++){
        const v=y+i*.18,rad=r-i*.041;
        round(x,v,.01,rad,.049,m.ceramicCream,fruitBowl);
        round(x,v+.046,.01,rad,.13,m.gold,band);
        for(let j=0;j<6;j++){
          const a=pi*j/3;
          const px=x+.657*rad*Math.cos(a),pz=.01+.657*rad*Math.sin(a);
          round(px,v+.046,pz,rad*.284,.067,i%2?m.banhGreen:m.orange,cake);
          round(px,v+.115,pz,rad*.18,.068,m.banhString,band);
        }
      }
      if(tiers>1)round(x,y+tiers*.095,.01,.019,tiers*.19,m.gold);
    };
    const row=(idx:number,y:number)=>{
      const count=Math.floor((w-.19)/(kind==='library'?.132:kind==='textiles'?.201:.373));
      for(let j=0;j<count;j++){
        const x=(j+.5-count*.5)*(w-.172)/count;
        const k=(j+idx*3+seed)%8,material=glaze[k%3];
        const ht=.252+((k*3)%7)*.024;
        if(kind==='library'){
          const lean=(j===count-1?-.045:0);
          place(g,covers[k],binding,x,y+ht/2,.017,.121,ht,.297,0,lean);
          box(x,y+ht*.133,.169,.106,.012,.008,m.gold);
        }else if(kind==='textiles'){
          const fabric=silk[k%5];
          round(x,y+.199,.021,.092,.398,fabric);
          round(x,y+.198,.021,.094,.29,m.gold,band);
          round(x,y+.401,.021,.027,.023,m.bambooPole);
        }else if(kind==='porcelain'&&(j+idx)%2===0){
          for(let t=0;t<3;t++)round(x,y+t*.074,0,.138,.139,glaze[(j+t)%3],cup);
        }else if(kind==='bakery'){
          for(let t=0;t<2;t++){
            place(g,bevel,silk[(idx+j+t)%3],x,y+t*.181+.089,.027,.312,.163,.268);
            box(x,y+t*.181+.089,.166,.076,.166,.012,m.gold);
          }
        }else if(kind==='staples'||kind==='spices'){
          const r=.13+(j%2)*.016;
          pedestal(x,y,.028,r,ht,idx===1?m.ceramicRed:material,jar);
          round(x,y+ht,.028,r*.78,.036,m.wood);
          box(x,y+ht*.49,.028+.9*r,.13,.109,.015,paper);
          box(x,y+ht*.49,.039+.9*r,.041,.059,.015,m.woodRed);
        }else pedestal(x,y,.014,.128+(j%3)*.013,ht+.035,material,(idx+j)%2===0?pot:urn);
      }
    };
    const shelf=()=>{
      const levels=kind==='spices'?3:4,ht=.262+levels*.506;
      for(const s of sides){
        box(s*(w/2-.063),ht/2,0,.087,ht,d*.936,m.wood,true);
        box(s*(w/2-.063),ht/2,d*.47,.025,ht,.022,m.gold);
      }
      box(0,ht/2,-d*.43,w-.14,ht-.029,.062,m.woodDark);
      for(let t=0;t<=levels;t++){
        const y=.236+t*.506;
        box(0,y,0,w,.065,d,m.wood,true);
        box(0,y,d*.505,w,.012,.013,m.gold);
        if(t<levels)row(t,y+.034);
      }
      box(0,ht+.041,0,w+.044,.079,d+.072,m.woodDark,true);
      for(const s of sides)install(g,'Brace',s*(w/2-.104),ht,d*.47,.237,.22,.41,s===1?pi:0);
      box(0,.111,0,w-.13,.16,d*.858,m.woodDark,true);
    };
    switch(kind){
      case 'staples':case 'porcelain':case 'library':case 'textiles':
      case 'vessels':case 'bakery':case 'spices':
        shelf();break;
      case 'chair':install(g,'Chair',0,0,0);break;
      case 'column':install(g,'Column',0,0,0,1.43,1.54,1.43);break;
      case 'grocer':{
        table(.864,true);
        for(let j=0;j<3;j++)basket(-1.161+j*.719,.866,0,.33,j);
        // Twin pans on a brass balance.
        round(1.07,.907,0,.189,.085,m.woodDark);
        round(1.07,1.206,0,.032,.553,m.gold);
        bar(1.07,1.47,0,.022,.828,m.gold);
        for(const s of sides){
          const x=1.07+s*.356;
          round(x,1.093,0,.154,.073,m.gold,fruitBowl);
          for(const k of sides)place(g,disc,m.gold,x+k*.065,1.314,0,.005,.337,.005,0,k*.395);
        }
        break;
      }
      case 'cakes':
        table(.774,true);
        for(let i=0;i<4;i++)cakes(-1.17+i*.78,.775,.335,2+(i%2));
        break;
      case 'tea':case 'teaLow':{
        const h=kind==='teaLow'?.454:.815;
        table(h);teaSet(h);
        if(w>1.47){pedestal(-.618,h,-.083,.126,.31,m.ceramicCream);branch(-.618,h+.302,-.083,.421,true);}
        break;
      }
      case 'reading':{
        table(.799);
        box(0,.819,0,.83,.031,.552,woven,true);
        for(const s of sides){
          box(s*.128,.852,.052,.251,.034,.351,m.woodRed,true,.041*s);
          place(g,pageShape,paper,s*.118,.871,.052,1,1,1,.037*s);
          for(let j=0;j<6;j++)box(s*.118,.904,.016+j*.028,.136,.003,.005,castIron);
        }
        for(let j=0;j<4;j++){
          const y=.801+j*.075;
          for(const t of [0,.062])box(-.689,y+t+.005,-.024,.409,.012,.32,silk[j],true,j*.084);
          place(g,paperBack,paper,-.689,y+.037,-.022,.383,.053,.294,j*.084);
        }
        round(.746,.804,-.158,.112,.194,m.ceramicCream,cup);
        for(let i=-2;i<=2;i++)place(g,disc,i%2?m.wood:m.bambooPole,.75+i*.034,1.077,-.15,.013,.374,.013,0,-i*.114);
        round(.742,.845,.134,.109,.094,castIron);
        break;
      }
      case 'altar':case 'offering':{
        const grand=kind==='altar',h=grand?1.064:.93;
        table(h,true);
        const width=grand?w*.902:w*.83;
        box(0,h+.095,-d*.21,width,.189,d*.495,m.woodRed,true);
        box(0,h+.205,-d*.21,width+.067,.042,d*.53,m.woodDark,true);
        box(0,h+.226,-d*.21,width+.046,.021,d*.497,m.gold);
        // Back panel with turned pilasters and a nested carved rosette.
        const z=-d*.59,oh=grand?2.48:1.66;
        box(0,h+oh*.52,z,width,oh,.149,m.woodDark,true);
        box(0,h+oh*.52,z+.084,width*.914,oh*.91,.079,m.woodRed,true);
        const rosette=oh*.627;
        install(g,'Window',0,h+.522*oh,z+.144,rosette,rosette,1);
        box(0,h+oh*.994,z,width+.205,.137,.362,m.woodDark,true);
        for(const s of sides){
          install(g,'Column',s*(width*.5-.08),h,z+.15,grand?.76:.42,oh*.328,grand?.79:.49);
          install(g,'Brace',s*(width*.5-.142),h+oh*.97,z+.183, .71,.638,.456,s===1?pi:0);
          const x=width*.332*s;
          const base=h+.241;
          pedestal(x,base,-d*.097,grand?.184:.118,grand?.462:.31,m.ceramicCream,urn);
          branch(x,base+(grand?.438:.296),-d*.097,grand?.729:.424,s===1);
          const cx=width*.188*s;
          round(cx,base+.031,-d*.185,.092,.059,m.gold);
          round(cx,base+.171,-d*.185,.024,.263,m.gold);
          round(cx,base+.308,-d*.185,.077,.052,m.gold);
          round(cx,base+.45,-d*.185,.038,.256,m.clothRed);
          round(cx,base+.612,-d*.185,.024,.055,ember,orb);
          if(grand)basket(s*.861,h+.003,.344,.317,s===1?1:2);
        }
        const r=grand?.266:.158;
        round(0,h+.015,d*.216,r,r*1.01,m.ceramicBlue,fruitBowl);
        round(0,h+.019+r*.85,d*.216,r*.827,.03,sand);
        for(let i=-3;i<=3;i++)place(g,disc,m.bambooPole,i*.034,h+r+.13,d*.216,.005,.334,.005,0,-i*.074);
        break;
      }
      case 'drum':{
        // Glued hardwood staves, stretched hide, pin heads and two beaters.
        for(const s of sides){
          box(s*.48,.662,0,.14,1.324,.137,m.woodDark,true);
          box(s*.48,.08,0,.242,.159,1.282,m.woodDark,true);
          round(s*.48,1.36,0,.116,.109,m.gold,orb);
        }
        box(0,.393,0,1.172,.13,.19,m.woodRed,true);
        const sideways=new THREE.Matrix4().makeRotationX(pi/2);
        place(g,disc,m.woodRed,0,.901,0,.453,.453,.806,0,0,sideways);
        for(const s of sides){
          place(g,disc,linen,0,.901,.416*s,.429,.429,.052,0,0,sideways);
          place(g,hoop,m.gold,0,.901,.436*s,.43,.43,.489);
          place(g,hoop,m.woodDark,0,.901,.32*s,.45,.45,.713);
        }
        for(let k=0;k<22;k++){
          const a=k*pi/11;
          round(.378*Math.cos(a),.901+.378*Math.sin(a),.448,.022,.022,m.gold,orb);
        }
        for(const s of sides)place(g,disc,m.bambooPole,s*.071,.382,.743,.029,.82,.029,0,s*.69);
        break;
      }
      case 'stool':case 'wheel':{
        const isWheel=kind==='wheel',height=isWheel?.633:.467,r=isWheel?.429:.226;
        round(0,.054,0,r*.921,.084,m.woodDark);
        round(0,height*.5,0,.124,height-.1,m.wood);
        for(const s of sides)foot(s*r*.59,0,height-.059,isWheel?1.12:.654);
        round(0,height-.049,0,r,.098,isWheel?m.stoneWarm:woven);
        round(0,height-.048,0,r,.337,m.gold,band);
        if(isWheel){
          round(0,height+.019,0,.315,.042,sand);
          round(0,height+.037,0,.211,.324,sand,jar);
          for(let i=0;i<7;i++)round(0,height+.121+i*.025,0,.19,.113,sand,band);
        }
        break;
      }
      case 'clay':case 'potting':{
        table(.755);
        for(let i=-1;i<2;i++){
          const x=i*.437;
          const r=i===1?.186:.159,h=.371+.071*Math.sin(i*4.31);
          if(kind==='potting'){
            pedestal(x,.757,.028,r,h,sand,jar);
            branch(x,.748+h,.03,.46,i%2===0);
          }else{
            pedestal(x,.757,0,r,h,i===0?m.ceramicBlue:sand,i===1?urn:pot);
          }
        }
        break;
      }
      case 'peach':{
        pedestal(0,.013,0,.371,.81,m.ceramicCream);
        branch(0,.809,0,seed===0?1.34:1.12,true);
        break;
      }
      case 'nursery':{
        for(let j=0;j<3;j++){
          const y=.12+j*.243,z=.347-.35*j;
          box(0,y/2,z,w,y,.344,m.wood,true);
          box(0,y,z,w+.02,.027,.364,m.woodDark);
          for(let k=0;k<4;k++){
            const x=(k-1.5)*.399;
            pedestal(x,y+.012,z,.14,.213,sand,jar);
            for(let t=0;t<5;t++){
              const a=t*2.399;
              const sx=Math.sin(a),sz=Math.cos(a);
              place(g,leaf,m.banhGreen,x+sx*.071,y+.258,z+sz*.071,.044,.123,.036,a,-.622);
              place(g,petal,j%2===0?m.peachPuff:m.peachPuffPale,x+sx*.069,y+.38+k*.016,z+sz*.074,.069,.077,.056);
            }
          }
        }
        break;
      }
      case 'kitchen':{
        const h=.742;
        box(0,h*.5,0,w,h,d,m.stoneDark,true);
        box(0,h-.035,0,w+.075,.097,d+.036,m.stoneWarm,true);
        for(let j=-1;j<2;j++){
          const x=j*.977;
          for(let k=0;k<2;k++)box(x,.311+k*.121,d/2+.013,.627,.174,.031,castIron,true);
          for(let k=0;k<3;k++){
            place(g,disc,m.bark,x+(k-1)*.127,.242,d/2+.078,.069,.069,.397,0,0,new THREE.Matrix4().makeRotationX(pi/2));
            round(x+(k-1)*.127,.303,d/2+.047,.031,.084,ember,orb);
          }
          round(x,h,0,.347,.237,sand,burner);round(x,h+.215,0,.268,.042,ember);
          round(x,h+.236,0,.307,.316,castIron,j===0?jar:fruitBowl);
          for(const s of sides)place(g,handle,castIron,x+s*.308,h+.432,0,.103,.103,.103);
          if(j===0){
            round(x,h+.57,0,.262,.081,castIron,orb);
            round(x,h+.662,0,.067,.042,m.woodDark);
          }else round(x,h+.492,0,.24,.011,j===1?m.orange:m.woodRed);
        }
        bar(0,2.157,-.358,.028,w,m.bambooPole);
        for(const side of sides)box(side*(w/2-.148),2.157,-.469,.052,.056,.292,m.woodDark);
        for(let j=-3;j<=3;j++){
          const x=j*.431;
          const pan=j%2===0;
          place(g,hoop,m.gold,x,2.107,-.358,.064,.074,.069);
          round(x,1.885,-.35,.026,.356,m.woodDark);
          place(g,fruitBowl,pan?castIron:m.wood,x,1.601,-.379,pan?.174:.086,pan?.174:.16,.053,0,0,new THREE.Matrix4().makeRotationX(pi/2));
        }
        break;
      }
      case 'prep':{
        table(.73);basket(-.692,.735,0,.274,1);
        box(.019,.762,.027,.632,.062,.513,m.wood,true);
        for(let i=-1;i<2;i++)bar(.044,.834,.138*i,.056,.301,i<0?m.orange:m.banhGreen);
        round(.698,.776,.057,.118,.071,m.stoneWarm);
        round(.698,.812,.057,.191,.176,m.stoneDark,fruitBowl);
        place(g,disc,m.stone,.732,1.046,.057,.053,.386,.053,0,-.441);
        break;
      }
      case 'sack':{
        for(const s of sides){
          const x=s*w*.245;
          const r=Math.min(w*.224,.311);
          pedestal(x,.012,s*.058,r,.517,woven,jar);
          round(x,.537,s*.058,r*.65,.083,s===1?paper:m.banhGreen,orb);
          for(let j=0;j<7;j++)round(x+r*.428*Math.cos(j),.601,s*.058+r*.428*Math.sin(j),.042,.029,s===1?paper:m.banhGreen,petal);
        }
        break;
      }
      case 'mat':
        place(g,cushion,woven,0,.064,0,w,.128,d);
        place(g,cushion,m.clothRed,0,.105,0,w*.73,.084,d*.73);
        break;
      case 'chest':{
        table(.681,true);
        place(g,bevel,linen,0,.698,0,.624,.033,d*.91);
        pedestal(-.273,.719,0,.141,.259,m.ceramicBlue,jar);
        pedestal(.184,.719,0,.118,.318,m.ceramicCream,urn);
        break;
      }
      case 'bench':case 'divan':case 'bed':{
        const bed=kind==='bed',sofa=kind==='divan';
        table(.399,bed);
        for(const s of sides){
          const x=s*(w/2-.064);
          const h=bed?2.252:.86;
          box(x,h/2,-d/2+.062,.096,h,.09,m.woodDark,true);
          if(bed)box(x,h/2,d/2-.062,.074,h,.074,m.woodDark,true);
          if(sofa||bed)place(g,spindle,m.clothCream,s*(w/2-.264),.628,-.046,.604,.134,.134,pi/2);
        }
        box(0,.774,-d/2+.064,w,.116,.096,m.woodDark,true);
        for(let i=0;i<8;i++)box((i/7-.5)*(w-.35),.573,-d/2+.059,.041,.367,.052,m.wood);
        place(g,cushion,sofa?m.clothRed:woven,0,.468,.036,w-.141,.146,d-.14);
        if(bed){
          place(g,cushion,m.clothRed,.215,.548,.027,1.035,.139,d-.219);
          box(0,2.208,0,w,.079,d,m.wood,true);
          for(const s of sides){
            for(let k=0;k<5;k++){
              round((w/2-.119-k*.076)*s,1.476,d/2-.073,.059,1.496,k%2?m.clothRed:m.woodRed);
            }
            box(s*(w/2-.293),1.253,d/2-.058,.491,.069,.17,m.gold,true);
          }
          box(0,2.143,d/2-.045,w-.042,.194,.1,m.clothRed,true);
          for(let k=0;k<21;k++){
            const x=(k/20-.5)*(w-.152),rise=.04*Math.cos(k*pi*.3);
            place(g,orb,m.clothRed,x,2.111+rise,d/2-.008,.109,.129,.047);
            place(g,orb,m.gold,x,1.995+rise,d/2-.004,.092,.022,.043);
          }
        }
        break;
      }
      case 'loom':{
        for(const s of sides){
          box(s*(w/2-.063),.974,-.136,.1,1.948,.109,m.wood,true);
          box(s*(w/2-.063),.378,.545,.091,.761,.103,m.wood,true);
          box(s*(w/2-.063),.465,-.571,.091,.931,.103,m.wood,true);
          box(s*(w/2-.063),.567,.011,.114,.082,1.421,m.wood,true);
        }
        for(const y of [1.885,1.155,.765])bar(0,y,-.143,.056,w+.048,m.bambooPole);
        bar(0,.714,.556,.097,w+.078,m.woodDark);
        bar(0,.87,-.584,.112,w+.078,m.wood);
        bar(0,.729,.551,.118,w*.682,m.clothRed);
        for(let i=0;i<47;i++){
          const x=(i/46-.5)*(w-.56);
          round(x,1.331,-.145,.007,1.126,silk[i%5]);
          place(g,disc,i%4?m.clothRed:m.panGold,x,.823,.206,.013,.013,.714,0,0,new THREE.Matrix4().makeRotationX(pi/2));
        }
        box(0,1.227,-.061,w-.316,.122,.121,m.wood,true);
        place(g,orb,m.bambooPole,.249,.862,.221,.23,.043,.065,.423);
        break;
      }
      case 'drapes':{
        table(.758);
        for(let i=0;i<5;i++){
          place(g,cushion,silk[i],-.396,.806+i*.102,.024,.827,.108,d-.138,(i-2)*.048);
          box(-.396,.806+i*.102,.356,.112,.097,.018,m.gold);
        }
        pedestal(.493,.761,-.056,.219,.463,m.ceramicBlue,urn);
        break;
      }
    }
    room.remove(g);
  };
  function room(g:THREE.Group,o:HouseOptions,lanterns:LanternSystem){
    const {width:w,depth:d,height:h,wall,grand,seed=0,stories=1}=o;
    const front=d/2,half=w/2,door=o.doorWidth??1.6,dh=o.doorHeight??2.55;
    rooms.push({...o,doorWidth:door});
    g.name=o.sign??'Đình làng';g.userData.building=true;
    const accent=seed%4===2?m.woodDark:seed%4===1?m.wood:m.woodRed;
    const board=(x:number,y:number,z:number,a:number,b:number,c:number,mat:THREE.Material=m.woodDark,angle=0)=>
      place(g,block,mat,x,y,z,a,b,c,angle);
    const windowX=w*.31;
    const radius=grand?.79:.57;
    board(0,h/2,-front+.09,w,h,.18,wall);
    board(0,(h+dh)*.5,front-.09,door,h-dh,.18,wall);
    // Use the door sill as the finished level. A solid bedding layer closes
    // the joints between the individual bevelled boards, tiles or bricks.
    const level=floorLevel(o);
    const timber=[14,18,19,20].includes(seed), brick=[15,16,17].includes(seed);
    const ceramic=!(timber||brick);
    const size=grand?.443:seed===11?.373:.321;
    const material=timber?plank:brick?(seed===15?slate:clayBrick):floor;
    const tileWidth=timber?1.821:brick?.532:size;
    const tileDepth=timber?.213:brick?.259:size;
    const tiles=paving(w-.16,d-.16,Math.round(w/tileWidth),Math.round(d/tileDepth),material,ceramic?'tile':'road');
    tiles.position.y=level-(ceramic?.031:.024);
    if(grand)board(0,.196,0,w-.16,.188,d-.16,m.stoneDark);
    g.add(tiles);
    const fixtures=layout(seed,half,front);
    // Contact shadows follow each floor footprint, including rotated worktables.
    const pos=tiles.geometry.attributes.position,col=tiles.geometry.attributes.color;
    const shadow=fixtures.filter(q=>!q.loft).map(q=>({...q,c:Math.cos(q.yaw),s:Math.sin(q.yaw)}));
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      const edge=Math.min(half-Math.abs(x),front-Math.abs(z));
      let occlusion=.34+.66*THREE.MathUtils.smoothstep(edge,.1,1.09);
      for(const q of shadow){
        const a=x-q.x,b=z-q.z;
        const u=Math.max(0,Math.abs(q.c*a-q.s*b)-q.w*.38);
        const v=Math.max(0,Math.abs(q.s*a+q.c*b)-q.d*.38);
        occlusion*=1-.63*Math.exp(-14*(u*u+v*v));
      }
      col.setXYZ(i,col.getX(i)*occlusion,col.getY(i)*occlusion,col.getZ(i)*occlusion);
    }
    install(g,'Portal',0,0,front+.022,door/1.6,dh/2.55,1,0,accent);
    // The window bays are through-openings. The turned lattice sits forward
    // of the sliding timber screens and a recessed waist panel.
    for(const s of [-1,1]){
      const x=s*windowX;
      board(s*(half-.09),h/2,0,.18,h,d-.36,wall);
      const left=door/2,right=windowX-radius;
      board(s*(left+right)/2,h/2,front-.09,right-left,h,.18,wall);
      board(s*(half+windowX+radius)/2,h/2,front-.09,half-windowX-radius,h,.18,wall);
      board(x,.64,front-.09,2*radius,1.28,.18,wall);
      const high=2.03+radius;
      board(x,(h+high)/2,front-.09,2*radius,h-high,.18,wall);
      for(const t of [-1,1]){
        board(x+t*radius,1.94,front+.037,.079,1.55,.13);
        board(x,2.03+t*radius,front+.037,radius*2+.16,.092,.135);
        for(let k=0;k<4;k++){
          board(x+t*(radius-.06-k*.081),2.03+.38,front-.025,.026,.35-k*.08,.066);
          board(x+t*(radius-.06-k*.081),2.03-.38,front-.025,.026,.35-k*.08,.066);
        }
      }
      install(g,'Window',x,2.03,front+.06,1.91*radius,1.91*radius,1);
      board(x,.699,front+.039,2*radius,.943,.113,accent);
      for(const e of [-1,1]){
        board(x+e*.27,.707,front+.116,.442,.71,.06);
        board(x+e*.27,.707,front+.156,.381,.64,.029,accent);
      }
      install(g,'Column',s*(half-.211),.14,front+.18,1,(h-.31)/3,1,0,accent);
      install(g,'Brace',s*(half-.23),h-.46,front+.184,1,1,1,s>0?pi:0,accent);
      install(g,'Brace',s*(door/2+.19),dh+.25,front+.16,.84,.83,1,s<0?pi:0,accent);
      // Beaded timber rails and deep ceiling joists across the room.
      for(const y of [.291,1.08,h-.44]){
        board(s*(half-.172),y,0,.102,.11,d);
        board(0,y,-front+.173,w,.102,.099);
      }
      const y=stories===2?2.94:h-.53;
      board(s*(half-.362),y,0,.187,.234,d+.39);
      const lampY=Math.min(y-.21,3.13);
      board(s*.241*w,(lampY+y+.056)*.5,-.73,.022,y-lampY+.08,.022);
      board(s*.241*w,y,0,.133,.172,d);
      lanterns.anchorAt(g,s*.241*w,lampY,-.73,{scale:.53,color:seed%2?'gold':'red',glow:true});
      if(stories===2)lanterns.anchorAt(g,s*1.6,5.49,1,{scale:.6,color:'gold'});
    }
    for(let i=0;i<6;i++)board(0,stories===2?2.929:h-.55,(i/5-.5)*(d-.33),w,.148,.144);
    if([13,17,18,19].includes(seed)){
      const x=seed===18?1.003:0, y=seed===13?3.036:seed===19?2.27:2.05;
      const r=seed===13?.39:.771;
      board(x,y,-front+.219,2.21*r,2.21*r,.071,accent);
      board(x,y,-front+.264,2*r,2*r,.045,m.windowGlow);
      install(g,'Window',x,y,-front+.297,1.935*r,1.935*r,1.2);
    }
    // Instance furnishings per address so a distant room can be culled as
    // one unit. Matrices are already in world space, as for the exterior.
    const group=new THREE.Group(), contents:Batches=new Map();
    group.name='furniture';
    group.userData.center=[o.x,o.z];
    interiors.set(group,contents);
    for(const fixture of fixtures)makeHub(g,fixture,seed,contents,level);
    if(grand){
      // A bound crimson runner in the aisle between the pews.
      const strip=(x:number,z:number,y:number,width:number,depth:number,mat:THREE.Material,angle=0)=>
        place(group,block,mat,x,level+y,z,width,.006,depth,angle);
      fixtureBatches.set(group,contents);
      place(group,bevel,m.clothRed,0,level+.014,.517,1.744,.027,5.143);
      for(const side of [-1,1]){
        for(const x of [.733,.792])strip(x*side,.517,.029,.016,5.045,m.gold);
        for(const z of [2.373,2.437])strip(0,.517+z*side,.03,1.591,.016,m.gold);
        for(let k=-21;k<=21;k++)strip(.039*k,.517+2.616*side,.015,.019,.142,woven);
      }
      for(let j=-2;j<=2;j++){
        const z=.517+j*.934;
        strip(0,z,.031,.487,.487,m.gold,pi/4);
        strip(0,z,.035,.418,.418,m.woodRed,pi/4);
        for(const a of [0,pi/3,pi*2/3])place(group,orb,woven,0,level+.04,z,.197,.008,.061,a);
      }
    }
  }
  function emit(parent:THREE.Object3D,batches:Batches){
    for(const [geometry,map] of batches)for(const [mat,list] of map){
      const node=new THREE.InstancedMesh(geometry,mat,list.length);
      list.forEach((matrix,i)=>node.setMatrixAt(i,matrix));
      node.name='Timberwork';node.receiveShadow=true;
      // Furniture already sits in deep shade, the room shell casts the shadow.
      node.castShadow=parent instanceof THREE.Scene;
      if(parent instanceof THREE.Scene&&geometry===leaf){node.userData.coarse='bloom';node.userData.deviation=.014;node.castShadow=false}
      parent.add(node);
    }
    batches.clear();
  }
  function build(scene:THREE.Scene){
    emit(scene,exterior);
    for(const [group,contents] of interiors){
      emit(group,contents);
      scene.add(group);
    }
    interiors.clear();
  }
  return {room,install,build};
}
export type Joinery=ReturnType<typeof constructionKit>;


