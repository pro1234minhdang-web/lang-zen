import * as T from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { airPass,atmosphereResolve } from './air';
import { furnaceOrigin } from './smoke';
import { chimney } from '../reaches';

// The same current camera is used for both endpoints of every velocity.
// Panning and first-person walking therefore never smear a stationary object.
const movingVertex=`
uniform mat4 currentRoot;
uniform mat4 previousRoot;
#ifdef HINGE
  attribute vec4 skinWeight;
  uniform mat4 currentTip;
  uniform mat4 previousTip;
#endif
varying vec4 nowClip;
varying vec4 oldClip;
varying float eyeDepth;
void main(){
  vec4 rest=vec4(position,1.);
  vec4 current=currentRoot*rest;
  vec4 previous=previousRoot*rest;
  #ifdef HINGE
    current=mix(current,currentTip*rest,skinWeight.y);
    previous=mix(previous,previousTip*rest,skinWeight.y);
  #endif
  vec4 here=viewMatrix*current;
  eyeDepth=-here.z;
  nowClip=projectionMatrix*here;
  oldClip=projectionMatrix*viewMatrix*previous;
  gl_Position=nowClip;
}
`;
const movingFragment=`
varying vec4 nowClip;
varying vec4 oldClip;
varying float eyeDepth;
void main(){
  if(oldClip.w<.12)discard;
  vec2 speed=.5*(nowClip.xy/nowClip.w-oldClip.xy/oldClip.w);
  gl_FragColor=vec4(speed,eyeDepth,1.);
}`;
const fullscreen=`
varying vec2 screenUv;
void main(){screenUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const resolve=`
precision highp sampler3D;
varying vec2 screenUv;
uniform sampler2D tDiffuse,depthField,velocities;
uniform sampler3D flow;
uniform vec2 framebuffer;
uniform vec4 hot;
uniform float hotDepth;
uniform float time;
uniform float shutter;
uniform float nearZ,farZ;
${atmosphereResolve}
// Half-float HDR can contain an invalid texel at a degenerate tangent or
// a point-light singularity. Do not let the blur and bloom pyramid spread it.
vec4 finiteRadiance(vec2 p){
  vec4 c=texture(tDiffuse,p);
  if(any(isnan(c))||any(isinf(c))){
    c=texture(tDiffuse,p+vec2(1.,0.)/framebuffer);
    if(any(isnan(c))||any(isinf(c)))c=vec4(0.,0.,0.,1.);
  }
  return clamp(c,vec4(0.),vec4(64.,64.,64.,1.));
}
float depthAt(vec2 p){
  float d=texture(depthField,p).r;
  return nearZ*farZ/(farZ-d*(farZ-nearZ));
}
void main(){
  vec2 p=screenUv;
  float z=depthAt(p);
  if(hot.z>.0){
    vec2 local=(p-hot.xy)/hot.zw;
    float mask=1.-smoothstep(.25,1.,dot(local,local));
    mask*=smoothstep(hotDepth-.386,hotDepth+.09,z);
    if(mask>.001){
      vec3 q=vec3(local*vec2(.46,.79),time*.051);
      vec2 j=vec2(texture(flow,q-vec3(.0,time*.64,.0)).r,texture(flow,q*1.69-vec3(.27,time*.89,.16)).r)-.5;
      vec2 distortion=mask*j*vec2(8.7,4.7)/framebuffer;
      if(depthAt(p+distortion)>hotDepth-.31)p+=distortion;
    }
  }
  vec4 result=finiteRadiance(p);
  if(shutter>.001){
    vec4 velocity=texture(velocities,p);
    // The velocity target contains moving pieces only. Use the full scene
    // depth to stop a person behind a wall from smearing anything in front.
    float tolerance=.017+.008*velocity.z;
    if(velocity.w>.96&&abs(velocity.z-z)<tolerance){
      vec2 motion=velocity.xy*framebuffer*shutter;
      float distancePx=length(motion);
      if(distancePx>.46){
        vec2 delta=motion*min(1.,9./max(distancePx,.01))/framebuffer;
        vec3 rgb=result.rgb;
        float weight=1.;
        for(int i=1;i<=TAPS;i++){
          float f=float(i)/float(TAPS);
          vec2 sampleUv=p-delta*(f-.24);
          float d=depthAt(sampleUv);
          float tap=(1.-.59*f)*smoothstep(z-.092,z-.012,d);
          rgb+=finiteRadiance(sampleUv).rgb*tap;
          weight+=tap;
        }
        result.rgb=mix(result.rgb,rgb/weight,smoothstep(.46,1.9,distancePx));
      }
    }
  }
  result.rgb=applyAir(p,z,result.rgb);
  gl_FragColor=any(isnan(result))||any(isinf(result))?finiteRadiance(p):result;
}`;

type Track={src:T.Mesh;proxy:T.Mesh;root:T.Matrix4;prev:T.Matrix4;tip:T.Matrix4;oldTip:T.Matrix4;active:boolean};
function boneTransform(obj:T.SkinnedMesh,i:number,matrix:T.Matrix4){
  const rig=obj.skeleton;
  matrix.multiplyMatrices(obj.matrixWorld,obj.bindMatrixInverse).multiply(rig.bones[i].matrixWorld)
    .multiply(rig.boneInverses[i]).multiply(obj.bindMatrix);
}
function track(mesh:T.Mesh,stage:T.Scene):Track{
  const root=new T.Matrix4(),prev=new T.Matrix4(),tip=new T.Matrix4(),oldTip=new T.Matrix4();
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,depthWrite:true,
    defines:mesh instanceof T.SkinnedMesh&&mesh.skeleton.bones.length===2?{HINGE:1}:{},
    vertexShader:movingVertex,fragmentShader:movingFragment,
    uniforms:{currentRoot:{value:root},previousRoot:{value:prev},currentTip:{value:tip},previousTip:{value:oldTip}}
  });
  const proxy=new T.Mesh(mesh.geometry,mat);
  proxy.frustumCulled=false;proxy.visible=false;proxy.matrixAutoUpdate=false;
  stage.add(proxy);
  return {src:mesh,proxy,root,prev,tip,oldTip,active:false};
}

export function motionPass(composer:EffectComposer,world:T.Scene,camera:T.PerspectiveCamera,low:boolean){
  const r=composer.renderer;
  const velocity=new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,type:T.HalfFloatType,depthBuffer:true});
  velocity.texture.name='Object motion';
  for(const buffer of [composer.renderTarget1,composer.renderTarget2]){
    buffer.depthTexture=new T.DepthTexture(buffer.width,buffer.height,T.UnsignedIntType);
    buffer.depthTexture.format=T.DepthFormat;
  }
  const stage=new T.Scene();
  const tracks:{node:T.Object3D;anchor:T.Vector3;list:Track[];rig:boolean}[]=[];
  world.updateMatrixWorld(true);
  world.traverse(group=>{
    const rig=!!group.userData.villager;
    if(!rig&&!group.userData.door&&!['Chuông mây','Thuyền chở gốm'].includes(group.name))return;
    const list:Track[]=[];
    group.traverse(o=>{
      if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||o.material.transparent||o.name==='Walking figure')return;
      if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
      if(o.geometry.boundingSphere.radius<.051&&o.parent?.name!=='wrist')return;
      list.push(track(o,stage));
    });
    tracks.push({node:group,anchor:new T.Vector3(),list,rig});
  });
  const effects=world.userData.plumes;
  const air=airPass(composer,camera,world,low);
  const uniforms={
    ...air.uniforms,tDiffuse:{value:null},depthField:{value:composer.readBuffer.depthTexture},
    velocities:{value:velocity.texture},flow:{value:effects.texture},time:effects.time,
    nearZ:{value:camera.near},farZ:{value:camera.far},framebuffer:{value:new T.Vector2(1,1)},
    hot:{value:new T.Vector4()},hotDepth:{value:1},shutter:{value:0}
  };
  const shader=new T.ShaderMaterial({uniforms,vertexShader:fullscreen,fragmentShader:resolve,
    defines:{TAPS:low?4:7},depthTest:false,depthWrite:false});
  const pass=new ShaderPass(shader);
  pass.setSize=(width:number,height:number)=>{
    uniforms.framebuffer.value.set(width,height);
    const s=low?.43:.625;
    velocity.setSize(Math.max(1,Math.round(width*s)),Math.max(1,Math.round(height*s)));
  };
  composer.addPass(pass);
  const stats={blurredParts:0,motionFrames:0,heat:'',shutter:0};
  const clear=new T.Color(),frame=new T.Frustum(),vp=new T.Matrix4(),test=new T.Sphere();
  // Upper bound on the projected motion of every point of the mesh.
  // The resolve pass has zero contribution below .46 pixels. A moving
  // object in a telephoto shot can still qualify across the valley.
  const centre=new T.Vector3(),oldCentre=new T.Vector3();
  function resolvable(bounds:T.Sphere,root:T.Matrix4,previous:T.Matrix4,exposure:number){
    if(root.equals(previous))return false;
    const a=root.elements,b=previous.elements;
    centre.copy(bounds.center).applyMatrix4(root);
    oldCentre.copy(bounds.center).applyMatrix4(previous);
    let diff=0;
    for(let k=0;k<12;k+=4){
      diff+=(a[k]-b[k])**2+(a[k+1]-b[k+1])**2+(a[k+2]-b[k+2])**2;
    }
    const shift=centre.distanceTo(oldCentre)+Math.sqrt(diff)*bounds.radius;
    const radius=bounds.radius*root.getMaxScaleOnAxis();
    test.center.copy(centre);test.radius=radius+shift;
    if(!frame.intersectsSphere(test))return false;
    centre.applyMatrix4(camera.matrixWorldInverse);
    const z=Math.max(.03,-centre.z-radius-shift);
    const lens=camera.projectionMatrix.elements[5];
    const focal=uniforms.framebuffer.value.y*.5*lens;
    const offAxis=Math.sqrt(1+(1+camera.aspect**2)/(lens*lens));
    return shift*exposure*focal*offAxis/z>.432;
  }
  const mouth=furnaceOrigin.clone().add(new T.Vector3(.281,.93,0));
  const chimneyTop=new T.Vector3(chimney.x,chimney.y+.42,chimney.z);
  const v=new T.Vector3();
  function haze(center:T.Vector3,width:number,height:number,label:string){
    v.copy(center).applyMatrix4(camera.matrixWorldInverse);
    const d=-v.z;
    if(d<.47)return false;
    v.applyMatrix4(camera.projectionMatrix);
    const size=.5*camera.projectionMatrix.elements[5]/d;
    const rx=size*width/camera.aspect,ry=size*height;
    if(ry*uniforms.framebuffer.value.y<7||Math.abs(v.x)>1+2*rx||Math.abs(v.y)>1+2*ry)return false;
    uniforms.hot.value.set(.5+v.x*.5,.5+v.y*.5,rx,ry);
    uniforms.hotDepth.value=d;stats.heat=label;
    return true;
  }
  function prepare(dt:number,reduced:boolean,photo:boolean){
    stats.heat='';stats.blurredParts=stats.shutter=0;
    uniforms.hot.value.set(0,0,0,0);
    uniforms.shutter.value=0;
    const on=!reduced&&!photo&&dt>0;
    const exposure=Math.min(.67,.0123/Math.max(dt,.008));
    if(on){
      if(camera.position.x<mouth.x||!haze(mouth,.812,1.037,'firebox'))
        haze(chimneyTop,1.14,1.18,'flue');
    }
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frame.setFromProjectionMatrix(vp);
    for(const {node,anchor,list,rig} of tracks){
      anchor.setFromMatrixPosition(node.matrixWorld);
      if(rig||node.userData.door)anchor.y+=1;
      test.center.copy(anchor);test.radius=rig?1.35:2.79;
      const consider=on&&node.visible&&frame.intersectsSphere(test);
      for(const a of list){
        const {src,proxy,root,prev,tip,oldTip}=a;
        proxy.visible=false;
        if(!consider||!src.visible){a.active=false;continue}
        prev.copy(root);oldTip.copy(tip);
        if(src instanceof T.SkinnedMesh&&src.skeleton.bones.length===2){
          boneTransform(src,0,root);boneTransform(src,1,tip);
        }else root.copy(src.matrixWorld);
        if(a.active&&(resolvable(src.geometry.boundingSphere!,root,prev,exposure)||
            resolvable(src.geometry.boundingSphere!,tip,oldTip,exposure))){
          proxy.visible=true;stats.blurredParts++;
        }
        a.active=true;
      }
    }
    if(stats.blurredParts){
      const prev=r.getRenderTarget(),alpha=r.getClearAlpha();
      r.getClearColor(clear);
      try{
        r.setRenderTarget(velocity);r.setClearColor(0,0);r.clear();
        r.render(stage,camera);
      }finally{
        r.setRenderTarget(prev);r.setClearColor(clear,alpha);
      }
      stats.motionFrames++;
      uniforms.shutter.value=stats.shutter=exposure;
    }
    uniforms.depthField.value=composer.readBuffer.depthTexture;

  }
  return {prepare,stats,air:air.metrics,dispose(){
    air.dispose();
    tracks.forEach(g=>g.list.forEach(({proxy})=>(proxy.material as T.Material).dispose()));
    velocity.dispose();pass.dispose();
  }};
}
