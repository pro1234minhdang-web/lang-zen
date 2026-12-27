import * as T from 'three';
import { mulberry32 } from './assets';
import { chimney,kiln,slope } from '../reaches';
import { local,plots } from '../plan';

// One seamless noise volume for smoke, the body of the flame and refraction.
// The RNG is seeded so the density field stays spatially stable on reload.
function turbulence(){
  const res=48;
  const field=new Float32Array(res**3),data=new Uint8Array(res**3);
  const random=mulberry32(4047);
  const ease=(t:number)=>t*t*(3-2*t);
  for(const [n,weight] of [[4,.55],[8,.283],[16,.122],[24,.045]]){
    const table=Float32Array.from({length:n**3},random);
    const sample=(x:number,y:number,z:number)=>table[x%n+n*(y%n+n*(z%n))];
    let i=0;
    for(let z=0;z<res;z++)for(let y=0;y<res;y++)for(let x=0;x<res;x++){
      const u=x*n/res,v=y*n/res,w=z*n/res;
      const a=Math.floor(u),b=Math.floor(v),c=Math.floor(w);
      const dx=ease(u-a),dy=ease(v-b),dz=ease(w-c);
      let f=0;
      for(let k=0;k<2;k++)for(let j=0;j<2;j++){
        f+=(sample(a,b+j,c+k)*(1-dx)+sample(a+1,b+j,c+k)*dx)*(j?dy:1-dy)*(k?dz:1-dz);
      }
      field[i++]+=weight*f;
    }
  }
  for(let i=0;i<data.length;i++)data[i]=T.MathUtils.clamp(128+345*(field[i]-.5),0,255);
  const tex=new T.Data3DTexture(data,res,res,res);
  tex.format=T.RedFormat;tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;tex.needsUpdate=true;
  return tex;
}
export const furnaceOrigin=new T.Vector3(kiln.x-.292,slope(kiln.x,kiln.z)+.927,kiln.z);
const vertex=`
varying vec3 localPosition;
varying vec3 localEye;
void main(){
  localEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
  localPosition=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
const fragment=`
precision highp sampler3D;
varying vec3 localPosition;
varying vec3 localEye;
uniform sampler3D field;
uniform float clockTime;
uniform float power;
uniform float offset;
uniform vec3 source;
float noise3(vec3 p){return texture(field,p).r;}
void main(){
  vec3 ray=normalize(localPosition-localEye);
  vec3 a=(vec3(-.5)-localEye)/ray;
  vec3 b=(vec3(.5)-localEye)/ray;
  vec3 lo=min(a,b),hi=max(a,b);
  float start=max(0.,max(lo.x,max(lo.y,lo.z)));
  float end=min(hi.x,min(hi.y,hi.z));
  if(end<=start)discard;
  float stride=(end-start)/float(STEPS);
  // A fixed blue-ish screen-space interleave softens slice boundaries.
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  vec3 p=localEye+ray*(start+stride*jitter);
  vec4 integral=vec4(0.);
  float t=clockTime+offset;
  for(int i=0;i<STEPS;++i){
    vec3 q=p+vec3(0.,.5,0.);
    float h=q.y;
    #ifdef FIRE
      vec3 wind=vec3(.031*t,-t*.94,.08*t);
      float billow=noise3(q*vec3(.83,.58,.89)+wind);
      float curl=noise3(q*1.86+wind*1.35);
      float distort=.12*sin(t*5.1+13.*h)*h;
      vec2 section=q.xz+vec2(distort,.158*(billow-.5)+.063*sin(t*4.6-8.*h));
      float radius=length(section*vec2(1.28,.91));
      float ember=noise3(q*3.81+wind*1.42+curl*.197);
      float plume=.53-.81*h-radius*.94+.54*(billow-.395)+.418*(curl-.5)+.21*(ember-.5);
      float density=smoothstep(.01,.31,plume)*smoothstep(.0,.127,h)*(1.-smoothstep(.75,1.,h));
      vec3 light=mix(vec3(1.88,.112,.008),vec3(4.23,1.63,.19),smoothstep(.04,.47,plume));
      light=mix(light,vec3(5.44,3.53,1.27),smoothstep(.64,.85,plume)*.76);
      float absorb=1.-exp(-6.28*power*density*stride);
    #else
      vec2 plumeAxis=vec2(-.158+.337*h+.049*h*sin(7.*h-t*.557),.026+.091*h*cos(8.*h-t*.55));
      vec2 section=q.xz-plumeAxis;
      vec3 wind=vec3(-.053*t,-.116*t,.0163*t);
      vec3 coord=vec3(section.x,h*1.44,section.y);
      float billow=noise3(coord*.82+wind);
      float curl=noise3(coord*2.394+wind*1.786+billow*.411);
      float wisps=noise3(coord*4.861+wind*2.357+curl*.39);
      float core=length(section+vec2((curl-.5)*.102,(billow-.5)*.164)*(.17+h));
      float radius=.055+.255*pow(h,.76)+.213*h*(billow-.37)+.059*(wisps-.5);
      float density=(1.-smoothstep(radius*.269,radius,core))*
        smoothstep(.342,.798,billow*.536+curl*.496+wisps*.19)*(1.-smoothstep(.49,.985,h));
      float rim=1.-smoothstep(.1,.49,.5-max(abs(q.x),abs(q.z)));
      density*=1.-rim*rim;
      float warm=(1.-smoothstep(.0,.47,h));
      vec3 light=mix(vec3(.214,.215,.32),source,warm*warm);
      light*=.64+.43*curl;
      float absorb=1.-exp(-power*3.63*density*stride);
    #endif
    float weight=absorb*(1.-integral.a);
    integral+=vec4(weight*light,weight);
    if(integral.a>.982)break;
    p+=ray*stride;
  }
  if(integral.a<.005)discard;
  gl_FragColor=vec4(integral.rgb/integral.a,integral.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
// Sparks use the draft through the grate. Staggered lifetimes leave room
// between spurts, while longer streaks at ignition shrink to red pinpoints.
function burningChaff(scene:T.Scene,low:boolean){
  const count=low?23:41,rng=mulberry32(821);
  const embers=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
  }),count);
  embers.name='Tàn lửa';
  embers.position.copy(furnaceOrigin);
  embers.renderOrder=5;
  embers.boundingSphere=new T.Sphere(new T.Vector3(),1.02);
  embers.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(embers);
  const flecks=Array.from({length:count},()=>({
    x:rng()*.29,z:(rng()-.5)*.718,delay:rng()*4.15,life:.42+rng()*.851,
    phase:rng()*6.283,speed:.72+rng()*.92,diam:.0027+rng()*.0038
  }));
  const color=new T.Color(),spark=new T.Object3D();
  let last=-1;
  return (t:number,heat:number)=>{
    if(last===t)return;
    last=t;
    embers.count=0;
    for(const f of flecks){
      const cycle=(t+f.delay)/(f.life*2.71),v=2.71*(cycle-Math.floor(cycle));
      if(v>=1)continue;
      const age=v*f.life,theta=f.phase+age*8.45+Math.floor(cycle)*1.76;
      const y=f.speed*(1-Math.exp(-age*1.72))-.478;
      if(y>.754)continue;
      const curl=Math.sin(theta),drift=.065*curl*(v+.39);
      spark.position.set(f.x+.042*Math.cos(theta*.72),y,f.z*(1-v*.47)+drift);
      spark.rotation.set(.31*Math.cos(theta),0,.22*curl);
      const r=f.diam*(1-.73*v)*T.MathUtils.smoothstep(v,0,.12);
      spark.scale.set(r,r*(3.46-1.68*v),r);
      spark.updateMatrix();
      color.setRGB(3.87,1.99-1.92*v,.392*(1-v));
      color.multiplyScalar(heat*(1-v)*(1-T.MathUtils.smoothstep(y,.583,.754)));
      embers.setMatrixAt(embers.count,spark.matrix);
      embers.setColorAt(embers.count++,color);
    }
    embers.instanceMatrix.needsUpdate=true;
    if(embers.instanceColor)embers.instanceColor.needsUpdate=true;
  };
}
export function plumes(scene:T.Scene,low:boolean){
  const texture=turbulence(),sparks=burningChaff(scene,low);
  const time={value:0},intensity={value:1};
  const unit=new T.BoxGeometry(1,1,1);
  const sources:T.Mesh[]=[];
  function volume(x:number,y:number,z:number,w:number,height:number,fire=false,strength=1){
    const mat=new T.ShaderMaterial({
      uniforms:{field:{value:texture},clockTime:time,offset:{value:sources.length*9.11},
        power:fire?intensity:{value:strength},source:{value:new T.Color('#fdae6b')}},
      vertexShader:vertex,fragmentShader:fragment,transparent:true,depthTest:true,depthWrite:false,
      side:fire?T.FrontSide:T.BackSide,
      defines:{STEPS:low?14:28,...(fire?{FIRE:1}:{})}
    });
    const mesh=new T.Mesh(unit,mat);
    mesh.name=fire?'Ngọn lửa':'Khói bếp';
    mesh.position.set(x+(fire?0:w*.158),y+height/2,z-(fire?0:w*.026));
    mesh.scale.set(fire?w*.79:w,height,w);
    mesh.renderOrder=4;
    mesh.userData.density='3D';
    scene.add(mesh);sources.push(mesh);
  }
  volume(chimney.x,chimney.y-.11,chimney.z,6.49,8.59,false,1.08);
  for(const [p,h,r] of [[4,6.698,3.72],[5,7.07,4.26]]){
    const [x,z]=local(plots[p],7.4*(p===5?.298:-.293),p===5?.26:-.61);
    volume(x,h-.065,z,r,r*1.42,false,p===4?.726:.994);
  }
  volume(furnaceOrigin.x,furnaceOrigin.y-.585,furnaceOrigin.z,.966,1.127,true);
  return {texture,time,sources,update(t:number,heat:number){time.value=t;intensity.value=heat;sparks(t,heat)},dispose(){texture.dispose()}};
}
