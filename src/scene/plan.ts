/**
 * The house as it stands: everything that follows from the chosen layout.
 * Wall faces, skirting, colliders and door positions are all derived from its
 * rooms and openings, so `layouts.ts` is the single place that decides a plan.
 *
 * `planOf` works out any layout; `setPlan` makes one the current house. The names
 * exported below (`ROOMS`, `FACES`, …) always speak of the current one.
 */
import { layoutById, LAYOUTS, type Layout, type LayoutId, type Opening, type RoomDef, type StairDef } from './layouts';

export type { Layout, LayoutId, Opening, OpeningKind, Rect, RoomDef } from './layouts';

export const T = 0.12; // interior wall thickness
export const OUTER = 0.3; // exterior wall: inner face → outside render
export const LEVEL_H = 2.85; // floor to floor
export const CEIL = 2.6; // floor to ceiling
export const EYE = 1.6;
export const BOUNDS = { x0: -5, x1: 5, z0: -5, z1: 5 };

/** Height of the walls drawn for a room (the hall rises to the slab so the stairwell has no gap). */
export const wallHeight = (r: RoomDef) => (r.id === 'hall' ? LEVEL_H : CEIL);

export const isPassage = (o: Opening) => o.kind !== 'window';

// ---------------------------------------------------------------- grid

const G = 0.1;
const NX = Math.round((BOUNDS.x1 - BOUNDS.x0) / G);
const NZ = Math.round((BOUNDS.z1 - BOUNDS.z0) / G);
const r1 = (v: number) => Math.round(v * 1000) / 1000;

type Grid = (i: number, j: number) => string | null;
function grid(rooms: RoomDef[], level: 0 | 1): Grid {
  const ids: (string | null)[] = new Array(NX * NZ).fill(null);
  for (const room of rooms) {
    if (room.level !== level) continue;
    for (const r of room.rects) {
      for (let i = Math.round((r.x0 - BOUNDS.x0) / G); i < Math.round((r.x1 - BOUNDS.x0) / G); i++) {
        for (let j = Math.round((r.z0 - BOUNDS.z0) / G); j < Math.round((r.z1 - BOUNDS.z0) / G); j++) ids[j * NX + i] = room.id;
      }
    }
  }
  return (i: number, j: number) => (i < 0 || j < 0 || i >= NX || j >= NZ ? null : ids[j * NX + i]);
}

// ---------------------------------------------------------------- wall faces

export interface Face {
  room: string;
  level: 0 | 1;
  axis: 'x' | 'z';
  /** Centre line of the wall. */
  line: number;
  /** Plane of the face (line ± T/2) and the direction it looks, into its room. */
  c: number;
  n: 1 | -1;
  s0: number;
  s1: number;
  exterior: boolean;
}

/**
 * Walk every grid line; wherever the room on one side differs from the other,
 * that room gets a wall face. Faces are shortened at inside corners and
 * stretched at outside corners so neighbouring faces meet cleanly.
 */
function buildFaces(id: Grid, level: 0 | 1): Face[] {
  const out: Face[] = [];
  // axis 'x': vertical lines x = i, cells along j
  for (let i = 0; i <= NX; i++) {
    for (const side of [-1, 1] as const) {
      // side -1: the room is on the low-x side (face looks toward -x)
      let j = 0;
      while (j < NZ) {
        const room = side < 0 ? id(i - 1, j) : id(i, j);
        const other = side < 0 ? id(i, j) : id(i - 1, j);
        if (!room || room === other) {
          j++;
          continue;
        }
        let k = j;
        while (k < NZ) {
          const rr = side < 0 ? id(i - 1, k) : id(i, k);
          const oo = side < 0 ? id(i, k) : id(i - 1, k);
          if (rr !== room || oo === room) break;
          k++;
        }
        const roomCol = side < 0 ? i - 1 : i;
        const otherCol = side < 0 ? i : i - 1;
        const adj = (jj: number) => (id(roomCol, jj) !== room ? -T / 2 : id(otherCol, jj) === room ? T / 2 : 0);
        const x = BOUNDS.x0 + i * G;
        out.push({
          room,
          level,
          axis: 'x',
          line: r1(x),
          c: r1(x + (side < 0 ? -T / 2 : T / 2)),
          n: side < 0 ? -1 : 1,
          s0: r1(BOUNDS.z0 + j * G - adj(j - 1)),
          s1: r1(BOUNDS.z0 + k * G + adj(k)),
          exterior: !(side < 0 ? id(i, j) : id(i - 1, j)),
        });
        j = k;
      }
    }
  }
  for (let j = 0; j <= NZ; j++) {
    for (const side of [-1, 1] as const) {
      let i = 0;
      while (i < NX) {
        const room = side < 0 ? id(i, j - 1) : id(i, j);
        const other = side < 0 ? id(i, j) : id(i, j - 1);
        if (!room || room === other) {
          i++;
          continue;
        }
        let k = i;
        while (k < NX) {
          const rr = side < 0 ? id(k, j - 1) : id(k, j);
          const oo = side < 0 ? id(k, j) : id(k, j - 1);
          if (rr !== room || oo === room) break;
          k++;
        }
        const roomRow = side < 0 ? j - 1 : j;
        const otherRow = side < 0 ? j : j - 1;
        const adj = (ii: number) => (id(ii, roomRow) !== room ? -T / 2 : id(ii, otherRow) === room ? T / 2 : 0);
        const z = BOUNDS.z0 + j * G;
        out.push({
          room,
          level,
          axis: 'z',
          line: r1(z),
          c: r1(z + (side < 0 ? -T / 2 : T / 2)),
          n: side < 0 ? -1 : 1,
          s0: r1(BOUNDS.x0 + i * G - adj(i - 1)),
          s1: r1(BOUNDS.x0 + k * G + adj(k)),
          exterior: !(side < 0 ? id(i, j) : id(i, j - 1)),
        });
        i = k;
      }
    }
  }
  return out;
}

/** Direction (unit, in the floor plane) a face looks into its room. */
export function faceInward(f: Face): [number, number] {
  return f.axis === 'x' ? [f.n, 0] : [0, f.n];
}

// ---------------------------------------------------------------- colliders

export interface Box2 {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Floor the box blocks; undefined blocks both. */
  level?: 0 | 1;
}

function buildColliders(id: Grid, openings: Opening[], level: 0 | 1): Box2[] {
  const out: Box2[] = [];
  const cut = (axis: 'x' | 'z', line: number, a: number, b: number) => {
    const ops = openings.filter((o) => o.level === level && o.axis === axis && Math.abs(o.at - line) < 0.01 && isPassage(o)).sort((p, q) => p.from - q.from);
    let s = a;
    const push = (u: number, v: number) => {
      if (v - u < 0.01) return;
      out.push(axis === 'x' ? { x0: line - T / 2, x1: line + T / 2, z0: u, z1: v, level } : { x0: u, x1: v, z0: line - T / 2, z1: line + T / 2, level });
    };
    for (const o of ops) {
      if (o.to <= s || o.from >= b) continue;
      push(s, Math.max(s, o.from));
      s = Math.max(s, o.to);
    }
    push(s, b);
  };
  for (let i = 1; i < NX; i++) {
    let j = 0;
    while (j < NZ) {
      if (id(i - 1, j) === id(i, j)) {
        j++;
        continue;
      }
      let k = j;
      while (k < NZ && id(i - 1, k) !== id(i, k)) k++;
      cut('x', r1(BOUNDS.x0 + i * G), r1(BOUNDS.z0 + j * G), r1(BOUNDS.z0 + k * G));
      j = k;
    }
  }
  for (let j = 1; j < NZ; j++) {
    let i = 0;
    while (i < NX) {
      if (id(i, j - 1) === id(i, j)) {
        i++;
        continue;
      }
      let k = i;
      while (k < NX && id(k, j - 1) !== id(k, j)) k++;
      cut('z', r1(BOUNDS.z0 + j * G), r1(BOUNDS.x0 + i * G), r1(BOUNDS.x0 + k * G));
      i = k;
    }
  }
  return out;
}

// ---------------------------------------------------------------- a whole plan

type Wall = { level: 0 | 1; axis: 'x' | 'z'; line: number; s0: number; s1: number };

export interface Plan {
  layout: Layout;
  rooms: RoomDef[];
  room: Map<string, RoomDef>;
  openings: Opening[];
  stairs: StairDef;
  faces: Face[];
  colliders: Box2[];
  roomAt: (x: number, z: number, level: 0 | 1) => RoomDef | null;
  openingsOn: (f: Wall) => Opening[];
}

function build(layout: Layout): Plan {
  const { rooms, openings, stairs } = layout;
  const grids = [grid(rooms, 0), grid(rooms, 1)];
  const room = new Map(rooms.map((r) => [r.id, r]));
  const { x0, x1, zTop, zBottom, open } = stairs;
  const edge = open < 0 ? x0 : x1;
  return {
    layout,
    rooms,
    room,
    openings,
    stairs,
    faces: [...buildFaces(grids[0], 0), ...buildFaces(grids[1], 1)],
    colliders: [
      ...buildColliders(grids[0], openings, 0),
      ...buildColliders(grids[1], openings, 1),
      // the open side of the staircase, and the balustrade round the stairwell
      { x0: edge - (open < 0 ? 0.05 : 0.03), x1: edge + (open < 0 ? 0.03 : 0.05), z0: zTop, z1: zBottom },
      { x0, x1, z0: zBottom - 0.03, z1: zBottom + 0.05, level: 1 },
      // the back of the stairs, where there is room to walk behind them
      { x0, x1, z0: zTop - 0.05, z1: zTop + 0.03, level: 0 },
    ],
    roomAt: (x, z, level) => {
      const id = grids[level](Math.floor((x - BOUNDS.x0) / G), Math.floor((z - BOUNDS.z0) / G));
      return id ? room.get(id)! : null;
    },
    openingsOn: (f) => openings.filter((o) => o.level === f.level && o.axis === f.axis && Math.abs(o.at - f.line) < 0.01 && o.to > f.s0 && o.from < f.s1),
  };
}

/** The openings in a wall face, measured along it from its middle, as seen from inside the room. */
export function holesIn(plan: Plan, f: Face) {
  const mid = (f.s0 + f.s1) / 2;
  const sign = f.axis === 'x' ? -f.n : f.n;
  return plan.openingsOn(f).map((o) => {
    const a = (o.from - mid) * sign;
    const b = (o.to - mid) * sign;
    return { u0: Math.min(a, b), u1: Math.max(a, b), y0: o.y0, y1: o.y1 };
  });
}

const plans = new Map<string, Plan>();
export function planOf(id: LayoutId): Plan {
  let p = plans.get(id);
  if (!p) plans.set(id, (p = build(layoutById(id))));
  return p;
}

/** Outside the front door, facing it, and a step inside the hall. */
const arrival = (p: Plan) => {
  const f = p.openings.find((o) => o.kind === 'front')!;
  const x = (f.from + f.to) / 2;
  return { start: { x, y: 0, z: 7.2 }, arrive: { x: x - 0.05, y: 0, z: 3.2, yaw: p.layout.arriveYaw } };
};

export let PLAN = planOf(LAYOUTS[0].id);
export let ROOMS = PLAN.rooms;
export let OPENINGS = PLAN.openings;
export let STAIRS = PLAN.stairs;
export let FACES = PLAN.faces;
export let STATIC_COLLIDERS = PLAN.colliders;
export let { start: START, arrive: ARRIVE } = arrival(PLAN);

/** Make a layout the current house. Whatever was built from the old one must be built again. */
export function setPlan(id: LayoutId) {
  PLAN = planOf(id);
  ROOMS = PLAN.rooms;
  OPENINGS = PLAN.openings;
  STAIRS = PLAN.stairs;
  FACES = PLAN.faces;
  STATIC_COLLIDERS = PLAN.colliders;
  ({ start: START, arrive: ARRIVE } = arrival(PLAN));
}

export const roomAt = (x: number, z: number, level: 0 | 1) => PLAN.roomAt(x, z, level);
export const openingsOn = (f: Wall) => PLAN.openingsOn(f);

/** Nearest wall face in front of a point (on the same floor), for snapping furniture. */
export function nearestFace(x: number, z: number, level: 0 | 1) {
  let best: { face: Face; dist: number } | null = null;
  for (const f of FACES) {
    if (f.level !== level) continue;
    const along = f.axis === 'x' ? z : x;
    if (along < f.s0 || along > f.s1) continue;
    // n is the way the face looks, into its room
    const d = ((f.axis === 'x' ? x : z) - f.c) * f.n;
    if (d < -0.05) continue;
    if (!best || d < best.dist) best = { face: f, dist: d };
  }
  return best;
}

// ---------------------------------------------------------------- stairs & levels

export function onStairs(x: number, z: number) {
  return x > STAIRS.x0 && x < STAIRS.x1 && z > STAIRS.zTop && z < STAIRS.zBottom;
}

export function stairHeight(z: number) {
  const k = (STAIRS.zBottom - z) / (STAIRS.zBottom - STAIRS.zTop);
  return Math.min(1, Math.max(0, k)) * LEVEL_H;
}

export const levelOf = (y: number): 0 | 1 => (y > LEVEL_H / 2 ? 1 : 0);

/** A place to stand just inside a room, looking in, for "go to room". */
export function roomSpawn(room: RoomDef): { x: number; z: number; yaw: number } {
  for (const o of OPENINGS) {
    if (o.level !== room.level || !isPassage(o)) continue;
    const mid = (o.from + o.to) / 2;
    for (const side of [-1, 1]) {
      const x = o.axis === 'x' ? o.at + side * 0.75 : mid;
      const z = o.axis === 'z' ? o.at + side * 0.75 : mid;
      if (roomAt(x, z, room.level)?.id === room.id && !onStairs(x, z)) {
        // look into the room: away from the opening
        const dx = o.axis === 'x' ? side : 0;
        const dz = o.axis === 'z' ? side : 0;
        return { x, z, yaw: Math.atan2(-dx, -dz) };
      }
    }
  }
  const r = room.rects[0];
  return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, yaw: 0 };
}
