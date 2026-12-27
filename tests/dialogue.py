"""Exercise focus, motion clips and HUD restoration using a prepared tea save."""
import sys,os,json,math
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
from e2e_celadon import AIM_NPC
touch='--touch' in sys.argv
host='ongBay' if '--bridge' in sys.argv else 'baTu'
out=Path(os.environ.get('LANGZEN_EVIDENCE','evidence/delivery'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1240,height=776),has_touch=touch,is_mobile=touch)
    errors=[];log={}
    page.set_default_timeout(45000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
    configure(page)
    page.add_init_script("""if(!localStorage.getItem('lang-zen-rpg-v1'))localStorage.setItem('lang-zen-rpg-v1',
       JSON.stringify({story:{cup:true,water:true,brewed:true,gift:'"""+host+"""'},luck:95,
         inventory:{'Ấm trà sen ngọc':1},picked:['lixi-1'],quests:{lixi:'active'}}));""")
    ev=page.evaluate;key=page.keyboard.press
    def put(k,data):
        log[k]=data;print(k,json.dumps(data,ensure_ascii=False)[:630],flush=True)
    def start():
        page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
        ev("""()=>{
          window.h=window.__LANG_ZEN__;if(h.mode!=='explore')h.enterExplore();
          window.r=h.rpg;window.e=r.explorer;
          window.snap=()=>r.getSnapshot();
          window.go=n=>{for(let i=0;i<n;i++){r.update(i/30,1/30);h.world.update(i/30,1/30)}};
          window.hud=()=>{
            const info=[];
            for(let t=document.querySelector('.rpg-tracker__story');t;t=t.parentElement){
              const s=getComputedStyle(t);
              info.push([t.className,t.hidden,s.display,s.visibility,s.opacity,t.getClientRects().length]);
            }
            return [r.inspecting,info,document.activeElement.className,document.activeElement.id]
          };
        }""")
    def controls():
        return ev("""()=>Array.from(document.querySelectorAll('.rpg-dialog button')).filter(b=>!b.disabled&&b.getClientRects().length).map(b=>[b.textContent,b===document.activeElement])""")
    def photo(name):
        frame(page)
        page.screenshot(path=str(out/(name+'.png')),timeout=90000)
    def act(sel):
        l=page.locator(sel)
        if touch:l.tap()
        else:l.click()
    def open_convo():
        t=ev(AIM_NPC,host);assert t['ok'],t
        if touch:act('.rpg-actionbtn')
        else:key('e')
        page.wait_for_function('snap().dialogOpen')
        ev('go(32)')
    page.goto(os.environ.get('LANGZEN_BASE','http://127.0.0.1:4186/')+('?quality=low' if touch else ''),wait_until='domcontentloaded')
    start()
    put('enter',ev('hud()'))
    open_convo();put('in_dialog',ev('hud()'))
    photo('before')
    c=controls();put('controls',c)
    idx=next(i for i,l in enumerate(c) if l[1])
    seq=[]
    for direction in (1,-1):
        for j in range(len(c)):
            key('Tab' if direction>0 else 'Shift+Tab')
            idx=(idx+direction)%len(c);seq.append(controls()[idx])
            assert seq[-1][1],(idx,seq)
    put('wrap',seq)
    act('.rpg-skip')
    assert ev("snap().dialogOpen&&r.conversation.elapsed>=4&&!document.pointerLockElement")
    act('[data-choice="offer-tea"]')
    ev('go(4)')
    put('clip',ev("""()=>{const c=r.conversation,o=c.offering,q=c.clip;
       return [o.visible,o.userData.clip,q.time,q.getClip().duration,o.children[0].getObjectByName('Cover')?.position.toArray()]}"""))
    ev('go(15)');photo('cup')
    put('later',ev("""()=>{const c=r.conversation,o=c.offering,q=c.clip;
       return [o.visible,o.userData.clip,q.time,q.getClip().duration,o.children[0].getObjectByName('Cover')?.position.toArray()]}"""))
    key('Escape')
    page.wait_for_timeout(375)
    put('after',ev("hud()"))
    photo('after');page.wait_for_timeout(300);put('afterFrame',ev("hud()"))
    put('delivered',ev("snap().state"))
    assert log['delivered']['story']['delivered'] and log['delivered']['luck']==(155 if host=='baTu' else 175)
    assert ev("!snap().dialogOpen&&snap().active&&e.enabled&&document.activeElement.id==='scene'&&!document.pointerLockElement")
    assert ev("hud()[1].every(a=>!a[1]&&a[3]==='visible'&&parseFloat(a[4])>.9&&a[5]>0)")
    assert log['clip'][1]=='OfferTea' and log['later'][4]!=log['clip'][4]
    open_convo()
    assert not ev("document.querySelector('[data-choice=offer-tea]')!==null")
    key('Escape')
    assert ev("snap().state.luck")==log['delivered']['luck']
    put('errors',errors);assert not errors
    (out/'conversation.json').write_text(json.dumps(log,indent=2,ensure_ascii=False),encoding='utf8')
    b.close()
