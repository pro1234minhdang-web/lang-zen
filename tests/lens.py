"""Check real pointer paths and camera-driven geometry on a stationary base.
A valid draw means a Three render call for the main lens, never a shadow,
depth, velocity or reflected copy. Run with --touch for portrait inputs."""
from pathlib import Path
import base64, json, os, sys, math
from playwright.sync_api import sync_playwright
from frames import configure
os.environ['ZEN_STEP_RENDER']='1'
base=os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')
dest=Path(os.getenv('LANGZEN_EVIDENCE','.scratch/lens'))
dest.mkdir(parents=True,exist_ok=True)
touch='--touch' in sys.argv
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='chrome')
    width,height=(390,844) if touch else (1536,864)
    page=browser.new_page(viewport=dict(width=width,height=height),device_scale_factor=1 if touch else 1.25,
                          reduced_motion='reduce',has_touch=touch)
    configure(page)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
    page.goto(base+'?view=market&quality='+('low' if touch else 'high'),wait_until='domcontentloaded')
    ev=page.evaluate
    page.wait_for_function('window.__LANG_ZEN__?.ready',timeout=120000)
    ev('window.h=window.__LANG_ZEN__;renderOnce()')
    y=round(height*.436)
    x=round(width*.715)
    delta=-round(width*.375)
    yaw=ev('h.rpg.explorer.facing.yaw')
    if touch:
        client=page.context.new_cdp_session(page)
        def swipe(kind,x):
            client.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[dict(x=x,y=y)] if kind!='touchEnd' else []))
        swipe('touchStart',x)
    else:
        page.mouse.move(x,y)
        page.mouse.down()
    turns=[]
    for i in range(1,21):
        a=x+round(i*delta/20)
        if touch:swipe('touchMove',a)
        else:page.mouse.move(a,y)
        turns.append(ev('renderOnce();[h.rpg.explorer.facing.yaw,h.scene.userData.viewBox.version,h.camera.rotation.y]'))
    if touch:
        swipe('touchEnd',a)
        client.detach()
    else:page.mouse.up()
    print('drag',turns[0],turns[-1],flush=True)
    result={'drag':turns}
    ev("""()=>{
      const s=h.scene,r=h.renderer,c=h.camera,one=r.renderBufferDirect.bind(r);
      h.rpg.update=()=>{};
      let main=[],points=0;
      const D=s.userData;
      r.renderBufferDirect=(cam,scene,geo,material,o,item)=>{
        if(cam===c&&scene===s&&!material.isMeshDepthMaterial){
          main.push(o);
          if(o.isPoints)points+=geo.attributes.position.count;
        }
        return one(cam,scene,geo,material,o,item);
      };
      window.lens=([eye,subject,fov])=>{
        c.position.set(...eye);c.lookAt(...subject);
        c.fov=fov;c.updateProjectionMatrix();
        renderOnce();main=[];points=0;renderOnce();
        const sum={},draws={},mai=[0,0,0],def={};
        let trunk=0,triangles=0,cas=0,full=0,duplicates=new Set();
        const results=[];
        for(const o of main){
          const g=o.geometry,n=o.isInstancedMesh?o.count:1;
          if(!g)continue;
          const count=n*Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3;
          let root=o;
          while(root.parent&&root.parent!==s)root=root.parent;
          const key=root.userData.villager?'villagers':root.userData.building?'buildings':root.name||o.name||'other';
          sum[key]=(sum[key]||0)+count;
          draws[key]=(draws[key]||0)+1;
          if(o.castShadow)cas++;
          if(o.isMesh)triangles+=count;
          if(duplicates.has(o))continue;
          duplicates.add(o);
          let m=o.matrixWorld.elements;
          if(Math.hypot(m[12],m[14])>8)continue;
          if(o.name==='Gốc mai')trunk++;
          if(o.name.startsWith('Cành mai · '))mai[Number(o.name.at(-1))]+=n;
        }
        const gl=r.getContext();
        let nodes=0,movable=0,dynamic=0,skinned=0,casters=0;
        s.traverse(o=>{nodes++;if(o.matrixAutoUpdate)movable++;if(o.matrixWorldAutoUpdate)dynamic++;if(o.isSkinnedMesh)skinned++;if(o.castShadow)casters++});
        const field=D.landscape,grass=D.meadow;
        return {trunk,mai,points,draw:main.length,triangles,casters,cas,nodes,dynamic,movable,skinned,
          draws,sum,tree:field?.visible,joins:field?.join,tiles:field?.shown,
          grass:grass?.drawn,course:D.courses,visible:D.viewBox,
          residents:D.crowd,statics:D.staticParts,lights:s.children.filter(o=>o.isPointLight).length,
          errors:gl.getError(),image:r.domElement.toDataURL('image/png')};
      };
    }""")
    poses={
      'long':([.05,1.71,33.48],[0,4.19,0],64),
      'zoom':([.05,1.71,33.48],[0,4.19,0],15),
      'detail':([.05,1.71,33.48],[.53,5.04,0],5),
      'away':([.05,1.71,33.48],[0,3,45.5],64),
      'street':([.05,1.71,33.48],[-22,2.1,30],64),
      'return':([.05,1.71,33.48],[0,4.19,0],64),
      'raised':([.05,1.71,33.48],[0,34,33],52),
      'moon':([.67,1.7,6.8],[0,4.08,.3],57),
      'water':([-20.4,1.74,6],[-28,1.05,6],62),
      'ridge':([68.491,11.345,-1.36],[32.6,1.62,9.4],55),
    }
    for name,pose in poses.items():
        a=result[name]=ev('p=>lens(p)',pose)
        png=base64.b64decode(a.pop('image').split(',')[1])
        (dest/(name+'.png')).write_bytes(png)
        print(name,a['trunk'],a['mai'],a['tiles'],a['grass'],a['draw'],a['visible']['packed'],flush=True)
    browser.close()
    (dest/'lens.json').write_text(json.dumps(result,ensure_ascii=False,indent=1),encoding='utf8')
    assert not errors,errors
    assert abs(turns[-1][0]-yaw+delta*(.0042 if touch else .0024))<.06
    assert len(set(t[1] for t in turns))>9
    assert all(abs(t[2]-t[0])<.0001 for t in turns)
    for key in poses:
        a=result[key]
        assert not a['errors'] and a['joins']<.0001,key
        assert a['lights']==result['long']['lights'],key
    assert result['long']['trunk'] and sum(result['long']['mai'])>8
    assert not result['away']['trunk'] and not sum(result['away']['mai'])
    assert sum(result['zoom']['mai'][:2])>sum(result['long']['mai'][:2])
    assert result['detail']['mai'][0]>result['zoom']['mai'][0]
    assert result['return']['trunk'] and sum(result['return']['mai'])==sum(result['long']['mai'])
    assert result['raised']['tiles']<result['long']['tiles']
    assert all(result['long']['visible'][k]>result['raised']['visible'][k] for k in ['packed','rooms'])
    print('PASS',errors)
