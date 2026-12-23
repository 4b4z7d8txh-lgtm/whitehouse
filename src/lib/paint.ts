/**
 * The paint engine. Every paintable surface owns an offscreen canvas that is
 * the albedo map of its material. Tools stamp into that canvas at the UV of a
 * raycast hit; the GPU texture is refreshed once per frame when dirty.
 */
import * as THREE from 'three';
import type { Cell, PaintableGeometry } from './geometry';
import { history } from './history';
import {
  BUMP_M,
  type BumpKind,
  ctx2d,
  drawRug,
  fillPattern,
  getBumpCanvas,
  makeCanvas,
  rng,
} from './textures';
import { lightFor } from './assets';
import { LITE } from './device';
import { finishParams, type FinishKind, type TextureKind } from './palette';

export const PPM = LITE ? 56 : 96; // texels per metre (lighter on phones; a whole house of surfaces)
const MAX_PX = 2048;

export type BaseKind = TextureKind | 'rug';

export interface SurfaceSpec {
  id: string;
  label: string;
  kind: BaseKind;
  color: string;
  bump: BumpKind;
  finish: FinishKind;
  bumpScale?: number;
  clearcoat?: number;
  envIntensity?: number;
}

export interface Surface {
  spec: SurfaceSpec;
  id: string;
  label: string;
  width: number;
  height: number;
  ppm: number;
  cells: Cell[];
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  base: HTMLCanvasElement;
  before: HTMLCanvasElement | null;
  texture: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture | null;
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  mesh: THREE.Mesh | null;
  finish: FinishKind;
  bump: BumpKind;
  gpuDirty: boolean;
  saveDirty: boolean;
}

export const surfaces = new Map<string, Surface>();

const bumpBases = new Map<BumpKind, THREE.CanvasTexture>();

function bumpTexture(kind: BumpKind, w: number, h: number): THREE.CanvasTexture | null {
  if (kind === 'none') return null;
  let base = bumpBases.get(kind);
  if (!base) {
    base = new THREE.CanvasTexture(getBumpCanvas(kind));
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = 4;
    bumpBases.set(kind, base);
  }
  const t = base.clone(); // shares the image source and its GPU upload
  t.repeat.set(w / BUMP_M[kind], h / BUMP_M[kind]);
  return t;
}

function paintBase(s: { canvas: HTMLCanvasElement; ppm: number }, spec: SurfaceSpec) {
  const ctx = ctx2d(s.canvas);
  const { width: W, height: H } = s.canvas;
  if (spec.kind === 'rug') {
    ctx.fillStyle = spec.color;
    ctx.fillRect(0, 0, W, H);
    drawRug(ctx, 0, 0, W, H, s.ppm, spec.color);
  } else {
    fillPattern(ctx, spec.kind, spec.color, s.ppm, 0, 0, W, H);
  }
}

export function createSurface(spec: SurfaceSpec, pg: PaintableGeometry): Surface {
  const existing = surfaces.get(spec.id);
  if (existing) return existing;
  // boards need finer detail than plain walls
  const fine = spec.kind === 'oak' || spec.kind === 'herringbone' ? 1.6 : 1;
  const ppm = Math.min(PPM * fine, MAX_PX / Math.max(pg.width, pg.height));
  const canvas = makeCanvas(pg.width * ppm, pg.height * ppm);
  const base = makeCanvas(canvas.width, canvas.height);
  paintBase({ canvas: base, ppm }, spec);
  const ctx = ctx2d(canvas);
  ctx.drawImage(base, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  const fp = finishParams(spec.finish);
  const bumpTex = bumpTexture(spec.bump, pg.width, pg.height);
  const params: THREE.MeshPhysicalMaterialParameters = {
    map: texture,
    roughness: fp.roughness,
    metalness: fp.metalness,
    bumpMap: bumpTex,
    bumpScale: spec.bumpScale ?? 1,
    envMapIntensity: spec.envIntensity ?? 1,
    aoMap: lightFor(spec.id),
  };
  const material = spec.clearcoat
    ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: spec.clearcoat, clearcoatRoughness: 0.35 })
    : new THREE.MeshStandardMaterial(params);
  material.shadowSide = THREE.DoubleSide;
  const s: Surface = {
    spec,
    id: spec.id,
    label: spec.label,
    width: pg.width,
    height: pg.height,
    ppm,
    cells: pg.cells,
    canvas,
    ctx,
    base,
    before: null,
    texture,
    bumpTex,
    material,
    mesh: null,
    finish: spec.finish,
    bump: spec.bump,
    gpuDirty: false,
    saveDirty: false,
  };
  surfaces.set(spec.id, s);
  return s;
}

export function setFinish(s: Surface, finish: FinishKind, bump: BumpKind) {
  s.finish = finish;
  const fp = finishParams(finish);
  s.material.roughness = fp.roughness;
  s.material.metalness = fp.metalness;
  if (bump !== s.bump) {
    s.bump = bump;
    s.bumpTex?.dispose();
    s.bumpTex = bumpTexture(bump, s.width, s.height);
    s.material.bumpMap = s.bumpTex;
    s.material.needsUpdate = true;
  }
  s.saveDirty = true;
}

// ---------------------------------------------------------------- hit helpers

export function uvToPx(s: Surface, uv: THREE.Vector2): [number, number] {
  return [uv.x * s.canvas.width, (1 - uv.y) * s.canvas.height];
}

export function cellAt(s: Surface, px: number, py: number): number {
  const mx = px / s.ppm;
  const my = py / s.ppm;
  let best = -1;
  let bestD = Infinity;
  s.cells.forEach((c, i) => {
    const dx = Math.max(c.x - mx, 0, mx - (c.x + c.w));
    const dy = Math.max(c.y - my, 0, my - (c.y + c.h));
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

// ---------------------------------------------------------------- stamping

export type PaintTool = 'brush' | 'roller' | 'spray' | 'eraser' | 'texture';

export interface StampOptions {
  tool: PaintTool;
  color: string;
  texture: TextureKind;
  /** Brush radius in metres. */
  radius: number;
  cell: number;
}

const scratch = makeCanvas(256, 256);
const sctx = ctx2d(scratch);
const maskC = makeCanvas(256, 256);
const mctx = ctx2d(maskC);
const sprayRand = rng(4242);

function ensure(c: HTMLCanvasElement, w: number, h: number) {
  if (c.width < w || c.height < h) {
    c.width = Math.max(c.width, Math.ceil(w));
    c.height = Math.max(c.height, Math.ceil(h));
  }
}

interface Stroke {
  surface: Surface;
  rect: [number, number, number, number] | null; // x0,y0,x1,y1
  label: string;
}

let stroke: Stroke | null = null;

export function beginStroke(s: Surface, label: string) {
  if (stroke) endStroke();
  if (!s.before) s.before = makeCanvas(s.canvas.width, s.canvas.height);
  const b = ctx2d(s.before);
  b.clearRect(0, 0, s.before.width, s.before.height);
  b.drawImage(s.canvas, 0, 0);
  stroke = { surface: s, rect: null, label };
}

export function activeStrokeSurface() {
  return stroke?.surface ?? null;
}

function grow(x0: number, y0: number, x1: number, y1: number) {
  if (!stroke) return;
  const r = stroke.rect;
  stroke.rect = r
    ? [Math.min(r[0], x0), Math.min(r[1], y0), Math.max(r[2], x1), Math.max(r[3], y1)]
    : [x0, y0, x1, y1];
}

function copyRect(src: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const c = makeCanvas(w, h);
  ctx2d(c).drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

export function endStroke(extra?: { undo: () => void; redo: () => void }) {
  if (!stroke) return;
  const { surface: s, rect, label } = stroke;
  stroke = null;
  if (!rect && !extra) return;
  let before: HTMLCanvasElement | null = null;
  let after: HTMLCanvasElement | null = null;
  let x = 0;
  let y = 0;
  if (rect) {
    x = Math.max(0, Math.floor(rect[0]));
    y = Math.max(0, Math.floor(rect[1]));
    const x1 = Math.min(s.canvas.width, Math.ceil(rect[2]));
    const y1 = Math.min(s.canvas.height, Math.ceil(rect[3]));
    const w = x1 - x;
    const h = y1 - y;
    if (w > 0 && h > 0) {
      before = copyRect(s.before!, x, y, w, h);
      after = copyRect(s.canvas, x, y, w, h);
    }
  }
  const put = (c: HTMLCanvasElement | null) => {
    if (!c) return;
    s.ctx.clearRect(x, y, c.width, c.height);
    s.ctx.drawImage(c, x, y);
    s.gpuDirty = true;
    s.saveDirty = true;
  };
  history.push({
    label,
    undo: () => {
      put(before);
      extra?.undo();
    },
    redo: () => {
      put(after);
      extra?.redo();
    },
  });
  s.saveDirty = true;
}

/** Stamp the tool once at canvas pixel (px,py). */
export function stamp(s: Surface, px: number, py: number, o: StampOptions) {
  const r = Math.max(2, o.radius * s.ppm);
  let w: number;
  let h: number;
  if (o.tool === 'roller' || o.tool === 'texture') {
    w = r * 2;
    h = r * 0.9;
  } else {
    w = r * 2;
    h = r * 2;
  }
  const x0 = Math.round(px - w / 2);
  const y0 = Math.round(py - h / 2);
  const W = Math.ceil(w);
  const H = Math.ceil(h);
  ensure(scratch, W, H);
  ensure(maskC, W, H);

  // 1. fill
  sctx.save();
  sctx.globalCompositeOperation = 'copy';
  if (o.tool === 'eraser') {
    sctx.drawImage(s.base, x0, y0, W, H, 0, 0, W, H);
  } else {
    sctx.translate(-x0, -y0);
    fillPattern(sctx, o.tool === 'texture' ? o.texture : 'solid', o.color, s.ppm, x0, y0, W, H);
  }
  sctx.restore();

  // 2. mask
  mctx.save();
  mctx.globalCompositeOperation = 'source-over';
  mctx.clearRect(0, 0, W, H);
  let alpha = 1;
  if (o.tool === 'brush' || o.tool === 'eraser') {
    const g = mctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(o.tool === 'eraser' ? 0.6 : 0.55, 'rgba(0,0,0,0.92)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = g;
    mctx.fillRect(0, 0, W, H);
    alpha = o.tool === 'brush' ? 0.85 : 0.9;
  } else if (o.tool === 'roller' || o.tool === 'texture') {
    const edge = Math.max(2, r * 0.12);
    mctx.fillStyle = '#000';
    mctx.fillRect(0, 0, W, H);
    mctx.globalCompositeOperation = 'destination-in';
    const gx = mctx.createLinearGradient(0, 0, W, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)');
    gx.addColorStop(edge / W, 'rgba(0,0,0,1)');
    gx.addColorStop(1 - edge / W, 'rgba(0,0,0,1)');
    gx.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = gx;
    mctx.fillRect(0, 0, W, H);
    const ey = Math.min(0.45, (edge * 0.7) / H);
    const gy = mctx.createLinearGradient(0, 0, 0, H);
    gy.addColorStop(0, 'rgba(0,0,0,0)');
    gy.addColorStop(ey, 'rgba(0,0,0,1)');
    gy.addColorStop(1 - ey, 'rgba(0,0,0,1)');
    gy.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = gy;
    mctx.fillRect(0, 0, W, H);
    mctx.globalCompositeOperation = 'source-over';
    if (o.tool === 'roller') {
      // faint nap streaks
      mctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 6; i++) {
        mctx.fillStyle = `rgba(0,0,0,${0.06 + sprayRand() * 0.08})`;
        mctx.fillRect(sprayRand() * W, 0, 1 + sprayRand() * 2, H);
      }
    }
    alpha = 1;
  } else if (o.tool === 'spray') {
    mctx.fillStyle = '#000';
    const n = Math.round(30 + r * 1.4);
    for (let i = 0; i < n; i++) {
      // gaussian-ish distribution
      const a = sprayRand() * Math.PI * 2;
      const d = Math.min(1, Math.abs((sprayRand() + sprayRand() + sprayRand()) / 1.5 - 1)) * r;
      const dr = Math.max(0.6, r * (0.012 + sprayRand() * 0.02));
      mctx.globalAlpha = 0.25 + sprayRand() * 0.6;
      mctx.beginPath();
      mctx.arc(W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, dr, 0, Math.PI * 2);
      mctx.fill();
    }
    mctx.globalAlpha = 1;
    alpha = 0.9;
  }
  mctx.restore();

  sctx.save();
  sctx.globalCompositeOperation = 'destination-in';
  sctx.drawImage(maskC, 0, 0, W, H, 0, 0, W, H);
  sctx.restore();

  // 3. composite into the surface, clipped to the face cell
  const c = s.cells[o.cell] ?? null;
  s.ctx.save();
  if (c) {
    s.ctx.beginPath();
    s.ctx.rect(c.x * s.ppm - 1, c.y * s.ppm - 1, c.w * s.ppm + 2, c.h * s.ppm + 2);
    s.ctx.clip();
  }
  s.ctx.globalAlpha = alpha;
  s.ctx.drawImage(scratch, 0, 0, W, H, x0, y0, W, H);
  s.ctx.restore();
  grow(x0, y0, x0 + W, y0 + H);
  s.gpuDirty = true;
}

/** Interpolated stamps from (ax,ay) to (bx,by). */
export function stampLine(s: Surface, ax: number, ay: number, bx: number, by: number, o: StampOptions) {
  const r = Math.max(2, o.radius * s.ppm);
  const spacing = o.tool === 'spray' ? r * 0.5 : o.tool === 'roller' || o.tool === 'texture' ? r * 0.18 : r * 0.14;
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.min(80, Math.floor(d / spacing));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    stamp(s, ax + (bx - ax) * t, ay + (by - ay) * t, o);
  }
  return n > 0;
}

/** Bucket / material: fill the whole surface. */
export function fillSurface(
  s: Surface,
  kind: TextureKind,
  color: string,
  label: string,
  finish?: { finish: FinishKind; bump: BumpKind },
) {
  beginStroke(s, label);
  s.ctx.save();
  s.ctx.globalCompositeOperation = 'copy';
  fillPattern(s.ctx, kind, color, s.ppm, 0, 0, s.canvas.width, s.canvas.height);
  s.ctx.restore();
  grow(0, 0, s.canvas.width, s.canvas.height);
  s.gpuDirty = true;
  let extra: { undo: () => void; redo: () => void } | undefined;
  if (finish) {
    const prev = { finish: s.finish, bump: s.bump };
    setFinish(s, finish.finish, finish.bump);
    extra = {
      undo: () => setFinish(s, prev.finish, prev.bump),
      redo: () => setFinish(s, finish.finish, finish.bump),
    };
  }
  endStroke(extra);
}

/** Erase everything back to the original material, without history. */
export function resetSurface(s: Surface) {
  s.ctx.save();
  s.ctx.globalCompositeOperation = 'copy';
  s.ctx.drawImage(s.base, 0, 0);
  s.ctx.restore();
  setFinish(s, s.spec.finish, s.spec.bump);
  s.gpuDirty = true;
  s.saveDirty = true;
}

export function loadSurfaceImage(s: Surface, img: CanvasImageSource) {
  s.ctx.save();
  s.ctx.globalCompositeOperation = 'copy';
  s.ctx.drawImage(img, 0, 0, s.canvas.width, s.canvas.height);
  s.ctx.restore();
  s.gpuDirty = true;
}

export function flushGpu() {
  for (const s of surfaces.values()) {
    if (s.gpuDirty) {
      s.texture.needsUpdate = true;
      s.gpuDirty = false;
    }
  }
}

export function bumpForTexture(kind: TextureKind): BumpKind {
  switch (kind) {
    case 'oak':
    case 'herringbone':
      return 'wood';
    case 'linen':
    case 'sisal':
      return 'fabric';
    case 'concrete':
      return 'plaster';
    case 'solid':
    case 'limewash':
    case 'plaster':
    case 'travertine':
      return 'plaster';
    default:
      return 'none';
  }
}
