/**
 * Real furniture, photographic materials and the traced daylight. They ship
 * with the app; what the current design needs is loaded before the house
 * appears and the rest follows quietly. Anything that fails to load is left
 * out, and the simpler drawn version is used in its place.
 */
import { useEffect, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import contactMeta from '../assets/light/contact.json';
import contactUrl from '../assets/light/contact.webp?url';
import gardenUrl from '../assets/light/garden.webp?url';
import { LITE } from './device';
import steepness from '../assets/tex/reliefs.json';
import { setBake } from './roomlight';
import { PLAN, type LayoutId } from '../scene/plan';
import { setPhoto } from './textures';

type Urls = Record<string, string>;
const byName = (files: Urls) => new Map(Object.entries(files).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, p.lastIndexOf('.')), u]));
const MODELS = byName(import.meta.glob('../assets/models/*.glb', { query: '?url', import: 'default', eager: true }) as Urls);
const PHOTOS = byName(import.meta.glob('../assets/tex/*.webp', { query: '?url', import: 'default', eager: true }) as Urls);

const LIGHT = import.meta.glob('../assets/light/*/*.{webp,bin}', { query: '?url', import: 'default', eager: true }) as Urls;

/** Shallow reliefs are stored steeper than they are, so none of their detail is lost. This returns the strength to use for the one that was meant. */
export const reliefStrength = (name: string, strength = 1) => strength / ((steepness as Record<string, number>)[name] ?? 1);

/** One material's worth of a piece. `slot` says what it is made of; real products bring their own material. */
export interface ModelPart {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  slot: string;
  material?: THREE.MeshStandardMaterial;
}

export const assets = {
  models: new Map<string, ModelPart[]>(),
  maps: new Map<string, THREE.Texture>(),
};

/** Where each piece's floor shadow sits in the shadow sheet: cell, then x, z, width and depth in metres. */
export const CONTACT = contactMeta as unknown as { cols: number; rows: number; pieces: Record<string, [number, number, number, number, number]> };

async function image(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Phones get every picture at half size. */
type Picture = HTMLImageElement | ImageBitmap | HTMLCanvasElement;
function lighten<T extends Picture>(img: T, over = 512): T | HTMLCanvasElement {
  if (!LITE || Math.max(img.width, img.height) <= over) return img;
  const c = document.createElement('canvas');
  c.width = img.width / 2;
  c.height = img.height / 2;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** A relief's three channels are stored as grey pictures, one above the other, because compression treats brightness far better than colour. */
function unstack(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const w = (c.width = img.width);
  const h = img.height / 3;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const grey = ctx.getImageData(0, 0, w, img.height).data;
  c.height = h;
  const out = ctx.createImageData(w, h);
  const n = w * h * 4;
  for (let i = 0; i < n; i += 4) {
    out.data[i] = grey[i];
    out.data[i + 1] = grey[i + n];
    out.data[i + 2] = grey[i + 2 * n];
    out.data[i + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

function texture(img: TexImageSource, colour: boolean, repeat = true): THREE.Texture {
  const t = new THREE.Texture(img as HTMLImageElement);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = LITE ? 4 : 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** A photographic map by name, covering w × h metres when given. */
export function photo(name: string, w = 0, h = w): THREE.Texture | null {
  const src = assets.maps.get(name);
  if (!src) return null;
  if (!w) return src;
  const key = `${name}@${w}x${h}`;
  let t = assets.maps.get(key);
  if (!t) {
    t = src.clone();
    t.repeat.set(1 / w, 1 / h);
    assets.maps.set(key, t);
  }
  return t;
}

// ---------------------------------------------------------------- furniture

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const fetching = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

async function readModel(file: string) {
  const gltf = await loader.loadAsync(MODELS.get(file)!);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // a piece with several materials arrives as a group of meshes
    let key = '';
    for (let p: THREE.Object3D | null = m; p && !key; p = p.parent) key = /^([a-z]+(?:_\d|[AB]))(_\d+)?$/i.exec(p.name)?.[1] ?? '';
    if (!key) return;
    const source = m.material as THREE.MeshStandardMaterial;
    const real = source.name.startsWith('real');
    if (real)
      for (const k of ['map', 'normalMap', 'roughnessMap'] as const) {
        const t = source[k];
        if (!t) continue;
        t.image = lighten(t.image as ImageBitmap);
        t.anisotropy = LITE ? 2 : 6;
        t.needsUpdate = true;
      }
    const parts = assets.models.get(key) ?? [];
    parts.push({ geometry: m.geometry, matrix: m.matrixWorld.clone(), slot: source.name, material: real ? source : undefined });
    assets.models.set(key, parts);
  });
  version++;
  for (const f of listeners) f();
}

/** Fetch a piece if it has a file of its own and is not here yet. */
export function needModel(key: string): Promise<void> {
  if (!MODELS.has(key)) return Promise.resolve();
  let p = fetching.get(key);
  if (!p) {
    p = readModel(key).catch((e) => {
      console.warn(`Atelier: using a simpler look for ${key}`, e);
      fetching.delete(key);
    });
    fetching.set(key, p);
  }
  return p;
}

/** Re-render once the given pieces have arrived. */
export function useModels(keys: string[]) {
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => version,
  );
  const id = keys.join();
  useEffect(() => {
    for (const k of id.split(',')) void needModel(k);
  }, [id]);
}

// ---------------------------------------------------------------- everything

/** Fetch the daylight traced for a layout. What comes back puts it to use, once that layout is the current plan. */
export async function loadLight(id: LayoutId): Promise<() => void> {
  const url = (file: string) => LIGHT[`../assets/light/${id}/${file}`];
  const [bin, a, b] = await Promise.all([
    fetch(url('probes.bin')).then((r) => {
      if (!r.ok) throw new Error('The light of this layout could not be loaded');
      return r.arrayBuffer();
    }),
    image(url('light-a.webp')),
    image(url('light-b.webp')),
  ]);
  const plain = (i: HTMLImageElement) => {
    const t = texture(i, false, false);
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.anisotropy = 1;
    return t;
  };
  return () => setBake(bin, plain(a), plain(b));
}

let loading: Promise<void> | null = null;
let arrived = 0;
let expected = 1;
/** Counts one more part of the first load as here, whether it worked or not. */
const count = <P,>(p: Promise<P>): Promise<P> => p.finally(() => {
  arrived++;
  for (const f of listeners) f();
});

/** How much of the first load has arrived, from 0 to 1. */
export const useLoaded = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => arrived / expected,
  );

/** Load everything the first view needs, once. `pieces` are the furniture models to wait for. Never rejects. */
export function loadAssets(pieces: string[]): Promise<void> {
  if (loading) return loading;
  const parts: Promise<unknown>[] = [
    readModel('own'),
    ...pieces.map(needModel),
    ...[...PHOTOS].map(async ([name, url]) => {
      const relief = name.endsWith('-n');
      const src = await image(url);
      const img = lighten(relief ? unstack(src) : src);
      assets.maps.set(name, texture(img, !relief));
      if (!relief) setPhoto(name, img);
    }),
    image(gardenUrl).then((i) => {
      const t = texture(lighten(i, 1100), false);
      t.wrapT = THREE.ClampToEdgeWrapping;
      assets.maps.set('garden', t);
    }),
    image(contactUrl).then((i) => void assets.maps.set('contact', texture(i, false, false))),
    loadLight(PLAN.layout.id).then((use) => use()),
  ];
  expected = parts.length;
  loading = Promise.allSettled(parts.map(count)).then((all) => {
    for (const r of all) if (r.status === 'rejected') console.warn('Atelier: using a simpler look for one part', r.reason);
  });
  return loading;
}

/** Quietly fetch the rest of the catalogue, a piece at a time, so placing something new is instant. */
export async function loadTheRest() {
  if (LITE) return; // phones fetch a piece when it is first used
  for (const key of MODELS.keys()) {
    if (key === 'own' || fetching.has(key)) continue;
    await needModel(key);
    await new Promise((r) => setTimeout(r, 120));
  }
}
