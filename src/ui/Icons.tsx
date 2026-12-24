import {
  BrickWall,
  ChevronDown,
  Copy,
  Eraser,
  Footprints,
  ImageDown,
  Images,
  Layers,
  Maximize,
  MousePointer2,
  Move,
  Paintbrush,
  PaintBucket,
  PaintRoller,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Settings2,
  Sofa,
  SprayCan,
  Sun,
  SwatchBook,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from 'lucide-react';

const icon = (I: LucideIcon) => (props: { size?: number }) => <I size={props.size ?? 18} strokeWidth={1.75} aria-hidden />;

export const Icon = {
  brush: icon(Paintbrush),
  roller: icon(PaintRoller),
  spray: icon(SprayCan),
  bucket: icon(PaintBucket),
  eraser: icon(Eraser),
  texture: icon(SwatchBook),
  material: icon(Layers),
  wall: icon(BrickWall),
  undo: icon(Undo2),
  redo: icon(Redo2),
  gallery: icon(Images),
  export: icon(ImageDown),
  focus: icon(Maximize),
  sound: icon(Volume2),
  mute: icon(VolumeX),
  settings: icon(Settings2),
  close: icon(X),
  rotateL: icon(RotateCcw),
  rotateR: icon(RotateCw),
  trash: icon(Trash2),
  copy: icon(Copy),
  move: icon(Move),
  sun: icon(Sun),
  walk: icon(Footprints),
  plus: icon(Plus),
  sofa: icon(Sofa),
  pointer: icon(MousePointer2),
  pipette: icon(Pipette),
  down: icon(ChevronDown),
};

export type IconName = keyof typeof Icon;

/** The Atelier mark: an A drawn as a gable. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="mark">
      <rect width="32" height="32" rx="7" fill="currentColor" />
      <path d="M8.5 24 16 8l7.5 16M11.8 18.2h8.4" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}
