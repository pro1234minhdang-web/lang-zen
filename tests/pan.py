"""Reproducible camera-turn timing in real Chrome. GPU completion sampled
separately from submission; use the same adapter, window and view for A/B."""
import os,sys,json,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import configure
root=Path(os.getenv('LANGZEN_EVIDENCE','.scratch/pan'));root.mkdir(exist_ok=True,parents=True)
base=os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')
touch='--low' in sys.argv
os.environ['ZEN_STEP_RENDER']='1'
osq='reduce' if '--calm-camera' in sys.argv else 'no-preference'
errors=[]
with sync_playwright() as pw:
    opt=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] if '--software' in sys.argv else []
    br=pw.chromium.launch(channel='chrome',headless=True,args=opt)
    page=br.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1536,height=864),
                     device_scale_factor=1 if '--standard' in sys.argv or touch else 1.25,has_touch=touch,reduced_motion=osq)
    page.on('console',lambda m: errors.append(m.text[:300]) if m.type=='error' else None)
    page.on('pageerror',lambda e: errors.append(str(e)))
    configure(page)
    page.goto(base+'?view=market&quality='+('low' if touch else 'high'),wait_until='domcontentloaded',timeout=120000)
    page.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev=page.evaluate
    report={'boot':ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,r=h.renderer,w=h.world,e=h.rpg.explorer,cam=h.camera,gl=r.getContext(),g=gl.getExtension('WEBGL_debug_renderer_info');
      const now=performance.now.bind(performance),start=now();
      const pixel=new Uint8Array(4),sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const info=r.info;
      let time=0,uploads=0,write=0,timers={};
      function wrap(o,p,k){
        const old=o[p];
        if(!old)return;
        o[p]=function(...args){
          const t=now();const res=old.apply(this,args);
          timers[k]=(timers[k]||0)+(now()-t);
          return res;
        }
      }
      const oldUpdate=w.update.bind(w),oldRpg=h.rpg.update.bind(h.rpg);
      w.update=()=>oldUpdate(time,1/60);h.rpg.update=()=>oldRpg(time,1/60);
      wrap(w,'update','world');wrap(h.rpg,'update','game');
      wrap(h.scene,'updateMatrixWorld','matrices');
      wrap(r,'render','draw');
      const sub=gl.bufferSubData.bind(gl);
      gl.bufferSubData=(...a)=>{uploads++;write+=(a[4]||a[2].length||0)*(a[2].BYTES_PER_ELEMENT||1);sub(...a)};
      info.autoReset=false;
      const initial=cam.position.toArray(),orientation=e.facing;
      const positions={
        market:[initial[0],initial[2],orientation.yaw,orientation.pitch],
        tree:[.68,6.8,.01,.194],bridge:[-20.4,6,1.56,-.137],
        road:[.17,33.42,0,.049],mountain:[66.2,-2,1.5,-.131],quan:[0,38.774,Math.PI,.082]};
      window.pan=async ([spot,n,arc,wait,queue])=>{
        const p=positions[spot],rows=[],c=h.camera;
        h.rpg.teleport(...p);
        let end=now();sync();
        for(let i=0;i<n;i++){
          if(queue)await new Promise(resolve=>requestAnimationFrame(resolve));
          const t=now();info.reset();timers={};write=uploads=0;
          time+=1/60;
          const a=p[2]+arc*i/n;
          e.setFacing(a,p[3]);
          const u=now();renderOnce();const sent=now();if(wait)sync();
          const finish=now(),s=h.getStats();
          const row={total:finish-t,submit:sent-t,gpu:finish-sent,interval:finish-end,turn:u-t,
             ...timers,overhead:sent-u-(timers.draw||0)-(timers.game||0)-(timers.world||0),
             uploads,kb:write/1024,draws:info.render.calls,tri:info.render.triangles,
             progs:info.programs.length,geo:info.memory.geometries,surfaces:info.memory.textures,
             shadows:s.cascades?.refresh.slice(),refl:s.reflection?.draws,velocity:s.motion?.blurredParts,
             ...h.scene.userData.viewBox,angle:c.rotation.y};
          for(let k of Object.keys(row))if(typeof row[k]==='number')row[k]=+row[k].toFixed(2);
          rows.push(row);end=finish;
        }
        sync();
        return {rows,err:gl.getError(),land:h.scene.userData.landscape,courses:h.scene.userData.courses,budget:h.scene.userData.performance};
      };
      return {time:start,renderer:g&&gl.getParameter(g.UNMASKED_RENDERER_WEBGL),buffer:h.getStats().buffer,orientation,initial,mode:h.mode};
    }""")}
    print('boot',report['boot'])
    assert 'SwiftShader' not in str(report['boot']) or '--software' in sys.argv
    tests=[('still','market',24,0),('first','market',42,6.28318),('turn','market',42,6.28318),
           ('slow','market',48,1.42),('spin','tree',46,6.28318),('bridge','bridge',36,3.8)]
    if '--short' in sys.argv:tests=tests[:4]
    if '--speed' in sys.argv:tests=tests[:3]
    if '--extra' in sys.argv:tests=[('hill','mountain',48,6.28318),('street','road',54,6.28318),('quan','quan',46,6.28318)]
    if '--loop' in sys.argv:tests=[('rest','market',60,0),('fast','market',90,6.28318),('gentle','market',100,1.55)]
    if '--profile' in sys.argv:
        client=page.context.new_cdp_session(page)
        client.send('Profiler.enable')
        client.send('Profiler.setSamplingInterval',{'interval':400})
        client.send('Profiler.start')
    for name,place,count,angle in tests:
        row=ev("p=>pan(p)",[place,count,angle,'--loop' not in sys.argv,'--loop' in sys.argv])
        samples=row['rows'][2:] if name in ['still','rest'] else row['rows']
        stats={}
        for k in ['interval','total','submit','gpu','game','world','matrices','overhead','draw','uploads','kb','draws','tri','velocity','progs','geo']:
            values=sorted(r[k] for r in samples if k in r)
            if not values:continue
            stats[k]=[round(num,2) for num in [statistics.median(values),values[int(.95*len(values))],max(values)]]
        print(name, {k:v for k,v in stats.items() if k in ['total','submit','overhead','interval','draws','tri','kb','progs']},flush=True)
        assert row['err']==0
        report[name]={**row,'stats':stats}
        (root/'pan.json').write_text(json.dumps(report,indent=1,ensure_ascii=False),encoding='utf8')
    if '--profile' in sys.argv:
        data=client.send('Profiler.stop')['profile']
        (root/'pan-cpu.json').write_text(json.dumps(data),encoding='utf8')
        client.detach()
    br.close()
    assert not errors,errors
