export interface Swatch {
  name: string;
  hex: string;
}

export interface SwatchGroup {
  name: string;
  swatches: Swatch[];
}

/** Curated palette — 48 colours: clean, pristine tones first, then muted architectural families. */
export const PALETTE: SwatchGroup[] = [
  {
    name: 'Pristine',
    swatches: [
      { name: 'Pure White', hex: '#fbfaf7' },
      { name: 'Gallery White', hex: '#f2f1ec' },
      { name: 'Clear Sky', hex: '#cfe2ee' },
      { name: 'Fresh Mint', hex: '#c6e4d3' },
      { name: 'Butter', hex: '#f4e4a6' },
      { name: 'Petal', hex: '#f3cdd3' },
    ],
  },
  {
    name: 'Pristine Brights',
    swatches: [
      { name: 'Cornflower', hex: '#8fb3dd' },
      { name: 'Leaf', hex: '#8fc49c' },
      { name: 'Sunshine', hex: '#ecc45f' },
      { name: 'Coral', hex: '#ee9a84' },
      { name: 'Lilac', hex: '#c6b6e4' },
      { name: 'Ocean', hex: '#4f86a8' },
    ],
  },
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

/** Fabrics, timbers and floors that are not in the paint chart. */
const TONES: Record<string, string> = {
  '#e2d6c4': 'Flax',
  '#d9cfbd': 'Natural Linen',
  '#c9b79c': 'Oatmeal',
  '#a9a49a': 'Pewter',
  '#2f3134': 'Onyx',
  '#5f6b6d': 'Lead',
  '#3c4b5f': 'Navy',
  '#efebe3': 'Soft White',
  '#efe7da': 'Parchment',
  '#cdbb9c': 'Wool',
  '#d2b28c': 'Light Oak',
  '#b48e68': 'Natural Oak',
  '#b08a62': 'Oak',
  '#9c7752': 'Warm Oak',
  '#6f5644': 'Smoked Oak',
  '#4a382c': 'Dark Walnut',
  '#e2d8c9': 'Whitewashed Oak',
  '#d9ccb6': 'Travertine',
  '#b0aca4': 'Concrete',
  '#ebe6dc': 'Terrazzo',
  '#efebe4': 'Marble',
  '#c8b693': 'Sisal',
};

export function swatchName(hex: string): string {
  const h = hex.toLowerCase();
  return ALL_SWATCHES.find((w) => w.hex.toLowerCase() === h)?.name ?? TONES[h] ?? hex.toUpperCase();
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
  | 'metal'
  | 'concrete'
  | 'terrazzo'
  | 'checker'
  | 'sisal';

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
  { id: 'concrete', name: 'Concrete', hint: 'Polished concrete' },
  { id: 'terrazzo', name: 'Terrazzo', hint: 'Speckled terrazzo stone' },
  { id: 'checker', name: 'Checker', hint: 'Two-tone marble squares' },
  { id: 'sisal', name: 'Sisal', hint: 'Woven sisal carpet' },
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

/** Ready-made floors, offered when the floor is chosen with the Whole tool. */
export const FLOORS: { name: string; texture: TextureKind; color: string; finish: FinishKind }[] = [
  { name: 'Natural Oak', texture: 'oak', color: '#b48e68', finish: 'satin' },
  { name: 'Light Oak', texture: 'oak', color: '#d2b28c', finish: 'satin' },
  { name: 'Whitewashed Oak', texture: 'oak', color: '#e2d8c9', finish: 'matte' },
  { name: 'Smoked Oak', texture: 'oak', color: '#6f5644', finish: 'satin' },
  { name: 'Herringbone', texture: 'herringbone', color: '#b48e68', finish: 'satin' },
  { name: 'Travertine', texture: 'travertine', color: '#d9ccb6', finish: 'satin' },
  { name: 'Concrete', texture: 'concrete', color: '#b0aca4', finish: 'satin' },
  { name: 'Terrazzo', texture: 'terrazzo', color: '#ebe6dc', finish: 'gloss' },
  { name: 'Marble Checker', texture: 'checker', color: '#efebe4', finish: 'gloss' },
  { name: 'Sisal Carpet', texture: 'sisal', color: '#c8b693', finish: 'matte' },
  { name: 'Green Zellige', texture: 'zellige', color: '#7f9488', finish: 'gloss' },
  { name: 'Painted White', texture: 'solid', color: '#f2f1ec', finish: 'eggshell' },
];
