import { reachable } from './sight';
import { openPacket } from './packet';
import { seats,seatAhead } from '../cafe';
import { handLamp } from './handLamp';
import { canSwing,doorstep,interior,roomId,rooms } from '../rooms';
import {stepHeight,waterLane} from '../travel';
import { floraSolids } from '../land';
import { beds,festivalJars,local,market,relative } from '../plan';
import { villageMap } from './map';
﻿import * as THREE from 'three';
import { DESTINATIONS, TRAIL_AREAS, TRAIL_BOXES, TRAIL_CIRCLES } from '../trails';
import { Explorer } from './explore';
import type { RectArea, CircleBlocker } from './explore';
import { planRoute } from './nav';
import type { World } from '../scene/world';
import { Conversation, objective as storyObjective, restore as restoreStory, station as workStation } from './story';
import type { Story, Work } from './story';
import { playTrade } from './trades';
import { reachAreas,reachBoxes,reachCircles,reachStops } from '../reaches';
import { hillAreas, hillBoxes, hillCircles } from '../foothills';

/* -------------------------------------------------------------------------- */
/*  Data                                                                      */
/* -------------------------------------------------------------------------- */

type QuestId = 'lixi' | 'tea' | 'harvest';
type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'done';
interface SaveState {
  picked: string[];
  opened: string[];
  turns: Record<string,number[]>;
  inventory: Record<string, number>;
  luck: number;
  quests: Record<QuestId, QuestStatus>;
  story: Story;
}

interface RewardDef {
  glyph: Glyph;
  item: string;
  luck: number;
  text: string;
}
type Glyph = 'LỘC' | 'TÀI' | 'AN' | 'PHÚC';

interface LixiDef {
  id: string;
  azimuth: number;
  radius: number;
  height: number;
  reward: number;
  phase: number;
}

interface Envelope {
  def: LixiDef;
  reward: RewardDef;
  group: THREE.Group;
  center: THREE.Vector3;
  glow: THREE.Sprite;
  baseY: number;
}

type NpcId = 'baTu' | 'coUt' | 'ongBay';

interface Choice {
  id: string;
  label: string;
  primary?: boolean;
  act: () => DialogNode | null | void;
}

interface DialogNode {
  speaker: string;
  role: string;
  seal: string;
  text: string;
  choices: Choice[];
  meta?: string[];
}

interface BuildingDef {
  id: string;
  label: string;
  kicker: string;
  description: string;
  meta: string[];
  anchor: [number, number, number];
  radius: number;
}

interface Target {
  kind: 'lixi' | 'npc' | 'building' | 'door' | 'work' | 'seat';
  id: string;
  label: string;
  verb: string;
  angle?: number;
}

interface RpgOptions {
  world: World;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  onExitRequest: () => void;
}

const SAVE_KEY = 'lang-zen-rpg-v1';
const TOTAL_LIXI = 12;
const REWARDS: RewardDef[] = [
  { glyph: 'LỘC', item: 'Phong bao đỏ', luck: 50, text: 'Phong bao đỏ thắm, lộc xuân như ý' },
  { glyph: 'TÀI', item: 'Ấm trà sen', luck: 35, text: 'Ấm trà sen thơm dịu, ấm lòng đêm ba mươi' },
  { glyph: 'AN', item: 'Lá thăm bình an', luck: 20, text: 'Lá thăm ghi lời chúc an khang' },
  { glyph: 'PHÚC', item: 'Bánh chưng nóng', luck: 40, text: 'Bánh chưng nóng vừa vớt, thơm mùi lá dong' },
  { glyph: 'LỘC', item: 'Đèn lồng giấy', luck: 30, text: 'Đèn lồng giấy đỏ, thắp sáng lối về' },
  { glyph: 'AN', item: 'Hạt giống mai', luck: 25, text: 'Vài hạt giống mai, hẹn mùa xuân sau' },
];

const LIXI_DEFS: LixiDef[] = [
  { id: 'lixi-1', azimuth: -22, radius: 2.55, height: 3.25, reward: 0, phase: 0.0 },
  { id: 'lixi-2', azimuth: 12, radius: 3.05, height: 3.85, reward: 1, phase: 0.9 },
  { id: 'lixi-3', azimuth: -46, radius: 3.15, height: 3.55, reward: 2, phase: 1.7 },
  { id: 'lixi-4', azimuth: 38, radius: 2.9, height: 3.3, reward: 3, phase: 2.6 },
  { id: 'lixi-5', azimuth: 64, radius: 3.45, height: 4.05, reward: 4, phase: 3.3 },
  { id: 'lixi-6', azimuth: -70, radius: 3.5, height: 3.95, reward: 5, phase: 4.1 },
  { id: 'lixi-7', azimuth: 88, radius: 3.0, height: 4.45, reward: 0, phase: 4.9 },
  { id: 'lixi-8', azimuth: -92, radius: 3.05, height: 4.4, reward: 1, phase: 5.6 },
  { id: 'lixi-9', azimuth: 135, radius: 3.25, height: 3.7, reward: 2, phase: 6.2 },
  { id: 'lixi-10', azimuth: -140, radius: 3.2, height: 4.1, reward: 3, phase: 6.9 },
  { id: 'lixi-11', azimuth: 172, radius: 2.8, height: 3.45, reward: 4, phase: 7.5 },
  { id: 'lixi-12', azimuth: 105, radius: 3.6, height: 3.4, reward: 5, phase: 8.2 },
];

const NPC_META: Record<NpcId, { name: string; role: string; seal: string }> = {
  baTu: { name: 'Bà Tư', role: 'Người giữ sân mai', seal: 'Tư' },
  coUt: { name: 'Cô Út', role: 'Cô hàng trà bánh', seal: 'Út' },
  ongBay: { name: 'Ông Bảy', role: 'Lão ngư giữ cầu', seal: 'Bảy' },
};

const BUILDINGS: BuildingDef[] = [
  ...DESTINATIONS,
  { id: 'taphoa', label: 'Tạp hóa Xuân', kicker: 'Món quà ngày Tết', description: 'Gian hàng hai tầng của bà con trong làng: mứt gừng, hạt dưa, câu đối đỏ và những món quà gói giấy hồng. Đèn cửa vẫn sáng đến tận giao thừa.', meta: ['Bánh mứt', 'Câu đối', 'Quà Tết'], anchor: [-7.2, 1.5, 11.8], radius: 3.6 },
  { id: 'trabanh', label: 'Trà & Bánh', kicker: 'Ấm trà bên hiên', description: 'Hiên nhà bày bánh chưng xanh, bánh tẻ lá chuối và bình trà nóng. Chủ quán rót trà mời khách qua đường, hương trà quyện với mùi bánh mới.', meta: ['Bánh chưng', 'Trà nóng', 'Bánh tẻ'], anchor: [7.2, 1.5, 11.8], radius: 3.6 },
  { id: 'nhaco', label: 'Nhà cổ Zen', kicker: 'Nếp nhà xưa', description: 'Ngôi nhà gỗ mái ngói hơn trăm năm tuổi, còn giữ nguyên khung cửa chớp và bộ bàn ghế trường kỷ. Đèn lồng đỏ được thắp lên từ chiều ba mươi.', meta: ['Gỗ mít', 'Mái ngói', 'Trường kỷ'], anchor: [-9.0, 1.5, -0.8], radius: 3.5 },
  { id: 'hieusach', label: 'Hiệu sách Xuân', kicker: 'Trang sách đầu năm', description: 'Kệ sách cũ, giấy bút và những câu thơ xuân viết tay. Khách ghé mua một cuốn sách nhỏ lấy may đầu năm, chủ hiệu gói sách bằng giấy đỏ.', meta: ['Sách cũ', 'Thư pháp', 'Thơ xuân'], anchor: [9.0, 1.5, -0.8], radius: 3.5 },
  { id: 'bepque', label: 'Bếp quê', kicker: 'Khói bếp chiều cuối năm', description: 'Nồi bánh chưng to nhất làng đang sôi trên bếp củi. Mùi lá dong và nếp mới theo khói bay khắp sân, ai đi ngang cũng phải dừng lại hít một hơi.', meta: ['Bếp củi', 'Bánh chưng', 'Nồi đồng'], anchor: [-8.55, 1.5, -6.25], radius: 3.4 },
  { id: 'gom', label: 'Gốm Làng Zen', kicker: 'Đất nung thành hình', description: 'Bàn xoay, men lam và những chiếc bình gốm đặt dưới ánh đèn. Mỗi chiếc bình mang một nét vẽ tay riêng, không chiếc nào giống chiếc nào.', meta: ['Gốm thủ công', 'Men lam', 'Bình hoa'], anchor: [8.55, 1.5, -6.25], radius: 3.4 },
  { id: 'vuondao', label: 'Vườn đào', kicker: 'Đào thắm bên sông', description: 'Vườn đào nhỏ bên bờ kênh, hoa nở hồng rực dưới sương đêm. Người làng hái những cành đào đẹp nhất mang về cắm trước hiên nhà.', meta: ['Đào bích', 'Bên kênh', 'Hái cành'], anchor: [-31.4, 1.5, -3.0], radius: 3.4 },
  { id: 'trachieu', label: 'Trà chiều', kicker: 'Góc trà chiều', description: 'Quán nhỏ bên bờ xa, ghế gỗ kê sát hiên. Khách ngồi ngắm mặt nước lấp lánh và nghe tiếng đàn từ đình vọng lại giữa đêm xuân.', meta: ['Trà sen', 'Ngắm kênh', 'Ghế gỗ'], anchor: [-32.1, 1.5, 15.0], radius: 3.4 },
  { id: 'nepxua', label: 'Nếp xưa', kicker: 'Nhà tranh vách đất', description: 'Mái lá, vách đất và khoảng sân phơi rơm. Căn nhà gợi lại nếp sống giản dị của làng quê Bắc Bộ những mùa Tết xa xưa.', meta: ['Mái lá', 'Sân rơm', 'Nếp xưa'], anchor: [-8.8, 1.5, 30.8], radius: 3.5 },
  { id: 'lua', label: 'Lụa & Gốm', kicker: 'Dệt mộng xuân', description: 'Cuộn lụa tơ tằm màu cánh sen, khăn nhiễu điều và những chén gốm xinh xắn xếp ngay ngắn trên kệ. Cửa hiệu thơm mùi tơ mới.', meta: ['Lụa tơ tằm', 'Nhiễu điều', 'Chén gốm'], anchor: [8.8, 1.5, 30.8], radius: 3.5 },
  { id: 'stall-banhchung', label: 'Sạp Bánh chưng', kicker: 'Hương Tết', description: 'Những chiếc bánh chưng vuông vức gói lá dong, buộc lạt tre, xếp cao trên bàn gỗ. Bên cạnh là nồi bánh đang sôi và bát nước chấm đậm đà.', meta: ['Bánh chưng', 'Lá dong', 'Nồi bánh'], anchor: [-5.3, 1.4, 11.6], radius: 3.0 },
  { id: 'stall-dao', label: 'Sạp Đào Xuân', kicker: 'Sắc xuân', description: 'Hàng trăm cành đào hồng tươi cắm trong bình gốm, sẵn sàng theo người về thắp sáng góc nhà ngày Tết. Hoa nở đúng hẹn đêm ba mươi.', meta: ['Đào hồng', 'Cành tươi', 'Bình gốm'], anchor: [5.3, 1.4, 11.6], radius: 3.0 },
  { id: 'stall-fruit', label: 'Sạp Trái cây ngày Tết', kicker: 'Vị ngọt đầu xuân', description: 'Bưởi vàng, cam quýt, dưa hấu đỏ mọng và mâm ngũ quả đủ sắc màu. Mỗi loại trái mang một lời cầu may, xếp đầy ắp trên sạp gỗ.', meta: ['Bưởi', 'Dưa hấu', 'Ngũ quả'], anchor: [-5.3, 1.4, 17.1], radius: 3.0 },
  { id: 'stall-lucky', label: 'Sạp Lì xì may mắn', kicker: 'Trao lộc đầu năm', description: 'Phong bao đỏ với những lá thăm an khang xếp trong khay gỗ. Người làng ghé đây xin một phong lì xì, mong năm mới nhiều lộc.', meta: ['Phong bao', 'Lá thăm', 'Lộc xuân'], anchor: [5.3, 1.4, 17.1], radius: 3.0 },
  { id: 'gate', label: 'Cổng làng', kicker: 'Cửa ngõ đầu xuân', description: 'Cây nêu cao vút, câu đối đỏ và hai bên là đèn lồng. Bước qua cổng là con đường lát đá dẫn vào sân đình, còn phía trước là Quán Zen cuối làng.', meta: ['Cây nêu', 'Câu đối', 'Đèn lồng'], anchor: [0, 2.2, 26.4], radius: 4.2 },
  { id: 'dinh', label: 'Đình làng', kicker: 'Trái tim của làng', description: 'Nơi thờ Thành hoàng, họp làng và hò hẹn ngày Tết. Trước hiên đình, sân đá rộng mở cho trẻ con chạy nhảy, người lớn chúc Tết nhau.', meta: ['Đình cổ', 'Sân đá', 'Hội xuân'], anchor: [0, 2.2, -10.2], radius: 5.0 },
  { id: 'quan', label: 'Quán Zen', kicker: 'Ấm trà bên hiên', description: 'Vào qua hai gốc đào trước hiên, chọn một chiếc ghế mây và ngồi ngắm làng. Dưới vòm gỗ xanh có sáu đế trưng bày chờ những chiếc tách mới.', meta: ['Trà sen', 'Nước quả', 'Ghế mây'], anchor: [0, 2.4, 41.0], radius: 5.6 },
];

const WALKABLE: RectArea[] = [
  ...TRAIL_AREAS,
  ...hillAreas,...reachAreas,
  {minX:-19.36,maxX:19.5,minZ:-18.9,maxZ:39.75},
  {minX:-7.42,maxX:7.42,minZ:39,maxZ:49},
  {minX:17,maxX:26.75,minZ:4,maxZ:19.5},
  {minX:11.82,maxX:14.27,minZ:-39,maxZ:-8},
  {minX:32,maxX:57.9,minZ:-3.25,maxZ:-.75},
  {minX:56,maxX:61.8,minZ:-5.3,maxZ:1.3},
  {minX:-30.8,maxX:-19.2,minZ:4.88,maxZ:7.12},
  {minX:-30.8,maxX:-19.2,minZ:-9.88,maxZ:-8.12},
  {minX:-45,maxX:-29.63,minZ:-11.0,maxZ:21.0},
];

const BOXES:RectArea[]=[
  ...TRAIL_BOXES,
  ...hillBoxes,...reachBoxes,
  {minX:-7.96,maxX:-7.2,minZ:-.31,maxZ:1.66},
  {minX:6.96,maxX:7.68,minZ:-.91,maxZ:1.08},
  ...[-4.75,-1.95,1.95,4.75].map(x=>({minX:x-.475,maxX:x+.475,minZ:26.32,maxZ:27.28})),
  {minX:-7.5,maxX:-5,minZ:26.55,maxZ:27.05},
  {minX:5,maxX:7.5,minZ:26.55,maxZ:27.05}
];
const CIRCLES:CircleBlocker[]=[
  ...TRAIL_CIRCLES,
  ...hillCircles,...reachCircles,
  ...beds.map(([x,z,r])=>({x,z,radius:r+.096})),
  {x:0,z:-.4,radius:2.296},{x:5.9,z:1.55,radius:.516},
  ...festivalJars,
  ...[-28.819,-27.289].flatMap(x=>[32.516,34.346,36.633,38.43].map(z=>({x,z,radius:.129}))),
  ...[34.377,36.59].map(z=>({x:-29.675,z,radius:.082})),
  {x:15.2,z:-6.2,radius:.94},{x:24.5,z:-27.6,radius:.873},{x:50.2,z:-10.4,radius:1.021},
  {x:-4.55,z:40.35,radius:.52},{x:4.55,z:40.35,radius:.52},
];

function bridgeHeight(x:number,z:number){
  return stepHeight(x,z,.34);
}

function initialState(): SaveState {
  return {
    picked: [],
    opened: [],turns: {},
    inventory: {},
    luck: 0,
    quests: { lixi: 'available', tea: 'locked', harvest: 'locked' },
    story: restoreStory(),
  };
}

/* -------------------------------------------------------------------------- */
/*  Canvas art                                                                */
/* -------------------------------------------------------------------------- */

function envelopeTexture(glyph: Glyph): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 256, 384);
    bg.addColorStop(0, '#d3222b');
    bg.addColorStop(0.55, '#a8121c');
    bg.addColorStop(1, '#6f0a12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#ffd77a';
    ctx.lineWidth = 7;
    ctx.strokeRect(12, 12, 232, 360);
    ctx.strokeStyle = 'rgba(255,215,122,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, 212, 340);
    // Corner flourishes.
    ctx.strokeStyle = '#ffd77a';
    ctx.lineWidth = 4;
    for (const [cx, cy, sx, sy] of [
      [34, 34, 1, 1],
      [222, 34, -1, 1],
      [34, 350, 1, -1],
      [222, 350, -1, -1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * 26, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + sy * 26);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe4a3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 22px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('LỘC XUÂN', 128, 62);
    ctx.shadowColor = 'rgba(60,8,0,0.55)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffdf8f';
    ctx.font = `700 ${glyph.length > 3 ? 74 : 104}px "Cormorant Garamond", Georgia, serif`;
    ctx.fillText(glyph, 128, 188);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,216,128,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(74, 262);
    ctx.lineTo(182, 262);
    ctx.stroke();
    ctx.fillStyle = '#ffe4a3';
    ctx.font = '600 25px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('LÀNG ZEN', 128, 302);
    ctx.fillStyle = 'rgba(255,228,163,0.8)';
    ctx.font = '500 19px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('Tết Việt sum vầy', 128, 334);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,224,150,0.9)');
    g.addColorStop(0.35, 'rgba(255,170,80,0.32)');
    g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function nameplateTexture(name: string, role: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = 40;
    ctx.beginPath();
    ctx.moveTo(24 + r, 20);
    ctx.lineTo(616 - r, 20);
    ctx.quadraticCurveTo(616, 20, 616, 20 + r);
    ctx.lineTo(616, 172 - r);
    ctx.quadraticCurveTo(616, 172, 616 - r, 172);
    ctx.lineTo(24 + r, 172);
    ctx.quadraticCurveTo(24, 172, 24, 172 - r);
    ctx.lineTo(24, 20 + r);
    ctx.quadraticCurveTo(24, 20, 24 + r, 20);
    ctx.closePath();
    ctx.fillStyle = 'rgba(18,10,22,0.88)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,196,77,0.9)';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe2a0';
    ctx.font = '700 66px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(name, 320, 76);
    ctx.fillStyle = '#f1dcc0';
    ctx.font = '500 31px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(role, 320, 138);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function markerTexture(glyph: '!' | '?', color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,10,22,0.9)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 76px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(glyph, 64, 68);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* -------------------------------------------------------------------------- */
/*  Game                                                                      */
/* -------------------------------------------------------------------------- */

/** A destination offered in the first-person walking picker. */
interface WalkDest {
  id: string;
  label: string;
  x: number;
  z: number;
}

/** Live state of one guided walk from the picker to its destination. */
interface GuidedWalk {
  id: string;
  label: string;
  /** Start point followed by every highlighted step on the route. */
  points: [number, number][];
  /** Index of the next step to reach (1 ... points.length - 1). */
  index: number;
  group: THREE.Group;
  rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  dots: HTMLElement[];
  countEl: HTMLElement;
  lastCount: string;
  stuck: number;
  lastX: number;
  lastZ: number;
}

export class RpgGame {
  readonly explorer: Explorer;
  private readonly world: World;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly onExitRequest: () => void;

  private readonly root: HTMLDivElement;
  private readonly trackerTitle: HTMLDivElement;
  private readonly trackerObjective: HTMLDivElement;
  private readonly trackerProgress: HTMLDivElement;
  private readonly trackerDots: HTMLDivElement;
  private readonly trackerStory: HTMLDivElement;
  private readonly trackerStoryText: HTMLSpanElement;
  private readonly luckEl: HTMLSpanElement;
  private readonly zoneEl: HTMLDivElement;
  private readonly promptEl: HTMLDivElement;
  private readonly promptText: HTMLSpanElement;
  private readonly rewardEl: HTMLDivElement;
  private readonly rewardGlyph: HTMLDivElement;
  private readonly rewardTitle: HTMLDivElement;
  private readonly rewardDesc: HTMLDivElement;
  private readonly announceEl: HTMLDivElement;
  private readonly lockHint: HTMLDivElement;
  private readonly dialogLayer: HTMLDivElement;
  private readonly dialogPanel: HTMLDivElement;
  private readonly dialogSeal: HTMLDivElement;
  private readonly dialogSpeaker: HTMLDivElement;
  private readonly dialogRole: HTMLDivElement;
  private readonly dialogText: HTMLParagraphElement;
  private readonly dialogMeta: HTMLUListElement;
  private readonly dialogChoices: HTMLDivElement;
  private readonly dialogClose: HTMLButtonElement;
  private readonly journalLayer: HTMLDivElement;
  private readonly journalPanel: HTMLDivElement;
  private readonly journalBody: HTMLDivElement;
  private readonly actionBtn: HTMLButtonElement;
  private readonly actionLabel: HTMLSpanElement;
  private readonly touchEl: HTMLDivElement;
  private readonly joystickEl: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly reticleEl: HTMLDivElement;

  private state: SaveState;
  private active = false;
  private dialogOpen = false;
  private journalOpen = false;
  private returnFocus: HTMLElement | null = null;
  private target: Target | null = null;
  private lastPromptKey = '';
  private lastZone = '';
  private lastTrackerKey = '';
  private rewardTimer = 0;
  private reduced: boolean;

  private envelopes: Envelope[] = [];
  private readonly markers: Record<NpcId, THREE.Sprite> = { baTu: null!, coUt: null!, ongBay: null! };
  private readonly plates: Partial<Record<NpcId, { sprite: THREE.Sprite; mat: THREE.SpriteMaterial }>> = {};
  private readonly npcGroups: Record<NpcId, THREE.Group>;
  private readonly npcBase: Record<NpcId, number> = { baTu: 0.67, coUt: 1.65, ongBay: 2.21 };
  private readonly textures: THREE.Texture[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly envMat: Record<Glyph, THREE.MeshStandardMaterial>;
  private readonly glowMat: THREE.SpriteMaterial;
  private markerAvailMat!: THREE.SpriteMaterial;
  private markerReadyMat!: THREE.SpriteMaterial;
  private markerNoneMat!: THREE.SpriteMaterial;
  private viewModel: THREE.Group;
  private readonly carried: ReturnType<typeof handLamp>;
  private inspecting=false;
  private readonly atlas:ReturnType<typeof villageMap>;
  private readonly walkSelect: HTMLSelectElement;
  private readonly walkSteps: HTMLElement;
  private readonly walkDest: Record<string, WalkDest> = {};
  private walk: GuidedWalk | null = null;
  private burst: { points: THREE.Points; mat: THREE.PointsMaterial; geo: THREE.BufferGeometry; vel: Float32Array; age: number } | null = null;
  private audio: AudioContext | null = null;
  private packetCleanup:(()=>void)|null=null;
  get minigameOpen(){return !!(this.packetCleanup||this.tradeCleanup)}
  private tradeCleanup: (() => void) | null = null;
  private readonly conversation: Conversation;
  private readonly dialogSkip: HTMLButtonElement;
  private pickAim: { yaw: number; pitch: number; x: number; z: number } | null = null;
  private journalReturn: HTMLElement | null = null;
  private readonly boundResize: () => void;

  // Reusable scratch
  private readonly fwd = new THREE.Vector3();
  private readonly workFwd = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly proj = new THREE.Vector3();

  constructor(options: RpgOptions) {
    this.world = options.world;
    this.camera = options.camera;
    this.conversation = new Conversation(this.camera);
    this.canvas = options.canvas;
    this.onExitRequest = options.onExitRequest;
    this.reduced = options.reducedMotion;
    this.npcGroups = options.world.npcs;
    this.state = this.loadState();
    for(const def of BUILDINGS){
      const h=rooms.find(site=>roomId(site)===def.id),stall=market.find(site=>site.id===def.id);
      if(!h&&!stall)continue;
      const [x,z]=h?doorstep(h,.13):local(stall!,0,.98);
      def.anchor=[x,h?1.62:1.4,z];
    }

    /* ------------------------------ DOM scaffold ----------------------------- */
    this.root = el('div', 'rpg');
    this.root.id = 'rpg-root';
    this.root.hidden = true;

    const hudWrap = el('div', 'rpg__hud');
    const tracker = el('section', 'rpg-tracker');
    tracker.setAttribute('aria-label', 'Hành trình đầu xuân');
    const eyebrow = el('div', 'rpg-tracker__eyebrow', 'Hành trình đầu xuân');
    const luckRow = el('button', 'rpg-tracker__luck');
    luckRow.type = 'button';
    const luckIcon = el('span', 'rpg-tracker__luckIcon', 'Lộc');
    this.luckEl = el('span', 'rpg-tracker__luckNum', '0');
    luckRow.append(luckIcon, this.luckEl);
    const trackBody = el('div', 'rpg-tracker__body');
    trackBody.id='rpg-objectives';
    luckRow.setAttribute('aria-controls',trackBody.id);
    const showObjectives=(visible:boolean)=>{
      trackBody.hidden=!visible;
      luckRow.setAttribute('aria-expanded',String(visible));
      luckRow.title=visible?'Thu gọn hành trình':'Hiện hành trình';
    };
    showObjectives(!matchMedia('(pointer:coarse) and (max-height:610px)').matches);
    luckRow.addEventListener('click',()=>showObjectives(!!trackBody.hidden));
    this.trackerTitle = el('div', 'rpg-tracker__title', '');
    this.trackerObjective = el('div', 'rpg-tracker__objective', '');
    this.trackerProgress = el('div', 'rpg-tracker__progress', '');
    this.trackerDots = el('div', 'rpg-tracker__dots');
    this.trackerStory = el('div', 'rpg-tracker__story');
    this.trackerStoryText = el('span', 'rpg-tracker__storyText', '');
    this.trackerStory.append(
      el('span', 'rpg-tracker__storyLabel', 'Gốm & trà'),
      el('span', 'rpg-tracker__storySep', ' · '),
      this.trackerStoryText,
    );
    trackBody.append(this.trackerTitle, this.trackerObjective, this.trackerProgress, this.trackerDots, this.trackerStory);
    const trackerActions = el('div', 'rpg-tracker__actions');
    const journalBtn = el('button', 'rpg-chipbtn', 'Sổ tay · Q');
    journalBtn.type = 'button';
    journalBtn.addEventListener('click', () => this.openJournal());
    const exitBtn = el('button', 'rpg-chipbtn rpg-chipbtn--ghost', 'Rời làng');
    exitBtn.append(el('span', 'rpg-shortcut', ' · Esc'));
    exitBtn.type = 'button';
    exitBtn.addEventListener('click', () => this.onExitRequest());
    this.atlas=villageMap(id=>this.visit(id),()=>{
      if(this.active)this.explorer.setEnabled(!this.dialogOpen&&!this.journalOpen);
    });
    this.root.append(this.atlas.dialog);
    const mapBtn=el('button','rpg-chipbtn','Bản đồ');
    mapBtn.append(el('span','rpg-shortcut',' · M'));
    mapBtn.type='button';
    mapBtn.addEventListener('click',()=>this.openMap());
    trackerActions.append(journalBtn,mapBtn,exitBtn);
    tracker.append(eyebrow, luckRow, trackBody, trackerActions);

    this.zoneEl = el('div', 'rpg-zone');
    const zoneDot = el('span', 'rpg-zone__dot');
    const zoneText = el('span', 'rpg-zone__text', 'Sân đình');
    this.zoneEl.append(zoneDot, zoneText);

    this.reticleEl = el('div', 'rpg-reticle');
    this.reticleEl.setAttribute('aria-hidden', 'true');
    const reticleDot = el('span', 'rpg-reticle__dot');
    this.reticleEl.append(reticleDot);

    this.promptEl = el('div', 'rpg-prompt');
    this.promptEl.hidden = true;
    const kbd = el('kbd', 'rpg-prompt__key', 'E');
    this.promptText = el('span', 'rpg-prompt__text', '');
    this.promptEl.append(kbd, this.promptText);

    const legend = el('div', 'rpg-legend');
    for (const [keys, label] of [
      ['W A S D', 'Di chuyển'],
      ['Chuột', 'Nhìn quanh'],
      ['E', 'Tương tác'],
      ['Shift', 'Chạy'],
      ['Q', 'Sổ tay'],
    ] as const) {
      const item = el('span', 'rpg-legend__item');
      item.append(el('kbd', 'rpg-legend__key', keys), el('span', 'rpg-legend__label', label));
      legend.append(item);
    }

    this.lockHint = el('div', 'rpg-lockhint', 'Nhấp vào khung cảnh để khóa nhìn · hoặc kéo chuột để ngoái nhìn');

    this.rewardEl = el('div', 'rpg-reward');
    this.rewardEl.setAttribute('role', 'status');
    this.rewardGlyph = el('div', 'rpg-reward__glyph', 'LỘC');
    const rewardBody = el('div', 'rpg-reward__body');
    const rewardNote = el('div', 'rpg-reward__note', 'Phần thưởng giả lập');
    this.rewardTitle = el('div', 'rpg-reward__title', '');
    this.rewardDesc = el('div', 'rpg-reward__desc', '');
    rewardBody.append(rewardNote, this.rewardTitle, this.rewardDesc);
    const chip=el('button','packet-chip','Mở lì xì · L');
    chip.type='button';
    chip.onclick=()=>this.openGreeting();
    rewardBody.append(chip);
    this.rewardEl.append(this.rewardGlyph, rewardBody);

    this.announceEl = el('div', 'rpg-sr');
    this.announceEl.setAttribute('aria-live', 'polite');
    this.announceEl.setAttribute('aria-atomic', 'true');

    /* -------------------------------- Dialogue ------------------------------- */
    this.dialogLayer = el('div', 'rpg-modal rpg-dialog-layer');
    this.dialogLayer.hidden = true;
    this.dialogPanel = el('div', 'rpg-dialog');
    this.dialogPanel.setAttribute('role', 'dialog');
    this.dialogPanel.setAttribute('aria-modal', 'true');
    this.dialogPanel.setAttribute('aria-label', 'Hội thoại');
    const dialogHead = el('div', 'rpg-dialog__head');
    this.dialogSeal = el('div', 'rpg-seal', '');
    this.dialogSeal.setAttribute('aria-hidden', 'true');
    const dialogWho = el('div', 'rpg-dialog__who');
    this.dialogSpeaker = el('div', 'rpg-dialog__speaker', '');
    this.dialogRole = el('div', 'rpg-dialog__role', '');
    dialogWho.append(this.dialogSpeaker, this.dialogRole);
    this.dialogClose = el('button', 'rpg-close', '×');
    this.dialogClose.type = 'button';
    this.dialogClose.setAttribute('aria-label', 'Đóng hội thoại');
    this.dialogClose.addEventListener('click', () => this.closeDialog());
    this.dialogSkip = el('button', 'rpg-skip', 'Bỏ qua chuyển cảnh');
    this.dialogSkip.type = 'button';
    this.dialogSkip.hidden = true;
    this.dialogSkip.addEventListener('click', () => {
      this.conversation.skip();
      this.announce('Đã bỏ qua chuyển cảnh.');
    });
    dialogHead.append(this.dialogSeal, dialogWho, this.dialogSkip, this.dialogClose);
    this.dialogText = el('p', 'rpg-dialog__text', '');
    this.dialogText.id = 'line-of-dialogue';
    this.dialogSpeaker.id = 'name-of-speaker';
    this.dialogPanel.setAttribute('aria-labelledby',this.dialogSpeaker.id);
    this.dialogPanel.setAttribute('aria-describedby',this.dialogText.id);
    this.dialogText.setAttribute('aria-live','polite');
    this.dialogMeta = el('ul', 'rpg-dialog__meta');
    this.dialogMeta.hidden = true;
    this.dialogChoices = el('div', 'rpg-dialog__choices');
    this.dialogPanel.append(dialogHead, this.dialogText, this.dialogMeta, this.dialogChoices);
    this.dialogLayer.append(this.dialogPanel);

    /* -------------------------------- Journal -------------------------------- */
    this.journalLayer = el('div', 'rpg-modal rpg-journal-layer');
    this.journalLayer.hidden = true;
    this.journalPanel = el('div', 'rpg-journal');
    this.journalPanel.setAttribute('role', 'dialog');
    this.journalPanel.setAttribute('aria-modal', 'true');
    this.journalPanel.setAttribute('aria-label', 'Sổ tay mùa xuân');
    const jHead = el('div', 'rpg-journal__head');
    const jTitleWrap = el('div');
    jTitleWrap.append(el('div', 'rpg-journal__eyebrow', 'Lữ khách mùa xuân'), el('h2', 'rpg-journal__title', 'Sổ tay đầu xuân'));
    const jClose = el('button', 'rpg-close', '×');
    jClose.type = 'button';
    jClose.setAttribute('aria-label', 'Đóng sổ tay');
    jClose.addEventListener('click', () => this.closeJournal());
    jHead.append(jTitleWrap, jClose);
    this.journalBody = el('div', 'rpg-journal__body');
    const jFoot = el('div', 'rpg-journal__foot');
    const resetBtn = el('button', 'rpg-chipbtn rpg-chipbtn--ghost', 'Chơi lại từ đầu');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => this.resetProgress());
    const jDone = el('button', 'rpg-btn rpg-btn--primary', 'Tiếp tục dạo bước');
    jDone.type = 'button';
    jDone.addEventListener('click', () => this.closeJournal());
    jFoot.append(resetBtn, jDone);
    this.journalPanel.append(jHead, this.journalBody, jFoot);
    this.journalLayer.append(this.journalPanel);
    this.journalLayer.addEventListener('click', (event) => {
      if (event.target === this.journalLayer) this.closeJournal();
    });

    /* --------------------------------- Touch --------------------------------- */
    this.touchEl = el('div', 'rpg-touch');
    this.joystickEl = el('div', 'rpg-joystick');
    this.joystickEl.setAttribute('aria-hidden', 'true');
    this.joystickKnob = el('div', 'rpg-joystick__knob');
    this.joystickEl.append(this.joystickKnob);
    const touchActions = el('div', 'rpg-touch__actions');
    this.actionBtn = el('button', 'rpg-actionbtn', '');
    this.actionBtn.type = 'button';
    this.actionBtn.setAttribute('aria-label', 'Tương tác');
    const actionIcon = el('span', 'rpg-actionbtn__icon', '✦');
    this.actionLabel = el('span', 'rpg-actionbtn__label', 'Tương tác');
    this.actionBtn.append(actionIcon, this.actionLabel);
    this.actionBtn.addEventListener('click', () => this.interact());
    const touchJournal = el('button', 'rpg-touch__journal', 'Sổ tay');
    touchJournal.type = 'button';
    touchJournal.addEventListener('click', () => this.openJournal());
    touchActions.append(touchJournal, this.actionBtn);
    this.touchEl.append(this.joystickEl, touchActions);

    hudWrap.append(tracker, this.zoneEl, this.reticleEl, this.promptEl, legend, this.lockHint, this.rewardEl, this.touchEl);

    /* ----------------------------- Guided walking ----------------------------- */
    // A destination picker for first-person mode. Choosing a place plans a route
    // along the village lanes, then walks the visitor there step by step with
    // rings on the ground and a progress strip in the HUD. Nothing teleports.
    const walkPlaces: WalkDest[] = [
      { id: 'sanmai', label: 'Sân đình · bên cây mai', x: 0, z: 8.6 },
      { id: 'market', label: 'Chợ Tết', x: 0, z: 22.7 },
      { id: 'bridge', label: 'Cầu Nguyệt', x: -24.5, z: 6 },
      { id: 'fields', label: 'Đồng lúa', x: 12.74, z: -23 },
      { id: 'spring', label: 'Suối Trúc', x: 42.8, z: 9.0 },
      { id: 'summit', label: 'Đỉnh núi', x: 59.8, z: -2 },
      ...reachStops,
    ];
    for (const d of walkPlaces) this.walkDest[d.id] = d;
    const walkHouses: WalkDest[] = [];
    for (const h of rooms.slice().sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0))) {
      const [hx, hz] = doorstep(h, 2.06);
      const id = roomId(h);
      if (this.walkDest[id]) continue;
      const d: WalkDest = { id, label: h.sign ?? 'Đình làng', x: hx, z: hz };
      this.walkDest[id] = d;
      walkHouses.push(d);
    }
    const walkBar = el('div', 'rpg-walkbar');
    const walkHead = el('div', 'rpg-walkbar__head');
    const walkLabel = el('label', 'rpg-walkbar__label', 'Đi bộ tới');
    walkLabel.htmlFor = 'rpg-walk-dest';
    this.walkSelect = el('select', 'rpg-walkbar__select');
    this.walkSelect.id = 'rpg-walk-dest';
    this.walkSelect.setAttribute('aria-label', 'Chọn địa điểm để đi bộ tới');
    const walkPlaceholder = el('option', undefined, 'Chọn điểm đến…');
    walkPlaceholder.value = '';
    this.walkSelect.append(walkPlaceholder);
    const addWalkGroup = (title: string, items: WalkDest[]): void => {
      if (!items.length) return;
      const group = el('optgroup');
      group.label = title;
      for (const d of items) {
        const option = el('option', undefined, d.label);
        option.value = d.id;
        group.append(option);
      }
      this.walkSelect.append(group);
    };
    addWalkGroup('Địa danh', walkPlaces);
    addWalkGroup('Ngôi nhà', walkHouses);
    this.walkSelect.addEventListener('change', () => {
      const id = this.walkSelect.value;
      // Hand the keyboard straight back to the walk so WASD steers and the
      // arrow keys never flip the dropdown to another destination.
      this.walkSelect.blur();
      if (id) this.startWalk(id);
    });
    walkHead.append(walkLabel, this.walkSelect);
    this.walkSteps = el('div', 'rpg-walkbar__steps');
    this.walkSteps.hidden = true;
    walkBar.append(walkHead, this.walkSteps);
    hudWrap.append(walkBar);

    this.root.append(hudWrap, this.dialogLayer, this.journalLayer, this.announceEl);
    document.body.append(this.root);

    /* ------------------------------- Explorer -------------------------------- */
    this.explorer = new Explorer({
      camera: this.camera,
      canvas: this.canvas,
      walkable: WALKABLE,
      boxes: BOXES,
      circles: [...CIRCLES,...floraSolids],
      heightAt: bridgeHeight,
      reducedMotion: this.reduced,
      onLockChange: (locked) => {
        this.root.classList.toggle('is-locked', locked);
        this.lockHint.textContent = locked ? 'Đang khóa nhìn · Esc để dạo cảnh' : 'Nhấp vào khung cảnh để khóa nhìn · hoặc kéo chuột để ngoái nhìn';
      },
    });

    /* -------------------------- Envelope materials --------------------------- */
    this.envMat = {} as Record<Glyph, THREE.MeshStandardMaterial>;
    for (const glyph of ['LỘC', 'TÀI', 'AN', 'PHÚC'] as Glyph[]) {
      const tex = envelopeTexture(glyph);
      this.textures.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color('#ff5a2a'),
        emissiveMap: tex,
        emissiveIntensity: 0.42,
        roughness: 0.58,
        metalness: 0.1,
      });
      this.materials.push(mat);
      this.envMat[glyph] = mat;
    }
    const glowTex = glowTexture();
    this.textures.push(glowTex);
    this.glowMat = new THREE.SpriteMaterial({ map: glowTex, color: '#ffcf7a', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    this.materials.push(this.glowMat);

    this.buildEnvelopes();
    this.buildMarkers();
    this.carried = handLamp(this.world.scene, this.camera);
    this.viewModel = this.carried.group;

    /* --------------------------------- Events -------------------------------- */
    this.boundResize = () => this.onResize();
    window.addEventListener('resize', this.boundResize);
    const onCanvasMouseDown = (event: MouseEvent): void => {
      if (!this.active || this.dialogOpen || this.journalOpen) return;
      if (event.button === 0 && this.explorer.locked) this.interact();
    };
    this.canvas.addEventListener('mousedown', onCanvasMouseDown);
    this.root.addEventListener('pointerdown', (event) => {
      // Keep pointer-lock clicks inside the HUD from being read as world clicks.
      if (event.target !== document.body && (event.target as HTMLElement).closest('.rpg')) event.stopPropagation();
    });
    this.bindJoystick();

    this.refreshHud(true);
    this.applyPickedVisuals();
  }

  /* ------------------------------ Save / state ------------------------------ */

  private loadState(): SaveState {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return initialState();
      const data = JSON.parse(raw) as Partial<SaveState> | null;
      if (!data || typeof data !== 'object') return initialState();
      const base = initialState();
      const ids = new Set(LIXI_DEFS.map((d) => d.id));
      const picked = Array.isArray(data.picked) ? data.picked.filter((id): id is string => typeof id === 'string' && ids.has(id)) : [];
      const inventory: Record<string, number> = {};
      if (data.inventory && typeof data.inventory === 'object') {
        for (const [key, value] of Object.entries(data.inventory)) {
          if (typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1000 && key.length < 60) inventory[key.slice(0, 60)] = Math.floor(value);
        }
      }
      const statuses: QuestStatus[] = ['locked', 'available', 'active', 'ready', 'done'];
      const quests = { ...base.quests };
      for (const q of ['lixi', 'tea', 'harvest'] as QuestId[]) {
        const status = data.quests?.[q];
        if (typeof status === 'string' && (statuses as string[]).includes(status)) quests[q] = status as QuestStatus;
      }
      const luck = typeof data.luck === 'number' && Number.isFinite(data.luck) ? Math.max(0, Math.floor(data.luck)) : 0;
      const opened=Array.from(new Set(Array.isArray(data.opened)?data.opened.filter(id=>picked.includes(id)):[]));
      const turns:Record<string,number[]>={};
      for(const id of picked){
        const a=data.turns?.[id];
        if(!opened.includes(id)&&Array.isArray(a)&&a.length===3&&a.every(v=>Number.isInteger(v)&&v>=0&&v<4))turns[id]=a;
      }
      return { picked: Array.from(new Set(picked)),opened,turns, inventory, luck, quests, story: restoreStory(data.story) };
    } catch {
      return initialState();
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // Storage may be unavailable (private mode); the session still works.
    }
  }

  private syncQuests(): void {
    const q = this.state.quests;
    const picked = this.state.picked.length;
    if (q.lixi === 'active' && picked >= 3) q.lixi = 'ready';
    if (q.harvest === 'active' && picked >= 8) q.harvest = 'ready';
  }

  private addItem(name: string, delta: number): void {
    const next = (this.state.inventory[name] ?? 0) + delta;
    if (next <= 0) delete this.state.inventory[name];
    else this.state.inventory[name] = next;
  }

  /* ----------------------------- 3D envelopes ------------------------------ */

  private buildEnvelopes(): void {
    const bodyGeo = new THREE.BoxGeometry(0.31, 0.46, 0.026);
    const cordGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.5, 5);
    const beadGeo = new THREE.SphereGeometry(0.032, 8, 6);
    const tasselGeo = new THREE.CylinderGeometry(0.024, 0.012, 0.17, 7);
    this.geometries.push(bodyGeo, cordGeo, beadGeo, tasselGeo);
    const cordMat = new THREE.MeshStandardMaterial({ color: '#e8b85a', metalness: 0.55, roughness: 0.4, emissive: '#4a2c08', emissiveIntensity: 0.5 });
    const tasselMat = new THREE.MeshStandardMaterial({ color: '#c0202a', roughness: 0.7, emissive: '#4a0a0e', emissiveIntensity: 0.5 });
    this.materials.push(cordMat, tasselMat);
    const treeZ = -0.4;
    LIXI_DEFS.forEach((def, index) => {
      const az = THREE.MathUtils.degToRad(def.azimuth);
      const x = Math.sin(az) * def.radius;
      const z = treeZ + Math.cos(az) * def.radius;
      const reward = REWARDS[def.reward % REWARDS.length];
      const group = new THREE.Group();
      group.position.set(x, def.height, z);
      group.name = def.id;
      const body = new THREE.Mesh(bodyGeo, this.envMat[reward.glyph]);
      body.castShadow = false;
      body.rotation.y = az + Math.PI; // face outward, toward the plaza
      group.add(body);
      const cord = new THREE.Mesh(cordGeo, cordMat);
      cord.position.y = 0.46;
      group.add(cord);
      const bead = new THREE.Mesh(beadGeo, cordMat);
      bead.position.y = -0.245;
      group.add(bead);
      const tassel = new THREE.Mesh(tasselGeo, tasselMat);
      tassel.position.y = -0.36;
      group.add(tassel);
      const glow = new THREE.Sprite(this.glowMat);
      glow.scale.setScalar(1.05);
      glow.position.set(0, 0.02, -0.02);
      group.add(glow);
      this.world.scene.add(group);
      const center = new THREE.Vector3(x, def.height, z);
      this.envelopes.push({ def, reward, group, center, glow, baseY: def.height });
      group.userData.index = index;
    });
  }

  private buildMarkers(): void {
    const availTex = markerTexture('!', '#ffd166');
    const readyTex = markerTexture('?', '#8be0a4');
    this.textures.push(availTex, readyTex);
    this.markerAvailMat = new THREE.SpriteMaterial({ map: availTex, transparent: true, depthTest: false, depthWrite: false });
    this.markerReadyMat = new THREE.SpriteMaterial({ map: readyTex, transparent: true, depthTest: false, depthWrite: false });
    const names = Object.keys(NPC_META) as NpcId[];
    for (const id of names) {
      const meta = NPC_META[id];
      const plateTex = nameplateTexture(meta.name, meta.role);
      this.textures.push(plateTex);
      const plateMat = new THREE.SpriteMaterial({ map: plateTex, transparent: true, depthTest: false, depthWrite: false });
      this.materials.push(plateMat);
      const plate = new THREE.Sprite(plateMat);
      // Final world size is set per frame in update(): capped screen width so the
      // nameplate stays legible in first person without swallowing the view.
      plate.visible = false;
      plate.scale.set(1.4, 0.42, 1);
      plate.position.set(0, 2.42, 0);
      plate.renderOrder = 20;
      this.npcGroups[id].add(plate);
      this.plates[id] = { sprite: plate, mat: plateMat };

      const marker = new THREE.Sprite(this.markerAvailMat);
      marker.scale.setScalar(0.44);
      marker.position.set(0, 3.06, 0);
      marker.renderOrder = 21;
      marker.visible = false;
      this.npcGroups[id].add(marker);
      this.markers[id] = marker;
    }
    this.materials.push(this.markerAvailMat, this.markerReadyMat);
    this.markerNoneMat = new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.materials.push(this.markerNoneMat);
  }

  /* -------------------------------- Lifecycle ------------------------------- */

  enter(spawn?: { x: number; z: number; yaw?: number; pitch?: number }): void {
    if (this.active) return;
    this.active = true;
    this.root.hidden = false;
    document.body.classList.add('is-exploring');
    this.world.scene.add(this.camera);
    this.setInspection(false);
    this.explorer.enter(spawn ?? { x: 0, z: 8.6, yaw: this.camera.aspect < 0.85 ? 0.54 : 0.09, pitch: 0.1 });
    this.explorer.setReducedMotion(this.reduced);
    this.lastPromptKey = 'enter';
    this.lastZone = '';
    this.lastTrackerKey = '';
    this.refreshHud(true);
    this.announce('Chào mừng đến sân đình. Hãy trò chuyện với Bà Tư hoặc hái những phong lì xì trên cây mai.');
    window.setTimeout(() => this.explorer.requestLock(), 30);
  }

  exit(): void {
    if (!this.active) return;
    this.packetCleanup?.();
    if (this.tradeCleanup) {
      const cancel = this.tradeCleanup;
      this.tradeCleanup = null;
      cancel();
    }
    if (this.walk) this.cancelWalk(false);
    if(this.atlas.dialog.open)this.atlas.dialog.close();
    this.closeDialog(true);
    this.closeJournal(true);
    this.active = false;
    this.explorer.exit();
    this.root.classList.remove('is-seated');
    this.viewModel.visible = false;
    for (const id of Object.keys(this.markers) as NpcId[]) {
      this.markers[id].visible = this.plates[id]!.sprite.visible = false;
      this.npcGroups[id].userData.engaged=false;
    }
    this.target = null;
    this.updateTargetUi(null);
    this.rewardEl.classList.remove('is-visible');
    this.world.scene.remove(this.camera);
    this.root.hidden = true;
    this.root.classList.remove('is-locked');
    document.body.classList.remove('is-exploring');
    this.hideBurst();
  }

  setReducedMotion(value: boolean): void {
    this.reduced = value;
    this.explorer.setReducedMotion(value);
  }

  dispose(): void {
    this.exit();
    window.removeEventListener('resize', this.boundResize);
    window.clearTimeout(this.rewardTimer);
    this.carried.dispose();
    this.explorer.dispose();
    this.hideBurst();
    for (const env of this.envelopes) this.world.scene.remove(env.group);
    for (const geo of this.geometries) geo.dispose();
    for (const mat of this.materials) mat.dispose();
    for (const tex of this.textures) tex.dispose();
    this.root.remove();
  }

  private onResize(): void {
    // Explorer reads camera.aspect from the shared camera; nothing else to do.
  }

  /* --------------------------------- Input --------------------------------- */

  setInspection(value:boolean):void{
    if(this.dialogOpen||this.journalOpen)return;
    this.inspecting=value;
    this.viewModel.visible=this.active&&!value&&!this.explorer.seated;
    const hud=this.root.querySelector<HTMLElement>('.rpg__hud');
    if(hud)hud.style.visibility=value?'hidden':'';
    this.refreshHud(true);
  }

  openMap(){
    if(!this.active||this.dialogOpen||this.journalOpen||this.atlas.dialog.open)return;
    if (this.walk) this.cancelWalk(false);
    this.explorer.stand(true);
    this.explorer.setEnabled(false);
    this.atlas.open(this.camera.position.x,this.camera.position.z,this.explorer.facing.yaw);
  }

  visit(id:string){
    const h=rooms.find(site=>roomId(site)===id);
    const spots:Record<string,[number,number,number,number]>={
      market:[0,22.7,0,-.047], summit:[59.8,-2,Math.PI/2,-.159],
      fields:[12.74,-23,0,-.075], bridge:[-24.5,6,Math.PI/2,-.173],
      spring:[42.8,9.0,0,-.1]
    };
    for(const p of reachStops)spots[p.id]=[p.x,p.z,p.yaw,p.pitch];
    if(h){
      const [x,z]=doorstep(h,2.06);
      this.teleport(x,z,h.rotationY??0,-.116);
    }else if(Object.hasOwn(spots,id))this.teleport(...spots[id]);
    else return false;
    this.setInspection(false);
    this.target=this.findTarget();
    this.updateTargetUi(this.target);
    return true;
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (this.walk && !event.repeat && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) {
      // Taking the reins: any manual movement ends the guided walk, and the
      // Explorer handles the key as usual from here.
      this.cancelWalk(false);
      return false;
    }
    if(event.code==='KeyM'&&!event.repeat){
      if(this.atlas.dialog.open)this.atlas.dialog.close();else this.openMap();
      return true;
    }
    if(this.atlas.dialog.open)return false;
    if(event.code==='KeyH'&&!event.repeat){this.setInspection(!this.inspecting);return true;}
    if (event.key === 'Tab' && (this.dialogOpen || this.journalOpen)) {
      this.trapFocus(event);
      return true;
    }
    if (event.key === 'Escape') {
      return this.handleEscape();
    }
    if (this.dialogOpen || this.journalOpen) return false;
    if (event.key === 'Enter' && event.target instanceof HTMLButtonElement) return false;
    if (event.code === 'KeyE' || event.key === 'Enter') {
      if(!event.repeat)this.interact();
      return true;
    }
    if (event.code === 'KeyL'){if(!event.repeat)this.openGreeting();return true;}
    if (event.code === 'KeyQ') {
      this.openJournal();
      return true;
    }
    return false;
  }

  handleEscape(): boolean {
    if(this.packetCleanup){this.packetCleanup();return true;}
    if(this.tradeCleanup){this.tradeCleanup();this.tradeCleanup=null;this.explorer.setEnabled(true);return true;}
    if (this.dialogOpen) {
      this.closeDialog();
      return true;
    }
    if (this.journalOpen) {
      this.closeJournal();
      return true;
    }
    if(this.atlas.dialog.open){this.atlas.dialog.close();return true;}
    if(this.explorer.seated){this.explorer.stand();return true;}
    if (this.walk) {
      this.cancelWalk(false);
      return true;
    }
    if (!this.active) return false;
    return false;
  }

  interact(): void {
    if (!this.active || this.dialogOpen || this.journalOpen) return;
    if (this.walk) this.cancelWalk(false);
    if (this.explorer.seated){this.explorer.stand();return;}
    if (!this.explorer.locked) this.explorer.requestLock();
    if(this.atlas.dialog.open)return;
    const target=this.findTarget();
    if(!target){
      if(this.pickAim){
        const hint='Phong lì xì này đã hái rồi — xoay nhẹ hướng nhìn hoặc bước sang chỗ khác để chọn phong kế tiếp.';
        this.toAst(hint);this.announce(hint);
      }
      return;
    }
    if(target.kind==='seat'){
      const chair=seats.find(s=>s.id===target.id);
      if(!chair)return;
      this.explorer.sit(chair);
      this.announce('Đã ngồi tại '+chair.label+'. Dùng phím mũi tên hoặc kéo để nhìn quanh. Nhấn E hoặc di chuyển để đứng dậy.');
      this.target=this.findTarget();this.updateTargetUi(this.target);
      return;
    }
    if(target.kind==='door'){
      const h=rooms.find(site=>roomId(site)===target.id);
      if(!h?.door)return;
      if(!canSwing(h,this.camera.position.x,this.camera.position.z)){
        this.announce('Lùi lại để mở hoặc đóng cửa');
        return;
      }
      h.door.open=!h.door.open;
      this.announce((h.door.open?'Đã mở cửa · ':'Đã đóng cửa · ')+target.label);
      this.target=this.findTarget();this.updateTargetUi(this.target);
      return;
    }
    if (target.kind === 'lixi') {
      this.pickLixi(target.id);
      return;
    }
    if (target.kind === 'work') {
      this.interactWork(target.id as Work);
      return;
    }
    if (target.kind === 'npc') {
      const group=this.npcGroups[target.id as NpcId];
      group.userData.greet?.();
      this.conversation.begin(group);
      this.openDialog(this.npcDialog(target.id as NpcId), true);
      return;
    }
    if (target.kind === 'building') {
      const def = BUILDINGS.find((b) => b.id === target.id);
      if (!def) return;
      const stop = DESTINATIONS.find(d => d.id === def.id);
      const stamp = 'Dấu mộc · ' + def.label;
      const fresh = stop && !this.state.inventory[stamp];
      this.openDialog({
        speaker: def.label,
        role: def.kicker,
        seal: def.label.charAt(0),
        text: def.description,
        meta: def.meta,
        choices: fresh ? [
          this.choice('stamp', 'Đóng dấu vào sổ tay', () => {
            this.state.inventory[stamp] = 1;
            this.afterStateChange('item');
            this.announce('Đã lưu dấu mộc ' + def.label);
            return null;
          }, true),
          this.choice('close', 'Để lần sau', () => null),
        ] : [this.choice('close', stop ? 'Đã lưu dấu · Đi tiếp' : 'Tiếp tục dạo bước', () => null, true)],
      });
    }
  }

  /* ------------------------------- Lì xì pick ------------------------------- */

  private interactWork(id: Work): void {
    const s = this.state.story;
    if (id === 'pottery') {
      this.openTrade('pottery');
      return;
    }
    const line = (text: string, speaker = 'Gốm & trà', role = 'Lời hẹn đầu xuân', seal = '茶', meta?: string[]): DialogNode => ({
      speaker, role, seal, text, meta,
      choices: [this.choice('story-note', 'Ta sẽ đi tiếp', () => null, true)],
    });
    if (id === 'water') {
      this.world.ripple(42.8,6.971,.175);
      if (s.water) {
        this.openDialog(line('Bình nước suối Trúc vẫn đầy trong túi con. Chặng kế tiếp là bàn trà sen ở Trà chiều, bên kia Cầu nguyệt.', 'Suối Trúc', 'Mạch nước dưới chân núi', '水'));
        return;
      }
      if (!s.cup) {
        this.openDialog(line('Nước suối Trúc mát lành, nhưng con hãy ghé Gốm Làng Zen nặn một chiếc chén trước đã — có chén rồi mới hứng được nước mang về pha trà.', 'Suối Trúc', 'Mạch nước dưới chân núi', '水'));
        return;
      }
      s.water = true;
      this.addItem('Nước suối Trúc', 1);
      this.state.luck += 30;
      this.afterStateChange('item');
      this.announce('Đã hứng Nước suối Trúc. Nhận 30 lộc may. Hãy mang qua cầu tới Trà chiều để pha trà.');
      this.openDialog(line('Con nghiêng bình hứng dòng nước trong mát từ máng tre. Nước suối Trúc đã đầy bình! Giờ hãy mang chén ngọc và nước này qua Cầu nguyệt, vào quán Trà chiều pha một ấm trà sen.', 'Suối Trúc', 'Mạch nước dưới chân núi', '水', ['Nước suối Trúc', '+30 lộc may']));
      return;
    }
    if (id === 'tea') {
      if (!s.cup || !s.water) {
        const missing = !s.cup ? 'trước hết hãy ghé Gốm Làng Zen nặn chén men ngọc' : 'hãy ghé Suối Trúc hứng nước vào bình';
        this.openDialog(line(`Bếp trà đã đỏ lửa, nhưng con còn thiếu nguyên liệu: ${missing}. Có đủ chén và nước, bàn trà sen sẽ mời con trổ tài.`, 'Bàn trà sen', 'Trà chiều', '茶'));
        return;
      }
      if (!s.brewed) {
        this.openTrade('tea');
        return;
      }
      this.openDialog(this.giftDialog());
      return;
    }
    if (id === 'memory') {
      if (!s.seen) {
        s.seen = true;
        this.save();
        this.refreshHud(true);
        this.announce('Đã mở rương kỷ niệm nếp xưa.');
      }
      this.openDialog(line('Trong rương là nắm lá trầu khô, tấm ảnh cũ và lời dặn của bà: “Tết nhất là phải có chén trà nóng trao tận tay người mình thương.” Con gấp rương lại, lòng thấy ấm hơn khi nghĩ tới ấm trà sen sắp pha.', 'Rương gỗ', 'Nếp xưa', '舊'));
    }
  }

  private openTrade(kind: 'pottery' | 'tea'): void {
    if (this.tradeCleanup || this.dialogOpen || this.journalOpen || !this.active) return;
    if (this.walk) this.cancelWalk(false);
    if (this.atlas.dialog.open) this.atlas.dialog.close();
    this.explorer.setEnabled(false);
    this.root.classList.add('is-modal');
    let ignore = false;
    const cancel = playTrade(kind, (won) => {
      this.tradeCleanup = null;
      if (ignore || !this.active) {
        this.root.classList.remove('is-modal');
        return;
      }
      this.finishTrade(kind, won);
    },!this.world.residentsMoving);
    this.tradeCleanup = () => {
      ignore = true;
      cancel();
    };
  }

  private finishTrade(kind: 'pottery' | 'tea', won: boolean): void {
    if (!this.active) return;
    if (!won) {
      this.root.classList.remove('is-modal');
      this.explorer.setEnabled(true);
      this.canvas.focus?.({ preventScroll: true });
      this.announce(kind === 'pottery' ? 'Đã rời bàn xoay.' : 'Đã rời bàn trà.');
      return;
    }
    if (kind === 'tea') {
      this.finishTea();
      return;
    }
    const story = this.state.story;
    const first = !story.cup;
    if (first) {
      story.cup = true;
      this.addItem('Chén men ngọc', 1);
      this.state.luck += 40;
      this.afterStateChange('quest');
      this.announce('Đã nặn xong Chén men ngọc. Nhận 40 lộc may. Chặng Gốm đã hoàn tất.');
    }
    this.openDialog({
      speaker: 'Bàn xoay',
      role: 'Gốm Làng Zen',
      seal: '陶',
      text: first
        ? 'Đúng dáng rồi! Chén vuốt tay men ngọc đã nung xong và cất vào túi của con. Chặng Gốm đến đây là trọn vẹn; Suối Trúc và bàn trà sen sẽ mở ở chặng kế tiếp. Con cứ tiếp tục dạo làng nhé!'
        : 'Chén men ngọc vẫn đạt dáng đẹp. Con có thể nặn lại để luyện tay, còn chén đã nung vẫn nằm yên trong túi.',
      meta: first ? ['Chén men ngọc', '+40 lộc may'] : ['Đã có Chén men ngọc'],
      choices: [this.choice('story-go', 'Cất chén, đi tiếp', () => null, true)],
    });
  }

  private finishTea(): void {
    const s = this.state.story;
    if (!s.brewed) {
      s.brewed = true;
      this.addItem('Ấm trà sen ngọc', 1);
      this.state.luck += 50;
      this.afterStateChange('quest');
      this.announce('Ba chén trà sen đã đều đầy. Nhận 50 lộc may. Giờ hãy chọn người mời.');
    }
    this.openDialog(this.giftDialog());
  }

  private giftDialog(): DialogNode {
    const s = this.state.story;
    const speaker = 'Bàn trà sen';
    const role = 'Trà chiều';
    const seal = '茶';
    if (s.delivered) {
      return {
        speaker, role, seal,
        text: s.gift === 'baTu'
          ? 'Chén trà sen ngọc đã trao tới tay Bà Tư bên gốc mai. Ấm trà trên bàn vẫn còn hơi ấm; con cứ ngồi thêm, ngắm khói trà tan trong nắng xuân.'
          : 'Chén trà sen ngọc đã theo Ông Bảy ra bên cầu. Ấm trà trên bàn vẫn còn hơi ấm; con cứ ngồi thêm, nghe tiếng nước trôi dưới chân cầu.',
        choices: [this.choice('tea-done', 'Ấm trà còn thơm, con xin phép', () => null, true)],
      };
    }
    if (s.gift) {
      const name = NPC_META[s.gift].name;
      const other: 'baTu' | 'ongBay' = s.gift === 'baTu' ? 'ongBay' : 'baTu';
      const otherName = NPC_META[other].name;
      return {
        speaker, role, seal,
        text: `Chén trà sen đã sẵn, và con đã hẹn mời ${name}. Lời hẹn ấy vẫn được giữ nguyên trong sổ tay khi con rời đi rồi quay lại. Con vẫn muốn mời ${name} chứ?`,
        meta: [`Người nhận: ${name}`],
        choices: [
          this.choice('gift-keep', `Vẫn mời ${name}`, () => null, true),
          this.choice('gift-swap', `Đổi người nhận: mời ${otherName}`, () => this.chooseGift(other)),
          this.choice('gift-think', 'Để con nghĩ thêm', () => null),
        ],
      };
    }
    return {
      speaker, role, seal,
      text: 'Ba chén trà sen đều đầy, hương sen thơm dịu. Chỉ còn một lời mời: con muốn dâng ấm trà ngọc này cho ai trong ngày đầu xuân? Chọn ai, con cũng có thể đổi ý trước khi trao.',
      choices: [
        this.choice('gift-baTu', 'Mời Bà Tư — người giữ sân mai', () => this.chooseGift('baTu')),
        this.choice('gift-ongBay', 'Mời Ông Bảy — lão ngư giữ cầu', () => this.chooseGift('ongBay')),
        this.choice('gift-think', 'Để con nghĩ thêm', () => null),
      ],
    };
  }

  private chooseGift(who: 'baTu' | 'ongBay'): DialogNode {
    const s = this.state.story;
    s.gift = who;
    s.delivered = false;
    this.save();
    this.refreshHud(true);
    const name = NPC_META[who].name;
    const where = who === 'baTu' ? 'sân mai' : 'bên Cầu nguyệt';
    this.announce(`Đã chọn mời ${name}. Hãy mang chén trà tới ${name} ở ${where}.`);
    return {
      speaker: 'Bàn trà sen', role: 'Trà chiều', seal: '茶',
      text: `Đã ghi vào sổ tay: mời ${name} ở ${where}. Chén trà còn ấm, con mang tới hỏi thăm và trao tận tay người nhé. Muốn đổi người nhận, con cứ quay lại bàn trà này.`,
      meta: [`Người nhận: ${name}`, where],
      choices: [
        this.choice('gift-go', 'Con sẽ mang tới ngay', () => null, true),
        this.choice('gift-change', 'Đổi người nhận', () => this.giftDialog()),
      ],
    };
  }

  /** Offered before a host's usual talk tree once the cup is brewed and promised to them. */
  private deliveryPrompt(npc: NpcId): DialogNode | null {
    const s = this.state.story;
    if (!(s.brewed && s.gift === npc && !s.delivered)) return null;
    const meta = NPC_META[npc];
    const isBa = npc === 'baTu';
    return {
      speaker: meta.name, role: meta.role, seal: meta.seal,
      text: isBa
        ? 'Trời đất ơi, hương sen thơm quá! Chén trà ngọc này con tự tay pha lấy à? Năm nay bà đã có lời hẹn với con bên gốc mai, vậy mà con vẫn nhớ mang tới.'
        : 'Ôi chà, chén trà sen ngọc thơm lừng! Ông Bảy giữ cầu bao năm, ngày Tết chỉ mong có chén trà nóng trao tận tay. Con đã pha bằng cả tấm lòng rồi.',
      meta: ['Chén trà sen ngọc', 'Lời mời đầu xuân'],
      choices: [
        this.choice('offer-tea', isBa ? 'Dâng chén trà sen ngọc cho bà' : 'Dâng chén trà sen ngọc cho ông', () => {
          this.serveTea(npc);
          return this.deliveryThanks(npc);
        }, true),
        this.choice('offer-later', 'Để con nhắn lại sau', () => null),
      ],
    };
  }

  private serveTea(npc: NpcId): void {
    const s = this.state.story;
    if (!(s.brewed && s.gift === npc && !s.delivered)) return;
    s.delivered = true;
    this.addItem(npc === 'baTu' ? 'Chén ngọc bên mai' : 'Ấm trà sum vầy', 1);
    this.state.luck += npc === 'baTu' ? 60 : 80;
    this.conversation.showCup();
    this.afterStateChange('quest');
    this.announce(npc === 'baTu'
      ? 'Bà Tư đã đón chén trà sen ngọc. Nhận 60 lộc may. Chặng Gốm & trà trọn vẹn.'
      : 'Ông Bảy đã đón chén trà sen ngọc bên cầu. Nhận 80 lộc may. Chặng Gốm & trà trọn vẹn.');
  }

  private deliveryThanks(npc: NpcId): DialogNode {
    const meta = NPC_META[npc];
    const isBa = npc === 'baTu';
    return {
      speaker: meta.name, role: meta.role, seal: meta.seal,
      text: isBa
        ? 'Trà thơm, chén ngọc lại trong như sương mai. Bà nhận chén này làm của hồi môn đầu xuân nhé. Chúc con năm mới an khang, đi đâu cũng gặp người thương mến.'
        : 'Chén trà ấm tay quá! Ông nhận ấm trà sum vầy này, coi như lộc đầu năm của con gửi ra bến sông. Chúc con một năm xuôi chèo mát mái, vạn sự như ý.',
      meta: [isBa ? 'Chén ngọc bên mai' : 'Ấm trà sum vầy', isBa ? '+60 lộc may' : '+80 lộc may'],
      choices: [this.choice('tea-delivered', isBa ? 'Chúc bà năm mới an khang' : 'Chúc ông năm mới an nhiên', () => null, true)],
    };
  }

  private openGreeting(request?:string){
    if(!this.active||this.minigameOpen||this.dialogOpen||this.atlas.dialog.open)return;
    const state=this.state;
    const id=request??[...state.picked].reverse().find(k=>!state.opened.includes(k))??state.picked.at(-1);
    if(!id||!state.picked.includes(id)){
      this.toAst('Hãy hái một phong lì xì trên cây mai cổ ở sân đình.');
      this.announce('Chưa có lì xì. Tới cây mai cổ ở sân đình để hái một phong.');
      return;
    }
    const env=this.envelopes.find(e=>e.def.id===id);
    if(!env)return;
    if(this.walk)this.cancelWalk(false);
    if(this.inspecting)this.setInspection(false);
    const journal=this.journalOpen;
    const pos=this.journalBody.scrollTop;
    this.explorer.setEnabled(false);
    this.rewardEl.classList.remove('is-visible');
    this.root.classList.add('is-modal');
    const number=Number(id.split('-')[1]);
    this.packetCleanup=openPacket({
      number,glyph:env.reward.glyph,read:state.opened.includes(id),progress:state.turns[id],reduced:!this.world.residentsMoving,
      save:(angles,read)=>{
        if(read){
          if(!state.opened.includes(id))state.opened.push(id);
          delete state.turns[id];
          this.sfx('choice');
        }else state.turns[id]=angles;
        this.save();
      },
      closed:()=>{
        this.packetCleanup=null;
        if(journal&&this.journalOpen){
          this.renderJournal();this.journalBody.scrollTop=pos;
          this.journalBody.querySelector<HTMLElement>('[data-letter="'+id+'"]')?.focus({preventScroll:true});
        }else{
          this.root.classList.remove('is-modal');this.explorer.setEnabled(true);
          this.canvas.focus({preventScroll:true});
        }
      }
    });
  }

  private pickLixi(id: string): void {
    if (this.state.picked.includes(id)) return;
    const env = this.envelopes.find((e) => e.def.id === id);
    if (!env) return;
    this.state.picked.push(id);
    this.state.luck += env.reward.luck;
    this.addItem(env.reward.item, 1);
    const before = { ...this.state.quests };
    this.syncQuests();
    env.group.visible = false;
    this.save();
    this.spawnBurst(env.center, env.reward.glyph);
    this.sfx('pick');
    this.showReward(env.reward,true);
    this.announce(`Đã hái lì xì ${env.reward.glyph}. Nhận ${env.reward.item}, cộng ${env.reward.luck} lộc.`);
    if (before.lixi === 'active' && this.state.quests.lixi === 'ready') {
      this.toAst('Đã đủ 3 lì xì — mang về cho Bà Tư nhé!');
    } else if (before.harvest === 'active' && this.state.quests.harvest === 'ready') {
      this.toAst('Đã đủ 8 lì xì — trao lộc xuân cho Bà Tư nhé!');
    }
    this.target = null;
    this.pickAim = { yaw: this.explorer.facing.yaw, pitch: this.explorer.facing.pitch, x: this.camera.position.x, z: this.camera.position.z };
    this.refreshHud(true);
  }

  private applyPickedVisuals(): void {
    for (const env of this.envelopes) env.group.visible = !this.state.picked.includes(env.def.id);
  }

  /* -------------------------------- Rewards -------------------------------- */

  private showReward(reward: RewardDef,letter=false): void {
    this.rewardEl.querySelector<HTMLElement>('.packet-chip')!.hidden=!letter;
    this.rewardGlyph.textContent = reward.glyph;
    this.rewardTitle.textContent = reward.item;
    this.rewardDesc.textContent = `${reward.text} · +${reward.luck} lộc`;
    this.rewardEl.classList.add('is-visible');
    window.clearTimeout(this.rewardTimer);
    this.rewardTimer=window.setTimeout(()=>{
      if(!this.rewardEl.contains(document.activeElement))this.rewardEl.classList.remove('is-visible');
    },7200);
  }

  private toAst(message: string): void {
    this.lockHint.textContent = message;
    this.lockHint.classList.add('is-flash');
    window.setTimeout(() => {
      this.lockHint.classList.remove('is-flash');
      this.lockHint.textContent = this.explorer.locked
        ? 'Đang khóa nhìn · Esc để dạo cảnh'
        : 'Nhấp vào khung cảnh để khóa nhìn · hoặc kéo chuột để ngoái nhìn';
    }, 2800);
  }

  private announce(text: string): void {
    this.announceEl.textContent = '';
    window.setTimeout(() => {
      this.announceEl.textContent = text;
    }, 30);
  }

  /* ------------------------------- Dialogues ------------------------------- */

  private openDialog(node: DialogNode, framed = false): void {
    if(this.inspecting)this.setInspection(false);
    this.dialogOpen = true;
    this.dialogSkip.hidden = !framed;
    this.dialogLayer.classList.toggle('is-framed',framed);
    if(framed)this.viewModel.visible=false;
    this.explorer.setEnabled(false);
    this.explorer.clearKeys();
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.root.classList.add('is-modal');
    this.dialogLayer.hidden = false;
    this.dialogLayer.classList.toggle('is-card', node.meta !== undefined && node.speaker !== 'Bà Tư');
    this.renderDialog(node);
    this.sfx('open');
  }

  private renderDialog(node: DialogNode): void {
    this.dialogSeal.textContent = node.seal || '春';
    this.dialogSpeaker.textContent = node.speaker;
    this.dialogRole.textContent = node.role;
    this.dialogText.textContent = node.text;
    const choice=node.choices[0]?.id;
    this.conversation.say(node.text,choice==='tea-delivered'||choice==='bye'?'delighted':
      ['help','wait','ok','thanks','offer-tea'].includes(choice)?'listening':
        node.text.includes('thiếu')||node.text.includes('cẩn thận')?'focused':'friendly');
    this.dialogPanel.scrollTop = 0;
    this.dialogMeta.replaceChildren();
    if (node.meta && node.meta.length) {
      this.dialogMeta.hidden = false;
      for (const item of node.meta) this.dialogMeta.append(el('li', 'rpg-dialog__metaitem', item));
    } else {
      this.dialogMeta.hidden = true;
    }
    this.dialogChoices.replaceChildren();
    node.choices.forEach((choice, index) => {
      const button = el('button', `rpg-btn ${choice.primary ? 'rpg-btn--primary' : 'rpg-btn--ghost'}`, choice.label);
      button.type = 'button';
      button.dataset.choice = choice.id;
      button.addEventListener('click', () => {
        this.sfx('choice');
        const next = choice.act();
        if (next) {
          this.renderDialog(next);
        } else {
          this.closeDialog();
        }
      });
      this.dialogChoices.append(button);
      if (index === 0) {
        // The dialog is already open and visible here (openDialog unhides the
        // layer before rendering), so focus the new primary immediately. A
        // delayed focus loses keyboard position when a choice swaps the card
        // in place, because the pressed button is removed from the DOM.
        button.focus({ preventScroll: true });
      }
    });
  }

  private closeDialog(silent = false): void {
    if (!this.dialogOpen) return;
    this.conversation.end();
    this.dialogSkip.hidden = true;
    this.dialogOpen = false;
    this.dialogLayer.hidden = true;
    this.viewModel.visible=this.active&&!this.inspecting&&!this.explorer.seated;
    if (!this.journalOpen) {
      this.root.classList.remove('is-modal');
      this.explorer.setEnabled(true);
      if (!silent) this.canvas.focus({preventScroll:true});
    }
    const back = this.returnFocus;
    this.returnFocus = null;
    if (back && back !== document.body && document.contains(back)) back.focus({ preventScroll: true });
  }

  private choice(id: string, label: string, act: Choice['act'], primary = false): Choice {
    return { id, label, act, primary };
  }

  private npcDialog(npc: NpcId): DialogNode {
    const q = this.state.quests;
    const picked = this.state.picked.length;
    const offer = this.deliveryPrompt(npc);
    if (offer) return offer;
    if (npc === 'baTu') {
      const speaker = NPC_META.baTu.name;
      const role = NPC_META.baTu.role;
      const seal = NPC_META.baTu.seal;
      if (q.lixi === 'available') {
        return {
          speaker, role, seal,
          text: 'Ồ, một lữ khách đầu xuân! Ta là Bà Tư, giữ sân mai này đã bao mùa Tết. Cây mai cổ năm nay trĩu lì xì đỏ, con có muốn hái thử vài phong mang lộc không?',
          choices: [
            this.choice('accept', 'Nhận lời: “Xin bà chỉ dẫn ạ”', () => {
              q.lixi = 'active';
              this.afterStateChange('accept');
              return {
                speaker, role, seal,
                text: 'Tốt lắm! Con hãy ngẩng lên, ngắm những phong bao đỏ treo trên cành. Hái ba phong rồi mang về đây cho ta nhé. Ai cũng có phần lộc của mình!',
                choices: [this.choice('go', 'Con đi ngay', () => null, true)],
              };
            }, true),
            this.choice('later', 'Để con dạo một vòng đã', () => null),
          ],
        };
      }
      if (q.lixi === 'active') {
        return {
          speaker, role, seal,
          text: `Ba phong lì xì đang chờ con trên cành mai cổ. Con đã hái được ${picked} phong rồi. Cứ ngẩng lên, chọn phong bao đỏ và bấm nào!`,
          choices: [
            this.choice('ok', 'Con sẽ hái đủ ạ', () => null, true),
            this.choice('help', 'Bà chỉ lại cách hái giúp con', () => ({
              speaker, role, seal,
              text: 'Con lại gần cây mai, nhìn về phía phong bao đỏ rồi nhấn E hoặc chạm nút Hái lộc. Trên màn hình sẽ hiện “Hái lì xì trên cây mai cổ” — thấy dòng ấy là hái được!',
              choices: [this.choice('thanks', 'Con cảm ơn bà', () => null, true)],
            })),
          ],
        };
      }
      if (q.lixi === 'ready') {
        return {
          speaker, role, seal,
          text: 'Ôi, ba phong lì xì đỏ thắm! Con hái giỏi lắm. Đây là chút quà Tết ta gói sẵn, mang về thắp hương cho ấm cửa nhà.',
          choices: [
            this.choice('turnin', 'Nhận Giỏ quà Tết', () => {
              q.lixi = 'done';
              q.tea = 'available';
              this.state.luck += 100;
              this.addItem('Giỏ quà Tết', 1);
              this.afterStateChange('quest');
              this.showReward({ glyph: 'LỘC', item: 'Giỏ quà Tết', luck: 100, text: 'Bánh chưng bà gói, trao trọn tấm lòng đầu xuân' });
              return {
                speaker, role, seal,
                text: 'Giỏ quà Tết của con đó — bánh chưng bà gói, thêm một trăm lộc may. À, sạp trà của Cô Út bên chợ đang thiếu người nâng ấm, con ghé giúp cô ấy nhé!',
                choices: [this.choice('bye', 'Con sẽ ghé ngay', () => null, true)],
              };
            }, true),
            this.choice('wait', 'Để con ngắm thêm chút nữa', () => null),
          ],
        };
      }
      if (q.tea === 'active') {
        return {
          speaker, role, seal,
          text: 'Cô Út gửi Ấm trà sen cho Ông Bảy ngoài cầu nguyệt rồi phải không? Con cứ đi qua chợ rồi rẽ trái, qua cây cầu gỗ là thấy ông ấy ngồi bên kia bờ. Mang ra kẻo trà nguội mất!',
          choices: [this.choice('go', 'Con ra ngay ạ', () => null, true)],
        };
      }
      if (q.harvest === 'available') {
        return {
          speaker, role, seal,
          text: 'Con về rồi! Nghe nói Ấm trà sen đã đến tay Ông Bảy, ta vui lắm. Còn duyên nợ gì với cây mai cổ không?',
          choices: [
            this.choice('accept', 'Bà giao thêm việc gì chứ?', () => {
              q.harvest = 'active';
              this.syncQuests();
              this.afterStateChange('accept');
              return {
                speaker, role, seal,
                text: 'Hái giúp ta tám phong lì xì — tám phong thôi, mỗi phong một lời chúc. Khi ấy ta sẽ trao con Bao lộc đầu năm, cả năm may mắn không hết!',
                choices: [this.choice('go', 'Con hái ngay đây ạ', () => null, true)],
              };
            }, true),
            this.choice('visit', 'Con chỉ ghé thăm bà thôi', () => null),
          ],
        };
      }
      if (q.harvest === 'active') {
        return {
          speaker, role, seal,
          text: `Tám phong lì xì, con đã hái được ${Math.min(picked, 8)} phong rồi. Cứ thong thả, đừng để mỏi cổ nhé. Cây mai cổ không đi đâu cả!`,
          choices: [this.choice('ok', 'Con hái tiếp đây ạ', () => null, true)],
        };
      }
      if (q.harvest === 'ready') {
        return {
          speaker, role, seal,
          text: 'Đủ tám phong rồi! Lộc xuân năm nay thật trọn vẹn. Con đưa đây, ta trao lại lộc đầu năm cho con.',
          choices: [
            this.choice('turnin', 'Trao lộc xuân cho bà', () => {
              q.harvest = 'done';
              this.state.luck += 200;
              this.addItem('Bao lộc đầu năm', 1);
              this.afterStateChange('quest');
              this.showReward({ glyph: 'PHÚC', item: 'Bao lộc đầu năm', luck: 200, text: 'Một năm an khang, vạn sự như ý' });
              return {
                speaker, role, seal,
                text: 'Cảm ơn con đã ghé sân mai. Cầu chúc con một năm an khang, vạn sự như ý. Cứ dạo làng, ngắm mai nở và thả mình giữa mùa xuân nhé — Quán Zen cuối làng cũng đang đỏ lửa chờ khách đấy!',
                choices: [this.choice('bye', 'Chúc bà năm mới an khang', () => null, true)],
              };
            }, true),
          ],
        };
      }
      if (q.harvest === 'done') {
        return {
          speaker, role, seal,
          text: 'Sân mai lúc nào cũng rộng cửa đón con. Chúc con năm mới an khang thịnh vượng, lộc vào như nước!',
          choices: [this.choice('bye', 'Chúc bà sức khỏe', () => null, true)],
        };
      }
      return {
        speaker, role, seal,
        text: 'Cây mai cổ vẫn đang chờ con đấy. Ba phong lì xì đầu tiên luôn là ba phong ngọt ngào nhất!',
        choices: [this.choice('bye', 'Con cảm ơn bà', () => null, true)],
      };
    }

    if (npc === 'coUt') {
      const speaker = NPC_META.coUt.name;
      const role = NPC_META.coUt.role;
      const seal = NPC_META.coUt.seal;
      if (q.lixi !== 'done') {
        return {
          speaker, role, seal,
          text: 'Ta là Cô Út, bán trà và bánh bên chợ. Sân mai có nhiều chuyện để làm lắm, con ghé Bà Tư trước nhé — bà ấy đang đợi có người hái lì xì giúp đấy!',
          choices: [this.choice('bye', 'Con cảm ơn cô', () => null, true)],
        };
      }
      if (q.tea === 'available') {
        return {
          speaker, role, seal,
          text: 'Khách quý đây rồi! Trời đêm se lạnh, ta vừa pha Ấm trà sen thơm nức. Con giúp ta mang ra Cầu nguyệt cho Ông Bảy nhé — ông ấy ngồi bên đầu cầu phía bên kia bờ, đợi trà từ chiều.',
          choices: [
            this.choice('accept', 'Nhận Ấm trà sen', () => {
              q.tea = 'active';
              this.addItem('Ấm trà sen', 1);
              this.afterStateChange('item');
              this.toAst('Đã nhận Ấm trà sen — mang ra Cầu nguyệt cho Ông Bảy.');
              return {
                speaker, role, seal,
                text: 'Đây, ấm trà còn ấm. Con đi thẳng qua chợ rồi rẽ trái, qua cây cầu gỗ là tới bờ bên kia. Ông Bảy ngồi ngay đầu cầu, chỗ có hai cây đào. Đi cẩn thận kẻo vấp bậc cầu nhé!',
                choices: [this.choice('go', 'Con đi ngay đây ạ', () => null, true)],
              };
            }, true),
            this.choice('later', 'Để con xem đã', () => null),
          ],
        };
      }
      if (q.tea === 'active') {
        return {
          speaker, role, seal,
          text: 'Ấm trà sen vẫn còn nồng chứ con? Con mang ra Cầu nguyệt cho Ông Bảy nhé. Từ đây đi thẳng qua chợ, rẽ trái là tới cầu — ông ấy đợi lâu lắm rồi.',
          choices: [this.choice('ok', 'Con đi ngay', () => null, true)],
        };
      }
      if (q.harvest === 'done') {
        return {
          speaker, role, seal,
          text: 'Ông Bảy nhận trà rồi à? May quá! Cảm ơn con nhiều lắm. Năm nay quán ta lại đông khách, con ngồi lại uống chén trà sen cho ấm bụng nhé.',
          choices: [this.choice('bye', 'Cảm ơn cô, hẹn dịp khác', () => null, true)],
        };
      }
      return {
        speaker, role, seal,
        text: 'Ông Bảy nhận trà rồi à? May quá! Cảm ơn con nhiều. Bà Tư ở sân mai chắc còn đang đợi con đấy, ghé bà ấy xem còn việc gì không nhé.',
        choices: [this.choice('bye', 'Con cảm ơn cô', () => null, true)],
      };
    }

    // Ông Bảy
    const speaker = NPC_META.ongBay.name;
    const role = NPC_META.ongBay.role;
    const seal = NPC_META.ongBay.seal;
    const hasTea = (this.state.inventory['Ấm trà sen'] ?? 0) > 0;
    if (q.tea === 'active' && hasTea) {
      return {
        speaker, role, seal,
        text: 'À, hơi ấm thơm quá... Cô Út sai con mang trà ra cho lão phải không? Lão ngồi đây nghe nước chảy, đợi chén trà sen từ chiều rồi.',
        choices: [
          this.choice('turnin', 'Trao Ấm trà sen cho Ông Bảy', () => {
            q.tea = 'done';
            this.conversation.showCup();
            q.harvest = 'available';
            this.addItem('Ấm trà sen', -1);
            this.state.luck += 80;
            this.addItem('Thẻ lời chúc bình an', 1);
            this.afterStateChange('quest');
            this.showReward({ glyph: 'AN', item: 'Thẻ lời chúc bình an', luck: 80, text: 'Lời chúc an khang cho cả năm hanh thông' });
            return {
              speaker, role, seal,
              text: 'Trà ngon lắm, thơm mà dịu. Lão tặng con Thẻ lời chúc bình an này, cầu cho cả năm hanh thông. Về đi con, Bà Tư ở sân mai có hẹn với con đấy!',
              choices: [this.choice('bye', 'Con cảm ơn ông Bảy', () => null, true)],
            };
          }, true),
          this.choice('wait', 'Để con hóng gió cầu thêm chút', () => null),
        ],
      };
    }
    if (q.tea === 'done' && q.harvest !== 'done') {
      return {
        speaker, role, seal,
        text: 'Trà sen của Cô Út thơm thật. Cảm ơn con đã đi xa mang ra cho lão. Cầu nguyệt này đẹp nhất là lúc đèn lên, con cứ đứng ngắm nước thêm lúc nữa. Bà Tư ở sân mai chắc đang chờ con đấy.',
        choices: [this.choice('bye', 'Chúc ông Bảy ngon miệng', () => null, true)],
      };
    }
    if (q.tea === 'active' && !hasTea) {
      return {
        speaker, role, seal,
        text: 'Trà đâu con? Cô Út ở sạp trà bên chợ giữ Ấm trà sen, con ghé lấy rồi ra đây nhé.',
        choices: [this.choice('bye', 'Con ra lấy ngay ạ', () => null, true)],
      };
    }
    return {
      speaker, role, seal,
      text: 'Lão là Ông Bảy, giữ cầu nguyệt này. Ngồi đây nghe nước chảy dưới chân cầu, thấy cả năm thảnh thơi. Con cứ dạo đi, chợ Tết đang vui lắm, cuối làng còn có Quán Zen nữa.',
      choices: [this.choice('bye', 'Chúc ông Bảy an nhiên', () => null, true)],
    };
  }

  private afterStateChange(kind: 'accept' | 'quest' | 'item'): void {
    this.save();
    this.refreshHud(true);
    this.sfx(kind === 'item' ? 'accept' : 'quest');
  }

  private storyRoute(s: Story): string {
    if (!s.cup) return 'Gốm Làng Zen ở phía đông sân đình. Bước vào, nhìn về bàn xoay và nhấn E hoặc nút Nặn chén.';
    if (!s.water) return 'Suối Trúc ở sâu trong núi phía đông bắc: đi theo lối mòn hoặc chọn Suối Trúc trong bảng đi bộ. Hứng nước ở máng tre.';
    if (!s.brewed) return 'Trà chiều ở bờ bên kia Cầu nguyệt. Vào trong, đến bàn thấp và pha trà.';
    if (!s.gift) return 'Về lại bàn trà sen trong Trà chiều để chọn người mời.';
    return s.gift === 'baTu' ? 'Mang chén trà tới sân mai và trò chuyện với Bà Tư.' : 'Mang chén trà qua cầu và trò chuyện với Ông Bảy.';
  }

  private storyObjectiveNow(s: Story): string {
    return storyObjective(s);
  }

  /* -------------------------------- Journal -------------------------------- */

  openJournal(): void {
    if (!this.active || this.journalOpen || this.dialogOpen) return;
    if (this.walk) this.cancelWalk(false);
    if(this.inspecting)this.setInspection(false);
    this.journalOpen = true;
    this.journalReturn = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    this.explorer.setEnabled(false);
    this.explorer.clearKeys();
    this.root.classList.add('is-modal');
    this.journalLayer.hidden = false;
    this.renderJournal();
    this.journalPanel.querySelector<HTMLElement>('.rpg-close')?.focus({preventScroll:true});
    this.sfx('open');
  }

  closeJournal(silent = false): void {
    if (!this.journalOpen) return;
    this.conversation.end();
    this.journalOpen = false;
    this.journalLayer.hidden = true;
    if (!this.dialogOpen) {
      this.root.classList.remove('is-modal');
      this.explorer.setEnabled(true);
      if (!silent) this.canvas.focus({preventScroll:true});
      const back = this.journalReturn;
      this.journalReturn = null;
      if (!silent && back && document.contains(back)) back.focus({ preventScroll: true });
    }
  }

  private renderJournal(): void {
    const s = this.state;
    const body = this.journalBody;
    body.replaceChildren();

    const stats = el('div', 'rpg-journal__stats');
    for (const [label, value] of [
      ['Lì xì đã hái', `${s.picked.length}/${TOTAL_LIXI}`],
      ['Lộc may', `${s.luck}`],
      ['Vật phẩm', `${Object.values(s.inventory).reduce((a, b) => a + b, 0)}`],
    ] as const) {
      const cell = el('div', 'rpg-stat');
      cell.append(el('div', 'rpg-stat__value', value), el('div', 'rpg-stat__label', label));
      stats.append(cell);
    }
    const motion=el('button','rpg-chipbtn rpg-journal-motion');
    motion.type='button';
    const label=()=>{
      motion.setAttribute('aria-pressed',String(this.world.residentsMoving));
      motion.textContent='Chuyển động trong làng · '+(this.world.residentsMoving?'Đang bật':'Đã tắt');
    };
    motion.setAttribute('aria-label','Chuyển động trong làng');
    motion.onclick=()=>{
      this.world.setReducedMotion(this.world.residentsMoving);
      label();
      this.announce(motion.textContent!);
    };
    label();
    body.append(stats,motion);
    if(s.picked.length){
      body.append(el('h3','rpg-journal__section','Thiệp lì xì · Đã mở '+s.opened.length+'/'+s.picked.length));
      const list=el('div','packet-journal');
      for(const id of s.picked){
        const n=Number(id.split('-')[1]),read=s.opened.includes(id);
        const b=el('button','packet-journal-btn',(read?'Đọc lại':s.turns[id]?'Mở tiếp':'Mở lì xì')+' · '+String(n).padStart(2,'0'));
        b.dataset.letter=id;b.dataset.read=String(read);
        b.type='button';b.onclick=()=>this.openGreeting(id);
        list.append(b);
      }
      body.append(list);
    }

    body.append(el('h3', 'rpg-journal__section', 'Hành trình'));
    const quests = el('ol', 'rpg-quests');
    const questMeta: { id: QuestId; label: string; desc: string }[] = [
      { id: 'lixi', label: 'Lời hẹn bên gốc mai', desc: 'Gặp Bà Tư ở sân đình và hái 3 lì xì đầu xuân.' },
      { id: 'tea', label: 'Ấm trà chiều cuối năm', desc: 'Nhận Ấm trà sen từ Cô Út và mang ra Cầu nguyệt cho Ông Bảy.' },
      { id: 'harvest', label: 'Lộc xuân đủ đầy', desc: 'Hái đủ 8 lì xì trên cây mai cổ và trao cho Bà Tư.' },
    ];
    for (const def of questMeta) {
      const status = s.quests[def.id];
      const statusText = status === 'locked' ? 'Chưa mở' : status === 'available' ? 'Có thể nhận' : status === 'active' ? 'Đang làm' : status === 'ready' ? 'Cần báo cáo' : 'Hoàn thành';
      const li = el('li', `rpg-quest is-${status}`);
      const num = el('span', 'rpg-quest__num', status === 'done' ? '✓' : '');
      const info = el('div', 'rpg-quest__info');
      const title = el('div', 'rpg-quest__title');
      title.append(el('span', '', def.label), el('span', 'rpg-quest__status', statusText));
      info.append(title, el('div', 'rpg-quest__desc', status === 'locked' ? 'Hoàn thành hành trình trước để mở nhiệm vụ này.' : def.desc));
      li.append(num, info);
      quests.append(li);
    }
    body.append(quests);
    body.append(el('h3', 'rpg-journal__section', 'Gốm & trà — chén ngọc mời xuân'));
    const storyNote = s.story.delivered
      ? this.storyObjectiveNow(s.story)
      : `${this.storyObjectiveNow(s.story)} ${this.storyRoute(s.story)}`;
    body.append(el('p', 'rpg-journal__note', storyNote));
    const st = s.story;
    const storySteps = [
      { label: 'Nặn chén', desc: st.cup ? 'Đã nung Chén men ngọc · Gốm Làng Zen' : 'Gốm Làng Zen · bàn xoay', done: st.cup },
      { label: 'Hứng nước', desc: st.water ? 'Đã có Nước suối Trúc' : 'Suối Trúc · máng tre', done: st.water },
      { label: 'Pha trà', desc: st.brewed ? 'Ấm trà sen ngọc đã pha' : 'Trà chiều · bàn trà sen', done: st.brewed },
      { label: 'Chọn người mời', desc: st.gift ? `Sẽ mời ${NPC_META[st.gift].name}` : 'Trà chiều · bàn trà sen', done: !!st.gift },
      { label: 'Trao chén', desc: st.delivered ? `Đã trao cho ${st.gift ? NPC_META[st.gift].name : ''}` : 'Trao tận tay người được mời', done: st.delivered },
    ];
    const nextStoryStep = !st.cup ? 0 : !st.water ? 1 : !st.brewed ? 2 : !st.gift ? 3 : !st.delivered ? 4 : -1;
    const storyList = el('ol', 'rpg-quests');
    storySteps.forEach((step, index) => {
      const li = el('li', 'rpg-quest' + (step.done ? ' is-done' : ''));
      const info = el('div', 'rpg-quest__info');
      const title = el('div', 'rpg-quest__title');
      title.append(el('span', '', step.label), el('span', 'rpg-quest__status', step.done ? 'Xong' : index === nextStoryStep ? 'Tiếp theo' : 'Chưa tới'));
      info.append(title, el('div', 'rpg-quest__desc', step.desc));
      li.append(el('span', 'rpg-quest__num', step.done ? '✓' : ''), info);
      storyList.append(li);
    });
    body.append(storyList);
    body.append(el('h3', 'rpg-journal__section', 'Dấu mộc ven làng'));
    const stops = el('ul', 'rpg-quests');
    for (const stop of DESTINATIONS) {
      const done = s.inventory['Dấu mộc · ' + stop.label] === 1;
      const row = el('li', 'rpg-quest' + (done ? ' is-done' : ''));
      const info = el('div', 'rpg-quest__info');
      info.append(el('div', 'rpg-quest__title', stop.label), el('div', 'rpg-quest__desc', done ? 'Đã lưu dấu mộc' : stop.route));
      row.append(el('span', 'rpg-quest__num', done ? '✓' : '◇'), info);
      stops.append(row);
    }
    body.append(stops);

    body.append(el('h3', 'rpg-journal__section', 'Túi đồ'));
    const items = Object.entries(s.inventory).filter(([, count]) => count > 0);
    if (items.length === 0) {
      body.append(el('p', 'rpg-journal__empty', 'Túi còn trống. Hãy hái một phong lì xì trên cây mai cổ hoặc trò chuyện với dân làng nhé.'));
    } else {
      const list = el('ul', 'rpg-items');
      for (const [name, count] of items) {
        const li = el('li', 'rpg-item');
        li.append(el('span', 'rpg-item__name', name), el('span', 'rpg-item__count', `×${count}`));
        list.append(li);
      }
      body.append(list);
    }
    body.append(el('p', 'rpg-journal__note', 'Lộc may, vật phẩm và phần thưởng trong bản chơi thử này đều là giá trị giả lập, lưu ngay trên trình duyệt của bạn.'));
  }

  resetProgress(): void {
    this.state = initialState();
    this.rewardEl.classList.remove('is-visible');this.pickAim=null;
    this.save();
    this.applyPickedVisuals();
    this.lastTrackerKey = '';
    this.refreshHud(true);
    this.renderJournal();
    this.announce('Đã bắt đầu lại hành trình đầu xuân.');
  }

  /* --------------------------------- HUD ----------------------------------- */

  private trackerInfo(): { title: string; objective: string; progress: string; dots: number } {
    const q = this.state.quests;
    const picked = this.state.picked.length;
    if (q.lixi === 'available') return { title: 'Lời hẹn bên gốc mai', objective: 'Tìm Bà Tư ở sân đình để nhận lời', progress: '', dots: 0 };
    if (q.lixi === 'active') return { title: 'Lộc xuân trên cành mai', objective: 'Hái lì xì trên cây mai cổ', progress: `${Math.min(picked, 3)}/3`, dots: Math.min(picked, 3) };
    if (q.lixi === 'ready') return { title: 'Lời hẹn bên gốc mai', objective: 'Mang 3 lì xì về cho Bà Tư', progress: '3/3', dots: 3 };
    if (q.tea === 'available') return { title: 'Ấm trà chiều cuối năm', objective: 'Ghé sạp trà bên chợ, trò chuyện với Cô Út', progress: '', dots: 0 };
    if (q.tea === 'active') return { title: 'Ấm trà chiều cuối năm', objective: 'Mang Ấm trà sen đến cho Ông Bảy ở Cầu nguyệt', progress: '', dots: 0 };
    if (q.harvest === 'available') return { title: 'Lộc xuân đủ đầy', objective: 'Trở về sân mai, trò chuyện với Bà Tư lần nữa', progress: '', dots: 0 };
    if (q.harvest === 'active') return { title: 'Lộc xuân đủ đầy', objective: 'Hái đủ 8 lì xì trên cây mai cổ', progress: `${Math.min(picked, 8)}/8`, dots: Math.min(picked, 8) };
    if (q.harvest === 'ready') return { title: 'Lộc xuân đủ đầy', objective: 'Trao lộc xuân cho Bà Tư', progress: '8/8', dots: 8 };
    if (q.harvest === 'done') return { title: 'Một mùa xuân trọn vẹn', objective: 'Bạn đã đi hết hành trình đầu xuân. Cứ tự do dạo làng nhé!', progress: `${picked}/${TOTAL_LIXI}`, dots: 0 };
    return { title: 'Hành trình đầu xuân', objective: 'Dạo quanh làng và trò chuyện với dân làng', progress: '', dots: 0 };
  }

  private refreshHud(force = false): void {
    const info = this.trackerInfo();
    const story = this.state.story;
    const key = `${info.title}|${info.objective}|${info.progress}|${this.state.luck}|${this.state.picked.length}|${this.state.quests.lixi}${this.state.quests.tea}${this.state.quests.harvest}|${JSON.stringify(story)}`;
    if (force || key !== this.lastTrackerKey) {
      this.lastTrackerKey = key;
      this.trackerTitle.textContent = info.title;
      this.trackerObjective.textContent = info.objective;
      this.trackerProgress.textContent = info.progress;
      this.trackerProgress.hidden = info.progress === '';
      this.trackerDots.replaceChildren();
      const total = info.progress.endsWith('/8') ? 8 : 3;
      if (info.dots > 0 || info.progress !== '') {
        for (let i = 0; i < total; i++) this.trackerDots.append(el('span', `rpg-dot${i < info.dots ? ' is-on' : ''}`));
      }
      this.trackerDots.hidden = info.dots === 0 && info.progress === '';
      this.luckEl.textContent = String(this.state.luck);
      this.trackerStoryText.textContent = this.storyObjectiveNow(story);
      this.trackerStory.classList.toggle('is-done', story.delivered);
    }
    for (const id of ['baTu', 'coUt', 'ongBay'] as NpcId[]) {
      const marker = this.markers[id];
      if (!marker) continue;
      marker.material = this.markerFor(id);
      marker.visible = !this.inspecting && this.active && marker.material !== this.markerNoneMat;
    }
    this.updateTargetUi(this.target);
  }

  private markerFor(npc: NpcId): THREE.SpriteMaterial {
    const q = this.state.quests;
    const st = this.state.story;
    if (st.brewed && st.gift === npc && !st.delivered) return this.markerReadyMat;
    if (npc === 'baTu') {
      if (q.lixi === 'available' || q.lixi === 'ready') return this.markerAvailMat;
      if (q.harvest === 'available') return this.markerAvailMat;
      if (q.harvest === 'ready') return this.markerReadyMat;
      return this.markerNoneMat;
    }
    if (npc === 'coUt') {
      if (q.tea === 'available') return this.markerAvailMat;
      if (q.tea === 'active') return this.markerReadyMat;
      return this.markerNoneMat;
    }
    if (q.tea === 'active') return this.markerReadyMat;
    return this.markerNoneMat;
  }

  private zoneFor(x: number, z: number): string {
    if(x>69&&z< -4.23)return 'Hồ Gương';
    if(x>62)return 'Đèo Mây';
    if(x< -36.1&&z>19&&z<=31.9)return 'Lò Bầu';
    if(x< -17.6&&x> -31.35&&Math.abs(z-28.4)<1.74)return 'Cầu Ngói';
    if(x> -31.57&&x< -26&&z>32.46)return 'Bến Gốm';
    if(x< -29.28&&z>19&&interior(x,z,.34).y<.1)return 'Xóm lò';
    if(z< -19&&x>11&&x<15)return 'Lối bờ ruộng';
    if(x< -19.3&&x> -29.7&&z< -8)return 'Cầu gỗ';
    if (z > 38.2) return 'Quán Zen';
    if(x>56)return 'Đỉnh núi';
    if(x>34)return 'Đường lên núi';
    if(interior(x,z,.34).y>0){
      const nearest=rooms.find(h=>Math.hypot(x-h.x,z-h.z)<Math.max(h.width,h.depth)*.59);
      if(nearest)return nearest.sign??'Đình làng';
    }
    if (x < -36.8) return 'Hiên trà sen';
    if (x > 17 && z < -4) return 'Bờ ruộng';
    if (x > 17) return 'Vườn diều';
    if (x < -19.2 && x > -29.7 && z > 3 && z < 9) return 'Cầu nguyệt';
    if (x < -19.2) return 'Bờ bên kia';
    if (z > 25.6) return 'Cổng làng';
    if (x < -9.4 && z > 3.5 && z < 9.5) return 'Cầu nguyệt';
    if (z > 8.6) return 'Chợ Tết';
    return 'Sân đình';
  }

  /* ------------------------------- Targeting -------------------------------- */

  private findTarget(): Target | null {
    const seated=this.explorer.seated;
    if(seated)return {kind:'seat',id:seated.id,label:seated.label,verb:'Đứng dậy · '+seated.label};
    if (this.aimSpent()) return null;
    const cam = this.camera;
    cam.getWorldDirection(this.fwd);
    // Work surfaces take priority over a nearby door. Inside Gốm Làng Zen the
    // entrance can be within reach while the potter's wheel is what the
    // visitor is actually facing; the door prompt must not mask the station.
    const horizontal = this.workFwd.set(this.fwd.x, 0, this.fwd.z);
    if (horizontal.lengthSq() > 1e-6) horizontal.normalize();
    const work = workStation(cam.position, horizontal, this.state.story);
    if (work) return work;
    const ox = cam.position.x;
    const oy = cam.position.y;
    const oz = cam.position.z;
    const fx = this.fwd.x;
    const fy = this.fwd.y;
    const fz = this.fwd.z;

    const seat=seatAhead(ox,oz,horizontal.x,horizontal.z);
    if(seat&&reachable(cam.position,seat.x,.962,seat.z))return {kind:'seat',id:seat.id,label:seat.label,verb:'Ngồi xuống · '+seat.label};
    for(const h of rooms){
      if(!h.door)continue;
      const [u,v]=relative(h,ox,oz),t=v-h.depth/2,dist=Math.hypot(u,t);
      if(dist>2.73||Math.abs(u)>(h.doorWidth??1.6)*.5+.8)continue;
      const [x,z]=doorstep(h);
      if(dist>.64&&((x-ox)*fx+(z-oz)*fz)<.46*dist)continue;
      if(!reachable(cam.position,x,1.42,z,h))continue;
      const label=h.sign??'Đình làng';
      const verb=!canSwing(h,ox,oz)?'Lùi lại để thao tác cửa':(h.door.open?'Đóng cửa · ':'Mở cửa · ')+label;
      return {kind:'door',id:roomId(h),label,verb};
    }

    // 1) Direct aim at a lì xì envelope (ray vs. small sphere).
    let bestLixi: { env: Envelope; off: number; dist: number } | null = null;
    for (const env of this.envelopes) {
      if (this.state.picked.includes(env.def.id)) continue;
      const tx = env.group.position.x - ox;
      const ty = env.group.position.y - oy;
      const tz = env.group.position.z - oz;
      const t = tx * fx + ty * fy + tz * fz;
      if (t < 0.6 || t > 11.5) continue;
      const px = tx - fx * t;
      const py = ty - fy * t;
      const pz = tz - fz * t;
      const off = Math.hypot(px, py, pz);
      if (off < 0.46 && (!bestLixi || off < bestLixi.off) &&
          reachable(cam.position,env.group.position.x,env.group.position.y,env.group.position.z)) bestLixi = { env, off, dist: t };
    }
    if (bestLixi) {
      return { kind: 'lixi', id: bestLixi.env.def.id, label: bestLixi.env.reward.glyph, verb: 'Hái lì xì trên cây mai cổ' };
    }

    // 2) NPCs: nearest within reach and roughly in front.
    let bestNpc: { id: NpcId; dist: number } | null = null;
    for (const id of ['baTu', 'coUt', 'ongBay'] as NpcId[]) {
      const group = this.npcGroups[id];
      const dx = group.position.x - ox;
      const dz = group.position.z - oz;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.7) continue;
      this.to.set(group.position.x, group.position.y + 1.5, group.position.z);
      const nx = this.to.x - ox;
      const ny = this.to.y - oy;
      const nz = this.to.z - oz;
      const len = Math.hypot(nx, ny, nz) || 1;
      const dot = (nx * fx + ny * fy + nz * fz) / len;
      if (dot < 0.32 || !reachable(cam.position,this.to.x,this.to.y,this.to.z)) continue;
      if (!bestNpc || dist < bestNpc.dist) bestNpc = { id, dist };
    }
    if (bestNpc) {
      return { kind: 'npc', id: bestNpc.id, label: NPC_META[bestNpc.id].name, verb: `Trò chuyện với ${NPC_META[bestNpc.id].name}` };
    }

    // 3) Lì xì assist: an envelope near the centre of the view.
    let assist: { env: Envelope; score: number; dist: number } | null = null;
    for (const env of this.envelopes) {
      if (this.state.picked.includes(env.def.id)) continue;
      const dx = env.group.position.x - ox;
      const dy = env.group.position.y - oy;
      const dz = env.group.position.z - oz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 11) continue;
      this.proj.set(env.group.position.x, env.group.position.y, env.group.position.z).project(cam);
      if (this.proj.z > 1 || this.proj.z < -1) continue;
      if (Math.abs(this.proj.x) > 0.6 || Math.abs(this.proj.y) > 0.72) continue;
      const score = Math.hypot(this.proj.x, this.proj.y * 0.85);
      if ((!assist || score < assist.score) && reachable(cam.position,env.group.position.x,env.group.position.y,env.group.position.z)) assist = { env, score, dist };
    }
    if (assist) {
      return { kind: 'lixi', id: assist.env.def.id, label: assist.env.reward.glyph, verb: 'Hái lì xì trên cây mai cổ' };
    }

    // 4) Buildings / stalls / Quán Zen.
    let bestBuilding: { def: BuildingDef; dist: number } | null = null;
    for (const def of BUILDINGS) {
      const dx = def.anchor[0] - ox;
      const dz = def.anchor[2] - oz;
      const dist = Math.hypot(dx, dz);
      if (dist > def.radius) continue;
      this.to.set(def.anchor[0], def.anchor[1], def.anchor[2]);
      const nx = this.to.x - ox;
      const ny = this.to.y - oy;
      const nz = this.to.z - oz;
      const len = Math.hypot(nx, ny, nz) || 1;
      const dot = (nx * fx + ny * fy + nz * fz) / len;
      if (dot < 0.22 || !reachable(cam.position,this.to.x,this.to.y,this.to.z)) continue;
      if (!bestBuilding || dist < bestBuilding.dist) bestBuilding = { def, dist };
    }
    if (bestBuilding) {
      return { kind: 'building', id: bestBuilding.def.id, label: bestBuilding.def.label, verb: `Ngắm ${bestBuilding.def.label}` };
    }
    return null;
  }

  /** Inspection API used for room surveys. Visibility is tested separately
   * against the actual aperture so it also works across an open door. */
  roomAt(x:number,z:number):string|null{
    for(const h of rooms){
      const [u,v]=relative(h,x,z);
      if(Math.abs(u)<h.width*.5-.05&&Math.abs(v)<h.depth*.5-.05)return roomId(h);
    }
    return null;
  }

  /** True while the visitor still holds the exact aim that just picked an envelope. */
  private aimSpent(): boolean {
    const aim = this.pickAim;
    if (!aim) return false;
    if (Math.hypot(this.camera.position.x - aim.x, this.camera.position.z - aim.z) > 0.35) {
      this.pickAim = null;
      return false;
    }
    let dy = this.explorer.facing.yaw - aim.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const dp = this.explorer.facing.pitch - aim.pitch;
    if (Math.hypot(dy, dp) < 0.045) return true;
    this.pickAim = null;
    return false;
  }

  private updateTargetUi(target: Target | null, force = false): void {
    const key = target ? `${target.kind}|${target.id}|${target.verb}` : '';
    if (!force && key === this.lastPromptKey) return;
    this.lastPromptKey = key;
    if (target) {
      this.promptText.textContent = target.verb;
      this.promptEl.hidden = false;
      this.reticleEl.classList.add('is-active');
      this.reticleEl.classList.toggle('is-lixi', target.kind === 'lixi');
    } else {
      this.promptText.textContent = '';
      this.promptEl.hidden = true;
      this.reticleEl.classList.remove('is-active', 'is-lixi');
    }
    const action = target ? target.verb : 'Tương tác';
    const shortAction = target
      ? target.kind === 'work'||target.kind === 'seat'
        ? target.verb.split(' · ')[0]
        : { door: target.verb.split(' · ')[0], npc: 'Trò chuyện', building: 'Ghé xem', lixi: 'Hái lộc' }[target.kind]
      : action;
    this.actionLabel.textContent = shortAction;
    this.actionBtn.setAttribute('aria-label', action);
    this.actionBtn.disabled = !target;
  }

  /* ----------------------------- Guided walking ----------------------------- */

  /**
   * Start walking to a destination from the picker. The route follows the
   * village lanes and the visitor covers it through Explorer's normal
   * movement; the camera is never teleported.
   */
  private startWalk(id: string): void {
    const dest = this.walkDest[id];
    if (!dest || !this.active) return;
    if (this.dialogOpen || this.journalOpen || this.atlas.dialog.open) {
      this.walkSelect.value = '';
      return;
    }
    if (this.walk) this.cancelWalk(false);

    this.explorer.stand(true);
    const from = this.explorer.position;
    const wading=waterLane(from.x,from.z);
    const corners = planRoute([from.x, from.z], [dest.x, dest.z], (x, z, margin) =>
      (wading||!waterLane(x,z))&&this.explorer.canStandAt(x,z,margin),
    );
    if (!corners || corners.length < 2) {
      this.walkSelect.value = '';
      this.toAst(`Chưa tìm được lối đi bộ tới ${dest.label} từ chỗ này.`);
      return;
    }

    // Break the planned corners into short strides, so every step of the walk
    // has its own ring on the ground and its own dot in the progress strip.
    const points: [number, number][] = [[from.x, from.z]];
    const STRIDE = 1.9;
    for (let i = 1; i < corners.length; i++) {
      const a = corners[i - 1];
      const b = corners[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const slices = Math.max(1, Math.ceil(len / STRIDE));
      for (let k = 1; k <= slices; k++) {
        points.push([a[0] + ((b[0] - a[0]) * k) / slices, a[1] + ((b[1] - a[1]) * k) / slices]);
      }
    }
    const total = points.length - 1;
    if (total < 1) {
      this.walkSelect.value = '';
      return;
    }

    const group = new THREE.Group();
    group.name = 'rpg-walk-route';
    const rings: GuidedWalk['rings'] = [];
    const dotGeo = new THREE.CircleGeometry(0.075, 20);
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i];
      const ground = this.heightAtBridge(x, z);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffc44d,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.355, 36), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, ground + 0.06, z);
      ring.renderOrder = 6;
      const pip = new THREE.Mesh(dotGeo, mat);
      pip.rotation.x = -Math.PI / 2;
      pip.position.set(x, ground + 0.062, z);
      pip.renderOrder = 6;
      group.add(ring, pip);
      rings.push(ring);
    }
    this.world.scene.add(group);

    // Progress strip: destination, one dot per step and distance remaining.
    this.walkSteps.replaceChildren();
    const top = el('div', 'rpg-walkbar__top');
    top.append(
      el('span', 'rpg-walkbar__kicker', 'Đang đi bộ tới'),
      el('strong', 'rpg-walkbar__dest', dest.label),
    );
    const countEl = el('span', 'rpg-walkbar__count', '');
    const bottom = el('div', 'rpg-walkbar__bottom');
    const dots: HTMLElement[] = [];
    const dotRow = el('div', 'rpg-walkbar__dots');
    dotRow.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < total; i++) {
      const dot = el('span', 'rpg-walkbar__dot');
      dots.push(dot);
      dotRow.append(dot);
    }
    bottom.append(dotRow, countEl);
    this.walkSteps.append(top, bottom);
    this.walkSteps.hidden = false;
    this.root.classList.add('is-walking');
    this.walkSelect.value = dest.id;

    this.walk = {
      id: dest.id,
      label: dest.label,
      points,
      index: 1,
      group,
      rings,
      dots,
      countEl,
      lastCount: '',
      stuck: 0,
      lastX: from.x,
      lastZ: from.z,
    };

    // Lean into the first step and set off.
    const [fx, fz] = points[1];
    this.explorer.clearKeys();
    this.explorer.setFacing(Math.atan2(-(fx - from.x), -(fz - from.z)), -0.06);
    this.explorer.setMoveInput(0, 0);
    this.announce(`Đang đi bộ tới ${dest.label}.`);
  }

  /** One frame of the guided walk: steer at the next ring and walk to it. */
  private stepWalk(time: number, dt: number): void {
    const w = this.walk;
    if (!w) return;
    const pos = this.explorer.position;
    const total = w.points.length - 1;
    const REACH = 0.44;

    // Reaching a ring advances the highlight to the next step.
    while (w.index < total) {
      const [tx, tz] = w.points[w.index];
      if (Math.hypot(tx - pos.x, tz - pos.z) <= REACH) w.index++;
      else break;
    }
    const [tx, tz] = w.points[w.index];
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (w.index >= total && dist <= REACH) {
      this.finishWalk();
      return;
    }

    // Turn toward the next ring; hold the feet while still turning sharply so
    // corners are taken cleanly instead of cutting across stalls.
    const facing = this.explorer.facing.yaw;
    let turn = Math.atan2(-dx, -dz) - facing;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    this.explorer.setFacing(facing + turn * Math.min(1, dt * 7), -0.06);
    this.explorer.setMoveInput(0, Math.abs(turn) < 0.8 ? 1 : 0);

    // If something blocks the lane, stop and hand control back.
    w.stuck += dt;
    if (w.stuck >= 1) {
      if (Math.hypot(pos.x - w.lastX, pos.z - w.lastZ) < 0.14) {
        this.cancelWalk(true);
        return;
      }
      w.stuck = 0;
      w.lastX = pos.x;
      w.lastZ = pos.z;
    }

    // Highlight: passed steps fade to jade, the current ring breathes gold,
    // upcoming steps wait at a steady glow.
    const pulse = this.reduced ? 1 : 0.5 + 0.5 * Math.sin(time * 5.4);
    for (let i = 0; i < w.rings.length; i++) {
      const ring = w.rings[i];
      const mat = ring.material;
      const dot = w.dots[i];
      const step = i + 1;
      if (step < w.index) {
        mat.color.setHex(0x8be0a4);
        mat.opacity = 0.14;
        ring.scale.setScalar(0.68);
        dot.className = 'rpg-walkbar__dot is-done';
      } else if (step === w.index) {
        mat.color.setHex(0xffe3a1);
        mat.opacity = 0.62 + 0.34 * pulse;
        ring.scale.setScalar(1.04 + 0.22 * pulse);
        dot.className = 'rpg-walkbar__dot is-now';
      } else {
        mat.color.setHex(0xffc44d);
        mat.opacity = step === w.index + 1 ? 0.48 : 0.32;
        ring.scale.setScalar(0.88);
        dot.className = 'rpg-walkbar__dot';
      }
    }

    // Distance still to cover, for the strip.
    let remain = dist;
    for (let i = w.index; i < total; i++) {
      remain += Math.hypot(w.points[i + 1][0] - w.points[i][0], w.points[i + 1][1] - w.points[i][1]);
    }
    const count = `Bước ${w.index}/${total} · còn ${Math.max(1, Math.round(remain))} m`;
    if (count !== w.lastCount) {
      w.lastCount = count;
      w.countEl.textContent = count;
    }
  }

  /** Arrived: clear the markers and report the destination. */
  private finishWalk(): void {
    const w = this.walk;
    if (!w) return;
    const label = w.label;
    this.cancelWalk(false);
    this.toAst(`Đã đến ${label}.`);
    this.announce(`Đã đến ${label}.`);
    this.target = this.findTarget();
    this.updateTargetUi(this.target);
  }

  /** Stop the guided walk and remove its rings and progress strip. */
  private cancelWalk(blocked: boolean): void {
    const w = this.walk;
    if (!w) return;
    this.walk = null;
    this.explorer.setMoveInput(0, 0);
    this.world.scene.remove(w.group);
    w.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh !== true) return;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    this.walkSteps.hidden = true;
    this.walkSteps.replaceChildren();
    this.walkSelect.value = '';
    this.root.classList.remove('is-walking');
    if (blocked) this.toAst('Có vật cản trên lối đi — bạn đi vòng một chút rồi chọn lại nhé.');
  }

  /* --------------------------------- Update -------------------------------- */

  update(time: number, dt: number): void {
    if (!this.active) return;
    if(this.atlas.dialog.open||this.minigameOpen)return;
    const step = this.dialogOpen || this.journalOpen ? 0 : dt;
    this.conversation.update(dt,this.reduced,!this.world.residentsMoving);
    if (!this.dialogOpen && !this.journalOpen) {
      if (this.walk) this.stepWalk(time, dt);
      this.explorer.update(dt);
      const seated=!!this.explorer.seated;
      this.root.classList.toggle('is-seated',seated);
      this.viewModel.visible=!seated&&!this.inspecting;
    }

    // Envelope sway and glow.
    for (let i = 0; i < this.envelopes.length; i++) {
      const env = this.envelopes[i];
      if (!env.group.visible) continue;
      const phase = time * 1.15 + env.def.phase;
      const sway = this.world.residentsMoving ? 1 : 0;
      env.group.position.y = env.baseY + Math.sin(phase) * 0.055 * sway;
      env.group.rotation.y = Math.sin(phase * 0.7) * 0.16 * sway;
      env.group.rotation.z = Math.sin(phase * 0.9 + 0.6) * 0.07 * sway;
      const pulse = 1.0 + Math.sin(phase * 1.6) * 0.08 * sway;
      env.glow.scale.setScalar(1.05 * pulse);
    }

    // NPC facing toward the player when close.
    for (const id of ['baTu', 'coUt', 'ongBay'] as NpcId[]) {
      const group = this.npcGroups[id];
      const dx = this.camera.position.x - group.position.x;
      const dz = this.camera.position.z - group.position.z;
      const dist = Math.hypot(dx, dz);
      const base = this.npcBase[id];
      group.userData.engaged = this.conversation.isTalking(group) || dist < 2.78;
      const wanted=group.userData.engaged?Math.atan2(dx,dz):group.rotation.y;
      let delta = wanted - group.rotation.y;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      group.rotation.y += delta * Math.min(1, dt * 3.2);
      // Markers spin gently so they catch the eye.
      const marker = this.markers[id];
      if (marker) {
        const bob = this.reduced ? 0 : Math.sin(time * 2.2 + base) * 0.05;
        marker.visible = !this.dialogOpen && !this.inspecting && marker.material !== this.markerNoneMat;
        marker.position.y = 3.06 + bob;
      }
      // Nameplate: roughly constant on-screen size with a hard world-width cap,
      // fading out when the visitor stands right next to the NPC.
      const plate = this.plates[id];
      if (plate) {
        plate.sprite.getWorldPosition(this.to);
        const eyeDist = this.camera.position.distanceTo(this.to);
        const width = THREE.MathUtils.clamp(eyeDist * 0.27, 0.95, 2.0);
        plate.sprite.scale.set(width, width * 0.3, 1);
        const fade = THREE.MathUtils.clamp((eyeDist - 1.6) / 1.1, 0, 1) * THREE.MathUtils.clamp((11 - eyeDist) / 3, 0, 1);
        plate.mat.opacity = fade;
        plate.sprite.visible = !this.inspecting && !this.dialogOpen && fade > 0.02;
      }
    }

    this.carried.step(step,this.explorer.isMoving,this.world.residentsMoving,this.reduced);

    if (step > 0 || this.target === null) {
      // Targeting only while playing; cache-free per frame.
      if (!this.dialogOpen && !this.journalOpen) {
        this.target = this.findTarget();
      }
    }
    this.updateTargetUi(this.target);

    const zone = this.zoneFor(this.camera.position.x, this.camera.position.z);
    if (zone !== this.lastZone) {
      this.lastZone = zone;
      const zoneText = this.zoneEl.querySelector('.rpg-zone__text');
      if (zoneText) zoneText.textContent = zone;
      this.zoneEl.classList.remove('is-pulse');
      void this.zoneEl.offsetWidth;
      this.zoneEl.classList.add('is-pulse');
    }

    // Particle burst.
    if (this.burst) {
      const b = this.burst;
      b.age += dt;
      const t = b.age / 0.9;
      const arr = b.geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < arr.count; i++) {
        arr.setX(i, arr.getX(i) + b.vel[i * 3] * dt);
        arr.setY(i, arr.getY(i) + b.vel[i * 3 + 1] * dt);
        arr.setZ(i, arr.getZ(i) + b.vel[i * 3 + 2] * dt);
        b.vel[i * 3 + 1] -= 2.6 * dt;
      }
      arr.needsUpdate = true;
      b.mat.opacity = Math.max(0, 1 - t);
      if (t >= 1) this.hideBurst();
    }
  }

  /* ------------------------------ Particle FX ------------------------------ */

  private spawnBurst(at: THREE.Vector3, glyph: Glyph): void {
    this.hideBurst();
    if (this.reduced) return;
    const count = 18;
    const positions = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = at.x;
      positions[i * 3 + 1] = at.y;
      positions[i * 3 + 2] = at.z;
      const a = (i / count) * Math.PI * 2;
      const r = 0.8 + ((i * 7) % 5) * 0.22;
      vel[i * 3] = Math.cos(a) * r;
      vel[i * 3 + 1] = 1.0 + ((i * 3) % 5) * 0.28;
      vel[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tex = this.textures.find((t) => t === this.glowMat.map) ?? undefined;
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: tex,
      color: glyph === 'AN' ? '#b6ffb8' : '#ffd46e',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.world.scene.add(points);
    this.burst = { points, mat, geo, vel, age: 0 };
  }

  private hideBurst(): void {
    if (!this.burst) return;
    this.world.scene.remove(this.burst.points);
    this.burst.geo.dispose();
    this.burst.mat.dispose();
    this.burst = null;
  }

  /* --------------------------------- Audio --------------------------------- */

  private tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number): void {
    if (!this.audio) return;
    const ctx = this.audio;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      g.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur + 0.03);
    } catch {
      // Audio is a nicety; never let it interrupt play.
    }
  }

  private sfx(kind: 'pick' | 'open' | 'choice' | 'accept' | 'quest'): void {
    try {
      if (!this.audio) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.audio = new Ctor();
      }
      if (this.audio.state === 'suspended') void this.audio.resume().catch(() => undefined);
      if (kind === 'pick') {
        this.tone(880, 0, 0.16, 'sine', 0.045);
        this.tone(1320, 0.08, 0.24, 'sine', 0.04);
      } else if (kind === 'open') {
        this.tone(520, 0, 0.09, 'sine', 0.03);
      } else if (kind === 'choice') {
        this.tone(660, 0, 0.06, 'triangle', 0.025);
      } else if (kind === 'accept') {
        this.tone(620, 0, 0.12, 'triangle', 0.035);
        this.tone(930, 0.09, 0.18, 'sine', 0.035);
      } else {
        this.tone(523, 0, 0.16, 'triangle', 0.04);
        this.tone(784, 0.1, 0.18, 'triangle', 0.04);
        this.tone(1046, 0.2, 0.32, 'sine', 0.045);
      }
    } catch {
      // ignore audio failures
    }
  }

  /* --------------------------------- Touch --------------------------------- */

  private bindJoystick(): void {
    let pointerId: number | null = null;

    const update = (event: PointerEvent): void => {
      const rect = this.joystickEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = event.clientX - cx;
      let dy = event.clientY - cy;
      const max = rect.width * 0.36;
      const len = Math.hypot(dx, dy);
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      this.joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.explorer.setMoveInput(dx / max, -dy / max);
    };
    this.joystickEl.addEventListener('pointerdown', (event) => {
      if (pointerId !== null) return;
      // Touching the joystick hands steering back to the visitor.
      if (this.walk) this.cancelWalk(false);
      pointerId = event.pointerId;

      try {
        this.joystickEl.setPointerCapture(pointerId);
      } catch {
        // optional
      }
      update(event);
      event.preventDefault();
    });
    this.joystickEl.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointerId) return;
      update(event);
      event.preventDefault();
    });
    const end = (event: PointerEvent): void => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      this.joystickKnob.style.transform = 'translate(-50%, -50%)';
      this.explorer.setMoveInput(0, 0);
    };
    this.joystickEl.addEventListener('pointerup', end);
    this.joystickEl.addEventListener('pointercancel', end);
    this.joystickEl.addEventListener('lostpointercapture', end);
  }

  /* ------------------------------ Focus trap -------------------------------- */

  private trapFocus(event: KeyboardEvent): void {
    const scope = this.dialogOpen ? this.dialogPanel : this.journalPanel;
    const focusables = Array.from(scope.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')).filter(
      (node) => node.offsetParent !== null,
    );
    if (focusables.length === 0) return;
    // Main consumes Tab while a panel owns input, so move focus on every
    // press, including ordinary intermediate buttons.
    const active=focusables.indexOf(document.activeElement as HTMLElement);
    const n=focusables.length;
    const next=active<0?(event.shiftKey?n-1:0):(active+n+(event.shiftKey?-1:1))%n;
    event.preventDefault();
    focusables[next].focus();
  }

  /* -------------------------------- Public API ------------------------------- */

  teleport(x: number, z: number, yaw?: number, pitch?: number): void {
    if (!this.active) return;
    if (this.walk) this.cancelWalk(false);
    const facing = this.explorer.facing;
    this.explorer.enter({ x, z, yaw: yaw ?? facing.yaw, pitch: pitch ?? facing.pitch });
    this.explorer.setEnabled(!this.dialogOpen && !this.journalOpen);
    this.target = null;
    this.lastPromptKey = '';
    this.lastZone = '';
    // Teleporting clears the cached target key; force the prompt off instead
    // of letting the old NPC/door hint linger until another target is found.
    this.updateTargetUi(null, true);
  }

  getTarget(): Target | null {
    return this.target;
  }

  get activeNow(): boolean {
    return this.active;
  }

  getSnapshot(): Record<string, unknown> {
    return {
      active: this.active,
      dialogOpen: this.dialogOpen,
      journalOpen: this.journalOpen,
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      yaw: this.explorer.facing.yaw,
      pitch: this.explorer.facing.pitch,
      locked: this.explorer.locked,
      seated: this.explorer.seated?.id??null,
      target: this.target,
      state: JSON.parse(JSON.stringify(this.state)) as SaveState,
      totalLixi: TOTAL_LIXI,
      remainingLixi: TOTAL_LIXI - this.state.picked.length,
      zone: this.lastZone,
      walk: this.walk
        ? { id: this.walk.id, label: this.walk.label, step: this.walk.index, steps: this.walk.points.length - 1 }
        : null,
    };
  }

  get heightAtBridge(): (x: number, z: number) => number {
    return bridgeHeight;
  }
}

export const RPG_META = { TOTAL_LIXI, BUILDINGS };
