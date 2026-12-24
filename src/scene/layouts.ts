/**
 * The layouts to choose from. Every one fills the same two-storey shell, so the
 * garden, roof and floor heights never change; rooms, doors, windows and stairs do.
 * Rooms are rectangles on a 10 cm grid, and rooms that mean the same thing share an
 * id in every layout: that is how paint and furniture find their way across.
 *
 * Two ids are fixed: `hall` holds the foot of the stairs and `landing` the stairwell.
 * After changing a layout, trace its light again (tools/studio/README.md).
 */
import type { FinishKind, TextureKind } from '../lib/palette';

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
  /** Rectangle without ceiling (ground) or floor (upstairs): the stairwell. */
  hole?: Rect;
  /** Where its reflections are taken from; the middle of its largest rectangle unless given. */
  eye?: [x: number, z: number];
  /** Until it is painted itself, it takes the paint and floor of this room. */
  like?: string;
}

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

/** Stairs climb toward smaller z, with a wall on one side and banisters on the `open` one. */
export interface StairDef {
  x0: number;
  x1: number;
  zBottom: number;
  zTop: number;
  steps: number;
  open: 1 | -1;
}

/** Where the contents of a room go when the layout has no such room, and which part of the new room is theirs. */
export interface Zone {
  room: string;
  rect?: Rect;
}

export type LayoutId = 'classic' | 'open' | 'central' | 'side';

export interface Layout {
  id: LayoutId;
  name: string;
  /** What sets it apart, in a sentence. */
  about: string;
  rooms: RoomDef[];
  openings: Opening[];
  stairs: StairDef;
  /** Which way you look on arriving in the hall. */
  arriveYaw: number;
  zones: Record<string, Zone>;
}

const OAK = { kind: 'oak' as const, color: '#b48e68', finish: 'satin' as const };
const PALE_OAK = { kind: 'oak' as const, color: '#d2b28c', finish: 'satin' as const };
const PARQUET = { kind: 'herringbone' as const, color: '#b48e68', finish: 'satin' as const };
const CARPET = { kind: 'sisal' as const, color: '#cfc3ad', finish: 'matte' as const };
const TILE = { kind: 'travertine' as const, color: '#d9ccb6', finish: 'satin' as const };
const CONCRETE = { kind: 'concrete' as const, color: '#b0aca4', finish: 'satin' as const };
const WHITE = '#efebe3';

const R = (x0: number, z0: number, x1: number, z1: number): Rect => ({ x0, z0, x1, z1 });
const well = (s: StairDef): Rect => ({ x0: s.x0, z0: s.zTop, x1: s.x1, z1: s.zBottom });

const door = (level: 0 | 1, axis: 'x' | 'z', at: number, from: number, to: number, swing: 1 | -1): Opening => ({ level, axis, at, from, to, kind: 'door', y0: 0, y1: 2.05, swing });
const arch = (axis: 'x' | 'z', at: number, from: number, to: number): Opening => ({ level: 0, axis, at, from, to, kind: 'arch', y0: 0, y1: 2.15 });
const front = (from: number): Opening => ({ level: 0, axis: 'z', at: 5, from, to: from + 1, kind: 'front', y0: 0, y1: 2.1, swing: -1 });
const win = (level: 0 | 1, axis: 'x' | 'z', at: number, from: number, to: number, y0 = 0.85, y1 = 2.2): Opening => ({ level, axis, at, from, to, kind: 'window', y0, y1 });

// ---------------------------------------------------------------- family house

/**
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
const S1: StairDef = { x0: 1.4, x1: 2.4, zBottom: 4.1, zTop: 0.6, steps: 14, open: -1 };
const classic: Layout = {
  id: 'classic',
  name: 'Family House',
  about: 'A kitchen-diner across the back and four bedrooms upstairs.',
  stairs: S1,
  arriveYaw: 0.25,
  zones: { dining: { room: 'kitchen', rect: R(-5, -5, -0.4, 0.6) }, study: { room: 'bed4' }, dressing: { room: 'bed1' } },
  rooms: [
    { id: 'hall', name: 'Entrance Hall', level: 0, rects: [R(-0.6, 0.6, 2.4, 5)], floor: PARQUET, wall: WHITE, hole: well(S1), eye: [0.4, 2.8] },
    { id: 'living', name: 'Living Room', level: 0, rects: [R(-5, 0.6, -0.6, 5)], floor: OAK, wall: '#ece5d8' },
    { id: 'cloak', name: 'Cloakroom', level: 0, rects: [R(2.4, 3.2, 5, 5)], floor: TILE, wall: WHITE },
    { id: 'utility', name: 'Utility Room', level: 0, rects: [R(2.4, -0.4, 5, 3.2)], floor: CONCRETE, wall: WHITE },
    { id: 'kitchen', name: 'Kitchen-Diner', level: 0, rects: [R(-5, -5, 2.4, 0.6), R(2.4, -5, 5, -0.4)], floor: PALE_OAK, wall: WHITE },
    { id: 'landing', name: 'Landing', level: 1, rects: [R(-1.4, -1, 0.4, 0), R(0.4, -1, 2.4, 5)], floor: CARPET, wall: WHITE, hole: well(S1), eye: [0.9, 1.2] },
    { id: 'bed1', name: 'Main Bedroom', level: 1, rects: [R(-2.6, 0, 0.4, 1.8), R(-5, 1.8, 0.4, 5)], floor: CARPET, wall: '#e3d9c6' },
    { id: 'ensuite', name: 'En-suite Shower Room', level: 1, rects: [R(-5, 0, -2.6, 1.8)], floor: TILE, wall: WHITE },
    { id: 'bed2', name: 'Bedroom 2', level: 1, rects: [R(-5, -5, -1.4, 0)], floor: CARPET, wall: '#dfe6e6' },
    { id: 'bath', name: 'Family Bathroom', level: 1, rects: [R(-1.4, -5, 1.2, -1)], floor: TILE, wall: WHITE },
    { id: 'bed3', name: 'Bedroom 3', level: 1, rects: [R(1.2, -5, 5, -1), R(2.4, -1, 5, 1)], floor: CARPET, wall: '#e6e2d3' },
    { id: 'bed4', name: 'Bedroom 4', level: 1, rects: [R(2.4, 1, 5, 5)], floor: CARPET, wall: '#efe4dc' },
  ],
  openings: [
    // ground
    front(0),
    door(0, 'x', -0.6, 3.3, 4.15, -1), // living room
    arch('z', 0.6, -0.3, 1.1), // hall → kitchen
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
  ],
};

// ---------------------------------------------------------------- open plan

/**
 *  Ground floor                       First floor
 *  ┌─────────────────┬──────┐        ┌────────┬──────┬──────────┐
 *  │                 │ Util.│        │ Bed 2  │ Bath │  Bed 3   │
 *  │  Open-plan      ├──────┤        │        │      │          │
 *  │  living         │ Cloak│        ├─────┬──┴──────┴────┬     │
 *  │                 ├──────┤        │ En. │   Landing    └─────┤
 *  │          ┌──────┤     ░│        ├─────┴──┐ ┌──────┐      ░░│
 *  │          │Study │ Hall░│        │  Bed 1   │Dress.│      ░░│
 *  └──────────┴──────┴─▮────┘        └──────────┴──────┴────────┘
 */
const S2: StairDef = { x0: 4, x1: 5, zBottom: 3.7, zTop: 0.2, steps: 14, open: -1 };
const open: Layout = {
  id: 'open',
  name: 'Open Plan',
  about: 'One large space for cooking, eating and sitting, with a study and three bedrooms.',
  stairs: S2,
  arriveYaw: 0.45,
  zones: {
    kitchen: { room: 'kitchen', rect: R(-5, -5, 2.4, 0.6) },
    dining: { room: 'kitchen', rect: R(-5, -5, -0.4, 0.4) },
    living: { room: 'kitchen', rect: R(-5, 0.2, -0.6, 5) },
    bed4: { room: 'study' },
  },
  rooms: [
    { id: 'hall', name: 'Entrance Hall', level: 0, rects: [R(2.4, 0, 5, 5)], floor: PARQUET, wall: WHITE, hole: well(S2), eye: [3.2, 2.6] },
    { id: 'kitchen', name: 'Open-plan Living', level: 0, rects: [R(-5, -5, 2.4, 1.4), R(-5, 1.4, -0.6, 5)], floor: PALE_OAK, wall: WHITE },
    { id: 'study', name: 'Study', level: 0, rects: [R(-0.6, 1.4, 2.4, 5)], floor: OAK, wall: '#dcdfd6' },
    { id: 'cloak', name: 'Cloakroom', level: 0, rects: [R(2.4, -1.8, 5, 0)], floor: TILE, wall: WHITE },
    { id: 'utility', name: 'Utility Room', level: 0, rects: [R(2.4, -5, 5, -1.8)], floor: CONCRETE, wall: WHITE },
    { id: 'landing', name: 'Landing', level: 1, rects: [R(-2.6, -1, 2.8, 0.2), R(2.8, -1, 5, 5)], floor: CARPET, wall: WHITE, hole: well(S2), eye: [3.4, 1.2] },
    { id: 'bed1', name: 'Main Bedroom', level: 1, rects: [R(-5, 1.2, 0.6, 5), R(-2.6, 0.2, 0.6, 1.2)], floor: CARPET, wall: '#e3d9c6' },
    { id: 'ensuite', name: 'En-suite Shower Room', level: 1, rects: [R(-5, -1, -2.6, 1.2)], floor: TILE, wall: WHITE },
    { id: 'dressing', name: 'Dressing Room', level: 1, rects: [R(0.6, 0.2, 2.8, 5)], floor: CARPET, wall: '#e3d9c6', like: 'bed1' },
    { id: 'bed2', name: 'Bedroom 2', level: 1, rects: [R(-5, -5, -1.6, -1)], floor: CARPET, wall: '#dfe6e6' },
    { id: 'bath', name: 'Family Bathroom', level: 1, rects: [R(-1.6, -5, 1, -1)], floor: TILE, wall: WHITE },
    { id: 'bed3', name: 'Bedroom 3', level: 1, rects: [R(1, -5, 5, -1)], floor: CARPET, wall: '#e6e2d3' },
  ],
  openings: [
    // ground
    front(2.95),
    arch('x', 2.4, 0.15, 1.25), // hall → open plan
    door(0, 'x', 2.4, 2.7, 3.55, -1), // study
    door(0, 'z', 0, 2.55, 3.3, -1), // cloakroom
    door(0, 'x', 2.4, -2.8, -1.95, 1), // utility
    win(0, 'z', -5, -4.4, -2.6), // dining
    win(0, 'z', -5, -1.8, 1.2, 0.03, 2.2), // garden doors
    win(0, 'x', -5, -3.4, -1.6),
    win(0, 'x', -5, 1.9, 3.7),
    win(0, 'z', 5, -4.2, -1.6, 0.6, 2.2), // living bay
    win(0, 'z', 5, 0, 1.6), // study
    win(0, 'x', 5, -1.2, -0.6, 1.35, 2.1), // cloakroom
    win(0, 'x', 5, -3.9, -2.8, 1.05, 2.2), // utility
    win(0, 'z', 5, 4.1, 4.6, 0.6, 2.1), // hall
    // first floor
    door(1, 'z', 0.2, -2.45, -1.65, 1), // main bedroom
    door(1, 'z', 1.2, -3.6, -2.85, -1), // en-suite
    door(1, 'x', 0.6, 1.3, 2.1, 1), // dressing room
    door(1, 'z', -1, -2.5, -1.75, -1), // bedroom 2
    door(1, 'z', -1, -0.7, 0.1, -1), // bathroom
    door(1, 'z', -1, 2.9, 3.7, -1), // bedroom 3
    win(1, 'z', 5, -4.2, -1.6),
    win(1, 'x', -5, 2.4, 3.8),
    win(1, 'x', -5, -0.3, 0.4, 1.35, 2.1), // en-suite
    win(1, 'z', 5, 1.2, 2.2), // dressing room
    win(1, 'z', -5, -4.2, -2.4),
    win(1, 'x', -5, -3.6, -2.4),
    win(1, 'z', -5, -0.8, 0.2, 1.2, 2.1), // bathroom
    win(1, 'z', -5, 2.1, 3.9),
    win(1, 'x', 5, -3.6, -2.3),
    win(1, 'z', 5, 3.3, 4.5, 1, 2.1), // landing
    win(1, 'x', 5, 1.2, 2.6, 1, 2.1), // over the stairs
  ],
};

// ---------------------------------------------------------------- central hall

/**
 *  Ground floor                       First floor
 *  ┌───────┬──────┬─────────┐        ┌─────────┬──────┬─────────┐
 *  │ Study │ Util.│ Kitchen │        │  Bed 2  │ Bath │  Bed 3  │
 *  │       ├──────┤         │        │         ├──────┤         │
 *  ├───────┴┬─────┴┐        │        ├────┬────┤ Land.├─────────┤
 *  │ Living │     ░├────────┤        │ En.│    │    ░░│         │
 *  │  room  │ Hall░│ Dining │        ├────┘    │    ░░│  Bed 4  │
 *  │        │     ░│  room  │        │  Bed 1  │      │         │
 *  └────────┴──▮───┴────────┘        └─────────┴──────┴─────────┘
 */
const S3: StairDef = { x0: 0.8, x1: 1.8, zBottom: 3.4, zTop: -0.1, steps: 14, open: -1 };
const central: Layout = {
  id: 'central',
  name: 'Central Hall',
  about: 'Rooms on both sides of a central hall, with a separate dining room and a study.',
  stairs: S3,
  arriveYaw: 0.12,
  zones: { dressing: { room: 'bed1' } },
  rooms: [
    { id: 'hall', name: 'Entrance Hall', level: 0, rects: [R(-1.2, -1.2, 1.8, 5)], floor: PARQUET, wall: WHITE, hole: well(S3), eye: [-0.2, 2] },
    { id: 'living', name: 'Living Room', level: 0, rects: [R(-5, -1.2, -1.2, 5)], floor: OAK, wall: '#ece5d8' },
    { id: 'study', name: 'Study', level: 0, rects: [R(-5, -5, -2, -1.2)], floor: OAK, wall: '#dcdfd6' },
    { id: 'cloak', name: 'Cloakroom', level: 0, rects: [R(-2, -2.7, 0.4, -1.2)], floor: TILE, wall: WHITE, eye: [-0.8, -1.95] },
    { id: 'utility', name: 'Utility Room', level: 0, rects: [R(-2, -5, 0.4, -2.7)], floor: CONCRETE, wall: WHITE },
    { id: 'kitchen', name: 'Kitchen', level: 0, rects: [R(0.4, -5, 5, -1.2), R(1.8, -1.2, 5, 1)], floor: PALE_OAK, wall: WHITE },
    { id: 'dining', name: 'Dining Room', level: 0, rects: [R(1.8, 1, 5, 5)], floor: OAK, wall: '#dfe0d4', like: 'kitchen' },
    { id: 'landing', name: 'Landing', level: 1, rects: [R(-0.4, -2.4, 1.8, 5)], floor: CARPET, wall: WHITE, hole: well(S3), eye: [0.2, 1.2] },
    { id: 'bed1', name: 'Main Bedroom', level: 1, rects: [R(-5, 0.6, -0.4, 5), R(-2.4, -1.2, -0.4, 0.6)], floor: CARPET, wall: '#e3d9c6' },
    { id: 'ensuite', name: 'En-suite Shower Room', level: 1, rects: [R(-5, -1.2, -2.4, 0.6)], floor: TILE, wall: WHITE },
    { id: 'bed2', name: 'Bedroom 2', level: 1, rects: [R(-5, -5, -0.4, -1.2)], floor: CARPET, wall: '#dfe6e6' },
    { id: 'bath', name: 'Family Bathroom', level: 1, rects: [R(-0.4, -5, 1.8, -2.4)], floor: TILE, wall: WHITE },
    { id: 'bed3', name: 'Bedroom 3', level: 1, rects: [R(1.8, -5, 5, 0)], floor: CARPET, wall: '#e6e2d3' },
    { id: 'bed4', name: 'Bedroom 4', level: 1, rects: [R(1.8, 0, 5, 5)], floor: CARPET, wall: '#efe4dc' },
  ],
  openings: [
    // ground
    front(-0.3),
    door(0, 'x', -1.2, 3.2, 4.05, -1), // living room
    door(0, 'x', 1.8, 3.8, 4.65, 1), // dining room
    arch('z', -1.2, 0.55, 1.65), // hall → kitchen
    door(0, 'z', -1.2, -1.05, -0.3, -1), // cloakroom
    door(0, 'z', -1.2, -3, -2.15, -1), // study, from the living room
    door(0, 'x', 0.4, -3.7, -2.85, -1), // utility
    arch('z', 1, 2.6, 4.2), // kitchen → dining room
    win(0, 'z', 5, -4.2, -2, 0.6, 2.2), // living room
    win(0, 'x', -5, 1.8, 3.4),
    win(0, 'z', -5, -4.3, -2.7), // study
    win(0, 'x', -5, -3.8, -2.4),
    win(0, 'z', -5, -1.2, -0.4, 1.05, 2.2), // utility
    win(0, 'z', -5, 1.1, 2.7, 0.03, 2.2), // garden doors
    win(0, 'z', -5, 3.3, 4.5, 1.05, 2.2), // over the sink
    win(0, 'x', 5, -3.2, -1.6, 1.05, 2.2),
    win(0, 'z', 5, 2.5, 4.3, 0.6, 2.2), // dining room
    win(0, 'x', 5, 2.2, 3.6),
    win(0, 'z', 5, -0.75, -0.42, 0.3, 2.1), // hall side lights
    win(0, 'z', 5, 0.82, 1.15, 0.3, 2.1),
    // first floor
    door(1, 'x', -0.4, -0.95, -0.15, -1), // main bedroom
    door(1, 'x', -2.4, -0.5, 0.25, -1), // en-suite
    door(1, 'x', -0.4, -2.2, -1.4, -1), // bedroom 2
    door(1, 'z', -2.4, 0.3, 1.1, -1), // bathroom
    door(1, 'x', 1.8, -1.4, -0.6, 1), // bedroom 3
    door(1, 'x', 1.8, 3.8, 4.6, 1), // bedroom 4
    win(1, 'z', 5, -4.1, -1.7),
    win(1, 'x', -5, 2.2, 3.6),
    win(1, 'x', -5, -0.7, 0, 1.35, 2.1), // en-suite
    win(1, 'z', -5, -4.1, -2.3),
    win(1, 'x', -5, -3.7, -2.5),
    win(1, 'z', -5, 0.3, 1.2, 1.2, 2.1), // bathroom
    win(1, 'z', -5, 2.5, 4.3),
    win(1, 'x', 5, -2.8, -1.4),
    win(1, 'z', 5, 2.5, 4.3),
    win(1, 'x', 5, 1.8, 3),
    win(1, 'z', 5, 0, 1.2, 1, 2.1), // landing
  ],
};

// ---------------------------------------------------------------- side hall

/**
 *  Ground floor                       First floor
 *  ┌──────┬─────────────────┐        ┌──────┬────────┬──────────┐
 *  │ Util.│                 │        │ Bath │ Bed 2  │  Bed 3   │
 *  │      │  Kitchen-Diner  │        │      │        │          │
 *  ├──────┤                 │        ├──────┴────────┴─────┬    │
 *  │ Cloak│                 │        │     Landing         │    │
 *  ├──────┼─────────────────┤        │░░ ┌─────────────┬───┴────┤
 *  │░     │   Living room   │        │░░ │ Bed 1  ┌────┤ Bed 4  │
 *  │░ Hall│                 │        │   │        │ En.│        │
 *  └────▮─┴─────────────────┘        └───┴────────┴────┴────────┘
 */
const S4: StairDef = { x0: -5, x1: -4, zBottom: 3.7, zTop: 0.2, steps: 14, open: 1 };
const side: Layout = {
  id: 'side',
  name: 'Side Hall',
  about: 'The stairs run up one side, leaving two wide rooms downstairs and four bedrooms.',
  stairs: S4,
  arriveYaw: -0.35,
  zones: { dining: { room: 'kitchen', rect: R(-2.2, -5, 1.6, 1) }, study: { room: 'bed4' }, dressing: { room: 'bed1' } },
  rooms: [
    { id: 'hall', name: 'Entrance Hall', level: 0, rects: [R(-5, -0.2, -2.2, 5)], floor: PARQUET, wall: WHITE, hole: well(S4), eye: [-3.1, 2.6] },
    { id: 'living', name: 'Living Room', level: 0, rects: [R(-2.2, 1, 5, 5)], floor: OAK, wall: '#ece5d8' },
    { id: 'cloak', name: 'Cloakroom', level: 0, rects: [R(-5, -2, -2.2, -0.2)], floor: TILE, wall: WHITE },
    { id: 'utility', name: 'Utility Room', level: 0, rects: [R(-5, -5, -2.2, -2)], floor: CONCRETE, wall: WHITE },
    { id: 'kitchen', name: 'Kitchen-Diner', level: 0, rects: [R(-2.2, -5, 5, 1)], floor: PALE_OAK, wall: WHITE },
    { id: 'landing', name: 'Landing', level: 1, rects: [R(-5, -1, -2.6, 5), R(-2.6, -1, 3.2, 0.2)], floor: CARPET, wall: WHITE, hole: well(S4), eye: [-3.3, 1.2] },
    { id: 'bed1', name: 'Main Bedroom', level: 1, rects: [R(-2.6, 0.2, 0.2, 5), R(0.2, 0.2, 2.2, 3)], floor: CARPET, wall: '#e3d9c6' },
    { id: 'ensuite', name: 'En-suite Shower Room', level: 1, rects: [R(0.2, 3, 2.2, 5)], floor: TILE, wall: WHITE },
    { id: 'bed2', name: 'Bedroom 2', level: 1, rects: [R(-2.6, -5, 1.2, -1)], floor: CARPET, wall: '#dfe6e6' },
    { id: 'bath', name: 'Family Bathroom', level: 1, rects: [R(-5, -5, -2.6, -1)], floor: TILE, wall: WHITE },
    { id: 'bed3', name: 'Bedroom 3', level: 1, rects: [R(1.2, -5, 5, -1), R(3.2, -1, 5, 0.2)], floor: CARPET, wall: '#e6e2d3' },
    { id: 'bed4', name: 'Bedroom 4', level: 1, rects: [R(2.2, 0.2, 5, 5)], floor: CARPET, wall: '#efe4dc' },
  ],
  openings: [
    // ground
    front(-3.4),
    door(0, 'x', -2.2, 3.4, 4.25, 1), // living room
    arch('x', -2.2, -0.05, 0.85), // hall → kitchen
    door(0, 'z', -0.2, -3.3, -2.55, -1), // cloakroom
    door(0, 'x', -2.2, -3.2, -2.35, -1), // utility
    arch('z', 1, 0.6, 2.4), // kitchen → living room
    win(0, 'z', 5, -1.4, 0.8, 0.6, 2.2), // living room
    win(0, 'z', 5, 2, 4.2, 0.6, 2.2),
    win(0, 'x', 5, 2.2, 3.8),
    win(0, 'z', -5, -1.4, 0.4), // dining
    win(0, 'z', -5, 1, 3.4, 0.03, 2.2), // garden doors
    win(0, 'x', 5, -3.4, -1.8, 1.05, 2.2),
    win(0, 'z', -5, -4.2, -3.1, 1.05, 2.2), // utility
    win(0, 'x', -5, -1.4, -0.8, 1.35, 2.1), // cloakroom
    win(0, 'z', 5, -4.6, -4.1, 0.6, 2.1), // hall
    // first floor
    door(1, 'z', 0.2, -2.5, -1.7, 1), // main bedroom
    door(1, 'x', 0.2, 3.15, 3.85, 1), // en-suite
    door(1, 'z', -1, -2.4, -1.6, -1), // bedroom 2
    door(1, 'z', -1, -3.6, -2.8, -1), // bathroom
    door(1, 'z', -1, 2.2, 3, -1), // bedroom 3
    door(1, 'z', 0.2, 2.35, 3.1, 1), // bedroom 4
    win(1, 'z', 5, -2.2, -0.2),
    win(1, 'z', 5, 0.9, 1.5, 1.35, 2.1), // en-suite
    win(1, 'z', 5, 2.8, 4.4),
    win(1, 'x', 5, 1.8, 3.2),
    win(1, 'z', -5, -1.6, 0.2),
    win(1, 'z', -5, 2.2, 4),
    win(1, 'x', 5, -3.4, -2.1),
    win(1, 'z', -5, -4.3, -3.4, 1.2, 2.1), // bathroom
    win(1, 'x', -5, -3.4, -2.6, 1.2, 2.1),
    win(1, 'z', 5, -4.5, -3.3, 1, 2.1), // landing
    win(1, 'x', -5, 1.2, 2.6, 1, 2.1), // over the stairs
  ],
};

export const LAYOUTS: Layout[] = [classic, open, central, side];
export const layoutById = (id: string | undefined): Layout => LAYOUTS.find((l) => l.id === id) ?? classic;
