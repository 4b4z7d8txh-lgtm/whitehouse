// Local-only storage. Rooms and gallery pictures live in IndexedDB (they hold
// images); small preferences live in localStorage. Nothing ever leaves the device.
import type { GallerySnapshot, RoomId, SavedRoom, Settings } from '../types';

const DB_NAME = 'my-little-decorator';
const DB_VERSION = 1;
const SETTINGS_KEY = 'my-little-decorator:settings';
export const GALLERY_LIMIT = 30;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('rooms')) db.createObjectStore('rooms', { keyPath: 'roomId' });
        if (!db.objectStoreNames.contains('gallery')) db.createObjectStore('gallery', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

function run<T>(store: 'rooms' | 'gallery', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        let result: T;
        if (req) req.onsuccess = () => (result = req.result);
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const saveRoom = (room: SavedRoom) => run('rooms', 'readwrite', (s) => s.put(room)).then(() => undefined);

export const loadRoom = (roomId: RoomId) =>
  run<SavedRoom | undefined>('rooms', 'readonly', (s) => s.get(roomId) as IDBRequest<SavedRoom | undefined>);

export const listGallery = () =>
  run<GallerySnapshot[]>('gallery', 'readonly', (s) => s.getAll() as IDBRequest<GallerySnapshot[]>).then((all) =>
    (all ?? []).sort((a, b) => b.createdAt - a.createdAt),
  );

export const addToGallery = (snap: GallerySnapshot) => run('gallery', 'readwrite', (s) => s.put(snap)).then(() => undefined);

export const deleteFromGallery = (id: string) => run('gallery', 'readwrite', (s) => s.delete(id)).then(() => undefined);

export async function resetEverything() {
  try {
    await run('rooms', 'readwrite', (s) => s.clear());
    await run('gallery', 'readwrite', (s) => s.clear());
  } catch {
    /* nothing stored yet */
  }
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* storage blocked */
  }
}

export const DEFAULT_SETTINGS: Settings = {
  roomId: 'bedroom',
  speech: false,
  tool: 'brush',
  color: '#8ecae6',
  size: 'medium',
  texture: 'stripes',
  fillTexture: 'none',
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore broken or blocked storage */
  }
  return DEFAULT_SETTINGS;
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
