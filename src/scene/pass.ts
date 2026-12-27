import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Carpenter,tiledSlope } from './exteriors';
import { bell,stairRise } from '../reaches';
import { hillside } from '../travel';
import { landHeight } from '../land';
import { ferns } from './undergrowth';
import { mulberry32,TAU } from './assets';
import type { StoneKit } from './scans';
import type { SceneMaterials } from './architecture';
import type { LanternSystem } from './lanterns';

const pi=Math.PI;
// The scan shows eleven planks in 1.8 m. Each board takes one strip of the
// survey, preserving its grain direction over a rounded edge and end grain.
export function board(width:number,thick:number,depth:number,index:number){
  const geo=new RoundedBoxGeometry(width,thick,depth,1,.009);
  const uv=geo.attributes.uv,p=geo.attributes.position;
  const strip=((index%11)+11)%11;
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/1.8+.193*index,
    (strip+.52-.441*p.getZ(i)/(depth/2)+p.getY(i)*.33)/11);
  return geo;
}

// Extruded timber and brass framing with painted lettering on its face.
export function waySign(root:T.Group,m:SceneMaterials,x:number,y:number,z:number,yaw:number,w:number,label:string,detail=''){
  const group=new T.Group();group.position.set(x,y,z);group.rotation.y=yaw;
  group.name=label;root.add(group);
  const h=detail?.552:.396;
  const c=new Carpenter(group);
  c.timber(m.woodDark,0,0,0,w,h,.111,.024);
  for(const side of [-1,1]){
    c.timber(m.gold,0,side*(h/2-.033),.061,w-.048,.017,.015);
    c.timber(m.gold,side*(w/2-.035),0,.061,.017,h-.048,.015);
  }
  c.finish();
  const card=document.createElement('canvas');card.width=768;card.height=Math.round(768*h/w);
  const ctx=card.getContext('2d')!;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#ffdf97';ctx.font='bold '+Math.round(card.height*(detail?.39:.59))+'px "Cormorant Garamond",serif';
  ctx.fillText(label,384,card.height*(detail?.34:.495),677);
  if(detail){
    ctx.fillStyle='#fff2cf';ctx.font='600 '+Math.round(card.height*.19)+'px "Be Vietnam Pro",sans-serif';
    ctx.fillText(detail,384,card.height*.724,646);
  }
  const t=new T.CanvasTexture(card);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
  const mat=new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false});
  mat.addEventListener('dispose',()=>t.dispose());
  const ink=new T.Mesh(new T.PlaneGeometry(w-.06,h-.04),mat);
  ink.position.z=.06;group.add(ink);
}

export function mountainPass(scene:T.Scene,m:SceneMaterials,lamps:LanternSystem,scans:StoneKit){
  const group=new T.Group();group.name='Đèo Mây';scene.add(group);
  const r=mulberry32(651);
  const c=new Carpenter(group);
  const plants:[number,number,number,number][]=[];
  const slope=new T.PlaneGeometry(1,1,75,49),pos=slope.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=70+pos.getX(i)*19,z=-2-pos.getY(i)*20;
    const offset=Math.max(0,Math.abs(z+2)-(x>69?2.63:1.73));
    const shoulder=Math.min(1,offset/8.7),lip=T.MathUtils.smoothstep(x,75.4,79.2);
    const erosion=.185*Math.sin(x*2.1+z)+.39*Math.sin(x*5.16-2.42*z);
    const fade=T.MathUtils.smoothstep(x,60.5,62.54);
    const y=stairRise(x)*(1-shoulder*shoulder)*(1-lip)*(.89+.11*fade)-.16+shoulder*(erosion-.64);
    pos.setXYZ(i,x,y,z);
    slope.attributes.uv.setXY(i,x/3,(z-y*.6)/3);
  }
  slope.computeVertexNormals();
  const foot=new T.Mesh(slope,m.stoneDark);foot.receiveShadow=true;group.add(foot);
  // Limestone sleepers keep a continuous slope for the player's gait.
  const nosing=new T.MeshStandardMaterial({color:'#b6a691',roughness:.88,emissive:'#21304b',emissiveIntensity:.32});
  for(let i=0;i<26;i++){
    const x=62.443+(i+.5)*.298,h=stairRise(x),w=2.78+r()*.079;
    const g=new RoundedBoxGeometry(.313,.299,w,1,.018);
    const p=g.attributes.position;
    for(let k=0;k<p.count;k++)g.attributes.uv.setXY(k,(p.getX(k)+x+p.getY(k))/3,(-p.getZ(k)+i*.035)/3);
    c.lay(scans.scree,g,x,h-.148,-2);
    c.timber(nosing,x-.154,h-.024,-2,.018,.044,w-.139);
    const sign=i%2?1:-1;
    plants.push([x,h-.164,-2+sign*(1.483+.18*r()),.64+.53*r()]);
    for(const sign of [-1,1]){
      const z=-2+sign*1.34;
      if(i%5===0){
        c.turn(m.woodDark,x,h,z,[[0,-.36],[.085,-.36],[.079,.92],[.116,.94],[.12,1],[.036,1.08],[0,1.1]],8);
        c.turn(m.gold,x,h+.87,z,[[.085,0],[.089,.035]],9);
      }
      if(i%5===0&&i<25){
        const end=x+1.49;
        for(const lift of [.375,.81])c.path(m.basket,.032,[[x,h+lift,z],[x+.745,stairRise(x+.745)+lift-.111,z],[end,stairRise(end)+lift,z]],10);
      }
    }
  }
  for(let i=0;i<44;i++){
    const x=62.5+r()*13.31,sgn=i%2?1:-1,dist=(x>69.15?3.56:2.37)+r()*2.8;
    const scale=.33+r()*.67;
    const edge=dist-(x>69.15?2.61:1.73);
    const lip=T.MathUtils.smoothstep(x,75.4,79.2);
    const base=stairRise(x)*(1-edge*edge/75.69)*(1-lip)-.71-.11*edge;
    if(sgn<0&&x>69.67&&x<73.44)continue;
    scans.rock(i,x,base,-2+sgn*dist,scale,.73+1.51*r(),scale*.74,TAU*r(),.21*r()-.1);
  }
  for(let j=0;j<14;j++){
    const side=j%2?1:-1,x=36+.82*j*1.59;
    const z=-2+side*(2.95+r()*.71),h=Math.max(landHeight(x,z),hillside(x,z));
    scans.rock(7+j,x,h-.39,z,.354+r()*.48,.587+r()*.93,.519,TAU*r(),.08);
  }
  for(let i=0;i<34;i++){
    const x=35.56+r()*19.42,h=7.1*T.MathUtils.smoothstep(x,35,58);
    plants.push([x,h-.133,-2+(i%2?-1:1)*(1.67+r()*.34),.63+.49*r()]);
  }
  ferns(group,plants);
  const y=stairRise(74);
  for(let i=0;i<29;i++)c.lay(scans.planks,board(5.57,.164,.164,i),72.904,y-.082,-4.34+i*.167);
  for(const sign of [-1,1]){
    const z=-2+sign*2.25;
    for(const x of [70.23,72.8,75.53])c.timber(m.woodDark,x,y+.166,z,.152,1.69,.15,.011);
    for(const h of [.43,.925])c.timber(m.woodRed,sign<0?74.141:72.89,y+h,z,sign<0?2.832:5.51,.081,.081,.01);
    for(const x of [63.1,69.4,75.53]){
      const py=stairRise(x);
      const pz=x<71?-2+sign*1.55:z;
      c.timber(m.woodDark,x,py+1.09,pz,.13,3.22,.13,.01);
      c.timber(m.wood,x,py+2.53,pz-sign*.22,.1,.087,.67);
      lamps.anchorAt(group,x,py+2.48,pz-sign*.46,{scale:.49,color:'gold',glow:true});
    }
  }
  for(const dy of [.43,.925])c.timber(m.woodRed,75.53,y+dy,-2,.088,.081,4.5,.008);
  // Twin forked posts, stepped collars and a short double-pitched tiled roof.
  const x=bell.x,z=bell.z;
  for(const side of [-1,1]){
    const pz=z+1.22*side;
    c.turn(m.stone,x,y,pz,[[0,0],[.32,0],[.29,.11],[.205,.18],[.209,.265],[.217,.289],[0,.289]],12);
    c.turn(m.woodRed,x,y,pz,[[.151,.21],[.15,2.68],[.178,2.796],[.168,3.015]],16);
    for(const h of [.315,.412,2.58,2.67])c.turn(m.gold,x,y+h,pz,[[.153,0],[.153,.028]],16);
    c.timber(m.woodDark,x,y+2.904,pz,2.11,.162,.233,.018);
    c.timber(m.wood,x,y+3.19,pz,.162,.583,.206,.021);
    for(const dir of [-1,1]){
      c.timber(m.wood,x+.395*dir,y+2.648,pz,.98,.135,.121,.009,0,0,.554*dir);
      c.timber(m.woodDark,x+.52*dir,y+3.226,pz,1.449,.132,.22,.009,0,0,-.464*dir);
    }
    tiledSlope(c,m.roofRed,m.woodDark,x,y+3.671,z,3.99,1.214,.639,side*pi/2);
    c.timber(m.roofEdgeRed,x+side*1.21,y+3.01,z,.134,.199,4.1,.016);
    c.path(m.roofEdgeRed,.112,[[x,y+3.697,z+side*1.61],[x,y+3.752,z+side*2.07],[x,y+3.95,z+side*2.245]]);
  }
  c.timber(m.woodDark,x,y+3.584,z,.28,.214,4.04,.023);
  c.timber(m.woodDark,x,y+2.83,z,.244,.244,3.43,.025);
  c.timber(m.wood,x+.1,y+.458,-3.88,2.39,.119,.48,.022);
  for(const dx of [-.97,.97])c.timber(m.woodDark,x+dx,y+.219,-3.88,.154,.418,.405);
  waySign(group,m,x-.166,y+2.892,z,-pi/2,1.78,'Đèo Mây');
  c.finish();
  const bronze=new T.MeshStandardMaterial({color:'#8a6236',metalness:.56,roughness:.41,normalMap:m.stone.normalMap,normalScale:new T.Vector2(.11,.11),roughnessMap:m.stone.map});
  const swing=new T.Group();swing.name='Chuông mây';swing.position.set(x,y+2.69,z);group.add(swing);
  const b=new Carpenter(swing);
  b.lay(m.gold,new T.TorusGeometry(.135,.039,7,23),0,-.092,0,0,pi/2);
  b.lay(bronze,new T.TorusGeometry(.146,.044,7,23),0,.093,0);
  b.turn(m.gold,0,-.25,0,[[.065,-.013],[.077,.032],[.055,.095],[.035,.149]],13);
  // The flared lip turns back up on itself. Looking underneath reveals the
  // inner wall and a suspended clapper, not a black cap across the opening.
  b.turn(bronze,0,-1.749,0,[[0,1.59],[.11,1.562],[.101,1.495],[.219,1.454],[.367,1.372],
    [.441,1.233],[.473,.981],[.505,.399],[.572,.165],[.663,.054],[.665,.012],[.589,0],[.512,.124],
    [.444,.415],[.398,1.101],[.312,1.302],[.181,1.379],[0,1.39]],44);
  for(const [h,rad] of [[.088,.637],[.159,.584],[.37,.52],[.406,.512],[.44,.511],[.92,.478],[1.165,.461],[1.194,.458],[1.341,.392]]){
    b.lay(m.gold,new T.TorusGeometry(rad,.012,6,44),0,-1.749+h,0,pi/2);
  }
  for(let i=0;i<8;i++){
    const a=i*pi/4;
    b.path(bronze,.018,[.45,.759,1.03,1.169].map((n,j)=>{
      const radius=[.501,.481,.466,.45][j];
      return [Math.sin(a)*radius,n-1.75,Math.cos(a)*radius];
    }));
    for(let k=0;k<3;k++){
      const ang=a+.39,h=-1.171+.134*k,rad=.503-.01*k;
      b.lay(k===1?m.gold:bronze,new T.SphereGeometry(k===1?.058:.032,9,6),rad*Math.sin(ang),h,rad*Math.cos(ang));
    }
  }
  b.turn(m.woodDark,0,-1.732,0,[[.034,.688],[.031,.119],[.095,.032],[.089,-.033],[.034,-.094],[.026,-.242]],12);
  b.finish();
  return swing;
}
