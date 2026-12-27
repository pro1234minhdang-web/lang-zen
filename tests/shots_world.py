import sys, time
from playwright.sync_api import sync_playwright
base = "http://127.0.0.1:5173/.scratch/world-test.html?dpr=1&exposure=1.02&spot="
spots = sys.argv[1].split(",") if len(sys.argv) > 1 else ["courtyard","gate","market","bridge","fields","finale"]
w = int(sys.argv[2]) if len(sys.argv) > 2 else 1440
h = int(sys.argv[3]) if len(sys.argv) > 3 else 900
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
    logs = []
    page.on("console", lambda m: logs.append((m.type, m.text[:300])) if m.type in ("error","warning") else None)
    page.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:600])))
    page.goto(base + spots[0], wait_until="domcontentloaded", timeout=60000)
    try:
        page.wait_for_function("window.READY === true", timeout=60000)
    except Exception as e:
        print("READY timeout:", str(e)[:200])
    page.wait_for_timeout(1500)
    for s in spots:
        page.evaluate("(id) => { window.test.setSpot(id); window.test.world.update(2.4, 0.016); window.test.render(); }", s)
        page.wait_for_timeout(600)
        page.screenshot(path=f".scratch/w-{s}.png", timeout=60000)
        print("shot", s)
    for typ, text in logs[:20]:
        print(typ.upper(), text)
    b.close()
