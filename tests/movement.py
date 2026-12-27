"""Validate joint independence, deformed hand skin, prop anchors and foot contact."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure
import os,sys,json,base64
out=Path(os.environ.get("LANGZEN_EVIDENCE",".scratch/movement"))
out.mkdir(parents=True,exist_ok=True)
os.environ["ZEN_STEP_RENDER"]="1"
errors=[]
with sync_playwright() as pw:
    br=pw.chromium.launch(channel="chrome",headless=True,args=chrome_args())
    p=br.new_page(viewport=dict(width=870,height=720))
    p.on("console",lambda m:errors.append(m.text[:350]) if m.type=='error' else None)
    p.on("pageerror",lambda e:errors.append(str(e)))
    configure(p)
    ev=p.evaluate
    p.goto(os.environ.get("LANGZEN_BASE","http://127.0.0.1:4197/")+"?view=market",wait_until="domcontentloaded",timeout=100000)
    p.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,w=window.w=h.world,eye=window.eye=h.camera;
      if(h.mode==='explore')h.exitExplore();
      h.controls.enabled=false;
      const actors=window.actors=h.scene.children.filter(g=>g.userData.resident);
      window.actor=id=>actors.find(g=>g.userData.resident===id);
      const tick=w.update;w.update=()=>{};
      let t=0;
      window.step=n=>{for(let i=0;i<n;i++)tick(t+=1/30,1/30)};
      window.parts=(a,pred)=>{let all=[];a.traverse(o=>{if(pred(o))all.push(o)});return all};
      window.hands=a=>parts(a,o=>o.userData.fingerRig);
      window.near=g=>g.userData.lod(g.position,9.5);
      actors.forEach(near);
      window.toWorld=(o,x=0,y=0,z=0)=>o.localToWorld(eye.position.clone().set(x,y,z));
      window.orient=(seed,side,dir,focus=true)=>{
        const a=actor(seed);near(a);a.updateMatrixWorld(true);
        const hand=hands(a)[side];
        const at=toWorld(hand,-.015,-.016,.001);
        const from=toWorld(hand,dir*.25,-.064,.091);
        eye.position.copy(from);eye.fov=48;eye.lookAt(at);
        eye.updateProjectionMatrix();
      };
      step(20);
    }""")
    report=ev("""()=>{
      const all=actors.flatMap(hands), unique=new Set(all.flatMap(m=>m.skeleton.bones));
      const test=actor(41),data=test.userData,person=hands(test);
      const joints=person.flatMap(m=>m.skeleton.bones.filter(b=>b.name!=='Wrist'));
      const carriers=actors.filter(g=>g.getObjectByName('pole'));
      const v=eye.position.clone(),q=eye.quaternion.clone();
      let lamp=0,drift=0,high=0,low=0,steps=0,skating=0,drops=[],activities={};
      const feet=actors.flatMap(a=>parts(a,b=>b.name==='ankle').map(f=>[a,f]));
      const planted=new Map(),starts=new Map(),slips=[],slides=[],trace=[];
      function describe(actor,foot){
        return [actor.userData.resident,actor.userData.activity,actor.position.toArray(),actor.rotation.y,actor.userData.gait,foot.toArray()];
      }
      for(const kind of ['route','gesture','present','rest']){
        if(kind==='gesture'){data.engaged=true;data.speaking=true;data.greet()}
        if(kind==='present'){data.speaking=false;data.accepting=true}
        if(kind==='rest'){data.accepting=false;step(30);planted.clear()}
        let lowAngle=joints.map(()=>Infinity),highAngle=joints.map(()=>-Infinity),series=joints.map(()=>[]);
        const sample=person.map(m=>{const a=m.geometry.attributes.position;let tip=0;for(let i=1;i<a.count;i++)if(a.getY(i)<a.getY(tip))tip=i;return tip});
        const skin=person.map(()=>[]);
        for(let i=0;i<54;i++){
          step(1);test.updateMatrixWorld(true);
          for(const a of carriers){
            const stick=a.getObjectByName('pole'),hand=a.getObjectByName('Nắm cán');
            a.updateMatrixWorld(true);
            v.set(0,1,0).transformDirection(stick.matrixWorld);
            lamp=Math.max(lamp,Math.acos(Math.min(1,v.y)));
            drift=Math.max(drift,toWorld(stick).distanceTo(toWorld(hand,-.03,-.012,0)));
          }
          for(const [actor,ankle] of feet){
            if(!ankle.userData.planted){planted.delete(ankle);continue}
            const foot=toWorld(ankle,0,-.055,0);
            const y=actor.userData.soleLevel?.(foot.x,foot.z)??actor.position.y;
            const error=foot.y-y;
            low=Math.min(low,error);high=Math.max(high,error);drops.push(Math.abs(error));steps++;
            const now=describe(actor,foot);
            if(planted.has(ankle)){
              const old=planted.get(ankle);
              const slip=Math.hypot(old.foot.x-foot.x,old.foot.z-foot.z);
              const first=starts.get(ankle);
              slips.push(slip);
              slides.push(Math.hypot(first.x-foot.x,first.z-foot.z));
              if(slip>.004||Math.abs(old.foot.y-foot.y)>.012)trace.push({slip,lift:foot.y-old.foot.y,kind,i,previous:old.now,now});
              skating=Math.max(skating,old.foot.distanceTo(foot));
            }else starts.set(ankle,foot);
            planted.set(ankle,{foot,now});
          }
          joints.forEach((joint,j)=>{
            const a=joint.rotation.z;
            lowAngle[j]=Math.min(lowAngle[j],a);
            highAngle[j]=Math.max(highAngle[j],a);
            series[j].push(a.toFixed(5));
          });
          for(const [k,m] of person.entries()){
            m.getVertexPosition(sample[k],v);
            if(!Number.isFinite(v.x)||v.length()>.155)throw Error('skin distortion on '+kind+' '+v.toArray());
            skin[k].push(v.x);
          }
        }
        activities[kind]={different:new Set(series.map(x=>x.join(' '))).size,joints:highAngle.map((n,j)=>+(n-lowAngle[j]).toFixed(5)),
          tips:skin.map(t=>+(Math.max(...t)-Math.min(...t)).toFixed(5))};
      }
      const rank=(a,t)=>a.sort((a,b)=>a-b)[Math.floor(t*a.length)];
      const travel={total:slips.length,slip95:rank(slips,.95),slip99:rank(slips,.99),drift95:rank(slides,.95),drift99:rank(slides,.99),maxDrift:Math.max(...slides),maxSlip:Math.max(...slips),samples:slips.filter(x=>x>.004).length};
      drops.sort((a,b)=>a-b);
      return {actors:actors.length,hands:all.length,independentBones:unique.size,weights:all.every(m=>m.isSkinnedMesh&&m.geometry.attributes.skinWeight),
        carriers:carriers.length,drift,lamp,activities,travel,trace:trace.sort((a,b)=>b.slip-a.slip).slice(0,50),contact:{steps,low,high,p95:drops[Math.floor(.95*drops.length)],skating}};
    }""")
    print('rig', {k:v for k,v in report.items() if k not in ('activities','trace')})
    for key,row in report['activities'].items(): print(key,row['different'],min(row['joints']),row['tips'])
    (out/'joints.json').write_text(json.dumps(report,indent=2))
    assert report['independentBones']==32*report['actors'] and report['weights']
    assert report['carriers']>=5 and report['drift']<.0001 and report['lamp']<.003
    assert all(v['different']>=25 and min(v['joints'])>.0003 and min(v['tips'])>.001 for v in report['activities'].values())
    assert report['contact']['steps']>2000 and report['contact']['p95']<.01
    assert report['travel']['slip99']<.001 and report['travel']['maxSlip']<.017
    def shoot(name,seed,index,angle):
        if '--fast' in sys.argv:return
        ev('args=>orient(...args)',[seed,index,angle])
        pic=ev("""()=>{window.renderOnce();return document.querySelector('#scene').toDataURL().split(',')[1]}""")
        (out/(name+'.png')).write_bytes(base64.b64decode(pic))
    shoot('idle',41,0,1)
    ev('actor(41).userData.speaking=true;actor(41).userData.greet();step(32)')
    shoot('wave',41,1,-1)
    shoot('dorsal',41,1,1)
    shoot('carry',5,1,-1)
    ev('actor(41).userData.engaged=false;actor(41).userData.speaking=false;step(66)')
    shoot('travel',41,0,1)
    print('errors',errors)
    assert not errors and ev('h.renderer.getContext().getError()===0')
    br.close()
