import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import footwearUrl from './footwear.glb?inline';
import handKit from './hands.glb?inline';
import { cut } from './tailor';

const lasts=new Map<string,T.BufferGeometry>();
export const footwearReady=new GLTFLoader().loadAsync(footwearUrl).then(({scene})=>{
  for(const key of ['HaiSen','Moc']){
    const last=scene.getObjectByName(key) as T.Mesh;
    if(!last?.geometry.attributes.color)throw Error('Thiếu giày · '+key);
    lasts.set(key,last.geometry);
  }
});
export function lastFor(silk:boolean){return lasts.get(silk?'HaiSen':'Moc')!}
let high:T.SkinnedMesh,low:T.SkinnedMesh;
export const handsReady=new GLTFLoader().loadAsync(handKit).then(({scene})=>{
  high=scene.getObjectByName('BanTay') as T.SkinnedMesh;
  low=scene.getObjectByName('Xa') as T.SkinnedMesh;
  for(const mesh of [low,high]){
    if(mesh?.skeleton?.bones.length!==16||!mesh.geometry.attributes.color||!mesh.morphTargetDictionary||mesh.morphTargetDictionary.Carry===undefined)
      throw new Error('Bàn tay · missing pose or tint');
  }
});

// In the distance the one-draw figure supplies a rigid hand at the wrist.
// Avoid walking another 32 joint matrices per resident on those frames.
class FingerSkin extends T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>{
  override updateMatrixWorld(force?:boolean){
    if(this.visible)super.updateMatrixWorld(force);
  }
}
const names=['Index','Middle','Ring','Little','Thumb'];
const relax=[.58,.85,1,1.24,.56];
const delay=[0,.47,.79,1.27,-.64];

function articulate(src:T.SkinnedMesh,mat:T.MeshStandardMaterial){
  // The two Blender exports share an armature. Each instance needs its own
  // joint transforms. Recover the pivots in bind space, giving both hands
  // the same flexion axes before mirroring the whole skin at the wrist.
  const mesh=new FingerSkin(src.geometry,mat),rig=src.skeleton;
  const rest=rig.boneInverses.map(m=>new T.Vector3().setFromMatrixPosition(m.clone().invert()));
  const bones=rig.bones.map(src=>{const b=new T.Bone();b.name=src.name;return b});
  for(let i=0;i<bones.length;i++){
    const parent=rig.bones.indexOf(rig.bones[i].parent as T.Bone);
    bones[i].position.copy(rest[i]);
    if(parent>=0){bones[i].position.sub(rest[parent]);bones[parent].add(bones[i])}
    else mesh.add(bones[i]);
  }
  mesh.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones),new T.Matrix4());
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,-.015,0),.134);
  mesh.userData.fingerRig=true;
  return mesh;
}

export function palm(mat:T.MeshStandardMaterial,side:number,fine:boolean,carrying=false){
  const src=fine?high:low;
  const mesh=articulate(src,mat);
  mesh.name=carrying?'Nắm cán':'Bàn tay';
  mesh.scale.x=side;
  mesh.castShadow=mesh.receiveShadow=true;
  const {Carry,Present}=src.morphTargetDictionary!;
  mesh.morphTargetInfluences![Carry]=carrying?1:0;
  const spread=(weight:number)=>{if(!carrying)mesh.morphTargetInfluences![Present]=T.MathUtils.clamp(weight,0,1)};
  const fingers=names.map(name=>[1,2,3].map(n=>mesh.skeleton.getBoneByName(name+'_'+n)!));
  const {sin,cos}=Math;
  // The authored shape keys establish palm and web volume. The joints then
  // flex independently. The index leads a greeting, the thumb opposes the
  // fingers when receiving an object, and the outer pair close more at rest.
  function pose(time:number,phase:number,walk:number,open:number,stress:number,reach:number,work:number,quiet:boolean){
    if(!mesh.visible)return;
    const present=T.MathUtils.clamp(open,0,1);
    spread(present);
    const clock=time+phase+side*.46;
    for(let i=0;i<5;i++){
      const [base,mid,tip]=fingers[i];
      const shift=delay[i];
      const rest=quiet?0:sin(clock*(1.41+.091*i)+shift)*.032+.017*cos(clock*2.29-shift);
      const follow=quiet?0:walk*cos(shift)*.052;
      const ripple=quiet?0:sin(clock*6.41-shift)*.102*present;
      const curl=carrying?.006*rest*22:relax[i]*(.044+.071*work+.075*stress+.082*reach-.07*present+rest+follow)+ripple;
      const fan=carrying?0:((i-1.34)*(.033*present+.009*stress)+ripple*.104);
      if(i===4){
        base.rotation.set(.39*curl-.066*reach,-curl*.51,-curl*.39);
        mid.rotation.set(.41*curl,-.146*curl,-.33*curl);
        tip.rotation.set(.36*curl,0,-.48*curl);
      }else{
        const lead=carrying?0:i===0?.096*stress:i===3?-.027*stress:0;
        base.rotation.set(fan,fan*.31,lead-curl*.85);
        mid.rotation.z=lead*.51-curl*1.09+rest*(carrying?.04:.26);
        tip.rotation.z=lead*.28-curl*.63+ripple*(carrying?0:.16);
      }
    }
  }
  return {mesh,spread,pose};
}

// Construct the forearm from its two ends. Local +Y is into the cuff.
export function cuff(parent:T.Object3D,from:T.Vector3,to:T.Vector3,cloth:T.Material,trim:T.Material){
  const axis=to.clone().sub(from),length=axis.length();
  const frame=new T.Group();frame.position.copy(from);
  frame.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
  const sleeve=new T.Mesh(cut([[length,.062,.069],[length*.68,.051,.059],[length*.57,.049,.053],
    [length*.46,.053,.057],[length*.33,.041,.048],[.031,.039,.042],[.023,.042,.044],
    [.016,.039,.042],[.004,.038,.041],[0,.038,.04],[-.002,.036,.039],[.003,.027,.028],[.042,.027,.027]],0,.021,32),cloth);
  const braid=new T.Mesh(cut([[.015,.0407,.044],[.011,.0404,.043],[.009,.0401,.0426]],0,.021,32),trim);
  frame.add(sleeve,braid);parent.add(frame);
  return frame;
}

// The saucer and palm share an origin. The ball of the thumb rests below
// its foot, with the sleeve following the wrist out of the shot.
export function supportSaucer(plate:T.Group,cloth:T.Material){
  const skin=new T.MeshStandardMaterial({name:'skin90',vertexColors:true,color:'#dc9a75',roughness:.69,
    emissive:'#663621',emissiveIntensity:.34});
  const {mesh,spread}=palm(skin,1,true);
  mesh.castShadow=false;
  const down=new T.Vector3(0,-1,0);
  const along=new T.Vector3(-.46,0,1).normalize();
  const across=down.clone().cross(along);
  mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(down,along,across));
  mesh.position.set(-.006,-.022,.015);
  spread(1);
  plate.add(mesh);
  const wrist=mesh.position.clone().addScaledVector(along,.056);
  cuff(plate,wrist,new T.Vector3(-.158,-.287,.188),cloth,new T.MeshStandardMaterial({color:'#edbd77',metalness:.41,roughness:.39}));
}
