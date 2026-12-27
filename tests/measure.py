import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width":1440,"height":900})
    page.goto("http://127.0.0.1:4174/", wait_until="domcontentloaded", timeout=90000)
    page.wait_for_function("window.__LANG_ZEN__ && window.__LANG_ZEN__.ready === true", timeout=240000)
    page.wait_for_timeout(800)
    JS = """() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height), cs.position, cs.display]; };
      return { topbar: r('.topbar'), tools: r('.tools'), explore: r('#btn-explore'), label: r('#btn-explore .tool__label'), hint: r('#freecam-hint'), toolsParent: document.querySelector('.tools').parentElement.className, hintParent: document.querySelector('#freecam-hint').parentElement.id || document.querySelector('#freecam-hint').parentElement.className, toolCount: document.querySelectorAll('.tools .tool').length, hiddenTools: [...document.querySelectorAll('.tools .tool')].map(e => e.id + ':' + getComputedStyle(e).display) }; }"""
    print("TOUR", json.dumps(page.evaluate(JS)))
    page.evaluate("() => window.__LANG_ZEN__.enterFreeCam()")
    page.wait_for_timeout(800)
    print("FREECAM", json.dumps(page.evaluate(JS)))
    page.screenshot(path=".scratch/site-freecam2.png", timeout=120000)
    b.close()
