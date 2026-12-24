import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../lib/audio';
import {
  ARRIVE,
  BOUNDS,
  EYE,
  LEVEL_H,
  START,
  STATIC_COLLIDERS,
  T,
  levelOf,
  onStairs,
  roomAt,
  stairHeight,
} from '../scene/plan';
import { cancelCarry } from '../systems/PlacementSystem';
import { registry } from '../systems/registry';
import { getState, PAINT_TOOLS, STROKE_TOOLS, useAtelier } from '../store/useAtelierStore';
import { input, isTyping, pressAt, release, rig } from './input';

const RADIUS = 0.26;
const WALK = 1.45;
const RUN = 2.6;
const MOUSE_SENS = 0.0021;
const TOUCH_SENS = 0.0052;

/** Where the entrance glide ends (restored pose or the default). */
export const introPlan = {
  to: new THREE.Vector3(ARRIVE.x, ARRIVE.y, ARRIVE.z),
  yaw: ARRIVE.yaw,
  pitch: -0.04,
  /** A saved pose upstairs: glide into the hall, then step there. */
  then: null as null | { position: THREE.Vector3; yaw: number; pitch: number },
};

const startV = () => new THREE.Vector3(START.x, START.y, START.z);
rig.position.copy(startV());
rig.yaw = 0;
rig.pitch = -0.02;

/** Glide to the usual place in the hall of the current plan. */
export function introToHall() {
  introPlan.to.set(ARRIVE.x, ARRIVE.y, ARRIVE.z);
  introPlan.yaw = ARRIVE.yaw;
  introPlan.pitch = -0.04;
  introPlan.then = null;
}

function collide(p: THREE.Vector3, level: 0 | 1) {
  const m = T / 2 + RADIUS;
  p.x = THREE.MathUtils.clamp(p.x, BOUNDS.x0 + m, BOUNDS.x1 - m);
  p.z = THREE.MathUtils.clamp(p.z, BOUNDS.z0 + m, BOUNDS.z1 - m);
  for (let iter = 0; iter < 2; iter++) {
    for (const list of [STATIC_COLLIDERS, registry.dynamicColliders.values()]) for (const b of list) {
      if (b.level !== undefined && b.level !== level) continue;
      const cx = THREE.MathUtils.clamp(p.x, b.x0, b.x1);
      const cz = THREE.MathUtils.clamp(p.z, b.z0, b.z1);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= RADIUS * RADIUS) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * RADIUS;
        p.z = cz + (dz / d) * RADIUS;
      } else {
        // inside: push out along the shallowest axis
        const opts = [
          [p.x - b.x0 + RADIUS, -1, 0],
          [b.x1 - p.x + RADIUS, 1, 0],
          [p.z - b.z0 + RADIUS, 0, -1],
          [b.z1 - p.z + RADIUS, 0, 1],
        ].sort((a, c) => a[0] - c[0])[0];
        p.x += opts[1] * opts[0];
        p.z += opts[2] * opts[0];
      }
    }
  }
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function FirstPersonControls() {
  const { camera, gl } = useThree();
  const phase = useAtelier((s) => s.phase);
  const introT = useRef(0);
  const introFrom = useRef({ pos: startV(), yaw: 0, pitch: -0.02 });

  // ---------------------------------------------------------------- pointer, keys, touch
  useEffect(() => {
    const el = gl.domElement;
    const st = getState;

    const onLockChange = () => {
      const locked = document.pointerLockElement === el;
      st().set({ locked });
      if (!locked) {
        release();
        if (st().carryingId) cancelCarry();
      }
    };
    const onLockError = () => {
      st().set({ lockUnavailable: true });
      st().notify('Right-drag to look around');
    };
    const tryLock = () => {
      try {
        const r = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (r && typeof r.catch === 'function') r.catch(onLockError);
      } catch {
        onLockError();
      }
    };

    const ndc = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };

    let rightDrag = false;
    let lastX = 0;
    let lastY = 0;

    const onMouseDown = (e: MouseEvent) => {
      const s = st();
      if (s.phase !== 'studio' || s.modal) return;
      if (s.locked) {
        if (e.button === 0) pressAt(null);
        return;
      }
      if (s.dockOpen) s.set({ dockOpen: false });
      if (s.lockUnavailable) {
        if (e.button === 2 || e.button === 1 || (e.button === 0 && s.mode === 'walk')) {
          rightDrag = true;
          lastX = e.clientX;
          lastY = e.clientY;
        } else if (e.button === 0 && !(s.selectedId && registry.gizmoActive)) {
          pressAt(ndc(e));
        }
        return;
      }
      if (e.button === 0) {
        if (s.selectedId && registry.gizmoActive) return; // dragging the gizmo
        if (s.selectedId) {
          s.set({ selectedId: null });
        }
        tryLock();
      }
    };
    const onMouseMove = (e: MouseEvent) => {
      const s = st();
      if (s.locked) {
        input.look.x += e.movementX;
        input.look.y += e.movementY;
      } else if (rightDrag) {
        input.look.x += e.clientX - lastX;
        input.look.y += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
      } else if (s.lockUnavailable && !s.touch) {
        input.pointer = ndc(e);
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) release();
      rightDrag = false;
    };
    const onContext = (e: Event) => e.preventDefault();

    const onWheel = (e: WheelEvent) => {
      const s = st();
      if (s.phase !== 'studio' || s.modal || s.mode === 'walk') return;
      if (!s.locked && e.target !== el) return;
      e.preventDefault();
      const dir = Math.sign(e.deltaY);
      if (s.tool === 'place' || s.carryingId) {
        s.set({ placeRotation: (s.placeRotation + (dir > 0 ? 15 : -15) + 360) % 360 });
        audio.tick('soft');
      } else if (PAINT_TOOLS.includes(s.tool)) {
        const next = THREE.MathUtils.clamp(s.brushSize * (dir > 0 ? 0.9 : 1.1), 0.03, 0.6);
        s.set({ brushSize: next });
      }
    };

    // Touch
    // Walk mode:  one finger drags the view the way the finger moves (drag left
    //             to turn right, drag down to look up); the stick in the lower left
    //             corner walks (ui/Joystick).
    // Paint mode: with a brush-like tool one finger paints as it sweeps; with
    //             any other tool a tap acts and a drag looks. Two fingers always
    //             turn the view, and pinching resizes the brush.
    type Role = 'look' | 'paint' | 'pending';
    interface T {
      x: number;
      y: number;
      sx: number;
      sy: number;
      t: number;
      role: Role;
      timer?: number;
    }
    // `targetTouches` leaves out a thumb on the stick, so walking and looking work together.
    const touches = new Map<number, T>();
    let multi = false; // a two-finger gesture happened during this touch sequence
    let cx0 = 0;
    let cy0 = 0;
    let pinch0 = 0;
    let size0 = 0;
    const centroid = (list: TouchList) => [(list[0].clientX + list[1].clientX) / 2, (list[0].clientY + list[1].clientY) / 2];
    const spread = (list: TouchList) => Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY);
    const startPaint = (rec: T) => {
      if (rec.role !== 'pending' || multi) return;
      clearTimeout(rec.timer);
      rec.role = 'paint';
      pressAt(ndc({ clientX: rec.sx, clientY: rec.sy }));
      // follow the finger from the next frame on
      const at = { clientX: rec.x, clientY: rec.y };
      requestAnimationFrame(() => {
        if (rec.role === 'paint') input.pointer = ndc(at);
      });
    };
    const onTouchStart = (e: TouchEvent) => {
      const s = st();
      if (!s.touch) s.set({ touch: true, lockUnavailable: true });
      if (s.phase !== 'studio' || s.modal) return;
      e.preventDefault();
      if (s.dockOpen) s.set({ dockOpen: false });
      for (const t of Array.from(e.changedTouches)) {
        const rec: T = { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t: e.timeStamp, role: 'look' };
        touches.set(t.identifier, rec);
        if (s.mode === 'paint' && STROKE_TOOLS.includes(s.tool) && e.targetTouches.length === 1) {
          // paint as soon as the finger moves, or after a short still press —
          // the brief wait lets a second finger arrive for a two-finger turn
          rec.role = 'pending';
          rec.timer = window.setTimeout(() => startPaint(rec), 140);
        }
      }
      if (s.mode !== 'walk' && e.targetTouches.length >= 2) {
        multi = true;
        for (const tr of touches.values()) {
          clearTimeout(tr.timer);
          if (tr.role === 'paint') release();
          tr.role = 'look';
        }
        [cx0, cy0] = centroid(e.targetTouches);
        pinch0 = spread(e.targetTouches);
        size0 = s.brushSize;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const s = st();
      if (multi && e.targetTouches.length >= 2) {
        const [cx, cy] = centroid(e.targetTouches);
        // two-finger drag turns the view, same direction as one-finger look
        input.look.x -= ((cx - cx0) * TOUCH_SENS) / MOUSE_SENS;
        input.look.y -= ((cy - cy0) * TOUCH_SENS) / MOUSE_SENS;
        cx0 = cx;
        cy0 = cy;
        if (pinch0 > 0 && STROKE_TOOLS.includes(s.tool)) {
          const k = spread(e.targetTouches) / pinch0;
          if (Math.abs(k - 1) > 0.12) s.set({ brushSize: THREE.MathUtils.clamp(size0 * k, 0.03, 0.6) });
        }
        for (const t of Array.from(e.targetTouches)) {
          const tr = touches.get(t.identifier);
          if (tr) {
            tr.x = t.clientX;
            tr.y = t.clientY;
          }
        }
        return;
      }
      for (const t of Array.from(e.changedTouches)) {
        const tr = touches.get(t.identifier);
        if (!tr) continue;
        const dx = t.clientX - tr.x;
        const dy = t.clientY - tr.y;
        tr.x = t.clientX;
        tr.y = t.clientY;
        if (tr.role === 'pending' && Math.hypot(tr.x - tr.sx, tr.y - tr.sy) > 4) startPaint(tr);
        if (tr.role === 'paint') {
          input.pointer = ndc(t);
        } else if (tr.role === 'look' && !multi && touches.keys().next().value === t.identifier) {
          // a second finger resting on the room does not turn it twice as fast
          input.look.x -= (dx * TOUCH_SENS) / MOUSE_SENS;
          input.look.y -= (dy * TOUCH_SENS) / MOUSE_SENS;
        }
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      const s = st();
      for (const t of Array.from(e.changedTouches)) {
        const tr = touches.get(t.identifier);
        touches.delete(t.identifier);
        if (!tr) continue;
        clearTimeout(tr.timer);
        if (tr.role === 'paint') {
          release();
          continue;
        }
        const moved = Math.hypot(t.clientX - tr.sx, t.clientY - tr.sy);
        if (s.mode !== 'walk' && !multi && moved < 12 && e.timeStamp - tr.t < 350) {
          // a quick tap: one dab, one fill, one placement or one selection
          pressAt(ndc(t));
          requestAnimationFrame(() => requestAnimationFrame(() => release()));
        }
      }
      if (e.targetTouches.length < 2) pinch0 = 0;
      if (e.targetTouches.length === 0) multi = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping()) return;
      input.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      input.keys.delete(e.code);
    };
    const onBlur = () => {
      input.keys.clear();
      release();
    };

    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);
    el.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    el.addEventListener('contextmenu', onContext);
    document.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      el.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      el.removeEventListener('contextmenu', onContext);
      document.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [gl]);

  useEffect(() => {
    if (phase === 'intro') {
      introT.current = 0;
      introFrom.current = { pos: startV(), yaw: 0, pitch: -0.02 };
      rig.position.set(START.x, START.y, START.z);
      rig.yaw = 0;
      rig.pitch = -0.02;
    }
  }, [phase]);

  // ---------------------------------------------------------------- per-frame
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const want = new THREE.Vector3();
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = getState();

    if (s.phase === 'title') {
      // a slow, breathing establishing view from the doorway
      const t = performance.now() / 1000;
      rig.position.set(START.x, START.y, START.z);
      rig.yaw = Math.sin(t * 0.08) * 0.05;
      rig.pitch = -0.02 + Math.sin(t * 0.11) * 0.01;
    } else if (s.phase === 'intro') {
      introT.current = Math.min(1, introT.current + Math.min(rawDt, 0.25) / 3.2);
      const k = ease(introT.current);
      const f = introFrom.current;
      rig.position.lerpVectors(f.pos, introPlan.to, k);
      rig.yaw = f.yaw + (introPlan.yaw - f.yaw) * k;
      rig.pitch = f.pitch + (introPlan.pitch - f.pitch) * k;
      if (introT.current >= 1) {
        const then = introPlan.then;
        if (then) {
          rig.position.copy(then.position);
          rig.yaw = then.yaw;
          rig.pitch = then.pitch;
          introPlan.then = null;
        }
        s.set({ phase: 'studio' });
      }
    } else {
      // look
      if (input.look.lengthSq() > 0) {
        rig.yaw -= input.look.x * MOUSE_SENS;
        rig.pitch = THREE.MathUtils.clamp(rig.pitch - input.look.y * MOUSE_SENS, -1.45, 1.45);
        input.look.set(0, 0);
      }
      // walk
      const k = input.keys;
      const typing = isTyping() || !!s.modal;
      let mx = 0;
      let mz = 0;
      if (!typing) {
        if (k.has('KeyW') || k.has('ArrowUp')) mz += 1;
        if (k.has('KeyS') || k.has('ArrowDown')) mz -= 1;
        if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
        if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
      }
      mx += input.stick.x;
      mz -= input.stick.y;
      const len = Math.hypot(mx, mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }
      fwd.set(-Math.sin(rig.yaw), 0, -Math.cos(rig.yaw));
      right.set(Math.cos(rig.yaw), 0, -Math.sin(rig.yaw));
      const speed = k.has('ShiftLeft') || k.has('ShiftRight') || input.hurry ? RUN : WALK;
      want.copy(fwd).multiplyScalar(mz * speed).addScaledVector(right, mx * speed);
      const accel = want.lengthSq() > 0.001 ? 6 : 9;
      rig.velocity.lerp(want, 1 - Math.exp(-dt * accel));
      const level = levelOf(rig.position.y);
      rig.position.x += rig.velocity.x * dt;
      rig.position.z += rig.velocity.z * dt;
      collide(rig.position, level);
      // stand on the stairs, or on whichever floor we are on
      const ground = onStairs(rig.position.x, rig.position.z) ? stairHeight(rig.position.z) : level * LEVEL_H;
      rig.position.y += (ground - rig.position.y) * (1 - Math.exp(-dt * 18));
      if (Math.abs(ground - rig.position.y) < 0.002) rig.position.y = ground;

      const sp = rig.velocity.length();
      rig.moved += sp * dt;
      const prev = rig.bob;
      rig.bob += sp * dt * 2.6;
      if (Math.floor(prev / Math.PI) !== Math.floor(rig.bob / Math.PI) && sp > 0.4) {
        audio.footstep(Math.min(1, sp / WALK));
      }
      if (rig.moved > 0.6 && !s.hintSeen) s.set({ hintSeen: true });
    }

    // portrait screens get a wider vertical view so the room doesn't feel cramped
    const cam = camera as THREE.PerspectiveCamera;
    const fov = cam.aspect < 0.8 ? 78 : cam.aspect < 1.2 ? 70 : 62;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    const bobAmt = s.headBob && s.phase === 'studio' ? Math.min(1, rig.velocity.length() / WALK) : 0;
    if (s.phase === 'studio') {
      const room = roomAt(rig.position.x, rig.position.z, levelOf(rig.position.y));
      const here = onStairs(rig.position.x, rig.position.z) ? 'Staircase' : room?.name ?? '';
      if (here !== s.here) s.set({ here });
    }

    camera.position.set(
      rig.position.x,
      rig.position.y + EYE + Math.abs(Math.sin(rig.bob)) * 0.014 * bobAmt - 0.007 * bobAmt,
      rig.position.z,
    );
    camera.rotation.set(rig.pitch + Math.sin(rig.bob * 2) * 0.0015 * bobAmt, rig.yaw, Math.sin(rig.bob) * 0.0012 * bobAmt, 'YXZ');
  }, -4);

  return null;
}
