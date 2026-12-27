import { festivalKites } from './kites';
import { arrange } from './botany';
import { foldedPaper } from './lotus';
import { festivalJars,market } from '../plan';
import * as THREE from 'three';
import { DESTINATIONS, PATH_LIGHTS } from '../trails';
import { createBench, createLampPost, signMaterial } from './architecture';
import type { HouseOptions, SceneMaterials } from './architecture';
import type { MaterialLibrary, TextureLibrary } from './assets';
import type { LanternSystem } from './lanterns';
import { BuoyantBody } from './riverFluid';
import type { WaterBody } from './fluidMesh';

const PI = Math.PI;

// Repeated trim, ceramics, timber, and flowers share draw calls across buildings.
export function addFestival(scene: THREE.Scene, m: SceneMaterials, lib: MaterialLibrary,
  tex: TextureLibrary, lamps: LanternSystem,
  houses: HouseOptions[], floating: Float32Array, water?: WaterBody) {
  const batches = new Map<THREE.BufferGeometry, Map<THREE.Material, THREE.Matrix4[]>>();
  const block = new THREE.BoxGeometry();
  const round = new THREE.SphereGeometry(1, 10, 7);
  const rim = new THREE.TorusGeometry(1, 0.065, 6, 20).rotateX(PI/2);
  const vase = new THREE.LatheGeometry([[0.57,0],[0.6,0.08],[0.96,0.39],[1,0.62],[0.91,0.75],
    [0.52,0.9],[0.53,0.96],[0.67,1],[0.45,1],[0.45,0.88]].map(([x,y])=>new THREE.Vector2(x,y)),16);
  const transform = new THREE.Object3D();
  const place = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material,
    x: number,y: number,z: number, sx: number,sy: number,sz: number, tilt=0, roll=0) => {
    if (!batches.has(geo)) batches.set(geo, new Map());
    const bucket = batches.get(geo)!;
    if (!bucket.has(mat)) bucket.set(mat, []);
    transform.position.set(x,y,z);
    transform.rotation.set(tilt,0,roll);
    transform.scale.set(sx,sy,sz);
    transform.updateMatrix();
    bucket.get(mat)!.push(new THREE.Matrix4().multiplyMatrices(parent.matrix,transform.matrix));
  };
  const frame = (x: number,z: number,yaw=0) => {
    const root = new THREE.Group();
    root.position.set(x,0,z);
    root.rotation.y=yaw;
    root.updateMatrix();
    return root;
  };
  const ground = frame(0,0);
  const timber = (o: THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material=m.woodDark,roll=0) =>
    place(o,block,mat,x,y,z,w,h,d,0,roll);
  const jar = (o: THREE.Object3D,x:number,y:number,z:number,r:number,h:number,mat:THREE.Material) => {
    place(o,vase,mat,x,y,z,r,h,r);
    place(o,rim,m.gold,x,y+h*0.96,z,r*0.65,r*1.2,r*0.65);
    place(o,rim,m.gold,x,y+h*0.69,z,r,r,r);
  };
  const bouquet = (o: THREE.Object3D,x:number,y:number,z:number, pink:boolean) => {
    const p=new THREE.Vector3(x,y,z).applyMatrix4(o.matrix);
    const large=y<1.1;
    arrange(scene,p.x,p.y,p.z,pink?0:1,large?.139:.044,large?1.188:.849,large?11:6);
  };
  // Street goods follow the same trade as the workroom behind the window.
  for(const house of houses){
    const o=frame(house.x,house.z,house.rotationY);
    const front=house.depth/2,top=house.height-.42,id=house.seed;
    for(const side of [-1,1]){
      const x=side*house.width*.31,z=front+.315;
      timber(o,x,1.25,front+.28,1.48,.095,.47,m.wood);
      for(const offset of [-.53,.53]){
        timber(o,x+offset,1.08,front+.26,.08,.39,.15,m.woodRed);
        timber(o,x+offset,.939,front+.213,.113,.083,.266,m.wood);
      }
      if(id===16||id===11||id===18){
        const hues=id===16?[m.ceramicBlue,m.ceramicCream,m.ceramicRed]:[m.ceramicCream,m.ceramicBlue,m.ceramicCream];
        hues.forEach((mat,i)=>jar(o,x+(i-1)*.411,1.3,z,.152,id===16?.356+(i%2)*.252:.268+(i%2)*.124,mat));
      }else if(id===14){
        for(let i=0;i<8;i++){
          const h=.326+i%3*.049,bx=x+(i-3.5)*.128;
          timber(o,bx,1.3+h/2,z,.118,h,.228,[m.woodRed,m.banhGreen,m.wood,m.ceramicBlue][i%4]);
          for(const y of [1.346,1.3+h-.046])timber(o,bx,y,z+.115,.113,.015,.012,m.gold);
        }
      }else if(id===15||id===12){
        for(let j=-1;j<=1;j++){
          const dx=x+j*.372;
          timber(o,dx,1.412,z,.279,.224,.274,m.banhGreen);
          for(const offset of [-.063,.063]){
            timber(o,dx+offset,1.412,z,.016,.23,.283,m.clothCream);
            timber(o,dx,1.412,z+offset,.288,.235,.019,m.clothCream);
          }
        }
      }else if(id===20){
        for(let j=0;j<4;j++)timber(o,x,1.34+j*.081,z,.634-j*.058,.073,.348,[m.clothRed,m.banhGreen,m.clothCream,m.clothRed][j]);
      }else{
        jar(o,x,1.3,z,.174,.3,m.ceramicBlue);
        bouquet(o,x,1.59,z,id===17||side===1);
      }
    }
    for(let i=0;i<=18;i++){
      const x=(i/18-.5)*(house.width+.36);
      timber(o,x,top+.06,front+.292,.095,.12,.742,m.woodRed);
      timber(o,x,top+.06,front+.665,.072,.083,.02,m.gold);
    }
  }
  // Inlaid quatrefoils on market aprons and the gate.
  const emblem = (o:THREE.Object3D,x:number,y:number,z:number,r:number) => {
    timber(o,x,y,z,r*1.58,r*1.58,0.02,m.gold,PI/4);
    timber(o,x,y,z+0.014,r*1.4,r*1.4,0.02,m.woodRed,PI/4);
    for(let i=0;i<5;i++) {
      const a=i*2*PI/5;
      place(o,round,m.goldBright,x-r*0.38*Math.sin(a),y+r*0.38*Math.cos(a),z+0.04,r*0.19,r*0.32,0.025,0,a);
    }
  };
  for(const {x,y,z} of festivalJars){
    jar(ground,x,y,z,.48,.76,m.ceramicRed);
    bouquet(ground,x,y+.74,z,true);
  }
  for(const side of [-1,1]) {
    for(const plot of market.filter(p=>Math.sign(p.x)===side)){
      const stall=frame(plot.x,plot.z,plot.rotationY);
      for(let j=-2;j<=2;j++) emblem(stall,j*0.55,0.62,1.07,j===0?0.235:0.14);
      for(const d of [-1,1]) timber(stall,d*1.7,2.43,0.9,0.095,0.89,0.1,m.woodRed,d*0.69);
    }
    // Curved gold trim follows the bridge arch under the red balusters.
    const arch = new THREE.CatmullRomCurve3(Array.from({length:25},(_,i)=>
      new THREE.Vector3(-29.7+i*10.4/24,0.28+2.16*Math.sin(i*PI/24),6+side*1.51)));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(arch,36,0.063,6,false),m.gold));
    for(let i=0;i<8;i++) {
      const t=(i+0.5)/8;
      const rail = frame(-29.7+10.4*t,6+side*1.395,side>0?0:PI);
      const y = 0.44+2.16*Math.sin(PI*t);
      timber(rail,0,y+0.39,0,0.065,0.82,0.065,m.woodRed);
      emblem(rail,0,y+0.39,0.045,0.17);
    }
  }
  // Keep the courtyard paving visible between the loose petals.
  for(let i=0;i<360;i++){
    const a=i*2.39996, r=2.39+Math.pow((i*97%361)/361,1.7)*6.8;
    place(ground,round,i%5===0?m.peachPuff:m.goldBright,r*Math.cos(a),0.045,r*Math.sin(a)-0.4,0.032,0.006,0.059,0,0.09);
  }
  scene.add(createBench(29.05,-7.7,PI,m));
  for (const [i,[x,z]] of PATH_LIGHTS.entries()) {
    const lamp=createLampPost(x,z,2.81,lamps,m,i%2?'red':'gold',0.5);
    lamp.rotation.y=z>5?PI/2:-PI/2;
    scene.add(lamp);
  }
  // Open stalls with mortised posts, two sloping tile planes and an inset frieze.
  for(const d of DESTINATIONS) {
    const o=frame(d.x,d.z,d.side*PI/2);
    o.name=d.id;
    scene.add(o);
    // Lantern-lit bamboo screen behind the workbench.
    timber(o,0,1.5,-1.205,4.18,3,0.052,m.wood);
    for(const side of [-1,1]) {
      timber(o,side*1.19,1.6,-1.158,0.73,1.85,0.03,m.windowGlow);
      timber(o,side*1.19,1.63,-1.08,0.96,0.052,0.075,m.woodRed);
    }
    for(const side of [-1,1]) {
      for(const k of [-1,1]) {
        timber(o,side*2.09,1.62,k*1.1,0.17,3.24,0.17,m.woodRed);
        timber(o,side*2.09,0.17,k*1.1,0.36,0.34,0.36,m.stone);
        timber(o,side*2.09,2.93,k*1.1,0.31,0.14,0.31,m.gold);
        timber(o,side*1.78,2.79,k*1.1,0.11,0.91,0.13,m.wood,side*0.82);
      }
      timber(o,0,3.12,side*1.1,4.85,0.2,0.2,m.woodDark);
      place(o,block,d.id==='kite'?m.roofRed:m.roofSlate,0,3.52,side*0.89,5.4,0.18,2.02,side*0.405);
      timber(o,0,3.12,side*1.83,5.54,0.13,0.14,m.woodRed);
      for(let i=-10;i<=10;i++) place(o,block,m.roofEdge,i*0.26,3.62,side*0.9,0.061,0.067,2.01,side*0.405);
      lamps.anchorAt(o,side*1.58,3.08,1.15,{scale:0.61,color:'red'});
      jar(o,side*1.84,0,1.31,0.32,0.52,m.ceramicBlue);
      bouquet(o,side*1.84,0.51,1.31,side===1);
    }
    timber(o,0,4,0,5.64,0.19,0.23,m.roofEdge);
    timber(o,0,2.85,1.29,2.34,0.69,0.11,m.woodDark);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.23,0.61),signMaterial(lib,tex,d.label));
    sign.position.set(0,2.85,1.36);
    o.add(sign);
    timber(o,0,0.87,0.74,3.06,0.15,0.97,m.wood);
    timber(o,0,0.73,1.16,2.88,0.2,0.075,m.woodRed);
    for(const side of [-1,1]) for(const k of [0.39,1.08]) timber(o,1.26*side,0.42,k,0.14,0.84,0.14);
    for(let i=-8;i<=8;i++) timber(o,i*0.235,1.5,-1.14,0.078,3,0.075,m.wood);
    if(d.id==='lotus') {
      for(const side of [-1,1]) {
        jar(o,side*1.1,0.95,0.52,0.19,0.51,m.ceramicBlue);
        for(let i=0;i<2;i++) {
          const x=side*(0.4+i*0.38);
          place(o,round,m.ceramicCream,x,1.03,0.95,0.13,0.1,0.13);
          place(o,rim,m.gold,x,1.09,0.95,0.112,0.1,0.112);
          place(o,round,m.wood,x,1.091,0.95,0.105,0.01,0.105);
        }
      }
      place(o,round,m.ceramicBlue,0,1.17,0.65,0.32,0.24,0.29);
      place(o,round,m.ceramicCream,0,1.39,0.65,0.2,0.043,0.2);
      place(o,round,m.goldBright,0,1.46,0.65,0.045,0.045,0.045);
      place(o,rim,m.ceramicBlue,-0.29,1.21,0.65,0.17,0.46,0.17,PI/2);
      place(o,vase,m.ceramicBlue,0.24,1.14,0.65,0.08,0.32,0.08,0,-0.89);
    } else {
      for(let i=0;i<10;i++) timber(o,-0.79+i*0.18,0.99,0.76,0.13,0.07,0.66,[m.gold,m.ceramicBlue,m.woodRed][i%3]);
      for(const side of [-1,1]) jar(o,side*1.17,0.95,0.73,0.16,0.34,m.ceramicCream);
    }
  }
  for(const [geo,byMat] of batches) for(const [mat,matrices] of byMat) {
    const mesh = new THREE.InstancedMesh(geo,mat,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.receiveShadow=true;
    mesh.castShadow=geo===block;
    scene.add(mesh);
  }

  // The folded paper lanterns and their halos ride the same water surface.
  const paper = lib.standard('lotusPaper',{color:'#ff7361',emissive:'#ff391e',emissiveIntensity:.468,vertexColors:true,side:THREE.DoubleSide});
  const candles = new THREE.InstancedMesh(round,m.starGlow,floating.length/3);
  const folds = new THREE.InstancedMesh(foldedPaper(),paper,candles.count*8);
  const ripples = new THREE.InstancedMesh(new THREE.RingGeometry(0.97,1,40),
    lib.basic('waterRings',{color:'#ffbe85',transparent:true,opacity:0.23,depthWrite:false}),candles.count);
  folds.name='hoa-dang';
  candles.name='hoa-dang-candles';
  ripples.name='hoa-dang-ripples';
  scene.add(folds,candles,ripples);
  const reflections = new THREE.InstancedMesh(block, lib.basic('riverShimmer',{
    color:'#ff9e52', transparent:true, opacity:0.42, depthWrite:false, blending:THREE.AdditiveBlending,
  }), candles.count*7);
  reflections.name='hoa-dang-reflections';
  reflections.renderOrder=3;
  scene.add(reflections);
  // Each paper lantern is a small buoyant body: the solver's surface height
  // and vertical velocity drive a mass-spring-damper (buoyancy, weight, drag),
  // so a lantern rises, overshoots and settles a beat behind the passing wave
  // instead of tracing a decorative sine. Without a water body (older callers)
  // the original sine bob remains as a fallback.
  const bodies = water
    ? Array.from({ length: candles.count }, (_, i) => {
        const body = new BuoyantBody({ mass: 0.05, area: 0.032, height: 0.1 });
        body.reset(water.heightAt(floating[3 * i], floating[3 * i + 2]) - body.draft);
        return body;
      })
    : null;
  const flow = { u: 0, w: 0 };
  // Lanterns drift downstream with the surface current and re-enter from
  // beneath the moon bridge, so the loop happens out of the main sightline.
  const LANTERN_REACH = { x0: -25.55, x1: -23.45, z0: 6.2, z1: 26.0 };
  const floats = (time:number, dt = 0) => {
    // Calm (reduced motion) parks every lantern at the solver's rest level.
    // Advecting or stepping the buoyancy bodies against a settling surface left
    // a tiny millimetre-scale tail that kept rewriting `hoa-dang` matrices even
    // though the village clock had stopped. Hold both the positions and the
    // merged matrices perfectly still until motion is allowed again.
    const calm = water ? water.fluid.calm : false;
    for(let i=0;i<candles.count;i++) {
      let x=floating[3*i], z=floating[3*i+2];
      const phase=time*1.25+i*2.4;
      let recycled=false;
      if(water && bodies && dt>0 && !calm) {
        // Full surface velocity (steady current + wave orbital motion).
        const v=water.velocityAt(x,z,flow);
        x+=v.u*dt; z+=v.w*dt;
        if(x<LANTERN_REACH.x0) x=LANTERN_REACH.x0;
        if(x>LANTERN_REACH.x1) x=LANTERN_REACH.x1;
        if(z>LANTERN_REACH.z1) { z-=LANTERN_REACH.z1-LANTERN_REACH.z0; recycled=true; }
        if(z<LANTERN_REACH.z0) z+=LANTERN_REACH.z1-LANTERN_REACH.z0;
        floating[3*i]=x; floating[3*i+2]=z;
      }
      const surface=water?(calm?water.y:water.heightAt(x,z)):0.085;
      let y:number;
      if(water && bodies) {
        if(calm) {
          bodies[i].reset(surface-bodies[i].draft,0);
        } else {
          if(recycled) bodies[i].reset(surface-bodies[i].draft,0);
          bodies[i].step(dt,surface,water.verticalVelocityAt(x,z));
        }
        y=bodies[i].y+0.0835;                      // flower centre above the hull bottom
      } else {
        y=0.168+Math.sin(phase)*0.018;
      }
      floating[3*i+1]=y+0.12;
      transform.rotation.set(0,0,0);
      for (let j=0;j<7;j++) {
        const crest=phase*1.8+j*2.8;
        transform.position.set(x+0.085*Math.sin(crest),surface+0.02,z+0.21+j*0.093);
        transform.scale.set(0.07+0.15*(1+Math.cos(crest))*(1-j/8),0.003,0.023);
        transform.updateMatrix();
        reflections.setMatrixAt(7*i+j,transform.matrix);
      }
      transform.position.set(x,y+0.08,z);
      transform.scale.set(0.043,0.086,0.043);
      transform.rotation.set(0,0,0.12*Math.sin(phase*4));
      transform.updateMatrix();
      candles.setMatrixAt(i,transform.matrix);
      for(let j=0;j<8;j++) {
        const a=j*PI/4+Math.sin(phase*0.56)*0.24;
        transform.position.set(x+Math.cos(a)*0.115,y,z+Math.sin(a)*0.115);
        transform.rotation.set(0,-a,-0.92,'YXZ');
        transform.scale.set(0.032,0.124,0.071);
        transform.updateMatrix();
        folds.setMatrixAt(8*i+j,transform.matrix);
      }
      transform.position.set(x,surface+0.024,z);
      transform.rotation.set(-PI/2,0,0);
      transform.scale.setScalar(0.32+0.14*Math.sin(phase));
      transform.updateMatrix();
      ripples.setMatrixAt(i,transform.matrix);
    }
    for(const mesh of [folds,candles,ripples,reflections]) mesh.instanceMatrix.needsUpdate=true;
  };
  const kites=festivalKites(scene,m);
  return (time:number, dt = 0)=>{
    floats(time, dt);
    kites(time);
  };
}
