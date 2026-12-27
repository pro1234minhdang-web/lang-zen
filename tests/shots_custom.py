import sys, json
from playwright.sync_api import sync_playwright
views = json.load(open(sys.argv[1], encoding="utf-8"))
w = int(sys.argv[2]) if len(sys.argv) > 2 else 1440
h = int(sys.argv[3]) if len(sys.argv) > 3 else 900
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
    logs = []
    page.on("console", lambda m: logs.append((m.type, m.text[:300])) if m.type in ("error","pageerror") else None)
    page.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:600])))
    page.goto("http://127.0.0.1:5173/.scratch/world-test.html?dpr=1&exposure=1.02&spot=courtyard&reduce=0", wait_until="domcontentloaded", timeout=60000)
    try:
        page.wait_for_function("window.READY === true", timeout=90000)
    except Exception as e:
        print("READY timeout:", str(e)[:200])
    page.wait_for_timeout(1200)
    for name, v in views.items():
        page.evaluate("(v) => { const t = window.test; t.camera.position.set(...v.pos); t.camera.fov = v.fov || 60; t.camera.updateProjectionMatrix(); t.camera.lookAt(new t.THREE.Vector3(...v.target)); t.world.update(v.time || 2.4, 0.016); t.render(); }", v)
        page.wait_for_timeout(500)
        page.screenshot(path=f".scratch/w-{name}.png", timeout=90000)
        print("shot", name, flush=True)
    for typ, text in logs[:12]:
        print(typ.upper(), text)
    b.close()
