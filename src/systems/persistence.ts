import { introPlan } from '../controls/FirstPersonControls';
import { rig } from '../controls/input';
import { audio } from '../lib/audio';
import { daylightState } from '../lib/daylight';
import { history } from '../lib/history';
import { surfaces } from '../lib/paint';
import * as THREE from 'three';
import { clearRoom, DOC_VERSION, loadRoom, loadSnapshot, saveRoom, saveSnapshot, type RoomDoc } from '../lib/storage';
import { CATALOGUE } from '../scene/Catalogue';
import { defaultObjects } from '../scene/defaults';
import { ARRIVE, levelOf } from '../scene/plan';
import { getState, useAtelier, type PlacedObject } from '../store/useAtelierStore';

/** Keep only pieces the catalogue still knows. */
const known = (list: PlacedObject[] | undefined) => (list ?? []).filter((o) => CATALOGUE[o.kind]);

let savedCamera: RoomDoc['camera'] = null;

type DocCore = Omit<RoomDoc, 'finishes' | 'painted' | 'version'>;

export function currentDoc(): DocCore {
  const s = getState();
  return {
    roomName: s.roomName,
    timeOfDay: s.timeOfDay,
    objects: s.objects,
    camera:
      s.phase === 'studio'
        ? { position: [rig.position.x, rig.position.y, rig.position.z], yaw: rig.yaw, pitch: rig.pitch }
        : savedCamera,
    settings: { muted: s.muted, headBob: s.headBob },
    onboardingDone: s.onboardingStep >= 3,
    hintSeen: s.hintSeen,
  };
}

function applyDoc(doc: RoomDoc, includeSettings: boolean) {
  const s = getState();
  s.set({
    roomName: doc.roomName ?? s.roomName,
    timeOfDay: doc.timeOfDay ?? 0.5,
    objects: known(doc.objects),
    selectedId: null,
    carryingId: null,
    ...(includeSettings
      ? {
          muted: doc.settings?.muted ?? false,
          headBob: doc.settings?.headBob ?? true,
          onboardingStep: doc.onboardingDone ? 3 : 0,
          hintSeen: !!doc.hintSeen,
        }
      : {}),
  });
  daylightState.t = doc.timeOfDay ?? 0.5;
}

let dirty = false;
let lastCam = '';
let saving = false;

/** Restore from IndexedDB once the scene has built its surfaces. */
export async function restore() {
  const doc = await loadRoom();
  if (doc) {
    applyDoc(doc, true);
    if (doc.camera) {
      const [x, y, z] = doc.camera.position;
      if (levelOf(y) === 0) {
        introPlan.to.set(x, y, z);
        introPlan.yaw = doc.camera.yaw;
        introPlan.pitch = doc.camera.pitch;
      } else {
        // upstairs: glide into the hall, then pick up where you left off
        introPlan.to.set(ARRIVE.x, ARRIVE.y, ARRIVE.z);
        introPlan.then = { position: new THREE.Vector3(x, y, z), yaw: doc.camera.yaw, pitch: doc.camera.pitch };
      }
      savedCamera = doc.camera;
    }
    audio.setMuted(getState().muted);
  }
  return !!doc;
}

export async function saveNow() {
  if (saving) {
    dirty = true; // too late for the save being written, so it goes into the next one
    return;
  }
  saving = true;
  dirty = false; // whatever changes while this is being written belongs to the next save
  try {
    await saveRoom(currentDoc());
  } catch (e) {
    dirty = true;
    console.warn('Atelier: save failed', e);
  } finally {
    saving = false;
  }
}

export function startAutosave() {
  const unsub = useAtelier.subscribe((s, p) => {
    if (
      s.objects !== p.objects ||
      s.timeOfDay !== p.timeOfDay ||
      s.roomName !== p.roomName ||
      s.muted !== p.muted ||
      s.headBob !== p.headBob ||
      s.onboardingStep !== p.onboardingStep ||
      s.hintSeen !== p.hintSeen
    )
      dirty = true;
  });
  const tick = () => {
    if (getState().phase !== 'studio') return;
    const cam = `${rig.position.x.toFixed(2)},${rig.position.z.toFixed(2)},${rig.yaw.toFixed(2)},${rig.pitch.toFixed(2)}`;
    const paint = [...surfaces.values()].some((x) => x.saveDirty);
    if (dirty || paint || cam !== lastCam) {
      lastCam = cam;
      void saveNow();
    }
  };
  const id = window.setInterval(tick, 1500);
  const onHide = () => {
    if (document.visibilityState === 'hidden') tick();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', tick);
  return () => {
    unsub();
    clearInterval(id);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', tick);
  };
}

/**
 * - 'all':   back to how the house first looked, paint and furniture alike.
 * - 'empty': fresh paint and floors, and no furniture at all.
 * - 'paint': fresh paint and floors everywhere; the furniture stays as it is.
 */
export type ResetKind = 'all' | 'empty' | 'paint';

export async function resetRoom(kind: ResetKind = 'all') {
  await clearRoom();
  history.clear();
  const s = getState();
  const tidy = { selectedId: null, carryingId: null, selectedSurface: null };
  if (kind === 'all') s.set({ ...tidy, objects: defaultObjects(), timeOfDay: 0.5, roomName: 'Our House' });
  else if (kind === 'empty') s.set({ ...tidy, objects: [] });
  else s.set(tidy);
  dirty = true;
  await saveNow();
}

export async function storeSnapshot(slot: number, thumb: Blob | null) {
  const doc: RoomDoc = { ...currentDoc(), version: DOC_VERSION, finishes: {}, painted: [] };
  await saveSnapshot(slot, getState().roomName, doc, thumb);
}

export async function openSnapshot(slot: number) {
  const doc = await loadSnapshot(slot);
  if (!doc) return false;
  history.clear();
  applyDoc(doc, false);
  if (doc.camera) {
    rig.position.set(doc.camera.position[0], doc.camera.position[1], doc.camera.position[2]);
    rig.yaw = doc.camera.yaw;
    rig.pitch = doc.camera.pitch;
    rig.velocity.set(0, 0, 0);
  }
  dirty = true;
  await saveNow();
  return true;
}
