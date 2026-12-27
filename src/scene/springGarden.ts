import { arrange } from './botany';
import * as THREE from 'three';
import type { StoneKit } from './scans';
import { Carpenter } from './exteriors';
import type { SceneMaterials } from './architecture';
import { mulberry32, TAU } from './assets';
import type { Joinery } from './joinery';
import type { LanternSystem } from './lanterns';
import { paving } from './surfaces';
import { hillHeight, pavilion, spring } from '../foothills';
import { Fluid } from './riverFluid';
import { createWaterBody } from './fluidMesh';
import type { WaterBody } from './fluidMesh';

type P=[number,number,number];
const {sin,cos,PI}=Math;
const oct=PI/4;
const v=(x:number,y:number,z:number):P=>[x,y,z];

// The crown and flared lower skirt share eight rafters. Each courses' tiles
// overlap the next row, curving upwards at the swept corners.
function tier(c:Carpenter,m:SceneMaterials,y:number,r:number,inner:number,rise:number){
  for(let side=0;side<8;side++){
    const a=side*oct;
    const surface=(t:number,u:number,relief=0):P=>{
      const width=inner+(r-inner)*t;
      const f=width*cos(oct*.5),l=width*sin(oct*.5)*u;
      return [f*sin(a)+l*cos(a),y+rise*(1-t)**1.5+r*.084*t**4*u**4+relief,f*cos(a)-l*sin(a)];
    };
    const geo=new THREE.BufferGeometry(),p:number[]=[],uv:number[]=[],tri:number[]=[];
    const rows=Math.ceil((r-inner)/.228),n=12*Math.ceil(r);
    for(let j=0;j<rows;j++){
      const first=p.length/3;
      for(let h=0;h<3;h++)for(let k=0;k<=n;k++){
        const u=2*k/n-1,t=(j+[0,.86,1.015][h])/rows;
        p.push(...surface(Math.min(t,1),u,.029*sin(k*PI/4)**2+[0,.043,.01][h]));
        uv.push(k/24,1-(j+h/2)/6);
        if(k===n||!h)continue;
        const k0=first+h*(n+1)+k,above=k0-n-1;
        tri.push(above,k0,k0+1,above,k0+1,above+1);
      }
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(tri);geo.computeVertexNormals();
    c.lay(m.roofRed,geo);
    const corners=Array.from({length:9},(_,k)=>surface(k/8,1,.051));
    const rim=Array.from({length:9},(_,k)=>surface(1,k/4-1,-.039));
    const tip=surface(1,1);
    corners.push([tip[0]*1.06,tip[1]+r*.103,tip[2]*1.06]);
    c.path(m.roofEdge,.088,corners);
    c.path(m.woodDark,.094,rim);
    c.path(m.gold,.019,rim.map(([x,y,z])=>v(x*1.025,y,z*1.025)));
    for(const u of [-.96,-.5,0,.5])c.path(m.woodDark,.062,[surface(0,u,-.096),surface(.53,u,-.096),surface(1,u,-.096)]);
  }
}

function restingPlace(scene:THREE.Scene,m:SceneMaterials,kit:Joinery,lamps:LanternSystem){
  const g=new THREE.Group();g.name='Lầu vọng trà';scene.add(g);
  g.position.set(pavilion.x,0,pavilion.z);
  const c=new Carpenter(g);
  c.turn(m.stoneDark,0,0,0,[[0,-.08],[3.04,-.08],[3.04,.176],[3,.205],[2.77,.205],[2.77,.339],[2.731,.36],[0,.36]],48);
  c.turn(m.wood,0,.358,0,[[0,0],[2.72,0],[2.718,.017],[0,.017]],40);
  for(const r of [1.01,2.06,2.48,2.687])c.lay(m.gold,new THREE.TorusGeometry(r,.012,5,48),0,.376,0,PI/2);
  for(let i=0;i<8;i++){
    const a=(i+.5)*oct,ax=2.25*sin(a),az=2.25*cos(a),b=i*oct;
    kit.install(g,'Column',ax,.36,az,.96,.953,.96,b,m.woodRed);
    c.timber(m.woodDark,2.079*sin(b),3.277,2.079*cos(b),1.898,.186,.221,.017,0,b);
    c.timber(m.gold,2.193*sin(b),3.272,2.193*cos(b),1.71,.024,.025,0,0,b);
    for(const s of [-1,1])kit.install(g,'Brace',ax,3.197,az,.656,.7,.91,a+(s>0?.392:PI-.392),m.wood);
    c.path(m.wood,.09,[[ax,3.301,az],[.91*sin(a),3.916,.91*cos(a)]]);
    c.path(m.woodRed,.062,[[.95*sin(a),3.884,.95*cos(a)],[.95*sin(a),4.595,.95*cos(a)]]);
    c.timber(m.woodDark,.873*sin(b),4.496,.873*cos(b),.805,.156,.222,0,0,b);
    lamps.anchorAt(g,2.54*sin(b),3.098,2.54*cos(b),{scale:.56,color:i%2?'red':'gold'});
  }
  tier(c,m,3.315,3.19,.79,.727);
  tier(c,m,4.555,1.864,.046,.988);
  c.turn(m.gold,0,5.411,0,[[.126,0],[.165,.172],[.088,.278],[.185,.365],[.183,.456],[.059,.609],[0,.835]]);
  // Low round table with pedestal and set for two.
  c.turn(m.woodDark,0,.372,0,[[0,0],[.391,0],[.401,.069],[.191,.155],[.121,.46],[.229,.581],[.489,.61],[.515,.688],[0,.688]],32);
  for(const s of [-1,1]){
    kit.install(g,'Chair',s*1.19,.376,0,1,1,1,-s*PI/2,m.woodDark);
    c.turn(m.ceramicCream,s*.312,1.061,.114,[[0,0],[.035,0],[.038,.026],[.069,.085],[.06,.085],[.05,.048],[0,.038]]);
    if(s===1)c.turn(m.ceramicBlue,0,1.061,-.089,[[0,0],[.078,0],[.105,.024],[.135,.108],[.097,.169],[.096,.188],[.04,.201],[.022,.229],[0,.229]]);
  }
  c.path(m.ceramicBlue,.024,[[.103,1.116,-.089],[.169,1.192,-.089],[.238,1.221,-.089]]);
  c.path(m.ceramicBlue,.014,[[-.103,1.116,-.089],[-.183,1.182,-.089],[-.104,1.21,-.089]]);
  c.finish();
  const teaGlow=new THREE.PointLight('#ffb75e',16,7,2);
  teaGlow.position.set(.23,2.65,-.31);
  g.add(teaGlow);
}

export function springGarden(scene:THREE.Scene,m:SceneMaterials,kit:Joinery,lamps:LanternSystem,rock:THREE.MeshStandardMaterial,scans:StoneKit){
  const rand=mulberry32(1789);
  const g=new THREE.Group();g.name='Suối Trúc';scene.add(g);
  const c=new Carpenter(g);
  const stone=rock.clone();stone.vertexColors=false;stone.color.set('#d7d1c2');
  const tile=m.stoneWarm.clone();tile.vertexColors=true;
  const lay=(x:number,z:number,width:number,length:number,angle=0,y=.03)=>{
    const mesh=paving(width,length,Math.max(1,Math.round(width/.49)),Math.max(1,Math.round(length/.349)),tile,'road');
    mesh.position.set(x,y-.024,z);mesh.rotation.y=angle; g.add(mesh);
    c.timber(m.stoneDark,x,y-.057,z,width,.085,length,0,0,angle);
  };
  lay(27.06,7.64,1.888,4.525);
  lay(31.349,9.262,2.115,8.554,PI/2,.036);
  lay(34.65,4.321,1.696,8.95,0,.041);
  lay(35.48,12.899,2.37,6.755);
  lay(41.708,8.789,2.079,14.689,PI/2,.046);
  lay(47.971,9.69,2.516,2.014,0,.038);
  lay(37.735,15.257,2.091,2.154,PI/2,.042);
  lay(46.432,15.257,2.091,2.064,PI/2,.042);
  lay(42.8,8.461,3.32,2.412,0,.118);
  // The spring overflows into a lotus pool spanned by an arched bamboo footbridge.
  // Both the basin and the pool are live solver surfaces built after the
  // stonework (see "Live water" below); the old static water cylinders are
  // gone, and this teal-tinted material is what their deforming meshes use.
  const water=m.water.clone();water.color.set('#348489');water.emissive.set('#176168');water.emissiveIntensity=.27;water.opacity=.77;
  for(let i=0;i<40;i++){
    const a=TAU*i/40;
    const x=42.05+3.025*sin(a),z=15.496+4.923*cos(a);
    if(Math.abs(z-15.257)<1.422)continue;
    c.lay(i%3?stone:m.stoneDark,new THREE.IcosahedronGeometry(1,0).scale(.443,.182+rand()*.31,.59),x,-.026,z,rand()*.36,a,rand()*.31);
  }
  // The water garden is planted when the pond solver is available.
  for(let j=0;j<30;j++){
    const x=38.91+j*.22,y=hillHeight(x,15.25),ang=Math.atan(.43*PI/6.6*cos(PI*(x-38.8)/6.6));
    c.timber(j%5?m.wood:m.woodDark,x,y-.049,15.25,.216,.098,2.49,.01,0,0,ang);
    for(const z of [14.097,16.403]){
      c.timber(m.woodDark,x,y-.158,z,.245,.196,.183,0,0,0,ang);
      if(j%4===0||j===29)c.turn(m.woodRed,x,-.04,z,[[.079,0],[.079,y+.95],[.094,y+1.01],[.014,y+1.09]],9);
    }
  }
  for(const z of [14.097,16.403])for(const h of [.46,.88]){
    c.path(m.bambooPole,.051,Array.from({length:17},(_,i)=>v(38.91+i*.399,h+hillHeight(38.91+i*.399,z),z)),23);
  }
  const bx=spring.x,bz=6.72;
  // Open stone basin. A cut bamboo spout carries the water from limestone.
  c.turn(stone,bx,.02,bz,[[0,0],[.682,0],[.721,.132],[.613,.224],[.72,.363],[.796,.542],
    [.868,.577],[.872,.682],[.719,.698],[.669,.619],[.624,.265],[0,.265]],40);
  c.turn(m.stoneDark,bx,.594,bz,[[0,0],[.676,0],[.676,.019],[0,.019]],36);
  for(let i=0;i<28;i++){
    const a=i*2.39996,r=Math.sqrt(i/28)*2.412;
    const x=bx+sin(a)*r,z=4.352+.62*r*cos(a),h=1.849-.619*r+rand()*.941;
    const w=.57+rand()*.284,lean=rand()*.158;
    if(i<15||i%3===0)scans.rock(i,x,-.218,z,w,h*.774,.44,a,lean-.08);
    rand();
  }
  const pipe=new THREE.CylinderGeometry(.103,.089,1.788,18,1,true);
  c.lay(m.bambooPole,pipe,bx,1.482,5.894,PI/2+.178);
  for(let j=0;j<4;j++)c.lay(m.woodDark,new THREE.TorusGeometry(.103,.014,5,18),bx,1.594-j*.093,5.265+j*.50,.178);
  c.lay(m.soil,new THREE.CircleGeometry(.098,18),bx,1.326,6.772,.178);
  const clear=new THREE.MeshStandardMaterial({color:'#8fd6df',transparent:true,opacity:.81,roughness:.27,emissive:'#437d81',emissiveIntensity:.73});
  c.path(clear,.022,[[bx,1.26,6.749],[bx,1.169,6.891],[bx,1.022,6.981],[bx,.626,7.072]]);
  // Animated ringlets use the same clock as the surrounding bamboo.
  const ripple=clear.clone(),clock={value:0};
  ripple.userData.windClock=clock;
  ripple.onBeforeCompile=shader=>{
    shader.uniforms.springClock=clock;
    shader.vertexShader='uniform float springClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed = position * (0.15 + .85 * fract(springClock*0.77));');
    shader.fragmentShader='uniform float springClock;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= (1.0-fract(springClock*.77));');
  };
  const rings=new THREE.Mesh(new THREE.TorusGeometry(.271,.009,5,27),ripple);
  rings.rotation.x=-PI/2;rings.position.set(bx,.644,7.031);g.add(rings);
  for(const s of [-1,1]){
    const x=bx+s*1.371;
    c.turn(m.stoneDark,x,0,6.69,[[.26,0],[.26,.13],[.18,.19],[.115,.41],[.115,.57],[.214,.616],[.228,.684]]);
    c.turn(m.woodRed,x,.681,6.69,[[.061,0],[.056,1.928],[.103,1.988],[.006,2.133]]);
    c.timber(m.woodDark,x,2.391,6.893,.088,.091,.681,.009);
    lamps.anchorAt(g,x,2.363,7.106,{scale:.658,color:'gold'});
  }
  c.timber(m.woodDark,bx,2.424,6.69,3.234,.158,.186,.018);
  c.timber(m.gold,bx,2.462,6.789,3.269,.023,.013);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=180;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#642821';ctx.fillRect(0,0,768,180);ctx.strokeStyle='#d0a465';ctx.lineWidth=6;ctx.strokeRect(8,8,752,164);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffdc87';ctx.font='bold 105px "Cormorant Garamond",serif';ctx.fillText('Suối Trúc',384,94);
  const text=new THREE.CanvasTexture(canvas);text.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.MeshBasicMaterial({map:text});sign.addEventListener('dispose',()=>text.dispose());
  c.timber(m.wood,bx,2.298,6.81,1.644,.417,.093,.011);
  c.lay(sign,new THREE.PlaneGeometry(1.62,.392),bx,2.3,6.861);
  for(const [x,z] of [[27.9,10.6],[32.6,10.9],[36.97,7.21],[39.81,7.44],[45.873,7.42],[37.8,16.68],[46.011,16.64]]){
    c.turn(m.woodDark,x,0,z,[[.14,0],[.14,.178],[.069,.21],[.051,2.667],[.01,2.79]],9);
    c.timber(m.wood,x,2.561,z,.77,.061,.08);
    lamps.anchorAt(g,x+.29,2.558,z,{scale:.539,color:'red'});
  }
  // Fractured stone footing and slender bamboo piers under the spring.
  c.timber(m.stoneDark,bx,.026,bz,2.145,.156,1.652,.037);
  for(const s of [-1,1]){
    c.turn(m.bambooPole,bx+s*.235,0,6.243,[[.056,0],[.059,1.391],[.042,1.529]],10);
    c.timber(m.woodDark,bx,1.315,6.243,.653,.093,.113,.017);
    for(let j=0;j<4;j++)c.lay(m.basket,new THREE.TorusGeometry(.112,.012,5,16),bx,1.433-j*.004,6.174+j*.025,.178);
  }
  // Raised, folded leaves arch from a single rosette; every second ring
  // grows shorter to keep the ground visible through the clump.
  const groundCover=m.leafTree.clone();groundCover.side=THREE.DoubleSide;
  groundCover.color.set('#51983d');groundCover.emissive.set('#304622');groundCover.emissiveIntensity=.4;
  for(const [x,z] of [[40.36,6.59],[41.68,6.138],[44.5,6.298],[45.394,6.223],[38.3,6.45],
      [39.351,11.9],[37.717,12.54],[46.18,11.18],[49.7,9.674],[51.83,13.51],[42.41,10.515],[45.26,17.616],[39.29,16.93],
      [42.34,18.875],[48.04,17.645],[51.1,16.646],[53.6,12.47],[49.67,6.482],[51.36,7.68],[44.33,10.489]]){
    const scale=rand()*.58+.6;
    for(let i=0;i<25;i++){
      const blade=new THREE.PlaneGeometry(1,1,2,7);
      const p=blade.attributes.position;
      const height=(.588+.582*rand())*scale,spread=(.282+.459*rand())*scale;
      for(let k=0;k<p.count;k++){
        const u=p.getX(k)*2,t=p.getY(k)+.5;
        p.setXYZ(k,.109*u*(.008+sin(PI*t)**.7)*scale,height*t-.454*t*t*t-.062*Math.abs(u)*sin(PI*t),spread*(.24*t+.76*t*t));
      }
      blade.computeVertexNormals();c.lay(groundCover,blade,x,-.05,z,0,i*2.39996);
    }
    arrange(scene,x,-.027,z,Math.floor(rand()*4),.193,1.631*scale,7);
  }
  for(let i=0;i<18;i++){
    const a=TAU*i/18; if(sin(a)<-.21)continue;
    c.lay(i%3?stone:m.stoneDark,new THREE.IcosahedronGeometry(1,1).scale(2.59,.829+rand()*1.19,2.23),
      48.5+8.32*sin(a),-.082,13.1+8.36*cos(a),0,a);
  }
  c.finish();

  // ---- Live water ---------------------------------------------------------
  // The stone basin and the lotus pool are simulated heightfields. Each body
  // owns a small Fluid grid whose deforming surface mesh replaces the old
  // static cylinder; world.update steps them, and reduced motion puts them
  // into the solver's calm mode (forcing off, surface settles flat).
  const BASIN_Y = 0.6385;
  const basinFluid = new Fluid(25, 25, {
    width: 1.34, depth: 1.34, shape: 'ellipse',
    waveSpeed: 0.33, damping: 0.75, calmDamping: 8, currentSpeed: 0, bankSpeed: 0, rimDamping: 1.8, rimStart: 0.74,
    sources: [
      // Two overlapping pulses where the bamboo spout pours into the basin.
      { ix: 12, iz: 18.3, amplitude: 0.22, radius: 0.055, omega: 7.2, phase: 0 },
      { ix: 12, iz: 18.3, amplitude: 0.077, radius: 0.09, omega: 3.4, phase: 1.1 },
    ],
  });
  const basin = createWaterBody({
    name: 'spring-basin', fluid: basinFluid, material: water, shape: 'disc',
    x: bx, y: BASIN_Y, z: bz, renderOrder: 2,
  });
  const POND = { x: 42.05, z: 15.496, rx: 3.077, rz: 4.991, y: 0.013 };
  const pondFluid = new Fluid(40, 64, {
    width: POND.rx * 2, depth: POND.rz * 2, shape: 'ellipse',
    waveSpeed: 0.62, damping: 0.5, calmDamping: 6, currentSpeed: 0.035, bankSpeed: 0.4, rimDamping: 1.4, rimStart: 0.72, orbitalGain: 0.35,
    sources: [
      // Overflow entering at the northern lip, plus two soft seeps downstream.
      { ix: 19.5, iz: 10, amplitude: 0.0352, radius: 0.62, omega: 1.9, phase: 0.3 },
      { ix: 25, iz: 26, amplitude: 0.0308, radius: 0.8, omega: 1.45, phase: 1.7 },
      { ix: 14, iz: 38, amplitude: 0.0264, radius: 0.55, omega: 2.4, phase: 4.1 },
    ],
  });
  const pond = createWaterBody({
    name: 'spring-pond', fluid: pondFluid, material: water, shape: 'disc',
    x: POND.x, y: POND.y, z: POND.z, renderOrder: 2,
  });
  g.add(basin.mesh, pond.mesh);
  const springWater: WaterBody[] = [basin, pond];
  // world.ts picks this list up after highlands() returns and steps all bodies.
  scene.userData.springWater = springWater;

  const warm=new THREE.PointLight('#ffbc71',29,11.5,2);
  warm.position.set(bx-.63,2.564,8.256);g.add(warm);
  restingPlace(scene,m,kit,lamps);
}
