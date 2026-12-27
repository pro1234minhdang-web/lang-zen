import json
from playwright.sync_api import sync_playwright

JS = r"""
() => {
  const t = window.test, w = t.world, scene = w.scene;
  const villagers = [];
  scene.traverse((o) => { if (o.name === 'villager') villagers.push(o); });
  scene.updateMatrixWorld(true);
  const snap = (time) => {
    w.update(time, 0.016);
    scene.updateMatrixWorld(true);
    return villagers.map((g) => {
      const p = g.getWorldPosition(new t.THREE.Vector3());
      let rotSum = 0, nan = 0, meshes = 0;
      g.traverse((c) => {
        if (!c.isMesh) return;
        meshes++;
        rotSum += Math.abs(c.rotation.x) + Math.abs(c.rotation.y) + Math.abs(c.rotation.z);
        if (!Number.isFinite(c.matrixWorld.elements[12])) nan++;
      });
      return { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), rot: +rotSum.toFixed(3), meshes, nan };
    });
  };
  const a = snap(1.0);
  const b = snap(1.08);
  const c = snap(1.6);
  let moved = 0, posed = 0, totalMeshes = 0, nans = 0;
  const details = [];
  for (let i = 0; i < a.length; i++) {
    const dist = Math.hypot(b[i].x - a[i].x, b[i].z - a[i].z);
    const dr = Math.abs(b[i].rot - a[i].rot) + Math.abs(c[i].rot - b[i].rot);
    if (dist > 0.001) moved++;
    if (dr > 0.05) posed++;
    totalMeshes += a[i].meshes;
    nans += a[i].nan + b[i].nan + c[i].nan;
    details.push({ i, pos: [a[i].x, a[i].z], step: +dist.toFixed(4), rotDelta: +dr.toFixed(3), meshes: a[i].meshes, nan: a[i].nan });
  }
  // Wind uniforms on shared leaf materials.
  const wind = new Set();
  scene.traverse((o) => {
    const m = o.material;
    if (m && m.userData && m.userData.windShader) wind.add(m.userData.windShader);
  });
  const before = [...wind].map((s) => s.uniforms.uWindTime.value);
  w.update(5.5, 0.016);
  const after = [...wind].map((s) => s.uniforms.uWindTime.value);
  return {
    villagers: villagers.length, moved, posed, totalMeshes, nans,
    windShaders: wind.size, windBefore: before, windAfter: after,
    walkers: details.filter((d) => d.step > 0.001),
    sample: details.slice(0, 6),
  };
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1000, "height": 640})
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.on("console", lambda m: errs.append(m.text[:300]) if m.type == "error" else None)
    page.goto("http://127.0.0.1:5173/.scratch/world-test.html?dpr=1&exposure=1.02&spot=courtyard&reduce=0", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("window.READY === true", timeout=90000)
    page.wait_for_timeout(800)
    res = page.evaluate(JS)
    print(json.dumps(res, ensure_ascii=False, indent=1)[:4000])
    print("ERRORS:", errs[:5])
    b.close()
