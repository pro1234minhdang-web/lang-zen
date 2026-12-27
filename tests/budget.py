"""Profile a whole presented frame, including shadows and effects, in isolated Chrome."""
import json,sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
os.environ['ZEN_STEP_RENDER']='1'
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    w,h=(390,844) if 'low' in sys.argv[1] else (1160,760)
    page=b.new_page(viewport=dict(width=w,height=h))
    page.on('console',lambda m:print(m.text[:1800]) if m.type=='error' else None)
    page.on('pageerror',lambda e:print(e))
    configure(page); page.goto(sys.argv[1],wait_until='domcontentloaded')
    page.wait_for_function("window.__LANG_ZEN__?.ready||document.body.classList.contains('is-error')",timeout=95000)
    report=page.evaluate("""n=>{
    const h=window.__LANG_ZEN__,r=h.renderer,gl=r.getContext(),draw=r.renderBufferDirect.bind(r);
    r.info.autoReset=false;
    let names={},big=[];
    r.renderBufferDirect=(c,s,g,m,o,a)=>{
        const t=r.info.render.triangles;draw(c,s,g,m,o,a);const tris=r.info.render.triangles-t;
        let p=o,labels=[];while(p&&p!==h.scene){if(p.name)labels.unshift(p.name);p=p.parent}
        let label=(m.isMeshDepthMaterial?'depth ':c===h.camera?'view ':'other ')+(labels[0]||o.material.name||g.type);
        names[label]??=[0,0];names[label][0]+=tris;names[label][1]++;
        if(tris>40000)big.push([tris,label,labels.slice(-1).join(''),o.material.name,g.type,o.count]);
    }
    const samples=[];
    function sync(){
      const buf=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf)
    }
    sync();
    for(let i=0;i<n;i++){
        r.info.reset();names={};big=[];
        const start=performance.now();window.renderOnce();const submit=performance.now()-start;sync();
        samples.push([Math.round(submit),Math.round(performance.now()-start),r.info.render.triangles,r.info.render.calls])
    }
    const largest=Object.entries(names).sort((a,b)=>b[1][0]-a[1][0]);
    return {stats:h.getStats(),shadows:h.scene.userData.casters,samples,big:big.sort((a,b)=>b[0]-a[0]),largest,draws:largest.slice().sort((a,b)=>b[1][1]-a[1][1]).slice(0,20),glError:gl.getError()};
    }""",int(sys.argv[3]) if len(sys.argv)>3 else 3)
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    print(report['samples'],report['big'][:12],report['draws'][:8],report['glError'])
    if os.getenv("ZEN_IMAGE"):page.screenshot(path=os.environ["ZEN_IMAGE"],timeout=90000)
    b.close()
