import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import kit from './scans/harvest.glb?inline';
import ridges from './scans/fissures-color.jpg?inline';
import grain from './scans/fissures-grain.jpg?inline';
import texture from './scans/fissures-normal.jpg?inline';
import earth from './scans/loam-color.jpg?inline';
import dirt from './scans/loam-grain.jpg?inline';
import sand from './scans/loam-normal.jpg?inline';

const load=new T.TextureLoader();
const uploads:Promise<void>[]=[];
const maps=[ridges,grain,texture,earth,dirt,sand].map((url,i)=>{
  let ready!:()=>void,failed!:(e:unknown)=>void;
  uploads.push(new Promise<void>((resolve,reject)=>{ready=resolve;failed=reject}));
  const map=load.load(url,()=>ready(),undefined,failed);
  if(i%3===0)map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=2;
  return map;
});
export const groveBark=new T.MeshStandardMaterial({name:'Vỏ cây · 1 m',map:maps[0],roughnessMap:maps[1],
 normalMap:maps[2],normalScale:new T.Vector2(1.043,1.043),color:'#e5d3bd',roughness:.955,
 vertexColors:true,emissiveMap:maps[0],emissive:'#938885',emissiveIntensity:.296});
export const loam=maps.slice(3);
export const harvest=new Map<string,T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>>();
export const harvestReady=new GLTFLoader().loadAsync(kit).then(async({scene})=>{
  for(const key of ['Chanh','Luu']){
    for(let n=0;n<3;n++){
      const food=scene.getObjectByName(key+n) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      if(!food?.material.normalMap||!food.material.roughnessMap||!food.material.map)throw Error('Fruit · '+key+n);
      food.material.name=key==='Chanh'?'Chanh vàng':'Lựu';
      food.material.map.anisotropy=4;
      food.material.roughness=.773;
      food.material.emissiveMap=food.material.map;
      food.material.emissive.set('#fff0cf');
      food.material.emissiveIntensity=.147;
      harvest.set(key+n,food);
    }
  }
  // TextureLoader handles the upload. Ensure texture image data is decoded
  // before letting the player see a frame with unbound color or normal maps.
  await Promise.all(uploads);
});
