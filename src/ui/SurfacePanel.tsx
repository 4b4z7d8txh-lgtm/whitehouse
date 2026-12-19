import { useEffect, useState } from 'react';
import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { FINISHES, FLOORS, PALETTE, swatchName, TEXTURES, type FinishKind, type TextureKind } from '../lib/palette';
import { TextureThumb } from './MaterialInspector';
import { bumpForTexture, fillSurface, surfaces } from '../lib/paint';
import { getState, useAtelier } from '../store/useAtelierStore';
import { Icon } from './Icons';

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
  fillSurface(surface, look.texture, color, `Recolour ${surface.label}`, { finish: look.finish, bump: bumpForTexture(look.texture) });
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

  return (
    <aside className={`inspector surface-panel glass ${open ? 'open' : ''}`} aria-hidden={!open}>
      {surface && (
        <>
          <header>
            <div>
              <p className="eyebrow">Whole surface</p>
              <h3>{surface.label}</h3>
            </div>
            <button className="icon-btn" onClick={() => set({ selectedSurface: null })} aria-label="Done">
              <Icon.close size={16} />
            </button>
          </header>
          <p className="inspector-note">
            Tap a {isFloor ? 'floor or a ' : ''}colour and the whole {surface.label.toLowerCase()} changes at once.
          </p>

          {isFloor && (
            <div className="field">
              <span className="eyebrow">Flooring</span>
              <div className="sp-floors">
                {FLOORS.map((f) => (
                  <button
                    key={f.name}
                    className={`floor-card ${f.texture === texture && f.color === color ? 'on' : ''}`}
                    onClick={() => apply({ texture: f.texture, color: f.color, finish: f.finish }, true)}
                  >
                    <TextureThumb kind={f.texture} color={f.color} />
                    <span>{f.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <span className="eyebrow">
              Colour <span className="mi-current">{swatchName(color)}</span>
            </span>
            <div className="sp-palette">
              {PALETTE.flatMap((g) => g.swatches).map((w) => (
                <button
                  key={w.hex}
                  className={`swatch ${w.hex === color ? 'on' : ''}`}
                  style={{ background: w.hex }}
                  aria-label={w.name}
                  onClick={() => apply({ color: w.hex }, true)}
                />
              ))}
              <label className="swatch custom sp-custom" style={{ background: color }} aria-label="Custom colour">
                <Icon.pipette size={13} />
                <input type="color" value={color} onChange={(e) => set({ color: e.target.value })} onBlur={(e) => apply({ color: e.target.value }, true)} />
              </label>
            </div>
          </div>

          <div className="field">
            <span className="eyebrow">Finish</span>
            <div className="segmented small">
              {FINISHES.map((f) => (
                <button key={f.id} className={f.id === finish ? 'on' : ''} onClick={() => apply({ finish: f.id })}>
                  {f.name}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="eyebrow">Pattern</span>
            <div className="sp-chips">
              {TEXTURES.map((t) => (
                <button key={t.id} className={`chip ${t.id === texture ? 'on' : ''}`} onClick={() => apply({ texture: t.id })}>
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div className="inspector-actions">
            <button
              className="ghost-btn"
              disabled={!canUndo}
              onClick={() => {
                const l = history.undo();
                if (l) audio.tick('soft');
              }}
            >
              <Icon.undo size={16} /> Undo
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
