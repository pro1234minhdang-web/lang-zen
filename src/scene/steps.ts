import type { Group } from 'three';

// Heel strikes are measured in travelled metres. Keep the support foot
// planted in world space even if a curved path turns under the pelvis.
export type Plant={side:number;x:number;z:number;y:number;roll:number;tilt:number;turn:number;stance:boolean};
const {sin,cos,min,max,atan2,atan,PI}=Math;
const clamp=(v:number,l:number,h:number)=>max(l,min(v,h));
const wrap=(v:number)=>atan2(sin(v),cos(v));
export function footsteps(actor:Group,width:number,child:boolean,elder:boolean,phase:number){
  let previous=actor.rotation.y,turning=0,shorten=1,lead=0;
  let ox=actor.position.x,oz=actor.position.z;
  function foot(side:number){
    const data:Plant={side,x:side*width,z:0,y:.055,roll:0,tilt:0,turn:0,stance:false};
    let lock=false,px=0,pz=0,angle=0,held=false;
    let sx=Infinity,sz=0,sa=0,savedSlope=0,savedLevel=0;
    return (cycle:number,move:number,reduced:boolean)=>{
      const {x,z,y}=actor.position,scale=actor.scale.x;
      const u=((cycle+(side<0?.5:0))%1+1)%1;
      const direction=actor.rotation.y,c=cos(direction),s=sin(direction);
      const stance=.519,f=(u-stance)/(1-stance),support=f<=0;
      const stride=support?stance*.5-u:-stance*.5+f*f*(3-2*f)-(1-stance)*f;
      const height=support?0:sin(PI*f)**1.36;
      const spin=turning*(1-move),weight=max(move,spin);
      const step=height*((elder?.079:child?.093:.094)*move+.054*spin);
      // Land in the direction of actual travel, including a sidestep.
      let tx=side*(width+.027*turning+.006*move*height)+lead*stride*move;
      let tz=stride*shorten*move+side*(1-move)*.021*cos(phase);
      let yaw=.062*side;
      // During support the whole sole stays put. Keep the residual from
      // the last planted pose and blend it out only after lifting the foot.
      if(reduced||weight<.045)lock=false;
      if(support&&!lock&&weight>.21&&!reduced){
        // A first landing after a stop must anticipate the next half
        // step even though the upper body is still gathering momentum.
        if(move>.17)tz+=stride*shorten*(1-move)*.86;
        px=x+scale*(tx*c+tz*s);pz=z+scale*(tz*c-tx*s);angle=direction+yaw;lock=true;
      }
      if(lock){
        const dx=(px-x)/scale,dz=(pz-z)/scale;
        const localX=dx*c-dz*s,localZ=dx*s+dz*c;
        const u=clamp(f/.51,0,1);
        const w=(1-u*u*(3-2*u))*clamp((weight-.045)/.24,0,1);
        tx+=(side*clamp(side*localX,.013,.286)-tx)*w;
        tz+=(clamp(localZ,-.385,.385)-tz)*w;
        yaw+=clamp(wrap(angle-direction-yaw),-.514,.514)*w;
        if(u>=1)lock=false;
      }
      // Test the two ends of the sole on the bridge and on the mountain
      // stairs. A planted heel must not put the toe inside a sloping board.
      const floor=actor.userData.soleLevel as ((x:number,z:number)=>number)|undefined;
      const xa=x+scale*(tx*c+tz*s),za=z+scale*(tz*c-tx*s);
      const front=sin(direction+yaw)*scale,along=cos(direction+yaw)*scale;
      let grade=actor.userData.grade??0,terrain=grade*tz;
      if(floor){
        // Sample the actual local surface for each shoe. Reuse fixed
        // contacts when a walker pauses or the camera turns away.
        const planted=lock&&support&&weight>.34;
        if(Math.abs(sx-xa)+Math.abs(sz-za)>.001||(!(planted&&held)&&Math.abs(sa-direction-yaw)>.002)){
          sx=xa;sz=za;sa=direction+yaw;
          const at=(dist:number)=>floor(xa+dist*front,za+dist*along);
          const heel=at(-.048),toe=at(.133),centre=at(0);
          savedSlope=clamp((toe-heel)/(.181*scale),-.71,.71);
          savedLevel=max(heel+savedSlope*.048*scale,toe-savedSlope*.133*scale,centre);
        }
        held=planted;
        grade=savedSlope;
        terrain=clamp((savedLevel-y)/scale,-.192,.204);
      }
      // Pitch about the planted sole, not the ankle. Otherwise the
      // foot creeps forward by up to 3 cm when the deck steepens.
      const rise=.055/sqrt1(grade),offset=rise*grade;
      data.x=tx-offset*sin(yaw);data.z=tz-offset*cos(yaw);data.roll=.24*height*cos(PI*f)*move;data.turn=yaw;
      data.y=rise+terrain+step;
      data.tilt=-atan(grade);data.stance=support&&move>.7;
      return data;
    };
  }
  const left=foot(-1),right=foot(1);
  return (angle:number,move:number,dt:number,reduced:boolean)=>{
    const delta=wrap(actor.rotation.y-previous);
    previous=actor.rotation.y;
    turning+=(min(1,Math.abs(delta)/max(.001,dt)*.72)-turning)*(1-Math.exp(-dt*12));
    if(reduced)turning=0;
    const dx=actor.position.x-ox,dz=actor.position.z-oz;
    const s=sin(actor.rotation.y),c=cos(actor.rotation.y);
    const travel=Math.hypot(dx,dz)+.314*Math.abs(delta)*actor.scale.x;
    const front=travel>1e-5?clamp((dx*s+dz*c)/travel,-.47,1):1;
    const across=travel>1e-5?clamp((dx*c-dz*s)/travel,-.151,.151):0;
    const w=reduced||dt<=0?1:1-Math.exp(-dt*13);
    shorten+=(front-shorten)*w;
    lead+=(across-lead)*w;
    ox=actor.position.x;oz=actor.position.z;
    const t=angle/(2*PI);
    const a=left(t,move,reduced),b=right(t,move,reduced);
    const reach=(f:Plant)=>f.y+Math.sqrt(max(.025,.809**2-(f.x-width*f.side)**2-f.z*f.z));
    return {a,b,limit:min(reach(a),reach(b)),spin:turning};
  };
}
function sqrt1(v:number){return Math.sqrt(1+v*v)}
