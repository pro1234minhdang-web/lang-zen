import { weatheredBark,rootFlare,curledBranch } from './apricot';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { flowerSpurs,sprigs } from './trees';
import { Herbarium,radial as radialDir,up as skyward } from './botanicalMesh';
import { goods } from './produce';
import { groveBark } from './gardenAssets';
import { courses } from './surfaces';
import { Carpenter,endGable,elevations,frontage } from './exteriors';
import { parts, type Joinery } from './joinery';
﻿import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  MaterialLibrary,
  TextureLibrary,
  TAU,
  mulberry32,
  pickOne,
  rr,
} from './assets';
import type { Rng } from './assets';
import { LanternColor, LanternSystem } from './lanterns';

/* -------------------------------------------------------------------------- */
/*  Shared materials                                                          */
/* -------------------------------------------------------------------------- */

export interface SceneMaterials {
  ground: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  stoneWarm: THREE.MeshStandardMaterial;
  plasterGold: THREE.MeshStandardMaterial;
  plasterCream: THREE.MeshStandardMaterial;
  plasterRose: THREE.MeshStandardMaterial;
  plasterPale: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  woodRed: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  roofRed: THREE.MeshStandardMaterial;
  roofDeep: THREE.MeshStandardMaterial;
  roofEdge: THREE.MeshStandardMaterial;
  roofEdgeRed: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  goldBright: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  bambooPole: THREE.MeshStandardMaterial;
  leafBamboo: THREE.MeshStandardMaterial;
  leafTree: THREE.MeshStandardMaterial;
  leafOrchard: THREE.MeshStandardMaterial;
  leafBanana: THREE.MeshStandardMaterial;
  straw: THREE.MeshStandardMaterial;
  earth: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  basket: THREE.MeshStandardMaterial;
  ceramicBlue: THREE.MeshStandardMaterial;
  ceramicCream: THREE.MeshStandardMaterial;
  ceramicRed: THREE.MeshStandardMaterial;
  clothRed: THREE.MeshStandardMaterial;
  clothCream: THREE.MeshStandardMaterial;
  banhGreen: THREE.MeshStandardMaterial;
  banhString: THREE.MeshStandardMaterial;
  envelopeRed: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  paddyGold: THREE.MeshStandardMaterial;
  paddyGreen: THREE.MeshStandardMaterial;
  lotusPad: THREE.MeshStandardMaterial;
  lotusPink: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  starGlow: THREE.MeshStandardMaterial;
  panGold: THREE.MeshStandardMaterial;
  peachPuff: THREE.MeshStandardMaterial;
  peachPuffPale: THREE.MeshStandardMaterial;
  watermelon: THREE.MeshStandardMaterial;
  orange: THREE.MeshStandardMaterial;
  pomelo: THREE.MeshStandardMaterial;
  riceGold: THREE.MeshStandardMaterial;
  riceGreen: THREE.MeshStandardMaterial;
}

/**
 * Injects a light, vertex-shader wind into a material. Leaf instances sway
 * in place (the displacement happens before the instance matrix is applied),
 * so the trunk stays planted while the canopy breathes.
 */
export function addWind(mat: THREE.MeshStandardMaterial, strength: number, speed: number): void {
  const clock = mat.userData.windClock ??= { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float wPh = position.x * 1.7 + position.y * 2.3 + position.z * 1.1;
          #ifdef USE_INSTANCING
            wPh += dot(instanceMatrix[3].xz, vec2(0.47, 0.28));
          #endif
          float wGust = 0.62 + 0.38 * sin(uWindTime * 0.37 + wPh * 0.31);
          #ifdef RICE_BLADE
            wGust *= smoothstep(0., 0.55, position.y);
          #endif
          transformed.x += sin(uWindTime * ${speed.toFixed(2)} + wPh) * ${strength.toFixed(3)} * wGust;
          transformed.z += cos(uWindTime * ${(speed * 0.83).toFixed(2)} + wPh * 1.3) * ${(strength * 0.7).toFixed(3)} * wGust;
          transformed.y += sin(uWindTime * ${(speed * 0.6).toFixed(2)} + wPh * 0.7) * ${(strength * 0.35).toFixed(3)} * wGust;
        }`,
      );
    mat.userData.windShader = shader;
  };
  mat.customProgramCacheKey = () => `wind-${strength}-${speed}`;
}

export function createSceneMaterials(m: MaterialLibrary, t: TextureLibrary): SceneMaterials {
  const std = (key: string, params: THREE.MeshStandardMaterialParameters) => m.standard(key, params);
  const created: SceneMaterials = {
    ground: std('ground', { map: t.ground, normalMap: t.normalGround, normalScale: new THREE.Vector2(0.22, 0.22), color: '#ebeac6', emissive: '#11261d', emissiveIntensity: 0.47, roughness: 1 }),
    stone: std('stone', { map: t.stone, normalMap: t.normalStone, normalScale: new THREE.Vector2(1.15, 1.15), color: '#d7cdca', roughness: 0.92 }),
    stoneDark: std('stoneDark', { map: t.stone, normalMap: t.normalStone, normalScale: new THREE.Vector2(1.15, 1.15), color: '#978e9a', roughness: 0.92 }),
    stoneWarm: std('stoneWarm', { map: t.stone, normalMap: t.normalStone, normalScale: new THREE.Vector2(1.15, 1.15), color: '#c7af99', roughness: 0.9 }),
    plasterGold: std('plasterGold', { map: t.plaster, normalMap: t.normalPlaster, normalScale: new THREE.Vector2(0.55, 0.55), color: '#e2a84f', roughness: 0.95 }),
    plasterCream: std('plasterCream', { map: t.plaster, normalMap: t.normalPlaster, normalScale: new THREE.Vector2(0.55, 0.55), color: '#d7bc91', roughness: 0.95 }),
    plasterRose: std('plasterRose', { map: t.plaster, normalMap: t.normalPlaster, normalScale: new THREE.Vector2(0.55, 0.55), color: '#c17c61', roughness: 0.95 }),
    plasterPale: std('plasterPale', { map: t.plaster, normalMap: t.normalPlaster, normalScale: new THREE.Vector2(0.55, 0.55), color: '#dbc9a9', roughness: 0.95 }),
    wood: std('wood', { map: t.wood, normalMap: t.normalWood, normalScale: new THREE.Vector2(0.95, 0.95), color: '#d1b79c', roughness: 0.86 }),
    woodDark: std('woodDark', { map: t.wood, normalMap: t.normalWood, normalScale: new THREE.Vector2(0.95, 0.95), color: '#927059', roughness: 0.88 }),
    woodRed: std('woodRed', { map: t.wood, normalMap: t.normalWood, normalScale: new THREE.Vector2(0.95, 0.95), color: '#c0583c', roughness: 0.72 }),
    roofSlate: std('roofSlate', { map: t.roofTile, normalMap: t.normalRoof, normalScale: new THREE.Vector2(1.2, 1.2), color: '#749bc9', roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide }),
    roofRed: std('roofRed', { map: t.roofTile, normalMap: t.normalRoof, normalScale: new THREE.Vector2(1.2, 1.2), color: '#e2b49d', roughness: 0.72, side: THREE.DoubleSide }),
    roofDeep: std('roofDeep', { map: t.roofTile, normalMap: t.normalRoof, normalScale: new THREE.Vector2(1.2, 1.2), color: '#55769d', roughness: 0.58, metalness: 0.1, side: THREE.DoubleSide }),
    roofEdge: std('roofEdge', { color: '#172738', roughness: 0.62, metalness: 0.12, side: THREE.DoubleSide }),
    roofEdgeRed: std('roofEdgeRed', { color: '#4d1d1a', roughness: 0.64, side: THREE.DoubleSide }),
    gold: std('gold', {
      color: '#e7b653',
      metalness: 0.78,
      roughness: 0.28,
      emissive: '#5b320b',
      emissiveIntensity: 0.36,
    }),
    goldBright: std('goldBright', {
      color: '#ffd46f',
      metalness: 0.55,
      roughness: 0.3,
      emissive: '#e58c18',
      emissiveIntensity: 0.85,
    }),
    bark: weatheredBark(m),
    bambooPole: std('bambooPole', {
      color: '#a2a05e',
      roughness: 0.72,
      emissive: '#24280c',
      emissiveIntensity: 0.2,
    }),
    leafBamboo: std('leafBamboo', {
      color: '#3a6d51',
      roughness: 0.84,
      side: THREE.DoubleSide,
      emissive: '#102b20',
      emissiveIntensity: 0.32,
    }),
    leafTree: std('leafTree', {
      color: '#3f7a60',
      roughness: 0.92,
      emissive: '#12382b',
      emissiveIntensity: 0.42,
    }),
    // White bases so InstancedMesh instanceColor carries the full leaf palette.
    leafOrchard: std('leafOrchard', {
      vertexColors:true, side:THREE.DoubleSide,
      color: '#ffffff',
      roughness: 0.9,
      emissive: '#102a1e',
      emissiveIntensity: 0.34,
    }),
    leafBanana: std('leafBanana', {
      color: '#ffffff',
      roughness: 0.78,
      emissive: '#12290f',
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide,
    }),
    straw: std('straw', {
      color: '#d5aa5e',
      roughness: 0.88,
      emissive: '#5b3a12',
      emissiveIntensity: 0.16,
    }),
    earth: std('earth', { color: '#7d5f45', roughness: 0.98 }),
    soil: std('soil', { color: '#3c2d27', roughness: 1 }),
    basket: std('basket', { color: '#9b6f43', roughness: 0.92, side: THREE.DoubleSide }),
    ceramicBlue: m.physical('ceramicBlue', { color: '#3c7291', roughness: 0.32, metalness: 0.1 }),
    ceramicCream: m.physical('ceramicCream', { color: '#d9c39a', roughness: 0.38 }),
    ceramicRed: m.physical('ceramicRed', { color: '#922c22', roughness: 0.32, metalness: 0.12 }),
    clothRed: std('clothRed', {
      color: '#9e1c20',
      roughness: 0.92,
      emissive: '#39080b',
      emissiveIntensity: 0.28,
    }),
    clothCream: std('clothCream', { color: '#e7d2ad', roughness: 0.94 }),
    banhGreen: std('banhGreen', {
      color: '#2e6039',
      roughness: 0.56,
      emissive: '#0d2213',
      emissiveIntensity: 0.25,
    }),
    banhString: std('banhString', { color: '#d2aa69', roughness: 0.82 }),
    envelopeRed: std('envelopeRed', {
      color: '#cf2a22',
      roughness: 0.48,
      emissive: '#70110d',
      emissiveIntensity: 0.4,
    }),
    water: m.physical('water', {
      color: '#173856',
      roughness: 0.16,
      metalness: 0.36,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      emissive: '#071c35',
      emissiveIntensity: 0.58,
      bumpMap: t.waterRipple,
      bumpScale: 0.08,
      transparent: true,
      opacity: 0.95,
      envMapIntensity: 1.25,
    }),
    windowGlow: std('windowGlow', {
      map: t.window,
      emissiveMap: t.window,
      emissive: '#ffbf6d',
      emissiveIntensity: 1.42,
      color: '#fff2d6',
      roughness: 0.58,
    }),
    paddyGold: std('paddyGold', {
      map: t.paddyGold, normalMap: t.normalPaddy, normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      emissive: '#67562b',
      emissiveIntensity: 0.147,
      color: '#9c956c',
    }),
    paddyGreen: std('paddyGreen', {
      map: t.paddyGreen, normalMap: t.normalPaddy, normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      emissive: '#2b3b1c',
      emissiveIntensity: 0.126,
      color: '#72724f',
    }),
    lotusPad: std('lotusPad', { color: '#26634d', roughness: 0.7, side: THREE.DoubleSide, emissive: '#0a2d21', emissiveIntensity: 0.22 }),
    lotusPink: std('lotusPink', {
      color: '#ff9bac',
      roughness: 0.62,
      emissive: '#bd3658',
      emissiveIntensity: 0.42,
      side: THREE.DoubleSide,
    }),
    skin: std('skin', { color: '#e2a877', roughness: 0.84, emissive: '#4b2a16', emissiveIntensity: 0.14 }),
    hair: std('hair', { color: '#21171a', roughness: 0.78 }),
    starGlow: std('starGlow', {
      color: '#ffd35e',
      roughness: 0.5,
      emissive: '#ffb42e',
      emissiveIntensity: 1.8,
      side: THREE.DoubleSide,
    }),
    panGold: std('panGold', {
      color: '#ffcf5c',
      metalness: 0.72,
      roughness: 0.3,
      emissive: '#b26812',
      emissiveIntensity: 0.55,
    }),
    peachPuff: std('peachPuff', {
      color: '#ff8fa9',
      roughness: 0.76,
      emissive: '#a22d50',
      emissiveIntensity: 0.32,
    }),
    peachPuffPale: std('peachPuffPale', {
      color: '#ffd0da',
      roughness: 0.76,
      emissive: '#c76078',
      emissiveIntensity: 0.3,
    }),
    watermelon: std('watermelon', {
      color: '#2e6d43',
      roughness: 0.5,
      emissive: '#0d2616',
      emissiveIntensity: 0.22,
    }),
    orange: std('orange', {
      color: '#ef9d2e',
      roughness: 0.58,
      emissive: '#7d3d0b',
      emissiveIntensity: 0.28,
    }),
    pomelo: std('pomelo', {
      color: '#c9bd4e',
      roughness: 0.58,
      emissive: '#56470f',
      emissiveIntensity: 0.24,
    }),
    riceGold: std('riceGold', {
      color: '#ffda77',
      roughness: 0.88,
      side: THREE.DoubleSide,
      emissive: '#9a6710',
      emissiveIntensity: 0.38,
    }),
    riceGreen: std('riceGreen', {
      color: '#a2bd63',
      roughness: 0.88,
      side: THREE.DoubleSide,
      emissive: '#3e5515',
      emissiveIntensity: 0.3,
    }),
  };
  // Living wind on everything leafy: orchard canopies, forest rim, bamboo,
  // broadleaf trees and the lotus pads on the pond.
  addWind(created.leafOrchard, 0.065, 1.3);
  addWind(created.leafBanana, 0.05, 1.15);
  addWind(created.leafBamboo, 0.045, 1.5);
  addWind(created.leafTree, 0.05, 1.25);
  addWind(created.lotusPad, 0.02, 0.9);
  return created;
}

export function signMaterial(m: MaterialLibrary, t: TextureLibrary, text: string, fg = '#f8d98e', bg = '#1e0c13'): THREE.MeshStandardMaterial {
  return m.standard(`sign|${text}|${fg}|${bg}`, {
    map: t.sign(text, { fg, bg }),
    emissiveMap: t.sign(text, { fg, bg }),
    emissive: '#ffe1a0',
    emissiveIntensity: 0.34,
    roughness: 0.56,
    metalness: 0.05,
  });
}

function coupletMaterial(m: MaterialLibrary, t: TextureLibrary, text: string): THREE.MeshStandardMaterial {
  return m.standard(`couplet|${text}`, {
    map: t.couplet(text),
    emissiveMap: t.couplet(text),
    emissive: '#ffdca0',
    emissiveIntensity: 0.28,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
}

/* -------------------------------------------------------------------------- */
/*  Geometry helpers                                                          */
/* -------------------------------------------------------------------------- */

const UP = new THREE.Vector3(0, 1, 0);

function cylinderMatrix(start: THREE.Vector3, end: THREE.Vector3): THREE.Matrix4 {
  const midpoint = start.clone().add(end).multiplyScalar(0.5);
  const direction = end.clone().sub(start);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize());
  // The cylinder is already built at its true length, so the matrix only
  // needs to rotate and translate it — scaling Y here would square the length.
  return new THREE.Matrix4().compose(midpoint, quaternion, new THREE.Vector3(1, 1, 1));
}

function createSegmentGeometry(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 7,
): THREE.BufferGeometry {
  const length = start.distanceTo(end);
  const geometry = new THREE.CylinderGeometry(radiusEnd, radiusStart, length, radialSegments, 1, false);
  geometry.applyMatrix4(cylinderMatrix(start, end));
  return geometry;
}

export interface HipRoofGeometry {
  geometry: THREE.BufferGeometry;
  ridgeHalf: number;
}

export function createHipRoofGeometry(
  width: number,
  depth: number,
  rise: number,
  overhang: number,
  upturn: number,
): HipRoofGeometry {
  const halfW = width / 2 + overhang;
  const halfD = depth / 2 + overhang;
  const ridgeHalf = Math.max(0.2, halfW - halfD * 0.64);
  const segX = 18;
  const segT = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const slopeLength = Math.hypot(halfD, rise);

  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1;
      for (let it = 0; it <= segT; it++) {
        const t = it / segT;
        const halfAtT = THREE.MathUtils.lerp(ridgeHalf, halfW, t) * (1 + 0.035 * t * Math.abs(u));
        const x = u * halfAtT;
        const z = side * halfD * t;
        const y =
          rise * Math.pow(1 - t, 1.34) +
          upturn * Math.pow(Math.abs(u), 4.4) * Math.pow(t, 2.0) +
          0.1 * Math.pow(Math.abs(u), 3.0) * (1 - t);
        positions.push(x, y, z);
        uvs.push(((u + 1) * 0.5) * (halfW / 1.68), t * (slopeLength / 3.36));
      }
    }
    for (let ix = 0; ix < segX; ix++) {
      for (let it = 0; it < segT; it++) {
        const a = base + ix * (segT + 1) + it;
        const b = a + segT + 1;
        const c = b + 1;
        const d = a + 1;
        if (side > 0) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      }
    }
  }

  // Close the two hip ends. Each end is a ruled strip between the front and
  // back roof edges that tapers up to the ridge point; previously the roof
  // shell was open at both ends, which read as detached slopes at close range.
  for (const endSide of [1, -1]) {
    const base = positions.length / 3;
    for (let it = 0; it <= segT; it++) {
      const t = it / segT;
      const halfAtT = THREE.MathUtils.lerp(ridgeHalf, halfW, t) * (1 + 0.035 * t);
      const x = endSide * halfAtT;
      const y = rise * Math.pow(1 - t, 1.34) + upturn * Math.pow(t, 2.0) + 0.1 * (1 - t);
      positions.push(x, y, halfD * t, x, y, -halfD * t);
      uvs.push(0, t, 1, t);
    }
    for (let it = 0; it < segT; it++) {
      const a = base + it * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (endSide > 0) indices.push(a, d, c, a, b, d);
      else indices.push(a, c, d, a, d, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, ridgeHalf };
}

function createRoofAssembly(
  width: number,
  depth: number,
  rise: number,
  overhang: number,
  upturn: number,
  roofMaterial: THREE.Material,
  edgeMaterial: THREE.Material,
  finialMaterial: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const { geometry, ridgeHalf } = createHipRoofGeometry(width, depth, rise, overhang, upturn);
  const roof = new THREE.Mesh(geometry, roofMaterial);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);
  const hw=width/2+overhang,hd=depth/2+overhang;
  group.add(courses(hw,hd,ridgeHalf,rise,upturn,roofMaterial));
  // A continuous deep fascia follows every lifted corner, with a return
  // under the roof into the load-bearing ring beam on all four sides.
  const p:number[]=[],uv:number[]=[],indices:number[]=[];
  for(let edge=0;edge<4;edge++){
    for(let k=0;k<=36;k++){
      const u=k/18-1,a=Math.abs(u),side=edge<2?1:-1;
      const x=edge%2?side*hw*1.035:side*u*hw*(1+.035*a);
      const z=edge%2?-side*u*hd:side*hd;
      const y=edge%2?upturn:upturn*a**4.4;
      const base=p.length/3;
      const innerX=x*(width/2-.08)/(hw*1.035),innerZ=z*(depth/2-.08)/hd;
      p.push(x,y+.019,z, x,y-.177,z, innerX,-.127,innerZ, innerX,.085,innerZ);
      uv.push(k/6,1,k/6,.82,k/6,.16,k/6,0);
      if(k<36) for(let j=base;j<base+3;j++)indices.push(j,j+1,j+4,j+1,j+5,j+4);
    }
  }
  const rim=new THREE.BufferGeometry();
  rim.setAttribute('position',new THREE.Float32BufferAttribute(p,3));rim.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  rim.setIndex(indices);rim.computeVertexNormals();
  const soffit=new THREE.Mesh(rim,edgeMaterial);
  soffit.name='Continuous eaves';soffit.castShadow=true;soffit.receiveShadow=true;group.add(soffit);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(ridgeHalf * 2 + 0.26, 0.22, 0.32), edgeMaterial);
  ridge.position.y = rise + 0.05;
  ridge.castShadow = true;
  group.add(ridge);

  const finialGeometry = new THREE.CylinderGeometry(0.04, 0.12, 0.85, 6);
  for (const side of [-1, 1]) {
    const finial = new THREE.Mesh(finialGeometry, finialMaterial);
    finial.position.set(side * (ridgeHalf + 0.2), rise + 0.32, 0);
    finial.rotation.z = side > 0 ? -0.96 : 0.96;
    finial.castShadow = true;
    group.add(finial);
  }
  return group;
}

function addWindow(
  parent: THREE.Object3D,
  material: THREE.Material,
  sillMaterial: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotationY = 0,
  width = 1.05,
  height = 1.38,
): void {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotationY;
  parent.add(group);
  const window = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  window.position.z = 0.02;
  group.add(window);
  // Mortised timber frame: jambs, head, projecting sill and a transom +
  // mullion grid so the lattice is physically framed on the wall.
  const frameMat = sillMaterial;
  const bar = 0.075;
  for (const s of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(bar, height + bar * 2, 0.12), frameMat);
    jamb.position.set(s * (width / 2 + bar * 0.35), 0, 0.05);
    jamb.castShadow = true;
    group.add(jamb);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(width + bar * 2.6, bar, 0.13), frameMat);
  head.position.set(0, height / 2 + bar * 0.35, 0.055);
  head.castShadow = true;
  group.add(head);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + bar * 3.2, 0.1, 0.24), frameMat);
  sill.position.set(0, -height / 2 - bar * 0.4, 0.1);
  sill.castShadow = true;
  group.add(sill);
  const transom = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, 0.05), frameMat);
  transom.position.set(0, height * 0.16, 0.06);
  group.add(transom);
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, height, 0.05), frameMat);
  mullion.position.set(0, 0, 0.06);
  group.add(mullion);
}

/* -------------------------------------------------------------------------- */
/*  Traditional house                                                         */
/* -------------------------------------------------------------------------- */

export interface HouseOptions {
  x: number;
  z: number;
  rotationY?: number;
  width: number;
  depth: number;
  height: number;
  stories?: 1 | 2;
  wall: THREE.Material;
  roof: THREE.Material;
  roofEdge: THREE.Material;
  roofRise?: number;
  overhang?: number;
  upturn?: number;
  sign?: string;
  couplets?: [string, string];
  doorWidth?: number;
  doorHeight?: number;
  grand?: boolean;
  seed?: number;
  lanternCount?: 0 | 2 | 4;
  lanternScale?: number;
  lanternColor?: LanternColor;
  finial?: THREE.Material;
}

export function createHouse(
  options: HouseOptions,
  m: MaterialLibrary,
  mats: SceneMaterials,
  t: TextureLibrary,
  lanterns: LanternSystem,
  kit: Joinery,
): THREE.Group {
  const {
    x,
    z,
    rotationY = 0,
    width,
    depth,
    height,
    stories = 1,
    roof,
    roofEdge,
    sign,
    couplets,
    doorWidth = 1.6,
    grand = false,
    lanternCount = 2,
    lanternScale = 0.64,
    lanternColor = 'red',
  } = options;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotationY;

  kit.room(group,options,lanterns);
  // A low stone foundation and timber ring beams tie wall, roof and ground
  // together, so the house reads as one built structure instead of stacked boxes.
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.12, depth + 0.5), mats.stoneWarm);
  foundation.position.y = 0.06;
  foundation.receiveShadow = true;
  foundation.castShadow = true;
  group.add(foundation);
  const ringBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.32, 0.59, depth + 0.32), mats.woodDark);
  ringBeam.position.y = height - 0.22;
  ringBeam.castShadow = true;
  group.add(ringBeam);
  const baseBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.052, depth + 0.16), mats.woodDark);
  baseBeam.position.y = 0.099;
  baseBeam.castShadow = true;
  group.add(baseBeam);

  const id=options.seed??0;
  const spec=elevations[id]??[2.15,.76,.44];
  const roofRise = grand?1.93:(options.roofRise??spec[0]);
  const overhang = options.overhang??spec[1];
  const upturn = options.upturn??spec[2];
  frontage(group,options,mats,kit,roofRise,overhang);
  if(!endGable(id)){
    const assemble=(w:number,d:number,h:number,rise:number,ov:number,sweep:number,main:boolean)=>{
      const assembly=createRoofAssembly(w,d,rise,ov,sweep,roof,roofEdge,options.finial??roofEdge);
      assembly.position.y=h;
      group.add(assembly);
      const ridge=w/2+ov-(d/2+ov)*.64;
      const strength=grand?1.16:id===16?.79:id===19?.52:.88;
      const c=new Carpenter(assembly);
      for(const side of [-1,1]){
        if(main)kit.install(group,'Finial',side*ridge,h+rise+.089,0,strength,strength,strength,side===1?0:Math.PI);
        for(const end of [-1,1]){
          const arc:[number,number,number][]=[];
          for(let i=0;i<=16;i++){
            const v=i/16;
            arc.push([side*THREE.MathUtils.lerp(ridge,w/2+ov,v)*(1+.035*v),
              rise*(1-v)**1.34+sweep*v*v+.1*(1-v)+.055,end*(d/2+ov)*v]);
          }
          c.path(roofEdge,grand?.118:.082,arc);
          if(grand||id===13||id===18){
            const x=side*(w/2+ov)*1.035;
            kit.install(group,'Finial',x,h+.056+sweep,end*(d/2+ov),strength*.72,strength*.72,strength*.72,side===1?-end*.36:Math.PI+end*.36);
          }
        }
      }
      for(const end of [-1,1]){
        const edgeLine:[number,number,number][]=[];
        for(let i=-22;i<=22;i++){
          const u=i/22;
          edgeLine.push([u*(w/2+ov)*(1+.035*Math.abs(u)),sweep*Math.abs(u)**4.4-.093,end*(d/2+ov+.009)]);
        }
        c.path(grand?mats.gold:mats.woodRed,grand?.034:.021,edgeLine,44);
      }
      c.finish();
    };
    assemble(width,depth,height-.25,roofRise,overhang,upturn,!grand);
    if(grand){
      // The upper roof seats on a ventilated timber drum, tied down into
      // the first pitch on all four sides to avoid a floating roof line.
      const crown=new Carpenter(group);
      const middleY=height+1.338,w=width*.688,d=depth*.556;
      crown.timber(mats.woodRed,0,middleY,0,w,1.665,d);
      crown.timber(mats.woodDark,0,middleY+.498,0,w+.253,.148,d+.234);
      for(const s of [-1,1]){
        const bay=w/13;
        for(let j=-6;j<=6;j++){
          const x=j*bay,z=s*(d/2+.023);
          crown.timber(j%2?mats.windowGlow:mats.woodDark,x,middleY-.13,z,bay*.79,.813,.058);
          for(const k of [-1,1])crown.timber(mats.gold,x+k*bay*.356,middleY-.13,z+.04*s,.022,.81,.027);
          if(j%2===0)kit.install(group,'Window',x,middleY-.122,z+s*.04,.554,.55,.6,s===1?0:Math.PI);
        }
        for(const sign of [-1,1])crown.timber(mats.woodDark,s*w/2,middleY,sign*d/2,.24,1.632,.24);
      }
      crown.finish();
      assemble(w,d,height+1.99,2.23,.872,.62,true);
    }
  }

  if (stories === 2) {
    const belt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.2, depth + 0.14), mats.woodDark);
    belt.position.y = 3.12;
    belt.castShadow = true;
    group.add(belt);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width * 0.83, 0.12, 0.78), mats.woodDark);
    slab.position.set(0, 3.42, depth / 2 + 0.35);
    slab.castShadow = true;
    group.add(slab);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(width * 0.83, 0.085, 0.095), mats.woodRed);
    railTop.position.set(0, 4.02, depth / 2 + 0.69);
    group.add(railTop);
    const postCount = 9;
    for (let i = 0; i < postCount; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.6, 0.075), mats.woodRed);
      post.position.set((i / (postCount - 1) - 0.5) * width * 0.82, 3.72, depth / 2 + 0.69);
      group.add(post);
    }
    for (const s of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.72), mats.woodRed);
      sideRail.position.set(s * width * 0.415, 4.02, depth / 2 + 0.35);
      group.add(sideRail);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), mats.woodDark);
      bracket.position.set(s * width * 0.39, 3.2, depth / 2 + 0.25);
      bracket.rotation.z = s * -0.5;
      group.add(bracket);
    }
  }

  // Stone threshold, a step and a short run of paving stones connect the
  // doorway to the ground path.
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(doorWidth + 0.7, 0.1, 0.5), mats.stoneDark);
  threshold.position.set(0, 0.05, depth / 2 + 0.28);
  threshold.receiveShadow = true;
  group.add(threshold);
  const stepLow = new THREE.Mesh(new THREE.BoxGeometry(doorWidth + 1.1, 0.08, 0.5), mats.stoneWarm);
  stepLow.position.set(0, 0.04, depth / 2 + 0.72);
  stepLow.receiveShadow = true;
  group.add(stepLow);
  if(!grand){
    const entry=new Carpenter(group);
    for(let row=0;row<2;row++)for(let col=-1;col<=1;col++){
      entry.timber((row+col+3)%2?mats.stone:mats.stoneWarm,.686*col,.032,depth*.5+1.16+.399*row,.68,.079,.393,.014);
    }
    entry.finish();
  }
  for(const side of [-1,1]) {
    if(stories===2) addWindow(group,mats.windowGlow,mats.woodDark,side*width*.305,4.73,depth/2+.035,0,1,1.3);
  }
  // Side windows give every orbit angle a warm point of focus.
  for (const side of [-1, 1]) {
    const sideX = side * (width / 2 + 0.035);
    addWindow(group, mats.windowGlow, mats.woodDark, sideX, 2.06, -depth * 0.08, side * (Math.PI / 2), 0.95, 1.25);
    if (stories === 2) {
      addWindow(group, mats.windowGlow, mats.woodDark, sideX, 4.7, -depth * 0.08, side * (Math.PI / 2), 0.92, 1.2);
    }
  }

  // Corner columns
  for (const side of [-1, 1]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.4), mats.stoneDark);
    plinth.position.set(side * (width / 2 - 0.24), 0.17, depth / 2 + 0.12);
    group.add(plinth);
    // Rear columns complete the timber frame on all four corners.
    const rearColumn = new THREE.Mesh(new THREE.CylinderGeometry(.113,.146,height,14),mats.woodRed);
    rearColumn.position.set(side * (width / 2 - 0.24), height / 2, -depth / 2 - 0.12);
    group.add(rearColumn);
    const rearFoot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.4), mats.stoneDark);
    rearFoot.position.set(side * (width / 2 - 0.24), 0.17, -depth / 2 - 0.12);
    group.add(rearFoot);
    // An intermediate post on each side of the door carries the ring beam.
    const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.106, height - 0.3, 0.106), mats.woodRed);
    midPost.position.set(side * (doorWidth / 2 + 0.675), height / 2, depth / 2 + 0.09);
    midPost.castShadow = true;
    group.add(midPost);
  }

  if (sign) {
    const signWidth = grand ? 3.15 : 2.35;
    const signHeight = signWidth * 0.273;
    const canopy=stories===2||[11,12,16,18,19,20,22].includes(id);
    const signY = canopy ? 2.998 : Math.max(2.999,height-(grand?.58:.694));
    const shopZ=depth/2+(canopy?1.149:.254);
    const frame=new Carpenter(group);
    for(const side of [-1,1]){
      if(canopy)frame.timber(mats.woodDark,.846*side,3.372,depth/2+.633,.075,.095,1.125);
      if(stories===2)for(const fraction of lanternCount===4?[.376,.144]:[.327]){
        frame.timber(mats.woodDark,fraction*width*side,3.348,depth/2+.575,.081,.089,1.2);
      }
      frame.timber(mats.gold,0,signY+side*(signHeight*.5+.044),shopZ+.056,signWidth+.172,.021,.022);
    }
    frame.finish();
    const backing = new THREE.Mesh(new THREE.BoxGeometry(signWidth + 0.22, signHeight + 0.18, 0.1), mats.woodDark);
    backing.position.set(0, signY, shopZ);
    group.add(backing);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(signWidth, signHeight), signMaterial(m, t, sign));
    plaque.position.set(0, signY, shopZ+.058);
    group.add(plaque);
  }

  if (couplets) {
    const sideOffset = doorWidth / 2 + (grand ? 0.48 : 0.5);
    const coupletHeight = grand ? 2.2 : 1.84;
    const coupletY = grand ? 1.68 : 1.5;
    [-1, 1].forEach((side, index) => {
      const paper = new THREE.Mesh(
        new THREE.PlaneGeometry(coupletHeight * 0.25, coupletHeight),
        coupletMaterial(m, t, couplets[index]),
      );
      paper.position.set(side * sideOffset, coupletY, depth / 2 + 0.16);
      group.add(paper);
    });
  }

  if (lanternCount > 0) {
    const offsets = lanternCount === 4 ? [-.376,-.144,.144,.376] : [-.327,.327];
    const lineY=stories===2?2.892:id===17?3.051:[12,16,18,19].includes(id)?2.882:[14,15].includes(id)?2.714:height-.849;
    const lineZ=depth/2+(stories===2?1.12:id===17?1.164:[16,18,19].includes(id)?.912:overhang*.81);
    for (const offset of offsets) {
      const suspension=new THREE.Mesh(new THREE.CylinderGeometry(.013,.013,stories===2?.437:height-lineY-.229,6),mats.woodDark);
      suspension.position.set(offset*width,stories===2?3.107:(height+lineY-.229)*.5,lineZ);
      group.add(suspension);
      lanterns.anchorAt(group, offset * width, lineY, lineZ, {
        scale: lanternScale,
        color: lanternColor,
        glow: true,
      });
    }
  }

  return group;
}

export function createHousePlaque(
  group: THREE.Object3D,
  m: MaterialLibrary,
  t: TextureLibrary,
  text: string,
  y: number,
  z: number,
  width = 2.35,
): void {
  const height = width * 0.273;
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, height + 0.18, 0.1), m.standard('plaqueBack', { color: '#3d251c', roughness: 0.78 }));
  backing.position.set(0, y, z);
  group.add(backing);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(width, height), signMaterial(m, t, text));
  plaque.position.set(0, y, z + 0.06);
  group.add(plaque);
}

/* -------------------------------------------------------------------------- */
/*  Communal house                                                            */
/* -------------------------------------------------------------------------- */

export function createCommunalHouse(m: MaterialLibrary, t: TextureLibrary, mats: SceneMaterials, lanterns: LanternSystem, kit:Joinery): THREE.Group {
  const width = 15.2;
  const depth = 8.0;
  const group = createHouse(
    {
      x: 0,
      z: -14.6,
      width,
      depth,
      height: 5.05,
      wall: mats.plasterGold,
      roof: mats.roofDeep,
      roofEdge: mats.roofEdge,
      roofRise: 3.9,
      overhang: 1.05,
      upturn: 0.8,
      grand: true,
      doorWidth: 2.35,
      doorHeight: 3.0,
      lanternCount: 0,
      finial: mats.gold,
    },
    m,
    mats,
    t,
    lanterns,kit,
  );
  createHousePlaque(group, m, t, 'ĐÌNH LÀNG', 4.16, depth / 2 + 0.14, 3.2);
  [-1, 1].forEach((side, index) => {
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 2.18),
      coupletMaterial(m, t, index === 0 ? 'Xuân an khang' : 'Tết sum vầy'),
    );
    paper.position.set(side * 1.62, 1.72, depth / 2 + 0.16);
    group.add(paper);
  });

  const terrace = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.32, 2.5), mats.stoneWarm);
  terrace.position.set(0, 0.16, depth / 2 + 1.15);
  terrace.receiveShadow = true;
  terrace.castShadow = true;
  group.add(terrace);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.18, 0.9), mats.stone);
  step1.position.set(0, 0.09, depth / 2 + 2.72);
  step1.receiveShadow = true;
  group.add(step1);

  const cloister=new Carpenter(group);
  // Short returns carry the lowest course around both ends of the terrace.
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      cloister.timber(mats.stone,side*(4.6+(i+.5)*.588),.05,depth/2+2.601,.58,.224,.401,.018);
    }
    for(let i=0;i<5;i++){
      cloister.timber(mats.stoneWarm,side*8.51,.05,depth/2-.3+(i+.5)*.54,.418,.224,.536,.018);
    }
  }
  // Chamfered stone treads and alternating paving courses share the collision heights.
  terrace.scale.y=.879;
  terrace.position.y=.14;
  step1.scale.y=.805;
  step1.position.y=.072;
  for(let row=0;row<5;row++){
    const count=row===4?12:row%2?19:18;
    const w=(row===4?9.2:16.6)/count;
    for(let j=0;j<count;j++){
      const px=w*(j+.5-count*.5);
      const z=depth/2+(row===4?2.787:.3+row*.6);
      cloister.timber((row+j)%7?mats.stoneWarm:mats.stone,px,row===4?.158:.297,z,w-.008,.046,row===4?.767:.593,.012);
    }
  }
  for (const cx of [-7.05, -4.9, -2.08, 2.08, 4.9, 7.05]) {
    kit.install(group,'Column',cx,.372,depth/2+.766,1.45,1.396,1.45);
    for(const side of [-1,1])kit.install(group,'Brace',cx,4.433,depth/2+.77,.899,.946,.994,side<0?Math.PI:0);
    cloister.timber(mats.gold,cx,1.112,depth/2+.766,.339,.027,.339);
    cloister.timber(mats.woodDark,cx,4.597,depth/2+.47,.209,.227,1.169);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.48), mats.stoneDark);
    plinth.position.set(cx, 0.46, depth / 2 + 0.75);
    group.add(plinth);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.26, 0.34), mats.woodRed);
  topBeam.position.set(0, 4.558, depth / 2 + 0.75);
  cloister.timber(mats.gold,0,4.552,depth/2+.936,width+.25,.034,.021);
  cloister.finish();
  topBeam.castShadow = true;
  group.add(topBeam);

  for (const cx of [-5.8, -3.4, 3.4, 5.8]) {
    lanterns.anchorAt(group, cx, 4.43, depth / 2 + 0.78, { scale: 0.82, color: 'red', glow: true });
  }
  return group;
}

/* -------------------------------------------------------------------------- */
/*  Village gate                                                              */
/* -------------------------------------------------------------------------- */

export function createVillageGate(m: MaterialLibrary, t: TextureLibrary, mats: SceneMaterials, lanterns: LanternSystem): THREE.Group {
  const group = new THREE.Group();
  group.userData.fixedFrame='Cổng làng';
  group.position.set(0, 0, 26.8);

  const pillarX = [-4.75, -1.95, 1.95, 4.75];
  const pillarHeights = [4.0, 5.55, 5.55, 4.0];
  pillarHeights.forEach((height, index) => {
    const x = pillarX[index];
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.33, height, 10), mats.woodRed);
    pillar.position.set(x, height / 2, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.96), mats.stoneWarm);
    plinth.position.set(x, 0.26, 0);
    plinth.castShadow = true;
    group.add(plinth);
    for (const bandY of [height - 0.1, 0.62]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.14, 10), mats.gold);
      band.position.set(x, bandY, 0);
      group.add(band);
    }
  });

  const centralBeam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 0.42), mats.woodRed);
  centralBeam.position.set(0, 5.1, 0);
  centralBeam.castShadow = true;
  group.add(centralBeam);
  for (const side of [-1, 1]) {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 0.36), mats.woodRed);
    sideBeam.position.set(side * 3.35, 3.68, 0);
    sideBeam.castShadow = true;
    group.add(sideBeam);
    const sideLattice = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.65, 0.13), mats.woodDark);
    sideLattice.position.set(side * 3.35, 4.12, 0);
    group.add(sideLattice);
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.17), mats.gold);
      slat.position.set(side * 3.35 + i * 0.44, 4.12, 0.02);
      group.add(slat);
    }
  }

  const centralRoof = createRoofAssembly(4.7, 2.9, 1.55, 0.72, 0.74, mats.roofRed, mats.roofEdgeRed, mats.gold);
  centralRoof.position.y = 5.42;
  group.add(centralRoof);
  for (const side of [-1, 1]) {
    const sideRoof = createRoofAssembly(3.0, 2.35, 1.05, 0.55, 0.55, mats.roofRed, mats.roofEdgeRed, mats.roofEdgeRed);
    sideRoof.position.set(side * 3.32, 3.92, 0);
    group.add(sideRoof);
  }

  for (const zSign of [0.33, -0.33]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.48, 0.95), signMaterial(m, t, 'LÀNG ZEN'));
    sign.position.set(0, 4.64, zSign);
    if (zSign < 0) sign.rotation.y = Math.PI;
    group.add(sign);
  }
  for (const z of [0.26, -0.26]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.12, 0.1), mats.woodDark);
    back.position.set(0, 4.64, z);
    group.add(back);
  }

  [-1, 1].forEach((side, index) => {
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 1.95),
      coupletMaterial(m, t, index === 0 ? 'Phúc đầy nhà' : 'Lộc khắp ngõ'),
    );
    paper.position.set(side * 1.95, 3.02, 0.32);
    group.add(paper);
  });

  // Hung on the side bays so the village name on the central plaque stays legible.
  for (const x of [-2.6, 2.6]) {
    for (const z of [0.3, -0.3]) {
      lanterns.anchorAt(group, x * 1.1, 4.08, z * 1.45, { scale: 0.72, color: 'red', glow: true });
    }
  }
  for (const side of [-1, 1]) {
    lanterns.anchorAt(group, side * 3.4, 3.55, 0.35, { scale: 0.52, color: 'gold', glow: true });
  }

  // Low wing walls and tiled caps
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.5, 0.5), mats.plasterGold);
    wall.position.set(side * 6.25, 0.75, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.26, 1.0), mats.roofRed);
    cap.position.set(side * 6.25, 1.58, 0);
    cap.rotation.z = 0;
    group.add(cap);
    const decal = new THREE.Mesh(
      new THREE.CircleGeometry(0.3, 20),
      m.standard('wallFlower', {
        color: '#f5cd76',
        roughness: 0.7,
        emissive: '#7b4614',
        emissiveIntensity: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    decal.position.set(side * 6.25, 0.85, 0.27);
    group.add(decal);
  }

  return group;
}

/* -------------------------------------------------------------------------- */
/*  Market stall                                                              */
/* -------------------------------------------------------------------------- */

export type StallTheme = 'banhchung' | 'peach' | 'fruit' | 'lucky';

export interface StallOptions {
  x: number;
  z: number;
  rotationY: number;
  theme: StallTheme;
  label: string;
  stripeA: string;
  stripeB: string;
  seed: number;
}

export function createStall(
  options: StallOptions,
  m: MaterialLibrary,
  t: TextureLibrary,
  mats: SceneMaterials,
  lanterns: LanternSystem,
): THREE.Group {
  const { x, z, rotationY, theme, label, stripeA, stripeB } = options;
  const rng = mulberry32(options.seed);
  const group = new THREE.Group();
  group.userData.fixedFrame='Sạp hàng';
  group.position.set(x, 0, z);
  group.rotation.y = rotationY;

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.96, 0.62), mats.wood);
  counter.position.set(0, 0.48, 0.72);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.12, 0.8), mats.woodDark);
  counterTop.position.set(0, 1.02, 0.72);
  counterTop.castShadow = true;
  group.add(counterTop);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 0.6), mats.clothRed);
  cloth.position.set(0, 0.6, 1.045);
  group.add(cloth);
  const fringe = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.045, 0.02), mats.gold);
  fringe.position.set(0, 0.32, 1.055);
  group.add(fringe);

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(3.12, 1.65, 0.1), mats.woodDark);
  backPanel.position.set(0, 1.42, -0.82);
  backPanel.castShadow = true;
  group.add(backPanel);
  for (const shelfY of [1.35, 1.92]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.075, 0.24), mats.wood);
    shelf.position.set(0, shelfY, -0.68);
    group.add(shelf);
  }
  const shelfItems = [
    { x: -1.18, mat: mats.ceramicBlue, type: 'jar' },
    { x: -0.72, mat: mats.ceramicCream, type: 'jar' },
    { x: -0.22, mat: mats.ceramicRed, type: 'jar' },
    { x: 0.34, mat: mats.banhGreen, type: 'box' },
    { x: 0.82, mat: mats.envelopeRed, type: 'box' },
    { x: 1.22, mat: mats.gold, type: 'jar' },
  ];
  shelfItems.forEach((item, index) => {
    const itemGeo =
      item.type === 'jar'
        ? new THREE.CylinderGeometry(0.105, 0.14, 0.3, 9)
        : new THREE.BoxGeometry(0.32, 0.26, 0.2);
    const itemMesh = new THREE.Mesh(itemGeo, item.mat);
    itemMesh.position.set(item.x, (index < 3 ? 1.57 : 1.58) + (index % 2) * 0.55, -0.62);
    itemMesh.rotation.y = rr(rng, -0.25, 0.25);
    group.add(itemMesh);
  });

  // Canopy poles
  for (const px of [-1.7, 1.7]) {
    for (const pz of [-0.86, 0.86]) {
      const poleHeight = pz > 0 ? 3.02 : 2.7;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, poleHeight, 7), mats.woodDark);
      pole.position.set(px, poleHeight / 2, pz);
      pole.castShadow = true;
      group.add(pole);
    }
  }

  const canopyGeo = new THREE.PlaneGeometry(3.82, 2.42, 8, 4);
  canopyGeo.rotateX(-Math.PI / 2);
  const canopyPos = canopyGeo.attributes.position;
  for (let i = 0; i < canopyPos.count; i++) {
    const cxp = canopyPos.getX(i);
    const czp = canopyPos.getZ(i);
    const u = cxp / 3.82 + 0.5;
    const v = czp / 2.42 + 0.5;
    canopyPos.setY(i, 2.9 + 0.18 * (v * 2 - 1) - 0.1 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v));
  }
  canopyGeo.computeVertexNormals();
  const canopyMat = m.standard(`awning|${stripeA}|${stripeB}`, {
    map: t.awning(stripeA, stripeB),
    roughness: 0.88,
    side: THREE.DoubleSide,
    emissive: '#350a0b',
    emissiveIntensity: 0.18,
  });
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.z = 0.06;
  canopy.castShadow = true;
  group.add(canopy);

  const valanceMat = m.standard(`valance|${stripeA}|${stripeB}`, {
    map: t.valance(stripeA, stripeB),
    alphaTest: 0.42,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(3.82, 0.46), valanceMat);
  valance.position.set(0, 2.86, 1.28);
  group.add(valance);

  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.42), signMaterial(m, t, label, '#f9dda0', '#281017'));
  plaque.position.set(0, 2.86, 1.295);
  group.add(plaque);

  lanterns.anchorAt(group, -1.55, 2.96, 1.12, { scale: 0.45, color: theme === 'peach' ? 'gold' : 'red', glow: true });
  lanterns.anchorAt(group, 1.55, 2.96, 1.12, { scale: 0.45, color: theme === 'peach' ? 'red' : 'gold', glow: true });
  lanterns.anchorAt(group, 0, 2.8, 0.05, { scale: 0.32, color: 'gold', glow: true, tassel: false });

  addStallGoods(group, theme, mats, rng);
  return group;
}


function addStallGoods(
  group: THREE.Group,
  theme: StallTheme,
  mats: SceneMaterials,
  rng: Rng,
): void {
  const counterY = 1.08;
  const stringA = mats.banhString;

  const addBanh = (bx: number, bz: number, level: number, rot: number) => {
    const geo = new RoundedBoxGeometry(.37,.18,.37,2,.024);
    const parcel = new THREE.Mesh(geo, mats.banhGreen);
    parcel.position.set(bx, counterY + 0.09 + level * 0.185, bz);
    parcel.rotation.y = rot;
    parcel.castShadow = true;
    group.add(parcel);
    const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.014, 0.055), stringA);
    const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.39), stringA);
    ribbonA.position.set(bx, counterY + 0.185 + level * 0.185, bz);
    ribbonB.position.copy(ribbonA.position);
    ribbonA.rotation.y = rot;
    ribbonB.rotation.y = rot;
    group.add(ribbonA, ribbonB);
    for(const s of [-1,1]){
      const binding=new THREE.Mesh(new THREE.BoxGeometry(.014,.182,.024),stringA);
      binding.position.x=s*.185;parcel.add(binding);
      const across=new THREE.Mesh(new THREE.BoxGeometry(.024,.182,.014),stringA);
      across.position.z=s*.185;parcel.add(across);
    }
  };

  const addPeachPot = (bx: number, bz: number, potMat: THREE.Material, tall: boolean) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.3, 10), potMat);
    pot.position.set(bx, counterY + 0.15, bz);
    pot.castShadow = true;
    group.add(pot);
    const start = new THREE.Vector3(bx, counterY + 0.28, bz);
    for (let b = 0; b < 3; b++) {
      const az = rr(rng, 0, TAU);
      const spread = rr(rng, 0.25, 0.7);
      const top = new THREE.Vector3(
        bx + Math.cos(az) * spread,
        counterY + (tall ? rr(rng, 1.05, 1.35) : rr(rng, 0.65, 0.95)),
        bz + Math.sin(az) * spread * 0.7,
      );
      const branch = new THREE.Mesh(createSegmentGeometry(start, top, 0.026, 0.009, 5), mats.bark);
      group.add(branch);
      const p=new THREE.Object3D();
      const bouquet=[];
      for (let f=0;f<4;f++){
        p.position.copy(start).lerp(top,.564+.144*f);
        p.rotation.set(-.811+.223*Math.sin(f),2.4*f+az,.387,'YXZ');
        p.scale.setScalar(.342+rng()*.143);
        p.updateMatrix();
        bouquet.push({matrix:p.matrix.clone(),tint:new THREE.Color(1.096,.82+.134*rng(),.864+.139*rng())});
      }
      sprigs(group,bouquet,true);
    }
  };

  if (theme === 'banhchung') {
    for (let i = 0; i < 4; i++) {
      addBanh(-1.0 + i * 0.43, 0.72, 0, rr(rng, -0.1, 0.1));
      if (i % 2 === 0) addBanh(-0.82 + i * 0.43, 0.72, 1, rr(rng, -0.16, 0.16));
    }
    goods(group,false);
  } else if (theme === 'peach') {
    addPeachPot(-0.95, 0.64, mats.ceramicBlue, true);
    addPeachPot(-0.3, 0.78, mats.ceramicCream, false);
    addPeachPot(0.42, 0.66, mats.ceramicRed, true);
    for (let i = 0; i < 4; i++) {
      const env = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.38), mats.envelopeRed);
      env.position.set(0.95 + (i % 2) * 0.32, counterY + 0.025 + Math.floor(i / 2) * 0.035, 0.72);
      env.rotation.y = rr(rng, -0.15, 0.15);
      group.add(env);
    }
  } else if (theme === 'fruit') {
    goods(group,true);
  } else {
    for (let stack = 0; stack < 3; stack++) {
      for (let layer = 0; layer < 3; layer++) {
        const env = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.48), mats.envelopeRed);
        env.position.set(-0.95 + stack * 0.48, counterY + 0.03 + layer * 0.06, 0.7);
        env.rotation.y = rr(rng, -0.12, 0.12) + (layer - 1) * 0.05;
        env.castShadow = true;
        group.add(env);
      }
    }
    addPeachPot(1.0, 0.64, mats.ceramicCream, true);
    for (let i = 0; i < 5; i++) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.025, 14), mats.goldBright);
      coin.position.set(0.2 + (i % 3) * 0.15, counterY + 0.02 + Math.floor(i / 3) * 0.025, 0.95);
      coin.rotation.y = rr(rng, 0, 1);
      group.add(coin);
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Arched bridge                                                             */
/* -------------------------------------------------------------------------- */

export function createBridge(mats: SceneMaterials, lanterns: LanternSystem): THREE.Group {
  const group = new THREE.Group();
  group.userData.fixedFrame='Cầu gỗ';
  group.position.set(-24.5, 0, 6.0);
  const span = 10.4;
  const rise = 2.16;
  const baseY = 0.36;
  const width = 3.0;
  const segments = 16;
  const deckY = (t: number) => baseY + rise * Math.sin(Math.PI * t);

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const x0 = -span / 2 + t0 * span;
    const x1 = -span / 2 + t1 * span;
    const y0 = deckY(t0);
    const y1 = deckY(t1);
    const segLength = Math.hypot(x1 - x0, y1 - y0);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(segLength + 0.012, 0.16, width), mats.wood);
    deck.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.02, 0);
    deck.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);
  }

  for (const side of [-1, 1]) {
    // Tie each rail panel and the timber deck into a continuous masonry arch.
    const fascia = new THREE.Shape();
    for (let i=0;i<=32;i++) {
      const x = span*(i/32-0.5);
      if (i===0) fascia.moveTo(x,deckY(0));
      else fascia.lineTo(x,deckY(i/32));
    }
    for (let i=32;i>=0;i--) {
      const u = i/32;
      fascia.lineTo(span*(u-0.5), deckY(u)-0.37-0.24*Math.pow(2*u-1,2));
    }
    fascia.closePath();
    const support = new THREE.Mesh(new THREE.ExtrudeGeometry(fascia, {
      depth:0.18, bevelEnabled:true, bevelThickness:0.026,bevelSize:0.026,bevelSegments:2,
    }), mats.woodRed);
    support.position.z = side*(width/2-0.11)-0.09;
    support.castShadow = true;
    group.add(support);
    const railZ = side * (width / 2 - 0.12);
    const step = 2;
    for (let i = 0; i <= segments; i += step) {
      const t = i / segments;
      const px = -span / 2 + t * span;
      const base = deckY(t) + 0.08;
      const isTall = i === 4 || i === 12 || i === 0 || i === segments;
      const height = isTall ? 1.5 : 1.0;
      const post = new THREE.Mesh(new THREE.BoxGeometry(isTall ? 0.22 : 0.16, height, isTall ? 0.22 : 0.16), mats.woodRed);
      post.position.set(px, base + height / 2, railZ);
      post.castShadow = true;
      group.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(isTall ? 0.105 : 0.07, 8, 6), mats.gold);
      cap.position.set(px, base + height + 0.035, railZ);
      group.add(cap);
      if (i < segments) {
        const tNext = (i + step) / segments;
        const nx = -span / 2 + tNext * span;
        const nBase = deckY(tNext) + 0.08;
        const topY0 = base + height - 0.12;
        const topY1 = nBase + ([4,12,segments].includes(i+step) ? 1.5 : 1.0) - 0.12;
        const len = Math.hypot(nx - px, topY1 - topY0);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, 0.095, 0.11), mats.woodRed);
        rail.position.set((px + nx) / 2, (topY0 + topY1) / 2, railZ);
        rail.rotation.z = Math.atan2(topY1 - topY0, nx - px);
        rail.castShadow = true;
        group.add(rail);
        const midRail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.03, 0.055, 0.07), mats.woodRed);
        midRail.position.set((px + nx) / 2, (topY0 + topY1) / 2 - 0.3, railZ);
        midRail.rotation.z = rail.rotation.z;
        group.add(midRail);
      }
    }
  }

  for (const t of [0.25, 0.75]) {
    const px = -span / 2 + t * span;
    const y = deckY(t) + 1.66;
    for (const side of [-1, 1]) {
      lanterns.anchorAt(group, px, y, side * (width / 2 - 0.12), { scale: 0.45, color: 'red', glow: true });
    }
  }

  for (const side of [-1, 1]) {
    for(let k=0;k<4;k++){
      const h=.46-k*.106,w=width+.092;
      for(let j=0;j<4;j++){
        const stone=new THREE.Mesh(new RoundedBoxGeometry(.376,h+.118,w/4-.005,2,.016),
          (j+k)%3?mats.stoneWarm:mats.stone);
        stone.position.set(side*(span/2+.373*(k+.5)),(h-.118)/2,(j-1.5)*w/4);
        stone.receiveShadow=true;stone.castShadow=true;group.add(stone);
      }
    }
  }
  return group;
}

/* -------------------------------------------------------------------------- */
/*  Cây Nêu — the New Year bamboo pole                                        */
/* -------------------------------------------------------------------------- */

export interface AnimatedLanternPole {
  group: THREE.Group;
  update: (time: number) => void;
}

export function createCayNeu(m: MaterialLibrary, t: TextureLibrary, mats: SceneMaterials, lanterns: LanternSystem): AnimatedLanternPole {
  const group = new THREE.Group();
  group.position.set(5.9, 0, 1.55);
  const rng = mulberry32(209);

  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.22, 16), mats.stoneDark);
  baseRing.position.y = 0.11;
  baseRing.receiveShadow = true;
  group.add(baseRing);
  const baseInset = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.24, 14), mats.soil);
  baseInset.position.y = 0.14;
  group.add(baseInset);

  const poleGeos: THREE.BufferGeometry[] = [];
  const poles = [
    { x: 0, z: 0, topX: 0.02, topZ: 0.06, height: 8.9, r: 0.095 },
    { x: -0.12, z: 0.05, topX: -0.42, topZ: 0.2, height: 8.25, r: 0.075 },
    { x: 0.12, z: -0.05, topX: 0.38, topZ: -0.22, height: 8.05, r: 0.07 },
  ];
  for (const pole of poles) {
    poleGeos.push(
      createSegmentGeometry(
        new THREE.Vector3(pole.x, 0.12, pole.z),
        new THREE.Vector3(pole.topX, pole.height, pole.topZ),
        pole.r,
        pole.r * 0.62,
        7,
      ),
    );
  }
  const poleMesh = new THREE.Mesh(mergeGeometries(poleGeos, false), mats.bambooPole);
  poleMesh.castShadow = true;
  group.add(poleMesh);

  // Bamboo nodes and lashings
  for (let i = 0; i < 10; i++) {
    const y = 0.98 + i * 0.78;
    const node = new THREE.Mesh(new THREE.TorusGeometry(0.105 - i * 0.002, 0.022, 5, 10), mats.bark);
    node.position.set(0.3 * (y / 8.9) * 0.1, y, 0.04);
    node.rotation.x = Math.PI / 2;
    group.add(node);
  }
  for (const y of [1.55, 2.8, 4.25, 5.94]) {
    const lashing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.13, 12), mats.clothRed);
    lashing.position.y = y;
    lashing.rotation.z = rr(rng, -0.07, 0.07);
    group.add(lashing);
  }

  const armStart = new THREE.Vector3(0.02, 8.08, 0.08);
  const armEnd = new THREE.Vector3(-1.5, 8.22, 0.1);
  const arm = new THREE.Mesh(createSegmentGeometry(armStart, armEnd, 0.05, 0.035, 6), mats.bambooPole);
  arm.castShadow = true;
  group.add(arm);
  const armTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), mats.gold);
  armTip.position.copy(armEnd);
  group.add(armTip);

  // Waving carp flag
  const flagGeometry = new THREE.PlaneGeometry(1.52, 0.98, 12, 6);
  flagGeometry.translate(0.76, -0.5, 0);
  const flagPositions = flagGeometry.attributes.position;
  const flagBase = Float32Array.from(flagPositions.array as Float32Array);
  const flagMaterial = new THREE.MeshBasicMaterial({
    map: t.flag,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const flag = new THREE.Mesh(flagGeometry, flagMaterial);
  flag.position.set(-1.48, 8.17, 0.13);
  group.add(flag);

  // Top clay pot ornament
  const potProfile = [
    new THREE.Vector2(0.04, -0.2),
    new THREE.Vector2(0.23, -0.16),
    new THREE.Vector2(0.28, 0.05),
    new THREE.Vector2(0.21, 0.22),
    new THREE.Vector2(0.2, 0.28),
  ];
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 14), mats.ceramicRed);
  pot.position.set(0.02, 9.05, 0.06);
  group.add(pot);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.035, 6, 16), mats.gold);
  potRim.position.set(0.02, 9.3, 0.06);
  potRim.rotation.x = Math.PI / 2;
  group.add(potRim);

  // Hanging charms and lanterns
  for (let i = 0; i < 5; i++) {
    const a = -0.8 + i * 0.4;
    const end = new THREE.Vector3(Math.sin(a) * 0.5 + 0.02, 7.7 - i * 0.13, Math.cos(a) * 0.46 + 0.06);
    const cordStart = new THREE.Vector3(0.02, 8.74, 0.06);
    const cord = new THREE.Mesh(
      createSegmentGeometry(cordStart, end, 0.012, 0.008, 4),
      m.standard('cord', { color: '#d0a04f', roughness: 0.8 }),
    );
    group.add(cord);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(i % 2 === 0 ? 0.09 : 0.06, 8, 6), mats.goldBright);
    bell.position.copy(end);
    group.add(bell);
    const ribbon = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 6), mats.clothRed);
    ribbon.position.set(end.x, end.y - 0.22, end.z);
    group.add(ribbon);
  }
  lanterns.anchorAt(group, 0.34, 7.25, 0.25, { scale: 0.55, color: 'red', glow: true });
  lanterns.anchorAt(group, -0.42, 6.35, -0.12, { scale: 0.38, color: 'gold', glow: true });

  const motif = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.82), signMaterial(m, t, 'Xuân', '#ffe4a3', '#8e151b'));
  motif.position.set(0.03, 5.22, 0.16);
  group.add(motif);
  const motifBack = motif.clone();
  motifBack.position.z = -0.04;
  motifBack.rotation.y = Math.PI;
  group.add(motifBack);

  return {
    group,
    update(time: number) {
      for (let i = 0; i < flagPositions.count; i++) {
        const bx = flagBase[i * 3];
        const by = flagBase[i * 3 + 1];
        const strength = THREE.MathUtils.smoothstep(bx, 0, 1.52);
        const wave = Math.sin(bx * 5.2 - time * 3.8 + by * 1.5) * 0.11 * strength;
        const flutter = Math.sin(by * 7.0 - time * 5.3 + bx * 2.0) * 0.025 * strength;
        flagPositions.setZ(i, wave + flutter);
        flagPositions.setY(i, by + 0.02 * Math.sin(bx * 3.0 - time * 2.2) * strength);
      }
      flagPositions.needsUpdate = true;
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Apricot / peach blossom tree                                              */
/* -------------------------------------------------------------------------- */

export interface TreeOptions {
  scale: number;
  seed: number;
  palette: 'apricot' | 'peach';
  blossomCount: number;
  lanterns: boolean;
  lights: boolean;
}

export interface BlossomTree {
  group: THREE.Group;
  tips: THREE.Vector3[];
}

export function createBlossomTree(
  options: TreeOptions,
  _m: MaterialLibrary,
  t: TextureLibrary,
  mats: SceneMaterials,
  lanterns: LanternSystem,
): BlossomTree {
  const rng = mulberry32(options.seed);
  const group = new THREE.Group();
  group.scale.setScalar(options.scale);
  const branchGeos: THREE.BufferGeometry[] = [];
  const tips: THREE.Vector3[] = [];
  const peach=options.palette==='peach';
  const wood=new Herbarium();
  const potted=options.scale<.4;

  const addSegment = (start: THREE.Vector3, end: THREE.Vector3, r0: number, r1: number, radial = 7) => {
    if(peach){
      const axis=end.clone().sub(start);
      const left=axis.clone().cross(skyward).normalize();
      const bend=(Math.sin(start.y*5.15+end.z*1.7)*.557+.621)*r0;
      const points=[start.clone().addScaledVector(axis,-.049),start.clone().lerp(end,.251).addScaledVector(left,-bend)
        .addScaledVector(skyward,-r0*.677),start.clone().lerp(end,.683).addScaledVector(left,bend).addScaledVector(skyward,r0*.231),end];
      wood.bough(points,[r0*1.17,r0*.969,r1*1.049,r1*.712],r0>.133?12:6,.965,.111,.583,r0>.127?3:2);
      return;
    }
    if(r0>.085){
      branchGeos.push(curledBranch(start,end,r0,r1));
      return;
    }
    const axis = end.clone().sub(start).normalize();
    branchGeos.push(createSegmentGeometry(start.clone().addScaledVector(axis,-r0*0.48),
      end.clone().addScaledVector(axis,r1*0.36), r0, r1, radial+3));
  };

  const trunkPoints = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.14, 1.5, 0.06),
    new THREE.Vector3(0.17, 3.0, -0.08),
    new THREE.Vector3(0.02, 4.7, 0.1),
    new THREE.Vector3(0.34, 6.1, -0.05),
    new THREE.Vector3(0.2, 7.25, 0.08),
  ];
  const trunkRadii = [1.05, 0.85, 0.68, 0.53, 0.38, 0.25];
  // A continuous fluted bole avoids seams where tapered limbs meet.
  const spine = new THREE.CatmullRomCurve3(trunkPoints);
  if(options.palette==='apricot'){
    branchGeos.push(...rootFlare(spine,trunkRadii,options.seed));
    // Keep the existing seeded canopy and its pendant anchors.
    for(let i=0;i<18;i++)rng();
  }else{
    const rad:number[]=[],path:THREE.Vector3[]=[];
    for(let i=0;i<=24;i++){
      const t=i/24,k=Math.min(4,Math.floor(t*5));
      const point=spine.getPoint(t);
      point.y-=.12*(1-t)**4;
      path.push(point);
      rad.push(THREE.MathUtils.lerp(trunkRadii[k],trunkRadii[k+1],t*5-k)*(.778+.358*(1-t)**12)*(potted?.782:1));
    }
    wood.limb(path,rad,33,1,.147,.59);
    for(let i=0;i<8;i++){
      const a=i*2.4+.089*Math.sin(i*9),reach=potted?.586:1;
      const r=(k:number,y:number,angle:number)=>radialDir(a+angle).multiplyScalar(k*reach).addScaledVector(skyward,y);
      wood.bough([r(.513,1.442,.217),r(.638,.69,.091),r(1.047,.22,.021),r(1.414,.108,-.103),r(1.888,-.152,-.327)],
        [.151,.283,.294,.143,.018].map(q=>q*reach),8,1,.158,.59);
    }
    for(let i=0;i<18;i++)rng();
  }
  const trunkPositionAt = (y: number): THREE.Vector3 => {
    for (let i = 0; i < trunkPoints.length - 1; i++) {
      const a = trunkPoints[i];
      const b = trunkPoints[i + 1];
      if (y >= a.y && y <= b.y) {
        const u = (y - a.y) / (b.y - a.y);
        return a.clone().lerp(b, u);
      }
    }
    return trunkPoints[trunkPoints.length - 1].clone();
  };

  const dirFromAngles = (azimuth: number, elevation: number): THREE.Vector3 =>
    new THREE.Vector3(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation)).normalize();

  const growLimb = (start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number): void => {
    const end = start.clone().addScaledVector(direction, length*(peach?.893:1));
    addSegment(start, end, radius, radius * 0.63, depth === 0 ? 7 : 6);
    tips.push(end);
    if (depth < 2) {
      const children = depth === 0 ? 2 : rng() > 0.56 ? 3 : 2;
      const baseAz = Math.atan2(direction.z, direction.x);
      const baseEl = Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1));
      for (let c = 0; c < children; c++) {
        const az = baseAz + (c === 0 ? 1 : -1) * rr(rng, 0.4, 0.82) + (c === 2 ? rr(rng, -1.3, 1.3) : 0);
        const el = THREE.MathUtils.clamp(baseEl + rr(rng, -0.06, 0.22), 0.1, 1.22);
        growLimb(end, dirFromAngles(az, el), length * rr(rng, 0.62, 0.74), radius * 0.61, depth + 1);
      }
    }
  };

  const levels = [
    { y: 2.75, count: 3, len: [3.7, 4.35], radius: 0.25, elevation: [0.34, 0.54] },
    { y: 3.65, count: 3, len: [3.35, 4.0], radius: 0.225, elevation: [0.4, 0.62] },
    { y: 4.5, count: 2, len: [3.15, 3.75], radius: 0.2, elevation: [0.48, 0.7] },
    { y: 5.3, count: 2, len: [3.0, 3.55], radius: 0.18, elevation: [0.56, 0.82] },
    { y: 6.1, count: 2, len: [2.7, 3.25], radius: 0.16, elevation: [0.68, 0.94] },
  ];
  let limbIndex = 0;
  for (const level of levels) {
    for (let i = 0; i < level.count; i++) {
      const azimuth = limbIndex * 2.3999 + level.y * 0.23 + rr(rng, -0.22, 0.22);
      const elevation = rr(rng, level.elevation[0], level.elevation[1]);
      const start = trunkPositionAt(level.y);
      growLimb(start, dirFromAngles(azimuth, elevation), rr(rng, level.len[0], level.len[1]), level.radius, 0);
      limbIndex++;
    }
  }
  for (let i = 0; i < 3; i++) {
    const azimuth = i * 2.1 + rr(rng, -0.3, 0.3);
    growLimb(trunkPositionAt(7.15), dirFromAngles(azimuth, rr(rng, 1.0, 1.18)), rr(rng, 2.25, 2.62), 0.2, 0);
  }

  const branchMesh=new THREE.Mesh(peach?wood.finish():mergeGeometries(branchGeos,false),peach?groveBark:mats.bark);
  branchMesh.name=peach?'Gốc đào':'Gốc mai';
  branchMesh.castShadow=true;branchMesh.receiveShadow=true;group.add(branchMesh);
  const chosen=flowerSpurs(group,tips,peach,options.seed,options.blossomCount);
  const dummy=new THREE.Object3D();

  // Small hanging red wish slips add a recognisably Tết accent.
  if (options.palette === 'apricot') {
    const cords: THREE.BufferGeometry[] = [];
    const slipGeo = new THREE.BoxGeometry(0.09, 0.38, 0.025);
    const slipCount = 34;
    const slips = new THREE.InstancedMesh(slipGeo, mats.envelopeRed, slipCount);
    for (let i = 0; i < slipCount; i++) {
      const tip = tips[Math.floor(rng() * tips.length)];
      dummy.position.set(tip.x + rr(rng, -0.3, 0.3), tip.y - rr(rng, 0.4, 1.1), tip.z + rr(rng, -0.3, 0.3));
      dummy.rotation.set(rr(rng, -0.25, 0.25), rr(rng, -0.5, 0.5), rr(rng, -0.25, 0.25));
      dummy.scale.setScalar(rr(rng, 0.8, 1.45));
      dummy.updateMatrix();
      slips.setMatrixAt(i, dummy.matrix);
      cords.push(createSegmentGeometry(tip, dummy.position, 0.009, 0.009, 4));
    }
    slips.instanceMatrix.needsUpdate = true;
    slips.frustumCulled = false;
    group.add(slips, new THREE.Mesh(mergeGeometries(cords, false), mats.gold));
  }

  if (options.lights) {
    const lightPositions: number[] = [];
    const lightColors: number[] = [];
    const sample = chosen.filter((_, i) => i % Math.max(1, Math.floor(chosen.length / 260)) === 0).slice(0, 260);
    for (const point of sample) {
      lightPositions.push(point.x, point.y, point.z);
      lightColors.push(1.0, rr(rng, 0.62, 0.84), rr(rng, 0.25, 0.48));
    }
    const lightGeo = new THREE.BufferGeometry();
    lightGeo.setAttribute('position', new THREE.Float32BufferAttribute(lightPositions, 3));
    lightGeo.setAttribute('color', new THREE.Float32BufferAttribute(lightColors, 3));
    const lightPoints = new THREE.Points(
      lightGeo,
      new THREE.PointsMaterial({
        map: t.glow,
        size: 0.42,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.78,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    lightPoints.frustumCulled = false;
    lightPoints.renderOrder = 3;
    group.add(lightPoints);
  }

  if (options.lanterns) {
    const cords: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const tip = tips[Math.floor(rng() * tips.length)];
      const scale = rr(rng, 0.23, 0.35) * options.scale;
      const anchor = lanterns.anchorAt(group, tip.x + rr(rng, -0.4, 0.4), tip.y - rr(rng, 0.45, 0.95), tip.z + rr(rng, -0.4, 0.4), {
        scale,
        color: rng() > 0.74 ? 'gold' : 'red',
        glow: true,
      });
      anchor.userData.treeLantern = true;
      cords.push(createSegmentGeometry(tip, anchor.position, 0.011, 0.011, 4));
    }
    group.add(new THREE.Mesh(mergeGeometries(cords, false), mats.gold));
  }

  return { group, tips };
}

/* -------------------------------------------------------------------------- */
/*  Bamboo groves and orchard trees                                           */
/* -------------------------------------------------------------------------- */

export interface GroveSpec {
  x: number;
  z: number;
  count: number;
  scale: number;
  gold?: boolean;
}

export interface OrchardTreeSpec {
  x: number;
  z: number;
  scale: number;
}

/* -------------------------------------------------------------------------- */
/*  Villagers                                                                 */
/* -------------------------------------------------------------------------- */

export interface VillagerOptions {
  robe: string;
  pants: string;
  hat: boolean;
  longRobe?: boolean;
  female?: boolean;
  child?: boolean;
  star?: boolean;
  handLantern?: boolean;
  facing?: number;
  seed?: number;
  beard?: boolean;
  greyHair?: boolean;
  bag?: boolean;
}

export interface Villager {
  group: THREE.Group;
  starPivot?: THREE.Object3D;
  /** Rig driver owned by the villager; world.ts calls it every frame. */
  update?: (time: number, walking: number, reducedMotion?: boolean) => void;
  /** Raise a hand in greeting (called when the player approaches). */
  greet?: () => void;
}

export { createVillager } from './people';

/* -------------------------------------------------------------------------- */
/*  Small props                                                               */
/* -------------------------------------------------------------------------- */

export function createLampPost(
  x: number,
  z: number,
  height: number,
  lanterns: LanternSystem,
  mats: SceneMaterials,
  color: LanternColor = 'gold',
  scale = 0.42,
  armDirection: 1 | -1 = 1,
): THREE.Group {
  const group = new THREE.Group();
  group.userData.fixedFrame='Cột đèn';
  group.position.set(x, 0, z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.24, 8), mats.stoneDark);
  base.position.y = 0.12;
  group.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, height, 7), mats.woodDark);
  post.position.y = height / 2;
  post.castShadow = true;
  group.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.065, 0.065), mats.woodDark);
  arm.position.set(armDirection * 0.23, height - 0.1, 0);
  group.add(arm);
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.05), mats.woodDark);
  brace.position.set(armDirection * 0.12, height - 0.28, 0);
  brace.rotation.z = armDirection * 0.65;
  group.add(brace);
  lanterns.anchorAt(group, armDirection * 0.48, height - 0.1, 0, { scale, color, glow: true });
  return group;
}

export interface FlowerPotOptions {
  x: number;
  z: number;
  color: '#f7c94b' | '#f28ca0' | '#f4ead4';
  seed?: number;
  scale?: number;
}

function outdoorPiece(group:THREE.Group,name:'Settle'|'Planter',m:SceneMaterials,glaze=m.ceramicBlue){
  const palette:Record<string,THREE.Material>={teak:m.wood,red:m.woodRed,gold:m.gold,blue:glaze,jade:m.ceramicCream};
  parts.get(name)!.traverse(part=>{
    if(!(part instanceof THREE.Mesh))return;
    const mesh=new THREE.Mesh(part.geometry,palette[part.material.name]??m.woodDark);
    mesh.applyMatrix4(part.matrixWorld);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  });
}

export function createFlowerPot(
  options: FlowerPotOptions,
  mats: SceneMaterials,
): THREE.Group {
  const rng = mulberry32(options.seed ?? 7);
  const group = new THREE.Group();
  group.userData.fixedFrame='Chậu hoa';
  group.position.set(options.x, 0, options.z);
  group.scale.setScalar(options.scale ?? 1);
  const potMat = pickOne(rng, [mats.ceramicBlue, mats.ceramicCream, mats.ceramicRed]);
  outdoorPiece(group,'Planter',mats,potMat);
  const soil=new THREE.Mesh(new THREE.CylinderGeometry(.193,.196,.048,28),mats.soil);
  soil.position.y=.383;group.add(soil);
  return group;
}

export function createBench(
  x: number,
  z: number,
  rotationY: number,
  mats: SceneMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.userData.fixedFrame='Ghế dài';
  group.position.set(x, 0, z);
  group.rotation.y = rotationY;
  outdoorPiece(group,'Settle',mats);
  return group;
}

export function createHaystack(x: number, z: number, scale: number, mats: SceneMaterials): THREE.Group {
  const group = new THREE.Group();
  group.userData.fixedFrame='Đụn rơm';
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  const stack = new THREE.LatheGeometry([[1.03,0],[0.95,0.29],[1,0.34],[0.83,0.66],[0.89,0.71],
    [0.69,1.07],[0.73,1.12],[0.51,1.49],[0.54,1.54],[0.11,2.01]].map(([x,y])=>new THREE.Vector2(x,y)),24);
  const mound = new THREE.Mesh(stack, mats.straw);
  mound.castShadow = true;
  mound.receiveShadow = true;
  group.add(mound);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.077, 0.59, 9), mats.woodDark);
  cap.position.y = 2.02;
  group.add(cap);
  return group;
}

/* -------------------------------------------------------------------------- */
/*  Interactive hit volumes                                                   */
/* -------------------------------------------------------------------------- */

export interface HitProxy {
  spotId: string;
  mesh: THREE.Mesh;
}

/**
 * Ray casting is performed only against these simple boxes/cylinders instead of
 * thousands of scene meshes. They are invisible and excluded from the render.
 */
export function createHitProxies(): { group: THREE.Group; proxies: HitProxy[] } {
  const group = new THREE.Group();
  group.name = 'hit-proxies';
  const material = new THREE.MeshBasicMaterial({ visible: false });
  const proxies: HitProxy[] = [];
  const add = (spotId: string, geometry: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.userData.spotId = spotId;
    mesh.userData.hitProxy = true;
    group.add(mesh);
    proxies.push({ spotId, mesh });
  };
  add('courtyard', new THREE.CylinderGeometry(5.4, 5.4, 11.5, 10), 0, 5.7, -0.5);
  add('gate', new THREE.BoxGeometry(11.5, 7.2, 2.5), 0, 3.6, 26.8);
  add('market', new THREE.BoxGeometry(5.4, 3.6, 11.0), 5.9, 1.8, 13.8);
  add('market', new THREE.BoxGeometry(5.4, 3.6, 11.0), -5.9, 1.8, 13.8);
  add('bridge', new THREE.BoxGeometry(11.0, 4.2, 4.4), -24.5, 2.0, 6.0);
  add('fields', new THREE.BoxGeometry(32, 3.0, 35), 27, 0.2, -22);
  add('finale', new THREE.BoxGeometry(15, 8.0, 9), 0, 4.2, -14.6);
  add('courtyard', new THREE.CylinderGeometry(0.5, 0.6, 9, 6), 5.9, 4.5, 1.55);
  return { group, proxies };
}
