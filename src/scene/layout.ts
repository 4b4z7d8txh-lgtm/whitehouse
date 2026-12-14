import * as THREE from 'three';

export const ROOM = { w: 7, d: 8, h: 3.4 };
export const HALF_W = ROOM.w / 2;
export const HALF_D = ROOM.d / 2;

export const WINDOW = { x0: -1.6, x1: 1.6, y0: 0.62, y1: 2.92 };
export const DOOR = { x0: 1.2, x1: 2.2, h: 2.3 };

export const EYE = 1.6;
export const START = new THREE.Vector3((DOOR.x0 + DOOR.x1) / 2, EYE, HALF_D + 1.6);
export const ARRIVE = new THREE.Vector3(1.2, EYE, 2.3);
export const ARRIVE_YAW = 0.35; // look a little toward the sofa and window

/** Axis-aligned static obstacles on the floor plan (x0, z0, x1, z1). */
export interface Box2 {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export const STATIC_COLLIDERS: Box2[] = [
  { x0: -3.5, z0: -0.95, x1: -2.45, z1: 1.55 }, // sofa
  { x0: -2.05, z0: -0.32, x1: -1.35, z1: 0.92 }, // table
  { x0: -3.3, z0: -1.5, x1: -2.8, z1: -1.0 }, // floor lamp
  { x0: 2.2, z0: 3.45, x1: 3.1, z1: 4.0 }, // open door
];

export const SOFA = { x: -2.95, z: 0.3 };
export const TABLE = { x: -1.7, z: 0.3, top: 0.38 };
export const LAMP = { x: -3.05, z: -1.25 };
