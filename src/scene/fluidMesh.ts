import * as THREE from 'three';
import type { Fluid } from './riverFluid';
import type { FluidVelocity } from './riverFluid';

export interface FluidSurfaceMesh {
  mesh: THREE.Mesh;
  /** Live vertex heights (local y, metres of deviation from the rest level). */
  positions: Float32Array;
  normals: Float32Array;
  /** Pull heights and finite-difference normals out of the solver; allocates nothing. */
  update(fluid: Fluid): void;
}

export interface FluidMeshOptions {
  /**
   * 'channel': rectangular grid, local x/z span the full solver extents.
   * 'disc': the solver grid covers the ellipse bounding box; vertices outside
   *         the unit ellipse are projected radially onto the rim (h = 0 there).
   */
  shape?: 'channel' | 'disc';
}

/**
 * Build a dynamic BufferGeometry surface driven by a CPU Fluid. The mesh is
 * created in local solver coordinates (origin at the grid centre, +Y up), so
 * the caller only has to position it at the water's rest location.
 */
export function createFluidSurface(fluid: Fluid, material: THREE.Material, options: FluidMeshOptions = {}): FluidSurfaceMesh {
  const { nx, nz, dx, dz, width, depth } = fluid;
  const halfW = width / 2;
  const halfD = depth / 2;
  const disc = (options.shape ?? 'channel') === 'disc';
  const count = nx * nz;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  for (let iz = 0; iz < nz; iz++) {
    const restZ = -halfD + iz * dz;
    for (let ix = 0; ix < nx; ix++) {
      const idx = iz * nx + ix;
      let x = -halfW + ix * dx;
      let z = restZ;
      if (disc) {
        const r = Math.hypot(x / halfW, z / halfD);
        if (r > 1) {
          x /= r;
          z /= r;
        }
      }
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = 0;
      positions[idx * 3 + 2] = z;
      normals[idx * 3 + 1] = 1;
      uvs[idx * 2] = ix / (nx - 1);
      uvs[idx * 2 + 1] = iz / (nz - 1);
    }
  }

  const quads = (nx - 1) * (nz - 1);
  const indices = count > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
  let cursor = 0;
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      // +Y winding (x to the right, z towards the viewer): a -> c -> b, b -> c -> d.
      indices[cursor++] = a;
      indices[cursor++] = c;
      indices[cursor++] = b;
      indices[cursor++] = b;
      indices[cursor++] = c;
      indices[cursor++] = d;
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('normal', normAttr);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  // Static conservative bounds: waves are a few centimetres around y = 0, and
  // computing them once avoids per-frame bounding-sphere work / culling pops.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), Math.hypot(halfW, halfD) + 0.5);
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3(-halfW, -0.6, -halfD),
    new THREE.Vector3(halfW, 0.6, halfD),
  );

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = disc ? 'fluid-disc' : 'fluid-channel';
  mesh.userData.fluid = fluid;

  const inv2dx = 1 / (2 * dx);
  const inv2dz = 1 / (2 * dz);
  const update = (source: Fluid): void => {
    const H = source.h;
    for (let iz = 0; iz < nz; iz++) {
      const row = iz * nx;
      const rowPrev = (iz > 0 ? iz - 1 : 0) * nx;
      const rowNext = (iz < nz - 1 ? iz + 1 : nz - 1) * nx;
      for (let ix = 0; ix < nx; ix++) {
        const idx = row + ix;
        positions[idx * 3 + 1] = H[idx];
        const ixPrev = ix > 0 ? ix - 1 : 0;
        const ixNext = ix < nx - 1 ? ix + 1 : nx - 1;
        // Central differences on the grid (one-sided at the borders); normals
        // for a heightfield y = h(x,z) are normalize(-dh/dx, 1, -dh/dz).
        const sx = (H[row + ixNext] - H[row + ixPrev]) * inv2dx;
        const sz = (H[rowNext + ix] - H[rowPrev + ix]) * inv2dz;
        const inv = 1 / Math.sqrt(sx * sx + sz * sz + 1);
        normals[idx * 3] = -sx * inv;
        normals[idx * 3 + 1] = inv;
        normals[idx * 3 + 2] = -sz * inv;
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
  };

  return { mesh, positions, normals, update };
}

/* -------------------------------------------------------------------------- */
/*  World-space water body                                                    */
/* -------------------------------------------------------------------------- */

export interface WaterBodyOptions {
  /** Human-readable id: 'river', 'spring-basin', 'spring-pond'. */
  name: string;
  fluid: Fluid;
  material: THREE.Material;
  /** 'channel' for the river, 'disc' for a round or elliptical basin / pond. */
  shape?: 'channel' | 'disc';
  /** World position of the solver origin at the water's rest level, metres. */
  x: number;
  y: number;
  z: number;
  receiveShadow?: boolean;
  renderOrder?: number;
}

/**
 * A simulated water surface placed in the world. The solver works in local
 * metres around its own centre; this handle hides that offset and exposes
 * heights and velocities in world coordinates (y up, metres) so floating
 * objects, splashes and tests never need to know about the grid.
 */
export interface WaterBody {
  readonly name: string;
  readonly fluid: Fluid;
  readonly surface: FluidSurfaceMesh;
  readonly mesh: THREE.Mesh;
  /** World position of the solver origin at rest, metres. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** World-space surface elevation (metres) at a world (x, z). */
  heightAt(x: number, z: number): number;
  /** World-space vertical surface velocity (m/s) at a world (x, z). */
  verticalVelocityAt(x: number, z: number): number;
  /**
   * World-space surface velocity in m/s at a world (x, z): `u` along +x,
   * `w` along +z. Pass `out` to own the result; the default object is reused
   * by the next call.
   */
  velocityAt(x: number, z: number, out?: FluidVelocity): FluidVelocity;
  /** Advance the solver by dt seconds and refresh the deforming mesh. */
  step(dt: number): void;
  /** Reduced-motion mode: forcing/current off, surface settles flat. */
  setCalm(calm: boolean): void;
}

/**
 * Create the solver-driven surface mesh for `fluid`, position it at the rest
 * level (x, y, z) and wrap both in a world-space handle. The caller adds
 * `body.mesh` to the scene and calls `body.step(dt)` every frame.
 */
export function createWaterBody(options: WaterBodyOptions): WaterBody {
  const { name, fluid, material, shape = 'channel', x: ox, y: oy, z: oz } = options;
  const surface = createFluidSurface(fluid, material, { shape });
  const mesh = surface.mesh;
  mesh.userData.waterName = name;
  mesh.position.set(ox, oy, oz);
  mesh.renderOrder = options.renderOrder ?? 1;
  mesh.receiveShadow = options.receiveShadow ?? false;
  const halfW = fluid.width / 2;
  const halfD = fluid.depth / 2;
  const local: FluidVelocity = { u: 0, w: 0 };
  const body: WaterBody = {
    name,
    fluid,
    surface,
    mesh,
    x: ox,
    y: oy,
    z: oz,
    bounds: { minX: ox - halfW, maxX: ox + halfW, minZ: oz - halfD, maxZ: oz + halfD },
    heightAt(wx: number, wz: number): number {
      return oy + fluid.sampleHeight(wx - ox, wz - oz);
    },
    verticalVelocityAt(wx: number, wz: number): number {
      return fluid.sampleVerticalVelocity(wx - ox, wz - oz);
    },
    velocityAt(wx: number, wz: number, out?: FluidVelocity): FluidVelocity {
      return fluid.sampleVelocity(wx - ox, wz - oz, out ?? local);
    },
    step(dt: number): void {
      fluid.step(dt);
      surface.update(fluid);
    },
    setCalm(calm: boolean): void {
      fluid.setCalm(calm);
    },
  };
  mesh.userData.waterBody = body;
  return body;
}
