import type { ReactNode } from 'react';
import { audio } from '../lib/audio';
import { useAtelier } from '../store/useAtelierStore';
import { Icon } from './Icons';

const key = (k: string) => <kbd key={k}>{k}</kbd>;
/** A fingertip on the glass, sliding across. */
const swipe = (
  <svg viewBox="0 0 96 64" width="96" height="64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="48" cy="32" r="8" fill="currentColor" stroke="none" />
    <path d="M30 32H12m6-6-6 6 6 6M66 32h18m-6-6 6 6-6 6" />
  </svg>
);
/** The walking stick, pushed forward. */
const stick = (
  <svg viewBox="0 0 96 64" width="96" height="64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="48" cy="32" r="27" />
    <circle cx="48" cy="23" r="11" fill="currentColor" stroke="none" />
    <path d="M12 38v-14m-5 5 5-5 5 5M84 38v-14m-5 5 5-5 5 5" />
  </svg>
);

const STEPS: { title: string; desk: string; touch: string; deskArt: ReactNode; touchArt: ReactNode }[] = [
  {
    title: 'Walk',
    desk: 'Use W A S D or the arrow keys to move through the house, and walk up the stairs to the bedrooms. Hold Shift to go faster. The room name at the top left opens the floor plan: click any room to go there.',
    touch: 'Push the stick at the bottom left to walk in any direction. Push it all the way to go faster. The room name at the top left opens the floor plan: tap any room to go there.',
    deskArt: (
      <span className="keys">
        {key('W')}
        <span>{['A', 'S', 'D'].map(key)}</span>
      </span>
    ),
    touchArt: stick,
  },
  {
    title: 'Look around',
    desk: 'Click the room, then move the mouse to look around. Press Esc whenever you want the cursor back.',
    touch: 'Drag anywhere else on the room to look around, even while you walk. The view follows your finger, like turning a photo.',
    deskArt: (
      <svg viewBox="0 0 96 64" width="96" height="64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="36" y="12" width="24" height="40" rx="12" />
        <path d="M48 20v7M24 32H8m6-6-6 6 6 6M72 32h16m-6-6 6 6-6 6" />
      </svg>
    ),
    touchArt: swipe,
  },
  {
    title: 'Paint and furnish',
    desk: 'Paint (Space) colours any wall, floor or piece of furniture. Press Tab for the tools and colours. Furnish (E) opens the catalogue: click to place a piece, or use Select to move, restyle, recolour or remove one.',
    touch: 'Paint: tap a wall, then a colour, to repaint it all at once. Furnish: open Furniture to add pieces, or choose Select and tap any piece to move, restyle, recolour or remove it.',
    deskArt: (
      <span className="pair">
        <Icon.brush size={36} />
        <Icon.sofa size={40} />
      </span>
    ),
    touchArt: (
      <span className="pair">
        <Icon.brush size={36} />
        <Icon.sofa size={40} />
      </span>
    ),
  },
];

/** Three first-run cards: walk, look, paint and furnish. */
export function Onboarding() {
  const step = useAtelier((s) => s.onboardingStep);
  const phase = useAtelier((s) => s.phase);
  const touch = useAtelier((s) => s.touch);
  const set = useAtelier((s) => s.set);
  if (phase !== 'studio' || step >= STEPS.length) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div className={`onboarding ${touch ? 'over-stick' : ''}`} role="dialog" aria-label={s.title}>
      <div className="onb-body" key={step}>
        <div className="onb-art">{touch ? s.touchArt : s.deskArt}</div>
        <div>
          <h2>{s.title}</h2>
          <p>{touch ? s.touch : s.desk}</p>
        </div>
      </div>
      <div className="onb-actions">
        <span className="onb-count" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((x, i) => (
            <i key={x.title} className={i === step ? 'on' : ''} />
          ))}
        </span>
        <button className="text-btn" onClick={() => set({ onboardingStep: 3 })}>
          Skip
        </button>
        <button
          className="primary-btn"
          onClick={() => {
            audio.tick('ui');
            set({ onboardingStep: step + 1 });
            if (last && !touch) {
              const c = document.querySelector('canvas');
              try {
                (c?.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {});
              } catch {
                /* ignore */
              }
            }
          }}
        >
          {last ? 'Start designing' : 'Next'}
        </button>
      </div>
    </div>
  );
}
