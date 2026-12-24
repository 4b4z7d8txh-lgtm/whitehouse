import { useEffect, useState } from 'react';
import { audio } from '../lib/audio';
import { deleteSnapshot, listSnapshots, SNAPSHOT_SLOTS, type Snapshot } from '../lib/storage';
import { openSnapshot, resetRoom, storeSnapshot, type ResetKind } from '../systems/persistence';
import { useAtelier } from '../store/useAtelierStore';
import cover from '../assets/cover.webp?url';
import coverTall from '../assets/cover-tall.webp?url';
import { useLoaded } from '../lib/assets';
import { OBJECT_ORDER } from '../scene/Catalogue';
import { LAYOUTS, layoutById } from '../scene/layouts';
import { captureThumb } from './actions';
import { Icon, Mark } from './Icons';

export function TitleScreen({ restored }: { restored: boolean }) {
  const phase = useAtelier((s) => s.phase);
  const ready = useAtelier((s) => s.ready);
  const set = useAtelier((s) => s.set);
  const loaded = useLoaded();
  const begun = useAtelier((s) => s.begun);
  const layout = useAtelier((s) => s.layout);
  const [gone, setGone] = useState(phase !== 'title');
  const leaving = phase !== 'title' && !gone;
  // the picture steps aside however the house is entered: from here, or by choosing a layout
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setGone(true), 1600);
    return () => clearTimeout(t);
  }, [leaving]);
  if (gone) return null;
  const open = ready && restored;
  const enter = () => {
    audio.init();
    audio.tick('select');
    set({ phase: 'intro' });
  };
  const choose = () => {
    audio.init();
    audio.tick('ui');
    set({ modal: 'layout' });
  };
  return (
    <div className={`title ${phase !== 'title' ? 'out' : ''}`}>
      <picture>
        <source media="(orientation: portrait)" srcSet={coverTall} />
        <img src={cover} alt="The furnished living room of the house in evening light" draggable={false} />
      </picture>
      <div className="title-text">
        <span className="brand">
          <Mark size={28} />
          <b>Atelier</b>
        </span>
        <h1>3D interior design studio</h1>
        <p>
          Choose one of {LAYOUTS.length} house layouts, then walk through it. Repaint any wall, change any floor and choose from {OBJECT_ORDER.length} pieces of furniture.
        </p>
        <button className="primary-btn enter" onClick={begun ? enter : choose} disabled={!open}>
          {open ? (begun ? 'Enter the house' : 'Choose a layout') : `Preparing the house… ${Math.round((ready ? 1 : loaded * 0.95) * 100)}%`}
          {!open && <i style={{ transform: `scaleX(${ready ? 1 : loaded * 0.95})` }} />}
        </button>
        {open && begun && (
          <button className="title-second" onClick={choose}>
            <Icon.layout />
            Change the layout
            <span>{layoutById(layout).name}</span>
          </button>
        )}
      </div>
      <p className="title-foot">Works offline. Your designs stay on this device.</p>
    </div>
  );
}

export function Hud() {
  const phase = useAtelier((s) => s.phase);
  const locked = useAtelier((s) => s.locked);
  const lockUnavailable = useAtelier((s) => s.lockUnavailable);
  const touch = useAtelier((s) => s.touch);
  const label = useAtelier((s) => s.hoverLabel);
  const dockOpen = useAtelier((s) => s.dockOpen);
  const modal = useAtelier((s) => s.modal);
  const hintSeen = useAtelier((s) => s.hintSeen);
  const onboarding = useAtelier((s) => s.onboardingStep);
  const carrying = useAtelier((s) => s.carryingId);
  const selected = useAtelier((s) => s.selectedId);
  const mode = useAtelier((s) => s.mode);
  const surfaceOpen = useAtelier((s) => !!s.selectedSurface && s.tool === 'surface');
  if (phase !== 'studio') return null;
  const aiming = locked || lockUnavailable;
  const showResume = !aiming && !dockOpen && !modal && onboarding >= 3 && !selected && !surfaceOpen;
  return (
    <>
      {aiming && !lockUnavailable && mode !== 'walk' && (
        <div className={`crosshair ${label ? 'on' : ''}`}>
          <i />
        </div>
      )}
      <div className={`hover-label on-scene ${label && aiming && !surfaceOpen && !dockOpen && !(touch && selected && !carrying) ? 'on' : ''}`}>{label ?? ''}</div>
      {carrying && aiming && (
        <div className="carry-hint on-scene">
          {touch ? (
            'Tap where it should go'
          ) : (
            <>
              Click to set it down <kbd>R</kbd> turn <kbd>Esc</kbd> cancel
            </>
          )}
        </div>
      )}
      {showResume && <div className="resume on-scene">Click the room to look around</div>}
      {!hintSeen && onboarding >= 3 && aiming && !touch && (
        <div className="control-hint on-scene">
          <span>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> walk
          </span>
          <span>{lockUnavailable ? 'Right-drag to look' : 'Mouse to look'}</span>
          <span>
            <kbd>Space</kbd> paint
          </span>
          <span>
            <kbd>E</kbd> furnish
          </span>
          <span>
            <kbd>Tab</kbd> tools
          </span>
          <span>
            <kbd>Esc</kbd> menus
          </span>
        </div>
      )}
    </>
  );
}

export function Toast() {
  const modal = useAtelier((s) => s.modal);
  const toast = useAtelier((s) => s.toast);
  const [shown, setShown] = useState<{ id: number; text: string } | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <div className={`toast on-scene ${visible ? 'on' : ''} ${modal ? 'over-modal' : ''}`} role="status">
      {shown?.text}
    </div>
  );
}

export function FocusHint() {
  const focus = useAtelier((s) => s.focus);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!focus) return;
    setOn(true);
    const t = setTimeout(() => setOn(false), 2400);
    return () => clearTimeout(t);
  }, [focus]);
  if (!focus) return null;
  return (
    <div className={`focus-hint on-scene ${on ? 'on' : ''}`}>
      Press <kbd>F</kbd> to bring the controls back
    </div>
  );
}

export function Gallery() {
  const modal = useAtelier((s) => s.modal);
  const set = useAtelier((s) => s.set);
  const notify = useAtelier((s) => s.notify);
  const [snaps, setSnaps] = useState<(Snapshot | null)[]>(Array(SNAPSHOT_SLOTS).fill(null));
  const [thumbs, setThumbs] = useState<(string | null)[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const refresh = async () => {
    const l = await listSnapshots();
    setSnaps(l);
  };
  useEffect(() => {
    if (modal === 'gallery') void refresh();
  }, [modal]);
  useEffect(() => {
    const urls = snaps.map((s) => (s?.thumb ? URL.createObjectURL(s.thumb) : null));
    setThumbs(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [snaps]);

  if (modal !== 'gallery') return null;
  const save = async (i: number) => {
    setBusy(i);
    const thumb = await captureThumb();
    await storeSnapshot(i, thumb);
    await refresh();
    setBusy(null);
    audio.tick('select');
    notify('Version saved');
  };
  const open = async (i: number) => {
    setBusy(i);
    await openSnapshot(i);
    setBusy(null);
    set({ modal: null });
    audio.tick('select');
    notify(`Opened ${snaps[i]?.name ?? 'room'}`);
  };
  const remove = async (i: number) => {
    await deleteSnapshot(i);
    await refresh();
    audio.tick('soft');
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && set({ modal: null })}>
      <div className="modal gallery" role="dialog" aria-modal aria-label="Saved versions">
        <header className="panel-head">
          <h2>Saved versions</h2>
          <button className="icon-btn" onClick={() => set({ modal: null })} aria-label="Close">
            <Icon.close />
          </button>
        </header>
        <p className="note">Keep up to six versions of your house. Each one remembers the layout, every brushstroke, every piece of furniture and the light.</p>
        <div className="slots">
          {snaps.map((s, i) => (
            <div className={`slot ${s ? 'filled' : ''} ${busy === i ? 'busy' : ''}`} key={i}>
              {s ? (
                <>
                  <div className="slot-thumb">{thumbs[i] && <img src={thumbs[i]!} alt="" />}</div>
                  <div className="slot-meta">
                    <strong>{s.name}</strong>
                    <span>{new Date(s.date).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div className="slot-actions">
                    <button className="ghost-btn" onClick={() => void open(i)}>
                      Open
                    </button>
                    <button className="ghost-btn" onClick={() => void save(i)}>
                      Replace
                    </button>
                    <button className="icon-btn danger" onClick={() => void remove(i)} aria-label={`Delete ${s.name}`}>
                      <Icon.trash size={16} />
                    </button>
                  </div>
                </>
              ) : (
                <button className="slot-empty" onClick={() => void save(i)}>
                  <Icon.plus size={20} />
                  Save this version
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const RESETS: { id: ResetKind; title: string; text: string; done: string }[] = [
  {
    id: 'all',
    title: 'Start from the beginning',
    text: 'Every wall, floor and ceiling goes back to its original finish, and every room gets its original furniture back.',
    done: 'The house is back to how it started',
  },
  {
    id: 'empty',
    title: 'Start with no furniture',
    text: 'Fresh paint and original floors everywhere, and every room emptied of furniture, ready to furnish your way.',
    done: 'The house is freshly painted and empty',
  },
  {
    id: 'paint',
    title: 'Reset paint and floors only',
    text: 'Every wall, ceiling, floor, door and frame in the whole house goes back to its original finish. Your furniture stays where it is.',
    done: 'Paint and floors are back to the original',
  },
];

export function ResetDialog() {
  const modal = useAtelier((s) => s.modal);
  const set = useAtelier((s) => s.set);
  const notify = useAtelier((s) => s.notify);
  const [kind, setKind] = useState<ResetKind>('all');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (modal === 'reset') setKind('all');
  }, [modal]);
  if (modal !== 'reset') return null;
  const choice = RESETS.find((r) => r.id === kind)!;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && set({ modal: null })}>
      <div className="modal reset" role="alertdialog" aria-modal aria-label="Reset the house">
        <header className="panel-head">
          <h2>Reset the house</h2>
        </header>
        <div className="reset-options" role="radiogroup" aria-label="What to reset">
          {RESETS.map((r) => (
            <button
              key={r.id}
              role="radio"
              aria-checked={kind === r.id}
              className={`reset-option ${kind === r.id ? 'on' : ''}`}
              onClick={() => {
                setKind(r.id);
                audio.tick('ui');
              }}
            >
              <i aria-hidden />
              <span>
                <strong>{r.title}</strong>
                <em>{r.text}</em>
              </span>
            </button>
          ))}
        </div>
        <p className="note">This can't be undone. Your saved versions are kept.</p>
        <div className="modal-actions">
          <button className="text-btn" disabled={busy} onClick={() => set({ modal: null })}>
            Cancel
          </button>
          <button
            className="primary-btn danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await resetRoom(kind);
                notify(choice.done);
              } finally {
                setBusy(false);
                set({ modal: null });
              }
            }}
          >
            {busy ? 'Resetting…' : 'Reset the house'}
          </button>
        </div>
      </div>
    </div>
  );
}
