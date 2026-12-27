import json, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4174/"
OUT = sys.argv[2] if len(sys.argv) > 2 else ".scratch/site"

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    logs, reqfail = [], []
    page.on("console", lambda m: logs.append((m.type, m.text[:400])) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: logs.append(("pageerror", str(e)[:500])))
    page.on("requestfailed", lambda r: reqfail.append((r.url, r.failure)))
    t0 = time.time()
    page.goto(BASE, wait_until="domcontentloaded", timeout=90000)
    page.wait_for_function("window.__LANG_ZEN__ && window.__LANG_ZEN__.ready === true", timeout=240000)
    print("ready in", round(time.time() - t0, 1), "s")
    print("title:", page.title())
    info = page.evaluate("""() => { const h = window.__LANG_ZEN__; return {
      mode: h.mode, ready: h.ready, spots: h.spots.map(s => s.id),
      hasFreecam: !!h.freecam, hasRpg: !!h.rpg,
      scripts: [...document.scripts].map(s => s.src.split('/').pop()).filter(Boolean),
      links: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href.split('/').pop()),
      buttons: ['btn-explore','btn-freecam','btn-sound','btn-photo','btn-fullscreen'].map(id => { const el = document.getElementById(id); if (!el) return id + ':MISSING'; const r = el.getBoundingClientRect(); return id + ':' + Math.round(r.width) + 'x' + Math.round(r.height); }),
      h1: (document.querySelector('h1') || {}).innerText || ''
    }; }""")
    print(json.dumps(info, ensure_ascii=False, indent=1))
    page.wait_for_timeout(1500)
    page.screenshot(path=OUT + "-tour.png", timeout=120000)
    print("shot tour")
    # click explore through the real button
    page.evaluate("() => document.getElementById('btn-explore').click()")
    page.wait_for_timeout(900)
    ex = page.evaluate("""() => { const h = window.__LANG_ZEN__; const s = h.rpg.getSnapshot(); return { mode: h.mode, active: s.active, pos: s.position.map(v => +v.toFixed(2)), target: s.target && s.target.kind, quests: s.state.quests, tracker: (document.querySelector('.rpg-tracker') || {}).innerText || '' }; }""")
    print("EXPLORE:", json.dumps(ex, ensure_ascii=False))
    page.screenshot(path=OUT + "-explore.png", timeout=120000)
    print("shot explore")
    # exit with Escape -> tour, then freecam through the API
    page.keyboard.press("Escape")
    page.wait_for_timeout(600)
    page.evaluate("() => window.__LANG_ZEN__.enterFreeCam()")
    page.wait_for_timeout(700)
    fc = page.evaluate("() => { const h = window.__LANG_ZEN__; return { mode: h.mode, fov: h.camera.fov, hint: getComputedStyle(document.getElementById('freecam-hint')).display, cursor: document.getElementById('scene').style.cursor }; }")
    print("FREECAM:", json.dumps(fc, ensure_ascii=False))
    page.screenshot(path=OUT + "-freecam.png", timeout=120000)
    print("shot freecam")
    page.keyboard.press("Escape")
    page.wait_for_timeout(500)
    print("after exit:", page.evaluate("() => window.__LANG_ZEN__.mode"))
    st = page.evaluate("() => window.__LANG_ZEN__.getStats()")
    print("stats:", {k: st.get(k) for k in ("calls", "triangles", "programs", "pixelRatio")})
    print("requestfail:", reqfail[:5])
    print("console issues:")
    for t, m in logs[:20]:
        print("  ", t, m.replace("\n", " ")[:240])
    b.close()
