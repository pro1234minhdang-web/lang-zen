import * as T from 'three';
import { Carpenter,tiledSlope } from './exteriors';
import { board,waySign } from './pass';
import { spanZ,spanLevel,wharf,reachHeight } from '../reaches';
import type { LanternSystem } from './lanterns';
import type { StoneKit } from './scans';
import type { SceneMaterials } from './architecture';
import type { WaterBody } from './fluidMesh';

const pi=Math.PI;
// Seven inhabited bays. Bend deck, bench rails, rafters and tile beds by
// the same arch, transforming the normals by the inverse-transpose shear.
export function coveredBridge(scene:T.Scene,m:SceneMaterials,scans:StoneKit,lamps:LanternSystem){
  const group=new T.Group();group.name='Cầu Ngói';group.position.set(-24.5,0,spanZ);
  scene.add(group);
  const c=new Carpenter(group);
  const half=6.895;
  for(let j=0;j<84;j++)c.lay(scans.planks,board(3.65,.139,.1615,j),-half+(j+.5)*half/42,-.069,0,0,pi/2);
  for(let j=0;j<=7;j++){
    const x=(j-3.5)*1.91;
    c.timber(m.woodDark,x,2.868,0,.176,.212,4.1);
    c.timber(m.woodDark,x,3.31,0,.147,.858,.146);
    c.timber(m.wood,x,2.947,0,.12,.15,3.71);
    for(const side of [-1,1]){
      const z=side*1.64;
      c.turn(m.woodRed,x,-.116,z,[[.108,0],[.121,.252],[.111,.391],[.103,2.704],[.143,2.775],[.143,2.934]],12);
      c.turn(m.stoneWarm,x,-.115,z,[[0,0],[.194,0],[.196,.235],[.179,.258],[.146,.29],[.146,.329],[0,.329]],10);
      for(const y of [.305,2.529,2.574])c.turn(m.gold,x,y,z,[[.113,0],[.116,.026]],14);
      c.timber(m.wood,x,3.292,side*.987,.128,.144,2.275,0,side*.419);
      c.timber(m.woodDark,x,2.569,z-side*.252,.116,.133,.87,.009,side*.794);
      c.timber(m.woodRed,x,2.749,z,.418,.125,.498);
      if(j>0&&j<7){
        c.turn(m.woodDark,x,-1.9,z,[[.153,0],[.176,1.85]],10);
        c.turn(m.stoneDark,x,-1.83,z,[[.253,0],[.226,1.274],[.202,1.341],[.154,1.341]],10);
      }
      if(j===0||j===7||j===3||j===4){
        const px=x+((j===0||j===4)?.29:-.29);
        c.timber(m.woodDark,px,2.623,z-side*.144,.108,.135,.58);
        lamps.anchorAt(group,px,spanLevel(px-24.5)+2.566,z-side*.32,
          {scale:j===3||j===4?.63:.54,color:(j===0||j===7)?'gold':'red',glow:true});
      }
      if(j===7)continue;
      const mx=x+.955;
      c.timber(m.woodDark,mx,-.244,z,1.946,.223,.241);
      c.timber(m.woodDark,mx,-.221,z*.54,1.946,.205,.135);
      c.timber(m.woodRed,mx,2.839,z,1.946,.237,.241);
      for(const level of [1.032,.605])c.timber(m.woodRed,mx,level,z,1.91,.099,.126);
      for(let k=0;k<6;k++)c.timber(m.wood,mx+(k-2.5)*.25,.813,z,.072,.384,.077,0,0,0,(k%2?1:-1)*.416);
      // Narrow seats, supported at each bay, outside the clear path.
      c.timber(m.wood,mx,.419,z-side*.176,1.836,.084,.462,.017);
      for(const sign of [-1,1]){
        c.timber(m.woodDark,mx+sign*.68,.222,z-side*.16,.088,.422,.36);
        c.timber(m.woodRed,mx+sign*.681,2.564,z,.114,.664,.14,0,0,0,sign*-.719);
      }
      c.timber(m.woodDark,mx,3.715,0,1.963,.228,.198);
    }
  }
  for(const side of [-1,1]){
    tiledSlope(c,m.roofSlate,m.woodDark,0,3.867,0,14.37,2.246,.994,side<0?pi:0);
    for(let j=0;j<12;j++){
      const x=(j-5.5)*1.197;
      c.timber(m.roofEdgeRed,x,2.856,side*2.229,1.208,.193,.113);
      c.timber(m.gold,x,2.839,side*2.287,1.206,.016,.013);
      if(side===1)c.timber(m.roofEdge,x,3.939,0,1.208,.127,.232);
    }
    const x=side*7.173;
    c.path(m.roofEdgeRed,.121,[[x-side*1.598,3.933,0],[x-side*.71,3.998,0],[x+.031*side,4.207,0],[x+.329*side,4.636,0]],18);
    c.path(m.gold,.034,[[x-side*1.599,4.055,0],[x-side*.71,4.12,0],[x+.081*side,4.326,0],[x+.324*side,4.662,0]],16);
    for(const sign of [-1,1]){
      c.path(m.roofEdgeRed,.092,[[x,3.903,0],[x,3.366,sign*1.141],[x,2.951,sign*2.053],[x,3.024,sign*2.416]],20);
      c.path(m.roofEdgeRed,.085,[[x-side*1.31,2.859,sign*2.211],[x-side*.375,2.897,sign*2.227],[x+side*.265,3.239,sign*2.313]],16);
      c.timber(m.wood,x-side*.279,3.059,sign*.642,.137,.358,.118);
    }
  }
  c.finish();
  for(const o of group.children){
    if(!(o instanceof T.Mesh))continue;
    const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,v=new T.Vector3();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)-24.5;
      p.setY(i,p.getY(i)+spanLevel(x));
      const grade=(spanLevel(x+.012)-spanLevel(x-.012))/.024;
      v.set(n.getX(i)-grade*n.getY(i),n.getY(i),n.getZ(i)).normalize();
      n.setXYZ(i,v.x,v.y,v.z);
    }
  }
  for(const s of [-1,1])waySign(group,m,s*6.83,2.917,0,s*pi/2,2.074,'Cầu Ngói');
}

// Plank-built river boat. The bilge narrows below the waterline, and both
// stems rise into the gunwale. Seats, frames and lashing follow the moulds.
function sampan(m:SceneMaterials,scans:StoneKit){
  const boat=new T.Group();boat.name='Thuyền chở gốm';
  const c=new Carpenter(boat);
  const n=22;
  const P=(u:number,v:number,s:number):[number,number,number]=>[
    s*(.36+.294*Math.pow(v,.78))*(1-.967*Math.abs(u)**2.65),
    -.105+.479*v+.32*Math.abs(u)**3.8,
    2.57*u*(.88+.12*v)];
  const wood=m.wood.clone();wood.side=T.DoubleSide;wood.color.set('#bc8050');
  const lining=m.woodDark.clone();lining.side=T.DoubleSide;
  for(const s of [-1,1]){
    for(let row=0;row<5;row++){
      const v=row/5,g=new T.PlaneGeometry(1,1,n,1),p=g.attributes.position;
      for(let j=0;j<=1;j++)for(let i=0;i<=n;i++){
        const k=j*(n+1)+i,t=i/n;
        const [x,y,z]=P(2*t-1,v+(1-j)*.204,s);
        p.setXYZ(k,x,y,z);g.attributes.uv.setXY(k,t*2.75,(row+.2+j*.86)/5);
      }
      g.computeVertexNormals();c.lay(row===4||row===0?lining:wood,g);
      const rim=Array.from({length:19},(_,j)=>P(j/9-1,v+.2,s));
      c.path(row===4?m.woodRed:m.woodDark,row===4?.049:.011,rim,27);
    }
    for(let j=-3;j<=3;j++){
      const u=j*.218;
      c.path(m.woodDark,.032,[P(u,0,s),P(u,.47,s),P(u,.98,s)],7);
    }
  }
  for(let i=-10;i<=10;i++){
    const [dx,y,z]=P(i/11,.3,1);
    c.lay(scans.planks,board(dx*1.94,.055,.197,i),0,y,z);
  }
  for(const u of [-.723,-.171,.394,.773]){
    const [dx,y,z]=P(u,.727,1);
    c.timber(m.wood,0,y,z,dx*1.98,.071,.29,.012);
  }
  // Cargo basket, fitted jar lids and a paddle across two thwarts.
  for(const s of [-1,1]){
    const z=.34*s+.233;
    c.turn(m.basket,.064,.077,z,[[0,0],[.238,0],[.247,.019],[.311,.269],[.318,.332],[.284,.355],[.206,.307],[0,.257]],24);
    c.turn(s>0?m.ceramicBlue:m.ceramicCream,.064,.344,z,[[0,0],[.204,0],[.236,.087],[.203,.21],[.117,.284],[.106,.364],[.152,.387],[.142,.415],[.108,.424],[.093,.339]],24);
    c.turn(m.wood,.064,.759,z,[[.111,0],[.093,.035],[.048,.047],[.04,.081],[0,.081]],14);
    c.lay(m.straw,new T.TorusGeometry(.307,.018,6,24),.064,.393,z,pi/2);
  }
  c.path(m.bambooPole,.029,[[-.551,.662,-2.11],[-.382,.492,-.71],[-.198,.32,.964]],5);
  c.lay(m.wood,new T.SphereGeometry(1,10,7).scale(.105,.044,.406),-.162,.264,1.224,.133,.116);
  c.finish();return boat;
}

export function landing(scene:T.Scene,m:SceneMaterials,scans:StoneKit,lamps:LanternSystem,river:WaterBody){
  const pier=new T.Group();pier.name='Bến Gốm';scene.add(pier);
  const c=new Carpenter(pier);
  for(let j=0;j<18;j++){
    const x=-30.433+.083+j*.168;
    const y=reachHeight(x,wharf.z);
    const angle=Math.atan((reachHeight(x+.041,wharf.z)-reachHeight(x-.041,wharf.z))/.082);
    c.lay(scans.planks,board(1.919,.105,.163/Math.cos(angle),j),x,y-.052,wharf.z,angle,-pi/2);
  }
  for(let j=0;j<37;j++){
    if(j>=13&&j<=23)continue;
    c.lay(scans.planks,board(1.719,.104,.162,j),-28.029,.461,wharf.z+(j-18)*.166);
  }
  for(const x of [-28.819,-27.289]){
    c.timber(m.woodDark,x,.343,wharf.z,.105,.173,6.23);
    for(const [a,b] of [[32.516,34.346],[34.346,36.633],[36.633,38.43]]){
      if(x< -28&&a===34.346)continue; // leave a boarding gap in the west rail
      c.path(m.basket,.031,[[x,.779,a],[x,.63,(a+b)/2],[x,.779,b]],12);
    }
    for(const z of [32.516,34.346,36.633,38.43]){
      c.turn(m.wood,x,-1,z,[[.127,0],[.122,1.921],[.107,1.962],[0,1.973]],12);
      for(let j=0;j<4;j++)c.lay(m.basket,new T.TorusGeometry(.122,.019,6,14),x,.664+j*.038,z,pi/2);
    }
  }
  for(const z of [32.516,38.43]){
    c.path(m.basket,.031,[[-28.819,.779,z],[-28.054,.659,z],[-27.289,.779,z]],10);
    c.timber(m.woodDark,-28.82,2.031,z,.097,2.463,.097);
    c.timber(m.woodDark,-28.37,3.16,z,1.117,.096,.096);
    c.timber(m.wood,-28.585,2.943,z,.584,.078,.093,0,0,0,.777);
    lamps.anchorAt(pier,-28.012,3.09,z,{scale:.693,color:'red',glow:true});
  }
  c.timber(m.wood,-29.675,1.321,34.377,.107,2.931,.112);
  c.timber(m.wood,-29.675,1.321,36.59,.107,2.931,.112);
  c.timber(m.woodDark,-29.675,2.694,wharf.z,.145,.127,2.749);
  waySign(pier,m,-29.753,2.63,wharf.z,-pi/2,1.754,'Bến Gốm');
  c.finish();
  const boat=sampan(m,scans);scene.add(boat);
  boat.position.set(-26.316,.082,35.27);
  const line=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(-27.289,.781,32.516),new T.Vector3(-26.792,.629,32.675),new T.Vector3(-26.316,.738,32.695)
  ]),13,.017,6),m.basket);
  line.name='Dây neo';pier.add(line);
  return (time:number)=>{
    const z=35.27+.027*Math.sin(.92*time),x=-26.316+.037*Math.sin(.881*time);
    boat.position.set(x,river.heightAt(x,z),z);
    boat.rotation.set(Math.atan2(river.heightAt(x,z-1.97)-river.heightAt(x,z+1.97),3.94),
      .018*Math.sin(time*.641),Math.atan2(river.heightAt(x+.54,z)-river.heightAt(x-.54,z),1.08));
  };
}
