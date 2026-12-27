import * as THREE from 'three';
import craft from './craft.png?inline';
import walls from './houses.png?inline';
import landscape from './land.png?inline';
import type { TextureLibrary } from './assets';

const photos=[walls,landscape,craft].map(src=>{const im=new Image(); im.src=src; return im;});
export const surfaceReady=Promise.all(photos.map(photo=>photo.decode()));

// Keep colour and tangent-space relief in the same UV system, including across
// repeated edges. The coarse features (pavers, tiles, ledges) have geometry.
function surface(index:number,strength:number){
  const photo=photos[index>>2],x=index&1,y=(index>>1)&1;
  const w=512;
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=w;
  const ctx=canvas.getContext('2d')!;
  const hw=photo.width/2,hh=photo.height/2;
  ctx.drawImage(photo,x*hw+1,y*hh+1,hw-2,hh-2,0,0,w,w);
  const data=ctx.getImageData(0,0,w,w),pixels=data.data;
  const height=new Float32Array(w*w);
  for(let i=0;i<height.length;i++)
    height[i]=(pixels[4*i]*.35+pixels[4*i+1]*.52+pixels[4*i+2]*.13)/255;
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const normalCanvas=document.createElement('canvas'); normalCanvas.width=normalCanvas.height=w;
  const h=(x:number,y:number)=>height[((y+w)%w)*w+(x+w)%w];
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x);
    const dx=(h(x-1,y)-h(x+1,y)+.35*(h(x-3,y)-h(x+3,y)))*strength;
    const dy=(h(x,y+1)-h(x,y-1)+.35*(h(x,y+3)-h(x,y-3)))*strength;
    const k=127/Math.sqrt(1+dx*dx+dy*dy);
    pixels[i]=128+dx*k;pixels[i+1]=128+dy*k;pixels[i+2]=128+k;
  }
  normalCanvas.getContext('2d')!.putImageData(data,0,0);
  const normalMap=new THREE.CanvasTexture(normalCanvas);
  for(const t of [map,normalMap]){
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.anisotropy=4;
  }
  return {map,normalMap};
}
export function installSurfaces(t:TextureLibrary){
  const sheets=[1.4,2.5,1.6,1.1,1.9,1.4,2.3,1.5,.27,1.74,.39,.65].map((k,i)=>surface(i,k));
  const targets=[[t.wood,t.normalWood],[t.plaster,t.normalPlaster],[t.roofTile,t.normalRoof],[],
    [t.stone,t.normalStone],[t.ground,t.normalGround]];
  targets.forEach((pair,i)=>pair.forEach((target,j)=>{
    target.wrapS=target.wrapT=THREE.RepeatWrapping;
    target.image=(j?sheets[i].normalMap:sheets[i].map).image;
    target.needsUpdate=true;
    if(i===5)target.repeat.set(54,54);
  }));
  return sheets;
}

// Each stone has a recessed joint, four clipped corners, vertical sides,
// a chamfer and a slightly crowned face. Batch each street into one draw.
export function paving(w:number,d:number,nx:number,nz:number,material:THREE.Material,style:'tile'|'road'|'plaza'){
  const p:number[]=[],uv:number[]=[],idx:number[]=[],colors:number[]=[];
  const ceramic=style==='tile',dw=w/nx,dd=d/nz,r=ceramic?.016:.023;
  for(let j=0;j<nz;j++)for(let i=0;i<=nx;i++){
    const shift=ceramic?0:j%2*.5;
    const x1=Math.max(0,i-shift)*dw-w/2,x2=Math.min(nx,i+1-shift)*dw-w/2;
    if(x2-x1<.01)continue;
    const x=(x1+x2)/2,z=(j+.5)*dd-d/2,half=(x2-x1)/2;
    if(style==='plaza'&&Math.hypot(Math.abs(x)+half,Math.abs(z)+dd*.5)>w*.5)continue;
    const seed=Math.sin(i*143+j*73.17),tint=ceramic?.95+seed*.075:.95+seed*.11;
    const top=ceramic?.031+.0035*seed:.024+.004*seed;
    function vertex(px:number,pz:number,y:number,l:number){
      p.push(px,y,pz);
      if(ceramic)uv.push((px+w/2)/dw/4,1-(pz+d/2)/dd/4);
      else uv.push((px+w/2)/3.75,1-(pz+d/2)/(dd*10));
      colors.push(l*tint,l*tint,l*tint);
    }
    const base=p.length/3;
    for(let l=0;l<4;l++){
      const inset=[.18,.2,.54,1][l]*r,hw=half-inset,hd=dd*.5-inset;
      const c=r*(ceramic?.48:1.2+.48*seed);
      const ring=[[hw,-hd+c],[hw,hd-c],[hw-c,hd],[-hw+c,hd],[-hw,hd-c],[-hw,-hd+c],[-hw+c,-hd],[hw-c,-hd]];
      for(const [a,b] of ring)vertex(x+a,z+b,[0,top-r*.78,top-r*.23,top][l]+.003*seed*a,[.18,.52,.83,1][l]);
      if(l>0)for(let k=0;k<8;k++){
        const a=base+8*(l-1)+k,b=base+8*(l-1)+(k+1)%8;
        idx.push(a,a+8,b,b,a+8,b+8);
      }
    }
    vertex(x,z,top+(ceramic?.001:.005),1);
    for(let k=0;k<8;k++)idx.push(base+24+k,base+32,base+24+(k+1)%8);
    // Raised copper lozenge insets at the four-tile junctions.
    if(ceramic&&i%2===0&&j%2===0&&i>0&&j>0){
      const b=p.length/3,ox=x-half,oz=z-dd*.5;
      for(let q=0;q<4;q++)vertex(ox+.049*Math.cos(q*Math.PI/2),oz+.049*Math.sin(q*Math.PI/2),.033,.51);
      vertex(ox,oz,.048,1.38);
      for(let q=0;q<4;q++)idx.push(b+q,b+4,b+(q+1)%4);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const node=new THREE.Mesh(geo,material);node.name=style;node.receiveShadow=true;
  return node;
}

// Rounded tile courses overlap along the roof pitch. Curved corners track
// the same hip profile as the backing shell.
export function courses(hw:number,hd:number,ridge:number,rise:number,up:number,mat:THREE.Material){
  const nx=7*Math.max(2,Math.round(hw/.96)),nz=8*Math.max(1,Math.round(Math.hypot(hd,rise)/2.2));
  const p:number[]=[],uv:number[]=[],idx:number[]=[];
  for(const sign of [-1,1])for(let j=0;j<nz;j++){
    const cols=nx*4,base=p.length/3;
    for(let row=0;row<3;row++)for(let k=0;k<=cols;k++){
      const u=k/cols*2-1,arc=Math.sin(Math.PI*(k/4+j*.5))**2;
      const t=(j+(row===2?1.025+arc*.096:row*.78))/nz;
      const span=THREE.MathUtils.lerp(ridge,hw,t)*(1+.035*t*Math.abs(u));
      const y=rise*Math.max(0,1-t)**1.34+up*Math.abs(u)**4.4*t*t+.1*Math.abs(u)**3*(1-t);
      p.push(u*span,y+.021+arc*.036+[0,.039,.021][row],sign*hd*t);
      uv.push(k/28,1-(j+[.015,.76,.985][row])/8);
      if(row&&k<cols){
        const a=base+row*(cols+1)+k,b=a-cols-1;
        if(sign>0)idx.push(a,b+1,b,a,a+1,b+1);else idx.push(a,b,b+1,a,b+1,a+1);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  const node=new THREE.Mesh(geo,mat);node.receiveShadow=node.castShadow=true;node.name='ngói';
  return node;
}
