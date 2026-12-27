import * as T from 'three';

/**
 * A separate open hem for each tà of an áo dài. Strain and bending constraints
 * are solved in the actor's frame, not in the rotating ribcage's frame.
 * Only the top row is stitched. Neighbouring columns can lift independently.
 */
const across=11,down=10,stride=across+1,count=stride*(down+1);
const {hypot,min,max,sin,cos,sqrt}=Math;
const pin=stride*3;
export interface LegPose {
  x:number; hipX:number; kneeY:number; kneeZ:number; ankleY:number; ankleZ:number;
}
export function panelPhysics(mesh:T.BufferGeometry,side:number,actor:T.Group,torso:T.Group,phase:number){
  const attr=mesh.attributes.position;
  const base=new Float32Array(attr.array);
  const pos=new Float32Array(3*count),past=pos.slice(),pattern=pos.slice(),offset=pos.slice();
  const from=new T.Matrix4(),to=new T.Matrix4(),v=new T.Vector3();
  const last=actor.position.clone();
  let yaw=actor.rotation.y,active=false,elapsed=0;
  let vxBody=0,vyBody=0,vzBody=0,omega=0;
  const constraints:number[]=[];
  function seam(a:number,b:number,k:number){
    const length=hypot(pattern[a]-pattern[b],pattern[a+1]-pattern[b+1],pattern[a+2]-pattern[b+2]);
    constraints.push(a,b,length,k);
  }
  for(let j=0;j<=down;j++)for(let i=0;i<=across;i++){
    const a=3*(i+j*stride),n=6*(i+j*(across*2+1));
    for(let d=0;d<3;d++)pattern[a+d]=base[n+d];
    if(i>0)seam(a,a-3,.94);
    if(j>0)seam(a,a-pin,.99);
    if(j>0&&i>0){
      seam(a,a-pin-3,.54);
      seam(a-3,a-pin,.54);
    }
    // Longer links preserve the woven pleats without rigidifying the train.
    if(i>=2)seam(a,a-6,.196);
    if(j>=2)seam(a,a-pin*2,.266);
  }
  const links=new Float32Array(constraints);
  const tether=new Float32Array(count);
  for(let i=stride;i<count;i++){
    const a=i*3,b=a-pin;
    tether[i]=tether[i-stride]+hypot(pattern[a]-pattern[b],pattern[a+1]-pattern[b+1],pattern[a+2]-pattern[b+2]);
  }
  const floor=(x:number,y:number,hip:number,leg:LegPose)=>{
    const drop=hip-y,h=leg.kneeY;
    const v=min(1,max(0,drop/max(.08,hip-leg.ankleY)));
    const centre=leg.hipX+(leg.x-leg.hipX)*v;
    const high=min(1,max(0,1-drop*3.32));
    const atCuff=min(1,max(0,(drop-.48)*3.45));
    const round=min(1,max(0,drop/.074));
    // Elliptic, tapered collision surface, in the same units as the
    // trouser pattern. Leave room for the rolled fabric at the joint.
    const rx=.082+.012*high+.005*atCuff-.015*(1-round);
    const rz=.089+.032*high+.003*atCuff-.026*(1-round);
    const w=1-((x-centre)/rx)**2;
    const rise=drop<.143?(side*(-.005)+(.109-.032*min(1,max(0,(drop-.075)*16)))*sqrt(max(0,1-(x/.145)**2))):-.018;
    if(w<0)return rise;
    const z=y>=h?leg.kneeZ*min(1,max(0,drop/max(.08,hip-h))):
      leg.kneeZ+(leg.ankleZ-leg.kneeZ)*min(1,(h-y)/max(.08,h-leg.ankleY));
    return max(rise,side*z+rz*sqrt(w));
  };
  function relax(hip:number,l:LegPose,r:LegPose){
    for(let n=0;n<links.length;n+=4){
      const a=links[n],b=links[n+1],distance=links[n+2],k=links[n+3];
      if(a<pin&&b<pin)continue;
      const x=pos[a]-pos[b],y=pos[a+1]-pos[b+1],z=pos[a+2]-pos[b+2];
      const norm=sqrt(x*x+y*y+z*z+.000000001);
      const d=k*(1-distance/norm)*(b<pin||a<pin?1:.5);
      if(a>=pin){pos[a]-=x*d;pos[a+1]-=y*d;pos[a+2]-=z*d}
      if(b>=pin){pos[b]+=x*d;pos[b+1]+=y*d;pos[b+2]+=z*d}
    }
    for(let a=pin;a<pos.length;a+=3){
      const b=a%pin;
      const x=pos[a]-pos[b],y=pos[a+1]-pos[b+1],z=pos[a+2]-pos[b+2];
      const d2=x*x+y*y+z*z,limit=tether[a/3]*1.013;
      if(d2>limit*limit){
        const k=limit/sqrt(d2);
        pos[a]=pos[b]+x*k;pos[a+1]=pos[b+1]+y*k;pos[a+2]=pos[b+2]+z*k;
      }
      const X=pos[a],Y=pos[a+1];
      const clear=max(floor(X,Y,hip,l),floor(X,Y,hip,r),.008);
      pos[a+2]=side*max(clear,pos[a+2]*side);
      pos[a+1]=max(.062,pos[a+1]);
    }
  }
  const residual=new Float32Array(base.length);
  // Interpolate only displacement. Small pleats sculpted into the cloth are
  // retained instead of blurring the whole surface down to the solver cage.
  function writeBack(hip:number,left:LegPose,right:LegPose){
    for(let i=0;i<pos.length;i+=3){
      v.fromArray(pos,i).applyMatrix4(to);
      offset[i]=v.x-pattern[i];offset[i+1]=v.y-pattern[i+1];offset[i+2]=v.z-pattern[i+2];
    }
    for(let y=1;y<=2*down;y++)for(let x=0;x<=2*across;x++){
      const a=(y*(across*2+1)+x)*3;
      const i=3*((y>>1)*stride+(x>>1)),j=i+(x%2)*3,p=(y%2)*pin;
      for(let d=0;d<3;d++){
        residual[a+d]=(offset[i+d]+offset[j+d]+offset[i+p+d]+offset[j+p+d])*.25;
        attr.array[a+d]=base[a+d]+residual[a+d];
      }
      // Test the fine pleats too. A diagonal knit between two coarse nodes
      // can touch a bent knee while all four simulation corners are clear.
      v.fromArray(attr.array,a).applyMatrix4(from);
      const safe=max(floor(v.x,v.y,hip,left),floor(v.x,v.y,hip,right));
      if(v.z*side<safe){
        v.z=side*safe;v.applyMatrix4(to);attr.setXYZ(a/3,v.x,v.y,v.z);
      }
    }
    attr.needsUpdate=true;
  }
  function situate(n:number){
    for(let i=0;i<n;i+=3){
      v.fromArray(pattern,i).applyMatrix4(from).toArray(pos,i);
    }
  }
  return function drape(dt:number,time:number,hip:number,l:LegPose,r:LegPose,reduced:boolean){
    if(actor.userData.coarsePose){active=false;return;}
    const a=actor.rotation.y;
    const delta=Math.atan2(sin(yaw-a),cos(yaw-a));
    const tx=(last.x-actor.position.x)/actor.scale.x,tz=(last.z-actor.position.z)/actor.scale.z;
    const ty=(last.y-actor.position.y)/actor.scale.y;
    torso.parent!.updateMatrix();torso.updateMatrix();
    from.multiplyMatrices(torso.parent!.matrix,torso.matrix);to.copy(from).invert();
    const reset=!active||reduced||tx*tx+ty*ty+tz*tz>.24||Math.abs(delta)>2.2;
    yaw=a;last.copy(actor.position);
    if(reset){
      active=true;elapsed=0;vxBody=vyBody=vzBody=omega=0;situate(pos.length);
      for(let k=0;k<5;k++)relax(hip,l,r);
      past.set(pos);
    }else{
      // Integrate in the pelvis frame. Only changes in velocity and turn
      // rate drive inertia. Translation at constant speed cannot drag the
      // train out behind the wearer. No walk phase enters the simulation.
      const duration=max(dt,.001);
      const u=-tx/duration,v=-ty/duration,w=-tz/duration,spin=-delta/duration;
      const ax=(vxBody-u)/duration,az=(vzBody-w)/duration;
      const limit=(n:number,b:number)=>max(-b,min(b,n));
      const fx=limit(cos(a)*ax-sin(a)*az,6.8);
      const fz=limit(sin(a)*ax+cos(a)*az,6.8);
      const fy=limit((vyBody-v)/duration,4.1);
      const alpha=limit((omega-spin)/duration,28),omega2=min(7,spin*spin);
      vxBody=u;vyBody=v;vzBody=w;omega=spin;
      situate(pin);
      const fixed=1/60;
      elapsed=min(elapsed+dt,5*fixed);
      const wind=.091*sin(2.03*time+phase)+.065*sin(3.72*time+phase);
      const crosswind=.225*sin(1.14*time+phase+.19*side);
      while(elapsed>=fixed-.000001){
        elapsed-=fixed;
        for(let i=pin;i<pos.length;i+=3){
          const x=pos[i],y=pos[i+1],z=pos[i+2];
          const j=i%pin;
          const vx=x-past[i],vy=y-past[i+1],vz=z-past[i+2];
          const inertia=min(.967,.051/sqrt(.00001+vx*vx+vy*vy+vz*vz));
          const ease=tether[i/3];
          // Soft transverse bend memory keeps the side vents open and
          // allows the train to fall straight down, resting on calf or heel.
          const shift=(pos[j]+(pattern[i]-pattern[j])-x)*5;
          const sx=fx+alpha*z+omega2*x+crosswind*ease+shift;
          const sz=fz-alpha*x+omega2*z+wind-.315*side;
          pos[i]=x+vx*inertia+fixed*fixed*sx;
          pos[i+1]=y+vy*inertia+fixed*fixed*(fy-9.81);
          pos[i+2]=z+vz*inertia+fixed*fixed*sz;
          past[i]=x;past[i+1]=y;past[i+2]=z;
        }
        for(let iteration=0;iteration<3;iteration++)relax(hip,l,r);
      }
      relax(hip,l,r);
    }
    writeBack(hip,l,r);
  };
}

/** Both split panels are sewn into one vertex ring. Only the two vents
 * below that ring stay open. The seam can neither split nor shade as a step. */
export function sew(upper:T.BufferGeometry,panels:T.BufferGeometry[]){
  const position=Array.from(upper.attributes.position.array);
  const uv=Array.from(upper.attributes.uv.array);
  const index=Array.from(upper.index!.array);
  const start=position.length/3-45;
  const parts:[number,T.BufferAttribute|T.InterleavedBufferAttribute][]=[];
  for(const [back,part] of panels.entries()){
    const base=position.length/3;
    const attr=part.attributes.position;
    parts.push([base,attr]);
    // Front runs from 1/4 to 3/4 circumference. Back crosses the UV wrap.
    for(const n of part.index!.array){
      const i=n+(back?33:11);
      index.push(n<23?start+(i>44?i-44:i):base+n-23);
    }
    for(let i=23;i<attr.count;i++){
      position.push(attr.getX(i),attr.getY(i),attr.getZ(i));
      uv.push(part.attributes.uv.getX(i),part.attributes.uv.getY(i));
    }
  }
  const geom=new T.BufferGeometry();
  const cloth=new T.Float32BufferAttribute(position,3).setUsage(T.DynamicDrawUsage);
  geom.setAttribute('position',cloth);
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setIndex(index);
  // Only the two panels and the last connected waist ring change shape.
  // Build the contribution list once, while the indices still describe
  // the cut pattern. Stitched sleeves added later are skinned on the GPU.
  const update=hemNormals(geom,start);
  const refresh=()=>{
    const cloth=geom.attributes.position as T.BufferAttribute;
    for(const [base,source] of parts){
      cloth.array.set(source.array.subarray(23*3),base*3);
    }
    update();
  };
  geom.boundingSphere=new T.Sphere(new T.Vector3(0,-.06,0),.865);
  geom.computeVertexNormals();
  // Supply the undeformed strips to the distant one-draw tailor.
  geom.userData.dressPattern=start;
  refresh();
  return {geom,refresh};
}


/** Restrict normal rebuilding and GPU transfers to the moving part. */
export function hemNormals(geom:T.BufferGeometry,first:number){
  const end=geom.attributes.position.count;
  const ix=geom.index!.array,tri:number[]=[];
  for(let j=0;j<ix.length;j+=3){
    if(ix[j]>=first||ix[j+1]>=first||ix[j+2]>=first)tri.push(3*ix[j],3*ix[j+1],3*ix[j+2]);
  }
  const cells=new Int32Array(tri),begin=3*first,finish=3*end;
  return ()=>{
    const ps=geom.attributes.position as T.BufferAttribute,ns=geom.attributes.normal as T.BufferAttribute;
    const p=ps.array,n=ns.array;
    n.fill(0,begin,finish);
    for(let k=0;k<cells.length;k+=3){
      const a=cells[k],b=cells[k+1],c=cells[k+2];
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const r=p[c]-p[a],s=p[c+1]-p[a+1],t=p[c+2]-p[a+2];
      const nx=y*t-z*s,ny=z*r-x*t,nz=x*s-y*r;
      for(let i=k;i<k+3;i++){
        const j=cells[i];if(j<begin)continue;
        n[j]+=nx;n[j+1]+=ny;n[j+2]+=nz;
      }
    }
    const rows=geom.userData.dressPattern?1:(end-first)/45;
    for(let row=0;row<rows;row++)for(let i=0;i<3;i++){
      const a=begin+135*row+i,b=a+132;
      n[a]=n[b]=n[a]+n[b];
    }
    for(let j=begin;j<finish;j+=3){
      const k=1/Math.sqrt(n[j]*n[j]+n[j+1]*n[j+1]+n[j+2]*n[j+2]||1);
      n[j]*=k;n[j+1]*=k;n[j+2]*=k;
    }
    ps.clearUpdateRanges();ns.clearUpdateRanges();
    ps.addUpdateRange(begin,finish-begin);ns.addUpdateRange(begin,finish-begin);
    ps.needsUpdate=true;ns.needsUpdate=true;
  };
}
