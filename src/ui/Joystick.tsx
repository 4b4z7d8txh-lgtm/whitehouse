import { useEffect, useRef } from 'react';
import { input } from '../controls/input';
import { useAtelier } from '../store/useAtelierStore';

/** How far the knob travels, in pixels. */
const REACH = 52;
/** The first part of the travel does nothing, so a resting thumb stays still. */
const DEAD = 0.12;

/**
 * Walk mode on touch: a stick in the lower left corner. It centres itself wherever the thumb
 * lands in that corner; the further it is pushed the faster you walk, and at the rim you hurry.
 * The other hand stays free to look around.
 */
export function Joystick() {
  const shown = useAtelier((s) => s.touch && s.phase === 'studio' && s.mode === 'walk' && !s.modal);
  return shown ? <Stick /> : null;
}

function Stick() {
  const focus = useAtelier((s) => s.focus);
  const zone = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = zone.current!;
    const b = base.current!;
    let id: number | null = null;
    let ox = 0;
    let oy = 0;

    const push = (x: number, y: number) => {
      const l = Math.hypot(x, y);
      const k = l > REACH ? REACH / l : 1;
      knob.current!.style.transform = `translate(${x * k}px, ${y * k}px)`;
      const n = Math.min(1, l / REACH);
      const force = n < DEAD ? 0 : (n - DEAD) / (1 - DEAD);
      input.stick.set(l ? (x / l) * force : 0, l ? (y / l) * force : 0);
      input.hurry = n > 0.97;
    };
    const end = () => {
      id = null;
      b.classList.remove('on');
      b.style.left = b.style.top = '';
      push(0, 0);
    };
    const onDown = (e: PointerEvent) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      const r = el.getBoundingClientRect();
      const inside = (v: number, size: number) => Math.max(REACH + 8, Math.min(size - REACH - 8, v));
      const x = inside(e.clientX - r.left, r.width);
      const y = inside(e.clientY - r.top, r.height);
      ox = r.left + x;
      oy = r.top + y;
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      b.classList.add('on');
      try {
        el.setPointerCapture(id);
      } catch {
        /* the finger has already left */
      }
      push(0, 0);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId === id) push(e.clientX - ox, e.clientY - oy);
    };
    const onEnd = (e: PointerEvent) => {
      if (e.pointerId === id) end();
    };
    const onMenu = (e: Event) => e.preventDefault();

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onEnd);
    el.addEventListener('pointercancel', onEnd);
    el.addEventListener('lostpointercapture', onEnd);
    el.addEventListener('contextmenu', onMenu);
    window.addEventListener('blur', end);
    return () => {
      window.removeEventListener('blur', end);
      input.stick.set(0, 0);
      input.hurry = false;
    };
  }, []);

  return (
    // with the controls hidden the stick still works, and shows only while it is held
    <div ref={zone} className={`stick-zone ${focus ? 'unseen' : ''}`} aria-hidden>
      <div ref={base} className="stick">
        <i ref={knob} />
      </div>
    </div>
  );
}
