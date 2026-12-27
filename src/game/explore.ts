import { inValley,solidTerrain,waterLane } from '../travel';
import type { Seat } from '../cafe';
import { interior } from '../rooms';
import * as THREE from 'three';

export interface RectArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleBlocker {
  x: number;
  z: number;
  radius: number;
}

export interface ExploreConfig {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Union of walkable rectangles on the ground plane. */
  walkable: RectArea[];
  /** Axis-aligned obstacles expanded by the player radius at query time. */
  boxes: RectArea[];
  circles: CircleBlocker[];
  /** Surface or floor directly beneath the walker. */
  heightAt?: (x: number, z: number) => number;
  reducedMotion?: boolean;
  onLockChange?: (locked: boolean) => void;
}

/**
 * First-person walker assembled from the character-camera / character-input
 * patterns: WASD move, drag or pointer-lock look, arrow-key glance, touch
 * joystick input and flat-plane collision with simple sliding.
 */
export class Explorer {
  readonly active = { value: false };
  private readonly config: ExploreConfig;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly keys = new Set<string>();
  private readonly touchMove = { x: 0, z: 0 };
  private yaw = 0;
  private pitch = 0;
  private enabled = true;
  private dragging = false;
  private dragPointerId: number | null = null;
  /** Bumped whenever the lock is released or exploration pauses, so a late
   *  browser grant from an earlier requestLock() knows it is stale. */
  private lockEpoch = 0;
  private lastX = 0;
  private lastY = 0;
  private bobTime = 0;
  private moving = false;
  private reduced = false;
  private activeSpotX = 0;
  private activeSpotZ = 0;
  private rest: {
    seat:Seat, feet:THREE.Vector3, yaw:number, pitch:number, mix:number,
    start:THREE.Vector3, fromYaw:number, fromPitch:number, rising:boolean
  }|null=null;

  get seated(){return this.rest?.seat}

  sit(seat:Seat){
    if(!this.enabled||this.rest)return;
    this.setEnabled(false);this.enabled=true;
    const feet=this.position.clone();
    feet.y=this.heightAt(feet.x,feet.z)+this.eyeHeight;
    this.rest={seat,feet,yaw:this.yaw,pitch:this.pitch,mix:0,
      start:feet.clone(),fromYaw:this.yaw,fromPitch:this.pitch,rising:false};
    this.moving=false;
    if(this.reduced)this.settle(1);
  }

  stand(instant=false){
    const r=this.rest;
    if(!r)return;
    if(!r.rising){
      this.setEnabled(false);this.enabled=true;
      r.mix=0;r.rising=true;
      r.start.copy(this.position);r.fromYaw=this.yaw;r.fromPitch=this.pitch;
    }
    if(this.reduced||instant)this.settle(1);
  }

  private settle(dt:number){
    const r=this.rest!;
    if(r.mix===1)return;
    r.mix=this.reduced?1:Math.min(1,r.mix+dt*2.02);
    const f=r.mix*r.mix*(3-2*r.mix);
    const target=r.rising?r.feet:new THREE.Vector3(r.seat.x,1.629,r.seat.z);
    // Stay high as the visitor comes alongside the armrest. Drop only after
    // clearing it, then reverse the same arc when returning to the aisle.
    this.position.lerpVectors(r.start,target,f);
    this.position.y=THREE.MathUtils.lerp(r.start.y,target.y,r.rising?1-(1-f)**2:f*f);
    const turn=(r.rising?r.yaw:r.seat.yaw)-r.fromYaw;
    this.setFacing(r.fromYaw+f*Math.atan2(Math.sin(turn),Math.cos(turn)),
      THREE.MathUtils.lerp(r.fromPitch,r.rising?r.pitch:-.244,f));
    if(r.mix===1&&r.rising){
      this.setFacing(r.yaw,r.pitch);
      this.rest=null;
    }
  }

  private readonly eyeHeight = 1.68;
  private readonly playerRadius = 0.34;
  private readonly obstacles = new Map<number,CircleBlocker[]>();
  private readonly nearby=(x:number,z:number)=>this.obstacles.get(Math.floor(x/4)+128*Math.floor(z/4));
  private onLockChange?: (locked: boolean) => void;
  private readonly bound = {
    keydown: (event: KeyboardEvent) => this.onKeyDown(event),
    keyup: (event: KeyboardEvent) => this.onKeyUp(event),
    blur: () => this.clearKeys(),
    pointerdown: (event: PointerEvent) => this.onPointerDown(event),
    pointermove: (event: PointerEvent) => this.onPointerMove(event),
    pointerup: (event: PointerEvent) => this.onPointerUp(event),
    pointercancel: (event: PointerEvent) => this.onPointerUp(event),
    lockchange: () => this.onLockChange?.(document.pointerLockElement === this.canvas),
    contextmenu: (event: Event) => {
      if (this.isActive()) event.preventDefault();
    },
  };

  constructor(config: ExploreConfig) {
    this.config = config;
    // Query only the obstacles touching this four-metre cell. Include the
    // largest body/comfort radius used in routing in the spatial index.
    for(const c of config.circles){
      const e=c.radius+.86;
      for(let z=Math.floor((c.z-e)/4);z<=Math.floor((c.z+e)/4);z++)
        for(let x=Math.floor((c.x-e)/4);x<=Math.floor((c.x+e)/4);x++){
          const k=x+128*z,bucket=this.obstacles.get(k)??[];
          bucket.push(c);this.obstacles.set(k,bucket);
        }
    }
    this.camera = config.camera;
    this.canvas = config.canvas;
    this.reduced = config.reducedMotion ?? false;
    this.onLockChange = config.onLockChange;
    window.addEventListener('keydown', this.bound.keydown);
    window.addEventListener('keyup', this.bound.keyup);
    window.addEventListener('blur', this.bound.blur);
    this.canvas.addEventListener('pointerdown', this.bound.pointerdown);
    this.canvas.addEventListener('pointermove', this.bound.pointermove);
    this.canvas.addEventListener('pointerup', this.bound.pointerup);
    this.canvas.addEventListener('pointercancel', this.bound.pointercancel);
    this.canvas.addEventListener('contextmenu', this.bound.contextmenu);
    document.addEventListener('pointerlockchange', this.bound.lockchange);
  }

  private isActive(): boolean {
    return this.active.value;
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  get isMoving(): boolean {
    return this.moving;
  }

  get position(): THREE.Vector3 {
    return this.camera.position;
  }

  get facing(): { yaw: number; pitch: number } {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  enter(spawn: { x: number; z: number; yaw?: number; pitch?: number }): void {
    this.rest=null;
    this.active.value = true;
    this.enabled = true;
    this.yaw = spawn.yaw ?? 0;
    this.pitch = spawn.pitch ?? 0.06;
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.dragging = false;
    this.bobTime = 0;
    this.camera.rotation.order = 'YXZ';
    this.camera.fov = 64;
    this.camera.updateProjectionMatrix();
    this.activeSpotX=spawn.x;this.activeSpotZ=spawn.z;
    this.camera.position.set(spawn.x, this.eyeHeight + this.heightAt(spawn.x, spawn.z), spawn.z);
    this.applyRotation();
  }

  exit(): void {
    this.rest=null;
    this.active.value = false;
    this.enabled = false;
    this.clearKeys();
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.dragging = false;
    this.lockEpoch++;
    this.releaseLock();
    this.onLockChange?.(false);
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) {
      this.clearKeys();
      this.touchMove.x = 0;
      this.touchMove.z = 0;
      this.dragging = false;
      // A dialog, trade or journal pauses the explorer. Release any lock now
      // and invalidate requests still in flight: the browser may grant pointer
      // lock asynchronously, after the modal has already opened.
      this.lockEpoch++;
      this.releaseLock();
    }
  }

  setReducedMotion(value: boolean): void {
    this.reduced = value;
  }

  /** Unit joystick vector: x = strafe right, z = forward. */
  setMoveInput(x: number, z: number): void {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.z = THREE.MathUtils.clamp(z, -1, 1);
  }

  /** Point the eyes at a heading (radians, same convention as facing.yaw). */
  setFacing(yaw: number, pitch?: number): void {
    this.yaw = yaw;
    if (pitch !== undefined) this.pitch = THREE.MathUtils.clamp(pitch, -1.18, 1.18);
    this.applyRotation();
  }

  requestLock(): void {
    if (!this.isActive() || !this.enabled || this.locked || matchMedia('(pointer: coarse)').matches) return;
    const epoch = this.lockEpoch;
    try {
      const request = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (request && typeof request.then === 'function') {
        // Pointer lock is granted asynchronously. If the explorer was paused
        // (dialog/trade/journal opened) or left exploration before the grant
        // landed, hand the pointer straight back instead of leaving the page
        // locked while the cursor is needed for choices.
        request.then(
          () => {
            if (epoch !== this.lockEpoch || !this.enabled || !this.isActive()) this.releaseLock();
          },
          () => undefined,
        );
      }
    } catch {
      // Drag-to-look remains fully usable when pointer lock is unavailable.
    }
  }

  /** Release pointer lock if this canvas holds it; harmless when it does not. */
  releaseLock(): void {
    if (!this.locked) return;
    try {
      document.exitPointerLock();
    } catch {
      // Some embedded browsers reject pointer-lock release; nothing to do.
    }
  }

  clearKeys(): void {
    this.keys.clear();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.isActive() || !this.enabled) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
      this.keys.add(event.code);
      if (event.code.startsWith('Arrow')) event.preventDefault();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private onPointerDown(event: PointerEvent): void {
    if (!this.isActive() || !this.enabled) return;
    if (this.locked) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.dragging = true;
    this.dragPointerId = event.pointerId;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional (synthetic events may not support it).
    }
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.isActive() || !this.enabled) return;
    let dx = 0;
    let dy = 0;
    if (this.locked) {
      dx = event.movementX;
      dy = event.movementY;
    } else if (this.dragging && event.pointerId === this.dragPointerId) {
      dx = event.clientX - this.lastX;
      dy = event.clientY - this.lastY;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
    } else {
      return;
    }
    const sensitivity = event.pointerType === 'touch' ? 0.0042 : 0.0024;
    this.yaw -= dx * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sensitivity, -1.18, 1.18);
    this.applyRotation();
  }

  private onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) return;
    this.dragging = false;
    this.dragPointerId = null;
  }

  private applyRotation(): void {
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private heightAt(x: number, z: number): number {
    return this.config.heightAt?.(x, z) ?? 0;
  }

  private insideWalkable(x: number, z: number): boolean {
    return inValley(x,z)||this.config.walkable.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
  }

  private blocked(x: number, z: number, radius = this.playerRadius): boolean {
    const r = radius;
    if (solidTerrain(x,z,r)||interior(x,z,r).blocked) return true;
    for (const box of this.config.boxes) {
      if (x > box.minX - r && x < box.maxX + r && z > box.minZ - r && z < box.maxZ + r) return true;
    }
    for (const c of this.nearby(x,z)??[]) {
      const dx = x - c.x;
      const dz = z - c.z;
      const reach = c.radius + r;
      if (dx * dx + dz * dz < reach * reach) return true;
    }
    return false;
  }

  private canStand(x: number, z: number): boolean {
    return this.insideWalkable(x, z) && !this.blocked(x, z);
  }

  /**
   * Public clearance query used by the walking route planner. `extra` widens
   * the body footprint so a planned route keeps a small comfort margin from
   * walls and flower beds; the walker itself still moves with its real radius.
   */
  canStandAt(x: number, z: number, extra = 0): boolean {
    return this.insideWalkable(x, z) && !this.blocked(x, z, this.playerRadius + extra);
  }

  update(dt: number): void {
    if (!this.isActive()) return;
    const stepDt = Math.min(dt, 0.05);
    let forward = this.touchMove.z;
    let strafe = this.touchMove.x;
    if (this.enabled) {
      if (this.keys.has('KeyW')) forward += 1;
      if (this.keys.has('KeyS')) forward -= 1;
      if (this.keys.has('KeyD')) strafe += 1;
      if (this.keys.has('KeyA')) strafe -= 1;
      // Arrow keys glance/turn without changing position.
      const turn = (this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0);
      const tilt = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0);
      if (turn !== 0) this.yaw += turn * 1.75 * stepDt;
      if (tilt !== 0) this.pitch = THREE.MathUtils.clamp(this.pitch + tilt * 1.1 * stepDt, -1.18, 1.18);
      this.applyRotation();
    }
    forward = THREE.MathUtils.clamp(forward, -1, 1);
    strafe = THREE.MathUtils.clamp(strafe, -1, 1);
    const length = Math.hypot(strafe, forward);
    this.moving = false;
    if(this.rest){
      if(length>.01&&this.enabled)this.stand();
      if(this.rest)this.settle(stepDt);
      return;
    }
    if (length > 0.01 && this.enabled) {
      if (length > 1) {
        strafe /= length;
        forward /= length;
      }
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = waterLane(this.activeSpotX,this.activeSpotZ)?(sprint?2.57:1.96):(sprint?5.2:3.3);
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      // Camera forward is -Z rotated by yaw; right is +X rotated by yaw.
      const dx = (-sin * forward + cos * strafe) * speed * stepDt;
      const dz = (-cos * forward - sin * strafe) * speed * stepDt;
      const px = this.camera.position.x;
      const pz = this.camera.position.z;
      if (this.canStand(px + dx, pz + dz)) {
        this.activeSpotX = px + dx;
        this.activeSpotZ = pz + dz;
        this.moving = true;
      } else if (this.canStand(px + dx, pz)) {
        this.activeSpotX = px + dx;
        this.activeSpotZ = pz;
        this.moving = true;
      } else if (this.canStand(px, pz + dz)) {
        this.activeSpotX = px;
        this.activeSpotZ = pz + dz;
        this.moving = true;
      } else {
        this.activeSpotX = px;
        this.activeSpotZ = pz;
      }
    } else {
      this.activeSpotX = this.camera.position.x;
      this.activeSpotZ = this.camera.position.z;
    }

    const bob = this.moving && !this.reduced ? Math.sin(this.bobTime + stepDt * 9.4) * 0.032 : 0;
    if (this.moving && !this.reduced) this.bobTime += stepDt * 9.4;
    this.camera.position.x = this.activeSpotX;
    this.camera.position.z = this.activeSpotZ;
    this.camera.position.y = this.eyeHeight + this.heightAt(this.activeSpotX, this.activeSpotZ) + bob;
    this.applyRotation();
  }

  dispose(): void {
    this.exit();
    window.removeEventListener('keydown', this.bound.keydown);
    window.removeEventListener('keyup', this.bound.keyup);
    window.removeEventListener('blur', this.bound.blur);
    this.canvas.removeEventListener('pointerdown', this.bound.pointerdown);
    this.canvas.removeEventListener('pointermove', this.bound.pointermove);
    this.canvas.removeEventListener('pointerup', this.bound.pointerup);
    this.canvas.removeEventListener('pointercancel', this.bound.pointercancel);
    this.canvas.removeEventListener('contextmenu', this.bound.contextmenu);
    document.removeEventListener('pointerlockchange', this.bound.lockchange);
  }
}
