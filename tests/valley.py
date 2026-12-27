"""Exercise the real walker on bridges, across both banks, fields and all
picker routes. Set LANGZEN_BASE, LANGZEN_EVIDENCE and ZEN_STEP_RENDER=1."""
import os,sys,base64,json,math
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure
root=Path(os.getenv('LANGZEN_EVIDENCE','.scratch/valley'));root.mkdir(exist_ok=True,parents=True)
failures=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=browser.new_page(viewport={'width':1080,'height':688})
    page.on('pageerror',lambda e:failures.append(str(e)))
    page.on('console',lambda m:failures.append(m.text[:500]) if m.type=='error' else None)
    configure(page)
    page.goto(os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market',wait_until='domcontentloaded')
    page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=200000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__;
      if(h.mode!=='explore')h.enterExplore();
      const r=window.r=h.rpg,e=window.e=r.explorer,p=h.camera.position;
      window.shoot=()=>{window.renderOnce();return h.renderer.domElement.toDataURL().split(',')[1]};
      window.go=([ax,az,x,z])=>{
        r.teleport(ax,az,0,0);
        const sample=[],dt=1/40;
        let jump=0,high=p.y,low=p.y;
        for(let i=0;i<1100;i++){
          const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
          if(d<.04)break;
          const a=e.facing.yaw,k=Math.max(d,3.3*dt);
          e.setMoveInput((dx*Math.cos(a)-dz*Math.sin(a))/k,(-dx*Math.sin(a)-dz*Math.cos(a))/k);
          const last=p.y;e.update(dt);
          jump=Math.max(jump,Math.abs(p.y-last));
          high=Math.max(p.y,high);low=Math.min(p.y,low);
          if(i%10===0)sample.push(p.toArray());
        }
        e.setMoveInput(0,0);
        return {sample,end:p.toArray(),low,high,jump,miss:Math.hypot(p.x-x,p.z-z)};
      };
      window.route=(id)=>{
        const dest=r.walkDest[id];
        r.teleport(0,8.6,0,0);
        const sample=[];
        const plan=performance.now();r.startWalk(id);
        const ms=performance.now()-plan;
        const planned=!!r.walk;
        const points=r.walk?.points||[];
        const stand=e.canStandAt(dest.x,dest.z);
        let jump=0,high=p.y,low=p.y,wasStuck=false,at=[];
        for(let i=0;i<3600&&r.walk;i++){
          const y=p.y;
          r.stepWalk(i/30,1/30);e.update(1/30);
          if(Math.abs(y-p.y)>jump){jump=Math.abs(y-p.y);at=p.toArray()}
          high=Math.max(high,p.y);low=Math.min(low,p.y);
          if(i%13===0)sample.push(p.toArray());
        }
        if(r.walk){wasStuck=true;r.cancelWalk(false)}
        return {id,planned,ms,stand,sample,points,jump,at,low,high,wasStuck,end:p.toArray(),miss:Math.hypot(p.x-dest.x,p.z-dest.z)};
      };
    }""")
    results={}
    def record(name,result):
        results[name]=result
        print(name,{k:round(v,4) if type(v)==float else v for k,v in result.items() if k not in ('sample','points')},flush=True)
        if result['miss']>.46 or result['jump']>.36 or result['low']<.79:failures.append(name)
    routes=ev("Object.keys(r.walkDest)")
    for key,points in dict(banknorth=[-19.86,-17.3,-29.5,-17.3],banksouth=[-29.211,19.82,-19.6,19.82],
            channel=[-24.56,17.91,-24.56,23.86],deck=[-17.3,6,-31.32,6],planks=[-31.5,-9,-17.97,-9],covered=[-31.226,28.4,-17.463,28.4],
            paddy=[14.5,-13.134,24.7,-13.134],uphill=[34.7,-2,59.8,-2],ridge=[59.8,-2,70.48,-2],gate=[3.145,24,3.145,29]).items():
        record(key,ev("a=>go(a)",points))
    for id in routes:
        record('route_'+id,ev("id=>route(id)",id))
    blocked=ev("""()=>[
      [-24.5,7.4],[-24.5,-7.8],[-24.5,29.92],[1.95,26.8],[5.9,1.55],[0,-.4],
      ...h.scene.userData.forest.plants.map(t=>[t.x,t.z])].filter(([x,z])=>e.canStandAt(x,z))""")
    if blocked:failures.append(('unblocked',blocked))
    if '--quick' not in sys.argv:
        for name,x,z,yaw,pitch in [('eastbank',-19.953,19.82,1.717,-.193),('wade',-24.507,18.48,.064,-.191),('westbank',-29.211,19.82,-1.403,-.236),('deck',-17.146,6,math.pi/2,.137),('north',-30.942,-9,-math.pi/2,-.166),('grain',15.087,-13.134,-math.pi/2,-.372),('ricewalk',21.98,-13.134,-math.pi/2,-.262),('hill',48.63,-2,1.588,-.249),('wharf',-30.75,35.46,-1.57,-.174),('terrace',8.99,-7.06,.814,-.391),('gate',2.98,22.92,3.58,-.081),('pass',69.775,-2,1.518,-.372)]:
            ev("q=>{r.teleport(...q);r.update(4,.02)}",[x,z,yaw,pitch])
            (root/(name+'.png')).write_bytes(base64.b64decode(ev("shoot()")))
    land=ev("h.scene.userData.landscape")
    if not land['joins'] or land['join']>2e-6:failures.append(('seams',land))
    print('terrain',land)
    print('issues',failures)
    (root/'routes.json').write_text(json.dumps({'result':results,'issues':failures,'terrain':land},ensure_ascii=False,indent=2),encoding='utf8')
    browser.close()
    assert not failures,failures
