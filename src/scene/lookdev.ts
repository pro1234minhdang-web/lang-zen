import * as T from 'three';
import {CASTERS} from './shadowModel';
import {MIRROR} from './layers';
import { CSM } from 'three/addons/csm/CSM.js';

type Hook=T.Material['onBeforeCompile'];
/** Keep wind, embroidery, ripple, CSM and material programs composable. */
export function layer(mat:T.Material,id:string,patch:Hook){
  const before=mat.onBeforeCompile,cache=mat.customProgramCacheKey();
  mat.onBeforeCompile=function(s,r){before.call(this,s,r);patch.call(this,s,r)};
  mat.customProgramCacheKey=()=>cache+'|'+id;
  mat.needsUpdate=true;
}

export function glazed(mat:T.MeshPhysicalMaterial){
  mat.clearcoat=.82;
  mat.clearcoatRoughness=.169;
  mat.ior=1.51;
  mat.metalness=.024;
  mat.name='Men tro · '+mat.name;
  if(mat.normalMap)mat.normalScale.setScalar(.34);
  // Iron and mica specks suspended under a separate, smooth clear coat.
  // Derivative filtering dissolves the point highlights before they alias.
  layer(mat,'ash-glaze-3',s=>{
    s.vertexShader='varying vec3 mineralCoord;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      mat3 glazeAxis=mat3(modelMatrix);
      #ifdef USE_INSTANCING
        glazeAxis*=mat3(instanceMatrix);
      #endif
      mineralCoord=position*vec3(length(glazeAxis[0]),length(glazeAxis[1]),length(glazeAxis[2]))*205.;
    `);
    s.fragmentShader=`
      varying vec3 mineralCoord;
      vec3 mineralHash(vec3 p){
        p=fract(p*vec3(.1031,.11369,.13787));
        p+=dot(p,p.yzx+19.39);
        return fract((p.xxy+p.yzz)*p.zyx);
      }
    `+s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`
      #include <clearcoat_normal_fragment_maps>
      vec3 cell=floor(mineralCoord);
      vec3 grain=mineralHash(cell);
      float widthPx=length(fwidth(mineralCoord));
      float visibility=1.-smoothstep(.57,1.64,widthPx);
      vec3 offset=fract(mineralCoord)-(.23+.54*grain);
      float edge=length(offset);
      float fleck=visibility*(1.-smoothstep(.19,.29+min(.17,widthPx*.26),edge));
      float silica=fleck*step(.47,grain.y);
      float magnetite=fleck*(1.-step(.19,grain.y));
      vec3 worldAxis=grain-.5;
      vec3 tilt=mat3(viewMatrix)*worldAxis;
      normal=normalize(normal+silica*tilt*.72);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.615,.311),silica*.59)*(1.-magnetite*.61);
      metalnessFactor=mix(metalnessFactor,.66,silica);
      roughnessFactor=mix(roughnessFactor,.135,silica);
    `);
  });
  return mat;
}

// Light transmitted through a thin, folded lamina. Use the actual light
// directions and distances so a passing lantern illuminates the reverse.
export function leafLight(mat:T.MeshStandardMaterial){
  mat.side=T.DoubleSide;
  layer(mat,'lamina',s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      vec3 leafGlow=vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        vec3 sunAxis=directionalLights[0].direction;
        float backLit=pow(max(0.,dot(-geometryViewDir,sunAxis)),3.);
        leafGlow+=directionalLights[0].color*(.09+.27*backLit)*max(0.,-dot(geometryNormal,sunAxis));
      #endif
      #if NUM_POINT_LIGHTS > 0
        for(int lightId=0;lightId<NUM_POINT_LIGHTS;lightId++){
          vec3 delta=pointLights[lightId].position-geometryPosition;
          float len=length(delta);
          float radius=pointLights[lightId].distance;
          float attenuation=1.-smoothstep(0.,max(.001,radius),len);
          float inverse=1./max(.54,len*len);
          vec3 l=delta*inversesqrt(max(.0001,dot(delta,delta)));
          float thin=max(0.,-dot(geometryNormal,l));
          thin*=.14+.26*max(0.,-dot(l,geometryViewDir));
          leafGlow+=pointLights[lightId].color*attenuation*inverse*thin;
        }
      #endif
      reflectedLight.indirectDiffuse+=sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(.88,1.,.42)*leafGlow;
    `);
  });
}

type Report={splits:number[];map:number;refresh:number[]};
export function moonlight(scene:T.Scene,camera:T.PerspectiveCamera,low:boolean){
  const old=scene.getObjectByName('Festival moon') as T.DirectionalLight;
  const direction=old.target.position.clone().sub(old.position).normalize();
  const levels=low?[9,30]:[7,18,43],reach=levels[levels.length-1];
  const size=low?768:1280;
  // The addon ordinarily replaces shared chunks globally. Restrict it to
  // this scene, leaving the miniature workbench renderer independent.
  const original=[T.ShaderChunk.lights_fragment_begin,T.ShaderChunk.lights_pars_begin];
  const csm=new CSM({parent:scene,camera,cascades:levels.length,mode:'custom',maxFar:reach,
    customSplitsCallback:(_n,_near,far,breaks)=>{for(const d of levels)breaks.push(d/far)},
    lightDirection:direction,lightIntensity:old.intensity,shadowMapSize:size,
    lightNear:.15,lightFar:157,lightMargin:35,shadowBias:-.00013});
  // Three normally expands the entire BRDF once per point light. These
  // lamps are finite and cast no shadow maps. Bound the loop with a
  // uniform and reject only lights with exactly zero attenuation. Keep
  // the native CSM path and the stock loop for shadowed point lights.
  const pointLights:T.PointLight[]=[];
  scene.traverse(o=>{if(o instanceof T.PointLight)pointLights.push(o)});
  const localCount={value:pointLights.length};
  const shader=T.ShaderChunk.lights_fragment_begin;
  const where=shader.indexOf('for ( int i = 0; i < NUM_POINT_LIGHTS;');
  const start=shader.lastIndexOf('#pragma unroll_loop_start',where);
  const end=shader.indexOf('#pragma unroll_loop_end',where);
  const slim=where>=0&&start>=0&&end>where&&pointLights.every(o=>!o.castShadow);
  const loop=[
    'for(int k=0;k<min(villageLightCount,NUM_POINT_LIGHTS);k++){',
    '  pointLight=pointLights[k];',
    '  vec3 delta=pointLight.position-geometryPosition;',
    '  if(pointLight.distance>0. && dot(delta,delta)>=pointLight.distance*pointLight.distance)continue;',
    '  getPointLightInfo(pointLight,geometryPosition,directLight);',
    '  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);',
    '}'
  ].join('\n');
  const lights=(slim?shader.slice(0,start)+loop+shader.slice(end+'#pragma unroll_loop_end'.length):shader)
    .replace('dist / margin','dist / max(margin,1.e-7)')
    .replace('1.0 / EssMs','1.0 / max(.037,EssMs)'),decl=T.ShaderChunk.lights_pars_begin;
  [T.ShaderChunk.lights_fragment_begin,T.ShaderChunk.lights_pars_begin]=original;
  scene.remove(old,old.target);
  csm.fade=!low;
  csm.updateFrustums();
  for(const [i,light] of csm.lights.entries()){
    light.name='Trăng · '+levels[i]+' m';
    light.color.copy(old.color);
    light.layers.enable(MIRROR);
    light.shadow.camera.layers.enable(CASTERS);
    light.shadow.normalBias=(low?.026:.012)*(i+1);
    light.shadow.bias=-.000092*(1+i);
    light.shadow.radius=1.25;
    light.shadow.autoUpdate=false;
    light.shadow.needsUpdate=true;
  }
  const metrics:Report={splits:levels,map:size,refresh:levels.map(()=>0)};
  const added=new Set<T.Material>();
  function install(o:T.Object3D){
    if(!(o instanceof T.Mesh))return;
    const list=Array.isArray(o.material)?o.material:[o.material];
    for(const mat of list){
      if(added.has(mat)||!(mat instanceof T.MeshStandardMaterial||mat instanceof T.MeshPhongMaterial||mat instanceof T.MeshLambertMaterial))continue;
      const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
      csm.setupMaterial(mat);
      const init=mat.onBeforeCompile;
      mat.onBeforeCompile=function(s,r){
        previous.call(this,s,r);
        init.call(this,s,r);
        s.uniforms.villageLightCount=localCount;
        s.fragmentShader='uniform int villageLightCount;\n'+s.fragmentShader.replace('#include <lights_fragment_begin>',lights).replace('#include <lights_pars_begin>',decl);
      };
      mat.customProgramCacheKey=()=>key+'|moon'+levels.length;
      mat.needsUpdate=true;
      added.add(mat);
    }
  }
  scene.traverse(install);
  camera.traverse(install);
  const stamps=csm.lights.map(()=>({eye:camera.position.clone(),q:camera.quaternion.clone(),tick:-100}));
  let fov=0,aspect=0,tick=0;
  const projection=new T.Matrix4();
  return {
    metrics,
    prepare(){
      camera.updateMatrixWorld();
      const resize=camera.fov!==fov||camera.aspect!==aspect||!projection.equals(camera.projectionMatrix);
      if(resize){
        projection.copy(camera.projectionMatrix);
        fov=camera.fov;aspect=camera.aspect;csm.updateFrustums();
      }
      csm.update();
      let extra=false;
      csm.lights.forEach((light,i)=>{
        // Avoid concentrating the two distant maps on every mouse turn.
        // A cut, zoom or a large turn still refreshes all maps immediately.
        const last=stamps[i],age=tick-last.tick;
        const shift=camera.position.distanceToSquared(last.eye);
        const turn=camera.quaternion.angleTo(last.q);
        const force=resize||shift>4.4||turn>.414;
        const due=age>=(i===1?(low?4:3):7)||shift>1.14||turn>(i===1?.167:.233);
        const draw=i===0||force||(due&&(!extra||age>7));
        if(draw){
          last.eye.copy(camera.position);last.q.copy(camera.quaternion);
          last.tick=tick;metrics.refresh[i]++;
          if(i>0)extra=true;
        }
        light.shadow.needsUpdate=draw;
      });
      tick++;
    },
    dispose(){
      csm.lights.forEach(l=>l.shadow.dispose());
      csm.remove();csm.dispose();
    }
  };
}
