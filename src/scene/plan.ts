/**
 * The house plan: two floors of rooms drawn as rectangles on a 10 cm grid.
 * Wall faces, skirting, colliders and door positions are all derived from it,
 * so the plan below is the single place that decides the layout.
 *
 *  Ground floor                       First floor
 *  ┌────────────────────────┐        ┌────────┬───────┬──────────┐
 *  │                        │        │ Bed 2  │ Bath  │  Bed 3   │
 *  │     Kitchen-Diner      │        │        ├───────┴──┬       │
 *  │                  ┌─────┤        │        │ Landing  │       │
 *  ├──────────┬───────┤Util.│        ├──┬─────┴──┐  ░░  ├───────┤
 *  │  Living  │ Hall ░│     │        │En│ Bed 1  │  ░░  │ Bed 4 │
 *  │   room   │      ░├─────┤        │  │        │  ░░  │       │
 *  │          │      ░│Cloak│        │           │      │       │
 *  └──────────┴──▮────┴─────┘        └───────────┴──────┴───────┘
 *              front door             ░ = staircase / stairwell
 */
import type { TextureKind } from '../lib/palette';
import type { FinishKind } from '../lib/palette';

export const T = 0.12; // interior wall thickness
export const OUTER = 0.3; // exterior wall: inner face → outside render
export const LEVEL_H = 2.85; // floor to floor
export const CEIL = 2.6; // floor to ceiling
export const EYE = 1.6;
export const BOUNDS = { x0: -5, x1: 5, z0: -5, z1: 5 };

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface RoomDef {
  id: string;
  name: string;
  level: 0 | 1;
  rects: Rect[];
  floor: { kind: TextureKind; color: string; finish: FinishKind };
  wall: string;
  /** Rectangles without ceiling (ground) or floor (upstairs): the stairwell. */
  hole?: Rect;
}

export const STAIRS = { x0: 1.4, x1: 2.4, zBottom: 4.1, zTop: 0.6, steps: 14 };
const WELL: Rect = { x0: STAIRS.x0, z0: STAIRS.zTop, x1: STAIRS.x1, z1: STAIRS.zBottom };

const OAK = { kind: 'oak' as const, color: '#b48e68', finish: 'satin' as const };
const CARPET = { kind: 'sisal' as const, color: '#cfc3ad', finish: 'matte' as const };
const TILE = { kind: 'travertine' as const, color: '#d9ccb6', finish: 'satin' as const };
const WHITE = '#efebe3';

export const ROOMS: RoomDef[] = [
  // ---------------------------------------------------------------- ground
  { id: 'hall', name: 'Entrance Hall', level: 0, rects: [{ x0: -0.6, z0: 0.6, x1: 2.4, z1: 5 }], floor: { kind: 'herringbone', color: '#b48e68', finish: 'satin' }, wall: WHITE, hole: WELL },
  { id: 'living', name: 'Living Room', level: 0, rects: [{ x0: -5, z0: 0.6, x1: -0.6, z1: 5 }], floor: OAK, wall: '#ece5d8' },
  { id: 'cloak', name: 'Cloakroom', level: 0, rects: [{ x0: 2.4, z0: 3.2, x1: 5, z1: 5 }], floor: TILE, wall: WHITE },
  { id: 'utility', name: 'Utility Room', level: 0, rects: [{ x0: 2.4, z0: -0.4, x1: 5, z1: 3.2 }], floor: { kind: 'concrete', color: '#b0aca4', finish: 'satin' }, wall: WHITE },
  {
    id: 'kitchen',
    name: 'Kitchen-Diner',
    level: 0,
    rects: [
      { x0: -5, z0: -5, x1: 2.4, z1: 0.6 },
      { x0: 2.4, z0: -5, x1: 5, z1: -0.4 },
    ],
    floor: { kind: 'oak', color: '#d2b28c', finish: 'satin' },
    wall: WHITE,
  },
  // ---------------------------------------------------------------- first floor
  {
    id: 'landing',
    name: 'Landing',
    level: 1,
    rects: [
      { x0: -1.4, z0: -1, x1: 0.4, z1: 0 },
      { x0: 0.4, z0: -1, x1: 2.4, z1: 5 },
    ],
    floor: CARPET,
    wall: WHITE,
    hole: WELL,
  },
  {
    id: 'bed1',
    name: 'Main Bedroom',
    level: 1,
    rects: [
      { x0: -2.6, z0: 0, x1: 0.4, z1: 1.8 },
      { x0: -5, z0: 1.8, x1: 0.4, z1: 5 },
    ],
    floor: CARPET,
    wall: '#e3d9c6',
  },
  { id: 'ensuite', name: 'En-suite Shower Room', level: 1, rects: [{ x0: -5, z0: 0, x1: -2.6, z1: 1.8 }], floor: TILE, wall: WHITE },
  { id: 'bed2', name: 'Bedroom 2', level: 1, rects: [{ x0: -5, z0: -5, x1: -1.4, z1: 0 }], floor: CARPET, wall: '#dfe6e6' },
  { id: 'bath', name: 'Family Bathroom', level: 1, rects: [{ x0: -1.4, z0: -5, x1: 1.2, z1: -1 }], floor: TILE, wall: WHITE },
  {
    id: 'bed3',
    name: 'Bedroom 3',
    level: 1,
    rects: [
      { x0: 1.2, z0: -5, x1: 5, z1: -1 },
      { x0: 2.4, z0: -1, x1: 5, z1: 1 },
    ],
    floor: CARPET,
    wall: '#e6e2d3',
  },
  { id: 'bed4', name: 'Bedroom 4', level: 1, rects: [{ x0: 2.4, z0: 1, x1: 5, z1: 5 }], floor: CARPET, wall: '#efe4dc' },
];

export const ROOM_BY_ID = new Map(ROOMS.map((r) => [r.id, r]));

/** Height of the walls drawn for a room (the hall rises to the slab so the stairwell has no gap). */
export const wallHeight = (r: RoomDef) => (r.id === 'hall' ? LEVEL_H : CEIL);

// ---------------------------------------------------------------- openings

export type OpeningKind = 'door' | 'arch' | 'front' | 'window';

export interface Opening {
  level: 0 | 1;
  /** 'x': the wall runs along z at x = at. 'z': the wall runs along x at z = at. */
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  kind: OpeningKind;
  /** Bottom and top of the opening above its floor. */
  y0: number;
  y1: number;
  /** Doors: which side the leaf swings into (+1 = toward larger coordinate). */
  swing?: 1 | -1;
}

const door = (level: 0 | 1, axis: 'x' | 'z', at: number, from: number, to: number, swing: 1 | -1): Opening => ({
  level,
  axis,
  at,
  from,
  to,
  kind: 'door',
  y0: 0,
  y1: 2.05,
  swing,
});
const win = (level: 0 | 1, axis: 'x' | 'z', at: number, from: number, to: number, y0 = 0.85, y1 = 2.2): Opening => ({
  level,
  axis,
  at,
  from,
  to,
  kind: 'window',
  y0,
  y1,
});

export const OPENINGS: Opening[] = [
  // ground
  { level: 0, axis: 'z', at: 5, from: 0, to: 1, kind: 'front', y0: 0, y1: 2.1, swing: -1 },
  door(0, 'x', -0.6, 3.3, 4.15, -1), // living room
  { level: 0, axis: 'z', at: 0.6, from: -0.3, to: 1.1, kind: 'arch', y0: 0, y1: 2.15 }, // hall → kitchen
  door(0, 'x', 2.4, 4.15, 4.9, 1), // cloakroom
  door(0, 'z', -0.4, 2.9, 3.75, 1), // utility
  win(0, 'z', -5, -4.3, -2.5), // kitchen dining window
  win(0, 'z', -5, -1.3, 1.7, 0.03, 2.2), // garden doors
  win(0, 'z', -5, 3, 4.3, 1.05, 2.2), // over the sink
  win(0, 'x', 5, -3.9, -2.4, 1.05, 2.2),
  win(0, 'x', -5, -3.4, -1.6),
  win(0, 'x', 5, 0.6, 1.7, 1.05, 2.2), // utility
  win(0, 'x', 5, 3.8, 4.4, 1.35, 2.1), // cloakroom
  win(0, 'z', 5, -4.2, -1.6, 0.6, 2.2), // living room bay
  win(0, 'x', -5, 1.9, 3.4),
  win(0, 'z', 5, -0.45, -0.1, 0.3, 2.1), // hall side light
  // first floor
  door(1, 'z', 0, -0.5, 0.3, 1), // main bedroom
  door(1, 'x', -2.6, 0.7, 1.4, -1), // en-suite
  door(1, 'x', -1.4, -0.9, -0.1, -1), // bedroom 2
  door(1, 'z', -1, -0.9, -0.1, -1), // bathroom
  door(1, 'x', 2.4, -0.85, -0.05, 1), // bedroom 3
  door(1, 'x', 2.4, 4.15, 4.9, 1), // bedroom 4
  win(1, 'z', 5, -4, -1.5),
  win(1, 'x', -5, 2.7, 3.9),
  win(1, 'x', -5, 0.5, 1.2, 1.35, 2.1), // en-suite
  win(1, 'z', -5, -4.1, -2.4),
  win(1, 'x', -5, -3.4, -2.2),
  win(1, 'z', -5, -0.6, 0.4, 1.2, 2.1), // bathroom
  win(1, 'z', -5, 2, 3.8),
  win(1, 'x', 5, -2.6, -1.3),
  win(1, 'z', 5, 3, 4.4),
  win(1, 'x', 5, 2.4, 3.6),
  win(1, 'z', 5, 0.6, 1.3, 1, 2.1), // landing
];

export const isPassage = (o: Opening) => o.kind !== 'window';

// ---------------------------------------------------------------- grid

const G = 0.1;
const NX = Math.round((BOUNDS.x1 - BOUNDS.x0) / G);
const NZ = Math.round((BOUNDS.z1 - BOUNDS.z0) / G);
const r1 = (v: number) => Math.round(v * 1000) / 1000;

function grid(level: 0 | 1) {
  const ids: (string | null)[] = new Array(NX * NZ).fill(null);
  for (const room of ROOMS) {
    if (room.level !== level) continue;
    for (const r of room.rects) {
      for (let i = Math.round((r.x0 - BOUNDS.x0) / G); i < Math.round((r.x1 - BOUNDS.x0) / G); i++) {
        for (let j = Math.round((r.z0 - BOUNDS.z0) / G); j < Math.round((r.z1 - BOUNDS.z0) / G); j++) ids[j * NX + i] = room.id;
      }
    }
  }
  return (i: number, j: number) => (i < 0 || j < 0 || i >= NX || j >= NZ ? null : ids[j * NX + i]);
}

const GRIDS = [grid(0), grid(1)];

export function roomAt(x: number, z: number, level: 0 | 1): RoomDef | null {
  const id = GRIDS[level](Math.floor((x - BOUNDS.x0) / G), Math.floor((z - BOUNDS.z0) / G));
  return id ? ROOM_BY_ID.get(id)! : null;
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
function buildFaces(level: 0 | 1): Face[] {
  const id = GRIDS[level];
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

export const FACES: Face[] = [...buildFaces(0), ...buildFaces(1)];

export function openingsOn(f: { level: 0 | 1; axis: 'x' | 'z'; line: number; s0: number; s1: number }) {
  return OPENINGS.filter((o) => o.level === f.level && o.axis === f.axis && Math.abs(o.at - f.line) < 0.01 && o.to > f.s0 && o.from < f.s1);
}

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

function buildColliders(level: 0 | 1): Box2[] {
  const id = GRIDS[level];
  const out: Box2[] = [];
  const cut = (axis: 'x' | 'z', line: number, a: number, b: number) => {
    const ops = OPENINGS.filter((o) => o.level === level && o.axis === axis && Math.abs(o.at - line) < 0.01 && isPassage(o)).sort((p, q) => p.from - q.from);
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

export const STATIC_COLLIDERS: Box2[] = [
  ...buildColliders(0),
  ...buildColliders(1),
  // the open side of the staircase, and the balustrade round the stairwell
  { x0: STAIRS.x0 - 0.05, x1: STAIRS.x0 + 0.03, z0: STAIRS.zTop, z1: STAIRS.zBottom },
  { x0: STAIRS.x0, x1: STAIRS.x1, z0: STAIRS.zBottom - 0.03, z1: STAIRS.zBottom + 0.05, level: 1 },
];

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

export const START = { x: 0.5, y: 0, z: 7.2 };
export const ARRIVE = { x: 0.45, y: 0, z: 3.2, yaw: 0.25 };
