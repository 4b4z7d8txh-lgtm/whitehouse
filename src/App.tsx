import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BrushSize, GallerySnapshot, HistoryEntry, PaintEntry, PlacedItem, RoomId, Settings, StickerKind, TextureId, ToolId } from './types';
import { RoomPainter } from './lib/painter';
import { ROOMS, ROOM_H, ROOM_ORDER, ROOM_W } from './lib/rooms';
import { SIZES, TEXTURES, TOOLS, colorName, sizePx } from './lib/palette';
import { stickerDef } from './lib/stickers';
import {
  GALLERY_LIMIT,
  addToGallery,
  deleteFromGallery,
  listGallery,
  loadRoom,
  loadSettings,
  resetEverything,
  saveRoom,
  saveSettings,
} from './lib/storage';
import { setSpeechEnabled, speak, speechSupported } from './lib/speech';
import { useHistory } from './hooks/useHistory';
import { MAX_SCALE, MIN_SCALE, RoomCanvas } from './components/RoomCanvas';
import { Toolbar } from './components/Toolbar';
import { GalleryModal, GalleryStrip, type GalleryEntry } from './components/Gallery';
import { Modal } from './components/Modal';
import { Icon } from './components/Icons';

type Dialog = null | 'clear' | 'settings' | { gallery: string | undefined };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const CHEERS = ['Beautiful!', 'Lovely colours!', 'What a great idea!', 'So pretty!', 'You are a real artist!'];

function canvasToBlob(c: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), type, quality));
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const fileName = (roomId: RoomId, t = Date.now()) => {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `my-${ROOMS[roomId].name.toLowerCase().replace(/\s+/g, '-')}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
};

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const { roomId, tool, color, size, texture, fillTexture, speech } = settings;
  const [stickerKind, setStickerKind] = useState<StickerKind>('star');
  const [items, setItemsState] = useState<PlacedItem[]>([]);
  const itemsRef = useRef<PlacedItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newestId, setNewestId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [gallery, setGallery] = useState<GalleryEntry[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const painter = useMemo(() => new RoomPainter(), []);
  const itemsLayerRef = useRef<SVGGElement>(null);
  const history = useHistory<HistoryEntry>(40);
  const saveTimer = useRef<number | null>(null);
  const savesBlocked = useRef(false);
  const storageWarned = useRef(false);
  const loadedRoom = useRef<RoomId | null>(null);

  const setItems = useCallback((next: PlacedItem[]) => {
    itemsRef.current = next;
    setItemsState(next);
  }, []);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);

  const showToast = useCallback((text: string, say = true) => {
    setToast({ text, key: Date.now() });
    if (say) speak(text);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => setSpeechEnabled(speech), [speech]);

  // ---------- saving ----------

  const saveNow = useCallback(async () => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const room = loadedRoom.current;
    if (!room || savesBlocked.current) return;
    try {
      const paint = painter.isPaintEmpty() ? null : await painter.paintBlob();
      await saveRoom({ roomId: room, paint, items: itemsRef.current, updatedAt: Date.now() });
    } catch {
      if (!storageWarned.current) {
        storageWarned.current = true;
        showToast("This device can't keep your room right now, but you can still download it!", false);
      }
    }
  }, [painter, showToast]);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void saveNow(), 700);
  }, [saveNow]);

  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') void saveNow();
    };
    const onHide = () => void saveNow();
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', onHide);
    };
  }, [saveNow]);

  // ---------- loading rooms & gallery ----------

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    (async () => {
      let saved;
      try {
        saved = await loadRoom(roomId);
      } catch {
        saved = undefined;
      }
      let bitmap: ImageBitmap | null = null;
      if (saved?.paint) {
        try {
          bitmap = await createImageBitmap(saved.paint);
        } catch {
          bitmap = null;
        }
      }
      if (cancelled) return;
      painter.setRoom(ROOMS[roomId], bitmap);
      bitmap?.close();
      loadedRoom.current = roomId;
      setItems(saved?.items ?? []);
      setSelectedId(null);
      setNewestId(null);
      history.setKey(roomId);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [roomId, painter]);

  useEffect(() => {
    let urls: string[] = [];
    listGallery()
      .then((snaps) => {
        const entries = snaps.map((snap) => ({ snap, thumbUrl: URL.createObjectURL(snap.thumb) }));
        urls = entries.map((e) => e.thumbUrl);
        setGallery(entries);
      })
      .catch(() => setGallery([]));
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  // ---------- tool choices ----------

  const chooseTool = (t: ToolId) => {
    update({ tool: t });
    if (t !== 'move') setSelectedId(null);
    speak(TOOLS.find((x) => x.id === t)!.label);
  };
  const chooseColor = (hex: string) => {
    update({ color: hex });
    speak(colorName(hex));
  };
  const chooseSize = (s: BrushSize) => {
    update({ size: s });
    speak(SIZES.find((x) => x.id === s)!.label);
  };
  const chooseTexture = (t: TextureId) => {
    update({ texture: t });
    speak(TEXTURES.find((x) => x.id === t)!.label);
  };
  const chooseFillTexture = (t: TextureId) => {
    update({ fillTexture: t });
    speak(TEXTURES.find((x) => x.id === t)!.label);
  };
  const chooseSticker = (k: StickerKind) => {
    setStickerKind(k);
    speak(stickerDef(k).label);
  };

  const switchRoom = async (id: RoomId) => {
    if (id === roomId || !ready) return;
    await saveNow();
    loadedRoom.current = null;
    update({ roomId: id });
    speak(ROOMS[id].name);
  };

  // ---------- painting & items ----------

  const paintCount = useRef(0);
  const onPaint = useCallback(
    (entry: PaintEntry) => {
      history.push(entry);
      scheduleSave();
      paintCount.current++;
      if (paintCount.current % 25 === 0) showToast(CHEERS[(paintCount.current / 25) % CHEERS.length]);
    },
    [history, scheduleSave, showToast],
  );

  const commitItems = useCallback(
    (before: PlacedItem[], after: PlacedItem[]) => {
      setItems(after);
      history.push({ kind: 'items', before, after });
      scheduleSave();
    },
    [history, scheduleSave, setItems],
  );

  const onPlace = (x: number, y: number) => {
    const item: PlacedItem = { id: newId(), kind: stickerKind, x, y, scale: 1, flip: false, color };
    commitItems(itemsRef.current, [...itemsRef.current, item]);
    setNewestId(item.id);
  };

  const changeSelected = (fn: (i: PlacedItem) => PlacedItem | null) => {
    const before = itemsRef.current;
    const target = before.find((i) => i.id === selectedId);
    if (!target) return;
    const changed = fn(target);
    const after = changed ? before.map((i) => (i.id === target.id ? changed : i)) : before.filter((i) => i.id !== target.id);
    if (!changed) setSelectedId(null);
    commitItems(before, after);
  };

  const bringToFront = () => {
    const before = itemsRef.current;
    const target = before.find((i) => i.id === selectedId);
    if (!target) return;
    commitItems(before, [...before.filter((i) => i.id !== target.id), target]);
  };

  // ---------- undo / redo / clear ----------

  const applyEntry = (e: HistoryEntry, direction: 'undo' | 'redo') => {
    if (e.kind === 'paint') painter.applyPaint(e, direction === 'undo' ? 'before' : 'after');
    else if (e.kind === 'items') setItems(direction === 'undo' ? e.before : e.after);
    else if (direction === 'undo') {
      painter.restorePaint(e.paintBefore);
      setItems(e.itemsBefore);
    } else {
      painter.clearPaint();
      setItems([]);
    }
    setSelectedId((id) => (id && itemsRef.current.some((i) => i.id === id) ? id : null));
    setNewestId(null);
    scheduleSave();
  };

  const undo = () => {
    const e = history.undo();
    if (e) {
      applyEntry(e, 'undo');
      speak('Undo');
    }
  };
  const redo = () => {
    const e = history.redo();
    if (e) {
      applyEntry(e, 'redo');
      speak('Redo');
    }
  };

  const clearRoom = () => {
    history.push({ kind: 'clear', paintBefore: painter.snapshotPaint(), itemsBefore: itemsRef.current });
    painter.clearPaint();
    setItems([]);
    setSelectedId(null);
    setDialog(null);
    void saveNow();
    showToast('A fresh new room! Have fun.');
  };

  // ---------- pictures ----------

  /** Draw the whole room, stickers included, onto a new canvas. */
  const composeRoom = async (): Promise<HTMLCanvasElement> => {
    const c = document.createElement('canvas');
    c.width = ROOM_W;
    c.height = ROOM_H;
    const ctx = c.getContext('2d')!;
    painter.composeInto(ctx);
    const layer = itemsLayerRef.current;
    if (layer && itemsRef.current.length > 0) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', String(ROOM_W));
      svg.setAttribute('height', String(ROOM_H));
      svg.setAttribute('viewBox', `0 0 ${ROOM_W} ${ROOM_H}`);
      svg.appendChild(layer.cloneNode(true));
      const markup = new XMLSerializer().serializeToString(svg);
      const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        ctx.drawImage(img, 0, 0, ROOM_W, ROOM_H);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return c;
  };

  const downloadRoom = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const c = await composeRoom();
      downloadBlob(await canvasToBlob(c), fileName(roomId));
      showToast('Your picture is downloading!');
    } catch {
      showToast("Oops, the picture didn't work. Let's try again!");
    } finally {
      setBusy(false);
    }
  };

  const saveToGallery = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const c = await composeRoom();
      const full = await canvasToBlob(c);
      const t = document.createElement('canvas');
      t.width = 480;
      t.height = 320;
      t.getContext('2d')!.drawImage(c, 0, 0, 480, 320);
      const thumb = await canvasToBlob(t, 'image/jpeg', 0.86);
      const snap: GallerySnapshot = { id: newId(), roomId, createdAt: Date.now(), thumb, full };
      await addToGallery(snap);
      let next = [{ snap, thumbUrl: URL.createObjectURL(thumb) }, ...gallery];
      if (next.length > GALLERY_LIMIT) {
        const extra = next.slice(GALLERY_LIMIT);
        next = next.slice(0, GALLERY_LIMIT);
        for (const e of extra) {
          URL.revokeObjectURL(e.thumbUrl);
          void deleteFromGallery(e.snap.id).catch(() => undefined);
        }
      }
      setGallery(next);
      showToast('Lovely! Saved to My Gallery.');
    } catch {
      showToast("Hmm, the gallery is resting. You can still download your room!");
    } finally {
      setBusy(false);
    }
  };

  const removeFromGallery = async (id: string) => {
    try {
      await deleteFromGallery(id);
    } catch {
      /* fall through: still hide it */
    }
    setGallery((g) => {
      g.filter((e) => e.snap.id === id).forEach((e) => URL.revokeObjectURL(e.thumbUrl));
      return g.filter((e) => e.snap.id !== id);
    });
  };

  const resetAll = async () => {
    savesBlocked.current = true;
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    await resetEverything();
    window.location.reload();
  };

  // ---------- keyboard shortcuts (for laptops) ----------

  const keyActions = useRef({ undo, redo, del: () => {} });
  keyActions.current = { undo, redo, del: () => selectedId && changeSelected(() => null) };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT') return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) keyActions.current.redo();
        else keyActions.current.undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        keyActions.current.redo();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        keyActions.current.del();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selected = items.find((i) => i.id === selectedId);
  const hint =
    tool === 'move' && selected
      ? `Drag your ${stickerDef(selected.kind).label.toLowerCase()} anywhere, or use the buttons to change it.`
      : tool === 'sticker'
        ? `Tap the room to stick a ${stickerDef(stickerKind).label.toLowerCase()}!`
        : TOOLS.find((t) => t.id === tool)!.hint;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <Icon name="palette" accent={color} size={44} />
          <h1>My Little Decorator</h1>
        </div>
        <nav className="room-tabs" aria-label="Rooms">
          {ROOM_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`room-tab ${id === roomId ? 'is-active' : ''}`}
              aria-pressed={id === roomId}
              onClick={() => void switchRoom(id)}
            >
              <Icon name={id} accent={id === roomId ? color : '#ffd166'} size={30} />
              <span>{ROOMS[id].name}</span>
            </button>
          ))}
        </nav>
        <div className="header-actions">
          {speechSupported() && (
            <button
              type="button"
              className={`icon-btn labelled ${speech ? 'is-on' : ''}`}
              aria-pressed={speech}
              onClick={() => {
                const on = !speech;
                update({ speech: on });
                setSpeechEnabled(on);
                if (on) speak('Read aloud is on!');
              }}
            >
              <Icon name={speech ? 'speakerOn' : 'speakerOff'} size={28} />
              <span>{speech ? 'Voice on' : 'Voice off'}</span>
            </button>
          )}
          <button type="button" className="icon-btn small-gear" onClick={() => setDialog('settings')} aria-label="Grown-ups settings">
            <Icon name="gear" size={24} />
          </button>
        </div>
      </header>

      <main className="workspace">
        <div className="stage-col">
          <div className="action-bar">
            <p className="hint-bubble" aria-live="polite">
              {hint}
            </p>
            <div className="action-buttons">
              <button type="button" className="action-btn" onClick={undo} disabled={!history.canUndo}>
                <Icon name="undo" size={26} />
                <span>Undo</span>
              </button>
              <button type="button" className="action-btn" onClick={redo} disabled={!history.canRedo}>
                <Icon name="redo" size={26} />
                <span>Redo</span>
              </button>
              <button type="button" className="action-btn" onClick={() => setDialog('clear')}>
                <Icon name="fresh" size={26} />
                <span>Start again</span>
              </button>
              <button type="button" className="action-btn accent" onClick={() => void saveToGallery()} disabled={!ready || busy}>
                <Icon name="camera" accent="#ffd166" size={26} />
                <span>Save to Gallery</span>
              </button>
              <button type="button" className="action-btn" onClick={() => void downloadRoom()} disabled={!ready || busy}>
                <Icon name="download" size={26} />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div className={`stage-wrap ${ready ? '' : 'is-loading'}`}>
            <RoomCanvas
              painter={painter}
              tool={tool}
              color={color}
              size={sizePx(size)}
              texture={texture}
              fillTexture={fillTexture}
              stickerKind={stickerKind}
              items={items}
              selectedId={selectedId}
              newestId={newestId}
              itemsLayerRef={itemsLayerRef}
              onSelect={setSelectedId}
              onItemsLive={setItems}
              onItemsCommit={commitItems}
              onPaint={onPaint}
              onPlace={onPlace}
            />
            {!ready && <div className="loading">Getting your room ready...</div>}
            {tool === 'move' && selected && (
              <div className="item-actions" role="toolbar" aria-label="Change decoration">
                <button type="button" className="item-btn" onClick={() => changeSelected((i) => ({ ...i, scale: Math.max(MIN_SCALE, i.scale / 1.2) }))}>
                  <Icon name="smaller" size={24} />
                  <span>Smaller</span>
                </button>
                <button type="button" className="item-btn" onClick={() => changeSelected((i) => ({ ...i, scale: Math.min(MAX_SCALE, i.scale * 1.2) }))}>
                  <Icon name="bigger" size={24} />
                  <span>Bigger</span>
                </button>
                <button type="button" className="item-btn" onClick={() => changeSelected((i) => ({ ...i, flip: !i.flip }))}>
                  <Icon name="flip" size={24} />
                  <span>Flip</span>
                </button>
                <button type="button" className="item-btn" onClick={() => changeSelected((i) => ({ ...i, color }))}>
                  <span className="mini-swatch" style={{ background: color }} />
                  <span>Recolour</span>
                </button>
                <button type="button" className="item-btn" onClick={bringToFront}>
                  <Icon name="front" size={24} />
                  <span>To front</span>
                </button>
                <button type="button" className="item-btn soft-danger" onClick={() => changeSelected(() => null)}>
                  <Icon name="trash" size={24} />
                  <span>Remove</span>
                </button>
                <button type="button" className="item-btn" onClick={() => setSelectedId(null)}>
                  <Icon name="check" size={24} />
                  <span>Done</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="side-col">
          <Toolbar
            tool={tool}
            color={color}
            size={size}
            texture={texture}
            fillTexture={fillTexture}
            stickerKind={stickerKind}
            onTool={chooseTool}
            onColor={chooseColor}
            onSize={chooseSize}
            onTexture={chooseTexture}
            onFillTexture={chooseFillTexture}
            onSticker={chooseSticker}
          />
          <GalleryStrip entries={gallery} onOpen={(id) => setDialog({ gallery: id })} />
        </aside>
      </main>

      {toast && (
        <div className="toast" key={toast.key} role="status">
          {toast.text}
        </div>
      )}

      {dialog === 'clear' && (
        <Modal title="Start this room again?" onClose={() => setDialog(null)}>
          <p className="dialog-text">Everything in your {ROOMS[roomId].name.toLowerCase()} will go back to white, ready for new ideas. (You can press Undo if you change your mind!)</p>
          <div className="confirm-row">
            <button type="button" className="big-btn soft" onClick={() => setDialog(null)}>
              No, keep it
            </button>
            <button type="button" className="big-btn" onClick={clearRoom}>
              Yes, fresh start!
            </button>
          </div>
        </Modal>
      )}

      {dialog === 'settings' && (
        <SettingsDialog
          speech={speech}
          onSpeech={(on) => {
            update({ speech: on });
            setSpeechEnabled(on);
          }}
          onClose={() => setDialog(null)}
          onReset={() => void resetAll()}
        />
      )}

      {dialog && typeof dialog === 'object' && (
        <GalleryModal
          entries={gallery}
          initialId={dialog.gallery}
          onClose={() => setDialog(null)}
          onDelete={(id) => void removeFromGallery(id)}
          onDownload={(snap) => downloadBlob(snap.full, fileName(snap.roomId, snap.createdAt))}
        />
      )}
    </div>
  );
}

/** The grown-ups corner, with a simple sum to keep "Reset everything" out of little hands. */
function SettingsDialog({ speech, onSpeech, onClose, onReset }: { speech: boolean; onSpeech: (on: boolean) => void; onClose: () => void; onReset: () => void }) {
  const [step, setStep] = useState<'menu' | 'gate'>('menu');
  const [answer, setAnswer] = useState('');
  const sum = useMemo(() => {
    const a = 6 + Math.floor(Math.random() * 7);
    const b = 5 + Math.floor(Math.random() * 8);
    return { a, b, total: a * b };
  }, []);
  const correct = Number(answer) === sum.total;

  return (
    <Modal title="Grown-ups corner" onClose={onClose}>
      {step === 'menu' ? (
        <>
          <p className="dialog-text">
            Everything made here is saved only in this browser on this device. There are no accounts, ads or internet connections.
          </p>
          {speechSupported() && (
            <label className="toggle-row">
              <input type="checkbox" checked={speech} onChange={(e) => onSpeech(e.target.checked)} />
              <span>Read labels aloud</span>
            </label>
          )}
          <div className="confirm-row">
            <button type="button" className="big-btn soft" onClick={() => setStep('gate')}>
              <Icon name="trash" size={22} /> Reset everything...
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="dialog-text">
            This removes all rooms and gallery pictures. To check you're a grown-up, what is {sum.a} × {sum.b}?
          </p>
          <input
            className="gate-input"
            inputMode="numeric"
            value={answer}
            onChange={(e) => setAnswer(e.target.value.replace(/[^0-9]/g, ''))}
            aria-label="Answer"
            autoFocus
          />
          <div className="confirm-row">
            <button type="button" className="big-btn soft" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="big-btn" disabled={!correct} onClick={onReset}>
              Reset everything
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
