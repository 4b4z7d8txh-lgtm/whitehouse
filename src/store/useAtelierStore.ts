import { create } from 'zustand';
import { LITE } from '../lib/device';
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

export type ObjectKind =
  | 'artwork'
  | 'mirror'
  | 'plant'
  | 'cushion'
  | 'vase'
  | 'tableLamp'
  | 'floorLamp'
  | 'rug'
  | 'sideTable'
  | 'shelf'
  | 'stool';

export interface PlacedObject {
  id: string;
  kind: ObjectKind;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  scale: number;
  variant: number;
}

export type Quality = 'low' | 'balanced' | 'high' | 'ultra';
export type Mode = 'walk' | 'paint';
export type Phase = 'title' | 'intro' | 'studio';
export type Modal = null | 'gallery' | 'reset' | 'menu';

export interface CameraPose {
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

interface State {
  phase: Phase;
  /** Walk: move and look only. Paint: aim, paint and decorate. */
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
  quality: Quality;
  timeOfDay: number; // 0 morning · 0.5 afternoon · 1 evening
  roomName: string;
  locked: boolean;
  lockUnavailable: boolean;
  touch: boolean;
  hoverLabel: string | null;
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
  mode: 'walk',
  ready: false,
  tool: 'surface',
  color: '#a9b39a',
  texture: 'solid',
  finish: 'matte',
  brushSize: 0.14,
  placeKind: 'artwork',
  placeVariant: 0,
  placeRotation: 0,
  dockOpen: false,
  focus: false,
  muted: false,
  headBob: true,
  // phones open on the lightest setting; computers on Balanced
  quality: LITE ? 'low' : 'balanced',
  timeOfDay: 0.5,
  roomName: 'The Garden Room',
  locked: false,
  lockUnavailable: false,
  touch: false,
  hoverLabel: null,
  selectedId: null,
  gizmoMode: 'translate',
  carryingId: null,
  selectedSurface: null,
  objects: [],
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

/** Switch between walking and painting, tidying up anything paint-only. */
export function setMode(mode: Mode) {
  const s = getState();
  if (s.mode === mode) return;
  if (mode === 'walk') {
    // put a carried object back where it came from
    const o = s.carryingId ? s.objects.find((x) => x.id === s.carryingId) : null;
    const root = o ? registry.placed.get(o.id) : null;
    if (o && root) {
      root.position.set(...o.position);
      root.quaternion.set(...o.quaternion);
    }
    s.set({ mode, dockOpen: false, selectedId: null, carryingId: null, selectedSurface: null, hoverLabel: null });
  } else {
    s.set({ mode });
  }
}
