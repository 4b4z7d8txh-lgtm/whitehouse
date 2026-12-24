/** Where doors and windows sit in the walls, and how to place something in one. */
import type * as THREE from 'three';
import type { Part } from '../lib/geometry';
import { LEVEL_H, OUTER, T, type Opening } from './plan';

const EXT = 5; // exterior wall lines sit at ±5

/** An opening with its own coordinates: x along the wall, y up, z through it. */
export interface Frame {
  o: Opening;
  base: number;
  mid: number;
  w: number;
  /** Local z of the room-side face and the far face. */
  zIn: number;
  zOut: number;
  exterior: boolean;
}

export function frameOf(o: Opening): Frame {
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
export function at(fr: Frame, geometry: THREE.BufferGeometry, lx: number, ly: number, lz: number, ry = 0, beads?: Part['beads']): Part {
  const { o, base, mid } = fr;
  if (o.axis === 'z') return { geometry, position: [mid + lx, base + ly, o.at + lz], rotation: [0, ry, 0], beads };
  return { geometry, position: [o.at - lz, base + ly, mid + lx], rotation: [0, ry - Math.PI / 2, 0], beads };
}
