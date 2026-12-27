"""Measure the traveller's carrier eye, shade, fingers and fringe while looking
around. Use --touch for a portrait screen and --steady for calm camera motion."""
import os,sys,json,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import configure,chrome_args
dest=Path(os.getenv('LANGZEN_EVIDENCE','.scratch/hand'))
dest.mkdir(exist_ok=True,parents=True)
touch='--touch' in sys.argv
steady='--steady' in sys.argv
os.environ['ZEN_STEP_RENDER']='1'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    p=b.new_page(viewport=dict(width=360,height=762) if touch else dict(width=1460,height=870),
                 has_touch=touch,reduced_motion='reduce' if steady else 'no-preference')
    errors=[]
    ev=p.evaluate
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:280]) if m.type=='error' else None)
    configure(p)
    p.goto(os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market&quality='+('low' if touch else 'high'),wait_until='domcontentloaded')
    p.wait_for_function('window.__LANG_ZEN__?.ready',timeout=120000)
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,r=h.rpg,e=r.explorer,cam=h.camera;
      const row=cam.getObjectByName('pov-lantern-hand'),pivot=row.getObjectByName('Khoen treo');
      const shaft=row.getObjectByName('Cán tre'),lamp=row.getObjectByName('Lụa treo');
      const fringe=row.getObjectByName('Tua lụa'),hand=row.getObjectByName('Nắm cán');
      const v=cam.position.clone(),u=v.clone(),q=cam.quaternion.clone();
      let t=0;const game=r.update.bind(r),w=h.world.update.bind(h.world);
      r.update=()=>game(t,1/60);h.world.update=()=>w(t,1/60);
      window.series=([mode,n])=>{
        h.world.setReducedMotion(mode==='parked');
        const result=[];
        for(let i=0;i<n;i++){
          t+=1/60;
          const yaw=mode==='turn'?.75*Math.sin(6.28*i/n):0;
          const pitch=mode==='up'?1.12:mode==='down'?-1.12:-.05;
          e.setFacing(yaw,pitch);e.setMoveInput(0,mode==='walk'?1:0);
          renderOnce();
          pivot.getWorldPosition(v);shaft.localToWorld(u.set(0,-.018,0));
          const drift=v.distanceTo(u);
          lamp.getWorldQuaternion(q);v.set(0,1,0).applyQuaternion(q);
          const tilt=Math.acos(Math.min(1,Math.max(-1,v.y)));
          lamp.getWorldPosition(u).project(cam);
          const centre=u.toArray();
          lamp.localToWorld(v.set(0,-.78,0)).project(cam);
          const tips=hand.skeleton.bones.filter(b=>b.name.endsWith('_3')).map(b=>b.rotation.z);
          result.push({drift,tilt,centre,foot:v.toArray(),fringe:fringe.rotation.z,tips});
        }
        return {result,frame:h.renderer.domElement.toDataURL().split(',')[1],err:h.renderer.getContext().getError()};
      };
    }""")
    data={}
    for mode,n in [('idle',36),('walk',45),('turn',46),('up',6),('down',6),('parked',25),('resume',55)]:
        group=ev('a=>series(a)',[mode,n])
        assert not group['err']
        if mode in ['idle','walk']:p.screenshot(path=dest/(mode+'-hud.png'))
        data[mode]=rows=group['result']
        (dest/(mode+'.png')).write_bytes(base64.b64decode(group['frame']))
        print(mode,'tilt',round(max(r['tilt'] for r in rows),6),'drift',round(max(r['drift'] for r in rows),7),
            'x',round(max(r['centre'][0] for r in rows),3),'y',round(min(r['foot'][1] for r in rows),3),flush=True)
    b.close()
    (dest/'data.json').write_text(json.dumps(data,indent=1),encoding='utf8')
    assert not errors,errors
    for mode,rows in data.items():
        assert max(r['drift'] for r in rows)<1e-6,mode
        assert all(-1<v<1 for r in rows for v in r['centre']),mode
        assert max(r['tilt'] for r in rows)<.26,mode
        if mode=='parked':
            assert max(r['tilt'] for r in rows)<1e-6
            assert max(abs(r['fringe']) for r in rows)<1e-6
    for mode in ['idle','walk','turn','resume']:
        rows=data[mode]
        assert max(r['tilt'] for r in rows)-min(r['tilt'] for r in rows)>.0005
        assert max(abs(r['fringe']) for r in rows)>.00005
        assert len(set(t['tips'][0] for t in rows))>10
    print('PASS',errors)
