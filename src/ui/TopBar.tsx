import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../lib/audio';
import { timeLabel } from '../lib/daylight';
import { input } from '../controls/input';
import { IS_TOUCH } from '../lib/device';
import { setMode, useAtelier, type Quality } from '../store/useAtelierStore';
import { exportImage } from './actions';
import { Icon } from './Icons';
import { Tip } from './Tip';

export function TopBar() {
  const roomName = useAtelier((s) => s.roomName);
  const t = useAtelier((s) => s.timeOfDay);
  const muted = useAtelier((s) => s.muted);
  const modal = useAtelier((s) => s.modal);
  const locked = useAtelier((s) => s.locked);
  const set = useAtelier((s) => s.set);

  return (
    <header className={`topbar ${locked ? 'quiet' : ''}`}>
      <div className="tb-left glass">
        <span className="wordmark">Atelier</span>
        <span className="tb-divider" />
        <input
          className="room-name"
          value={roomName}
          maxLength={32}
          spellCheck={false}
          onChange={(e) => set({ roomName: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          aria-label="Room name"
        />
      </div>

      <div className="tb-time glass">
        <Icon.sun size={15} />
        <div className="time-control">
          <div className="time-labels">
            {[
              ['Morning', 0],
              ['Afternoon', 0.5],
              ['Evening', 1],
            ].map(([l, v]) => (
              <button
                key={l as string}
                className={timeLabel(t) === l ? 'on' : ''}
                onClick={() => {
                  set({ timeOfDay: v as number });
                  audio.tick('ui');
                }}
              >
                {l}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={t}
            onChange={(e) => set({ timeOfDay: parseFloat(e.target.value) })}
            aria-label="Time of day"
          />
        </div>
      </div>

      <div className="tb-right glass">
        <Tip text="Saved rooms" side="bottom">
          <button className={`icon-btn ${modal === 'gallery' ? 'on' : ''}`} onClick={() => set({ modal: 'gallery' })} aria-label="Gallery">
            <Icon.gallery />
          </button>
        </Tip>
        <Tip text="Save a high-resolution image" side="bottom">
          <button className="icon-btn" onClick={() => void exportImage()} aria-label="Export image">
            <Icon.camera />
          </button>
        </Tip>
        <Tip text="Focus — hide everything (F)" side="bottom" className="wide-only">
          <button className="icon-btn" onClick={() => set({ focus: true, dockOpen: false })} aria-label="Focus mode">
            <Icon.focus />
          </button>
        </Tip>
        <Tip text={muted ? 'Sound off' : 'Sound on'} side="bottom" className="wide-only">
          <button
            className="icon-btn"
            onClick={() => {
              audio.setMuted(!muted);
              set({ muted: !muted });
            }}
            aria-label={muted ? 'Unmute' : 'Mute'}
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

function Menu() {
  const [open, setOpen] = useState(false);
  const quality = useAtelier((s) => s.quality);
  const headBob = useAtelier((s) => s.headBob);
  const tod = useAtelier((s) => s.timeOfDay);
  const muted = useAtelier((s) => s.muted);
  const set = useAtelier((s) => s.set);
  const ref = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    // place the panel under the button; on phones CSS turns it into a full-width sheet
    const r = ref.current!.getBoundingClientRect();
    setPos({ top: r.bottom + 10, left: Math.max(10, Math.min(r.right - 264, window.innerWidth - 274)) });
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <Tip text="Settings" side="bottom">
        <button className={`icon-btn ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
          <Icon.menu />
        </button>
      </Tip>
      {open &&
        createPortal(
        <div className="menu-pop glass" ref={pop} style={pos ? { top: pos.top, left: pos.left } : undefined}>
          <p className="eyebrow">Quality</p>
          <div className="segmented">
            {(['low', 'balanced', 'high', 'ultra'] as Quality[]).map((q) => (
              <button
                key={q}
                className={quality === q ? 'on' : ''}
                onClick={() => {
                  if (q === quality) return;
                  set({ quality: q });
                  if (IS_TOUCH && (q === 'high' || q === 'ultra')) useAtelier.getState().notify('Sharper image · the phone may run warmer');
                }}
              >
                {q[0].toUpperCase() + q.slice(1)}
              </button>
            ))}
          </div>
          <div className="menu-time">
            <p className="eyebrow">Light</p>
            <div className="segmented">
              {(['Morning', 'Afternoon', 'Evening'] as const).map((l, i) => (
                <button key={l} className={timeLabel(tod) === l ? 'on' : ''} onClick={() => set({ timeOfDay: i / 2 })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <label className="toggle narrow-only">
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
          <button
            className="menu-item"
            onClick={() => {
              set({ onboardingStep: 0 });
              setOpen(false);
            }}
          >
            Show the introduction again
          </button>
          <button
            className="menu-item narrow-only"
            onClick={() => {
              set({ focus: true, dockOpen: false });
              setOpen(false);
            }}
          >
            Focus — hide everything
          </button>
          <div className="menu-sep" />
          <button
            className="menu-item danger"
            onClick={() => {
              set({ modal: 'reset' });
              setOpen(false);
            }}
          >
            Reset room…
          </button>
        </div>
      ,
          document.body,
        )}
    </div>
  );
}

/** Walk / Paint switch — always in the top-right corner. */
export function ModeToggle() {
  const mode = useAtelier((s) => s.mode);
  const pick = (m: 'walk' | 'paint') => {
    if (m === mode) return;
    input.primary = false;
    input.stick.set(0, 0);
    setMode(m);
    audio.tick('soft');
  };
  return (
    <div className="mode-toggle glass" role="radiogroup" aria-label="Mode">
      <span className={`mode-thumb ${mode}`} aria-hidden />
      <button role="radio" aria-checked={mode === 'walk'} className={mode === 'walk' ? 'on' : ''} onClick={() => pick('walk')}>
        <Icon.walk size={16} />
        <span>Walk</span>
      </button>
      <button role="radio" aria-checked={mode === 'paint'} className={mode === 'paint' ? 'on' : ''} onClick={() => pick('paint')}>
        <Icon.brush size={16} />
        <span>Paint</span>
      </button>
    </div>
  );
}
