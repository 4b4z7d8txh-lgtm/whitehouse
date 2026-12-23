/**
 * Everything that can be placed in the house: furniture, fittings and decor.
 * Origin on the floor at the middle of the footprint with the front facing +z.
 * Wall pieces start at the wall and stand out along +z; ceiling pieces hang
 * down. Upholstery, beds, curtains, plants and bathroom ware are modelled
 * pieces loaded from lib/assets; everything else is built from shapes here.
 */
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { assets, type ModelPart } from '../lib/assets';
import { LITE } from '../lib/device';
import { roundedBox } from '../lib/geometry';
import { ctx2d, drawRug, fillPattern, makeArtwork, makeCanvas, rng, shade } from '../lib/textures';
import type { ObjectKind } from '../store/useAtelierStore';
import { lampShades } from './Lighting';

type V3 = [number, number, number];

export type Category = 'Living' | 'Dining' | 'Kitchen' | 'Bedroom' | 'Bathroom' | 'Office' | 'Storage' | 'Lighting' | 'Decor';

export const CATEGORIES: { id: Category; hint: string }[] = [
  { id: 'Living', hint: 'Sofas, armchairs, tables, TV and fireplace' },
  { id: 'Dining', hint: 'Dining tables, chairs and stools' },
  { id: 'Kitchen', hint: 'Units, appliances, island and utility' },
  { id: 'Bedroom', hint: 'Beds, wardrobes, drawers and bedside tables' },
  { id: 'Bathroom', hint: 'Toilet, basin, bath, shower and radiators' },
  { id: 'Office', hint: 'Desk and chair' },
  { id: 'Storage', hint: 'Bookcases, sideboards, hall furniture' },
  { id: 'Lighting', hint: 'Pendants, table and floor lamps' },
  { id: 'Decor', hint: 'Art, mirrors, plants, rugs, curtains' },
];

export interface CatalogueItem {
  name: string;
  hint: string;
  category: Category;
  mount: 'wall' | 'floor' | 'ceiling';
  /** Width, height, depth of each style (one entry is shared by all). */
  sizes: V3[];
  variants: string[];
  /** Pushes back against the nearest wall when placed near one. */
  against?: boolean;
  /** Can be walked over (rugs, cushions). */
  walkable?: boolean;
  bulb?: V3;
  /** Default colour; items with one can be recoloured. */
  tint?: string;
}

const one = (w: number, h: number, d: number): V3[] => [[w, h, d]];

export const CATALOGUE: Record<ObjectKind, CatalogueItem> = {
  // living
  sofa: { name: 'Sofa', hint: 'A deep linen sofa', category: 'Living', mount: 'floor', sizes: [[2.1, 0.85, 0.92], [1.6, 0.85, 0.92], [1.25, 0.85, 0.92]], variants: ['3-seater', '2-seater', 'Snuggler'], against: true, tint: '#d9cfbd' },
  cornerSofa: { name: 'Corner Sofa', hint: 'An L-shaped sofa with a chaise', category: 'Living', mount: 'floor', sizes: one(2.6, 0.85, 1.75), variants: ['Right chaise', 'Left chaise'], against: true, tint: '#a9a49a' },
  armchair: { name: 'Armchair', hint: 'A comfortable upholstered chair', category: 'Living', mount: 'floor', sizes: one(0.86, 0.95, 0.86), variants: ['Club', 'Wingback'], tint: '#b9826a' },
  coffeeTable: { name: 'Coffee Table', hint: 'A low table for the sofa', category: 'Living', mount: 'floor', sizes: [[1.1, 0.42, 0.6], [0.85, 0.42, 0.85]], variants: ['Oak', 'Round'], tint: '#b08a62' },
  footstool: { name: 'Footstool', hint: 'An upholstered pouffe', category: 'Living', mount: 'floor', sizes: one(0.55, 0.42, 0.55), variants: ['Round', 'Square'], tint: '#c9b79c' },
  tvUnit: { name: 'TV Unit', hint: 'A low media cabinet', category: 'Living', mount: 'floor', sizes: one(1.6, 0.5, 0.42), variants: ['Oak', 'Painted'], against: true, tint: '#9c7752' },
  tv: { name: 'Television', hint: 'A flat-screen TV on a stand', category: 'Living', mount: 'floor', sizes: [[1.23, 0.78, 0.24], [1.45, 0.9, 0.26]], variants: ['55 inch', '65 inch'] },
  fireplace: { name: 'Fireplace', hint: 'A fire surround with a glowing hearth', category: 'Living', mount: 'floor', sizes: one(1.4, 1.15, 0.34), variants: ['Painted', 'Stone'], against: true, tint: '#efebe3' },
  sideTable: { name: 'Side Table', hint: 'Travertine top on an oak base', category: 'Living', mount: 'floor', sizes: one(0.5, 0.52, 0.5), variants: ['Travertine'] },
  // dining
  diningTable: { name: 'Dining Table', hint: 'Seats four to eight', category: 'Dining', mount: 'floor', sizes: [[1.8, 0.75, 0.9], [1.15, 0.75, 1.15], [2.4, 0.75, 1.0]], variants: ['6-seat', 'Round', '8-seat'], tint: '#b08a62' },
  diningChair: { name: 'Dining Chair', hint: 'A dining chair', category: 'Dining', mount: 'floor', sizes: one(0.46, 0.88, 0.5), variants: ['Oak', 'Upholstered'], tint: '#9c7752' },
  barStool: { name: 'Bar Stool', hint: 'A tall stool for the island', category: 'Dining', mount: 'floor', sizes: one(0.42, 0.76, 0.42), variants: ['Oak', 'Upholstered'], tint: '#9c7752' },
  bench: { name: 'Dining Bench', hint: 'A long oak bench', category: 'Dining', mount: 'floor', sizes: one(1.5, 0.46, 0.36), variants: ['Oak'], tint: '#b08a62' },
  // kitchen & utility
  baseUnit: { name: 'Base Unit', hint: 'A kitchen cupboard with worktop', category: 'Kitchen', mount: 'floor', sizes: one(0.6, 0.92, 0.62), variants: ['Cupboard', 'Drawers', 'Dishwasher'], against: true, tint: '#a9b39a' },
  sinkUnit: { name: 'Sink Unit', hint: 'A sink and tap on a base cupboard', category: 'Kitchen', mount: 'floor', sizes: one(0.8, 0.92, 0.62), variants: ['Steel sink', 'Ceramic sink'], against: true, tint: '#a9b39a' },
  cooker: { name: 'Oven & Hob', hint: 'A built-in oven with hob, or a range cooker', category: 'Kitchen', mount: 'floor', sizes: [[0.6, 0.92, 0.62], [1.0, 0.92, 0.64]], variants: ['Built-in', 'Range cooker'], against: true, tint: '#a9b39a' },
  fridge: { name: 'Fridge Freezer', hint: 'A tall fridge freezer', category: 'Kitchen', mount: 'floor', sizes: one(0.6, 1.85, 0.66), variants: ['Steel', 'White', 'Black'], against: true },
  tallUnit: { name: 'Tall Larder', hint: 'A tall kitchen or utility cupboard', category: 'Kitchen', mount: 'floor', sizes: one(0.6, 2.1, 0.62), variants: ['Larder'], against: true, tint: '#a9b39a' },
  island: { name: 'Kitchen Island', hint: 'An island with a breakfast bar', category: 'Kitchen', mount: 'floor', sizes: one(1.9, 0.92, 0.95), variants: ['Island'], tint: '#5f6b6d' },
  wallUnit: { name: 'Wall Cupboard', hint: 'A kitchen wall cabinet', category: 'Kitchen', mount: 'wall', sizes: one(0.6, 0.72, 0.33), variants: ['Single', 'Glazed'], tint: '#a9b39a' },
  cookerHood: { name: 'Cooker Hood', hint: 'A chimney extractor', category: 'Kitchen', mount: 'wall', sizes: one(0.6, 0.9, 0.5), variants: ['Steel', 'Black'] },
  washer: { name: 'Washing Machine', hint: 'A washer or tumble dryer', category: 'Kitchen', mount: 'floor', sizes: one(0.6, 0.85, 0.6), variants: ['Washer', 'Tumble dryer'], against: true },
  // bedroom
  bed: { name: 'Bed', hint: 'An upholstered bed with bedding', category: 'Bedroom', mount: 'floor', sizes: [[0.95, 1.05, 2.05], [1.45, 1.05, 2.1], [1.65, 1.1, 2.15]], variants: ['Single', 'Double', 'King'], against: true, tint: '#c9b79c' },
  bedside: { name: 'Bedside Table', hint: 'A small table with a drawer', category: 'Bedroom', mount: 'floor', sizes: one(0.45, 0.52, 0.4), variants: ['Oak', 'Painted'], against: true, tint: '#9c7752' },
  wardrobe: { name: 'Wardrobe', hint: 'A tall hanging wardrobe', category: 'Bedroom', mount: 'floor', sizes: [[1.0, 2.05, 0.6], [1.5, 2.05, 0.6]], variants: ['Double', 'Triple'], against: true, tint: '#efebe3' },
  drawers: { name: 'Chest of Drawers', hint: 'Five deep drawers', category: 'Bedroom', mount: 'floor', sizes: one(0.9, 0.86, 0.45), variants: ['Oak', 'Painted'], against: true, tint: '#9c7752' },
  dressingTable: { name: 'Dressing Table', hint: 'A table with a mirror', category: 'Bedroom', mount: 'floor', sizes: one(1.1, 1.45, 0.45), variants: ['Dressing table'], against: true, tint: '#efebe3' },
  // bathroom
  toilet: { name: 'Toilet', hint: 'A close-coupled WC', category: 'Bathroom', mount: 'floor', sizes: one(0.4, 0.8, 0.68), variants: ['Toilet'], against: true },
  basin: { name: 'Basin', hint: 'A washbasin on a pedestal or vanity unit', category: 'Bathroom', mount: 'floor', sizes: [[0.55, 0.88, 0.45], [0.8, 0.88, 0.47]], variants: ['Pedestal', 'Vanity unit'], against: true, tint: '#7f9488' },
  bath: { name: 'Bath', hint: 'A built-in bath with taps', category: 'Bathroom', mount: 'floor', sizes: one(1.7, 0.56, 0.75), variants: ['Bath'], against: true },
  shower: { name: 'Shower', hint: 'A shower tray and glass screen', category: 'Bathroom', mount: 'floor', sizes: one(0.9, 2.0, 0.9), variants: ['Enclosure', 'Walk-in'], against: true },
  towelRail: { name: 'Towel Radiator', hint: 'A heated towel ladder', category: 'Bathroom', mount: 'wall', sizes: one(0.5, 1.0, 0.1), variants: ['Chrome', 'Black'] },
  radiator: { name: 'Radiator', hint: 'A column radiator', category: 'Bathroom', mount: 'wall', sizes: one(1.0, 0.6, 0.1), variants: ['Column'], tint: '#f2f1ec' },
  // office
  desk: { name: 'Desk', hint: 'A writing desk with a drawer', category: 'Office', mount: 'floor', sizes: one(1.2, 0.75, 0.6), variants: ['Oak', 'Painted'], against: true, tint: '#b08a62' },
  officeChair: { name: 'Office Chair', hint: 'A swivel chair', category: 'Office', mount: 'floor', sizes: one(0.62, 1.0, 0.62), variants: ['Fabric'], tint: '#55534f' },
  // storage
  bookcase: { name: 'Bookcase', hint: 'Tall shelves full of books', category: 'Storage', mount: 'floor', sizes: one(0.9, 1.9, 0.34), variants: ['Oak', 'Painted'], against: true, tint: '#9c7752' },
  sideboard: { name: 'Sideboard', hint: 'A long cabinet on legs', category: 'Storage', mount: 'floor', sizes: one(1.6, 0.78, 0.45), variants: ['Oak', 'Painted'], against: true, tint: '#9c7752' },
  console: { name: 'Console Table', hint: 'A slim hall table', category: 'Storage', mount: 'floor', sizes: one(1.1, 0.78, 0.34), variants: ['Oak'], against: true, tint: '#9c7752' },
  shoeBench: { name: 'Shoe Bench', hint: 'A bench with a shoe shelf', category: 'Storage', mount: 'floor', sizes: one(1.0, 0.48, 0.36), variants: ['Oak'], against: true, tint: '#b08a62' },
  coatStand: { name: 'Coat Stand', hint: 'A tall stand with hooks', category: 'Storage', mount: 'floor', sizes: one(0.5, 1.8, 0.5), variants: ['Oak'] },
  shelf: { name: 'Wall Shelf', hint: 'Oak shelf with a few books', category: 'Storage', mount: 'wall', sizes: one(0.92, 0.3, 0.22), variants: ['Oak', 'Black'] },
  // lighting
  pendant: { name: 'Pendant Light', hint: 'A ceiling light', category: 'Lighting', mount: 'ceiling', sizes: one(0.45, 0.75, 0.45), variants: ['Globe', 'Drum', 'Dome'], bulb: [0, -0.62, 0], tint: '#efe7da' },
  tableLamp: { name: 'Table Lamp', hint: 'Ceramic lamp with a linen shade', category: 'Lighting', mount: 'floor', sizes: one(0.38, 0.62, 0.38), variants: ['Stone', 'Charcoal'], bulb: [0, 0.5, 0] },
  floorLamp: { name: 'Floor Lamp', hint: 'Tripod lamp in oak and linen', category: 'Lighting', mount: 'floor', sizes: one(0.52, 1.6, 0.52), variants: ['Tripod'], bulb: [0, 1.42, 0] },
  // decor
  artwork: { name: 'Framed Art', hint: 'An abstract print in a frame', category: 'Decor', mount: 'wall', sizes: one(0.62, 0.8, 0.04), variants: ['1', '2', '3', '4', '5', '6'] },
  mirror: { name: 'Mirror', hint: 'A round or tall mirror', category: 'Decor', mount: 'wall', sizes: one(0.8, 0.8, 0.03), variants: ['Round brass', 'Tall oak'] },
  clock: { name: 'Wall Clock', hint: 'A simple station clock', category: 'Decor', mount: 'wall', sizes: one(0.4, 0.4, 0.05), variants: ['Clock'] },
  curtains: { name: 'Curtains', hint: 'A pair of curtains on a pole — hang over a window', category: 'Decor', mount: 'wall', sizes: one(2.2, 2.4, 0.16), variants: ['Full length', 'Sill length'], tint: '#e2d6c4' },
  plant: { name: 'Plant', hint: 'A leafy plant in a pot', category: 'Decor', mount: 'floor', sizes: one(0.5, 1.2, 0.5), variants: ['Small', 'Tall'] },
  vase: { name: 'Vase', hint: 'A hand-thrown ceramic vase', category: 'Decor', mount: 'floor', sizes: one(0.25, 0.46, 0.25), variants: ['Tall', 'Round', 'Clay', 'Charcoal'], walkable: true },
  cushion: { name: 'Cushion', hint: 'A soft linen cushion', category: 'Decor', mount: 'floor', sizes: one(0.44, 0.42, 0.2), variants: ['1'], walkable: true, tint: '#c9b79c' },
  rug: { name: 'Rug', hint: 'A soft wool rug', category: 'Decor', mount: 'floor', sizes: [[1.9, 0.02, 1.9], [2.3, 0.02, 1.6], [0.8, 0.02, 2.6]], variants: ['Round', 'Rectangle', 'Runner'], walkable: true, tint: '#cdbb9c' },
  stool: { name: 'Stool', hint: 'A low oak stool', category: 'Decor', mount: 'floor', sizes: one(0.36, 0.45, 0.36), variants: ['Oak'] },
};

export const OBJECT_ORDER = Object.keys(CATALOGUE) as ObjectKind[];

export const sizeOf = (kind: ObjectKind, variant: number): V3 => {
  const s = CATALOGUE[kind].sizes;
  return s[Math.min(variant, s.length - 1)];
};

/** Colours offered for furniture. */
export const FURNITURE_COLOURS = [
  '#f2f1ec', '#e2d6c4', '#d9cfbd', '#c9b79c', '#a9a49a', '#7f7d78', '#55534f', '#2f3134',
  '#a9b39a', '#7f9488', '#44503f', '#9aabb5', '#5f6b6d', '#3c4b5f', '#e2c3b6', '#b9826a',
  '#a4644b', '#c49a52', '#d2b28c', '#b08a62', '#9c7752', '#6f5644', '#4a382c', '#8b5a3c',
];

// ---------------------------------------------------------------- materials

const cache = new Map<string, THREE.Material>();
function mat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

/** `repeat` is how many times the image tiles per unit of UV. */
function canvasTex(c: HTMLCanvasElement, repeat = 0) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  return t;
}

/** A neutral photographic texture at its real size (metres per tile). */
function real(src: THREE.Texture, w: number, h: number) {
  const t = src.clone();
  t.repeat.set(1 / w, 1 / h);
  return t;
}
/** Tint for a neutral texture, making up for the texture's own average darkness. */
const over = (color: string, average: number) => new THREE.Color(color).multiplyScalar(1 / average);

// `ao`: the geometry carries soft contact shading in its vertex colours
const wood = (color: string, ao = false) =>
  mat(`wood${color}${ao}`, () => {
    if (assets.wood) {
      const map = real(assets.wood, 1, 2);
      return new THREE.MeshStandardMaterial({ map, color: over(color, 0.64), bumpMap: map, bumpScale: 0.5, roughness: 0.5, vertexColors: ao });
    }
    const c = makeCanvas(256, 256);
    fillPattern(ctx2d(c), 'oak', color, 256, 0, 0, 256, 256);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c, 1), roughness: 0.5, vertexColors: ao });
  });
const fabric = (color: string, side: THREE.Side = THREE.FrontSide, ao = false) =>
  mat(`linen${color}${side}${ao}`, () => {
    if (assets.fabric) {
      const map = real(assets.fabric, 0.2, 0.2);
      return new THREE.MeshStandardMaterial({ map, color: over(color, 0.59), bumpMap: map, bumpScale: 0.8, roughness: 0.95, side, vertexColors: ao });
    }
    const c = makeCanvas(128, 128);
    fillPattern(ctx2d(c), 'linen', color, 400, 0, 0, 128, 128);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c, 3), roughness: 0.95, side, vertexColors: ao });
  });
const paint = (color: string, rough = 0.45) => mat(`paint${color}${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough }));
const ceramic = (color: string, rough = 0.25) =>
  mat(`cer${color}${rough}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
const porcelain = () => ceramic('#f7f6f2', 0.12);
const brass = () => mat('brass', () => new THREE.MeshStandardMaterial({ color: '#b6955f', metalness: 1, roughness: 0.28 }));
const chrome = () => mat('chrome', () => new THREE.MeshStandardMaterial({ color: '#dfe3e6', metalness: 1, roughness: 0.12 }));
const steel = () => mat('steel', () => new THREE.MeshStandardMaterial({ color: '#b9bcbe', metalness: 0.9, roughness: 0.38 }));
const black = () => mat('black', () => new THREE.MeshStandardMaterial({ color: '#2b2926', roughness: 0.5, metalness: 0.4 }));
const darkGlass = () => mat('darkglass', () => new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.08, metalness: 0.3 }));
const screen = () => mat('screen', () => new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.05, metalness: 0.2, emissive: new THREE.Color('#1b2430'), emissiveIntensity: 0.4 }));
const stone = () => mat('quartz', () => new THREE.MeshStandardMaterial({ color: '#e9e6e0', roughness: 0.25, map: assets.stone && real(assets.stone, 1.6, 1.6) }));
const glass = () =>
  mat('glass', () => new THREE.MeshPhysicalMaterial({ color: '#eef4f4', transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }));
const white = () => paint('#f4f3ef', 0.4);
const terracotta = () =>
  mat('terracotta', () => {
    const c = makeCanvas(128, 128);
    fillPattern(ctx2d(c), 'limewash', '#b0705a', 300, 0, 0, 128, 128);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.9 });
  });
const soil = () => mat('soil', () => new THREE.MeshStandardMaterial({ color: '#3b2f26', roughness: 1 }));
const leaf = () => mat('leaf', () => new THREE.MeshStandardMaterial({ color: '#5d7450', roughness: 0.6, side: THREE.DoubleSide }));
const travertine = () =>
  mat('trav', () => {
    const c = makeCanvas(256, 256);
    fillPattern(ctx2d(c), 'travertine', '#d9ccb6', 220, 0, 0, 256, 256);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c, 220 / 256), roughness: 0.55 });
  });
const mirrorMat = () =>
  mat('mirror', () => new THREE.MeshStandardMaterial({ color: '#e9eef0', metalness: 1, roughness: 0.03, envMapIntensity: 1.3 }));
const paper = () => mat('mat', () => new THREE.MeshStandardMaterial({ color: '#f1ece3', roughness: 0.95 }));
const glow = () =>
  mat('glow', () => new THREE.MeshStandardMaterial({ color: '#2a1a10', emissive: new THREE.Color('#ff8a3c'), emissiveIntensity: 1.6, roughness: 1 }));
/** A coloured surface: wood grain for wood tones on wooden styles, otherwise paint. */
const finish = (color: string, wooden: boolean) => (wooden ? wood(color) : paint(color));

const GHOST = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38, depthWrite: false });

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

// ---------------------------------------------------------------- shape helpers

/** A box with slightly softened edges and UVs in metres, wood grain along its length. */
function boxGeometry([w, h, d]: V3) {
  return geo(`box${w},${h},${d}`, () => {
    const thin = Math.min(w, h, d);
    const g = thin > 0.011 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(0.004, thin * 0.3)) : new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const size = [w, h, d];
    const long = size.indexOf(Math.max(w, h, d));
    const shift = (w * 7.3 + h * 3.1 + d * 5.7) % 1;
    const side = pos.count / 6;
    for (let i = 0; i < pos.count; i++) {
      const axis = Math.floor(Math.floor(i / side) / 2);
      const [a, b] = [0, 1, 2].filter((k) => k !== axis);
      const v = a === long ? a : b;
      uv.setXY(i, pos.getComponent(i, v === a ? b : a) + shift, pos.getComponent(i, v) + shift * 2);
    }
    return g;
  });
}

function B({ s, p, m, r }: { s: V3; p: V3; m: THREE.Material; r?: V3 }) {
  return <mesh geometry={boxGeometry(s)} position={p} rotation={r} material={m} castShadow receiveShadow />;
}

/** A framed cupboard door or drawer front, with a recessed centre panel. */
function Front({ s: [w, h, d], p: [x, y, z], m }: { s: V3; p: V3; m: THREE.Material }) {
  const f = 0.055;
  return (
    <>
      <B s={[f, h, d]} p={[x - w / 2 + f / 2, y, z]} m={m} />
      <B s={[f, h, d]} p={[x + w / 2 - f / 2, y, z]} m={m} />
      <B s={[w - f * 2, f, d]} p={[x, y + h / 2 - f / 2, z]} m={m} />
      <B s={[w - f * 2, f, d]} p={[x, y - h / 2 + f / 2, z]} m={m} />
      <B s={[w - f * 2 + 0.006, h - f * 2 + 0.006, d * 0.4]} p={[x, y, z]} m={m} />
    </>
  );
}
function RB({ s, p, m, rad = 0.04, r }: { s: V3; p: V3; m: THREE.Material; rad?: number; r?: V3 }) {
  const g = geo(`rb${s.join(',')}:${rad}`, () => roundedBox(s[0], s[1], s[2], rad, 3));
  return <mesh geometry={g} position={p} rotation={r} material={m} castShadow receiveShadow />;
}
function Cy({ r, r2, h, p, m, seg = 24, rot }: { r: number; r2?: number; h: number; p: V3; m: THREE.Material; seg?: number; rot?: V3 }) {
  const b = r2 ?? r;
  const g = geo(`cyl${r},${b},${h},${seg}`, () => {
    const c = new THREE.CylinderGeometry(r, b, h, seg);
    const uv = c.attributes.uv;
    const ny = c.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const cap = Math.abs(ny.getY(i)) > 0.99;
      uv.setXY(i, uv.getX(i) * (cap ? 2 * r : Math.PI * 2 * r), uv.getY(i) * (cap ? 2 * r : h));
    }
    return c;
  });
  return <mesh geometry={g} position={p} rotation={rot} material={m} castShadow receiveShadow />;
}
const legs4 = (w: number, d: number, h: number, m: THREE.Material, inset = 0.05, t = 0.04) =>
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([sx, sz], i) => <B key={`leg${i}`} s={[t, h, t]} p={[sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset)]} m={m} />);

interface P {
  v: number;
  c: string;
  ghost: boolean;
}

// ---------------------------------------------------------------- living

function Sofa({ v, c }: P) {
  const [w] = CATALOGUE.sofa.sizes[v];
  const f = fabric(c);
  const leg = wood('#6f5644');
  const seats = v === 0 ? 3 : 2;
  const sw = (w - 0.36) / seats;
  return (
    <group>
      <RB s={[w, 0.2, 0.9]} p={[0, 0.22, 0]} m={f} rad={0.03} />
      <RB s={[0.18, 0.62, 0.9]} p={[-w / 2 + 0.09, 0.41, 0]} m={f} rad={0.07} />
      <RB s={[0.18, 0.62, 0.9]} p={[w / 2 - 0.09, 0.41, 0]} m={f} rad={0.07} />
      <RB s={[w - 0.36, 0.5, 0.2]} p={[0, 0.56, -0.35]} m={f} rad={0.06} />
      {Array.from({ length: seats }).map((_, i) => (
        <group key={i}>
          <RB s={[sw - 0.02, 0.17, 0.68]} p={[-w / 2 + 0.18 + sw * (i + 0.5), 0.405, 0.08]} m={f} rad={0.07} />
          <RB s={[sw - 0.02, 0.44, 0.2]} p={[-w / 2 + 0.18 + sw * (i + 0.5), 0.68, -0.2]} r={[-0.14, 0, 0]} m={f} rad={0.09} />
        </group>
      ))}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cy key={`${sx}${sz}`} r={0.022} r2={0.016} h={0.12} p={[sx * (w / 2 - 0.1), 0.06, sz * 0.36]} m={leg} seg={10} />))}
    </group>
  );
}

function CornerSofa({ v, c }: P) {
  const f = fabric(c);
  const W = 2.6;
  const D = 1.75;
  const z0 = -D / 2;
  const leg = black();
  return (
    <group scale={[v === 1 ? -1 : 1, 1, 1]}>
      <RB s={[W, 0.2, 0.9]} p={[0, 0.22, z0 + 0.45]} m={f} rad={0.03} />
      <RB s={[0.9, 0.2, D - 0.9]} p={[W / 2 - 0.45, 0.22, z0 + 0.9 + (D - 0.9) / 2]} m={f} rad={0.03} />
      <RB s={[0.18, 0.62, 0.9]} p={[-W / 2 + 0.09, 0.41, z0 + 0.45]} m={f} rad={0.07} />
      <RB s={[W - 0.18, 0.5, 0.2]} p={[0.09, 0.56, z0 + 0.1]} m={f} rad={0.06} />
      {[0, 1].map((i) => (
        <RB key={i} s={[0.8, 0.17, 0.68]} p={[-W / 2 + 0.6 + i * 0.82, 0.405, z0 + 0.53]} m={f} rad={0.07} />
      ))}
      <RB s={[0.8, 0.17, D - 0.24]} p={[W / 2 - 0.45, 0.405, z0 + 0.2 + (D - 0.24) / 2]} m={f} rad={0.07} />
      {[0, 1, 2].map((i) => (
        <RB key={i} s={[0.78, 0.44, 0.2]} p={[-W / 2 + 0.6 + i * 0.82, 0.68, z0 + 0.25]} r={[-0.14, 0, 0]} m={f} rad={0.09} />
      ))}
      {[
        [-W / 2 + 0.1, z0 + 0.1],
        [W / 2 - 0.1, z0 + 0.1],
        [-W / 2 + 0.1, z0 + 0.8],
        [W / 2 - 0.1, D / 2 - 0.1],
        [W / 2 - 0.8, D / 2 - 0.1],
      ].map(([x, z], i) => (
        <B key={i} s={[0.04, 0.12, 0.04]} p={[x, 0.06, z]} m={leg} />
      ))}
    </group>
  );
}

function Armchair({ v, c }: P) {
  const f = fabric(c);
  const leg = wood('#6f5644');
  const wing = v === 1;
  return (
    <group>
      <RB s={[0.84, 0.2, 0.8]} p={[0, 0.25, 0]} m={f} rad={0.03} />
      <RB s={[0.14, wing ? 0.5 : 0.56, 0.8]} p={[-0.35, 0.47, 0]} m={f} rad={0.06} />
      <RB s={[0.14, wing ? 0.5 : 0.56, 0.8]} p={[0.35, 0.47, 0]} m={f} rad={0.06} />
      <RB s={[0.6, 0.16, 0.6]} p={[0, 0.43, 0.06]} m={f} rad={0.06} />
      <RB s={[wing ? 0.8 : 0.84, wing ? 0.75 : 0.5, 0.18]} p={[0, wing ? 0.68 : 0.58, -0.31]} m={f} rad={0.06} />
      {wing && (
        <>
          <RB s={[0.1, 0.42, 0.3]} p={[-0.37, 0.88, -0.17]} m={f} rad={0.04} />
          <RB s={[0.1, 0.42, 0.3]} p={[0.37, 0.88, -0.17]} m={f} rad={0.04} />
        </>
      )}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <Cy key={`${sx}${sz}`} r={0.02} r2={0.015} h={0.15} p={[sx * 0.34, 0.075, sz * 0.32]} m={leg} seg={10} />))}
    </group>
  );
}

function CoffeeTable({ v, c }: P) {
  const m = wood(c);
  if (v === 1) {
    return (
      <group>
        <Cy r={0.42} h={0.04} p={[0, 0.4, 0]} m={travertine()} seg={48} />
        <Cy r={0.24} r2={0.28} h={0.38} p={[0, 0.19, 0]} m={m} seg={32} />
      </group>
    );
  }
  return (
    <group>
      <B s={[1.1, 0.04, 0.6]} p={[0, 0.4, 0]} m={m} />
      <B s={[1.0, 0.02, 0.5]} p={[0, 0.1, 0]} m={m} />
      {legs4(1.1, 0.6, 0.38, m)}
    </group>
  );
}

function Footstool({ v, c }: P) {
  const f = fabric(c);
  return v === 0 ? <Cy r={0.27} h={0.4} p={[0, 0.21, 0]} m={f} seg={40} /> : (
    <group>
      <RB s={[0.55, 0.3, 0.55]} p={[0, 0.27, 0]} m={f} rad={0.06} />
      {legs4(0.55, 0.55, 0.12, wood('#6f5644'), 0.06, 0.035)}
    </group>
  );
}

function TvUnit({ v, c }: P) {
  const m = finish(c, v === 0);
  const h = black();
  return (
    <group>
      <B s={[1.6, 0.4, 0.42]} p={[0, 0.3, 0]} m={m} />
      {[-0.4, 0.4].map((x) => (
        <B key={x} s={[0.78, 0.36, 0.01]} p={[x, 0.3, 0.215]} m={m} />
      ))}
      {[-0.06, 0.06].map((x) => (
        <B key={x} s={[0.012, 0.12, 0.02]} p={[x, 0.3, 0.23]} m={h} />
      ))}
      {legs4(1.6, 0.42, 0.1, h, 0.06, 0.03)}
    </group>
  );
}

function Tv({ v }: P) {
  const [w, h] = CATALOGUE.tv.sizes[v];
  const ph = h - 0.1;
  return (
    <group>
      <B s={[0.36, 0.015, 0.22]} p={[0, 0.008, 0]} m={black()} />
      <B s={[0.06, 0.12, 0.03]} p={[0, 0.07, -0.02]} m={black()} />
      <B s={[w, ph, 0.03]} p={[0, 0.1 + ph / 2, 0]} m={black()} />
      <mesh position={[0, 0.1 + ph / 2, 0.016]} material={screen()}>
        <planeGeometry args={[w - 0.02, ph - 0.02]} />
      </mesh>
    </group>
  );
}

function Fireplace({ v, c }: P) {
  const m = v === 1 ? travertine() : paint(c);
  return (
    <group>
      <B s={[0.25, 1.05, 0.22]} p={[-0.575, 0.525, 0.0]} m={m} />
      <B s={[0.25, 1.05, 0.22]} p={[0.575, 0.525, 0.0]} m={m} />
      <B s={[1.4, 0.22, 0.24]} p={[0, 0.96, 0]} m={m} />
      <B s={[1.5, 0.05, 0.32]} p={[0, 1.095, 0.02]} m={m} />
      <B s={[0.9, 0.85, 0.2]} p={[0, 0.425, -0.05]} m={black()} />
      <B s={[1.5, 0.04, 0.5]} p={[0, 0.02, 0.1]} m={travertine()} />
      <mesh position={[0, 0.2, 0.06]} material={glow()}>
        <boxGeometry args={[0.5, 0.16, 0.12]} />
      </mesh>
      {[-0.12, 0.05, 0.16].map((x, i) => (
        <Cy key={i} r={0.04} h={0.5} p={[x, 0.31, 0.06]} rot={[0, 0.4 * i, Math.PI / 2]} m={wood('#4a382c')} seg={10} />
      ))}
    </group>
  );
}

function SideTable() {
  return (
    <group>
      <Cy r={0.24} h={0.03} p={[0, 0.49, 0]} m={travertine()} seg={48} />
      <Cy r={0.07} r2={0.09} h={0.46} p={[0, 0.24, 0]} m={wood('#b48e66')} />
      <Cy r={0.16} r2={0.17} h={0.03} p={[0, 0.015, 0]} m={wood('#b48e66')} seg={32} />
    </group>
  );
}

// ---------------------------------------------------------------- dining

function DiningTable({ v, c }: P) {
  const m = wood(c);
  if (v === 1) {
    return (
      <group>
        <Cy r={0.575} h={0.04} p={[0, 0.73, 0]} m={m} seg={56} />
        <Cy r={0.08} h={0.66} p={[0, 0.38, 0]} m={m} />
        <Cy r={0.32} r2={0.34} h={0.05} p={[0, 0.025, 0]} m={m} seg={40} />
      </group>
    );
  }
  const [w, , d] = CATALOGUE.diningTable.sizes[v];
  return (
    <group>
      <B s={[w, 0.045, d]} p={[0, 0.73, 0]} m={m} />
      <B s={[w - 0.2, 0.08, d - 0.2]} p={[0, 0.67, 0]} m={m} />
      {legs4(w, d, 0.71, m, 0.1, 0.07)}
    </group>
  );
}

function DiningChair({ v, c }: P) {
  const up = v === 1;
  const fr = up ? wood('#6f5644') : wood(c);
  const seat = up ? fabric(c) : wood(c);
  return (
    <group>
      {legs4(0.44, 0.44, 0.45, fr, 0.03, 0.035)}
      <B s={[0.035, 0.42, 0.035]} p={[-0.19, 0.66, -0.19]} m={fr} />
      <B s={[0.035, 0.42, 0.035]} p={[0.19, 0.66, -0.19]} m={fr} />
      {up ? <RB s={[0.46, 0.07, 0.46]} p={[0, 0.48, 0]} m={seat} rad={0.025} /> : <B s={[0.46, 0.03, 0.46]} p={[0, 0.465, 0]} m={seat} />}
      {up ? <RB s={[0.44, 0.34, 0.06]} p={[0, 0.7, -0.2]} m={seat} rad={0.025} /> : <B s={[0.42, 0.12, 0.02]} p={[0, 0.8, -0.195]} m={seat} />}
    </group>
  );
}

function BarStool({ v, c }: P) {
  const m = v === 1 ? fabric(c) : wood(c);
  const frame = black();
  return (
    <group>
      {v === 1 ? <RB s={[0.4, 0.07, 0.38]} p={[0, 0.74, 0]} m={m} rad={0.03} /> : <Cy r={0.19} h={0.04} p={[0, 0.74, 0]} m={m} seg={32} />}
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return <Cy key={i} r={0.012} h={0.74} p={[Math.sin(a) * 0.15, 0.36, Math.cos(a) * 0.15]} rot={[Math.cos(a) * 0.07, 0, -Math.sin(a) * 0.07]} m={frame} seg={8} />;
      })}
      <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]} material={frame}>
        <torusGeometry args={[0.15, 0.008, 6, 24]} />
      </mesh>
    </group>
  );
}

function Bench({ c }: P) {
  const m = wood(c);
  return (
    <group>
      <B s={[1.5, 0.04, 0.36]} p={[0, 0.44, 0]} m={m} />
      {[-0.62, 0.62].map((x) => (
        <B key={x} s={[0.05, 0.42, 0.3]} p={[x, 0.21, 0]} m={m} />
      ))}
      <B s={[1.2, 0.04, 0.04]} p={[0, 0.12, 0]} m={m} />
    </group>
  );
}

// ---------------------------------------------------------------- kitchen

function Carcass({ w, c, front, top = true }: { w: number; c: string; front: ReactNode; top?: boolean }) {
  return (
    <group>
      <B s={[w - 0.004, 0.78, 0.56]} p={[0, 0.49, -0.02]} m={paint(c)} />
      <B s={[w - 0.04, 0.1, 0.5]} p={[0, 0.05, -0.04]} m={black()} />
      {top && <B s={[w, 0.04, 0.64]} p={[0, 0.9, 0.0]} m={stone()} />}
      {front}
    </group>
  );
}
const handle = (x: number, y: number, vertical = false) => <B s={vertical ? [0.014, 0.16, 0.02] : [0.16, 0.014, 0.02]} p={[x, y, 0.3]} m={steel()} />;

function BaseUnit({ v, c }: P) {
  const m = paint(c);
  let front: ReactNode;
  if (v === 1) {
    front = (
      <>
        {[
          [0.71, 0.2],
          [0.48, 0.24],
          [0.2, 0.3],
        ].map(([y, h], i) => (
          <group key={i}>
            <B s={[0.594, h - 0.006, 0.02]} p={[0, y + 0.0, 0.28]} m={m} />
            {handle(0, y + h / 2 - 0.05)}
          </group>
        ))}
      </>
    );
  } else {
    front = (
      <>
        <Front s={[0.594, 0.76, 0.02]} p={[0, 0.49, 0.28]} m={m} />
        {v === 2 ? handle(0, 0.82) : handle(0.22, 0.75, true)}
      </>
    );
  }
  return <Carcass w={0.6} c={c} front={front} />;
}

function SinkUnit({ v, c }: P) {
  const m = paint(c);
  const bowl = v === 0 ? steel() : porcelain();
  return (
    <group>
      <Carcass
        w={0.8}
        c={c}
        top={false}
        front={
          <>
            <Front s={[0.394, 0.76, 0.02]} p={[-0.2, 0.49, 0.28]} m={m} />
            <Front s={[0.394, 0.76, 0.02]} p={[0.2, 0.49, 0.28]} m={m} />
            {handle(-0.03, 0.75, true)}
            {handle(0.03, 0.75, true)}
          </>
        }
      />
      {/* worktop around the bowl */}
      <B s={[0.8, 0.04, 0.12]} p={[0, 0.9, -0.26]} m={stone()} />
      <B s={[0.8, 0.04, 0.1]} p={[0, 0.9, 0.27]} m={stone()} />
      <B s={[0.1, 0.04, 0.42]} p={[-0.35, 0.9, 0.0]} m={stone()} />
      <B s={[0.1, 0.04, 0.42]} p={[0.35, 0.9, 0.0]} m={stone()} />
      <B s={[0.6, 0.2, 0.42]} p={[0, 0.82, 0]} m={bowl} />
      <mesh position={[0, 0.921, 0]} rotation={[-Math.PI / 2, 0, 0]} material={darkGlass()}>
        <planeGeometry args={[0.56, 0.38]} />
      </mesh>
      <Cy r={0.018} h={0.3} p={[0, 1.07, -0.25]} m={chrome()} seg={12} />
      <Cy r={0.012} h={0.2} p={[0, 1.2, -0.16]} rot={[Math.PI / 2, 0, 0]} m={chrome()} seg={10} />
    </group>
  );
}

function Cooker({ v, c }: P) {
  if (v === 1) {
    const m = ceramic(c, 0.3);
    return (
      <group>
        <B s={[1.0, 0.88, 0.62]} p={[0, 0.46, 0]} m={m} />
        <B s={[1.0, 0.03, 0.64]} p={[0, 0.915, 0]} m={black()} />
        {[-0.24, 0.24].map((x) => (
          <group key={x}>
            <B s={[0.44, 0.5, 0.02]} p={[x, 0.42, 0.315]} m={darkGlass()} />
            <B s={[0.3, 0.016, 0.03]} p={[x, 0.71, 0.33]} m={chrome()} />
          </group>
        ))}
        {[-0.36, -0.2, -0.04, 0.12, 0.28].map((x) => (
          <Cy key={x} r={0.02} h={0.03} p={[x + 0.04, 0.82, 0.32]} rot={[Math.PI / 2, 0, 0]} m={chrome()} seg={12} />
        ))}
        {[
          [-0.25, -0.12],
          [0.25, -0.12],
          [-0.25, 0.14],
          [0.25, 0.14],
          [0, 0.01],
        ].map(([x, z], i) => (
          <Cy key={i} r={0.07} h={0.02} p={[x, 0.94, z]} m={black()} seg={20} />
        ))}
      </group>
    );
  }
  return (
    <group>
      <Carcass
        w={0.6}
        c={c}
        top={false}
        front={
          <>
            <B s={[0.594, 0.12, 0.02]} p={[0, 0.2, 0.28]} m={paint(c)} />
            <B s={[0.58, 0.58, 0.02]} p={[0, 0.58, 0.285]} m={darkGlass()} />
            <B s={[0.4, 0.016, 0.03]} p={[0, 0.83, 0.3]} m={steel()} />
          </>
        }
      />
      <B s={[0.6, 0.04, 0.64]} p={[0, 0.9, 0]} m={stone()} />
      <B s={[0.56, 0.008, 0.5]} p={[0, 0.924, 0]} m={darkGlass()} />
      {[
        [-0.13, -0.11],
        [0.13, -0.11],
        [-0.13, 0.12],
        [0.13, 0.12],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.93, z]} rotation={[-Math.PI / 2, 0, 0]} material={steel()}>
          <ringGeometry args={[0.07, 0.078, 32]} />
        </mesh>
      ))}
    </group>
  );
}

function Fridge({ v }: P) {
  const m = v === 0 ? steel() : v === 1 ? ceramic('#f4f3ef', 0.3) : ceramic('#2d2e30', 0.3);
  return (
    <group>
      <B s={[0.6, 1.83, 0.62]} p={[0, 0.925, -0.02]} m={m} />
      <B s={[0.6, 0.006, 0.02]} p={[0, 0.72, 0.3]} m={black()} />
      <B s={[0.02, 0.5, 0.03]} p={[0.25, 1.15, 0.31]} m={chrome()} />
      <B s={[0.02, 0.3, 0.03]} p={[0.25, 0.5, 0.31]} m={chrome()} />
    </group>
  );
}

function TallUnit({ c }: P) {
  const m = paint(c);
  return (
    <group>
      <B s={[0.596, 2.0, 0.58]} p={[0, 1.1, -0.02]} m={m} />
      <B s={[0.56, 0.1, 0.5]} p={[0, 0.05, -0.04]} m={black()} />
      <Front s={[0.594, 1.28, 0.02]} p={[0, 0.74, 0.28]} m={m} />
      <Front s={[0.594, 0.7, 0.02]} p={[0, 1.74, 0.28]} m={m} />
      {handle(0.22, 1.25, true)}
      {handle(0.22, 1.5, true)}
    </group>
  );
}

function Island({ c }: P) {
  const m = paint(c);
  return (
    <group>
      <B s={[1.8, 0.82, 0.62]} p={[0, 0.51, -0.14]} m={m} />
      <B s={[1.76, 0.1, 0.56]} p={[0, 0.05, -0.16]} m={black()} />
      <B s={[1.9, 0.04, 0.95]} p={[0, 0.92, 0]} m={stone()} />
      {[-0.6, 0, 0.6].map((x) => (
        <group key={x}>
          <Front s={[0.594, 0.76, 0.02]} p={[x, 0.49, -0.46]} m={m} />
          <B s={[0.16, 0.014, 0.02]} p={[x, 0.82, -0.48]} m={steel()} />
        </group>
      ))}
    </group>
  );
}

function WallUnit({ v, c }: P) {
  const m = paint(c);
  return (
    <group>
      <B s={[0.6, 0.72, 0.31]} p={[0, 0, 0.155]} m={m} />
      {v === 1 ? (
        <>
          <B s={[0.594, 0.71, 0.02]} p={[0, 0, 0.32]} m={m} />
          <mesh position={[0, 0, 0.332]} material={glass()}>
            <planeGeometry args={[0.46, 0.56]} />
          </mesh>
        </>
      ) : (
        <Front s={[0.594, 0.71, 0.02]} p={[0, 0, 0.32]} m={m} />
      )}
      <B s={[0.014, 0.16, 0.02]} p={[0.22, -0.22, 0.34]} m={steel()} />
    </group>
  );
}

function CookerHood({ v }: P) {
  const m = v === 0 ? steel() : black();
  return (
    <group>
      <B s={[0.6, 0.08, 0.5]} p={[0, -0.4, 0.25]} m={m} />
      <mesh position={[0, -0.28, 0.2]} material={m} castShadow>
        <cylinderGeometry args={[0.13, 0.36, 0.18, 4, 1]} />
      </mesh>
      <B s={[0.26, 0.6, 0.24]} p={[0, 0.1, 0.13]} m={m} />
    </group>
  );
}

function Washer({ v }: P) {
  const m = ceramic('#f4f3ef', 0.3);
  return (
    <group>
      <B s={[0.6, 0.85, 0.58]} p={[0, 0.425, -0.01]} m={m} />
      <B s={[0.6, 0.12, 0.01]} p={[0, 0.77, 0.285]} m={paint('#d9d8d4')} />
      <mesh position={[0, 0.42, 0.29]} material={chrome()} castShadow>
        <torusGeometry args={[0.18, 0.025, 12, 40]} />
      </mesh>
      <mesh position={[0, 0.42, 0.285]} material={v === 0 ? darkGlass() : glass()}>
        <circleGeometry args={[0.165, 40]} />
      </mesh>
      <Cy r={0.025} h={0.02} p={[0.2, 0.77, 0.295]} rot={[Math.PI / 2, 0, 0]} m={chrome()} seg={16} />
    </group>
  );
}

// ---------------------------------------------------------------- bedroom

function Bed({ v, c }: P) {
  const [w, , d] = CATALOGUE.bed.sizes[v];
  const f = fabric(c);
  const sheet = fabric('#f1ede6');
  const duvet = fabric(shade(c, 0.35));
  const z0 = -d / 2;
  return (
    <group>
      <RB s={[w, 0.26, d - 0.06]} p={[0, 0.25, 0.03]} m={f} rad={0.03} />
      <RB s={[w - 0.06, 0.2, d - 0.14]} p={[0, 0.48, 0.05]} m={sheet} rad={0.05} />
      <RB s={[w + 0.02, 0.07, d * 0.62]} p={[0, 0.6, d / 2 - d * 0.31 - 0.02]} m={duvet} rad={0.03} />
      <RB s={[w + 0.1, 1.05, 0.1]} p={[0, 0.6, z0 + 0.05]} m={f} rad={0.04} />
      {(v === 0 ? [0] : [-w / 4, w / 4]).map((x) => (
        <RB key={x} s={[v === 0 ? w * 0.7 : w * 0.42, 0.13, 0.38]} p={[x, 0.66, z0 + 0.32]} r={[-0.3, 0, 0]} m={sheet} rad={0.06} />
      ))}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <B key={`${sx}${sz}`} s={[0.05, 0.12, 0.05]} p={[sx * (w / 2 - 0.07), 0.06, sz * (d / 2 - 0.08)]} m={wood('#6f5644')} />))}
    </group>
  );
}

function Bedside({ v, c }: P) {
  const m = finish(c, v === 0);
  return (
    <group>
      <B s={[0.45, 0.36, 0.38]} p={[0, 0.32, 0]} m={m} />
      <B s={[0.43, 0.15, 0.01]} p={[0, 0.4, 0.195]} m={m} />
      <Cy r={0.012} h={0.02} p={[0, 0.4, 0.21]} rot={[Math.PI / 2, 0, 0]} m={brass()} seg={10} />
      {legs4(0.45, 0.38, 0.15, wood('#6f5644'), 0.04, 0.03)}
    </group>
  );
}

function Wardrobe({ v, c }: P) {
  const [w] = CATALOGUE.wardrobe.sizes[v];
  const m = paint(c);
  const doors = v === 0 ? 2 : 3;
  const dw = (w - 0.02) / doors;
  return (
    <group>
      <B s={[w, 2.0, 0.58]} p={[0, 1.03, -0.01]} m={m} />
      <B s={[w - 0.04, 0.04, 0.5]} p={[0, 0.02, -0.03]} m={black()} />
      {Array.from({ length: doors }).map((_, i) => {
        const x = -w / 2 + 0.01 + dw * (i + 0.5);
        const hx = i < doors / 2 ? x + dw / 2 - 0.05 : x - dw / 2 + 0.05;
        return (
          <group key={i}>
            <Front s={[dw - 0.006, 1.94, 0.02]} p={[x, 1.03, 0.285]} m={m} />
            <Cy r={0.014} h={0.03} p={[hx, 1.05, 0.305]} rot={[Math.PI / 2, 0, 0]} m={brass()} seg={10} />
          </group>
        );
      })}
    </group>
  );
}

function Drawers({ v, c }: P) {
  const m = finish(c, v === 0);
  const rows = [0.17, 0.33, 0.49, 0.65];
  return (
    <group>
      <B s={[0.9, 0.76, 0.44]} p={[0, 0.46, 0]} m={m} />
      {rows.map((y) => (
        <group key={y}>
          <B s={[0.86, 0.15, 0.01]} p={[0, y + 0.06, 0.225]} m={m} />
          {[-0.22, 0.22].map((x) => (
            <Cy key={x} r={0.013} h={0.025} p={[x, y + 0.06, 0.24]} rot={[Math.PI / 2, 0, 0]} m={brass()} seg={10} />
          ))}
        </group>
      ))}
      {legs4(0.9, 0.44, 0.08, wood('#6f5644'), 0.05, 0.04)}
    </group>
  );
}

function DressingTable({ c }: P) {
  const m = paint(c);
  return (
    <group>
      <B s={[1.1, 0.04, 0.45]} p={[0, 0.74, 0]} m={m} />
      <B s={[1.06, 0.12, 0.42]} p={[0, 0.66, 0]} m={m} />
      {legs4(1.1, 0.45, 0.72, m, 0.04, 0.04)}
      <B s={[0.6, 0.66, 0.03]} p={[0, 1.1, -0.19]} m={m} />
      <mesh position={[0, 1.1, -0.174]} material={mirrorMat()}>
        <planeGeometry args={[0.52, 0.58]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- bathroom

function Toilet() {
  const w = porcelain();
  return (
    <group>
      <B s={[0.38, 0.38, 0.17]} p={[0, 0.6, -0.25]} m={w} />
      <B s={[0.4, 0.03, 0.19]} p={[0, 0.8, -0.25]} m={w} />
      <Cy r={0.13} r2={0.11} h={0.38} p={[0, 0.19, -0.02]} m={w} seg={28} />
      <mesh position={[0, 0.38, 0.03]} scale={[1, 1, 1.3]} material={w} castShadow>
        <cylinderGeometry args={[0.18, 0.15, 0.06, 32]} />
      </mesh>
      <mesh position={[0, 0.425, 0.03]} scale={[1, 1, 1.3]} material={porcelain()} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.025, 32]} />
      </mesh>
      <Cy r={0.012} h={0.02} p={[0.12, 0.82, -0.25]} m={chrome()} seg={12} />
    </group>
  );
}

function Basin({ v, c }: P) {
  const w = porcelain();
  const tap = (
    <>
      <Cy r={0.015} h={0.14} p={[0, 0.94, -0.16]} m={chrome()} seg={12} />
      <Cy r={0.01} h={0.1} p={[0, 1.0, -0.11]} rot={[Math.PI / 2, 0, 0]} m={chrome()} seg={10} />
    </>
  );
  if (v === 1) {
    const m = paint(c);
    return (
      <group>
        <B s={[0.8, 0.6, 0.45]} p={[0, 0.45, -0.01]} m={m} />
        <B s={[0.38, 0.5, 0.02]} p={[-0.195, 0.45, 0.22]} m={m} />
        <B s={[0.38, 0.5, 0.02]} p={[0.195, 0.45, 0.22]} m={m} />
        <RB s={[0.8, 0.12, 0.47]} p={[0, 0.81, 0]} m={w} rad={0.02} />
        <mesh position={[0, 0.872, 0.02]} rotation={[-Math.PI / 2, 0, 0]} material={paint('#e6e5e0', 0.2)}>
          <circleGeometry args={[0.17, 32]} />
        </mesh>
        {tap}
      </group>
    );
  }
  return (
    <group>
      <Cy r={0.09} r2={0.11} h={0.72} p={[0, 0.36, -0.08]} m={w} seg={24} />
      <RB s={[0.55, 0.16, 0.45]} p={[0, 0.8, 0]} m={w} rad={0.05} />
      <mesh position={[0, 0.882, 0.02]} rotation={[-Math.PI / 2, 0, 0]} material={paint('#e6e5e0', 0.2)}>
        <circleGeometry args={[0.16, 32]} />
      </mesh>
      {tap}
    </group>
  );
}

function Bath() {
  const w = porcelain();
  const inside = paint('#ecebe6', 0.2);
  return (
    <group>
      <B s={[1.7, 0.5, 0.75]} p={[0, 0.25, 0]} m={w} />
      <B s={[1.7, 0.06, 0.08]} p={[0, 0.53, -0.335]} m={w} />
      <B s={[1.7, 0.06, 0.08]} p={[0, 0.53, 0.335]} m={w} />
      <B s={[0.1, 0.06, 0.75]} p={[-0.8, 0.53, 0]} m={w} />
      <B s={[0.1, 0.06, 0.75]} p={[0.8, 0.53, 0]} m={w} />
      <mesh position={[0, 0.505, 0]} rotation={[-Math.PI / 2, 0, 0]} material={inside}>
        <planeGeometry args={[1.5, 0.59]} />
      </mesh>
      <Cy r={0.018} h={0.12} p={[-0.78, 0.62, 0.0]} m={chrome()} seg={12} />
      <Cy r={0.012} h={0.12} p={[-0.73, 0.68, 0.0]} rot={[0, 0, Math.PI / 2]} m={chrome()} seg={10} />
    </group>
  );
}

function Shower({ v }: P) {
  const w = porcelain();
  const g = glass();
  return (
    <group>
      <B s={[0.9, 0.05, 0.9]} p={[0, 0.025, 0]} m={w} />
      <mesh position={[0.44, 1.03, 0]} rotation={[0, Math.PI / 2, 0]} material={g} renderOrder={2}>
        <planeGeometry args={[0.9, 1.95]} />
      </mesh>
      {v === 0 && (
        <mesh position={[0, 1.03, 0.44]} material={g} renderOrder={2}>
          <planeGeometry args={[0.9, 1.95]} />
        </mesh>
      )}
      <B s={[0.02, 1.95, 0.02]} p={[0.44, 1.03, v === 0 ? 0.44 : -0.44]} m={chrome()} />
      {v === 0 && <B s={[0.9, 0.02, 0.02]} p={[0, 2.0, 0.44]} m={chrome()} />}
      <Cy r={0.012} h={1.1} p={[0, 1.4, -0.43]} m={chrome()} seg={10} />
      <Cy r={0.011} h={0.25} p={[0, 1.95, -0.32]} rot={[Math.PI / 2, 0, 0]} m={chrome()} seg={10} />
      <Cy r={0.12} h={0.015} p={[0, 1.94, -0.2]} m={chrome()} seg={28} />
      <B s={[0.12, 0.06, 0.05]} p={[0, 1.1, -0.42]} m={chrome()} />
    </group>
  );
}

function TowelRail({ v }: P) {
  const m = v === 0 ? chrome() : black();
  return (
    <group>
      {[-0.22, 0.22].map((x) => (
        <Cy key={x} r={0.016} h={1.0} p={[x, 0, 0.06]} m={m} seg={10} />
      ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <Cy key={i} r={0.011} h={0.44} p={[0, -0.44 + i * 0.125, 0.06]} rot={[0, 0, Math.PI / 2]} m={m} seg={8} />
      ))}
    </group>
  );
}

function Radiator({ c }: P) {
  const m = paint(c, 0.35);
  return (
    <group>
      {Array.from({ length: 14 }).map((_, i) => (
        <RB key={i} s={[0.05, 0.58, 0.07]} p={[-0.455 + i * 0.07, 0, 0.06]} m={m} rad={0.02} />
      ))}
      <Cy r={0.012} h={0.06} p={[0.5, -0.26, 0.06]} rot={[0, 0, Math.PI / 2]} m={chrome()} seg={8} />
    </group>
  );
}

// ---------------------------------------------------------------- office

function Desk({ v, c }: P) {
  const m = finish(c, v === 0);
  return (
    <group>
      <B s={[1.2, 0.035, 0.6]} p={[0, 0.735, 0]} m={m} />
      <B s={[0.5, 0.1, 0.5]} p={[0.25, 0.66, -0.02]} m={m} />
      <Cy r={0.012} h={0.02} p={[0.25, 0.66, 0.24]} rot={[Math.PI / 2, 0, 0]} m={brass()} seg={10} />
      {legs4(1.2, 0.6, 0.72, m, 0.04, 0.04)}
    </group>
  );
}

function OfficeChair({ c }: P) {
  const f = fabric(c);
  const k = black();
  return (
    <group>
      <RB s={[0.5, 0.08, 0.48]} p={[0, 0.48, 0]} m={f} rad={0.03} />
      <RB s={[0.46, 0.5, 0.06]} p={[0, 0.8, -0.22]} r={[-0.1, 0, 0]} m={f} rad={0.03} />
      <Cy r={0.025} h={0.36} p={[0, 0.28, 0]} m={chrome()} seg={12} />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <group key={i}>
            <B s={[0.03, 0.03, 0.3]} p={[Math.sin(a) * 0.15, 0.08, Math.cos(a) * 0.15]} r={[0, a, 0]} m={k} />
            <Cy r={0.025} h={0.04} p={[Math.sin(a) * 0.29, 0.03, Math.cos(a) * 0.29]} rot={[0, 0, Math.PI / 2]} m={k} seg={10} />
          </group>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------- storage

function Books({ n, seed, x0, y, z, w }: { n: number; seed: number; x0: number; y: number; z: number; w: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const bookMat = useMemo(() => mat('book', () => new THREE.MeshStandardMaterial({ roughness: 0.8 })), []);
  useLayoutEffect(() => {
    const r = rng(seed);
    const m = new THREE.Matrix4();
    const tones = ['#c9b79c', '#6d7258', '#a4644b', '#efe9df', '#363533', '#9aabb5', '#c49a52', '#7f9488'];
    let x = x0;
    for (let i = 0; i < n; i++) {
      const h = 0.17 + r() * 0.08;
      const t = 0.022 + r() * 0.02;
      if (x + t > x0 + w) {
        m.makeScale(0, 0, 0);
        ref.current.setMatrixAt(i, m);
        continue;
      }
      m.compose(new THREE.Vector3(x + t / 2, y + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(t, h, 0.15 + r() * 0.04));
      ref.current.setMatrixAt(i, m);
      ref.current.setColorAt(i, new THREE.Color(tones[Math.floor(r() * tones.length)]));
      x += t + 0.002 + (r() < 0.08 ? 0.06 : 0);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [n, seed, x0, y, z, w]);
  return <instancedMesh ref={ref} args={[geo('box1', () => new THREE.BoxGeometry(1, 1, 1)), bookMat, n]} castShadow receiveShadow />;
}

function Bookcase({ v, c }: P) {
  const m = finish(c, v === 0);
  const shelves = [0.06, 0.44, 0.82, 1.2, 1.58];
  return (
    <group>
      <B s={[0.03, 1.9, 0.34]} p={[-0.435, 0.95, 0]} m={m} />
      <B s={[0.03, 1.9, 0.34]} p={[0.435, 0.95, 0]} m={m} />
      <B s={[0.9, 0.03, 0.34]} p={[0, 1.885, 0]} m={m} />
      <B s={[0.84, 1.88, 0.01]} p={[0, 0.95, -0.165]} m={m} />
      {shelves.map((y, i) => (
        <group key={y}>
          <B s={[0.84, 0.025, 0.32]} p={[0, y, 0]} m={m} />
          <Books n={26} seed={40 + i * 7} x0={-0.41} y={y + 0.013} z={0.0} w={i % 2 ? 0.55 : 0.8} />
        </group>
      ))}
    </group>
  );
}

function Sideboard({ v, c }: P) {
  const m = finish(c, v === 0);
  return (
    <group>
      <B s={[1.6, 0.6, 0.44]} p={[0, 0.48, 0]} m={m} />
      {[-0.6, -0.2, 0.2, 0.6].map((x) => (
        <group key={x}>
          <B s={[0.39, 0.56, 0.01]} p={[x, 0.48, 0.225]} m={m} />
          <Cy r={0.012} h={0.02} p={[x + (x < 0 ? 0.15 : -0.15), 0.6, 0.235]} rot={[Math.PI / 2, 0, 0]} m={brass()} seg={10} />
        </group>
      ))}
      {legs4(1.6, 0.44, 0.18, wood('#6f5644'), 0.06, 0.04)}
    </group>
  );
}

function Console({ c }: P) {
  const m = wood(c);
  return (
    <group>
      <B s={[1.1, 0.03, 0.34]} p={[0, 0.765, 0]} m={m} />
      <B s={[1.0, 0.02, 0.28]} p={[0, 0.18, 0]} m={m} />
      {legs4(1.1, 0.34, 0.75, m, 0.03, 0.035)}
    </group>
  );
}

function ShoeBench({ c }: P) {
  const m = wood(c);
  return (
    <group>
      <B s={[1.0, 0.04, 0.36]} p={[0, 0.46, 0]} m={m} />
      <RB s={[0.96, 0.06, 0.34]} p={[0, 0.5, 0]} m={fabric('#c9b79c')} rad={0.025} />
      <B s={[0.96, 0.02, 0.32]} p={[0, 0.16, 0]} m={m} />
      {[-0.48, 0.48].map((x) => (
        <B key={x} s={[0.04, 0.44, 0.36]} p={[x, 0.22, 0]} m={m} />
      ))}
      {[-0.3, -0.05, 0.22].map((x, i) => (
        <RB key={i} s={[0.1, 0.07, 0.27]} p={[x, 0.205, 0.01]} m={i === 1 ? black() : paint('#8b5a3c')} rad={0.03} />
      ))}
    </group>
  );
}

function CoatStand() {
  const m = wood('#9c7752');
  return (
    <group>
      <Cy r={0.022} h={1.78} p={[0, 0.89, 0]} m={m} seg={12} />
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2;
        return (
          <group key={i}>
            <B s={[0.03, 0.03, 0.26]} p={[Math.sin(a) * 0.12, 0.03, Math.cos(a) * 0.12]} r={[0, a, 0]} m={m} />
            <Cy r={0.01} h={0.14} p={[Math.sin(a) * 0.06, 1.7, Math.cos(a) * 0.06]} rot={[Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9]} m={brass()} seg={8} />
          </group>
        );
      })}
      <RB s={[0.3, 0.7, 0.12]} p={[0.0, 1.32, 0.12]} r={[0.1, 0.4, 0]} m={fabric('#6d7258')} rad={0.05} />
    </group>
  );
}

function Shelf({ v }: P) {
  return (
    <group>
      <B s={[0.92, 0.03, 0.22]} p={[0, 0.02, 0.11]} m={v ? black() : wood('#b48e66')} />
      {[-0.32, 0.32].map((x) => (
        <B key={x} s={[0.012, 0.12, 0.1]} p={[x, -0.04, 0.05]} m={black()} />
      ))}
      <Books n={10} seed={17 + v} x0={-0.4} y={0.035} z={0.12} w={0.5} />
      <mesh position={[0.3, 0.035, 0.11]} material={ceramic('#efe9df')} castShadow>
        <latheGeometry args={[[0, 0.06, 0.055, 0.045, 0.02, 0.022].map((r, i) => new THREE.Vector2(r || 0.001, i * 0.028)), 24]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- lighting

function useShade(ghost: boolean, color = '#efe7da') {
  const shadeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 1,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#ffcf94'),
        emissiveIntensity: 0,
      }),
    [color],
  );
  useLayoutEffect(() => {
    if (ghost) return;
    lampShades.add(shadeMat);
    return () => {
      lampShades.delete(shadeMat);
    };
  }, [shadeMat, ghost]);
  return shadeMat;
}

function Pendant({ v, c, ghost }: P) {
  const s = useShade(ghost, c);
  return (
    <group>
      <Cy r={0.05} h={0.02} p={[0, -0.01, 0]} m={white()} seg={20} />
      <Cy r={0.004} h={0.5} p={[0, -0.26, 0]} m={black()} seg={6} />
      {v === 0 && (
        <mesh position={[0, -0.65, 0]} material={s} castShadow>
          <sphereGeometry args={[0.16, 32, 20]} />
        </mesh>
      )}
      {v === 1 && (
        <mesh position={[0, -0.62, 0]} material={s} castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.24, 48, 1, true]} />
        </mesh>
      )}
      {v === 2 && (
        <mesh position={[0, -0.6, 0]} material={s} castShadow>
          <sphereGeometry args={[0.22, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      )}
    </group>
  );
}

function TableLamp({ v, ghost }: P) {
  const s = useShade(ghost);
  return (
    <group>
      <mesh position={[0, 0.14, 0]} material={ceramic(v ? '#363533' : '#d9cfbd', 0.5)} castShadow receiveShadow>
        <sphereGeometry args={[0.13, 32, 24]} />
      </mesh>
      <Cy r={0.008} h={0.18} p={[0, 0.33, 0]} m={brass()} seg={8} />
      <mesh position={[0, 0.5, 0]} material={s} castShadow>
        <cylinderGeometry args={[0.13, 0.19, 0.22, 40, 1, true]} />
      </mesh>
    </group>
  );
}

function FloorLamp({ ghost }: P) {
  const s = useShade(ghost);
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return <Cy key={i} r={0.012} r2={0.016} h={1.24} p={[Math.sin(a) * 0.12, 0.6, Math.cos(a) * 0.12]} rot={[Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2]} m={wood('#b48e66')} seg={8} />;
      })}
      <Cy r={0.01} h={0.16} p={[0, 1.3, 0]} m={brass()} seg={8} />
      <mesh position={[0, 1.42, 0]} material={s} castShadow>
        <cylinderGeometry args={[0.2, 0.26, 0.32, 48, 1, true]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- decor

function Artwork({ v }: P) {
  const art = useMemo(() => mat(`art${v}`, () => new THREE.MeshStandardMaterial({ map: canvasTex(makeArtwork(v + 1)), roughness: 0.85 })), [v]);
  const frame = v % 3 === 2 ? black() : wood('#b48e66');
  return (
    <group>
      <B s={[0.62, 0.8, 0.04]} p={[0, 0, 0.02]} m={frame} />
      <mesh position={[0, 0, 0.0405]} material={paper()} receiveShadow>
        <planeGeometry args={[0.56, 0.74]} />
      </mesh>
      <mesh position={[0, 0.01, 0.041]} material={art} receiveShadow>
        <planeGeometry args={[0.42, 0.56]} />
      </mesh>
    </group>
  );
}

const SEE_MIRROR = 5; // metres
const at = new THREE.Vector3();
const facing = new THREE.Vector3();

/**
 * Mirror glass. Close by it shows a true reflection, which draws the house a
 * second time, so further off (and always on phones) it is a plain sheen.
 */
function Silvering({ z, geometry, ghost }: { z: number; geometry: THREE.BufferGeometry; ghost: boolean }) {
  const plain = useRef<THREE.Mesh>(null!);
  const live = useMemo(() => {
    if (LITE || ghost) return null;
    const r = new Reflector(geometry, { textureWidth: 640, textureHeight: 640, clipBias: 0.002, color: new THREE.Color(0.48, 0.485, 0.48).getHex(), multisample: 2 });
    r.visible = false;
    r.raycast = () => null;
    return r;
  }, [geometry, ghost]);
  useLayoutEffect(() => () => live?.dispose(), [live]);
  useFrame(({ camera }) => {
    if (!live) return;
    plain.current.getWorldPosition(at);
    const above = Math.abs(camera.position.y - at.y);
    facing.set(0, 0, 1).transformDirection(plain.current.matrixWorld);
    const near = above < 1.6 && camera.position.distanceTo(at) < SEE_MIRROR && facing.dot(at.sub(camera.position)) < 0;
    live.visible = near;
    plain.current.position.z = near ? z - 0.002 : z;
  });
  return (
    <>
      <mesh ref={plain} position={[0, 0, z]} geometry={geometry} material={mirrorMat()} />
      {live && <primitive object={live} position={[0, 0, z]} />}
    </>
  );
}

function Mirror({ v, ghost }: P) {
  if (v === 1) {
    return (
      <group>
        <B s={[0.6, 1.3, 0.03]} p={[0, 0, 0.015]} m={wood('#b48e66')} />
        <Silvering z={0.031} geometry={geo('mirror-tall', () => new THREE.PlaneGeometry(0.52, 1.22))} ghost={ghost} />
      </group>
    );
  }
  return (
    <group>
      <mesh position={[0, 0, 0.012]} material={brass()} castShadow>
        <torusGeometry args={[0.4, 0.014, 12, 72]} />
      </mesh>
      <Silvering z={0.01} geometry={geo('mirror-round', () => new THREE.CircleGeometry(0.395, 64))} ghost={ghost} />
      <mesh position={[0, 0, 0.004]} material={black()}>
        <circleGeometry args={[0.4, 48]} />
      </mesh>
    </group>
  );
}

function Clock() {
  const now = new Date();
  const h = ((now.getHours() % 12) + now.getMinutes() / 60) / 12;
  const m = now.getMinutes() / 60;
  return (
    <group>
      <Cy r={0.2} h={0.04} p={[0, 0, 0.02]} rot={[Math.PI / 2, 0, 0]} m={black()} seg={48} />
      <mesh position={[0, 0, 0.041]} material={paper()}>
        <circleGeometry args={[0.18, 48]} />
      </mesh>
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <B key={i} s={[0.008, 0.03, 0.002]} p={[Math.sin(a) * 0.155, Math.cos(a) * 0.155, 0.043]} r={[0, 0, -a]} m={black()} />;
      })}
      <group rotation={[0, 0, -h * Math.PI * 2]} position={[0, 0, 0.046]}>
        <B s={[0.012, 0.1, 0.003]} p={[0, 0.045, 0]} m={black()} />
      </group>
      <group rotation={[0, 0, -m * Math.PI * 2]} position={[0, 0, 0.049]}>
        <B s={[0.008, 0.14, 0.003]} p={[0, 0.065, 0]} m={black()} />
      </group>
    </group>
  );
}

function curtainGeometry(h: number) {
  return geo(`curtain${h}`, () => {
    const g = new THREE.PlaneGeometry(0.62, h, 30, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin((x + 0.31) * 30) * 0.035 + 0.035);
    }
    g.computeVertexNormals();
    return g;
  });
}

function Curtains({ v, c }: P) {
  const f = fabric(c, THREE.DoubleSide);
  const h = v === 0 ? 2.35 : 1.45;
  const g = curtainGeometry(h);
  return (
    <group>
      <Cy r={0.014} h={2.3} p={[0, 1.15, 0.1]} rot={[0, 0, Math.PI / 2]} m={brass()} seg={10} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={g} position={[s * 0.8, 1.13 - h / 2, 0.06]} material={f} castShadow receiveShadow />
      ))}
    </group>
  );
}

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.09, 0.06, 0.08, 0.2, 0, 0.26);
  s.bezierCurveTo(-0.08, 0.2, -0.09, 0.06, 0, 0);
  const g = new THREE.ShapeGeometry(s, 6);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, -Math.abs(x) * 0.6 + Math.sin((y / 0.26) * Math.PI) * 0.02);
  }
  g.computeVertexNormals();
  return g;
}

function Plant({ v }: P) {
  const leaves = useRef<THREE.InstancedMesh>(null!);
  const n = v ? 46 : 34;
  useLayoutEffect(() => {
    const r = rng(31 + v);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const hgt = 0.45 + r() * (v ? 0.75 : 0.55);
      const rad = 0.05 + r() * 0.22 * (hgt / 1.0);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 - r() * 0.7, a, 0, 'YXZ'));
      const s = 0.8 + r() * 0.8;
      m.compose(new THREE.Vector3(Math.sin(a) * rad, hgt, Math.cos(a) * rad), q, new THREE.Vector3(s, s, s));
      leaves.current.setMatrixAt(i, m);
      leaves.current.setColorAt(i, new THREE.Color().setHSL(0.27 + r() * 0.05, 0.25 + r() * 0.15, 0.3 + r() * 0.12));
    }
    leaves.current.instanceMatrix.needsUpdate = true;
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true;
  }, [v, n]);
  return (
    <group>
      <mesh position={[0, 0.17, 0]} material={v ? ceramic('#efe9df', 0.6) : terracotta()} castShadow receiveShadow>
        <cylinderGeometry args={[0.17, 0.13, 0.34, 32]} />
      </mesh>
      <mesh position={[0, 0.33, 0]} material={soil()} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.155, 24]} />
      </mesh>
      <instancedMesh ref={leaves} args={[geo('leaf', leafGeometry), leaf(), n]} castShadow receiveShadow />
    </group>
  );
}

const VASE_COLORS = ['#efe9df', '#8d977a', '#b9826a', '#363533'];

function Vase({ v }: P) {
  const profile = useMemo(() => {
    const tall = v % 2 === 0;
    const pts = tall ? [0, 0.06, 0.08, 0.085, 0.07, 0.045, 0.04, 0.05, 0.045] : [0, 0.09, 0.13, 0.14, 0.12, 0.08, 0.06, 0.062, 0.055];
    const hh = tall ? 0.46 : 0.3;
    return pts.map((r, i) => new THREE.Vector2(Math.max(r, 0.001), (i / (pts.length - 1)) * hh));
  }, [v]);
  return (
    <mesh material={ceramic(VASE_COLORS[v % VASE_COLORS.length], 0.3)} castShadow receiveShadow>
      <latheGeometry args={[profile, 40]} />
    </mesh>
  );
}

function Cushion({ c }: P) {
  return (
    <mesh
      position={[0, 0.2, 0]}
      rotation={[-0.25, 0, 0]}
      geometry={geo('cushion', () => roundedBox(0.44, 0.42, 0.13, 0.08, 4))}
      material={fabric(c)}
      castShadow
      receiveShadow
    />
  );
}

function Rug({ v, c }: P) {
  const [w, , d] = CATALOGUE.rug.sizes[v];
  const m = useMemo(
    () =>
      mat(`rug${v}${c}`, () => {
        const cw = 512;
        const ch = Math.round((512 * d) / w);
        const cv = makeCanvas(cw, ch);
        const ctx = ctx2d(cv);
        drawRug(ctx, 0, 0, cw, ch, 230, c);
        if (v === 0) {
          ctx.strokeStyle = 'rgba(70,55,40,0.25)';
          for (let r = 60; r < 256; r += 46) {
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(256, 256, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        const pile = assets.carpet?.clone() ?? null;
        pile?.repeat.set(w / 0.5, d / 0.5);
        return new THREE.MeshStandardMaterial({ map: canvasTex(cv), bumpMap: pile, bumpScale: 2.5, roughness: 1 });
      }),
    [v, c, w, d],
  );
  if (v === 0) {
    return (
      <mesh position={[0, 0.007, 0]} material={m} receiveShadow>
        <cylinderGeometry args={[0.95, 0.95, 0.014, 72]} />
      </mesh>
    );
  }
  return (
    <mesh position={[0, 0.007, 0]} material={m} receiveShadow>
      <boxGeometry args={[w, 0.014, d]} />
    </mesh>
  );
}

function Stool() {
  const m = wood('#b48e66');
  return (
    <group>
      <Cy r={0.18} h={0.04} p={[0, 0.43, 0]} m={m} seg={40} />
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        return <Cy key={i} r={0.018} r2={0.02} h={0.42} p={[Math.sin(a) * 0.12, 0.21, Math.cos(a) * 0.12]} rot={[Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12]} m={m} seg={10} />;
      })}
    </group>
  );
}

const MODELS: Record<ObjectKind, (p: P) => ReactNode> = {
  sofa: Sofa,
  cornerSofa: CornerSofa,
  armchair: Armchair,
  coffeeTable: CoffeeTable,
  footstool: Footstool,
  tvUnit: TvUnit,
  tv: Tv,
  fireplace: Fireplace,
  sideTable: SideTable,
  diningTable: DiningTable,
  diningChair: DiningChair,
  barStool: BarStool,
  bench: Bench,
  baseUnit: BaseUnit,
  sinkUnit: SinkUnit,
  cooker: Cooker,
  fridge: Fridge,
  tallUnit: TallUnit,
  island: Island,
  wallUnit: WallUnit,
  cookerHood: CookerHood,
  washer: Washer,
  bed: Bed,
  bedside: Bedside,
  wardrobe: Wardrobe,
  drawers: Drawers,
  dressingTable: DressingTable,
  toilet: Toilet,
  basin: Basin,
  bath: Bath,
  shower: Shower,
  towelRail: TowelRail,
  radiator: Radiator,
  desk: Desk,
  officeChair: OfficeChair,
  bookcase: Bookcase,
  sideboard: Sideboard,
  console: Console,
  shoeBench: ShoeBench,
  coatStand: CoatStand,
  shelf: Shelf,
  pendant: Pendant,
  tableLamp: TableLamp,
  floorLamp: FloorLamp,
  artwork: Artwork,
  mirror: Mirror,
  clock: Clock,
  curtains: Curtains,
  plant: Plant,
  vase: Vase,
  cushion: Cushion,
  rug: Rug,
  stool: Stool,
};

// ---------------------------------------------------------------- modelled pieces

/** Turn a material slot from the model file, such as `fabric|tint`, into a material. */
function slotMaterial(slot: string, kind: ObjectKind, v: number, c: string): THREE.Material {
  const [type, tone] = slot.split('|');
  const color = kind === 'vase' ? VASE_COLORS[v % VASE_COLORS.length] : tone === 'tint' ? c : tone === 'soft' ? shade(c, 0.35) : tone === 'dark' ? shade(c, -0.5) : tone || '#808080';
  const sheet = kind === 'curtains' || kind === 'bed' ? THREE.DoubleSide : THREE.FrontSide;
  switch (type) {
    case 'fabric':
      return fabric(color, sheet, true);
    case 'wood':
      return wood(color, true);
    case 'metal':
      return tone === 'brass' ? brass() : tone === 'chrome' ? chrome() : steel();
    case 'black':
      return black();
    case 'soil':
      return soil();
    case 'leafmat':
      return mat('realleaf', () => new THREE.MeshStandardMaterial({ color: '#4f7a3a', roughness: 0.42, side: THREE.DoubleSide, vertexColors: true }));
    case 'ceramic':
    case 'gloss':
      return mat(`real-ceramic${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.1, vertexColors: true }));
    case 'pottery':
      return mat(`real-pottery${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.75, vertexColors: true }));
    default:
      return mat(`real-paint${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.45, vertexColors: true }));
  }
}

const noHit = () => null;

/** Soft darkening where a piece meets the floor. */
const contactMat = () =>
  mat('contact', () => {
    const c = makeCanvas(128, 128);
    const ctx = ctx2d(c);
    const img = ctx.createImageData(128, 128);
    const edge = (t: number) => {
      const k = Math.min(1, Math.max(0, Math.min(t, 1 - t) / 0.24));
      return k * k * (3 - 2 * k);
    };
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) img.data[(y * 128 + x) * 4 + 3] = 255 * edge((x + 0.5) / 128) * edge((y + 0.5) / 128);
    ctx.putImageData(img, 0, 0);
    return new THREE.MeshBasicMaterial({ map: canvasTex(c), color: '#1c130a', transparent: true, opacity: 0.4, depthWrite: false });
  });

function Contact({ kind, v }: { kind: ObjectKind; v: number }) {
  const [w, , d] = sizeOf(kind, v);
  const spread = Math.min(0.22, Math.min(w, d) * 0.3);
  return (
    <mesh position={[0, 0.0165, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[w + spread, d + spread, 1]} geometry={geo('unit', () => new THREE.PlaneGeometry(1, 1))} material={contactMat()} raycast={noHit} renderOrder={1} />
  );
}

function RealModel({ parts, kind, v, c }: { parts: ModelPart[]; kind: ObjectKind; v: number; c: string }) {
  return (
    <>
      {parts.map((p, i) => (
        <mesh
          key={i}
          geometry={p.geometry}
          matrix={p.matrix}
          matrixAutoUpdate={false}
          material={slotMaterial(p.slot, kind, v, c)}
          castShadow={!LITE}
          receiveShadow
          raycast={noHit}
        />
      ))}
    </>
  );
}

export function DecorModel({ kind, variant, color, ghost = false }: { kind: ObjectKind; variant: number; color?: string; ghost?: boolean }) {
  const ref = useRef<THREE.Group>(null!);
  const item = CATALOGUE[kind];
  useLayoutEffect(() => {
    if (!ghost) return;
    ref.current.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = GHOST;
        m.castShadow = false;
        m.receiveShadow = false;
        m.raycast = () => null;
      }
    });
  });
  const Model = MODELS[kind] as React.FC<P> | undefined;
  if (!Model || !item) return null;
  const v = Math.min(variant, item.variants.length - 1);
  const c = color ?? item.tint ?? '#ffffff';
  const parts = assets.models.get(`${kind}_${kind === 'vase' ? v % 2 : v}`);
  return (
    <group ref={ref}>
      {!ghost && item.mount === 'floor' && !item.walkable && <Contact kind={kind} v={v} />}
      {parts && (
        // full curtains hang clear of the windowsill
        <group position-z={kind === 'curtains' ? 0.06 : 0}>
          <RealModel parts={parts} kind={kind} v={v} c={c} />
        </group>
      )}
      {/* behind a modelled piece, the simple shape stays as an unseen, quick-to-test target for aiming */}
      <group visible={!parts}>
        <Model v={v} c={c} ghost={ghost} />
      </group>
    </group>
  );
}
