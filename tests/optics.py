"""Read actual WebGL buffers, the simulation, shader state and reduced-motion path."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure,frame
os.environ['ZEN_STEP_RENDER']='1'
url=sys.argv[1]; out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
low='low' in url
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=390,height=844) if low else dict(width=1040,height=690),reduced_motion='no-preference')
    errors=[]; report={}
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:900]) if m.type=='error' else None)
    ev=page.evaluate
    configure(page)
    page.goto(url,wait_until='domcontentloaded',timeout=90000)
    page.wait_for_function("window.__LANG_ZEN__?.ready||!document.getElementById('error').hidden",timeout=180000)
    assert not errors,errors
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__;window.r=h.rpg;window.w=h.world;
      if(h.mode!=='explore')h.enterExplore();
      const renderer=h.renderer,gl=renderer.getContext();window.gl=gl;
      window.lastMotion=null;window.useHeat=0;
      const prior=renderer.setRenderTarget.bind(renderer);
      renderer.setRenderTarget=(target,...args)=>{
        if(target?.texture?.name==='Object motion')window.lastMotion=target;
        return prior(target,...args);
      };
      const draw=renderer.renderBufferDirect.bind(renderer);
      renderer.renderBufferDirect=(c,s,g,m,o,a)=>{
        if(m?.uniforms?.hot?.value?.z>0)window.useHeat++;
        draw(c,s,g,m,o,a);
      }
      window.capture=()=>{
        const target=window.lastMotion;
        if(!target)return null;
        const prior=renderer.getRenderTarget();renderer.setRenderTarget(target);
        const data=new Float32Array(target.width*target.height*4);
        gl.readPixels(0,0,target.width,target.height,gl.RGBA,gl.FLOAT,data);renderer.setRenderTarget(prior);
        let coverage=0,speed=0,fast=0;
        for(let i=0;i<data.length;i+=4){
          if(data[i+3]<.8)continue;
          const v=Math.hypot(data[i]*target.width,data[i+1]*target.height);
          speed=Math.max(speed,v);if(v>1)fast++;coverage++;
        }
        return {coverage,speed,fast,error:gl.getError()};
      }
    }""")
    def log(key,value):
        report[key]=value
        print(key,json.dumps(value,ensure_ascii=False)[:640],flush=True)
    def shot(name):
        frame(page)
        page.screenshot(path=str(out/(name+'.png')),timeout=90000)
        log(name,ev("()=>{const {motion,cascades,reflection}=h.getStats();return {motion,cascades,reflection,heatFrames:useHeat,glError:gl.getError()}}"))
    ev("r.visit('market')");frame(page);shot('market')
    log('peopleVel',ev('capture()'))
    ev("r.visit('quan')");frame(page)
    page.keyboard.press('e')
    frame(page);shot('hinge')
    log('doorVel',ev('capture()'))
    ev("r.visit('kiln')");shot('kiln')
    ev("r.teleport(-32.4,26.6,2.048,.535)");shot('stack')
    ev("r.visit('wharf')");shot('wharf')
    log('ripples',ev("""()=>{
      const b=w.riverFluid,f=b.fluid,v=f.v.slice(),x=-25.5,z=35.43,h=b.heightAt(x,z);
      const injected=w.ripple(x,z,.244);let changed=0;
      f.v.forEach((n,i)=>{if(Math.abs(v[i]-n)>1e-6)changed++})
      for(let i=0;i<9;i++)w.update(i/60,1/60);
      return {injected,changed,displacement:b.heightAt(x,z)-h}
    }"""))
    shot('splash')
    ev("r.visit('spring')");shot('spring')
    ev("r.teleport(37.1,15.2,-1.68,.11)");shot('pond')
    ev("r.visit('pass')");shot('pass')
    log('models',ev("""()=>{
      const materials=new Set(),lights=[],rocks=[],motion=[],cups=[],shaders=[],physical=new Set();
      h.scene.traverse(o=>{
        if(o.isDirectionalLight)lights.push([o.name,o.shadow.map?.width]);
        if(o.userData.cupSlot)cups.push(o.name);
        if(o.isMesh&&!Array.isArray(o.material)){
          materials.add(o.material);
          if(o.name.startsWith('Stone'))rocks.push([o.name,o.geometry.index.count/3,!!o.material.normalMap,!!o.material.roughnessMap]);
          if(o.material.clearcoat>.5&&o.material.name.includes('Men tro'))physical.add(o.material.name);
          if(o.userData.density)motion.push(o.name);

        }
      });
      const prog=h.renderer.info.programs;
      const flags=['mirrorMix','mineralHash','layerOcclusion','leafGlow','shutter','sampler3D field'].map(token=>[token,prog.filter(p=>gl.getShaderSource(p.fragmentShader)?.includes(token)).length]);
      return {flags,lights,rocks:rocks.slice(0,4),physical:Array.from(physical),motion,cups};
    }"""))
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function('h.reducedMotion')
    ev("r.visit('kiln')");shot('calm')
    log('calmWater',ev("w.ripple(-25.5,35.43,.22)"))
    log('errors',errors)
    (out/'optics.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    assert not errors,errors
    for key in ['doorVel','peopleVel']:
        assert report[key]['fast']>5 and report[key]['error']==0,report[key]
    assert report['kiln']['motion']['heat']=='firebox' and report['kiln']['heatFrames']>0
    assert report['stack']['motion']['heat']=='flue'
    assert all(m[1]>0 for m in report['models']['flags'])
    assert len(report['models']['lights'])==(2 if low else 3) and all(v for k,v in report['models']['lights'])
    assert len(report['models']['physical'])>=3 and len(report['models']['motion'])==4
    assert all(r[2] and r[3] for r in report['models']['rocks'])
    assert report['ripples']['injected'] and report['ripples']['changed']>5 and abs(report['ripples']['displacement'])>.001
    assert report['spring']['reflection']['body']=='spring-basin' and report['pond']['reflection']['body']=='spring-pond'
    assert report['splash']['reflection']['captures']>report['wharf']['reflection']['captures']
    assert not report['calm']['motion']['heat'] and report['calm']['motion']['shutter']==0 and not report['calmWater']
    assert all(item.get('glError',0)==0 for item in report.values() if isinstance(item,dict))
    b.close()
