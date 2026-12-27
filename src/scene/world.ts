import { twilight,moonDirection } from './skylight';
import { waterGarden } from './lotus';
import { riceFields } from './rice';
import { plumes } from './smoke';
import { diffuseLight } from './diffusion';
import { splash } from './reflections';
import { stoneKit, type ScanAssets } from './scans';
import { kilnDistrict,localBounce } from './kiln';
import { coveredBridge,landing } from './ferry';
import { mirrorLake } from './tarn';
import { mountainPass } from './pass';
import { glazed, leafLight } from './lookdev';
import { market,plots } from '../plan';
import { installDoors } from './doors';
import { walk } from './walks';
import { buildDistrict,districtPaths } from './district';
import { terrain } from './terrain';
import { survey,registerTrunk,landHeight } from '../land';
import { highlands } from './highlands';
import { rooms } from '../rooms';
import { constructionKit } from './joinery';
import { installSurfaces } from './surfaces';
import * as THREE from 'three';
import { addFestival } from './festival';
import { MaterialLibrary, TextureLibrary, mulberry32, rr } from './assets';
import {
  createSceneMaterials,
  createHouse,
  createCommunalHouse,
  createVillageGate,
  createStall,
  createBridge,
  createCayNeu,
  createBlossomTree,
  createVillager,
  createLampPost,
  createFlowerPot,
  createBench,
  createHaystack,
  createHitProxies,
} from './architecture';
import { arrange,plantBeds } from './botany';
import { meadow } from './meadow';
import { plantCanopies } from './arbor';
import { createQuanZen } from './quanZen';
import type {
  SceneMaterials,
  HouseOptions,
  GroveSpec,
  OrchardTreeSpec,
  VillagerOptions,
  HitProxy,
  AnimatedLanternPole,
} from './architecture';
import { LanternSystem } from './lanterns';
import type { LanternColor } from './lanterns';
import { createAtmosphere } from './atmosphere';
import type { Atmosphere } from './atmosphere';
import { Fluid } from './riverFluid';
import { createWaterBody } from './fluidMesh';
import type { WaterBody } from './fluidMesh';

export interface WorldOptions {
  scans: ScanAssets;
  lowPower: boolean;
  reducedMotion: boolean;
}

export interface World {
  scene: THREE.Scene;
  proxies: HitProxy[];
  atmosphere: Atmosphere;
  /** Named quest NPCs; rpg.ts drives their facing and markers. */
  npcs: { baTu: THREE.Group; coUt: THREE.Group; ongBay: THREE.Group };
  /** Live river surface in world coordinates (solver, deforming mesh, samplers). */
  riverFluid: WaterBody;
  /** Every solver-driven water body in the scene: the river, spring basin and pond. */
  waterBodies: WaterBody[];
  ripple(x:number,z:number,power?:number):boolean;
  update(time: number, dt: number): void;
  setReducedMotion(reduced: boolean): void;
  readonly residentsMoving:boolean;
  triggerFireworks(count?: number): void;
  setViewport(bufferHeight: number, fov: number, pixelRatio: number): void;
  dispose(): void;
}

interface Spinner {
  pivot: THREE.Object3D;
  speed: number;
  phase: number;
}

interface Flicker {
  light: THREE.PointLight;
  base: number;
  phase: number;
}

interface ReflectionPulse {
  material: THREE.MeshBasicMaterial;
  base: number;
  phase: number;
  speed: number;
}

export function createWorld(renderer: THREE.WebGLRenderer, options: WorldOptions): World {
  const { lowPower, reducedMotion } = options;
  const scene = new THREE.Scene();
  scene.name = 'lang-zen';
  scene.background = new THREE.Color('#070b24');
  scene.fog = new THREE.FogExp2('#2a1d4c', lowPower ? 0.0073 : 0.0068);

  const tex = new TextureLibrary(renderer.capabilities.getMaxAnisotropy());
  const sheets=installSurfaces(tex);
  rooms.length=0;
  const matsLib = new MaterialLibrary();
  const mats: SceneMaterials = createSceneMaterials(matsLib, tex);
  for(const ceramic of [mats.ceramicCream,mats.ceramicBlue,mats.ceramicRed]){
    Object.assign(ceramic,sheets[8]);
    ceramic.roughness=.254;
    ceramic.color.multiplyScalar(1.58);
    if(ceramic instanceof THREE.MeshPhysicalMaterial)glazed(ceramic);
  }
  for(const leaf of [mats.leafTree,mats.leafOrchard,mats.leafBanana,mats.leafBamboo,mats.lotusPad])leafLight(leaf);
  for(const woven of [mats.basket,mats.straw,mats.banhString]){
    Object.assign(woven,sheets[9]);
    woven.color.multiplyScalar(1.57);
  }
  for(const fruit of [mats.pomelo,mats.orange,mats.watermelon]){
    fruit.normalMap=sheets[1].normalMap;
    fruit.normalScale.set(.48,.48);
  }
  for(const cloth of [mats.clothCream,mats.clothRed,mats.envelopeRed,mats.banhGreen]){
    cloth.map=sheets[10].map;cloth.normalMap=sheets[10].normalMap;
  }
  const lanterns = new LanternSystem(tex,sheets[10].map);
  const floor=matsLib.standard('cement-tile',{...sheets[3],roughness:.57,vertexColors:true,emissiveMap:sheets[3].map,emissive:'#ffbd85',emissiveIntensity:.39});
  const kit=constructionKit(mats,floor,sheets[11],sheets[9]);
  const extraTextures: THREE.Texture[] = sheets.flatMap(s=>[s.map,s.normalMap]);

  /* ----------------------------- Environment ------------------------------ */

  const {texture:radiance,envTarget}=twilight(renderer,scene,lowPower);
  extraTextures.push(radiance);

  /* -------------------------------- Lights -------------------------------- */

  const hemi = new THREE.HemisphereLight('#7f93ea', '#3a2233', lowPower ? 0.96 : 0.82);
  scene.add(hemi);
  // Fade a single pooled interior bounce light as the visitor approaches a room.
  const roomLight=new THREE.PointLight('#ffcf92',0,6.7,2);
  roomLight.name='Lantern bounce';scene.add(roomLight);

  const key = new THREE.DirectionalLight('#bccaff', 1.55);
  key.name='Festival moon';
  key.position.copy(moonDirection).multiplyScalar(41);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  const shadowSize = lowPower ? 1024 : 2048;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.camera.left = -30;
  key.shadow.camera.right = 30;
  key.shadow.camera.top = 32;
  key.shadow.camera.bottom = -28;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 95;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.035;
  scene.add(key, key.target);

  const flickers: Flicker[] = [];
  const addGlowLight = (color: string, intensity: number, distance: number, x: number, y: number, z: number): void => {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.name="Đèn hội "+flickers.length;
    light.position.set(x, y, z);
    scene.add(light);
    flickers.push({ light, base: intensity, phase: flickers.length * 1.7 });
  };
  addGlowLight('#ffb35a', 49, 20, 0, 4.6, 4.6);
  addGlowLight('#ff9e4a', 64, 20, 0, 4.4, 14.5);
  addGlowLight('#ff8f4a', 52, 20, 0, 4.9, 25.4);
  addGlowLight('#ff9a55', 24, 15, -24.5, 5.25, 7.5);
  addGlowLight('#ffae5e', 58, 20, 0, 4.3, -9.0);
  addGlowLight('#ff9c5c', 46, 20, -31.5, 4.2, 6.5);

  /* -------------------------------- Ground -------------------------------- */

  Object.assign(mats.soil,sheets[5]);mats.soil.color.set("#8d7162");
  Object.assign(mats.earth,sheets[5]);
  const street=matsLib.standard('rough-stone',{...sheets[4],color:'#eee1d4',roughness:.81,vertexColors:true});
  /* --------------------------------- Canal -------------------------------- */

  // The river is a live heightfield, not a scrolling texture: a 28 x 140
  // solver grid spans the same 8.2 m x 96 m channel the old flat plane did.
  // `createWaterBody` positions the deforming surface at the rest level and
  // exposes world-space heights and velocities for anything floating on it.
  const RIVER_X = -24.5;
  const RIVER_Y = 0.085;
  const RIVER_Z = 2.0;
  // Explicit source amplitudes are tuned for this 8.2 m x 96 m channel: the
  // solver's built-in defaults are ten times stronger and would heap the
  // river up by ~20 cm. These four sources give gentle +/-3-4 cm swells
  // (RMS ~8 mm) that stay bounded over time. Measured in .scratch/water-tune3.mjs.
  const riverFluid = new Fluid(28, 140, {
    width: 8.2,
    depth: 96,
    waveSpeed: 1.55,
    damping: 0.17,
    currentSpeed: 0.34,
    bankSpeed: 0.12,
    edgeDamping: 1.2,
    sources: [
      { ix: 8.5, iz: 31, amplitude: 0.05, radius: 1.05, omega: 1.05, phase: 0.0 },
      { ix: 17.5, iz: 62, amplitude: 0.045, radius: 1.2, omega: 1.6, phase: 1.3 },
      { ix: 11.0, iz: 96, amplitude: 0.051, radius: 1.1, omega: 0.86, phase: 2.4 },
      { ix: 19.5, iz: 118, amplitude: 0.04, radius: 0.95, omega: 2.05, phase: 0.7 },
    ],
  });
  const river = createWaterBody({
    name: 'river',
    fluid: riverFluid,
    material: mats.water,
    shape: 'channel',
    x: RIVER_X,
    y: RIVER_Y,
    z: RIVER_Z,
    receiveShadow: true,
    renderOrder: 1,
  });
  river.setCalm(reducedMotion);
  scene.add(river.mesh);

  // The specular glints and the lotus gardens both follow the heightfield.
  const surfaceRiders: {object:THREE.Object3D;x:number;z:number;lift:number}[]=[];
  const lotusRng = mulberry32(4107);
  const reflectionGlowA = matsLib.basic('reflectionAmber', {
    map: tex.glow,
    color: '#ffb266',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const reflectionGlowB = matsLib.basic('reflectionEmber', {
    map: tex.glow,
    color: '#ff6a4c',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const reflections: ReflectionPulse[] = [
    { material: reflectionGlowA, base: 0.44, phase: 0.3, speed: 0.9 },
    { material: reflectionGlowB, base: 0.35, phase: 2.1, speed: 1.15 },
  ];
  const glintDefs: readonly [number, number, number, number, 'A' | 'B'][] = [
    [-25.9, 4.1, 1.0, 4.0, 'A'],
    [-24.6, 9.2, 1.2, 4.6, 'B'],
    [-26.8, 11.6, 0.9, 3.4, 'A'],
    [-22.5, 12.8, 1.0, 4.2, 'B'],
    [-25.4, 15.8, 1.3, 5.0, 'A'],
  ];
  for (const [x, z, w, h, kind] of glintDefs) {
    const glintGeo = new THREE.PlaneGeometry(w, h);
    glintGeo.rotateX(-Math.PI / 2);
    const glint = new THREE.Mesh(glintGeo, kind === 'A' ? reflectionGlowA : reflectionGlowB);
    glint.position.set(x, RIVER_Y + 0.033, z);
    glint.renderOrder = 2;
    scene.add(glint);
    surfaceRiders.push({ object: glint, x, z, lift: 0.033 });
  }

  const floatingCount = 14;
  const floatingPos = new Float32Array(floatingCount * 3);
  for (let i = 0; i < floatingCount; i++) {
    floatingPos[i * 3] = -24.5+(i%2?1:-1)*rr(lotusRng,.289,1.083);
    floatingPos[i * 3 + 1] = 0.22;
    floatingPos[i * 3 + 2] = 8.21+i*1.087+rr(lotusRng,-.214,.226);
  }
  const floatingGeo = new THREE.BufferGeometry();
  floatingGeo.setAttribute('position', new THREE.BufferAttribute(floatingPos, 3));
  const waterLanterns = new THREE.Points(
    floatingGeo,
    new THREE.PointsMaterial({
      map: tex.glow,
      color: '#ffb46b',
      size: 0.62,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  waterLanterns.renderOrder = 3;
  scene.add(waterLanterns);

  /* ---------------------------- Terraced paddies --------------------------- */

  riceFields(scene,mats,lowPower);

  scene.add(createHaystack(15.2, -6.2, 1.0, mats));
  scene.add(createHaystack(24.5, -27.6, 0.9, mats));
  scene.add(createHaystack(50.2, -10.4, 1.05, mats));

  /* ------------------------------ Vegetation ------------------------------- */

  const groves: GroveSpec[] = [
    { x: -15.6, z: 29.8, count: 6, scale: 0.95 },
    { x: 15.5, z: 30.0, count: 6, scale: 0.92 },
    { x: -15.2, z: 33.8, count: 6, scale: 1.0, gold: true },
    { x: 14.8, z: 35.3, count: 6, scale: 0.98 },
    { x: -31.6, z: -15, count: 7, scale: 0.9 },
    { x: -45.8, z: 21, count: 6, scale: 0.92, gold: true },
    { x: -19.4, z: 26.5, count: 5, scale: 0.85 },
    { x: -19.3, z: 35.5, count: 5, scale: 0.9 },
    { x: 19.0, z: 20, count: 6, scale: 0.95, gold: true },
    { x: 17.0, z: 34, count: 6, scale: 0.9 },
    { x: -9.2, z: -20.6, count: 7, scale: 1.0 },
    { x: 9.2, z: -20.6, count: 7, scale: 1.0, gold: true },
    { x: 22.5, z: 2.2, count: 5, scale: 0.85 },
  ];

  const orchardSpecs: OrchardTreeSpec[] = [
    { x: -17.6, z: -11.5, scale: 1.2 },
    { x: -17.3, z: -19, scale: 1.35 },
    { x: -17.8, z: -27.5, scale: 1.25 },
    { x: -17.5, z: -35, scale: 1.3 },
    { x: -17.8, z: 17.9, scale: 1.15 },
    { x: -17.4, z: 23, scale: 1.3 },
    { x: -17.7, z: 32, scale: 1.2 },
    { x: -34, z: -11, scale: 1.15 },
    { x: -32.2, z: -20, scale: 1.25 },
    { x: -45.8, z: 25, scale: 1.15 },
    { x: -44.1, z: 35.7, scale: 1.2 },
    // The old windbreak row at z ≈ -6 hid the terraces from the southern
    // overlook, so only two eastern sentinel trees remain.
    { x: 47.5, z: -4.2, scale: 1.2 },
    { x: 53.0, z: 1.6, scale: 1.25 },
    { x: 51.8, z: -11, scale: 1.3 },
    { x: 52.4, z: -20, scale: 1.4 },
    { x: 51.6, z: -30, scale: 1.25 },
    { x: 16, z: -44, scale: 1.3 },
    { x: 26, z: -44.5, scale: 1.2 },
    { x: 37, z: -44, scale: 1.35 },
    { x: 47, z: -45, scale: 1.3 },
    { x: 24, z: 8.3, scale: 1.2 },
    { x: 30, z: 9.5, scale: 1.3 },
    { x: 36, z: 4.5, scale: 1.2 },
    { x: 40, z: 12, scale: 1.35 },
    { x: 33, z: 19, scale: 1.3 },
    { x: 25, z: 22, scale: 1.15 },
    { x: 20, z: 38, scale: 1.35 },
    { x: 29, z: 35, scale: 1.3 },
    { x: 37, z: 31, scale: 1.35 },
    { x: -18.4, z: 41.6, scale: 1.2 },
    { x: -40.68, z: 39.51, scale: 1.25 },
  ];

  /* -------------------------------- Houses --------------------------------- */

  const houses: HouseOptions[] = [
    {
      ...plots[0],
      width: 7.6,
      depth: 5.0,
      height: 6.05,
      stories: 2,
      wall: mats.plasterCream,
      roof: mats.roofSlate,
      roofEdge: mats.roofEdge,
      sign: 'Tạp hóa Xuân',
      couplets: ['Xuân an khang', 'Tết sum vầy'],
      lanternColor: 'red',
      lanternScale: 0.68,
    },
    {
      ...plots[1],
      width: 7.6,
      depth: 5.0,
      height: 6.05,
      stories: 2,
      wall: mats.plasterRose,
      roof: mats.roofSlate,
      roofEdge: mats.roofEdge,
      sign: 'Trà & Bánh',
      couplets: ['An khang thịnh', 'Phúc lộc đầy'],
      lanternColor: 'gold',
      lanternScale: 0.68,
    },
    {
      ...plots[2],
      width: 6.2,
      depth: 5.0,
      height: 4.4,
      wall: mats.plasterGold,
      roof: mats.roofRed,
      roofEdge: mats.roofEdgeRed,
      sign: 'Nhà cổ Zen',
      couplets: ['Phúc lộc thọ', 'An khang xuân'],
      lanternColor: 'red',
      lanternScale: 0.64,
    },
    {
      ...plots[3],
      width: 6.2,
      depth: 5.0,
      height: 4.5,
      wall: mats.plasterPale,
      roof: mats.roofSlate,
      roofEdge: mats.roofEdge,
      sign: 'Hiệu sách Xuân',
      couplets: ['Văn chương tỏa', 'Đức hạnh bền'],
      lanternColor: 'gold',
      lanternScale: 0.64,
    },
    {
      ...plots[4],
      width: 7.4,
      depth: 5.0,
      height: 4.5,
      wall: mats.plasterRose,
      roof: mats.roofSlate,
      roofEdge: mats.roofEdge,
      sign: 'Bếp quê',
      couplets: ['Phúc lộc đầy', 'An khang thịnh'],
      lanternColor: 'red',
      lanternScale: 0.68,
    },
    {
      ...plots[5],
      width: 7.4,
      depth: 5.0,
      height: 4.6,
      wall: mats.plasterGold,
      roof: mats.roofRed,
      roofEdge: mats.roofEdgeRed,
      sign: 'Gốm Làng Zen',
      couplets: ['Xuân an khang', 'Tết sum vầy'],
      lanternColor: 'red',
      lanternScale: 0.68,
    },
    {
      ...plots[6],
      width: 6.6,
      depth: 5.0,
      height: 4.2,
      wall: mats.plasterCream,
      roof: mats.roofSlate,
      roofEdge: mats.roofEdge,
      sign: 'Vườn đào',
      lanternColor: 'red',
      lanternScale: 0.74,
      lanternCount: 4,
    },
    {
      ...plots[7],
      width: 6.0,
      depth: 4.8,
      height: 4.0,
      wall: mats.plasterGold,
      roof: mats.roofRed,
      roofEdge: mats.roofEdgeRed,
      sign: 'Trà chiều',
      couplets: ['An khang thịnh', 'Phúc lộc đầy'],
      lanternColor: 'gold',
      lanternScale: 0.7,
    },
    {
      ...plots[8],
      width: 6.2,
      depth: 4.8,
      height: 4.2,
      wall: mats.plasterCream,
      roof: mats.roofSlate,
      roofEdge: mats.roofEdge,
      sign: 'Nếp xưa',
      couplets: ['Xuân an khang', 'Tết sum vầy'],
      lanternColor: 'red',
      lanternScale: 0.66,
    },
    {
      ...plots[9],
      width: 6.2,
      depth: 4.8,
      height: 4.2,
      wall: mats.plasterGold,
      roof: mats.roofRed,
      roofEdge: mats.roofEdgeRed,
      sign: 'Lụa & Gốm',
      couplets: ['Phúc lộc đầy', 'An khang thịnh'],
      lanternColor: 'gold',
      lanternScale: 0.66,
    },
    {
      ...plots[10],width:6.66,depth:4.8,height:3.81,
      wall:mats.plasterCream,roof:mats.roofSlate,roofEdge:mats.roofEdgeRed,
      sign:'Nhà giữ lò',couplets:['Đất nở hoa','Lửa ấm nhà'],lanternColor:'gold',lanternScale:.59,
    },
  ];
  for (const house of houses) {
    scene.add(createHouse(house, matsLib, mats, tex, lanterns, kit));
  }
  scene.add(createCommunalHouse(matsLib, tex, mats, lanterns,kit));
  scene.add(createVillageGate(matsLib, tex, mats, lanterns));

  /* ------------------------------ Market lane ------------------------------ */

  const stalls = market;
  for (const stall of stalls) {
    scene.add(createStall({ ...stall, theme: stall.theme }, matsLib, tex, mats, lanterns));
  }

  scene.add(createBridge(mats, lanterns));
  const cayNeu: AnimatedLanternPole = createCayNeu(matsLib, tex, mats, lanterns);
  scene.add(cayNeu.group);

  /* ------------------------------ Hero apricot ------------------------------ */

  const planter = new THREE.Group();
  planter.position.set(0, 0, -0.4);
  const planterWall = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.42, 0.34, 40), mats.stoneWarm);
  planterWall.position.y = 0.17;
  planterWall.castShadow = true;
  planterWall.receiveShadow = true;
  planter.add(planterWall);
  const planterSoil = new THREE.Mesh(new THREE.CircleGeometry(2.08, 40), mats.soil);
  planterSoil.rotation.x = -Math.PI / 2;
  planterSoil.position.y = 0.345;
  planter.add(planterSoil);
  const planterRim = new THREE.Mesh(new THREE.TorusGeometry(2.31, 0.045, 8, 56), mats.gold);
  planterRim.rotation.x = Math.PI / 2;
  planterRim.position.y = 0.34;
  planter.add(planterRim);
  scene.add(planter);

  const heroTree = createBlossomTree(
    {
      scale: 1,
      seed: 11,
      palette: 'apricot',
      blossomCount: lowPower ? 1600 : 2600,
      lanterns: true,
      lights: true,
    },
    matsLib,
    tex,
    mats,
    lanterns,
  );
  heroTree.group.position.set(0, 0.3, -0.4);
  scene.add(heroTree.group);

  const peachTrees: readonly { x: number; z: number; scale: number; seed: number; y: number }[] = [
    { x: -41.74, z: -5.5, scale: 0.55, seed: 77, y: 0 },
    { x: 31, z: 0.1, scale: 0.53, seed: 73, y: 0 },
    { x: -30.4, z: -1.6, scale: 0.6, seed: 23, y: 0.0 },
    { x: -30.49, z: 11.3, scale: 0.56, seed: 29, y: 0.0 },
    { x: -8.6, z: 38.7, scale: 0.52, seed: 41, y: 0.0 },
    { x: 8.7, z: 37.0, scale: 0.48, seed: 43, y: 0.0 },
  ];
  /* ------------------------------ Street props ------------------------------ */

  const pots: readonly { x: number; z: number; color: '#f7c94b' | '#f28ca0' | '#f4ead4' }[] = [
    { x: -3.8, z: 9.7, color: '#f7c94b' },
    { x: 3.8, z: 9.9, color: '#f28ca0' },
    { x: -7.0, z: 4.5, color: '#f4ead4' },
    { x: 7.2, z: 4.0, color: '#f28ca0' },
    { x: -3.9, z: 25.2, color: '#f7c94b' },
    { x: 3.9, z: 25.2, color: '#f7c94b' },
    { x: -8.9, z: 18.7, color: '#f28ca0' },
    { x: 8.9, z: 18.7, color: '#f4ead4' },
    { x: -5.3, z: -6.5, color: '#f7c94b' },
    { x: 5.3, z: -6.5, color: '#f4ead4' },
  ];
  pots.forEach((pot, index) => {
    scene.add(createFlowerPot({ ...pot, seed: 70 + index, scale: 1.02 },mats));
    const kind=pot.color==='#f4ead4'?2:pot.color==='#f7c94b'?1:0;
    arrange(scene,pot.x,.413,pot.z,kind,.143,1.19,12);
  });

  scene.add(createBench(-7.58, .7, 1.73, mats));
  scene.add(createBench(7.32, .09, -1.69, mats));

  const lampPosts = [
    [-4.4, 8.8, 2.6, 'gold', 0.36, 1],
    
    [-4.4, 14.4, 2.6, 'gold', 0.36, 1],
    [-4.4, 23.8, 2.7, 'gold', 0.38, 1],
    [4.4, 23.8, 2.7, 'gold', 0.38, -1],
    [-6.4, -7.95, 2.9, 'gold', 0.5, 1],
    [6.4, -7.95, 2.9, 'gold', 0.5, -1],
    [15.2, -7.8, 2.6, 'gold', 0.4, 1],
    [14.9, -17.6, 2.6, 'gold', 0.4, 1],
    [14.6, -27.2, 2.6, 'gold', 0.4, 1],
  ] as const;
  for (const [x, z, height, color, scale, arm] of lampPosts) {
    scene.add(createLampPost(x, z, height, lanterns, mats, color as LanternColor, scale, arm));
  }

  // Bridge-entrance posts, rotated so their arms reach over the path.
  const bridgePostA = createLampPost(-19.25, 3.55, 2.6, lanterns, mats, 'gold', 0.38, 1);
  bridgePostA.rotation.y = -Math.PI / 2;
  const bridgePostB = createLampPost(-19.25, 8.45, 2.6, lanterns, mats, 'gold', 0.38, 1);
  bridgePostB.rotation.y = Math.PI / 2;
  scene.add(bridgePostA, bridgePostB);

  // The oversized "Tết" lantern that marks the market lane.
  scene.add(createLampPost(4.35, 9.1, 3.65, lanterns, mats, 'red', 1.0, -1));
  /* --------------------------- Lantern strings ----------------------------- */

  for (const [z, yEnds, sag] of [
    [9.1, 5.7, 0.86],
    [14.6, 5.62, 0.8],
    [23.4, 5.72, 0.88],
  ] as const) {
    const half = 7.6;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      points.push(new THREE.Vector3(THREE.MathUtils.lerp(-half, half, t), yEnds - sag * 4 * t * (1 - t), z));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.022, 4, false), mats.woodDark);
    scene.add(wire);
    const fractions = [0.14, 0.28, 0.42, 0.58, 0.72, 0.86];
    fractions.forEach((t, i) => {
      const point = curve.getPoint(t);
      lanterns.anchorAt(scene, point.x, point.y - 0.02, point.z, {
        scale: 0.38 + (i % 2) * 0.035,
        color: (i % 3 === 0 ? 'gold' : 'red') as LanternColor,
        glow: true,
      });
    });

    for (const side of [-1, 1]) {
      const pole = new THREE.Group();
      pole.position.set(side * half, 0, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 6.1, 7), mats.woodDark);
      post.position.y = 3.05;
      post.castShadow = true;
      pole.add(post);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.26, 8), mats.stoneDark);
      base.position.y = 0.13;
      pole.add(base);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), mats.gold);
      finial.position.y = 6.16;
      pole.add(finial);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 6, 12), mats.gold);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = yEnds - 0.02;
      pole.add(collar);
      scene.add(pole);
    }
  }

  /* -------------------------------- Villagers ------------------------------- */

  const spinners: Spinner[] = [];
  const residents: ReturnType<typeof walk>[] = [];
  const addVillager = (opts: VillagerOptions) => {
    const villager=createVillager(opts, matsLib, tex, mats, lanterns);
    scene.add(villager.group);
    villager.group.userData.greet=villager.greet;
    if(villager.starPivot)spinners.push({pivot:villager.starPivot,speed:1.1+spinners.length*.17,phase:spinners.length*1.9});
    residents.push(walk(villager,opts.seed!));
    return villager.group;
  };
  const baTu = addVillager({ robe: '#a63a2e', pants: '#5c1f1a', hat: false, female: true, longRobe: true, handLantern: true, facing: 0.67, seed: 5 });
  const coUt = addVillager({ robe: '#2f7f86', pants: '#1f3f4a', hat: false, female: true, longRobe: true, bag: true, facing: 1.65, seed: 41 });
  const ongBay = addVillager({ robe: '#3d4f80', pants: '#20263a', hat: true, beard: true, greyHair: true, facing: 2.21, seed: 42 });
  addVillager({ robe: '#f0b62e', pants: '#7c3f2c', hat: false, child: true, star: true, facing: 0, seed: 13, });
  addVillager({ robe: '#e6603f', pants: '#3a3246', hat: false, child: true, star: true, facing: 0.3, seed: 17 });
  addVillager({ robe: '#e9c46a', pants: '#7b4a2c', hat: false, child: true, handLantern: true, facing: -0.5, seed: 19 });
  addVillager({ robe: '#2f6d7a', pants: '#2a2a3a', hat: true, facing: Math.PI / 2, seed: 21 });
  addVillager({ robe: '#c53a44', pants: '#5a1c24', hat: false, female: true, longRobe: true, facing: -Math.PI / 2, seed: 22 });
  addVillager({ robe: '#7e4b8f', pants: '#30243c', hat: false, female: true, longRobe: true, facing: Math.PI / 2, seed: 23 });
  addVillager({ robe: '#3a7a5c', pants: '#22303a', hat: true, facing: -Math.PI / 2, seed: 24 });
  addVillager({ robe: '#f1d7a3', pants: '#7a3d3a', hat: false, female: true, longRobe: true, facing: -Math.PI / 2, seed: 25 });
  addVillager({ robe: '#8a5a3c', pants: '#2d2b38', hat: true, facing: Math.PI / 2, seed: 26 });
  addVillager({ robe: '#a52331', pants: '#57161d', hat: false, female: true, longRobe: true, facing: -Math.PI / 2, seed: 27 });
  addVillager({ robe: '#e8b12d', pants: '#4a3a5a', hat: false, child: true, handLantern: true, facing: Math.PI / 2, seed: 28 });
  addVillager({ robe: '#d9a23a', pants: '#8a5a1f', hat: false, female: true, longRobe: true, seed: 61 });
  addVillager({ robe: '#345d86', pants: '#262b3d', hat: true, seed: 62 });
  addVillager({ robe: '#8f3a56', pants: '#3b2438', hat: false, female: true, longRobe: true, seed: 63 });
  addVillager({ robe: '#3f7d63', pants: '#252f3b', hat: true, seed: 64 });
  addVillager({ robe: '#d9793b', pants: '#4b2b24', hat: false, child: true, handLantern: true, seed: 65 });
  addVillager({ robe: '#5d4c8f', pants: '#2a2540', hat: false, female: true, longRobe: true, bag: true, seed: 66 });
  addVillager({ robe: '#b3483c', pants: '#4a2420', hat: false, female: true, longRobe: true, seed: 67 });
  addVillager({ robe: '#2f6a7d', pants: '#202b38', hat: true, seed: 68 });
  addVillager({ robe: '#3b6ea5', pants: '#1f2f4f', hat: false, female: true, longRobe: true, handLantern: true, facing: Math.PI / 2, seed: 31 });
  addVillager({ robe: '#7b5136', pants: '#2c2a36', hat: true, facing: -Math.PI / 2, seed: 32 });
  addVillager({ robe: '#8a6a3f', pants: '#3b3226', hat: true, handLantern: true, facing: 2.05, seed: 33 });

  /* ---------------------------- Hit-test proxies ---------------------------- */

  const hitProxies = createHitProxies();
  scene.add(hitProxies.group);

  // Quán Zen tea house at the north end of the lane, beyond the village gate.
  scene.add(createQuanZen(matsLib, tex, mats, lanterns,kit).group);
  rooms.push({seed:21,sign:'Quán Zen',width:12.6,height:4.8,depth:7.6,x:0,z:45,rotationY:Math.PI,
    doorWidth:1.8,doorHeight:2.99,wall:mats.wood,roof:mats.roofRed,roofEdge:mats.roofEdge});
  const doors=installDoors(scene,mats);
  survey(districtPaths(),lampPosts,pots);
  for (const spec of peachTrees) {
    const tree = createBlossomTree(
      {
        scale: spec.scale,
        seed: spec.seed,
        palette: 'peach',
        blossomCount: 460,
        lanterns: false,
        lights: false,
      },
      matsLib,
      tex,
      mats,
      lanterns,
    );
    tree.group.position.set(spec.x, landHeight(spec.x,spec.z), spec.z);
    registerTrunk(spec.x,spec.z,.49*spec.scale,"Đào");
    scene.add(tree.group);
  }

  buildDistrict(scene,mats,street);

  /* ------------------------------- Atmosphere ------------------------------- */

  const atmosphere = createAtmosphere(scene, tex, { lowPower, reducedMotion, radiance,
    crown:heroTree.tips.map(tip=>tip.clone().add(heroTree.group.position)) });

  // Every lantern anchor in the village now resolves into one instanced build.
  // The river handle is essential: with it, each lotus lantern is a buoyant
  // body riding the solved surface and drifting with its current. Without it,
  // addFestival falls back to the old decorative sine bob.
  const festival = addFestival(scene, mats, matsLib, tex, lanterns, houses, floatingPos, river);
  const stone=stoneKit(scene,options.scans,lowPower);
  terrain(scene,mats,stone,lowPower);
  plantCanopies(scene,orchardSpecs,groves,lowPower);
  meadow(scene,lowPower);
  highlands(scene,mats,kit,lanterns,sheets,stone);
  plantBeds(scene);
  const pottery=kilnDistrict(scene,mats,lanterns,stone);
  const smoke=plumes(scene,lowPower);
  scene.userData.plumes=smoke;
  scene.userData.pool=localBounce(scene);
  coveredBridge(scene,mats,stone,lanterns);
  const ferry=landing(scene,mats,stone,lanterns,river);
  const bell=mountainPass(scene,mats,lanterns,stone);
  mirrorLake(scene,mats,stone,lanterns);
  stone.build();
  // springGarden registers its basin and pond solvers on the scene; pick them
  // up here so the single world update loop steps every water body.
  const springBodies = (scene.userData.springWater as WaterBody[] | undefined) ?? [];
  const waterBodies: WaterBody[] = [river, ...springBodies];
  for(const body of springBodies)body.setCalm(reducedMotion);
  waterGarden(scene,waterBodies,lowPower);
  kit.build(scene);
  const diffusion=diffuseLight(scene);
  scene.userData.dermalMaterials=diffusion.count;
  festival(0);
  lanterns.build(scene);
  scene.updateMatrixWorld(true);

  /* --------------------------------- Runtime -------------------------------- */

  let motionReduced = reducedMotion;
  let villageTime = 0;
  const windClocks = new Set<{ value: number }>();
  scene.traverse(node => {
    if (node instanceof THREE.Mesh && node.material.userData?.windClock) windClocks.add(node.material.userData.windClock);
  });

  // Game time drives every wind, water, particle and character effect. Camera
  // comfort can be independent, and time spent paused must not change phase.
  const update = (_elapsed: number, dt: number): void => {
    const advance=motionReduced?0:dt;
    villageTime+=advance;
    const time=villageTime;
    atmosphere.update(time,advance);
    // Advance every simulated water surface before anything samples it.
    for (const body of waterBodies) body.step(dt);
    for (const rider of surfaceRiders)rider.object.position.y=river.heightAt(rider.x,rider.z)+rider.lift;
    ferry(time);
    smoke.update(time,pottery(time));
    if(bell.userData.strike){
      bell.userData.age=0;bell.userData.strike=false;
    }
    const age=bell.userData.age=(bell.userData.age??60)+advance;
    bell.rotation.z=motionReduced?0:Math.sin(age*3.91)*Math.exp(-age*.83)*.194;
    cayNeu.update(time);
    for (const clock of windClocks) clock.value = time;
    for (const spinner of spinners) {
      spinner.pivot.rotation.y = time * spinner.speed + spinner.phase;
    }
    doors(dt,motionReduced);
    for(const step of residents)step(time,dt,motionReduced);
    lanterns.update(time);
    festival(time, dt);
    floatingGeo.attributes.position.needsUpdate = true;
    if (mats.water.bumpMap) {
      mats.water.bumpMap.offset.y = (time * 0.035) % 1;
      mats.water.bumpMap.offset.x = Math.sin(time * 0.11) * 0.035;
    }
    for (const pulse of reflections) {
      pulse.material.opacity = pulse.base * (0.78 + 0.22 * Math.sin(time * pulse.speed + pulse.phase));
    }
    for (const flicker of flickers) {
      flicker.light.intensity =
        flicker.base * (1 + 0.055 * Math.sin(time * 3.3 + flicker.phase) + 0.03 * Math.sin(time * 8.1 + flicker.phase * 2.1));
    }

  };

  const setReducedMotion = (value: boolean): void => {
    if(motionReduced===value)return;
    motionReduced = value;
    atmosphere.setReducedMotion(value);
    for (const body of waterBodies) body.setCalm(value);
  };

  const triggerFireworks = (count = 2): void => {
    atmosphere.triggerFireworks(count);
  };

  const setViewport = (bufferHeight: number, fov: number, pixelRatio: number): void => {
    atmosphere.setViewport(bufferHeight, fov, pixelRatio);
  };

  const dispose = (): void => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if(mesh instanceof THREE.SkinnedMesh&&mesh.userData.fingerRig)mesh.skeleton.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((item) => materials.add(item));
      else if (material) materials.add(material);
    });
    diffusion.dispose();
    smoke.dispose();
    stone.dispose();
    atmosphere.dispose();
    geometries.forEach((item) => item.dispose());
    materials.forEach((item) => item.dispose());
    extraTextures.forEach((item) => item.dispose());
    extraTextures.length = 0;
    tex.dispose();
    matsLib.dispose();
    envTarget.dispose();
    scene.environment = null;
    scene.clear();
  };

  return {
    scene,
    proxies: hitProxies.proxies,
    atmosphere,
    npcs: { baTu, coUt, ongBay },
    riverFluid: river,
    waterBodies,
    ripple(x,z,power=.133){
      return !motionReduced&&waterBodies.some(b=>splash(b,x,z,power));
    },
    update,
    get residentsMoving(){return !motionReduced},
    setReducedMotion,
    triggerFireworks,
    setViewport,
    dispose,
  };
}
