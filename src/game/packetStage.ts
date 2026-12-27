import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mulberry32 } from '../scene/assets';
import { tearDuration,tearPaper } from './tear';
import packet from './packet.glb?inline';

let kit:Awaited<ReturnType<GLTFLoader['loadAsync']>>;
export const packetReady=new GLTFLoader().loadAsync(packet).then(data=>{
  if(!data.scene.getObjectByName('NapGiay')||!data.scene.getObjectByName('ThiepChuc')
    ||data.animations.length!==2)throw Error('Thiếu nếp gấp hoặc thiệp chúc Tết');
  kit=data;
});
const pi=Math.PI;
const smooth=(x:number,a:number,b:number)=>T.MathUtils.smoothstep(x,a,b);

/** Animated envelope, flap-mounted brass seals and a letter with raised ink. */
export function packetStage(host:HTMLElement,glyph:string,signed:string,number:number,arrows:number[],
  targets:number[],reduced:boolean,turn:(i:number)=>void,describe:(phase:string)=>void){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.01,24);
  camera.position.z=9;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  const source=kit.scene.clone(true);
  const flap=source.getObjectByName('NapGiay')!,card=source.getObjectByName('ThiepChuc')!;
  scene.add(source);
  const mix=new T.AnimationMixer(source);
  const clips=kit.animations.map(clip=>{
    const action=mix.clipAction(clip);
    action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
    return action;
  });
  const clipDuration=Math.max(...kit.animations.map(c=>c.duration)),duration=clipDuration+tearDuration;
  host.dataset.clips=kit.animations.map(c=>c.name).join(' ');
  const sun=new T.DirectionalLight('#ffe6ba',2.48);
  sun.position.set(-2,4,6);
  const side=new T.DirectionalLight('#ffce7a',1.37);side.position.set(4,2,1);
  const rim=new T.DirectionalLight('#ffd692',1.83);rim.position.set(0,5,-4);
  scene.add(sun,side,rim,new T.HemisphereLight('#ffe6cc','#e5948c',1.148));
  const textures=new Set<T.Texture>(),geos=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  // Fine, uneven paper stock. The visible hinge and envelope walls come
  // from the authored mesh, with a short grain for close grazing light.
  const random=mulberry32(512);
  const paper=document.createElement('canvas');paper.width=256;paper.height=256;
  const ctx=paper.getContext('2d')!;
  ctx.fillStyle='#e5ddd8';ctx.fillRect(0,0,256,256);
  for(let i=0;i<18000;i++){
    const x=random()*256,y=random()*256;
    ctx.strokeStyle=i%3?'rgba(255,252,223,.43)':'rgba(122,90,67,.24)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*3-1.5,y+random()*5);ctx.stroke();
  }
  const fibre=new T.CanvasTexture(paper);
  fibre.wrapS=fibre.wrapT=T.RepeatWrapping;fibre.repeat.set(2.43,3.22);fibre.colorSpace=T.SRGBColorSpace;
  const relief=fibre.clone();relief.colorSpace=T.NoColorSpace;
  textures.add(fibre);textures.add(relief);
  const papers=new Map<T.Material,T.Material>();
  source.traverse(o=>{
    if(!(o instanceof T.Mesh)||['LeafGold','RedFoil'].includes(o.material.name))return;
    const m=o.material as T.MeshStandardMaterial;
    if(!papers.has(m)){
      const finish=m.clone();
      finish.map=fibre;finish.bumpMap=relief;finish.bumpScale=.007;
      papers.set(m,finish);materials.add(finish);
    }
    o.material=papers.get(m);
  });
  function material(color:string,rough=.52,metal=.04,emissive='#000'){
    const m=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,emissive,side:T.DoubleSide});
    materials.add(m);return m;
  }
  function add(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number){
    const o=new T.Mesh(geo,mat);
    o.position.set(x,y,z);parent.add(o);
    geos.add(geo);materials.add(mat);return o;
  }
  const gold=material('#ffc857',.232,.59,'#572700');
  const edge=material('#922411',.28,.12);
  const ruby=material('#a8141b',.47,.14);
  const foil=material('#ffe2a3',.33,.38,'#622c09');
  const tear=tearPaper(scene,source,flap,geos,materials,foil);
  const haw=material('#154e44',.46,.21);
  const ink=material('#9e2416',.56,.017);
  const pink=material('#ffbea1',.56,.02);
  function text(parent:T.Object3D,word:string,light:boolean,y:number,z:number,w:number,h:number){
    const c=document.createElement('canvas');c.width=640;c.height=320;
    const g=c.getContext('2d')!;
    g.fillStyle=light?'#ffe5a1':'#9e2316';g.textAlign='center';g.textBaseline='middle';
    g.font='bold 186px "Cormorant Garamond",Georgia,serif';g.fillText(word,320,163,610);
    const map=new T.CanvasTexture(c);map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;textures.add(map);
    const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
    add(parent,new T.PlaneGeometry(w,h),mat,0,y,z);
  }
  const bud=new T.SphereGeometry(1,10,6);
  function flower(parent:T.Object3D,x:number,y:number,z:number,size:number,m:T.Material,r:number){
    for(let i=0;i<5;i++){
      const a=2*pi*i/5+r;
      const petal=add(parent,bud,m,x+Math.sin(a)*.61*size,y+Math.cos(a)*.61*size,z);
      petal.scale.set(size*.367,size*.53,size*.102);petal.rotation.z=-a;
    }
    add(parent,bud,gold,x,y,z+.012).scale.set(size*.255,size*.255,size*.136);
  }
  const ring=(p:T.Object3D,mat:T.Material,x:number,y:number,z:number,r:number,d:number)=>
    add(p,new T.TorusGeometry(r,d,7,40),mat,x,y,z);
  function twig(p:T.Object3D,x:number,y:number,z:number,s:number,col:T.Material){
    const curve=new T.CatmullRomCurve3([[0,0],[.241,.27],[.443,.312],[.721,.475],[1.164,.604]].map(([u,v])=>new T.Vector3(u*s,v*s,0)));
    add(p,new T.TubeGeometry(curve,16,.013*s,6),col,x,y,z);
    for(const [i,t] of [.257,.579,.89].entries()){
      const pos=curve.getPoint(t);
      flower(p,x+pos.x,y+pos.y,z+.006,.111*s*(1+.4*Math.sin(i)),col,i);
    }
  }
  // Low-relief blooming branch on the body, independently inked on the inner card.
  twig(source,-.859,-1.218,.137,.81,gold);
  twig(card,-.752,-1.034,.038,.627,ink);
  flower(source,.746,-1.055,.134,.101,foil,.16);
  ring(source,gold,0,-.397,.132,.412,.016);
  ring(source,gold,0,-.397,.134,.372,.006);
  text(source,glyph,true,-.397,.153,.741,.383);
  flower(card,0,.792,.037,.146,ink,.26);
  text(card,glyph,false,.166,.054,1.414,.746);
  text(card,signed,false,-.371,.052,.961,.361);
  for(const x of [-.669,.669])for(const y of [-.982,.982]){
    const loop=ring(card,ink,x,y,.041,.076,.008);loop.scale.set(.89,1,1);
  }
  const seals:T.Group[]=[],faces:T.Mesh[]=[],hits:T.Object3D[]=[];
  const desired=arrows.map(a=>a),motion=arrows.slice();
  const arrow=new T.Shape();
  arrow.moveTo(0,.145);arrow.lineTo(-.085,.008);arrow.lineTo(-.026,.032);arrow.lineTo(-.025,-.102);
  arrow.lineTo(.025,-.102);arrow.lineTo(.026,.032);arrow.lineTo(.085,.008);arrow.closePath();
  const arrowGeo=new T.ExtrudeGeometry(arrow,{depth:.015,bevelThickness:.004,bevelSize:.005,bevelSegments:1});
  for(let i=0;i<3;i++){
    const x=(i-1)*.624,y=-.416;
    const target=new T.Group();target.position.set(x,y,.296);flap.add(target);
    target.rotation.z=-targets[i]*.5*pi;
    ring(target,edge,0,0,0,.203,.024);
    ring(target,gold,0,0,.023,.207,.012);
    const goal=add(target,new T.ConeGeometry(.05,.061,3),foil,0,.262,.029);
    goal.rotation.z=pi;goal.rotation.y=.51;
    add(target,bud,foil,0,.284,.028).scale.set(.019,.015,.019);
    const disc=new T.Group();disc.position.set(x,y,.324);flap.add(disc);
    const bevel=new T.CylinderGeometry(.186,.199,.05,32);bevel.rotateX(pi/2);
    const face=add(disc,bevel,arrows[i]===targets[i]?haw:ruby,0,0,0);
    ring(disc,foil,0,0,.027,.162,.0045);
    add(disc,arrowGeo,foil,0,0,.031);
    const hit=add(disc,new T.CircleGeometry(.284,18),ruby,0,0,.053);
    hit.visible=false;hit.userData.index=i;hits.push(hit);
    seals.push(disc);faces.push(face);
  }
  const embers=Array.from({length:14},(_,i)=>{
    const o=add(scene,bud,i%3?gold:pink,0,0,1.42);
    o.scale.set(.043,.077,.014);return o;
  });
  const ray=new T.Raycaster(),ndc=new T.Vector2();
  let current=0,animating=false,read=false,disposed=false,raf=0,last=0,finished:(()=>void)|undefined;
  const still=()=>reduced;
  const rot=(i:number)=>-motion[i]*pi/2;
  const envelopeBounds=new T.Box3();
  function draw(){
    if(disposed)return;
    const ripped=Math.min(1,current/tearDuration);
    const t=Math.max(0,current-tearDuration)/clipDuration;
    const phase=ripped<1?'tear':t<.384?'flap':'letter';
    if(host.dataset.phase!==phase){
      host.dataset.phase=phase;
      describe(phase);
    }
    host.dataset.tear=String(Math.round(1000*smooth(ripped,.034,.786)));
    const pull=Math.sin(Math.PI*ripped);
    // The authored clips move the tab and card. Reframe around the lifted
    // card at its apex, retaining a small amount of perspective from the tilt.
    const land=smooth(t,.751,1);
    source.rotation.set(.041-.164*Math.sin(pi*t)-.09*pull,-.164+.205*land+.298*Math.sin(2*pi*t)-.148*pull,.051*Math.cos(pi*t)-.095*pull);
    if(still())source.rotation.set(0,0,0);
    // Measure the moving flap and the card rather than assuming a fixed
    // aspect ratio. This also handles a rotated phone halfway through a draw.
    source.position.y=0;source.scale.setScalar(1);
    card.scale.setScalar(1+.132*land);
    source.updateMatrixWorld(true);envelopeBounds.setFromObject(source);
    const {max,min}=envelopeBounds;
    const scale=Math.min(1.014,3.035/(max.y-min.y),2.28/(max.x-min.x));
    source.scale.setScalar(scale);
    source.position.y=-(max.y+min.y)*scale/2;
    tear(ripped);
    for(let i=0;i<3;i++){
      seals[i].rotation.z=rot(i);
      faces[i].material=arrows[i]===targets[i]?haw:ruby;
    }
    embers.forEach((o,i)=>{
      const f=(t-.587-(i%4)*.026)*3.2;
      o.visible=f>0&&f<1&&!still();
      if(o.visible){
        const a=i*2.41+number;
        o.position.x=Math.cos(a)*(.75+f*.851);
        o.position.y=.625+Math.sin(a)*.739+f*.892-1.558*f*f;
        o.rotation.set(i+f*4,i-f*5,a+f);
      }
    });
    host.dataset.frame=String(Math.round(current*30));
    renderer.render(scene,camera);
  }
  function view(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const half=Math.max(1.717,1.196*h/w);
    camera.top=half;camera.bottom=-half;camera.right=half*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);
    draw();
  }
  const observer=new ResizeObserver(view);observer.observe(host);
  function hit(event:PointerEvent){
    if(animating||read)return;
    const rect=canvas.getBoundingClientRect();
    ndc.set((event.clientX-rect.left)/rect.width*2-1,1-2*(event.clientY-rect.top)/rect.height);
    ray.setFromCamera(ndc,camera);
    const obj=ray.intersectObjects(hits,false)[0]?.object;
    if(obj)turn(obj.userData.index);
  }
  canvas.addEventListener('pointerup',hit);
  function request(){if(!raf&&!disposed)raf=requestAnimationFrame(tick)}
  function tick(now:number){
    raf=0;
    const dt=T.MathUtils.clamp((now-last)/1000,0,.071);last=now;
    let turning=false;
    for(let i=0;i<3;i++){
      motion[i]=still()?desired[i]:Math.min(desired[i],motion[i]+dt*6.25);
      turning ||= motion[i]!==desired[i];
    }
    if(animating&&!turning){
      current=still()?duration:Math.min(duration,current+dt);
      mix.setTime(Math.max(0,current-tearDuration));
      if(current>=duration){animating=false;read=true}
    }
    draw();
    if(animating||turning)request();
    else if(read){finished?.();finished=undefined}
  }
  function skip(){
    current=duration;animating=false;read=true;
    for(let i=0;i<3;i++)motion[i]=desired[i];
    mix.setTime(Math.max(0,current-tearDuration));draw();finished?.();finished=undefined;
  }
  view();
  return {
    rotate(i:number){
      desired[i]+=(arrows[i]-desired[i]+400)%4;
      if(!raf)last=performance.now();
      request();
    },
    open(done:()=>void){
      for(const clip of clips)clip.reset().play();
      mix.setTime(0);
      current=0;read=false;finished=done;animating=true;last=performance.now();
      draw();
      if(still())skip();else request();
    },
    skip,
    dispose(){
      disposed=true;observer.disconnect();cancelAnimationFrame(raf);canvas.removeEventListener('pointerup',hit);
      clips.forEach(a=>a.stop());mix.uncacheRoot(source);
      geos.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
