import { drainage,pavement } from '../land';
import { reachPaths } from '../reaches';
import { lanes } from '../plan';

/**
 * Pedestrian navigation for Làng Zen.
 *
 * The walker may only stand where Explorer's collision field allows it, so the
 * planner asks that same field (through `stand`) instead of trusting the
 * drawn lanes to be empty. It runs an 8-neighbour A* over a 0.3 m grid that
 * covers the journey, keeps the body footprint plus a comfort margin clear of
 * walls, beds, stalls and props, and charges extra for every metre walked off
 * the finished lanes published in `src/plan.ts`. Routes therefore keep to
 * the village streets where they can, step around whatever blocks them, and
 * still reach spots the lanes never touched (the west-bank orchard, doorsteps
 * tucked between flower beds). A string-pulling pass turns the grid cells into
 * a short list of corners; the caller walks them with Explorer, so every metre
 * of the journey is real first-person movement with collision.
 */

export type RoutePoint = [number, number];
/** Clearance query: can the walker's body stand at (x, z) with `margin` extra? */
export type StandCheck = (x: number, z: number, margin?: number) => boolean;

const CELL = 0.3; // metres between grid samples
const DIAG = Math.SQRT2;
const SEARCH_PAD = 10; // metres of planning room added around the two endpoints
const CLEARANCE_TRIES = [0.2, 0.08, 0]; // extra body margin, tried widest first
const CHECK_STEP = 0.1; // metres between clearance samples along a straight chord
const NEAR_CELLS = 4; // how many grid rings may separate an endpoint from its cell

const LANE_SAMPLE_SPACING = 0.6; // metres between samples along a lane polyline
const LANE_SLACK = 0.25; // metres of free play at the lane edge
const LANE_RAMP = 2.4; // metres off the lane over which the surcharge reaches full strength
const OFF_LANE_SURCHARGE = 1.3; // an off-lane metre costs up to 2.3x an on-lane metre

interface LaneSample {
  x: number;
  z: number;
  half: number;
}

let laneSampleCache: LaneSample[] | null = null;

function getLaneSamples(): LaneSample[] {
  if (laneSampleCache) return laneSampleCache;
  const out: LaneSample[] = [];
  for (const lane of [...lanes,...reachPaths]) {
    const half = lane[0] / 2;
    const pts = lane.slice(1) as [number, number][];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      const count = Math.max(1, Math.ceil(len / LANE_SAMPLE_SPACING));
      for (let k = 0; k < count; k++) {
        const t = k / count;
        out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, half });
      }
    }
    const last = pts[pts.length - 1];
    out.push({ x: last[0], z: last[1], half });
  }
  laneSampleCache = out;
  return out;
}

/** True when every interior sample of the chord a→b can be stood on. */
function segmentClear(
  a: RoutePoint,
  b: RoutePoint,
  stand: StandCheck,
  margin: number,
): boolean {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const steps = Math.ceil(len / CHECK_STEP);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!stand(a[0] + dx * t, a[1] + dz * t, margin)) return false;
  }
  return true;
}

function routeAtMargin(
  from: RoutePoint,
  to: RoutePoint,
  stand: StandCheck,
  margin: number,
): RoutePoint[] | null {
  const minX = Math.min(from[0], to[0]) - SEARCH_PAD;
  const maxX = Math.max(from[0], to[0]) + SEARCH_PAD;
  const minZ = Math.min(from[1], to[1]) - SEARCH_PAD;
  const maxZ = Math.max(from[1], to[1]) + SEARCH_PAD;
  const cols = Math.max(1, Math.ceil((maxX - minX) / CELL));
  const rows = Math.max(1, Math.ceil((maxZ - minZ) / CELL));
  const n = cols * rows;
  const cx = (i: number): number => minX + (i + 0.5) * CELL;
  const cz = (j: number): number => minZ + (j + 0.5) * CELL;

  // 0 = not evaluated yet, 1 = free at this margin, 2 = blocked. Shared by
  // every cell query for this attempt so Explorer is asked at most once per cell.
  const free = new Uint8Array(n);
  const cellFree = (i: number, j: number): boolean => {
    const id = j * cols + i;
    let v = free[id];
    if (v === 0) {
      v = stand(cx(i), cz(j), margin) ? 1 : 2;
      free[id] = v;
    }
    return v === 1;
  };

  // Cached off-lane weight (0 on a lane … 1 far from every lane).
  const rampCache = new Float32Array(n).fill(-1);
  const laneSamples = getLaneSamples();
  const rampAt = (i: number, j: number): number => {
    const id = j * cols + i;
    let v = rampCache[id];
    if (v < 0) {
      const x = cx(i);
      const z = cz(j);
      let best = drainage.drops ? pavement(x,z) : Infinity;
      if(best===Infinity)for (let s = 0; s < laneSamples.length; s++) {
        const sample = laneSamples[s];
        const dx = x - sample.x;
        const dz = z - sample.z;
        const d = Math.sqrt(dx * dx + dz * dz) - sample.half;
        if (d < best) best = d;
      }
      v = best > LANE_SLACK ? Math.min(1, (best - LANE_SLACK) / LANE_RAMP) : 0;
      rampCache[id] = v;
    }
    return v;
  };

  // Nearest free cell to an endpoint that a straight, clear walk connects to.
  const nearestCell = (p: RoutePoint): { i: number; j: number } | null => {
    const ci = Math.min(cols - 1, Math.max(0, Math.floor((p[0] - minX) / CELL)));
    const cj = Math.min(rows - 1, Math.max(0, Math.floor((p[1] - minZ) / CELL)));
    for (let r = 0; r <= NEAR_CELLS; r++) {
      let best: { i: number; j: number } | null = null;
      let bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = ci + di;
          const j = cj + dj;
          if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
          if (!cellFree(i, j)) continue;
          const centre: RoutePoint = [cx(i), cz(j)];
          const d = Math.hypot(centre[0] - p[0], centre[1] - p[1]);
          if (d >= bestD) continue;
          if (!segmentClear(p, centre, stand, margin)) continue;
          bestD = d;
          best = { i, j };
        }
      }
      if (best) return best;
    }
    return null;
  };

  const start = nearestCell(from);
  const goal = nearestCell(to);
  if (!start || !goal) return null;
  if (start.i === goal.i && start.j === goal.j) return [from, to];

  const si = start.j * cols + start.i;
  const gi = goal.j * cols + goal.i;
  const gx = cx(goal.i);
  const gz = cz(goal.j);
  const gScore = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);

  // Binary min-heap of (f, cell id); stale entries are skipped when popped.
  const heapF: number[] = [];
  const heapI: number[] = [];
  const push = (f: number, id: number): void => {
    let k = heapF.length;
    heapF.push(f);
    heapI.push(id);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapF[p] <= f) break;
      heapF[k] = heapF[p];
      heapI[k] = heapI[p];
      k = p;
    }
    heapF[k] = f;
    heapI[k] = id;
  };
  const pop = (): number => {
    const top = heapI[0];
    const lastF = heapF.pop() as number;
    const lastI = heapI.pop() as number;
    const size = heapF.length;
    if (size > 0) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= size) break;
        if (c + 1 < size && heapF[c + 1] < heapF[c]) c++;
        if (heapF[c] >= lastF) break;
        heapF[k] = heapF[c];
        heapI[k] = heapI[c];
        k = c;
      }
      heapF[k] = lastF;
      heapI[k] = lastI;
    }
    return top;
  };

  const heuristic = (x: number, z: number): number => Math.hypot(x - gx, z - gz);
  gScore[si] = 0;
  push(heuristic(cx(start.i), cz(start.j)), si);
  let found = false;
  while (heapF.length > 0) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === gi) {
      found = true;
      break;
    }
    const ci = cur % cols;
    const cj = (cur - ci) / cols;
    const g = gScore[cur];
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (di === 0 && dj === 0) continue;
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        if (!cellFree(ni, nj)) continue;
        // Diagonals may not squeeze past a blocked orthogonal neighbour.
        if (di !== 0 && dj !== 0 && (!cellFree(ci + di, cj) || !cellFree(ci, cj + dj))) continue;
        const nid = nj * cols + ni;
        if (closed[nid]) continue;
        const len = (di !== 0 && dj !== 0 ? DIAG : 1) * CELL;
        const step = len * (1 + OFF_LANE_SURCHARGE * rampAt(ni, nj));
        const ng = g + step;
        if (ng < gScore[nid]) {
          gScore[nid] = ng;
          parent[nid] = cur;
          push(ng + heuristic(cx(ni), cz(nj)), nid);
        }
      }
    }
  }
  if (!found) return null;

  // Rebuild the cell chain goal → start, then reverse it.
  const cells: RoutePoint[] = [];
  let cur = gi;
  for (let guard = 0; guard <= n; guard++) {
    const i = cur % cols;
    const j = (cur - i) / cols;
    cells.push([cx(i), cz(j)]);
    if (cur === si) break;
    cur = parent[cur];
    if (cur < 0) return null;
  }
  cells.reverse();

  const raw: RoutePoint[] = [[from[0], from[1]], ...cells, [to[0], to[1]]];
  const pts: RoutePoint[] = [];
  for (const p of raw) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-3) pts.push(p);
  }
  if (pts.length <= 2) return pts.length === 2 ? pts : [from, to];

  // String pulling: from each anchor jump to the farthest point still joined
  // by a straight walk that keeps the same clearance margin.
  const out: RoutePoint[] = [pts[0]];
  let anchor = 0;
  while (anchor < pts.length - 1) {
    let next = pts.length - 1;
    while (next > anchor + 1 && !segmentClear(pts[anchor], pts[next], stand, margin)) next--;
    out.push(pts[next]);
    anchor = next;
  }
  return out;
}

/**
 * Plan a walking route between two points on the village floor.
 *
 * `stand(x, z, margin)` must report whether a walker can stand at that spot
 * with `margin` extra metres of body clearance. Returns the polyline corners
 * (first = `from`, last = `to`) or null when no clear route exists.
 */
export function planRoute(
  from: RoutePoint,
  to: RoutePoint,
  stand: StandCheck = () => true,
): RoutePoint[] | null {
  if (
    !Number.isFinite(from[0]) || !Number.isFinite(from[1]) ||
    !Number.isFinite(to[0]) || !Number.isFinite(to[1])
  ) {
    return null;
  }
  if (!stand(from[0], from[1], 0) || !stand(to[0], to[1], 0)) return null;
  for (const margin of CLEARANCE_TRIES) {
    const route = routeAtMargin(from, to, stand, margin);
    if (route) return route;
  }
  return null;
}
