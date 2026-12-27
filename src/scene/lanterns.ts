import type { Sight } from './sight';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import type { TextureLibrary } from './assets';

// Six silk panes, each cut from a complete painted panel. The faceted roof,
// mitred rails, suspension loop, ribs and bound fringe have their own depth.
export function lanternPieces(separateFringe=false){
  const body=new THREE.CylinderGeometry(.336,.259,.635,6,1,true,Math.PI/6).toNonIndexed();
  const uv=body.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,Math.max(0,Math.min(1,uv.getX(i)*6-Math.floor(i/6))));
  const hex=(a:number,b:number,h:number,y:number)=>new THREE.CylinderGeometry(a,b,h,6,1,false,Math.PI/6).translate(0,y,0);
  const beams:THREE.BufferGeometry[]=[hex(.113,.396,.145,.416),hex(.405,.405,.044,.34),
    hex(.308,.308,.047,-.342),hex(.303,.117,.076,-.401),hex(.084,.129,.042,.504),
    new THREE.TorusGeometry(.052,.011,5,14).translate(0,.559,0)];
  const trim:THREE.BufferGeometry[]=[hex(.414,.414,.016,.347),hex(.313,.313,.017,-.354),hex(.138,.138,.018,.49),
    hex(.109,.086,.049,-.462)];
  const strands:THREE.BufferGeometry[]=[],ties:THREE.BufferGeometry[]=[];
  for(let k=0;k<6;k++){
    const a=k*Math.PI/3+Math.PI/6;
    const beam=(r:number,y:number,z:number,w:number,l:number,d:number)=>new THREE.BoxGeometry(w,l,d)
      .rotateX(.121).translate(0,y,r+z).rotateY(a);
    beams.push(beam(.296,0,0,.037,.66,.036));
    trim.push(beam(.296,0,.02,.011,.66,.012));
    for(const y of [-.365,.322]){
      trim.push(new THREE.CylinderGeometry(.021,.015,.088,6).translate(0,y,y<0?.297:.371).rotateY(a));
    }
    const f=new THREE.CylinderGeometry(.007,.013,.228+.023*(k%2),5);
    strands.push(f.rotateX(-.121).translate(0,-.662,.036).rotateY(a));
    (separateFringe?ties:strands).push(new THREE.CylinderGeometry(.005,.009,.14,5).translate(0,-.451,.269).rotateY(a));
  }
  trim.push(new THREE.SphereGeometry(.048,10,6).translate(0,-.531,0));
  beams.push(new THREE.CylinderGeometry(.01,.01,.079,6).translate(0,-.491,0));
  const parts=[body,mergeGeometries(beams),mergeGeometries(trim),mergeGeometries(strands)];
  if(separateFringe)parts.push(mergeGeometries(ties));
  return parts;
}

export type LanternColor = 'red' | 'orange' | 'gold';

export interface LanternOptions {
  scale?: number;
  color?: LanternColor;
  glow?: boolean;
  tassel?: boolean;
}

interface LanternRecord {
  node: THREE.Object3D;
  held: boolean;
  halo: number;
  position: THREE.Vector3;
  scale: number;
  color: LanternColor;
  glow: boolean;
  tassel: boolean;
}

// Steady response of a damped pendulum to a travelling gust. Different
// lengths change phase as well as amplitude. Evaluate directly when a lamp
// re-enters the view instead of catching up thousands of solver steps.
function suspension({position:p,scale,node}:LanternRecord){
  const length=.615*scale+(node.userData.treeLantern ? .413 : .061);
  const stiffness=9.81/length;
  const wave=(rate:number,amplitude:number,phase:number)=>{
    const real=stiffness-rate*rate,imag=.63*Math.sqrt(stiffness)*rate;
    const gain=stiffness*amplitude/Math.hypot(real,imag);
    const lag=phase-Math.atan2(imag,real);
    return (t:number)=>gain*Math.sin(t*rate+lag);
  };
  const x=wave(1.67,.083,.394*p.x-.48*p.z+.128*p.y);
  const z=wave(1.024,.052,.315*p.z+.195*p.x-.16*p.y+1.28);
  const gust=wave(2.762,.024,p.x*.727+p.z*.511+p.y*.866);
  return {x,z,gust};
}

/**
 * Collects hanging points while the village is assembled, then builds a handful
 * of instanced meshes plus a single additive point cloud for every lantern halo.
 */
export class LanternSystem {
  private readonly anchors: { node: THREE.Object3D; options: Required<LanternOptions> }[] = [];
  private readonly group = new THREE.Group();
  private built = false;
  private time=0;
  private view?:Sight;
  private readonly animate: Array<(time: number) => void> = [];
  update(time: number): void {
    this.time=time;
    if(!this.view)for(const apply of this.animate)apply(time);
  }

  constructor(private readonly textures: TextureLibrary, private readonly silkMap:THREE.Texture) {}

  /** `node` must already be attached to its parent; its local origin is the hanging point. */
  add(node: THREE.Object3D, options: LanternOptions = {}): void {
    this.anchors.push({
      node,
      options: {
        scale: options.scale ?? 0.7,
        color: options.color ?? 'red',
        glow: options.glow ?? true,
        tassel: options.tassel ?? true,
      },
    });
  }

  anchorAt(parent: THREE.Object3D, x: number, y: number, z: number, options: LanternOptions = {}): THREE.Object3D {
    const anchor = new THREE.Object3D();
    anchor.position.set(x, y, z);
    parent.add(anchor);
    this.add(anchor, options);
    return anchor;
  }

  build(scene: THREE.Scene): void {
    if (this.built) return;
    this.built = true;
    scene.updateMatrixWorld(true);
    const records: LanternRecord[] = this.anchors.map(({ node, options }) => {
      const world = new THREE.Vector3();
      node.getWorldPosition(world);
      return { node, held: !!node.userData.held, halo: -1, position: world, ...options };
    });

    const [bodyGeometry,frameGeometry,trimGeometry,tasselGeometry]=lanternPieces();
    const wood=new THREE.MeshStandardMaterial({color:'#451917',roughness:.51,emissive:'#210d09'});
    const dummy = new THREE.Object3D();
    const capShape=mergeGeometries([
      new THREE.CylinderGeometry(.107,.41,.16,6,1,false,Math.PI/6).translate(0,.415,0),
      new THREE.CylinderGeometry(.313,.128,.103,6,1,false,Math.PI/6).translate(0,-.368,0),
      new THREE.CylinderGeometry(.055,.025,.214,4).translate(0,-.518,0)
    ]);
    this.group.name='Đèn lồng';
    this.group.userData.lod=(_eye:THREE.Vector3,_scale:number,view:Sight)=>{
      this.view=view;
      for(const apply of this.animate)apply(this.time);
    };
    const tasselMaterial = new THREE.MeshStandardMaterial({
      color: '#d24a26',
      emissive: '#b72a14',
      emissiveIntensity: 0.35,
      roughness: 0.8,
    });
    const beadMaterial = new THREE.MeshStandardMaterial({
      color: '#ffd36d',
      emissive: '#a56318',
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.6,
    });

    for (const color of ['red', 'orange', 'gold'] as LanternColor[]) {
      const subset = records.filter((record) => record.color === color);
      if (subset.length === 0) continue;
      const hue=color==='red'?'#ff4929':color==='gold'?'#ffe08a':'#ff9339';
      const silk=new THREE.MeshStandardMaterial({map:this.silkMap,color:hue,emissiveMap:this.silkMap,
        emissive:hue,emissiveIntensity:1.55,roughness:.74,side:THREE.DoubleSide});
      const bodies=new THREE.InstancedMesh(bodyGeometry,silk,subset.length);
      const frame=new THREE.InstancedMesh(frameGeometry,wood,subset.length);
      const trim=new THREE.InstancedMesh(trimGeometry,beadMaterial,subset.length);
      const tassels=new THREE.InstancedMesh(tasselGeometry,tasselMaterial,subset.length);
      bodies.name='silk-'+color;
      const farCap=new THREE.InstancedMesh(capShape,wood,subset.length);
      const parts=[bodies,frame,trim,tassels,farCap];
      for (const part of parts) {
        part.frustumCulled = false;
        part.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      }
      const pendulums=subset.map(suspension);
      const axis=new THREE.Vector3();
      // Brass, pane, knot, shade and halo use the same transformed hanger.
      // A hand lantern is supported from below on its pole and stays vertical.
      this.animate.push(time => {
        for(const part of parts)part.count=0;
        let running=0,peak=0;
        subset.forEach((record, i) => {
          const {position,scale,held}=record;
          if(held)record.node.getWorldPosition(position);
          if(this.view&&!this.view.sees(position,1.52*scale)){
            if(haloPosition&&record.halo>=0)haloPosition.setXYZ(record.halo,position.x,position.y-.615*scale,position.z);
            return;
          }
          const wind=pendulums[i],gust=held?0:wind.gust(time);
          const pitch=held?0:wind.z(time)+.51*gust,tilt=held?0:wind.x(time)+gust;
          dummy.rotation.set(pitch,held?0:gust*1.86,tilt,'ZXY');
          axis.set(0,1,0).applyQuaternion(dummy.quaternion);
          dummy.position.copy(position).addScaledVector(axis,-.615*scale);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          bodies.setMatrixAt(bodies.count++,dummy.matrix);
          if(held||!this.view||this.view.density(position,scale*.72)*(.009+.022*scale)>1){
            frame.setMatrixAt(frame.count++,dummy.matrix);
            trim.setMatrixAt(trim.count++,dummy.matrix);
            if(record.tassel)tassels.setMatrixAt(tassels.count++,dummy.matrix);
          }else farCap.setMatrixAt(farCap.count++,dummy.matrix);
          if(!held){running++;peak=Math.max(peak,Math.abs(pitch),Math.abs(tilt))}
          if(haloPosition&&record.halo>=0)haloPosition.setXYZ(record.halo,dummy.position.x,dummy.position.y,dummy.position.z);
        });
        bodies.userData.suspended=running;
        bodies.userData.tilt=peak;
        for(const part of parts){
          part.visible=part.count>0;
          if(part.visible){
            const matrix=part.instanceMatrix;
            matrix.clearUpdateRanges();
            matrix.addUpdateRange(0,16*part.count);
            matrix.needsUpdate=true;
          }
        }
        if(haloPosition)haloPosition.needsUpdate=true;
      });
      this.group.add(...parts);
    }

    let haloPosition: THREE.BufferAttribute | undefined;
    const glowPositions: number[] = [];
    const glowColors: number[] = [];
    for (const record of records) {
      if (!record.glow) continue;
      record.halo = glowPositions.length / 3;
      glowPositions.push(record.position.x, record.position.y - 0.5 * record.scale, record.position.z);
      if (record.color === 'red') glowColors.push(1.0, 0.27, 0.09);
      else if (record.color === 'orange') glowColors.push(1.0, 0.43, 0.13);
      else glowColors.push(1.0, 0.68, 0.25);
    }
    if (glowPositions.length > 0) {
      const geometry = new THREE.BufferGeometry();
      haloPosition = new THREE.Float32BufferAttribute(glowPositions, 3);
      geometry.setAttribute('position', haloPosition);
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(glowColors, 3));
      const material = new THREE.PointsMaterial({
        map: this.textures.glow,
        size: 1.67,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.17,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const halos = new THREE.Points(geometry, material);
      halos.name='Vầng sáng';
      halos.frustumCulled = false;
      halos.renderOrder = 4;
      this.group.add(halos);
    }

    this.update(0);
    scene.add(this.group);
  }

  /** Rendered halo points are kept for optional quality tweaks. */
  get object(): THREE.Group {
    return this.group;
  }
}
