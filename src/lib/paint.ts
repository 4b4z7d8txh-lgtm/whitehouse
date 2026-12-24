/**
 * The paint engine. Every paintable surface owns an offscreen canvas that is
 * the albedo map of its material. Tools stamp into that canvas at the UV of a
 * raycast hit; the GPU texture is refreshed once per frame when dirty.
 *
 * The canvas holds colour at brush scale. Detail finer than that (grain,
 * weave, trowel marks) is added by the material from photographic maps that
 * line up with the pattern in the canvas.
 */
import * as THREE from 'three';
import type { Cell, PaintableGeometry } from './geometry';
import { history } from './history';
import { ctx2d, drawRug, fillPattern, fillTimber, getTile, hasPhoto, makeCanvas, plainTile, rng, tileSize } from './textures';
import { photo, reliefStrength } from './assets';
import { LITE } from './device';
import { finishParams, type FinishKind, type TextureKind } from './palette';
import { lightRect, lit, roomIndex, setSurfaceColour } from './roomlight';

export const PPM = LITE ? 56 : 112; // texels per metre (lighter on phones; a whole house of surfaces)
const MAX_PX = 2048;
/** Density at which drawn patterns are kept for close-up detail. */
const FINE_PPM = LITE ? 224 : 448;

export type BaseKind = TextureKind | 'rug' | 'timber';

/**
 * How a surface feels: the relief and fine detail laid over its colour. Saved
 * with the design, so names must stay readable. Patterns drawn in the chosen
 * colour carry it along, as in `terrazzo:#ebe6dc`.
 */
export type BumpKind = string;

interface Look {
  /** Relief map, the metres it covers and how strongly it shows. */
  relief?: [name: string, w: number, h: number, strength: number];
  /** How much the relief varies the sheen, and darkens hollows. */
  sheen?: number;
  hollow?: number;
  /** Pattern whose fine detail is added back. */
  detail?: TextureKind;
}

const LOOKS: Record<string, Look> = {
  // names used by designs saved before photographic materials
  plaster: { relief: ['paint-n', 0.6, 0.6, 0.55], sheen: 0.12 },
  wood: { relief: ['wood-n', 0.5, 1, 0.6], sheen: 0.3, hollow: 0.3 },
  fabric: { relief: ['linen-n', 0.16, 0.16, 0.8], sheen: 0.1, hollow: 0.4 },
  none: {},
  // one for each texture
  trowel: { relief: ['plaster-n', 1.4, 1.4, 0.7], sheen: 0.35, hollow: 0.1, detail: 'plaster' },
  limewash: { relief: ['limewash-n', 1.6, 1.6, 0.8], sheen: 0.1, hollow: 0.15, detail: 'limewash' },
  linen: { relief: ['linen-n', 0.16, 0.16, 0.9], sheen: 0.1, hollow: 0.45, detail: 'linen' },
  sisal: { relief: ['sisal-n', 0.48, 0.48, 1], hollow: 0.6, detail: 'sisal' },
  oak: { relief: ['oak-n', 2.28, 4.8, 0.85], sheen: 0.4, hollow: 0.35, detail: 'oak' },
  herringbone: { relief: ['herringbone-n', 2.24, 2.24, 0.85], sheen: 0.4, hollow: 0.35, detail: 'herringbone' },
  travertine: { relief: ['travertine-n', 2.4, 2.4, 0.8], sheen: 0.4, hollow: 0.3, detail: 'travertine' },
  concrete: { relief: ['concrete-n', 1.2, 1.2, 0.6], sheen: 0.4, hollow: 0.15, detail: 'concrete' },
  zellige: { relief: ['zellige-n', 1.2, 1.2, 1], sheen: 0.3, hollow: 0.35, detail: 'zellige' },
  metal: { relief: ['metal-n', 0.3, 0.3, 0.6], sheen: 0.3, detail: 'metal' },
  checker: { relief: ['checker-n', 1.6, 1.6, 0.8], sheen: 0.3, hollow: 0.3, detail: 'checker' },
  terrazzo: { detail: 'terrazzo' },
  stripes: { relief: ['paint-n', 0.6, 0.6, 0.3], detail: 'stripes' },
  polka: { relief: ['paint-n', 0.6, 0.6, 0.3], detail: 'polka' },
};
/** Patterns whose detail depends on the colour they were laid in. */
const COLOURED = new Set<TextureKind>(['terrazzo', 'checker', 'stripes', 'polka']);
/** What older designs called each look. */
const OLD_NAME: Record<string, string> = { oak: 'wood', herringbone: 'wood', linen: 'fabric', sisal: 'fabric', trowel: 'plaster', limewash: 'plaster', concrete: 'plaster', travertine: 'plaster' };

export interface SurfaceSpec {
  id: string;
  label: string;
  kind: BaseKind;
  color: string;
  bump: BumpKind;
  finish: FinishKind;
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
  /** The original look, drawn when the eraser first needs it. */
  base: HTMLCanvasElement | null;
  before: HTMLCanvasElement | null;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  look: LookUniforms;
  mesh: THREE.Mesh | null;
  finish: FinishKind;
  bump: BumpKind;
  gpuDirty: boolean;
  saveDirty: boolean;
  /** What the whole surface was last covered with; null while it has its original look. */
  fill: Fill | null;
  /** Brushwork lies on top of that. */
  strokes: boolean;
  /** When it was last painted; 0 for never. */
  at: number;
  /** Its average colour changed, and with it the light it throws into the room. */
  colourDirty: boolean;
}

export interface Fill {
  kind: TextureKind;
  color: string;
}

/** What is remembered of a painted surface, so its look can be carried to another layout. */
export interface Mark {
  at: number;
  fill: Fill | null;
  strokes: boolean;
  finish: FinishKind;
  bump: BumpKind;
  /** How the picture is laid out; kept only where there is brushwork to carry over. */
  sheet?: { width: number; height: number; cells: Cell[] };
}

interface LookUniforms {
  [k: string]: THREE.IUniform;
  atHi: { value: THREE.Texture };
  atLo: { value: THREE.Texture };
  atDet: { value: THREE.Vector4 };
  atFeel: { value: THREE.Vector2 };
}

export const surfaces = new Map<string, Surface>();

const flatMap = (v: number, srgb: boolean) => {
  const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const NO_RELIEF = flatMap(128, false);
const NO_DETAIL = flatMap(188, true);

/** Lay a tile of w × h metres over a surface, lined up with the top left of its canvas. */
const over = (s: { width: number; height: number }, w: number, h: number) => new THREE.Vector4(s.width / w, s.height / h, 0, -s.height / h);

const reliefs = new Map<string, THREE.Texture>();
function reliefFor(s: { id: string; width: number; height: number }, look: Look): THREE.Texture {
  const src = look.relief && photo(look.relief[0]);
  if (!look.relief || !src) return NO_RELIEF;
  const key = `${s.id}:${look.relief[0]}`;
  let t = reliefs.get(key);
  if (!t) {
    t = src.clone(); // shares the image and its GPU upload
    const o = over(s, look.relief[1], look.relief[2]);
    t.repeat.set(o.x, o.y);
    t.offset.set(0, o.w);
    reliefs.set(key, t);
  }
  return t;
}

const details = new Map<string, THREE.Texture>();
function detailMap(key: string, draw: () => HTMLCanvasElement) {
  let t = details.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(draw());
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (details.size > 40) {
      const [k, old] = details.entries().next().value!;
      old.dispose();
      details.delete(k);
    }
    details.set(key, t);
  }
  return t;
}

function applyLook(s: { id: string; width: number; height: number; ppm: number; material: THREE.MeshStandardMaterial; look: LookUniforms }, bump: BumpKind) {
  const [name, colour] = bump.replace('!', '').split(':');
  const look = LOOKS[name] ?? {};
  s.material.normalMap = reliefFor(s, look);
  s.material.normalScale.setScalar(look.relief ? reliefStrength(look.relief[0].slice(0, -2), look.relief[3]) : 0);
  s.look.atFeel.value.set(look.sheen ?? 0, look.hollow ?? 0);
  const kind = bump.endsWith('!') ? undefined : look.detail;
  let hi: THREE.Texture | null = null;
  let lo: THREE.Texture | null = null;
  const ppm = Math.round(s.ppm);
  if (kind && COLOURED.has(kind) && colour) {
    hi = detailMap(`${bump}@${FINE_PPM}`, () => getTile(kind, colour, FINE_PPM));
    lo = detailMap(`${bump}@${ppm}`, () => getTile(kind, colour, ppm));
  } else if (kind && !COLOURED.has(kind) && hasPhoto(kind)) {
    hi = photo(kind);
    lo = detailMap(`${kind}@${ppm}`, () => plainTile(kind, ppm));
  }
  s.look.atHi.value = hi && lo ? hi : NO_DETAIL;
  s.look.atLo.value = hi && lo ? lo : NO_DETAIL;
  if (kind) s.look.atDet.value.copy(over(s, ...tileSize(kind)));
}

/** The base every painted surface shares: its canvas, relief, fine detail and the light of its room. */
function surfaceMaterial(id: string, map: THREE.Texture, look: LookUniforms) {
  const rect = lightRect(id);
  const m = new THREE.MeshStandardMaterial({ map, normalMap: NO_RELIEF, shadowSide: THREE.DoubleSide });
  return lit(m, {
    key: rect ? 'surface' : 'trim',
    defines: { USE_PACKED_NORMALMAP: '', ...(rect ? { AT_SURFACE: '' } : {}) },
    uniforms: { ...look, atRect: { value: rect ?? new THREE.Vector4() }, atRoomId: { value: roomIndex(id.slice(0, id.lastIndexOf('-'))) } },
    edit: (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D atHi, atLo;\nuniform vec4 atDet;\nuniform vec2 atFeel;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 fineUv = vMapUv * atDet.xy + atDet.zw;
          diffuseColor.rgb *= clamp(texture2D(atHi, fineUv).rgb / max(texture2D(atLo, fineUv).rgb, vec3(0.004)), 0.3, 3.0);
          float raised = texture2D(normalMap, vNormalMapUv).b - 0.5;
          diffuseColor.rgb *= 1.0 + raised * atFeel.y * 2.0;`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - raised * atFeel.x, 0.05, 1.0);');
    },
  });
}

function paintBase(ctx: CanvasRenderingContext2D, ppm: number, spec: SurfaceSpec) {
  const { width: W, height: H } = ctx.canvas;
  if (spec.kind === 'rug') {
    ctx.fillStyle = spec.color;
    ctx.fillRect(0, 0, W, H);
    drawRug(ctx, 0, 0, W, H, ppm, spec.color);
  } else if (spec.kind === 'timber') fillTimber(ctx, spec.color, ppm, W, H);
  else fillPattern(ctx, spec.kind, spec.color, ppm, 0, 0, W, H);
}

export function createSurface(spec: SurfaceSpec, pg: PaintableGeometry): Surface {
  const existing = surfaces.get(spec.id);
  if (existing) return existing;
  const ppm = Math.min(PPM, MAX_PX / Math.max(pg.width, pg.height));
  const canvas = makeCanvas(pg.width * ppm, pg.height * ppm);
  const ctx = ctx2d(canvas);
  paintBase(ctx, ppm, spec);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  const look: LookUniforms = { atHi: { value: NO_DETAIL }, atLo: { value: NO_DETAIL }, atDet: { value: new THREE.Vector4() }, atFeel: { value: new THREE.Vector2() } };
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
    base: null,
    before: null,
    texture,
    material: surfaceMaterial(spec.id, texture, look),
    look,
    mesh: null,
    finish: spec.finish,
    bump: '',
    gpuDirty: false,
    saveDirty: false,
    fill: null,
    strokes: false,
    at: 0,
    colourDirty: true,
  };
  surfaces.set(spec.id, s);
  setFinish(s, spec.finish, spec.bump);
  s.saveDirty = false;
  return s;
}

/** Let go of every surface, to build the house again from another plan. Returns what frees their memory, for when nothing shows them any more. */
export function clearSurfaces() {
  const old = [...surfaces.values()];
  const laid = [...reliefs.values()];
  surfaces.clear();
  reliefs.clear();
  stroke = null;
  return () => {
    for (const s of old) {
      s.texture.dispose();
      s.material.dispose();
      for (const c of [s.canvas, s.base, s.before]) if (c) c.width = c.height = 0;
    }
    for (const t of laid) t.dispose();
  };
}

export const markOf = (s: Surface): Mark => ({
  at: s.at,
  fill: s.fill,
  strokes: s.strokes,
  finish: s.finish,
  bump: s.bump,
  ...(s.strokes ? { sheet: { width: s.width, height: s.height, cells: s.cells } } : {}),
});

export function setFinish(s: Surface, finish: FinishKind, bump: BumpKind) {
  s.finish = finish;
  const fp = finishParams(finish);
  s.material.roughness = fp.roughness;
  s.material.metalness = fp.metalness;
  if (bump !== s.bump) {
    s.bump = bump;
    applyLook(s, bump);
  }
  s.saveDirty = true;
}

/** A finish read from a saved design. Older ones name only a broad feel: untouched surfaces get their full detail back. */
export function restoreFinish(s: Surface, finish: FinishKind, bump: BumpKind, painted: boolean) {
  const mine = s.spec.bump.split(':')[0];
  setFinish(s, finish, !painted && OLD_NAME[mine] === bump ? s.spec.bump : bump);
}

const tiny = makeCanvas(64, 1);
const tinyCtx = tiny.getContext('2d', { willReadFrequently: true })!;

/** Average colour of a surface's faces, for the light it bounces into its room. */
function measure(s: Surface) {
  s.colourDirty = false;
  const cells = s.cells.slice(0, 64);
  tinyCtx.imageSmoothingQuality = 'high';
  cells.forEach((c, i) => tinyCtx.drawImage(s.canvas, c.x * s.ppm, c.y * s.ppm, c.w * s.ppm, c.h * s.ppm, i, 0, 1, 1));
  const d = tinyCtx.getImageData(0, 0, cells.length, 1).data;
  const sum = new THREE.Color(0, 0, 0);
  const one = new THREE.Color();
  let area = 0;
  cells.forEach((c, i) => {
    const a = c.w * c.h;
    one.setRGB(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, THREE.SRGBColorSpace);
    sum.r += one.r * a;
    sum.g += one.g * a;
    sum.b += one.b * a;
    area += a;
  });
  setSurfaceColour(s.id, sum.multiplyScalar(1 / area));
}

function baseOf(s: Surface) {
  if (!s.base) {
    s.base = makeCanvas(s.canvas.width, s.canvas.height);
    paintBase(ctx2d(s.base), s.ppm, s.spec);
  }
  return s.base;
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
  was: Pick<Surface, 'fill' | 'strokes'>;
  /** Set when the stroke covers everything. */
  fill?: Fill;
}

let stroke: Stroke | null = null;

export function beginStroke(s: Surface, label: string) {
  if (stroke) endStroke();
  if (!s.before) s.before = makeCanvas(s.canvas.width, s.canvas.height);
  const b = ctx2d(s.before);
  b.clearRect(0, 0, s.before.width, s.before.height);
  b.drawImage(s.canvas, 0, 0);
  stroke = { surface: s, rect: null, label, was: { fill: s.fill, strokes: s.strokes } };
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
  const { surface: s, rect, label, was, fill } = stroke;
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
  const now = fill ? { fill, strokes: false } : { fill: was.fill, strokes: true };
  Object.assign(s, now, { at: Date.now() });
  const put = (c: HTMLCanvasElement | null, look: typeof was) => {
    Object.assign(s, look, { at: Date.now() });
    if (!c) return;
    s.ctx.clearRect(x, y, c.width, c.height);
    s.ctx.drawImage(c, x, y);
    s.gpuDirty = true;
    s.saveDirty = true;
    s.colourDirty = true;
  };
  history.push({
    label,
    undo: () => {
      put(before, was);
      extra?.undo();
    },
    redo: () => {
      put(after, now);
      extra?.redo();
    },
  });
  s.saveDirty = true;
  s.colourDirty = true;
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
    sctx.drawImage(baseOf(s), x0, y0, W, H, 0, 0, W, H);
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
  stroke!.fill = { kind, color };
  s.gpuDirty = true;
  let extra: { undo: () => void; redo: () => void } | undefined;
  finish ??= { finish: s.finish, bump: kind === 'solid' ? paintedOver(s.bump) : s.bump };
  if (finish.finish !== s.finish || finish.bump !== s.bump) {
    const prev = { finish: s.finish, bump: s.bump };
    const next = finish;
    setFinish(s, next.finish, next.bump);
    extra = {
      undo: () => setFinish(s, prev.finish, prev.bump),
      redo: () => setFinish(s, next.finish, next.bump),
    };
  }
  endStroke(extra);
}

/** Erase everything back to the original material, without history. */
export function resetSurface(s: Surface) {
  paintBase(s.ctx, s.ppm, s.spec);
  setFinish(s, s.spec.finish, s.spec.bump);
  Object.assign(s, { fill: null, strokes: false, at: 0 });
  s.gpuDirty = true;
  s.saveDirty = true;
  s.colourDirty = true;
}

/** Give a surface the look another one was painted with, brushwork aside. Not part of the history. */
export function dressLike(s: Surface, m: Mark) {
  if (m.fill) {
    s.ctx.save();
    s.ctx.globalCompositeOperation = 'copy';
    fillPattern(s.ctx, m.fill.kind, m.fill.color, s.ppm, 0, 0, s.canvas.width, s.canvas.height);
    s.ctx.restore();
    setFinish(s, m.finish, m.bump);
  } else resetSurface(s);
  Object.assign(s, { fill: m.fill, strokes: false, at: m.at, gpuDirty: true, saveDirty: true, colourDirty: true });
}

/** A part of one picture that goes to a part of another, and the gaps in it (doors, windows) where no paint could reach. In metres. */
export interface Patch {
  from: Cell;
  to: Cell;
  gaps?: Cell[];
}

/** Lay brushwork from a surface of another layout over this one, each face stretched to the face that takes its place. */
export function carryStrokes(s: Surface, img: ImageBitmap, sheet: { width: number; height: number }, patches: Patch[]) {
  const kx = img.width / sheet.width;
  const ky = img.height / sheet.height;
  const c = makeCanvas(img.width, img.height);
  const x = ctx2d(c);
  x.drawImage(img, 0, 0);
  for (const { from, gaps } of patches)
    for (const g of gaps ?? []) {
      // close a gap with the paint beside it, so an old doorway does not show on the new wall
      const w = Math.max(2, Math.round(0.06 * kx));
      const left = g.x - from.x > 0.12;
      const at = left ? (g.x - 0.02) * kx - w : (g.x + g.w + 0.02) * kx;
      x.drawImage(img, at, g.y * ky, w, g.h * ky, (g.x - 0.02) * kx, g.y * ky, (g.w + 0.04) * kx, g.h * ky);
    }
  for (const { from, to } of patches) s.ctx.drawImage(c, from.x * kx, from.y * ky, from.w * kx, from.h * ky, to.x * s.ppm - 1, to.y * s.ppm - 1, to.w * s.ppm + 2, to.h * s.ppm + 2);
  c.width = c.height = 0;
  Object.assign(s, { strokes: true, gpuDirty: true, saveDirty: true, colourDirty: true });
}

const glance = (c: HTMLCanvasElement) => {
  const g = makeCanvas(48, 48);
  const x = g.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, 48, 48);
  return x.getImageData(0, 0, 48, 48).data;
};
const HEX = (v: number[]) => `#${v.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`;
/** The most common value, less swayed by brushwork than an average. */
const middle = (d: Uint8ClampedArray) => [0, 1, 2].map((k) => Array.from({ length: d.length / 4 }, (_, i) => d[i * 4 + k]).sort((a, b) => a - b)[d.length >> 3]);

/** Work out what a surface was painted with, for designs saved before that was noted. */
export function recognise(s: Surface, at: number) {
  const [name, colour] = s.bump.replace('!', '').split(':');
  const own = s.bump.endsWith('!') || !LOOKS[name]?.detail;
  const kind: TextureKind = own ? 'solid' : LOOKS[name].detail!;
  const seen = glance(s.canvas);
  const want = middle(seen);
  const test = makeCanvas(s.canvas.width, s.canvas.height);
  const x = ctx2d(test);
  let color = colour ?? HEX(want);
  let off = Infinity;
  for (let i = 0; i < 2; i++) {
    x.clearRect(0, 0, test.width, test.height);
    fillPattern(x, kind, color, s.ppm, 0, 0, test.width, test.height);
    const got = glance(test);
    let sum = 0;
    for (let n = 0; n < seen.length; n++) if (n % 4 !== 3) sum += Math.abs(seen[n] - got[n]);
    off = sum / (48 * 48 * 3);
    if (colour || off < 1) break;
    // patterns are a little darker or lighter than the colour they were laid in
    const have = middle(got);
    color = HEX([0, 1, 2].map((k) => (parseInt(color.slice(1 + k * 2, 3 + k * 2), 16) * want[k]) / Math.max(1, have[k])));
  }
  test.width = test.height = 0;
  Object.assign(s, { fill: { kind, color }, strokes: off > 4, at });
}

export function loadSurfaceImage(s: Surface, img: CanvasImageSource) {
  s.ctx.save();
  s.ctx.globalCompositeOperation = 'copy';
  s.ctx.drawImage(img, 0, 0, s.canvas.width, s.canvas.height);
  s.ctx.restore();
  s.gpuDirty = true;
  s.colourDirty = true;
}

export function flushGpu() {
  // a few milliseconds a frame are enough to keep the bounced light up to date
  const until = performance.now() + 4;
  for (const s of surfaces.values()) {
    if (s.gpuDirty) {
      s.texture.needsUpdate = true;
      s.gpuDirty = false;
    }
    if (s.colourDirty && stroke?.surface !== s && performance.now() < until) measure(s);
  }
}

/** The same feel once painted over: the relief stays, the pattern no longer shows. */
const paintedOver = (bump: BumpKind) => (LOOKS[bump.replace('!', '').split(':')[0]]?.detail ? `${bump.replace('!', '')}!` : bump);

/** The feel that belongs to a texture laid in a given colour. */
export function bumpForTexture(kind: TextureKind, color: string): BumpKind {
  if (kind === 'solid') return 'plaster';
  if (kind === 'plaster') return 'trowel';
  return COLOURED.has(kind) ? `${kind}:${color}` : kind;
}

/** The relief map behind a texture and how it is laid, for the material preview. */
export function reliefOf(kind: TextureKind, color: string) {
  const look = LOOKS[bumpForTexture(kind, color).split(':')[0]];
  if (!look?.relief) return null;
  const [map, w, h, depth] = look.relief;
  return { map, w, h, depth: reliefStrength(map.slice(0, -2), depth), hollow: look.hollow ?? 0 };
}
