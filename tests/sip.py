"""Check the actual handover, rim contact, hand pose, skip and interruption."""
from pathlib import Path
import os,json,sys
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
from e2e_celadon import AIM_NPC
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/sip'));out.mkdir(parents=True,exist_ok=True)
os.environ['ZEN_STEP_RENDER']='1'
errors=[]
touch='--touch' in sys.argv
quick='--fast' in sys.argv
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    p=b.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1080,height=760),has_touch=touch,reduced_motion='reduce')
    configure(p)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
    p.goto(os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market'+('&quality=low' if touch else ''),wait_until='domcontentloaded')
    p.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
    ev=p.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,w=window.w=h.world,r=window.r=h.rpg;
      if(h.mode!=='explore')h.enterExplore();
      const rr=r.update.bind(r),ww=w.update.bind(w);
      r.update=w.update=()=>{};
      let t=0;
      window.go=n=>{for(let j=0;j<n;j++){t+=1/60;rr(t,1/60);ww(t,1/60)}};
      window.snap=()=>r.getSnapshot();
      window.drink=n=>{
        const rows=[];
        const cover=r.conversation.offering;
        const cup=a.getObjectByName('Chén trà'),hand=cup.parent;
        const face=a.getObjectByName('portrait'),skin=face.geometry;
        const width=skin.userData.rings[0],base=(skin.userData.lipRow+2)*(1+width)+width/2;
        const finger=hand.children.find(o=>o.isSkinnedMesh);
        for(let j=0;j<n;j++){
          go(1);a.updateMatrixWorld(true);
          const lip=h.camera.position.clone().fromBufferAttribute(skin.attributes.position,base);
          face.localToWorld(lip);
          const edge=cup.localToWorld(lip.clone().set(0,.077,-.0562));
          const offset=hand.worldToLocal(cup.getWorldPosition(lip.clone()));
          const tray=cover.getObjectByName('LotusCup');
          const meet=tray.getWorldPosition(lip.clone()).distanceTo(cup.getWorldPosition(lip.clone()));
          const keys=finger.skeleton.bones.filter(o=>o.name!=='Wrist');
          const digits=keys.map(o=>o.rotation.z);
          rows.push({time:a.userData.teaTime,rim:lip.distanceTo(edge),palm:offset.toArray(),jaw:a.userData.aperture,
            cup:cup.visible&&cup.children.length>=2,tray:tray.visible&&cover.visible,meet,digits});
        }
        return rows
      };
    }""")
    def shot(tag):
        if quick:return
        frame(p);p.screenshot(path=str(out/(tag+'.png')))
    def select(q):
        if touch:p.locator(q).tap()
        else:p.locator(q).click()
    for whom,legacy in [('baTu',False),('ongBay',False),('ongBay',True)]:
        title=whom+('-old' if legacy else '')
        ev("""([id,old])=>{
          const s=r.state;
          s.quests={lixi:'done',tea:'active',harvest:'locked'};
          s.inventory={'Ấm trà sen':1,'Ấm trà sen ngọc':1};
          s.story={cup:true,water:true,brewed:true,gift:old?null:id,delivered:false,following:false,seen:false};
          window.a=w.npcs[id];a.userData.lod(a.position,10);go(12);
        }""",[whom,legacy])
        target=ev(AIM_NPC.replace('r.update(performance.now() / 1000, 1 / 60);','go(1);'),whom)
        assert target['ok'],target
        if touch:select('.rpg-actionbtn')
        else:p.keyboard.press('e')
        ev('go(84)')
        before=ev('snap().state.luck')
        select('[data-choice=turnin]' if legacy else '[data-choice=offer-tea]')
        states=[]
        for end,tag in [(63,'offer'),(101,'reach'),(110,'transfer'),(141,'take'),(201,'lift'),(222,'taste'),(312,'rest')]:
            states+=ev('drink('+str(end-len(states))+')')
            if not legacy:shot(title+'-'+tag)
        (out/(title+'.json')).write_text(json.dumps(states))
        taste=[s for s in states if 3.34<s['time']<3.95]
        print(title,'frames',len(states),'rim at lips',max(s['rim'] for s in taste),'handover',min(s['meet'] for s in states[:111]),
              'speaking',max(s['jaw'] for s in taste),'once',ev('snap().state.luck')-before)
        assert all(s['cup']!=s['tray'] for s in states)
        assert max(s['rim'] for s in taste)<.002 and max(s['jaw'] for s in taste)<.01
        assert min(s['meet'] for s in states[:111])<.014
        assert max(max(row)-min(row) for row in zip(*(s['palm'] for s in states)))<.0001
        assert ev('snap().state.luck')-before==(60 if whom=='baTu' else 80)
        select('.rpg-skip');ev('go(3)')
        assert ev('snap().dialogOpen')
        p.keyboard.press('Escape');ev('go(32)')
        assert ev("!snap().dialogOpen && !a.getObjectByName('Chén trà').visible && !a.userData.accepting && !a.userData.speaking && r.explorer.enabled")
    assert not errors,errors
    b.close()
