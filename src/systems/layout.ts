/** Changing the layout of the house while everything in it comes along. */
import { introPlan, introToHall } from '../controls/FirstPersonControls';
import { rig } from '../controls/input';
import { loadLight } from '../lib/assets';
import type { Cell } from '../lib/geometry';
import { history } from '../lib/history';
import { carryStrokes, clearSurfaces, dressLike, endStroke, loadSurfaceImage, setFinish, surfaces, type Mark, type Patch, type Surface } from '../lib/paint';
import { readRooms } from '../lib/roomlight';
import { forgetPainted, loadPaint, memory, noteMarks, peekRoom } from '../lib/storage';
import { arrange, type Arrangement, type Poses } from '../scene/arrange';
import { defaultObjects } from '../scene/defaults';
import { onBuilt } from '../scene/House';
import { LAYOUTS, layoutById } from '../scene/layouts';
import { holesIn, LEVEL_H, levelOf, PLAN, planOf, roomSpawn, setPlan, wallHeight, type LayoutId } from '../scene/plan';
import { getState, type PlacedObject } from '../store/useAtelierStore';

/** The plan to build first: the one of the saved design. */
export async function savedLayout(): Promise<LayoutId> {
  const q = new URLSearchParams(location.search);
  const asked = q.has('debug') && q.get('layout');
  const doc = await peekRoom();
  getState().set({ begun: !!doc });
  return layoutById(asked || doc?.layout).id;
}

export function standIn(id: LayoutId) {
  setPlan(id);
  readRooms();
  introToHall();
  getState().set({ layout: id });
}

const posesOf = (objects: PlacedObject[]): Poses => Object.fromEntries(objects.map((o) => [o.id, { position: o.position, quaternion: o.quaternion }]));

const drafts = new Map<LayoutId, { of: PlacedObject[]; from: LayoutId; result: Arrangement }>();
/** How the present furniture would stand in a layout. */
export function furnished(id: LayoutId): Arrangement {
  const { objects } = getState();
  if (id === PLAN.layout.id) return { objects, elsewhere: 0 };
  let d = drafts.get(id);
  if (!d || d.of !== objects || d.from !== PLAN.layout.id) {
    d = { of: objects, from: PLAN.layout.id, result: arrange(objects, PLAN, planOf(id), memory.poses[id]) };
    drafts.set(id, d);
  }
  return d.result;
}

/** The furniture a layout comes with. */
export const originals = (id: LayoutId) => (id === 'classic' ? defaultObjects() : arrange(defaultObjects(), planOf('classic'), planOf(id)).objects);

/** Take the house down and build it again from another plan, unpainted. */
export async function rebuild(id: LayoutId, objects: PlacedObject[]) {
  const light = await loadLight(id);
  const s = getState();
  endStroke();
  history.clear();
  const free = clearSurfaces();
  const built = new Promise<void>((done) => (onBuilt.call = done));
  drafts.clear();
  setPlan(id);
  readRooms();
  light();
  introToHall();
  s.set({ layout: id, objects, selectedId: null, carryingId: null, selectedSurface: null, hoverLabel: null });
  await built;
  onBuilt.call = null;
  forgetPainted();
  free();
}

/** Build another layout and move everything into it: furniture, paint and floors. Returns how many pieces had to go to another room. */
export async function moveTo(id: LayoutId): Promise<number> {
  const s = getState();
  const old = PLAN;
  const here = old.roomAt(rig.position.x, rig.position.z, levelOf(rig.position.y));
  noteMarks();
  const next = furnished(id);
  memory.poses[old.layout.id] = posesOf(s.objects);
  delete memory.poses[id];
  await rebuild(id, next.objects);
  await repaint();
  if (s.phase === 'studio') {
    const room = PLAN.room.get(here ? (PLAN.room.has(here.id) ? here.id : (PLAN.layout.zones[here.id]?.room ?? 'hall')) : 'hall')!;
    const at = roomSpawn(room);
    rig.position.set(at.x, room.level * LEVEL_H, at.z);
    rig.velocity.set(0, 0, 0);
    rig.yaw = at.yaw;
    rig.pitch = -0.08;
  } else introPlan.then = null;
  return next.elsewhere;
}

// ---------------------------------------------------------------- paint

/** The latest thing done to a surface, in whichever layout that was. */
function latest(id: string): { mark: Mark; layout: LayoutId } | null {
  let best: { mark: Mark; layout: LayoutId } | null = null;
  // the current layout first, so its own brushwork wins when nothing newer exists
  for (const layout of [PLAN.layout.id, ...LAYOUTS.map((l) => l.id)]) {
    const mark = memory.marks[layout]?.[id];
    if (mark && (!best || mark.at > best.mark.at)) best = { mark, layout };
  }
  return best;
}

async function repaint() {
  const cut = (id: string) => id.lastIndexOf('-');
  for (const s of surfaces.values()) {
    let found = latest(s.id);
    const like = PLAN.room.get(s.id.slice(0, cut(s.id)))?.like;
    if (!found && like) {
      found = latest(`${like}${s.id.slice(cut(s.id))}`);
      // a new room takes the colour of its neighbour, not what was drawn on its walls
      if (found) found = { ...found, mark: { ...found.mark, strokes: false } };
    }
    if (!found) continue;
    const { mark, layout } = found;
    dressLike(s, mark);
    if (!mark.strokes) continue;
    try {
      const blob = await loadPaint(layout, s.id);
      if (!blob) continue;
      const img = await createImageBitmap(blob);
      if (layout === PLAN.layout.id) loadSurfaceImage(s, img);
      else if (mark.sheet) carryStrokes(s, img, mark.sheet, patches(s, mark.sheet.cells, layout));
      img.close();
      setFinish(s, mark.finish, mark.bump);
      Object.assign(s, { strokes: true, at: mark.at });
    } catch (e) {
      console.warn(`Atelier: could not carry the brushwork of ${s.id}`, e);
    }
  }
}

/** Which part of a surface in the old layout goes on which part of the new one. */
function patches(s: Surface, cells: Cell[], layout: LayoutId): Patch[] {
  const at = s.id.lastIndexOf('-');
  const part = s.id.slice(at + 1);
  const room = s.id.slice(0, at);
  if (part === 'walls') {
    const old = planOf(layout);
    const was = old.faces.filter((f) => f.room === room);
    const now = PLAN.faces.filter((f) => f.room === room);
    if (was.length !== cells.length || now.length !== s.cells.length) return [];
    const H = wallHeight(old.room.get(room)!);
    return now.map((f, i) => {
      // the longest wall that looked the same way, or simply the longest
      const long = (list: typeof was) => [...list].sort((a, b) => b.s1 - b.s0 - (a.s1 - a.s0))[0];
      const twin = long(was.filter((g) => g.axis === f.axis && g.n === f.n)) ?? long(was);
      const from = cells[was.indexOf(twin)];
      const gaps = holesIn(old, twin).map((h) => ({ x: from.x + from.w / 2 + h.u0, y: from.y + H - h.y1, w: h.u1 - h.u0, h: h.y1 - h.y0 }));
      return { from, to: s.cells[i], gaps };
    });
  }
  if (part === 'floor' || part === 'ceiling') {
    const from = [...cells].sort((a, b) => b.w * b.h - a.w * a.h)[0];
    return s.cells.map((to) => ({ from, to }));
  }
  return s.cells.map((to, i) => ({ from: cells[i % cells.length], to }));
}
