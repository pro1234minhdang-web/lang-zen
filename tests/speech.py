"""Exercise E at a real hinged entrance, conversation, and the delivery cutscene.
Measure deformed lip and finger vertices with the browser requesting calm motion.
"""
import os,json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
from e2e_celadon import AIM_NPC
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/speech'));out.mkdir(exist_ok=True,parents=True)
base=os.environ.get("LANGZEN_BASE",'http://127.0.0.1:4197/')
before='--baseline' in sys.argv
touch='--touch' in sys.argv
os.environ['ZEN_STEP_RENDER']='1'
with sync_playwright() as pw:
    br=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    p=br.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1090,height=760),has_touch=touch,reduced_motion='no-preference' if '--normal' in sys.argv else 'reduce')
    errors=[];book={}
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:260]) if m.type=='error' else None)
    p.add_init_script("""localStorage.setItem('lang-zen-rpg-v1',JSON.stringify({story:{cup:true,water:true,brewed:true,gift:'baTu'},luck:95,
         inventory:{'Ấm trà sen ngọc':1},picked:['lixi-1'],quests:{lixi:'active'}}));""")
    configure(p)
    p.goto(base+'?view=gom'+('&quality=low' if touch else ''),wait_until='domcontentloaded',timeout=120000)
    p.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev=p.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,r=window.r=h.rpg,w=window.w=h.world;
      let now=0,rr=r.update.bind(r),ww=w.update.bind(w);
      window.go=n=>{for(let i=0;i<n;i++){now+=1/60;rr(now,1/60);ww(now,1/60)}};
      r.update=()=>{};w.update=()=>{};
      window.snap=()=>r.getSnapshot();
      window.focusOn=id=>{window.a=w.npcs[id];a.userData.lod(a.position,10);go(13)};
      window.door=h.scene.getObjectByName('door-gom');go(1);
      window.series=(n)=>{
        let rows=[];
        const lips=a.getObjectByName('portrait').geometry;
        const [W,H]=lips.userData.rings;const pos=lips.attributes.position,uv=lips.attributes.uv;
        const mouth=[345,354,342][a.userData.cast];
        let k=0,best=1e6;
        for(let y=0;y<H;y++){const i=Math.floor(W*.5)+y*(W+1),d=Math.abs((1-uv.getY(i))*1024-mouth);
          if(d<best){best=d;k=i}
        }
        const joints=[];
        a.traverse(o=>{if(o.isBone&&/^(Thumb|Index|Ring|Little|Middle)_/.test(o.name))joints.push(o)});
        if(lips.userData.lipRow)k=lips.userData.lipRow*(W+1)+Math.floor(W*.5);
        const first=joints.slice(0,15);
        for(let q=0;q<n;q++){
          go(1);
          const d=a.userData;
          const width=2*Math.abs(pos.getX(k+5)),gap=pos.getY(k-2*(W+1))-pos.getY(k+2*(W+1));
          rows.push({jaw:d.aperture,gap:gap*1000,width:width*1000,round:d.roundness,stress:d.stress,digits:first.map(b=>b.rotation.z),
           pitch:a.getObjectByName('head').rotation.x,move:a.position.toArray(),speaking:d.speaking});
        }
        return rows
      }
    }""")
    def photo(tag):
        if '--fast' in sys.argv:return
        frame(p);p.screenshot(path=str(out/(tag+'.png')),timeout=90000)
    def interact():
        if touch:p.locator('.rpg-actionbtn').tap(timeout=6500)
        else:p.keyboard.press('e')
    print('start',ev('[h.mode,h.reducedMotion,w.residentsMoving,snap().target]'))
    photo('closed')
    interact()
    book['swing']=ev("Array.from({length:20},()=>{go(1);return [door.userData.door.progress,door.children[0].rotation.y]})")
    photo('swing')
    ev('go(30)');photo('open')
    interact()
    book['close']=ev("Array.from({length:46},()=>{go(1);return [door.userData.door.progress,door.children[0].rotation.y]})")
    print('hinge',book['swing'][0],book['swing'][19],book['close'][-1])
    def line(key,n,shots):
        n=max(n,ev("()=>{const t=r.conversation.phrase.at(-1);return Math.ceil(60*((t?.start||0)+(t?.duration||0)+.7))}"))
        seq=[]
        for i,tag in shots:
            seq+=ev('series('+str(i-len(seq))+')')
            photo(key+'-'+tag)
        seq+=ev('series('+str(n-len(seq))+')')
        book[key]=seq
        def swing(k):
            vals=[t[k] for t in seq];return round(max(vals)-min(vals),5)
        print(key,'jaw gap width pitch',*[swing(k) for k in ['jaw','gap','width','pitch']], 'active',sum(t['jaw']>.15 for t in seq), 'digits', len(seq[0]['digits']),'end',seq[-1]['jaw'])
    for id in ['coUt','baTu']:
        target=ev(AIM_NPC.replace('r.update(performance.now() / 1000, 1 / 60);','go(1);'),id);assert target['ok'],target
        ev('id=>focusOn(id)',id);interact()
        assert ev('snap().dialogOpen'),id
        line(id,450,[(54,'a'),(77,'b'),(390,'settled')])
        if id=='baTu':
            offer=p.locator('[data-choice=offer-tea]')
            if touch:offer.tap()
            else:offer.click()
            line('gift',456,[(58,'offer'),(136,'receive'),(225,'sip'),(410,'rest')])
            assert ev('snap().state.story.delivered')
        p.keyboard.press('Escape')
        ev('go(18)')
        assert ev('!a.userData.speaking&&!snap().dialogOpen')
    (out/'series.json').write_text(json.dumps(book,indent=1))
    print('errors',errors)
    assert not errors and ev('h.renderer.getContext().getError()===0')
    if not before:
        assert 0<book['swing'][0][0]<book['swing'][-1][0]<1 and book['close'][-1][0]==0
        for key in ['coUt','baTu','gift']:
            t=book[key];j=[a['jaw'] for a in t]
            assert sum(a>.15 for a in j)>6 and max(j)>.5 and j[-1]<.025,(key,max(j),j[-1])
            gaps=[a['gap'] for a in t]
            assert max(gaps)-min(gaps)>1.35 and max(gaps)<18
            assert len(t[0]['digits'])==15 and all(max(col)-min(col)>.001 for col in zip(*(a['digits'] for a in t)))
    br.close()
