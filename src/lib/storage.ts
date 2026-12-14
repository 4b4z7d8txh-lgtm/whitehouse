/**
 * Local persistence in IndexedDB. Painted surfaces are stored as PNG blobs,
 * everything else as a small JSON document. Nothing ever leaves the browser.
 */
import type { CameraPose, PlacedObject, Quality } from '../store/useAtelierStore';
import type { FinishKind } from './palette';
import type { BumpKind } from './textures';
import { loadSurfaceImage, resetSurface, setFinish, surfaces } from './paint';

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

export interface RoomDoc {
  version: 1;
  roomName: string;
  timeOfDay: number;
  objects: PlacedObject[];
  camera: CameraPose | null;
  finishes: Record<string, { finish: FinishKind; bump: BumpKind }>;
  painted: string[];
  settings: { muted: boolean; headBob: boolean; quality: Quality };
  onboardingDone: boolean;
  hintSeen: boolean;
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
export async function saveRoom(doc: Omit<RoomDoc, 'finishes' | 'painted' | 'version'>) {
  const jobs: Promise<unknown>[] = [];
  for (const s of surfaces.values()) {
    if (!s.saveDirty) continue;
    s.saveDirty = false;
    painted.add(s.id);
    jobs.push(
      canvasBlob(s.canvas).then((b) => {
        if (b) return kv.set(`surface:${s.id}`, b);
      }),
    );
  }
  await Promise.all(jobs);
  const full: RoomDoc = { ...doc, version: 1, finishes: finishes(), painted: [...painted] };
  await kv.set('room', full);
}

async function blobToImage(b: Blob): Promise<CanvasImageSource> {
  return createImageBitmap(b);
}

async function applySurfaces(doc: RoomDoc, get: (id: string) => Promise<Blob | undefined>) {
  for (const s of surfaces.values()) {
    const f = doc.finishes?.[s.id];
    if (f) setFinish(s, f.finish, f.bump);
  }
  painted.clear();
  await Promise.all(
    (doc.painted ?? []).map(async (id) => {
      const s = surfaces.get(id);
      if (!s) return;
      const b = await get(id);
      if (!b) return;
      painted.add(id);
      loadSurfaceImage(s, await blobToImage(b));
    }),
  );
  for (const s of surfaces.values()) s.saveDirty = false;
}

export async function loadRoom(): Promise<RoomDoc | null> {
  try {
    const doc = await kv.get<RoomDoc>('room');
    if (!doc || doc.version !== 1) return null;
    await applySurfaces(doc, (id) => kv.get<Blob>(`surface:${id}`));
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
  const snap: Snapshot = {
    slot,
    date: Date.now(),
    name,
    doc: { ...doc, finishes: finishes(), painted: Object.keys(blobs) },
    surfaces: blobs,
    thumb,
  };
  await kv.set(`snap:${slot}`, snap);
}

export async function listSnapshots(): Promise<(Snapshot | null)[]> {
  const out: (Snapshot | null)[] = [];
  for (let i = 0; i < SNAPSHOT_SLOTS; i++) out.push((await kv.get<Snapshot>(`snap:${i}`)) ?? null);
  return out;
}

export async function loadSnapshot(slot: number): Promise<RoomDoc | null> {
  const snap = await kv.get<Snapshot>(`snap:${slot}`);
  if (!snap) return null;
  for (const s of surfaces.values()) resetSurface(s);
  await applySurfaces(snap.doc, async (id) => snap.surfaces[id]);
  // mark everything so the live room is rewritten from the snapshot
  for (const s of surfaces.values()) s.saveDirty = true;
  return snap.doc;
}

export const deleteSnapshot = (slot: number) => kv.del(`snap:${slot}`);
