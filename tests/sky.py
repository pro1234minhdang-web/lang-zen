"""Measure both HDR attachments. Run with ZEN_STEP_RENDER=1; optional --low."""
from pathlib import Path
import os,json,sys
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/sky'))
out.mkdir(exist_ok=True,parents=True)
os.environ['ZEN_STEP_RENDER']='1'
low='--low' in sys.argv
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=390,height=844) if low else dict(width=986,height=621))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:670]) if m.type=='error' else None)
    configure(page)
    url=os.environ.get('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market&quality='+('low' if low else 'high')
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function('window.__LANG_ZEN__?.ready||document.body.classList.contains("is-error")',timeout=190000)
    assert not errors,errors
    ev=page.evaluate
    res=ev("""()=>{
      const h=window.__LANG_ZEN__,g=h.renderer,c=h.camera,gl=g.getContext();
      if(h.mode==='explore')h.exitExplore();h.controls.enabled=false;
      const set=g.setRenderTarget.bind(g);
      let air;
      g.setRenderTarget=(rt,...etc)=>{
        if(rt?.textures?.[1]?.name==='Ánh trăng xuyên lá')air=rt;
        return set(rt,...etc);
      };
      const sphere=h.scene.getObjectByName('Bầu trời');
      const moon=sphere.children.find(o=>o.isSprite&&o.renderOrder===-33);
      const sky=h.scene.userData.twilight;
      const observation={sky,probe:h.scene.environment?.name||''};
      for(const [label,x,y,z,sign] of [['open',13.929,1.68,-18.57,1],['tree',-3.859,1.69,9.86,1],['under',-24.57,2.637,28.2,1],['away',13.929,1.68,-18.57,-1]]){
        c.position.set(x,y,z);c.fov=54;c.updateProjectionMatrix();
        c.lookAt(x+3.3*sign,y+3.9,z-8.6*sign);
        window.renderOnce();
        const stats=h.getStats().air;
        const axis=moon.getWorldPosition(c.position.clone()).sub(c.position).normalize();
        const offset=axis.distanceTo(axis.clone().fromArray(sky.direction));
        const old=g.getRenderTarget();g.setRenderTarget(air);
        const w=air.width,H=air.height;
        const pixels=new Float32Array(w*H*4);
        let coverage=0,peak=0,invalid=0,near=0,ao=0,fog=0;
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        gl.readPixels(0,0,w,H,gl.RGBA,gl.FLOAT,pixels);
        const depth=pixels.slice();
        gl.readBuffer(gl.COLOR_ATTACHMENT1);
        gl.readPixels(0,0,w,H,gl.RGBA,gl.FLOAT,pixels);
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        g.setRenderTarget(old);
        for(let i=0;i<pixels.length;i+=4){
          let val=pixels[i];
          if(!isFinite(val)||val<0||!isFinite(depth[i+3]))invalid++;
          if(val>.0002)coverage++;
          if(depth[i+3]<2.755&&val>0)near++;
          peak=Math.max(peak,val);ao=Math.max(ao,depth[i]);fog=Math.max(fog,depth[i+1]);
        }
        observation[label]={...stats,moonScreen:stats.moonScreen.toArray(),offset,peak,ao,fog,coverage,near,invalid,error:gl.getError()};
      }
      return observation;
    }""")
    (out/'sky.json').write_text(json.dumps({'measurements':res,'errors':errors},ensure_ascii=False,indent=2),encoding='utf8')
    for k,v in res.items():print(k,v)
    assert not errors,errors
    assert res['probe']=='Trời đêm · GGX' and res['sky']['maxRadiance']>1
    assert res['sky']['width']==(256 if low else 512)
    assert res['open']['peak']>.031 and res['open']['coverage']>50
    assert res['away']['peak']==0 and res['under']['peak']<res['open']['peak']*.1
    assert res['open']['fog']>.04 and res['tree']['ao']>.05
    for k in ['open','tree','away','under']:
        a=res[k];assert a['offset']<1e-6 and a['near']==a['invalid']==a['error']==0,(k,a)
    b.close()
