"""Test first press, unattended routines and their independent pause control."""
from pathlib import Path
import os, json, sys
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
base=os.environ.get('LANGZEN_BASE','http://127.0.0.1:4197/')
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/auto'))
out.mkdir(exist_ok=True,parents=True)
errors=[]
touch='--touch' in sys.argv
with sync_playwright() as p:
    br=p.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=br.new_page(viewport=dict(width=320,height=650) if touch else dict(width=1000,height=710),has_touch=touch,reduced_motion='reduce')
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text[:240]) if m.type=='error' else None)
    os.environ['ZEN_STEP_RENDER']='1';configure(page)
    page.goto(base+('?view=market&quality=low' if touch else ''),wait_until='domcontentloaded',timeout=95000)
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,w=window.w=h.world;
      window.chars=h.scene.children.filter(c=>c.userData.resident);
      window.travel=n=>{
        const start=chars.map(c=>c.position.clone());
        for(let i=0;i<n;i++)w.update(i/30,1/30);
        return chars.filter((c,j)=>c.position.distanceTo(start[j])>.025).length;
      };
    }""")
    print('load',ev('[h.mode,h.reducedMotion,w.residentsMoving,chars.length]'))
    assert ev('h.reducedMotion && w.residentsMoving && chars.length>=25')
    before=ev('travel(80)');print('moved',before);assert before>=5
    if not touch:
        page.keyboard.down('w')
        assert ev("h.mode==='explore'")
        distance=ev("""()=>{const a=h.camera.position.clone(); for(let i=0;i<7;i++)h.rpg.update(i/30,1/30);return h.camera.position.distanceTo(a)}""")
        page.keyboard.up('w')
        print('first W',distance)
        assert distance>.13
        page.keyboard.press('q')
    else:
        assert ev("h.mode==='explore'")
        page.locator('.rpg-touch__journal:visible,.rpg-tracker__actions button:first-child:visible').first.tap(timeout=6500)
    toggle=page.get_by_role('button',name='Chuyển động trong làng')
    toggle.wait_for(state='visible',timeout=5000)
    for i in range(2):
        if touch:toggle.tap()
        else:toggle.focus();page.keyboard.press('Enter')
        actual=ev('w.residentsMoving')
        assert actual==bool(i) and toggle.get_attribute('aria-pressed')==str(actual).lower()
        ev('travel(1)')
        n=ev('travel(60)');print('moving',actual,n)
        assert n>=4 if actual else not n
    frame(page)
    page.screenshot(path=str(out/'journal.png'),timeout=90000)
    page.keyboard.press('Escape')
    assert ev("h.mode==='explore' && !h.rpg.journalOpen && h.reducedMotion && w.residentsMoving")
    frame(page)
    page.screenshot(path=str(out/'scene.png'),timeout=90000)
    assert not errors and ev("h.renderer.getContext().getError()===0"),errors
    br.close()
