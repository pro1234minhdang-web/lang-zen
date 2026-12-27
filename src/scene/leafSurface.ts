import * as T from 'three';
import {mulberry32} from './assets';
import {layer} from './lookdev';

const {abs,exp,sin,cos,max,min,sqrt}=Math;
const clamp=(n:number)=>min(1,max(0,n));
const ridge=(x:number)=>exp(-x*x);
const cache=new Map<boolean,T.DataTexture>();

// The geometry carries the bend and fold of the lamina. Fine veins rise from
// a continuous height field. One linear texture packs tangent XY, pigmentation
// and roughness. Derive all four from the same veins to keep highlights aligned.
function lamina(parallel:boolean){
  if(cache.has(parallel))return cache.get(parallel)!;
  const w=128,h=parallel?512:256,rng=mulberry32(parallel?1143:4187);
  const data=new Uint8Array(w*h*4),height=new Float32Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const t=(j+.5)/h,u=(i+.5)*2/w-1,s=abs(u),n=j*w+i;
    const drift=.043*sin(11*t+2*s)+.076*sin(t*37-1.8*s)+.013*cos(t*81+u*6);
    const line=t*(parallel?47:14)-s*(parallel?.879:1.614)-s*s*(parallel?.242:.831)+drift+.223*Math.sign(u);
    const a=line-Math.round(line),mottle=.52*sin(23*t+8*u)+.22*cos(48*t-12*s)+.135*sin(u*18+t*63);
    const grain=rng()-.5;
    const wax=ridge(u/(.017+.029*(1-t)));
    const branch=ridge(a/(parallel?.117:.067))*(1-.67*s*s);
    const cells=sin(39*u+58*t+2*mottle)*cos(31*u-37*t+6*a);
    const fibre=parallel?.41*cos(12.56637*a):.236*cells;
    const vein=.674*wax+.312*branch;
    const rim=T.MathUtils.smoothstep(s,.812,1);
    height[n]=vein+.056*mottle+.041*grain+.086*fibre+.048*sin(6.28318*a)-.066*rim;
    data[4*n+2]=255*clamp(.434+.551*vein+.067*mottle+.071*grain+.067*fibre+.135*rim);
    data[4*n+3]=255*clamp(.529+.135*mottle+.234*vein+.079*grain+.192*rim);
  }
  const at=(i:number,j:number)=>height[max(0,min(h-1,j))*w+max(0,min(w-1,i))];
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const dx=(at(i-1,j)-at(i+1,j))*1.263,dy=(at(i,j-1)-at(i,j+1))*.863;
    const scale=127/sqrt(1+dx*dx+dy*dy),id=(i+j*w)*4;
    data[id]=128+dx*scale;data[id+1]=128+dy*scale;
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat);
  tex.name=parallel?'Gân lá chuối':'Gân lá vườn';
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=2;tex.needsUpdate=true;
  cache.set(parallel,tex);
  return tex;
}
export function relief(mat:T.MeshStandardMaterial,parallel=false){
  const surface=lamina(parallel);
  mat.normalMap=surface;
  mat.normalScale.set(.841,.741);
  mat.addEventListener('dispose',()=>surface.dispose());
  layer(mat,'leaf-relief-'+parallel,s=>{
    s.fragmentShader=s.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec4 veins=texture2D(normalMap,vNormalMapUv);
      `)
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float pigment=veins.b-.434;
        diffuseColor.rgb*=vec3(1.)+pigment*vec3(1.67,1.17,.532);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=.214+.57*veins.a;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 slope=(veins.xy*2.-1.)*normalScale;
        vec3 detail=vec3(slope,sqrt(max(.076,1.-dot(slope,slope))));
        normal=normalize(tbn*detail);
      `);
  });
  return mat;
}
