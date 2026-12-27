import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { HouseOptions,SceneMaterials } from './architecture';
import type { Joinery } from './joinery';

const PI=Math.PI;
type Material=THREE.Material;
type V=[number,number,number];
type Profile=[number,number][];

// One mesh per finish per property. The individual joints retain their bevels
// and grain direction, and each property can be culled independently.
export class Carpenter {
  private pieces=new Map<Material,THREE.BufferGeometry[]>();
  constructor(private group:THREE.Group){}
  lay(mat:Material,geo:THREE.BufferGeometry,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(!this.pieces.has(mat))this.pieces.set(mat,[]);
    const g=geo.index ? geo.toNonIndexed():geo;
    g.clearGroups();
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')));
    g.translate(x,y,z);
    this.pieces.get(mat)!.push(g);
  }
  timber(mat:Material,x:number,y:number,z:number,w:number,h:number,d:number,round=0,rx=0,ry=0,rz=0){
    const g=round?new RoundedBoxGeometry(w,h,d,1,Math.min(round,w*.3,h*.3,d*.3)):new THREE.BoxGeometry(w,h,d);
    const uv=g.attributes.uv;
    if(w>h*1.2 || d>h*1.2){
      for(let i=0;i<uv.count;i++){
        const u=uv.getX(i),v=uv.getY(i);
        uv.setXY(i,v*Math.min(1,Math.max(h,.16)),u*Math.max(.5,Math.max(w,d)/2.2));
      }
    }
    this.lay(mat,g,x,y,z,rx,ry,rz);
  }
  path(mat:Material,r:number,points:V[],segments=16){
    this.lay(mat,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),segments,r,6));
  }
  turn(mat:Material,x:number,y:number,z:number,profile:Profile,n=14){
    this.lay(mat,new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),n),x,y,z);
  }
  finish(){
    for(const [mat,geos] of this.pieces){
      const mesh=new THREE.Mesh(mergeGeometries(geos,false),mat);
      mesh.name='Architectural detail';mesh.receiveShadow=mesh.castShadow=true;
      this.group.add(mesh);
    }
    this.pieces.clear();
  }
}

// Individual overlapping and cambered rows of clay tiles on a planar slope.
// Ridges are parallel to X in the local frame. Set yaw for transverse gables.
export function tiledSlope(c:Carpenter,mat:Material,substrate:Material,
  x:number,y:number,z:number,w:number,run:number,rise:number,yaw:number){
  const rows=Math.max(2,Math.round(Math.hypot(run,rise)/.227));
  const count=Math.max(4,Math.round(w/.239)),cols=count*4;
  const p:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let j=0;j<rows;j++){
    const start=p.length/3;
    for(let v=0;v<3;v++)for(let k=0;k<=cols;k++){
      const a=Math.sin((k/4+j*.5)*PI)**2;
      const t=(j+[0,.911,1.007][v]+(v===2?.061*a:0))/rows;
      p.push(w*(k/cols-.5),-rise*t+.024*a+[.012,.053,.012][v],run*t);
      uv.push(k/28,1-(j+[.018,.847,.988][v])/8);
      if(k<cols&&v>0){
        const i=start+v*(cols+1)+k,prev=i-cols-1;
        indices.push(prev,i,i+1,prev,i+1,prev+1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  c.lay(mat,geo,x,y,z,0,yaw);
  c.timber(substrate,x+run*.5*Math.sin(yaw),y-rise*.5-.069,z+run*.5*Math.cos(yaw),
    w,.142,Math.hypot(run,rise),0,Math.atan2(rise,run),yaw);
}

function pitched(c:Carpenter,o:HouseOptions,m:SceneMaterials,kit:Joinery,g:THREE.Group,rise:number,ov:number){
  const {width:w,height:h,depth:d,roof,roofEdge:edge,seed}=o;
  const hw=w/2+ov,hd=d/2+ov,crest=h+rise-.25;
  const face=seed===20?m.wood:seed===12?m.plasterCream:o.wall;
  const y=crest-rise*w/(2*hw);
  const shape=new THREE.Shape();
  shape.moveTo(-w/2,-.17);shape.lineTo(w/2,-.17);shape.lineTo(w/2,y-h);
  shape.lineTo(0,crest-h-.026);shape.lineTo(-w/2,y-h);shape.closePath();
  const core=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
  c.lay(face,core,0,h,-d/2);
  const a=Math.atan2(rise,hw),sl=Math.hypot(rise,hw);
  for(const s of [-1,1]){
    tiledSlope(c,roof,m.woodDark,0,crest,0,hd*2,hw,rise,s*PI/2);
    c.timber(edge,s*hw,crest-rise-.046,0,.14,.183,2*hd+.14,.012);
    c.timber(m.woodDark,0,h-.19,s*(hd-.16),w+.79,.17,.216,.012);
    for(const end of [-1,1]){
      c.timber(edge,s*hw/2,crest-rise/2-.043,end*hd,sl+.18,.237,.167,.015,0,0,-s*a);
      c.timber(m.gold,s*hw/2,crest-rise/2-.045,end*(hd+.091),sl+.09,.022,.023,0,0,0,-s*a);
      c.timber(m.woodDark,s*hw/2,crest-rise/2-.205,end*(hd-.141),sl-.212,.111,.117,0,0,0,-s*a);
    }
    c.timber(m.woodDark,0,h-.05,s*d/2,w+.061,.156,.258);
    for(let j=-6;j<=6;j++){
      const x=j*w/14,ht=crest-h-.118-rise*Math.abs(x)/hw;
      if(ht>.08)c.timber(seed===14?m.plasterGold:m.woodDark,x,h+ht*.5,s*(d/2+.047),.065,ht,.101);
    }
    for(let j=-6;j<=6;j++){
      const z=j*(hd-.16)/6;
      c.timber(m.woodRed,s*(hw-ov*.591),crest-rise+ov*.58*rise/hw-.158,z,ov*1.27,.114,.12,0,0,0,-s*a);
    }
    if(seed===14||seed===20){
      const mid=h+rise*.354;
      c.lay(m.woodDark,new THREE.CylinderGeometry(.632,.632,.091,32),0,mid,s*(d/2+.119),PI/2);
      c.lay(m.windowGlow,new THREE.CircleGeometry(.535,32),0,mid,s*(d/2+.167),0,s===1?0:PI);
      kit.install(g,'Window',0,mid,s*(d/2+.182),1.09,1.09,1.1,s===1?0:PI);
    }
    if(seed!==15)kit.install(g,'Finial',0,crest+.09,s*hd,.74,.73,.7,-s*PI/2);
    c.timber(m.wood,s*(w/2-.23),h-.25,0,.224,.228,d+1.26*ov);
    c.path(m.gold,.014,[[s*(w/2-.23),h-.16,hd-.1],[s*(w/2-.23),h-.08,hd-.1],[s*(w/2-.23),y+.018,hd-.1]]);
  }
  c.lay(edge,new THREE.CylinderGeometry(.145,.145,hd*2+.36,12),0,crest+.04,0,PI/2);
  for(let i=-8;i<=8;i++)c.lay(m.roofEdgeRed,new THREE.TorusGeometry(.146,.018,4,12),0,crest+.04,i*hd/8);
}

function awning(c:Carpenter,o:HouseOptions,m:SceneMaterials,w:number,center:number,y:number,run:number){
  const d=o.depth/2;
  const rise=.375;
  tiledSlope(c,o.roof,m.woodDark,center,y,d-.028,w,run,rise,0);
  c.timber(o.roofEdge,center,y-rise-.061,d+run-.039,w+.127,.154,.158,.011);
  c.timber(m.gold,center,y-rise-.064,d+run+.043,w+.091,.017,.016);
  for(const s of [-1,1]){
    const x=center+s*(w/2-.174);
    c.path(m.wood,.056,[[x,y-.85,d+.026],[x,y-.609,d+.448*run],[x,y-rise-.1,d+run-.11]],10);
    c.timber(m.woodDark,x,y-rise*.5-.121,d+run*.5,.128,.133,Math.hypot(run,rise),0,Math.atan2(rise,run));
  }
}

// A distinct fired brick flue on the pottery shop and a narrower kitchen stack.
function chimney(c:Carpenter,o:HouseOptions,m:SceneMaterials,top:number,kiln:boolean){
  const x=o.width*(kiln?.298:-.293),z=kiln?.26:-.61;
  const rows=kiln?22:17,r=kiln?.487:.319;
  c.turn(m.earth,x,top-rows*.134,z,[[r*.89,0],[r*.653,rows*.134],[0,rows*.134]],12);
  for(let j=0;j<rows;j++)for(let i=0;i<10;i++){
    const a=(i+j*.5)*PI/5;
    const rad=r*(1-.256*j/rows+.076*Number(j===rows-3||j===rows-1));
    c.timber([m.plasterRose,m.woodRed,m.earth,m.plasterRose][(i*7+j*3)%4],x+rad*Math.sin(a),top-(rows-j-.5)*.134,z+rad*Math.cos(a),
    rad*.64,.129,.147,0,0,a);
  }
  c.turn(m.roofEdgeRed,x,top,z,[[r*.91,-.056],[r*.98,0],[r*.98,.076],[r*.586,.076],[r*.59,-.023],[0,-.023]],18);
}

function cloth(c:Carpenter,mat:Material,x:number,y:number,z:number,w:number,h:number,reach:number,scallops:number){
  const n=scallops*8;
  const geo=new THREE.PlaneGeometry(w,h,n,9),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=i%(n+1)/n,v=Math.floor(i/(n+1))/9;
    const wave=PI*u*scallops;
    const scallop=Math.abs(Math.sin(wave));
    pos.setXYZ(i,w*(u-.5),-h*v-.11*scallop*v**8-.036*Math.sin(PI*v),
      reach*(v<.75?v/.75:1)+.022*Math.cos(2*wave)+.012*Math.cos(4*wave+2*v));
  }
  geo.computeVertexNormals();c.lay(mat,geo,x,y,z);
}

export const elevations:Record<number,[number,number,number]> = {
  // ridge height, eave projection and corner lift
  11:[1.77,.81,.186],12:[2.04,.71,0],13:[2.306,.87,.301],14:[2.51,.694,0],
  15:[1.73,.651,0],16:[1.996,.715,.122],17:[1.716,.904,.261],18:[2.22,.91,.38],
  19:[1.679,.762,.137],20:[2.183,.812,0],22:[1.765,.958,.083],
};
export const endGable=(id:number)=>[12,14,15,20].includes(id);

export function frontage(g:THREE.Group,o:HouseOptions,m:SceneMaterials,kit:Joinery,rise:number,ov:number){
  const c=new Carpenter(g);
  const {width:w,depth:d,height:h,seed:id=0,roofEdge:edge}=o;
  const face=d*.5,hw=w*.5,wx=w*.31;
  if(endGable(id))pitched(c,o,m,kit,g,rise,ov);
  if(id===15||id===16)chimney(c,o,m,h+rise+.41,id===16);
  if(id===22){
    awning(c,o,m,w+.17,0,3.194,1.02);
    for(const side of [-1,1]){
      const x=side*(hw-.27);
      c.timber(m.woodDark,x,1.527,face+.619,.145,3.034,.145,.016);
      c.turn(m.stoneDark,x,.01,face+.619,[[0,0],[.21,0],[.197,.146],[.119,.24],[.13,.32],[0,.32]],12);
      c.timber(m.wood,x,2.757,face+.306,.112,.134,.85,.017,-.4);
    }
  }
  if(id===11){
    const clothMat=m.clothRed.clone();clothMat.side=THREE.DoubleSide;
    const white=m.clothCream.clone();white.side=THREE.DoubleSide;
    for(let j=-7;j<=7;j++){
      const step=(w-.426)/15;
      cloth(c,j%2?clothMat:white,j*step,3.267,face+.16,step+.002,.521,.93,1);
    }
    c.timber(m.woodDark,0,2.853,face+1.077,w-.32,.064,.09);
    for(const side of [-1,1])c.path(m.wood,.037,[[side*(hw-.26),2.321,face+.21],[side*(hw-.26),2.832,face+1.066]],3);
  }
  if(id===12||id===16||id===18)awning(c,o,m,w+.235,0,id===12?3.335:3.47,1.05);
  if(id===14||id===15)for(const s of [-1,1])awning(c,o,m,1.738,s*wx,3.207,.827);
  if(id===20)awning(c,o,m,2.841,0,3.449,.8);
  if(id===19)awning(c,o,m,w+.183,0,3.499,.931);
  for(const side of [-1,1]){
    const x=side*wx;
    const mat=id===14||id===15?m.plasterGold:m.wood;
    // Paneled side and rear elevations, plinth and reveals around the beams.
    c.timber(m.stoneWarm,side*(hw+.032),.304,0,.086,.303,d);
    c.timber(m.woodDark,side*(hw+.031),h-.55,0,.095,.13,d+.14);
    for(const end of [-1,1]){
      c.timber(mat,side*(hw+.043),h*.5,end*(face-.152),.124,h-.434,.207,.013);
      c.timber(m.woodDark,side*(hw+.046),1,end*(face-.152),.148,.082,.247);
      c.timber(m.woodDark,side*(hw+.046),h-1,end*(face-.152),.148,.082,.247);
      if(end===1)c.timber(m.woodDark,x,1.28,face+.17,1.371,.116,.193,.015);
      if(end===1)c.timber(m.woodDark,x,2.712,face+.109,1.407,.118,.183,.012);
      c.timber(mat,x+end*.646,1.527,face+.084,.106,2.359,.145,.012);
    }
    // Two-storey shopfront. Pierced curved fanlights and turned balusters.
    if(o.stories===2){
      c.timber(m.woodDark,side*.164*w,4.621,face+.143,.134,2.409,.19);
      for(let i=0;i<=12;i++){
        const a=PI*i/12;
        c.path(m.wood,.013,[[x,5.112,face+.173],[x+.572*Math.cos(a),5.112+.413*Math.sin(a),face+.173]],2);
      }
      c.path(m.woodDark,.044,Array.from({length:15},(_,i)=>[x+.582*Math.cos(PI*i/14),5.118+.416*Math.sin(PI*i/14),face+.181] as V));
      c.timber(m.woodDark,x,5.124,face+.161,1.298,.085,.132);
      for(let i=0;i<12;i++)c.turn(id===12?m.plasterCream:m.wood,side*(i+.5)*w*.415/12,3.492,face+.692,
        [[.049,0],[.051,.046],[.024,.104],[.046,.208],[.027,.36],[.029,.414],[.046,.446],[.046,.49]],8);
      if(side===1)c.timber(m.gold,0,3.499,face+.742,w*.83,.023,.022);
    }
    if(id===13||id===18||id===19||id===17){
      kit.install(g,'Column',side*(hw-.188),.14,face+.759,.776,(h-.582)/3,.776,0,m.woodDark);
      kit.install(g,'Brace',side*(hw-.217),h-.484,face+.734,.906,.814,.882,side>0?PI:0,m.woodDark);
      c.timber(m.woodDark,side*(hw-.19),h-.481,face+.404,.189,.174,.94,.012);
      for(let j=0;j<8;j++)c.timber(j%2?m.wood:m.woodDark,side*(hw+.021),1.99,1.16+j*.131,.039,3.03,.125);
    }
    if(id===13||id===19){
      const z=face+.206;
      for(const e of [-1,1]){
        const px=x+e*.778;
        const yaw=e*.741;
        for(let j=0;j<13;j++)c.timber(m.wood,px,1.354+.093*j,z,.273,.086,.038,0,.42,yaw);
        for(const t of [-1,1])c.timber(m.woodDark,px+.124*t*Math.cos(yaw),1.914,z-.124*t*Math.sin(yaw),.037,1.293,.054,0,0,yaw);
      }
    }
    if(id===17){
      c.timber(m.woodDark,x,3.138,face+.513,2.009,.101,1.035);
      for(let i=0;i<9;i++)c.timber(m.bambooPole,x-.876+i*.219,3.224,face+.593,.067,.084,1.302);
      for(let i=0;i<5;i++){
        const a=i+.1*side;
        const u=x+.372*i-.779;
        for(let j=0;j<10;j++){
          const y=3.158-.071*j*(1+.22*Math.sin(a)),tx=u+.067*Math.sin(a+j*.76),z=face+1.048+.067*Math.cos(j+u);
          c.lay(m.leafBamboo,new THREE.SphereGeometry(1,6,4).scale(.118,.059,.029),tx,y,z,.26,0,Math.cos(j*7)*.9);
          if(j%2===0)c.lay(m.peachPuff,new THREE.SphereGeometry(.066,7,5),tx,y,z+.039);
        }
      }
    }
    if(id===20||id===18){
      const silk=id===20?m.clothRed.clone():m.straw.clone();
      silk.side=THREE.DoubleSide;
      c.timber(m.woodDark,x,2.742,face+.224,1.487,.081,.085,.01);
      if(id===20){
        for(const s of [-1,1])cloth(c,s>0?silk:m.clothCream,x+s*.507,2.74,face+.244,.339,1.276,.11,2);
      }else{
        cloth(c,silk,x,2.739,face+.231,1.351,.286,.074,9);
        for(let j=0;j<8;j++)c.timber(m.bambooPole,x,2.72-.04*j,face+.363,1.38,.017,.019);
      }
    }
    if(id===14){
      // Fluted ochre piers and limestone capitals on the reading room.
      for(let j=-3;j<=3;j++)c.timber(m.plasterCream,side*(hw-.184)+j*.053,1.973,face+.369,.046,3.046,.062,.013);
      for(let j=0;j<4;j++)for(const k of [-1,1])c.timber(mat,side*(hw-.184),1.973+k*(1.519+.067*j),face+.295,.485+.056*j,.064,.299,.012);
    }
    const bands=id===16?m.ceramicCream:id===14?m.plasterCream:edge;
    for(let j=0;j<w*.6;j++){
      const px=(j+.5)*w*.5/Math.ceil(w*.6);
      c.timber(bands,side*px,.279,-face-.069,w*.5/Math.ceil(w*.6)-.018,.272,.14,.013);
    }
    c.timber(m.woodDark,x,h-.665,-face-.066,.13,.373,.106);
    c.timber(m.woodDark,x,h*.495,-face-.089,.148,h-.52,.12,.013);
    // Rear-facing ventilation slats between continuous rails.
    c.timber(m.woodDark,side*hw*.49,2.268,-face-.054,1.556,.913,.084);
    for(let j=0;j<11;j++)c.timber(mat,side*hw*.49,1.88+j*.074,-face-.137,1.478,.071,.09,0,-.36);
    c.timber(edge,side*hw*.49,2.799,-face-.154,1.756,.103,.347,.01);
  }
  c.finish();
}

