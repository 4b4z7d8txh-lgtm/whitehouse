/**
 * The small things every real room has: lever handles and hinges, window
 * catches, light switches and sockets. They are for looking at only, so
 * clicks and brushes go straight through them.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Part } from '../lib/geometry';
import { at, frameOf, type Frame } from './frames';
import { brass, paint } from './materials';
import { FACES, isPassage, LEVEL_H, OPENINGS, openingsOn, type Face } from './plan';

type Geo = THREE.BufferGeometry;
const flat = (g: Geo) => (g.index ? g.toNonIndexed() : g);
const join = (...g: Geo[]) => mergeGeometries(g.map(flat))!;
const plate = (w: number, h: number, d: number, r = 0.003) => new RoundedBoxGeometry(w, h, d, 2, r).translate(0, 0, d / 2);
/** Turned on a lathe, standing out along +z. */
const turned = (points: [r: number, z: number][], seg = 28) => new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);

const ROSE = () => turned([[0.026, 0], [0.026, 0.004], [0.0245, 0.0072], [0.021, 0.009], [0.011, 0.0095], [0.0105, 0.04]]);

/** A round-bar lever on a rose, pointing along -x, standing out along +z. */
function lever(): Geo {
  const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.03), new THREE.Vector3(-0.001, 0, 0.05), new THREE.Vector3(-0.016, 0, 0.0595), new THREE.Vector3(-0.06, 0, 0.0605), new THREE.Vector3(-0.122, 0, 0.057)], false, 'centripetal');
  return join(ROSE(), new THREE.TubeGeometry(path, 22, 0.0095, 12), new THREE.SphereGeometry(0.0095, 12, 8).translate(-0.122, 0, 0.057));
}

/** Handles on both sides of a door and three hinges down its edge, swung open with the leaf. */
function doorFurniture(fr: Frame, thick = 0.04): Part[] {
  const { w, o, zIn, zOut } = fr;
  const lw = w - 0.06;
  const sl = o.axis === 'z' ? (o.swing ?? 1) : -(o.swing ?? 1);
  const hz = (sl > 0 ? Math.max(zIn, zOut) : Math.min(zIn, zOut)) + sl * (thick / 2 + 0.005);
  const phi = -sl * (Math.PI / 2 + 0.06);
  const parts: Geo[] = [
    lever().translate(lw - 0.062, 1.0, thick / 2),
    // the same handle, seen from the other side
    lever().rotateX(Math.PI).translate(lw - 0.062, 1.0, -thick / 2),
    plate(0.022, 0.13, 0.002, 0.0008).rotateY(Math.PI / 2).translate(lw, 1.0, 0),
  ];
  for (const y of [0.24, 1.02, 1.8]) parts.push(new THREE.CylinderGeometry(0.0065, 0.0065, 0.09, 12).translate(-0.005, y, -sl * (thick / 2 + 0.002)));
  return parts.map((g) => at(fr, flat(g), -w / 2 + 0.03, 0, hz, phi));
}

/** A catch on the post between two casements; a pair of lever handles on glazed doors. */
function windowCatch(fr: Frame): Part[] {
  const { w, o, zIn, zOut } = fr;
  const h = o.y1 - o.y0;
  const s = Math.sign(zIn - zOut);
  const z = zIn + (zOut - zIn) * 0.45 + s * 0.031;
  const panes = Math.max(1, Math.round(w / 0.85));
  const ry = s > 0 ? 0 : Math.PI;
  if (o.y0 < 0.2) {
    const x = -w / 2 + (w * Math.floor(panes / 2)) / panes;
    return [at(fr, flat(lever()), x, 1.02, z, ry)];
  }
  const g = join(plate(0.02, 0.062, 0.006), new THREE.CylinderGeometry(0.006, 0.007, 0.022, 14).rotateX(Math.PI / 2).translate(0, 0.012, 0.015), plate(0.015, 0.098, 0.008, 0.0035).translate(0, -0.03, 0.022));
  const x = panes > 1 ? -w / 2 + (w * Math.floor(panes / 2)) / panes : w / 2 - 0.06;
  return [at(fr, g, x, o.y0 + h * 0.36, z + (panes > 1 ? 0 : s * 0.004), ry)];
}

const SWITCH = () => {
  const rocker = plate(0.03, 0.05, 0.005, 0.002).rotateX(0.05).translate(0, 0, 0.0075);
  return join(plate(0.086, 0.086, 0.009, 0.004), rocker);
};
const SOCKET = () =>
  join(
    plate(0.146, 0.086, 0.009, 0.004),
    ...[-0.036, 0.036].map((x) => plate(0.017, 0.022, 0.005, 0.0018).rotateX(0.06).translate(x * 0.45, 0.026, 0.0075)),
  );
const HOLES = () =>
  join(
    ...[-0.036, 0.036].flatMap((x) => [
      new THREE.PlaneGeometry(0.004, 0.0085).translate(x, 0.004, 0.0094),
      new THREE.PlaneGeometry(0.0066, 0.004).translate(x - 0.011, -0.018, 0.0094),
      new THREE.PlaneGeometry(0.0066, 0.004).translate(x + 0.011, -0.018, 0.0094),
    ]),
  );

/** Something fixed to a wall, `s` metres along it and `y` above the floor. */
const onWall = (f: Face, geometry: Geo, s: number, y: number): Part => {
  const up = f.level * LEVEL_H + y;
  const turn = f.axis === 'x' ? (f.n * Math.PI) / 2 : f.n > 0 ? 0 : Math.PI;
  return { geometry: flat(geometry), position: f.axis === 'x' ? [f.c, up, s] : [s, up, f.c], rotation: [0, turn, 0] };
};
/** Clear wall for `half` metres either side of a point, at that height. */
const free = (f: Face, s: number, y: number, half: number) =>
  s - half > f.s0 + 0.03 && s + half < f.s1 - 0.03 && openingsOn(f).every((o) => s + half < o.from - 0.075 || s - half > o.to + 0.075 || y + 0.06 < o.y0 - 0.05 || y - 0.06 > o.y1 + 0.08);

const WET = ['bath', 'ensuite', 'cloak'];

function electrics() {
  const white: Part[] = [];
  const dark: Part[] = [];
  // a switch by every doorway, on the side the handle is; outside only for bathrooms
  for (const o of OPENINGS.filter(isPassage))
    for (const f of FACES) {
      if (f.level !== o.level || f.axis !== o.axis || Math.abs(f.line - o.at) > 0.01 || WET.includes(f.room) || o.to < f.s0 || o.from > f.s1) continue;
      const s = [o.to + 0.19, o.from - 0.19].find((q) => free(f, q, 1.15, 0.05));
      if (s !== undefined) white.push(onWall(f, SWITCH(), s, 1.15));
    }
  // two double sockets a room, low on the longest walls
  for (const room of new Set(FACES.map((f) => f.room))) {
    if (WET.includes(room)) continue;
    let left = 2;
    for (const f of FACES.filter((q) => q.room === room && q.s1 - q.s0 > 1.3).sort((a, b) => b.s1 - b.s0 - (a.s1 - a.s0))) {
      const s = [f.s0 + 0.5, f.s1 - 0.5].find((q) => free(f, q, 0.34, 0.09));
      if (s === undefined || !left--) continue;
      white.push(onWall(f, SOCKET(), s, 0.34));
      dark.push(onWall(f, HOLES(), s, 0.34));
      if (!left) break;
    }
  }
  return { white, dark };
}

/** One mesh for everything made of the same stuff. */
function gather(parts: Part[]): Geo {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  return mergeGeometries(
    parts.map((p) => {
      e.set(...(p.rotation ?? [0, 0, 0]));
      return p.geometry.clone().applyMatrix4(m.compose(new THREE.Vector3(...(p.position ?? [0, 0, 0])), q.setFromEuler(e), one));
    }),
  )!;
}

export function Fittings() {
  const sets = useMemo(() => {
    const frames = OPENINGS.map(frameOf);
    const metal = [...frames.filter((f) => f.o.kind === 'door').flatMap((f) => doorFurniture(f)), ...frames.filter((f) => f.o.kind === 'window').flatMap(windowCatch)];
    const { white, dark } = electrics();
    return [
      { geometry: gather(metal), material: brass() },
      { geometry: gather(white), material: paint('#f4f2ed', 0.28) },
      { geometry: gather(dark), material: paint('#24211e', 0.8) },
    ];
  }, []);
  return (
    <>
      {sets.map((s, i) => (
        <mesh key={i} {...s} castShadow={i === 0} receiveShadow raycast={() => null} />
      ))}
    </>
  );
}
