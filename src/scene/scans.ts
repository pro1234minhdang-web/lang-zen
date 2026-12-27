import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import outcrops from './scans/outcrops.glb?inline';
import rockColor from './scans/scree-albedo.jpg?inline';
import rockNormal from './scans/scree-normal.jpg?inline';
import rockRelief from './scans/scree-relief.png?inline';
import woodColor from './scans/planks-albedo.jpg?inline';
import woodNormal from './scans/planks-normal.jpg?inline';
import woodRelief from './scans/planks-relief.png?inline';
import { layer } from './lookdev';

const tex=new T.TextureLoader();
export const scansReady=Promise.all([
  new GLTFLoader().loadAsync(outcrops),
  ...[rockColor,rockNormal,rockRelief,woodColor,woodNormal,woodRelief].map(url=>tex.loadAsync(url))
] as const);
export type ScanAssets=Awaited<typeof scansReady>;

function reliefMaterial(data:T.Texture[],wood:boolean,low:boolean){
  const [map,normalMap,roughnessMap]=data;
  for(const t of data){
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=low?2:4;
    t.needsUpdate=true;
  }
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:1,color:wood?'#ffebcd':'#f7f4ec',
    normalScale:new T.Vector2(wood?.88:1.05,wood?.88:1.05)});
  mat.name=wood?'Bến · planks / 1.80 m':'Lối đá · scree / 3.00 m';
  const layers=low?10:22;
  // March from the high surface down to the first crossing, then interpolate
  // the bracket. Explicit gradients keep mips stable across divergent rays.
  layer(mat,'pom-'+layers+(wood?'-wood':'-grit'),s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 coord=vMapUv, dxUv=dFdx(coord),dyUv=dFdy(coord);
      vec3 baseNormal=normalize(vNormal);
      mat3 bevelFrame=getTangentFrame(-vViewPosition,baseNormal,coord);
      vec3 ray=normalize(vViewPosition)*bevelFrame;
      float inRange=(1.-smoothstep(${low?'3.':'5.'},${low?'6.':'10.'},length(vViewPosition)))*smoothstep(.045,.17,ray.z);
      float layerOcclusion=1.;
      if(inRange>.012){
        float depthUv=${wood?'.0063':'.020'}*inRange;
        vec2 trace=ray.xy/max(ray.z,.15)*depthUv;
        float strideZ=1./floor(mix(float(${layers}),6.,clamp(ray.z,0.,1.)));
        vec2 start=coord+trace*.49;
        float prev=1.,z=0.;
        for(int i=0;i<=${layers};++i){
          vec2 probe=start-trace*z;
          float gap=1.-textureGrad(roughnessMap,probe,dxUv,dyUv).r-z;
          if(gap<=0.||i==${layers}){
            z-=strideZ*clamp((-gap)/max(.00001,prev-gap),0.,1.);
            break;
          }
          prev=gap;z+=strideZ;
        }
        coord=start-trace*z;
        layerOcclusion=1.-smoothstep(.39,.87,z)*${wood?'.28':'.42'}*inRange;
      }
      diffuseColor*=textureGrad(map,coord,dxUv,dyUv);
      diffuseColor.rgb*=layerOcclusion;
    `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=roughness*textureGrad(roughnessMap,coord,dxUv,dyUv).g;
    `).replace('#include <normal_fragment_maps>',`
      vec3 mapN=textureGrad(normalMap,coord,dxUv,dyUv).xyz*2.-1.;
      mapN.xy*=normalScale;normal=normalize(tbn*mapN);
    `);
  });
  return mat;
}

export function stoneKit(scene:T.Scene,data:ScanAssets,low:boolean){
  const [model,...maps]=data;
  const scree=reliefMaterial(maps.slice(0,3),false,low);
  const planks=reliefMaterial(maps.slice(3),true,low);
  const c=document.createElement('canvas');c.width=c.height=512;
  const ctx=c.getContext('2d')!;
  ctx.drawImage(maps[2].image as CanvasImageSource,0,0,512,512);
  const pixels=ctx.getImageData(0,0,512,512).data;
  function height(u:number,v:number){
    return (pixels[4*((Math.floor(512*(1-v))&511)*512+(Math.floor(512*u)&511))]/255-.46)*.073;
  }
  const groups:T.Matrix4[][]=Array.from({length:6},()=>[]);
  const item=new T.Object3D();
  function rock(id:number,x:number,y:number,z:number,w:number,h:number,d:number,turn=0,roll=0){
    item.position.set(x,y,z);item.rotation.set(0,turn,roll,'YXZ');item.scale.set(w,h,d);item.updateMatrix();
    groups[id%6].push(item.matrix.clone());
  }
  function build(){
    const kit=new T.Group();kit.name='Đá phủ rêu';scene.add(kit);
    const materials=new Set<T.MeshStandardMaterial>();
    groups.forEach((list,i)=>{
      if(!list.length)return;
      const part=(level:string)=>model.scene.getObjectByName('Stone'+(i+1)+level) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      const source=part('Near'),far=part('Far');
      const mat=source.material;
      if(!materials.has(mat)){
        mat.name='Moss · scanned stone';
        mat.roughness=.93;
        mat.emissiveMap=mat.map;mat.emissive.set('#93a1b8');mat.emissiveIntensity=.317;
        mat.normalScale.set(.84,-.84);
        if(mat.map)mat.map.anisotropy=4;
        materials.add(mat);
      }
      const block=new T.InstancedMesh(source.geometry,mat,list.length);
      block.name=source.name;block.castShadow=block.receiveShadow=true;
      block.userData.coarse=far.geometry;
      block.userData.deviation=.023;
      list.forEach((matrix,k)=>block.setMatrixAt(k,matrix));
      kit.add(block);
    });
    kit.userData.amount=groups.reduce((sum,l)=>sum+l.length,0);
    return kit;
  }
  function dispose(){
    maps.forEach(t=>t.dispose());
    model.scene.traverse(o=>{
      if(o instanceof T.Mesh)for(const item of Object.values(o.material))if(item instanceof T.Texture)item.dispose();
    });
  }
  return {scree,planks,rock,build,height,dispose};
}
export type StoneKit=ReturnType<typeof stoneKit>;
