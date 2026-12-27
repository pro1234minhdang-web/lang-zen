import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lanternPieces } from '../scene/lanterns';
import { cuff,palm } from '../scene/hands';
import { textile } from '../scene/tailor';

const up=new T.Vector3(0,1,0);
const {sin,cos,atan2,abs,min,max}=Math;
const clip=(a:number,r:number)=>T.MathUtils.clamp(a,-r,r);

// The traveller carries a hanging lantern. The villagers' rigid, cup-mounted
// pole lamps are built separately. Here the brass eye beneath the bamboo
// ferrule, not the hand or the centre of the shade, is the fulcrum.
export function handLamp(scene:T.Scene,camera:T.PerspectiveCamera){
  const group=new T.Group(),pole=new T.Group(),hook=new T.Group(),shade=new T.Group();
  group.name='pov-lantern-hand';pole.name='Cán tre';hook.name='Khoen treo';shade.name='Lụa treo';
  camera.add(group);
  group.visible=false;
  group.add(pole,hook);
  hook.position.y=-.018;
  hook.add(shade);

  const sleeve=new T.MeshStandardMaterial({map:textile,color:'#a32d26',roughness:.76,emissive:'#340b08',emissiveIntensity:.55});
  const skin=new T.MeshStandardMaterial({name:'skin91',vertexColors:true,color:'#e4ae85',roughness:.68,emissive:'#4b271d',emissiveIntensity:.39});
  const wood=new T.MeshStandardMaterial({color:'#804023',roughness:.62,emissive:'#341606',emissiveIntensity:.24});
  const silk=new T.MeshStandardMaterial({color:'#bd2827',roughness:.57,emissive:'#c83b16',emissiveIntensity:.67});
  const brass=new T.MeshStandardMaterial({color:'#ecb660',metalness:.63,roughness:.29,emissive:'#5d340c',emissiveIntensity:.47});
  const wrap=new T.MeshStandardMaterial({color:'#872117',roughness:.72,map:textile,emissive:'#581914',emissiveIntensity:.32});
  const hanging=scene.getObjectByName('silk-red') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const panes=hanging.material.clone();
  const inventory:T.BufferGeometry[]=[];
  function mount(parent:T.Group,material:T.Material,geometry:T.BufferGeometry){
    inventory.push(geometry);
    const item=new T.Mesh(geometry,material);
    parent.add(item);
    return item;
  }
  // Turned bamboo nodes and bindings at both ends of the shaft. Pole-local
  // +Z points towards the wrist. Keep the authored fingers in this basis.
  const length=.366;
  const axis=new T.Vector3(0,-.195,1).normalize();
  const basis=new T.Quaternion().setFromUnitVectors(up,axis);
  const lathe=(curve:number[][])=>new T.LatheGeometry(curve.map(([r,t])=>new T.Vector2(r,t)),16);
  const cane=lathe([[0,-.014],[.01,-.014],[.012,-.009],[.0118,.096],[.0122,.098],
    [.013,.1],[.013,.103],[.0119,.105],[.0128,.231],[.0137,.234],[.0137,.238],
    [.0129,.241],[.0135,length+.065],[.012,length+.071],[0,length+.071]]);
  mount(pole,wood,cane).quaternion.copy(basis);
  const ferrule=lathe([[0,-.019],[.009,-.019],[.0136,-.016],[.014,-.01],[.0138,.012],
    [.0149,.013],[.0149,.017],[.0122,.019],[.0122,.026],[.0134,.027],[.0134,.031],[.009,.032]]);
  ferrule.applyQuaternion(basis);
  const winding=lathe([[.0128,.045],[.0131,.055],[.0128,.058],[.013,.061],[.0131,.077],[.011,.08]]);
  mount(pole,wrap,winding).quaternion.copy(basis);
  const ring=new T.TorusGeometry(.0089,.0023,7,18).translate(0,hook.position.y,0);
  const pin=new T.SphereGeometry(.0061,12,9).translate(0,-.011,0);
  mount(pole,brass,mergeGeometries([ferrule,ring,pin]));
  const grip=axis.clone().multiplyScalar(length),z=axis.clone().negate();
  const y=new T.Vector3(.78,-1.08,.14).projectOnPlane(z).normalize(),x=y.clone().cross(z);
  const palmRig=palm(skin,1,true,true),hand=palmRig.mesh;
  hand.castShadow=false;
  hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  hand.position.copy(grip).addScaledVector(x,.03).addScaledVector(y,.012);
  pole.add(hand);
  const band=cuff(pole,hand.position.clone().addScaledVector(y,.055),new T.Vector3(.194,-.288,.562),sleeve,brass);
  band.traverse(o=>{if(o instanceof T.Mesh)inventory.push(o.geometry)});

  // Interlocked brass links wrap the top loop, with a short red silk binding.
  const link=new T.TorusGeometry(.0071,.00175,7,16).scale(1,1.24,1).rotateY(Math.PI*.5).translate(0,-.008,0);
  const tie=lathe([[.0022,-.032],[.0038,-.03],[.0038,-.026],[.003,-.024],[.003,-.017],[.0038,-.015],[.0032,-.012],[.002,-.011]]);
  const yoke=new T.TorusGeometry(.0067,.00175,7,18).scale(.92,1.28,1).rotateY(Math.PI*.5).translate(0,-.032,0);
  mount(hook,brass,mergeGeometries([link,yoke]));
  mount(hook,wrap,tie);
  const [paper,frame,trim,fringe,ties]=lanternPieces(true);
  mount(shade,silk,ties);
  mount(shade,panes,paper);
  mount(shade,wood,frame);
  mount(shade,brass,trim);
  // Keep the six corner ties seated. Only the loose central threads trail.
  const tassel=mount(shade,silk,fringe.translate(0,.519,0));
  tassel.position.y=-.519;
  tassel.name='Tua lụa';
  const vertical=new T.Vector3();
  const turn=new T.Quaternion();
  let prevX=0,prevY=0,prevZ=0,prevYaw=0,prevPitch=0;
  let side=0,fore=0,vx=0,vz=0,lag=0,vel=0,clock=0,pace=0;
  let tracking=false;
  function step(dt:number,moving:boolean,animate:boolean,steady:boolean){
    if(!group.visible){tracking=false;return}
    dt=max(0,min(.05,dt));
    const q=camera.quaternion,p=camera.position;
    const yaw=camera.rotation.y,pitch=camera.rotation.x;
    const dy=yaw-prevYaw,dp=pitch-prevPitch,dx=p.x-prevX,dz=p.z-prevZ;
    const yawStep=atan2(sin(dy),cos(dy));
    const reset=!tracking||!animate||abs(yawStep)>.58||abs(dp)>.51||
      dx*dx+dz*dz+(p.y-prevY)**2>.53;
    prevYaw=yaw;prevPitch=pitch;prevX=p.x;prevY=p.y;prevZ=p.z;tracking=true;
    if(reset)side=fore=vx=vz=vel=lag=pace=0;
    if(animate){
      clock+=dt;
      pace+=((moving?1:0)-pace)*(1-Math.exp(-dt*9));
      if(!reset&&dt>0){
        // The inertial response follows the actual bearing and steps. It
        // settles at rest even after the walk or input has ended.
        const gain=steady?.43:1;
        vx+=gain*(clip(yawStep*5,.55)-.53*(cos(yaw)*dx-sin(yaw)*dz));
        vz+=gain*(clip(-dp*3.2,.43)-.62*(sin(yaw)*dx+cos(yaw)*dz));
      }
      const gust=steady?.44:1;
      const ax=gust*(.014*sin(2.61*clock)+.011*sin(1.53*clock)+pace*.065*sin(4.7*clock));
      const az=gust*(.012*cos(1.89*clock)+pace*.038*cos(9.4*clock));
      for(let left=dt;left>0;){
        const h=min(1/90,left);left-=h;
        vx+=h*(65*(ax-side)-6.8*vx);vz+=h*(65*(az-fore)-6.8*vz);
        side=clip(side+h*vx,.196);fore=clip(fore+h*vz,.148);
        vel+=h*(-107*lag-7.7*vel+9.5*vx);
        lag=clip(lag+h*vel,.174);
      }
    }
    const width=camera.aspect,k=T.MathUtils.smoothstep(width,.45,1.55);
    const tan=Math.tan(camera.fov*Math.PI/360),depth=.846;
    const edge=min(2.52,width)*tan;
    const size=.108+.063*k;
    const sx=(.541-.088*k)*edge*depth;
    const sy=-(.414+.231*k)*depth*tan+.05+.559*size;
    const bob=steady||!animate?0:1;
    // Scale the entire first-person rig around the eye, not its individual
    // axes. This fits a phone without flattening the grip or the shade.
    const scale=.438;
    group.scale.setScalar(scale);
    group.position.set(sx+.005*bob*pace*sin(clock*4.7),
      sy+bob*(.003*sin(clock*1.3)+pace*.008*sin(clock*9.4)),-depth).multiplyScalar(scale);
    // A narrower frame needs the wrist higher and farther to the right,
    // otherwise the near shaft covers the shade as it swings.
    const reach=1-T.MathUtils.smoothstep(width,.48,1.22);
    const yawOffset=Math.asin(clip(((.823+reach*.256)*edge*(depth-length)-sx)/(axis.z*length),.61));
    pole.rotation.set(-.358*reach,yawOffset,bob*(.009*sin(clock*1.1)+.019*pace*sin(clock*4.7+.8)),'YXZ');
    hook.position.set(0,-.018,0).applyQuaternion(pole.quaternion);
    shade.scale.setScalar(size);
    shade.position.y=-.032-.602*size;
    shade.rotation.y=-.27+.14*side+.34*lag;
    vertical.copy(up).applyQuaternion(turn.copy(q).invert());
    hook.quaternion.setFromUnitVectors(up,vertical);
    hook.quaternion.multiply(turn.setFromEuler(swing.set(fore,0,side,'ZXY')));
    tassel.rotation.z=lag;
    palmRig.pose(clock,0,pace,0,0,0,0,!animate);
  }
  const swing=new T.Euler();
  return {group,step,dispose(){
    group.removeFromParent();
    hand.skeleton.dispose();
    for(const g of inventory)g.dispose();
    for(const m of [sleeve,skin,wood,silk,brass,wrap,panes])m.dispose();
  }};
}
