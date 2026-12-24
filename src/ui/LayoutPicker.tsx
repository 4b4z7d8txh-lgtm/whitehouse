import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';
import type { Arrangement } from '../scene/arrange';
import { LAYOUTS } from '../scene/layouts';
import { planOf, type LayoutId } from '../scene/plan';
import { furnished } from '../systems/layout';
import { changeLayout } from '../systems/persistence';
import { useAtelier } from '../store/useAtelierStore';
import { PlanPicture } from './FloorPlan';
import { Icon } from './Icons';

const FLOORS = ['Ground floor', 'First floor'] as const;

/** Every layout with the present furniture in it, worked out one at a time so the screen never stalls. */
function useFurnished(open: boolean) {
  const objects = useAtelier((s) => s.objects);
  const layout = useAtelier((s) => s.layout);
  const [rooms, setRooms] = useState<Partial<Record<LayoutId, Arrangement>>>({});
  useEffect(() => {
    if (!open) return;
    let timer = 0;
    const todo = LAYOUTS.map((l) => l.id);
    const next = () => {
      const id = todo.shift();
      if (!id) return;
      const a = furnished(id);
      setRooms((r) => ({ ...r, [id]: a }));
      timer = window.setTimeout(next, 30);
    };
    timer = window.setTimeout(next, 60);
    return () => clearTimeout(timer);
  }, [open, objects, layout]);
  return rooms;
}

/** Choose the layout of the house, before entering it or at any time after. */
export function LayoutPicker({ ready }: { ready: boolean }) {
  const open = useAtelier((s) => s.modal === 'layout') && ready;
  const current = useAtelier((s) => s.layout);
  const phase = useAtelier((s) => s.phase);
  const set = useAtelier((s) => s.set);
  const notify = useAtelier((s) => s.notify);
  const [picked, setPicked] = useState<LayoutId>(current);
  const [level, setLevel] = useState<0 | 1>(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const rooms = useFurnished(open && !busy);

  useEffect(() => {
    if (!open) return;
    setPicked(current);
    setLevel(0);
    setFailed(false);
    list.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || busy) return;
    const key = (e: KeyboardEvent) => e.code === 'Escape' && set({ modal: null });
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, busy, set]);
  if (!open) return null;

  const entering = phase === 'title';
  const plan = planOf(picked);
  const objects = rooms[picked]?.objects ?? [];
  const pick = (id: LayoutId) => {
    setPicked(id);
    setFailed(false);
    audio.tick('ui');
  };
  const step = (e: React.KeyboardEvent) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d || busy) return;
    e.preventDefault();
    const i = (LAYOUTS.findIndex((l) => l.id === picked) + d + LAYOUTS.length) % LAYOUTS.length;
    pick(LAYOUTS[i].id);
    list.current?.querySelectorAll<HTMLElement>('[role="radio"]')[i]?.focus();
  };
  const go = async () => {
    setBusy(true);
    setFailed(false);
    audio.tick('select');
    // let the button say so before the work begins
    await new Promise((r) => setTimeout(r, 60));
    const moved = await changeLayout(picked);
    setBusy(false);
    if (moved === null) {
      setFailed(true);
      return;
    }
    set({ modal: null, ...(entering ? { phase: 'intro' as const } : {}) });
    if (!entering) notify(moved ? `${plan.layout.name}: ${moved} ${moved === 1 ? 'item' : 'items'} moved to another room to fit` : `Your house is now the ${plan.layout.name}`);
  };

  return (
    <div className={`modal-backdrop layouts-back ${busy ? 'busy' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && !busy && set({ modal: null })}>
      <div className="modal layouts" role="dialog" aria-modal aria-label="Choose a layout">
        <header className="panel-head">
          <h2>{entering ? 'Choose a layout' : 'Change the layout'}</h2>
          <button className="icon-btn" disabled={busy} onClick={() => set({ modal: null })} aria-label="Close">
            <Icon.close />
          </button>
        </header>
        <div className="lp-body">
          <div className="lp-list" role="radiogroup" aria-label="Layouts" ref={list} onKeyDown={step}>
            {LAYOUTS.map((l) => (
              <button key={l.id} role="radio" aria-checked={picked === l.id} tabIndex={picked === l.id ? 0 : -1} disabled={busy} className={`lp-card ${picked === l.id ? 'on' : ''}`} onClick={() => pick(l.id)}>
                <PlanPicture plan={planOf(l.id)} objects={rooms[l.id]?.objects ?? []} level={0} />
                <span>
                  <strong>{l.name}</strong>
                  <em>{l.about}</em>
                </span>
              </button>
            ))}
          </div>
          <div className="lp-show">
            <p className="lp-about">{plan.layout.about}</p>
            <div className="segmented lp-floors" role="group" aria-label="Floor">
              {FLOORS.map((name, i) => (
                <button key={name} className={level === i ? 'on' : ''} aria-pressed={level === i} onClick={() => setLevel(i as 0 | 1)}>
                  {name}
                </button>
              ))}
            </div>
            <div className="lp-plans">
              {FLOORS.map((name, i) => (
                <figure key={name} className={level === i ? 'on' : ''}>
                  <figcaption>{name}</figcaption>
                  <PlanPicture plan={plan} objects={objects} level={i as 0 | 1} names />
                </figure>
              ))}
            </div>
          </div>
        </div>
        <footer className="lp-foot">
          <p role="status" className={failed ? 'failed' : ''}>
            {failed
              ? 'That layout could not be loaded. Check your connection and try again.'
              : entering
                ? 'You can change the layout whenever you like. Your furniture, paint and floors come with you.'
                : 'Your furniture, paint and floors come with you. Change back and everything is where you left it.'}
          </p>
          <button className="primary-btn" disabled={busy || (!entering && picked === current)} onClick={() => void go()}>
            {busy ? 'Moving everything in…' : entering ? 'Enter this house' : picked === current ? 'Your current layout' : 'Use this layout'}
          </button>
        </footer>
      </div>
    </div>
  );
}
