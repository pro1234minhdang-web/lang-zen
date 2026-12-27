"""Exercise the real E, L, Tab, tap, reset, reduced-motion and persisted letter flows."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
touch='--touch' in sys.argv
out=Path(os.environ.get('LANGZEN_EVIDENCE','evidence/packet'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    screen=dict(width=390,height=844) if touch else dict(width=1160,height=760)
    page=b.new_page(viewport=screen,has_touch=touch,is_mobile=touch)
    errors=[];log={}
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
    configure(page)
    ev=page.evaluate
    key=page.keyboard.press
    def put(k,data):
        log[k]=data
        print(k,json.dumps(data,ensure_ascii=False)[:400],flush=True)
    def start():
        page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
        ev("""()=>{
          window.h=window.__LANG_ZEN__;if(h.mode!=='explore')h.enterExplore();
          window.r=h.rpg;window.e=r.explorer;
          window.snap=()=>r.getSnapshot();
          window.d=()=>document.querySelector('dialog.packet-dialog[open]');
          window.go=n=>{for(let i=0;i<n;i++)r.update(i/30,1/30)};
          window.aim=n=>{
            const p=h.scene.getObjectByName('lixi-'+n).position;
            const x=p.x*1.95,z=(p.z+.4)*1.95-.4;
            r.teleport(x,z,Math.atan2(x-p.x,z-p.z),Math.atan2(p.y-1.68,Math.hypot(x-p.x,z-p.z)));
            h.camera.updateMatrixWorld();go(1);
            return r.getTarget()
          };
        }""")
    def activate(selector):
        el=page.locator(selector)
        if touch:el.tap(timeout=45000)
        else:el.click(timeout=45000)
    def photo(label):
        page.screenshot(path=str(out/(label+'.png')),timeout=90000)
    def pick(n):
        t=ev("aim("+str(n)+")")
        assert t and t['id']=='lixi-'+str(n),t
        if touch:activate('.rpg-actionbtn')
        else:key('e')
        ev("go(1)")
        assert ev("!h.scene.getObjectByName('lixi-"+str(n)+"').visible")
    def openit():
        if touch:activate('.packet-chip')
        else:key('l')
        page.wait_for_selector('.packet-dialog[open]',timeout=15000)
        page.wait_for_timeout(200)
    def wrap(scope):
        total=ev("""s=>{
           window.controls=()=>Array.from(document.querySelector(s).querySelectorAll('button')).filter(b=>!b.disabled&&b.getClientRects().length);
           controls()[0].focus();return controls().length;
        }""",scope)
        assert total>1
        seq=[]
        for k in ['Tab','Shift+Tab']:
            for i in range(total):
                key(k);seq.append(ev('controls().indexOf(document.activeElement)'))
                assert seq[-1]==((i+1 if k=='Tab' else -i-1)%total),(seq,total)
        put(scope,seq)
    def bounds(label):
        result=ev("""()=>{
          const dialog=d(),r=dialog.getBoundingClientRect();
          const nodes=Array.from(dialog.querySelectorAll('button,h2,h3,p,.packet-hint')).filter(b=>b.getClientRects().length);
          const boxes=nodes.map(n=>n.getBoundingClientRect());
          const overflow=nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent);
          const tooSmall=nodes.filter(n=>n.tagName==='BUTTON'&&(n.offsetHeight<44||n.offsetWidth<44)).map(n=>n.textContent);
          const collisions=[];
          for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
            const a=boxes[i],b=boxes[j];
            if(Math.max(a.left,b.left)<Math.min(a.right,b.right)-1&&Math.max(a.top,b.top)<Math.min(a.bottom,b.bottom)-1)collisions.push([i,j]);
          }
          return {size:[r.width,r.height],scroll:[dialog.scrollWidth-dialog.clientWidth,dialog.scrollHeight-dialog.clientHeight],overflow,tooSmall,collisions,clip:r.bottom>innerHeight+1||r.right>innerWidth+1};
        }""")
        put(label,result);assert not (result['overflow'] or result['tooSmall'] or result['collisions'] or result['clip'] or result['scroll'][0]>1),result
    page.goto(os.environ.get('LANGZEN_BASE','http://127.0.0.1:4186/')+'?view=market'+('&quality=low' if touch else ''),wait_until='domcontentloaded')
    start()
    pick(1)
    key('e');key('e')
    assert ev("snap().state.picked.length===1&&snap().state.luck===50")
    photo('picked');openit();bounds('puzzle');photo('sealed')
    put('clips',ev("d().querySelector('.packet-stage').dataset.clips"))
    assert set(log['clips'].split())=={'LiftFlap','ReadLetter'}
    assert ev("d().dataset.step==='seals'&&document.activeElement.matches('[data-dial]')&&document.pointerLockElement===null")
    wrap('.packet-dialog')
    if touch:activate('[data-dial="0"]')
    else:key('1')
    put('partial',ev("snap().state.turns"))
    assert ev("d().querySelector('[data-packet=open]').disabled")
    key('Escape');page.wait_for_timeout(100)
    assert ev("!d()&&!snap().state.opened.length&&document.activeElement.id==='scene'&&e.enabled")
    if not touch:
        page.reload(wait_until='domcontentloaded');start()
        assert ev("snap().state.turns") == log['partial']
        assert ev("!h.scene.getObjectByName('lixi-1').visible&&snap().state.luck===50")
    if touch:activate('.rpg-touch__journal')
    else:key('q')
    assert ev('snap().journalOpen')
    wrap('.rpg-journal');photo('journal')
    activate('[data-letter="lixi-1"]');assert ev("d().dataset.step==='seals'")
    if touch:
        page.set_viewport_size({'width':320,'height':640});page.wait_for_timeout(150)
        bounds('small');photo('small')
        page.set_viewport_size({'width':844,'height':390});page.wait_for_timeout(150)
        bounds('landscape');photo('landscape')
        page.set_viewport_size(screen)
    for i in range(3):
        for _ in range(3):
            if ev("d().querySelectorAll('[data-dial]')["+str(i)+"].disabled"):break
            if touch:activate(f'[data-dial="{i}"]')
            else:key(str(i+1))
    page.wait_for_timeout(520)
    assert ev("!d().querySelector('[data-packet=open]').disabled")
    photo('matched')
    ev("""()=>{
      window.timeline=[];
      const stage=d().querySelector('.packet-stage');
      new MutationObserver(()=>timeline.push([stage.dataset.phase,+stage.dataset.tear,+stage.dataset.frame]))
       .observe(stage,{attributes:true,attributeFilter:['data-frame']});
    }""")
    activate('[data-packet="open"]')
    assert ev('document.activeElement.dataset.packet==="skip"')
    for number in ([17] if touch else [9,17,25,32,53,65,85]):
        page.wait_for_function("parseInt(d().querySelector('.packet-stage').dataset.frame)>="+str(number),timeout=12000)
        photo('motion'+str(number))
    if touch:activate('[data-packet="skip"]')
    page.wait_for_function("d().dataset.step==='read'",timeout=12000)
    bounds('read');photo('unfolded')
    trace=ev('timeline')
    put('tear',trace)
    assert len(set(row[1] for row in trace if row[0]=='tear' and 0<row[1]<1000))>3
    assert all(a[1]<=b[1] for a,b in zip(trace,trace[1:]))
    if not touch:assert set(i[0] for i in trace)=={'tear','flap','letter'}
    state=ev('snap().state')
    activate('[data-packet="replay"]')
    page.wait_for_function("d().dataset.step==='opening'&&+d().querySelector('.packet-stage').dataset.tear>75",timeout=6500)
    assert ev("+d().querySelector('.packet-stage').dataset.tear<1000")
    activate('[data-packet="skip"]')
    assert ev("d().dataset.step==='read'") and ev('snap().state')==state
    assert ev("snap().state.luck===50&&snap().state.opened.length===1&&document.activeElement.dataset.packet==='back'")
    activate('[data-packet="back"]')
    assert ev("!d()&&snap().journalOpen&&document.activeElement.dataset.letter==='lixi-1'")
    activate('[data-letter="lixi-1"]');assert ev("d().dataset.step==='read'")
    key('Escape');key('Escape')
    assert ev("!snap().journalOpen&&e.enabled&&snap().state.luck===50")
    pick(2)
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function('h.reducedMotion')
    openit()
    activate('[data-packet="help"]');activate('[data-packet="open"]')
    assert ev("d().dataset.step==='read'&&snap().state.opened.length===2")
    key('Escape')
    before=ev("snap().state")
    page.reload(wait_until='domcontentloaded');start()
    put('restored',ev("snap().state"))
    assert before==log['restored']
    key('l');assert ev("d().dataset.step==='read'")
    key('Escape');assert ev('!d()&&e.enabled')
    put('errors',errors);assert not errors
    (out/'packet.json').write_text(json.dumps(log,indent=2,ensure_ascii=False),encoding='utf8')
    b.close()
