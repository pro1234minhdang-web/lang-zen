import * as T from 'three';

/** A separate caster layer lets a moving figure use the same joints for
 * shadows at every distance. Static trim and bevels are below this scale. */
export const CASTERS=5;
type Cell={lookup:Map<number,number>;xyz:number[];weight:number[];index:number[]};

export function staticShadows(scene:T.Scene,low:boolean){
  const cells=new Map<number,Cell>();
  const centre=new T.Vector3(),point=new T.Vector3(),matrix=new T.Matrix4();
  const pitch=low?.119:.076;
  let input=0,output=0,meshes=0;
  // Work in world coordinates so window bars, the wall and its return
  // share a grid. Do not alter the render mesh or the collision geometry.
  function add(g:T.BufferGeometry,world:T.Matrix4){
    if(!g.boundingSphere)g.computeBoundingSphere();
    centre.copy(g.boundingSphere!.center).applyMatrix4(world);
    const key=Math.floor(centre.x/12)*1000+Math.floor(centre.z/12);
    if(!cells.has(key))cells.set(key,{lookup:new Map(),xyz:[],weight:[],index:[]});
    const {lookup,xyz,weight,index}=cells.get(key)!;
    const v=g.attributes.position,ids=new Uint32Array(v.count);
    const count=g.index?.count??v.count;
    input+=count/3;
    if(g.boundingSphere!.radius*world.getMaxScaleOnAxis()<pitch*1.41)return;
    for(let j=0;j<v.count;j++){
      point.fromBufferAttribute(v,j).applyMatrix4(world);
      const id=(Math.round(point.x/pitch)*8192+Math.round(point.y/pitch))*8192+Math.round(point.z/pitch);
      let slot=lookup.get(id);
      if(slot===undefined){
        slot=weight.length;lookup.set(id,slot);
        xyz.push(point.x,point.y,point.z);weight.push(1);
      }else{
        const k=slot*3;
        xyz[k]+=point.x;xyz[k+1]+=point.y;xyz[k+2]+=point.z;weight[slot]++;
      }
      ids[j]=slot;
    }
    const src=g.index?.array;
    for(let i=0;i<count;i+=3){
      const a=ids[src?src[i]:i],b=ids[src?src[i+1]:i+1],c=ids[src?src[i+2]:i+2];
      if(a!==b&&a!==c&&b!==c)index.push(a,b,c);
    }
  }
  function collect(o:T.Object3D){
    if(!o.visible||o.userData.door||o.userData.lod||o.userData.villager||o.userData.interactive)return;
    if(o instanceof T.Mesh&&o.castShadow&&!(o instanceof T.SkinnedMesh)&&o.material instanceof T.Material&&!o.material.transparent&&!o.material.alphaTest){
      meshes++;o.castShadow=false;
      if(o instanceof T.InstancedMesh){
        for(let k=0;k<o.count;k++){
          o.getMatrixAt(k,matrix);matrix.premultiply(o.matrixWorld);add(o.geometry,matrix);
        }
      }else add(o.geometry,o.matrixWorld);
    }
    for(const obj of o.children)collect(obj);
  }
  scene.updateMatrixWorld(true);
  for(const root of scene.children)if(root.userData.building||root.name==='Timberwork')collect(root);
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  for(const {xyz,weight,index} of cells.values()){
    if(!index.length)continue;
    for(let i=0;i<weight.length;i++)for(let j=0;j<3;j++)xyz[3*i+j]/=weight[i];
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setIndex(index);
    const cast=new T.Mesh(geo,mat);cast.name='Bóng mái nhà';cast.layers.set(CASTERS);
    cast.userData.shadowProxy=true;cast.castShadow=true;
    cast.matrixAutoUpdate=false;scene.add(cast);output+=index.length/3;
  }
  scene.userData.casters={cells:cells.size,meshes,input,output,pitch};
}
