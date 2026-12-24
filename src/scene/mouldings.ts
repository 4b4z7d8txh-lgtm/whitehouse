/**
 * Joinery details: door panels, architraves, skirting, glazing bars and stair
 * nosings. They are thin shapes laid over the plain boxes of a paintable
 * surface (`Part.beads`), so they always show the colour painted beneath them
 * and a brush goes straight through to the surface itself.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Across the moulding, then out from the face it lies on, in metres. */
export type Profile = [across: number, out: number][];

const SOFT = Math.cos(THREE.MathUtils.degToRad(48));

/**
 * A length of moulding running up +y, with +x across it and +z out.
 * `cut0` and `cut1` slant its ends: 1 rises 1 m for each metre across.
 * `forward` turns its sides towards the front for shading, so a thin edge seen side-on does not glint.
 */
export function strip(profile: Profile, length: number, cut0 = 0, cut1 = 0, forward = 0): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  // the way each step of the profile faces, eased round curves and left crisp at corners
  const faces = profile.slice(1).map(([x, z], i) => {
    const dx = x - profile[i][0];
    const dz = z - profile[i][1];
    const l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l] as const;
  });
  const bend = (i: number, j: number) => {
    const a = faces[i];
    const b = faces[j];
    if (!b || a[0] * b[0] + a[1] * b[1] < SOFT) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l] as const;
  };
  for (let i = 0; i < faces.length; i++) {
    const n = position.length / 3;
    for (const [p, q] of [
      [i, i - 1],
      [i + 1, i + 1],
    ]) {
      const [x, z] = profile[p];
      const [bx, bz] = bend(i, q);
      const l = Math.hypot(bx, bz + forward);
      const [nx, nz] = [bx / l, (bz + forward) / l];
      position.push(x, cut0 * x, z, x, length + cut1 * x, z);
      normal.push(nx, 0, nz, nx, 0, nz);
    }
    index.push(n, n + 2, n + 3, n, n + 3, n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** Moulding mitred round a w × h rectangle centred on the origin; the profile runs outwards from its edge. */
export function framed(profile: Profile, w: number, h: number): THREE.BufferGeometry {
  return mergeGeometries(
    [0, 1, 2, 3].map((k) => {
      const [across, along] = k % 2 ? [h, w] : [w, h];
      return strip(profile, along, -1, 1)
        .translate(across / 2, -along / 2, 0)
        .rotateZ((k * Math.PI) / 2);
    }),
  )!;
}

/** Turn a moulding over so it faces -z. */
export const flip = (g: THREE.BufferGeometry) => g.rotateY(Math.PI);

/** Raised moulding round a door panel: it hides the panel's edge. */
export const BOLECTION: Profile = [
  [-0.034, 0.009],
  [-0.031, 0.0105],
  [-0.027, 0.0138],
  [-0.02, 0.0168],
  [-0.011, 0.018],
  [-0.003, 0.0168],
  [0.003, 0.0132],
  [0.0065, 0.0085],
  [0.0075, 0.006],
  [0.0125, 0.0055],
  [0.015, 0.0035],
  [0.016, 0],
];

/** From the opening outwards: a small bead, a flat, then a rounded back band. */
export const ARCHITRAVE: Profile = [
  [0, 0],
  [0.0015, 0.0022],
  [0.005, 0.0042],
  [0.009, 0.0042],
  [0.0125, 0.0022],
  [0.0135, 0.0008],
  [0.036, 0.0012],
  [0.041, 0.0038],
  [0.0465, 0.0085],
  [0.0525, 0.0108],
  [0.0605, 0.0112],
  [0.0665, 0.0092],
  [0.0695, 0.0045],
  [0.07, 0],
];

/** Up from the floor: a plinth, then a step and a small curve. */
export const SKIRTING: Profile = [
  [0, 0.007],
  [0.079, 0.007],
  [0.0835, 0.0062],
  [0.0875, 0.0038],
  [0.0905, 0.0016],
  [0.095, 0.0008],
  [0.112, 0.0008],
  [0.1165, 0.0006],
  [0.12, 0],
];

/** The rounded top of a handrail 60 mm wide. */
export const GRIP: Profile = [
  [-0.0045, -0.016],
  [-0.0065, -0.008],
  [-0.004, 0.002],
  [0.004, 0.0105],
  [0.016, 0.016],
  [0.03, 0.018],
  [0.044, 0.016],
  [0.056, 0.0105],
  [0.064, 0.002],
  [0.0665, -0.008],
  [0.0645, -0.016],
];

/** From the middle of a post 90 mm square outwards: a low point over a rounded slab. */
export const CAP: Profile = [
  [0, 0.034],
  [0.02, 0.029],
  [0.037, 0.0185],
  [0.041, 0.015],
  [0.052, 0.0142],
  [0.0575, 0.0105],
  [0.0595, 0.003],
  [0.0575, -0.0045],
  [0.052, -0.008],
  [0.045, -0.009],
];

/** A half-round edge on a board `t` thick, standing out by `out`. */
export const nose = (t: number, out: number, steps = 6): Profile =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI;
    return [(t * (1 - Math.cos(a))) / 2, out * Math.sin(a)];
  });

/** A bar `w` wide with rounded shoulders falling back to the glass `depth` behind its face. */
export const glazing = (w: number, depth: number): Profile => {
  const edge: Profile = [
    [-0.011, -depth],
    [-0.0105, -0.016],
    [-0.0085, -0.0095],
    [-0.0048, -0.0036],
    [-0.0004, 0.0006], // clear of the square corner underneath, which would show as a bright hairline
    [0.007, 0.0016],
  ];
  return [...edge, ...edge.map(([x, z]): [number, number] => [w - x, z]).reverse()];
};
