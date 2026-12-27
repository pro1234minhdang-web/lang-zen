"""Check sky and festival animation, including visible changes in the final framebuffer."""
import json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure
out=Path(os.environ.get('LANGZEN_EVIDENCE','.scratch/airshow'));out.mkdir(exist_ok=True,parents=True)
base=os.environ.get("LANGZEN_BASE",'http://127.0.0.1:4197/')
old='--baseline' in sys.argv
touch='--touch' in sys.argv
os.environ['ZEN_STEP_RENDER']='1'
with sync_playwright() as pw:
    br=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    p=br.new_page(viewport=dict(width=390,height=844) if touch else dict(width=1010,height=680),has_touch=touch,reduced_motion='no-preference' if '--normal' in sys.argv else 'reduce')
    errors=[];book={}
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:260]) if m.type=='error' else None)
    configure(p)
    p.goto(base+'?view=market'+('&quality=low' if touch else ''),wait_until='domcontentloaded',timeout=120000)
    p.wait_for_function("window.__LANG_ZEN__?.ready",timeout=180000)
    ev=p.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__,w=window.w=h.world;
      let now=0,ww=w.update.bind(w),c=h.camera;
      window.go=n=>{for(let i=0;i<n;i++){now+=1/60;ww(now,1/60)}};
      h.rpg.update=()=>{};w.update=()=>{};
      const at=name=>h.scene.getObjectByName(name),a=at('atmosphere'),stars=at('Bầu trời').children.find(o=>o.isPoints);
      const lights=[],kites=[],strings=[];
      h.scene.traverse(o=>{if(o.isPointLight)lights.push(o);if(o.name=='diều'&&o.position.y>4)kites.push(o);
         if(o.isLine&&o.name==='Dây diều')strings.push(o)});
      const clouds=at('Bầu trời').children.filter(o=>o.isSprite&&o.renderOrder===-36);
      const sky=()=>a.children.filter(o=>o.isPoints&&o.geometry.attributes.aAlpha&&o.visible);
      const lamps=at('Đèn lồng'),halos=lamps.children.find(o=>o.isPoints);
      const gl=h.renderer.getContext();
      window.place=id=>{
        if(id==='kite'){c.position.set(27.41,1.61,-5.18);c.lookAt(32.67,9.87,-9.34)}
        if(id==='string'){c.position.set(26.77,1.68,9.52);c.lookAt(31.56,5.9,2.3)}
        if(id==='stall'){c.position.set(29.12,1.58,5.89);c.lookAt(32.3,1.74,5.5)}
        if(id==='lights'){c.position.set(-1.51,1.57,14.68);c.lookAt(2.26,4.2,8.53)}
        if(id==='sky'){c.position.set(-24.5,4.17,6);c.lookAt(0,27.76,-59)}
        if(id==='stars'){c.position.set(-24.5,4.17,6);c.lookAt(12,102,-50)}
        if(id==='clouds'){c.position.set(-24.5,4.17,6);c.lookAt(-23,26,-130)}
        c.updateMatrixWorld(true)
      };
      window.shot=(reset=false)=>{
        renderOnce();
        let vec={stars:[stars.material.uniforms.uTime.value],clouds:clouds.flatMap(o=>o.position.toArray()),lights:lights.map(o=>o.intensity),
         kite:kites.flatMap(o=>[...o.position.toArray(),...o.quaternion.toArray()]),
         ribbon:kites.flatMap(o=>o.children.filter(v=>v.name==='Dải đuôi').flatMap(t=>Array.from(t.geometry.attributes.position.array))),
         strings:strings.flatMap(t=>Array.from(t.geometry.attributes.position.array)),sparks:sky().flatMap(t=>Array.from(t.geometry.attributes.position.array)),
         alpha:sky().flatMap(t=>Array.from(t.geometry.attributes.aAlpha.array)),
         halos:Array.from(halos.geometry.attributes.position.array)};
        const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,img=new Uint8Array(W*H*4);
        gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,img);
        let d={},count=0,energy=0,maxGap=0,slack=[];
        for(let i=0;i<strings.length;i++){
           let t=strings[i].geometry.attributes.position,p=c.position.clone(),q=p.clone(),len=0;
           for(let j=0;j<t.count;j++){q.fromBufferAttribute(t,j);if(j)len+=q.distanceTo(p);p.copy(q)}
           maxGap=Math.max(maxGap,p.distanceTo(kites[i].getObjectByName('Mấu diều').getWorldPosition(q)));
           slack.push(len);
        }
        if(!reset){
          for(const [k,v] of Object.entries(vec))d[k]=+v.reduce((m,x,i)=>Math.max(m,Math.abs(x-(last[k][i]??x))),0).toFixed(8);
          for(let i=4*Math.floor(.13*H)*W;i<img.length;i+=4){
            const delta=Math.abs(img[i]-buffer[i])+Math.abs(img[i+1]-buffer[i+1])+Math.abs(img[i+2]-buffer[i+2]);
            if(delta>=6)count++;energy+=delta
          }
        }
        window.last=vec;window.buffer=img;
        return {d,count,energy,maxGap,slack,lightCount:lights.length,starCount:stars.geometry.attributes.position.count,
          bursts:sky().length,lit:vec.alpha.filter(x=>x>.05).length,err:gl.getError()};
      };
      go(18)
    }""")
    for place in ['stars','sky','kite','string','stall','lights','clouds']:
        ev('place',place)
        if place=='sky':ev('go(43)')
        for k in range(2):
            if k:ev('go('+str(351 if place=='clouds' else 46)+')')
            tag=place+str(k)
            book[tag]=ev('shot',not k)
            if k:print(place,book[tag])
            if '--fast' not in sys.argv:p.screenshot(path=str(out/(tag+'.png')),timeout=90000)
        if '--fast' in sys.argv and place=='kite':break
    (out/'sky.json').write_text(json.dumps(book,ensure_ascii=False,indent=1),encoding='utf8')
    print('errors',errors)
    assert not errors and all(v['err']==0 for v in book.values())
    if not old:
        for key in ['stars','sky','kite']:
            assert book[key+'1']['count']>30
        a=book['kite1']
        for k in ['stars','clouds','lights','kite','strings','ribbon','halos']:assert a['d'][k]>.0001,k
        assert len(a['slack'])==2 and a['maxGap']<.0001
        f=book['sky1'];assert f['bursts'] and f['lit']>38 and f['d']['sparks']>.1
    br.close()
