"""Reproducible walking-height views and aggregate render counters. Use ZEN_STEP_RENDER=1."""
import sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
prefix=Path(sys.argv[2]);prefix.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=1160,height=760))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
    configure(page)
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__;if(h.mode!=='explore')h.enterExplore();
      window.r=h.rpg;window.e=r.explorer;window.eye=h.camera.position;
      h.renderer.info.autoReset=false;
    }""")
    for name in sys.argv[3:]:
        ev("""name=>{
          const [id,type]=name.split('-');
          if(id==='pines')r.teleport(79.43,-14.31,1.005,-.251);
          else if(id==='shelter')r.teleport(73.78,-21.11,Math.PI,-.183);
          else if(id==='pinecone')r.teleport(67.71,-14.76,-1.12,-.15);
          else if(id==='iceback')r.teleport(71.347,-9.891,Math.PI,.029);
          else if(id==='icepath')r.teleport(71.528,-6.766,0,.319);
          else if(id==='lantern')r.teleport(71.4,-3.83,0,-.166);
          else if(id==='slopeview')r.teleport(66.12,-15.96,-2.147,.12);
          else if(id==='icebank')r.teleport(74.4,-10.65,.717,-.356);
          else if(id==='iceangle')r.teleport(71.33,-11.51,-.37,-.374);
          else if(id==='batu'||id==='uut'||id==='bay'){
            const p=h.world.npcs[{batu:'baTu',uut:'coUt',bay:'ongBay'}[id]].position;
            r.teleport(p.x,p.z+.865,0,-.181);
            for(let i=0;i<35;i++){r.update(i/30,1/30);h.world.update(i/30,1/30)}
            if(type==='side')r.teleport(p.x+.796,p.z+.414,1.091,-.113);
          }
          else if(id==='spring')r.teleport(42.8,8.6,0,-.265);
          else if(id==='loop')r.teleport(37.1,15.2,-1.68,.11);
          else if(id==='chimney')r.teleport(-32.4,26.6,2.048,.535);
          else if(id==='fireside')r.teleport(-38.77,23.16,1.26,-.369);
          else if(id==='cafe')r.teleport(1.43,43.31,-2.19,-.51);
          else if(id==='garden')r.teleport(-1.56,44.82,1.77,-.398);
          else if(id==='counter')r.teleport(-1.17,45.714,-2.857,-.208);
          else if(id==='bar')r.teleport(.174,44.64,3.14,-.053);
          else if(id==='salon')r.teleport(-2.73,42.47,-2.27,-.148);
          else if(id==='teaentry')r.teleport(2.238,34.74,-2.941,.163);
          else if(id==='climb')r.teleport(62.2,-2,-Math.PI/2,.32);
          else if(id==='bound')r.teleport(68.42,-1.34,-1.39,.216);
          else if(id==='lookout')r.teleport(74.65,-3.28,1.88,-.1);
          else if(id==='track')r.teleport(51.18,-1.44,1.3,-.564);
          else if(id==='gravel')r.teleport(40.36,-1.59,-1.394,-.261);
          else if(id==='bridgefront')r.teleport(-15.7,27.88,1.63,.19);
          else if(id==='bridgebank')r.teleport(-30.2,33.45,-.89,.074);
          else if(id==='dockside')r.teleport(-28.1,32.78,-2.48,-.44);
          else if(id==='potter')r.teleport(-34.6,28.22,.14,.1);
          else if(id==='vaults')r.teleport(-35.74,20.23,2.46,.21);
          else if(id==='clayroad')r.teleport(-30.28,17.84,2.35,.11);
          else if(id==='kilnside')r.teleport(-37.74,26.72,2.13,.13);
          else if(id==='riverside')r.teleport(-29.95,20.6,-2.38,-.16);
          else if(id==='peak')r.teleport(59.8,-2,Math.PI/2,-.159);
          else if(id==='plaza')r.teleport(1.7,7.26,.35,.12);
          else if(id==='portrait'){
            const p=h.world.npcs.baTu.position,angle=type==='side'?.65:.03;
            r.teleport(p.x+1.52*Math.sin(angle),p.z+1.52*Math.cos(angle),angle,-.14);
            for(let i=0;i<40;i++){r.update(i/30,1/30);h.world.update(i/30,1/30)}
          }else{
            r.visit(id);
            if(type==='inside'||type==='angle'){
              const d=h.scene.getObjectByName('door-'+id);
              if(!d.userData.door.open)r.interact();
              for(let k=0;k<24;k++)h.world.update(k/30,1/30);
              e.setMoveInput(0,1);for(let i=0;i<30;i++)e.update(1/30);e.setMoveInput(0,0);
              if(type==='angle'){
                e.setMoveInput(1,0);for(let i=0;i<11;i++)e.update(1/30);e.setMoveInput(0,0);
              }
              r.teleport(eye.x,eye.z,d.rotation.y+(type==='angle'?.54:0),id==='trachieu'?-.437:-.226);
            }else if(type==='front'){
              e.setMoveInput(0,-1);for(let i=0;i<32;i++)e.update(1/30);e.setMoveInput(0,0);r.teleport(eye.x,eye.z,e.facing.yaw,.184);
            }
          }
          r.setInspection(type!=='hud');h.renderer.info.reset();
        }""",name)
        frame(page);page.screenshot(path=str(prefix/(name+'.png')),timeout=90000)
        print(name,ev('h.getStats()'))
    assert not errors,errors
    b.close()