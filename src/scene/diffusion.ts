import * as T from 'three';
import { layer } from './lookdev';

/**
 * Pre-integrate the diffuse cosine over a locally curved surface. The two
 * exponential path lengths are sampled in metres. The red channel travels
 * deeper than the green and blue. Specular reflections retain sharp edges.
 */
function integrateSkin(){
  const width=96,height=40;
  const rgb=new Uint8Array(width*height*4);
  const diffusion=[.0039,.0017,.00079];
  for(let j=0;j<height;j++){
    // More resolution at broad curvatures. The last row approximates thin ears.
    const curvature=168*(j/(height-1))**2;
    for(let i=0;i<width;i++){
      const mu=2*i/(width-1)-1,sine=Math.sqrt(1-mu*mu);
      const base=(j*width+i)*4;
      for(let channel=0;channel<3;channel++){
        let response=0;
        for(const family of [1,3]){
          const weight=family===1?.25:.75;
          for(let k=0;k<14;k++){
            const r=-Math.log(1-(k+.5)/14)*diffusion[channel]*family;
            const angle=Math.min(r*curvature,Math.PI);
            const normal=mu*Math.cos(angle),side=sine*Math.sin(angle);
            for(let q=0;q<12;q++)response+=weight*Math.max(0,normal+side*Math.cos(q*Math.PI/6));
          }
        }
        rgb[base+channel]=Math.min(255,Math.round(255*response/(14*12)));
      }
      rgb[base+3]=255;
    }
  }
  const lut=new T.DataTexture(rgb,width,height,T.RGBAFormat);
  lut.name='Skin · angular reflectance';lut.minFilter=lut.magFilter=T.LinearFilter;
  lut.needsUpdate=true;
  return lut;
}

export function diffuseLight(scene:T.Scene){
  const atlas=integrateSkin();
  const seen=new Set<T.MeshStandardMaterial>();
  const base=T.ShaderChunk.lights_physical_pars_fragment;
  const at='reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  if(!base.includes(at))throw Error('Skin shading · missing physical diffuse lobe');
  const body=base.replace(at,`
    float muSkin = dot(geometryNormal,directLight.direction);
    vec3 scattered = textureLod(dermalRamp,vec2(.5+.49479*muSkin,.0125+.975*curveIndex),0.).rgb;
    vec3 skinLight = mix(irradiance,directLight.color*scattered,.78);
    reflectedLight.directDiffuse += skinLight * diffuseBRDF * (1. - F);
  `);
  const nearSkin=/^(portrait(true|false)|skin\d*|ear-shadow\d+)$/;
  scene.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
    const mat=o.material;
    if(seen.has(mat)||!nearSkin.test(mat.name))return;
    seen.add(mat);
    layer(mat,'skin-angular-v1',shader=>{
      shader.uniforms.dermalRamp={value:atlas};
      shader.fragmentShader='uniform sampler2D dermalRamp;float curveIndex;\n'+shader.fragmentShader
        .replace('#include <lights_physical_pars_fragment>',body)
        .replace('#include <lights_physical_fragment>',`
          #include <lights_physical_fragment>
          vec3 worldDu=dFdx(vViewPosition),worldDv=dFdy(vViewPosition);
          vec3 nDx=dFdx(normal),nDy=dFdy(normal);
          float screenCurvature=sqrt((dot(nDx,nDx)+dot(nDy,nDy))/max(1.e-10,dot(worldDu,worldDu)+dot(worldDv,worldDv)));
          curveIndex=sqrt(clamp((screenCurvature+3.)/168.,0.,1.));
        `);
    });
  });
  return {count:seen.size,dispose(){atlas.dispose()}};
}
