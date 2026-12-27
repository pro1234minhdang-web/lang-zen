import { packetStage } from './packetStage';
import './packet.css';

const wishes=[
  ['Bà Tư','Mỗi mùa mai, bà đều chừa một cành thấp cho người đến sau. Năm nay, con buộc giúp bà một lời chúc lên cành ấy nhé.'],
  ['Cô Út','Ấm đầu năm đừng rót đầy quá. Chừa một chút chỗ cho hương sen, một chút cho chuyện hôm qua.'],
  ['Ông Bảy','Qua cầu cứ đi thong thả. Đứng giữa nhịp cong, con sẽ thấy một vầng trăng trên trời và một vầng dưới nước.'],
  ['Bà Tư','Bánh vừa vớt, cả nhà xúm lại xin miếng góc. Bà chúc con năm nào cũng có người ngồi đợi bên nồi bánh.'],
  ['Cô Út','Đèn ngoài hiên quán để sáng đến khuya. Đi chơi xa mấy, con cứ lần theo ánh đèn mà về.'],
  ['Bà Tư','Mai con gieo hôm nay có khi mấy Tết nữa mới trổ bông. Cứ tưới đều, việc đẹp thường cần thời gian.'],
  ['Ông Bảy','Gió chướng làm chao chiếc thuyền, nhưng bến vẫn ở đây. Chúc con đi đâu cũng nhớ lối về.'],
  ['Cô Út','Có bữa quán đông, khách ngồi ghép bàn mà thành bạn. Chúc con gặp được người hợp chuyện trong một lần tình cờ.'],
  ['Bà Tư','Cái chén sứt vành bà đem trồng một nhánh trầu. Năm mới, mong con thấy cả những điều còn mọc lên được.'],
  ['Ông Bảy','Hôm sửa cầu, người mang đinh, người mang cơm. Chúc con gặp nhiều người sẵn lòng đỡ một tay.'],
  ['Cô Út','Một bông sen thôi cũng đủ ướp trà cho mấy người. Mong điều vui con giữ hôm nay mai này đem chia được.'],
  ['Ông Bảy','Tới đèo, con thử đứng yên nghe chuông tan trong gió. Chúc con có được một phút thảnh thơi như thế mỗi ngày.'],
] as const;
export function packetByNumber(n:number){
  const [sign,wish]=wishes[n-1];
  const goal=[n%4,(n+2)%4,(n+3)%4];
  const start=goal.map((dir,i)=>(dir+1+(i+n)%3)%4);
  return {sign,wish,goal,start};
}
const directions=['lên','phải','xuống','trái'];
const icons=['↑','→','↓','←'];

type PacketOptions={
  number:number,glyph:string,read:boolean,reduced:boolean,progress?:number[],
  save:(angles:number[],read:boolean)=>void,closed:()=>void,
};
export function openPacket(options:PacketOptions){
  const {number:n,glyph,read}=options;
  const {sign,wish,goal,start}=packetByNumber(n);
  const angles=read?goal.slice():options.progress?.slice()??start;
  let done=false;
  const overlay=document.createElement('dialog');
  overlay.className='packet-dialog';
  overlay.setAttribute('aria-labelledby','packet-title');
  overlay.setAttribute('aria-describedby','packet-how');
  overlay.innerHTML=`
    <header>
      <div><span>Cây mai sân đình · Phong ${String(n).padStart(2,'0')}</span><h2 id="packet-title">Mở lì xì</h2></div>
      <button data-packet="close" aria-label="Đóng phong bao" type="button"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" aria-hidden="true"><path d="M2 2l14 14M16 2L2 16" stroke-width="2"/></svg></button>
    </header>
    <div class="packet-body">
      <div class="packet-table"><div class="packet-stage"></div></div>
      <div class="packet-instructions">
        <div class="packet-game">
          <h3>Xoay ba con dấu</h3>
          <p id="packet-how">Chạm vào dấu hoặc nhấn 1, 2, 3 để xoay mũi tên theo chiều kim đồng hồ cho khớp với đích.</p>
          <ol class="packet-dials">${angles.map((_,i)=>`<li><button data-dial="${i}" type="button"><span>Dấu ${i+1}</span><strong></strong><span class="packet-destination"></span></button></li>`).join('')}</ol>
          <div class="packet-hint" role="status" aria-atomic="true"></div>
          <div class="packet-commands">
            <button type="button" data-packet="help">Tự ghép</button>
            <button type="button" data-packet="open" class="packet-cta">Xé phong bao</button>
          </div>
        </div>
        <div class="packet-opening" hidden>
          <h3 role="status" aria-live="polite">Xé dải giấy…</h3>
          <button type="button" data-packet="skip">Xem thiệp ngay</button>
        </div>
        <div class="packet-letter" hidden>
          <h3>Lời chúc từ ${sign}</h3>
          <p>${wish}</p>
          <span>Đã lưu trong Sổ tay</span>
          <div class="packet-commands">
            <button type="button" data-packet="replay">Xem lại</button>
            <button type="button" class="packet-cta" data-packet="back">Xong</button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.append(overlay);
  const get=(q:string)=>overlay.querySelector<HTMLElement>(q)!;
  const btn=(act:string)=>get('[data-packet="'+act+'"]') as HTMLButtonElement;
  const dials=Array.from(overlay.querySelectorAll<HTMLButtonElement>('[data-dial]'));
  const open=btn('open'),help=btn('help'),how=get('#packet-how');
  const focus=(el:HTMLElement)=>el.focus({preventScroll:false});
  overlay.showModal();
  btn('replay').hidden=options.reduced;
  const opening=get('.packet-opening h3');
  const stage=packetStage(get('.packet-stage'),glyph,sign,n,angles,goal,options.reduced,rotate,phase=>{
    opening.textContent=phase==='tear'?'Xé dải giấy…':phase==='flap'?'Mở nếp gấp…':'Rút thiệp…';
  });
  function end(){
    if(done)return;
    done=true;stage.dispose();overlay.close();overlay.remove();options.closed();
  }
  function aligned(i:number){return angles[i]===goal[i]}
  function paint(last=-1){
    let count=0;
    for(const [i,dial] of dials.entries()){
      const ok=aligned(i);if(ok)count++;
      dial.querySelector('strong')!.textContent=icons[angles[i]];
      dial.querySelector('.packet-destination')!.textContent=ok?'✓ Khớp':'Đích '+icons[goal[i]];
      dial.setAttribute('aria-label','Dấu '+(i+1)+', hướng '+directions[angles[i]]+
        (ok?', đã khớp':', đích hướng '+directions[goal[i]]+', xoay một phần tư vòng'));
      dial.disabled=ok;
    }
    open.disabled=count!==3;
    help.hidden=count===3;
    const clue=last===-1?'':aligned(last)?'Dấu '+(last+1)+' đã khớp. ':'Dấu '+(last+1)+' còn '+((goal[last]+4-angles[last])%4)+' nấc. ';
    get('.packet-hint').textContent=count===3?'3/3 dấu đã khớp. Mời mở thiệp!':clue+count+'/3 dấu đã khớp.';
    if(count===3)focus(open);
    else if(last<0||aligned(last))focus(dials.find(d=>!d.disabled)!);
  }
  function rotate(i:number){
    if(done||overlay.dataset.step!=='seals'||aligned(i))return;
    angles[i]=(angles[i]+1)%4;
    stage.rotate(i);paint(i);
    options.save(angles.slice(),false);
  }
  function reveal(){
    overlay.dataset.step='read';
    get('.packet-game').hidden=true;get('.packet-opening').hidden=true;get('.packet-letter').hidden=false;
    get('#packet-title').textContent=glyph+' · Thiệp đầu xuân';
    opening.id='';how.id='packet-guide';
    get('.packet-letter p').id='packet-how';
    focus(btn('back'));
  }
  dials.forEach((b,i)=>b.onclick=()=>rotate(i));
  btn('close').onclick=btn('back').onclick=end;
  help.onclick=()=>{
    goal.forEach((a,i)=>{angles[i]=a;stage.rotate(i)});
    options.save(angles.slice(),false);paint();
  };
  open.onclick=()=>{
    if(open.disabled||overlay.dataset.step!=='seals')return;
    options.save(angles.slice(),true);
    play();
  };
  function play(){
    if(done||overlay.dataset.step==='opening')return;
    overlay.dataset.step='opening';
    get('.packet-game').hidden=true;get('.packet-letter').hidden=true;get('.packet-opening').hidden=false;
    how.id='packet-guide';get('.packet-letter p').id='';opening.id='packet-how';
    get('#packet-title').textContent='Mở lì xì';
    focus(btn('skip'));stage.open(reveal);
  }
  btn('replay').onclick=play;
  btn('skip').onclick=stage.skip;
  overlay.onkeydown=e=>{
    e.stopPropagation();
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Escape'){e.preventDefault();end();return}
    if(e.key==='Tab'){
      const list=Array.from(overlay.querySelectorAll('button')).filter(b=>!b.disabled&&b.getClientRects().length);
      const next=list.indexOf(document.activeElement as HTMLButtonElement)+(e.shiftKey?-1:1);
      e.preventDefault();focus(list[(next+list.length)%list.length]);return;
    }
    if(['1','2','3'].includes(e.key)){
      e.preventDefault();if(!e.repeat)rotate(+e.key-1);
    }else if(e.repeat&&['Enter',' '].includes(e.key))e.preventDefault();
  };
  overlay.onkeyup=e=>e.stopPropagation();
  overlay.oncancel=e=>{e.preventDefault();end()};overlay.onclose=end;
  if(read){stage.skip();reveal()}
  else{overlay.dataset.step='seals';paint()}
  return end;
}
