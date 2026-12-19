import { audio } from '../lib/audio';
import { CATALOGUE, FURNITURE_COLOURS } from '../scene/Catalogue';
import { duplicateObject, removeObject, rotateObject, updateObject } from '../systems/PlacementSystem';
import { useAtelier } from '../store/useAtelierStore';
import { Icon } from './Icons';
import { Tip } from './Tip';

/** Right-hand inspector, shown only while an object is selected. */
export function ObjectInspector() {
  const selectedId = useAtelier((s) => s.selectedId);
  const obj = useAtelier((s) => s.objects.find((o) => o.id === s.selectedId));
  const mode = useAtelier((s) => s.gizmoMode);
  const carrying = useAtelier((s) => s.carryingId);
  const locked = useAtelier((s) => s.locked);
  const set = useAtelier((s) => s.set);
  const furnish = useAtelier((s) => s.mode === 'furnish');
  const touch = useAtelier((s) => s.touch);
  const open = !!selectedId && !!obj && furnish;
  const item = obj ? CATALOGUE[obj.kind] : null;

  return (
    <aside className={`inspector glass ${open ? 'open' : ''}`} aria-hidden={!open}>
      {obj && item && (
        <>
          <header>
            <div>
              <p className="eyebrow">Selected</p>
              <h3>{item.name}</h3>
            </div>
            <button className="icon-btn" onClick={() => set({ selectedId: null, carryingId: null })} aria-label="Close inspector">
              <Icon.close size={16} />
            </button>
          </header>
          <p className="inspector-note">
            {carrying
              ? touch
                ? 'Tap where it should go.'
                : 'Aim where it should go and click to set it down.'
              : locked
                ? 'Press Esc to free the cursor and adjust.'
                : item.hint}
          </p>

          <div className="inspector-actions top">
            <button
              className="primary-btn"
              onClick={() => {
                set({ carryingId: obj.id, placeRotation: 0, tool: 'move' });
                if (!touch) {
                  const c = document.querySelector('canvas');
                  try {
                    (c?.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {});
                  } catch {
                    /* ignore */
                  }
                }
                audio.tick('select');
              }}
            >
              <Icon.hand size={16} /> Move
            </button>
            <button
              className="ghost-btn danger"
              onClick={() => {
                removeObject(obj.id);
                audio.tick('soft');
              }}
            >
              <Icon.trash size={16} /> Remove
            </button>
          </div>

          {item.variants.length > 1 && (
            <div className="field">
              <span className="eyebrow">Style</span>
              <div className="sp-chips">
                {item.variants.map((name, i) => (
                  <button key={name} className={`chip ${obj.variant === i ? 'on' : ''}`} onClick={() => updateObject(obj.id, { variant: i }, true, 'Restyle')}>
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {item.tint && (
            <div className="field">
              <span className="eyebrow">Colour</span>
              <div className="sp-palette">
                {FURNITURE_COLOURS.map((hex) => (
                  <button
                    key={hex}
                    className={`swatch ${(obj.color ?? item.tint) === hex ? 'on' : ''}`}
                    style={{ background: hex }}
                    aria-label={hex}
                    onClick={() => {
                      updateObject(obj.id, { color: hex }, true, 'Recolour');
                      audio.tick('ui');
                    }}
                  />
                ))}
                <label className="swatch custom sp-custom" style={{ background: obj.color ?? item.tint }} aria-label="Custom colour">
                  <Icon.pipette size={13} />
                  <input
                    type="color"
                    value={obj.color ?? item.tint}
                    onChange={(e) => updateObject(obj.id, { color: e.target.value }, false)}
                    onBlur={(e) => updateObject(obj.id, { color: e.target.value }, true, 'Recolour')}
                  />
                </label>
              </div>
            </div>
          )}

          <div className="field wide-only">
            <span className="eyebrow">Adjust with</span>
            <div className="segmented">
              {(['translate', 'rotate', 'scale'] as const).map((m) => (
                <button key={m} className={mode === m ? 'on' : ''} onClick={() => set({ gizmoMode: m })}>
                  {m === 'translate' ? 'Move' : m === 'rotate' ? 'Rotate' : 'Scale'}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="eyebrow">Turn</span>
            <div className="row">
              <Tip text="Turn 15° left">
                <button className="ghost-btn" onClick={() => rotateObject(obj.id, 1)}>
                  <Icon.rotateL size={16} /> 15°
                </button>
              </Tip>
              <Tip text="Turn 15° right">
                <button className="ghost-btn" onClick={() => rotateObject(obj.id, -1)}>
                  <Icon.rotateR size={16} /> 15°
                </button>
              </Tip>
              <Tip text="Turn a quarter">
                <button className="ghost-btn" onClick={() => rotateObject(obj.id, -1, 90)}>
                  <Icon.rotateR size={16} /> 90°
                </button>
              </Tip>
            </div>
          </div>

          <div className="field">
            <span className="eyebrow">
              Size <span className="mi-current">{Math.round(obj.scale * 100)}%</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={obj.scale}
              onChange={(e) => updateObject(obj.id, { scale: parseFloat(e.target.value) }, false)}
              onPointerUp={(e) => updateObject(obj.id, { scale: parseFloat((e.target as HTMLInputElement).value) }, true, 'Resize')}
              aria-label="Object size"
            />
          </div>

          <div className="inspector-actions">
            <button className="ghost-btn" onClick={() => duplicateObject(obj.id)}>
              <Icon.copy size={16} /> Duplicate
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
