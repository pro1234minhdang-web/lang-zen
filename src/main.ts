import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { rooms } from './rooms';
﻿import './fonts.css';
import { motionPass } from './scene/shutter';
import { waterMirror } from './scene/reflections';
import { scansReady } from './scene/scans';
import { moonlight } from './scene/lookdev';
import { installVisibility } from './scene/visibility';
import { surfaceReady } from './scene/surfaces';
import { packetReady } from './game/packetStage';
import { harvestReady } from './scene/gardenAssets';
import { nurseryReady } from './scene/botany';
import { satchelReady } from './scene/satchel';
import { portraitReady } from './scene/portrait';
import { handsReady,footwearReady } from './scene/hands';
import { diningReady } from './scene/dining';
import { kitReady } from './scene/joinery';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SPOTS, DEFAULT_SPOT, spotById } from './spots';
import type { Spot, SpotId } from './spots';
import { createWorld } from './scene/world';
import type { World } from './scene/world';
import { VillageSound } from './audio';
import { FreeCam } from './game/freecam';
import { RpgGame } from './game/rpg';
import { villageGuide } from './game/guide';
import type { VillageGuide } from './game/guide';
import './game/game.css';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

type PhotoRatio = '16:9' | '4:5' | '1:1';

interface PhotoResult {
  dataUrl: string;
  width: number;
  height: number;
}

interface Travel {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  fromFov: number;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  toFov: number;
  elapsed: number;
  duration: number;
  lift: number;
}

interface LangZenHook {
  readonly ready: boolean;
  readonly activeSpot: SpotId;
  readonly photoMode: boolean;
  readonly reducedMotion: boolean;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly world: World;
  readonly controls: OrbitControls;
  readonly mode: 'tour' | 'freecam' | 'explore';
  readonly freecam: FreeCam;
  readonly rpg: RpgGame;
  readonly spots: readonly Spot[];
  enterExplore(): void;
  exitExplore(): void;
  enterFreeCam(): void;
  exitFreeCam(): void;
  goToSpot(id: SpotId, options?: { instant?: boolean }): void;
  capturePhoto(ratio?: PhotoRatio): PhotoResult;
  getStats(): Record<string, unknown>;
  dispose(): void;
}

declare global {
  interface Window {
    __LANG_ZEN__?: LangZenHook;
  }
}

/* -------------------------------------------------------------------------- */
/*  DOM helpers                                                               */
/* -------------------------------------------------------------------------- */

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Không tìm thấy phần tử #${id}.`);
  return node as T;
}

const stage = byId<HTMLDivElement>('stage');
const canvas = byId<HTMLCanvasElement>('scene');
const hud = byId<HTMLDivElement>('hud');
const storyCard = byId<HTMLElement>('story');
const landmarkIndex = byId<HTMLSpanElement>('landmark-index');
const landmarkKicker = byId<HTMLSpanElement>('landmark-kicker');
const storyTitle = byId<HTMLHeadingElement>('storyTitle');
const landmarkDesc = byId<HTMLParagraphElement>('landmark-desc');
const landmarkMeta = byId<HTMLUListElement>('landmark-meta');
const tour = byId<HTMLElement>('tour');
const tourList = byId<HTMLOListElement>('tour-list');
const hint = byId<HTMLDivElement>('hint');
const cursorTip = byId<HTMLDivElement>('cursor-tip');
const btnSound = byId<HTMLButtonElement>('btn-sound');
const btnGuide = byId<HTMLButtonElement>('btn-guide');
const btnFireworks = byId<HTMLButtonElement>('btn-fireworks');
const btnPhoto = byId<HTMLButtonElement>('btn-photo');
const btnFullscreen = byId<HTMLButtonElement>('btn-fullscreen');
const btnFreecam = byId<HTMLButtonElement>('btn-freecam');
const btnExplore = byId<HTMLButtonElement>('btn-explore');
const btnPrev = byId<HTMLButtonElement>('btn-prev');
const btnNext = byId<HTMLButtonElement>('btn-next');
const photoUI = byId<HTMLDivElement>('photo-ui');
const photoFrame = byId<HTMLDivElement>('photo-frame');
const photoClose = byId<HTMLButtonElement>('photo-close');
const photoControls = byId<HTMLDivElement>('photo-controls');
const photoResult = byId<HTMLDivElement>('photo-result');
const photoPreview = byId<HTMLImageElement>('photo-preview');
const photoDownload = byId<HTMLAnchorElement>('photo-download');
const photoRetake = byId<HTMLButtonElement>('photo-retake');
const photoDone = byId<HTMLButtonElement>('photo-done');
const shutter = byId<HTMLButtonElement>('shutter');
const toast = byId<HTMLDivElement>('toast');
const loading = byId<HTMLDivElement>('loading');
const loadingText = document.getElementById('loading-text');
const errorScreen = byId<HTMLElement>('error');
const errorText = document.getElementById('error-text');
const btnRetry = byId<HTMLButtonElement>('btn-retry');

const ratioButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.ratio-btn'));
const cleanups: (() => void)[] = [];

/* -------------------------------------------------------------------------- */
/*  Runtime flags                                                             */
/* -------------------------------------------------------------------------- */

const params = new URLSearchParams(window.location.search);
const forcedQuality = params.get('quality');
const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
const smallViewport = Math.min(window.innerWidth, window.innerHeight) < 640;
const lowPower =
  forcedQuality === 'low' ||
  (forcedQuality !== 'high' && (coarsePointer || smallViewport || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)));

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motionQuery.matches;

const state = {
  ready: false,
  activeSpot: DEFAULT_SPOT as SpotId,
  transitioning: false,
  photoMode: false,
  photoRatio: '16:9' as PhotoRatio,
  soundOn: false,
  fullscreen: false,
  mode: 'tour' as 'tour' | 'freecam' | 'explore',
};

// The HUD stays inert until the scene is revealed so keyboard users cannot
// tab into controls that are hidden behind the loading veil.
const setHudInert = (inert: boolean): void => {
  (hud as HTMLElement & { inert: boolean }).inert = inert;
};
setHudInert(true);
tour.tabIndex = -1;

/* -------------------------------------------------------------------------- */
/*  Small utilities                                                           */
/* -------------------------------------------------------------------------- */

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const pause = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function setLoadingText(text: string): void {
  if (loadingText) loadingText.textContent = text;
}

let toastTimer = 0;
function showToast(message: string, duration = 2800): void {
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), duration);
}

function announceButton(button: HTMLElement, label: string, title: string): void {
  button.setAttribute('aria-label', label);
  button.title = title;
}

/* -------------------------------------------------------------------------- */
/*  Error handling                                                            */
/* -------------------------------------------------------------------------- */

let disposed = false;
let fatal = false;

function showError(message: string): void {
  fatal = true;
  if (errorText) errorText.textContent = message;
  errorScreen.hidden = false;
  loading.classList.add('is-hidden');
  loading.hidden = true;
  photoUI.hidden = true;
  state.photoMode = false;
  document.body.classList.remove('is-photo');
  setHudInert(true);
  errorScreen.focus?.();
}

function friendlyError(error: unknown): string {
  if (error instanceof Error && /webgl|context/i.test(error.message)) {
    return 'Thiết bị hoặc trình duyệt của bạn chưa sẵn sàng cho đồ họa 3D. Hãy bật tăng tốc phần cứng hoặc thử trình duyệt mới hơn.';
  }
  return 'Khung cảnh chưa kịp mở ra. Hãy thử tải lại trang — nếu vẫn gặp lỗi, hãy bật tăng tốc phần cứng trong trình duyệt.';
}

function supportsWebGL2(): boolean {
  try {
    const probe = document.createElement('canvas');
    const context = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (!context) return false;
    const lose = context.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*  Camera, world and renderer                                                */
/* -------------------------------------------------------------------------- */

let world: World | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let controls: OrbitControls | null = null;
let renderer: THREE.WebGLRenderer | null = null;
let composer: EffectComposer | null = null;
let exposure:ReturnType<typeof motionPass>|undefined;
let mirror: ReturnType<typeof waterMirror>|undefined;
let moon: ReturnType<typeof moonlight>|undefined;
let visibility:ReturnType<typeof installVisibility>|undefined;
let travel: Travel | null = null;
let sound: VillageSound | null = null;
let freeCam: FreeCam | null = null;
let rpg: RpgGame | null = null;
let guide: VillageGuide | null = null;

const proxyMeshes: THREE.Mesh[] = [];
const proxyIds = new Map<THREE.Object3D, SpotId>();
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

function computePixelRatio(): number {
  const cap = lowPower ? 1.25 : 1.75;
  return Math.min(window.devicePixelRatio || 1, cap);
}

function pickSpotAt(clientX: number, clientY: number, targetCamera: THREE.PerspectiveCamera): SpotId | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0 || proxyMeshes.length === 0) return null;
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, targetCamera);
  const hits = raycaster.intersectObjects(proxyMeshes, false);
  if (hits.length === 0) return null;
  return proxyIds.get(hits[0].object) ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Camera + gameplay modes (tour / free-fly / first-person)                  */
/* -------------------------------------------------------------------------- */

function enterFreeCam(): void {
  if (!state.ready || state.mode !== 'tour' || !freeCam) return;
  if (state.photoMode) exitPhotoMode();
  if (travel) finishTravelInstant();
  stopOrbitMomentum();
  state.mode = 'freecam';
  if (controls) controls.enabled = false;
  freeCam.enter();
  document.body.classList.add('is-freecam');
  btnFreecam.setAttribute('aria-pressed', 'true');
  announceButton(btnFreecam, 'Tắt camera bay tự do', 'Thoát bay tự do · C');
  hideHint();
  hideTip();
  toast.classList.remove('is-visible');
}

function exitFreeCam(): void {
  if (state.mode !== 'freecam' || !freeCam) return;
  freeCam.exit();
  state.mode = 'tour';
  document.body.classList.remove('is-freecam');
  btnFreecam.setAttribute('aria-pressed', 'false');
  announceButton(btnFreecam, 'Bật camera bay tự do', 'Camera bay tự do · C');
  if (controls) {
    controls.enabled = !state.photoMode;
    controls.update();
  }
  canvas.style.cursor = 'grab';
  showToast('Đã trở lại góc nhìn dạo cảnh.');
}

const tourPose = { position: new THREE.Vector3(), rotation: new THREE.Quaternion(), fov: 48 };

function enterExplore(): void {
  if (state.mode === 'freecam') exitFreeCam();
  if (!state.ready || state.mode !== 'tour' || !rpg) return;
  if (state.photoMode) exitPhotoMode();
  if (travel) finishTravelInstant();
  if (!camera) return;
  stopOrbitMomentum();
  tourPose.position.copy(camera.position);
  tourPose.rotation.copy(camera.quaternion);
  tourPose.fov = camera.fov;
  state.mode = 'explore';
  if (controls) controls.enabled = false;
  hideHint();
  hideTip();
  setHudInert(true);
  window.clearTimeout(toastTimer);
  toast.classList.remove('is-visible');
  rpg.enter();
}

function exitExplore(): void {
  if (state.mode !== 'explore' || !rpg) return;
  rpg.exit();
  if (camera) {
    camera.position.copy(tourPose.position);
    camera.quaternion.copy(tourPose.rotation);
    camera.fov = tourPose.fov;
    camera.updateProjectionMatrix();
  }
  state.mode = 'tour';
  setHudInert(false);
  if (controls) {
    controls.enabled = !state.photoMode;
    controls.update();
  }
  canvas.style.cursor = 'grab';
  hideTip();
  showToast('Đã trở lại chuyến tham quan.');
}

/* -------------------------------------------------------------------------- */
/*  Story card and tour navigation                                            */
/* -------------------------------------------------------------------------- */

let storyTimer = 0;

function applyStory(spot: Spot): void {
  landmarkIndex.textContent = spot.index;
  landmarkKicker.textContent = spot.kicker;
  storyTitle.textContent = spot.title;
  landmarkDesc.textContent = spot.description;
  landmarkMeta.innerHTML = '';
  for (const item of spot.meta) {
    const li = document.createElement('li');
    li.textContent = item;
    landmarkMeta.appendChild(li);
  }
}

function paintStory(spot: Spot, instant = false): void {
  window.clearTimeout(storyTimer);
  if (instant || reducedMotion) {
    storyCard.classList.remove('is-switching');
    applyStory(spot);
    return;
  }
  storyCard.classList.add('is-switching');
  storyTimer = window.setTimeout(() => {
    applyStory(spot);
    requestAnimationFrame(() => storyCard.classList.remove('is-switching'));
  }, 150);
}

function updateNav(spotId: SpotId): void {
  const buttons = tourList.querySelectorAll<HTMLButtonElement>('.tour__btn');
  buttons.forEach((button) => {
    if (button.dataset.spot === spotId) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
  const current = SPOTS.findIndex((item) => item.id === spotId);
  const prev = SPOTS[(current - 1 + SPOTS.length) % SPOTS.length];
  const next = SPOTS[(current + 1) % SPOTS.length];
  btnPrev.setAttribute('aria-label', `Điểm trước: ${prev.label}`);
  btnNext.setAttribute('aria-label', `Điểm tiếp theo: ${next.label}`);
}

function buildTour(): void {
  const fragment = document.createDocumentFragment();
  for (const spot of SPOTS) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tour__btn';
    button.dataset.spot = spot.id;
    button.setAttribute('aria-label', `${spot.index} — ${spot.label}, ${spot.kicker}`);
    button.innerHTML =
      `<span class="tour__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" focusable="false">${spot.icon}</svg></span>` +
      `<span class="tour__label">${spot.label}</span>` +
      `<span class="tour__num" aria-hidden="true">${spot.index}</span>`;
    button.addEventListener('click', () => goToSpot(spot.id));
    li.appendChild(button);
    fragment.appendChild(li);
  }
  tourList.replaceChildren(fragment);
  updateNav(state.activeSpot);
}

// OrbitControls retains angular deltas while damping. Drain them before a
// scripted cut, preserving the current view for mode switches and travel.
function stopOrbitMomentum(): void {
  if (!camera || !controls || !controls.enableDamping) return;
  const position = camera.position.clone();
  const target = controls.target.clone();
  const rotation = camera.quaternion.clone();
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  camera.position.copy(position);
  controls.target.copy(target);
  camera.quaternion.copy(rotation);
}

function activateSpot(id: SpotId, options: { instant?: boolean; fromUser?: boolean } = {}): void {
  const spot = spotById(id);
  state.activeSpot = id;
  updateNav(id);
  paintStory(spot, options.instant === true);
  if (options.fromUser) hideHint();
  if (!camera || !controls) return;

  stopOrbitMomentum();
  const toPos = new THREE.Vector3(spot.position[0], spot.position[1], spot.position[2]);
  const toTarget = new THREE.Vector3(spot.target[0], spot.target[1], spot.target[2]);
  const instant = options.instant === true || reducedMotion || !state.ready;

  if (instant) {
    travel = null;
    state.transitioning = false;
    camera.position.copy(toPos);
    controls.target.copy(toTarget);
    camera.fov = spot.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
    controls.enabled = !state.photoMode;
    if (controls.enabled) controls.update();
    return;
  }

  const fromPos = camera.position.clone();
  const fromTarget = controls.target.clone();
  const distance = fromPos.distanceTo(toPos);
  if (distance < 0.02 && Math.abs(camera.fov - spot.fov) < 0.05) {
    travel = null;
    state.transitioning = false;
    controls.enabled = !state.photoMode;
    controls.update();
    return;
  }
  travel = {
    fromPos,
    fromTarget,
    fromFov: camera.fov,
    toPos,
    toTarget,
    toFov: spot.fov,
    elapsed: 0,
    duration: THREE.MathUtils.clamp(1.25 + distance * 0.026, 1.4, 2.4),
    lift: Math.min(3.6, 0.5 + distance * 0.075),
  };
  state.transitioning = true;
  controls.enabled = false;
}

function goToSpot(id: SpotId, options: { instant?: boolean; fromUser?: boolean } = {}): void {
  if (!state.ready && !options.instant) return;
  activateSpot(id, options);
}

function finishTravelInstant(): void {
  if (!travel || !camera || !controls) return;
  const destination = travel;
  travel = null;
  state.transitioning = false;
  camera.position.copy(destination.toPos);
  controls.target.copy(destination.toTarget);
  camera.fov = destination.toFov;
  camera.updateProjectionMatrix();
  camera.lookAt(controls.target);
  controls.enabled = !state.photoMode;
  if (controls.enabled) controls.update();
}

function updateTravel(dt: number): void {
  if (!travel || !camera || !controls) return;
  travel.elapsed += dt;
  const t = Math.min(1, travel.elapsed / travel.duration);
  const eased = easeInOutCubic(t);
  camera.position.lerpVectors(travel.fromPos, travel.toPos, eased);
  camera.position.y += Math.sin(Math.PI * eased) * travel.lift;
  controls.target.lerpVectors(travel.fromTarget, travel.toTarget, eased);
  camera.fov = THREE.MathUtils.lerp(travel.fromFov, travel.toFov, eased);
  camera.updateProjectionMatrix();
  camera.lookAt(controls.target);
  if (t >= 1) {
    travel = null;
    state.transitioning = false;
    controls.enabled = !state.photoMode;
    controls.update();
  }
}

function stepSpot(direction: 1 | -1): void {
  const index = SPOTS.findIndex((spot) => spot.id === state.activeSpot);
  const next = SPOTS[(index + direction + SPOTS.length) % SPOTS.length];
  goToSpot(next.id, { fromUser: true });
}

/* -------------------------------------------------------------------------- */
/*  Pointer feedback: raycast hover + click-to-travel                         */
/* -------------------------------------------------------------------------- */

let hintHidden = false;
let hoverRaf = 0;
let hoverX = 0;
let hoverY = 0;
let pointerDown = false;
let downX = 0;
let downY = 0;
let downId = -1;
let downAt = 0;

function hideHint(): void {
  if (hintHidden) return;
  hintHidden = true;
  hint.classList.add('is-hidden');
}

function hideTip(): void {
  cursorTip.classList.remove('is-visible');
}

function showTip(text: string, x: number, y: number): void {
  cursorTip.textContent = text;
  cursorTip.style.left = `${x}px`;
  cursorTip.style.top = `${y}px`;
  cursorTip.classList.add('is-visible');
}

function evaluateHover(): void {
  hoverRaf = 0;
  if (!state.ready || state.photoMode || pointerDown || !camera) {
    hideTip();
    return;
  }
  const id = pickSpotAt(hoverX, hoverY, camera);
  if (!id) {
    hideTip();
    canvas.style.cursor = 'grab';
    return;
  }
  const spot = spotById(id);
  canvas.style.cursor = 'pointer';
  showTip(id === state.activeSpot ? `Về lại · ${spot.label}` : `Khám phá · ${spot.label}`, hoverX, hoverY);
}

/* -------------------------------------------------------------------------- */
/*  Photo mode                                                                */
/* -------------------------------------------------------------------------- */

let previousFocus: HTMLElement | null = null;
let photoView = false;

function setPhotoRatio(ratio: PhotoRatio): void {
  state.photoRatio = ratio;
  photoFrame.dataset.ratio = ratio;
  ratioButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.ratio === ratio)));
}

function enterPhotoMode(): void {
  if (!state.ready || state.photoMode) return;
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.photoMode = true;
  document.body.classList.add('is-photo');
  photoUI.hidden = false;
  photoControls.hidden = false;
  photoResult.hidden = true;
  photoView = false;
  setPhotoRatio(state.photoRatio);
  setHudInert(true);
  if (controls) controls.enabled = false;
  hideTip();
  hideHint();
  shutter.focus({ preventScroll: true });
}

function exitPhotoMode(): void {
  if (!state.photoMode) return;
  state.photoMode = false;
  document.body.classList.remove('is-photo');
  photoUI.hidden = true;
  photoControls.hidden = false;
  photoResult.hidden = true;
  photoView = false;
  setHudInert(false);
  if (controls) controls.enabled = state.mode === 'tour' && travel === null;
  const focusTarget = previousFocus && document.contains(previousFocus) ? previousFocus : btnPhoto;
  focusTarget.focus({ preventScroll: true });
}

function photoFilename(ratio: PhotoRatio): string {
  return `lang-zen-tet-${ratio.replace(':', 'x')}.png`;
}

function renderFrame(dt=0,photo=true): void {
  if (!renderer || !composer || !camera || !world) return;
  world.setViewport(renderer.domElement.height, camera.fov, renderer.getPixelRatio());
  roomLighting();
  moon?.prepare();
  // LOD, lights and poses have settled. Share this transform snapshot
  // across the reflected, velocity, shadow and main views. Refresh again
  // on the next frame, including when returning from a still photograph.
  const scene=world.scene;
  scene.updateMatrixWorld();
  const auto=scene.matrixWorldAutoUpdate;
  scene.matrixWorldAutoUpdate=false;
  try{
    mirror?.update(elapsed);
    exposure?.prepare(dt,reducedMotion || !world.residentsMoving,photo);
    composer.render();
  }finally{scene.matrixWorldAutoUpdate=auto}
}

function drawSignature(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const pad = Math.round(Math.max(20, height * 0.05));
  const bandTop = height - pad * 3.4;
  const shade = ctx.createLinearGradient(0, bandTop, 0, height);
  shade.addColorStop(0, 'rgba(6,8,24,0)');
  shade.addColorStop(1, 'rgba(6,8,24,0.66)');
  ctx.save();
  ctx.fillStyle = shade;
  ctx.fillRect(0, bandTop, width, height - bandTop);

  const nameSize = Math.round(Math.max(22, height * 0.054));
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 10;
  ctx.font = `600 ${nameSize}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillStyle = 'rgba(255,240,214,0.97)';
  ctx.fillText('Làng Zen', pad, height - pad);

  const subSize = Math.round(Math.max(10, height * 0.017));
  ctx.shadowBlur = 6;
  ctx.font = `600 ${subSize}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,214,150,0.94)';
  ctx.textAlign = 'right';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(subSize * 0.24)}px`;
  ctx.fillText('TẾT VIỆT · SUM VẦY', width - pad, height - pad);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
}

function capturePhoto(ratio: PhotoRatio = state.photoRatio): PhotoResult {
  if (!renderer) throw new Error('Renderer chưa sẵn sàng.');
  renderFrame();
  const source = renderer.domElement;
  const sw = source.width;
  const sh = source.height;
  if (sw === 0 || sh === 0) throw new Error('Khung hình trống.');
  const [aw, ah] = ratio.split(':').map(Number);
  const aspect = aw / ah;
  let cropW = sw;
  let cropH = Math.round(sw / aspect);
  if (cropH > sh) {
    cropH = sh;
    cropW = Math.round(sh * aspect);
  }
  const sx = Math.round((sw - cropW) / 2);
  const sy = Math.round((sh - cropH) / 2);
  const outW = Math.min(1920, cropW);
  const outH = Math.round(outW / aspect);
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Không thể tạo ảnh.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, outW, outH);
  drawSignature(ctx, outW, outH);
  return { dataUrl: out.toDataURL('image/png'), width: outW, height: outH };
}

function takePhoto(): void {
  if (!state.photoMode) return;
  try {
    const result = capturePhoto(state.photoRatio);
    photoPreview.src = result.dataUrl;
    photoDownload.href = result.dataUrl;
    photoDownload.download = photoFilename(state.photoRatio);
    photoView = true;
    photoControls.hidden = true;
    photoResult.hidden = false;
    photoDone.focus({ preventScroll: true });
    showToast('Đã chụp! Ảnh sẵn sàng để tải về.', 2200);
  } catch {
    showToast('Chưa thể chụp ảnh lúc này. Hãy thử lại sau một nhịp.', 3000);
  }
}

function retakePhoto(): void {
  photoView = false;
  photoResult.hidden = true;
  photoControls.hidden = false;
  photoPreview.removeAttribute('src');
  shutter.focus({ preventScroll: true });
}

/* -------------------------------------------------------------------------- */
/*  UI bindings                                                               */
/* -------------------------------------------------------------------------- */

function bindInterface(): void {
  ratioButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const ratio = button.dataset.ratio as PhotoRatio | undefined;
      if (ratio === '16:9' || ratio === '4:5' || ratio === '1:1') setPhotoRatio(ratio);
    });
  });
  shutter.addEventListener('click', takePhoto);
  photoRetake.addEventListener('click', retakePhoto);
  photoDone.addEventListener('click', exitPhotoMode);
  photoClose.addEventListener('click', exitPhotoMode);
  photoDownload.addEventListener('click', () => {
    showToast('Đang lưu ảnh về thiết bị của bạn…', 2000);
  });

  // Keep keyboard focus inside the photo dialog while it is open.
  photoUI.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusables = Array.from(
      photoUI.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])'),
    ).filter((element) => !element.hidden && element.offsetParent !== null && !(element as HTMLButtonElement).disabled);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === photoUI)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  btnPrev.addEventListener('click', () => stepSpot(-1));
  btnNext.addEventListener('click', () => stepSpot(1));

  btnPhoto.addEventListener('click', enterPhotoMode);
  btnFreecam.addEventListener('click', () => {
    if (state.mode === 'freecam') exitFreeCam();
    else enterFreeCam();
  });
  btnExplore.addEventListener('click', enterExplore);
  btnGuide.addEventListener('click', () => {
    if (state.mode === 'tour' && !state.photoMode) guide?.open();
  });
  photoUI.setAttribute('role', 'dialog');
  photoUI.setAttribute('aria-modal', 'true');
  photoUI.setAttribute('aria-label', 'Chế độ chụp ảnh');

  btnFireworks.addEventListener('click', () => {
    world?.triggerFireworks(lowPower ? 2 : 3);
    showToast('Pháo hoa đã thắp — chúc mừng năm mới!');
  });

  sound = new VillageSound();
  btnSound.addEventListener('click', async () => {
    if (!sound) return;
    if (!sound.isSupported) {
      showToast('Trình duyệt này chưa hỗ trợ âm thanh Web Audio.');
      return;
    }
    btnSound.disabled = true;
    const wasPlaying = sound.isPlaying;
    const on = await sound.toggle();
    btnSound.disabled = false;
    state.soundOn = on;
    btnSound.setAttribute('aria-pressed', String(on));
    const label = on ? 'Tắt nhạc làng' : 'Bật nhạc làng';
    announceButton(btnSound, label, label);
    if (on) showToast('Nhạc làng đã ngân — chúc bạn một mùa xuân an yên.');
    else if (wasPlaying) showToast('Đã tắt nhạc làng.');
    else showToast('Chưa thể bật âm thanh. Hãy thử lại.', 2400);
  });

  btnFullscreen.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) {
        if (!document.documentElement.requestFullscreen) {
          showToast('Trình duyệt này không hỗ trợ toàn màn hình.', 2400);
          return;
        }
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Trình duyệt chưa cho phép toàn màn hình lúc này.', 2600);
    }
  });
  const onFullscreenChange = (): void => {
    state.fullscreen = Boolean(document.fullscreenElement);
    btnFullscreen.setAttribute('aria-pressed', String(state.fullscreen));
    const label = state.fullscreen ? 'Thoát toàn màn hình' : 'Bật toàn màn hình';
    announceButton(btnFullscreen, label, label);
  };
  document.addEventListener('fullscreenchange', onFullscreenChange);
  cleanups.push(() => document.removeEventListener('fullscreenchange', onFullscreenChange));

  btnRetry.addEventListener('click', () => window.location.reload());

  // Keyboard shortcuts. Keys are ignored while typing or when a modifier is held.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;

    // While the field guide is open it owns the keyboard: "?" toggles it and
    // everything else stays inside the dialog (Esc is handled natively).
    if (guide?.dialog.open) {
      if (event.key === '?' || event.key === '/') {
        event.preventDefault();
        guide.close();
      }
      return;
    }

    if (state.mode === 'explore') {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (rpg?.handleEscape()) return;
        exitExplore();
        return;
      }
      if (rpg?.handleKey(event)) {
        event.preventDefault();
      }
      return;
    }
    if (state.mode === 'freecam' && !state.photoMode) {
      if (event.key === 'Escape' || event.key === 'c' || event.key === 'C') {
        event.preventDefault();
        exitFreeCam();
      }
      return;
    }

    if (event.key === 'Escape') {
      if (state.photoMode) {
        event.preventDefault();
        if (photoView) retakePhoto();
        else exitPhotoMode();
      } else if (travel) {
        event.preventDefault();
        finishTravelInstant();
      }
      return;
    }
    if (state.photoMode) return;
    if (!state.ready) return;

    if (event.key >= '1' && event.key <= '6') {
      const spot = SPOTS[Number(event.key) - 1];
      if (spot) {
        event.preventDefault();
        goToSpot(spot.id, { fromUser: true });
      }
      return;
    }
    const interactive = tag === 'BUTTON' || tag === 'A';
    if (event.key === 'ArrowRight' && !interactive) {
      event.preventDefault();
      stepSpot(1);
    } else if (event.key === 'ArrowLeft' && !interactive) {
      event.preventDefault();
      stepSpot(-1);
    } else if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      world?.triggerFireworks(lowPower ? 2 : 3);
      showToast('Pháo hoa đã thắp — chúc mừng năm mới!');
    } else if (event.key === 'p' || event.key === 'P') {
      event.preventDefault();
      enterPhotoMode();
    } else if (event.key === 'm' || event.key === 'M') {
      event.preventDefault();
      btnSound.click();
    } else if (event.key === '?' || event.key === '/') {
      event.preventDefault();
      guide?.open();
    } else if (event.key === 'c' || event.key === 'C') {
      event.preventDefault();
      enterFreeCam();
    } else if (!event.repeat && ['KeyW','KeyA','KeyS','KeyD'].includes(event.code)) {
      // The same key reaches Explorer on window after this document handler.
      // Do not synthesize a second press or capture the pointer.
      enterExplore();
    } else if (event.key === 'g' || event.key === 'G') {
      event.preventDefault();
      enterExplore();
    }
  };
  document.addEventListener('keydown', onKeyDown);
  cleanups.push(() => document.removeEventListener('keydown', onKeyDown));

  // Orbit interaction feedback.
  if (controls) {
    const orbit = controls;
    const onStart = (): void => {
      if (state.mode !== 'tour') return;
      hideHint();
      hideTip();
      if (!state.photoMode) canvas.style.cursor = 'grabbing';
    };
    const onEnd = (): void => {
      if (state.mode === 'tour' && !state.photoMode) canvas.style.cursor = 'grab';
    };
    orbit.addEventListener('start', onStart);
    orbit.addEventListener('end', onEnd);
    cleanups.push(() => {
      orbit.removeEventListener('start', onStart);
      orbit.removeEventListener('end', onEnd);
    });
  }

  // Pointer hover tooltip via raycasting.
  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    if (state.mode !== 'tour') return;
    if (!state.ready || state.photoMode) {
      hideTip();
      return;
    }
    hoverX = event.clientX;
    hoverY = event.clientY;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(evaluateHover);
  };
  const onPointerDown = (event: PointerEvent): void => {
    if (state.mode !== 'tour') return;
    pointerDown = true;
    if (event.button !== 0) return;
    downX = event.clientX;
    downY = event.clientY;
    downId = event.pointerId;
    downAt = performance.now();
    hideTip();
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (state.mode !== 'tour') {
      pointerDown = false;
      return;
    }
    pointerDown = false;
    if (event.button !== 0 || event.pointerId !== downId) return;
    if (state.photoMode || !state.ready || !camera) return;
    const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
    if (moved > 7 || performance.now() - downAt > 700) return;
    const id = pickSpotAt(event.clientX, event.clientY, camera);
    if (id) goToSpot(id, { fromUser: true });
  };
  const onPointerCancel = (): void => {
    pointerDown = false;
    downId = -1;
  };
  const onPointerLeave = (): void => {
    hideTip();
    if (state.mode === 'tour' && !pointerDown && !state.photoMode) canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  cleanups.push(() => {
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    if (hoverRaf) cancelAnimationFrame(hoverRaf);
  });

  // Reduced-motion preference can change while the page is open.
  const onMotionPreference = (event: MediaQueryListEvent): void => {
    reducedMotion = event.matches;
    document.body.classList.toggle('reduce-motion', reducedMotion);
    world?.setReducedMotion(reducedMotion);
    rpg?.setReducedMotion(reducedMotion);
    if (reducedMotion) {
      if (travel) finishTravelInstant();
      storyCard.classList.remove('is-switching');
    }
  };
  motionQuery.addEventListener('change', onMotionPreference);
  cleanups.push(() => motionQuery.removeEventListener('change', onMotionPreference));

  // A context loss should never leave a silent, frozen canvas.
  const onContextLost = (event: Event): void => {
    event.preventDefault();
    cancelAnimationFrame(rafId);
    showError('Đồ họa 3D vừa bị ngắt kết nối. Hãy thử lại để mở lại cánh cổng làng.');
  };
  const onContextRestored = (): void => {
    if (state.ready && !fatal) showToast('Đồ họa đã hồi phục.', 2400);
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  cleanups.push(() => {
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
  });
}

/* -------------------------------------------------------------------------- */
/*  Resize + render loop                                                      */
/* -------------------------------------------------------------------------- */

let rafId = 0;
let lastNow = 0;
let elapsed = 0;
let resizeObserver: ResizeObserver | null = null;

function resize(): void {
  if (!renderer || !composer || !camera || !world) return;
  const width = Math.max(1, stage.clientWidth || window.innerWidth);
  const height = Math.max(1, stage.clientHeight || window.innerHeight);
  const dpr = computePixelRatio();
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  world.setViewport(renderer.domElement.height, camera.fov, dpr);
}

let nearestLight: THREE.PointLight|undefined;
function roomLighting(){
  if(!world||!camera)return;
  nearestLight??=world.scene.getObjectByName('Lantern bounce') as THREE.PointLight;
  const eye=camera.position;
  visibility?.update(camera,renderer!.domElement.height);
  world.scene.userData.pool(eye);
  let distance=8;
  nearestLight.intensity=0;
  for(const h of rooms){
    if(h.seed===21)continue;
    const d=Math.hypot(h.x-eye.x,h.z-eye.z,eye.y-1.8);
    if(d>=distance)continue;
    distance=d;
    const a=h.rotationY??0;
    nearestLight.position.set(h.x+.41*Math.sin(a),2.63,h.z+.41*Math.cos(a));
    nearestLight.intensity=12*(1-THREE.MathUtils.smoothstep(d,3.4,7.1));
  }
}

function frame(now: number): void {
  rafId = requestAnimationFrame(frame);
  if (fatal || !renderer || !composer || !world || !camera || !controls) return;
  const rawDt = (now - lastNow) / 1000;
  lastNow = now;
  if (state.mode === 'explore' && rpg?.minigameOpen) return;
  const dt = Math.min(0.05, Math.max(0, rawDt));
  const sceneDt=document.hidden?0:Math.min(.32,Math.max(rawDt,0));
  elapsed += sceneDt;
  if (state.mode === 'explore') {
    rpg?.update(elapsed, dt);
    world.update(elapsed, sceneDt);
  } else if (state.mode === 'freecam') {
    if (!state.photoMode) freeCam?.update(dt);
    world.update(elapsed, sceneDt);
  } else {
    updateTravel(dt);
    if (controls.enabled) controls.update();
    world.update(elapsed, sceneDt);
  }
  renderFrame(dt,state.photoMode);
}

/* -------------------------------------------------------------------------- */
/*  Boot                                                                      */
/* -------------------------------------------------------------------------- */

async function waitForFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    const loads = [
      document.fonts.load('600 48px "Cormorant Garamond"', 'Làng Zen'),
      document.fonts.load('700 40px "Cormorant Garamond"', 'Đình làng Vườn diều Tết Bếp quê Xuân Ấ Ắ ỡ ị ợ ả ộ'),
      document.fonts.load('italic 600 40px "Cormorant Garamond"', 'Tết'),
      document.fonts.load('500 16px "Be Vietnam Pro"', 'Làng Zen'),
      document.fonts.load('600 14px "Be Vietnam Pro"', 'Làng Zen'),
    ];
    await Promise.race([Promise.allSettled(loads), pause(2600)]);
    await Promise.race([document.fonts.ready.catch(() => undefined), pause(1400)]);
  } catch {
    // Font loading is best-effort; system fallbacks keep the scene usable.
  }
}

async function boot(): Promise<void> {
  buildTour();
  document.body.classList.toggle('reduce-motion', reducedMotion);
  canvas.style.cursor = 'grab';

  const [scans]=await Promise.all([scansReady,waitForFonts(),kitReady,diningReady,handsReady,footwearReady,portraitReady,satchelReady,harvestReady,nurseryReady,packetReady,surfaceReady]);
  await nextFrame();

  if (!supportsWebGL2()) {
    showError('Trình duyệt hoặc thiết bị của bạn chưa hỗ trợ WebGL2. Hãy thử Chrome, Edge, Firefox hoặc Safari phiên bản mới với tăng tốc phần cứng được bật.');
    return;
  }

  setLoadingText('Đang thắp đèn cho làng…');
  await pause(30);

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    stencil: false,
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const width = Math.max(1, stage.clientWidth || window.innerWidth);
  const height = Math.max(1, stage.clientHeight || window.innerHeight);
  const dpr = computePixelRatio();
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);

  setLoadingText('Đang dựng mái ngói, trồng mai và thả đèn…');
  await pause(30);

  // Start local object animations even on a system that asks for a
  // static camera. The journal can explicitly settle the whole village.
  world = createWorld(renderer, { lowPower, reducedMotion:false, scans });
  proxyMeshes.length = 0;
  for (const proxy of world.proxies) {
    proxyMeshes.push(proxy.mesh);
    proxyIds.set(proxy.mesh, proxy.spotId as SpotId);
  }

  camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 560);
  const initial = spotById(DEFAULT_SPOT);
  camera.position.set(initial.position[0], initial.position[1], initial.position[2]);
  camera.fov = initial.fov;
  camera.updateProjectionMatrix();

  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.72;
  controls.minDistance = 6;
  controls.maxDistance = 72;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.66;
  controls.target.set(initial.target[0], initial.target[1], initial.target[2]);
  controls.update();
  canvas.style.cursor = 'grab';

  composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);
  composer.addPass(new RenderPass(world.scene, camera));
  exposure=motionPass(composer,world.scene,camera,lowPower);
  // Restrained bloom: only the hottest lantern cores and firework sparks should
  // halo, so the golden blossom crown keeps its petal detail at night.
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), lowPower ? 0.16 : 0.2, 0.42, 0.93);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  if(!lowPower){
    const aa=new ShaderPass(FXAAShader);
    aa.setSize=(w,h)=>aa.uniforms.resolution.value.set(1/w,1/h);
    composer.addPass(aa);
  }

  setLoadingText('Đang đánh thức mùa xuân…');
  await pause(20);

  world.setViewport(renderer.domElement.height, camera.fov, dpr);
  freeCam = new FreeCam({ camera, canvas });
  rpg = new RpgGame({ world, camera, canvas, reducedMotion, onExitRequest: () => exitExplore() });
  guide = villageGuide({
    onExplore: () => {
      guide?.close();
      enterExplore();
    },
  });
  bindInterface();

  // Compile shaders and draw a complete first frame before lifting the veil.
  visibility=installVisibility(world.scene,lowPower,world.waterBodies);
  mirror=waterMirror(renderer,world.scene,camera,world.waterBodies,lowPower);
  moon=moonlight(world.scene,camera,lowPower);
  // Select the requested starting pose before priming the GPU.
  state.ready = true;
  paintStory(initial, true);
  updateNav(initial.id);
  setHudInert(false);
  const preview=new URLSearchParams(location.search).get('view');
  const locations:Record<string,number[]>={
    street:[.73,23.68,-.09,.1],

    mountain:[36.6,-2,-Math.PI/2,.216],
    summit:[59.8,-2,Math.PI/2,-.159],
    villagers:[-1.26,7.05,.611,-.178],
    hall:[0,-8.31,0,.197],
  };
  if(preview==='bookshop'){enterExplore();rpg.visit('hieusach');}
  else if(preview&&Object.hasOwn(locations,preview)){
    const [x,z,yaw,pitch]=locations[preview];enterExplore();rpg.teleport(x,z,yaw,pitch);
  }else if(preview){enterExplore();if(preview==='map')rpg.openMap();else rpg.visit(preview);}
  world.update(0,0);
  if(state.mode==='explore')rpg.update(0,0);
  roomLighting();
  // Compile for the same linear HDR target used by RenderPass and water.
  // Compiling for the display would build an unused set of tone-mapped
  // shaders, leaving every newly visible material to stall the first turn.
  const previous=renderer.getRenderTarget();
  renderer.setRenderTarget(composer.readBuffer);
  try{
    const ready=renderer.compileAsync(world.scene,camera);
    // Prime the shared atlases while shaders compile. This avoids decoding
    // the newly visible surface on the first pointer event in a new street.
    const stock=new Set<THREE.Texture>();
    const collect=(o:THREE.Object3D)=>{
      if(!(o instanceof THREE.Mesh||o instanceof THREE.Points||o instanceof THREE.Sprite))return;
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        for(const t of Object.values(m)){
          if(t instanceof THREE.Texture&&!t.isRenderTargetTexture&&t.image&&!(t instanceof THREE.DepthTexture))stock.add(t);
        }
      }
    };
    world.scene.traverse(collect);
    if(!camera.parent)camera.traverse(collect);
    for(const t of stock)renderer.initTexture(t);
    await ready;
    if(!camera.parent)await renderer.compileAsync(camera,camera,world.scene);
  }finally{renderer.setRenderTarget(previous)}
  resize();
  renderFrame();
  await nextFrame();
  renderFrame();

  resizeObserver = new ResizeObserver(() => resize());
  resizeObserver.observe(stage);
  cleanups.push(() => resizeObserver?.disconnect());

  const onWindowResize = (): void => resize();
  window.addEventListener('resize', onWindowResize);
  window.addEventListener('orientationchange', onWindowResize);
  cleanups.push(() => {
    window.removeEventListener('resize', onWindowResize);
    window.removeEventListener('orientationchange', onWindowResize);
  });

  const onVisibility = (): void => {
    if (!document.hidden) lastNow = performance.now();
  };
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

  document.body.classList.add('is-ready');
  loading.classList.add('is-hidden');
  window.setTimeout(() => {
    if (loading.classList.contains('is-hidden')) loading.hidden = true;
  }, 900);
  window.setTimeout(() => hideHint(), 14000);

  lastNow = performance.now();
  rafId = requestAnimationFrame(frame);

  window.__LANG_ZEN__ = {
    get ready() {
      return state.ready;
    },
    get activeSpot() {
      return state.activeSpot;
    },
    get photoMode() {
      return state.photoMode;
    },
    get reducedMotion() {
      return reducedMotion;
    },
    get scene() {
      return world!.scene;
    },
    get camera() {
      return camera!;
    },
    get renderer() {
      return renderer!;
    },
    get world() {
      return world!;
    },
    get controls() {
      return controls!;
    },
    get mode() {
      return state.mode;
    },
    get freecam() {
      return freeCam!;
    },
    get rpg() {
      return rpg!;
    },
    spots: SPOTS,
    enterExplore() {
      enterExplore();
    },
    exitExplore() {
      exitExplore();
    },
    enterFreeCam() {
      enterFreeCam();
    },
    exitFreeCam() {
      exitFreeCam();
    },
    goToSpot(id: SpotId, options = {}) {
      goToSpot(id, { instant: options.instant === true, fromUser: true });
    },
    capturePhoto(ratio: PhotoRatio = state.photoRatio) {
      return capturePhoto(ratio);
    },
    getStats() {
      return {
        motion:exposure?.stats,air:exposure?.air,cascades:moon?.metrics,reflection:mirror?.metrics,
        toneMap:'ACES',bloom:[bloom.strength,bloom.radius,bloom.threshold],
        calls: renderer!.info.render.calls,
        triangles: renderer!.info.render.triangles,
        points: renderer!.info.render.points,
        geometries: renderer!.info.memory.geometries,
        textures: renderer!.info.memory.textures,
        programs: renderer!.info.programs?.length ?? 0,
        pixelRatio: renderer!.getPixelRatio(),
        buffer: [renderer!.domElement.width, renderer!.domElement.height],
        lowPower,
        activeSpot: state.activeSpot,
        cameraPosition: camera!.position.toArray(),
      };
    },
    dispose: cleanup,
  };

}

function cleanup(): void {
  if (disposed) return;
  disposed = true;
  fatal = true;
  cancelAnimationFrame(rafId);
  for (const task of cleanups) {
    try {
      task();
    } catch {
      // Teardown must continue even if a single listener already vanished.
    }
  }
  cleanups.length = 0;
  resizeObserver?.disconnect();
  resizeObserver = null;
  rpg?.dispose();
  rpg = null;
  guide?.dispose();
  guide = null;
  freeCam?.dispose();
  freeCam = null;
  controls?.dispose();
  exposure?.dispose();
  mirror?.dispose();
  moon?.dispose();
  visibility?.dispose();
  composer?.dispose();
  world?.dispose();
  renderer?.dispose();
  sound?.dispose();
  controls = null;
  composer = null;
  world = null;
  renderer = null;
  camera = null;
  sound = null;
  window.__LANG_ZEN__ = undefined;
}

window.addEventListener('pagehide', (event) => {
  if (!event.persisted) cleanup();
});

boot().catch((error: unknown) => {
  console.error('[Làng Zen] Không thể khởi tạo khung cảnh:', error);
  showError(friendlyError(error));
});
