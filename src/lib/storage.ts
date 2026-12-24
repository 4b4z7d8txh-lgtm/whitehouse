/**
 * Local persistence in IndexedDB. Painted surfaces are stored as PNG blobs,
 * everything else as a small JSON document. Nothing ever leaves the browser.
 */
import type { CameraPose, PlacedObject } from '../store/useAtelierStore';
import type { FinishKind } from './palette';
import type { Poses } from '../scene/arrange';
import { PLAN, type LayoutId } from '../scene/plan';
import { loadSurfaceImage, markOf, recognise, resetSurface, restoreFinish, surfaces, type BumpKind, type Mark } from './paint';

const DB = 'atelier';
const STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const s = t.objectStore(STORE);
    const req = fn(s);
    t.oncomplete = () => resolve(req ? (req.result as T) : (undefined as T));
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const kv = {
  get: <T>(key: string) => tx<T>('readonly', (s) => s.get(key) as IDBRequest<T>),
  set: (key: string, value: unknown) => tx('readwrite', (s) => void s.put(value, key)),
  del: (key: string) => tx('readwrite', (s) => void s.delete(key)),
  keys: () => tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()),
};

/** Version 2 is the whole house; single-room saves from version 1 are not reopened. */
export const DOC_VERSION = 2;

export interface RoomDoc {
  version: typeof DOC_VERSION;
  roomName: string;
  timeOfDay: number;
  objects: PlacedObject[];
  camera: CameraPose | null;
  finishes: Record<string, { finish: FinishKind; bump: BumpKind }>;
  painted: string[];
  settings: { muted: boolean; headBob: boolean };
  onboardingDone: boolean;
  hintSeen: boolean;
  /** Missing in designs from before there were layouts: they are the family house. */
  layout?: LayoutId;
  /** Where the furniture stood in the layouts tried so far. */
  poses?: Partial<Record<LayoutId, Poses>>;
  /** What was painted, by layout. */
  marks?: Marks;
}
type Marks = Partial<Record<LayoutId, Record<string, Mark>>>;

/** What is remembered of layouts other than the current one. */
export const memory: { poses: Partial<Record<LayoutId, Poses>>; marks: Marks } = { poses: {}, marks: {} };

/** The family house keeps the names its pictures had before there were layouts. */
export const surfaceKey = (layout: LayoutId, id: string) => (layout === 'classic' ? `surface:${id}` : `surface:${layout}:${id}`);

/** Note how every painted surface of the current house looks. */
export function noteMarks() {
  memory.marks[PLAN.layout.id] = Object.fromEntries([...surfaces.values()].filter((s) => s.at).map((s) => [s.id, markOf(s)]));
}
/** The surfaces of a layout whose pictures are saved. */
export function forgetPainted(ids: Iterable<string> = []) {
  painted.clear();
  for (const id of ids) painted.add(id);
}

export interface Snapshot {
  slot: number;
  date: number;
  name: string;
  doc: RoomDoc;
  surfaces: Record<string, Blob>;
  thumb: Blob | null;
}

export function canvasBlob(c: HTMLCanvasElement, type = 'image/png', q?: number): Promise<Blob | null> {
  return new Promise((r) => c.toBlob((b) => r(b), type, q));
}

function finishes() {
  const out: RoomDoc['finishes'] = {};
  for (const s of surfaces.values()) out[s.id] = { finish: s.finish, bump: s.bump };
  return out;
}

const painted = new Set<string>();

/** Persist changed surfaces and the room document. */
export async function saveRoom(doc: Omit<RoomDoc, 'finishes' | 'painted' | 'version' | 'marks'>) {
  const jobs: Promise<unknown>[] = [];
  for (const s of surfaces.values()) {
    if (!s.saveDirty) continue;
    s.saveDirty = false;
    painted.add(s.id);
    jobs.push(
      canvasBlob(s.canvas)
        .then((b) => {
          if (!b) throw new Error('empty image');
          return kv.set(surfaceKey(PLAN.layout.id, s.id), b);
        })
        .catch((e) => {
          s.saveDirty = true; // try again on the next autosave
          throw e;
        }),
    );
  }
  await Promise.all(jobs);
  noteMarks();
  const full: RoomDoc = { ...doc, marks: memory.marks, version: DOC_VERSION, finishes: finishes(), painted: [...painted] };
  await kv.set('room', full);
}


async function applySurfaces(doc: Pick<RoomDoc, 'finishes' | 'painted' | 'marks' | 'layout'>, get: (id: string) => Promise<Blob | undefined>) {
  for (const s of surfaces.values()) {
    const f = doc.finishes?.[s.id];
    if (f) restoreFinish(s, f.finish, f.bump, !!doc.painted?.includes(s.id));
  }
  painted.clear();
  // one surface at a time, freeing each decoded image straight away, so the
  // memory needed at launch stays small however much has been painted
  for (const id of doc.painted ?? []) {
    const s = surfaces.get(id);
    if (!s) continue;
    try {
      const b = await get(id);
      if (!b) continue;
      const img = await createImageBitmap(b);
      loadSurfaceImage(s, img);
      img.close();
      const m = doc.marks?.[doc.layout ?? 'classic']?.[id];
      if (m) Object.assign(s, { fill: m.fill, strokes: m.strokes, at: m.at });
      else if (!doc.marks) recognise(s, 1);
      painted.add(id);
    } catch (e) {
      console.warn(`Atelier: could not restore ${id}`, e);
    }
  }
  for (const s of surfaces.values()) s.saveDirty = false;
}

/** The saved design, before any of its paint is put on the walls. */
export async function peekRoom(): Promise<RoomDoc | null> {
  try {
    const doc = await kv.get<RoomDoc>('room');
    return doc?.version === DOC_VERSION ? doc : null;
  } catch {
    return null;
  }
}

/** Put the saved paint of a layout on the surfaces it was saved for. */
export const loadPaint = (layout: LayoutId, id: string) => kv.get<Blob>(surfaceKey(layout, id));

export async function loadRoom(): Promise<RoomDoc | null> {
  try {
    const doc = await kv.get<RoomDoc>('room');
    if (!doc || doc.version !== DOC_VERSION || (doc.layout ?? 'classic') !== PLAN.layout.id) return null;
    memory.poses = doc.poses ?? {};
    memory.marks = doc.marks ?? {};
    await applySurfaces(doc, (id) => loadPaint(PLAN.layout.id, id));
    return doc;
  } catch (e) {
    console.warn('Atelier: could not restore room', e);
    return null;
  }
}

export async function clearRoom() {
  const keys = await kv.keys();
  await Promise.all(keys.filter((k) => String(k).startsWith('surface:') || k === 'room').map((k) => kv.del(String(k))));
  painted.clear();
  memory.marks = {};
  for (const s of surfaces.values()) resetSurface(s);
  for (const s of surfaces.values()) s.saveDirty = false;
}

// ---------------------------------------------------------------- snapshots

export const SNAPSHOT_SLOTS = 6;

export async function saveSnapshot(slot: number, name: string, doc: RoomDoc, thumb: Blob | null) {
  const blobs: Record<string, Blob> = {};
  await Promise.all(
    [...surfaces.values()].map(async (s) => {
      const b = await canvasBlob(s.canvas);
      if (b) blobs[s.id] = b;
    }),
  );
  noteMarks();
  const snap: Snapshot = {
    slot,
    date: Date.now(),
    name,
    doc: { ...doc, marks: { [PLAN.layout.id]: memory.marks[PLAN.layout.id] ?? {} }, finishes: finishes(), painted: Object.keys(blobs) },
    surfaces: blobs,
    thumb,
  };
  await kv.set(`snap:${slot}`, snap);
}

export async function listSnapshots(): Promise<(Snapshot | null)[]> {
  const out: (Snapshot | null)[] = [];
  for (let i = 0; i < SNAPSHOT_SLOTS; i++) {
    const snap = (await kv.get<Snapshot>(`snap:${i}`)) ?? null;
    out.push(snap && snap.doc?.version === DOC_VERSION ? snap : null);
  }
  return out;
}

/** The layout a saved version was made in. */
export async function snapshotLayout(slot: number): Promise<LayoutId | null> {
  const snap = await kv.get<Snapshot>(`snap:${slot}`);
  return snap?.doc?.version === DOC_VERSION ? (snap.doc.layout ?? 'classic') : null;
}

/** Paint the current house as in a saved version, which must be of the same layout. */
export async function loadSnapshot(slot: number): Promise<RoomDoc | null> {
  const snap = await kv.get<Snapshot>(`snap:${slot}`);
  if (!snap || snap.doc?.version !== DOC_VERSION) return null;
  // it takes the place of the whole design, so other layouts forget theirs
  memory.poses = snap.doc.poses ?? {};
  memory.marks = {};
  for (const s of surfaces.values()) resetSurface(s);
  await applySurfaces(snap.doc, async (id) => snap.surfaces[id]);
  // mark everything so the live room is rewritten from the snapshot
  for (const s of surfaces.values()) s.saveDirty = true;
  return snap.doc;
}

export const deleteSnapshot = (slot: number) => kv.del(`snap:${slot}`);
