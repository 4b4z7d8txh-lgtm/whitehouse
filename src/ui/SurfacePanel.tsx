import { useEffect, useState } from 'react';
import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { FINISHES, FLOORS, type FinishKind, type TextureKind } from '../lib/palette';
import { bumpForTexture, fillSurface, surfaces } from '../lib/paint';
import { getState, useAtelier } from '../store/useAtelierStore';
import { ColourChart, Section, Segmented } from './Controls';
import { Icon } from './Icons';
import { CHART, FAMILY, TextureGrid, TextureThumb } from './MaterialInspector';

/**
 * The pattern and finish chosen in this panel. They start fresh each time a
 * new surface is picked, so one surface's look never spills onto the next.
 */
const look = { texture: 'solid' as TextureKind, finish: 'matte' as FinishKind };

/** Recolour the chosen surface in one go with the current colour, pattern and finish. */
function apply(patch: { color?: string; texture?: TextureKind; finish?: FinishKind }, close = false) {
  const s = getState();
  if (patch.color) s.set({ color: patch.color });
  if (patch.texture) look.texture = patch.texture;
  if (patch.finish) look.finish = patch.finish;
  const surface = s.selectedSurface ? surfaces.get(s.selectedSurface) : null;
  if (!surface) return;
  const color = patch.color ?? s.color;
  fillSurface(surface, look.texture, color, `Recolour ${surface.label}`, { finish: look.finish, bump: bumpForTexture(look.texture, color) });
  audio.tick('fill');
  // a colour or a floor is the final choice: close the panel and show the room
  if (close) s.set({ selectedSurface: null });
  else bump();
}

let bump = () => {};

/**
 * Whole-surface panel: pick a wall (or any surface) with the Whole tool,
 * then every tap here repaints all of it at once.
 */
export function SurfacePanel() {
  const selected = useAtelier((s) => s.selectedSurface);
  const tool = useAtelier((s) => s.tool);
  const color = useAtelier((s) => s.color);
  const [, rerender] = useState(0);
  bump = () => rerender((n) => n + 1);
  useEffect(() => {
    // fresh pattern and finish for each newly picked surface
    const sf = selected ? surfaces.get(selected) : null;
    look.texture = 'solid';
    look.finish = sf ? sf.finish : 'matte';
    rerender((n) => n + 1);
  }, [selected]);
  const texture = look.texture;
  const finish = look.finish;
  const canUndo = useAtelier((s) => s.canUndo);
  const set = useAtelier((s) => s.set);
  const surface = selected ? surfaces.get(selected) : null;
  const open = !!surface && tool === 'surface';
  const isFloor = !!surface && surface.id.endsWith('-floor');

  const what = surface?.label.toLowerCase() ?? '';

  return (
    <aside className={`panel inspector ${open ? 'open' : ''}`} aria-hidden={!open} aria-label="Whole surface">
      {surface && (
        <>
          <header className="panel-head">
            <h2>{surface.label}</h2>
            <button
              className="icon-btn"
              disabled={!canUndo}
              onClick={() => {
                const l = history.undo();
                if (l) audio.tick('soft');
              }}
              aria-label="Undo"
            >
              <Icon.undo />
            </button>
            <button className="icon-btn" onClick={() => set({ selectedSurface: null })} aria-label="Done">
              <Icon.close />
            </button>
          </header>
          <div className="panel-scroll">
            {isFloor && (
              <Section title="Flooring" note={`Tap one to lay it across the whole ${what}.`}>
                <div className="thumbs">
                  {FLOORS.map((f) => {
                    const on = f.texture === texture && f.color === color;
                    return (
                      <button key={f.name} className={`thumb ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => apply({ texture: f.texture, color: f.color, finish: f.finish }, true)}>
                        <TextureThumb kind={f.texture} color={f.color} />
                        <span>{f.name}</span>
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}

            <Section title="Colour" note={isFloor ? undefined : `Tap one to repaint the whole ${what}.`}>
              <ColourChart
                value={color}
                colours={CHART}
                rows={FAMILY}
                onPick={(hex) => apply({ color: hex }, true)}
                onCustom={(hex) => set({ color: hex })}
                onCustomDone={(hex) => apply({ color: hex }, true)}
              />
            </Section>

            <Section title="Finish">
              <Segmented label="Finish" options={FINISHES} value={finish} onPick={(id) => apply({ finish: id })} />
            </Section>

            <Section title="Pattern">
              <TextureGrid color={color} value={texture} onPick={(id) => apply({ texture: id })} />
            </Section>
          </div>
        </>
      )}
    </aside>
  );
}
