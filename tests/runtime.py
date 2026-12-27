"""Compare the whole game on a fixed route. One Chrome profile per sample."""
from pathlib import Path
import os,sys,json,statistics
from playwright.sync_api import sync_playwright
from frames import configure
os.environ['ZEN_STEP_RENDER']='1'
root=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/runtime'));root.mkdir(parents=True,exist_ok=True)
low='--low' in sys.argv
native='--native' in sys.argv
n=4 if '--quick' in sys.argv else 9
errors=[]
with sync_playwright() as pw:
    opt=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] if not native else []
    br=pw.chromium.launch(channel='chrome',headless=True,args=opt)
    page=br.new_page(viewport=dict(width=390,height=844) if low else dict(width=1160,height=760),has_touch=low)
    page.on('console',lambda m: errors.append(m.text[:300]) if m.type=='error' else None)
    page.on('pageerror',lambda e:errors.append(str(e)))
    configure(page)
    page.add_init_script("""(()=>{
      window.zenLong=[];window.zenLoad=[];
      new PerformanceObserver(list=>{for(const e of list.getEntries())zenLong.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true});
      addEventListener('DOMContentLoaded',()=>{
        const banner=document.getElementById('loading');
        if(banner)new MutationObserver(()=>{zenLoad.push([Math.round(performance.now()),banner.innerText.slice(-66)])}).observe(banner,{childList:true,subtree:true});
      })
    })()""")
    url=os.environ.get('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market&quality='+('low' if low else 'high')
    page.goto(url,wait_until='domcontentloaded',timeout=180000)
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=220000)
    ev=page.evaluate
    state=ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,s=h.scene,r=h.renderer,g=window.g=r.getContext(),debug=g.getExtension('WEBGL_debug_renderer_info');
      const start=Math.round(performance.now());
      const stats=h.getStats(),gl=debug&&g.getParameter(debug.UNMASKED_RENDERER_WEBGL);
      let graphs=0,joints=0,meshes=0,textures=new Set(),resources=new Set(),batches=0;
      s.traverse(o=>{
        graphs++;
        if(o.isBone)joints++;
        if(o.isMesh){
          meshes++;if(o.isInstancedMesh)batches++;
          for(let a of Object.values(o.geometry.attributes))resources.add(a.array.buffer);
          if(o.geometry.index)resources.add(o.geometry.index.array.buffer);
          for(let mat of [o.material].flat())for(let val of Object.values(mat))if(val?.isTexture)textures.add(val);
        }
      });
      const bytes=Array.from(resources).reduce((n,b)=>n+b.byteLength,0);
      const texPixels=Array.from(textures).reduce((n,b)=>n+(b.image?.width||0)*(b.image?.height||0),0);
      const req=performance.getEntriesByType('resource').filter(x=>x.name.startsWith('http')).map(x=>[x.name.split('/').pop(),x.transferSize,Math.round(x.duration)]);
      window.sync=()=>g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));
      r.info.autoReset=false;
      return {ready:start,load:window.zenLoad,gl,graphs,joints,meshes,batches,bytes,texPixels,req,shader:stats.programs,low:stats.lowPower,buffer:stats.buffer,long:zenLong.slice(0,12),loader:performance.getEntriesByType('mark').map(x=>[x.name,Math.round(x.startTime)])};
    }""")
    print('boot',{k:v for k,v in state.items() if k not in ['req','load','long']})
    report={'startup':state}
    probes=['market'] if '--quick' in sys.argv else ['market','quan','bridge','mountain']
    for site in probes:
        view=ev("""([site,n])=>{
          const r=h.renderer,scene=h.scene,w=h.world,game=h.rpg,info=r.info;
          if(site==='mountain')game.teleport(36.6,-2,-Math.PI/2,.216);
          else if(site==='bridge')game.teleport(-20.4,6,Math.PI/2,-.16);
          else if(site!=='market')game.visit(site);
          const now=performance.now.bind(performance);
          sync();
          const samples=[];
          for(let i=0;i<n;i++){
            info.reset();
            const start=now();renderOnce();const sent=now();sync();
            samples.push([+(sent-start).toFixed(2),+(now()-start).toFixed(2),info.render.calls,info.render.triangles]);
          }
          const equipment=[...scene.children].filter(a=>a.userData.resident);
          const census=equipment.filter(a=>!a.userData.coarsePose).length;
          function measure(){
            const counters=[[],[],[]];
            for(let i=0;i<121;i++){
              const a=now();game.update(i/60,1/60);const b=now();
              w.update(i/60,1/60);const c=now();scene.updateMatrixWorld();const d=now();
              if(i>=21){counters[0].push(b-a);counters[1].push(c-b);counters[2].push(d-c)}
            }
            return counters.map(a=>{a.sort((x,y)=>x-y);return [a[49],a[94],a.reduce((s,x)=>s+x,0)/a.length].map(x=>+x.toFixed(3))});
          }
          const timing=measure();
          return {samples,timing,census,draw:h.getStats(),gl:g.getError()};
        }""",[site,n])
        assert view['gl']==0,view
        view['mid']=[round(statistics.median(r[i] for r in view['samples'][1:]),2) for i in range(4)]
        report[site]=view
        print(site,view['mid'],view['timing'],'near',view['census'])
        if '--shots' in sys.argv:page.screenshot(path=str(root/(site+'.png')),timeout=120000)
        (root/'runtime.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    br.close()
    assert not errors,errors
