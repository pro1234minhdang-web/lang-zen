import * as THREE from 'three';

/**
 * Free-fly camera for Làng Zen.
 *
 * A collision-free sight-seeing camera: drag to look around, WASD (or arrows)
 * to glide, Q/E to descend/rise, Shift to boost and the wheel to change cruise
 * speed. No pointer lock is required, so it also works on touch (one-finger
 * drag looks around) and in embedded previews. The tour camera's position,
 * orientation and field of view are saved on enter and restored on exit.
 */

export interface FreeCamOptions {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
}

const FLIGHT_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space',
]);

const MIN_SPEED = 1.5;
const MAX_SPEED = 42;
const MIN_Y = 0.45;
const MAX_Y = 85;
const LIMIT = 135;

export class FreeCam {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement;
  private active = false;

  private readonly savedPos = new THREE.Vector3();
  private readonly savedQuat = new THREE.Quaternion();
  private savedFov = 48;

  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private yaw = 0;
  private pitch = 0;
  private readonly keys = new Set<string>();
  private readonly fingers = new Map<number, string>();
  private readonly bindings = new AbortController();
  private readonly velocity = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly UP = new THREE.Vector3(0, 1, 0);

  private dragging = false;
  private pointerId = -1;
  private lastX = 0;
  private lastY = 0;

  private _speed = 7;

  constructor(options: FreeCamOptions) {
    this.camera = options.camera;
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-flight]')) {
      const signal = this.bindings.signal;
      button.addEventListener('pointerdown', event => {
        if (!this.active) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.fingers.set(event.pointerId, button.dataset.flight!);
      }, { signal });
      const release = (event: PointerEvent) => { this.fingers.delete(event.pointerId); };
      button.addEventListener('pointerup', release, { signal });
      button.addEventListener('pointercancel', release, { signal });
      button.addEventListener('lostpointercapture', release, { signal });
    }
    this.canvas = options.canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
  }

  get isActive(): boolean {
    return this.active;
  }

  get speed(): number {
    return this._speed;
  }

  enter(): void {
    if (this.active) return;
    this.active = true;
    this.keys.clear();
    this.fingers.clear();
    this.velocity.set(0, 0, 0);
    this.savedPos.copy(this.camera.position);
    this.savedQuat.copy(this.camera.quaternion);
    this.savedFov = this.camera.fov;
    this.euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = this.euler.y;
    this.pitch = THREE.MathUtils.clamp(this.euler.x, -1.45, 1.45);
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.applyRotation();
    this.canvas.style.cursor = 'crosshair';
  }

  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.keys.clear();
    this.fingers.clear();
    this.velocity.set(0, 0, 0);
    this.releaseDrag();
    this.camera.position.copy(this.savedPos);
    this.camera.quaternion.copy(this.savedQuat);
    this.camera.fov = this.savedFov;
    this.camera.updateProjectionMatrix();
    this.canvas.style.cursor = 'grab';
  }

  dispose(): void {
    if (this.active) this.exit();
    this.bindings.abort();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }

  update(dt: number): void {
    if (!this.active) return;
    const step = Math.min(0.05, Math.max(0, dt));
    const k = this.fingers.size ? new Set([...this.keys, ...this.fingers.values()]) : this.keys;
    const boost = k.has('ShiftLeft') || k.has('ShiftRight') ? 2.8 : 1;

    this.camera.getWorldDirection(this.forward);
    this.right.crossVectors(this.forward, this.UP);
    if (this.right.lengthSq() < 1e-6) this.right.set(1, 0, 0);
    this.right.normalize();

    this.desired.set(0, 0, 0);
    if (k.has('KeyW') || k.has('ArrowUp')) this.desired.add(this.forward);
    if (k.has('KeyS') || k.has('ArrowDown')) this.desired.sub(this.forward);
    if (k.has('KeyD') || k.has('ArrowRight')) this.desired.add(this.right);
    if (k.has('KeyA') || k.has('ArrowLeft')) this.desired.sub(this.right);
    if (k.has('KeyE') || k.has('Space')) this.desired.add(this.UP);
    if (k.has('KeyQ')) this.desired.sub(this.UP);

    if (this.desired.lengthSq() > 0) {
      this.desired.normalize().multiplyScalar(this._speed * boost);
    }
    // Critically-damped glide so starts and stops feel like a camera dolly.
    const response = 1 - Math.exp(-step * 6.5);
    this.velocity.lerp(this.desired, response);
    this.camera.position.addScaledVector(this.velocity, step);
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -LIMIT, LIMIT);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -LIMIT, LIMIT);
    this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, MIN_Y, MAX_Y);
    this.applyRotation();
  }

  private applyRotation(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private releaseDrag(): void {
    if (this.pointerId !== -1 && this.canvas.hasPointerCapture?.(this.pointerId)) {
      try {
        this.canvas.releasePointerCapture(this.pointerId);
      } catch {
        // Pointer may already be gone; ignore.
      }
    }
    this.dragging = false;
    this.pointerId = -1;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (!FLIGHT_CODES.has(event.code)) return;
    event.preventDefault();
    this.keys.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (!this.active) return;
    if (FLIGHT_CODES.has(event.code)) this.keys.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.fingers.clear();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.active || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.dragging = true;
    this.pointerId = event.pointerId;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Capture is best-effort.
    }
    this.canvas.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.active || !this.dragging || event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.lastX;
    const dy = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    const sensitivity = event.pointerType === 'touch' ? 0.0036 : 0.0026;
    this.yaw -= dx * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sensitivity, -1.45, 1.45);
    this.applyRotation();
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    this.releaseDrag();
    if (this.active) this.canvas.style.cursor = 'crosshair';
  };

  private readonly onWheel = (event: WheelEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    const factor = event.deltaY > 0 ? 0.86 : 1.16;
    this._speed = THREE.MathUtils.clamp(this._speed * factor, MIN_SPEED, MAX_SPEED);
  };
}
