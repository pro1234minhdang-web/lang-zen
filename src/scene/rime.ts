import * as T from 'three';
import {mulberry32,TAU} from './assets';
import {Herbarium as Shape,radial,V,up} from './botanicalMesh';
import {bedLevels,type Planting} from './botany';
import {groveBark} from './gardenAssets';
import {leafLight,layer} from './lookdev';

const {sin,cos,min,max,PI}=Math;
const pineTint=new T.Color('#526e58'),fresh=new T.Color('#89af89'),ice=new T.Color('#d6e5ea');
const gum=new T.Color('#814829'),scales=new T.Color('#c98951');
const light=new T.Color('#cfb7a2');
function spray(lod:number){
  const g=new Shape(),near=!lod,mid=lod===1;
  const stem=(t:number)=>new V(.063*sin(t*4),.166*t*t,.839*t);
  if(near)g.bough([stem(0),stem(.4),stem(.82),stem(1)],[.013,.011,.007,.003],4,gum,0,1,2);
  const rng=mulberry32(13065);
  for(let i=0;i<32;i++){
    const t=.063+.925*((i+.31)/32)**.729;
    const at=stem(t),a=i*2.39996+rng()*.121;
    const len=.192+rng()*.139+.146*t;
    const elevation=.14+sin(a)*.297+.166*t;
    if(mid&&i%2||lod===2&&i%4)continue;
    // Small fascicles curve outwards from a woody axis. Light frost settles
    // on upper needles and the long inky lower sprays stay visible below.
    const tint=pineTint.clone().lerp(fresh,.387*t+.239).lerp(ice,max(0,sin(a))**4*.723);
    for(let k=0;k<(near?3:mid?2:1);k++){
      const c=a+(k-1)*.213;
      const d=new V(.723*cos(c),elevation+sin(c)*.484,.648+.116*sin(17*t)+.071*k);
      const n=g.index;
      const width=(near?.011:mid?.023:.057)*(.65+.4*t);
      const side=new V(-sin(c),cos(c),.18*sin(t*8));
      g.vertex(at,tint,.5,0,.427);
      if(near){
        for(const f of [.323,.68]){
          const bend=at.clone().addScaledVector(d,f*len).addScaledVector(up,len*.231*sin(PI*f));
          g.vertex(bend.clone().addScaledVector(side,-width),tint,0,f,.63+.56*f);
          g.vertex(bend.addScaledVector(side,width),tint,1,f,.834+.504*f);
        }
        g.vertex(at.clone().addScaledVector(d,len),tint,.5,1,1.32);
        g.faces.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4,n+3,n+5,n+4);
      }else{
        const bend=at.clone().addScaledVector(d,len*.47).addScaledVector(up,len*.106);
        g.vertex(bend.clone().addScaledVector(side,-width),tint,0,.47,1.07);
        g.vertex(bend.addScaledVector(side,width),tint,1,.47,.889);
        g.vertex(at.clone().addScaledVector(d,len),tint,.5,1,1.19);
        g.faces.push(n,n+1,n+2,n+1,n+3,n+2);
      }
    }
  }
  return g.finish();
}

function cone(g:Shape,base:T.Vector3){
  const centre=(t:number)=>base.clone().addScaledVector(up,-.17*t).addScaledVector(radial(1.11),.021*t);
  g.limb([centre(0),centre(.27),centre(.717),centre(1)],[.014,.046,.039,.006],7,gum);
  for(let j=0;j<24;j++){
    const a=j*2.39996,t=.085+j*.031,n=g.index;
    const d=radial(a),s=radial(a+PI/2),b=centre(t);
    const p=b.clone().addScaledVector(d,.043+.017*sin(PI*t)).addScaledVector(up,-.023);
    g.vertex(b,gum);
    g.vertex(p.clone().addScaledVector(s,.022),scales);
    g.vertex(p.clone().addScaledVector(up,-.019).addScaledVector(d,.009),scales,.5,.5,1.1);
    g.vertex(p.clone().addScaledVector(s,-.022),scales);
    g.faces.push(n,n+1,n+2,n,n+2,n+3);
  }
}

export function cloudPines(group:T.Group,ground:(x:number,z:number)=>number){
  const r=mulberry32(2126),plants:Planting[]=[],dummy=new T.Object3D();
  const spots=[[64.03,-11.47,5.35],[65.56,-15.56,7.8],[64.15,-18.89,4.6],[66.91,-23.33,5.34],
    [70.31,-24.193,8.62],[80.463,-23.24,6.109],[82.677,-19.47,7.364],[82.06,-13,5.174],
    [81.59,-10.41,5.17],[77.2,-7.41,4.1],[68.306,-7.694,3.321],
    [62.08,-18.88,4.7],[61.68,-21.1,5.41],[59.42,-18.267,4.16],[58.91,-14.435,4.84],
    [61.077,-12.212,4.13],[62.31,-10.483,4.38],[66.83,-25.524,5.52],[67.40,-26.07,3.37],
    [61.465,-23.58,4.47],[60.342,-13.21,3.34],[63.241,-9.581,3.2]];
  const bark=new Shape(),crop=new Shape();
  for(const [x,z,h] of spots){
    const base=new V(x,ground(x,z)-.467,z),lean=radial(r()*TAU);
    const axis=(t:number)=>base.clone().addScaledVector(lean,.414*t+.094*sin(t*6)).addScaledVector(up,h*t);
    const root=Array.from({length:9},(_,j)=>axis(j/8));
    bark.bough(root,root.map((_,j)=>h*(.036-.0041*j)*(j?.883:1.6)),9,light,.114,.993,2);
    const tint=new T.Color().setRGB(.68+.27*r(),.879+.186*r(),.812+.108*r());
    const leader=r()*.551+.34;
    for(let k=0;k<34;k++){
      const t=.223+k*.0225,ang=k*2.407+r()*.782;
      const rad=(.046+.367*(1-t))*(.721+r()*.447)*h;
      const start=axis(t),dir=radial(ang),side=radial(ang+PI/2);
      const twist=.214*sin(ang*6.896)*rad,form=.249+leader*.27;
      const branch=(d:number)=>start.clone().addScaledVector(dir,d*rad)
        .addScaledVector(up,rad*(d*d*form-.246*d+.039*sin(6.283*d))).addScaledVector(side,twist*d*d);
      const tip=branch(1);
      bark.bough([start,branch(.31),branch(.693),tip],[.017+.025*rad,.013+.014*rad,.014,.004],5,light,.045,1,2);
      if(k%11===1&&x>63&&x<82)cone(crop,branch(.674));
      for(let j=0;j<6;j++){
        const t0=j===5?.985:.293+j*.133;
        const at=branch(t0);
        const angle=ang+(j===5?0:(j%2?1:-1)*(.51+.354*r()));
        const size=(.722+r()*.436)*(.418+.653*min(1,rad));
        dummy.position.copy(at);
        dummy.rotation.set(-.018-r()*.471-.084*j*.39,angle+.096*r(),twist*.31,'YXZ');
        dummy.scale.set(size*(.822+r()*.208),size*.754,size);dummy.updateMatrix();
        plants.push({matrix:dummy.matrix.clone(),tint:tint.clone().multiplyScalar(.762+.416*r())});
      }
    }
  }
  const trunks=new T.Mesh(bark.finish(),groveBark);
  trunks.name='Rừng thông · cành';trunks.receiveShadow=true;group.add(trunks);
  const cones=new T.Mesh(crop.finish(),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.82}));
  cones.name='Quả thông';group.add(cones);
  const leaf=new T.MeshStandardMaterial({name:'Sương muối',vertexColors:true,side:T.DoubleSide,roughness:.753});
  leafLight(leaf);
  layer(leaf,'rime',s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.117,.146,.229);
    `);
  });
  const needles=bedLevels('Thông phủ sương',[0,1,2].map(spray),leaf,plants,[.0076,.0193]);
  group.add(needles);
}
