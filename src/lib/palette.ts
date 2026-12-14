export interface Swatch {
  name: string;
  hex: string;
}

export interface SwatchGroup {
  name: string;
  swatches: Swatch[];
}

/** Curated, muted architectural palette — 36 colours in six families. */
export const PALETTE: SwatchGroup[] = [
  {
    name: 'Whites',
    swatches: [
      { name: 'Chalk', hex: '#f3efe7' },
      { name: 'Paper', hex: '#ece5d8' },
      { name: 'Bone', hex: '#e3d9c6' },
      { name: 'Linen', hex: '#ddd2bf' },
      { name: 'Oat', hex: '#cfc2a9' },
      { name: 'Ivory Lime', hex: '#e9e6d4' },
    ],
  },
  {
    name: 'Minerals',
    swatches: [
      { name: 'Stone', hex: '#bdb3a3' },
      { name: 'Pumice', hex: '#a59d91' },
      { name: 'Slate Grey', hex: '#7f7d78' },
      { name: 'Graphite', hex: '#55534f' },
      { name: 'Charcoal', hex: '#363533' },
      { name: 'Ink', hex: '#24272b' },
    ],
  },
  {
    name: 'Greens',
    swatches: [
      { name: 'Sage', hex: '#a9b39a' },
      { name: 'Celadon', hex: '#bcc6b0' },
      { name: 'Lichen', hex: '#8d977a' },
      { name: 'Olive Grove', hex: '#6d7258' },
      { name: 'Eucalyptus', hex: '#7f9488' },
      { name: 'Forest', hex: '#44503f' },
    ],
  },
  {
    name: 'Earth',
    swatches: [
      { name: 'Clay', hex: '#b9826a' },
      { name: 'Terracotta', hex: '#a4644b' },
      { name: 'Ochre', hex: '#c49a52' },
      { name: 'Mustard Seed', hex: '#b5913f' },
      { name: 'Sienna', hex: '#8b5a3c' },
      { name: 'Walnut', hex: '#5c4636' },
    ],
  },
  {
    name: 'Blues',
    swatches: [
      { name: 'Mist', hex: '#c8d0d2' },
      { name: 'Dusty Blue', hex: '#9aabb5' },
      { name: 'Harbour', hex: '#6f8796' },
      { name: 'Denim', hex: '#56677a' },
      { name: 'Lavender Ash', hex: '#a9a3b3' },
      { name: 'Midnight', hex: '#2f3a4a' },
    ],
  },
  {
    name: 'Blush',
    swatches: [
      { name: 'Soft Blush', hex: '#e2c3b6' },
      { name: 'Rose Plaster', hex: '#d3a99a' },
      { name: 'Dusk Pink', hex: '#c09289' },
      { name: 'Mauve', hex: '#9f7f7f' },
      { name: 'Apricot', hex: '#e0b18c' },
      { name: 'Bordeaux', hex: '#6e3d3d' },
    ],
  },
];

export const ALL_SWATCHES = PALETTE.flatMap((g) => g.swatches);

export function swatchName(hex: string): string {
  const s = ALL_SWATCHES.find((w) => w.hex.toLowerCase() === hex.toLowerCase());
  return s ? s.name : hex.toUpperCase();
}

export type TextureKind =
  | 'solid'
  | 'limewash'
  | 'plaster'
  | 'linen'
  | 'stripes'
  | 'polka'
  | 'herringbone'
  | 'oak'
  | 'travertine'
  | 'zellige'
  | 'metal';

export const TEXTURES: { id: TextureKind; name: string; hint: string }[] = [
  { id: 'solid', name: 'Flat Paint', hint: 'A smooth, even coat of colour' },
  { id: 'limewash', name: 'Limewash', hint: 'Soft, cloudy mineral wash' },
  { id: 'plaster', name: 'Plaster', hint: 'Hand-trowelled polished plaster' },
  { id: 'linen', name: 'Linen', hint: 'Fine woven fabric texture' },
  { id: 'stripes', name: 'Stripe Paper', hint: 'Classic striped wallpaper' },
  { id: 'polka', name: 'Dot Paper', hint: 'A quiet, small polka dot' },
  { id: 'herringbone', name: 'Herringbone', hint: 'Oak blocks laid in herringbone' },
  { id: 'oak', name: 'Oak Grain', hint: 'Wide oak boards' },
  { id: 'travertine', name: 'Travertine', hint: 'Honed travertine stone tiles' },
  { id: 'zellige', name: 'Zellige', hint: 'Glazed hand-cut tiles' },
  { id: 'metal', name: 'Brushed Metal', hint: 'Satin brushed metal' },
];

export type FinishKind = 'matte' | 'eggshell' | 'satin' | 'gloss' | 'metallic';

export const FINISHES: { id: FinishKind; name: string; roughness: number; metalness: number }[] = [
  { id: 'matte', name: 'Matte', roughness: 0.92, metalness: 0 },
  { id: 'eggshell', name: 'Eggshell', roughness: 0.72, metalness: 0 },
  { id: 'satin', name: 'Satin', roughness: 0.48, metalness: 0 },
  { id: 'gloss', name: 'Gloss', roughness: 0.2, metalness: 0 },
  { id: 'metallic', name: 'Metallic', roughness: 0.34, metalness: 0.85 },
];

export function finishParams(f: FinishKind) {
  return FINISHES.find((x) => x.id === f) ?? FINISHES[0];
}
