import { audio } from '../lib/audio';
import { useAtelier } from '../store/useAtelierStore';

const STEPS = [
  {
    title: 'Walk',
    desk: 'Use W A S D or the arrow keys to move through the room. Hold Shift to walk a little faster.',
    touch: 'Place your left thumb anywhere on the left of the screen and slide it to walk.',
  },
  {
    title: 'Look',
    desk: 'Click the room, then move the mouse to look around. Press Esc whenever you want the cursor back.',
    touch: 'Drag with your right thumb to look around the room.',
  },
  {
    title: 'Decorate',
    desk: 'Aim at any surface and click to paint it. Press Tab for tools, colours, textures and objects.',
    touch: 'Tap a surface to paint it, or touch and hold, then drag, to paint strokes. Open Tools at the bottom for colours, textures and objects. Pinch to change the brush size.',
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
