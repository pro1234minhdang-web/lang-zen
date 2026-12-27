import * as T from 'three';
import {MIRROR} from './layers';
import { layer } from './lookdev';
import type { WaterBody } from './fluidMesh';

// One projected, obliquely clipped view, chosen by the nearest visible pond.
// Reuse the last projection between captures. A ripple still moves the sample
// each frame because it comes from the normal of the current solved surface.
export function waterMirror(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,bodies:WaterBody[],low:boolean){
  const rt=new T.WebGLRenderTarget(low?212:480,low?224:284,{
    type:T.HalfFloatType,depthBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  rt.texture.name='Ảnh nước';
  const virtual=new T.PerspectiveCamera();
  virtual.layers.set(MIRROR);
  const vp=new T.Matrix4(),frustum=new T.Frustum(),axis=new T.Vector3(),plane=new T.Plane();
  const clip=new T.Vector4(),corner=new T.Vector4(),eye=new T.Vector3(1e5,1e5,1e5),rotation=new T.Quaternion();
  let stamp=-10,selection=-1;
  const metrics={captures:0,body:'',draws:0,triangles:0,size:[rt.width,rt.height],strength:0};
  const used=new Set<T.Material>();
  type Reflector=Pick<WaterBody,'mesh'|'name'|'y'|'bounds'>;
  const surfaces:Reflector[]=[...bodies];
  if(scene.userData.iceShelf)surfaces.push(scene.userData.iceShelf);
  const bodiesInfo=surfaces.map((body)=>{
    const frozen=body.name==='tarn';
    const mesh=body.mesh;
    if(used.has(mesh.material as T.Material))mesh.material=(mesh.material as T.Material).clone();
    const mat=mesh.material as T.MeshPhysicalMaterial;
    used.add(mat);
    const amount={value:0};
    const bounds=body.bounds;
    const box=new T.Box3(new T.Vector3(bounds.minX,body.y-.07,bounds.minZ),new T.Vector3(bounds.maxX,body.y+.14,bounds.maxZ));
    const span=body.name==='river'?(low?10.5:16.4):body.name==='spring-basin'?4.3:frozen?15.7:8.2;
    layer(mat,frozen?'rime-mirror':'mirror',s=>{
      s.uniforms.mirrorVP={value:vp};
      s.uniforms.sceneReflection={value:rt.texture};
      s.uniforms.mirrorMix=amount;
      s.vertexShader='uniform mat4 mirrorVP; varying vec4 projectedWater;\n'+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        projectedWater=mirrorVP*modelMatrix*vec4(transformed,1.);
      `);
      if(frozen){
        s.uniforms.frostMap={value:scene.userData.plumes.texture};
        s.vertexShader='varying vec3 crystal;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncrystal=position;');
        s.fragmentShader='precision highp sampler3D;uniform sampler3D frostMap;uniform sampler2D sceneReflection;uniform float mirrorMix;varying vec3 crystal;varying vec4 projectedWater;\n'+
          s.fragmentShader.replace('#include <opaque_fragment>',`
            vec2 rimSpace=crystal.xz/vec2(4.91,4.34);
            float mist=texture(frostMap,crystal*.249+vec3(.041,.752,.031)).r;
            float etch=texture(frostMap,crystal*1.361+vec3(.131,.174,.756)).r;
            float rime=smoothstep(.783,1.065,length(rimSpace)+.172*(mist-.5)+.091*(etch-.5));
            vec2 hit=projectedWater.xy/projectedWater.w*.5+.5;
            vec2 edge=min(hit,vec2(1.)-hit);
            float clipFade=smoothstep(.0,.035,min(edge.x,edge.y))*step(0.,projectedWater.w);
            vec3 mirrorColor=textureLod(sceneReflection,hit,.072+2.53*rime).rgb;
            float polished=clipFade*mirrorMix*(.956-.66*rime);
            outgoingLight=mix(outgoingLight,mirrorColor*vec3(.88,.97,1.)+vec3(.012,.022,.043),polished);
            outgoingLight+=vec3(.17,.25,.35)*rime*(.633+mist*.66+etch*.749);
            outgoingLight+=.025*vec3(.49,.72,.91)*pow(etch,5.);
            #include <opaque_fragment>
          `);
        return;
      }
      s.fragmentShader='uniform sampler2D sceneReflection;uniform float mirrorMix;varying vec4 projectedWater;\n'+
      s.fragmentShader.replace('#include <opaque_fragment>',`
        if(mirrorMix>.001&&projectedWater.w>0.){
          vec2 uvWater=projectedWater.xy/projectedWater.w*.5+.5;
          vec3 baseUp=mat3(viewMatrix)*vec3(0.,1.,0.);
          vec2 slant=(normal-baseUp).xy;
          vec2 warped=uvWater+clamp(vec2(-.12,.147)*slant,vec2(-.033),vec2(.033));
          vec2 sides=min(warped,vec2(1.)-warped);
          float border=smoothstep(0.,.052,min(sides.x,sides.y));
          float fresnel=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
          vec3 shore=textureLod(sceneReflection,warped,.25+clamp(length(slant)*4.2,0.,2.5)).rgb;
          float alpha=mirrorMix*border*(.44+.46*fresnel);
          outgoingLight=mix(outgoingLight,shore*vec3(.87,.96,1.),alpha);
        }
        #include <opaque_fragment>
      `);
    });
    return {box,amount,span,body,distance:0};
  });

  // Only world-scale surfaces, lit lantern bodies, scenery and moving people
  // can contribute. Omit interiors, camera hands, water and tiny ornaments.
  const reflectables:{item:T.Mesh;bounds:T.Sphere}[]=[];
  const identity=new T.Sphere(),worldBounds=new T.Sphere();
  scene.updateMatrixWorld(true);
  function collect(o:T.Object3D){
    if(o.userData.crowdSkin||o.userData.shadowProxy||o===camera||o.userData.waterName||o.name==='furniture'||o.name==='Timberwork'||o.name==='road')return;
    if(o instanceof T.Light||o instanceof T.Points||o instanceof T.Sprite)o.layers.enable(MIRROR);
    if(o instanceof T.Mesh){
      if(o instanceof T.InstancedMesh){
        if(o.name.startsWith('silk-')||o.name==='Gạch chịu lửa'||o.name.startsWith('Stone')||o.count<55)o.layers.enable(MIRROR);
      }else if(o instanceof T.SkinnedMesh||o.name==='portrait'){
        o.layers.enable(MIRROR);
      }else{
        const geo=o.geometry;
        if(!geo.boundingSphere)geo.computeBoundingSphere();
        identity.copy(geo.boundingSphere).applyMatrix4(o.matrixWorld);
        if(identity.radius>.188||!o.frustumCulled){
          reflectables.push({item:o,bounds:geo.boundingSphere});
        }
      }
    }
    for(const child of o.children)collect(child);
  }
  collect(scene);
  function update(t:number){
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const pos=camera.position;
    let next=-1,near=Infinity;
    for(const [i,b] of bodiesInfo.entries()){
      b.amount.value=0;
      if(pos.y<=b.body.y+.14||!frustum.intersectsBox(b.box))continue;
      b.distance=b.box.distanceToPoint(pos);
      if(b.distance<b.span&&b.distance<near){
        next=i;near=b.distance;
      }
    }
    if(next<0){
      metrics.body='';metrics.strength=0;selection=-1;return;
    }
    const info=bodiesInfo[next],h=info.body.y;
    metrics.body=info.body.name;
    info.amount.value=metrics.strength=1-T.MathUtils.smoothstep(near,info.span*.61,info.span);
    if(next===selection&&eye.distanceToSquared(pos)<.21&&rotation.angleTo(camera.quaternion)<.092&&
      Math.abs(virtual.fov-camera.fov)<1&&t-stamp<(low?.153:.066))return;
    selection=next;eye.copy(pos);rotation.copy(camera.quaternion);stamp=t;
    virtual.position.copy(pos);virtual.position.y=2*h-pos.y;
    camera.getWorldDirection(axis);axis.y*=-1;
    virtual.up.set(0,1,0).applyQuaternion(camera.quaternion);virtual.up.y*=-1;
    virtual.lookAt(axis.add(virtual.position));
    virtual.fov=camera.fov;virtual.aspect=camera.aspect;
    virtual.projectionMatrix.copy(camera.projectionMatrix);
    virtual.updateMatrixWorld(true);
    // Lengyel-style oblique near plane in reflected camera space. It removes
    // the submerged bank plinth without clipping distant mountains.
    plane.setComponents(0,1,0,-h+.014).applyMatrix4(virtual.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    corner.set(Math.sign(clip.x)||1,Math.sign(clip.y)||1,1,1).applyMatrix4(camera.projectionMatrixInverse);
    clip.multiplyScalar(2/clip.dot(corner));
    const e=virtual.projectionMatrix.elements;
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
    virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
    vp.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    for(const {item,bounds} of reflectables){
      worldBounds.copy(bounds).applyMatrix4(item.matrixWorld);
      if(!item.frustumCulled||frustum.intersectsSphere(worldBounds))item.layers.enable(MIRROR);
      else item.layers.disable(MIRROR);
    }
    const previous=renderer.getRenderTarget();
    const auto=renderer.shadowMap.autoUpdate,dirty=renderer.shadowMap.needsUpdate;
    const xr=renderer.xr.enabled;
    const before=renderer.info.autoReset?0:renderer.info.render.triangles;
    const calls=renderer.info.autoReset?0:renderer.info.render.calls;
    try{
      renderer.xr.enabled=false;
      renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(rt);renderer.clear();
      renderer.render(scene,virtual);
      metrics.triangles=renderer.info.render.triangles-before;
      metrics.draws=renderer.info.render.calls-calls;
      metrics.captures++;
    }finally{
      renderer.xr.enabled=xr;renderer.shadowMap.autoUpdate=auto;renderer.shadowMap.needsUpdate=dirty;
      renderer.setRenderTarget(previous);
    }
  }
  return {update,metrics,dispose(){rt.dispose()}};
}

// Convert a world-space contact to the solver's non-square cells. The solver
// then propagates and damps the impulse, including under nearby floating props.
export function splash(body:WaterBody,x:number,z:number,power=.124){
  const f=body.fluid;
  const i=(x-body.bounds.minX)/f.dx,j=(z-body.bounds.minZ)/f.dz;
  if(i<0||i>f.nx-1||j<0||j>f.nz-1)return false;
  if(f.shape==='ellipse'&&((x-body.x)*2/f.width)**2+((z-body.z)*2/f.depth)**2>1)return false;
  f.disturb(i,j,power,1.08);
  f.disturb(i,j,-power*.212,2.26);
  return true;
}
