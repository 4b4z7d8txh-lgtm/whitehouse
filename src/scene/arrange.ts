/**
 * Carries the furniture from one layout to another.
 *
 * Every piece goes to the room that means the same thing: the main bedroom's bed
 * to the main bedroom, wherever that is now. Things that belong together stay
 * together (a sofa with its rug and television, a table with its chairs, a run of
 * kitchen units, whatever stands or hangs on them) and move as one block. A block
 * is tried in every position the room allows, and the best one wins: backs to
 * walls, doors and stairs clear, wardrobes away from windows, room to walk past.
 * When a block does not fit it gives up its least important piece and tries again;
 * a piece that finds no space in its own room goes to the nearest one that has it.
 * Nothing is ever left out.
 *
 * Pure geometry: no rendering, no state.
 */
import type { PlacedObject } from '../store/useAtelierStore';
import { CATALOGUE, sizeOf } from './Catalogue';
import type { Rect } from './layouts';
import { BOUNDS, isPassage, LEVEL_H, type Face, type Plan } from './plan';

export type Pose = Pick<PlacedObject, 'position' | 'quaternion'>;
/** Where each piece stood, by its id. */
export type Poses = Record<string, Pose>;

export interface Arrangement {
  objects: PlacedObject[];
  /** Pieces that had to go to a room other than their own. */
  elsewhere: number;
}

const UNITS = new Set(['baseUnit', 'sinkUnit', 'cooker', 'fridge', 'tallUnit', 'washer']);
const TABLES = new Set(['diningTable', 'island', 'desk', 'dressingTable']);
const SEATS = new Set(['diningChair', 'bench', 'barStool', 'officeChair', 'stool']);
const SOFAS = new Set(['sofa', 'cornerSofa']);
/** What gathers round a sofa, most important first. */
const LOUNGE = ['coffeeTable', 'tvUnit', 'tv', 'rug', 'armchair', 'sideTable', 'footstool', 'floorLamp'];
const PLUMBED = new Set(['toilet', 'basin', 'bath', 'shower']);
/** Pieces nobody opens or sits at, so nothing has to stay clear in front of them. */
const NO_FRONT = new Set(['plant', 'coatStand', 'floorLamp', 'sideTable', 'footstool', 'stool', 'vase', 'bedside', 'bed', 'rug', 'coffeeTable', 'tvUnit']);

interface Piece {
  o: PlacedObject;
  w: number;
  h: number;
  d: number;
  yaw: number;
  level: 0 | 1;
  /** Height above its own floor. */
  up: number;
  mount: 'wall' | 'floor' | 'ceiling';
  room: string;
  /** Its back stood against a wall. */
  backed: boolean;
  solid: boolean;
  base: Piece | null;
}

interface Block {
  core: Piece;
  /** Free-standing pieces, core first, the least important last. */
  members: Piece[];
  /** What stands or hangs on the members. */
  riders: Piece[];
}

const area = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0);
const grown = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m });
const hits = (a: Rect, b: Rect, slack = 0.012) => a.x0 < b.x1 - slack && a.x1 > b.x0 + slack && a.z0 < b.z1 - slack && a.z1 > b.z0 + slack;
const holds = (r: Rect, x: number, z: number, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
const boundsOf = (rects: Rect[]): Rect => ({
  x0: Math.min(...rects.map((r) => r.x0)),
  z0: Math.min(...rects.map((r) => r.z0)),
  x1: Math.max(...rects.map((r) => r.x1)),
  z1: Math.max(...rects.map((r) => r.z1)),
});
const around = (x: number, z: number, w: number, d: number, yaw: number): Rect => {
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hx = (w * c + d * s) / 2;
  const hz = (w * s + d * c) / 2;
  return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz };
};
/** How far apart two rectangles are; 0 when they touch. */
const gap = (a: Rect, b: Rect) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.z0 - b.z1, b.z0 - a.z1, 0));
/** A quarter turn, `q` times, about the origin. */
const turn = (x: number, z: number, q: number): [number, number] => (q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x]);
const facing = (yaw: number): [number, number] => [Math.sin(yaw), Math.cos(yaw)];
const same = (a: number, b: number) => Math.cos(a - b) > 0.97;

const yawOf = (o: PlacedObject) => {
  const [x, y, z, w] = o.quaternion;
  // where the piece's front points, seen from above
  return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
};
const rectOf = (p: Piece) => around(p.o.position[0], p.o.position[2], p.w, p.d, p.yaw);

// ---------------------------------------------------------------- reading the old layout

/** Which floor a piece is on, however high up it stands or hangs there. */
const floorOf = (o: PlacedObject): 0 | 1 => (o.position[1] - (CATALOGUE[o.kind].mount === 'ceiling' ? 0.4 : 0) > LEVEL_H - 0.1 ? 1 : 0);

function read(objects: PlacedObject[], from: Plan): Piece[] {
  const list = objects.map((o): Piece => {
    const item = CATALOGUE[o.kind];
    const [w, h, d] = sizeOf(o.kind, o.variant).map((v) => v * o.scale);
    const yaw = yawOf(o);
    const level = floorOf(o);
    const [fx, fz] = facing(yaw);
    // wall pieces are read a little way into the room they hang in
    const off = item.mount === 'wall' ? 0.15 : 0;
    const at = from.roomAt(o.position[0] + fx * off, o.position[2] + fz * off, level) ?? from.roomAt(o.position[0] * 0.97, o.position[2] * 0.97, level);
    const [x, , z] = o.position;
    const backed =
      item.mount === 'floor' &&
      from.faces.some((f) => {
        if (f.level !== level || !same(yaw, f.axis === 'x' ? (f.n * Math.PI) / 2 : f.n > 0 ? 0 : Math.PI)) return false;
        const along = f.axis === 'x' ? z : x;
        return along > f.s0 && along < f.s1 && Math.abs(((f.axis === 'x' ? x : z) - f.c) * f.n - d / 2) < 0.13;
      });
    return { o, w, h, d, yaw, level, up: o.position[1] - level * LEVEL_H, mount: item.mount, room: at?.id ?? 'hall', backed, solid: item.mount === 'floor' && !item.walkable, base: null };
  });

  const standing = list.filter((p) => p.mount === 'floor' && p.up < 0.05);
  for (const p of list) {
    const [x, , z] = p.o.position;
    if (p.mount === 'floor' && p.up >= 0.05) {
      // on top of something: the smallest piece underneath
      p.base = standing.filter((b) => b.solid && b.level === p.level && b.h > p.up - 0.25 && holds(rectOf(b), x, z, 0.06)).sort((a, b) => a.w * a.d - b.w * b.d)[0] ?? null;
    } else if (p.mount === 'wall' && p.o.kind !== 'curtains') {
      // hung over something that stands against the same wall
      const [fx, fz] = facing(p.yaw);
      p.base =
        standing.find((b) => {
          if (!b.backed || b.level !== p.level || !same(b.yaw, p.yaw)) return false;
          const dx = x - b.o.position[0];
          const dz = z - b.o.position[2];
          return Math.abs(dx * fz - dz * fx) < b.w / 2 && Math.abs(dx * fx + dz * fz + b.d / 2) < 0.2;
        }) ?? null;
    } else if (p.mount === 'ceiling') {
      p.base = standing.find((b) => b.level === p.level && ['diningTable', 'island', 'coffeeTable'].includes(b.o.kind) && holds(rectOf(b), x, z, 0.15)) ?? null;
    }
  }
  return list;
}

/** Sort pieces that belong together into blocks. */
function gather(pieces: Piece[]): Block[] {
  const loose = new Set(pieces.filter((p) => !p.base && p.mount === 'floor'));
  const blocks: Block[] = [];
  const take = (members: Piece[]) => {
    for (const m of members) loose.delete(m);
    blocks.push({ core: members[0], members, riders: [] });
  };
  const near = (a: Piece, b: Piece, reach: number) => a.level === b.level && a.room === b.room && gap(rectOf(a), rectOf(b)) < reach;

  // runs of kitchen units standing shoulder to shoulder
  for (const start of [...loose]) {
    if (!loose.has(start) || !UNITS.has(start.o.kind) || !start.backed) continue;
    const run = [start];
    for (let i = 0; i < run.length; i++)
      for (const p of loose) if (!run.includes(p) && UNITS.has(p.o.kind) && p.backed && same(p.yaw, run[i].yaw) && near(p, run[i], 0.12)) run.push(p);
    const [fx, fz] = facing(start.yaw);
    run.sort((a, b) => a.o.position[0] * fz - a.o.position[2] * fx - (b.o.position[0] * fz - b.o.position[2] * fx));
    take(run);
  }
  for (const bed of [...loose].filter((p) => p.o.kind === 'bed')) take([bed, ...[...loose].filter((p) => p.o.kind === 'bedside' && near(p, bed, 0.4)).slice(0, 2)]);
  for (const t of [...loose].filter((p) => TABLES.has(p.o.kind))) take([t, ...[...loose].filter((p) => SEATS.has(p.o.kind) && near(p, t, 0.35))]);
  for (const s of [...loose].filter((p) => SOFAS.has(p.o.kind))) {
    if (!loose.has(s)) continue;
    const party = [...loose].filter((p) => LOUNGE.includes(p.o.kind) && near(p, s, p.o.kind === 'tvUnit' || p.o.kind === 'tv' ? 3.6 : 1.4));
    take([s, ...party.sort((a, b) => LOUNGE.indexOf(a.o.kind) - LOUNGE.indexOf(b.o.kind))]);
  }
  // a rug under a table or a bed goes with it, last in line
  for (const rug of [...loose].filter((p) => p.o.kind === 'rug')) {
    const b = blocks.find((q) => (q.core.o.kind === 'bed' || q.core.o.kind === 'diningTable') && q.core.level === rug.level && hits(rectOf(q.core), rectOf(rug), 0.2));
    if (!b) continue;
    loose.delete(rug);
    b.members.push(rug);
  }
  for (const p of [...loose]) take([p]);
  for (const p of pieces) if (p.base) blocks.find((b) => b.members.includes(p.base!))?.riders.push(p);
  return blocks;
}

/** Which room of the new layout a block belongs in. */
function homeOf(b: Block | { core: Piece }, from: Plan, to: Plan, pulled: Set<string>): { room: string; rect: Rect } {
  const kind = b.core.o.kind;
  const [x, , z] = b.core.o.position;
  let id = b.core.room;
  const fresh = (room: string) => to.room.has(room) && !from.room.has(room);
  /** Rooms the old layout did not have take what suits them. */
  const living = from.layout.zones.living;
  if (fresh('living') && living?.room === id && (CATALOGUE[kind].category === 'Living' || holds(living.rect ?? BOUNDS, x, z)) && !UNITS.has(kind)) id = 'living';
  if (fresh('dining') && id === 'kitchen' && (kind === 'diningTable' || kind === 'sideboard' || kind === 'bench')) id = 'dining';
  if (fresh('dressing') && id === 'bed1' && ['wardrobe', 'drawers', 'dressingTable'].includes(kind)) id = 'dressing';
  if (fresh('bed4') && id === 'study' && ['bed', 'bedside', 'wardrobe', 'drawers'].includes(kind)) id = 'bed4';
  if (fresh('study') && !Object.values(to.layout.zones).some((q) => q.room === 'study')) {
    const want = kind === 'desk' && id.startsWith('bed') ? 'desk' : kind === 'bookcase' && id === 'living' ? 'bookcase' : '';
    if (want && !pulled.has(want)) {
      pulled.add(want);
      id = 'study';
    }
  }
  const zone = to.layout.zones[id] ?? { room: to.room.has(id) ? id : 'landing' };
  return { room: zone.room, rect: zone.rect ?? boundsOf(to.room.get(zone.room)!.rects) };
}

// ---------------------------------------------------------------- the new layout, filling up

interface Hung {
  level: 0 | 1;
  rect: Rect;
  y0: number;
  y1: number;
}
interface Taken {
  level: 0 | 1;
  rect: Rect;
  h: number;
  kind: string;
}

const STEP = 0.1;
const SPAN = Math.round((BOUNDS.x1 - BOUNDS.x0) / STEP);

class Site {
  solids: Taken[] = [];
  /** Space in front of cupboards, desks and basins that has to stay free. */
  fronts: Taken[] = [];
  rugs: Taken[] = [];
  hung: Hung[] = [];
  lights: { level: 0 | 1; x: number; z: number }[] = [];
  dressed = new Set<number>();
  /** Doorways, the sweep of doors, and both ends of the stairs. */
  keep: { level: 0 | 1; rect: Rect }[] = [];
  private walls = new Map<string, { rect: Rect; face: Face }[]>();

  constructor(readonly plan: Plan) {
    const { x0, x1, zTop, zBottom } = plan.stairs;
    for (const level of [0, 1] as const) this.keep.push({ level, rect: { x0: x0 - 0.06, x1: x1 + 0.06, z0: zTop - (level ? 0.9 : 0.05), z1: zBottom + (level ? 0.06 : 0.95) } });
    const box = (level: 0 | 1, axis: 'x' | 'z', at: number, s0: number, s1: number, a: number, b: number) =>
      this.keep.push({ level, rect: axis === 'x' ? { x0: at + a, x1: at + b, z0: s0, z1: s1 } : { x0: s0, x1: s1, z0: at + a, z1: at + b } });
    for (const o of plan.openings) {
      if (isPassage(o)) {
        box(o.level, o.axis, o.at, o.from, o.to, -0.8, 0.8);
        const w = o.to - o.from;
        if (o.swing) box(o.level, o.axis, o.at, o.from - 0.05, o.to + 0.05, o.swing > 0 ? 0 : -w - 0.05, o.swing > 0 ? w + 0.05 : 0);
      } else if (o.y0 < 0.2) box(o.level, o.axis, o.at, o.from + 0.2, o.to - 0.2, -0.75, 0.75);
    }
  }

  /** The solid strips behind every wall face of a room. */
  strips(room: string) {
    let s = this.walls.get(room);
    if (!s) {
      s = this.plan.faces
        .filter((f) => f.room === room)
        .map((face) => {
          const { c, n, s0, s1 } = face;
          const [a, b] = n > 0 ? [c - 0.3, c] : [c, c + 0.3];
          return { face, rect: face.axis === 'x' ? { x0: a, x1: b, z0: s0 - 0.1, z1: s1 + 0.1 } : { x0: s0 - 0.1, x1: s1 + 0.1, z0: a, z1: b } };
        });
      this.walls.set(room, s);
    }
    return s;
  }

  /** Can people still get from every door of a room to the others, and to most of its floor? */
  walkable(room: string, extra: Rect[]) {
    const def = this.plan.room.get(room)!;
    const free = new Uint8Array(SPAN * SPAN);
    const blocks = [...this.solids.filter((s) => s.level === def.level && s.h > 0.3).map((s) => grown(s.rect, 0.17)), ...extra.map((r) => grown(r, 0.17)), ...this.strips(room).map((s) => grown(s.rect, 0.2))];
    const { x0, x1, zTop, zBottom } = this.plan.stairs;
    blocks.push(grown({ x0, x1, z0: zTop, z1: zBottom }, 0.15));
    let total = 0;
    for (const r of def.rects)
      for (let j = Math.round((r.z0 - BOUNDS.z0) / STEP); j < Math.round((r.z1 - BOUNDS.z0) / STEP); j++)
        for (let i = Math.round((r.x0 - BOUNDS.x0) / STEP); i < Math.round((r.x1 - BOUNDS.x0) / STEP); i++) {
          const x = BOUNDS.x0 + (i + 0.5) * STEP;
          const z = BOUNDS.z0 + (j + 0.5) * STEP;
          if (blocks.some((b) => holds(b, x, z))) continue;
          free[j * SPAN + i] = 1;
          total++;
        }
    const doors: number[] = [];
    for (const o of this.plan.openings) {
      if (!isPassage(o) || o.level !== def.level) continue;
      for (const side of [-1, 1]) {
        const m = (o.from + o.to) / 2;
        const [x, z] = o.axis === 'x' ? [o.at + side * 0.45, m] : [m, o.at + side * 0.45];
        if (this.plan.roomAt(x, z, def.level)?.id === room) doors.push(Math.floor((z - BOUNDS.z0) / STEP) * SPAN + Math.floor((x - BOUNDS.x0) / STEP));
      }
    }
    if (!doors.length) return true;
    if (doors.some((d) => !free[d])) return false;
    const queue = [doors[0]];
    free[doors[0]] = 2;
    for (let k = 0; k < queue.length; k++)
      for (const d of [1, -1, SPAN, -SPAN]) {
        const n = queue[k] + d;
        if (free[n] !== 1) continue;
        free[n] = 2;
        queue.push(n);
      }
    return doors.every((d) => free[d] === 2) && queue.length > total * 0.6;
  }
}

// ---------------------------------------------------------------- finding a place

interface Spot {
  q: number;
  dx: number;
  dz: number;
  score: number;
}

/** One member seen from the block's core, for one of the four quarter turns. */
interface Shape {
  p: Piece;
  x: number;
  z: number;
  yaw: number;
  rect: Rect;
}
const shapesOf = (members: Piece[], q: number): Shape[] =>
  members.map((p) => {
    const [cx, , cz] = members[0].o.position;
    const [x, z] = turn(p.o.position[0] - cx, p.o.position[2] - cz, q);
    const yaw = p.yaw + (q * Math.PI) / 2;
    return { p, x, z, yaw, rect: around(x, z, p.w, p.d, yaw) };
  });
const shift = (r: Rect, x: number, z: number): Rect => ({ x0: r.x0 + x, x1: r.x1 + x, z0: r.z0 + z, z1: r.z1 + z });
const ahead = (s: Shape, depth: number): Rect => {
  const [fx, fz] = facing(s.yaw);
  const m = s.p.d / 2 + depth / 2;
  return around(s.x + fx * m, s.z + fz * m, s.p.w * 0.9, depth, s.yaw);
};
const frontOf = (p: Piece) => (!p.solid || NO_FRONT.has(p.o.kind) || SEATS.has(p.o.kind) || SOFAS.has(p.o.kind) || p.o.kind === 'armchair' || p.o.kind === 'diningTable' || p.o.kind === 'island' ? 0 : 0.55);

/** A hanging piece as a box against the wall. */
const hangs = (p: Piece, x: number, z: number, yaw: number): Hung => {
  const [fx, fz] = facing(yaw);
  return { level: p.level, rect: around(x + (fx * p.d) / 2, z + (fz * p.d) / 2, p.w, p.d, yaw), y0: p.up - p.h / 2, y1: p.up + p.h / 2 };
};

/** Would something hanging here cover a door or window, run off the wall, or cover another piece? */
function hangFree(site: Site, room: string, level: 0 | 1, h: Hung, yaw: number, x: number, z: number, w: number) {
  const face = site.strips(room).find(({ face: f }) => same(yaw, f.axis === 'x' ? (f.n * Math.PI) / 2 : f.n > 0 ? 0 : Math.PI) && Math.abs((f.axis === 'x' ? x : z) - f.c) < 0.05 && (f.axis === 'x' ? z : x) - w / 2 > f.s0 - 0.02 && (f.axis === 'x' ? z : x) + w / 2 < f.s1 + 0.02)?.face;
  if (!face) return false;
  const s = face.axis === 'x' ? z : x;
  if (site.plan.openingsOn(face).some((o) => o.from < s + w / 2 + 0.07 && o.to > s - w / 2 - 0.07 && o.y0 < h.y1 + 0.05 && o.y1 > h.y0 - 0.05)) return false;
  if (site.hung.some((o) => o.level === level && hits(o.rect, h.rect) && o.y0 < h.y1 && o.y1 > h.y0)) return false;
  return !site.solids.some((o) => o.level === level && o.h > h.y0 + 0.05 && hits(o.rect, h.rect));
}

type Care = 'full' | 'squeeze';

/** The best place for these pieces, as one block, in a room; null when there is none. */
function find(site: Site, b: Block, members: Piece[], room: string, zone: Rect, from: Rect, care: Care): Spot | null {
  const def = site.plan.room.get(room)!;
  const level = def.level;
  const strips = site.strips(room);
  const solids = site.solids.filter((s) => s.level === level);
  const fronts = site.fronts.filter((s) => s.level === level);
  const hung = site.hung.filter((s) => s.level === level);
  const keep = site.keep.filter((s) => s.level === level).map((s) => s.rect);
  const rugs = site.rugs.filter((s) => s.level === level);
  const riders = b.riders.filter((r) => r.mount === 'wall' && members.includes(r.base!));
  const kind = b.core.o.kind;
  const anchor = members[0].backed ? members[0] : (members.filter((m) => m.backed && m.solid).sort((x, y) => y.w - x.w)[0] ?? null);
  const windows = strips.flatMap(({ face }) =>
    site.plan
      .openingsOn(face)
      .filter((o) => o.kind === 'window')
      .map((o) => ({ o, near: face.axis === 'x' ? { x0: face.c - 0.35, x1: face.c + 0.35, z0: o.from, z1: o.to } : { x0: o.from, x1: o.to, z0: face.c - 0.35, z1: face.c + 0.35 } })),
  );
  const only = b.core.o.kind === 'rug' && members.length === 1;
  // where the block stood in its old room, as a share of its width and depth
  const [ox, , oz] = members[0].o.position;
  const was = [(ox - from.x0) / (from.x1 - from.x0), (oz - from.z0) / (from.z1 - from.z0)];
  const spots: Spot[] = [];

  for (let q = 0; q < 4; q++) {
    const shapes = shapesOf(members, q);
    const a = anchor && shapes.find((s) => s.p === anchor)!;
    const all = boundsOf(shapes.filter((s) => s.p.solid || only).map((s) => s.rect));
    const tryAt = (dx: number, dz: number) => {
      let score = 0;
      for (const s of shapes) {
        const r = shift(s.rect, dx, dz);
        if (site.plan.roomAt(s.x + dx, s.z + dz, level)?.id !== room) return;
        if (strips.some((w) => hits(r, w.rect))) return;
        if (!s.p.solid) {
          if (rugs.some((o) => hits(o.rect, r, 0.1))) return;
          if (hits(r, keep[0], 0.05)) return; // the stairs
          continue;
        }
        if (solids.some((o) => hits(o.rect, r))) return;
        if (hung.some((o) => o.y0 < s.p.h - 0.02 && hits(o.rect, r))) return;
        const blocked = keep.filter((k) => hits(k, r)).length;
        if (blocked) {
          if (care === 'full') return;
          score -= blocked * 6;
        }
        for (const { o, near } of windows)
          if (s.p.h > o.y0 + 0.08 && hits(near, r, 0.05)) {
            if (s.p.h > 1.2 && care === 'full') return;
            score -= s.p.h > 1.2 ? 5 : s.p.o.kind === 'bed' ? 0.8 : SOFAS.has(s.p.o.kind) ? 0.2 : 1.2;
          } else if (s.p.o.kind === 'sinkUnit' && hits(near, r, 0.35)) score += 1.2;
        const f = frontOf(s.p);
        if (f) {
          const r2 = shift(ahead(s, f), dx, dz);
          const shut = solids.some((o) => o.h > 0.2 && hits(o.rect, r2, 0.06)) || strips.some((w) => hits(w.rect, r2, 0.06));
          if (shut) score -= UNITS.has(s.p.o.kind) || s.p.o.kind === 'wardrobe' ? 5 : 3.5;
        }
        if (fronts.some((o) => hits(o.rect, r, 0.06))) score -= 4;
        // backs to the wall, sides into corners
        if (s.p.backed && s !== a) {
          const [fx, fz] = facing(s.yaw);
          const behind = around(s.x + dx - fx * (s.p.d / 2 + 0.06), s.z + dz - fz * (s.p.d / 2 + 0.06), s.p.w * 0.8, 0.1, s.yaw);
          if (!strips.some((w) => hits(w.rect, behind, 0))) score -= 2.5;
        }
      }
      for (const r of riders) {
        const [rx, rz] = turn(r.o.position[0] - ox, r.o.position[2] - oz, q);
        const yaw = r.yaw + (q * Math.PI) / 2;
        if (!hangFree(site, room, level, hangs(r, rx + dx, rz + dz, yaw), yaw, rx + dx, rz + dz, r.w)) score -= r.o.kind === 'cookerHood' ? 4 : 1.6;
      }
      const block = shift(all, dx, dz);
      const mid = [(dx - zone.x0) / (zone.x1 - zone.x0), (dz - zone.z0) / (zone.z1 - zone.z0)];
      score -= 1.3 * Math.hypot(mid[0] - was[0], mid[1] - was[1]);
      score += q === 0 ? 0.5 : q === 2 ? 0 : 0.15;
      // keep to the part of an open-plan room that is theirs
      const cx = (block.x0 + block.x1) / 2;
      const cz = (block.z0 + block.z1) / 2;
      const out = Math.max(zone.x0 - cx, cx - zone.x1, 0) + Math.max(zone.z0 - cz, cz - zone.z1, 0);
      score -= out * 3;
      const walls = strips.filter((w) => gap(w.rect, block) < 0.12).length;
      if (only) {
        // in the middle of what is left
        const edge = Math.min(...strips.map((w) => gap(w.rect, block)), 1);
        score += edge * 1.5 - keep.filter((k) => hits(k, block, 0.2)).length * 0.1;
      } else if (a) {
        if (walls > 1) score += PLUMBED.has(kind) || UNITS.has(kind) || members.length === 1 ? 0.7 : 0.2;
        const beside = solids.filter((o) => gap(o.rect, block) < 0.06);
        if (UNITS.has(kind) && beside.some((o) => UNITS.has(o.kind))) score += 0.9;
        if (kind === 'bed') {
          // somewhere to get in and out
          const [fx, fz] = facing(shapes[0].yaw);
          const inner = shapes.filter((s) => s.p.solid);
          for (const side of [-1, 1]) {
            const w = shapes[0].p.w / 2 + 0.28;
            const r = shift(around(shapes[0].x + fz * side * w + fx * 0.35, shapes[0].z - fx * side * w + fz * 0.35, 0.5, shapes[0].p.d * 0.6, shapes[0].yaw), dx, dz);
            if (solids.some((o) => hits(o.rect, r, 0.04)) || strips.some((o) => hits(o.rect, r, 0.04))) score -= shapes[0].p.w > 1.2 ? 2.5 : inner.length > 1 ? 0.6 : 0.3;
          }
          const foot = shift(ahead(shapes[0], 0.6), dx, dz);
          if (solids.some((o) => hits(o.rect, foot, 0.05)) || strips.some((o) => hits(o.rect, foot, 0.05))) score -= 2.5;
        }
      } else if (members[0].solid && (members.length > 1 || members[0].o.kind === 'island' || members[0].o.kind === 'diningTable')) {
        // free-standing: space to walk all round
        const need = kind === 'island' ? 0.95 : 0.7;
        const ring = [...strips.map((w) => gap(w.rect, block)), ...solids.map((o) => gap(o.rect, block))];
        for (const g of ring) if (g < need) score -= (need - g) * 1.6;
      } else {
        // odds and ends: out of the way, near a wall or a corner
        const g = Math.min(...strips.map((w) => gap(w.rect, block)));
        score -= Math.max(0, g - 0.35) * 1.4;
        if (strips.filter((w) => gap(w.rect, block) < 0.55).length > 1) score += 0.8;
      }
      spots.push({ q, dx, dz, score });
    };

    if (a) {
      const [fx, fz] = facing(a.yaw);
      for (const { face: f } of strips) {
        if ((f.axis === 'x' ? fx : fz) * f.n < 0.97) continue;
        const c = f.c + f.n * (a.p.d / 2 + 0.01);
        const half = (f.axis === 'x' ? a.rect.z1 - a.rect.z0 : a.rect.x1 - a.rect.x0) / 2;
        const at = [f.s0 + half + 0.005, f.s1 - half - 0.005];
        // flush with either end as a block, too
        if (f.axis === 'x') at.push(f.s0 + 0.005 - all.z0 + a.z, f.s1 - 0.005 - all.z1 + a.z);
        else at.push(f.s0 + 0.005 - all.x0 + a.x, f.s1 - 0.005 - all.x1 + a.x);
        // and shoulder to shoulder with what is already there
        for (const o of solids) at.push(...(f.axis === 'x' ? [o.rect.z0 - half - 0.002, o.rect.z1 + half + 0.002] : [o.rect.x0 - half - 0.002, o.rect.x1 + half + 0.002]));
        for (const { o } of windows) if (o.axis === f.axis && Math.abs(o.at - f.line) < 0.01) at.push((o.from + o.to) / 2);
        for (let s = f.s0 + half + 0.1; s < f.s1 - half; s += 0.1) at.push(s);
        for (const s of at) {
          if (s < f.s0 + half || s > f.s1 - half) continue;
          if (f.axis === 'x') tryAt(c - a.x, s - a.z);
          else tryAt(s - a.x, c - a.z);
        }
      }
    } else {
      const r = boundsOf(def.rects);
      const step = area(r) > 30 ? 0.2 : 0.1;
      for (let x = r.x0 + 0.2; x < r.x1; x += step) for (let z = r.z0 + 0.2; z < r.z1; z += step) tryAt(x, z);
    }
  }
  spots.sort((x, y) => y.score - x.score);
  if (care === 'squeeze') return spots[0] ?? null;
  // the best that leaves a way through, among those not much worse than the best
  let tries = 0;
  let lastAt: Spot | null = null;
  for (const s of spots) {
    if (s.score < -3.2 - members.length * 0.5 || tries > 40) break;
    if (lastAt && lastAt.q === s.q && Math.hypot(lastAt.dx - s.dx, lastAt.dz - s.dz) < 0.15) continue;
    lastAt = s;
    tries++;
    const rects = shapesOf(members, s.q)
      .filter((m) => m.p.solid && m.p.h > 0.3)
      .map((m) => shift(m.rect, s.dx, s.dz));
    if (!rects.length || site.walkable(room, rects)) return s;
  }
  return null;
}

// ---------------------------------------------------------------- moving in

const r3 = (v: number) => Math.round(v * 1000) / 1000;

function posed(p: Piece, x: number, z: number, q: number, level: 0 | 1): PlacedObject {
  const [a, b, c, d] = p.o.quaternion;
  // a quarter turn about the vertical, before the piece's own turn
  const s = Math.sin((q * Math.PI) / 4);
  const k = Math.cos((q * Math.PI) / 4);
  const quaternion: PlacedObject['quaternion'] = q ? [k * a + s * c, k * b + s * d, k * c - s * a, k * d - s * b] : p.o.quaternion;
  return { ...p.o, position: [r3(x), r3(level * LEVEL_H + p.up), r3(z)], quaternion };
}

export function arrange(objects: PlacedObject[], from: Plan, to: Plan, known: Poses = {}): Arrangement {
  const pieces = read(objects, from);
  const site = new Site(to);
  const done = new Map<string, PlacedObject>();
  let elsewhere = 0;

  /** Note what a piece takes up now that it stands somewhere. */
  const settle = (p: Piece, o: PlacedObject) => {
    done.set(o.id, o);
    const [x, , z] = o.position;
    const level = floorOf(o);
    const yaw = yawOf(o);
    if (p.mount === 'ceiling') site.lights.push({ level, x, z });
    else if (p.mount === 'wall') site.hung.push({ ...hangs(p, x, z, yaw), level });
    else if (!p.base || p.up < 0.05) {
      const taken = { level, rect: around(x, z, p.w, p.d, yaw), h: p.h, kind: p.o.kind };
      if (!p.solid) {
        if (p.o.kind === 'rug') site.rugs.push(taken);
        return;
      }
      site.solids.push(taken);
      const f = frontOf(p);
      if (f) site.fronts.push({ ...taken, rect: ahead({ p, x, z, yaw, rect: taken.rect }, f) });
    }
  };

  // whatever has stood in this layout before goes back exactly where it was
  const moved = new Map<Piece, { x: number; z: number; q: number; level: 0 | 1 }>();
  for (const p of pieces) {
    const at = known[p.o.id];
    if (at) settle(p, { ...p.o, ...at });
  }
  /** A rider keeps its place on the piece that carries it. */
  const ride = (r: Piece) => {
    const b = r.base!;
    const nb = done.get(b.o.id)!;
    const dy = yawOf(nb) - b.yaw;
    const dx = r.o.position[0] - b.o.position[0];
    const dz = r.o.position[2] - b.o.position[2];
    const c = Math.cos(dy);
    const s = Math.sin(dy);
    const o = posed(r, nb.position[0] + dx * c + dz * s, nb.position[2] - dx * s + dz * c, dy / (Math.PI / 2), floorOf(nb));
    return o;
  };
  for (const r of pieces) if (r.base && !done.has(r.o.id) && known[r.base.o.id]) settle(r, ride(r));

  const pulled = new Set<string>();
  const todo = pieces.filter((p) => !done.has(p.o.id));
  const blocks = gather(todo);
  const stray: Piece[] = [];

  const rank = (b: Block) => {
    const k = b.core.o.kind;
    if (UNITS.has(k)) return 100 + b.members.length;
    if (k === 'bath' || k === 'shower') return 90 + b.core.w;
    if (k === 'bed') return 85 + b.core.w;
    if (SOFAS.has(k)) return 80 + b.core.w;
    if (k === 'island') return 75;
    if (k === 'diningTable') return 74;
    if (k === 'rug') return -1;
    if (b.core.backed) return 50 + b.core.w;
    return b.core.w;
  };
  const place = (b: Block, members: Piece[], room: string, spot: Spot) => {
    const level = to.room.get(room)!.level;
    const [cx, , cz] = members[0].o.position;
    for (const p of members) {
      const [x, z] = turn(p.o.position[0] - cx, p.o.position[2] - cz, spot.q);
      moved.set(p, { x, z, q: spot.q, level });
      settle(p, posed(p, x + spot.dx, z + spot.dz, spot.q, level));
    }
    for (const r of b.riders) {
      if (!r.base || !members.includes(r.base)) continue;
      const o = ride(r);
      const yaw = yawOf(o);
      if (r.mount === 'wall' && !hangFree(site, room, level, { ...hangs(r, o.position[0], o.position[2], yaw), level }, yaw, o.position[0], o.position[2], r.w)) stray.push(r);
      else settle(r, o);
    }
  };

  // home rooms first, everything in order of how hard it is to place
  const overflow: { b: Block; home: string }[] = [];
  const work = blocks.map((b) => ({ b, home: homeOf(b, from, to, pulled) })).sort((x, y) => rank(y.b) - rank(x.b));
  const oldRoom = (p: Piece) => boundsOf(from.room.get(p.room)?.rects ?? [BOUNDS]);
  for (let i = 0; i < work.length; i++) {
    const { b, home } = work[i];
    let placed = false;
    for (let n = b.members.length; n > 0; n--) {
      const members = b.members.slice(0, n);
      const spot = find(site, b, members, home.room, home.rect, oldRoom(b.core), 'full');
      if (!spot) continue;
      place(b, members, home.room, spot);
      // the pieces it had to let go look for places of their own
      const rest = b.members.slice(n);
      if (rest.length) {
        const units = UNITS.has(b.core.o.kind) ? [rest] : rest.map((p) => [p]);
        const extra = units.map((m) => ({ b: { core: m[0], members: m, riders: b.riders.filter((r) => m.includes(r.base!)) }, home }));
        work.splice(i + 1, 0, ...extra);
      }
      placed = true;
      break;
    }
    if (!placed) for (const p of b.members) overflow.push({ b: { core: p, members: [p], riders: b.riders.filter((r) => r.base === p) }, home: home.room });
  }

  // then whatever found no space: other suitable rooms, nearest in kind first
  const WET = ['bath', 'ensuite', 'cloak'];
  for (const { b, home } of overflow) {
    const kind = b.core.o.kind;
    const level = to.room.get(home)!.level;
    const suits = (id: string) => (PLUMBED.has(kind) ? WET.includes(id) : UNITS.has(kind) ? id === 'kitchen' || id === 'utility' : !WET.includes(id) && id !== 'utility' && (id !== 'kitchen' || !id.startsWith('bed')));
    const others = to.rooms.filter((r) => r.id !== home).sort((x, y) => Number(suits(y.id)) - Number(suits(x.id)) || Number(y.level === level) - Number(x.level === level) || area(boundsOf(y.rects)) - area(boundsOf(x.rects)));
    const attempts: [string, Care][] = [[home, 'full'], ...others.filter((r) => suits(r.id)).map((r): [string, Care] => [r.id, 'full']), [home, 'squeeze'], ...others.map((r): [string, Care] => [r.id, 'squeeze'])];
    let ok = false;
    for (const [room, care] of attempts) {
      const rect = boundsOf(to.room.get(room)!.rects);
      const spot = find(site, b, b.members, room, rect, oldRoom(b.core), care);
      if (!spot) continue;
      place(b, b.members, room, spot);
      if (room !== home) elsewhere++;
      ok = true;
      break;
    }
    if (!ok) {
      // a house packed to the brim: stand it in the middle of its room rather than lose it
      const r = to.room.get(home)!.rects[0];
      place(b, b.members, home, { q: 0, dx: (r.x0 + r.x1) / 2, dz: (r.z0 + r.z1) / 2, score: 0 });
    }
  }

  // ---------------------------------------------------------------- walls and ceilings
  const wallPieces = [...todo.filter((p) => p.mount === 'wall' && !p.base), ...stray];
  for (const p of wallPieces.filter((q) => q.o.kind === 'curtains')) {
    const home = homeOf({ core: p }, from, to, pulled);
    const old = from.openings.filter((o) => o.kind === 'window' && o.level === p.level).sort((a, b) => far(a) - far(b))[0];
    function far(o: { axis: 'x' | 'z'; at: number; from: number; to: number }) {
      const m = (o.from + o.to) / 2;
      return Math.hypot(p.o.position[0] - (o.axis === 'x' ? o.at : m), p.o.position[2] - (o.axis === 'x' ? m : o.at));
    }
    const wide = old ? old.to - old.from : 2;
    const level = to.room.get(home.room)!.level;
    const options = to.openings.flatMap((o, i) => {
      if (o.kind !== 'window' || site.dressed.has(i)) return [];
      const face = to.faces.find((f) => f.level === o.level && f.axis === o.axis && Math.abs(f.line - o.at) < 0.01 && f.s0 < o.from && f.s1 > o.to);
      if (!face) return [];
      const half = p.w / 2;
      const m = (o.from + o.to) / 2;
      const s = Math.min(Math.max(m, face.s0 + half), face.s1 - half);
      if (face.s1 - face.s0 < p.w || Math.abs(s - m) > 0.5) return [];
      const x = o.axis === 'x' ? face.c + face.n * 0.003 : s;
      const z = o.axis === 'x' ? s : face.c + face.n * 0.003;
      const inZone = holds(home.rect, x, z, 0.2);
      const cost = Math.abs(o.to - o.from - wide) + (face.room === home.room ? 0 : 20) + (inZone ? 0 : 3) + (o.level === level ? 0 : 10) + (o.y0 < 0.2 ? 0.8 : 0) + (o.y0 > 1 ? 2 : 0) + (['bath', 'ensuite', 'cloak', 'utility'].includes(face.room) ? 5 : 0);
      return [{ i, x, z, face, cost, level: o.level }];
    });
    const best = options.sort((a, b) => a.cost - b.cost)[0];
    if (!best) {
      stray.push(p);
      wallPieces.push(p);
      continue;
    }
    site.dressed.add(best.i);
    const yaw = best.face.axis === 'x' ? (best.face.n * Math.PI) / 2 : best.face.n > 0 ? 0 : Math.PI;
    if (best.face.room !== home.room) elsewhere++;
    settle(p, posed(p, best.x, best.z, (yaw - p.yaw) / (Math.PI / 2), best.level));
  }
  for (const p of wallPieces) {
    if (done.has(p.o.id)) continue;
    const home = homeOf({ core: p.base ?? p }, from, to, pulled);
    const old = oldRoom(p);
    const u = [(p.o.position[0] - old.x0) / (old.x1 - old.x0), (p.o.position[2] - old.z0) / (old.z1 - old.z0)];
    // a mirror that came away from its basin still wants to hang over one
    const b = p.base && done.get(p.base.o.id);
    let best: { x: number; z: number; yaw: number; score: number; level: 0 | 1; room: string } | null = null;
    for (const room of [home.room, ...to.rooms.map((r) => r.id).filter((id) => id !== home.room)]) {
      if (best) break;
      const level = to.room.get(room)!.level;
      const rect = room === home.room ? home.rect : boundsOf(to.room.get(room)!.rects);
      for (const { face: f } of site.strips(room)) {
        const yaw = f.axis === 'x' ? (f.n * Math.PI) / 2 : f.n > 0 ? 0 : Math.PI;
        for (let s = f.s0 + p.w / 2 + 0.05; s < f.s1 - p.w / 2; s += 0.1) {
          const x = f.axis === 'x' ? f.c + f.n * 0.003 : s;
          const z = f.axis === 'x' ? s : f.c + f.n * 0.003;
          if (!hangFree(site, room, level, { ...hangs(p, x, z, yaw), level }, yaw, x, z, p.w)) continue;
          let score = -1.3 * Math.hypot((x - rect.x0) / (rect.x1 - rect.x0) - u[0], (z - rect.z0) / (rect.z1 - rect.z0) - u[1]) + (same(yaw, p.yaw) ? 0.4 : 0);
          if (!holds(rect, x, z, 0.2)) score -= 3;
          if (b) score -= Math.hypot(x - b.position[0], z - b.position[2]);
          // the middle of a free stretch looks meant
          score += Math.min(0.6, s - f.s0 - p.w / 2, f.s1 - s - p.w / 2) * 0.5;
          if (!best || score > best.score) best = { x, z, yaw, score, level, room };
        }
      }
    }
    if (!best) {
      done.set(p.o.id, p.o);
      continue;
    }
    if (best.room !== home.room) elsewhere++;
    settle(p, posed(p, best.x, best.z, (best.yaw - p.yaw) / (Math.PI / 2), best.level));
  }

  for (const p of todo.filter((q) => q.mount === 'ceiling' && !done.has(q.o.id))) {
    const home = homeOf({ core: p }, from, to, pulled);
    const def = to.room.get(home.room)!;
    const old = oldRoom(p);
    const u = [(p.o.position[0] - old.x0) / (old.x1 - old.x0), (p.o.position[2] - old.z0) / (old.z1 - old.z0)];
    const { x0, x1, zTop, zBottom } = to.stairs;
    let best = { x: (home.rect.x0 + home.rect.x1) / 2, z: (home.rect.z0 + home.rect.z1) / 2, score: -Infinity };
    for (let x = home.rect.x0 + 0.4; x < home.rect.x1 - 0.3; x += 0.1)
      for (let z = home.rect.z0 + 0.4; z < home.rect.z1 - 0.3; z += 0.1) {
        if (to.roomAt(x, z, def.level)?.id !== home.room || holds({ x0, x1, z0: zTop, z1: zBottom }, x, z, 0.35)) continue;
        const edge = Math.min(...site.strips(home.room).map((w) => gap(w.rect, { x0: x, x1: x, z0: z, z1: z })), 1.6);
        const lamp = Math.min(...site.lights.filter((l) => l.level === def.level).map((l) => Math.hypot(l.x - x, l.z - z)), 2.5);
        const score = edge * 0.9 + lamp * 0.8 - Math.hypot((x - home.rect.x0) / (home.rect.x1 - home.rect.x0) - u[0], (z - home.rect.z0) / (home.rect.z1 - home.rect.z0) - u[1]) * 1.4;
        if (score > best.score) best = { x, z, score };
      }
    settle(p, posed(p, best.x, best.z, 0, def.level));
  }

  // anything still without a place rides along with its base, or stays as it was
  for (const p of pieces) if (!done.has(p.o.id)) done.set(p.o.id, p.base && done.has(p.base.o.id) ? ride(p) : p.o);
  return { objects: objects.map((o) => done.get(o.id)!), elsewhere };
}

