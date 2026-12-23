import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { assets } from '../lib/assets';
import { daylight } from '../lib/daylight';
import { faceGeometry, type Part } from '../lib/geometry';
import { bumpForTexture } from '../lib/paint';
import { makeGardenLayer } from '../lib/textures';
import {
  CEIL,
  FACES,
  LEVEL_H,
  OPENINGS,
  OUTER,
  ROOMS,
  STAIRS,
  T,
  isPassage,
  openingsOn,
  wallHeight,
  type Face,
  type Opening,
  type Rect,
  type RoomDef,
} from './plan';
import { Paintable } from './Paintable';

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const TRIM = { kind: 'solid' as const, color: '#f1ede5', bump: 'none' as const, finish: 'satin' as const };

export function House() {
  return (
    <group>
      {ROOMS.map((r) => (
        <RoomShell key={r.id} room={r} />
      ))}
      <Skirting level={0} />
      <Skirting level={1} />
      <Openings />
      <Stairs />
      <Exterior />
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
  const tx = Math.cos(theta);
  const tz = -Math.sin(theta);
  const sign = f.axis === 'x' ? Math.sign(tz) : Math.sign(tx);
  const holes = openingsOn(f).map((o) => {
    const a = (o.from - mid) * sign;
    const b = (o.to - mid) * sign;
    return { u0: Math.min(a, b), u1: Math.max(a, b), y0: o.y0, y1: o.y1 };
  });
  return {
    geometry: faceGeometry(L, height, holes),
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
  const wood = room.floor.kind === 'oak' || room.floor.kind === 'herringbone';
  return (
    <>
      <Paintable
        spec={{ id: `${room.id}-walls`, label: `${room.name} Walls`, kind: 'plaster', color: room.wall, bump: 'plaster', finish: 'matte', bumpScale: 1.2 }}
        build={() => faces.map((f) => facePart(f, wallHeight(room), base))}
      />
      <Paintable
        spec={{
          id: `${room.id}-floor`,
          label: `${room.name} Floor`,
          kind: room.floor.kind,
          color: room.floor.color,
          bump: bumpForTexture(room.floor.kind),
          finish: room.floor.finish,
          clearcoat: wood ? 0.2 : undefined,
          bumpScale: wood ? 0.35 : 0.8,
        }}
        build={() => floorRects.map((r) => plane(r, base, true))}
        castShadow={false}
      />
      <Paintable
        spec={{ id: `${room.id}-ceiling`, label: `${room.name} Ceiling`, kind: 'solid', color: '#f3f0ea', bump: 'plaster', finish: 'matte', bumpScale: 0.5 }}
        build={() => ceilRects.map((r) => plane(r, base + CEIL, false))}
      />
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
        parts.push(
          f.axis === 'x'
            ? { geometry: box(D, H, b - a), position: [off, y, mid] }
            : { geometry: box(b - a, H, D), position: [mid, y, off] },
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

const EXT = 5; // exterior wall lines sit at ±5

interface Frame {
  o: Opening;
  base: number;
  mid: number;
  w: number;
  /** Local z of the room-side face and the far face. */
  zIn: number;
  zOut: number;
  exterior: boolean;
}

function frameOf(o: Opening): Frame {
  const exterior = Math.abs(Math.abs(o.at) - EXT) < 0.01;
  // local z: world +z for walls along x; world -x for walls along z
  let inSign = 0;
  if (exterior) {
    const worldIn = -Math.sign(o.at);
    inSign = o.axis === 'z' ? worldIn : -worldIn;
  }
  return {
    o,
    base: o.level * LEVEL_H,
    mid: (o.from + o.to) / 2,
    w: o.to - o.from,
    zIn: exterior ? (inSign * T) / 2 : -T / 2,
    zOut: exterior ? -inSign * OUTER : T / 2,
    exterior,
  };
}

/** Place a part given in the opening's local frame (x along the wall, z across it). */
function at(fr: Frame, geometry: THREE.BufferGeometry, lx: number, ly: number, lz: number, ry = 0): Part {
  const { o, base, mid } = fr;
  if (o.axis === 'z') return { geometry, position: [mid + lx, base + ly, o.at + lz], rotation: [0, ry, 0] };
  return { geometry, position: [o.at - lz, base + ly, mid + lx], rotation: [0, ry - Math.PI / 2, 0] };
}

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
  const parts: Part[] = [
    at(fr, box(0.07, y1 + 0.07 - o.y0, 0.018), -w / 2 - 0.035, (o.y0 + y1 + 0.07) / 2, z),
    at(fr, box(0.07, y1 + 0.07 - o.y0, 0.018), w / 2 + 0.035, (o.y0 + y1 + 0.07) / 2, z),
    at(fr, box(w + 0.14, 0.07, 0.018), 0, y1 + 0.035, z),
  ];
  return parts;
}

function windowFrame(fr: Frame): Part[] {
  const { w, o, zIn, zOut } = fr;
  const h = o.y1 - o.y0;
  const zf = zIn + (zOut - zIn) * 0.45;
  const parts: Part[] = [
    at(fr, box(0.06, h, 0.07), -w / 2 + 0.06, o.y0 + h / 2, zf),
    at(fr, box(0.06, h, 0.07), w / 2 - 0.06, o.y0 + h / 2, zf),
    at(fr, box(w - 0.12, 0.06, 0.07), 0, o.y1 - 0.06, zf),
    at(fr, box(w - 0.12, 0.08, 0.07), 0, o.y0 + 0.07, zf),
  ];
  const panes = Math.max(1, Math.round(w / 0.85));
  for (let i = 1; i < panes; i++) parts.push(at(fr, box(0.05, h - 0.1, 0.06), -w / 2 + (w * i) / panes, o.y0 + h / 2, zf));
  if (h > 1.3) parts.push(at(fr, box(w - 0.12, 0.05, 0.06), 0, o.y1 - 0.45, zf));
  // an inside sill under taller windows
  if (o.y0 > 0.2) {
    const s = Math.sign(zIn - zOut);
    parts.push(at(fr, box(w + 0.14, 0.03, 0.12), 0, o.y0 - 0.015, zIn + s * 0.05));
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
  for (const side of [-1, 1]) {
    parts.push({ geometry: mk(box(lw - 0.26, lh * 0.42, 0.01), lw / 2, lh * 0.7, side * (thick / 2 + 0.004)) });
    parts.push({ geometry: mk(box(lw - 0.26, lh * 0.36, 0.01), lw / 2, lh * 0.26, side * (thick / 2 + 0.004)) });
  }
  return parts.map((p) => at(fr, p.geometry, -w / 2 + 0.03, 0, hz, phi));
}

function Openings() {
  const frames = useMemo(() => OPENINGS.map(frameOf), []);
  const glass = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.1,
        roughness: 0.04,
        metalness: 0,
        envMapIntensity: 0.6,
        depthWrite: false,
      }),
    [],
  );
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b39363', metalness: 1, roughness: 0.3 }), []);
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
          material={glass}
          raycast={() => null}
          renderOrder={2}
        />
      ))}
      <FrontDoorFurniture fr={front} brass={brass} />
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
  const { x0, x1, zBottom, zTop, steps } = STAIRS;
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
      parts.push({ geometry: box(w - 0.02, h, g), position: [cx + 0.01, h / 2, zc] });
      parts.push({ geometry: box(w - 0.02, 0.025, g + 0.025), position: [cx + 0.01, h - 0.0125, zc - 0.0125] });
    }
    // stringer on the open side
    parts.push({ geometry: box(0.04, 0.32, len), position: [x0 - 0.02, LEVEL_H / 2 + 0.02, (zBottom + zTop) / 2], rotation: [slope, 0, 0] });
    return parts;
  };
  const rail = (): Part[] => {
    const parts: Part[] = [];
    const xr = x0 - 0.02;
    // handrail up the stairs
    parts.push({ geometry: box(0.06, 0.05, len), position: [xr, LEVEL_H / 2 + 0.92, (zBottom + zTop) / 2], rotation: [slope, 0, 0] });
    for (let k = 1; k < steps; k++) {
      for (const f of [0.28, 0.72]) {
        const z = zBottom - (k - 1 + f) * g;
        const yb = k * r;
        const yt = ((zBottom - z) / run) * LEVEL_H + 0.9;
        parts.push({ geometry: box(0.03, yt - yb, 0.03), position: [xr, (yb + yt) / 2, z] });
      }
    }
    // newel posts
    parts.push({ geometry: box(0.09, 1.15, 0.09), position: [xr, 0.575, zBottom - 0.05] });
    parts.push({ geometry: box(0.09, 1.1, 0.09), position: [xr, LEVEL_H + 0.55, zTop + 0.02] });
    parts.push({ geometry: box(0.09, 1.1, 0.09), position: [xr, LEVEL_H + 0.55, zBottom + 0.02] });
    // a panelled spandrel closing in the side of the stairs
    const sp = new THREE.Shape();
    sp.moveTo(0, 0);
    sp.lineTo(run, 0);
    sp.lineTo(run, r - 0.12);
    sp.lineTo(0, LEVEL_H - 0.12);
    sp.lineTo(0, 0);
    // local x runs from the top of the stairs toward the bottom; the panel faces the hall
    parts.push({ geometry: new THREE.ShapeGeometry(sp), position: [x0 - 0.006, 0, zTop], rotation: [0, -Math.PI / 2, 0] });
    for (let z = zBottom - 0.6; z > zTop + 0.1; z -= 0.6) {
      const top = ((zBottom - z) / run) * LEVEL_H - 0.15;
      parts.push({ geometry: box(0.012, top, 0.03), position: [x0 - 0.012, top / 2, z] });
    }
    // landing rails round the stairwell
    const top = LEVEL_H + 0.92;
    parts.push({ geometry: box(0.06, 0.05, run), position: [xr, top, (zBottom + zTop) / 2] });
    parts.push({ geometry: box(w, 0.05, 0.06), position: [cx, top, zBottom + 0.02] });
    for (let z = zTop + 0.13; z < zBottom - 0.05; z += 0.13) parts.push({ geometry: box(0.03, 0.9, 0.03), position: [xr, LEVEL_H + 0.45, z] });
    for (let x = x0 + 0.13; x < x1 - 0.05; x += 0.13) parts.push({ geometry: box(0.03, 0.9, 0.03), position: [x, LEVEL_H + 0.45, zBottom + 0.02] });
    // slab edges seen from the stairs
    parts.push({ geometry: box(0.03, LEVEL_H - CEIL, run), position: [x0 - 0.015, (LEVEL_H + CEIL) / 2, (zBottom + zTop) / 2] });
    parts.push({ geometry: box(w, LEVEL_H - CEIL, 0.03), position: [cx, (LEVEL_H + CEIL) / 2, zBottom + 0.015] });
    return parts;
  };
  return (
    <>
      <Paintable spec={{ id: 'stairs', label: 'Staircase', kind: 'oak', color: '#b08a62', bump: 'wood', finish: 'satin', bumpScale: 0.4 }} build={treads} />
      <Paintable spec={{ id: 'banisters', label: 'Banisters', ...TRIM }} build={rail} />
    </>
  );
}

// ---------------------------------------------------------------- outside

const skyVert = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const skyFrag = /* glsl */ `
uniform vec3 top;
uniform vec3 bottom;
uniform float exposure;
varying vec3 vWorld;
void main() {
  float h = clamp((vWorld.y + 2.0) / 40.0, 0.0, 1.0);
  vec3 c = mix(bottom, top, pow(h, 0.6));
  gl_FragColor = vec4(c * exposure, 1.0);
}`;

const SHELL_H = 2 * LEVEL_H + 0.06;

/** The lawn, tiled every 2 m; plain green when the picture is missing. */
function lawn() {
  if (!assets.lawn) return new THREE.MeshStandardMaterial({ color: '#8f9e78', roughness: 1 });
  assets.lawn.repeat.set(90, 90);
  return new THREE.MeshStandardMaterial({ map: assets.lawn, color: new THREE.Color(2.1, 2.0, 1.7), roughness: 1, envMapIntensity: 0.4 });
}

const HEDGE = { half: 13.5, h: 2.1 };

/** Clipped hedges round the garden, and trees beyond them on every side. */
function Garden() {
  const { hedge, trees, wood } = useMemo(() => {
    const cut = (map: THREE.Texture, alphaTest: number) =>
      new THREE.MeshBasicMaterial({ map, transparent: alphaTest === 0, alphaTest, depthWrite: alphaTest > 0, side: THREE.DoubleSide });
    assets.hedge!.repeat.set(4.5, 1);
    assets.hedge!.wrapT = assets.trees!.wrapT = THREE.ClampToEdgeWrapping;
    const far = assets.hedge!.clone();
    far.repeat.set(26, 1);
    return { hedge: cut(assets.hedge!, 0.5), trees: cut(assets.trees!, 0), wood: cut(far, 0.5) };
  }, []);
  useFrame(() => {
    const k = daylight.outside;
    hedge.color.copy(daylight.foliage).multiplyScalar(k * 1.7);
    // paler with distance
    wood.color.copy(daylight.foliage).lerp(daylight.skyBottom, 0.12).multiplyScalar(k * 1.5);
    trees.color.copy(daylight.foliage).multiplyScalar(k * 1.9);
  });
  const none = () => null;
  // the tree picture spans 5 degrees below the horizon to 40 above it
  const R = 34;
  const lo = -Math.tan(THREE.MathUtils.degToRad(5)) * R;
  const hi = Math.tan(THREE.MathUtils.degToRad(40)) * R;
  const ring = useMemo(() => {
    const g = new THREE.CylinderGeometry(R, R, hi - lo, 96, 24, true);
    // rows of the picture are evenly spaced in angle, not in height
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setY(i, (THREE.MathUtils.radToDeg(Math.atan((p.getY(i) + (hi + lo) / 2) / R)) + 5) / 45);
    return g;
  }, [hi, lo]);
  return (
    <>
      <mesh geometry={ring} position={[0, 1.6 + (hi + lo) / 2, 0]} material={trees} raycast={none} renderOrder={-1} />
      <mesh position={[0, 0.9, 0]} material={wood} raycast={none} renderOrder={-2}>
        <cylinderGeometry args={[42, 42, 3.4, 64, 1, true]} />
      </mesh>
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
        <mesh key={a} position={[-Math.sin(a) * HEDGE.half, HEDGE.h / 2 - 0.12, -Math.cos(a) * HEDGE.half]} rotation={[0, a, 0]} material={hedge} raycast={none}>
          <planeGeometry args={[HEDGE.half * 2, HEDGE.h]} />
        </mesh>
      ))}
    </>
  );
}

function Exterior() {
  const { sky, far, near, ground, render, roof, path } = useMemo(() => {
    const mk = (kind: 'far' | 'near') => {
      const t = new THREE.CanvasTexture(makeGardenLayer(kind));
      t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    };
    return {
      sky: new THREE.ShaderMaterial({
        uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, exposure: { value: 1 } },
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        depthWrite: false,
        side: THREE.BackSide,
      }),
      far: mk('far'),
      near: mk('near'),
      ground: lawn(),
      render: new THREE.MeshStandardMaterial({ color: '#ece6da', roughness: 0.95 }),
      roof: new THREE.MeshStandardMaterial({ color: '#5f5c59', roughness: 0.85 }),
      path: new THREE.MeshStandardMaterial({ color: '#b9b2a6', roughness: 0.9 }),
    };
  }, []);
  // the outside face of each exterior wall, with its windows and the front door
  const shell = useMemo(() => {
    const E = EXT + OUTER;
    const sides = [
      { axis: 'z' as const, at: EXT, pos: [0, -0.06, E], ry: 0, u: (s: number) => s },
      { axis: 'z' as const, at: -EXT, pos: [0, -0.06, -E], ry: Math.PI, u: (s: number) => -s },
      { axis: 'x' as const, at: EXT, pos: [E, -0.06, 0], ry: Math.PI / 2, u: (s: number) => -s },
      { axis: 'x' as const, at: -EXT, pos: [-E, -0.06, 0], ry: -Math.PI / 2, u: (s: number) => s },
    ];
    return sides.map((sd) => {
      const holes = OPENINGS.filter((o) => o.axis === sd.axis && Math.abs(o.at - sd.at) < 0.01).map((o) => {
        const a = sd.u(o.from);
        const b = sd.u(o.to);
        const y = o.level * LEVEL_H + 0.06;
        return { u0: Math.min(a, b), u1: Math.max(a, b), y0: o.kind === 'window' ? o.y0 + y : 0, y1: o.y1 + y };
      });
      return { geo: faceGeometry(2 * E, SHELL_H + 0.06, holes), pos: sd.pos as [number, number, number], ry: sd.ry };
    });
  }, []);
  useFrame(() => {
    const k = daylight.outside;
    sky.uniforms.top.value.copy(daylight.skyTop);
    sky.uniforms.bottom.value.copy(daylight.skyBottom);
    sky.uniforms.exposure.value = k * 1.05;
    far.color.copy(daylight.foliage).multiplyScalar(k * 0.95);
    near.color.copy(daylight.foliage).multiplyScalar(k * 0.75);
  });
  const none = () => null;
  const E = EXT + OUTER;
  return (
    <group>
      <mesh material={sky} raycast={none} renderOrder={-2}>
        <sphereGeometry args={[95, 32, 16]} />
      </mesh>
      <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ground} raycast={none} receiveShadow>
        <circleGeometry args={[90, 48]} />
      </mesh>
      {assets.trees && assets.hedge ? (
        <Garden />
      ) : (
        <>
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
        <mesh key={a} position={[-Math.sin(a) * 36, 2.5, -Math.cos(a) * 36]} rotation={[0, a, 0]} material={far} raycast={none} renderOrder={-1}>
          <planeGeometry args={[80, 30]} />
        </mesh>
      ))}
      <mesh position={[0, 2.0, -14]} material={near} raycast={none}>
        <planeGeometry args={[26, 9]} />
      </mesh>
        </>
      )}
      {shell.map((s, i) => (
        <mesh key={i} geometry={s.geo} position={s.pos} rotation={[0, s.ry, 0]} material={render} castShadow receiveShadow raycast={none} />
      ))}
      {/* eaves and a hipped roof */}
      <mesh position={[0, SHELL_H + 0.12, 0]} material={roof} castShadow raycast={none}>
        <boxGeometry args={[2 * E + 0.5, 0.24, 2 * E + 0.5]} />
      </mesh>
      <mesh position={[0, SHELL_H + 0.24 + 1.6, 0]} rotation={[0, Math.PI / 4, 0]} material={roof} castShadow raycast={none}>
        <coneGeometry args={[(2 * E + 0.5) / Math.SQRT2, 3.2, 4, 1]} />
      </mesh>
      {/* doorstep and garden path to the front door */}
      <mesh position={[0.5, -0.04, EXT + 0.36]} material={path} receiveShadow raycast={none}>
        <boxGeometry args={[1.5, 0.1, 0.72]} />
      </mesh>
      <mesh position={[0.5, -0.02, E + 2.4]} material={path} receiveShadow raycast={none}>
        <boxGeometry args={[1.3, 0.04, 4]} />
      </mesh>
    </group>
  );
}
