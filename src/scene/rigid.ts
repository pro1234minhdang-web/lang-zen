import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Batch only parts rigid in their parent's space. Mesh attributes and face
// winding survive a mirrored door panel or an asymmetric window recess.
export function rigidPieces(root:T.Object3D,mode:'house'|'room'|'hinge'|'street'){
  const inverse=new T.Matrix4(),offset=new T.Matrix4(),m=new T.Matrix4();
  const groups=new Map<string,T.Mesh[]>();
  root.updateWorldMatrix(true,true);
  inverse.copy(root.matrixWorld).invert();
  function visit(node:T.Object3D){
    if(node!==root&&(!node.visible||node.userData.lod||node.userData.door||
      node.userData.interactive||node.userData.villager||node.userData.dining||
      node.name==='furniture'))return;
    if(node instanceof T.Mesh){
      const item=node;
      if(mode==='street')for(const child of node.children)visit(child);
      if(item.children.length||item instanceof T.SkinnedMesh||item.morphTargetInfluences||
         item.name&&item.name!=='Timberwork'||item.userData.coarse||item.userData.deviation||
         item.material?.transparent||Array.isArray(item.material)||item.renderOrder!==0)return;
      const g=item.geometry as T.BufferGeometry;
      if(!g.attributes.normal||g.drawRange.count!==Infinity||item.material.userData.windClock)return;
      if(item instanceof T.InstancedMesh&&(mode!=='room'||item.instanceColor||
         item.count*g.attributes.position.count>3400))return;
      const key=[item.material.uuid,+item.castShadow,+item.receiveShadow,item.layers.mask,
        Object.keys(g.attributes).sort().join('/')].join(',');
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push(item);
      return;
    }
    for(const child of node.children)visit(child);
  }
  visit(root);
  let saved=0;
  for(const list of groups.values()){
    if(list.length<2)continue;
    const geometries:T.BufferGeometry[]=[];
    for(const piece of list){
      const count=piece instanceof T.InstancedMesh?piece.count:1;
      for(let i=0;i<count;i++){
        const g=piece.geometry.clone() as T.BufferGeometry;
        m.multiplyMatrices(inverse,piece.matrixWorld);
        if(piece instanceof T.InstancedMesh){
          piece.getMatrixAt(i,offset);
          m.multiply(offset);
        }
        g.applyMatrix4(m);
        if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
        if(m.determinant()<0){
          const a=g.index!.array;
          for(let k=0;k<a.length;k+=3){const b=a[k];a[k]=a[k+2];a[k+2]=b}
        }
        geometries.push(g);
      }
    }
    const geo=mergeGeometries(geometries);
    if(!geo)continue;
    const first=list[0];
    const mesh=new T.Mesh(geo,first.material);
    mesh.layers.mask=first.layers.mask;
    mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
    mesh.name=mode==='street'?root.userData.fixedFrame:mode==='house'?'Khung nhà':mode==='room'?'Đồ gỗ':'Cánh cửa';
    root.add(mesh);
    for(const g of geometries)g.dispose();
    for(const item of list)item.removeFromParent();
    saved+=list.length-1;
  }
  return saved;
}

/** No need to reconstruct fixed woodwork's local matrices for the moon,
 * mirror and main views. Never freeze children of a moving transform. */
export function prepareHouses(scene:T.Scene){
  let saved=0,locked=0;
  for(const root of scene.children){
    if(root.userData.building)saved+=rigidPieces(root,'house');
    else if(root.name==='furniture')saved+=rigidPieces(root,'room');
    else if(root.userData.fixedFrame)saved+=rigidPieces(root,'street');
    else continue;
    root.updateWorldMatrix(true,true);
    const fixed=(node:T.Object3D)=>{
      if(node.userData.lod||node.userData.interactive||node.userData.door||node.userData.dining||
        node instanceof T.SkinnedMesh||node instanceof T.Bone||node instanceof T.Sprite)return;
      node.matrixAutoUpdate=false;
      node.matrixWorldAutoUpdate=false;
      locked++;
      for(const part of node.children)fixed(part);
    };
    fixed(root);
  }
  scene.userData.staticParts={saved,locked};
}
