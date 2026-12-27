import * as T from 'three';

const V=T.Vector3;
// Model secondary motion in the wearer's coordinates. Only changes in
// carrier velocity, the angle of gravity and damping drive the bob. A
// stopped person does not continue a pre-recorded gait cycle.
export function pendant(frame:T.Object3D,centre:T.Vector3,stiffness:number,damping:number,travel:number){
  let ready=false;
  const old=new V(),pin=new V(),oldRate=new V(),rate=new V();
  const local=new T.Quaternion(),d=new V(),vel=new V();
  const g=new V(),impulse=new V(),scale=new V(),p=new V();
  return function drift(dt:number,sleep:boolean){
    frame.updateWorldMatrix(true,false);
    pin.copy(centre).applyMatrix4(frame.matrixWorld);
    if(!ready||sleep||dt>.132||dt<=0||pin.distanceToSquared(old)>.11){
      ready=!sleep;
      old.copy(pin);oldRate.set(0,0,0);vel.set(0,0,0);
      return d.set(0,0,0);
    }
    frame.matrixWorld.decompose(p,local,scale);
    local.invert();
    rate.subVectors(pin,old).multiplyScalar(1/Math.max(.002,dt)).clampLength(0,2.8);
    impulse.subVectors(oldRate,rate).applyQuaternion(local).divide(scale);
    vel.add(impulse.clampLength(0,travel*8.2));
    oldRate.copy(rate);old.copy(pin);
    g.set(0,-9.81,0).applyQuaternion(local);g.y+=9.81;
    const steps=Math.ceil(dt*120),h=dt/steps;
    for(let i=0;i<steps;i++){
      vel.addScaledVector(g,h).addScaledVector(d,-stiffness*h).multiplyScalar(Math.exp(-damping*h));
      d.addScaledVector(vel,h);
      if(d.lengthSq()>travel*travel){
        d.setLength(travel);
        vel.addScaledVector(d,-Math.max(0,vel.dot(d))/(travel*travel));
      }
    }
    return d;
  };
}
