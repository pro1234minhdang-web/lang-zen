import {indexLane} from './indexLane';
import type {Sight} from './sight';
import * as T from 'three';
import {cols,rows,west,north,gridStep,groundPixels,landHeight,communities,drainage} from '../land';
import type {SceneMaterials} from './architecture';
import type {StoneKit} from './scans';
import {loam} from './gardenAssets';
import {layer} from './lookdev';

function soil(m:SceneMaterials,stone:StoneKit){
  const mask=new T.DataTexture(groundPixels,cols,rows,T.RGBAFormat);
  mask.name='Phù sa';mask.needsUpdate=true;
  mask.minFilter=mask.magFilter=T.LinearFilter;
  const dirt=m.ground.clone();
  dirt.name='Cỏ, phù sa và sỏi';dirt.color.set('#d4e0b4');
  dirt.emissive.set('#0a1608');dirt.emissiveIntensity=.486;
  dirt.addEventListener('dispose',()=>mask.dispose());
  layer(dirt,'soil-mix',s=>{
    Object.assign(s.uniforms,{
      sediment:{value:mask},earth:{value:loam[0]},earthGrain:{value:loam[1]},earthN:{value:loam[2]},
      scree:{value:stone.scree.map},screeGrain:{value:stone.scree.roughnessMap},screeN:{value:stone.scree.normalMap}
    });
    s.vertexShader='varying vec2 yard;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      yard=position.xz*vec2(1.,-1.);
    `);
    s.fragmentShader='uniform sampler2D sediment,earth,earthGrain,earthN,scree,screeGrain,screeN;varying vec2 yard;\n'+s.fragmentShader
    .replace('#include <map_fragment>',`
      vec2 soilUV=(yard*vec2(1.,-1.)-vec2(${west}.,${north}.))/${gridStep};
      vec3 survey=texture2D(sediment,(soilUV+.5)/vec2(${cols}.,${rows}.)).rgb;
      vec2 tL=yard/3.15,tS=yard/3.;
      vec2 l=texture2D(earthGrain,tL).rg, r=texture2D(screeGrain,tS).rg;
      vec3 w=max(vec3(0.),vec3(1.-survey.x-survey.y,survey.xy));
      w*=vec3(.96,.52+1.45*l.r,.46+1.85*r.r);
      w/=max(.001,dot(w,vec3(1.)));
      vec3 turf=texture2D(map,vMapUv).rgb*diffuseColor.rgb;
      vec3 dirt=texture2D(earth,tL).rgb*vec3(.917,.842,.749);
      vec3 gravel=texture2D(scree,tS).rgb*vec3(.784,.832,.844);
      diffuseColor.rgb=(w.x*turf+w.y*dirt+w.z*gravel)*(1.-.261*survey.b);
    `)
    .replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=clamp(dot(w,vec3(.956,l.g,r.g))-.23*survey.b,.34,1.);
    `)
    .replace('#include <normal_fragment_maps>',`
      vec3 n1=texture2D(normalMap,vNormalMapUv).rgb*2.-1.;
      vec3 n2=texture2D(earthN,tL).rgb*2.-1.;
      vec3 n3=texture2D(screeN,tS).rgb*2.-1.;
      n1.xy*=.39;n2.xy*=.81;
      normal=normalize(tbn*normalize(w.x*n1+w.y*n2+w.z*n3));
    `);
  });
  return dirt;
}

/** Fixed survey tiles. No moving origin. A shared vertex grid retains the
 * scanned heights, shading normals and UVs even when neighbouring patches
 * use different detail levels. Only the visible index list changes. */
export function terrain(scene:T.Scene,m:SceneMaterials,stone:StoneKit,low:boolean){
  const size=32,side=size*gridStep,levels=[1,2,4,8,16];
  const nx=Math.ceil((cols-1)/size),nz=Math.ceil((rows-1)/size);
  const stride=nx*size+1,height=nz*size+1,total=stride*height;
  const p=new Float32Array(total*3),n=new Int16Array(total*3),uv=new Float32Array(total*2);
  const vertex=(i:number,j:number)=>i+j*stride;
  for(let j=0;j<height;j++)for(let i=0;i<stride;i++){
    const k=vertex(i,j),x=west+i*gridStep,z=north+j*gridStep;
    p[3*k]=x;p[3*k+1]=landHeight(x,z);p[3*k+2]=z;
    uv[2*k]=x/81;uv[2*k+1]=-z/81;
  }
  const bed=(i:number,j:number)=>p[3*vertex(i,j)+1];
  for(let j=0;j<height;j++)for(let i=0;i<stride;i++){
    const gx=bed(Math.max(0,i-1),j)-bed(Math.min(stride-1,i+1),j);
    const gz=bed(i,Math.max(0,j-1))-bed(i,Math.min(height-1,j+1));
    const q=32767/Math.sqrt(gx*gx+4*gridStep*gridStep+gz*gz),k=3*vertex(i,j);
    n[k]=Math.round(gx*q);n[k+1]=Math.round(2*gridStep*q);n[k+2]=Math.round(gz*q);
  }

  // Measure the departure from each coarser triangulation against the
  // actual survey. Flat paddies can skip tens of thousands of coplanar
  // triangles while a ridge on the far shore can keep the native samples.
  const tiles=Array.from({length:nx*nz},(_,id)=>{
    const x=id%nx,z=Math.floor(id/nx),u=x*size,v=z*size;
    let bottom=Infinity,top=-Infinity;
    const deviations=levels.map(step=>{
      let max=0;
      for(let j=0;j<size;j+=step)for(let i=0;i<size;i+=step){
        const a=bed(u+i,v+j),b=bed(u+i,v+j+step);
        const c=bed(u+i+step,v+j+step),d=bed(u+i+step,v+j);
        if(step===1){
          bottom=Math.min(bottom,a,b,c,d);top=Math.max(top,a,b,c,d);
          continue;
        }
        for(let y=0;y<=step;y++)for(let k=0;k<=step;k++){
          const du=k/step,dv=y/step;
          const approx=du+dv<=1?a+(b-a)*dv+(d-a)*du:c+(b-c)*(1-du)+(d-c)*(1-dv);
          max=Math.max(max,Math.abs(bed(u+i+k,v+j+y)-approx));
        }
      }
      return max;
    });
    const box=new T.Box3(new T.Vector3(west+x*side,bottom,north+z*side),
      new T.Vector3(west+(x+1)*side,top,north+(z+1)*side));
    return {id,x,z,box,centre:box.getCenter(new T.Vector3()),extent:box.getSize(new T.Vector3()).multiplyScalar(.5),
      start:vertex(u,v),deviations,level:-1};
  });
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(p,3));
  geom.setAttribute('normal',new T.BufferAttribute(n,3,true));
  geom.setAttribute('uv',new T.BufferAttribute(uv,2));
  const grid=new T.Mesh(geom,soil(m,stone));
  grid.name='Địa hình · ô khảo sát';
  grid.receiveShadow=true;
  grid.frustumCulled=false;
  const group=new T.Group();group.name='Đồng bằng';
  group.add(grid);scene.add(group);
  const report=scene.userData.landscape={drainage,communities,steps:levels.map(s=>s*gridStep),
    updates:0,triangles:0,join:0,joins:0,tiles:tiles.length,shown:0,visible:[0,0,0,0,0],patterns:0,mode:'camera'};
  // A coarse square adjoining a finer neighbour receives that neighbour's
  // exact edge vertices. Interior faces retain the survey diagonal.
  type Pattern={index:Uint32Array;edges:number[][]};
  const cache=new Map<number,Pattern>();
  function blueprint(step:number,left:number,bottom:number,right:number,top:number){
    const key=((((step*32+left)*32+bottom)*32+right)*32+top);
    const old=cache.get(key);
    if(old)return old;
    const index:number[]=[];
    for(let y=0;y<size;y+=step)for(let x=0;x<size;x+=step){
      const a=vertex(x,y),b=a+step*stride,c=b+step,d=a+step;
      const l=x===0?left:step,r=x+step===size?right:step;
      const t=y===0?top:step,h=y+step===size?bottom:step;
      if(l===step&&h===step&&r===step&&t===step){index.push(a,b,d,b,c,d);continue}
      const o=vertex(x+step/2,y+step/2);
      for(let k=a;k<b;k+=l*stride)index.push(o,k,k+l*stride);
      for(let k=b;k<c;k+=h)index.push(o,k,k+h);
      for(let k=c;k>d;k-=r*stride)index.push(o,k,k-r*stride);
      for(let k=d;k>a;k-=t)index.push(o,k,k-t);
    }
    const edge=[new Set<number>(),new Set<number>(),new Set<number>(),new Set<number>()];
    for(const k of index){
      if(k%stride===0)edge[0].add(k);
      if(k>=size*stride)edge[1].add(k);
      if(k%stride===size)edge[2].add(k);
      if(k<=size)edge[3].add(k);
    }
    const pattern={index:new Uint32Array(index),edges:edge.map(e=>Array.from(e).sort((a,b)=>a-b))};
    cache.set(key,pattern);return pattern;
  }
  const current:(Pattern|undefined)[]=new Array(tiles.length);
  // This storage never needs to exceed the full native grid. Only an
  // occupied prefix is uploaded on camera changes. No per-frame allocation.
  const ids=new Uint32Array(nx*nz*size*size*6);
  const index=new T.BufferAttribute(ids,1).setUsage(T.DynamicDrawUsage);
  geom.setIndex(index);
  // Full resolution tiles all share one index pattern, independent of
  // their neighbours. Only transition tiles require variable-length fans.
  const native=indexLane(index,Uint32Array.from(tiles,t=>t.start),blueprint(1,1,1,1,1).index);
  let version=-1;
  function revise(view?:Sight){
    if(view&&version===view.version)return;
    version=view?.version??0;
    let changed=false;
    report.visible.fill(0);report.shown=0;
    for(const tile of tiles){
      let level=-1;
      if(!view)level=levels.length-1;
      else if(view.box(tile.box,true)){
        const density=view.boxDensity(tile.centre,tile.extent);
        level=0;
        for(let k=levels.length-1;k>0;k--){
          const tolerance=(low?1.19:.91)*(tile.level>=k?1.1:.93);
          if(tile.deviations[k]*density<tolerance){level=k;break}
        }
      }
      if(tile.level!==level)changed=true;
      tile.level=level;
      if(level>=0){report.visible[level]++;report.shown++}
    }
    if(!changed)return;
    for(const tile of tiles)if(tile.level===0)native.include(tile.id);
    const prefix=native.commit();
    let count=prefix;
    const edge=(id:number,s:number)=>tiles[id]?.level>=0?Math.min(s,levels[tiles[id].level]):s;
    for(const {id,x,z,level,start} of tiles){
      if(level<0){current[id]=undefined;continue}
      const s=levels[level],pattern=blueprint(s,x?edge(id-1,s):1,z+1<nz?edge(id+nx,s):1,
        x+1<nx?edge(id+1,s):1,z?edge(id-nx,s):1);
      current[id]=pattern;
      if(level===0)continue;
      const src=pattern.index;
      for(let i=0;i<src.length;i++)ids[count++]=start+src[i];
    }
    // Validate the actual generated border lists, including transition fans.
    function compare(id:number,a:number,next:number,b:number){
      const first=current[id]?.edges[a],second=current[next]?.edges[b];
      if(!first||!second)return;
      if(first.length!==second.length)throw Error('Terrain border count');
      for(let k=0;k<first.length;k++){
        const i=tiles[id].start+first[k],j=tiles[next].start+second[k];
        if(i!==j)throw Error('Unstitched terrain edge');
        report.join=Math.max(report.join,Math.abs(p[3*i+1]-p[3*j+1]));report.joins++;
      }
    }
    for(const {id,x,z,level} of tiles)if(level>=0){
      if(x)compare(id,0,id-1,2);
      if(z)compare(id,3,id-nx,1);
    }
    if(count>prefix){
      index.addUpdateRange(prefix,count-prefix);
      index.needsUpdate=true;
    }
    geom.setDrawRange(0,count);
    report.updates++;report.triangles=count/3;report.patterns=cache.size;
  }
  revise();
  group.userData.lod=(_eye:T.Vector3,_scale:number,view:Sight)=>revise(view);
}
