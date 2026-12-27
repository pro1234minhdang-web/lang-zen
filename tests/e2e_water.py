"""Evidence run for the simulated water: river, spring basin and lotus pond.

Checks the live bundle in a real browser with motion enabled (not reduced):
  * the three water bodies exist, are in the scene, and replaced the old static
    planes/cylinders (one material/mesh each, solver-sized topology);
  * mesh vertices follow the solver, deform over time and get tilted normals;
  * world-space sampling agrees with the solver, the channel has a fastest-mid
    current and a slow bank current that both vanish in calm mode;
  * floating lotus lanterns are buoyant bodies: they bob with the simulated
    surface, lag/follow within a small gap, drift downstream with the current,
    and their additive glow points follow them;
  * reduced motion calms all three surfaces to flat and stops the current,
    and normal motion lets them grow again.
Screenshots of the river, spring basin and lotus pond are saved as evidence.

Run:  $env:LANGZEN_BASE='http://127.0.0.1:4186/'; python tests/e2e_water.py
"""
import json
import math
import os
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright
from frames import chrome_args

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pottery_e2e import BASE, EVIDENCE, attach_logs, enter_explore, ev, wait_ready  # noqa: E402

OUT = EVIDENCE / "water-e2e-results.json"
CHECKS = []
OBS = {}


def check(name, condition, detail=""):
    text = detail if isinstance(detail, str) else json.dumps(detail, ensure_ascii=False, default=str)
    text = text[:1200]
    CHECKS.append({"name": name, "pass": bool(condition), "detail": text})
    print(("PASS" if condition else "FAIL"), "-", name, "|", text, flush=True)
    if not condition:
        raise AssertionError(f"{name}: {text}")


def shot(page, name):
    path = EVIDENCE / name
    page.screenshot(path=str(path))
    return str(path)


INVENTORY = """() => {
  const H = window.__LANG_ZEN__; const w = H.world; const scene = w.scene;
  const bodies = w.waterBodies || [];
  const info = bodies.map(b => {
    const g = b.mesh.geometry; const f = b.fluid;
    return {
      name: b.name, meshName: b.mesh.name, waterName: b.mesh.userData.waterName,
      inScene: !!b.mesh.parent && b.mesh.parent.type !== null,
      parent: b.mesh.parent ? (b.mesh.parent.name || b.mesh.parent.type) : null,
      pos: b.mesh.position.toArray(), bounds: b.bounds,
      nx: f.nx, nz: f.nz, dx: f.dx, dz: f.dz, width: f.width, depth: f.depth, shape: f.shape,
      vertices: g.attributes.position.count, indices: g.index.count,
      indexed: !!g.index, dynamic: g.attributes.position.usage === 35048,
      restY: b.y, heightOk: Number.isFinite(b.heightAt(b.x, b.z)),
    };
  });
  const riverMat = w.riverFluid.mesh.material;
  // Each live surface has independent mirror strength, even though all
  // three use one shared projection texture.
  const surfaceMats = bodies.map(b=>b.mesh.material);
  const consumers = surfaceMats.map(()=>0);
  let legacyPlane = 0, legacyCyl = 0, fluidChannelCount = 0, fluidDiscCount = 0;
  scene.traverse(o => {
    if (o.name === 'fluid-channel') fluidChannelCount++;
    if (o.name === 'fluid-disc') fluidDiscCount++;
    if (!o.isMesh) return;
    surfaceMats.forEach((m,i)=>{if(m===o.material)consumers[i]++});
    const g = o.geometry;
    if (g && g.type === 'PlaneGeometry' && g.parameters && Math.abs(g.parameters.width - 8.2) < 1e-6 && Math.abs(g.parameters.height - 96) < 1e-6) legacyPlane++;
    if (g && g.type === 'CylinderGeometry' && g.parameters) {
      const p = g.parameters;
      if ((Math.abs(p.radiusTop - 1) < 0.06 && Math.abs(p.height - 0.084) < 1e-6) || (Math.abs(p.radiusTop - 0.682) < 1e-6 && Math.abs(p.height - 0.031) < 1e-6)) legacyCyl++;
    }
  });
  return {
    active: H.mode, names: bodies.map(b => b.name), info,
    riverIsHandle: w.riverFluid === bodies[0],
    distinctWaterMaterials:new Set(surfaceMats).size,consumers,legacyPlane,legacyCyl,
    fluidChannelCount, fluidDiscCount,
    reducedMotionQuery: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}"""


def body_state():
    """JS function: stats + mesh deviation for one water body (pass its name as the evaluate argument)."""
    return """(name) => {
      const b = window.__LANG_ZEN__.world.waterBodies.find(x => x.name === name);
      const f = b.fluid; const g = b.mesh.geometry; const pos = g.attributes.position; const nor = g.attributes.normal;
      const s = f.stats();
      let minY = 1e9, maxY = -1e9, sum2 = 0, tilted = 0, maxTilt = 0, wetSum = 0, wetN = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i); if (y < minY) minY = y; if (y > maxY) maxY = y; sum2 += y * y;
        // Count any measurable tilt. River swells are long (5-9 m), so their
        // slopes are gentle (~0.015) and |normal.y - 1| is only ~1e-4; the
        // fine ripples visible on the river come from the scrolling bump map.
        const t = Math.abs(nor.getY(i) - 1); if (t > 0.00002) tilted++; if (t > maxTilt) maxTilt = t;
        if (f.h[i] !== 0) { wetSum += y * y; wetN++; }
      }
      return { stats: s, meshMin: minY, meshMax: maxY, meshRms: Math.sqrt(sum2 / pos.count), wetRms: wetN ? Math.sqrt(wetSum / wetN) : 0, wetN, tilted, maxTilt, calm: f.calm, time: f.time };
    }"""


CONSISTENCY = """() => {
  const w = window.__LANG_ZEN__.world; const r = w.riverFluid, f = r.fluid;
  const pos = r.mesh.geometry.attributes.position; let maxDiff = 0;
  for (let k = 0; k < f.h.length; k += 13) maxDiff = Math.max(maxDiff, Math.abs(pos.getY(k) - f.h[k]));
  const local = [[1.0, -2.0], [-3.3, 14.2], [0.0, 0.0], [2.4, -0.4]];
  const sample = local.map(([x, z]) => ({ x, z, worldDelta: r.heightAt(r.x + x, r.z + z) - r.y, local: f.sampleHeight(x, z) }));
  return { maxDiff, sample, bounds: r.bounds, pos: r.mesh.position.toArray(), restY: r.y };
}"""


CURRENTS = """() => {
  const r = window.__LANG_ZEN__.world.riverFluid, f = r.fluid;
  const mid = { ...r.velocityAt(r.x, r.z) };
  const bank = { ...r.velocityAt(r.x + 3.7, r.z) };
  return { mid, bank, currentMid: f.currentAt(0), currentBank: f.currentAt(3.7), calm: f.calm };
}"""


EVOLVE_RIVER = """() => {
  const w = window.__LANG_ZEN__.world; const r = w.riverFluid, f = r.fluid;
  const vel = { u: 0, w: 0 }; let t = performance.now() / 1000;
  const series = []; let wMid = 0, wBank = 0; const N = 240;
  for (let i = 0; i < N; i++) {
    w.update(t, 1 / 60); t += 1 / 60;
    series.push(r.heightAt(r.x, r.z));
    wMid += r.velocityAt(r.x, r.z, vel).w;
    wBank += r.velocityAt(r.x + 3.7, r.z, vel).w;
  }
  let lo = 1e9, hi = -1e9, maxStep = 0;
  for (let i = 0; i < series.length; i++) { const h = series[i]; if (h < lo) lo = h; if (h > hi) hi = h; if (i) maxStep = Math.max(maxStep, Math.abs(h - series[i - 1])); }
  return { seconds: N / 60, lo, hi, range: hi - lo, maxStepPerFrame: maxStep, wMidMean: wMid / N, wBankMean: wBank / N, stats: f.stats() };
}"""


EVOLVE_SPRING = """(name) => {
  const w = window.__LANG_ZEN__.world; const b = w.waterBodies.find(x => x.name === name);
  const pts = name === 'spring-basin' ? [[b.x - 0.05, b.z + 0.33], [b.x + 0.2, b.z + 0.1], [b.x - 0.25, b.z - 0.15]]
                                      : [[b.x, b.z], [b.x + 0.8, b.z - 1.2], [b.x - 1.1, b.z + 0.6]];
  const series = pts.map(() => []); let t = performance.now() / 1000; const N = 240;
  for (let i = 0; i < N; i++) { w.update(t, 1 / 60); t += 1 / 60; if (i % 4 === 0) pts.forEach(([x, z], k) => series[k].push(b.heightAt(x, z) - b.y)); }
  const ranges = series.map(s => { let lo = 1e9, hi = -1e9; for (const h of s) { if (h < lo) lo = h; if (h > hi) hi = h; } return { lo, hi, range: hi - lo }; });
  return { seconds: N / 60, ranges, stats: b.fluid.stats() };
}"""


LANTERNS = """() => {
  const w = window.__LANG_ZEN__.world; const scene = w.scene;
  const folds = scene.getObjectByName('hoa-dang'); const candles = scene.getObjectByName('hoa-dang-candles');
  if (!folds || !candles) return { error: 'lantern meshes missing' };
  const n = candles.count; const fa = folds.instanceMatrix.array, ca = candles.instanceMatrix.array;
  const read = () => { const out = []; for (let i = 0; i < n; i++) { const cf = i * 16, ff = (8 * i) * 16;
      out.push({ x: ca[cf + 12], y: ca[cf + 13], z: ca[cf + 14], foldY: fa[ff + 13], foldX: fa[ff + 12], foldZ: fa[ff + 14] }); } return out; };
  const t0 = read(); const samples = Array.from({ length: n }, () => []);
  let t = performance.now() / 1000; const N = 240;
  for (let k = 0; k < N; k++) {
    w.update(t, 1 / 60); t += 1 / 60;
    if (k % 6 === 0) { const cur = read(); for (let i = 0; i < n; i++) {
      const surf = w.riverFluid.heightAt(cur[i].x, cur[i].z);
      samples[i].push({ y: cur[i].foldY, z: cur[i].z, x: cur[i].x, gap: Math.abs((cur[i].foldY - 0.0835) - surf), surf });
    } }
  }
  const t1 = read();
  const per = samples.map((sp, i) => { let lo = 1e9, hi = -1e9, gap = 0, surfLo = 1e9, surfHi = -1e9;
    for (const p of sp) { if (p.y < lo) lo = p.y; if (p.y > hi) hi = p.y; if (p.gap > gap) gap = p.gap; if (p.surf < surfLo) surfLo = p.surf; if (p.surf > surfHi) surfHi = p.surf; }
    // Lanterns recycle under the bridge: unwrap the measured displacement over
    // the reach length so a lantern that re-entered during the window still
    // reports its true downstream drift.
    const rawDz = t1[i].z - t0[i].z; const reach = 19.8;
    const dz = rawDz < -reach / 2 ? rawDz + reach : rawDz > reach / 2 ? rawDz - reach : rawDz;
    return { i, startZ: t0[i].z, endZ: t1[i].z, dzRaw: rawDz, dz, startX: t0[i].x, endX: t1[i].x, yLo: lo, yHi: hi, bobRange: hi - lo, maxGap: gap, surfRange: surfHi - surfLo };
  });
  let glow = null; const pts = []; scene.traverse(o => { if (o.isPoints && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count === n) pts.push(o); });
  if (pts.length) { const a = pts[0].geometry.attributes.position.array; let md = 0, maxYOff = 0;
    for (let i = 0; i < n; i++) { const cur = t1[i]; md = Math.max(md, Math.abs(a[3 * i] - cur.x), Math.abs(a[3 * i + 2] - cur.z)); maxYOff = Math.max(maxYOff, Math.abs(a[3 * i + 1] - (cur.foldY + 0.12))); }
    glow = { points: pts.length, maxXZDiff: md, maxYOffsetFromFold: maxYOff }; }
  return { seconds: N / 60, count: n, foldsCount: folds.count, per, glow, foldName: folds.name };
}"""


CALM = """() => {
  const w = window.__LANG_ZEN__.world; let t = performance.now() / 1000;
  w.setReducedMotion(true);
  const flags = w.waterBodies.map(b => ({ name: b.name, calm: b.fluid.calm, current: b.fluid.currentAt(b.name === 'river' ? 0 : 0) }));
  const lantern = w.scene.getObjectByName('hoa-dang-candles'); const zBefore = lantern.instanceMatrix.array[14];
  for (let i = 0; i < 420; i++) { w.update(t, 1 / 60); t += 1 / 60; }
  // The stopped current is instant, but waves already in flight decay over a
  // few tenths of a second and their orbital motion can coast a lantern a few
  // millimetres. Measure that settling window separately from the settled one.
  const zSettled = lantern.instanceMatrix.array[14];
  for (let i = 0; i < 120; i++) { w.update(t, 1 / 60); t += 1 / 60; }
  const zEnd = lantern.instanceMatrix.array[14];
  const after = w.waterBodies.map(b => { const s = b.fluid.stats(); return { name: b.name, calm: b.fluid.calm, rms: s.rms, max: Math.max(Math.abs(s.min), Math.abs(s.max)), current: b.fluid.currentAt(0) }; });
  w.setReducedMotion(false);
  for (let i = 0; i < 300; i++) { w.update(t, 1 / 60); t += 1 / 60; }
  const resumed = w.waterBodies.map(b => { const s = b.fluid.stats(); return { name: b.name, calm: b.fluid.calm, rms: s.rms, max: Math.max(Math.abs(s.min), Math.abs(s.max)) }; });
  return { flags, after, resumed, lanternCoastWhileSettling: zSettled - zBefore, lanternDriftWhileCalm: zEnd - zSettled };
}"""


def view(page, x, z, yaw, pitch):
    return ev(page, """([x, z, yaw, pitch]) => { const r = window.__LANG_ZEN__.rpg; r.teleport(x, z, yaw, pitch); r.update(performance.now() / 1000, 1 / 60); return r.getSnapshot(); }""", [x, z, yaw, pitch])


def main():
    started = time.time()
    print("BASE =", BASE, flush=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True, args=chrome_args())
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="no-preference")
        page = ctx.new_page()
        logs = attach_logs(page)
        page.set_default_timeout(60000)
        try:
            page.goto(BASE, wait_until="domcontentloaded", timeout=180000)
            wait_ready(page)
            enter_explore(page)
            inv = ev(page, INVENTORY)
            OBS["inventory"] = inv
            check("water: exploration active with motion allowed (not reduced)", inv["active"] == "explore" and inv["reducedMotionQuery"] is False, {"mode": inv["active"], "reduced": inv["reducedMotionQuery"]})
            check("water: three solver-driven bodies registered (river, spring basin, pond)", inv["names"] == ["river", "spring-basin", "spring-pond"] and inv["riverIsHandle"], inv["names"])
            by = {b["name"]: b for b in inv["info"]}
            check("water: river replaced the flat plane with a 28x140 channel mesh", by["river"]["nx"] == 28 and by["river"]["nz"] == 140 and by["river"]["shape"] == "rect" and by["river"]["vertices"] == 3920 and by["river"]["indices"] == 27 * 139 * 6 and by["river"]["indexed"] and by["river"]["dynamic"], by["river"])
            check("water: river mesh sits at the old rest plane (-24.5, 0.085, 2.0) with full 8.2x96 m bounds", all(abs(a - b) < 1e-6 for a, b in zip(by["river"]["pos"], [-24.5, 0.085, 2.0])) and abs(by["river"]["bounds"]["minX"] - (-28.6)) < 1e-6 and abs(by["river"]["bounds"]["maxX"] - (-20.4)) < 1e-6 and abs(by["river"]["bounds"]["minZ"] - (-46.0)) < 1e-6 and abs(by["river"]["bounds"]["maxZ"] - 50.0) < 1e-6, {"pos": by["river"]["pos"], "bounds": by["river"]["bounds"]})
            check("water: spring basin is a 25x25 elliptical disc at the stone basin", by["spring-basin"]["nx"] == 25 and by["spring-basin"]["nz"] == 25 and by["spring-basin"]["shape"] == "ellipse" and by["spring-basin"]["vertices"] == 625 and abs(by["spring-basin"]["width"] - 1.34) < 1e-6 and all(abs(a - b) < 1e-6 for a, b in zip(by["spring-basin"]["pos"], [42.8, 0.6385, 6.72])), by["spring-basin"])
            check("water: lotus pond is a 40x64 elliptical disc matching the old pool (6.154 x 9.982 m)", by["spring-pond"]["nx"] == 40 and by["spring-pond"]["nz"] == 64 and by["spring-pond"]["shape"] == "ellipse" and by["spring-pond"]["vertices"] == 2560 and abs(by["spring-pond"]["width"] - 6.154) < 1e-6 and abs(by["spring-pond"]["depth"] - 9.982) < 1e-6 and all(abs(a - b) < 1e-6 for a, b in zip(by["spring-pond"]["pos"], [42.05, 0.013, 15.496])), by["spring-pond"])
            check("water: old static water geometry is gone (no 8.2x96 plane, no water cylinders)", inv["legacyPlane"] == 0 and inv["legacyCyl"] == 0, {"planes": inv["legacyPlane"], "cylinders": inv["legacyCyl"]})
            check("river, basin and pond each have a dedicated reflection material with exactly one mesh", inv["distinctWaterMaterials"] == 3 and inv["consumers"] == [1,1,1], inv["consumers"])
            check("water: scene holds exactly one fluid-channel and two fluid-disc surfaces", inv["fluidChannelCount"] == 1 and inv["fluidDiscCount"] == 2, {"channel": inv["fluidChannelCount"], "disc": inv["fluidDiscCount"]})

            # Let the real render loop run until the river has rolled past its
            # first crests. From a flat start the first trough (h < 0) only
            # forms at about 2 s of simulated time (see .scratch/water-timeline.mjs,
            # which steps the same configuration at 60 Hz from t = 0); software
            # WebGL advances the clock slower than wall time, so wait on the
            # solver's own clock rather than a fixed timeout.
            page.wait_for_function("() => window.__LANG_ZEN__.world.riverFluid.fluid.time > 3.4", timeout=180000)
            page.wait_for_timeout(300)
            live = {n: ev(page, body_state(), n) for n in ["river", "spring-basin", "spring-pond"]}
            OBS["live"] = live
            check("water: real frame loop drives the river surface (live RMS > 1 mm, waves non-zero)", live["river"]["stats"]["rms"] > 0.001 and live["river"]["meshMax"] > 0.001 and live["river"]["meshMin"] < -0.0005 and live["river"]["wetN"] > 3000 and live["river"]["time"] > 0.5, live["river"]["stats"])
            check("water: river mesh vertices follow solver heights exactly and normals tilt with the waves", live["river"]["tilted"] > 50 and live["river"]["maxTilt"] > 0.00005, {"tilted": live["river"]["tilted"], "maxTilt": live["river"]["maxTilt"], "wetN": live["river"]["wetN"], "meshMax": live["river"]["meshMax"], "meshMin": live["river"]["meshMin"]})
            cons = ev(page, CONSISTENCY)
            OBS["consistency"] = cons
            check("water: dynamic vertex buffer equals fluid.h at sampled nodes (max diff < 1e-6)", cons["maxDiff"] < 1e-6 and cons["pos"] == [-24.5, 0.085, 2.0], {"maxDiff": cons["maxDiff"], "pos": cons["pos"]})
            check("water: world-space heightAt/velocityAt hide the local grid offset correctly", all(abs(s["worldDelta"] - s["local"]) < 1e-6 for s in cons["sample"]), cons["sample"])

            cur = ev(page, CURRENTS)
            OBS["currents"] = cur
            check("water: channel current is fastest mid-stream and slowest at the bank", 0.32 < cur["currentMid"] < 0.36 and 0.03 < cur["currentBank"] < 0.09 and cur["currentMid"] > 4 * cur["currentBank"] and cur["calm"] is False, {"mid_mps": cur["currentMid"], "bank_mps": cur["currentBank"]})
            check("water: sampled surface velocity at mid-channel carries downstream flow (w > 0.15 m/s)", cur["mid"]["w"] > 0.15 and cur["mid"]["w"] > cur["bank"]["w"] * 2, {"mid": cur["mid"], "bank": cur["bank"]})

            evo = ev(page, EVOLVE_RIVER)
            OBS["evolve_river"] = evo
            check("water: stepping 4 s grows bounded travelling waves at mid-channel (range > 5 mm, no runaway)", evo["range"] > 0.005 and abs(evo["stats"]["max"]) < 0.2 and abs(evo["stats"]["min"]) < 0.2 and evo["stats"]["rms"] < 0.1, {"range_m": round(evo["range"], 4), "lo": round(evo["lo"], 4), "hi": round(evo["hi"], 4), "stats": evo["stats"]})
            check("water: time-averaged mid-channel flow beats bank flow over 240 frames", evo["wMidMean"] > evo["wBankMean"] + 0.1 and evo["wMidMean"] > 0.2 and 0 < evo["wBankMean"] < 0.15, {"mid": round(evo["wMidMean"], 4), "bank": round(evo["wBankMean"], 4)})

            basin = ev(page, EVOLVE_SPRING, "spring-basin")
            pond = ev(page, EVOLVE_SPRING, "spring-pond")
            OBS["spring_basin"] = basin
            OBS["spring_pond"] = pond
            bstat = ev(page, body_state(), "spring-basin")
            pstat = ev(page, body_state(), "spring-pond")
            OBS["spring_basin_mesh"] = bstat
            OBS["spring_pond_mesh"] = pstat
            check("water: spout pulses make live ripples in the stone basin", basin["stats"]["rms"] > 0.0005 and basin["stats"]["rms"] < 0.05 and max(r["range"] for r in basin["ranges"]) > 0.0015 and bstat["wetN"] > 200, {"stats": basin["stats"], "ranges": basin["ranges"], "wetN": bstat["wetN"]})
            check("water: basin disc mesh deforms with tilted normals", bstat["meshMax"] - bstat["meshMin"] > 0.003 and bstat["tilted"] > 40 and bstat["maxTilt"] > 0.0001, {"min": bstat["meshMin"], "max": bstat["meshMax"], "tilted": bstat["tilted"], "maxTilt": bstat["maxTilt"]})
            check("water: lotus pond surface is alive (RMS > 1 mm, bounded, mesh moving)", pond["stats"]["rms"] > 0.001 and pond["stats"]["rms"] < 0.08 and max(r["range"] for r in pond["ranges"]) > 0.004 and pstat["meshMax"] - pstat["meshMin"] > 0.006 and pstat["tilted"] > 100, {"stats": pond["stats"], "ranges": pond["ranges"], "mesh": [pstat["meshMin"], pstat["meshMax"]], "tilted": pstat["tilted"]})
            # Elliptical rim: vertices projected onto the rim stay flat (masked h = 0).
            # Select true rim vertices by their ORIGINAL grid position (outside the unit
            # ellipse), not by projected radius: interior nodes just inside r = 1 are wet
            # and legitimately carry a sub-millimetre damped ripple.
            rim = ev(page, """() => { const b = window.__LANG_ZEN__.world.waterBodies.find(x => x.name === 'spring-pond'); const f = b.fluid; const pos = b.mesh.geometry.attributes.position;
              let rimVerts = 0, rimWet = 0, maxRimH = 0, maxProjErr = 0; const hw = f.width / 2, hd = f.depth / 2;
              for (let i = 0; i < pos.count; i++) {
                const ix = i % f.nx, iz = (i / f.nx) | 0;
                const gx = -hw + ix * f.dx, gz = -hd + iz * f.dz;
                if (Math.hypot(gx / hw, gz / hd) <= 1) continue;
                rimVerts++; if (f.h[i] !== 0) rimWet++; maxRimH = Math.max(maxRimH, Math.abs(pos.getY(i)));
                maxProjErr = Math.max(maxProjErr, Math.abs(Math.hypot(pos.getX(i) / hw, pos.getZ(i) / hd) - 1));
              }
              return { rimVerts, rimWet, maxRimH, maxProjErr }; }""")
            OBS["pond_rim"] = rim
            check("water: pond is a true ellipse surface — rim vertices are projected onto the ellipse and stay at rest", rim["rimVerts"] > 100 and rim["rimWet"] == 0 and rim["maxRimH"] < 1e-9 and rim["maxProjErr"] < 1e-6, rim)

            lan = ev(page, LANTERNS)
            OBS["lanterns"] = lan
            check("water: 14 folded-paper lanterns are instanced and present", lan.get("error") is None and lan["count"] == 14 and lan["foldsCount"] == 112, {"count": lan.get("count"), "folds": lan.get("foldsCount"), "error": lan.get("error")})
            if lan.get("per"):
                per = lan["per"]
                check("lanterns: every buoyant lantern bobs with the simulated surface (all > 2 mm, half > 5 mm)", all(p["bobRange"] > 0.002 for p in per) and sum(1 for p in per if p["bobRange"] > 0.005) >= 7, [{"i": p["i"], "bob_mm": round(p["bobRange"] * 1000, 1), "surf_mm": round(p["surfRange"] * 1000, 1)} for p in per])
                check("lanterns: hull bottom tracks the local surface height like a floating body (gap < 3 cm)", all(p["maxGap"] < 0.03 for p in per), [round(p["maxGap"] * 1000, 1) for p in per])
                dzs = [p["dz"] for p in per]
                check("lanterns: surface current carries every lantern downstream (+z) over 4 s", all(d > 0.05 for d in dzs) and sum(dzs) / len(dzs) > 0.25, {"dz": [round(d, 3) for d in dzs], "mean": round(sum(dzs) / len(dzs), 3)})
                check("lanterns: drift stays inside the channel reach and never passes through a bank", all(-27.4001 <= p["endX"] <= -21.7999 for p in per) and all(-27.7 <= p["startX"] <= -21.5 for p in per), {"x": [[round(p["startX"], 2), round(p["endX"], 2)] for p in per]})
            else:
                raise AssertionError("lanterns: no samples")
            if lan.get("glow"):
                check("lanterns: additive glow points follow the same lantern positions and heights", lan["glow"]["points"] == 1 and lan["glow"]["maxXZDiff"] < 1e-3 and lan["glow"]["maxYOffsetFromFold"] < 1e-3, lan["glow"])
            else:
                check("lanterns: additive glow points found", False, "no Points with 14 vertices")

            calm = ev(page, CALM)
            OBS["calm"] = calm
            check("reduced motion: setReducedMotion(true) switches all three solvers to calm with zero current", all(f["calm"] is True and f["current"] == 0 for f in calm["flags"]), calm["flags"])
            check("reduced motion: after 7 s calm every surface has settled flat (RMS < 0.5 mm)", all(a["rms"] < 0.0005 and a["max"] < 0.002 for a in calm["after"]), calm["after"])
            check("reduced motion: calm lanterns stop drifting with the stopped current", abs(calm["lanternDriftWhileCalm"]) < 1e-6, calm["lanternDriftWhileCalm"])
            res = {r["name"]: r for r in calm["resumed"]}
            check("reduced motion off: waves grow back in river, basin and pond", res["river"]["rms"] > 0.001 and res["spring-pond"]["rms"] > 0.0004 and res["spring-basin"]["rms"] > 0.0001 and all(r["calm"] is False for r in calm["resumed"]), calm["resumed"])

            # ------------------------------------------------------- Screenshots
            shots = []
            page.wait_for_timeout(1800)
            view(page, -24.5, 6.6, math.pi, -0.2)
            page.wait_for_timeout(2000)
            shots.append(shot(page, "water-01-river-from-bridge.png"))
            view(page, 42.8, 9.0, 0.0, -0.42)
            page.wait_for_timeout(2000)
            shots.append(shot(page, "water-02-spring-basin.png"))
            view(page, 42.05, 21.2, 0.0, -0.12)
            page.wait_for_timeout(2000)
            shots.append(shot(page, "water-03-spring-pond.png"))
            OBS["screenshots"] = shots
            snap = ev(page, "() => { const s = window.__LANG_ZEN__.rpg.getSnapshot(); return { active: s.active, pos: s.position.map(v => +v.toFixed(2)), zone: s.zone }; }")
            OBS["final"] = snap
            check("water: page finished in explore mode without leaving play", snap["active"] is True, snap)

            errs = [l for l in logs if l["type"] == "pageerror"]
            cons_err = [l for l in logs if l["type"] == "error"]
            warns = [l for l in logs if l["type"] == "warning"]
            OBS["console"] = {"pageerrors": errs, "errors": cons_err, "warnings": warns}
            check("water: no page errors or console errors during the run", len(errs) == 0 and len(cons_err) == 0, {"pageerrors": errs[:3], "errors": cons_err[:3], "warnings": len(warns)})
        except Exception as exc:  # noqa: BLE001
            OBS["failure"] = f"{type(exc).__name__}: {exc}"
            print("FAILED:", OBS["failure"], flush=True)
            try:
                shot(page, "water-failure.png")
                OBS["console"] = {"logs": logs[-20:]}
            except Exception:  # noqa: BLE001
                pass
        finally:
            result = {"base": BASE, "checks": CHECKS, "total": len(CHECKS), "passed": sum(1 for c in CHECKS if c["pass"]), "failed": sum(1 for c in CHECKS if not c["pass"]), "seconds": round(time.time() - started, 1), "observations": OBS}
            result["passed"] = sum(1 for c in CHECKS if c["pass"])
            OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
            print(f"WROTE {OUT} | {result['passed']}/{result['total']} passed in {result['seconds']}s", flush=True)
            cons = OBS.get("console") or {}
            print("console pageerrors:", len(cons.get("pageerrors", [])), "errors:", len(cons.get("errors", [])), "warnings:", len(cons.get("warnings", [])), flush=True)
            for e in (cons.get("pageerrors") or [])[:3] + (cons.get("errors") or [])[:3]:
                print("  ", e.get("type"), str(e.get("text"))[:300], flush=True)
            ctx.close()
            browser.close()


if __name__ == "__main__":
    main()
