import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { FINISHES, PALETTE, swatchName, TEXTURES, type FinishKind, type TextureKind } from '../lib/palette';
import { bumpForTexture, fillSurface, surfaces } from '../lib/paint';
import { getState, useAtelier } from '../store/useAtelierStore';
import { Icon } from './Icons';

/** Recolour the chosen surface in one go with the current colour, pattern and finish. */
function apply(patch: { color?: string; texture?: TextureKind; finish?: FinishKind }) {
  const s = getState();
  s.set(patch);
  const surface = s.selectedSurface ? surfaces.get(s.selectedSurface) : null;
  if (!surface) return;
  const color = patch.color ?? s.color;
  const texture = patch.texture ?? s.texture;
  const finish = patch.finish ?? s.finish;
  fillSurface(surface, texture, color, `Recolour ${surface.label}`, { finish, bump: bumpForTexture(texture) });
  audio.tick('fill');
}

/**
 * Whole-surface panel: pick a wall (or any surface) with the Whole tool,
 * then every tap here repaints all of it at once.
 */
export function SurfacePanel() {
  const selected = useAtelier((s) => s.selectedSurface);
  const tool = useAtelier((s) => s.tool);
  const color = useAtelier((s) => s.color);
  const texture = useAtelier((s) => s.texture);
  const finish = useAtelier((s) => s.finish);
  const canUndo = useAtelier((s) => s.canUndo);
  const set = useAtelier((s) => s.set);
  const surface = selected ? surfaces.get(selected) : null;
  const open = !!surface && tool === 'surface';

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
          <p className="inspector-note">Tap a colour and the whole {surface.label.toLowerCase()} changes at once.</p>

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
                  onClick={() => apply({ color: w.hex })}
                />
              ))}
              <label className="swatch custom sp-custom" style={{ background: color }} aria-label="Custom colour">
                <Icon.pipette size={13} />
                <input type="color" value={color} onChange={(e) => set({ color: e.target.value })} onBlur={(e) => apply({ color: e.target.value })} />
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
