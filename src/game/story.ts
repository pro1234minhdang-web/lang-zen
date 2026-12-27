import {handoff,servicePoint} from '../scene/sip';
import { reachable } from './sight';
import { phrases,perform } from './phrasing';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import service from '../scene/celadon.glb?inline';
import { rooms,roomId } from '../rooms';
import { local,relative } from '../plan';
import { spring } from '../foothills';
import { supportSaucer } from '../scene/hands';
import { textile } from '../scene/tailor';
import './story.css';

export type Host='baTu'|'ongBay'|'coUt';
export type Work='pottery'|'tea'|'water'|'memory';
export interface Story {
  cup:boolean;water:boolean;brewed:boolean;gift:'baTu'|'ongBay'|null;delivered:boolean;following:boolean;seen:boolean;
}
export function restore(data?:Partial<Story>):Story{
  const cup=data?.cup===true,water=data?.water===true;
  const brewed=cup&&water&&data?.brewed===true;
  const gift=data?.gift==='baTu'||data?.gift==='ongBay'?data.gift:null;
  const delivered=!!gift&&brewed&&data?.delivered===true;
  return {cup,water,brewed,gift,delivered,following:!delivered&&data?.following===true,seen:data?.seen===true};
}
export function objective(s:Story){
  if(s.delivered)return s.gift==='baTu'?'Bà Tư giữ chén ngọc bên gốc mai.':'Ông Bảy đón năm mới bên cầu với chén trà thơm.';
  if(!s.cup)return 'Ghé Gốm Làng Zen. Vào trong, đến gần bàn xoay.';
  if(!s.water)return 'Đến Suối Trúc, hứng nước ở máng tre.';
  if(!s.brewed)return 'Qua cầu, vào Trà chiều và rót trà ở bàn thấp.';
  if(!s.gift)return 'Chọn người nhận ở bàn trà trong quán Trà chiều.';
  return s.gift==='baTu'?'Mời Bà Tư uống trà ở sân mai.':'Mời Ông Bảy uống trà bên cầu.';
}
export function destination(s:Story) {
  return !s.cup?'gom':!s.water?'spring':!s.brewed||!s.gift?'trachieu':s.gift==='baTu'?'sanmai':'quay';
}
export const serviceReady=new GLTFLoader().loadAsync(service);

// Bind interactions to real work surfaces in each room's local coordinates.
// An exterior visitor cannot reach a workstation through the door or wall.
export function station(eye:THREE.Vector3,fwd:THREE.Vector3,s:Story){
  function offer(x:number,z:number,id:Work,label:string,verb:string,range:number){
    const dx=x-eye.x,dz=z-eye.z,d=Math.hypot(dx,dz);
    if(d>range||dx*fwd.x+dz*fwd.z<.29*d)return null;
    const height=id==='water'?eye.y-.51:id==='memory'?.703:.957;
    if(!reachable(eye,x,height,z))return null;
    return {kind:'work' as const,id,label,verb};
  }
  if(eye.x>40&&eye.z>7.1)return offer(spring.x,6.75,'water','Suối Trúc',s.water?'Xem bình nước':'Hứng nước suối',3.25);
  for(const h of rooms){
    const [u,v]=relative(h,eye.x,eye.z);
    if(Math.abs(u)>h.width*.5-.13||Math.abs(v)>h.depth*.5-.12)continue;
    switch(roomId(h)){
      case 'gom':return offer(...local(h,-.42,-.82),'pottery','Bàn xoay',s.cup?'Ngắm chén · Nặn lại':'Nặn chén men ngọc',2.99);
      case 'trachieu':return offer(...local(h,.19,-.88),'tea','Bàn trà sen',s.brewed?'Chọn lời chúc · Rót lại':'Pha trà sen',3);
      case 'nepxua':return offer(...local(h,1.34,-h.depth*.5+.71),'memory','Rương gỗ','Mở rương kỷ niệm',3.34);
    }
  }
  return null;
}

// The camera stays on the player's side of every wall. A lens change and
// eased pan compose the face above the conversation panel without moving
// through furniture, roofs or the villager. No dialogue advances on a timer.
export class Conversation {
  private home: {rotation:THREE.Quaternion;fov:number}|null=null;
  private elapsed=0;
  private subject?:THREE.Group;
  private target=new THREE.Vector3();
  private look=new THREE.PerspectiveCamera();
  private mixer?:THREE.AnimationMixer;
  private clip?:THREE.AnimationAction;
  private offering=new THREE.Group();
  private serving=false;
  private place=new THREE.Vector3();
  private direction=new THREE.Quaternion();
  private local=new THREE.Quaternion();
  private hostCup?:THREE.Object3D;
  private offered:THREE.Object3D[]=[];
  private phrase:ReturnType<typeof phrases>=[];
  private lineTime=0;
  private offerTime=0;
  private readonly landscape=matchMedia('(max-height: 540px) and (min-aspect-ratio: 13/10)');
  constructor(private camera:THREE.PerspectiveCamera){
    this.offering.name='Celadon service';
    this.offering.visible=false;
    supportSaucer(this.offering,new THREE.MeshStandardMaterial({name:'Offering sleeve',map:textile,color:'#b03231',roughness:.73}));
    camera.add(this.offering);
    void serviceReady.then(({scene,animations})=>{
      this.offering.add(scene);
      this.offered=['LotusCup','Tea'].map(name=>scene.getObjectByName(name)!);
      this.offering.children.unshift(this.offering.children.pop()!);
      this.mixer=new THREE.AnimationMixer(scene);
      this.clip=this.mixer.clipAction(animations[0]);
      this.clip.setLoop(THREE.LoopOnce,1);this.clip.clampWhenFinished=true;
      this.offering.userData.clip=animations[0].name;
    });
  }
  begin(person:THREE.Group){
    this.home={rotation:this.camera.quaternion.clone(),fov:this.camera.fov};
    this.subject=person;this.elapsed=0;
    person.userData.engaged=true;person.userData.speaking=true;
    this.target.copy(person.position);this.target.y+=person.scale.y*1.53;
  }
  // A line is broken into Vietnamese syllables. Punctuation makes a real
  // rest. The reader advances the scene and can dwell on a silent face.
  say(text:string,mood:'listening'|'focused'|'friendly'|'delighted'){
    if(!this.subject)return;
    this.lineTime=0;this.phrase=[];
    const data=this.subject.userData;
    data.mood=mood;
    this.phrase=phrases(text,data.cast);
    // Open a breath between syllables rather than talking into the cup.
    if(this.serving)for(const beat of this.phrase)if(beat.start>2.81)beat.start+=1.57;
    data.stress=0;
    data.spreadLip=0;
    data.aperture=0;
    data.roundness=0;
    data.skipGesture=false;
  }
  showCup(){
    this.serving=true;this.offerTime=0;this.offering.visible=true;
    if(this.subject){
      this.subject.userData.accepting=true;
      this.hostCup=this.subject.getObjectByName('Chén trà');
      if(this.hostCup){
        this.hostCup.visible=false;
        if(!this.hostCup.children.length)for(const part of this.offered){
          const obj=part.clone();
          obj.visible=true;this.hostCup.add(obj);
        }
      }
    }
    for(const object of this.offered)object.visible=true;
    this.clip?.reset().play();
  }
  skip(){
    this.elapsed=4;this.phrase=[];
    if(this.subject){
      const data=this.subject.userData;
      data.skipGesture=true;
      perform(data,[],0,0,true);
    }
    if(this.serving){this.offerTime=5;this.mixer?.setTime(4);}
  }
  update(dt:number,calmCamera:boolean,reduced:boolean){
    if(!this.home)return;
    this.elapsed+=dt;
    this.lineTime+=dt;
    const data=this.subject!.userData;
    const drinking=this.serving&&this.offerTime>3.135&&this.offerTime<4.294;
    perform(data,this.phrase,this.lineTime,dt,reduced||drinking);
    const cam=this.camera,p=this.target;
    // Keep the eye line steady. An off-centre frustum frames the actors on
    // short screens without swinging the lens through a wall or the table.
    const side=this.landscape.matches,portrait=cam.aspect<.84;
    const scaleY=this.subject!.scale.y;
    p.y=this.subject!.position.y+scaleY*(this.subject!.userData.cast===0?1.495:1.52);
    const d=Math.max(.31,p.distanceTo(cam.position));
    const t=calmCamera||reduced?1:THREE.MathUtils.smoothstep(this.elapsed,0,.88);
    const radius=scaleY*(side?.59:portrait?.68:.505);
    const fov=THREE.MathUtils.clamp(2*Math.atan(radius/d)*180/Math.PI,16,88);
    this.look.position.copy(cam.position);this.look.lookAt(p);
    cam.quaternion.copy(this.home.rotation).slerp(this.look.quaternion,t);
    cam.fov=THREE.MathUtils.lerp(this.home.fov,fov,t);
    const dx=side?.251*t:0,dy=t*(side?.109:portrait?.26:.207);
    cam.setViewOffset(cam.aspect,1,dx*cam.aspect,dy,cam.aspect,1);
    if(this.serving){
      this.offerTime+=dt;
      const time=this.offerTime;
      data.teaTime=reduced||!this.hostCup?-1:time;
      const given=time>=handoff&&!reduced&&!!this.hostCup;
      this.offering.visible=!given||time<2.54;
      for(const part of this.offered)part.visible=!given;
      const depth=Math.min(.49,d*.54),scale=Math.tan(cam.fov*Math.PI/360)*depth;
      const rise=reduced?1:THREE.MathUtils.smoothstep(time,0,.69);
      this.offering.position.set(-scale*Math.min(.505,cam.aspect*.44),scale*(-1.32+rise*(side?.78:portrait?.96:.911)),-depth);
      this.offering.rotation.set(.34,0,0);
      this.offering.scale.setScalar(scale*Math.min(2.63,cam.aspect*3.12));
      if(!reduced&&this.hostCup&&time>1.05&&time<2.54){
        // Carry the saucer to the same space as the receiving hand.
        // Withdraw the player's empty saucer while the guest lifts the cup.
        const g=this.subject!,chest=g.getObjectByName('ribcage')!;
        const arrive=THREE.MathUtils.smoothstep(time,1.05,handoff);
        const leave=THREE.MathUtils.smoothstep(time,handoff,2.54);
        chest.localToWorld(this.place.copy(servicePoint));
        cam.worldToLocal(this.place);
        this.place.y-=leave*.95;
        this.place.z+=leave*Math.min(.26,.23*d);
        this.offering.position.lerp(this.place,arrive);
        this.local.copy(cam.quaternion).invert().multiply(chest.getWorldQuaternion(this.direction));
        this.offering.quaternion.slerp(this.local,arrive);
        this.offering.scale.lerp(chest.getWorldScale(this.place),arrive);
      }
      this.mixer?.update(reduced?4:dt);
      const lid=this.offering.getObjectByName('Cover');
      if(lid&&!reduced&&time<2.55)lid.position.x-=.127*THREE.MathUtils.smoothstep(time,.77,1.61);
    }
  }
  end(){
    if(this.home){
      this.camera.quaternion.copy(this.home.rotation);this.camera.fov=this.home.fov;this.camera.clearViewOffset();
      this.home=null;
    }
    if(this.subject){
      const d=this.subject.userData;
      d.accepting=d.speaking=d.engaged=false;d.skipGesture=true;d.teaTime=-1;
      if(this.hostCup)this.hostCup.visible=false;
      this.hostCup=undefined;
      for(const part of this.offered)part.visible=true;
      perform(d,[],0,0,true);
    }
    this.phrase=[];this.lineTime=0;
    this.subject=undefined;this.serving=false;this.offering.visible=false;this.mixer?.stopAllAction();
  }
  isTalking(person:THREE.Group){return person===this.subject}
}