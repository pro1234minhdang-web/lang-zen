/**
 * riverFluid.ts — a pure CPU heightfield water solver.
 *
 * No DOM, no WebGL and no three.js import, so the same module can be imported
 * directly by Node (`node --experimental-strip-types`) and unit-tested.
 *
 * Model: a damped 2-D wave equation on a regular grid (heights `h` are metres
 * of deviation from the rest level, `v` is vertical surface velocity in m/s).
 *
 *   dh/dt = v
 *   dv/dt = c^2 * laplacian(h) - gamma * v + forcing(x, z, t)
 *
 * Plus:
 *  - an imposed steady downstream current (+z) that is fastest mid-channel and
 *    slowest at the banks; it advects the wave field with a stable in-place
 *    semi-Lagrangian / upwind backtrace each substep,
 *  - a handful of sinusoidal "seep / wind" wave makers that keep the surface
 *    alive without ever growing without bound (damping balances the input),
 *  - sponge bands at the ends of a channel / around the rim of an ellipse,
 *  - `calm` mode (prefers-reduced-motion): forcing and current are switched
 *    off and velocities are damped hard so the surface settles flat.
 *
 * Coordinates: local metres, origin at the centre of the grid.
 *   x in [-width/2, +width/2]  (cross-channel, +x is screen-right)
 *   z in [-depth/2, +depth/2]  (along-channel, +z is downstream)
 *
 * Every array is allocated once in the constructor; `step()` never allocates.
 */

export interface FluidSource {
  /** Grid column (fractional allowed), 0..nx-1 from -width/2 to +width/2. */
  ix: number;
  /** Grid row (fractional allowed), 0..nz-1 from -depth/2 to +depth/2. */
  iz: number;
  /** Peak forcing acceleration at the core, m/s^2. */
  amplitude: number;
  /** Gaussian sigma in metres (default 1.5 * min cell size). */
  radius?: number;
  /** Angular frequency, rad/s. 0 makes a constant (DC) source. Default 1.4. */
  omega?: number;
  /** Phase offset, rad. Default 0. */
  phase?: number;
}

export interface FluidOptions {
  /** World size of the grid along local x, metres. Default 8.2. */
  width?: number;
  /** World size of the grid along local z, metres. Default 96. */
  depth?: number;
  /** 'rect' (channel, fixed banks, sponge at both z ends) or 'ellipse' (disc / pond). Default 'rect'. */
  shape?: 'rect' | 'ellipse';
  /** Wave celerity, m/s. Default 1.55. */
  waveSpeed?: number;
  /** Linear velocity damping, 1/s. Default 0.16. */
  damping?: number;
  /** Velocity damping while calm, 1/s. Default 5. */
  calmDamping?: number;
  /** Steady downstream surface current mid-channel, m/s (+z). Default 0.34. */
  currentSpeed?: number;
  /** Current at the banks as a fraction of the mid-channel speed. Default 0.12. */
  bankSpeed?: number;
  /** Exponent of the cross-channel current profile (higher = more peaked mid-channel). Default 1.5. */
  profileExponent?: number;
  /** Sponge strength at the two z ends of a channel, 1/s. Default 1.2. */
  edgeDamping?: number;
  /** Width of the end sponge band in grid cells. Default 8. */
  edgeCells?: number;
  /** Sponge strength around the rim of an ellipse, 1/s. Default 1.5. */
  rimDamping?: number;
  /** Normalised radius (0..1) where the ellipse rim sponge starts. Default 0.76. */
  rimStart?: number;
  /** Slope-derived orbital surface velocity gain (times c). Default 0.42. */
  orbitalGain?: number;
  /** Largest internal substep, seconds. Default 1/60. */
  maxDt?: number;
  /** Wave makers. Omit for a deterministic default set; pass [] for still water. */
  sources?: FluidSource[];
}

/** Surface velocity in m/s. u = +x (cross-channel), w = +z (downstream). */
export interface FluidVelocity {
  u: number;
  w: number;
}

export interface FluidStats {
  /** Minimum surface deviation from rest, metres. */
  min: number;
  /** Maximum surface deviation from rest, metres. */
  max: number;
  /** Root-mean-square surface deviation, metres. */
  rms: number;
  /** Mean wave energy per unit area (0.5 v^2 + 0.5 c^2 |grad h|^2), (m/s)^2. */
  energy: number;
}

interface PreparedSource {
  cells: Int32Array;
  weights: Float32Array;
  amplitude: number;
  omega: number;
  phase: number;
}

const DEFAULT_SOURCES: readonly Required<FluidSource>[] = [
  { ix: 8.5, iz: 31, amplitude: 0.62, radius: 1.05, omega: 1.05, phase: 0.0 },
  { ix: 17.5, iz: 62, amplitude: 0.56, radius: 1.2, omega: 1.6, phase: 1.3 },
  { ix: 11.0, iz: 96, amplitude: 0.64, radius: 1.1, omega: 0.86, phase: 2.4 },
  { ix: 19.5, iz: 118, amplitude: 0.5, radius: 0.95, omega: 2.05, phase: 0.7 },
];

const clamp = (value: number, lo: number, hi: number): number => (value < lo ? lo : value > hi ? hi : value);

export class Fluid {
  readonly nx: number;
  readonly nz: number;
  readonly width: number;
  readonly depth: number;
  readonly dx: number;
  readonly dz: number;
  readonly shape: 'rect' | 'ellipse';
  readonly waveSpeed: number;
  readonly damping: number;
  readonly calmDamping: number;
  readonly currentSpeed: number;
  readonly bankSpeed: number;
  readonly profileExponent: number;
  readonly orbitalGain: number;
  readonly maxDt: number;

  /** Surface height deviation from rest, metres. Row-major: iz * nx + ix. */
  readonly h: Float32Array;
  /** Vertical surface velocity, m/s. Row-major: iz * nx + ix. */
  readonly v: Float32Array;

  /** Seconds of simulated time (advances even while calm). */
  time = 0;
  /** Reduced-motion mode: no forcing, no current, heavy damping; surface settles. */
  calm = false;

  private readonly mask: Uint8Array;
  private readonly sponge: Float32Array;
  private readonly colSpeed: Float32Array;
  /** Snapshot of h at the start of the wave pass so the explicit stencil never reads updated neighbours. */
  private readonly hOld: Float32Array;
  private readonly sources: PreparedSource[] = [];
  private readonly invDx2: number;
  private readonly invDz2: number;
  private readonly inv2dx: number;
  private readonly inv2dz: number;
  private readonly c2: number;
  private readonly halfW: number;
  private readonly halfD: number;
  private readonly velOut: FluidVelocity = { u: 0, w: 0 };

  constructor(nx: number, nz: number, options: FluidOptions = {}) {
    if (!(nx >= 5) || !(nz >= 5)) throw new Error('Fluid grid needs at least 5 x 5 nodes');
    this.nx = nx | 0;
    this.nz = nz | 0;
    this.width = options.width ?? 8.2;
    this.depth = options.depth ?? 96;
    this.dx = this.width / (this.nx - 1);
    this.dz = this.depth / (this.nz - 1);
    this.halfW = this.width / 2;
    this.halfD = this.depth / 2;
    this.shape = options.shape ?? 'rect';
    this.waveSpeed = options.waveSpeed ?? 1.55;
    this.damping = options.damping ?? 0.16;
    this.calmDamping = options.calmDamping ?? 5;
    this.currentSpeed = options.currentSpeed ?? 0.34;
    this.bankSpeed = options.bankSpeed ?? 0.12;
    this.profileExponent = options.profileExponent ?? 1.5;
    this.orbitalGain = options.orbitalGain ?? 0.42;
    this.maxDt = options.maxDt ?? 1 / 60;
    this.invDx2 = 1 / (this.dx * this.dx);
    this.invDz2 = 1 / (this.dz * this.dz);
    this.inv2dx = 1 / (2 * this.dx);
    this.inv2dz = 1 / (2 * this.dz);
    this.c2 = this.waveSpeed * this.waveSpeed;

    const total = this.nx * this.nz;
    this.h = new Float32Array(total);
    this.v = new Float32Array(total);
    this.hOld = new Float32Array(total);
    this.mask = new Uint8Array(total);
    this.sponge = new Float32Array(total);
    this.colSpeed = new Float32Array(this.nx);

    const edgeCells = Math.max(1, options.edgeCells ?? 8);
    const edgeDamping = options.edgeDamping ?? 1.2;
    const rimDamping = options.rimDamping ?? 1.5;
    const rimStart = clamp(options.rimStart ?? 0.76, 0.1, 0.99);
    const ellipse = this.shape === 'ellipse';
    for (let iz = 0; iz < this.nz; iz++) {
      const z = -this.halfD + iz * this.dz;
      for (let ix = 0; ix < this.nx; ix++) {
        const x = -this.halfW + ix * this.dx;
        const idx = iz * this.nx + ix;
        if (ellipse) {
          const r = Math.hypot(x / this.halfW, z / this.halfD);
          if (r <= 1) {
            this.mask[idx] = 1;
            if (r > rimStart) {
              const t = (r - rimStart) / (1 - rimStart);
              this.sponge[idx] = rimDamping * t * t;
            }
          }
        } else {
          const interior = ix > 0 && ix < this.nx - 1 && iz > 0 && iz < this.nz - 1;
          this.mask[idx] = interior ? 1 : 0;
          const edgeDist = Math.min(iz, this.nz - 1 - iz);
          if (interior && edgeDist < edgeCells) {
            const t = (edgeCells - edgeDist) / edgeCells;
            this.sponge[idx] = edgeDamping * t * t;
          }
        }
      }
    }

    // Cross-channel current profile: fastest mid-channel, slower at the banks.
    for (let ix = 0; ix < this.nx; ix++) {
      const s = clamp((-this.halfW + ix * this.dx) / this.halfW, -1, 1);
      const profile = Math.pow(Math.max(0, 1 - s * s), this.profileExponent);
      this.colSpeed[ix] = this.currentSpeed * (this.bankSpeed + (1 - this.bankSpeed) * profile);
    }

    const sources = options.sources ?? DEFAULT_SOURCES;
    for (const src of sources) {
      const sx = -this.halfW + src.ix * this.dx;
      const sz = -this.halfD + src.iz * this.dz;
      const sigma = Math.max(0.5 * Math.min(this.dx, this.dz), src.radius ?? 1.5 * Math.min(this.dx, this.dz));
      const reach = 3 * sigma;
      const ix0 = Math.max(1, Math.floor((sx - reach + this.halfW) / this.dx));
      const ix1 = Math.min(this.nx - 2, Math.ceil((sx + reach + this.halfW) / this.dx));
      const iz0 = Math.max(1, Math.floor((sz - reach + this.halfD) / this.dz));
      const iz1 = Math.min(this.nz - 2, Math.ceil((sz + reach + this.halfD) / this.dz));
      const cells: number[] = [];
      const weights: number[] = [];
      for (let iz = iz0; iz <= iz1; iz++) {
        const dz = -this.halfD + iz * this.dz - sz;
        for (let ix = ix0; ix <= ix1; ix++) {
          const idx = iz * this.nx + ix;
          if (!this.mask[idx]) continue;
          const dx = -this.halfW + ix * this.dx - sx;
          const w = Math.exp(-(dx * dx + dz * dz) / (2 * sigma * sigma));
          if (w < 1e-3) continue;
          cells.push(idx);
          weights.push(w);
        }
      }
      this.sources.push({
        cells: Int32Array.from(cells),
        weights: Float32Array.from(weights),
        amplitude: src.amplitude,
        omega: src.omega ?? 1.4,
        phase: src.phase ?? 0,
      });
    }
  }

  /** Reduced-motion toggle. While calm the surface settles flat and the current reads zero. */
  setCalm(calm: boolean): void {
    this.calm = calm === true;
  }

  /** Zero the fields and clock. */
  reset(): void {
    this.h.fill(0);
    this.v.fill(0);
    this.time = 0;
  }

  /**
   * Advance by `dt` seconds using equal substeps no larger than `maxDt`, so the
   * explicit wave step stays stable no matter how large the caller's frame time
   * was. Non-finite and non-positive dt values are ignored.
   */
  step(dt: number): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const safe = Math.min(dt, 0.5);
    const substeps = Math.max(1, Math.ceil(safe / this.maxDt - 1e-9));
    const h = safe / substeps;
    for (let s = 0; s < substeps; s++) this.substep(h);
  }

  private substep(h: number): void {
    const { nx, nz, h: H, v: V, mask, sponge } = this;
    const t = this.time;

    // 1. Wave makers: sinusoidal acceleration injected into vertical velocity.
    if (!this.calm) {
      for (let s = 0; s < this.sources.length; s++) {
        const src = this.sources[s];
        const f = h * src.amplitude * Math.sin(src.omega * t + src.phase);
        if (f === 0) continue;
        const cells = src.cells;
        const weights = src.weights;
        for (let k = 0; k < cells.length; k++) V[cells[k]] += f * weights[k];
      }
    }

    // 2. Advect the existing wave field downstream (+z) with the current.
    //    In-place forward sweep: row iz reads already-updated rows <= iz, which
    //    is a stable implicit upwind / semi-Lagrangian backtrace and allocates nothing.
    if (!this.calm && this.currentSpeed > 0) {
      for (let ix = 1; ix < nx - 1; ix++) {
        const offset = (this.colSpeed[ix] * h) / this.dz;
        if (offset < 1e-9) continue;
        for (let iz = 1; iz < nz - 1; iz++) {
          const idx = iz * nx + ix;
          if (!mask[idx]) continue;
          const k = iz - offset;
          let k0 = Math.floor(k);
          let fr = k - k0;
          if (k0 < 0) {
            k0 = 0;
            fr = 0;
          }
          const a = k0 * nx + ix;
          const b = (k0 + 1) * nx + ix;
          H[idx] = H[a] * (1 - fr) + H[b] * fr;
          V[idx] = V[a] * (1 - fr) + V[b] * fr;
        }
      }
    }

    // 3. Damped wave equation with implicit velocity damping (unconditionally
    //    stable in the damping term) and an optional calm-mode height relax.
    const c2 = this.c2;
    const invDx2 = this.invDx2;
    const invDz2 = this.invDz2;
    const baseDamp = this.calm ? this.calmDamping : this.damping;
    const calmRelax = this.calm ? Math.min(0.5, this.calmDamping * 0.25 * h) : 0;
    // The wave pass is explicit: every Laplacian must be evaluated on the same
    // pre-step height snapshot. (Reading h in place row by row is unstable.)
    const H0 = this.hOld;
    H0.set(H);
    for (let iz = 1; iz < nz - 1; iz++) {
      const row = iz * nx;
      for (let ix = 1; ix < nx - 1; ix++) {
        const idx = row + ix;
        if (!mask[idx]) continue;
        const cur = H0[idx];
        const lap =
          (H0[idx - 1] + H0[idx + 1] - 2 * cur) * invDx2 +
          (H0[idx - nx] + H0[idx + nx] - 2 * cur) * invDz2;
        const vel = (V[idx] + h * c2 * lap) / (1 + h * (baseDamp + sponge[idx]));
        V[idx] = vel;
        let height = cur + h * vel;
        if (calmRelax > 0) height -= height * calmRelax;
        H[idx] = height;
      }
    }

    this.time = t + h;
  }

  /**
   * Splash impulse: adds `amount` m/s of vertical velocity around grid cell
   * (ix, iz) with a Gaussian falloff of `radius` cells (default 1).
   */
  disturb(ix: number, iz: number, amount: number, radius = 1): void {
    if (!Number.isFinite(amount) || amount === 0) return;
    const { nx, nz } = this;
    const cx = clamp(ix, 0, nx - 1);
    const cz = clamp(iz, 0, nz - 1);
    const r = Math.max(0.35, radius);
    const reach = Math.ceil(3 * r);
    const ix0 = Math.max(0, Math.round(cx) - reach);
    const ix1 = Math.min(nx - 1, Math.round(cx) + reach);
    const iz0 = Math.max(0, Math.round(cz) - reach);
    const iz1 = Math.min(nz - 1, Math.round(cz) + reach);
    const inv = 1 / (2 * r * r);
    for (let jz = iz0; jz <= iz1; jz++) {
      for (let jx = ix0; jx <= ix1; jx++) {
        const idx = jz * nx + jx;
        if (!this.mask[idx]) continue;
        const d2 = (jx - cx) * (jx - cx) + (jz - cz) * (jz - cz);
        this.v[idx] += amount * Math.exp(-d2 * inv);
      }
    }
  }

  /**
   * Bilinear surface deviation (metres from rest) at local (x, z). Samples
   * outside the grid clamp to the nearest edge.
   */
  sampleHeight(x: number, z: number): number {
    const { nx, nz, h: H } = this;
    const fx = clamp((x + this.halfW) / this.dx, 0, nx - 1);
    const fz = clamp((z + this.halfD) / this.dz, 0, nz - 1);
    const ix0 = Math.floor(fx);
    const iz0 = Math.floor(fz);
    const ix1 = ix0 + 1 < nx ? ix0 + 1 : ix0;
    const iz1 = iz0 + 1 < nz ? iz0 + 1 : iz0;
    const tx = fx - ix0;
    const tz = fz - iz0;
    const a = H[iz0 * nx + ix0] * (1 - tx) + H[iz0 * nx + ix1] * tx;
    const b = H[iz1 * nx + ix0] * (1 - tx) + H[iz1 * nx + ix1] * tx;
    return a * (1 - tz) + b * tz;
  }

  /** Vertical surface velocity (m/s) at local (x, z), bilinear. */
  sampleVerticalVelocity(x: number, z: number): number {
    const { nx, nz, v: V } = this;
    const fx = clamp((x + this.halfW) / this.dx, 0, nx - 1);
    const fz = clamp((z + this.halfD) / this.dz, 0, nz - 1);
    const ix0 = Math.floor(fx);
    const iz0 = Math.floor(fz);
    const ix1 = ix0 + 1 < nx ? ix0 + 1 : ix0;
    const iz1 = iz0 + 1 < nz ? iz0 + 1 : iz0;
    const tx = fx - ix0;
    const tz = fz - iz0;
    const a = V[iz0 * nx + ix0] * (1 - tx) + V[iz0 * nx + ix1] * tx;
    const b = V[iz1 * nx + ix0] * (1 - tx) + V[iz1 * nx + ix1] * tx;
    return a * (1 - tz) + b * tz;
  }

  /**
   * Local surface velocity in m/s: slope-derived orbital velocity
   * (-orbitalGain * c * grad h) plus the imposed downstream current (+z,
   * strongest mid-channel, weakest at the banks). While calm the current is
   * zero. The returned object is reused by the next call.
   */
  sampleVelocity(x: number, z: number, out: FluidVelocity = this.velOut): FluidVelocity {
    const eps = Math.min(this.dx, this.dz) * 0.75;
    const dhdx = (this.sampleHeight(x + eps, z) - this.sampleHeight(x - eps, z)) / (2 * eps);
    const dhdz = (this.sampleHeight(x, z + eps) - this.sampleHeight(x, z - eps)) / (2 * eps);
    const s = clamp(x / this.halfW, -1, 1);
    const profile = Math.pow(Math.max(0, 1 - s * s), this.profileExponent);
    const flow = this.calm ? 0 : this.currentSpeed * (this.bankSpeed + (1 - this.bankSpeed) * profile);
    const orbital = -this.orbitalGain * this.waveSpeed;
    out.u = orbital * dhdx;
    out.w = flow + orbital * dhdz;
    return out;
  }

  /** Current speed at local x without any wave orbital term (m/s, +z). */
  currentAt(x: number): number {
    if (this.calm) return 0;
    const s = clamp(x / this.halfW, -1, 1);
    return this.currentSpeed * (this.bankSpeed + (1 - this.bankSpeed) * Math.pow(Math.max(0, 1 - s * s), this.profileExponent));
  }

  /** Surface statistics over the wet nodes. Allocates one small plain object. */
  stats(): FluidStats {
    const { nx, nz, h: H, v: V, mask } = this;
    let min = Infinity;
    let max = -Infinity;
    let sumH2 = 0;
    let energy = 0;
    let count = 0;
    const c2 = this.c2;
    for (let iz = 1; iz < nz - 1; iz++) {
      const row = iz * nx;
      for (let ix = 1; ix < nx - 1; ix++) {
        const idx = row + ix;
        if (!mask[idx]) continue;
        const cur = H[idx];
        if (cur < min) min = cur;
        if (cur > max) max = cur;
        sumH2 += cur * cur;
        const sx = (H[idx + 1] - H[idx - 1]) * this.inv2dx;
        const sz = (H[idx + nx] - H[idx - nx]) * this.inv2dz;
        energy += 0.5 * V[idx] * V[idx] + 0.5 * c2 * (sx * sx + sz * sz);
        count++;
      }
    }
    if (count === 0) return { min: 0, max: 0, rms: 0, energy: 0 };
    return { min, max, rms: Math.sqrt(sumH2 / count), energy: energy / count };
  }
}

/** Create a fluid grid. `nx` nodes across (x), `nz` nodes along the flow (z). */
export function createFluid(nx: number, nz: number, options: FluidOptions = {}): Fluid {
  return new Fluid(nx, nz, options);
}

export interface BuoyantOptions {
  /** Mass, kg. Default 0.2. */
  mass?: number;
  /** Waterplane area, m^2. Default 0.016. */
  area?: number;
  /** Hull height that can be submerged, m. Default 0.14. */
  height?: number;
  /** Water density, kg/m^3. Default 1000. */
  waterDensity?: number;
  /** Gravity, m/s^2. Default 9.81. */
  gravity?: number;
  /** Linear vertical drag, N*s/m. Default 1.8. */
  linearDrag?: number;
  /** Quadratic vertical drag, N*s^2/m^2. Default 1.2. */
  quadraticDrag?: number;
}

/**
 * A small one-degree-of-freedom buoyant body (paper boat / lotus lantern).
 * `y` is the hull bottom elevation in world metres. Each step integrates:
 *
 *   F = rho * g * A * submerged - m * g - drag * (vy - waterVy)
 *
 * with submerged = clamp(surfaceY - y, 0, height). It is independent of the
 * solver so it can be unit-tested with a fixed or a moving water level; at
 * rest it settles at y = surfaceY - mass / (rho * A), i.e. its draft.
 */
export class BuoyantBody {
  readonly mass: number;
  readonly area: number;
  readonly height: number;
  readonly waterDensity: number;
  readonly gravity: number;
  readonly linearDrag: number;
  readonly quadraticDrag: number;
  /** Equilibrium draft, metres: mass / (waterDensity * area). */
  readonly draft: number;
  y: number;
  vy: number;

  constructor(options: BuoyantOptions = {}, y = 0, vy = 0) {
    this.mass = options.mass ?? 0.2;
    this.area = options.area ?? 0.016;
    this.height = options.height ?? 0.14;
    this.waterDensity = options.waterDensity ?? 1000;
    this.gravity = options.gravity ?? 9.81;
    this.linearDrag = options.linearDrag ?? 1.8;
    this.quadraticDrag = options.quadraticDrag ?? 1.2;
    this.draft = this.mass / (this.waterDensity * this.area);
    this.y = y;
    this.vy = vy;
  }

  reset(y: number, vy = 0): void {
    this.y = y;
    this.vy = vy;
  }

  /** Advance the body by dt against a water surface at `surfaceY` moving at `waterVy` (m/s). */
  step(dt: number, surfaceY: number, waterVy = 0): void {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    const safe = Math.min(dt, 0.25);
    const substeps = Math.max(1, Math.ceil(safe * 120 - 1e-9));
    const h = safe / substeps;
    const { mass, area, height, waterDensity, gravity, linearDrag, quadraticDrag } = this;
    for (let s = 0; s < substeps; s++) {
      const submerged = clamp(surfaceY - this.y, 0, height);
      const relV = this.vy - waterVy;
      const buoyancy = waterDensity * gravity * area * submerged;
      const weight = mass * gravity;
      const drag = linearDrag * relV + quadraticDrag * relV * Math.abs(relV);
      const accel = (buoyancy - weight - drag) / mass;
      this.vy += accel * h;
      this.y += this.vy * h;
    }
  }
}
