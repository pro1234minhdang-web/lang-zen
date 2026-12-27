import { furnishZen } from './dining';
﻿import * as THREE from 'three';
import type { Joinery } from './joinery';
import { Carpenter, tiledSlope } from './exteriors';
import type { MaterialLibrary, TextureLibrary } from './assets';
import { signMaterial, createBlossomTree } from './architecture';
import type { SceneMaterials } from './architecture';
import type { LanternSystem } from './lanterns';

export interface QuanZen {
  group: THREE.Group;
  /** World position of the facade prompt anchor. */
  front: [number, number, number];
}

/**
 * Quán Zen — a timber gabled tea house at the north end of the
 * village lane. Exposed rafters, woven pendants, tea counters, inlay and
 * two blossom trees guarding the steps. Built from original procedural parts
 * in the Làng Zen palette.
 */
export function createQuanZen(
  m: MaterialLibrary,
  t: TextureLibrary,
  mats: SceneMaterials,
  lanterns: LanternSystem,
  kit:Joinery,
): QuanZen {
  const group = new THREE.Group();
  group.name = 'quan-zen';group.userData.building=true;
  group.position.set(0, 0, 45);
  const W = 12.6;
  const D = 7.6;
  const eaveY = 3.25;
  const ridgeY = 6.25;
  const frontZ = -D / 2;
  const c=new Carpenter(group);

  const timber = m.standard('quanTimber', {
    map: t.wood, normalMap: t.normalWood, normalScale: new THREE.Vector2(0.9, 0.9),
    color: '#8a5634',
    roughness: 0.78,
    emissive: '#2a1206',
    emissiveIntensity: 0.22,
  });
  const timberDark = m.standard('quanTimberDark', { map:t.wood,normalMap:t.normalWood,color:'#674e39', roughness: 0.82 });
  const timberWarm = m.standard('quanTimberWarm', {
    map: t.wood, normalMap: t.normalWood, normalScale: new THREE.Vector2(0.9, 0.9),
    color: '#ae906c',
    roughness: 0.76,
    emissive: '#341a08',
    emissiveIntensity: 0.25,
  });
  const stoneWall = m.standard('quanStone', { map:t.stone,normalMap:t.normalStone,color: '#9c8a78', roughness: 0.95 });
  const floorMat = m.standard('quanFloor', { map: t.wood, normalMap: t.normalWood, normalScale: new THREE.Vector2(0.9, 0.9), color: '#a99d98', roughness: 0.62 });
  const roofMat = m.standard('quanRoof', { map:t.roofTile,normalMap:t.normalRoof,side:THREE.DoubleSide,color:'#e4bb99', roughness: 0.86 });
  
  const screenMat = m.standard('quanWindow', {
    color: '#ffd58a',
    emissive: '#ffb04a',
    emissiveIntensity: 1.5,
    roughness: 0.4,
  });

  const add = (mesh: THREE.Mesh, x = 0, y = 0, z = 0, parent: THREE.Object3D = group): THREE.Mesh => {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  /* ------------------------------- Plinth + steps ------------------------------ */
  add(new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.36, D + 1.6), stoneWall), 0, 0.18, 0.2);
  add(new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 1.3), stoneWall), 0, 0.09, frontZ - 1.0);
  for(let i=0;i<29;i++){
    const pitch=D/29;
    for(let j=0;j<5;j++){
      const start=Math.max(-W/2,-W/2+j*W/4-(i%3)*.831);
      const stop=Math.min(W/2,-W/2+(j+1)*W/4-(i%3)*.831);
      if(stop-start>.01)c.timber((i*11+j)%7?floorMat:timberWarm,(start+stop)/2,.4,frontZ+(i+.5)*pitch,stop-start-.004,.08,pitch-.005,.009);
    }
  }
  for(let i=-4;i<=4;i++)c.timber(mats.stoneWarm,i*.523,.153,frontZ-1.107,.519,.057,1.082,.013);
  c.timber(timber,0,.4,frontZ,2.142,.082,.242,.013);
  // Forecourt paving in front of the steps.
  const court = new THREE.Mesh(new THREE.CircleGeometry(8.8, 56), stoneWall);
  court.rotation.x = -Math.PI / 2;
  court.position.set(0, 0.012, -4.3);
  court.receiveShadow = true;
  group.add(court);
  // Honed slabs on a mortar bed, with a staggered bond around the steps.
  for(let row=0;row<14;row++)for(let col=-10;col<=10;col++){
    const x=(col+.5*(row%2))*.813,z=-4.656-row*.522;
    if(Math.hypot(x,z+4.3)>8.36||x> -3.68&&x<4.44)continue;
    c.timber((row*5+col)%7?mats.stoneWarm:mats.stone,x,.014,z,.806,.04,.515,.01);
  }

  /* ---------------------------------- Walls ---------------------------------- */
  add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 2.95, 0.18), timberWarm), 0, 1.84, D / 2 - 0.18);
  for (const side of [-1, 1]) {
    // Pierced wooden screens allow views from the booths to the courtyard.
    const sx=side*6.18;
    c.timber(timberWarm,sx,.819,-1.667,.176,.893,4.26);
    c.timber(timberDark,sx,1.267,-1.667,.3,.099,4.31,.018);
    c.timber(timberDark,sx,3.07,-1.667,.29,.363,4.31);
    c.timber(timber,sx,3.344,0,.278,.313,D+.08);
    c.timber(timberDark,sx,3.221,0,.324,.113,D+.15);
    for(let j=-2;j<=2;j++)c.timber(timber,sx,2.088,-1.667+j*1.027,.181,1.697,.131);
    for(let j=-8;j<=8;j++)c.timber(timberDark,sx,2.088,-1.667+j*.256,.083,1.697,.046);
    for(const y of [1.63,2.54])c.timber(timber,sx,y,-1.667,.113,.063,4.209);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.95, 3.3), timberWarm), side * (W / 2 - 0.12), 1.84, 2.05);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.0, 0.3), timber), side * (W / 2 - 0.1), 1.86, 0.55);
  }

  // Gable triangles front and back.
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W / 2, 0);
  gableShape.lineTo(W / 2, 0);
  gableShape.lineTo(W / 2, .314);
  gableShape.lineTo(0, ridgeY - eaveY);
  gableShape.lineTo(-W / 2,.314);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape,{depth:.136,bevelEnabled:false});
  const frontGable = add(new THREE.Mesh(gableGeo, timberWarm), 0, eaveY, frontZ + 0.06);
  frontGable.rotation.y = Math.PI;
  add(new THREE.Mesh(gableGeo, timberWarm), 0, eaveY, D / 2 - 0.1);
  // Gable studs.
  for (const [gx, gh] of [
    [-3.1, 1.4],
    [3.1, 1.4],
    [-1.5, 2.3],
    [1.5, 2.3],
  ] as const) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.16, gh, 0.12), timberDark), gx, eaveY + gh / 2, frontZ - 0.04);
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, 0.34), timberDark), 0, eaveY - 0.05, frontZ);

  /* ------------------------------- Roof + rafters ------------------------------ */
  const halfSpan = W / 2 + 0.8;
  const rise = ridgeY - eaveY;
  const slope = Math.hypot(halfSpan, rise);
  const angle = Math.atan2(rise, halfSpan);
  const roofDepth = D + 2.2;
  const roofZ = -0.3;
  for (const side of [-1, 1]) {
    tiledSlope(c,roofMat,timberDark,0,ridgeY,roofZ,roofDepth,halfSpan,rise,side*Math.PI/2);
    for(const end of [-1,1]){
      if(side===1)kit.install(group,'Finial',0,ridgeY+.211,roofZ+end*roofDepth/2,.803,.785,.733,-end*Math.PI/2);
      const z=roofZ+end*(roofDepth/2+.04);
      c.timber(timberDark,side*halfSpan/2,ridgeY-rise/2-.052,z,slope+.07,.219,.155,.014,0,0,-side*angle);
      c.timber(mats.gold,side*halfSpan/2,ridgeY-rise/2-.052,z+end*.083,slope,.029,.018,0,0,0,-side*angle);
    }
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, roofDepth + 0.1), timberDark), 0, ridgeY + 0.14, roofZ);
  // Exposed rafter pairs.
  for (const rz of [frontZ - 0.4, frontZ + 1.5, frontZ + 3.5, D / 2 - 0.3]) {
    for (const side of [-1, 1]) {
      const rafter = add(
        new THREE.Mesh(new THREE.BoxGeometry(slope - 0.3, 0.16, 0.14), timberDark),
        (side * halfSpan) / 2,
        (ridgeY + (eaveY - 0.2)) / 2 - 0.17,
        rz,
      );
      rafter.rotation.z = -side * angle;
    }
  }

  /* ----------------------------- Front colonnade ----------------------------- */
  // Centered 1.80 × 2.55 m entry. The leaf pair swings at the same local
  // origin used by collision detection. The latticed bays are separate openings.
  kit.install(group,'Portal',0,.44,frontZ-.022,1.8/1.6,1,1,Math.PI,mats.woodRed);
  c.timber(timberDark,0,3.12,frontZ,1.8,.26,.196);
  for(const side of [-1,1]){
    c.timber(timberWarm,side*3.6,.813,frontZ,5.4,.902,.179);
    c.timber(timberDark,side*3.6,3.069,frontZ+.04,5.4,.279,.23);
    c.timber(timberDark,side*3.6,1.256,frontZ,5.413,.146,.423,.023);
    c.timber(mats.gold,side*3.6,1.264,frontZ-.214,5.413,.025,.014);
    c.timber(timber,side*1.041,2.091,frontZ,.282,1.825,.208);
    for(const xx of [2.331,4.803]){
      const x=side*xx;
      kit.install(group,'Window',x,2.126,frontZ-.06,1.47,1.47,1.14,Math.PI);
      for(const dx of [-1,1]){
        for(let j=0;j<4;j++)c.timber(timber,x+dx*(.71+j*.132),2.12,frontZ,.047,1.672,.093);
        for(const y of [1.697,2.539])c.timber(timber,x+dx*.935,y,frontZ,.514,.064,.132);
      }
      for(let j=-5;j<=5;j++)c.timber(j%3?timber:timberDark,x+j*.21,.802,frontZ-.091,.202,.727,.051,.009);
    }
  }
  const colX = [-6.05,-3.55,3.55,6.05];
  for (const x of colX) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.9, 0.28), timber), x, eaveY / 2 + 0.2, frontZ + 0.08);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.46), stoneWall), x, 0.47, frontZ + 0.08);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.42), timberDark), x, eaveY - 0.32, frontZ + 0.08);
  }
  for (const x of [-6.05, 0, 6.05]) {
    add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.9, 0.3), timber), x, eaveY / 2 + 0.2, D / 2 - 0.16);
  }

  /* ------------------------------ Plaque + window ----------------------------- */
  const plaqueW = 3.7;
  const plaqueH = plaqueW * 0.273;
  add(new THREE.Mesh(new THREE.BoxGeometry(plaqueW + 0.3, plaqueH + 0.24, 0.14), timberDark), 0, 4.12, frontZ - 0.16);
  const plaque = add(new THREE.Mesh(new THREE.PlaneGeometry(plaqueW, plaqueH), signMaterial(m, t, 'QUÁN ZEN', '#ffe2a0', '#5b2a17')), 0, 4.12, frontZ - 0.245);
  plaque.rotation.y = Math.PI;
  const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.1, 10, 40), timberDark), 0, 5.32, frontZ - 0.12);
  const windowPane = add(new THREE.Mesh(new THREE.CircleGeometry(0.6, 36), screenMat), 0, 5.32, frontZ - 0.13);
  windowPane.rotation.y = Math.PI;
  const crossV = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.06), timberDark), 0, 5.32, frontZ - 0.16);
  crossV.rotation.z = 0;
  add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.06), timberDark), 0, 5.32, frontZ - 0.16);
  void ring;

  const brass=m.standard('quanBrass',{color:'#dbad54',metalness:.77,roughness:.239,emissive:'#52300a',emissiveIntensity:.27});
  furnishZen(group,m,t,mats,timberDark,brass);

  // Hanging lanterns on the front posts join the instanced village lanterns.
  for (const lx of [-5.25, 5.25]) {
    c.timber(timberDark,lx,3.1,frontZ-.244,.082,.124,.699);
    c.timber(brass,lx,3.031,frontZ-.52,.028,.259,.028);
    lanterns.anchorAt(group, lx, eaveY - 0.35, frontZ - 0.52, { scale: 0.82, color: 'red' });
  }
  // Carved rafter tails, a pair of vertical tea plaques and brass porch rails.
  for(const side of [-1,1]){
    c.timber(timberDark,side*3.498,3.282,frontZ-.457,5.575,.138,.185,.016);
    c.timber(brass,side*3.498,3.308,frontZ-.563,5.516,.016,.042);
    for(let j=0;j<8;j++)c.timber(timberWarm,side*(1.12+j*.667),3.409,frontZ-.36,.115,.183,.815,.012);
    const x=side*1.159;
    c.timber(timberDark,x,2.061,frontZ-.285,.36,1.726,.123,.024);
    for(const dx of [-.149,.149])c.timber(brass,x+dx,2.061,frontZ-.349,.016,1.648,.012);
    const plaque=document.createElement('canvas');plaque.width=164;plaque.height=768;
    const g=plaque.getContext('2d')!;
    g.fillStyle='#19463d';g.fillRect(0,0,164,768);g.font='bold 88px Georgia';g.textAlign='center';g.fillStyle='#ffdf9a';
    const phrase=side===1?['Trà','thơm','đón','khách']:['Hương','sen','gọi','xuân'];
    phrase.forEach((l,i)=>g.fillText(l,82,139+i*168,154));
    const map=new THREE.CanvasTexture(plaque);map.anisotropy=4;map.colorSpace=THREE.SRGBColorSpace;
    const face=m.standard('cauDoi'+side,{map,emissiveMap:map,emissive:'#ffe6bd',emissiveIntensity:.5,roughness:.72});
    face.addEventListener('dispose',()=>map.dispose());
    c.lay(face,new THREE.PlaneGeometry(.273,1.641),x,2.061,frontZ-.351,0,Math.PI);
  }

  /* ------------------------- Blossom trees + warm light ------------------------ */
  for (const [tx, seed] of [
    [-4.55, 71],
    [4.55, 73],
  ] as const) {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.56, 16), mats.ceramicRed), tx, 0.28, frontZ - 0.85);
    add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 24), mats.gold), tx, 0.56, frontZ - 0.85).rotation.x = Math.PI / 2;
    const tree = createBlossomTree(
      { scale: 0.34, seed, palette: 'peach', blossomCount: 320, lanterns: true, lights: false },
      m,
      t,
      mats,
      lanterns,
    );
    tree.group.position.set(tx, 0.52, frontZ - 0.85);
    group.add(tree.group);
  }
  const inside = new THREE.PointLight('#ffe5ba', 27, 11, 2);
  inside.position.set(.15, 3.49, .56);
  group.add(inside);
  const porch = new THREE.PointLight('#ffe0b4', 17, 11, 2);
  porch.position.set(.41, 3.54, -5.956);
  group.add(porch);

  c.finish();
  return { group, front: [0, 1.9, 41.05] };
}
