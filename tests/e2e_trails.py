"""Exercise both walks with real Explorer movement, mobile UI and animation matrices."""
from frames import configure, frame
from playwright.sync_api import sync_playwright
from frames import chrome_args
import math, sys
base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173/'

with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    page=b.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:500]) if m.type=='error' else None)
    configure(page)
    page.goto(base)
    wait=lambda:page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=240000)
    wait()
    ev=page.evaluate
    def shot(name):
        frame(page)
        page.wait_for_timeout(400)
        page.screenshot(path=f'.scratch/{name}.png',timeout=90000)
    def tap(selector):
        page.locator(selector).first.tap(timeout=30000)
    def checkbar():
        m=ev("""() => {
          const rect=o=>{const r=o.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}};
          const brand=rect(document.querySelector('.brand')),bar=rect(document.querySelector('.tools'));
          const overlap=brand.right>bar.left && bar.right>brand.left && brand.bottom>bar.top && bar.bottom>brand.top;
          const buttons=[...document.querySelectorAll('.tools .tool')].filter(b=>getComputedStyle(b).display!=='none').map(b=>{const r=b.getBoundingClientRect();return {id:b.id||b.getAttribute('aria-label'),w:r.width,h:r.height,right:r.right,left:r.left}});
          return {overlap,brand,bar,buttons,w:innerWidth};
        }""")
        # Phones stack the tools under the wordmark; wider viewports keep one row.
        assert not m["overlap"], m
        assert m["brand"]["left"]>=0 and m["brand"]["right"]<=m["w"]+1, m
        assert m["bar"]["left"]>=0 and m["bar"]["right"]<=m["w"]+1, m
        assert all(b["w"]>=40 and b["h"]>=40 and b["left"]>=0 and b["right"]<=m["w"]+1 for b in m["buttons"]), m
        print("BAR", m["w"], "brand", round(m["brand"]["right"]), "tools", round(m["bar"]["left"]), "->", round(m["bar"]["right"]), "top", round(m["bar"]["top"]), "|", len(m["buttons"]), "buttons", flush=True)
    for w,h in [(390,844),(844,390)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(700)
        shot(f'tour{w}')
        checkbar()
        tap('#btn-freecam')
        shot(f'fly{w}')
        pos=ev('window.__LANG_ZEN__.camera.position.y')
        btn=page.locator('[data-flight=KeyE]').bounding_box()
        page.mouse.move(btn['x']+25,btn['y']+20)
        page.mouse.down()
        ev("()=>{for(let i=0;i<18;i++) window.__LANG_ZEN__.freecam.update(1/30)}")
        page.mouse.up()
        assert ev('window.__LANG_ZEN__.camera.position.y')>pos+1
        tap('#btn-freecam')
        tap('#btn-explore')
        shot(f'walk{w}')
        assert page.locator('.rpg-touch').is_visible()
        tap('.rpg-touch__journal')
        shot(f'book{w}')
        assert ev("document.querySelector('.rpg-journal__body').scrollWidth <= document.querySelector('.rpg-journal__body').clientWidth+1")
        tap('.rpg-journal__head button')
        # Bà Tư strolls a slow loop around the tree: stand in front of her live
        # position (within engagement range so she pauses) before using the button.
        ev("""()=>{const h=window.__LANG_ZEN__,r=h.rpg,p=h.world.npcs.baTu.position; r.teleport(p.x,p.z+2.75,0,0); r.update(1,1/30)}""")
        tap('.rpg-actionbtn')
        shot(f'talk{w}')
        assert ev("window.__LANG_ZEN__.rpg.getSnapshot().dialogOpen")
        tap('.rpg-dialog .rpg-close')
        tap('.rpg-tracker__actions .rpg-chipbtn--ghost')
        print('Touch passed', w, flush=True)
    page.set_viewport_size(dict(width=1024,height=720))
    page.wait_for_timeout(500)
    tap('#btn-explore')
    ev("""()=>{ const r=window.__LANG_ZEN__.rpg; r.teleport(0,8.6,0,0); }""")
    # Joystick inputs in world X,Z at yaw zero. Test the whole path from spawn and back.
    def walk(x,z):
        result=ev("""([x,z])=>{
          const h=window.__LANG_ZEN__,r=h.rpg,e=r.explorer,p=h.camera.position;
          for(let i=0;i<600;i++){
            let dx=x-p.x,dz=z-p.z;
            if(Math.hypot(dx,dz)<0.035) break;
            const a=e.facing.yaw, k=Math.max(Math.hypot(dx,dz),0.11);
            e.setMoveInput((Math.cos(a)*dx-Math.sin(a)*dz)/k,(-Math.sin(a)*dx-Math.cos(a)*dz)/k);
            e.update(1/30);
          }
          e.setMoveInput(0,0);r.update(1,1/30);
          return [p.x,p.z,r.getSnapshot().zone]
        }""",[x,z])
        assert math.dist(result[:2],[x,z])<0.06, (result,x,z)
        print('Walk',result)
    for x,z,sign,name in [(27.8,5.5,-1,'kite'),(-37.8,6,1,'lotus')]:
        walk(0,6.55)
        walk(8 if x>0 else -8,6.55)
        walk(x,z)
        ev("""sign=>{
          const r=window.__LANG_ZEN__.rpg, e=r.explorer;
          const code=sign<0?'ArrowRight':'ArrowLeft';
          window.dispatchEvent(new KeyboardEvent('keydown',{code}));
          for(let i=0;i<20;i++)e.update(Math.PI/70);
          window.dispatchEvent(new KeyboardEvent('keyup',{code}));
          r.update(1,1/30);
        }""",sign)
        shot(name)
        target=ev('window.__LANG_ZEN__.rpg.getSnapshot().target')
        assert target and target['id']==name,target
        tap('.rpg-actionbtn')
        tap('[data-choice=stamp]')
        assert ev("Object.keys(window.__LANG_ZEN__.rpg.getSnapshot().state.inventory).some(k=>k.startsWith('Dấu mộc'))")
        # Return to the same world heading before continuing.
        ev("""sign=>{
          const r=window.__LANG_ZEN__.rpg, e=r.explorer,code=sign<0?'ArrowLeft':'ArrowRight';
          window.dispatchEvent(new KeyboardEvent('keydown',{code}));
          for(let i=0;i<20;i++)e.update(Math.PI/70);
          window.dispatchEvent(new KeyboardEvent('keyup',{code}));
        }""",sign)
        if x>0:
            walk(29.05,5.5);walk(29.05,-6.6);walk(29.05,5.5)
        walk(8 if x>0 else -8,6.55)
        walk(0,6.55)
    print('Stamps', ev("window.__LANG_ZEN__.rpg.getSnapshot().state.inventory"))
    assert ev("""()=>{const h=window.__LANG_ZEN__,w=h.world;
      function sample(){ return ['diều','hoa-dang','silk-red'].map(n=>{const o=h.scene.getObjectByName(n);
        return [...(o.instanceMatrix?.array ?? o.matrix.elements)].join(',')})}
      function advance(){w.update(2,.25);h.scene.updateMatrixWorld(true);return sample()}
      const a=advance(),b=advance();w.setReducedMotion(true);const c=advance(),d=advance();
      return a.every((v,i)=>v!==b[i] && c[i]===d[i] && !v.includes('NaN'));
    }""")
    page.reload()
    wait()
    assert ev("Object.keys(window.__LANG_ZEN__.rpg.getSnapshot().state.inventory).filter(k=>k.startsWith('Dấu mộc')).length===2")
    assert not errors,errors
    print("PASS touch, both routes, stamps, reload, animation and reduced motion")
    b.close()
