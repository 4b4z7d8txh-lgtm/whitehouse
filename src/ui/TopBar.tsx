import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../lib/audio';
import { timeLabel } from '../lib/daylight';
import { input } from '../controls/input';
import { setMode, useAtelier, type Mode } from '../store/useAtelierStore';
import { exportImage } from './actions';
import { Slider } from './Controls';
import { Icon, Mark } from './Icons';
import { RoomFinder } from './RoomFinder';
import { Tip } from './Tip';

export function TopBar() {
  const muted = useAtelier((s) => s.muted);
  const modal = useAtelier((s) => s.modal);
  const locked = useAtelier((s) => s.locked);
  const set = useAtelier((s) => s.set);

  return (
    <header className={`topbar ${locked ? 'quiet' : ''}`}>
      <span className="brand">
        <Mark />
        <b>Atelier</b>
      </span>
      <HouseName />
      <RoomFinder />
      <div className="tb-time">
        <Daylight />
      </div>
      <div className="tb-actions">
        <Tip text="Saved versions" side="bottom" className="from-tablet">
          <button className={`icon-btn ${modal === 'gallery' ? 'on' : ''}`} onClick={() => set({ modal: 'gallery' })} aria-label="Saved versions">
            <Icon.gallery />
          </button>
        </Tip>
        <Tip text="Export a high-resolution image" side="bottom" className="not-tiny">
          <button className="icon-btn" onClick={() => void exportImage()} aria-label="Export image">
            <Icon.export />
          </button>
        </Tip>
        <Tip text="Hide the controls (F)" side="bottom" className="from-tablet">
          <button className="icon-btn" onClick={() => set({ focus: true, dockOpen: false })} aria-label="Hide the controls">
            <Icon.focus />
          </button>
        </Tip>
        <Tip text={muted ? 'Turn sound on (M)' : 'Turn sound off (M)'} side="bottom" className="from-tablet">
          <button
            className="icon-btn"
            onClick={() => {
              audio.setMuted(!muted);
              set({ muted: !muted });
            }}
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
          >
            {muted ? <Icon.mute /> : <Icon.sound />}
          </button>
        </Tip>
        <Menu />
      </div>
      <ModeToggle />
    </header>
  );
}

function HouseName() {
  const roomName = useAtelier((s) => s.roomName);
  const set = useAtelier((s) => s.set);
  return (
    <input
      className="house-name"
      value={roomName}
      maxLength={32}
      spellCheck={false}
      onChange={(e) => set({ roomName: e.target.value })}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      aria-label="House name"
    />
  );
}

/** Morning, afternoon and evening, or anywhere in between. */
function Daylight() {
  const t = useAtelier((s) => s.timeOfDay);
  const set = useAtelier((s) => s.set);
  return (
    <div className="daylight">
      <div className="daylight-labels">
        {(['Morning', 'Afternoon', 'Evening'] as const).map((l, i) => (
          <button
            key={l}
            className={timeLabel(t) === l ? 'on' : ''}
            aria-pressed={timeLabel(t) === l}
            onClick={() => {
              set({ timeOfDay: i / 2 });
              audio.tick('ui');
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <Slider className="sky" min={0} max={1} step={0.01} value={t} onChange={(e) => set({ timeOfDay: parseFloat(e.target.value) })} aria-label="Time of day" />
    </div>
  );
}

function Menu() {
  const [open, setOpen] = useState(false);
  const headBob = useAtelier((s) => s.headBob);
  const muted = useAtelier((s) => s.muted);
  const set = useAtelier((s) => s.set);
  const ref = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [right, setRight] = useState(12);
  useEffect(() => {
    if (!open) return;
    // hang the panel under its button; on phones CSS turns it into a full-width sheet
    setRight(Math.max(12, window.innerWidth - ref.current!.getBoundingClientRect().right));
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const then = (act: () => void) => () => {
    act();
    setOpen(false);
  };
  return (
    <div className="menu" ref={ref}>
      <Tip text="Settings" side="bottom">
        <button className={`icon-btn ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-label="Settings" aria-expanded={open}>
          <Icon.settings />
        </button>
      </Tip>
      {open &&
        createPortal(
          <div className="popover menu-pop" ref={pop} style={{ right }}>
            <label className="menu-field menu-house">
              <span>House name</span>
              <HouseName />
            </label>
            <div className="menu-field menu-time">
              <span>Daylight</span>
              <Daylight />
            </div>
            <button className="menu-item" onClick={then(() => set({ modal: 'layout' }))}>
              <Icon.layout />
              Change the layout
            </button>
            <button className="menu-item to-tablet" onClick={then(() => set({ modal: 'gallery' }))}>
              <Icon.gallery />
              Saved versions
            </button>
            <button className="menu-item tiny-only" onClick={then(() => void exportImage())}>
              <Icon.export />
              Export image
            </button>
            <button className="menu-item to-tablet" onClick={then(() => set({ focus: true, dockOpen: false }))}>
              <Icon.focus />
              Hide the controls
            </button>
            <label className="toggle to-tablet">
              <span>Sound</span>
              <input
                type="checkbox"
                checked={!muted}
                onChange={(e) => {
                  audio.setMuted(!e.target.checked);
                  set({ muted: !e.target.checked });
                }}
              />
              <i />
            </label>
            <label className="toggle">
              <span>Gentle head movement</span>
              <input type="checkbox" checked={headBob} onChange={(e) => set({ headBob: e.target.checked })} />
              <i />
            </label>
            <hr />
            <button className="menu-item" onClick={then(() => set({ onboardingStep: 0 }))}>
              Show the introduction again
            </button>
            <button className="menu-item danger" onClick={then(() => set({ modal: 'reset' }))}>
              Reset the house…
            </button>
            <hr />
            <p className="credits">
              Furniture models adapted from <a href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html" target="_blank" rel="noreferrer">Amazon Berkeley Objects</a>,{' '}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
            </p>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Walk / Paint / Furnish switch — always in the top-right corner. */
export function ModeToggle() {
  const mode = useAtelier((s) => s.mode);
  const pick = (m: Mode) => {
    if (m === mode) return;
    input.primary = false;
    input.stick.set(0, 0);
    setMode(m);
    audio.tick('soft');
  };
  return (
    <div className="mode-toggle" role="radiogroup" aria-label="Mode">
      <span className={`mode-thumb ${mode}`} aria-hidden />
      {MODES.map((o) => (
        <button key={o.id} role="radio" aria-checked={mode === o.id} className={mode === o.id ? 'on' : ''} onClick={() => pick(o.id)}>
          {o.icon}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

const MODES: { id: Mode; label: string; icon: ReactNode }[] = [
  { id: 'walk', label: 'Walk', icon: <Icon.walk size={16} /> },
  { id: 'paint', label: 'Paint', icon: <Icon.brush size={16} /> },
  { id: 'furnish', label: 'Furnish', icon: <Icon.sofa size={16} /> },
];

/** While the mouse is captured the bar steps aside; this keeps the room and the mode in sight. */
export function LookingAround() {
  const locked = useAtelier((s) => s.locked);
  const here = useAtelier((s) => s.here);
  const mode = useAtelier((s) => s.mode);
  const m = MODES.find((o) => o.id === mode)!;
  return (
    <div className={`looking ${locked ? 'on' : ''}`} aria-hidden={!locked}>
      <span className="on-scene">{here || 'The house'}</span>
      <span className="on-scene">
        {m.icon}
        {m.label}
        <kbd>Esc</kbd>
        for the menus
      </span>
    </div>
  );
}
