"""Accessory motion and clearance in the running game. Compare actual skin
positions with the strap lining and the rings in actor coordinates."""
from pathlib import Path
import os,sys,json,base64,statistics
from playwright.sync_api import sync_playwright
from frames import configure,chrome_args
dest=Path(os.getenv("LANGZEN_EVIDENCE",".scratch/drape"));dest.mkdir(exist_ok=True,parents=True)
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
      const cast=[actor(41),actor(66)];
      let time=0;
      const vec=()=>c.position.clone().set(0,0,0),v=vec(),u=vec(),p=vec(),n=vec(),a=vec(),bb=vec(),z=vec();
      const tri=vec(),tm=vec(),e1=vec(),e2=vec(),tmp=vec();
      function nearest(list,index,p,n){
        // Signed separation along the inward normal at a strap sample.
        // Limit to nearby skin so a second sleeve cannot hide the yoke.
        let distance=.057;
        for(let j=0;j<index.length;j+=3){
          const l=list[index[j]];
          if(Math.abs(p.x-l.x)>.078||Math.abs(p.y-l.y)>.065||Math.abs(p.z-l.z)>.075)continue;
          e1.subVectors(list[index[j+1]],l);e2.subVectors(list[index[j+2]],l);
          tri.crossVectors(n,e2);
          const det=e1.dot(tri);
          if(Math.abs(det)<1e-8)continue;
          tm.subVectors(l,p);
          const r=tm.dot(tri)/det;
          if(r>0||r< -1)continue;
          tmp.crossVectors(tm,e1);
          const s=n.dot(tmp)/det;
          if(s>0||s+r< -1)continue;
          const d=e2.dot(tmp)/det;
          if(d<-.022||Math.abs(d)>Math.abs(distance))continue;
          distance=d;
        }
        return distance;
      }
      let points=[];
      function measure(actor){
        actor.updateMatrixWorld(true);
        const g=actor.getObjectByName('Quai đeo'),coat=actor.getObjectByName('Áo dài'),band=g.userData.webbing;
        const {position:pos,normal:ns}=g.geometry.attributes,cols=band.width;
        const last=pos.count/cols-1,caseRoot=actor.getObjectByName('satchel');
        let drift=0;
        for(const j of [0,last]){
          const pin=u.set(j?-.098:.098,.086,0).applyMatrix4(caseRoot.matrix);
          v.fromBufferAttribute(pos,j*cols).lerp(p.fromBufferAttribute(pos,j*cols+10),.5);
          drift=Math.max(drift,v.distanceTo(pin));
        }
        const geo=coat.geometry;
        while(points.length<geo.attributes.position.count)points.push(vec());
        for(let j=0;j<geo.attributes.position.count;j++)coat.getVertexPosition(j,points[j]);
        const skin=geo.index.array;
        let edge=.1,worst=-1,smooth=1,bend=0,detail=[];
        for(let j=1;j<last;j++){
          const k=j*cols;
          n.fromBufferAttribute(ns,k+5);
          for(const l of [1,5,9]){
            const d=nearest(points,skin,p.fromBufferAttribute(pos,k+l),n)-.0032;
            if(d<edge){edge=d;worst=j}
            if(d<0)detail.push([j,l,+d.toFixed(5)]);
          }
          a.fromBufferAttribute(pos,k+5-cols);bb.fromBufferAttribute(pos,k+5);z.fromBufferAttribute(pos,k+5+cols);
          const dot=a.sub(bb).normalize().dot(z.sub(bb).normalize())*-1;
          if(dot<smooth){smooth=dot;bend=j}
        }
        const inner=caseRoot.matrix.clone().invert();
        let clearance=1,sleeve=1;
        const split=geo.userData.sleeves.sleeves[0].first;
        for(let i=0;i<geo.attributes.position.count;i++){
          v.copy(points[i]).applyMatrix4(inner);
          // A sleeve can pass in front or behind. Test all six faces,
          // not the infinite half-space behind the satchel lining.
          const depth=v.z>0?.04:.035;
          const d=Math.max(Math.abs(v.x)-.094,Math.abs(v.y)-.072,Math.abs(v.z)-depth);
          if(i>=split)sleeve=Math.min(sleeve,d);
          else clearance=Math.min(clearance,d);
        }
        return {seed:actor.userData.resident,activity:actor.userData.activity,pos:caseRoot.position.toArray(),
          angle:caseRoot.rotation.y,width:band.width,length:band.length,drift,edge,worst,bend,
          fold:Math.acos(Math.min(1,smooth))*180/Math.PI,clearance,sleeve,detail};
      }
      window.sample=(mode)=>{
        let res=[];
        for(const o of cast){
          const d=o.userData;d.lod(o.position,1);
          d.engaged=mode!=='walk';d.speaking=mode==='talk';d.accepting=mode==='take';
          if(mode==='talk')d.greet()
        }
        w.setReducedMotion(mode==='pause');
        for(let j=0;j<7;j++){
          for(let i=0;i<9;i++)simulate(time+=1/60,1/60);
          for(const a of cast)res.push(measure(a));
        }
        return res;
      };
      window.pose=([id,x,y,z,angle])=>{
        const a=actor(id);
        const focus=a.getObjectByName('satchel');
        a.updateMatrixWorld(true);
        let to=focus.getWorldPosition(vec());
        const from=focus.localToWorld(vec().set(x,y,z));
        c.position.copy(from);c.lookAt(to);c.fov=angle;c.updateProjectionMatrix();
      };
    }""")
    report={}
    for state in ['walk','talk','take','rest','pause','return']:
        frames=ev("k=>sample(k)",state)
        report[state]=frames
        print(state,[(m,round(fn(a[m] for a in frames),6)) for m,fn in [('drift',max),('fold',max),('edge',min),('clearance',min),('sleeve',min),('length',min),('length',max)]],flush=True)
        if state in ['talk','rest']:
            for id in [41,66]:
                ev('args=>pose(args)',[id,.139,.081,.428,43])
                picture(state+str(id))
    b.close()
    (dest/'satchel.json').write_text(json.dumps(report,ensure_ascii=False,indent=1),encoding='utf8')
    assert not errors,errors
    for seed in [41,66]:
        walk=[a for a in report['walk'] if a['seed']==seed]
        paused=[a for a in report['pause'] if a['seed']==seed]
        assert statistics.stdev(a['angle'] for a in walk)>.00001
        assert statistics.stdev(a['angle'] for a in paused)<.00001
        allposes=[a for group in report.values() for a in group if a['seed']==seed]
        assert max(a['drift'] for a in allposes)<.000002
        assert min(a['edge'] for a in allposes)>-.0015
        assert min(a['clearance'] for a in allposes)>-.0015
        assert min(a['sleeve'] for a in allposes)>-.0015
    print('PASS',errors)
