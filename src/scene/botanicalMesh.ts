import * as T from 'three';
import {TAU} from './assets';
import {layer,leafLight} from './lookdev';

export const V=T.Vector3;
export const up=new V(0,1,0);
export const radial=(a:number)=>new V(Math.sin(a),0,Math.cos(a));
type Col=T.Color|number;
const {sin,cos,PI,pow,abs,min,max}=Math;
export class Herbarium {
  points:number[]=[];
  faces:number[]=[];
  color:number[]=[];
  uv:number[]=[];
  private seams:number[]=[];
  /** Centripetal interpolation keeps the original branch attachment points
   * on the tube, even through a tight bend or near a short root flare. */
  bough(path:T.Vector3[],r:number[],sides:number,col:Col,furrow=0,tex=1,steps=3){
    if(steps===1||path.length<3)return this.limb(path,r,sides,col,furrow,tex);
    const line=new T.CatmullRomCurve3(path,false,'centripetal');
    const q:T.Vector3[]=[],width:number[]=[];
    for(let i=0;i<path.length-1;i++)for(let j=0;j<steps;j++){
      q.push(line.getPoint((i+j/steps)/(path.length-1)));
      const f=j/steps,gradient=r[i+1]-r[i];
      const m=(r[i+1]-r[max(0,i-1)])*.5,v=(r[min(r.length-1,i+2)]-r[i])*.5;
      // Clamp to the two knots so flutes never produce a negative tip.
      const value=r[i]+gradient*f+(1-f)*f*((1-f)*(m-gradient)-f*(v-gradient));
      width.push(T.MathUtils.clamp(value,min(r[i],r[i+1]),max(r[i],r[i+1])));
    }
    q.push(path[path.length-1]);width.push(r[r.length-1]);
    this.limb(q,width,sides,col,furrow,tex,1,steps);
  }
  get index(){return this.points.length/3;}
  vertex(p:T.Vector3,c:Col,u=.5,v=.5,shade=1){
    this.points.push(p.x,p.y,p.z);
    this.uv.push(u,v);
    if(typeof c==='number')this.color.push(c*shade,c*shade,c*shade);
    else this.color.push(c.r*shade,c.g*shade,c.b*shade);
  }
  band(n:number,i:number,w:number,reverse=false){
    const a=n+i,b=a+w+1;
    if(reverse)this.faces.push(a,b,a+1,b,b+1,a+1);
    else this.faces.push(a,a+1,b,b,a+1,b+1);
  }
  /** Radial frames follow a curved shoot without popping at vertical sections.
   * Radii vary with taper and the buttress ridges on the lower trunk. */
  limb(path:T.Vector3[],r:number[],sides:number,col:Col,furrow=0,tex=1,shade=1,samples=1){
    const f=new V(),right=new V(.863,.22,.31).normalize(),b=new V(),v=new V();
    const around=max(.051,TAU*r[Math.min(samples,r.length-1)]*tex);
    const n=this.index;
    let arc=0;
    for(let j=0;j<path.length;j++){
      if(j)arc+=path[j-1].distanceTo(path[j]);
      f.subVectors(path[min(j+1,path.length-1)],path[max(0,j-1)]).normalize();
      right.addScaledVector(f,-f.dot(right)).normalize();b.crossVectors(f,right);
      this.seams.push(this.index,this.index+sides);
      const section=j/samples;
      for(let k=0;k<=sides;k++){
        const a=TAU*k/sides;
        const flute=.51*cos(a*5+section*.381)+.27*cos(a*9-section*.46)+.23*sin(a*13+section*.193);
        const swell=r[j]*(1+furrow*flute);
        v.copy(path[j]).addScaledVector(right,swell*cos(a)).addScaledVector(b,swell*sin(a));
        this.vertex(v,col,k/sides*around,arc*tex,shade*(1+flute*furrow*.88));
        if(j&&k)this.band(n+(j-1)*(sides+1),k-1,sides);
      }
    }
  }
  /** A continuous lamina from the insertion point to the tapering tip.
   * Draw a curved midrib, asymmetrical margin and real transverse fold. */
  blade(base:T.Vector3,a:number,length:number,width:number,angle:number,fall:number,roll:number,col:T.Color,quality:number,age=1){
    const ray=radial(a),across=radial(a+PI/2);
    const n=this.index,p=new V();
    if(quality<0){
      // A bowed six-vertex leaf at a distance. Two asymmetric stations
      // retain the curved silhouette and the position of the midrib.
      this.vertex(base,col,.5,0,.61*age);
      for(const t of [.286,.677]){
        const w=width*(t<.5?.76:.816);
        p.copy(base).addScaledVector(ray,length*t).addScaledVector(up,length*t*(angle-t*fall));
        this.vertex(p.clone().addScaledVector(across,-w).addScaledVector(up,-w*roll),col,0,t,.913*age);
        this.vertex(p.addScaledVector(across,w).addScaledVector(up,w*roll),col,1,t,1.038*age);
      }
      this.vertex(p.copy(base).addScaledVector(ray,length).addScaledVector(up,length*(angle-fall)),col,.5,1,1.12*age);
      this.faces.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4,n+3,n+5,n+4);
      return;
    }
    if(quality===0){
      this.vertex(base,col,.5,0,.558*age);
      for(let j=0;j<3;j++){
        const t=[.187,.482,.783][j];
        p.copy(base).addScaledVector(ray,length*t).addScaledVector(up,length*t*(angle-t*fall));
        const w=width*(j===1?1:j?.714:.733);
        const twist=roll+.196*sin(6*t+a);
        this.vertex(p.clone().addScaledVector(across,-w).addScaledVector(up,w*(.069-twist)),col,0,t,age);
        this.vertex(p.clone().addScaledVector(up,-width*.117),col,.5,t,age*1.056);
        this.vertex(p.clone().addScaledVector(across,w).addScaledVector(up,w*(.057+twist)),col,1,t,age*.913);
        if(j===0)this.faces.push(n,n+1,n+2,n,n+2,n+3);
        else for(let k=0;k<2;k++)this.band(n+1+3*(j-1),k,2,true);
      }
      this.vertex(p.copy(base).addScaledVector(ray,length).addScaledVector(up,length*(angle-fall)),col,.5,1,age*1.13);
      this.faces.push(n+7,n+10,n+8,n+8,n+10,n+9);
      return;
    }
    const count=quality===1?7:10;
    const acrossN=quality===1?2:4;
    // One vertex at each end avoids the stack of very thin triangles
    // which made tips glitter and clipped the vein on the curved surface.
    this.vertex(base,col,.5,0,.559*age);
    for(let j=1;j<count;j++){
      const t=.5-.5*cos(PI*j/count);
      const span=width*pow(sin(PI*t**.931),.707);
      const bias=sin(a*17.716)*.29;
      for(let k=0;k<=acrossN;k++){
        const s=k*2/acrossN-1;
        const r=span*s*(1+.089*s*sin(16*a+t*4.33));
        const y=length*t*(angle-t*fall)+r*(roll+.204*sin(6*t+a))+.069*span*sin(a+t*14.42)*s*s;
        const rib=span*(.221*abs(s)-.091*s*s-.05*max(0,1.-abs(s)*3));
        p.copy(base).addScaledVector(ray,length*t-.046*abs(r)).addScaledVector(across,r+span*bias*t);
        p.y+=y+rib;
        this.vertex(p,col,k/acrossN,t,age*(.56+.522*sqrtT(t)+.114*abs(s)+.043*cos(t*15+a)));
        if(k&&j>1)this.band(n+1+(j-2)*(acrossN+1),k-1,acrossN,true);
        if(k&&j===1)this.faces.push(n,n+k,n+k+1);
      }
    }
    const end=this.index;
    this.vertex(p.copy(base).addScaledVector(ray,length).addScaledVector(up,length*(angle-fall)),col,.5,1,age*1.126);
    for(let i=0;i<acrossN;i++)this.faces.push(end-acrossN-1+i,end,end-acrossN+i);
  }
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.points,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3));
    g.setIndex(this.faces);
    g.computeVertexNormals();g.computeBoundingSphere();
    // Distinct UVs around the bark, but one smooth surface, not a crease.
    const normals=g.attributes.normal,n=new V(),m=new V();
    for(let i=0;i<this.seams.length;i+=2){
      const a=this.seams[i],b=this.seams[i+1];
      n.fromBufferAttribute(normals,a).add(m.fromBufferAttribute(normals,b)).normalize();
      normals.setXYZ(a,n.x,n.y,n.z);normals.setXYZ(b,n.x,n.y,n.z);
    }
    return g;
  }
}
function sqrtT(x:number){return Math.sqrt(Math.max(0,x))}
/** The breeze acts on the tips. A shoot base has zero excursion. */
export function green(name:string,exposure=.104,strength=.03,fine=true){
  const m=new T.MeshStandardMaterial({name,vertexColors:true,roughness:.692,side:T.DoubleSide});
  const clock=m.userData.windClock={value:0};
  leafLight(m);
  layer(m,'vein-'+exposure+'-'+strength+fine,s=>{
    s.uniforms.laminaTime=clock;
    s.vertexShader='uniform float laminaTime;varying vec2 midvein;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      midvein=uv;
      #ifdef USE_INSTANCING
        vec3 planted=(instanceMatrix*vec4(position,1.)).xyz;
        float phase=dot(planted,vec3(.53,.427,.316));
        float gust=sin(1.38*laminaTime+phase)+.39*sin(3.1*laminaTime+3.61*phase);
        float flex=${strength.toFixed(4)}*smoothstep(0.,1.,uv.y);
        transformed+=vec3(gust,.26*sin(phase+2.06*laminaTime),-.41*gust)*flex;
      #endif
    `);
    s.fragmentShader='varying vec2 midvein;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float w=midvein.x*2.-1.;
      float l=midvein.y;
      ${fine?`
      float fade=1.-smoothstep(.051,.38,fwidth(w));
      float spine=(1.-smoothstep(.003,.072,abs(w)))*(1.-.81*l);
      float flank=1.-smoothstep(.0,.136,abs(fract((l-.25*abs(w)-.072*w*w)*12.2)-.5));
      diffuseColor.rgb*=1.+fade*(.583*spine+.147*flank*(1.-abs(w)));
      `:''}
      totalEmissiveRadiance+=diffuseColor.rgb*${exposure.toFixed(4)};
    `);
  });
  return m;
}
