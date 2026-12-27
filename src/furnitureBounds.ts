/** Local coordinates are measured from the centre of the room, +Z toward
 * the entrance. Rendering, floor occlusion and navigation use this plan. */
export type Piece = 'staples'|'porcelain'|'library'|'textiles'|'vessels'|'bakery'|'spices'|'kitchen'|
 'grocer'|'cakes'|'offering'|'altar'|'reading'|'tea'|'teaLow'|'chair'|'bench'|'divan'|
 'prep'|'sack'|'wheel'|'stool'|'clay'|'peach'|'nursery'|'potting'|'mat'|'chest'|'bed'|'loom'|'drapes'|'drum'|'column';
export interface Fixture {kind:Piece;x:number;z:number;w:number;d:number;yaw:number;loft:boolean}
const plans = new Map<string,Fixture[]>();
export function layout(seed:number,w:number,d:number){
  const key=[seed,w,d].join('/');
  const prior=plans.get(key);
  if(prior)return prior;
  const out:Fixture[]=[],pi=Math.PI;
  const add=(kind:Piece,x:number,z:number,width:number,depth:number,yaw=0,loft=false)=>
    out.push({kind,x,z,w:width,d:depth,yaw,loft});
  const rack=(kind:Piece,x:number,width:number)=>add(kind,x,-d+.53,width,.56);
  const flank=(kind:Piece,side:number,z:number,width:number,depth:number)=>add(kind,side*(w-.25-depth/2),z,width,depth,-side*pi/2);
  const seats=(x:number,z:number,s:number,low=false)=>{
    for(const k of [-1,1])add(low?'mat':'chair',x+k*s,z,.58,.58,-k*pi/2);
  };
  switch(seed){
    case 11:
      for(const s of [-1,1]){
        rack('staples',s*1.61,3.14);
        flank('sack',s,.64,1.55,.81);
        add('staples',s*1.6,-d+.53,2.7,.56,0,true);
        add('chest',s*1.44,.47,1.44,.69,0,true);
      }
      add('grocer',-.46,-.77,3.26,.83);
      add('sack',1.93,-.59,1.16,.77,-.28);
      break;
    case 12:
      rack('bakery',-1.52,2.9);rack('porcelain',1.52,2.9);
      add('cakes',-.85,-.85,3.31,.78);
      add('tea',2.35,.28,1.15,.76,pi/2);
      for(const s of [-1,1]){
        add('chair',2.35,.28+s*.96,.56,.56,s===1?pi:0);
        add('tea',s*1.73,0,1.38,.79,0,true);
        for(const j of [-1,1])add('chair',s*1.73+j*1.11,0,.58,.58,-j*pi/2,true);
      }
      break;
    case 13:
      add('offering',0,-d+.72,2.13,.87);
      add('tea',-.48,-.2-.59,1.34,.74);
      seats(-.48,-.79,1.03);
      flank('divan',1,.42,2.42,1.01);flank('chest',-1,.92,1.23,.64);
      break;
    case 14:
      for(const s of [-1,1]){
        rack('library',s*1.32,2.59);
        flank('library',s,.41,2.61,.47);
      }
      add('reading',-.28,-.78,2.21,.87);
      add('chair',1.32,-.75,.58,.58,-1.29);
      break;
    case 15:
      add('kitchen',-1.36,-d+.82,3.33,1.15);
      rack('spices',1.66,2.53);
      add('prep',.46,-.76,2.18,.78);
      flank('sack',-1,.84,1.75,.89);flank('chest',1,.79,1.76,.89);
      break;
    case 16:
      for(const s of [-1,1])rack('vessels',s*1.52,2.89);
      add('wheel',-.42,-.82,1.08,.84);
      add('stool',-1.27,-.74,.45,.45);
      add('clay',1.71,-.62,1.63,.8,-.24);flank('vessels',-1,.44,2.19,.55);
      flank('porcelain',1,.90,1.53,.46);
      break;
    case 17:
      add('peach',0,-d+.91,1.01,1.01);
      for(const s of [-1,1]){
        add('nursery',s*1.94,-d+.84,1.87,1.11);
        flank('peach',s,.85,.9,.9);
      }
      add('potting',1.17,-.3,1.51,.82,-.23);
      break;
    case 18:
      rack('porcelain',-1.46,1.78);
      add('teaLow',.19,-.88,1.78,.86);
      seats(.19,-.88,1.32,true);
      for(const s of [-1,1])flank('bench',s,.78,1.83,.59);
      break;
    case 19:
      add('bed',-1.41,-d+1.1,2.44,1.62);
      add('chest',1.34,-d+.71,1.85,.83);
      flank('divan',1,.62,1.95,1.01);flank('bench',-1,1.13,1.28,.55);
      add('mat',1.12,.03,.62,.62);
      break;
    case 22:
      add('bed',-1.82,-d+1.11,2.42,1.57);
      rack('vessels',1.79,2.73);
      add('reading',1.52,-.59,1.97,.84);
      add('stool',1.47,.16,.41,.43);
      flank('chest',-1,.88,1.66,.71);
      flank('clay',1,1.13,1.51,.67);
      add('mat',-1.16,.39,.69,.63);
      break;
    case 20:
      rack('textiles',1.42,2.02);
      add('loom',-1.25,-d+1.18,1.93,1.54);
      add('stool',-1.23,-.16,.44,.44);
      add('drapes',1.5,-.67,1.84,.78,-.18);
      flank('porcelain',-1,.94,1.65,.49);
      break;
    default:
      add('altar',0,-d+.97,4.62,1.44);
      for(const s of [-1,1]){
        add('peach',s*3.15,-d+1.07,1.04,1.04);
        add('drum',s*5.4,-d+1.36,1.56,1.54,-s*.49);
        for(const z of [-1.65,1.65])add('column',s*4.14,z,.52,.52);
        for(let i=0;i<3;i++)add('bench',s*2.37,-1.22+i*1.51,2.35,.54,pi);
        flank('bench',s,.77,3.69,.57);
      }
  }
  plans.set(key,out);return out;
}

export function furnitureBlocked(seed:number,u:number,v:number,r:number,w:number,d:number){
  for(const q of layout(seed,w,d)){
    if(q.loft||q.kind==='mat')continue;
    const dx=u-q.x,dz=v-q.z,a=Math.cos(q.yaw),b=Math.sin(q.yaw);
    const x=Math.max(0,Math.abs(a*dx-b*dz)-q.w/2);
    const z=Math.max(0,Math.abs(b*dx+a*dz)-q.d/2);
    if(x*x+z*z<r*r)return true;
  }
  return false;
}
