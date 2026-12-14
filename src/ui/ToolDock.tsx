import type { ReactNode } from 'react';
import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { swatchName } from '../lib/palette';
import { CATALOGUE, OBJECT_ORDER } from '../scene/Decor';
import { getState, setMode, useAtelier, type Tool } from '../store/useAtelierStore';
import { Icon, type IconName } from './Icons';
import { MaterialInspector } from './MaterialInspector';
import { Tip } from './Tip';

export const TOOLS: { id: Tool; name: string; hint: string; icon: IconName }[] = [
  { id: 'surface', name: 'Whole', hint: 'Pick a whole wall or surface, then tap colours', icon: 'wall' },
  { id: 'brush', name: 'Brush', hint: 'Soft brush strokes — click and drag', icon: 'brush' },
  { id: 'roller', name: 'Roller', hint: 'Wide, even coats of paint', icon: 'roller' },
  { id: 'spray', name: 'Spray', hint: 'A fine mist of colour', icon: 'spray' },
  { id: 'bucket', name: 'Fill', hint: 'Fill a whole surface in one click', icon: 'bucket' },
  { id: 'eraser', name: 'Eraser', hint: 'Bring back the original surface', icon: 'eraser' },
  { id: 'texture', name: 'Texture', hint: 'Roll on a patterned texture', icon: 'texture' },
  { id: 'material', name: 'Material', hint: 'Dress a whole surface in texture and finish', icon: 'material' },
  { id: 'place', name: 'Objects', hint: 'Place art, plants, lamps and more', icon: 'place' },
  { id: 'move', name: 'Move', hint: 'Pick up a placed object and move it', icon: 'move' },
];

export function selectTool(id: Tool) {
  const s = getState();
  setMode('paint');
  s.set({ tool: id, carryingId: null, ...(id === 'surface' ? {} : { selectedSurface: null }) });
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
  if (next) setMode('paint');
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
  const set = useAtelier((s) => s.set);
  const mode = useAtelier((s) => s.mode);
  const current = TOOLS.find((t) => t.id === tool)!;
  const CurIcon = Icon[current.icon];

  return (
    <div className={`dock-wrap ${open ? 'open' : ''} ${mode === 'walk' ? 'away' : ''}`} aria-hidden={mode === 'walk'}>
      <div className="dock glass" aria-hidden={!open}>
        <div className="dock-tools">
          {TOOLS.map((t, i) => {
            const I = Icon[t.icon];
            return (
              <Tip key={t.id} text={t.hint}>
                <button className={`tool ${tool === t.id ? 'on' : ''}`} onClick={() => selectTool(t.id)} aria-label={t.name}>
                  <I />
                  <span className="tool-name">{t.name}</span>
                  {!touch && <kbd>{(i + 1) % 10}</kbd>}
                </button>
              </Tip>
            );
          })}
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
        </div>
        <div className="dock-body">
          {tool === 'place' ? (
            <div className="catalogue">
              {OBJECT_ORDER.map((k) => (
                <Tip key={k} text={CATALOGUE[k].hint}>
                  <button
                    className={`object-card ${placeKind === k ? 'on' : ''}`}
                    onClick={() => {
                      set({ placeKind: k, placeVariant: 0, placeRotation: 0 });
                      audio.tick('ui');
                    }}
                  >
                    <ObjectGlyph kind={k} />
                    <span>{CATALOGUE[k].name}</span>
                    <em>{CATALOGUE[k].mount === 'wall' ? 'Wall' : 'Floor & surfaces'}</em>
                  </button>
                </Tip>
              ))}
              <p className="catalogue-hint">
                {touch ? 'Tap a surface to place.' : 'Aim and click to place · scroll or R to turn 15°'}
              </p>
            </div>
          ) : tool === 'move' ? (
            <p className="dock-note">
              {touch
                ? 'Tap a placed object to pick it up, then tap where it should go.'
                : 'Aim at a placed object and click to pick it up. Click again to set it down. Press Esc to adjust it precisely.'}
            </p>
          ) : (
            <MaterialInspector />
          )}
        </div>
      </div>

      <div className="handle-row">
      <button className="quick-btn glass" disabled={!canUndo} onClick={doUndo} aria-label="Undo">
        <Icon.undo size={18} />
      </button>
      <button className="dock-handle glass" onClick={() => toggleDock()} aria-label={open ? 'Hide tools' : 'Show tools'}>
        <span className="handle-tool">
          <CurIcon size={16} />
          {current.name}
        </span>
        {tool !== 'place' && tool !== 'move' && (
          <>
            <span className="handle-dot" style={{ background: color }} />
            <span className="handle-meta">{swatchName(color)}</span>
            {tool !== 'bucket' && tool !== 'material' && <span className="handle-meta">{Math.round(size * 200)} cm</span>}
          </>
        )}
        {tool === 'place' && <span className="handle-meta">{CATALOGUE[placeKind].name}</span>}
        <span className="handle-key">{touch ? (open ? 'Close' : 'Tools') : <kbd>Tab</kbd>}</span>
      </button>
      <button className="quick-btn glass" disabled={!canRedo} onClick={doRedo} aria-label="Redo">
        <Icon.redo size={18} />
      </button>
      </div>
    </div>
  );
}

/** Tiny line drawings for the object catalogue. */
function ObjectGlyph({ kind }: { kind: keyof typeof CATALOGUE }) {
  const p: Record<string, ReactNode> = {
    artwork: (
      <>
        <rect x="9" y="5" width="14" height="22" />
        <rect x="12" y="9" width="8" height="12" />
        <path d="M12 18l3-3 2 2 3-3" />
      </>
    ),
    mirror: (
      <>
        <circle cx="16" cy="16" r="10" />
        <path d="M11 12a7 7 0 0 1 5-3" />
      </>
    ),
    shelf: (
      <>
        <path d="M5 21h22M9 21v3M23 21v3" />
        <path d="M8 21V12h2v9M11 21V10h2v11M14 21v-8h2v8M18 21l2-8 2 .5-2 7.5" />
      </>
    ),
    plant: (
      <>
        <path d="M11 20h10l-1.5 8h-7z" />
        <path d="M16 20c0-5-4-8-8-9 0 4 3 8 8 9zM16 20c0-6 3-10 8-11 0 5-3 10-8 11zM16 20V8" />
      </>
    ),
    vase: <path d="M13 5h6M13.5 5c0 3-4 5-4 11 0 6 3 10 6.5 10S22.5 22 22.5 16c0-6-4-8-4-11" />,
    cushion: <path d="M7 9c3-2 15-2 18 0 2 3 2 11 0 14-3 2-15 2-18 0-2-3-2-11 0-14z" />,
    tableLamp: (
      <>
        <path d="M11 6h10l3 8H8z" />
        <path d="M16 14v4" />
        <circle cx="16" cy="22.5" r="4.5" />
      </>
    ),
    floorLamp: (
      <>
        <path d="M11 4h10l2.5 6h-15z" />
        <path d="M16 10v18M11 28l5-10 5 10" />
      </>
    ),
    rug: (
      <>
        <ellipse cx="16" cy="18" rx="12" ry="6" />
        <ellipse cx="16" cy="18" rx="7" ry="3.2" />
      </>
    ),
    sideTable: (
      <>
        <ellipse cx="16" cy="10" rx="9" ry="2.5" />
        <path d="M14.5 12.5v13M17.5 12.5v13M11 27h10" />
      </>
    ),
    stool: (
      <>
        <ellipse cx="16" cy="12" rx="8" ry="2.2" />
        <path d="M11 14l-2 13M21 14l2 13M16 14.5V27" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
      {p[kind]}
    </svg>
  );
}
