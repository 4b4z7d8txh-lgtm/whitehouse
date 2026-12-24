import { CATALOGUE, sizeOf } from '../scene/Catalogue';

/** Studio photographs of every piece in every style (made by tools/studio/pipe/shop.py). */
const PHOTOS = new Map(
  Object.entries(import.meta.glob('../assets/shop/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, -5),
    url,
  ]),
);

export const productPhoto = (kind: string, variant = 0) => PHOTOS.get(`${kind}_${variant}`) ?? PHOTOS.get(`${kind}_0`);

/** Real measurements: width × depth × height, or width × height for pieces that hang on a wall. */
export function productSize(kind: string, variant = 0, scale = 1) {
  const [w, h, d] = sizeOf(kind, variant).map((m) => Math.round(m * scale * 100));
  if (kind === 'rug') return `${w} × ${d} cm`;
  return CATALOGUE[kind].mount === 'wall' ? `${w} × ${h} cm` : `${w} × ${d} × ${h} cm`;
}
