import * as T from 'three';

// The disc, the intensity probe, the shadow cascades and the air pass all
// use this direction, including when the observer is up on the pass.
export const moonDirection=new T.Vector3(33,39,-86).normalize();
const {sqrt,exp,max,sin,cos,PI}=Math;
const R=6371,top=R+82;
const beta=[.005802,.013558,.0331]; // Rayleigh coefficients, inverse km
const aerosol=.012,g=.81;
const phase=(mu:number)=>(1-g*g)/(4*PI*(1+g*g-2*g*mu)**1.5);
const lunar=[.856,.925,2.188];

// Optical lengths from a sample towards a source above the horizon.
// Midpoint quadrature clustered near the denser end of the ray.
function column(radius:number,up:number){
  const t=radius*up,d=sqrt(t*t+top*top-radius*radius)-t;
  let air=0,haze=0;
  for(let i=0;i<10;i++){
    const a=d*i*i/100,b=d*(i+1)*(i+1)/100,x=(a+b)*.5;
    const altitude=sqrt(radius*radius+x*(x+2*t))-R;
    air+=exp(-altitude/8)*(b-a);
    haze+=exp(-altitude/1.2)*(b-a);
  }
  return [air,haze];
}

// Single scattering in a spherical shell. At this resolution the source
// elevation changes very little along the view ray. Integrate per elevation
// band and factor out the azimuth-dependent Rayleigh and aerosol phase terms.
function single(up:number,samples:number){
  const t=R*up,d=sqrt(t*t+top*top-R*R)-t;
  let air=0,haze=0;
  const ray=[0,0,0],mie=[0,0,0];
  for(let i=0;i<samples;i++){
    const a=d*(i/samples)**2,b=d*((i+1)/samples)**2,x=(a+b)*.5;
    const radius=sqrt(R*R+x*(x+2*t));
    const da=exp((R-radius)/8)*(b-a),dh=exp((R-radius)/1.2)*(b-a);
    const [incident,mist]=column(radius,moonDirection.y);
    for(let k=0;k<3;k++){
      const trans=exp(-beta[k]*(air+.5*da+incident)-aerosol*(haze+.5*dh+mist));
      ray[k]+=trans*da*beta[k]*lunar[k];
      mie[k]+=trans*dh*aerosol*.91*lunar[k];
    }
    air+=da;haze+=dh;
  }
  return {ray,mie};
}

export function twilight(renderer:T.WebGLRenderer,scene:T.Scene,low:boolean){
  const w=low?256:512,h=w/2,steps=low?14:24,start=performance.now();
  const data=new Uint16Array(w*h*4),half=T.DataUtils.toHalfFloat;
  const rgb=[0,0,0],glow=[.44,.094,.194],bounce=[.08,.043,.055],dusk=[.62,.208,.087];
  const core=[3.78,3.02,1.95],ground=[.012,.01,.017];
  let maxRadiance=0;
  for(let row=0;row<h;row++){
    const elevation=((row+.5)/h-.5)*PI;
    const y=sin(elevation),v=cos(elevation);
    const {ray,mie}=single(max(0,y),steps);
    // The lights of the village and the red afterglow at the horizon are
    // secondary art-directed illumination, separate from lunar scattering.
    const rim=exp(-10.1*max(y,0)),lowBand=exp(-14.6*max(y,0));
    const fade=exp(14*Math.min(0,y));
    for(let j=0;j<w;j++){
      const a=((j+.5)/w-.5)*PI*2,x=cos(a)*v,z=sin(a)*v;
      const mu=Math.min(1,x*moonDirection.x+y*moonDirection.y+z*moonDirection.z);
      const pr=3*(1+mu*mu)/(16*PI),pm=.641*phase(mu);
      const aureole=exp((mu-1)*3260);
      const sunset=max(0,-z*.946-x*.324)**4*lowBand;
      const ember=(.17+max(0,sin(a*5.0+.76)*cos(a*8.0))**6)*exp(-21*(y+.239)**2);
      const id=(row*w+j)*4;
      for(let k=0;k<3;k++){
        const sky=ray[k]*pr+mie[k]*pm+rim*glow[k]+sunset*dusk[k]+aureole*core[k];
        const earth=ground[k]+bounce[k]*ember*3.1;
        const c=earth+(sky-earth)*fade;
        maxRadiance=max(maxRadiance,c);
        data[id+k]=half(c);
        rgb[k]+=v*c;
      }
      data[id+3]=half(1);
    }
  }
  const texture=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  texture.colorSpace=T.LinearSRGBColorSpace;
  texture.name='Làng Zen · trời chạng vạng';
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.wrapS=T.RepeatWrapping;
  texture.mapping=T.EquirectangularReflectionMapping;
  texture.needsUpdate=true;
  const ms=performance.now()-start;
  const gen=new T.PMREMGenerator(renderer);
  const envTarget=gen.fromEquirectangular(texture);
  gen.dispose();
  scene.environment=envTarget.texture;
  scene.environment.name='Trời đêm · GGX';
  scene.environmentIntensity=.58;
  scene.userData.twilight={width:w,height:h,steps,bytes:data.byteLength,ms,mean:rgb.map(c=>c*PI/(2*w*h)),
    maxRadiance,direction:moonDirection.toArray(),probe:[envTarget.width,envTarget.height]};
  return {texture,envTarget};
}

export function skyMaterial(texture:T.DataTexture){
  return new T.ShaderMaterial({
    name:'Ánh trăng', uniforms:{radiance:{value:texture}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`#include <common>
      uniform sampler2D radiance;
      varying vec3 ray;
      void main(){
        gl_FragColor=vec4(texture2D(radiance,equirectUv(normalize(ray))).rgb,1.);
        #include <colorspace_fragment>
      }`,
    side:T.BackSide,depthWrite:false,fog:false,toneMapped:false
  });
}
