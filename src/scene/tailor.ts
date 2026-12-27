import * as THREE from 'three';
import type { VillagerOptions } from './architecture';
import faces from './faces.png?inline';
import crowd from './crowd.png?inline';
import silk from './silk.png?inline';

const loader = new THREE.TextureLoader();
const maps = [faces,crowd,silk].map(url=>{
  const texture = loader.load(url);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
});
export const textile=maps[2];
const tau=Math.PI*2;
const {sin,cos,abs,min,pow}=Math;

type Surface=(u:number,v:number)=>number[];
// Rings run clockwise as seen from above, starting at the centre back.
export function grid(w:number,h:number,fn:Surface) {
  const p:number[]=[],uv:number[]=[],index:number[]=[];
  for(let j=0;j<=h;j++) for(let i=0;i<=w;i++){
    const [x,y,z,s,t]=fn(i/w,j/h);
    p.push(x,y,z); uv.push(s,t);
    const a=j*(w+1)+i, b=a+w+1;
    if(i<w&&j<h) index.push(a,b,a+1,b,b+1,a+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.userData.rings=[w,h];
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// y, half width, half depth, forward offset, lateral offset
type Ring=[number,number,number,number?,number?];
export function cut(profile:Ring[], fabric=0, folds=0, segments=24){
  const top=profile[0][0],bottom=profile[profile.length-1][0];
  return grid(segments,profile.length-1,(u,v)=>{
    const [y,x,z,cz=0,cx=0]=profile[Math.round(v*(profile.length-1))];
    const a=(u-.5)*tau;
    const r=1+folds*(sin(9*a+3*v)+.6*cos(15*a-v*4)+.42*sin(6*a-v));
    return [cx+x*r*sin(a),y,cz+z*r*cos(a),
      (fabric%2)*.5+.012+u*.476,(fabric<2?.5:0)+.012+.476*(y-bottom)/(top-bottom)];
  });
}
export function cord(points:number[][],radius:number,detail=24){
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z))),detail,radius,6,false);
}

// Scan landmarks in atlas pixels. The profile is fitted independently of the
// portrait so that nose, orbital rims and jaw retain depth in side views.
const marks=[
  [262,8,222,291,345,430,131,57],[771,8,231,300,354,438,127,59],
  [1290,6,208,282,342,442,128,63],[265,520,729,790,854,943,128,62],
  [768,520,733,798,858,947,132,61],[1289,518,732,799,854,941,120,59],
  [260,5,235,304,355,441,128,57],[767,5,234,303,353,440,126,59],
  [1282,9,237,304,353,442,137,59],[260,517,738,803,857,951,125,58],
  [768,516,727,792,855,951,143,62],[1285,515,726,800,859,953,121,60],
];
export function casting(options:VillagerOptions){
  const s=options.seed??0;
  const id=s===5?0:s===41?1:s===42?2:options.child?({13:6,17:8,19:7,28:6,65:7} as Record<number,number>)[s]??6:
    options.female?[9,4,1][s%3]:[3,5,10,11][s%4];
  return {id,atlas:maps[id<6?0:1],grey:id===0||id===2,
    complexion:['#c38c69','#e7ae8b','#be8664','#bd8362','#d69773','#d59a74',
      '#e4a681','#ecb48a','#dda17b','#dfaa88','#b97954','#c48d6a'][id]};
}

// The cheek, chin and occiput are controlled independently. A wide nape
// slips under the hair down to C7, avoiding a pointed chin behind the head.
const skull=[
  [0,0,.006,-.009],[.023,.406,.035,-.045],[.067,.7,.058,-.078],
  [.14,.889,.076,-.097],[.26,1,.086,-.108],[.38,1,.09,-.108],
  [.46,.981,.091,-.105],[.53,.975,.087,-.102],[.61,.993,.091,-.092],
  [.71,.933,.09,-.077],[.79,.866,.087,-.061],[.852,.797,.085,-.04],
  [.911,.64,.082,-.014],[.966,.408,.081,.022],[.988,.246,.076,.044],[1,0,.065,.065],
];
function profile(v:number){
  let i=1;
  while(i<skull.length-1 && skull[i][0]<v) i++;
  const l=skull[i-1],r=skull[i],t=(v-l[0])/(r[0]-l[0]);
  // Cubic sections keep the chin, orbital ridge and crown tangent-continuous.
  const a=skull[Math.max(0,i-2)],b=skull[Math.min(skull.length-1,i+1)];
  return [1,2,3].map(j=>{
    const left=(r[j]-a[j])/(r[0]-a[0]),right=(b[j]-l[j])/(b[0]-l[0]);
    return lerp(l[j],r[j],t*t*(3-2*t))+(r[0]-l[0])*t*(1-t)*((1-t)*left-t*right);
  });
}
function gauss(x:number){return Math.exp(-x*x);}
const {lerp,smoothstep}=THREE.MathUtils;
export function sculpt(id:number,detailed:boolean,seed=0){
  const [cx,top,eye,nose,mouth,chin,width,sep]=marks[id];
  const child=id>=6&&id<=8, elder=id===0||id===2;
  const ht=chin-top,half=.0755*pow(width/129,.6)*(child?1.065:1);
  const jawBreadth=id===2||id===3||id===10?.087:child?.07:id===0?.031:.008;
  const headH=child?.213:elder?.229:.234;
  const point=(a:number,v:number)=>{
    const [w,front,back]=profile(v),cosA=cos(a);
    const x=half*w*sin(a)*(1+gauss((v-.81)/.144)*jawBreadth+.025*gauss((v-.61)/.11)+.022*sin(seed*5.3));
    const ax=abs(x), y=.016+(1-v)*headH+.0038*gauss((v-.84)/.14)*sin(a)**2;
    // Preserve the tangent as cheekbone meets temple. A fractional power
    // of a nearly zero cosine creates a vertical crease in profile.
    const cheek=cosA>0?cosA*(1+.244*(1-cosA)+.059*(1-cosA)**2):cosA;
    const z=(front+back)*.5+(front-back)*.5*cheek;
    const jaw=gauss((v-.908)/.063)*Math.max(0,cosA);
    const chin=(elder?.0052:.0036)*jaw;
    return {x,y,z:z+chin,ax};
  };
  const lids:number[][]=[], jawWeights:number[][]=[],brows:number[][]=[];
  const W=detailed?118:54,H=detailed?123:53;
  const sides:number[]=[];
  const lipRow=Math.round((mouth-top)/ht*H);
  const skin=grid(W,H,(u,v0)=>{
    // Spend loops at the front of the head. Five rows turn from the upper lip
    // into the mouth and back out to the lower lip instead of stretching the
    // whole chin when a vowel opens.
    const ray=tau*(u-.5),a=ray-(detailed?.47:.34)*sin(ray);
    const row=Math.round(v0*H),idx=row*(W+1)+Math.round(u*W),edge=row-lipRow;
    const x0=half*sin(a)*.848;
    const f=smoothstep(cos(a),.05,.53);
    const outline=mouth+(id===1?1:1.6)-(id===2?2.2:7.1)*Math.min(1,(x0/.031)**2);
    const align=detailed?f*(1-smoothstep(abs(x0),.032,.049))*(1-smoothstep(abs(edge),2,10)):0;
    const ring=outline+edge*(abs(edge)<=2?.785:(ht/H-3.84/abs(edge)));
    const v=lerp(v0,(ring-top)/ht,align);
    const {x,y,z,ax}=point(a,v);
    const py=top+ht*v,px=cx+x/half*width;
    const socket=(ax-half*sep/width)/.0207,dy=py-eye;
    const bridge=.0123*gauss(x/.0108)*gauss((py-nose+27)/46);
    const nostril=.0082*gauss((ax-.012)/.0064)*gauss((py-nose-6)/11);
    const tip=.012*gauss(x/.0115)*gauss((py-nose)/15);
    const septum=.0046*gauss(x/.005)*gauss((py-nose-9)/9);
    const smileLine=.0012*gauss((ax-.019-.000346*(py-nose))/.0039)*gauss((py-mouth+25)/26);
    const lipLine=py-outline;
    const bow=.7+gauss((ax-.006)/.0057)*.46;
    const widthAtLip=1-smoothstep(ax,.019,.035);
    const lips=widthAtLip*(.0034*bow*gauss((lipLine+5)/6)+.0045*gauss((lipLine-7.3)/7)
      -.0033*gauss(lipLine/1.8)+.0013*gauss((py-mouth)/21));
    const ridge=dy-(ax-half*sep/width)*Math.sign(x)*37;
    const shape=gauss(socket*1.22);
    const upper=ridge+(elder?7.5:10.2)*shape;
    const lower=ridge-(elder?6.2:9.2)*shape;
    const eyes=gauss(socket)*(-.0074*gauss(dy/23)+.0059*gauss((dy+26)/17))
     +gauss(socket*1.18)*(.0049*gauss(ridge/12)+.0024*gauss(upper/4.3)+.0012*gauss(lower/4.8)
     -.0016*gauss((upper+6.5)/4.7));
    const cheeks=(child?.0081:elder?.0055:.0066)*gauss((ax-.042)/.021)*gauss((dy-39)/27);
    const arch=.0016*gauss((py-eye+27)/9)*gauss(socket);
    const relief=f*((bridge+nostril+tip+septum)*(child?.71:1)+lips+eyes+cheeks+arch-smileLine);
    const eyeUv=py-f*dy*gauss(dy/16)*gauss(socket)*(elder?.243:.059);
    if(f>.8&&abs(dy)<33&&abs(socket)<1.19) {
      const blend=1-smoothstep(abs(socket),.55,1.08);
      const edge=(elder?8:11)*blend;
      const height=THREE.MathUtils.clamp(dy,-edge,edge);
      // Collapse both eyelid rims towards a curved common lash line. Keep
      // the iris on the cornea during the blink, not on the advancing lid.
      const fade=1-smoothstep(abs(dy),edge+1,32);
      const shift=(height-edge*.48)*fade*headH/ht;
      lids.push([idx,y,shift,eyeUv,px,gauss(socket*1.9)*gauss(dy/10),z+relief,fade*blend]);
    }
    // Sculpt a relaxed expression from the reference smile. The corners,
    // lower cheeks and brows have separate controls, including asymmetry.
    if(f>.34&&dy< -9&&dy> -61){
      const w=f*gauss((dy+30)/13)*gauss(socket*.87);
      const fold=gauss((ax-.013)/.013);
      brows.push([idx,x,y,z+relief,w,fold,Math.sign(x)]);
    }
    if(py>eye+30&&f>.01){
      const corner=smoothstep(ax,.006,.039)*(1-smoothstep(ax,.035,.052))*gauss((py-mouth+4)/27);
      const cheek=gauss((ax-.038)/.021)*gauss((py-mouth+42)/36);
      const soft=gauss(x/.018)*gauss((py-mouth)/24);
      const lift=(corner*(id===2?.0036:elder?.0051:.00638)+.00171*cheek-.00006*soft)*f;
      const width=.0019*corner*Math.sign(x)*f;
      const flatten=(cheek*.0027+corner*.00078)*f;

      const mouthWidth=(1-smoothstep(ax,.009,.032))*f;
      const crease=mouthWidth*(1-smoothstep(abs(edge),.93,1.92));
      const opened=smoothstep(edge,-1.5,1.5);
      const chinDrop=smoothstep(py-mouth,3,42);
      const motion=lerp(mouthWidth*(opened-.097),.685*(.62+.38*f),chinDrop);
      const pucker=gauss(lipLine/21)*f*(1-smoothstep(ax,.018,.05));
      jawWeights.push([idx,x,y,z+relief,motion,crease,pucker,f*gauss((py-mouth+15)/14),lift,width,flatten]);
    }
    const cheek=smoothstep(cos(a),-.095,.438);
    const jaw=smoothstep(v,.68,.99);
    const back=1-smoothstep(cos(a),-.46,.24);
    const blend=(1-cheek)*(.41+.59*jaw);
    const tx=lerp(px,cx+Math.sign(x)*width*(.65-.14*back),blend);
    const ty=lerp(eyeUv,eye+65+21*cos(a*2),blend*.91);
    const tone=1-.34*back-.23*jaw*(1-cheek);
    sides.push(tone,tone,tone);
    return [x,y,z+relief,tx/1536,1-ty/1024];
  });
  skin.userData.lipRow=lipRow;
  skin.setAttribute('color',new THREE.Float32BufferAttribute(sides,3));
  let open=-1,smileLast=-2,browLast=-2;
  function talk(aperture:number,round:number,warmth:number,attention:number,spread=0){
    if(!aperture&&!open&&abs(smileLast-warmth)<.004&&abs(browLast-attention)<.006)return;
    open=aperture;
    smileLast=warmth;browLast=attention;
    const pos=skin.attributes.position,colour=skin.attributes.color;
    const relax=1-warmth;
    for(const [i,x,y,z,w,fold,sign] of brows){
      const raise=(.0023+.0015*sign)*attention-.0036*fold*Math.max(0,-warmth);
      pos.setXYZ(i,x-.0012*sign*w*Math.max(0,-warmth),y+raise*w,z-.0008*relax*w);
    }
    for(const [i,x,y,z,weight,inner,pucker,smile,lift,width,flatten] of jawWeights){
      const depth=aperture*(weight*.0019+inner*.0056);
      pos.setXYZ(i,x*(1+pucker*(.062*spread-.178*round)) -relax*width,
        y-aperture*(weight*.0126-.00096*smile)-relax*lift,z-depth+.0037*pucker*round-relax*flatten);
      const t=sides[i*3],shade=t*(1-.995*inner*smoothstep(aperture,.02,.244));
      colour.setXYZ(i,shade,shade,shade);
    }
    colour.needsUpdate=pos.needsUpdate=true;
  }
  let prev=0,lastGaze=0;
  function blink(amount:number,gaze=0){
    if(amount===prev&&lastGaze===gaze)return;
    lastGaze=gaze;
    prev=amount;
    const pos=skin.attributes.position,uv=skin.attributes.uv;
    for(const [i,y,shift,py,px,iris,z,blend] of lids){
      pos.setY(i,y+amount*shift);
      pos.setZ(i,z+amount*blend*.00152);
      uv.setXY(i,(px-iris*gaze*4.3)/1536,1-py/1024);
    }
    pos.needsUpdate=uv.needsUpdate=true;
  }
  talk(0,0,0,0);
  skin.computeVertexNormals();
  // The surface of the hairstyle follows a swept part and a tapered hairline.
  // Bundled strands have separate specular ribs, right down to the nape.
  const part=.135*sin(seed*2.31),length=seed%4;
  const line=(a:number)=>{
    const s=abs(a);
    return (elder?.134:child?.22:.198)+.139*smoothstep(s,.27,1.02)+.18*smoothstep(s,.96,1.33)
     +.312*smoothstep(s,1.43,2.01)+.038*smoothstep(s,2.05,2.93)
     +.012*sin(4*a+id)+.007*sin(9*a)+.0021*sin(32*a);
  };
  const pigmentation:number[]=[];
  const hair=grid(detailed?144:84,29,(u,v)=>{
    const longitude=tau*(u-.5),a=longitude+part*(1-v)+sin(longitude)*(1-v)*.32;
    const s=abs(longitude),t=v*line(longitude);
    const {x,y,z}=point(a,min(.885,t));
    const strand=sin(39*longitude+4*v+sin(7*longitude));
    const band=sin(15*longitude-3*v+2*sin(4*longitude));
    const fade=1-smoothstep(v,.84,1);
    const root=sin(Math.PI*min(.5,2.74*t));
    const volume=.006+.0014*length+.0014*band+.00072*strand;
    const fullness=(.001+volume*fade)*root;
    const colour=(.73+.31*band+.174*strand)*(.54+.46*(1-smoothstep(t,.52,.8)));
    pigmentation.push(colour,colour,colour);
    const temple=.0048*gauss((y-(child?.133:.146))/.015)*gauss((z+.002)/.016);
    return [x+sin(a)*(fullness-temple),y+volume*(1-v)*(.52+.48*root),z+cos(a)*fullness-.005*smoothstep(s,2,3),u,1-v];
  });
  hair.setAttribute('color',new THREE.Float32BufferAttribute(pigmentation,3));
  const neck=grid(40,19,(u,v)=>{
    const a=tau*(u-.5),turn=smoothstep(v,.51,.99);
    const r=.0471+(elder?.0021:0)+.0036*turn+.012*(1-v)**3;
    const y=.125-.169*v;
    const sternomastoid=.0027*gauss((abs(a)-1.83+v*1.18)/.29);
    const tx=cx+sin(a)*.258*width,ty=chin+13+v*16;
    const back=(1-smoothstep(cos(a),-.81,.33));
    return [(r+sternomastoid)*sin(a),y,(r*1.05+sternomastoid+.009*back*gauss((v-.39)/.29))*cos(a)-.0018+y*.069,tx/1536,1-ty/1024];
  });
  const values:number[]=[];
  for(let i=0;i<neck.attributes.position.count;i++){
    const y=neck.attributes.position.getY(i),tone=.69+.162*gauss((y-.009)/.038);
    values.push(tone,tone,tone);
  }
  neck.setAttribute('color',new THREE.Float32BufferAttribute(values,3));
  return {skin,hair,neck,blink,talk,features:marks[id]};
}
