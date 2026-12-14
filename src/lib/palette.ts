import type { BrushSize, ColorSwatch, TextureId, ToolId } from '../types';

export const COLORS: ColorSwatch[] = [
  { name: 'Cherry Red', hex: '#e63946' },
  { name: 'Coral', hex: '#ff7f6b' },
  { name: 'Orange', hex: '#ff9f1c' },
  { name: 'Peach', hex: '#ffc09f' },
  { name: 'Sunshine Yellow', hex: '#ffd23f' },
  { name: 'Lemon', hex: '#fff3a3' },
  { name: 'Lime', hex: '#b5e550' },
  { name: 'Leaf Green', hex: '#4caf50' },
  { name: 'Mint', hex: '#a8e6cf' },
  { name: 'Teal', hex: '#2ec4b6' },
  { name: 'Sky Blue', hex: '#8ecae6' },
  { name: 'Ocean Blue', hex: '#3a86ff' },
  { name: 'Navy', hex: '#1d3557' },
  { name: 'Lavender', hex: '#cdb4db' },
  { name: 'Purple', hex: '#9b5de5' },
  { name: 'Plum', hex: '#6a2c70' },
  { name: 'Bubblegum Pink', hex: '#ffafcc' },
  { name: 'Hot Pink', hex: '#f15bb5' },
  { name: 'Chocolate', hex: '#7f5539' },
  { name: 'Sand', hex: '#e6ccb2' },
  { name: 'Cloud Grey', hex: '#d9d9d9' },
  { name: 'Stone Grey', hex: '#8d99ae' },
  { name: 'Snow White', hex: '#ffffff' },
  { name: 'Midnight', hex: '#2b2d42' },
];

export const colorName = (hex: string) =>
  COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? 'colour';

export const SIZES: { id: BrushSize; label: string; px: number }[] = [
  { id: 'small', label: 'Small', px: 10 },
  { id: 'medium', label: 'Medium', px: 24 },
  { id: 'large', label: 'Large', px: 48 },
];

export const sizePx = (s: BrushSize) => SIZES.find((x) => x.id === s)!.px;

export const TOOLS: { id: ToolId; label: string; hint: string }[] = [
  { id: 'brush', label: 'Brush', hint: 'Drag your finger to paint!' },
  { id: 'roller', label: 'Roller', hint: 'Roll big stripes of paint across a wall.' },
  { id: 'spray', label: 'Spray', hint: 'Hold down to spray a fuzzy cloud of paint.' },
  { id: 'bucket', label: 'Bucket', hint: 'Tap a wall or furniture to fill it all at once!' },
  { id: 'eraser', label: 'Eraser', hint: 'Rub out paint to make it white again.' },
  { id: 'texture', label: 'Patterns', hint: 'Pick a pattern, then paint it on!' },
  { id: 'sticker', label: 'Stickers', hint: 'Pick a sticker, then tap the room to stick it.' },
  { id: 'move', label: 'Move', hint: 'Tap a sticker to move it, make it bigger or smaller.' },
];

export const TEXTURES: { id: TextureId; label: string }[] = [
  { id: 'none', label: 'Plain' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'dots', label: 'Polka dots' },
  { id: 'stars', label: 'Stars' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'clouds', label: 'Clouds' },
  { id: 'bricks', label: 'Bricks' },
  { id: 'wood', label: 'Wood' },
  { id: 'tiles', label: 'Tiles' },
  { id: 'glitter', label: 'Glitter' },
];

// ---- small colour helpers ----

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mix a colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const target = amount >= 0 ? 255 : 0;
  const t = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (target - c) * t);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export function isLight(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 186;
}
