import * as THREE from 'three';

type Form = [number, number, number];
const tau=Math.PI*2;

// Hand-turned profile with a recessed foot, rolled lip and hollow interior.
// Dimensions change at the foot, belly and rim, on both sides of the wall.
function bowlProfile([x,y,z]:Form) {
  const a=.54+(x-50)*.005, b=1.14+(y-50)*.006, c=1.35+(z-50)*.006;
  return [[0,.071],[a-.086,.071],[a-.07,0],[a,0],[a,.088],[a*.954,.115],
    [a,.151],[a*.6+b*.4,.274],[a*.2+b*.8,.475],[b,.64],
    [b*.35+c*.65,.987],[c-.021,1.138],[c,1.171],[c-.007,1.201],
    [c-.047,1.211],[c-.079,1.191],[c-.097,1.136],[b*.35+c*.65-.085,.99],
    [b-.081,.66],[a*.2+b*.8-.086,.53],[a*.6+b*.4-.086,.353],
    [a,.274],[a*.65,.235],[0,.231]];
}

function turned(shape:number[][],sides=64) {
  return new THREE.LatheGeometry(shape.map(([r,y])=>new THREE.Vector2(r,y)),sides);
}

export function createTradeStage(host:HTMLElement,kind:'pottery'|'tea',reduced=false){
  const wheel=kind==='pottery';
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.05,50);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-hidden','true');
  host.append(canvas);
  const materials=new Set<THREE.Material>();
  const surfaces=new Set<THREE.BufferGeometry>();
  const finish=(color:string,roughness=.5,metalness=0)=>{
    const material=new THREE.MeshStandardMaterial({color,roughness,metalness,side:THREE.DoubleSide});
    materials.add(material);
    return material;
  };
  const key=new THREE.DirectionalLight('#ffe8c2',3.1);
  key.position.set(3.5,6,4);
  const back=new THREE.DirectionalLight('#ffe0ae',3.6);
  back.position.set(-2,3,-4);
  const fill=new THREE.DirectionalLight('#93ceff',1.14);
  fill.position.set(-4,2,2);
  scene.add(new THREE.HemisphereLight('#fff2e7','#dd9f91',1.46),key,back,fill);
  const clay=finish('#b45733',.71),jade=finish('#80c3ab',.23),glint=finish('#ffe1a4',.28,.43);
  const trim=finish('#226d6c',.45),wood=finish('#6b3329',.76),edge=finish('#35171b',.72);
  const liquid=finish('#8d4d0a',.18,.16),lotus=finish('#d88992',.58);
  const mount=(parent:THREE.Object3D,g:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0)=>{
    const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);
    materials.add(m);surfaces.add(g);
    parent.add(obj);return obj;
  };
  const rim=(parent:THREE.Object3D,r:number,d:number,y:number,m:THREE.Material)=>{
    const band=mount(parent,new THREE.TorusGeometry(r,d,6,64),m,0,y);
    band.rotation.x=Math.PI/2;return band;
  };
  const pad=new THREE.Group();
  scene.add(pad);

  // The clay is scored by the wheel. The finished glaze carries the same
  // concentric throwing marks at a lower relief.
  function scored(shape:number[][],depth:number){
    const profile:number[][]=[];
    shape.forEach(([x,y],i)=>{
      if(i>0){
        const [r,h]=shape[i-1];
        const count=Math.ceil(Math.abs(h-y)*72);
        for(let k=1;k<count;k++){
          const t=k/count,v=h+(y-h)*t;
          profile.push([r+(x-r)*t+depth*Math.sin(v*137)*Math.cos(v*11),v]);
        }
      }
      profile.push([x,y]);
    });
    return turned(profile);
  }
  const petalGeo=new THREE.SphereGeometry(1,8,7);
  function decorate(parent:THREE.Object3D,simple=false){
    rim(parent,1.335,.015,1.196,glint);
    rim(parent,.54,.014,.059,glint);
    rim(parent,1.312,.014,1.061,trim);
    for(let i=0;i<16;i++){
      const a=i*tau/16;
      const flank=new THREE.Group();
      flank.rotation.y=a;parent.add(flank);
      const petal=mount(flank,petalGeo,i%2===0?trim:jade,0,.738,1.187);
      petal.scale.set(.137,.232,.041);
      petal.rotation.x=.44;
      if(!simple){
        const vein=mount(flank,petalGeo,glint,0,.74,1.224);
        vein.scale.set(.013,.159,.015);vein.rotation.x=.44;
      }
    }
  }

  let pot:THREE.Mesh|undefined;
  const guides:THREE.Mesh[]=[],water:THREE.Mesh[]=[],cups:THREE.Group[]=[];
  const kettle=new THREE.Group();
  let stream:THREE.Mesh|undefined;
  let pourStart=-Infinity,aim=0;
  if(wheel){
    mount(pad,turned([[0,-.77],[1.19,-.77],[1.22,-.67],[.93,-.59],[.88,-.44],[.81,-.39],[.807,-.23],[0,-.23]]),edge);
    mount(pad,turned([[0,-.32],[1.8,-.32],[1.98,-.25],[2.02,-.08],[1.985,-.012],[0,0]],88),wood);
    for(const y of [-.218,-.124])rim(pad,2.02,.016,y,glint);
    for(const r of [.79,1.05,1.46,1.53,1.9])rim(pad,r,.01,.002,r===1.53?glint:edge);
    for(let i=0;i<24;i++){
      const a=i*tau/24;
      mount(pad,new THREE.BoxGeometry(.026,.014,i%3?.063:.159),glint,1.729*Math.sin(a),.005,1.729*Math.cos(a)).rotation.y=a;
    }
    pot=mount(pad,scored(bowlProfile([50,50,50]),.009),clay);
    // Contrast the current silhouette with three measured sizing hoops.
    for(const [r,h] of [[.558,.033],[1.17,.64],[1.371,1.187]]){
      const hoop=rim(scene,r,.017,h,glint);guides.push(hoop);
    }
  }else{
    // Tray with a rolled edge and a dark centre.
    mount(scene,turned([[0,-.39],[2.58,-.39],[2.83,-.23],[2.92,.028],[2.88,.091],
      [2.79,.087],[2.71,-.048],[0,-.048]],96),wood);
    rim(scene,2.91,.024,.048,glint);rim(scene,2.63,.019,-.035,glint);
    rim(scene,2.57,.022,-.035,edge);
    for(let i=0;i<3;i++){
      const cup=new THREE.Group();
      cup.position.set((i-1)*1.6,0,i===1?1.09:.739);
      scene.add(cup);cups.push(cup);
      cup.scale.setScalar(.435);
      mount(cup,turned([[0,-.106],[1.15,-.106],[1.59,.086],[1.58,.146],[1.44,.127],[.76,0],[0,0]]),trim);
      rim(cup,1.56,.03,.129,glint);
      mount(cup,turned(bowlProfile([50,50,50])),jade);decorate(cup,true);
      water.push(mount(cup,new THREE.CylinderGeometry(1,1,.021,48),liquid));
    }
    scene.add(kettle);kettle.position.set(-.188,-.042,-.911);
    kettle.rotation.y=-.098;
    const body=finish('#953b25',.39);
    mount(kettle,turned([[0,0],[.524,0],[.656,.062],[.628,.111],[.838,.262],[.956,.52],
      [.963,.701],[.888,.886],[.73,1.029],[.54,1.114],[.59,1.154],[.574,1.232],[0,1.232]]),body);
    mount(kettle,turned([[0,1.226],[.603,1.226],[.584,1.277],[.295,1.39],[.091,1.412],
      [.086,1.473],[.154,1.551],[.128,1.625],[.061,1.647],[0,1.652]]),body);
    for(const [y,r] of [[.144,.681],[1.19,.584],[1.251,.594],[1.449,.09]])rim(kettle,r,.015,y,glint);
    for(let j=0;j<9;j++){
      const a=tau*j/9;
      const flower=new THREE.Group();kettle.add(flower);flower.rotation.y=a;
      for(let i=0;i<5;i++){
        const t=tau*i/5;
        const p=mount(flower,petalGeo,i%2?lotus:glint,.088*Math.sin(t),.595+.088*Math.cos(t),.958);
        p.scale.set(.048,.092,.013);p.rotation.z=-t;
      }
      mount(flower,petalGeo,glint,0,.595,.974).scale.setScalar(.047);
    }
    const spout=new THREE.CatmullRomCurve3([[.672,.443,.14],[1.061,.52,.16],[1.282,.918,.2],[1.604,1.118,.262]].map(v=>new THREE.Vector3(...v)));
    const pipe=new THREE.TubeGeometry(spout,26,1,20,false);
    for(let j=0;j<=26;j++){
      const f=j/26,pt=spout.getPointAt(f),r=.104+.214*(1-f)**2;
      for(let i=0;i<=20;i++){
        const n=j*21+i,normal=pipe.attributes.normal;
        pipe.attributes.position.setXYZ(n,pt.x+r*normal.getX(n),pt.y+r*normal.getY(n),pt.z+r*normal.getZ(n));
      }
    }
    pipe.computeVertexNormals();mount(kettle,pipe,body);
    const handle=new THREE.CatmullRomCurve3([[-.71,1.042,0],[-1.38,.96,0],[-1.11,.355,0],[-.58,.184,0]].map(v=>new THREE.Vector3(...v)));
    mount(kettle,new THREE.TubeGeometry(handle,29,.091,12),body);
    stream=mount(scene,new THREE.CylinderGeometry(.031,.045,1,9),liquid);
    stream.visible=false;
  }
  let raf=0,previous=0,final=false,dirty=true;
  const update=(time:number)=>{
    raf=0;
    if(!dirty&&time-previous<33){raf=requestAnimationFrame(update);return;}
    previous=time;
    const t=(time-pourStart)/810,active=t>=0&&t<1;
    if(wheel&&!reduced)pad.rotation.y=time*(final?.00052:.00114);
    if(stream){
      const f=active?Math.sin(Math.PI*t):0;
      kettle.position.set(-.188+f*(cups[aim].position.x-1.49),-.042+1.125*f,-.911+.912*f);
      kettle.rotation.set(.12*f,-.098,-.714*f);
      stream.visible=f>.54;
      if(stream.visible){
        const start=kettle.localToWorld(new THREE.Vector3(1.604,1.118,.262));
        const end=cups[aim].localToWorld(water[aim].position.clone());
        const dir=start.clone().sub(end);
        stream.scale.y=dir.length();stream.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
        stream.position.lerpVectors(start,end,.5);
      }
    }
    renderer.render(scene,camera);dirty=false;
    if(!reduced&&(wheel||active))raf=requestAnimationFrame(update);
  };
  function invalidate(){
    dirty=true;
    if(!raf)raf=requestAnimationFrame(update);
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const width=Math.max(wheel?4.65:6.92,w/h*(wheel?2.99:4.29));
    camera.left=-width/2;camera.right=width/2;
    camera.top=width*h/w/2;camera.bottom=-camera.top;
    camera.position.set(0,wheel?3.32:6.4,10);
    camera.lookAt(0,wheel?.334:.124,0);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));
    renderer.setSize(w,h,false);invalidate();
  }
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  return {
    form(values:Form,match:boolean[]){
      if(!pot)return;
      surfaces.delete(pot.geometry);pot.geometry.dispose();
      final=match.every(Boolean);
      const geo=final?turned(bowlProfile([50,50,50])):scored(bowlProfile(values),.009);
      pot.geometry=geo;surfaces.add(geo);pot.material=final?jade:clay;
      guides.forEach((g,i)=>g.visible=!match[i]);
      if(final)decorate(pad);
      invalidate();
    },
    pour(amounts:number[],i:number){
      aim=Math.max(0,i);
      pourStart=i<0||reduced?-Infinity:performance.now();
      water.forEach((p,k)=>{
        p.visible=amounts[k]>0;
        const f=Math.min(1,amounts[k]/60);
        p.scale.setScalar(.89+.29*f);p.position.y=.254+.757*f;
      });
      invalidate();
    },
    dispose(){
      observer.disconnect();cancelAnimationFrame(raf);
      surfaces.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
