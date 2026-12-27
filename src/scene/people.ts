import {drinkingArm,sipWeight} from './sip';
import {looseHair} from './tresses';
import {carrySatchel} from './satchel';
import {raglan} from './raglan';
import * as THREE from 'three';
import { auricle,comb,expression } from './portrait';
import { footsteps,type Plant } from './steps';
import { panelPhysics,sew,hemNormals,type LegPose } from './silk';
import { palm,lastFor } from './hands';
import { fitCrowdLod } from './crowdLod';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { casting, sculpt, cord, cut, grid, textile } from './tailor';
import { mulberry32, rr, scaleUv, TAU } from './assets';
import type { MaterialLibrary,TextureLibrary } from './assets';
import type { Villager, VillagerOptions, SceneMaterials } from './architecture';
import type { LanternSystem } from './lanterns';

function createStarShape(outer: number, inner: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / 10) * TAU - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * Articulated villager used by the living village.
 *
 * Hips, torso, head, elbows and knees are separate pivots so the villagers can
 * actually breathe, look around, swing their arms and take a walking stride.
 * Returns a small `update(time, walking, reducedMotion)` driver that world.ts
 * calls every frame; group position/rotation remain owned by world.ts.
 */
function meshShadow(map:THREE.Texture){
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.22,.86),new THREE.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,color:0x0c0406,opacity:.87,polygonOffset:true,polygonOffsetFactor:-2
  }));
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}
export function createVillager(
  options: VillagerOptions,
  m: MaterialLibrary,
  t: TextureLibrary,
  mats: SceneMaterials,
  lanterns: LanternSystem,
): Villager {
  const group = new THREE.Group();
  group.name = 'villager';
  const rng = mulberry32(options.seed ?? 1);
  const scale = options.child ? rr(rng,.746,.844) : 1.081*(options.seed===5?.94:options.seed===42?1.032:rr(rng,.956,1.059));
  const phase = rr(rng, 0, TAU);
  group.scale.setScalar(scale);
  if (options.facing !== undefined) group.rotation.y = options.facing;
  group.userData.villager = true;

  const shadow=meshShadow(t.glow);
  shadow.position.set(0,.055,.026);
  group.add(shadow);
  const longRobe = options.longRobe ?? options.female ?? false;
  const holds = Boolean(options.star || options.handLantern);

  /* ------------------------------- Materials ------------------------------- */
  const robeMat = m.standard(`robe|${options.robe}`, {
    color: options.robe,
    roughness: 0.72,
    emissive: '#281012',
    emissiveIntensity: 0.24,
  });
  const pantsMat = m.standard(`pants|${options.pants}`, { color: options.pants, roughness: 0.86 });
  const trimMat = m.standard('robeTrim|goldSilk', {
    color: '#eccb86',
    roughness: 0.5,
    metalness: 0.18,
    emissive: '#3a2608',
    emissiveIntensity: 0.26,
  });
  /* ------------------------------ Geometry kit ------------------------------ */
  const mesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh => {
    const node = new THREE.Mesh(geo, mat);
    node.position.set(x, y, z);
    node.scale.set(sx, sy, sz);
    node.rotation.set(rx, ry, rz);
    node.castShadow = true;
    node.receiveShadow = true;
    parent.add(node);
    return node;
  };
  const ball = (r: number, ws = 20, hs = 14) => new THREE.SphereGeometry(r, ws, hs);
  const seed=options.seed??1;
  const {id,atlas,grey,complexion}=casting(options);
  const detailed=[5,41,42].includes(seed);
  const female=!!options.female||id===7;
  const child=!!options.child;
  const elder=grey||options.greyHair;
  const garment=longRobe?0:1;
  const stature=child?.915:elder?.976:female?1.002:1.019;
  const fit=child?.898:(female?.92:1.036)+.047*Math.sin(seed*2.34)+(id===4?.062:0);
  const waist=child?.154:elder?.172:female?.153:.173;
  const depth=.998+.052*Math.cos(seed*3.83)+(id===10?.048:0);
  group.userData.cast=id;
  const hairMat=m.standard('hair'+id,{color:grey?id===0?'#b5b1ac':'#928c88':id===4?'#302120':'#1f191d',
    vertexColors:true,roughness:.576});
  hairMat.side=THREE.DoubleSide;
  {
    // Longitudinal fibres follow the swept locks of the fitted hair mesh.
    hairMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 strandUv;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nstrandUv=uv;');
      shader.fragmentShader='varying vec2 strandUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float lane=strandUv.x+.003*sin(29.*strandUv.x+4.*strandUv.y)+.002*cos(17.*strandUv.y+37.*strandUv.x);
        float strand=sin(lane*1345.)*.138+cos(lane*2678.)*.108+sin(lane*554.)*.064;
        float fibre=1.-smoothstep(.0009,.0047,fwidth(lane));
        diffuseColor.rgb*=1.+strand*fibre;
        float glint=cos(lane*908.+strandUv.y*7.);
        diffuseColor.rgb+=vec3(.012,.008,.006)*fibre*pow(max(glint,0.),5.)*clamp(diffuseColor.r*120.,0.,1.);
      `);
    };
    hairMat.customProgramCacheKey=()=>'temple-hair';
  }
  const faceMat=m.standard('portrait'+(id<6),{map:atlas,vertexColors:true,emissiveMap:atlas,emissive:'#ffe3cf',emissiveIntensity:.174,roughness:.87});
  const shoeMat=m.standard(female?'Sen satin':'Burnished hide',{vertexColors:true,color:female?'#fff2ee':'#fff4dc',
    roughness:female?.512:.356,side:THREE.DoubleSide,emissive:female?'#512336':'#401d12',emissiveIntensity:.173});
  robeMat.map=robeMat.bumpMap=textile;
  robeMat.bumpScale=.00185;
  robeMat.color.set(options.robe).multiplyScalar(1.34);
  robeMat.roughness=longRobe?.589:.791;
  robeMat.emissive.set(options.robe).multiplyScalar(.188);
  robeMat.emissiveIntensity=.55;
  // White silk receives the dye. The raised yellow embroidery remains metallic.
  robeMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    `vec4 thread=texture2D(map,vMapUv);
     float joinShade=smoothstep(.017,.106,abs(vMapUv.y-.5));
     if(vMapUv.x<.5)thread.rgb=mix(vec3(.816,.785,.762),thread.rgb,joinShade);
     float goldStitch=smoothstep(0.115,0.437,thread.r-thread.b);
     diffuseColor.rgb=mix(diffuseColor.rgb*thread.rgb,thread.rgb*vec3(1.16,1.11,.86),goldStitch);`);
  };
  robeMat.customProgramCacheKey=()=>'embroideredSilk';
  pantsMat.map=pantsMat.bumpMap=textile;
  pantsMat.bumpScale=.00114;
  pantsMat.color.set(options.pants).lerp(new THREE.Color(female?'#90777a':'#6a7080'),elder?.125:.085);
  pantsMat.roughness=longRobe?.486:.663;
  pantsMat.emissive.copy(pantsMat.color).multiplyScalar(.124);
  robeMat.side=pantsMat.side=THREE.DoubleSide;

  const joint=(parent:THREE.Object3D,x:number,y:number,z=0,name='')=>{
    const g=new THREE.Group();parent.add(g);g.position.set(x,y,z);g.name=name;return g;
  };
  const bone=(parent:THREE.Object3D,name:string,y:number)=>{
    const b=new THREE.Bone();
    parent.add(b);b.name=name;b.position.y=y;
    return b;
  };
  // The knee and elbow flex a continuous tube with a narrow web of graduated
  // weights. No exposed caps, pins, or separate overlapping limbs.
  function dress(root:THREE.Bone,hinge:THREE.Bone,geo:THREE.BufferGeometry,mat:THREE.Material,span:number){
    const rows=geo.attributes.position;
    const idx:number[]=[],weights:number[]=[];
    for(let i=0;i<rows.count;i++){
      const w=THREE.MathUtils.smoothstep(hinge.position.y-rows.getY(i),-span,span);
      idx.push(0,1,0,0);weights.push(1-w,w,0,0);
    }
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(idx,4));
    geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    const part=new THREE.SkinnedMesh(geo,mat);
    root.parent!.add(part);
    part.castShadow=part.receiveShadow=true;
    part.name=root.name+'.cloth';
    root.parent!.updateWorldMatrix(true,true);
    const skeleton=new THREE.Skeleton([root,hinge]);
    part.bind(skeleton);
    part.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1);
    geo.addEventListener('dispose',()=>skeleton.dispose());
  }
  const body=joint(group,0,.86,0,'spine');
  body.scale.set(1,stature,1);
  const chest=joint(body,0,0,0,'ribcage');
  const trunk:[number,number,number,number][]=[
    [.506,.069,.069,0],[.496,.083,.071,-.001],[.483,.123,.074,-.005],
    [.467,.163,.084,-.004],[.451,.18,.091,-.003],[.428,.186,.097,0],
    [.398,.187,.105,.003],[.365,.183,.112,.005],[.335,.179,.115,.006],
    [.314,.175,.117,.006],[.291,.174,.116,.006],[.272,.172,.115,.005],
    [.246,waist*.47+.093,.113,.004],[.224,waist*.69+.055,.11,.003],
    [.208,waist+.006,.109,.002],[.191,waist+.002,.108,.001],
    [.174,waist,.108,0],[.158,waist+.0008,.108,-.0007],
    [.143,waist+.0028,.109,-.002],[.128,waist+.0058,.111,-.0033],
    [.113,waist+.0091,.114,-.004],[.096,waist*.82+.045,.118,-.0052],
    [.08,waist*.63+.08,.123,-.0058],[.065,waist*.46+.111,.128,-.0061],
    [.05,waist*.29+.142,.134,-.006],[.034,waist*.14+.17,.14,-.0056],
    [.018,.194,.144,-.005],
  ];
  if(!longRobe)trunk.push([-.024,.203,.153,-.003],[-.062,.214,.173,0],[-.077,.216,.177,0],
    [-.108,.224,.194,0],[-.121,.226,.2,0],[-.125,.226,.202,0]);
  // Fit the collar, cross-front closure and buttons against the same profile
  // as the darted silk, including the changing shoulder width.
  function shape(a:number,y:number) {
    let i=1;while(i<trunk.length-1&&y<trunk[i][0])i++;
    const l=trunk[i-1],r=trunk[i],v=THREE.MathUtils.clamp((y-l[0])/(r[0]-l[0]),0,1);
    const bias=THREE.MathUtils.smoothstep(y,.171,.312)*(1-THREE.MathUtils.smoothstep(y,.314,.49));
    const sideDart=(.03+.002*fit)*bias*Math.abs(Math.sin(a))**3;
    const x=(THREE.MathUtils.lerp(l[1],r[1],v)-sideDart)*fit+(longRobe?.009*(1-THREE.MathUtils.smoothstep(y,.014,.158)):0);
    const d=THREE.MathUtils.lerp(l[2],r[2],v)*depth;
    const z=THREE.MathUtils.lerp(l[3],r[3],v);
    const ripple=.0008*Math.sin(9*a+y*31)+.00071*Math.cos(5*a-26*y)
      +.0013*Math.sin(3*a+104*y)*Math.exp(-((y-.17)**2)/.0021);
    const tuck=female&&!child?.008*Math.exp(-((y-.326)**2)/.0045)*Math.sin(3*a)**2:0;
    return [(x+ripple)*Math.sin(a),y,z+(d+ripple+tuck)*Math.cos(a)];
  }
  const tunic=grid(44,trunk.length-1,(u,v)=>{
    const y=trunk[Math.round(v*(trunk.length-1))][0];
    return [...shape((u-.5)*TAU,y),garment*.5+.009+.482*u,.987-.475*v];
  });
  const hem=longRobe?null:new Float32Array(tunic.attributes.position.array);
  const revise=longRobe?null:hemNormals(tunic,(trunk.length-7)*45);
  const neckSize=fit>.985?1.035:1;
  mesh(chest,cut([[.551,.05925,.0623],[.549,.0597,.0627],[.547,.0596,.0626]],0,0,44),
    trimMat,0,0,0,neckSize,1,neckSize);
  const seam=[[0,.55,.064*neckSize],[0,.524,.066*neckSize],[0,.506,.0715],[0,.495,.073]];
  for(let i=0;i<=19;i++){
    const y=THREE.MathUtils.lerp(.486,longRobe?.299:-.117,i/19);
    const a=longRobe?.027+1.13*(i/19)**1.06:.026;
    const [x,yy,z]=shape(a,y);
    seam.push([x+.002*Math.sin(a),yy,z+.0028*Math.cos(a)]);
  }
  const trimParts:THREE.BufferGeometry[]=[cord(seam,.00246,35)];
  for(let j=3;j<seam.length;j+=longRobe?5:3){
    const [x,y,z]=seam[j];
    trimParts.push(ball(.0051,8,5).translate(x,y,z));
    if(!longRobe)trimParts.push(cord([[x-.021,y,z-.001],[x,y,z+.001],[x+.02,y,z-.001]],.0023,4));
  }
  mesh(chest,mergeGeometries(trimParts),trimMat);
  // Smoothly split front and back at the hips. The upper row uses the
  // actual lower waist coordinates, independent of an actor's build.
  const skirt:ReturnType<typeof panelPhysics>[]=[];
  const panels:THREE.BufferGeometry[]=[];
  if(longRobe)for(const s of [1,-1]){
    const part=grid(22,20,(u,v)=>{
      const a=(u-.5)*Math.PI;
      const [x,y,z]=shape(s===1?a:Math.PI+a,.018);
      const sweep=Math.sin(a),p=THREE.MathUtils.smoothstep(v,0,.39);
      const flare=v*(.018+.018*fit);
      const fold=(.014*Math.cos(14*sweep+2*v+seed)+.005*Math.sin(24*sweep-3*v))*p;
      const ankle=elder?.637:.698;
      return [x+s*(flare*sweep+.008*Math.sin(4*a)*p),y-v*(ankle-.041*sweep*sweep),
        z+s*(p*(-.027+.071*sweep*sweep)+.007*v+fold),.009+u*.481,.492-v*.483];
    });
    (part.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    skirt.push(panelPhysics(part,s,group,chest,phase));
    panels.push(part);
  }
  const gown=longRobe?sew(tunic,panels):null;
  function drape(time:number,dt:number,move:number,leftKnee:number,rightKnee:number,reduced:boolean){
    if(hem&&!group.userData.coarsePose){
      const p=tunic.attributes.position;
      for(let i=(trunk.length-6)*45;i<hem.length/3;i++){
        const x=hem[i*3],y=hem[i*3+1],z=hem[i*3+2];
        const knee=THREE.MathUtils.lerp(leftKnee,rightKnee,THREE.MathUtils.smoothstep(x,-.12,.12));
        const lift=THREE.MathUtils.smoothstep(-y,0,.129)*THREE.MathUtils.smoothstep(Math.abs(x),.023,.064);
        p.setXYZ(i,x,y,z+lift*(.294*knee+.016*move-y*body.rotation.x));
      }
      revise!();
    }
    for(const solve of skirt)solve(dt,time,body.position.y,leftPose,rightPose,reduced);
    if(!group.userData.coarsePose)gown?.refresh();
  }
  // Shape the shared rise before the legs divide at the inseam. The top
  // is hidden beneath the tunic, the seat rolls with the step, and the
  // slightly lower inside gusset stays continuous during a wide stride.
  const hipWidth=child?.079:female?.085:.091;
  const pelvis=joint(group,0,.86,0,'pelvis');
  const rise=grid(36,12,(u,v)=>{
    const a=(u-.5)*TAU,st=Math.sin(a),ct=Math.cos(a);
    const f=THREE.MathUtils.smoothstep(v,0,.38),gusset=THREE.MathUtils.smoothstep(v,.67,1);
    const w=hipWidth+.039+.012*f-.017*gusset;
    const x=(w+.003*Math.cos(9*a+v*3))*st;
    const y=.001-.14*v+.052*st*st*v*v;
    const z=ct*(.09+.016*f-.076*gusset+.004*Math.sin(a*7+v*3))-.005;
    return [x,y,z,.512+u*.476,.492-.087*v];
  });
  mesh(pelvis,rise,pantsMat).name='Cạp quần';
  const resting=(s:number):LegPose=>({x:s*hipWidth,hipX:s*hipWidth,kneeY:.44,kneeZ:0,ankleY:.055,ankleZ:0});
  const leftPose=resting(-1),rightPose=resting(1);
  function leg(side:number){
    const g=joint(group,side*hipWidth,.86,0,'hip');
    const pose=side<0?leftPose:rightPose;
    const hip=bone(g,side<0?'thigh.L':'thigh.R',0);
    const knee=bone(hip,side<0?'shin.L':'shin.R',-.42);
    const foot=joint(knee,0,-.39,0,'ankle');
    const trousers=cut([[.026,.049,.052],[-.011,.067,.078],[-.053,.081,.1],
      [-.094,.086,.102],[-.126,.085,.098],[-.169,.084,.094],[-.218,.084,.094],
      [-.26,.079,.087],[-.312,.077,.083],[-.355,.075,.082],[-.368,.077,.082],
      [-.39,.073,.081],[-.406,.074,.08],[-.417,.075,.081],[-.429,.074,.082],
      [-.443,.074,.08],[-.456,.073,.078],[-.473,.074,.077],[-.493,.076,.08,-.002],
      [-.526,.076,.085,-.006],[-.557,.077,.085,-.012],[-.603,.073,.079,-.012],
      [-.657,.073,.077,-.008],[-.706,.074,.077],[-.718,.076,.079],
      [-.729,.074,.077],[-.748,.076,.078],[-.765,.078,.08],[-.78,.077,.082],
      [-.783,.076,.081],[-.7835,.071,.074],[-.769,.068,.071]],3,.011,28);
    const p=trousers.attributes.position;
    for(let i=0;i<p.count;i++){
      const a=i%29*TAU/28,y=p.getY(i),z=p.getZ(i);
      const hem=THREE.MathUtils.smoothstep(-y,.53,.77);
      const fold=Math.cos(169*y+Math.sin(a)*2.7)*Math.exp(-((y+.412)**2)/.0043);
      const pleat=.019*Math.sin(6*a+side*.6-y*1.2)+.014*Math.cos(5*a+2.2*y);
      const crease=.031*fold*(.43+z*5)+.025*hem*Math.sin(115*y+4*Math.sin(a));
      const width=1+crease+pleat+hem*(longRobe?.076:-.114);
      const x=p.getX(i)*width;
      p.setXYZ(i,side*Math.max(-hipWidth+.001,x*side),y+.008*hem*Math.cos(a)+.004*Math.cos(2*a)*fold,z*width);
    }
    trousers.computeVertexNormals();
    dress(hip,knee,trousers,pantsMat,.092);
    const shoe=mesh(foot,lastFor(female),shoeMat);
    shoe.scale.x=side;shoe.name=female?'Hài thêu':'Giày da';
    const sock=cut([[.094,.041,.044],[.047,.034,.04],[.025,.034,.045,.001],[.002,.036,.052,.007],
      [-.023,.031,.051,.01],[-.028,.03,.053,.011]],3,.006,20);
    mesh(foot,sock,pantsMat).name='Tất';
    const sole=new THREE.Quaternion(),euler=new THREE.Euler();
    return (down:number,plant:Plant)=>{
      const {x,z,y,turn,roll,tilt}=plant;
      g.position.y=down;
      const lateral=x-side*hipWidth;
      g.rotation.z=Math.atan2(lateral,down-y);
      const h=Math.hypot(down-y,lateral);
      const bend=Math.acos(THREE.MathUtils.clamp((h*h+z*z-.42**2-.39**2)/(.84*.39),-1,1));
      knee.rotation.x=bend;
      hip.rotation.x=-Math.atan2(z,h)-Math.atan2(.39*Math.sin(bend),.42+.39*Math.cos(bend));
      sole.setFromEuler(euler.set(roll+tilt,turn,0,'YXZ'));
      foot.quaternion.copy(g.quaternion).multiply(hip.quaternion).multiply(knee.quaternion).invert().multiply(sole);
      foot.userData.planted=plant.stance;
      pose.x=x;
      pose.kneeY=down-.42*Math.cos(hip.rotation.x)*Math.cos(g.rotation.z);
      pose.kneeZ=-.42*Math.sin(hip.rotation.x);
      pose.ankleY=y;
      pose.ankleZ=z;
      return pose.kneeZ;
    };
  }
  const left=leg(-1),right=leg(1);
  const head=joint(chest,0,.547,elder?.016:.002,'head');
  head.scale.set(child?1.133:.994,child?1.301:.967,child?1.194:1.009);
  const model=sculpt(id,detailed,seed);
  mesh(head,model.skin,faceMat).name='portrait';
  mesh(chest,model.neck,faceMat,0,.548,0,child?1.08:1,1,1);
  mesh(head,model.hair,hairMat);
  const face=detailed?expression(head,model.skin,model.features,id):null;
  // Swept coils, low knots and pinned braids are attached at the occiput.
  // Each lock tapers at the tip and is tinted separately to catch rim light.
  const hairPieces:THREE.BufferGeometry[]=[comb(model.hair,!!elder,seed,detailed,!female)];
  const hairRng=mulberry32(seed+117);
  const tuft=(geometry:THREE.BufferGeometry,tint:number)=>{
    const shades:number[]=[];
    for(let i=0;i<geometry.attributes.position.count;i++){
      const light=tint*(.91+.09*hairRng());
      shades.push(light,light,light);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    hairPieces.push(geometry);
  };
  for(let i=0;i<2;i++){
    const s=i===0?-1:1;
    const helix=joint(head,s*(child?.0775:elder?.074:.073),child?.116:.124,.002,'ear');
    helix.rotation.z=-s*.073;
    const shell=mesh(helix,auricle(model.features,s,detailed),faceMat);
    shell.scale.set(s,child?.882:elder?1.071:1,child?.9:1);
    shell.name='Vành tai';
    if(female&&!child){
      mesh(helix,ball(.0038,8,6),mats.gold,s*.005,-.021,.006);
      mesh(helix,ball(.0046,8,6),mats.ceramicCream,s*.005,-.029,.006,1,1.28,1);
    }
    // Hair over temples flows around the ear, following the skull.
    for(let k=0;k<(elder||!female?0:4);k++){
      const j=k/8,gray=elder?1.1:.79;
      tuft(cord([[s*(.028+.006*j),.224+.01*j,.061-.008*j],[s*.063,.199+.012*j,.046-.014*j],
        [s*(.077+j*.003),.163+.014*j,.024-.022*j],[s*.078,.143+.013*j,-.021-j*.011],
        [s*.054,.118+j*.018,-.078],[s*.014,.132,-.1]],.0017+.001*j,16),gray*(.59+.73*hairRng()));
    }
  }
  if(female){
    const braid=[23,27,61,63,67].includes(seed),double=child;
    const y=elder?.126:braid?.168:.166;
    for(const sign of double?[-1,1]:[0]){
      const x=sign*.056,z=double?-.083:-.115,r=double?.025:braid?.038:elder?.043:.047;
      tuft(ball(r,18,12).scale(1.13,.88,1).translate(x,y,z),.68);
      for(let i=0;i<13;i++){
        const a=i*TAU/13;
        const points=Array.from({length:10},(_,k)=>{
          const t=k/9,ang=a+1.73*t;
          const rad=r*Math.sin(Math.PI*t);
          return [x+1.16*rad*Math.cos(ang),y+.89*rad*Math.sin(ang),z+r*Math.cos(Math.PI*t)];
        });
        tuft(cord(points,.0041,10),.75+.53*hairRng());
      }
    }
    if(!double){
      mesh(head,cord([[-.041,y-.026,-.122],[.031,y+.025,-.114],[.073,y+.065,-.076]],.0025),mats.gold);
      const petals=[];
      for(let j=0;j<6;j++){
        const a=TAU*j/6;
        petals.push(ball(.008,8,6).scale(1.13,.72,.5).rotateZ(a).translate(.074+.012*Math.cos(a),y+.066+.012*Math.sin(a),-.074));
      }
      mesh(head,mergeGeometries(petals),seed%2?mats.peachPuff:mats.ceramicCream);
      mesh(head,ball(.006,8,6),trimMat,.074,y+.066,-.068);
    }
  }else if(!options.hat){
    for(let i=0;i<33;i++){
      const u=i/32,x=(u-.5)*.113;
      tuft(cord([[x,.172,-.045],[x-.005,.213,-.029],[x,.244-x*x*6,.015],
        [x+.008,.223-x*x*5,.057],[x+.021,.206-.013*Math.sin(i*.39),.072]],.002,13),.88+hairRng()*.57);
    }
  }
  const tresses=looseHair(head,hairPieces,seed,female,child,!!elder,hairMat.color);
  mesh(head,tresses.geometry,hairMat).name='Tóc';
  if(options.hat){
    const cap=joint(head,0,0,-.015,'nón lá');
    cap.rotation.set(elder?-.174:-.137,0,.026*Math.sin(seed));
    const brim=elder?.272:.238+.014*(seed%3);
    const rise=elder?.16:.155;
    // Fit the cone directly to the scalp. Evaluate the cone in hat space
    // for each hair vertex, then lower its underside into the top fibres.
    const toHat=cap.quaternion.clone().invert(),v=new THREE.Vector3();
    const hair=model.hair.attributes.position;
    let snug=-Infinity;
    for(let i=0;i<hair.count;i++){
      v.fromBufferAttribute(hair,i).sub(cap.position).applyQuaternion(toHat);
      snug=Math.max(snug,v.y-rise*(1-Math.hypot(v.x,v.z)/brim));
    }
    cap.position.y=(snug-.0018)/Math.cos(cap.rotation.x);
    cap.userData.rise=rise;cap.userData.brim=brim;
    const inner=m.standard('innerStraw',{color:'#bca066',map:mats.straw.map,roughness:.784,
      emissive:'#54371e',emissiveIntensity:.34,side:THREE.BackSide});
    const straw=m.standard('goldenStraw',{color:'#f1db9d',map:mats.straw.map,normalMap:mats.straw.normalMap,roughness:.87});
    const shell=new THREE.ConeGeometry(brim,rise,56,1,true);
    scaleUv(shell,5.5,1.34);
    mesh(cap,shell,straw,0,rise/2);
    const underside=new THREE.ConeGeometry(brim-.001,rise,56,1,true);
    scaleUv(underside,4.8,1.11);
    mesh(cap,underside,inner,0,rise/2-.0018);
    const hoops:THREE.BufferGeometry[]=[];
    for(let i=1;i<=9;i++){
      const r=brim*i/9;
      hoops.push(new THREE.TorusGeometry(r,i===9?.0039:.0014,5,40).rotateX(Math.PI/2).translate(0,(brim-r)*rise/brim-.003,0));
    }
    mesh(cap,mergeGeometries(hoops),mats.bambooPole);
  }

  const rim=child?.914:elder?1.062:female?.985:1.045;
  function arm(side:number){
    const root=joint(chest,side*.187*fit,.402,0,'clavicle');
    const pivot=bone(root,side<0?'arm.L':'arm.R',0);
    const elbow=bone(pivot,side<0?'forearm.L':'forearm.R',-.289);
    mesh(elbow,cut([[-.237,.0403,.0449],[-.24,.0412,.0456],[-.243,.0414,.0461]],0,.004,32),
      trimMat,0,0,0,rim,1,rim);
    const hand=joint(elbow,0,-.251,0,'wrist');
    const fist=side>0&&holds;
    const glove=m.standard('skin'+(20+id),{color:complexion,vertexColors:true,roughness:.69,
      emissive:complexion,emissiveIntensity:.115});
    const {mesh:digits,pose:poseHand}=palm(glove,side,detailed,fist);
    digits.position.y=-.056;
    hand.add(digits);
    return {pivot,elbow,hand,root,poseHand,digits};
  }
  const armL=arm(-1),armR=arm(1);
  const sip=seed===5||seed===42?drinkingArm(armL,head,model.skin):null;
  const top=raglan(chest,gown?.geom??tunic,robeMat,[armL,armR],fit,depth,rim,longRobe);
  const satchel=options.bag?carrySatchel(group,chest,top,fit,seed):null;
  /* ------------------------------- Lanterns -------------------------------- */
  // Grip is parented to the palm. Cancel the forearm roll each frame so the
  // carrying pole stays upright as the hand follows the gait.
  const grip = new THREE.Group();grip.name='pole';
  if (holds) {
    armR.hand.add(grip);
    grip.position.set(-.03,-.068,0);
    grip.rotation.x=Math.PI/2;
    mesh(grip, new THREE.CylinderGeometry(.013,.017,options.star?1.18:.551,12),
      mats.woodDark,0,options.star?.28:.068,0);
    mesh(grip,new THREE.CylinderGeometry(.019,.016,.027,12),mats.gold,0,-.197,0);
  }
  if (options.handLantern && !options.star) {
    // A pole lantern sits in an axial brass cup. The body, crown and
    // cradle all share the pole axis, even while the wrist swings.
    mesh(grip,new THREE.LatheGeometry([[.014,.292],[.018,.303],[.02,.318],[.032,.342],
      [.046,.348],[.05,.358],[.039,.365],[.026,.353],[.012,.34]].map(p=>new THREE.Vector2(...p)),16),mats.gold);
    const lamp=lanterns.anchorAt(grip,0,.678,0,{scale:scale*.293,color:seed===5?'red':rng()>.5?'gold':'red',
      glow:true,tassel:false});
    lamp.name='Đèn cán thẳng';lamp.userData.held=true;
  }

  let starPivot: THREE.Group | undefined;
  if (options.star) {
    starPivot = new THREE.Group();
    starPivot.position.set(0, 0.88, 0);
    starPivot.rotation.z = Math.PI / 10;
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.3, 0.14), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
    starGeo.center();
    const star = new THREE.Mesh(starGeo, mats.starGlow);
    star.rotation.y = 0.15;
    starPivot.add(star);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: t.glow,
        color: '#ffd36c',
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.scale.set(1.35, 1.35, 1);
    starPivot.add(glow);
    grip.add(starPivot);
    const tassels = [
      [-0.22, -0.2, 0.03],
      [0.22, -0.2, 0.03],
      [0, -0.28, 0.03],
    ];
    for (const [tx, ty, tz] of tassels) {
      const streamer = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.3, 4, 8), mats.clothRed);
      streamer.position.set(tx, ty - 0.12, tz);
      starPivot.add(streamer);
    }
  }

  /* -------------------------------- Driver --------------------------------- */
  const handUp=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,.076,0,'YXZ'));
  const upInWrist=new THREE.Vector3(),axis=upInWrist.clone(),rotation=new THREE.Quaternion();
  const balanceGrip = () => {
    if (!holds) return;
    armR.hand.quaternion.copy(body.quaternion).multiply(chest.quaternion).multiply(armR.pivot.quaternion)
      .multiply(armR.elbow.quaternion).invert().multiply(handUp);
    // Correct the small tilt left by breathing and asymmetric body scales.
    upInWrist.set(0,1,0);
    for(const node of [body,chest,armR.pivot,armR.elbow]){
      upInWrist.applyQuaternion(rotation.copy(node.quaternion).invert()).divide(node.scale);
    }
    axis.set(0,0,1).applyQuaternion(armR.hand.quaternion);
    armR.hand.quaternion.premultiply(rotation.setFromUnitVectors(axis,upInWrist.normalize()));
  };
  const legs=footsteps(group,hipWidth,child,!!elder,phase);
  let greetStart=-5,request=false;
  const greet=()=>{request=true;};
  let last=-1,speech=0,accept=0,warmth=0,attention=0;
  function update(time:number,weight:number,reduced=false){
    if(request){greetStart=time;request=false;group.userData.skipGesture=false;}
    if(group.userData.skipGesture){greetStart=-5;group.userData.skipGesture=false;}
    if(reduced&&last===-2&&group.userData.mood===group.userData.previousMood&&group.userData.wasSpeaking===group.userData.speaking)return;
    const move=reduced?0:THREE.MathUtils.clamp(weight,0,1);
    const t=(!reduced&&Number.isFinite(group.userData.gait)?group.userData.gait:time*6.24)+phase;
    if(reduced)time=0;
    const dt=last<0?0:Math.min(.25,Math.max(0,time-last));
    last=reduced?-2:time;
    const speaking=!!group.userData.speaking;
    accept=THREE.MathUtils.damp(accept,group.userData.accepting?1:0,4.6,dt);
    speech=reduced?0:THREE.MathUtils.damp(speech,speaking?1:0,13,dt);
    const state=group.userData;
    const greeting=time-greetStart;
    const teaTime=state.teaTime??-1,tasting=sipWeight(teaTime);
    const event=state.accepting?'delighted':speaking?(state.mood??'listening'):
      state.activity==='serving'||state.activity==='preparing'?'focused':
      greeting>=0&&greeting<2.5||state.activity==='greeting'?'friendly':
      state.engaged||state.activity==='watching'?'listening':'neutral';
    state.expression=event;state.wasSpeaking=speaking;state.previousMood=state.mood;
    const smile=event==='delighted'?.94:event==='friendly'?.623:event==='focused'?-.211:
      event==='listening'?.064:(child?.068:-.068)+.086*Math.sin(seed*7.21);
    const brow=event==='focused'?-.36:event==='listening'?.693:event==='delighted'?.52:0;
    warmth=reduced?smile:THREE.MathUtils.damp(warmth,smile*(1-.91*tasting),6.3,dt);
    attention=reduced?brow:THREE.MathUtils.damp(attention,brow,8,dt);
    state.warmth=warmth;
    const syllable=.62*Math.sin(time*18.79+phase)+.29*Math.cos(time*29.9)+.31*Math.sin(time*5.4+phase);
    const jaw=speech*(state.aperture??Math.min(1,Math.max(0,.39+.61*syllable)));
    if(!state.coarsePose){
      model.talk(jaw,jaw*(state.roundness??(.5+.47*Math.sin(time*8.1))),warmth,attention,state.spreadLip??0);
      face?.talk(jaw);
    }
    const still=1-move,step=Math.cos(t),swing=step*move;
    const breath=Math.sin(time*(elder?1.72:2.06)+phase);
    const {a:l,b:r,limit,spin}=legs(t,move,dt,reduced);
    const grade=group.userData.grade??0;
    const down=Math.min(.856-.026*swing*swing+.002*breath*still-.012*spin,limit);
    shadow.rotation.x=-Math.PI/2-Math.atan(grade);
    shadow.position.y=.009+grade*.026;
    const leftKnee=left(down,l);
    const rightKnee=right(down,r);
    const weightShift=Math.sin(time*.84+phase);
    body.position.set(.019*Math.sin(t)*move+.014*weightShift*still,down,0);
    body.rotation.set((elder?.064:.014)+.042*move+.084*grade+breath*.013*still,-swing*.095+.066*still*Math.sin(time*.57+phase),
      -.035*move*Math.sin(t)+still*.021*weightShift);
    chest.scale.z=1+breath*.018;
    pelvis.position.set(body.position.x*.48,down,0);
    pelvis.rotation.set(.015-.078*move,swing*.114,.038*move*Math.sin(t));
    drape(time,dt,move,leftKnee,rightKnee,reduced);
    const auto=(time+phase*2.33)%(19+phase);
    const req=time-greetStart;
    const nod=reduced||req<0||req>2.6?0:Math.sin(req*Math.PI/2.6);
    const wave=reduced?0:(1-accept)*Math.max(nod,auto<2.42&&!speaking&&state.activity==='greeting'?.61*still*Math.sin(auto*Math.PI/2.42)**1.35:0);
    const service=group.userData.activity==='serving';
    const handWork=reduced?0:still*(1-wave)*(1-speech)*(service?.75+.25*Math.sin(time*2.91+phase):.42*Math.max(0,Math.sin(time*.81+phase))**1.85);
    const emphasis=speech*(state.stress??1)*(.617+.206*Math.sin(3.671*time+phase));
    // A greeting leads with the shoulder and extends at the elbow, while
    // the wrist rotates to present the open palm toward the visitor.
    const pump=elder?.276:child?.489:.412;
    for(const side of [-1,1]){
      const arm=side===-1?armL:armR,carried=holds&&side===1;
      const raised=(holds?side===-1:side===1)?wave:0;
      const alternate=side===(seed%2?1:-1);
      const working=alternate?handWork*(1-speech):0;
      const gesture=(1-raised)*(alternate?.45:1)*emphasis*(1-.75*accept);
      const reach=working+gesture,receive=(holds||side===-1)?accept:accept*.61;
      const lift=raised*(elder?.84:1);
      arm.root.position.y=.401+.004*breath+.019*lift+.004*gesture;
      arm.root.position.z=.012*side*swing+.012*lift+.011*receive;
      arm.pivot.rotation.set(carried?-.31+.061*swing:
        .04+side*swing*pump-.68*lift-(service?.72:.38)*reach+.035*breath*still-.42*receive,
        carried?.041:side*(.18*gesture-.282*receive),
        side*(carried?.369:(satchel&&side===-1?.343+.117*receive:.139)+.27*lift+.082*reach+.016*weightShift-.035*receive));
      arm.elbow.rotation.set(carried?-1.11-.039*breath:-.285-.205*Math.max(-side*swing,0)-1.66*lift-.85*reach-1.36*receive,
        0,side*(lift*(.188+.084*Math.sin(7.04*time))-.044*still-.207*reach-.35*receive));
      arm.hand.rotation.set(-.129*lift+.092*gesture,carried?0:side*(1.31*lift-.12-.76*gesture-.69*receive),
        side*(.16*lift*Math.sin(7.04*time+.51)-.054*reach));
      arm.poseHand(time,phase,side*swing,.95*lift+.84*gesture+.64*receive+.32*working,
        gesture,receive,working,reduced);
    }
    const gaze=.51*Math.tanh(4*Math.sin(1.76*time+phase))+.26*Math.sin(time*.71+phase);
    const scan=(group.userData.engaged?.027:.212)*Math.sin(time*.67+phase)+.04*gaze;
    head.rotation.set(-.026*speech+.037*emphasis+.031*Math.sin(.87*time+phase)+nod*(.085+.084*Math.sin(5*req))+.058*handWork-body.rotation.x*.63+.129*accept,
      scan*(1-.69*move)*(1-nod)+swing*.068-.183*accept,-.044*wave-.011*weightShift);
    if(teaTime>=0){
      head.rotation.x-=tasting*.203;
      head.rotation.y+=tasting*.121;
    }
    sip?.(reduced?-1:teaTime,dt);
    const closed=reduced?0:THREE.MathUtils.smoothstep(1-Math.abs((time+phase)%(3.34+.18*phase)-.112)/.112,0,1);
    const eyes=!reduced&&detailed?gaze*(1-.78*speech)-.73*accept:0;
    const blink=Math.max(closed,tasting*.41);
    model.blink(blink,eyes);face?.blink(blink,eyes);
    balanceGrip();
    satchel?.(dt,reduced);
    tresses.update?.(dt,reduced,!!state.coarsePose);
  }
  fitCrowdLod(group,atlas);
  update(0,0);
  return { group, starPivot, update, greet };
}
