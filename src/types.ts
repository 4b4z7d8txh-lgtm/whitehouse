// Shared types for My Little Decorator.

export type RoomId = 'bedroom' | 'living' | 'kitchen';

export type ToolId =
  | 'brush'
  | 'roller'
  | 'spray'
  | 'bucket'
  | 'eraser'
  | 'texture'
  | 'sticker'
  | 'move';

export type BrushSize = 'small' | 'medium' | 'large';

export type TextureId =
  | 'none'
  | 'stripes'
  | 'dots'
  | 'stars'
  | 'hearts'
  | 'clouds'
  | 'bricks'
  | 'wood'
  | 'tiles'
  | 'glitter';

export type StickerKind =
  // small stickers
  | 'star'
  | 'heart'
  | 'rainbow'
  | 'flower'
  | 'butterfly'
  | 'smile'
  | 'moon'
  | 'cat'
  // decorations
  | 'picture'
  | 'poster'
  | 'plant'
  | 'cushion'
  | 'rug'
  | 'lamp'
  | 'balloons'
  | 'lights';

/** One paintable surface of a room (a wall, the door, a bed blanket...). */
export interface Region {
  id: string;
  label: string;
  /** SVG path data in room coordinates (1200 x 800). */
  d: string;
  /** The "blank" colour the eraser restores. */
  base: string;
  /** Use the even-odd rule (for frames with holes). */
  evenOdd?: boolean;
  /** Extra outline-only lines (drawer handles, window bars...). */
  details?: string;
}

export interface RoomDef {
  id: RoomId;
  name: string;
  /** Painted back-to-front: later regions sit on top of earlier ones. */
  regions: Region[];
}

export interface PlacedItem {
  id: string;
  kind: StickerKind;
  x: number;
  y: number;
  scale: number;
  flip: boolean;
  color: string;
}

export interface SavedRoom {
  roomId: RoomId;
  paint: Blob | null;
  items: PlacedItem[];
  updatedAt: number;
}

export interface GallerySnapshot {
  id: string;
  roomId: RoomId;
  createdAt: number;
  thumb: Blob;
  full: Blob;
}

export interface Settings {
  roomId: RoomId;
  speech: boolean;
  tool: ToolId;
  color: string;
  size: BrushSize;
  /** Pattern used by the pattern brush. */
  texture: TextureId;
  /** Pattern used by the paint bucket ('none' = plain colour). */
  fillTexture: TextureId;
}

export interface PaintEntry {
  kind: 'paint';
  x: number;
  y: number;
  before: ImageData;
  after: ImageData;
}

export type HistoryEntry =
  | PaintEntry
  | { kind: 'items'; before: PlacedItem[]; after: PlacedItem[] }
  | { kind: 'clear'; paintBefore: ImageData; itemsBefore: PlacedItem[] };

export interface ColorSwatch {
  name: string;
  hex: string;
}
