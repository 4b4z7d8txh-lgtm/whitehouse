import { create } from 'zustand';
import type { Category } from '../scene/Catalogue';
import { defaultObjects } from '../scene/defaults';
import type { LayoutId } from '../scene/layouts';
import { registry } from '../systems/registry';
import type { FinishKind, TextureKind } from '../lib/palette';

export type Tool =
  | 'surface'
  | 'brush'
  | 'roller'
  | 'spray'
  | 'bucket'
  | 'eraser'
  | 'texture'
  | 'material'
  | 'place'
  | 'move';

export const PAINT_TOOLS: Tool[] = ['surface', 'brush', 'roller', 'spray', 'bucket', 'eraser', 'texture', 'material'];
export const STROKE_TOOLS: Tool[] = ['brush', 'roller', 'spray', 'eraser', 'texture'];

/** A key of the furniture catalogue (see scene/Catalogue.tsx). */
export type ObjectKind = string;

export interface PlacedObject {
  id: string;
  kind: ObjectKind;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  scale: number;
  variant: number;
  /** Chosen colour for furniture that can be recoloured. */
  color?: string;
}

export type Mode = 'walk' | 'paint' | 'furnish';
export type Phase = 'title' | 'intro' | 'studio';
export type Modal = null | 'gallery' | 'reset' | 'menu' | 'layout';

export interface CameraPose {
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

interface State {
  phase: Phase;
  /** The layout the house is built from. */
  layout: LayoutId;
  /** There is a design to come back to. */
  begun: boolean;
  /** Walk: move and look only. Paint: aim and paint. Furnish: add, move and change furniture. */
  mode: Mode;
  ready: boolean;
  tool: Tool;
  color: string;
  texture: TextureKind;
  finish: FinishKind;
  brushSize: number; // radius, metres
  placeKind: ObjectKind;
  placeVariant: number;
  placeRotation: number; // degrees, 15° steps
  dockOpen: boolean;
  focus: boolean;
  muted: boolean;
  headBob: boolean;
  timeOfDay: number; // 0 morning · 0.5 afternoon · 1 evening
  roomName: string;
  locked: boolean;
  lockUnavailable: boolean;
  touch: boolean;
  hoverLabel: string | null;
  /** The room the viewer is standing in. */
  here: string;
  /** Furniture catalogue category shown in Furnish mode. */
  category: Category;
  selectedId: string | null;
  gizmoMode: 'translate' | 'rotate' | 'scale';
  carryingId: string | null;
  /** Surface chosen with the whole-surface tool, recoloured from its panel. */
  selectedSurface: string | null;
  objects: PlacedObject[];
  canUndo: boolean;
  canRedo: boolean;
  onboardingStep: number; // 0..2, 3 = done
  hintSeen: boolean;
  modal: Modal;
  toast: { id: number; text: string } | null;
  exporting: boolean;
  set: (p: Partial<State>) => void;
  notify: (text: string) => void;
}

let toastId = 0;

export const useAtelier = create<State>((set) => ({
  phase: 'title',
  layout: 'classic',
  begun: false,
  mode: 'walk',
  ready: false,
  tool: 'surface',
  color: '#a9b39a',
  texture: 'solid',
  finish: 'matte',
  brushSize: 0.14,
  placeKind: 'sofa',
  placeVariant: 0,
  placeRotation: 0,
  dockOpen: false,
  focus: false,
  muted: false,
  headBob: true,
  timeOfDay: 0.5,
  roomName: 'Our House',
  locked: false,
  lockUnavailable: false,
  touch: false,
  hoverLabel: null,
  here: '',
  category: 'Living',
  selectedId: null,
  gizmoMode: 'translate',
  carryingId: null,
  selectedSurface: null,
  objects: defaultObjects(),
  canUndo: false,
  canRedo: false,
  onboardingStep: 0,
  hintSeen: false,
  modal: null,
  toast: null,
  exporting: false,
  set: (p) => set(p),
  notify: (text) => set({ toast: { id: ++toastId, text } }),
}));

export const getState = () => useAtelier.getState();

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export const FURNISH_TOOLS: Tool[] = ['place', 'move'];

/** Switch between walking, painting and furnishing, tidying up whatever the old mode left open. */
export function setMode(mode: Mode) {
  const s = getState();
  if (s.mode === mode) return;
  if (s.carryingId) {
    // put a carried object back where it came from
    const o = s.objects.find((x) => x.id === s.carryingId);
    const root = o ? registry.placed.get(o.id) : null;
    if (o && root) {
      root.position.set(...o.position);
      root.quaternion.set(...o.quaternion);
    }
  }
  const tidy = { selectedId: null, carryingId: null, selectedSurface: null, hoverLabel: null };
  if (mode === 'walk') s.set({ mode, dockOpen: false, ...tidy });
  else if (mode === 'paint') s.set({ mode, ...tidy, tool: PAINT_TOOLS.includes(s.tool) ? s.tool : 'surface' });
  else s.set({ mode, ...tidy, tool: 'move' });
}
