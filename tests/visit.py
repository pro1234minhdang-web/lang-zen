"""Exercise the actual scene, controls, collisions, and character animation in Chromium."""
import sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure, frame
Path('.scratch').mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=1160,height=760))
    errors=[]
    def log(err):
        print('ERR',err)
        errors.append(str(err))
    page.on('pageerror',log)
    page.on('console',lambda m:log(m.text[:500]) if m.type=='error' else None)
    configure(page)
    page.goto(sys.argv[1],wait_until='domcontentloaded',timeout=90000)
    page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__;if(h.mode!=='explore')h.enterExplore();
      window.r=h.rpg;window.e=r.explorer;window.eye=h.camera.position;
      window.step=n=>{for(let i=0;i<n;i++){r.update(i/30,1/30);h.world.update(i/30,1/30)}};
      window.walk=(n,t=1)=>{e.setMoveInput(0,t);for(let i=0;i<n;i++)e.update(1/30);e.setMoveInput(0,0)};
    }""")
    def shot(name):
        frame(page)
        page.screenshot(path='.scratch/'+name+'.png',timeout=90000)
        print(name,ev('h.getStats()'))
    print('Ready',ev('h.getStats()'))
    print('Animation',ev("""()=>{
      const s=h.scene,chars=s.children.filter(c=>c.userData.resident);
      if(chars.length!==25|| !chars.every(c=>c.getObjectByName('portrait')))throw Error('Missing character mesh');
      const before=chars.map(c=>c.position.clone());
      const poses=()=>chars.map(c=>c.getObjectByName('portrait').matrixWorld.toArray().join('/'));
      s.updateMatrixWorld();const a=poses();step(35);s.updateMatrixWorld();
      const moved=chars.filter((c,i)=>c.position.distanceTo(before[i])>.05);
      const changed=poses().filter((pose,i)=>pose!==a[i]);
      if(moved.length<21||changed.length<24)throw Error('Moving '+moved.length+', posed '+changed.length);
      h.world.setReducedMotion(true);step(1);
      const paused=chars.map(c=>c.position.clone());step(5);
      if(chars.some((c,i)=>c.position.distanceTo(paused[i])>.001))throw Error('Reduced motion ignored');
      h.world.setReducedMotion(false);
      const host=h.world.npcs.baTu,pt=host.position.clone();
      r.teleport(pt.x,pt.z+1.8,0,-.1);step(16);
      if(pt.distanceTo(host.position)>.01)throw Error('Host kept walking');
      r.teleport(0,11);step(30);
      if(pt.distanceTo(host.position)<.25)throw Error('Host stopped walking');
      return {moving:moved.length,animated:changed.length};
    }"""))
    ids=ev("h.scene.children.filter(c=>c.name.startsWith('door-')).map(c=>c.name.slice(5))")
    assert len(ids)==len(set(ids))==12,ids
    failures=[]
    for ident in ids:
        report=ev("""id=>{
          const d=h.scene.getObjectByName('door-'+id),status=d.userData.door;
          const signed=()=>{const p=eye.clone();d.worldToLocal(p);return +p.z.toFixed(2)};
          const out={id};r.visit(id);r.update(0,0);
          out.stand=e.canStand(eye.x,eye.z);out.verb=r.getTarget()?.verb;
          walk(25);out.closed=signed();
          out.atThreshold=r.findTarget()?.verb;r.handleKey(new KeyboardEvent('keydown',{code:'KeyE',key:'e'}));step(24);
          out.open=status.progress;r.visit(id);walk(32);out.inside=signed();
          walk(7);out.clear=signed();
          r.teleport(eye.x,eye.z,d.rotation.y+Math.PI,-.1);r.update(0,0);
          if(r.getTarget()?.kind==='door'){r.interact();step(23);out.inner=status.progress;}
          if(!status.open){r.interact();step(22)}
          walk(34);out.outside=signed();
          r.visit(id);if(status.open)r.interact();step(24);out.shut=status.progress;
          return out;
        }""",ident)
        print(report)
        if not (report['stand'] and report['closed']>=.35 and report['open']==1 and report['inside']<-.92 and report.get('inner')==0 and report['outside']>.72 and report['shut']==0):failures.append(ident)
    print('Route checks',ev("""()=>{
      const paths=[];
      for(const z of [-9,6]){
        r.teleport(-18.61,z,Math.PI/2);walk(108);paths.push([eye.x,eye.z]);
        if(eye.x> -29.72)throw Error('Bridge blocked '+z);
      }
      r.teleport(32,-2,-Math.PI/2);walk(246);paths.push(eye.toArray());
      if(eye.y<8.5)throw Error('Trail blocked');
      return paths;
    }"""))
    print('Door issues',failures)
    page.keyboard.press('m')
    assert ev('r.atlas.dialog.open')
    if os.getenv('ZEN_SHOTS'):
        shot('atlas')
    page.locator('.atlas-list button[data-destination=hieusach]').click()
    assert ev('r.getTarget()?.id==="hieusach"')
    page.keyboard.press('m')
    page.keyboard.press('Escape')
    page.wait_for_timeout(120)
    assert ev('!r.atlas.dialog.open&&h.mode==="explore"')
    if os.getenv('ZEN_SHOTS'):
        for view in os.environ['ZEN_SHOTS'].split(','):
            ev("""view=>{
              const [id,mode]=view.split('-');
              if(id==='portrait'){
                const p=h.world.npcs.baTu.position;r.teleport(p.x+.25,p.z+2.02,.119,-.22);step(32)
              }else if(id==='plaza')r.teleport(1.7,7.26,.35,.12);
              else{
                r.visit(id);
                if(mode==='inside'){r.interact();step(23);walk(30)}
                else if(mode==='street'){walk(26,-1);r.teleport(eye.x,eye.z,e.facing.yaw,.223)}
              }
              r.setInspection(mode!=='hud');
            }""",view)
            shot(view)
    assert not failures,failures
    assert not errors,errors
    b.close()
