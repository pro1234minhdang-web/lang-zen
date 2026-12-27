"""Check pinned roots, deformation and settling on the real WebGL actors."""
from pathlib import Path
import os,sys,json,base64,statistics
from playwright.sync_api import sync_playwright
from frames import configure,chrome_args
dest=Path(os.getenv("LANGZEN_EVIDENCE",".scratch/tresses"));dest.mkdir(exist_ok=True,parents=True)
os.environ['ZEN_STEP_RENDER']='1'
def picture(name):
    data=page.evaluate("()=>{renderOnce();return h.renderer.domElement.toDataURL().split(',')[1]}")
    (dest/(name+'.png')).write_bytes(base64.b64decode(data))
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=1040,height=778),reduced_motion='reduce')
    page.on("console",lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
    page.on("pageerror",lambda e:errors.append(str(e)))
    configure(page)
    page.goto(os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market',wait_until='domcontentloaded')
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=120000)
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,w=h.world,c=h.camera;
      if(h.mode==='explore')h.exitExplore();
      h.controls.enabled=false;
      const simulate=w.update.bind(w);
      w.update=()=>{};
      const actor=window.actor=id=>h.scene.children.find(o=>o.userData.resident===id);
      const cast=[19,27,41,61].map(actor);
      const reports={};
      const v=()=>c.position.clone().set(0,0,0);
      let t=0;
      for(const a of cast){a.userData.lod(a.position,1);a.userData.engaged=true}
      w.setReducedMotion(true);simulate(0,1/60);
      const tests=[];
      for(const a of cast){
        const m=a.getObjectByName("Tóc");
        const p=m.geometry.attributes.position;
        const info=m.geometry.userData.locks;
        const base=p.array.slice();
        const id=a.userData.resident;
        if([19,27,61].includes(id)&&!info.some(x=>!x.fringe))throw Error("Missing braid "+id);
        if(id===41&&!info.some(x=>x.fringe))throw Error("Missing locks");
        for(let i=0;i<info.length;i++){
          const {offset,count,fringe}=info[i];
          const data=reports[id+"-"+i]={id,fringe,pin:0,norm:0,turn:[],rest:[],calm:[],wake:[],walk:[]};
          const here=v(),origin=v(),normal=v();
          tests.push(mode=>{
            let peak=0;
            for(let j=offset;j<offset+count;j++){
              here.fromBufferAttribute(p,j);
              origin.fromArray(base,3*j);
              const diff=here.distanceTo(origin);
              if(j<offset+6)data.pin=Math.max(data.pin,diff);
              peak=Math.max(peak,diff);
              normal.fromBufferAttribute(m.geometry.attributes.normal,j);
              data.norm=Math.max(data.norm,Math.abs(1-normal.length()));
            }
            data[mode].push(peak)
          });
        }
      }
      for(const [mode,count] of [['turn',34],['rest',128],['calm',13],['wake',22],['walk',62]]){
        w.setReducedMotion(mode==='calm');
        for(let j=0;j<count;j++){
          for(const a of cast){
            a.userData.engaged=mode!=='walk';
            if(mode==='turn')a.rotation.y+=.059*Math.sin(Math.PI*j/count);
            if(mode==='wake')a.rotation.y-=.056;
          }
          simulate(t+=1/60,1/60);
          tests.forEach(f=>f(mode))
        }
      }
      window.result=reports;
    }""")
    report=ev('result')
    (dest/'motion.json').write_text(json.dumps(report))
    for key,m in report.items():
        turn=max(m['turn'])
        rest=max(m['rest'][-17:])
        walk=max(m['walk'])
        print(key,round(turn,5),round(rest,5),round(walk,5),m['pin'])
        assert m['pin']<1e-6 and m['norm']<2e-5
        assert 0.0001 < turn < 0.083 and rest < turn and max(m['calm'])<1e-6
        assert max(m['wake'])>0.0001 and 0.0001<walk<.083
    assert not errors,errors
    b.close()
