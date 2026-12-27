import * as T from 'three';
import {mulberry32,TAU} from './assets';
import {Herbarium as Shape,radial,up,V} from './botanicalMesh';
import {bedLevels,type Planting} from './botany';
import {layer,leafLight} from './lookdev';
const {sin,cos,max}=Math;
const col=(hex:string)=>new T.Color(hex);
const pollen=col('#ffb127'),calyx=col('#808638'),spur=col('#704532');

function blossom(mesh:Shape,center:T.Vector3,axis:T.Vector3,peach:boolean,r:number,lod:number,seed:number){
  const u=new V(.418,.934,-.321).cross(axis).normalize(),v=axis.clone().cross(u);
  const dark=col(peach?'#c53e65':'#d2710d');
  const light=col(peach?seed%2?'#f993b4':'#ffcfdd':seed%2?'#f8be1b':'#ffd849');
  if(lod===2){
    // Shallow, scalloped corolla, with the same overlap as the close flower.
    const n=mesh.index;
    mesh.vertex(center,dark);
    for(let i=0;i<20;i++){
      const a=TAU*i/20+seed;
      const radius=r*(i%4===0?.598:i%4===2?1.11:.969);
      const p=center.clone().addScaledVector(u,cos(a)*radius).addScaledVector(v,sin(a)*radius);
      mesh.vertex(p.addScaledVector(axis,r*(i%4===0?.197:.341+.067*cos(a*8))),light);
      mesh.faces.push(n,n+i+1,n+(i+1)%20+1);
    }
    return;
  }
  const full=lod===0,petals=peach&&seed%3!==1&&full?10:5;
  for(let i=0;i<petals;i++){
    const angle=TAU*i/5+.47*seed+(i>=5?.628:0);
    const ray=u.clone().multiplyScalar(cos(angle)).addScaledVector(v,sin(angle));
    const across=axis.clone().cross(ray);
    const n=mesh.index,sides=full?14:9,loops=full?2:1;
    const size=r*(.973+.067*cos(i+seed))*(i>=5?.694:1);
    // Offset elliptical rim, notched apex, cupped midrib. The outer edge
    // rises gradually and rolls over its neighbour like a real blossom.
    const vertex=(x:number,y:number)=>{
      const reach=x+.037*sin(seed+i)*y;
      const cup=.291*x*x+.179*y*y+.131*x*y+.074*sin(i*.789)*x;
      const z=cup+.02*cos(9*y+seed)*x+(i>=5?.52*x+.058:0);
      const q=center.clone().addScaledVector(ray,reach*size).addScaledVector(across,y*size*.506)
        .addScaledVector(axis,z*size);
      const shade=dark.clone().lerp(light,Math.min(1,Math.sqrt(max(0,x))*1.192));
      mesh.vertex(q,shade,3.5+.49*y,x,.811+.226*x+.082*y+.117*y*y);
    };
    vertex(.508,0);
    for(let j=1;j<=loops;j++)for(let k=0;k<sides;k++){
      const f=j/loops,a=TAU*k/sides;
      const y=sin(a)*f*(1+.178*cos(a));
      const x=.508+f*(.496*cos(a)+.017*sin(5*a+i))-(k?0:.068*f*f);
      vertex(x,y);
      const k0=n+1+sides*(j-1)+k,k1=n+1+sides*(j-1)+(k+1)%sides;
      if(j===1)mesh.faces.push(n,k0,k1);
      else mesh.faces.push(k0-sides,k0,k1,k0-sides,k1,k1-sides);
    }
  }
  const bud=center.clone().addScaledVector(axis,.133*r);
  mesh.limb([center,bud,bud.clone().addScaledVector(axis,.049*r)],[.198*r,.181*r,.001],full?9:4,pollen);
  if(full){
    const filament=col(peach?'#f39b84':'#f78515');
    for(let j=0;j<17;j++){
      const d=u.clone().multiplyScalar(sin(j*2.4)).addScaledVector(v,cos(j*2.4));
      const end=center.clone().addScaledVector(d,r*(.277+.153*sin(seed+j))).addScaledVector(axis,r*(.398+.129*cos(j)));
      const base=bud.clone().addScaledVector(d,.112*r);
      const bend=base.clone().lerp(end,.652).addScaledVector(d,-.04*r);
      mesh.limb([base,bend,end],[.011*r,.013*r,.011*r],3,filament);
      mesh.limb([end.clone().addScaledVector(axis,-.025*r),end,end.clone().addScaledVector(axis,.058*r)],
        [.009*r,.037*r,.006*r],4,pollen);
    }
  }
}
const cache=new Map<string,T.BufferGeometry[]>();
/** One shoot, starting exactly at its fork. Flowers sit at nodes along
 * the two side shoots and at the ends of short, modelled pedicels. */
function spring(peach:boolean,lod:number){
  const g=new Shape();
  const dark=col(peach?'#598146':'#8e9f42');
  const p0=new V(),p1=new V(.128,.124,.311),p2=new V(.064,.173,.567);
  const end=new V(.163,.409,.917);
  const forks=[
    [p0,p1,p2,end],
    [p1,new V(-.112,.361,.494),new V(-.239,.543,.634)],
    [p2,new V(.314,.12,.627),new V(.541,.22,.78)],
  ];
  let seed=0;
  for(const [j,path] of forks.entries()){
    g.bough(path,j?[.011,.007,.002]:[.026,.015,.009,.003],lod===0?7:3,spur,.069,1,lod?1:3);
    for(let i=1;i<path.length;i++)for(const side of [-1,1]){
      const p=path[i-1].clone().lerp(path[i],side===1?.966:.442);
      const a=seed*2.4;
      const axis=radial(a).addScaledVector(up,.43+.913*cos(4.36*a)).normalize();
      const center=p.clone().addScaledVector(axis,.084);
      if(lod===2&&side===-1&&j!==0){seed++;continue;}
      g.limb([p,center],[.006,.013],3,calyx);
      blossom(g,center,axis,peach,(peach?.134:.113)*(.881+.19*cos(i*4+a)),lod,seed);
      if(side===1){
        const leaf=p.clone().lerp(path[i-1],.17);
        g.blade(leaf,a+.872,.262,.057,.769,.529,.234,dark,1-lod,1+.312*sin(i*4.61));
        if(lod!==2){
          g.blade(leaf,a-1.311,.186,.049,.401,.62,-.518,dark,1-lod);
          const bud=leaf.clone().addScaledVector(up,.121).addScaledVector(radial(a-.513),.061);
          g.limb([leaf,leaf.clone().lerp(bud,.638),leaf.clone().lerp(bud,.767),bud],
            [.004,.012,.023,.001],5,col(peach?'#c64978':'#e8a624'));
        }
      }
      seed++;
    }
  }
  return g.finish();
}

let petals:T.MeshStandardMaterial|undefined;
export function sprigs(parent:T.Group,active:Planting[],peach:boolean){
  if(!petals){
    const mat=petals=new T.MeshStandardMaterial({name:'Nụ xuân',roughness:.717,vertexColors:true,side:T.DoubleSide});
    leafLight(mat);
    const clock=mat.userData.windClock={value:0};
    layer(mat,'apricot-wind',s=>{
      s.uniforms.spring=clock;
      s.vertexShader='uniform float spring;varying vec2 calyxUV;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        calyxUV=uv;
        #ifdef USE_INSTANCING
          float phase=1.176*spring+dot(instanceMatrix[3].xyz,vec3(.31,.71,.281));
          float amount=.031*min(1.,dot(position,position));
          transformed+=amount*vec3(sin(phase),.42*sin(phase*.82),.587*cos(phase));
        #endif
      `);
      s.fragmentShader='varying vec2 calyxUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 bloom=vec2(calyxUV.x-3.5,calyxUV.y);
        float fade=1.-smoothstep(.031,.15,fwidth(bloom.x));
        if(calyxUV.x>2.991){
          float stripe=sin(67.*bloom.x/(.434+bloom.y)+.33*cos(6.*bloom.y));
          diffuseColor.rgb*=1.+.066*stripe*fade;
          diffuseColor.rgb+=vec3(.052,.039,.044)*smoothstep(.7,1.,bloom.y);
        }
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*(.091+.254*smoothstep(.25,.92,diffuseColor.r));
      `);
    });
  }
  const name=peach?'Cành đào':'Cành mai';
  if(!cache.has(name))cache.set(name,[0,1,2].map(l=>spring(peach,l)));
  const group=bedLevels(name,cache.get(name)!,petals,active,[.0048,.0151]);
  parent.add(group);
}
export function flowerSpurs(group:T.Group,tips:T.Vector3[],peach:boolean,seed:number,budget:number){
  const rand=mulberry32(seed+654);
  const dummy=new T.Object3D(),sprays:Planting[]=[],lights:T.Vector3[]=[];
  const count=Math.max(tips.length,Math.ceil(budget/12));
  // Sample different boughs at each density, keeping pendant positions stable.
  for(let i=0;i<count;i++){
    const tip=tips[Math.floor(i*tips.length/count)%tips.length];
    const a=2.39996*i+rand()*1.231;
    dummy.position.copy(tip);
    dummy.rotation.set(rand()*.746-.277,a,rand()*1.542-.736,'YXZ');
    dummy.scale.setScalar(.793+.481*rand());
    dummy.updateMatrix();
    const c=new T.Color().setRGB(1,.837+.264*rand(),.674+.482*rand()).multiplyScalar(.866+.379*rand());
    sprays.push({matrix:dummy.matrix.clone(),tint:c});
    lights.push(new V(.116,.225,.674).applyMatrix4(dummy.matrix));
  }
  sprigs(group,sprays,peach);
  return lights;
}
