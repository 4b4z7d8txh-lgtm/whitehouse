import type { ReactNode } from 'react';
import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { swatchName } from '../lib/palette';
import { CATALOGUE, CATEGORIES, OBJECT_ORDER, type Category } from '../scene/Catalogue';
import { FURNISH_TOOLS, getState, setMode, useAtelier, type ObjectKind, type Tool } from '../store/useAtelierStore';
import { Icon, type IconName } from './Icons';
import { MaterialInspector } from './MaterialInspector';
import { Tip } from './Tip';

export const TOOLS: { id: Tool; name: string; hint: string; icon: IconName }[] = [
  { id: 'surface', name: 'Whole', hint: 'Pick a whole wall, floor or piece of furniture, then tap colours', icon: 'wall' },
  { id: 'brush', name: 'Brush', hint: 'Soft brush strokes — click and drag', icon: 'brush' },
  { id: 'roller', name: 'Roller', hint: 'Wide, even coats of paint', icon: 'roller' },
  { id: 'spray', name: 'Spray', hint: 'A fine mist of colour', icon: 'spray' },
  { id: 'bucket', name: 'Fill', hint: 'Fill a whole surface in one click', icon: 'bucket' },
  { id: 'eraser', name: 'Eraser', hint: 'Bring back the original surface', icon: 'eraser' },
  { id: 'texture', name: 'Texture', hint: 'Roll on a patterned texture', icon: 'texture' },
  { id: 'material', name: 'Material', hint: 'Dress a whole surface in texture and finish', icon: 'material' },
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
  const furnish = mode === 'furnish';
  const current = TOOLS.find((t) => t.id === tool) ?? TOOLS[0];
  const CurIcon = furnish ? (tool === 'place' ? Icon.plus : Icon.pointer) : Icon[current.icon];

  const undoRedo = (
    <>
      <span className="dock-sep" />
      <Tip text="Undo the last change">
        <button className="tool" disabled={!canUndo} onClick={doUndo} aria-label="Undo">
          <Icon.undo />
          <span className="tool-name">Undo</span>
        </button>
      </Tip>
      <Tip text="Redo">
        <button className="tool" disabled={!canRedo} onClick={doRedo} aria-label="Redo">
          <Icon.redo />
          <span className="tool-name">Redo</span>
        </button>
      </Tip>
    </>
  );

  return (
    <div className={`dock-wrap ${open ? 'open' : ''} ${mode === 'walk' ? 'away' : ''}`} aria-hidden={mode === 'walk'}>
      <div className="dock glass" aria-hidden={!open}>
        {furnish ? (
          <FurnishPanel undoRedo={undoRedo} />
        ) : (
          <>
            <div className="dock-tools">
              {TOOLS.map((t, i) => {
                const I = Icon[t.icon];
                return (
                  <Tip key={t.id} text={t.hint}>
                    <button className={`tool ${tool === t.id ? 'on' : ''}`} onClick={() => selectTool(t.id)} aria-label={t.name}>
                      <I />
                      <span className="tool-name">{t.name}</span>
                      {!touch && <kbd>{i + 1}</kbd>}
                    </button>
                  </Tip>
                );
              })}
              {undoRedo}
            </div>
            <div className="dock-body">
              <MaterialInspector />
            </div>
          </>
        )}
      </div>

      <div className="handle-row">
        <button className="quick-btn glass" disabled={!canUndo} onClick={doUndo} aria-label="Undo">
          <Icon.undo size={18} />
        </button>
        <button className="dock-handle glass" onClick={() => toggleDock()} aria-label={open ? 'Hide tools' : furnish ? 'Show furniture' : 'Show tools'}>
          <span className="handle-tool">
            <CurIcon size={16} />
            {furnish ? (tool === 'place' ? 'Adding' : 'Select') : current.name}
          </span>
          {!furnish && (
            <>
              <span className="handle-dot" style={{ background: color }} />
              <span className="handle-meta">{swatchName(color)}</span>
              {tool !== 'bucket' && tool !== 'material' && tool !== 'surface' && <span className="handle-meta">{Math.round(size * 200)} cm</span>}
            </>
          )}
          {furnish && tool === 'place' && <span className="handle-meta">{CATALOGUE[placeKind]?.name}</span>}
          <span className="handle-key">{touch ? (open ? 'Close' : furnish ? 'Furniture' : 'Tools') : <kbd>Tab</kbd>}</span>
        </button>
        <button className="quick-btn glass" disabled={!canRedo} onClick={doRedo} aria-label="Redo">
          <Icon.redo size={18} />
        </button>
      </div>
    </div>
  );
}

/** Furnish mode: a Select tool, the furniture categories and the catalogue. */
function FurnishPanel({ undoRedo }: { undoRedo: ReactNode }) {
  const tool = useAtelier((s) => s.tool);
  const placeKind = useAtelier((s) => s.placeKind);
  const category = useAtelier((s) => s.category);
  const touch = useAtelier((s) => s.touch);
  const set = useAtelier((s) => s.set);
  const items = OBJECT_ORDER.filter((k) => CATALOGUE[k].category === category);
  return (
    <>
      <div className="dock-tools furnish-tools">
        <Tip text="Select furniture to move, turn, resize, restyle, recolour or remove">
          <button className={`tool ${tool === 'move' ? 'on' : ''}`} onClick={() => selectTool('move')} aria-label="Select">
            <Icon.pointer />
            <span className="tool-name">Select</span>
          </button>
        </Tip>
        <span className="dock-sep" />
        <div className="cat-chips" role="tablist" aria-label="Furniture categories">
          {CATEGORIES.map((c) => (
            <Tip key={c.id} text={c.hint}>
              <button
                role="tab"
                aria-selected={category === c.id}
                className={`chip ${category === c.id ? 'on' : ''}`}
                onClick={() => {
                  set({ category: c.id });
                  audio.tick('ui');
                }}
              >
                {c.id}
              </button>
            </Tip>
          ))}
        </div>
        {undoRedo}
      </div>
      <div className="dock-body">
        <div className="catalogue">
          {items.map((k) => (
            <Tip key={k} text={CATALOGUE[k].hint}>
              <button className={`object-card ${tool === 'place' && placeKind === k ? 'on' : ''}`} onClick={() => pickFurniture(k)}>
                <CategoryGlyph category={CATALOGUE[k].category} kind={k} />
                <span>{CATALOGUE[k].name}</span>
                <em>{CATALOGUE[k].mount === 'wall' ? 'On a wall' : CATALOGUE[k].mount === 'ceiling' ? 'On a ceiling' : CATALOGUE[k].variants.length > 1 ? `${CATALOGUE[k].variants.length} styles` : 'Floor'}</em>
              </button>
            </Tip>
          ))}
          <p className="catalogue-hint">
            {touch
              ? 'Pick a piece, then tap the floor, a wall or a table to place it. Choose Select and tap furniture to change or remove it.'
              : 'Pick a piece, aim and click to place · R to turn · Select, then click furniture to change or remove it'}
          </p>
        </div>
      </div>
    </>
  );
}

/** Tiny line drawings for the furniture catalogue. */
function CategoryGlyph({ category, kind }: { category: Category; kind: ObjectKind }) {
  const specific: Record<string, ReactNode> = {
    artwork: (
      <>
        <rect x="9" y="5" width="14" height="22" />
        <rect x="12" y="9" width="8" height="12" />
      </>
    ),
    mirror: <circle cx="16" cy="16" r="10" />,
    plant: (
      <>
        <path d="M11 20h10l-1.5 8h-7z" />
        <path d="M16 20c0-5-4-8-8-9 0 4 3 8 8 9zM16 20c0-6 3-10 8-11 0 5-3 10-8 11zM16 20V8" />
      </>
    ),
    vase: <path d="M13 5h6M13.5 5c0 3-4 5-4 11 0 6 3 10 6.5 10S22.5 22 22.5 16c0-6-4-8-4-11" />,
    rug: (
      <>
        <ellipse cx="16" cy="18" rx="12" ry="6" />
        <ellipse cx="16" cy="18" rx="7" ry="3.2" />
      </>
    ),
    curtains: <path d="M5 5h22M7 5c0 8 1 16 3 22M25 5c0 8-1 16-3 22M7 5c3 6 5 9 7 10M25 5c-3 6-5 9-7 10" />,
    clock: (
      <>
        <circle cx="16" cy="16" r="10" />
        <path d="M16 10v6l4 2" />
      </>
    ),
    bed: <path d="M5 24V10M5 16h22v8M5 20h22M8 16v-3h6v3" />,
    wardrobe: <path d="M8 4h16v24H8zM16 4v24M14 16h0M18 16h0" />,
    toilet: <path d="M11 5h10v8H11zM8 13h16c0 5-3 8-6 8v6h-4v-6c-3 0-6-3-6-8z" />,
    bath: <path d="M4 14h24v4c0 4-3 7-7 7H11c-4 0-7-3-7-7zM7 14V8a3 3 0 0 1 6 0M9 25l-1 3M23 25l1 3" />,
    shower: <path d="M8 28V6h8M16 6v4M12 12h8M13 15v2M16 15v3M19 15v2M24 28V12" />,
    basin: <path d="M6 12h20c0 5-4 8-10 8S6 17 6 12zM16 20v8M16 7v5" />,
    fridge: <path d="M9 4h14v24H9zM9 12h14M12 7v3M12 15v5" />,
    cooker: <path d="M6 10h20v18H6zM6 14h20M10 18h12v7H10zM10 7h0M16 7h0M22 7h0" />,
    washer: (
      <>
        <rect x="7" y="5" width="18" height="22" />
        <circle cx="16" cy="17" r="6" />
        <path d="M7 9h18" />
      </>
    ),
    tv: <path d="M5 7h22v15H5zM12 26h8M16 22v4" />,
    fireplace: <path d="M5 8h22v3H5zM7 11v17M25 11v17M11 28V17h10v11M14 26c0-3 2-4 2-6 1 2 2 3 2 6" />,
    pendant: <path d="M16 3v10M9 22a7 7 0 0 1 14 0zM14 25h4" />,
    tableLamp: <path d="M11 6h10l3 8H8zM16 14v4M11 26a5 5 0 0 1 10 0z" />,
    floorLamp: <path d="M11 4h10l2.5 6h-15zM16 10v18M11 28l5-10 5 10" />,
    diningChair: <path d="M10 4v24M22 16v12M10 16h12M10 4h4v12" />,
    barStool: <path d="M10 8h12M12 8l-2 20M20 8l2 20M11 20h10" />,
    desk: <path d="M4 12h24M6 12v14M26 12v14M18 12v8h8" />,
    officeChair: <path d="M11 4h10v10H11zM9 17h14M16 17v6M10 27l6-4 6 4" />,
    bookcase: <path d="M8 4h16v24H8zM8 10h16M8 16h16M8 22h16M11 10V6M13 10V7M19 16v-4" />,
    radiator: <path d="M6 9h20v14H6zM10 9v14M14 9v14M18 9v14M22 9v14" />,
    towelRail: <path d="M10 4v24M22 4v24M10 9h12M10 14h12M10 19h12M10 24h12" />,
    cushion: <path d="M7 9c3-2 15-2 18 0 2 3 2 11 0 14-3 2-15 2-18 0-2-3-2-11 0-14z" />,
  };
  const generic: Record<Category, ReactNode> = {
    Living: <path d="M7 15V11a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4M4 17a2 2 0 0 1 4 0v2h16v-2a2 2 0 0 1 4 0v6H4zM7 23v3M25 23v3" />,
    Dining: <path d="M4 13h24M7 13v13M25 13v13M10 9h12" />,
    Kitchen: <path d="M5 10h22v18H5zM5 14h22M16 14v14M13 20h0M19 20h0M12 6h8" />,
    Bedroom: <path d="M5 24V10M5 16h22v8M5 20h22M8 16v-3h6v3" />,
    Bathroom: <path d="M4 14h24v4c0 4-3 7-7 7H11c-4 0-7-3-7-7zM7 14V8a3 3 0 0 1 6 0" />,
    Office: <path d="M4 12h24M6 12v14M26 12v14" />,
    Storage: <path d="M6 8h20v18H6zM6 14h20M6 20h20" />,
    Lighting: <path d="M16 3v10M9 22a7 7 0 0 1 14 0z" />,
    Decor: <path d="M9 5h14v22H9zM12 9h8v12h-8z" />,
  };
  return (
    <svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
      {specific[kind] ?? generic[category]}
    </svg>
  );
}
