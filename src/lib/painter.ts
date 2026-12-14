// The painting engine. A room is drawn as three stacked canvases:
//   base    - the blank white surfaces (what the eraser brings back)
//   paint   - everything the child paints
//   outline - the hand-drawn outlines, always on top of the paint
// Every region has an alpha mask (with the regions in front of it cut out),
// so a stroke that starts on the wall can never spill onto the bed or floor.
import type { PaintEntry, RoomDef, TextureId, ToolId } from '../types';
import { ROOM_H, ROOM_W } from './rooms';
import { shade } from './palette';
import { texturePattern } from './textures';

export const INK = '#4a3b5c';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RegionMask {
  bbox: Rect;
  mask: HTMLCanvasElement;
  path: Path2D;
  evenOdd: boolean;
}

export interface StrokeOptions {
  tool: ToolId;
  color: string;
  size: number;
  texture: TextureId;
}

const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const ctx2d = (c: HTMLCanvasElement, willReadFrequently = false) =>
  c.getContext('2d', { willReadFrequently })!;

function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const btm = Math.min(a.y + a.h, b.y + b.h);
  if (r <= x || btm <= y) return null;
  return { x, y, w: r - x, h: btm - y };
}

function union(a: Rect | null, b: Rect): Rect {
  if (!a) return b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Integer rect, grown a little to cover anti-aliased edges. */
function snap(r: Rect, pad = 2): Rect {
  const x = Math.max(0, Math.floor(r.x - pad));
  const y = Math.max(0, Math.floor(r.y - pad));
  const right = Math.min(ROOM_W, Math.ceil(r.x + r.w + pad));
  const bottom = Math.min(ROOM_H, Math.ceil(r.y + r.h + pad));
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
}

function cropImageData(src: ImageData, srcX: number, srcY: number, r: Rect): ImageData {
  const out = new ImageData(r.w, r.h);
  for (let row = 0; row < r.h; row++) {
    const start = ((r.y - srcY + row) * src.width + (r.x - srcX)) * 4;
    out.data.set(src.data.subarray(start, start + r.w * 4), row * r.w * 4);
  }
  return out;
}

export class RoomPainter {
  readonly base = makeCanvas(ROOM_W, ROOM_H);
  readonly paint = makeCanvas(ROOM_W, ROOM_H);
  readonly outline = makeCanvas(ROOM_W, ROOM_H);
  private scratch = makeCanvas(ROOM_W, ROOM_H);
  private paintCtx = ctx2d(this.paint, true);
  private scratchCtx = ctx2d(this.scratch);

  private room: RoomDef | null = null;
  private masks: RegionMask[] = [];
  /** For every pixel, the index of the region on top there (255 = none). */
  private owner = new Uint8Array(ROOM_W * ROOM_H).fill(255);

  // Current stroke
  private strokeRegion = -1;
  private strokeOpts: StrokeOptions | null = null;
  private last: { x: number; y: number } | null = null;
  private dirty: Rect | null = null;
  private beforeRegion: ImageData | null = null;

  constructor() {
    this.paint.className = 'layer layer-paint';
    this.base.className = 'layer layer-base';
    this.outline.className = 'layer layer-outline';
  }

  get roomDef() {
    return this.room;
  }

  /** Build the base art, outlines and region masks for a room and load saved paint. */
  setRoom(room: RoomDef, paint: CanvasImageSource | null) {
    this.room = room;
    this.buildMasks(room);
    this.drawBase(room);
    this.drawOutline(room);
    this.paintCtx.clearRect(0, 0, ROOM_W, ROOM_H);
    if (paint) this.paintCtx.drawImage(paint, 0, 0, ROOM_W, ROOM_H);
  }

  private buildMasks(room: RoomDef) {
    const tmp = makeCanvas(ROOM_W, ROOM_H);
    const t = ctx2d(tmp, true);
    const paths = room.regions.map((r) => new Path2D(r.d));
    this.owner.fill(255);
    this.masks = room.regions.map((region, i) => {
      t.globalCompositeOperation = 'source-over';
      t.clearRect(0, 0, ROOM_W, ROOM_H);
      t.fillStyle = '#000';
      t.fill(paths[i], region.evenOdd ? 'evenodd' : 'nonzero');
      // Cut out everything drawn in front of this region.
      t.globalCompositeOperation = 'destination-out';
      for (let j = i + 1; j < room.regions.length; j++) {
        t.fill(paths[j], room.regions[j].evenOdd ? 'evenodd' : 'nonzero');
      }
      const data = t.getImageData(0, 0, ROOM_W, ROOM_H).data;
      let minX = ROOM_W, minY = ROOM_H, maxX = -1, maxY = -1;
      for (let y = 0; y < ROOM_H; y++) {
        const rowStart = y * ROOM_W;
        for (let x = 0; x < ROOM_W; x++) {
          const a = data[(rowStart + x) * 4 + 3];
          if (a === 0) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (a >= 128) this.owner[rowStart + x] = i;
        }
      }
      const bbox: Rect = maxX < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      const mask = makeCanvas(bbox.w, bbox.h);
      ctx2d(mask).drawImage(tmp, bbox.x, bbox.y, bbox.w, bbox.h, 0, 0, bbox.w, bbox.h);
      return { bbox, mask, path: paths[i], evenOdd: !!region.evenOdd };
    });
  }

  private drawBase(room: RoomDef) {
    const c = ctx2d(this.base);
    c.clearRect(0, 0, ROOM_W, ROOM_H);
    room.regions.forEach((r, i) => {
      c.fillStyle = r.base;
      c.fill(this.masks[i].path, r.evenOdd ? 'evenodd' : 'nonzero');
    });
  }

  private drawOutline(room: RoomDef) {
    const c = ctx2d(this.outline);
    c.clearRect(0, 0, ROOM_W, ROOM_H);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    room.regions.forEach((r, i) => {
      const path = this.masks[i].path;
      const rule = r.evenOdd ? 'evenodd' : 'nonzero';
      // Hide outlines of things behind this region.
      c.globalCompositeOperation = 'destination-out';
      c.fill(path, rule);
      c.globalCompositeOperation = 'source-over';
      // A soft offset "pencil" line underneath gives a hand-drawn feel.
      c.save();
      c.translate(1.5, 1.5);
      c.strokeStyle = 'rgba(74, 59, 92, 0.18)';
      c.lineWidth = 5;
      c.stroke(path);
      c.restore();
      c.strokeStyle = INK;
      c.lineWidth = 3.5;
      c.stroke(path);
      if (r.details) {
        c.lineWidth = 2.5;
        c.strokeStyle = 'rgba(74, 59, 92, 0.75)';
        c.stroke(new Path2D(r.details));
      }
    });
  }

  /** Which region is on top at this point? */
  hit(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= ROOM_W || iy >= ROOM_H) return -1;
    const o = this.owner[iy * ROOM_W + ix];
    return o === 255 ? -1 : o;
  }

  regionLabel(index: number) {
    return this.room?.regions[index]?.label ?? '';
  }

  // ---------- painting ----------

  /** Draw onto the scratch canvas, clip to the region mask, then merge into the paint layer. */
  private commit(region: number, area: Rect, erase: boolean, draw: (c: CanvasRenderingContext2D) => void) {
    const m = this.masks[region];
    const r = intersect(snap(area), m.bbox);
    if (!r) return;
    const s = this.scratchCtx;
    s.globalCompositeOperation = 'source-over';
    s.clearRect(r.x, r.y, r.w, r.h);
    s.save();
    s.beginPath();
    s.rect(r.x, r.y, r.w, r.h);
    s.clip();
    draw(s);
    s.restore();
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(m.mask, r.x - m.bbox.x, r.y - m.bbox.y, r.w, r.h, r.x, r.y, r.w, r.h);
    s.globalCompositeOperation = 'source-over';
    const p = this.paintCtx;
    p.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    p.drawImage(this.scratch, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    p.globalCompositeOperation = 'source-over';
    this.dirty = union(this.dirty, r);
  }

  beginStroke(region: number, x: number, y: number, opts: StrokeOptions) {
    if (region < 0 || !this.masks[region]) return;
    this.strokeRegion = region;
    this.strokeOpts = opts;
    this.dirty = null;
    const b = this.masks[region].bbox;
    this.beforeRegion = this.paintCtx.getImageData(b.x, b.y, b.w, b.h);
    this.last = { x, y };
    this.drawSegment(x, y, x, y);
  }

  get stroking() {
    return this.strokeRegion >= 0;
  }

  strokeTo(x: number, y: number) {
    if (this.strokeRegion < 0 || !this.last) return;
    this.drawSegment(this.last.x, this.last.y, x, y);
    this.last = { x, y };
  }

  /** Called on a timer while the spray can is held still. */
  sprayTick() {
    if (this.strokeRegion < 0 || !this.last || this.strokeOpts?.tool !== 'spray') return;
    this.drawSegment(this.last.x, this.last.y, this.last.x, this.last.y);
  }

  private drawSegment(x0: number, y0: number, x1: number, y1: number) {
    const o = this.strokeOpts!;
    const region = this.strokeRegion;
    const reach = o.tool === 'roller' ? o.size * 1.4 : o.tool === 'spray' ? o.size * 1.5 : o.size;
    const area: Rect = {
      x: Math.min(x0, x1) - reach,
      y: Math.min(y0, y1) - reach,
      w: Math.abs(x1 - x0) + reach * 2,
      h: Math.abs(y1 - y0) + reach * 2,
    };

    switch (o.tool) {
      case 'brush':
      case 'eraser':
      case 'texture': {
        const width = o.tool === 'eraser' ? o.size * 1.4 : o.tool === 'texture' ? o.size * 1.6 : o.size;
        this.commit(region, { x: area.x - width / 2, y: area.y - width / 2, w: area.w + width, h: area.h + width }, o.tool === 'eraser', (c) => {
          c.strokeStyle = o.tool === 'texture' ? texturePattern(c, o.texture === 'none' ? 'stripes' : o.texture, o.color) : o.tool === 'eraser' ? '#000' : o.color;
          c.lineWidth = width;
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.beginPath();
          c.moveTo(x0, y0);
          c.lineTo(x1 + (x0 === x1 && y0 === y1 ? 0.01 : 0), y1);
          c.stroke();
        });
        break;
      }
      case 'roller': {
        // A tall flat roller, stamped along the path, with soft streaks.
        const w = Math.max(6, o.size * 0.5);
        const h = o.size * 2.4;
        const streak = shade(o.color, 0.18);
        this.commit(region, area, false, (c) => {
          const dist = Math.hypot(x1 - x0, y1 - y0);
          const steps = Math.max(1, Math.ceil(dist / 3));
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const cx = x0 + (x1 - x0) * t;
            const cy = y0 + (y1 - y0) * t;
            c.fillStyle = o.color;
            c.beginPath();
            c.roundRect(cx - w / 2, cy - h / 2, w, h, 3);
            c.fill();
            c.fillStyle = streak;
            for (let k = 1; k < 4; k++) c.fillRect(cx - w / 2, cy - h / 2 + (h * k) / 4 - 1, w, 2);
          }
        });
        break;
      }
      case 'spray': {
        const radius = o.size * 1.3;
        this.commit(region, area, false, (c) => {
          c.fillStyle = o.color;
          const dist = Math.hypot(x1 - x0, y1 - y0);
          const bursts = Math.max(1, Math.ceil(dist / (radius / 2)));
          for (let b = 0; b < bursts; b++) {
            const t = bursts === 1 ? 1 : b / (bursts - 1);
            const cx = x0 + (x1 - x0) * t;
            const cy = y0 + (y1 - y0) * t;
            const dots = Math.round(radius * 1.6);
            for (let i = 0; i < dots; i++) {
              const a = Math.random() * Math.PI * 2;
              const d = Math.sqrt(Math.random()) * radius;
              c.beginPath();
              c.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.8 + Math.random() * 1.6, 0, Math.PI * 2);
              c.fill();
            }
          }
        });
        break;
      }
      default:
        break;
    }
  }

  /** Finish the stroke and return an undo entry (or null if nothing changed). */
  endStroke(): PaintEntry | null {
    const region = this.strokeRegion;
    this.strokeRegion = -1;
    this.last = null;
    const before = this.beforeRegion;
    this.beforeRegion = null;
    if (region < 0 || !before || !this.dirty) return null;
    const b = this.masks[region].bbox;
    const r = intersect(this.dirty, b);
    this.dirty = null;
    if (!r) return null;
    return {
      kind: 'paint',
      x: r.x,
      y: r.y,
      before: cropImageData(before, b.x, b.y, r),
      after: this.paintCtx.getImageData(r.x, r.y, r.w, r.h),
    };
  }

  /** Fill a whole region with a colour (or pattern). */
  fill(region: number, color: string, texture: TextureId): PaintEntry | null {
    const m = this.masks[region];
    if (!m) return null;
    const b = m.bbox;
    const before = this.paintCtx.getImageData(b.x, b.y, b.w, b.h);
    this.dirty = null;
    this.commit(region, b, false, (c) => {
      c.fillStyle = texturePattern(c, texture, color);
      c.fillRect(b.x, b.y, b.w, b.h);
    });
    this.dirty = null;
    return { kind: 'paint', x: b.x, y: b.y, before, after: this.paintCtx.getImageData(b.x, b.y, b.w, b.h) };
  }

  applyPaint(entry: PaintEntry, which: 'before' | 'after') {
    this.paintCtx.putImageData(which === 'before' ? entry.before : entry.after, entry.x, entry.y);
  }

  snapshotPaint(): ImageData {
    return this.paintCtx.getImageData(0, 0, ROOM_W, ROOM_H);
  }

  restorePaint(data: ImageData) {
    this.paintCtx.putImageData(data, 0, 0);
  }

  clearPaint() {
    this.paintCtx.clearRect(0, 0, ROOM_W, ROOM_H);
  }

  /** True when nothing has been painted (so we can skip saving an empty layer). */
  isPaintEmpty(): boolean {
    const d = this.paintCtx.getImageData(0, 0, ROOM_W, ROOM_H).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return false;
    return true;
  }

  paintBlob(): Promise<Blob | null> {
    return new Promise((resolve) => this.paint.toBlob((b) => resolve(b), 'image/png'));
  }

  /** Draw the finished room (without stickers) into a context. */
  composeInto(c: CanvasRenderingContext2D) {
    c.drawImage(this.base, 0, 0);
    c.drawImage(this.paint, 0, 0);
    c.drawImage(this.outline, 0, 0);
  }
}
