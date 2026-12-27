import { fallShape,fallMaterial,shed } from './fall';
import { moonDirection,skyMaterial } from './skylight';
import * as THREE from 'three';
import { TextureLibrary, TAU, linear, mulberry32, pickOne, rr } from './assets';
import type { Rng } from './assets';

export interface AtmosphereOptions {
  radiance: THREE.DataTexture;
  crown: readonly THREE.Vector3[];
  lowPower: boolean;
  reducedMotion: boolean;
}

export interface Atmosphere {
  group: THREE.Group;
  update: (time: number, dt: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  triggerFireworks: (count?: number) => void;
  setViewport: (bufferHeight: number, fov: number, pixelRatio: number) => void;
  dispose: () => void;
}

interface CloudSprite {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  phase: number;
  drift: number;
}

interface FireworkBurst {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  velocities: Float32Array;
  sizes: Float32Array;
  sparkLives: Float32Array;
  baseAlpha: Float32Array;
  alpha: Float32Array;
  age: number;
  delay: number;
  life: number;
}

const FIREWORK_VERTEX = `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 color;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uPixelScale;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uPixelScale / max(1.0, -mvPosition.z), 1.0, 58.0);
    vColor = color;
    vAlpha = aAlpha;
  }
`;

const FIREWORK_FRAGMENT = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    float core = 1.0-smoothstep(0.0, 0.16, d);
    float halo = 1.0-smoothstep(0.06, 0.5, d);
    float a = (core * 0.95 + halo * 0.62) * vAlpha;
    if (a < 0.008) discard;
    gl_FragColor = vec4(vColor * (1.0 + core * 0.85), a);
  }
`;

const STAR_VERTEX = `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 color;
  varying vec3 vColor;
  varying float vTwinkle;
  uniform float uTime;
  uniform float uPixelRatio;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float twinkle = .78 + .21 * sin(uTime * (.74 + aPhase * .86) + aPhase * 17.)
      + .096 * sin(uTime * (1.94 + .76 * aPhase) + aPhase * 39.);
    gl_PointSize = max(1.36, aSize * 1.30 * max(.87,uPixelRatio) * (0.82 + 0.2 * twinkle));
    vColor = color;
    vTwinkle = twinkle;
  }
`;

const STAR_FRAGMENT = `
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    float glow = 1.0-smoothstep(0.0, 0.5, d);
    float core = 1.0-smoothstep(0.0, 0.2, d);
    float a = glow * glow * 0.62 + core * 0.75;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * (0.894 + core * 1.482), a * vTwinkle);
  }
`;

function createFireworkPalettes(): [THREE.Color, THREE.Color][] {
  return [
    [linear('#ffb347'), linear('#ff4c2e')],
    [linear('#ff5a36'), linear('#ffe1a0')],
    [linear('#ffd16a'), linear('#ff8b5e')],
    [linear('#ff7d6b'), linear('#bfe2c5')],
    [linear('#ffe4b0'), linear('#ffb347')],
  ];
}

export function createAtmosphere(
  scene: THREE.Scene,
  t: TextureLibrary,
  options: AtmosphereOptions,
): Atmosphere {
  const group = new THREE.Group();
  group.name = 'atmosphere';
  scene.add(group);
  const rng = mulberry32(1441);
  const disposables: { dispose: () => void }[] = [];

  /* ---------------------------------- Sky ---------------------------------- */

  const skyHorizon = linear('#c85f62');
  const skyGeo = new THREE.SphereGeometry(300, 40, 24);
  const skyMat = skyMaterial(options.radiance);
  const sphere=new THREE.Group();
  sphere.name='Bầu trời';
  sphere.userData.lod=(eye:THREE.Vector3)=>sphere.position.copy(eye);
  group.add(sphere);
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -40;
  sphere.add(sky);
  disposables.push(skyGeo, skyMat);

  /* --------------------------------- Stars --------------------------------- */

  const starCount = options.lowPower ? 760 : 1500;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starSize = new Float32Array(starCount);
  const starPhase = new Float32Array(starCount);
  const starPalette = [linear('#fff4dd'), linear('#dfe8ff'), linear('#ffe4b0'), linear('#ffd3dc'), linear('#c9d7ff')];
  for (let i = 0; i < starCount; i++) {
    const elevation = Math.pow(rng(), 0.8) * 0.98 + 0.025;
    const horizontal = Math.sqrt(Math.max(0, 1 - elevation * elevation));
    const azimuth = rng() * TAU;
    const radius = 238 + rng() * 12;
    starPos[i * 3] = Math.cos(azimuth) * horizontal * radius;
    starPos[i * 3 + 1] = elevation * radius;
    starPos[i * 3 + 2] = Math.sin(azimuth) * horizontal * radius;
    const c = pickOne(rng, starPalette);
    const brightness = rr(rng, 0.55, 1);
    starCol[i * 3] = c.r * brightness;
    starCol[i * 3 + 1] = c.g * brightness;
    starCol[i * 3 + 2] = c.b * brightness;
    const sizeRoll = rng();
    starSize[i] = sizeRoll > 0.965 ? rr(rng, 2.5, 3.7) : sizeRoll > 0.8 ? rr(rng, 1.5, 2.3) : rr(rng, 0.65, 1.35);
    starPhase[i] = rng();
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name='Sao đêm';
  stars.frustumCulled = false;
  stars.renderOrder = -35;
  sphere.add(stars);
  disposables.push(starGeo, starMat);

  /* ------------------------------ Moon & clouds ----------------------------- */

  const moonPos = moonDirection.clone().multiplyScalar(215);
  const moonHaloMat = new THREE.SpriteMaterial({
    map: t.glow,
    color: '#ffd291',
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.position.copy(moonPos).add(new THREE.Vector3(0, 0, -1));
  moonHalo.scale.set(71, 71, 1);
  moonHalo.renderOrder = -34;
  sphere.add(moonHalo);

  const moonMat = new THREE.SpriteMaterial({
    map: t.moon,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  moonMat.color.setRGB(1.577,1.551,1.406);
  const moon = new THREE.Sprite(moonMat);
  moon.position.copy(moonPos);
  moon.scale.set(19.45, 19.45, 1);
  moon.renderOrder = -33;
  sphere.add(moon);
  disposables.push(moonHaloMat, moonMat);

  const clouds: CloudSprite[] = [];
  const cloudPalette = ['#f0a5b6', '#b58bd7', '#ffbf9c', '#8a8ad8', '#e9a4c7'];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.SpriteMaterial({
      map: t.cloud,
      color: cloudPalette[i % cloudPalette.length],
      transparent: true,
      opacity: rr(rng, 0.13, 0.24),
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: false,
    });
    const cloud = new THREE.Sprite(mat);
    const baseX = rr(rng, -110, 110);
    const baseY = rr(rng, 24, 46);
    cloud.position.set(baseX, baseY, rr(rng, -128, -108));
    cloud.scale.set(rr(rng, 45, 76), rr(rng, 8, 15), 1);
    cloud.renderOrder = -36;
    sphere.add(cloud);
    clouds.push({ sprite: cloud, baseX, baseY, phase: rng() * TAU, drift: rr(rng, 0.35, 0.8) });
    disposables.push(mat);
  }

  /* ------------------------------- Mountains ------------------------------- */

  function createMountainRidge(
    radius: number,
    baseHeight: number,
    amplitude: number,
    color: string,
    seed: number,
    segments: number,
  ): THREE.Mesh {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const low = linear(color);
    const peak = low.clone().lerp(skyHorizon, radius < 80 ? 0.11 : 0.19);
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * TAU;
      const r = radius + 46*Math.max(0,Math.cos(a))**6 + 30*Math.max(0,Math.cos(a-2.416))**8 + Math.sin(a * 3 + seed * 0.7) * 3 + Math.sin(a * 6 + seed) * 1.4;
      const noise =
        0.42 +
        0.25 * Math.sin(a * 5 + seed) +
        0.17 * Math.sin(a * 11 + seed * 2.1) +
        0.11 * Math.pow(Math.abs(Math.sin(a * 19 + seed * 0.8)), 0.7) +
        0.07 * Math.sin(a * 31 + seed * 1.4);
      const height = Math.max(1.5, baseHeight + amplitude * noise);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      positions.push(x, -3, z, x, height, z);
      colors.push(low.r, low.g, low.b, peak.r, peak.g, peak.b);
      if (i < segments) {
        const k = i * 2;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      fog: true,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    disposables.push(geometry, material);
    return mesh;
  }

  group.add(createMountainRidge(106, 15, 18, '#34275c', 3, 144));
  group.add(createMountainRidge(88, 11, 15, '#28204f', 9, 144));
  group.add(createMountainRidge(78, 7, 11, '#161b3b', 15, 144));
  group.add(createMountainRidge(67, 3, 6, '#101a30', 21, 120));

  /* ------------------------------- Fireworks ------------------------------- */

  const fireworkMaterial = new THREE.ShaderMaterial({
    uniforms: { uPixelScale: { value: 1000 } },
    vertexShader: FIREWORK_VERTEX,
    fragmentShader: FIREWORK_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  disposables.push(fireworkMaterial);
  const palettes = createFireworkPalettes();
  const bursts: FireworkBurst[] = [];
  let autoBurstTimer = options.reducedMotion ? Number.POSITIVE_INFINITY : 0.7;
  let reduced = options.reducedMotion;
  const maxBursts = options.lowPower ? 5 : 8;

  const spawnBurst = (delay: number, rngBurst: Rng, wide = false): void => {
    while (bursts.length >= maxBursts) {
      const oldest = bursts.shift();
      if (oldest) {
        group.remove(oldest.points);
        oldest.geometry.dispose();
      }
    }
    const side = rngBurst() > 0.5 ? 1 : -1;
    const origin = new THREE.Vector3(
      wide ? rr(rngBurst, -26, 26) : side * rr(rngBurst, 8, 25) + rr(rngBurst, -2, 2),
      rr(rngBurst, 22.5, 32.5),
      rr(rngBurst, -52, -66),
    );
    const palette = pickOne(rngBurst, palettes);
    const directions = options.lowPower ? 48 : 68;
    const trailLayers = 3;
    const count = directions * trailLayers;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const sparkLives = new Float32Array(count);
    const baseAlpha = new Float32Array(count);
    const alpha = new Float32Array(count);
    const speedBase = rr(rngBurst, 8.0, 12.8);
    const trailSpeedFactors = [1, 0.58, 0.3];
    const trailAlpha = [1, 0.56, 0.36];
    const trailSize = [1, 0.76, 0.6];
    const twist = rngBurst() * TAU;

    let index = 0;
    for (let d = 0; d < directions; d++) {
      const y = 1 - (2 * (d + 0.5)) / directions;
      const radial = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = d * 2.399963 + twist + rr(rngBurst, -0.13, 0.13);
      const dirX = Math.cos(theta) * radial;
      const dirY = y;
      const dirZ = Math.sin(theta) * radial;
      const speed = speedBase * rr(rngBurst, 0.86, 1.12);
      const mix = rngBurst();
      const inside = rngBurst() > 0.72;
      const baseColor = inside ? palette[1].clone().lerp(palette[0], 0.25) : palette[0].clone().lerp(palette[1], mix * 0.7);
      for (let layer = 0; layer < trailLayers; layer++) {
        const i3 = index * 3;
        positions[i3] = origin.x;
        positions[i3 + 1] = origin.y;
        positions[i3 + 2] = origin.z;
        const layerSpeed = speed * trailSpeedFactors[layer];
        velocities[i3] = dirX * layerSpeed;
        velocities[i3 + 1] = dirY * layerSpeed + (layer === 0 ? 0 : 0.6);
        velocities[i3 + 2] = dirZ * layerSpeed;
        const layerColor = layer === 0 ? baseColor : baseColor.clone().lerp(palette[1], 0.4 + layer * 0.14);
        colors[i3] = layerColor.r;
        colors[i3 + 1] = layerColor.g;
        colors[i3 + 2] = layerColor.b;
        sizes[index] = rr(rngBurst, 0.72, 1.02) * trailSize[layer];
        sparkLives[index] = rr(rngBurst, 0.82, 1.18) * (layer === 0 ? 1 : 0.9);
        baseAlpha[index] = trailAlpha[layer] * rr(rngBurst, 0.82, 1.0);
        alpha[index] = 0;
        index++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const points = new THREE.Points(geometry, fireworkMaterial);
    points.frustumCulled = false;
    points.name='Pháo hoa';
    points.visible = false;
    points.renderOrder = 6;
    group.add(points);
    bursts.push({
      points,
      geometry,
      positions,
      velocities,
      sizes,
      sparkLives,
      baseAlpha,
      alpha,
      age: -delay,
      delay,
      life: rr(rngBurst, 2.25, 3.1),
    });
  };

  const triggerFireworks = (count = 1): void => {
    if(reduced)return;
    const localRng = mulberry32((Date.now() & 0xfffffff) ^ Math.floor(performance.now() * 1000));
    const total = Math.min(4, Math.max(1, count));
    for (let k = 0; k < total; k++) spawnBurst(k * rr(localRng, 0.2, 0.34), localRng, total > 2);
  };

  /* ------------------------------ Blossom petals ---------------------------- */

  const petalGeometry=fallShape(false),blade=fallShape(true),petalMaterial=fallMaterial();
  disposables.push(petalGeometry, blade, petalMaterial);
  const petalCount=options.lowPower?80:170;
  const petals = new THREE.InstancedMesh(petalGeometry, petalMaterial, petalCount);
  const leaves = new THREE.InstancedMesh(blade,petalMaterial,options.lowPower?17:38);
  const petalPalette = ['#ffd166', '#ffe4a0', '#ffbf4a', '#ff9f3a'].map((c) => linear(c));
  const leafPalette=['#bc9b47','#87a23a','#bd8531','#829a48','#cb993f'].map(c=>linear(c));
  for(const cloud of [petals,leaves]){
    cloud.renderOrder=2;
    for(let i=0;i<cloud.count;i++)cloud.setColorAt(i,pickOne(rng,cloud===leaves?leafPalette:petalPalette));
    if(cloud.instanceColor)cloud.instanceColor.needsUpdate=true;
  }
  const flutter=shed(group,petals,options.crown,false);
  const drift=shed(group,leaves,options.crown,true);

  const fallenCount = options.lowPower ? 150 : 260;
  const fallen = new THREE.InstancedMesh(petalGeometry, new THREE.MeshBasicMaterial({
    color: '#ffffff',
    side: THREE.DoubleSide,
    toneMapped: false,
  }), fallenCount);
  disposables.push(fallen.material);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < fallenCount; i++) {
    const angle = rng() * TAU;
    const radius = Math.sqrt(rng()) * 10.3 + 0.4;
    dummy.position.set(Math.cos(angle)*radius,(radius<2.36?.357:.071)+rng()*.009,Math.sin(angle)*radius-.4);
    dummy.rotation.set(-Math.PI/2+rr(rng,-.094,.094),rng()*TAU,0,'YXZ');
    dummy.scale.setScalar(rr(rng, .044, .097));
    dummy.updateMatrix();
    fallen.setMatrixAt(i, dummy.matrix);
    fallen.setColorAt(i, pickOne(rng, petalPalette));
  }
  fallen.instanceMatrix.needsUpdate = true;
  if (fallen.instanceColor) fallen.instanceColor.needsUpdate = true;
  fallen.frustumCulled = true;
  fallen.renderOrder = 1;
  group.add(fallen);

  /* ------------------------------- Fireflies ------------------------------- */

  const fireflyCount = options.lowPower ? 36 : 74;
  const fireflyGeometry = new THREE.BufferGeometry();
  const fireflyBase: number[] = [];
  const fireflyPositions = new Float32Array(fireflyCount*3);
  const fireflyPhase: number[] = [];
  for (let i = 0; i < fireflyCount; i++) {
    let x: number;
    let y: number;
    let z: number;
    const region = rng();
    if (region < 0.36) {
      x = rr(rng, -31, -19.5);
      y = rr(rng, 0.5, 2.6);
      z = rr(rng, -18, 23);
    } else if (region < 0.62) {
      x = rr(rng, 14, 38);
      y = rr(rng, 0.6, 4.2);
      z = rr(rng, -32, -6);
    } else {
      x = (rng() > 0.5 ? 1 : -1) * rr(rng, 5.5, 11);
      y = rr(rng, 0.7, 4.5);
      z = rr(rng, 26, 37);
    }
    fireflyBase.push(x, y, z);
    fireflyPositions.set([x,y,z],i*3);
    fireflyPhase.push(rng() * TAU);
  }
  fireflyGeometry.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const fireflyMaterial = new THREE.PointsMaterial({
    map: t.glow,
    color: '#ffe390',
    size: 0.34,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const fireflies = new THREE.Points(fireflyGeometry, fireflyMaterial);
  fireflies.name='Đom đóm';
  fireflies.frustumCulled = false;
  fireflies.renderOrder = 5;
  group.add(fireflies);
  disposables.push(fireflyGeometry, fireflyMaterial);

  /* --------------------------------- Update -------------------------------- */

  const setReducedMotion = (value: boolean): void => {
    reduced = value;
    petals.visible = leaves.visible = !value;
    fireflies.visible = !value;
    if (value) {
      autoBurstTimer = Number.POSITIVE_INFINITY;
      for (const burst of bursts) {
        group.remove(burst.points);
        burst.geometry.dispose();
      }
      bursts.length = 0;
    } else {
      autoBurstTimer = Math.min(autoBurstTimer, 0.8);
    }
  };

  const update = (time: number, dt: number): void => {
    if(reduced)return;
    starMat.uniforms.uTime.value = time;
    for (const cloud of clouds) {
      cloud.sprite.position.x = cloud.baseX + Math.sin(time * 0.012 * cloud.drift + cloud.phase) * 5.5;
      cloud.sprite.position.y = cloud.baseY + Math.sin(time * 0.018 + cloud.phase) * 0.9;
    }

    if (!reduced) {
      autoBurstTimer -= dt;
      if (autoBurstTimer <= 0) {
        const autoRng = mulberry32((Math.floor(time * 1000) + 77) & 0x7fffffff);
        spawnBurst(0, autoRng, autoRng() > 0.78);
        if (autoRng() > 0.72) spawnBurst(rr(autoRng, 0.35, 0.6), autoRng);
        autoBurstTimer = rr(autoRng, 1.9, 3.15);
      }
    }

    for (let b = bursts.length - 1; b >= 0; b--) {
      const burst = bursts[b];
      burst.age += dt;
      if (burst.age < 0) continue;
      if (!burst.points.visible) burst.points.visible = true;
      if (burst.age > burst.life * 1.24) {
        group.remove(burst.points);
        burst.geometry.dispose();
        bursts.splice(b, 1);
        continue;
      }
      // Exact displacement with linear drag and constant gravity, including
      // only the part of the first slow frame after the scheduled ignition.
      const live = Math.min(burst.age,dt);
      const drag = Math.exp(-live * .58), step=(1-drag)/.58, terminal=3.4/.58;
      const p = burst.positions;
      const v = burst.velocities;
      const a = burst.alpha;
      for (let i = 0; i < a.length; i++) {
        const i3 = i * 3;
        const local = burst.age / (burst.life * burst.sparkLives[i]);
        if (local >= 1) {
          a[i] = 0;
          continue;
        }
        p[i3] += v[i3] * step;
        p[i3 + 1] += v[i3 + 1] * step - terminal*(live-step);
        p[i3 + 2] += v[i3 + 2] * step;
        v[i3] *= drag;
        v[i3 + 1] = v[i3 + 1] * drag - 3.4 * step;
        v[i3 + 2] *= drag;
        const fadeIn = Math.min(1, local / 0.07);
        const fadeOut = Math.pow(1 - Math.max(0, (local - 0.07) / 0.93), 1.45);
        a[i] = burst.baseAlpha[i] * fadeIn * fadeOut;
      }
      burst.geometry.attributes.position.needsUpdate = true;
      burst.geometry.attributes.aAlpha.needsUpdate = true;
    }

    if (!reduced) {
      flutter(time);
      drift(time);
      for (let i = 0; i < fireflyCount; i++) {
        const phase = fireflyPhase[i];
        const i3 = i * 3;
        fireflyPositions[i3] = fireflyBase[i3] + Math.sin(time * 0.46 + phase) * 0.72;
        fireflyPositions[i3 + 1] = fireflyBase[i3 + 1] + Math.sin(time * 0.78 + phase * 1.8) * 0.42;
        fireflyPositions[i3 + 2] = fireflyBase[i3 + 2] + Math.cos(time * 0.38 + phase * 1.2) * 0.72;
      }
      fireflyGeometry.attributes.position.needsUpdate = true;
    }
  };

  const setViewport = (bufferHeight: number, fov: number, pixelRatio: number): void => {
    starMat.uniforms.uPixelRatio.value = pixelRatio;
    fireworkMaterial.uniforms.uPixelScale.value = bufferHeight / (2 * Math.tan((fov * Math.PI) / 360));
  };

  setReducedMotion(options.reducedMotion);

  const dispose = (): void => {
    for (const burst of bursts) burst.geometry.dispose();
    bursts.length = 0;
    disposables.forEach((item) => item.dispose());
    group.removeFromParent();
    group.clear();
  };

  return { group, update, setReducedMotion, triggerFireworks, setViewport, dispose };
}
