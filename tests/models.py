"""Close-up render checks for the animated models."""
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure, frame
import sys
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=browser.new_page(viewport=dict(width=960,height=720),device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:800]) if m.type=='error' else None)
    configure(page)
    page.on("pageerror",lambda e:print(str(e)))
    page.on("console",lambda m:print(m.text[:360]) if m.type=="error" else None)
    page.goto(sys.argv[1],wait_until="domcontentloaded")
    page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    page.evaluate("""()=>{let h=window.__LANG_ZEN__;h.controls.enabled=false;
    document.querySelector('#hud').style.display='none';}""")
    def shot(name,pos,look,fov=40,seconds=0.05):
        page.evaluate("""([pos,look,fov,seconds])=>{
        const h=window.__LANG_ZEN__,c=h.camera;
        c.fov=fov;c.updateProjectionMatrix(); c.position.set(...pos);c.lookAt(...look);
        h.world.update(seconds,seconds);
        }""",[pos,look,fov,seconds])
        frame(page)
        page.screenshot(path='.scratch/'+name+'.png',timeout=90000)
        print(name,errors)
    shot('house',[4.55,1.82,-.17],[10.37,2.92,-.85],65)
    shot('summit',[59.81,8.77,-2],[9,1,-2],57)
    shot('path',[36.2,2,-2],[52,6,-2],58)
    shot('slope',[29,7.2,21],[45,5,-4],50)
    shot('hall',[.41,2.4,-4.9],[0,3.27,-12],63)
    shot('room',[10.94,1.62,-.8],[14.5,1.29,-.8],79)
    shot('eaves',[6.4,2.4,-4.82],[10.6,4.18,-3.15],51)
    shot('pass',[29,2.1,-2],[52,6,-2],59)
    shot('canal',[-21.95,5.35,18.8],[-24.85,1.68,6.6],46)
    shot('granny',[-1.22,1.44,7.24],[-2.55,0.94,5.15],44)
    shot('seller',[-2.16,1.5,14.65],[-3.8,1.25,14.8],41)
    shot('fisherman',[-14.32,1.53,6.48],[-15.8,1.22,7.6],48)
    shot('walking',[2.2,1.52,20.1],[3.3,0.98,17.6],46)
    shot('apricot',[0.7,5.6,20.7],[0,5.6,-0.4],48,0.8)
    shot('garden',[25.8,2.4,5.8],[32,1.8,5.5],44)
    shot('profile',[-3.65,1.59,15.61],[-3.792,1.49,14.8],42)
    shot('tea',[-35.6,2.35,6],[-42,1.86,6],44)
    assert not errors,errors
    browser.close()
