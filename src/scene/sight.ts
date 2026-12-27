import * as T from 'three';
import type {WaterBody} from './fluidMesh';

type Surface=Pick<WaterBody,'name'|'y'|'bounds'>;
/** Camera, reflection and moon visibility captured together. Geometry precision
 * is chosen from a feature's projected size, never from a player-centred ring.
 * The padding covers the motion allowed between two instance repacks. */
export class Sight {
  private frustum=new T.Frustum();
  private matrix=new T.Matrix4();
  private eye=new T.Vector3(Infinity,0,0);
  private rotation=new T.Quaternion();
  private projection=new T.Matrix4();
  private depth=new T.Vector3();
  private origin=0;
  private focal=1;
  private height=0;
  private level=-Infinity;
  private light=new T.Vector3();
  private waters:{box:T.Box3;level:number;span:number}[];
  version=0;
  constructor(scene:T.Scene,private low:boolean,bodies:Surface[]){
    const moon=scene.getObjectByName('Festival moon') as T.DirectionalLight;
    this.light.copy(moon.target.position).sub(moon.position);
    this.light.multiplyScalar(1/Math.max(.08,-this.light.y));
    this.waters=bodies.map(({name,y,bounds:b})=>({
      box:new T.Box3(new T.Vector3(b.minX,y-.18,b.minZ),new T.Vector3(b.maxX,y+.25,b.maxZ)),
      level:y,span:name==='river'?(low?10.5:16.4):name==='spring-basin'?4.3:name==='tarn'?15.7:8.2
    }));
  }
  revise(camera:T.PerspectiveCamera,height:number){
    if(this.height===height&&this.eye.distanceToSquared(camera.position)<.0121&&
       this.rotation.angleTo(camera.quaternion)<.016&&this.projection.equals(camera.projectionMatrix))return;
    this.height=height;
    this.eye.copy(camera.position);this.rotation.copy(camera.quaternion);
    this.projection.copy(camera.projectionMatrix);
    camera.updateMatrixWorld();
    const e=camera.matrixWorldInverse.elements;
    this.depth.set(-e[2],-e[6],-e[10]);this.origin=-e[14];
    this.focal=height*.5*this.projection.elements[5];
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(this.projection,camera.matrixWorldInverse));
    this.level=-Infinity;let closest=Infinity;
    for(const water of this.waters){
      if(this.eye.y<water.level-.08||!this.frustum.intersectsBox(water.box))continue;
      const d=water.box.distanceToPoint(this.eye);
      if(d<=water.span+.28&&d<closest){closest=d;this.level=water.level}
    }
    this.version++;
  }
  /** Pixels occupied by one world metre at the front of a feature. */
  density(p:T.Vector3,extent=0){
    return this.focal/Math.max(.05,this.depth.dot(p)+this.origin-extent);
  }
  boxDensity(c:T.Vector3,r:T.Vector3){
    const front=Math.abs(this.depth.x)*r.x+Math.abs(this.depth.y)*r.y+Math.abs(this.depth.z)*r.z;
    return this.density(c,front);
  }
  primary(p:T.Vector3,r:number){
    const margin=r+.175+.021*Math.max(0,this.depth.dot(p)+this.origin+r);
    for(const plane of this.frustum.planes)if(plane.distanceToPoint(p)<-margin)return false;
    return true;
  }
  sees(p:T.Vector3,r:number,cast=false){
    const depth=this.depth.dot(p)+this.origin;
    const margin=r+.175+.021*Math.max(0,depth+r);
    let inside=true;
    for(const plane of this.frustum.planes){
      if(plane.distanceToPoint(p)<-margin){inside=false;break}
    }
    if(inside)return true;
    if(this.level!==-Infinity&&p.y+r>=this.level-.17){
      const dy=2*(this.level-p.y);
      let image=true;
      for(const plane of this.frustum.planes){
        if(plane.distanceToPoint(p)+plane.normal.y*dy< -margin-.46){image=false;break}
      }
      if(image)return true;
    }
    if(!cast)return false;
    // Test the shadow swept toward the ground, even for an object behind
    // the player. Retain only casters that can touch a rendered cascade.
    const fall=Math.max(0,p.y+r+2.25);
    if(depth+Math.min(0,this.light.dot(this.depth)*fall)-r>(this.low?30:43)+2.1)return false;
    for(const plane of this.frustum.planes){
      const end=Math.max(0,plane.normal.dot(this.light)*fall);
      if(plane.distanceToPoint(p)+end< -margin-.44)return false;
    }
    return true;
  }
  /** A tighter test for long walls and narrow rectangular plots. */
  box(bounds:T.Box3,alsoMirror=false){
    const min=bounds.min,max=bounds.max;
    let facing=true,mirror=alsoMirror&&this.level!==-Infinity;
    const pad=.18+.022*(Math.abs(max.x-this.eye.x)+Math.abs(max.z-this.eye.z)+
      max.x-min.x+max.z-min.z+Math.abs(max.y-this.eye.y));
    for(const plane of this.frustum.planes){
      const {x,y,z}=plane.normal;
      const t=x*(x>=0?max.x:min.x)+z*(z>=0?max.z:min.z)+plane.constant+pad;
      if(facing&&t+y*(y>=0?max.y:min.y)<0)facing=false;
      if(mirror&&t+y*(2*this.level-(y>=0?min.y:max.y))<-.46)mirror=false;
      if(!facing&&!mirror)return false;
    }
    return true;
  }
}
