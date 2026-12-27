import * as T from 'three';

const {smoothstep}=T.MathUtils,V=T.Vector3,Q=T.Quaternion;
export const handoff=1.82;
export const servicePoint=new V(-.135,.414,.427);
const cradle=new V(-.094,.357,.262);
const upperLength=.289,lowerLength=.251;
export const sipWeight=(t:number)=>smoothstep(t,2.59,3.29)*(1-smoothstep(t,3.99,4.83));
type Arm={root:T.Group,pivot:T.Bone,elbow:T.Bone,hand:T.Group,digits:T.SkinnedMesh};

/** The socket is parented to the wrist. Solve the two bones between
 * the shoulder and wrist in the ribcage's frame. The cup stays in the
 * fingers through all the blends, including the handover from the tray. */
export function drinkingArm(arm:Arm,head:T.Group,skin:T.BufferGeometry){
  const {root,pivot,elbow,hand,digits}=arm;
  const cup=new T.Group();
  cup.name='Chén trà';hand.add(cup);
  const across=new V(1,0,0),vertical=new V(0,1,0);
  const grip=new Q().setFromAxisAngle(vertical,.922).multiply(new Q().setFromAxisAngle(across,-Math.PI/2));
  const reach=new V(-.063,.059,.046).applyQuaternion(grip);
  cup.quaternion.copy(grip).invert();
  cup.position.copy(reach).negate().applyQuaternion(cup.quaternion);
  const aim=new V(),wr=new V(),e=new V(),plane=new V(),pole=new V(),lip=new V();
  const x=new V(),y=new V(),z=new V(),tip=new V(),wrist=new V();
  const rot=new Q(),upper=new Q(),lower=new Q(),palm=new Q(),mat=new T.Matrix4();
  const [columns]=skin.userData.rings;
  const bottom=(skin.userData.lipRow+2)*(columns+1)+columns/2;
  const joints=['Index','Middle','Ring','Little','Thumb'].map(name=>
    [1,2,3].map(i=>digits.skeleton.getBoneByName(name+'_'+i)!));
  let previous=-1,blend=0;
  return (t:number,dt:number)=>{
    const active=t>=0;
    if(!active&&!blend)return;
    // A skipped line can release at any frame. Return the wrist naturally
    // without moving the visitor, or keeping a host on the conversation mark.
    if(active){previous=t;blend=smoothstep(t,.65,1.724)}
    else{t=previous;blend=Math.max(0,blend-dt*3.7)}
    cup.visible=active&&t>=handoff;
    if(!blend)return;
    const lift=sipWeight(t),draw=smoothstep(t,handoff,2.61);
    const incline=smoothstep(t,3.27,3.77)*(1-smoothstep(t,3.84,4.18));
    const tilt=-(.034*lift+.244*incline);
    rot.setFromAxisAngle(across,tilt);
    rot.premultiply(upper.setFromAxisAngle(vertical,head.rotation.y*lift));
    // Follow the current deformed mesh. Hair, hats and the second host's
    // facial proportions need no per-character world-space offsets.
    lip.fromBufferAttribute(skin.attributes.position,bottom).multiply(head.scale)
      .applyQuaternion(head.quaternion).add(head.position);
    tip.set(0,.077,-.0562).applyQuaternion(rot);
    lip.sub(tip);
    aim.copy(servicePoint).lerp(cradle,draw).lerp(lip,lift);
    aim.z+=.031*Math.sin(lift*Math.PI);
    aim.y+=.046*Math.sin(draw*Math.PI);
    wrist.copy(reach).applyQuaternion(rot).add(aim);
    wr.subVectors(wrist,root.position);
    const d=T.MathUtils.clamp(wr.length(),.074,upperLength+lowerLength-.002);
    wr.normalize();
    const along=(upperLength**2-lowerLength**2+d*d)/(2*d);
    pole.set(-.41,-1,.392);
    plane.copy(pole).addScaledVector(wr,-pole.dot(wr)).normalize();
    e.copy(wr).multiplyScalar(along).addScaledVector(plane,Math.sqrt(upperLength**2-along**2));
    y.copy(e).negate().normalize();
    z.copy(wr).multiplyScalar(d).sub(e).normalize();
    const bend=Math.acos(T.MathUtils.clamp(-y.dot(z),-1,1));
    x.crossVectors(y,z).normalize();
    z.crossVectors(x,y);
    upper.setFromRotationMatrix(mat.makeBasis(x,y,z));
    lower.setFromAxisAngle(across,-bend);
    palm.copy(upper).multiply(lower).invert().multiply(rot).multiply(grip);
    pivot.quaternion.slerp(upper,blend);
    elbow.quaternion.slerp(lower,blend);
    hand.quaternion.slerp(palm,blend);
    const press=smoothstep(t,1.56,1.89);
    digits.morphTargetInfluences![digits.morphTargetDictionary!.Present]*=1-blend;
    for(let i=0;i<5;i++){
      const [a,b,c]=joints[i],k=press*(1+.024*Math.sin(3*t+i));
      if(i===4){
        a.rotation.set(-.063*blend,-.22*k*blend,-.22*k*blend);
        b.rotation.z=-.255*k*blend;c.rotation.z=-.21*k*blend;
      }else{
        const w=[.88,1,1.02,1.15][i]*k;
        a.rotation.x*=1-blend;a.rotation.y*=1-blend;
        a.rotation.z+=(-.179*w-a.rotation.z)*blend;
        b.rotation.z+=(-.309*w-b.rotation.z)*blend;
        c.rotation.z+=(-.17*w-c.rotation.z)*blend;
      }
    }
    const tea=cup.getObjectByName('Tea');
    if(tea){
      // Keep the infusion level with gravity while the bowl tips. Its
      // diminishing surface follows the interior diameter of the cup.
      const sip=smoothstep(t,3.54,4.02);
      tea.scale.setScalar(.952-sip*.081);
      tea.rotation.x=-tilt;
      tea.position.set(0,.064-.011*sip,0).sub(tip.set(0,.065*tea.scale.y,0).applyQuaternion(tea.quaternion));
    }
  };
}
