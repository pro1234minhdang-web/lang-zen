"""Walk the Quán Zen entry and dining aisle with the regular collision solver."""
import os,sys,json,math
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
mobile='--touch' in sys.argv
out=Path(os.environ.get('LANGZEN_EVIDENCE','evidence/zen-dining'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=390,height=844) if mobile else dict(width=1160,height=760),has_touch=mobile,is_mobile=mobile)
    errors=[];results={}
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
    configure(page)
    page.goto(os.environ.get('LANGZEN_BASE','http://127.0.0.1:4186/')+'?view=quan'+('&quality=low' if mobile else ''),wait_until='domcontentloaded')
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__;if(h.mode!=='explore')h.enterExplore();
      const r=window.r=h.rpg,e=window.e=r.explorer;
      r.visit('quan');
      window.go=n=>{for(let i=0;i<n;i++){r.update(i/30,1/30);h.world.update(i/30,1/30)}};
      window.walkTo=(x,z)=>{
        let d=9;
        for(let j=0;j<180;j++){
          const dx=x-e.position.x,dz=z-e.position.z;
          d=Math.hypot(dx,dz);if(d<.03)break;
          e.setFacing(Math.atan2(-dx,-dz),-.1);
          e.setMoveInput(0,Math.min(1,d/.11));e.update(1/30);
        }
        e.setMoveInput(0,0);return d;
      };
      go(1)
    }""")
    def key():
        if mobile:page.locator('.rpg-actionbtn').tap(timeout=9000)
        else:page.keyboard.press("e")
    def shot(k):
        frame(page)
        page.screenshot(path=str(out/(k+'.png')),timeout=90000)
    def walk(x,z):
        d=ev("([x,z])=>walkTo(x,z)",[x,z])
        assert d<.04,(x,z,ev('e.position'))
    def log(k,data):
        results[k]=data
        print(k,data,flush=True)
    slots=ev("""()=>{
      let a=[];h.scene.traverse(o=>{if(o.userData.cupSlot)a.push([o.name,o.children.length,o.position.toArray()])});return a
    }""")
    log('slots',slots);assert len(slots)==6 and all(o[1]==0 for o in slots)
    assert ev("r.getTarget()?.id")=='quan'
    assert ev("!e.canStandAt(0,41.2)")
    key();ev('go(26)')
    assert ev('e.canStandAt(0,41.2)')
    walk(0,42.411);ev('e.setFacing(Math.PI,-.15);go(1);r.setInspection(true)');shot('inside')
    ev('r.setInspection(false)')
    spots=[(3.74,42.896,.841),(-3.8,42.889,.814),(3.89,45.407,.814),(-3.72,45.435,.841)]
    for i,(sx,base,offset) in enumerate(spots):
        for side in [-1,1]:
            n=2*i+(1 if side==-1 else 2)
            z=base+side*offset
            # The open door leaves extend to z=42.1. Step clear of both swept areas first.
            if abs(ev('e.position.x'))>1:
                walk(ev('e.position.x'),max(42.71,ev('e.position.z')))
                walk(0,ev('e.position.z'))
            walk(0,max(42.71,z))
            walk(math.copysign(2.32,sx),max(42.71,z))
            walk(math.copysign(2.32,sx),z)
            target=ev("""s=>{e.setFacing(-Math.sign(s)*Math.PI/2,-.43);go(1);return r.getTarget()}""",sx)
            assert target and target['kind']=='seat' and target['id']=='tea-'+str(n),(target,n,ev('e.position'))
            start=ev("e.position.toArray()")
            if n in [1,6]:shot('approach'+str(n))
            assert not ev('([x,z])=>e.canStandAt(x,z)',[sx,base])
            key();ev("go(20)")
            current=ev("r.getSnapshot()")
            assert current['seated']=='tea-'+str(n) and math.dist(current['position'],[sx,1.629,z])<.01,current
            assert 'Đứng dậy' in current['target']['verb']
            if n in [1,2,5,8]:shot('sat'+str(n))
            if n==1:
                yaw=ev('e.facing.yaw')
                if mobile:
                    p=page.context.new_cdp_session(page)
                    for event,x in [('touchStart',180),('touchMove',211),('touchMove',266),('touchEnd',0)]:
                        p.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':([dict(x=x,y=410,id=1)] if x else [])})
                else:
                    page.keyboard.down('ArrowLeft');ev('go(4)');page.keyboard.up('ArrowLeft')
                assert abs(ev('e.facing.yaw')-yaw)>.036
            if n==2 and not mobile:page.keyboard.press('Escape')
            elif n==3 and not mobile:
                page.keyboard.down('w');ev('go(2)');page.keyboard.up('w')
            else:key()
            ev("go(21)")
            assert ev("!e.seated&&r.activeNow&&e.canStandAt(e.position.x,e.position.z)")
            assert math.dist(ev('e.position.toArray()'),start)<.035
            log('seat'+str(n),[target['verb'],current['position']])
    walk(0,ev('e.position.z'));walk(0,46.41)
    ev('e.setFacing(Math.PI,-.314);go(1);r.setInspection(true)');shot('display')
    log('displayTarget',ev('r.getTarget()'))
    assert ev('!r.getTarget()')
    ev('r.setInspection(false)')
    walk(0,39.19);ev('e.setFacing(Math.PI,.106);go(1)')
    key();ev('go(24)');assert ev("!e.canStandAt(0,41.2)")
    log('exited',ev('e.position.toArray()'))
    log('errors',errors)
    assert not errors,errors
    (out/'dining.json').write_text(json.dumps(results,indent=2,ensure_ascii=False),encoding='utf8')
    b.close()
