import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../lib/audio';
import { ARRIVE, ARRIVE_YAW, EYE, HALF_D, HALF_W, START, STATIC_COLLIDERS, type Box2 } from '../scene/layout';
import { cancelCarry } from '../systems/PlacementSystem';
import { registry } from '../systems/registry';
import { getState, PAINT_TOOLS, STROKE_TOOLS, useAtelier } from '../store/useAtelierStore';
import { input, isTyping, pressAt, release, rig } from './input';

const RADIUS = 0.3;
const WALK = 1.45;
const RUN = 2.6;
const MOUSE_SENS = 0.0021;
const TOUCH_SENS = 0.0052;

/** Where the entrance glide ends (restored pose or the default). */
export const introPlan = {
  to: ARRIVE.clone(),
  yaw: ARRIVE_YAW,
  pitch: -0.04,
};

rig.position.copy(START);
rig.yaw = 0;
rig.pitch = -0.02;

function collide(p: THREE.Vector3) {
  p.x = THREE.MathUtils.clamp(p.x, -HALF_W + RADIUS, HALF_W - RADIUS);
  p.z = THREE.MathUtils.clamp(p.z, -HALF_D + RADIUS, HALF_D - RADIUS);
  const boxes: Box2[] = [...STATIC_COLLIDERS, ...registry.dynamicColliders.values()];
  for (let iter = 0; iter < 2; iter++) {
    for (const b of boxes) {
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
  const introFrom = useRef({ pos: START.clone(), yaw: 0, pitch: -0.02 });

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
        if (e.button === 2 || e.button === 1) {
          rightDrag = true;
          lastX = e.clientX;
          lastY = e.clientY;
        } else if (e.button === 0) {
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
      if (s.phase !== 'studio' || s.modal) return;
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

    // touch: left = walk stick, right = look; tap = act; touch-and-hold then drag = paint; pinch = size
    type Role = 'stick' | 'look' | 'paint';
    const touches = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; role: Role; hold?: number }>();
    let pinch0 = 0;
    let size0 = 0;
    const onTouchStart = (e: TouchEvent) => {
      const s = st();
      if (!s.touch) s.set({ touch: true, lockUnavailable: true });
      if (s.phase !== 'studio' || s.modal) return;
      e.preventDefault();
      if (s.dockOpen) s.set({ dockOpen: false });
      for (const t of Array.from(e.changedTouches)) {
        const role: Role = t.clientX < window.innerWidth * 0.4 ? 'stick' : 'look';
        const rec: { x: number; y: number; sx: number; sy: number; t: number; role: Role; hold?: number } = {
          x: t.clientX,
          y: t.clientY,
          sx: t.clientX,
          sy: t.clientY,
          t: e.timeStamp,
          role,
        };
        touches.set(t.identifier, rec);
        if (role === 'stick') {
          stickUI.show(t.clientX, t.clientY);
        } else if (STROKE_TOOLS.includes(s.tool) && e.touches.length === 1) {
          // hold still briefly to start painting instead of looking
          rec.hold = window.setTimeout(() => {
            if (touches.get(t.identifier) !== rec) return;
            if (Math.hypot(rec.x - rec.sx, rec.y - rec.sy) > 10 || pinch0 > 0) return;
            rec.role = 'paint';
            pressAt(ndc({ clientX: rec.x, clientY: rec.y }));
            navigator.vibrate?.(8);
          }, 280);
        }
      }
      if (e.touches.length === 2) {
        const [a, b] = Array.from(e.touches);
        pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        size0 = s.brushSize;
        for (const tr of touches.values()) clearTimeout(tr.hold);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const s = st();
      if (e.touches.length === 2 && pinch0 > 0) {
        const [a, b] = Array.from(e.touches);
        const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        s.set({ brushSize: THREE.MathUtils.clamp(size0 * (d / pinch0), 0.03, 0.6) });
        return;
      }
      for (const t of Array.from(e.changedTouches)) {
        const tr = touches.get(t.identifier);
        if (!tr) continue;
        if (tr.role === 'paint') {
          input.pointer = ndc(t);
        } else if (tr.role === 'look') {
          input.look.x += ((t.clientX - tr.x) * TOUCH_SENS) / MOUSE_SENS;
          input.look.y += ((t.clientY - tr.y) * TOUCH_SENS) / MOUSE_SENS;
        } else {
          const dx = t.clientX - tr.sx;
          const dy = t.clientY - tr.sy;
          const len = Math.hypot(dx, dy);
          const max = 56;
          const k = len > max ? max / len : 1;
          input.stick.set((dx * k) / max, (dy * k) / max);
          stickUI.move(dx * k, dy * k);
        }
        tr.x = t.clientX;
        tr.y = t.clientY;
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        const tr = touches.get(t.identifier);
        touches.delete(t.identifier);
        if (!tr) continue;
        clearTimeout(tr.hold);
        if (tr.role === 'paint') {
          release();
          continue;
        }
        if (tr.role === 'stick') {
          input.stick.set(0, 0);
          stickUI.hide();
        }
        const moved = Math.hypot(t.clientX - tr.sx, t.clientY - tr.sy);
        if (moved < 12 && e.timeStamp - tr.t < 350 && pinch0 === 0) {
          pressAt(ndc(t));
          requestAnimationFrame(() => requestAnimationFrame(() => release()));
        }
      }
      if (e.touches.length < 2) pinch0 = 0;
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
      introFrom.current = { pos: START.clone(), yaw: 0, pitch: -0.02 };
      rig.position.copy(START);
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
      rig.position.copy(START);
      rig.yaw = Math.sin(t * 0.08) * 0.05;
      rig.pitch = -0.02 + Math.sin(t * 0.11) * 0.01;
    } else if (s.phase === 'intro') {
      introT.current = Math.min(1, introT.current + Math.min(rawDt, 0.25) / 3.2);
      const k = ease(introT.current);
      const f = introFrom.current;
      rig.position.lerpVectors(f.pos, introPlan.to, k);
      rig.yaw = f.yaw + (introPlan.yaw - f.yaw) * k;
      rig.pitch = f.pitch + (introPlan.pitch - f.pitch) * k;
      if (introT.current >= 1) s.set({ phase: 'studio' });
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
      const speed = k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK;
      want.copy(fwd).multiplyScalar(mz * speed).addScaledVector(right, mx * speed);
      const accel = want.lengthSq() > 0.001 ? 6 : 9;
      rig.velocity.lerp(want, 1 - Math.exp(-dt * accel));
      rig.position.addScaledVector(rig.velocity, dt);
      collide(rig.position);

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
    camera.position.set(
      rig.position.x,
      EYE + Math.abs(Math.sin(rig.bob)) * 0.014 * bobAmt - 0.007 * bobAmt,
      rig.position.z,
    );
    camera.rotation.set(rig.pitch + Math.sin(rig.bob * 2) * 0.0015 * bobAmt, rig.yaw, Math.sin(rig.bob) * 0.0012 * bobAmt, 'YXZ');
  }, -4);

  return null;
}

/** Minimal DOM indicator for the virtual stick. */
const stickUI = {
  el: null as HTMLDivElement | null,
  knob: null as HTMLDivElement | null,
  ensure() {
    if (this.el) return;
    const el = document.createElement('div');
    el.className = 'touch-stick';
    const knob = document.createElement('div');
    knob.className = 'touch-stick-knob';
    el.appendChild(knob);
    document.body.appendChild(el);
    this.el = el;
    this.knob = knob;
  },
  show(x: number, y: number) {
    this.ensure();
    this.el!.style.left = `${x}px`;
    this.el!.style.top = `${y}px`;
    this.el!.classList.add('on');
    this.knob!.style.transform = 'translate(-50%, -50%)';
  },
  move(dx: number, dy: number) {
    if (this.knob) this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  },
  hide() {
    this.el?.classList.remove('on');
  },
};
