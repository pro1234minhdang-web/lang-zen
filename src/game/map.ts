import './map.css';
import {reachPaths,reachStops} from '../reaches';
import {beds,lanes,market} from '../plan';
import {rooms,roomId} from '../rooms';

const stops = [
  ['market','Chợ Tết',0,22.7],
  ['bridge','Cầu Nguyệt',-24.5,6],
  ['fields','Đồng lúa',12.74,-23],
  ['spring','Suối Trúc',42.8,9],['summit','Đỉnh núi',59.8,-2],
  ...reachStops.map(p=>[p.id,p.label,p.x,p.z] as const),
] as const;
const degrees = 180/Math.PI;
const left = -55, top = -47, width = 140, height = 103;
const point = (x:number,z:number) => `left:${100*(x-left)/width}%;top:${100*(z-top)/height}%`;
const symbol = (id:string,x:number,z:number,s=1) =>
  `<use href="#atlas-${id}" transform="translate(${x} ${z}) scale(${s})"/>`;

// The illustration uses metres and the same overhead projection as the street plan.
// Decorative marks sit behind the walkable surfaces and destination buttons.
function landscape(){
  let drawing = `<svg viewBox="${left} ${top} ${width} ${height}" aria-hidden="true">
   <defs>
    <pattern id="atlas-rake" width="1.2" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(29)">
     <path d="M0 0V1.5" stroke="#915f24" stroke-width=".25"/>
    </pattern>
    <pattern id="atlas-wave" width="6" height="4" patternUnits="userSpaceOnUse">
     <path d="M0 2Q1.5 1 3 2T6 2M2 3Q3 3.5 4 3" stroke="#e8f1cc" stroke-width=".18" fill="none"/>
    </pattern>
    <g id="atlas-peak" stroke-linejoin="round">
     <path d="M-7 1Q-2 -4 -1 -8L.4 -10L4 -4L8 1.3Q1 -1 -7 1" fill="#98a381" stroke="#657359" stroke-width=".31"/>
     <path d="M.3 -9L.6 -6L-.4 -5L2 -.2L6.4 .6L3 -4Z" fill="#647d69"/>
     <path d="M-3 -3L-1.5 -6M-3.1 -1.7L-1 -4.8M-5 -.6L-2.9 -3" stroke="#657359" stroke-width=".21"/>
     <path d="M-1.8 -5.8L.4 -10L2.7 -6L.4 -7.6L0 -6.1L-.6 -6.7Z" fill="#fcf1cb"/>
    </g>
    <g id="atlas-tree" stroke="#5b643c" stroke-linejoin="round">
     <ellipse rx="1.8" ry=".55" fill="#877039" stroke="none" opacity=".21"/>
     <path d="M-.1 .2V-2.7M0 -.9L.94 -2" stroke="#735334" stroke-width=".38"/>
     <path d="M-.6 -1.3Q-2.5 -1.2 -1.7 -2.8Q-2 -4 -.86 -4Q.2 -5.9 1 -4Q2.1 -4 1.6 -2.6Q2.4 -.9 .6 -1.6Z" stroke-width=".23" fill="currentColor"/>
     <path d="M.41 -2.1Q1.24 -2.2 1.03 -3M-.92 -2.3L-.8 -2.7" fill="none" stroke-width=".23"/>
    </g>
    <g id="atlas-bridge">
     <rect x="-5.56" y="-1.48" width="11.12" height="2.96" fill="#f3d293" stroke="#864720" stroke-width=".27"/>
     <path d="M-5 -1.4H5M-5 1.4H5" stroke="#a14e25" stroke-width=".4"/>
     <path d="M-4 -1.2V1.2M-3 -1.2V1.2M-2 -1.2V1.2M-1 -1.2V1.2M0 -1.2V1.2M1 -1.2V1.2M2 -1.2V1.2M3 -1.2V1.2M4 -1.2V1.2" stroke="#864720" stroke-width=".14"/>
    </g>
   </defs>
   <path d="M-56 -25Q-46 -15 -29 -18T3 -33L14 -48H-56M69 12Q49 17 43 29T20 57H70" fill="#657753" opacity=".13"/>
   <rect x="-28.9" y="-47" width="8.8" height="103" fill="#81b3ae" stroke="#628b78" stroke-width=".5"/>
   <rect x="-28.9" y="-47" width="8.8" height="103" fill="url(#atlas-wave)"/>
   <g opacity=".85">`;
  for(const [x,z,s] of [[-49,-21,.87],[-39,-23,1.45],[-34,-19,.82],[-44,-17,.76],[-12,-30,1.4],[-4,-31,.84],[3,-30,1.08],[52,-9,.94],[61,-9,1.31],[66,-7,.72],[56,-6,.68],[44,48,1.25],[57,46,1.83],[49,49,1.13],[64,47,.86]]){
    drawing+=symbol('peak',x,z,s);
  }
  drawing+='</g>';
  for(const [x,z,w,d] of [[20,-13,8.5,6.5],[30,-12.8,10,6.5],[41,-13,9,7],[20,-22,10,9],[32.5,-23.5,12,10],[45,-24,9,10],[22,-35,16,10.5],[39,-37,14,11]]){
    const attrs=`x="${x-w/2}" y="${z-d/2}" width="${w}" height="${d}" rx="1"`;
    drawing+=`<rect ${attrs} fill="${x%3?'#dcb662':'#b4b86a'}" stroke="#987c46" stroke-width=".21"/><rect ${attrs} fill="url(#atlas-rake)"/>`;
  }
  for(const [x,z] of [[-48,17],[-48,28],[-37,46],[-12,48],[20,43],[29,34],[41,24],[56,15],[28,11],[31,-3],[-41,-12],[-12,-22],[7,-23],[-44,36],[52,-31]]){
    for(let j=0;j<7;j++){
      const dx=Math.sin(j*2.4)*Math.sqrt(j)*2.25, dz=Math.cos(j*2.4)*Math.sqrt(j)*1.58;
      drawing+=`<g color="${['#899659','#7e996c','#a7ad64'][j%3]}">${symbol('tree',x+dx,z+dz,1+.2*Math.sin(x+j))}</g>`;
    }
  }
  drawing+=`<circle r="8.1" fill="#e3ba83" stroke="#b3915d" stroke-width=".25"/>
    <circle r="6" fill="none" stroke="#c97a4e" stroke-width=".21"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round">`;
  for(const line of [true,false]){
    for(const [w,...coords] of [...lanes,...reachPaths,[2.17,[16,6.3],[32,5.5],[36,-2],[60,-2]] as typeof lanes[number]]){
      drawing+=`<polyline points="${coords.join(' ')}" stroke="${line?'#b27f49':'#fff1c3'}" stroke-width="${w+(line?.51:0)}"/>`;
    }
  }
  drawing+=`</g>${symbol('bridge',-24.5,-9)}${symbol('bridge',-24.5,6)}${symbol('bridge',-24.5,28.4)}
    <ellipse cx="73.64" cy="-15.9" rx="4.91" ry="4.34" fill="#9ad5dd" stroke="#557b8a" stroke-width=".4"/><path d="M70.8 -17l2.2-1.6m.4 1.5 1.3-1M71 -14.5l1.4-.8" stroke="#e7fffb" stroke-width=".45"/>
    <path d="M-44.5 21.7h4.6v10h-4.6z" fill="#b85b36" stroke="#77371d" stroke-width=".39"/>
    <path d="M-44 24h3.6m-3.6 2h3.6m-3.6 2h3.6m-3.6 2h3.6" stroke="#f5bc81" stroke-width=".54"/>
    <path d="M-29.8 35.48h2.3m-.4-3.2v6.4" stroke="#835741" stroke-width="1.29" fill="none"/>
    <path d="M25 6.8l2.5 2.4h20.7v6h-13v-6" stroke="#f8ecd0" stroke-width="1.7" fill="none"/>
    <g color="#c5786d">${beds.map(([x,z,s])=>symbol('tree',x,z,s*.79)).join('')}</g>
    <circle cx="0" cy="-.4" r="2.7" fill="#eaa12c" stroke="#9b5b33" stroke-width=".38"/>`;
  for(const m of market){
    drawing+=`<g transform="translate(${m.x} ${m.z}) rotate(${-degrees*m.rotationY})"><rect x="-1.79" y="-1.08" width="3.58" height="2.16" fill="#b25035"/><path d="M-1 -1V1M0 -1V1M1 -1V1" stroke="#fff0b8" stroke-width=".43"/></g>`;
  }
  for(const h of rooms){
    const w=h.width/2,d=h.depth/2;
    drawing+=`<g transform="translate(${h.x} ${h.z}) rotate(${-degrees*(h.rotationY??0)})" stroke="#874332" stroke-width=".29" stroke-linejoin="round">
      <rect x="${-w}" y="${-d}" width="${w*2}" height="${d*2}" rx=".4" fill="#c47246"/>
      <path d="M${-w} ${d}L${1-w} 0H${w-1}L${w} ${d}Z" fill="#9e5133"/>
      <path d="M${-w} ${-d}L${1-w} 0H${w-1}L${w} ${-d}" fill="none"/>
    </g>`;
  }
  return drawing+`<g transform="translate(-46 -37)" fill="#754322" text-anchor="middle">
    <text y="-4.5" font-size="2.5" font-weight="700">B</text>
    <circle r="3.4" stroke="currentColor" stroke-width=".17" fill="none"/>
    <path d="M0 -4.3L.9 -.8L4 0L.9 .8L0 4.3L-.9 .8L-4 0L-.9 -.8Z"/><path d="M0 -3.8L.82 0L0 3.7Z" fill="#f4da97"/>
   </g></svg>`;
}

export function villageMap(visit:(id:string)=>void,onClose:()=>void){
  const dialog=document.createElement('dialog');
  dialog.className='atlas';
  dialog.setAttribute('aria-label','Bản đồ Làng Zen');
  dialog.innerHTML=`<header>
    <h2>Bản đồ Làng Zen</h2>
    <span><i></i>Bạn ở đây</span>
    <button type="button" aria-label="Đóng bản đồ" autofocus><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" stroke="currentColor" stroke-width="2" fill="none"/></svg></button>
  </header>
  <div class="atlas-body">
    <div class="atlas-sheet"></div>
    <nav aria-label="Điểm đến"><h3>Chọn nơi ghé thăm</h3><div class="atlas-list"></div>
    <div class="atlas-stops"></div></nav>
  </div>`;
  const sheet=dialog.querySelector<HTMLElement>('.atlas-sheet')!;
  const list=dialog.querySelector<HTMLElement>('.atlas-list')!;
  const quick=dialog.querySelector<HTMLElement>('.atlas-stops')!;
  dialog.querySelector('button')!.onclick=()=>dialog.close();
  dialog.addEventListener('close',onClose);
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });

  function addDestination(id:string,text:string,x:number,z:number,number?:string){
    const marker=document.createElement('button'),item=document.createElement('button');
    marker.className=number?'atlas-pin':'atlas-point';
    marker.style.cssText=point(x,z);
    marker.textContent=number??text;
    marker.title=text;
    marker.setAttribute('aria-label',text);
    if(number){
      const index=document.createElement('b');
      index.textContent=number;item.append(index);
    }
    item.append(text);
    for(const btn of [marker,item]){
      btn.type='button';
      btn.dataset.destination=id;
      const mark=(active:boolean)=>{
        marker.classList.toggle('active',active);
        item.classList.toggle('active',active);
      };
      btn.onpointerenter=btn.onfocus=()=>mark(true);
      btn.onpointerleave=btn.onblur=()=>mark(false);
      btn.onclick=()=>{dialog.close();visit(id)};
    }
    sheet.append(marker);
    (number?list:quick).append(item);
  }

  function open(x:number,z:number,yaw:number){
    sheet.innerHTML=landscape();
    list.replaceChildren();
    quick.replaceChildren();
    const sites=rooms.slice().sort((a,b)=>(a.seed??0)-(b.seed??0));
    sites.forEach((h,i)=>addDestination(roomId(h),h.sign??'Đình làng',h.x,h.z,String(i+1)));
    for(const [id,name,u,v] of stops)addDestination(id,name,u,v);
    const player=document.createElement('span');
    player.className='atlas-player';
    player.style.cssText=point(x,z)+';transform:translate(-50%,-50%) rotate('+(-yaw*degrees)+'deg)';
    sheet.append(player);
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  return {dialog,open};
}

