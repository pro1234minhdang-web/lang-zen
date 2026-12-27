import { moonDirection } from './skylight';
import * as T from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';

/**
 * R = occlusion fraction, G = fog opacity, B = warm in-scattering, A = view depth.
 * We only read the depth made by the main pass. No material override, replay
 * of the village, or second skin / fabric / wind evaluation is needed.
 */
const atmosphere=`
precision highp sampler3D;
varying vec2 uvScreen;
uniform sampler2D sceneDepth;
uniform sampler3D densityField;
uniform mat4 eyeWorld;
uniform vec2 stepUv, projectionScale,opticCentre;
uniform float nearZ,farZ,time;
uniform vec3 light0,light1;
uniform vec2 amber;
uniform vec3 moonAxis,moonScreen;
layout(location=1) out highp float shafts;
// Integrate sky visibility from this fragment towards the projected source.
// Depth, not brightness, casts the silhouette so lanterns do not produce rays.
float lightShaft(vec3 p,float noise){
  if(moonScreen.z<=0.||-p.z<2.8)return 0.;
  vec3 eyeRay=normalize(mat3(eyeWorld)*p);
  float mu=max(0.,dot(eyeRay,moonAxis));
  float phase=smoothstep(.818,.993,mu)*(.16+.84*pow(mu,27.));
  if(phase<.002)return 0.;
  vec2 d=moonScreen.xy-uvScreen;
  float visible=0.,weight=0.;
  for(int i=0;i<SHAFT_STEPS;i++){
    float f=(float(i)+.16+.68*noise)/float(SHAFT_STEPS);
    vec2 q=uvScreen+d*f;
    if(any(lessThan(q,vec2(.0)))||any(greaterThan(q,vec2(1.))))break;
    float sky=texture(sceneDepth,q).x;
    float w=.61+.8*f;
    visible+=smoothstep(.999988,1.,sky)*w;
    weight+=w;
  }
  float v=visible/max(1.,weight);
  // Short segments through the air in front of a near face receive very little.
  float path=1.-exp(-.085*max(.0,-p.z-2.8));
  return moonScreen.z*phase*path*v*(.017+.073*v);
}
vec3 unproject(vec2 p){
  float d=texture(sceneDepth,p).x;
  float z=nearZ*farZ/(farZ-(farZ-nearZ)*d);
  return vec3((p*2.-1.+opticCentre)*projectionScale,-1.)*z;
}
vec3 adjacent(vec2 axis,vec3 here){
  vec3 a=unproject(uvScreen+axis)-here;
  vec3 b=here-unproject(uvScreen-axis);
  return abs(a.z)<abs(b.z)?a:b;
}
float cornerShade(vec3 p,float noise){
  float farFade=1.-smoothstep(9.,22.,-p.z);
  if(farFade<.005||p.z>-.38)return 0.;
  vec3 tangent=adjacent(vec2(stepUv.x,0.),p);
  vec3 bitangent=adjacent(vec2(0.,stepUv.y),p);
  vec3 axis=cross(tangent,bitangent);
  if(dot(axis,axis)<1.e-16)return 0.;
  vec3 n=normalize(axis);
  float radius=clamp(.162+abs(p.z)*.044,.16,.638);
  vec2 reach=.5*radius/(projectionScale*-p.z);
  float phase=noise*6.2831853;
  vec2 dir=vec2(cos(phase),sin(phase));
  float ao=0.,weight=0.;
  for(int i=0;i<OCCLUSION;i++){
    float f=(float(i)+.65)/float(OCCLUSION);
    vec2 uv=uvScreen+dir*reach*(.089+.91*f*f);
    dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))continue;
    vec3 v=unproject(uv)-p;
    float d2=dot(v,v);
    float contribution=max(0.,dot(n,v)-max(.004,-p.z*.00043))*inversesqrt(d2+.000004);
    float fade=max(0.,1.-d2/(radius*radius));
    ao+=max(0.,contribution-.039)*fade;
    weight+=1.;
  }
  return farFade*min(.57,ao*2.71/max(1.,weight));
}
vec2 valleyFog(vec3 p,float noise){
  float len=min(length(p),103.);
  if(len<3.3)return vec2(0.);
  vec3 viewDir=normalize(mat3(eyeWorld)*p);
  vec3 eye=eyeWorld[3].xyz;
  float stepLen=(len-3.)/float(FOG_STEPS);
  float transmission=1.,scatter=0.;
  float moon=pow(max(0.,dot(viewDir,moonAxis)),5.);
  for(int i=0;i<FOG_STEPS;i++){
    vec3 w=eye+viewDir*(3.+(float(i)+.31+.38*noise)*stepLen);
    float ridge=smoothstep(32.,68.,w.x);
    float height=w.y-(ridge*7.+.53);
    float altitude=exp(-.227*max(-.32,height));
    float cloudMass=texture(densityField,w*vec3(.0172,.046,.0192)+vec3(.0021*time,0.,-.0017*time)).r;
    float density=(.0017+.0045*altitude+.0019*ridge)*(.29+1.47*cloudMass);
    float trapped=1.-exp(-stepLen*density);
    vec3 d0=light0-w,d1=light1-w;
    float glow=amber.x/(1.+dot(d0,d0)*.51)+amber.y/(1.+dot(d1,d1)*.51);
    scatter+=transmission*trapped*(glow+.026*moon);
    transmission*=1.-trapped;
  }
  return vec2(1.-transmission,min(scatter,.23));
}
void main(){
  vec3 p=unproject(uvScreen);
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 fog=valleyFog(p,noise);
  shafts=lightShaft(p,noise);
  gl_FragColor=vec4(cornerShade(p,noise),fog,-p.z);
}
`;

// Depth-aware bilinear reconstruction: don't carry a corner shadow or a band
// of distant fog onto a foreground face, lantern grille or branch silhouette.
export const atmosphereResolve=`
uniform sampler2D airField,shaftField;
uniform vec3 moonScreen;
uniform vec2 airPixels;
vec4 airAt(vec2 p,float z){
  vec2 centre=p*airPixels-.5;
  vec2 base=floor(centre),part=fract(centre);
  vec4 sum=vec4(0.);float weight=0.;
  for(int i=0;i<2;i++)for(int j=0;j<2;j++){
    vec2 offset=vec2(float(i),float(j));
    vec2 uvTap=(base+offset+.5)/airPixels;
    vec4 tap=texture(airField,uvTap);
    vec2 tent=1.-abs(part-offset);
    float slope=abs(z-tap.w)/(.027+.023*z);
    float k=(.112+tent.x*tent.y)/(1.+slope*slope);
    sum.rgb+=tap.rgb*k;weight+=k;
    if(moonScreen.z>0.)sum.a+=texture(shaftField,uvTap).r*k;
  }
  return sum/max(.117,weight);
}
vec3 applyAir(vec2 p,float z,vec3 color){
  vec4 field=airAt(p,z);
  float luminous=smoothstep(.72,2.1,dot(color,vec3(.3,.57,.13)));
  color*=1.-field.r*(1.-luminous)*.81;
  vec3 mist=vec3(.056,.058,.113);
  return mix(color,mist,field.g*(1.-.42*luminous))+vec3(.94,.414,.158)*field.b+vec3(.696,.667,1.)*field.a;
}
`;

export function airPass(composer:EffectComposer,camera:T.PerspectiveCamera,scene:T.Scene,low:boolean){
  const rt=new T.WebGLRenderTarget(1,1,{count:2,type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  rt.texture.name='Corner shade · valley mist';
  const beams=rt.textures[1];
  beams.name='Ánh trăng xuyên lá';beams.format=T.RedFormat;beams.internalFormat='R16F';
  const moonScreen=new T.Vector3();
  const plumes=scene.userData.plumes;
  const pixels=new T.Vector2(),step=new T.Vector2(),scale=new T.Vector2();
  const lamps:T.PointLight[]=[];
  scene.traverse(o=>{if(o instanceof T.PointLight)lamps.push(o)});
  const lights=[new T.Vector3(),new T.Vector3()];
  const amber=new T.Vector2();
  const occ=low?6:12,samples=low?5:10,rays=low?9:18;
  const uniforms={sceneDepth:{value:composer.readBuffer.depthTexture},densityField:{value:plumes.texture},
    moonAxis:{value:moonDirection},moonScreen:{value:moonScreen},time:plumes.time,eyeWorld:{value:camera.matrixWorld},nearZ:{value:camera.near},farZ:{value:camera.far},
    projectionScale:{value:scale},opticCentre:{value:new T.Vector2()},stepUv:{value:step},light0:{value:lights[0]},light1:{value:lights[1]},amber:{value:amber}};
  const mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,
    defines:{OCCLUSION:occ,FOG_STEPS:samples,SHAFT_STEPS:rays},fragmentShader:atmosphere,
    vertexShader:'varying vec2 uvScreen;void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}'});
  const quad=new FullScreenQuad(mat);
  const metrics={width:1,height:1,occ,samples,rays,moonScreen,frames:0};
  const base=new Pass();base.needsSwap=false;
  base.setSize=(w,h)=>{
    const ratio=Math.min(low?.433:.55,(low?516:1104)/Math.max(w,h));
    const width=metrics.width=Math.max(1,Math.round(w*ratio));
    const height=metrics.height=Math.max(1,Math.round(h*ratio));
    rt.setSize(width,height);step.set(1/w,1/h);pixels.set(width,height);
  };
  const spot=new T.Vector3(),view=new T.Vector3();
  base.render=(renderer,_write,read)=>{
    uniforms.sceneDepth.value=read.depthTexture;
    scale.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
    uniforms.opticCentre.value.set(camera.projectionMatrix.elements[8],camera.projectionMatrix.elements[9]);
    view.copy(moonDirection).transformDirection(camera.matrixWorldInverse);
    moonScreen.set(0,0,0);
    if(view.z<-.08){
      view.applyMatrix4(camera.projectionMatrix);
      const edge=Math.max(Math.abs(view.x),Math.abs(view.y));
      moonScreen.set(.5+.5*view.x,.5+.5*view.y,1-T.MathUtils.smoothstep(edge,.916,1.047));
    }
    let first=0,second=0;
    amber.set(0,0);
    for(const light of lamps){
      if(!light.visible||light.intensity<1)continue;
      spot.setFromMatrixPosition(light.matrixWorld);
      view.copy(spot).applyMatrix4(camera.matrixWorldInverse);
      if(view.z>1.3)continue;
      const score=light.intensity/(view.lengthSq()+5.);
      const power=Math.min(.83,light.intensity*.036);
      if(score>first){
        second=first;first=score;lights[1].copy(lights[0]);lights[0].copy(spot);amber.set(power,amber.x);
      }else if(score>second){second=score;lights[1].copy(spot);amber.y=power}
    }
    renderer.setRenderTarget(rt);quad.render(renderer);metrics.frames++;
  };
  composer.addPass(base);
  return {metrics,uniforms:{moonScreen:uniforms.moonScreen,shaftField:{value:beams},airField:{value:rt.texture},airPixels:{value:pixels}},
    dispose(){rt.dispose();mat.dispose();quad.dispose()}};
}
