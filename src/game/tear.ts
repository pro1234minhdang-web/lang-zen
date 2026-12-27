import * as T from 'three';
import { mulberry32 } from '../scene/assets';

const smooth=(x:number,a:number,b:number)=>T.MathUtils.smoothstep(x,a,b);
const half=.994,wide=2*half,n=118;
export const tearDuration=1.31;

/** Split a copy of the paper along two matched, irregular contours. The short
 * tip remains pasted to the pocket. The upper lip stays on the authored hinge.
 * Only the perforated band curls away. Its free end never affects framing. */
export function tearPaper(scene:T.Scene,root:T.Group,flap:T.Object3D,
  geos:Set<T.BufferGeometry>,materials:Set<T.Material>,foil:T.Material){
  const base=flap.parent!;
  const old=flap.getObjectByName('Flap') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const red=old.material;
  old.removeFromParent();
  const rng=mulberry32(61872);
  const x=(i:number)=>wide*i/n-half;
  const top:number[]=[],low:number[]=[];
  for(let i=0;i<=n;i++){
    const grain=Math.sin(i*1.39)*.0047;
    top.push(-.747+grain+(rng()-.5)*.026);
    low.push(-.891+grain+(rng()-.5)*.023);
  }
  const tail=new T.Group();
  tail.name='Mé giấy dán';
  tail.position.copy(flap.position);
  base.add(tail);
  for(const name of ['Foil','Foil001','Foil_001']){
    const v=flap.getObjectByName(name);
    if(!v)continue;
    v.scale.y=.674;
    v.position.y=-.449;
    tail.add(v);
  }
  function plate(parent:T.Object3D,edge:number[],side:[number,number][],label:string){
    const shape=new T.Shape();
    shape.moveTo(x(0),edge[0]);
    for(let i=1;i<=n;i++)shape.lineTo(x(i),edge[i]);
    for(const [px,py] of side)shape.lineTo(px,py);
    shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:.042,bevelEnabled:false});
    const p=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/2+.5,p.getY(i)/2.868+.5);
    const mesh=new T.Mesh(g,red);
    mesh.name=label;mesh.position.z=.233;parent.add(mesh);geos.add(g);
  }
  plate(flap,top,[[half,0],[-half,0]],'Nắp giấy');
  plate(tail,low,[[half,-.91],[.079,-1.318],[-.079,-1.318],[-half,-.91]],'Góc gấp');

  const free=new T.Group();
  scene.add(free);
  free.name='Dải xé';
  const strip=new T.Group();strip.position.copy(flap.position);free.add(strip);
  const band=red.clone();
  band.side=T.DoubleSide;band.color.setHex(0xffffff);band.vertexColors=true;
  const fibre=new T.MeshStandardMaterial({color:'#ffe7bb',roughness:.938,side:T.DoubleSide});
  materials.add(band);materials.add(fibre);
  const cols=[0,.114,.25,.37,.63,.75,.886,1],stride=cols.length;
  const g=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array((n+1)*stride*3),3).setUsage(T.DynamicDrawUsage);
  const colours:number[]=[],uv:number[]=[],indices:number[]=[];
  const accents=['#f1b976','#9a0f0d','#db3223','#ffe094','#e23624','#ab1913'].map(c=>new T.Color(c));
  for(let i=0;i<=n;i++)for(const [j,f] of cols.entries()){
    const slot=i*stride+j;
    const isDash=(i+1)%6<4;
    const colour=accents[j===0||j===stride-1?0:j===1||j===stride-2?1:
      i<6||((j===3||j===4)&&isDash)?3:i%9===0?4:2];
    colours.push(...colour.toArray());
    uv.push(i/n,T.MathUtils.lerp(top[i],low[i],f)/2.868+.5);
    if(i&&j)indices.push(slot-stride-1,slot-1,slot,slot,slot-stride,slot-stride-1);
  }
  g.setAttribute('position',pos);
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);geos.add(g);
  band.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(gl_FrontFacing){
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.714,.41),.79);
      }
    `);
  };
  const paper=new T.Mesh(g,band);
  paper.frustumCulled=false;strip.add(paper);
  const fleck=new T.OctahedronGeometry(1);geos.add(fleck);
  const scraps=Array.from({length:26},(_,i)=>{
    const shard=new T.Mesh(fleck,i%3?fibre:foil);
    strip.add(shard);
    return {shard,at:(i+.62)/26,spin:rng()*9,drift:rng()-.5,rise:rng()*.19+.092};
  });
  // Tear out raw fibres as the crack advances. They remain on both lips.
  const ends=new T.BufferGeometry(),verts:number[]=[],lower:number[]=[];
  for(let i=1;i<=n;i++){
    const h=.004+.021*rng();
    const strand=(a:number[],y:number,len:number)=>a.push(x(i-1),y,.2756,x(i),y,.2756,x(i)+.009,y+len,.282);
    strand(verts,top[i]+.006,-h);
    strand(lower,low[i]-.005,h*.72);
  }
  const second=new T.BufferGeometry();
  ends.setAttribute('position',new T.Float32BufferAttribute(verts,3));ends.computeVertexNormals();
  second.setAttribute('position',new T.Float32BufferAttribute(lower,3));second.computeVertexNormals();
  flap.add(new T.Mesh(ends,fibre));tail.add(new T.Mesh(second,fibre));
  geos.add(ends);geos.add(second);
  let prior=-1;
  return (ratio:number)=>{
    free.position.copy(root.position);free.scale.copy(root.scale);free.quaternion.copy(root.quaternion);
    if(prior===ratio)return;
    prior=ratio;
    const front=smooth(ratio,.034,.786);
    const away=smooth(ratio,.768,1);
    free.visible=ratio<1;
    ends.setDrawRange(0,3*Math.floor(n*front));
    second.setDrawRange(0,3*Math.floor(n*front));
    if(!free.visible)return;
    const radius=.148;
    for(let i=0;i<=n;i++){
      const d=wide*Math.max(0,front-i/n);
      const angle=Math.min(d/radius,2.335),loose=Math.max(0,d-radius*2.335);
      const flip=smooth(d,0,.348);
      const dx=d-radius*Math.sin(angle)+.61*loose;
      const dy=-.61*loose-.072*flip+.045*Math.sin(6*d)*flip;
      const dz=radius*(1-Math.cos(angle))+.46*loose;
      // Rotate the cross-section away from the direction of pull. The
      // strip keeps its width in projection as the leading edge folds over.
      const pitch=flip*(.177+.315*Math.sin(d*4-.97)),bank=flip*(.831+.082*Math.sin(6*d));
      const grip=smooth(1-i/n,.942,1)*(1-front);
      for(const [j,f] of cols.entries()){
        const across=(.5-f)*(top[i]-low[i]);
        pos.setXYZ(i*stride+j,x(i)+dx+across*Math.sin(bank)*Math.cos(pitch)-.069*grip+away*(.58+.45*loose),
          .5*(top[i]+low[i])+dy+across*Math.cos(bank)*Math.cos(pitch)-1.73*away-.025*grip,
          .276+dz+across*Math.sin(pitch)+.021*grip+.12*away);
      }
    }
    pos.needsUpdate=true;g.computeVertexNormals();
    for(const {shard,at,spin,drift,rise} of scraps){
      const a=(front-at)*3.8+3*away;
      shard.visible=a>0&&a<1;
      if(!shard.visible)continue;
      shard.position.set(wide*at-half+drift*a*.39,-.812+rise*Math.sin(3.74*a)-.32*a*a,.31+.32*a);
      shard.scale.set(.013*(1-a),.029*(1-a),.005);
      shard.rotation.set(spin+4*a,spin-6*a,spin+3*a);
    }
  };
}
