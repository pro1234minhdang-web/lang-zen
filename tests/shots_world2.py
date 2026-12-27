import sys
from playwright.sync_api import sync_playwright
base = "http://127.0.0.1:5173/.scratch/world-test.html?dpr=1&exposure=1.02&spot="
spots = ["bridge","fields","finale","gate","market"]
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    logs = []
    page.on("console", lambda m: logs.append((m.type, m.text[:300])) if m.type in ("error","pageerror") else None)
    page.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:600])))
    page.goto(base + spots[0], wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("window.READY === true", timeout=60000)
    page.wait_for_timeout(1200)
    for s in spots:
        page.evaluate("(id) => { window.test.setSpot(id); window.test.world.update(2.4, 0.016); window.test.render(); }", s)
        page.wait_for_timeout(500)
        page.screenshot(path=f".scratch/w-{s}.png", timeout=60000)
        print("shot", s)
    tall = page.evaluate("""() => {
      const T = window.test.THREE; const out = [];
      window.test.world.scene.children.forEach((c, i) => {
        if (!c.geometry && c.children.length === 0) return;
        const b = new T.Box3().setFromObject(c);
        if (b.max.y > 12.0) out.push({ i, type: c.type, kids: c.children.length, x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(1), z: +c.position.z.toFixed(1), maxY: +b.max.y.toFixed(1), minY: +b.min.y.toFixed(1) });
      });
      return out;
    }""")
    for row in tall[:20]: print("TALL", row)
    for typ, text in logs[:15]: print(typ.upper(), text)
    b.close()
