import { useRef } from 'react';
import { audio } from '../lib/audio';
import { CATALOGUE, FURNITURE_COLOURS } from '../scene/Catalogue';
import { duplicateObject, removeObject, rotateObject, updateObject } from '../systems/PlacementSystem';
import { useAtelier, type PlacedObject } from '../store/useAtelierStore';
import { ColourChart, Section, Segmented, Slider } from './Controls';
import { Icon } from './Icons';
import { productPhoto, productSize } from './products';

const GIZMOS = [
  { id: 'translate' as const, name: 'Move' },
  { id: 'rotate' as const, name: 'Rotate' },
  { id: 'scale' as const, name: 'Scale' },
];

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

  // Dragging a slider or a colour picker changes the piece as it moves. What it was
  // before the drag is kept, so one undo goes all the way back.
  const before = useRef<Partial<PlacedObject> | null>(null);
  const drag = (patch: { scale?: number; color?: string }) => {
    if (!obj) return;
    before.current ??= 'scale' in patch ? { scale: obj.scale } : { color: obj.color };
    updateObject(obj.id, patch, false);
  };
  const drop = (patch: { scale?: number; color?: string }, label: string) => {
    if (!obj || !before.current) return;
    updateObject(obj.id, before.current, false);
    before.current = null;
    updateObject(obj.id, patch, true, label);
  };

  const grab = () => {
    if (!obj) return;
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
  };

  return (
    <aside className={`panel inspector ${open ? 'open' : ''} ${carrying ? 'carrying' : ''}`} aria-hidden={!open} aria-label="Selected furniture">
      {obj && item && (
        <>
          <header className="panel-head">
            <h2>{item.name}</h2>
            <button className="icon-btn" onClick={() => set({ selectedId: null, carryingId: null })} aria-label="Close">
              <Icon.close />
            </button>
          </header>
          <div className="panel-scroll">
            <section className="section">
              <div className="piece">
                <img src={productPhoto(obj.kind, obj.variant)} alt="" width={96} height={96} draggable={false} />
                <p>
                  {carrying
                    ? touch
                      ? 'Tap where it should go.'
                      : 'Aim where it should go and click to set it down.'
                    : locked
                      ? 'Press Esc to free the cursor and adjust.'
                      : item.hint}
                  <span>{productSize(obj.kind, obj.variant, obj.scale)}</span>
                </p>
              </div>
              <div className="row">
                <button className="primary-btn" onClick={grab}>
                  <Icon.move size={16} />
                  Move
                </button>
                <button className="ghost-btn" onClick={() => duplicateObject(obj.id)}>
                  <Icon.copy size={16} />
                  Duplicate
                </button>
                <button
                  className="ghost-btn danger square"
                  onClick={() => {
                    removeObject(obj.id);
                    audio.tick('soft');
                  }}
                  aria-label="Remove"
                  title="Remove"
                >
                  <Icon.trash size={16} />
                </button>
              </div>
            </section>

            {item.variants.length > 1 && (
              <Section title="Style">
                <div className="thumbs styles">
                  {item.variants.map((name, i) => (
                    <button key={name} className={`thumb ${obj.variant === i ? 'on' : ''}`} aria-pressed={obj.variant === i} onClick={() => updateObject(obj.id, { variant: i }, true, 'Restyle')}>
                      <img src={productPhoto(obj.kind, i)} alt="" width={96} height={96} draggable={false} />
                      <span>{/^\d+$/.test(name) ? `Print ${name}` : name}</span>
                    </button>
                  ))}
                </div>
              </Section>
            )}

            {item.tint && (
              <Section title="Colour">
                <ColourChart
                  value={obj.color ?? item.tint}
                  colours={FURNITURE_COLOURS}
                  onPick={(hex) => {
                    updateObject(obj.id, { color: hex }, true, 'Recolour');
                    audio.tick('ui');
                  }}
                  onCustom={(hex) => drag({ color: hex })}
                  onCustomDone={(hex) => drop({ color: hex }, 'Recolour')}
                />
              </Section>
            )}

            <Section title="Turn">
              <div className="row">
                <button className="ghost-btn" onClick={() => rotateObject(obj.id, 1)} aria-label="Turn 15° left">
                  <Icon.rotateL size={16} />
                  15°
                </button>
                <button className="ghost-btn" onClick={() => rotateObject(obj.id, -1)} aria-label="Turn 15° right">
                  <Icon.rotateR size={16} />
                  15°
                </button>
                <button className="ghost-btn" onClick={() => rotateObject(obj.id, -1, 90)} aria-label="Turn a quarter">
                  <Icon.rotateR size={16} />
                  90°
                </button>
              </div>
            </Section>

            <Section title="Size" value={`${Math.round(obj.scale * 100)}%`}>
              <Slider
                min={0.5}
                max={2}
                step={0.05}
                value={obj.scale}
                onChange={(e) => drag({ scale: parseFloat(e.target.value) })}
                onPointerUp={(e) => drop({ scale: parseFloat(e.currentTarget.value) }, 'Resize')}
                onKeyUp={(e) => drop({ scale: parseFloat(e.currentTarget.value) }, 'Resize')}
                aria-label="Object size"
              />
            </Section>

            <Section title="Handles in the room" className="from-tablet">
              <Segmented label="Handles in the room" options={GIZMOS} value={mode} onPick={(id) => set({ gizmoMode: id })} />
            </Section>
          </div>
        </>
      )}
    </aside>
  );
}
