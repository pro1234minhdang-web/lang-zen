"""Boot the self-contained build with no HTTP requests or timing overrides."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args
import sys
with sync_playwright() as p:
    browser=p.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    page=browser.new_page(viewport=dict(width=840,height=610),device_scale_factor=1)
    failures=[]
    page.on("pageerror",lambda e:failures.append(str(e)))
    page.on("console",lambda m:failures.append(m.text[:200]) if m.type=="error" else None)
    page.on("request",lambda r:failures.append(r.url) if r.url.startswith("http") else None)
    page.goto(Path(sys.argv[1]).resolve().as_uri(),timeout=180000,wait_until='domcontentloaded')
    print('Loaded', failures)
    page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    result=page.evaluate("""async()=>{
        const h=window.__LANG_ZEN__, lamp=h.scene.getObjectByName('silk-red'), npc=h.world.npcs.baTu.getObjectByName('portrait');
        const pose=()=>[lamp.instanceMatrix.array[1],npc.parent.rotation.y];
        const a=pose();
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));
        return [h.mode,a,pose()];
    }""")
    print('Animation',result,failures)
    assert result[1][0]!=result[2][0] and result[1][1]!=result[2][1]
    assert not failures,failures
    browser.close()
