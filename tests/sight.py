"""Open sight lines, obstructed targets, and the actual interaction key.
Only this isolated browser profile moves a quest host for the doorway probes."""
from pathlib import Path
import os,sys,json
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/sight'))
out.mkdir(parents=True,exist_ok=True)
os.environ['ZEN_STEP_RENDER']='1'
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=1024,height=710))
    configure(page)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:280]) if m.type=='error' else None)
    page.goto(os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=gom',wait_until='domcontentloaded')
    page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,r=window.r=h.rpg,w=window.w=h.world;
      if(h.mode!=='explore')h.enterExplore();
      const npc=w.npcs.coUt,door=h.scene.getObjectByName('door-gom');
      const d=door.userData.door,c=h.camera,store=r.state;
      window.aim=(x,z,p)=>{
        const a=Math.atan2(x-p.x,z-p.z),dist=Math.hypot(x-p.x,z-p.z);
        r.teleport(x,z,a,Math.atan2(p.y-1.68,dist));
        c.updateMatrixWorld(true);
        r.update(0,.0167);
        return [r.getTarget()?.id??null,r.getTarget()?.kind??null,r.explorer.canStandAt(x,z)];
      };
      const env=window.env=Array.from({length:12},(_,i)=>h.scene.getObjectByName('lixi-'+(i+1)));
      window.leaves=()=>{
        const result=[];
        for(const [i,g] of env.entries()){
          const p=g.position;
          const visible=aim(p.x*1.91,-.4+(p.z+.4)*1.91,p);
          store.picked=env.filter(q=>q!==g).map(q=>q.name);
          const hidden=aim(-p.x*1.95,-.4-(p.z+.4)*1.95,p);
          result.push([g.name,visible,hidden]);
          store.picked=[];
        }
        return result;
      };
      window.occluded=()=>{
        const g=env[10],p=g.position;
        store.picked=env.filter(q=>q!==g).map(q=>q.name);
        return aim(-p.x*1.95,-.4-(p.z+.4)*1.95,p);
      };
      window.hinge=(progress,u=0,t=2.88)=>{
        store.picked=[];
        const world=(x,y,z)=>door.localToWorld(c.position.clone().set(x,y,z));
        const eye=world(u,1.65,t);
        const dest=world(u,0,-.59);
        npc.position.copy(dest);
        npc.rotation.y=door.rotation.y;
        npc.userData.engaged=true;
        d.open=progress===1;d.progress=progress;
        for(let i=0;i<2;i++)door.children[i].rotation.y=(i?-1:1)*Math.PI*.5*progress**2*(3-2*progress);
        return aim(eye.x,eye.z,dest.clone().setY(1.6));
      };
      window.stall=v=>{
        const x=5.64,z=21.1,a=-1.38;
        return aim(x+Math.sin(a)*v,z+Math.cos(a)*v,{x:x+.98*Math.sin(a),y:1.4,z:z+.98*Math.cos(a)});
      };
    }""")
    results={'envelopes':ev('leaves()'),'blind':ev('occluded()')}
    page.keyboard.press('e')
    results['blockedPress']=ev('r.getSnapshot().state.picked.length')
    results['wall']=ev('hinge(1,2.1,1.35)')
    results['door']=[ev('hinge('+str(v)+')') for v in (0,.1,.5,1)]
    results['stall']=[ev('stall('+str(v)+')') for v in (-1.76,2.24)]
    results['through']=ev('hinge(1)')
    page.keyboard.press('e')
    results['opened']=ev('r.getSnapshot().dialogOpen')
    results['errors']=errors
    (out/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
    print({k:v for k,v in results.items() if k!='envelopes'})
    print('direct',sum(visible[0]==name for name,visible,hidden in results['envelopes']),
          'through trunk',sum(hidden[0]==name for name,visible,hidden in results['envelopes']))
    if '--baseline' not in sys.argv:
        assert all(visible[0]==name and visible[2] and hidden[2] and hidden[0]!=name for name,visible,hidden in results['envelopes'])
        assert results['blockedPress']==11 and not results['blind'][0]
        assert results['wall'][0]!='coUt' and all(o[0]!='coUt' for o in results['door'][:2])
        assert results['through'][0]=='coUt' and results['opened']
        assert results['stall'][0][0]!='stall-lucky' and results['stall'][1][0]=='stall-lucky'
        assert not errors,errors
    b.close()
