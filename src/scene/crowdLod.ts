import type {Sight} from './sight';
import * as T from 'three';
import {CASTERS} from './shadowModel';

/**
 * A distant resident is still articulated. Bake the tailor's grids in the rest
 * pose, retain the face atlas, weights and joints, then draw one skin. The main
 * rig, carried lanterns and head turns continue even while the fine mesh sleeps.
 */
export function fitCrowdLod(actor:T.Group,atlas:T.Texture){
  actor.updateWorldMatrix(true,true);
  const toLocal=actor.matrixWorld.clone().invert();
  const bones:T.Bone[]=[],rig=new Map<T.Object3D,number>();
  function slot(node:T.Object3D){
    let index=rig.get(node);
    if(index===undefined){
      const pivot=node instanceof T.Bone?node:new T.Bone();
      if(pivot!==node)node.add(pivot);
      index=bones.push(pivot)-1;rig.set(node,index);
    }
    return index;
  }
  const points:number[]=[],uv:number[]=[],colors:number[]=[],tri:number[]=[],slots:number[]=[],weights:number[]=[];
  const sources:T.Mesh[]=[],v=new T.Vector3();
  actor.traverse(o=>{if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&!o.material.transparent)sources.push(o)});
  const detailed:T.Mesh[]=[];
  for(const mesh of sources){
    const geo=mesh.geometry,mat=mesh.material as T.MeshStandardMaterial;
    const parent=mesh.parent!;
    if(mesh.userData.portraitDetail||parent.name==='pole'||mesh.name==='star'||mat.emissiveIntensity>1.2)continue;
    detailed.push(mesh);mesh.castShadow=false;
    const {position,uv:coords,color,skinWeight,skinIndex}=geo.attributes;
    const m=toLocal.clone().multiply(mesh.matrixWorld);
    const skinned=mesh instanceof T.SkinnedMesh&&!mesh.userData.fingerRig;
    const face=mat.map===atlas;
    const grid=geo.userData.rings as [number,number]|undefined;
    const tint=mat.color.clone().multiplyScalar(face?1.16:1);
    if(!grid){
      geo.computeBoundingBox();
      const box=geo.boundingBox!.getSize(v);
      if(box.length()<.042||mat.metalness>.08)continue;
    }
    const links=skinned?mesh.skeleton.bones.map(slot):[slot(parent),0];
    function point(i:number){
      if(mesh.morphTargetInfluences)T.Mesh.prototype.getVertexPosition.call(mesh,i,v).applyMatrix4(m);else v.fromBufferAttribute(position,i).applyMatrix4(m);
      points.push(v.x,v.y,v.z);
      if(face)uv.push(coords.getX(i),coords.getY(i));else uv.push(-1,-1);
      const w=skinned&&skinWeight?skinWeight.getY(i):0;
      const id=skinned?skinIndex.getX(i):0,tip=skinned?skinIndex.getY(i):1;
      slots.push(links[id],links[tip],0,0);weights.push(1-w,w,0,0);
      const shade=color&&mat.vertexColors?Math.max(.35,color.getX(i)):1;
      colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
      return points.length/3-1;
    }
    if(geo.userData.dressPattern){
      const start=geo.userData.dressPattern;
      const strip=(cols:number,rows:number,at:(i:number,j:number)=>number)=>{
        const base=points.length/3;
        for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
          point(at(i,j));
          if(i<cols&&j<rows){
            const a=base+j*(cols+1)+i,b=a+cols+1;
            tri.push(a,b,a+1,b,b+1,a+1);
          }
        }
      };
      strip(16,9,(i,j)=>Math.round(i*44/16)+45*Math.round(j*start/(45*9)));
      for(let s=0;s<2;s++)strip(8,7,(i,j)=>{
        const x=Math.round(i*22/8),y=Math.round(j*20/7);
        return y===0?start+(x+(s?33:11))%44:start+45+(20*s+y-1)*23+x;
      });
    }else if(grid){
      const [w,h]=grid,base=points.length/3;
      const across=Math.min(w,face?18:parent.name==='head'?16:mesh.name==='silk'?7:10);
      const high=Math.min(h,face?13:mesh.name==='silk'?5:8);
      for(let j=0;j<=high;j++)for(let i=0;i<=across;i++){
        point(Math.round(j*h/high)*(w+1)+Math.round(i*w/across));
        if(i<across&&j<high){
          const a=base+j*(across+1)+i,b=a+across+1;
          tri.push(a,b,a+1,b,b+1,a+1);
        }
      }
    }else{
      // Weld fine strands, the insides of ears and individual fingers at
      // sub-pixel scale. Keep the bun, braid, palm and conical hat in profile.
      const table=new Map<number,number>(),ids:number[]=[];
      const unit=parent.name==='wrist'?.016:parent.name==='head'?.021:.033;
      for(let i=0;i<position.count;i++){
        if(mesh.morphTargetInfluences)T.Mesh.prototype.getVertexPosition.call(mesh,i,v).applyMatrix4(m);else v.fromBufferAttribute(position,i).applyMatrix4(m);
        const key=Math.round(v.x/unit)*65536+Math.round(v.y/unit)*256+Math.round(v.z/unit);
        let n=table.get(key);
        if(n===undefined){n=point(i);table.set(key,n)}
        ids.push(n);
      }
      const count=geo.index?.count??position.count,used=new Set<number>();
      for(let i=0;i<count;i+=3){
        const a=ids[geo.index?geo.index.getX(i):i],b=ids[geo.index?geo.index.getX(i+1):i+1],c=ids[geo.index?geo.index.getX(i+2):i+2];
        if(a===b||b===c||a===c)continue;
        const lo=Math.min(a,b,c),hi=Math.max(a,b,c),key=(lo*8192+hi)*8192+(a+b+c-lo-hi);
        if(used.has(key))continue;
        used.add(key);tri.push(a,b,c);
      }
    }
    const details=geo.userData.sleeves;
    if(details){
      // The coarse bodice retains its full-width ring underneath the two
      // caps. Each low sleeve continues to bend at the real elbow.
      const steps=[0,3,5,8,11,14,17,20,24,27,31,33];
      for(const {first,side} of details.sleeves){
        const start=points.length/3;
        for(let j=0;j<steps.length;j++)for(let i=0;i<9;i++){
          point(first+details.n*steps[j]+4*i);
          if(j>0){
            const a=start+(j-1)*9+i,b=a+9,c=start+(j-1)*9+(i+1)%9,d=c+9;
            if(side===1)tri.push(a,b,c,c,b,d);else tri.push(a,c,b,c,d,b);
          }
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(slots,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geo.setIndex(tri);geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.78,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=mix(vec3(1.),texture2D(map,vMapUv).rgb,step(0.,vMapUv.x));');
  };
  mat.customProgramCacheKey=()=>'crowd-atlas';
  const distant=new T.SkinnedMesh(geo,mat);
  distant.name='Walking figure';distant.castShadow=distant.receiveShadow=true;
  actor.add(distant);
  actor.updateWorldMatrix(true,true);
  const skeleton=new T.Skeleton(bones);
  distant.bind(skeleton);
  distant.boundingSphere=new T.Sphere(new T.Vector3(0,.85,0),1.25);
  geo.addEventListener('dispose',()=>skeleton.dispose());
  // Keep the single deformable skin active for all shadow cascades. Camera
  // and mirror layers only see it in the distance. Preserve the pole and
  // other independently articulated props through the transition.
  distant.layers.set(CASTERS);distant.userData.crowdSkin=true;
  let coarse=false;
  const centre=new T.Vector3();
  actor.userData.lod=(_eye:T.Vector3,_scale:number,view?:Sight)=>{
    centre.copy(actor.position);centre.y+=.913*actor.scale.y;
    const seen=!view||view.primary(centre,1.19*actor.scale.y);
    actor.userData.onScreen=seen;
    // Hands and seam edges span about 15 mm. A zoom lens can resolve them
    // from across the square. Mirror and shadow views keep the shared skin.
    const far=!!view&&!(actor.userData.speaking||actor.userData.engaged)&&
      (!seen||view.density(centre,.32)*.015*actor.scale.y<(coarse?1.105:.882));
    actor.userData.coarsePose=far;
    if(far!==coarse){
      for(const piece of detailed)piece.visible=!far;
      coarse=far;
      for(const channel of [0,4])if(far)distant.layers.enable(channel);else distant.layers.disable(channel);
    }
  };
}
