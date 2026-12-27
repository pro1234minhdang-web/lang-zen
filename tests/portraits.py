"""Walking-scale views, details and grip contact in the shipped WebGL scene."""
import os,sys,json,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
out=Path(os.environ.get('LANGZEN_EVIDENCE','evidence/portraits'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    os.environ['ZEN_STEP_RENDER']='1'
    br=pw.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    page=br.new_page(viewport=dict(width=992,height=742))
    errors=[];log={}
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
    configure(page);ev=page.evaluate
    page.goto(os.environ.get("LANGZEN_BASE","http://127.0.0.1:4186/")+"?view=market",wait_until="domcontentloaded",timeout=90000)
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=180000)
    ev("""()=>{
       const h=window.h=window.__LANG_ZEN__,w=window.w=h.world,c=window.c=h.camera;
       if(h.mode==='explore')h.exitExplore();
       h.controls.enabled=false;
       document.querySelector('#hud').hidden=true;
       document.querySelectorAll('.toast,.hud').forEach(el=>el.style.display='none');
       window.cast={};
       h.scene.traverse(a=>{if(a.userData.villager)cast[a.userData.resident]=a});
       let simulate=w.update,t=0;
       w.update=()=>{};window.step=n=>{for(let i=0;i<n;i++)simulate(t+=1/30,1/30)};
       for(const [seed,a] of Object.entries(cast)){
         if([5,41,42].includes(+seed)){
           a.userData.engaged=true;a.rotation.y=0;a.userData.greet();a.userData.speaking=true;
         }
       }
       step(38);
       window.pose=(seed,item,y,x,z,d,fov)=>{
         const a=cast[seed];a.updateWorldMatrix(true,true);
         const v=c.position.clone();
         const target=item?a.getObjectByName(item):a;
         target.getWorldPosition(v);v.y+=y*a.scale.y;
         const yaw=[23,27,19,61].includes(seed)?a.rotation.y:0;
         const q=Math.cos(yaw),s=Math.sin(yaw);
         c.position.copy(v);c.position.x+=x*q+z*s;c.position.y+=d;c.position.z+=z*q-x*s;
         c.fov=fov;c.updateProjectionMatrix();c.lookAt(v);
         return [v.toArray(),c.position.toArray()];
       };
    }""")
    if os.getenv('ZEN_STAGE_PROBE'):
        ev('''()=>{
          const r=h.renderer,gl=r.getContext(),draw=r.render.bind(r);
          window.steps=[];
          r.render=(s,c)=>{
             const dest=r.getRenderTarget(),p=dest?new Uint16Array(4):new Uint8Array(4);
             draw(s,c);
             if(!dest)gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);
             else if(dest.texture.type===1016)r.readRenderTargetPixels(dest,dest.width>>1,dest.height>>1,1,1,p);
             const bad=[];
             if(dest?.texture.name.startsWith('EffectComposer.rt')){
               const w=dest.width,h=dest.height,a=new Uint16Array(4*w*h);
               r.readRenderTargetPixels(dest,0,0,w,h,a);
               for(let i=0;i<a.length;i+=4)if((a[i]&31744)==31744)bad.push([(i>>2)%w,Math.floor((i>>2)/w)]);
             }
             if(!dest||bad.length||dest.texture.name.startsWith('EffectComposer.rt'))
               steps.push([dest?.texture.name,(dest?.width||0),s.name||s.material?.name||s.type,Array.from(p),gl.getError(),bad.length,bad.slice(0,2)]);
          };
        }''')
    def shot(name,seed,part,y,x,z,dy=0,lens=39):
        if len(sys.argv)>1 and name not in sys.argv[1:]:return
        log[name]=ev('args=>pose(...args)',[seed,part,y,x,z,dy,lens])
        for attempt in range(3):
            png=ev("()=>{window.renderOnce();return document.querySelector('#scene').toDataURL('image/png').split(',')[1]}")
            img=base64.b64decode(png)
            if os.getenv('ZEN_STAGE_PROBE'):
                print('probe',name,ev("()=>steps.splice(0)"))
                break
            if len(img)>150000:break
            print('retry',name,attempt,len(img))
        (out/(name+'.png')).write_bytes(img)
        print(name,log[name])
    if 'quiet' in sys.argv:
        ev('''()=>{for(const actor of [cast[5],cast[41],cast[42]]){let d=actor.userData;d.engaged=true;d.speaking=false;d.aperture=0}step(80)}''')
        shot('quiet',41,'head',.116,0,.558,.013,37)
        shot('rest',5,'head',.116,.113,.542,.031,39)
        shot('angler',42,'head',.144,.115,.689,.012,43)
        for name in ['focused','listening','delighted']:
            ev('''name=>{const d=cast[41].userData;d.speaking=true;d.mood=name;step(29)}''',name)
            shot(name,41,'head',.116,0,.558,.013,37)
        ev('''()=>{for(const actor of [cast[5],cast[41],cast[42]]){let d=actor.userData;d.speaking=true;d.aperture=.43;d.mood='friendly';d.greet()}step(32)}''')
    shot('lamp',5,'pole',0,.237,.219,.052,34)
    shot('palm',5,'pole',0,-.192,.203,.055,41)
    shot('gesture',5,'Bàn tay',-.032,-.231,.167,.031,45)
    shot('welcome',5,'',1.29,0,1.36,.24,47)
    shot('tailor',41,'',1.31,-.21,1.09,.26,49)
    shot('smile',41,'head',.123,0,.502,.009,33)
    shot('tea',41,'head',.108,.384,.323,.064,36)
    shot('bridge',42,'',1.276,.25,1.152,.12,49)
    shot('profile',41,'head',.123,.463,.043,.023,44)
    shot('reverse',41,'head',.114,.218,-.476,.085,47)
    shot('ear',41,'head',.114,.237,-.052,.027,41)
    shot('nape',42,'head',.104,-.398,-.386,-.085,47)
    shot('straw',42,'head',.168,.587,-.277,-.076,45)
    shot('crown',42,'head',.168,.677,.046,.084,46)
    shot('brim',42,'head',.145,-.241,.551,-.049,39)
    shot('elder',5,'head',.11,.163,.478,.015,36)
    shot('braid',5,'head',.155,.344,-.362,.105,43)
    # Stand on the riverside lane for Ông Bảy rather than putting
    # the lens into the kitchen wall on the opposite side.
    ev("cast[42].rotation.y=-1.64")
    for seed,id in [(5,'baTu'),(41,'coUt'),(42,'ongBay')]:
        shot(id,seed,'',.872,-1.5 if seed==42 else .963,-.88 if seed==42 else 2.18,.567,65 if seed==42 else 48)
    ev('cast[42].rotation.y=0')
    shot('thigh',5,'',.83,.14,.413,.017,44)
    shot('tail',5,'',.53,.132,-.758,-.06,63)
    shot('train',41,'',.54,-.397,-.721,.014,63)
    shot('purse',41,'satchel',-.012,-.129,.427,.072,43)
    shot('corner',41,'satchel',.005,.224,.34,.173,46)
    shot('sash',41,'',1.123,.18,.839,.01,46)
    shot('buckle',41,'',1.14,-.348,.625,.093,54)
    shot('sling',41,'',1.089,-.68,-.291,.298,58)
    shot('woven',66,'satchel',.011,-.272,.416,.075,43)
    shot('yoketop',41,'',1.283,.351,-.26,.49,46)
    shot('bag',41,'',.954,-.376,.47,.17,42)
    shot('strap',41,'',1.156,-.386,-.658,.184,53)
    shot('hem',5,'',.55,.7,.664,.015,62)
    shot('shoe',42,'',.169,.38,.522,.04,39)
    shot('slipper',41,'',.124,.24,.46,.126,37)
    shot('knees',41,'',.441,.495,.574,.033,54)
    shot('pants',42,'',.541,0,1.08,0,59)
    shot('belt',41,'',.866,-.43,.49,.068,54)
    shot('plait',41,'',.903,.395,-.706,.033,58)
    shot('join',41,'',1.227,.485,.474,.151,38)
    shot('yoke',41,'',1.306,-.218,.543,.193,52)
    shot('shoulders',5,'',1.311,.328,-.442,.143,52)
    shot('lining',41,'',1.384,.183,.24,.253,45)
    shot('waist',41,'',1.03,.098,-.626,.044,52)
    shot('frontKnee',5,'',.66,-.445,.754,.069,54)
    shot('elbow',5,'',1.098,-.592,.231,.02,52)
    shot('back',42,'',1.263,-.536,-1.32,.22,52)
    if 'stride1' in sys.argv:
        for i in range(1,9):
            ev('''i=>{
              const a=cast[41];
              a.userData.speaking=false;a.userData.engaged=false;
              step(i==1?66:6);
            }''',i)
            shot('stride'+str(i),41,'',.776,1.69,.315,.234,60)
    if any(name in sys.argv for name in ['temple','sideLock','plaitLong','plaitShort','crownTwin','tailSide','sweep']):
        ev('''()=>{for(const id of [23,27,19,41,61]){
          const a=cast[id];a.userData.engaged=true;a.userData.speaking=false;a.rotation.y=0;
        }step(78)}''')
        shot('temple',41,'head',.126,.359,.176,.039,41)
        shot('sideLock',27,'head',.118,-.407,.212,.021,43)
        shot('plaitLong',23,'head',0,.118,-.533,.054,63)
        shot('plaitShort',27,'head',.054,.103,-.583,.014,44)
        shot('tailSide',23,'head',.013,.689,-.108,-.021,51)
        shot('crownTwin',19,'head',.087,.164,-.592,.03,48)
        shot('sweep',61,'head',.023,-.393,-.549,.046,49)
    log['grip']=ev("""()=>{
       const results=[];
       for(const a of Object.values(cast)){
          let p=a.getObjectByName('pole');
          if(!p)continue;
          a.updateWorldMatrix(true,true);
          const v=c.position.clone().set(0,1,0).transformDirection(p.matrixWorld);
          const hand=a.getObjectByName('Nắm cán');
          const center=c.position.clone().set(-.03,-.012,0);
          hand.localToWorld(center);
          const err=p.getWorldPosition(c.position.clone()).distanceTo(center);
          results.push([a.userData.resident,hand.morphTargetInfluences,err,Math.acos(Math.min(1,v.y))]);
       }
       return results;
    }""")
    print("grip",log['grip'])
    print("issues",errors)
    (out/'analysis.json').write_text(json.dumps(log,indent=2))
    assert len(log['grip'])>=5 and max(t[2] for t in log['grip'])<.0001 and max(t[3] for t in log['grip'])<.045
    assert not errors
    br.close()
