"""Motion regression. Compare GPU pixels and actual simulation state at a fixed viewpoint.
Runs with a simulated OS motion preference, plus explicit in-game pause and resume.
"""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure
from e2e_celadon import AIM_NPC
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/effects'));out.mkdir(exist_ok=True,parents=True)
base=os.environ.get("LANGZEN_BASE",'http://127.0.0.1:4197/')
before='--baseline' in sys.argv
touch='--touch' in sys.argv
os.environ['ZEN_STEP_RENDER']='1'
with sync_playwright() as pw:
    br=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    p=br.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1010,height=680),has_touch=touch,reduced_motion='no-preference' if '--normal' in sys.argv else 'reduce')
    errors=[];book={}
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:260]) if m.type=='error' else None)
    configure(p)
    p.goto(base+'?view=kiln'+('&quality=low' if touch else ''),wait_until='domcontentloaded',timeout=120000)
    p.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev=p.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,r=window.r=h.rpg,w=window.w=h.world;
      let now=0,rr=r.update.bind(r),ww=w.update.bind(w);
      window.go=(n,live=false)=>{for(let i=0;i<n;i++){now+=1/60;if(live)rr(now,1/60);ww(now,1/60)}};
      r.update=()=>{};w.update=()=>{};
      const at=name=>h.scene.getObjectByName(name),a=at('atmosphere'),fire=at('Ngọn lửa'),smoke=at('Khói bếp');
      const petals=a.children.find(c=>c.isInstancedMesh&&c.material.transparent);
      const flies=a.children.find(c=>c.isPoints&&[74,36].includes(c.geometry.attributes.position.count));
      const lamps=at('Đèn lồng').children.filter(c=>c.name.startsWith('silk-'));
      const boat=at('Thuyền chở gốm'),bell=at('Chuông mây'),kite=at('diều'),wind=[];
      h.scene.traverse(c=>{if(c.material?.userData?.windClock)wind.push(c.material.userData.windClock)});
      window.place=label=>{
        const c=h.camera,origin=fire.position;
        if(label==='kiln'){c.position.set(-38.77,1.56,22.99);c.lookAt(origin)}
        if(label==='tree'){c.position.set(.18,1.57,7.1);c.lookAt(0,3.95,-.4)}
        if(label==='lane'){c.position.set(2.4,1.59,13.2);c.lookAt(5.64,3.35,9.1)}
        if(label==='wharf'){c.position.set(-21.39,1.59,18.6);c.lookAt(-24.5,.45,12.7)}
        c.updateMatrixWorld(true);
        bell.userData.strike=true;
        go(3)
      };
      window.readMotion=()=>{
        const sparks=at('Tàn lửa'),matrix=m=>Array.from(m.instanceMatrix.array.subarray(0,16*m.count));
        const vectors={tree:matrix(petals),leaves:at('Lá mai bay')?matrix(at('Lá mai bay')):[],flies:Array.from(flies.geometry.attributes.position.array),
          tilt:lamps.flatMap(l=>matrix(l).filter((x,i)=>i%16===1||i%16===6)),
          lamps:lamps.flatMap(l=>matrix(l)),boat:[...boat.position.toArray(),...boat.quaternion.toArray()],
          bell:[bell.rotation.z],wind:wind.map(v=>v.value),kite:kite?[...kite.quaternion.toArray(),...kite.position.toArray()]:[],
          fire:[fire.material.uniforms.clockTime.value],smoke:[smoke.material.uniforms.clockTime.value],floats:matrix(at('hoa-dang')),
          sparks:sparks?(sparks.isInstancedMesh?matrix(sparks):Array.from(sparks.geometry.attributes.position.array)):[]};
        w.waterBodies.forEach(body=>vectors[body.mesh.userData.waterName]=Array.from(body.mesh.geometry.attributes.position.array));
        return vectors;
      };
      const gl=h.renderer.getContext();
      window.shot=(reset=false)=>{
        renderOnce();
        const vals=readMotion(), W=gl.drawingBufferWidth,H=gl.drawingBufferHeight;
        const pixels=new Uint8Array(W*H*4);
        gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let d={},count=0,energy=0;
        if(!reset){
          for(let [k,v] of Object.entries(vals)){
            const prev=last[k];d[k]=+v.reduce((m,x,i)=>Math.max(m,Math.abs(x-(prev[i]??x))),0).toFixed(7);
          }
          for(let y=H*.32|0;y<H*.64;y++)for(let x=W*.41|0;x<W*.59;x++){
            let i=(x+y*W)*4,delta=0;for(let c=0;c<3;c++)delta+=Math.abs(pixels[i+c]-buffer[i+c]);
            if(delta>=10)count++;energy+=delta;
          }
        }
        window.last=vals;window.buffer=pixels;
        return {d,count,energy,active:w.residentsMoving,petals:petals.visible?petals.count:0,flies:flies.visible,
         clock:vals.fire[0],lamps:vals.lamps.length/16,wind:wind.length,err:gl.getError()};
      };
      go(12,true);
    }""")
    def picture(key,reset=False):
        data=ev('shot('+str(reset).lower()+')')
        if '--fast' not in sys.argv:p.screenshot(path=str(out/(key+'.png')),timeout=90000)
        book[key]=data;print(key,data)
        assert data['err']==0
        return data
    print('load',ev('[h.mode,h.reducedMotion,w.residentsMoving]'))
    for place in ['kiln','tree','lane','wharf']:
        ev('place',place)
        picture(place+'-a',True)
        ev('go(32)')
        picture(place+'-b')
        if '--fast' in sys.argv and place=='tree':break
    if not before:
        target=ev(AIM_NPC.replace('r.update(performance.now() / 1000, 1 / 60);','go(1,true);'),'baTu');assert target['ok'],target
        p.keyboard.press('e')
        assert ev('r.getSnapshot().dialogOpen')
        ev('go(30,true)')
        p.keyboard.press('Escape')
        ev('go(15,true)')
        assert ev('!r.getSnapshot().dialogOpen')
        ev("place('tree')")
        picture("back",True)
        ev("go(22)")
        picture("after")
        p.keyboard.press('q')
        toggle=p.get_by_role('button',name='Chuyển động trong làng')
        for key in ['pause','resume']:
            if touch:toggle.tap(timeout=7000)
            else:toggle.focus(timeout=7000);p.keyboard.press('Enter')
            ev("go(2);shot(true);go(25)")
            picture(key)
        p.keyboard.press('Escape')
    (out/'motion.json').write_text(json.dumps(book,ensure_ascii=False,indent=1),encoding='utf8')
    print('errors',errors)
    assert not errors
    if not before:
        assert book['kiln-b']['count']>100 and book['kiln-b']['d']['sparks']>.01
        for k in ['tree-b','after','resume']:
            t=book[k];assert t['active'] and t['petals'] and t['flies']
            for key in ['tree','leaves','flies','lamps','tilt','fire','smoke','wind','floats','boat','river']:
                assert t['d'][key]>.00001,(k,key,t['d'])
        t=book['pause'];assert not t['active'] and not t['petals'] and not t['flies'] and t['d']['fire']==0
    br.close()
