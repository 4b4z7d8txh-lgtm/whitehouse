import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PaintableGeometry {
  geometry: THREE.BufferGeometry;
  /** Fine mouldings that take their colour from the faces they lie on. */
  trim: THREE.BufferGeometry | null;
  /** Atlas size in metres. */
  width: number;
  height: number;
  /** Atlas cells in metres (canvas space, y down). */
  cells: Cell[];
}

export interface Part {
  geometry: THREE.BufferGeometry;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  /** Mouldings in the part's own coordinates, each lying on one of its flat faces (a group of the geometry). */
  beads?: { face: number; geometry: THREE.BufferGeometry }[];
}

const PAD = 0.04;

/**
 * Merge parts into one geometry whose UVs are re-packed into a non-overlapping
 * atlas with a uniform texel density. Every face group gets its own cell sized
 * by its real dimensions, so a brush of 10 cm is 10 cm everywhere and painting
 * one face never touches another.
 */
export function buildPaintable(parts: Part[]): PaintableGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  interface G {
    geo: THREE.BufferGeometry;
    start: number;
    count: number;
    umin: number;
    vmin: number;
    du: number;
    dv: number;
    cw: number;
    ch: number;
    cell?: Cell;
    beads: THREE.BufferGeometry[];
    /** A corner of the face, its place in the picture, and which way the picture runs across it. */
    from?: { p: THREE.Vector3; u: number; v: number; T: THREE.Vector3; B: THREE.Vector3 };
  }
  const groups: G[] = [];
  const m = new THREE.Matrix4();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const T = new THREE.Vector3();
  const B = new THREE.Vector3();

  for (const p of parts) {
    let g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    m.compose(
      new THREE.Vector3(...(p.position ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rotation ?? [0, 0, 0]))),
      new THREE.Vector3(...(p.scale ?? [1, 1, 1])),
    );
    g.applyMatrix4(m);
    // keep only shared attributes
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    prepared.push(g);
    const vcount = g.attributes.position.count;
    const gs = g.groups.length ? g.groups : [{ start: 0, count: vcount }];
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (const [gi, grp] of gs.entries()) {
      const beads = (p.beads ?? []).filter((d) => d.face === gi).map((d) => d.geometry.clone().applyMatrix4(m));
      let from: G['from'];
      const start = grp.start;
      const count = Math.min(grp.count, vcount - start);
      if (count <= 0) continue;
      let umin = Infinity;
      let vmin = Infinity;
      let umax = -Infinity;
      let vmax = -Infinity;
      for (let i = start; i < start + count; i++) {
        const u = uv.getX(i);
        const v = uv.getY(i);
        umin = Math.min(umin, u);
        umax = Math.max(umax, u);
        vmin = Math.min(vmin, v);
        vmax = Math.max(vmax, v);
      }
      let tSum = 0;
      let bSum = 0;
      let wSum = 0;
      for (let i = start; i + 2 < start + count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        e1.subVectors(b, a);
        e2.subVectors(c, a);
        const du1 = uv.getX(i + 1) - uv.getX(i);
        const dv1 = uv.getY(i + 1) - uv.getY(i);
        const du2 = uv.getX(i + 2) - uv.getX(i);
        const dv2 = uv.getY(i + 2) - uv.getY(i);
        const det = du1 * dv2 - du2 * dv1;
        if (Math.abs(det) < 1e-10) continue;
        T.copy(e1).multiplyScalar(dv2).addScaledVector(e2, -dv1).divideScalar(det);
        B.copy(e2).multiplyScalar(du1).addScaledVector(e1, -du2).divideScalar(det);
        if (beads.length && !from) from = { p: a.clone(), u: uv.getX(i), v: uv.getY(i), T: T.clone(), B: B.clone() };
        const area = e1.clone().cross(e2).length() * 0.5;
        tSum += T.length() * area;
        bSum += B.length() * area;
        wSum += area;
      }
      const du = Math.max(umax - umin, 1e-6);
      const dv = Math.max(vmax - vmin, 1e-6);
      const tl = wSum > 0 ? tSum / wSum : 1;
      const bl = wSum > 0 ? bSum / wSum : 1;
      groups.push({
        geo: g,
        start,
        count,
        umin,
        vmin,
        du,
        dv,
        cw: Math.max(0.02, du * tl),
        ch: Math.max(0.02, dv * bl),
        beads,
        from,
      });
    }
  }

  // shelf packing
  const total = groups.reduce((s, g) => s + (g.cw + PAD) * (g.ch + PAD), 0);
  const maxW = Math.max(...groups.map((g) => g.cw + PAD * 2));
  const targetW = Math.max(maxW, Math.sqrt(total) * 1.1);
  const order = [...groups].sort((x, y) => y.ch - x.ch);
  let x = PAD;
  let y = PAD;
  let rowH = 0;
  let width = 0;
  for (const g of order) {
    if (x + g.cw + PAD > targetW && x > PAD) {
      x = PAD;
      y += rowH + PAD;
      rowH = 0;
    }
    g.cell = { x, y, w: g.cw, h: g.ch };
    x += g.cw + PAD;
    rowH = Math.max(rowH, g.ch);
    width = Math.max(width, x);
  }
  const height = y + rowH + PAD;

  for (const g of groups) {
    const uv = g.geo.attributes.uv as THREE.BufferAttribute;
    const cell = g.cell!;
    for (let i = g.start; i < g.start + g.count; i++) {
      const s = (uv.getX(i) - g.umin) / g.du;
      const t = (uv.getY(i) - g.vmin) / g.dv;
      uv.setXY(i, (cell.x + s * cell.w) / width, 1 - (cell.y + (1 - t) * cell.h) / height);
    }
    uv.needsUpdate = true;
  }

  // a moulding shows whatever is painted on the face straight behind it
  const beads: THREE.BufferGeometry[] = [];
  for (const g of groups) {
    if (!g.from) continue;
    const { p, u, v, T: du, B: dv } = g.from;
    const cell = g.cell!;
    for (const d of g.beads) {
      const pos = d.attributes.position;
      const uv = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2);
      for (let i = 0; i < pos.count; i++) {
        a.fromBufferAttribute(pos, i).sub(p);
        const s = THREE.MathUtils.clamp((u + a.dot(du) / du.lengthSq() - g.umin) / g.du, 0, 1);
        const t = THREE.MathUtils.clamp((v + a.dot(dv) / dv.lengthSq() - g.vmin) / g.dv, 0, 1);
        uv.setXY(i, (cell.x + s * cell.w) / width, 1 - (cell.y + (1 - t) * cell.h) / height);
      }
      d.setAttribute('uv', uv);
      beads.push(d);
    }
  }

  for (const g of prepared) g.clearGroups();
  const merged = prepared.length === 1 ? prepared[0] : mergeGeometries(prepared, false)!;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return { geometry: merged, trim: beads.length ? mergeGeometries(beads) : null, width, height, cells: groups.map((g) => g.cell!) };
}

/** A wall with rectangular openings, built from a Shape so UVs are in metres. */
export function wallGeometry(
  width: number,
  height: number,
  holes: { x: number; y: number; w: number; h: number }[] = [],
): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(width / 2, height);
  s.lineTo(-width / 2, height);
  s.lineTo(-width / 2, 0);
  for (const h of holes) {
    if (h.y <= 0.0001) continue; // door openings are cut via the outline below
    const p = new THREE.Path();
    p.moveTo(h.x, h.y);
    p.lineTo(h.x, h.y + h.h);
    p.lineTo(h.x + h.w, h.y + h.h);
    p.lineTo(h.x + h.w, h.y);
    p.lineTo(h.x, h.y);
    s.holes.push(p);
  }
  const door = holes.find((h) => h.y <= 0.0001);
  if (door) {
    const o = new THREE.Shape();
    o.moveTo(-width / 2, 0);
    o.lineTo(door.x, 0);
    o.lineTo(door.x, door.h);
    o.lineTo(door.x + door.w, door.h);
    o.lineTo(door.x + door.w, 0);
    o.lineTo(width / 2, 0);
    o.lineTo(width / 2, height);
    o.lineTo(-width / 2, height);
    o.lineTo(-width / 2, 0);
    o.holes = s.holes;
    return new THREE.ShapeGeometry(o, 1);
  }
  return new THREE.ShapeGeometry(s, 1);
}

/** Rounded box built from an extruded rounded rectangle (soft cushions, seats). */
export function roundedBox(w: number, h: number, d: number, r: number, seg = 3): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  const bev = Math.min(r * 0.8, d / 2 - 0.001);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - bev * 2,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev * 0.9,
    bevelSegments: seg,
    curveSegments: seg * 2,
  });
  g.translate(0, 0, -(d - bev * 2) / 2);
  // ExtrudeGeometry UVs are in world units already; normalise per-group by builder.
  return g;
}

/**
 * A flat wall face of length L and height H (local x across, y up, facing +z),
 * with rectangular openings. Openings that start at the floor become notches.
 */
export function faceGeometry(L: number, H: number, holes: { u0: number; u1: number; y0: number; y1: number }[]): THREE.BufferGeometry {
  const hl = L / 2;
  const ops = holes
    .map((h) => ({ u0: Math.max(h.u0, -hl + 0.02), u1: Math.min(h.u1, hl - 0.02), y0: h.y0, y1: Math.min(h.y1, H - 0.02) }))
    .filter((h) => h.u1 - h.u0 > 0.02 && h.y1 > h.y0)
    .sort((a, b) => a.u0 - b.u0);
  const s = new THREE.Shape();
  s.moveTo(-hl, 0);
  for (const h of ops) {
    if (h.y0 > 0.001) continue;
    s.lineTo(h.u0, 0);
    s.lineTo(h.u0, h.y1);
    s.lineTo(h.u1, h.y1);
    s.lineTo(h.u1, 0);
  }
  s.lineTo(hl, 0);
  s.lineTo(hl, H);
  s.lineTo(-hl, H);
  s.lineTo(-hl, 0);
  for (const h of ops) {
    if (h.y0 <= 0.001) continue;
    const p = new THREE.Path();
    p.moveTo(h.u0, h.y0);
    p.lineTo(h.u0, h.y1);
    p.lineTo(h.u1, h.y1);
    p.lineTo(h.u1, h.y0);
    p.lineTo(h.u0, h.y0);
    s.holes.push(p);
  }
  return new THREE.ShapeGeometry(s, 1);
}
