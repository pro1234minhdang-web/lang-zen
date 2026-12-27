import { MathUtils } from 'three';
const {lerp,smoothstep,damp}=MathUtils;
interface Syllable {
  start:number;duration:number;open:number;round:number;wide:number;startLip:boolean;
  seal:boolean;stop:boolean;fall:number;beat:number;pause:number;
}

/** A silent performance score for written dialogue. Preserve the vowel
 * quality marks in ă â ê ô ơ ư when removing only the five tone marks. */
export function phrases(text:string,cast:number){
  const pace=cast===0?.218:cast===2?.241:.186;
  const score:Syllable[]=[];
  let start=.094,part=0;
  for(const raw of text.trim().split(/\s+/u)){
    const word=raw.toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/gu,'')
      .normalize('NFC').replace(/[^a-zăâêôơưđ]/gu,'');
    const letters=word.match(/[aăâeêioôơuưy]/gu)??[];
    const strong=letters.find(a=>/[aăâeêoôơ]/u.test(a))??letters[0]??'ơ';
    const round=/[uôo]/u.test(strong)?.94:strong==='ơ'?.4:strong==='ư'?.26:.049;
    const wide=/[eiêy]/u.test(strong)?.89:.06;
    const open=/[aă]/u.test(strong)?.962:/[âeơo]/u.test(strong)?.786:/[ôê]/u.test(strong)?.627:.461;
    const pause=/[.!?…]["'”’)]?$/u.test(raw)?.339:/[,;:—]["'”’)]?$/u.test(raw)?.175:0;
    const duration=pace*(.795+Math.min(.324,word.length*.061)+.081*Math.sin(score.length*2.26+cast)+(pause?.101:0));
    const startLip=/^(?:[bmp]|v)/u.test(word);
    const stop=/(?:p|t|c|ch)$/u.test(word);
    const beat=part%4===1?.9:part%5===0?.55:pause?.62:.138;
    const fall=letters.length>1&&/[uiyo]$/u.test(word)?.717:.924;
    score.push({start,duration,open,round,wide,startLip,seal:/[mp]$/u.test(word),stop,fall,beat,pause});
    start+=duration+pause;
    part=pause?0:part+1;
  }
  return score;
}

export function perform(data:TData,score:Syllable[],t:number,dt:number,still:boolean){
  const i=score.findIndex(p=>t<p.start+p.duration);
  const s=score[i];
  if(still||!s){
    data.aperture=still?0:damp(data.aperture??0,0,33,dt);
    if(data.aperture<.002)data.aperture=0;
    data.roundness=0;data.spreadLip=0;
    data.stress=still?0:damp(data.stress??0,0,10,dt);
    return;
  }
  const v=(t-s.start)/s.duration;
  const prev=score[i-1],next=score[i+1];
  const join=prev&&!prev.pause&&!prev.seal&&!s.startLip;
  const end=next&&!next.startLip&&!s.pause&&!s.seal;
  const rise=smoothstep(v,s.startLip?.128:0,s.startLip?.56:.425);
  const fall=smoothstep(v,s.stop?.517:.612,s.stop?.827:1);
  const level=lerp(lerp(join?.186:0,s.open,rise),end?.186:0,fall);
  const shape=rise*(1-.77*fall);
  // Anticipate the next rounded vowel through a voiced transition.
  const rounded=lerp(lerp(join?prev.round*.57:0,s.round,rise),end?next.round*.57:0,fall);
  data.aperture=damp(data.aperture??0,level*lerp(1,s.fall,fall),s.seal||s.startLip?48:33,dt);
  data.roundness=damp(data.roundness??0,rounded,31,dt);
  data.spreadLip=damp(data.spreadLip??0,s.wide*shape,32,dt);
  // Broader accents than the mouth. Never snap both hands on each word.
  data.stress=damp(data.stress??0,s.beat*smoothstep(v,-.19,.18)*(1-.39*fall),6.85,dt);
}
interface TData {aperture?:number;stress?:number;roundness?:number;spreadLip?:number}
