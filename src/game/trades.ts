import './trades.css';
import { createTradeStage } from './tradeStage';

type Trade='pottery'|'tea';
const portions=[45,40,35,25,20,15];
const labels=['Chân đế','Thân chén','Miệng chén'];
const startForm:[number,number,number]=[83,15,21];

export function playTrade(kind:Trade,done:(won:boolean)=>void,reduced=false):()=>void{
  const wheel=kind==='pottery';
  const dialog=document.createElement('dialog');
  dialog.className='trade-dialog';
  dialog.dataset.trade=kind;
  dialog.setAttribute('aria-labelledby','trade-title');
  dialog.setAttribute('aria-describedby','trade-how');
  dialog.innerHTML=`
    <header><div>
      <small>${wheel?'Bàn xoay · Gốm Làng Zen':'Bàn trà · Trà chiều'}</small>
      <h2 id="trade-title">${wheel?'Nặn chén men ngọc':'Rót trà sen'}</h2>
    </div><button type="button" data-action="cancel" aria-label="Rời bàn và trở về làng">
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" aria-hidden="true"><path d="M2 2l14 14M16 2L2 16" stroke-width="2"/></svg>
    </button></header>
    <div class="trade-layout">
      <div class="trade-visual"><div class="trade-stage"></div><div class="trade-flourish" aria-hidden="true">✥</div></div>
      <section class="trade-bench">
        <p id="trade-how">${wheel?'Kéo từng thanh hoặc dùng phím ← → để chỉnh dáng chén. Căn dấu trượt vào vạch xanh.':'Chia đều trà cho ba vị khách, mỗi chén 60 ml. Chọn chén để rót từng lượt hoặc nhấn phím 1, 2, 3.'}</p>
        <div class="trade-tools"></div>
        <div class="trade-note" role="status" aria-live="polite" aria-atomic="true"></div>
        <footer><button data-action="reset">Làm lại</button>
        <button data-action="finish" disabled>${wheel?'Nhận chén':'Dâng trà'}</button></footer>
      </section>
    </div>`;
  const find=<T extends HTMLElement>(q:string)=>dialog.querySelector<T>(q)!;
  const status=find('.trade-note'),tools=find('.trade-tools');
  const reset=find<HTMLButtonElement>('[data-action=reset]');
  const finish=find<HTMLButtonElement>('[data-action=finish]');
  const values:[number,number,number]=[...startForm];
  const amounts=[0,0,0];
  const history:number[]=[];
  let closed=false,won=false;
  document.body.append(dialog);
  dialog.showModal();
  const stage=createTradeStage(find('.trade-stage'),kind,reduced);
  function end(result:boolean){
    if(closed)return;
    closed=true;
    stage.dispose();
    dialog.close();dialog.remove();
    done(result);
  }
  dialog.oncancel=e=>{e.preventDefault();end(false)};
  dialog.onclose=()=>end(false);
  find('[data-action=cancel]').onclick=()=>end(false);
  finish.onclick=()=>{if(won)end(true)};
  function report(success:boolean,feedback:string,failed=false){
    won=success;
    status.textContent=feedback;
    dialog.dataset.state=won?'won':failed?'retry':'play';
    finish.disabled=!won;reset.hidden=won;
    if(won)finish.focus({preventScroll:true});
  }
  function first(){find<HTMLInputElement|HTMLButtonElement>('.trade-tools input,.trade-cup').focus({preventScroll:true})}
  function updateForm(){
    const matches=values.map(v=>Math.abs(50-v)<=5);
    const hit=matches.filter(Boolean).length;
    const complete=hit===3;
    stage.form(values,matches);
    tools.querySelectorAll('input').forEach((slider,i)=>{
      const text=matches[i]?'Vừa vặn':values[i]<50?'Nới rộng →':'← Thu hẹp';
      slider.setAttribute('aria-valuetext',text);
      slider.disabled=complete;
      const row=slider.closest('label')!;
      row.classList.toggle('trade-hit',matches[i]);row.querySelector('output')!.textContent=text;
    });
    report(complete,complete?'Đúng dáng rồi! Sau khi tráng men và nung, chén ánh màu ngọc.':
      hit+'/3 phần vừa vặn. '+(hit===0?'Bắt đầu từ chân đế nhé.':'Chỉnh các phần còn lại cho khớp.'));
  }
  function updateTea(poured=-1){
    const n=history.length,complete=amounts.every(a=>a===60);
    const overflow=amounts.some(a=>a>60);
    const impossible=!complete&&amounts.some(a=>a<60&&60-a<15);
    stage.pour(amounts,poured);
    tools.querySelectorAll<HTMLButtonElement>('.trade-cup').forEach((btn,i)=>{
      const amount=amounts[i];
      btn.classList.toggle('trade-hit',amount===60);
      btn.classList.toggle('trade-over',amount>60);
      btn.style.setProperty('--level',Math.min(100,100*amount/60)+'%');
      btn.querySelector('b')!.textContent=amount+' ml';
      btn.disabled=complete||overflow||impossible;
    });
    tools.querySelectorAll('.trade-portions li').forEach((item,i)=>{
      item.classList.toggle('trade-used',i<n);item.classList.toggle('trade-next',i===n);
    });
    find<HTMLButtonElement>('[data-action=undo]').disabled=!n||complete;
    find('[data-action=undo]').hidden=complete;
    if(complete)report(true,'Ba chén đều đầy 60 ml. Trà còn ấm, mời khách thôi!');
    else if(overflow||impossible)report(false,(overflow?'Chén tràn rồi. ':'Phần còn thiếu ít hơn 15 ml. ')+'Lùi một lượt hoặc làm lại. Thử rót một vòng rồi rót ngược lại.',true);
    else report(false,'Lượt '+(n+1)+'/6 · Rót '+portions[n]+' ml. '+(n===0?'Ghép phần nhiều nhất với phần ít nhất.':'Chọn chén tiếp theo.'));
  }
  function pour(i:number){
    const idx=history.length;
    if(closed||won||dialog.dataset.state==='retry'||idx>=portions.length)return;
    history.push(i);amounts[i]+=portions[idx];updateTea(i);
    if(dialog.dataset.state==='retry')find('[data-action=undo]').focus({preventScroll:true});
  }
  if(wheel){
    tools.innerHTML=labels.map((label,i)=>`<label><span>${label}</span><output aria-hidden="true"></output>
      <input type="range" min="0" max="100" step="1" value="${values[i]}" aria-label="${label}" data-action="form${i+1}"></label>`).join('');
    const sliders=tools.querySelectorAll('input');
    sliders.forEach((slider,i)=>slider.oninput=()=>{
      if(won)return;
      values[i]=slider.valueAsNumber;updateForm();
    });
    reset.onclick=()=>{sliders.forEach((slider,i)=>slider.valueAsNumber=values[i]=startForm[i]);updateForm();first()};
    updateForm();
  }else{
    tools.innerHTML=`<div class="trade-order">Các lượt rót (ml)</div>
      <ol class="trade-portions">${portions.map(ml=>'<li>'+ml+'</li>').join('')}</ol>
      <div class="trade-cups">${[1,2,3].map(n=>`<button class="trade-cup" data-action="cup${n}">Chén ${n}<b></b></button>`).join('')}</div>
      <button data-action="undo">↶ Lùi một lượt</button>`;
    tools.querySelectorAll<HTMLButtonElement>('.trade-cup').forEach((btn,i)=>btn.onclick=()=>pour(i));
    find('footer').prepend(find('[data-action=undo]'));
    find('[data-action=undo]').onclick=()=>{
      const prev=history.pop();
      if(prev!==undefined){amounts[prev]-=portions[history.length];updateTea();first()}
    };
    reset.onclick=()=>{history.length=0;amounts.fill(0);updateTea();first()};
    updateTea();
  }
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();end(false)}
    else if(e.key==='Tab'){
      // A native modal dialog keeps the page inert, but Tab past its last
      // control can still move focus into browser chrome. Wrap explicitly
      // among the controls that are actually visible and enabled right now.
      const items=Array.from(dialog.querySelectorAll<HTMLElement>('button,input,[tabindex]')).filter(el=>
        el.tabIndex>=0&&!el.hasAttribute('disabled')&&!el.hidden&&!el.closest('[hidden]')&&el.getClientRects().length>0
      );
      const first=items[0],last=items[items.length-1];
      if(first&&last){
        const active=document.activeElement;
        if(e.shiftKey?(active===first||!dialog.contains(active)):(active===last||!dialog.contains(active))){
          e.preventDefault();
          (e.shiftKey?last:first).focus({preventScroll:true});
        }
      }
    }
    else if(!wheel&&/^[123]$/.test(e.key)&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
      e.preventDefault();if(!e.repeat)pour(Number(e.key)-1);
    }
  };
  dialog.onkeyup=e=>e.stopPropagation();
  first();
  return ()=>end(false);
}
