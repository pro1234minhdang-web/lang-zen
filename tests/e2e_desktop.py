from frames import configure, frame
import sys, json, time, base64, re
from playwright.sync_api import sync_playwright
from frames import chrome_args

results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS " if cond else "FAIL ") + name + ((" — " + str(detail)) if detail else ""))

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=chrome_args())
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=0.8)
    page = ctx.new_page()
    console_errors = []; page_errors = []
    page.on("console", lambda m: console_errors.append(m.text[:300]) if m.type == "error" else None)
    page.on("pageerror", lambda e: page_errors.append(str(e)[:600]))
    configure(page)
    page.goto(sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:5173/", wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("window.__LANG_ZEN__ && window.__LANG_ZEN__.ready === true", timeout=240000)
    page.wait_for_timeout(1500)

    # --- static DOM / brand
    check("title renamed", page.title() == "Làng Zen — Tết Việt sum vầy", page.title())
    check("brand name visible", page.inner_text(".brand__name").strip() == "Làng Zen", page.inner_text(".brand__name"))
    check("loading hidden", "is-hidden" in (page.get_attribute("#loading", "class") or ""))
    check("error hidden", page.evaluate("document.getElementById('error').hidden"))
    n = page.locator(".tour__btn").count()
    check("6 tour buttons built", n == 6, n)
    check("initial aria-current courtyard", page.get_attribute('.tour__btn[data-spot="courtyard"]', "aria-current") == "true")
    labels = page.evaluate("Array.from(document.querySelectorAll('.tour__btn')).map(b => b.dataset.spot + ':' + b.querySelector('.tour__label').textContent)")
    print("TOUR", labels)
    check("gate plaque renamed", page.evaluate("(() => { const m = window.__LANG_ZEN__.scene.getObjectByName('lang-zen'); return !!m; })()"), "scene.name")
    frame(page)
    page.screenshot(path=".scratch/e2e-01-courtyard.png", timeout=60000)

    # --- visit every stop instantly (hook) for HUD + framing evidence
    for sid in ["gate", "market", "bridge", "fields", "finale"]:
        page.evaluate("(id) => window.__LANG_ZEN__.goToSpot(id, { instant: true })", sid)
        page.wait_for_timeout(550)
        st = page.evaluate("""() => { const h=window.__LANG_ZEN__; const s=h.spots.find(x=>x.id===h.activeSpot); return { spot:h.activeSpot, title:document.getElementById('storyTitle').textContent, kicker:document.getElementById('landmark-kicker').textContent, index:document.getElementById('landmark-index').textContent, current:document.querySelector('.tour__btn[aria-current="true"]')?.dataset.spot, camOk: Math.abs(h.camera.position.x-s.position[0])<0.05 && Math.abs(h.camera.position.z-s.position[2])<0.05 }; }""")
        check(f"spot {sid}: story + nav + camera", st["spot"] == sid and st["current"] == sid and st["camOk"], st)
        frame(page)
        page.screenshot(path=f".scratch/e2e-02-{sid}.png", timeout=60000)
    # back to courtyard
    page.evaluate("window.__LANG_ZEN__.goToSpot('courtyard', { instant: true })")
    frame(page); page.wait_for_timeout(550)

    # --- orbit drag + wheel
    before = page.evaluate("(() => { const h=window.__LANG_ZEN__; return { pos:h.camera.position.toArray(), dist:h.camera.position.distanceTo(h.controls.target) }; })()")
    page.mouse.move(720, 330)
    page.mouse.down()
    page.mouse.move(860, 360, steps=8)
    page.mouse.up()
    frame(page); page.wait_for_timeout(550)
    after = page.evaluate("(() => { const h=window.__LANG_ZEN__; return { pos:h.camera.position.toArray(), dist:h.camera.position.distanceTo(h.controls.target), enabled:h.controls.enabled }; })()")
    moved = sum(abs(a-b) for a,b in zip(before["pos"], after["pos"]))
    check("drag orbits camera", moved > 0.4, f"delta={moved:.2f}")
    check("hint hides after interaction", "is-hidden" in (page.get_attribute("#hint", "class") or ""))
    page.mouse.wheel(0, -420)
    frame(page); page.wait_for_timeout(550)
    after2 = page.evaluate("(() => { const h=window.__LANG_ZEN__; return { dist:h.camera.position.distanceTo(h.controls.target), pos:h.camera.position.toArray() }; })()")
    check("wheel zooms camera", abs(after2["dist"] - after["dist"]) > 0.15, f"{after['dist']:.2f} -> {after2['dist']:.2f}")

    # --- hover tooltip + click raycast picking from the finale overlook
    page.evaluate("window.__LANG_ZEN__.goToSpot('finale', { instant: true })")
    frame(page); page.wait_for_timeout(550)
    proj = page.evaluate("""() => { const h=window.__LANG_ZEN__; const cam=h.camera; const V=cam.position.constructor; return h.world.proxies.map(p => { const v=p.mesh.getWorldPosition(new V()); v.project(cam); return { id:p.spotId, x:Math.round((v.x*.5+.5)*innerWidth), y:Math.round((-v.y*.5+.5)*innerHeight), z:+v.z.toFixed(3) }; }).filter(o => o.z < 1 && o.x > 60 && o.x < innerWidth-60 && o.y > 80 && o.y < innerHeight-80); }""")
    print("PROXIES on screen from finale", proj)
    target = next((o for o in proj if o["id"] == "courtyard"), proj[0] if proj else None)
    if target:
        # avoid HUD overlays: nudge to a free coordinate if needed
        tx, ty = target["x"], target["y"]
        if tx > 1160: tx = 1100
        page.mouse.move(tx, ty)
        frame(page); page.wait_for_timeout(550)
        tip = page.evaluate("(() => { const t=document.getElementById('cursor-tip'); return { cls:t.className, text:t.textContent, cursor:document.getElementById('scene').style.cursor }; })()")
        print("TIP", tip, "at", tx, ty)
        check("hover over landmark shows tooltip", "is-visible" in tip["cls"] and len(tip["text"]) > 2, tip)
        page.mouse.click(tx, ty)
        page.wait_for_timeout(800)
        st = page.evaluate("(() => { const h=window.__LANG_ZEN__; return { spot:h.activeSpot, transitioning:h.controls.enabled===false }; })()")
        check("clicking landmark starts travel to it", st["spot"] != "finale", st)
        page.keyboard.press("Escape")
        page.wait_for_timeout(1200)
        settled = page.evaluate("(() => { const h=window.__LANG_ZEN__; const s=h.spots.find(x=>x.id===h.activeSpot); return { spot:h.activeSpot, at: Math.abs(h.camera.position.x-s.position[0])<0.05 && Math.abs(h.camera.position.z-s.position[2])<0.05, enabled:h.controls.enabled }; })()")
        check("Esc finishes camera travel instantly", settled["at"] and settled["enabled"], settled)
    else:
        check("hover over landmark shows tooltip", False, "no proxy projected inside viewport")

    # --- keyboard shortcuts
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.keyboard.press("3")
    page.wait_for_timeout(900)
    check("key 3 -> market", page.evaluate("window.__LANG_ZEN__.activeSpot") == "market")
    page.keyboard.press("Escape"); page.wait_for_timeout(600)
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(900)
    check("ArrowRight -> bridge", page.evaluate("window.__LANG_ZEN__.activeSpot") == "bridge")
    page.keyboard.press("Escape"); page.wait_for_timeout(600)
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(900)
    check("ArrowLeft -> market", page.evaluate("window.__LANG_ZEN__.activeSpot") == "market")
    page.keyboard.press("Escape"); page.wait_for_timeout(600)

    # --- prev / next buttons
    page.click("#btn-next"); page.wait_for_timeout(900)
    check("next button -> bridge", page.evaluate("window.__LANG_ZEN__.activeSpot") == "bridge")
    page.keyboard.press("Escape"); page.wait_for_timeout(600)
    page.click("#btn-prev"); page.wait_for_timeout(900)
    check("prev button -> market", page.evaluate("window.__LANG_ZEN__.activeSpot") == "market")
    page.keyboard.press("Escape"); page.wait_for_timeout(600)

    # --- sound
    page.click("#btn-sound"); page.wait_for_timeout(1800)
    s1 = page.evaluate("(() => ({ pressed: document.getElementById('btn-sound').getAttribute('aria-pressed'), label: document.getElementById('btn-sound').getAttribute('aria-label'), toast: document.getElementById('toast').textContent, toastVis: document.getElementById('toast').className }))()")
    print("SOUND after click", s1)
    check("sound toggles on (aria-pressed=true) or explains", s1["pressed"] == "true", s1)
    frame(page)
    page.screenshot(path=".scratch/e2e-03-market-sound.png", timeout=60000)
    page.click("#btn-sound"); page.wait_for_timeout(1500)
    s2 = page.evaluate("(() => ({ pressed: document.getElementById('btn-sound').getAttribute('aria-pressed'), toast: document.getElementById('toast').textContent }))()")
    check("sound toggles off", s2["pressed"] == "false", s2)

    # --- fireworks
    page.click("#btn-fireworks"); page.wait_for_timeout(1200)
    fw = page.evaluate("(() => { const t=document.getElementById('toast'); return { text:t.textContent, cls:t.className }; })()")
    check("fireworks button triggers bursts + toast", "Pháo hoa" in fw["text"], fw)
    frame(page)
    page.screenshot(path=".scratch/e2e-04-fireworks.png", timeout=60000)
    page.keyboard.press("f"); page.wait_for_timeout(600)
    check("key f triggers fireworks", "Pháo hoa" in page.inner_text("#toast"))

    # --- photo mode
    page.click("#btn-photo"); page.wait_for_timeout(900)
    ph = page.evaluate("(() => ({ photo: document.body.classList.contains('is-photo'), hidden: document.getElementById('photo-ui').hidden, hookPhoto: window.__LANG_ZEN__.photoMode, focus: document.activeElement && document.activeElement.id, hudInert: document.getElementById('hud').inert }))()")
    check("photo mode opens, focus on shutter, HUD inert", ph["photo"] and not ph["hidden"] and ph["hookPhoto"] and ph["focus"] == "shutter" and ph["hudInert"], ph)
    page.click('.ratio-btn[data-ratio="4:5"]'); page.wait_for_timeout(500)
    r = page.evaluate("(() => ({ ratio: document.getElementById('photo-frame').dataset.ratio, pressed: Array.from(document.querySelectorAll('.ratio-btn')).map(b => b.dataset.ratio + '=' + b.getAttribute('aria-pressed')), bounds: (() => { const b=document.getElementById('photo-frame').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; })() }))()")
    check("ratio 4:5 selected + frame aspect", r["ratio"] == "4:5" and r["pressed"] == ["16:9=false", "4:5=true", "1:1=false"] and abs(r["bounds"][0]/r["bounds"][1] - 0.8) < 0.03, r)
    frame(page); page.wait_for_timeout(550)
    frame(page)
    page.screenshot(path=".scratch/e2e-05-photo-mode.png", timeout=60000)
    page.click("#shutter"); page.wait_for_timeout(2500)
    shot = page.evaluate("""() => { const img=document.getElementById('photo-preview'); const a=document.getElementById('photo-download'); return { resultHidden:document.getElementById('photo-result').hidden, controlsHidden:document.getElementById('photo-controls').hidden, src:(img.getAttribute('src')||'').slice(0,30), natural:[img.naturalWidth,img.naturalHeight], hrefLen:(a.getAttribute('href')||'').length, download:a.getAttribute('download'), toast:document.getElementById('toast').textContent, focus:document.activeElement && document.activeElement.id }; }""")
    check("shutter produces a PNG preview + download link", (not shot["resultHidden"]) and shot["controlsHidden"] and shot["src"].startswith("data:image/png;base64,") and shot["hrefLen"] > 10000 and shot["download"] == "lang-zen-tet-4x5.png", {k: (v[:60] if isinstance(v,str) else v) for k,v in shot.items()})
    print("PHOTO natural", shot["natural"], "focus", shot["focus"])
    data_url = page.evaluate("document.getElementById('photo-preview').getAttribute('src')")
    if data_url and data_url.startswith("data:image/png;base64,"):
        with open(".scratch/e2e-photo-45.png", "wb") as f: f.write(base64.b64decode(data_url.split(",",1)[1]))
    frame(page)
    page.screenshot(path=".scratch/e2e-06-photo-result.png", timeout=60000)
    # focus trap check
    inside = True
    for i in range(5):
        page.keyboard.press("Tab"); page.wait_for_timeout(150)
        ok = page.evaluate("(() => { const ui=document.getElementById('photo-ui'); return ui.contains(document.activeElement); })()")
        inside = inside and ok
    check("Tab focus stays trapped inside photo dialog", inside)
    # retake -> 1:1 -> capture
    page.click("#photo-retake"); page.wait_for_timeout(500)
    check("retake restores controls", page.evaluate("document.getElementById('photo-result').hidden && !document.getElementById('photo-controls').hidden"))
    page.click('.ratio-btn[data-ratio="1:1"]'); page.wait_for_timeout(300)
    page.click("#shutter"); page.wait_for_timeout(2000)
    nat = page.evaluate("(() => { const img=document.getElementById('photo-preview'); return { nat:[img.naturalWidth,img.naturalHeight], dl:document.getElementById('photo-download').getAttribute('download') }; })()")
    check("1:1 capture is square + named", nat["nat"][0] == nat["nat"][1] and nat["nat"][0] > 300 and nat["dl"] == "lang-zen-tet-1x1.png", nat)
    page.click("#photo-done"); page.wait_for_timeout(800)
    ex = page.evaluate("(() => ({ photo: document.body.classList.contains('is-photo'), hidden: document.getElementById('photo-ui').hidden, hookPhoto: window.__LANG_ZEN__.photoMode, focus: document.activeElement && document.activeElement.id, hudInert: document.getElementById('hud').inert }))()")
    check("Done exits photo mode and restores focus/HUD", (not ex["photo"]) and ex["hidden"] and not ex["hookPhoto"] and not ex["hudInert"] and ex["focus"] == "btn-photo", ex)
    # keyboard P and Escape
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.keyboard.press("p"); page.wait_for_timeout(700)
    check("key P opens photo mode", page.evaluate("window.__LANG_ZEN__.photoMode"))
    page.keyboard.press("Escape"); page.wait_for_timeout(700)
    check("Esc exits photo mode", page.evaluate("!window.__LANG_ZEN__.photoMode && document.getElementById('photo-ui').hidden"))

    # --- fullscreen
    page.click("#btn-fullscreen"); page.wait_for_timeout(1500)
    fs = page.evaluate("(() => ({ full: Boolean(document.fullscreenElement), pressed: document.getElementById('btn-fullscreen').getAttribute('aria-pressed'), toast: document.getElementById('toast').textContent }))()")
    print("FULLSCREEN", fs)
    check("fullscreen button works or reports gracefully", fs["full"] or len(fs["toast"]) > 0, fs)
    if fs["full"]:
        page.click("#btn-fullscreen"); page.wait_for_timeout(1000)
        check("fullscreen toggles off", not page.evaluate("Boolean(document.fullscreenElement)"))
    # keyboard m toggles sound (should be off now -> on)
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.keyboard.press("m"); page.wait_for_timeout(1600)
    check("key m toggles sound", page.get_attribute("#btn-sound", "aria-pressed") == "true")
    page.keyboard.press("m"); page.wait_for_timeout(1000)

    # --- summary
    check("no page errors", len(page_errors) == 0, page_errors[:3])
    real_console_errors = [e for e in console_errors if "Failed to load resource" not in e]
    check("no console errors", len(real_console_errors) == 0, real_console_errors[:5])
    print("=== SUMMARY ===")
    passed = sum(1 for _, ok, _ in results if ok); total = len(results)
    print(f"{passed}/{total} passed")
    for name, ok, detail in results:
        if not ok: print("FAILED:", name, detail)
    b.close()
    assert passed == total
