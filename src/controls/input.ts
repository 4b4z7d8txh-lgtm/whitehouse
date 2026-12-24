import * as THREE from 'three';

/** Shared, frame-polled input state (kept out of React for zero re-renders). */
export const input = {
  keys: new Set<string>(),
  /** Primary action (paint / place / select) held. */
  primary: false,
  /** Edge flags — set by controls, consumed by systems each frame. */
  pressed: false,
  released: false,
  /** Pointer in NDC for touch / unlocked mouse; null means screen centre. */
  pointer: null as THREE.Vector2 | null,
  /** The on-screen stick: x to the right, y towards you, up to 1 long. */
  stick: new THREE.Vector2(),
  /** The stick is pushed to its rim. */
  hurry: false,
  look: new THREE.Vector2(),
  /** True once a system claimed the current press (e.g. started a stroke). */
  claimed: false,
};

export function pressAt(pointer: THREE.Vector2 | null) {
  input.pointer = pointer;
  input.primary = true;
  input.pressed = true;
  input.claimed = false;
}

export function release() {
  if (!input.primary) return;
  input.primary = false;
  input.released = true;
}

/** Camera rig — the single source of truth for the viewer's pose. */
export const rig = {
  position: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  velocity: new THREE.Vector3(),
  bob: 0,
  moved: 0,
};

export function isTyping() {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) && (el as HTMLInputElement).type !== 'range';
}
