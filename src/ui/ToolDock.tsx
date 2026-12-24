import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { swatchName } from '../lib/palette';
import { CATALOGUE, CATEGORIES, OBJECT_ORDER } from '../scene/Catalogue';
import { FURNISH_TOOLS, getState, setMode, STROKE_TOOLS, useAtelier, type ObjectKind, type Tool } from '../store/useAtelierStore';
import { Icon, type IconName } from './Icons';
import { MaterialInspector } from './MaterialInspector';
import { productPhoto, productSize } from './products';
import { Tip } from './Tip';

export const TOOLS: { id: Tool; name: string; hint: string; icon: IconName }[] = [
  { id: 'surface', name: 'Whole', hint: 'Choose a whole wall, floor or piece of furniture, then tap a colour.', icon: 'wall' },
  { id: 'brush', name: 'Brush', hint: 'Paints soft strokes where you drag.', icon: 'brush' },
  { id: 'roller', name: 'Roller', hint: 'Rolls on wide, even coats.', icon: 'roller' },
  { id: 'spray', name: 'Spray', hint: 'Sprays a fine mist of colour.', icon: 'spray' },
  { id: 'bucket', name: 'Fill', hint: 'Paints a whole surface in one go.', icon: 'bucket' },
  { id: 'eraser', name: 'Eraser', hint: 'Brings back the original surface.', icon: 'eraser' },
  { id: 'texture', name: 'Texture', hint: 'Rolls on the texture chosen below.', icon: 'texture' },
  { id: 'material', name: 'Material', hint: 'Covers a whole surface with the texture and finish chosen below.', icon: 'material' },
];

export function selectTool(id: Tool) {
  const s = getState();
  setMode(FURNISH_TOOLS.includes(id) ? 'furnish' : 'paint');
  s.set({ tool: id, carryingId: null, ...(id === 'surface' ? {} : { selectedSurface: null }) });
  audio.tick('ui');
}

/** Choose a piece of furniture to add. */
export function pickFurniture(kind: ObjectKind) {
  const s = getState();
  setMode('furnish');
  s.set({ tool: 'place', placeKind: kind, placeVariant: 0, placeRotation: 0, selectedId: null, carryingId: null });
  // on touch, close the drawer so the room is free to tap
  if (s.touch) s.set({ dockOpen: false });
  audio.tick('ui');
}

export function doUndo() {
  const l = history.undo();
  if (l) {
    getState().notify(`Undone · ${l}`);
    audio.tick('soft');
  }
}
export function doRedo() {
  const l = history.redo();
  if (l) {
    getState().notify(`Redone · ${l}`);
    audio.tick('soft');
  }
}

export function toggleDock(open?: boolean) {
  const s = getState();
  const next = open ?? !s.dockOpen;
  if (next && s.mode === 'walk') setMode('paint');
  s.set({ dockOpen: next });
  if (next && document.pointerLockElement) document.exitPointerLock();
  if (!next && !s.lockUnavailable && !s.touch && s.phase === 'studio') {
    const c = document.querySelector('canvas');
    try {
      const r = c?.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {});
    } catch {
      /* ignore */
    }
  }
  audio.tick('soft');
}

export function ToolDock() {
  const open = useAtelier((s) => s.dockOpen);
  const tool = useAtelier((s) => s.tool);
  const color = useAtelier((s) => s.color);
  const size = useAtelier((s) => s.brushSize);
  const placeKind = useAtelier((s) => s.placeKind);
  const canUndo = useAtelier((s) => s.canUndo);
  const canRedo = useAtelier((s) => s.canRedo);
  const touch = useAtelier((s) => s.touch);
  const mode = useAtelier((s) => s.mode);
  /** The panel on the right is open, for a piece of furniture or a whole surface. */
  const beside = useAtelier((s) => !!(s.selectedId || s.selectedSurface));
  const furnish = mode === 'furnish';
  const current = TOOLS.find((t) => t.id === tool) ?? TOOLS[0];
  const CurIcon = furnish ? (tool === 'place' ? Icon.plus : Icon.pointer) : Icon[current.icon];

  return (
    <div className={`dock-wrap ${open ? 'open' : beside ? 'beside' : ''} ${mode === 'walk' ? 'away' : ''}`} aria-hidden={mode === 'walk'}>
      <section className="panel dock" aria-hidden={!open} aria-label={furnish ? 'Furniture' : 'Paint'}>
        <header className="panel-head">
          <h2>{furnish ? 'Furniture' : 'Paint'}</h2>
          <button className="icon-btn on-sheet" disabled={!canUndo} onClick={doUndo} aria-label="Undo">
            <Icon.undo />
          </button>
          <button className="icon-btn on-sheet" disabled={!canRedo} onClick={doRedo} aria-label="Redo">
            <Icon.redo />
          </button>
          <button className="icon-btn" onClick={() => toggleDock(false)} aria-label={furnish ? 'Close furniture' : 'Close tools'}>
            <Icon.close />
          </button>
        </header>
        <div className="panel-scroll">{furnish ? <FurnishPanel /> : <PaintPanel />}</div>
      </section>

      <div className="handle-row">
        <Tip text="Undo">
          <button className="round-btn" disabled={!canUndo} onClick={doUndo} aria-label="Undo">
            <Icon.undo />
          </button>
        </Tip>
        <button className="handle" onClick={() => toggleDock()} aria-expanded={open} aria-label={open ? 'Hide tools' : furnish ? 'Show furniture' : 'Show tools'}>
          <CurIcon />
          <b className={furnish && tool === 'place' ? 'from-tablet' : undefined}>{furnish ? (tool === 'place' ? 'Adding' : 'Select') : current.name}</b>
          {!furnish && (
            <span className="handle-colour">
              <i style={{ background: color }} />
              <span className="handle-name">{swatchName(color)}</span>
            </span>
          )}
          {!furnish && STROKE_TOOLS.includes(tool) && <span className="handle-size">{Math.round(size * 200)} cm</span>}
          {furnish && tool === 'place' && <span className="handle-piece">{CATALOGUE[placeKind]?.name}</span>}
          <span className="handle-open">{touch ? open ? 'Close' : furnish ? 'Furniture' : 'Tools' : <kbd>Tab</kbd>}</span>
        </button>
        <Tip text="Redo">
          <button className="round-btn" disabled={!canRedo} onClick={doRedo} aria-label="Redo">
            <Icon.redo />
          </button>
        </Tip>
      </div>
    </div>
  );
}

/** Paint mode: the tools, then colour, texture and finish. */
function PaintPanel() {
  const tool = useAtelier((s) => s.tool);
  const touch = useAtelier((s) => s.touch);
  const current = TOOLS.find((t) => t.id === tool) ?? TOOLS[0];
  return (
    <>
      <section className="section">
        <div className="tools" role="radiogroup" aria-label="Paint tools">
          {TOOLS.map((t, i) => {
            const I = Icon[t.icon];
            return (
              <button key={t.id} role="radio" aria-checked={tool === t.id} className={`tool ${tool === t.id ? 'on' : ''}`} onClick={() => selectTool(t.id)}>
                <I size={20} />
                <span>{t.name}</span>
                {!touch && <kbd>{i + 1}</kbd>}
              </button>
            );
          })}
        </div>
        <p className="note">{current.hint}</p>
      </section>
      <MaterialInspector />
    </>
  );
}

/** Furnish mode: a Select tool, the furniture categories and the catalogue. */
function FurnishPanel() {
  const tool = useAtelier((s) => s.tool);
  const placeKind = useAtelier((s) => s.placeKind);
  const category = useAtelier((s) => s.category);
  const touch = useAtelier((s) => s.touch);
  const set = useAtelier((s) => s.set);
  const items = OBJECT_ORDER.filter((k) => CATALOGUE[k].category === category);
  return (
    <>
      <section className="section">
        <button className={`select-tool ${tool === 'move' ? 'on' : ''}`} aria-pressed={tool === 'move'} onClick={() => selectTool('move')}>
          <Icon.pointer size={20} />
          <span>
            <strong>Select</strong>
            Move, turn, resize, restyle, recolour or remove a piece
          </span>
        </button>
      </section>
      <section className="section">
        <div className="categories" role="tablist" aria-label="Furniture categories">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={category === c.id}
              className={category === c.id ? 'on' : ''}
              onClick={() => {
                set({ category: c.id });
                audio.tick('ui');
              }}
            >
              {c.id}
            </button>
          ))}
        </div>
        <p className="note">{CATEGORIES.find((c) => c.id === category)?.hint}</p>
        <div className="products" role="tabpanel" aria-label={category}>
          {items.map((k) => (
            <button key={k} className={`product ${tool === 'place' && placeKind === k ? 'on' : ''}`} title={CATALOGUE[k].hint} onClick={() => pickFurniture(k)}>
              <img src={productPhoto(k)} alt="" width={160} height={160} loading="lazy" draggable={false} />
              <strong>{CATALOGUE[k].name}</strong>
              <span>{productSize(k)}</span>
              <span>{CATALOGUE[k].mount === 'wall' ? 'On a wall' : CATALOGUE[k].mount === 'ceiling' ? 'On a ceiling' : CATALOGUE[k].variants.length > 1 ? `${CATALOGUE[k].variants.length} styles` : 'On the floor'}</span>
            </button>
          ))}
        </div>
        <p className="note">
          {touch
            ? 'Pick a piece, then tap the floor, a wall or a table to place it. Choose Select and tap furniture to change or remove it.'
            : 'Pick a piece, aim and click to place it. R turns it. Choose Select and click furniture to change or remove it.'}
        </p>
      </section>
    </>
  );
}
