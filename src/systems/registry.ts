import * as THREE from 'three';
import type { Box2 } from '../scene/plan';

/** Meshes the user can aim at, kept outside React state for fast raycasting. */
export const registry = {
  paintables: new Set<THREE.Mesh>(),
  placed: new Map<string, THREE.Object3D>(),
  /** Dynamic floor obstacles from placed objects. */
  dynamicColliders: new Map<string, Box2>(),
  /** Helpers hidden while exporting images. */
  overlays: new Set<THREE.Object3D>(),
  /** True while the pointer is over / dragging the transform gizmo. */
  gizmoActive: false,
  /** Set when something that casts shadows moved; the shadow map is redrawn once. */
  shadowDirty: true,
};

export function aimTargets(): THREE.Object3D[] {
  return [...registry.paintables, ...registry.placed.values()];
}

/** Walk up to the placed-object root, if any. */
export function placedIdOf(o: THREE.Object3D | null): string | null {
  while (o) {
    if (o.userData.placedId) return o.userData.placedId as string;
    o = o.parent;
  }
  return null;
}

export function surfaceIdOf(o: THREE.Object3D | null): string | null {
  return (o?.userData.surfaceId as string) ?? null;
}
