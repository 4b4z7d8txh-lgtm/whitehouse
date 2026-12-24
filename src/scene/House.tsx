import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { faceGeometry, type Part } from '../lib/geometry';
import { bumpForTexture } from '../lib/paint';
import {
  CEIL,
  FACES,
  LEVEL_H,
  OPENINGS,
  OUTER,
  PLAN,
  ROOMS,
  STAIRS,
  holesIn,
  isPassage,
  openingsOn,
  roomAt,
  wallHeight,
  type Face,
  type Rect,
  type RoomDef,
} from './plan';
import { Fittings } from './Fittings';
import { at, frameOf, type Frame } from './frames';
import { Garden } from './Garden';
import { brass, glass } from './materials';
import { ARCHITRAVE, BOLECTION, CAP, flip, framed, glazing, GRIP, nose, SKIRTING, strip } from './mouldings';
import { Paintable } from './Paintable';

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const TRIM = { kind: 'solid' as const, color: '#f1ede5', bump: 'none' as const, finish: 'satin' as const };

/** Told when the rooms of a layout have been built. */
export const onBuilt = { call: null as null | (() => void) };

export function House() {
  useEffect(() => onBuilt.call?.(), []);
  return (
    <group>
      {ROOMS.map((r) => (
        <RoomShell key={r.id} room={r} />
      ))}
      <Skirting level={0} />
      <Skirting level={1} />
      <Openings />
      <Stairs />
      <Fittings />
      <Slab />
      <Garden />
    </group>
  );
}

// ---------------------------------------------------------------- rooms

function subtract(r: Rect, h?: Rect): Rect[] {
  if (!h || h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
  const out: Rect[] = [];
  if (h.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: h.z0 });
  if (h.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: h.z1, z1: r.z1 });
  const z0 = Math.max(r.z0, h.z0);
  const z1 = Math.min(r.z1, h.z1);
  if (h.x0 > r.x0) out.push({ x0: r.x0, x1: h.x0, z0, z1 });
  if (h.x1 < r.x1) out.push({ x0: h.x1, x1: r.x1, z0, z1 });
  return out;
}

/** Turn a face into a part: local x along the wall, y up, +z into the room. */
function facePart(f: Face, height: number, base: number): Part {
  const mid = (f.s0 + f.s1) / 2;
  const L = f.s1 - f.s0;
  const theta = f.axis === 'x' ? (f.n * Math.PI) / 2 : f.n > 0 ? 0 : Math.PI;
  return {
    geometry: faceGeometry(L, height, holesIn(PLAN, f)),
    position: f.axis === 'x' ? [f.c, base, mid] : [mid, base, f.c],
    rotation: [0, theta, 0],
  };
}

function RoomShell({ room }: { room: RoomDef }) {
  const base = room.level * LEVEL_H;
  const faces = FACES.filter((f) => f.room === room.id);
  const floorRects = room.level === 1 ? room.rects.flatMap((r) => subtract(r, room.hole)) : room.rects;
  const ceilRects = room.level === 0 ? room.rects.flatMap((r) => subtract(r, room.hole)) : room.rects;
  const plane = (r: Rect, y: number, up: boolean): Part => ({
    geometry: new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0),
    position: [(r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2],
    rotation: [up ? -Math.PI / 2 : Math.PI / 2, 0, 0],
  });
  return (
    <>
      <Paintable
        spec={{ id: `${room.id}-walls`, label: `${room.name} Walls`, kind: 'plaster', color: room.wall, bump: 'trowel', finish: 'matte' }}
        build={() => faces.map((f) => facePart(f, wallHeight(room), base))}
      />
      <Paintable
        spec={{
          id: `${room.id}-floor`,
          label: `${room.name} Floor`,
          kind: room.floor.kind,
          color: room.floor.color,
          bump: bumpForTexture(room.floor.kind, room.floor.color),
          finish: room.floor.finish,
        }}
        build={() => floorRects.map((r) => plane(r, base, true))}
        castShadow={false}
      />
      <Paintable
        spec={{ id: `${room.id}-ceiling`, label: `${room.name} Ceiling`, kind: 'solid', color: '#f3f0ea', bump: 'plaster', finish: 'matte' }}
        build={() => ceilRects.map((r) => plane(r, base + CEIL, false))}
      />
    </>
  );
}

/** The thickness between the storeys. Never seen, but it keeps the sun from slipping past the edge of a ceiling. */
function Slab() {
  const { x0, x1, zTop, zBottom } = STAIRS;
  const y = (CEIL + LEVEL_H) / 2;
  const h = LEVEL_H - CEIL - 0.04;
  const E = 5 + OUTER;
  const well: Rect = { x0, x1, z0: zTop, z1: zBottom };
  return (
    <>
      {subtract({ x0: -E, x1: E, z0: -E, z1: E }, well).map((r, i) => (
        <mesh key={i} position={[(r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2]} castShadow raycast={() => null}>
          <boxGeometry args={[r.x1 - r.x0, h, r.z1 - r.z0]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

function Skirting({ level }: { level: 0 | 1 }) {
  const build = (): Part[] => {
    const parts: Part[] = [];
    const H = 0.12;
    const D = 0.016;
    for (const f of FACES) {
      if (f.level !== level) continue;
      // split the face's run around doorways
      const cuts = openingsOn(f)
        .filter(isPassage)
        .map((o) => [o.from - 0.07, o.to + 0.07] as const)
        .sort((a, b) => a[0] - b[0]);
      let s = f.s0;
      const segs: [number, number][] = [];
      for (const [a, b] of cuts) {
        if (a > s) segs.push([s, Math.min(a, f.s1)]);
        s = Math.max(s, b);
      }
      if (s < f.s1) segs.push([s, f.s1]);
      const y = level * LEVEL_H + H / 2;
      const off = f.c + f.n * (D / 2);
      for (const [a, b] of segs) {
        if (b - a < 0.03) continue;
        const mid = (a + b) / 2;
        // laid on its side, facing into the room
        const mould = strip(SKIRTING, b - a).translate(0, -(b - a) / 2, 0).rotateZ(Math.PI / 2).translate(0, -H / 2, D / 2);
        const turn = f.axis === 'x' ? (f.n * Math.PI) / 2 : f.n > 0 ? 0 : Math.PI;
        const beads = [{ face: (f.axis === 'x' ? 0 : 4) + (f.n > 0 ? 0 : 1), geometry: mould.rotateY(turn) }];
        parts.push(
          f.axis === 'x'
            ? { geometry: box(D, H, b - a), position: [off, y, mid], beads }
            : { geometry: box(b - a, H, D), position: [mid, y, off], beads },
        );
      }
    }
    return parts;
  };
  return (
    <Paintable
      spec={{ id: `skirting-${level}`, label: level ? 'Skirting Boards (upstairs)' : 'Skirting Boards (downstairs)', ...TRIM }}
      build={build}
    />
  );
}

// ---------------------------------------------------------------- doors & windows

/** A moulding on the front or back of a box `d` deep. */
const onFace = (g: THREE.BufferGeometry, d: number, front: boolean) => {
  g.translate(0, 0, d / 2);
  return [{ face: front ? 4 : 5, geometry: front ? g : flip(g) }];
};

function lining(fr: Frame): Part[] {
  const { w, zIn, zOut, o } = fr;
  const D = Math.abs(zOut - zIn);
  const zc = (zIn + zOut) / 2;
  const h = o.y1 - o.y0;
  const parts: Part[] = [
    at(fr, box(0.03, h, D + 0.01), -w / 2 + 0.015, o.y0 + h / 2, zc),
    at(fr, box(0.03, h, D + 0.01), w / 2 - 0.015, o.y0 + h / 2, zc),
    at(fr, box(w, 0.03, D + 0.01), 0, o.y1 - 0.015, zc),
  ];
  if (o.kind === 'window') parts.push(at(fr, box(w, 0.03, D + 0.01), 0, o.y0 + 0.015, zc));
  return parts;
}

function architraves(fr: Frame, face: number, sign: number): Part[] {
  const { w, o } = fr;
  const z = face + sign * 0.009;
  const y1 = o.y1;
  const h = y1 - o.y0;
  const front = sign > 0;
  // seen from the room, the post on the right of the opening, and its mirror image on the left
  const right = () => strip(ARCHITRAVE, h, 0, 1).translate(-0.035, -(h + 0.07) / 2, 0);
  const left = () => strip(ARCHITRAVE, h, -1, 0).translate(-0.035, 0, 0).rotateZ(Math.PI).translate(0, (h + 0.07) / 2 - 0.07, 0);
  const top = strip(ARCHITRAVE, w, -1, 1).translate(-0.035, -w / 2, 0).rotateZ(Math.PI / 2);
  const parts: Part[] = [
    at(fr, box(0.07, h + 0.07, 0.018), -w / 2 - 0.035, (o.y0 + y1 + 0.07) / 2, z, 0, onFace(front ? left() : right(), 0.018, front)),
    at(fr, box(0.07, h + 0.07, 0.018), w / 2 + 0.035, (o.y0 + y1 + 0.07) / 2, z, 0, onFace(front ? right() : left(), 0.018, front)),
    at(fr, box(w + 0.14, 0.07, 0.018), 0, y1 + 0.035, z, 0, onFace(top, 0.018, front)),
  ];
  return parts;
}

function windowFrame(fr: Frame): Part[] {
  const { w, o, zIn, zOut } = fr;
  const h = o.y1 - o.y0;
  const zf = zIn + (zOut - zIn) * 0.45;
  const front = zIn > zOut;
  /** Rounded shoulders on the room side of a bar: upright, or lying across. */
  const post = (bw: number, l: number, d: number) => onFace(strip(glazing(bw, d / 2 - 0.002), l, 0, 0, 0.7).translate(-bw / 2, -l / 2, 0), d, front);
  const rail = (l: number, bw: number, d: number) => onFace(strip(glazing(bw, d / 2 - 0.002), l, 0, 0, 0.7).translate(-bw / 2, -l / 2, 0).rotateZ(Math.PI / 2), d, front);
  const parts: Part[] = [
    at(fr, box(0.06, h, 0.07), -w / 2 + 0.06, o.y0 + h / 2, zf, 0, post(0.06, h, 0.07)),
    at(fr, box(0.06, h, 0.07), w / 2 - 0.06, o.y0 + h / 2, zf, 0, post(0.06, h, 0.07)),
    at(fr, box(w - 0.12, 0.06, 0.07), 0, o.y1 - 0.06, zf, 0, rail(w - 0.12, 0.06, 0.07)),
    at(fr, box(w - 0.12, 0.08, 0.07), 0, o.y0 + 0.07, zf, 0, rail(w - 0.12, 0.08, 0.07)),
  ];
  const panes = Math.max(1, Math.round(w / 0.85));
  for (let i = 1; i < panes; i++) parts.push(at(fr, box(0.05, h - 0.1, 0.06), -w / 2 + (w * i) / panes, o.y0 + h / 2, zf, 0, post(0.05, h - 0.1, 0.06)));
  if (h > 1.3) parts.push(at(fr, box(w - 0.12, 0.05, 0.06), 0, o.y1 - 0.45, zf, 0, rail(w - 0.12, 0.05, 0.06)));
  // an inside sill under taller windows
  if (o.y0 > 0.2) {
    const s = Math.sign(zIn - zOut);
    const bull = strip(nose(0.03, 0.011), w + 0.14).translate(-0.015, -(w + 0.14) / 2, 0).rotateZ(Math.PI / 2);
    parts.push(at(fr, box(w + 0.14, 0.03, 0.12), 0, o.y0 - 0.015, zIn + s * 0.05, 0, onFace(bull, 0.12, front)));
  }
  return parts;
}

function doorLeaf(fr: Frame, thick = 0.04): Part[] {
  const { w, o, zIn, zOut } = fr;
  const lw = w - 0.06;
  const lh = o.y1 - 0.03;
  // which local-z side the leaf opens into, and its face plane there
  const swingWorld = o.swing ?? 1;
  const sl = o.axis === 'z' ? swingWorld : -swingWorld;
  const hz = (sl > 0 ? Math.max(zIn, zOut) : Math.min(zIn, zOut)) + sl * (thick / 2 + 0.005);
  const phi = -sl * (Math.PI / 2 + 0.06);
  const mk = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
    g.translate(x, y, z);
    return g;
  };
  const parts: Part[] = [{ geometry: mk(box(lw, lh, thick), lw / 2, lh / 2, 0) }];
  for (const side of [-1, 1])
    for (const [ph, y] of [
      [lh * 0.42, lh * 0.7],
      [lh * 0.36, lh * 0.26],
    ]) {
      const mould = framed(BOLECTION, lw - 0.26, ph);
      if (side < 0) flip(mould);
      parts.push({
        geometry: mk(box(lw - 0.26, ph, 0.01), lw / 2, y, side * (thick / 2 + 0.004)),
        beads: [{ face: side > 0 ? 4 : 5, geometry: mk(mould, lw / 2, y, (side * thick) / 2) }],
      });
    }
  return parts.map((p) => at(fr, p.geometry, -w / 2 + 0.03, 0, hz, phi, p.beads));
}

function Openings() {
  const frames = useMemo(() => OPENINGS.map(frameOf), []);
  const panes = useMemo(() => {
    return frames
      .filter((f) => f.o.kind === 'window')
      .map((fr) => {
        const { w, o, zIn, zOut } = fr;
        const zf = zIn + (zOut - zIn) * 0.45;
        const p = at(fr, new THREE.PlaneGeometry(w - 0.1, o.y1 - o.y0 - 0.1), 0, (o.y0 + o.y1) / 2, zf);
        return p;
      });
  }, [frames]);
  const front = frames.find((f) => f.o.kind === 'front')!;
  return (
    <>
      <Paintable
        spec={{ id: 'door-frames', label: 'Door Frames', ...TRIM }}
        build={() =>
          frames
            .filter((f) => f.o.kind !== 'window')
            .flatMap((f) => [
              ...lining(f),
              ...architraves(f, f.zIn, Math.sign(f.zIn - f.zOut)),
              ...(f.exterior ? [] : architraves(f, f.zOut, Math.sign(f.zOut - f.zIn))),
            ])
        }
      />
      <Paintable
        spec={{ id: 'doors', label: 'Internal Doors', ...TRIM, color: '#ebe6dc' }}
        build={() => frames.filter((f) => f.o.kind === 'door').flatMap((f) => doorLeaf(f))}
      />
      <Paintable spec={{ id: 'front-door', label: 'Front Door', ...TRIM, color: '#3f4c4f', finish: 'gloss' }} build={() => doorLeaf(front, 0.055)} />
      <Paintable
        spec={{ id: 'window-frames', label: 'Window Frames', ...TRIM }}
        build={() => frames.filter((f) => f.o.kind === 'window').flatMap((f) => [...lining(f), ...windowFrame(f)])}
      />
      {panes.map((p, i) => (
        <mesh
          key={i}
          geometry={p.geometry}
          position={p.position}
          rotation={p.rotation}
          material={glass()}
          raycast={() => null}
          renderOrder={2}
        />
      ))}
      <FrontDoorFurniture fr={front} brass={brass()} />
    </>
  );
}

function FrontDoorFurniture({ fr, brass }: { fr: Frame; brass: THREE.Material }) {
  // a knob and letter plate on the open front door
  const parts = useMemo(() => {
    const { w } = fr;
    const lw = w - 0.06;
    const sl = fr.o.axis === 'z' ? (fr.o.swing ?? 1) : -(fr.o.swing ?? 1);
    const hz = (sl > 0 ? Math.max(fr.zIn, fr.zOut) : Math.min(fr.zIn, fr.zOut)) + sl * 0.033;
    const phi = -sl * (Math.PI / 2 + 0.06);
    const g1 = new THREE.CylinderGeometry(0.03, 0.03, 0.11, 20).rotateX(Math.PI / 2).translate(lw - 0.08, 1.02, 0);
    const g2 = new THREE.BoxGeometry(0.26, 0.06, 0.07).translate(lw / 2, 0.95, 0);
    return [g1, g2].map((g) => at(fr, g, -w / 2 + 0.03, 0, hz, phi));
  }, [fr]);
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} position={p.position} rotation={p.rotation} material={brass} castShadow raycast={() => null} />
      ))}
    </>
  );
}

// ---------------------------------------------------------------- stairs

function Stairs() {
  const { x0, x1, zBottom, zTop, steps, open } = STAIRS;
  /** The side without a wall: its edge, and points a little way out from it. */
  const beside = (d: number) => (open < 0 ? x0 - d : x1 + d);
  const w = x1 - x0;
  const run = zBottom - zTop;
  const g = run / (steps - 1);
  const r = LEVEL_H / steps;
  const slope = Math.atan2(LEVEL_H, run);
  const len = Math.hypot(LEVEL_H, run);
  const cx = (x0 + x1) / 2;
  const treads = (): Part[] => {
    const parts: Part[] = [];
    for (let k = 1; k < steps; k++) {
      const h = k * r;
      const zc = zBottom - (k - 0.5) * g;
      parts.push({ geometry: box(w - 0.02, h, g), position: [cx - open * 0.01, h / 2, zc] });
      const bull = strip(nose(0.025, 0.014), w - 0.02).translate(-0.0125, -(w - 0.02) / 2, 0).rotateZ(Math.PI / 2);
      parts.push({ geometry: box(w - 0.02, 0.025, g + 0.025), position: [cx - open * 0.01, h - 0.0125, zc - 0.0125], beads: onFace(bull, g + 0.025, true) });
    }
    // stringer on the open side
    parts.push({ geometry: box(0.04, 0.32, len), position: [beside(0.02), LEVEL_H / 2 + 0.02, (zBottom + zTop) / 2], rotation: [slope, 0, 0] });
    return parts;
  };
  const rail = (): Part[] => {
    const parts: Part[] = [];
    const xr = beside(0.02);
    /** A rounded grip along the top of a rail that runs along z. */
    const grip = (l: number) => [{ face: 2, geometry: strip(GRIP, l).translate(-0.03, -l / 2, 0.025).rotateX(-Math.PI / 2) }];
    /** A turned cap on a post `h` high. */
    const cap = (h: number) => [{ face: 2, geometry: framed(CAP, 0, 0).translate(0, 0, h / 2).rotateX(-Math.PI / 2) }];
    // handrail up the stairs
    parts.push({ geometry: box(0.06, 0.05, len), position: [xr, LEVEL_H / 2 + 0.92, (zBottom + zTop) / 2], rotation: [slope, 0, 0], beads: grip(len) });
    for (let k = 1; k < steps; k++) {
      for (const f of [0.28, 0.72]) {
        const z = zBottom - (k - 1 + f) * g;
        const yb = k * r;
        const yt = ((zBottom - z) / run) * LEVEL_H + 0.9;
        parts.push({ geometry: box(0.03, yt - yb, 0.03), position: [xr, (yb + yt) / 2, z] });
      }
    }
    // newel posts
    parts.push({ geometry: box(0.09, 1.15, 0.09), position: [xr, 0.575, zBottom - 0.05], beads: cap(1.15) });
    parts.push({ geometry: box(0.09, 1.1, 0.09), position: [xr, LEVEL_H + 0.55, zTop + 0.02], beads: cap(1.1) });
    parts.push({ geometry: box(0.09, 1.1, 0.09), position: [xr, LEVEL_H + 0.55, zBottom + 0.02], beads: cap(1.1) });
    // a panelled spandrel closing in the side of the stairs
    const sp = new THREE.Shape();
    // seen from the open side, the stairs fall away to the right or to the left; the panel faces the hall
    const [high, low] = open < 0 ? [0, run] : [run, 0];
    sp.moveTo(high, 0);
    sp.lineTo(low, 0);
    sp.lineTo(low, r - 0.12);
    sp.lineTo(high, LEVEL_H - 0.12);
    sp.lineTo(high, 0);
    parts.push({ geometry: new THREE.ShapeGeometry(sp), position: [beside(0.006), 0, open < 0 ? zTop : zBottom], rotation: [0, (open * Math.PI) / 2, 0] });
    for (let z = zBottom - 0.6; z > zTop + 0.1; z -= 0.6) {
      const top = ((zBottom - z) / run) * LEVEL_H - 0.15;
      parts.push({ geometry: box(0.012, top, 0.03), position: [beside(0.012), top / 2, z] });
    }
    // landing rails round the stairwell
    const top = LEVEL_H + 0.92;
    parts.push({ geometry: box(0.06, 0.05, run), position: [xr, top, (zBottom + zTop) / 2], beads: grip(run) });
    parts.push({ geometry: box(w, 0.05, 0.06), position: [cx, top, zBottom + 0.02], beads: grip(w).map((d) => ({ ...d, geometry: d.geometry.rotateY(Math.PI / 2) })) });
    for (let z = zTop + 0.13; z < zBottom - 0.05; z += 0.13) parts.push({ geometry: box(0.03, 0.9, 0.03), position: [xr, LEVEL_H + 0.45, z] });
    for (let x = x0 + 0.13; x < x1 - 0.05; x += 0.13) parts.push({ geometry: box(0.03, 0.9, 0.03), position: [x, LEVEL_H + 0.45, zBottom + 0.02] });
    // slab edges seen from the stairs, a hair lower than the ceiling they meet so the two never flicker
    const edge = (LEVEL_H + CEIL) / 2 - 0.002;
    parts.push({ geometry: box(0.03, LEVEL_H - CEIL, run), position: [beside(0.015), edge, (zBottom + zTop) / 2] });
    parts.push({ geometry: box(w, LEVEL_H - CEIL, 0.03), position: [cx, edge, zBottom + 0.015] });
    if (roomAt(cx, zTop - 0.15, 0)?.id === 'hall') {
      // no wall behind the stairs: the last riser, and a panel closing off the back
      parts.push({ geometry: box(w, LEVEL_H - CEIL, 0.03), position: [cx, edge, zTop - 0.015] });
      parts.push({ geometry: box(w, CEIL, 0.02), position: [cx, CEIL / 2, zTop - 0.011] });
    }
    return parts;
  };
  return (
    <>
      <Paintable spec={{ id: 'stairs', label: 'Staircase', kind: 'timber', color: '#b08a62', bump: 'none', finish: 'satin' }} build={treads} />
      <Paintable spec={{ id: 'banisters', label: 'Banisters', ...TRIM }} build={rail} />
    </>
  );
}
