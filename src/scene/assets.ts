import * as THREE from 'three';

export const TAU = Math.PI * 2;

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let value = seed >>> 0;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let next = Math.imul(value ^ (value >>> 15), 1 | value);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

export function rr(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}

export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

export function linear(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

interface TexOptions {
  srgb?: boolean;
  repeat?: [number, number];
}

export interface SignOptions {
  bg?: string;
  fg?: string;
  border?: string;
}

/** All artwork is drawn locally on canvases, so the scene needs no remote assets. */
export class TextureLibrary {
  readonly stone: THREE.CanvasTexture;
  readonly plaster: THREE.CanvasTexture;
  readonly wood: THREE.CanvasTexture;
  readonly roofTile: THREE.CanvasTexture;
  readonly ground: THREE.CanvasTexture;
  readonly window: THREE.CanvasTexture;
  readonly paddyGold: THREE.CanvasTexture;
  readonly paddyGreen: THREE.CanvasTexture;
  readonly waterRipple: THREE.CanvasTexture;
  readonly glow: THREE.CanvasTexture;
  readonly moon: THREE.CanvasTexture;
  readonly cloud: THREE.CanvasTexture;
  readonly flag: THREE.CanvasTexture;
  /* 3D relief: tangent-space normal maps generated from the same motifs as
     the albedo (cobbles, plaster trowel, wood grain, scalloped roof tiles,
     earth, rice rows), so the surfaces catch the lanterns and moonlight. */
  readonly normalStone: THREE.CanvasTexture;
  readonly normalPlaster: THREE.CanvasTexture;
  readonly normalWood: THREE.CanvasTexture;
  readonly normalRoof: THREE.CanvasTexture;
  readonly normalGround: THREE.CanvasTexture;
  readonly normalPaddy: THREE.CanvasTexture;

  private readonly anisotropy: number;
  private readonly owned: THREE.Texture[] = [];
  private readonly signs = new Map<string, THREE.CanvasTexture>();
  private readonly couplets = new Map<string, THREE.CanvasTexture>();
  private readonly awnings = new Map<string, THREE.CanvasTexture>();
  private readonly valances = new Map<string, THREE.CanvasTexture>();

  constructor(anisotropy: number) {
    this.anisotropy = Math.min(8, Math.max(1, anisotropy));
    this.stone = this.make(512, 512, (ctx, w, h) => this.drawStone(ctx, w, h));
    this.plaster = this.make(384, 384, (ctx, w, h) => this.drawPlaster(ctx, w, h));
    this.wood = this.make(384, 512, (ctx, w, h) => this.drawWood(ctx, w, h));
    this.roofTile = this.make(512, 512, (ctx, w, h) => this.drawRoof(ctx, w, h), {
      repeat: [1, 1],
    });
    this.ground = this.make(512, 512, (ctx, w, h) => this.drawGround(ctx, w, h), {
      repeat: [18, 18],
    });
    this.window = this.make(256, 340, (ctx, w, h) => this.drawWindow(ctx, w, h));
    this.paddyGold = this.make(512, 512, (ctx, w, h) => this.drawPaddy(ctx, w, h, true), {
      repeat: [1, 1],
    });
    this.paddyGreen = this.make(512, 512, (ctx, w, h) => this.drawPaddy(ctx, w, h, false), {
      repeat: [1, 1],
    });
    this.waterRipple = this.make(512, 512, (ctx, w, h) => this.drawWaterRipple(ctx, w, h), {
      srgb: false,
      repeat: [2, 16],
    });
    this.glow = this.make(160, 160, (ctx, w, h) => this.drawGlow(ctx, w, h));
    this.moon = this.make(512, 512, (ctx, w, h) => this.drawMoon(ctx, w, h));
    this.cloud = this.make(512, 160, (ctx, w, h) => this.drawCloud(ctx, w, h));
    this.flag = this.make(640, 400, (ctx, w, h) => this.drawCarpFlag(ctx, w, h));

    this.flag = this.make(640, 400, (ctx, w, h) => this.drawCarpFlag(ctx, w, h));

    // Normal maps share the repeat of their albedo partner.
    this.normalStone = this.makeNormal(512, 512, (u, v) => this.heightStone(u, v), 34, [1, 1]);
    this.normalPlaster = this.makeNormal(384, 384, (u, v) => this.heightPlaster(u, v), 13, [1, 1]);
    this.normalWood = this.makeNormal(384, 512, (u, v) => this.heightWood(u, v), 22, [1, 1]);
    this.normalRoof = this.makeNormal(512, 512, (u, v) => this.heightRoof(u, v), 36, [1, 1]);
    this.normalGround = this.makeNormal(256, 256, (u, v) => this.heightGround(u, v), 7, [18, 18]);
    this.normalPaddy = this.makeNormal(256, 256, (u, v) => this.heightPaddy(u, v), 30, [1, 1]);
  }

  private heightStone(u: number, v: number): number {
    // Running-bond cobbles with recessed mortar joints.
    const rows = 8;
    const cols = 6;
    const gy = v * rows;
    const row = Math.floor(gy);
    const gx = u * cols + (row % 2) * 0.5;
    const fx = gx - Math.floor(gx);
    const fy = gy - row;
    const edgeX = Math.min(fx, 1 - fx);
    const edgeY = Math.min(fy, 1 - fy);
    const mortar = Math.min(1, Math.min(edgeX, edgeY) * 9);
    const dome = 1 - Math.pow(Math.abs(fx - 0.5) * 2, 2.2) * 0.35 - Math.pow(Math.abs(fy - 0.5) * 2, 2.2) * 0.3;
    const grain = 0.07 * Math.sin((u * 23 + v * 17) * TAU) * Math.cos((u * 9 - v * 13) * TAU);
    return mortar * dome + grain;
  }

  private heightPlaster(u: number, v: number): number {
    // Soft lime-plaster trowel sweeps. Phase-warped slow waves keep the relief
    // organic; a ruled lattice of sines read as woven cane on the walls.
    const w1 = Math.sin(v * TAU * 1.3 + 0.7) * 0.9;
    const w2 = Math.sin(u * TAU * 1.7 + 1.1) * 0.8;
    const sweep = 0.16 * Math.sin((u * 2 + v * 1) * TAU + w1);
    const sweep2 = 0.1 * Math.sin((u * 3 - v * 2) * TAU + w2);
    const dab = 0.05 * Math.sin(u * TAU * 5 + w1 * 1.6 + Math.sin(v * TAU * 4) * 1.2);
    const stipple = 0.02 * Math.sin(u * TAU * 17 + Math.sin(v * TAU * 13) * 2) * Math.sin(v * TAU * 19 + Math.sin(u * TAU * 11) * 1.7);
    return 0.5 + sweep + sweep2 + dab + stipple;
  }

  private heightWood(u: number, v: number): number {
    // Long grain running down the plank, warped slightly so it is not ruled.
    const warp = 0.22 * Math.sin(v * TAU * 2 + Math.sin(u * TAU * 2) * 0.8);
    const g1 = Math.sin((u * 9 + warp) * TAU);
    const g2 = Math.sin((u * 21 + warp * 2.3 + 0.5) * TAU) * 0.45;
    const g3 = Math.sin((u * 43 - warp * 3.1) * TAU) * 0.2;
    const knot = Math.exp(-Math.pow((u - 0.32) * 6, 2) - Math.pow((v - 0.28) * 7, 2)) * Math.sin(Math.hypot(u - 0.32, v - 0.28) * 150) * 0.4;
    return 0.5 + 0.22 * g1 + 0.1 * g2 + 0.05 * g3 + knot;
  }

  private heightRoof(u: number, v: number): number {
    // Scalloped yin-yang tiles: rounded lower lip, raised centre, shadowed gap.
    const cols = 8;
    const rows = 8;
    const gy = v * rows;
    const row = Math.floor(gy);
    const fy = gy - row;
    const gx = u * cols + (row % 2) * 0.5;
    const fx = gx - Math.floor(gx);
    const arc = Math.sqrt(Math.max(0, 1 - Math.pow((fx - 0.5) * 2, 2)));
    const lip = Math.pow(fy, 1.6) * 0.75 * arc;
    const groove = Math.pow(Math.abs(fx - 0.5) * 2, 5) * 0.45;
    const overlap = fy > 0.86 ? (fy - 0.86) * 5 : 0;
    return 0.22 + lip - groove - overlap + arc * 0.25;
  }

  private heightGround(u: number, v: number): number {
    // Earth with scattered pebbles and small clods.
    let h = 0.5;
    h += 0.18 * Math.sin((u * 5 + v * 4) * TAU + 0.7);
    h += 0.11 * Math.sin((u * 11 - v * 9) * TAU + 1.9);
    h += 0.07 * Math.cos((u * 19 + v * 15) * TAU);
    h += 0.05 * Math.sin((u * 31 - v * 27) * TAU + 0.3);
    // A few rounded pebbles per tile.
    const pebbles: [number, number, number][] = [[0.18, 0.24, 0.075], [0.63, 0.14, 0.05], [0.82, 0.58, 0.085], [0.38, 0.72, 0.06], [0.57, 0.9, 0.045], [0.08, 0.86, 0.05]];
    for (const [px, py, r] of pebbles) {
      let dx = Math.abs(u - px);
      let dy = Math.abs(v - py);
      if (dx > 0.5) dx = 1 - dx;
      if (dy > 0.5) dy = 1 - dy;
      const d = Math.hypot(dx, dy) / r;
      if (d < 1) h += (1 - d * d) * 0.9;
    }
    return h;
  }

  private heightPaddy(u: number, v: number): number {
    const rows = Math.sin((v * 10 + Math.sin(u * TAU * 2) * 0.12) * TAU);
    const fine = Math.sin((u * 34 + v * 6) * TAU) * 0.3;
    return 0.5 + 0.32 * rows + 0.1 * fine + 0.06 * Math.sin((u * 7 - v * 3) * TAU);
  }

  /** Builds a tileable tangent-space normal map from a scalar height field. */
  private makeNormal(
    width: number,
    height: number,
    heightAt: (u: number, v: number) => number,
    strength: number,
    repeat?: [number, number],
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
    const field = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) field[y * width + x] = heightAt(x / width, y / height);
    }
    const img = ctx.createImageData(width, height);
    const data = img.data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const xl = (x - 1 + width) % width;
        const xr = (x + 1) % width;
        const yu = (y - 1 + height) % height;
        const yd = (y + 1) % height;
        const dx = (field[y * width + xr] - field[y * width + xl]) * strength;
        const dy = (field[yd * width + x] - field[yu * width + x]) * strength;
        // OpenGL-style tangent normal: (-dh/dx, -dh/dy_up, 1); canvas Y is down.
        let nx = -dx;
        let ny = dy;
        let nz = 1;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const i = (y * width + x) * 4;
        data[i] = Math.round((nx * 0.5 + 0.5) * 255);
        data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = this.anisotropy;
    if (repeat) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat[0], repeat[1]);
    }
    this.owned.push(texture);
    return texture;
  }

  private make(
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    options: TexOptions = {},
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
    draw(ctx, width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.anisotropy = this.anisotropy;
    if (options.repeat) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(options.repeat[0], options.repeat[1]);
    }
    this.owned.push(texture);
    return texture;
  }

  private drawStone(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(17);
    ctx.fillStyle = '#39313b';
    ctx.fillRect(0, 0, w, h);
    let y = -12;
    let row = 0;
    while (y < h + 20) {
      const rowH = 58 + rng() * 24;
      let x = row % 2 === 0 ? -60 : -12;
      while (x < w + 20) {
        const slabW = 70 + rng() * 52;
        const inset = 1.2 + rng() * 1.2;
        const jitter = 3 + rng() * 3;
        const light = 82 + rng() * 22;
        const poly: [number, number][] = [
          [x + inset + rng() * 3, y + inset + rng() * jitter],
          [x + slabW - inset - rng() * 3, y + inset + rng() * jitter],
          [x + slabW - inset, y + rowH - inset - rng() * jitter],
          [x + inset + rng() * 3, y + rowH - inset - rng() * jitter],
        ];
        ctx.beginPath();
        poly.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        const grad = ctx.createLinearGradient(x, y, x + slabW, y + rowH);
        grad.addColorStop(0, `rgb(${light + 15}, ${light + 10}, ${light + 12})`);
        grad.addColorStop(1, `rgb(${light - 13}, ${light - 19}, ${light - 12})`);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(18, 15, 24, 0.38)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 228, 195, 0.10)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(poly[0][0] + 5, poly[0][1] + 5);
        ctx.lineTo(poly[1][0] - 5, poly[1][1] + 5);
        ctx.stroke();
        if (rng() > 0.62) {
          ctx.fillStyle = `rgba(94, 124, 88, ${0.08 + rng() * 0.1})`;
          ctx.beginPath();
          ctx.ellipse(x + rng() * slabW, y + rowH - 12, 14 + rng() * 22, 5 + rng() * 6, 0, 0, TAU);
          ctx.fill();
        }
        x += slabW;
      }
      y += rowH;
      row++;
    }
    for (let i = 0; i < 2400; i++) {
      const a = rng() * 0.07;
      ctx.fillStyle = rng() > 0.5 ? `rgba(255,240,215,${a})` : `rgba(5,5,12,${a * 2})`;
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
    }
  }

  private drawPlaster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(91);
    ctx.fillStyle = '#e6d5b6';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 100; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 18 + rng() * 72;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      const dark = rng() > 0.5;
      grad.addColorStop(0, dark ? 'rgba(93,68,50,0.10)' : 'rgba(255,247,224,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 16; i++) {
      const x = rng() * w;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(73,53,41,0.16)');
      grad.addColorStop(0.65, 'rgba(73,53,41,0.02)');
      grad.addColorStop(1, 'rgba(73,53,41,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 2 + rng() * 6, h);
    }
    ctx.strokeStyle = 'rgba(75, 52, 39, 0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 70 + rng() * 16);
    ctx.bezierCurveTo(w * 0.3, 78, w * 0.6, 64, w, 74);
    ctx.stroke();
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = `rgba(${rng() > 0.5 ? '255,240,214' : '72,50,38'},${rng() * 0.06})`;
      ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
    }
  }

  private drawWood(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(33);
    const base = ctx.createLinearGradient(0, 0, w, 0);
    base.addColorStop(0, '#9c7252');
    base.addColorStop(0.5, '#b38964');
    base.addColorStop(1, '#8c6247');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 42 + rng() * 12) {
      ctx.fillStyle = `rgba(43, 23, 16, ${0.16 + rng() * 0.16})`;
      ctx.fillRect(x, 0, 2.5, h);
      ctx.fillStyle = 'rgba(255, 222, 174, 0.09)';
      ctx.fillRect(x + 3, 0, 1.5, h);
    }
    for (let i = 0; i < 170; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const len = 30 + rng() * 150;
      ctx.strokeStyle = `rgba(47, 25, 17, ${0.05 + rng() * 0.13})`;
      ctx.lineWidth = 1 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 8, y + len * 0.3, x - 8, y + len * 0.65, x + 3, y + len);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.strokeStyle = 'rgba(42, 22, 16, 0.26)';
      ctx.lineWidth = 2;
      for (let k = 1; k <= 4; k++) {
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + k * 4, 2 + k * 1.7, 0.2, 0, TAU);
        ctx.stroke();
      }
    }
  }

  private drawRoof(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(71);
    ctx.fillStyle = '#a8afbc';
    ctx.fillRect(0, 0, w, h);
    const tileW = 64;
    const tileH = 64;
    for (let row = 0; row < h / tileH + 1; row++) {
      const y = row * tileH - 18;
      const offset = row % 2 === 0 ? 0 : -tileW / 2;
      for (let col = -1; col < w / tileW + 1; col++) {
        const x = col * tileW + offset;
        const shade = 168 + rng() * 44;
        ctx.beginPath();
        ctx.moveTo(x + 2, y);
        ctx.lineTo(x + tileW - 2, y);
        ctx.lineTo(x + tileW - 2, y + 47);
        ctx.quadraticCurveTo(x + tileW - 2, y + tileH + 4, x + tileW / 2, y + tileH + 4);
        ctx.quadraticCurveTo(x + 2, y + tileH + 4, x + 2, y + 47);
        ctx.closePath();
        const grad = ctx.createLinearGradient(x, y, x, y + tileH + 4);
        grad.addColorStop(0, `rgb(${shade + 24}, ${shade + 26}, ${shade + 34})`);
        grad.addColorStop(0.55, `rgb(${shade}, ${shade + 2}, ${shade + 10})`);
        grad.addColorStop(1, `rgb(${shade - 44}, ${shade - 40}, ${shade - 30})`);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(31, 32, 49, 0.56)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 247, 223, ${0.02 + rng() * 0.09})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x + tileW / 2, y + 27, 22, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(42, 72, 54, ${rng() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 3 + rng() * 12, 2 + rng() * 5, 0, 0, TAU);
      ctx.fill();
    }
  }

  private drawGround(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(107);
    ctx.fillStyle = '#172d29';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 25 + rng() * 85;
      const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
      const hue = rng();
      grad.addColorStop(0, hue > 0.5 ? 'rgba(62,96,61,0.24)' : 'rgba(40,24,35,0.22)');
      grad.addColorStop(1, 'rgba(20,45,40,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 900; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.strokeStyle = `rgba(${rng() > 0.58 ? '106,139,81' : '39,61,44'}, ${0.15 + rng() * 0.25})`;
      ctx.lineWidth = 1 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 6, y - 5 - rng() * 8);
      ctx.stroke();
    }
  }

  private drawWindow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.fillStyle = '#311b14';
    ctx.fillRect(0, 0, w, h);
    const inset = 18;
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 6, w * 0.5, h * 0.5, h * 0.7);
    grad.addColorStop(0, '#fff0be');
    grad.addColorStop(0.38, '#ffc86c');
    grad.addColorStop(1, '#e9862d');
    ctx.fillStyle = grad;
    ctx.fillRect(inset, inset, w - inset * 2, h - inset * 2);
    ctx.strokeStyle = '#4a281a';
    ctx.lineWidth = 8;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    for (let i = 1; i <= 2; i++) {
      const x = inset + ((w - inset * 2) / 3) * i;
      ctx.fillStyle = '#4a281a';
      ctx.fillRect(x - 4, inset, 8, h - inset * 2);
    }
    for (let i = 1; i <= 3; i++) {
      const y = inset + ((h - inset * 2) / 4) * i;
      ctx.fillStyle = '#4a281a';
      ctx.fillRect(inset, y - 4, w - inset * 2, 8);
    }
    const cellW = (w - inset * 2) / 3;
    const cellH = (h - inset * 2) / 4;
    ctx.strokeStyle = 'rgba(74, 40, 26, 0.86)';
    ctx.lineWidth = 3.5;
    for (let cx = 0; cx < 3; cx++) {
      for (let cy = 0; cy < 4; cy++) {
        const px = inset + cellW * (cx + 0.5);
        const py = inset + cellH * (cy + 0.5);
        const r = Math.min(cellW, cellH) * 0.26;
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r, py);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r, py);
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255, 246, 209, 0.2)';
    ctx.fillRect(22, 24, 5, h - 48);
  }

  private drawPaddy(ctx: CanvasRenderingContext2D, w: number, h: number, gold: boolean): void {
    const rng = mulberry32(gold ? 57 : 122);
    ctx.fillStyle = gold ? '#5d4c1e' : '#1e3c2e';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      ctx.fillStyle = gold ? 'rgba(28, 25, 12, 0.5)' : 'rgba(7, 24, 20, 0.55)';
      ctx.fillRect(0, y, w, 2 + rng() * 2);
      ctx.fillStyle = gold ? 'rgba(208, 164, 63, 0.24)' : 'rgba(91, 139, 93, 0.22)';
      ctx.fillRect(0, y + 4, w, 2);
      for (let x = -8; x < w; x += 5 + rng() * 5) {
        ctx.strokeStyle = gold
          ? `rgba(${220 + Math.floor(rng() * 30)}, ${177 + Math.floor(rng() * 38)}, ${56 + Math.floor(rng() * 40)}, ${0.38 + rng() * 0.42})`
          : `rgba(${62 + Math.floor(rng() * 40)}, ${120 + Math.floor(rng() * 40)}, ${65 + Math.floor(rng() * 30)}, ${0.35 + rng() * 0.4})`;
        ctx.lineWidth = 1.2 + rng() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y + 3);
        ctx.lineTo(x + 2 + rng() * 4, y + 1 + rng() * 5);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = gold ? 'rgba(255, 214, 94, 0.16)' : 'rgba(136, 172, 94, 0.15)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 8 + rng() * 28, 2 + rng() * 5, 0, 0, TAU);
      ctx.fill();
    }
  }

  private drawWaterRipple(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(401);
    ctx.fillStyle = '#777777';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const len = 25 + rng() * 110;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(225,225,225,0.22)' : 'rgba(20,20,20,0.18)';
      ctx.lineWidth = 1 + rng() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + len * 0.3, y - 4 + rng() * 8, x + len * 0.65, y + 4 - rng() * 8, x + len, y + (rng() - 0.5) * 7);
      ctx.stroke();
    }
  }

  private drawGlow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,0.7)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  private drawMoon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(611);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const r = 205;
    const body = ctx.createRadialGradient(cx - 60, cy - 72, 18, cx, cy, r);
    body.addColorStop(0, '#fff9e5');
    body.addColorStop(0.5, '#ffe3a2');
    body.addColorStop(1, '#efac5e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    for (let i = 0; i < 24; i++) {
      const angle = rng() * TAU;
      const dist = Math.sqrt(rng()) * r * 0.85;
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist;
      const cr = 9 + rng() * 36;
      ctx.fillStyle = `rgba(163, 105, 63, ${0.07 + rng() * 0.13})`;
      ctx.beginPath();
      ctx.ellipse(x, y, cr, cr * (0.65 + rng() * 0.35), rng() * TAU, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 241, 203, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const shade = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    shade.addColorStop(0, 'rgba(255,255,255,0)');
    shade.addColorStop(0.62, 'rgba(111,64,51,0.03)');
    shade.addColorStop(1, 'rgba(64,35,42,0.28)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 241, 205, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, TAU);
    ctx.stroke();
  }

  private drawCloud(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const rng = mulberry32(88);
    ctx.clearRect(0, 0, w, h);
    ctx.filter = 'blur(16px)';
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.06 + rng() * 0.09})`;
      ctx.beginPath();
      ctx.ellipse(50 + rng() * (w - 100), h * 0.5 + (rng() - 0.5) * 44, 40 + rng() * 78, 10 + rng() * 20, 0, 0, TAU);
      ctx.fill();
    }
    ctx.filter = 'none';
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createRadialGradient(w/2,h/2,24,w/2,h/2,w/2);
    fade.addColorStop(0,'white');
    fade.addColorStop(1,'transparent');
    ctx.fillStyle = fade;
    ctx.fillRect(0,0,w,h);
    ctx.restore();
  }

  private drawCarpFlag(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c41c1e');
    grad.addColorStop(0.52, '#aa1419');
    grad.addColorStop(1, '#7b0b13');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f1bf5d';
    ctx.lineWidth = 9;
    ctx.strokeRect(13, 13, w - 26, h - 26);
    ctx.strokeStyle = 'rgba(255, 222, 143, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(27, 27, w - 54, h - 54);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(255, 209, 106, ${0.04 + (i % 7) * 0.008})`;
      ctx.beginPath();
      ctx.arc((i * 89) % w, (i * 47) % h, 2 + (i % 5), 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(w * 0.44, h * 0.49);
    ctx.rotate(-0.12);
    const fishGrad = ctx.createLinearGradient(-150, -60, 120, 70);
    fishGrad.addColorStop(0, '#fff0b3');
    fishGrad.addColorStop(0.42, '#ffc84f');
    fishGrad.addColorStop(1, '#d4861e');
    ctx.fillStyle = fishGrad;
    ctx.beginPath();
    ctx.moveTo(-95, 0);
    ctx.bezierCurveTo(-42, -78, 64, -70, 122, -12);
    ctx.bezierCurveTo(72, 52, -35, 70, -95, 0);
    ctx.fill();
    ctx.strokeStyle = '#7f4512';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(115, -10);
    ctx.lineTo(184, -66);
    ctx.quadraticCurveTo(165, -12, 188, 2);
    ctx.lineTo(186, 24);
    ctx.quadraticCurveTo(152, 32, 124, 18);
    ctx.closePath();
    ctx.fillStyle = '#ffb83a';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, -48);
    ctx.lineTo(78, -98);
    ctx.lineTo(92, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(20, 45);
    ctx.lineTo(43, 88);
    ctx.lineTo(64, 39);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(115, 62, 19, 0.55)';
    ctx.lineWidth = 3.2;
    for (let i = 0; i < 6; i++) {
      const sx = -58 + i * 28;
      ctx.beginPath();
      ctx.arc(sx, -14, 24, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, 15, 22, 0.4, 2.1);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff8df';
    ctx.beginPath();
    ctx.arc(-66, -17, 17, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1f1012';
    ctx.beginPath();
    ctx.arc(-69, -17, 8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#693516';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-88, 12, 22, 0.35, 1.45);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffe5a5';
    ctx.font = '700 76px "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 8;
    ctx.fillText('Tết', w * 0.83, h * 0.74);
    ctx.shadowBlur = 0;
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = 'rgba(255, 220, 147, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w * 0.87 + i * 12, h * 0.12 + i * 4, 8 + i * 4, 0.4, 2.4);
      ctx.stroke();
    }
  }

  sign(text: string, options: SignOptions = {}): THREE.CanvasTexture {
    const key = `${text}|${options.bg ?? ''}|${options.fg ?? ''}|${options.border ?? ''}`;
    const existing = this.signs.get(key);
    if (existing) return existing;
    const bg = options.bg ?? '#1e0c13';
    const fg = options.fg ?? '#f8d98e';
    const border = options.border ?? '#d9a84d';
    const tex = this.make(1024, 280, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, bg);
      grad.addColorStop(0.5, '#35131a');
      grad.addColorStop(1, bg);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = border;
      ctx.lineWidth = 12;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.strokeStyle = 'rgba(255, 224, 151, 0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 28, w - 56, h - 56);
      for (const sx of [1, w - 1]) {
        for (const sy of [1, h - 1]) {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.scale(sx > 1 ? -1 : 1, sy > 1 ? -1 : 1);
          ctx.strokeStyle = border;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(48, 48, 24, 0.1, Math.PI * 0.5);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(90, 48, 12, 0, Math.PI * 0.5);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.fillStyle = fg;
      let fontSize = 116;
      ctx.font = `700 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
      const maxWidth = w - 196;
      while (ctx.measureText(text).width > maxWidth && fontSize > 44) {
        fontSize -= 4;
        ctx.font = `700 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.fillText(text, w / 2, h / 2 + 7);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      for (const x of [72, w - 72]) {
        ctx.fillStyle = border;
        ctx.save();
        ctx.translate(x, h / 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-9, -9, 18, 18);
        ctx.restore();
      }
    });
    this.signs.set(key, tex);
    return tex;
  }

  couplet(text: string, red = '#8e1319'): THREE.CanvasTexture {
    const key = `${text}|${red}`;
    const existing = this.couplets.get(key);
    if (existing) return existing;
    const letters = [...text.replace(/\s+/g, '')];
    const tex = this.make(256, 1024, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, red);
      grad.addColorStop(0.5, '#b21b1f');
      grad.addColorStop(1, '#761016');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e5b555';
      ctx.lineWidth = 7;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = 'rgba(255, 226, 157, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 22, w - 44, h - 44);
      ctx.fillStyle = '#f4cf79';
      ctx.save();
      ctx.translate(w / 2, 70);
      for (let p = 0; p < 5; p++) {
        ctx.rotate(TAU / 5);
        ctx.beginPath();
        ctx.ellipse(0, -17, 9, 18, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#fbe3a3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const top = 118;
      const usable = h - top - 104;
      const step = Math.min(102, usable / letters.length);
      const size = Math.min(94, step * 0.92);
      ctx.font = `700 ${size}px "Cormorant Garamond", Georgia, serif`;
      ctx.shadowColor = 'rgba(41, 7, 9, 0.7)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      letters.forEach((letter, index) => {
        ctx.fillText(letter, w / 2, top + step * (index + 0.5));
      });
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = '#e5b555';
      ctx.save();
      ctx.translate(w / 2, h - 54);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
    });
    this.couplets.set(key, tex);
    return tex;
  }

  awning(a: string, b: string): THREE.CanvasTexture {
    const key = `${a}|${b}`;
    const existing = this.awnings.get(key);
    if (existing) return existing;
    const tex = this.make(512, 256, (ctx, w, h) => {
      const stripes = 8;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? a : b;
        ctx.fillRect(i * sw, 0, sw + 1, h);
        ctx.fillStyle = 'rgba(255, 235, 194, 0.08)';
        ctx.fillRect(i * sw + 4, 0, 5, h);
        ctx.fillStyle = 'rgba(27, 9, 15, 0.12)';
        ctx.fillRect((i + 1) * sw - 4, 0, 4, h);
      }
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, 'rgba(255, 232, 180, 0.18)');
      shade.addColorStop(0.5, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(18, 8, 18, 0.34)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    });
    this.awnings.set(key, tex);
    return tex;
  }

  valance(a: string, b: string): THREE.CanvasTexture {
    const key = `${a}|${b}`;
    const existing = this.valances.get(key);
    if (existing) return existing;
    const tex = this.make(512, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const count = 8;
      const sw = w / count;
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = i % 2 === 0 ? a : b;
        ctx.beginPath();
        ctx.moveTo(i * sw, 0);
        ctx.lineTo((i + 1) * sw, 0);
        ctx.lineTo((i + 1) * sw, 62);
        ctx.arc(i * sw + sw / 2, 62, sw / 2, 0, Math.PI, false);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(40, 15, 19, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(i * sw + sw / 2, 62, sw / 2, 0, Math.PI, false);
        ctx.stroke();
      }
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, 'rgba(25, 8, 15, 0.28)');
      shade.addColorStop(0.3, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(20, 7, 15, 0.26)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    });
    this.valances.set(key, tex);
    return tex;
  }

  monogram(text: string, color = '#ffe09a'): THREE.CanvasTexture {
    const key = `mono|${text}|${color}`;
    const existing = this.signs.get(key);
    if (existing) return existing;
    const tex = this.make(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 220px "Cormorant Garamond", Georgia, serif';
      ctx.shadowColor = 'rgba(62, 13, 8, 0.65)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 6;
      ctx.fillText(text, w / 2, h / 2 + 10);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w * 0.25, h * 0.94);
      ctx.quadraticCurveTo(w * 0.5, h * 0.88, w * 0.75, h * 0.94);
      ctx.stroke();
    });
    this.signs.set(key, tex);
    return tex;
  }

  dispose(): void {
    this.owned.forEach((texture) => texture.dispose());
    this.owned.length = 0;
    this.signs.clear();
    this.couplets.clear();
    this.awnings.clear();
    this.valances.clear();
  }
}

/** Small cache of materials keyed by semantic role, owned by the world. */
export class MaterialLibrary {
  private readonly cache = new Map<string, THREE.Material>();

  standard(key: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const existing = this.cache.get(key);
    if (existing) return existing as THREE.MeshStandardMaterial;
    const material = new THREE.MeshStandardMaterial(params);
    material.name=key;
    this.cache.set(key, material);
    return material;
  }

  physical(key: string, params: THREE.MeshPhysicalMaterialParameters): THREE.MeshPhysicalMaterial {
    const existing = this.cache.get(key);
    if (existing) return existing as THREE.MeshPhysicalMaterial;
    const material = new THREE.MeshPhysicalMaterial(params);
    material.name=key;
    this.cache.set(key, material);
    return material;
  }

  basic(key: string, params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    const existing = this.cache.get(key);
    if (existing) return existing as THREE.MeshBasicMaterial;
    const material = new THREE.MeshBasicMaterial(params);
    material.name=key;
    this.cache.set(key, material);
    return material;
  }

  dispose(): void {
    for (const material of this.cache.values()) material.dispose();
    this.cache.clear();
  }
}

export function setVertexColor(geometry: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function scaleUv(geometry: THREE.BufferGeometry, su: number, sv: number): THREE.BufferGeometry {
  const uv = geometry.attributes.uv;
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return geometry;
}
