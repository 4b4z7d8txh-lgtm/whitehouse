import { audio } from '../lib/audio';
import { useAtelier } from '../store/useAtelierStore';

const STEPS = [
  {
    title: 'Walk',
    desk: 'Use W A S D or the arrow keys to move through the house, and walk up the stairs to the bedrooms. Hold Shift to go faster. The room name at the top left jumps you to any room.',
    touch: 'Put two fingers on the screen and slide them up to walk forward, or down to step back. Tap the room name at the top left to jump to any room.',
  },
  {
    title: 'Look',
    desk: 'Click the room, then move the mouse to look around. Press Esc whenever you want the cursor back.',
    touch: 'Drag with one finger to look around — the view follows your finger, like turning a photo.',
  },
  {
    title: 'Decorate',
    desk: 'Paint (Space) colours any wall, floor or piece of furniture — press Tab for tools and colours. Furnish (E) opens the furniture catalogue: click to place, or Select a piece to move, restyle, recolour or remove it.',
    touch: 'Paint: tap a wall, then a colour, to repaint it all at once. Furnish: open Furniture to add pieces, or choose Select and tap any piece to move, restyle, recolour or remove it.',
  },
];

/** Three quiet first-run cards: Walk, Look, Decorate. */
export function Onboarding() {
  const step = useAtelier((s) => s.onboardingStep);
  const phase = useAtelier((s) => s.phase);
  const touch = useAtelier((s) => s.touch);
  const set = useAtelier((s) => s.set);
  if (phase !== 'studio' || step >= STEPS.length) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div className="onboarding glass" key={step} role="dialog" aria-label={s.title}>
      <div className="onb-steps">
        {STEPS.map((x, i) => (
          <span key={x.title} className={i === step ? 'on' : i < step ? 'done' : ''}>
            {String(i + 1).padStart(2, '0')} {x.title}
          </span>
        ))}
      </div>
      <h2>{s.title}</h2>
      <p>{touch ? s.touch : s.desk}</p>
      <div className="onb-actions">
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
          {last ? 'Begin' : 'Continue'}
        </button>
      </div>
    </div>
  );
}
