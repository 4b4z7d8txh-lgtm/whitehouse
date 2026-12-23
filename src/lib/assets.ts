/**
 * The modelled furniture, baked daylight and photographic textures. They ship
 * with the app and are loaded before the house appears. Anything that fails to
 * load is left null, and the simpler drawn version is used in its place.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import carpetUrl from '../assets/real/carpet.webp?url';
import fabricUrl from '../assets/real/fabric.webp?url';
import furnitureUrl from '../assets/real/furniture.glb?url';
import hedgeUrl from '../assets/real/hedge.webp?url';
import lawnUrl from '../assets/real/lawn.webp?url';
import lightUrl from '../assets/real/light.webp?url';
import lightRects from '../assets/real/light.json';
import roomUrl from '../assets/real/room.hdr?url';
import stoneUrl from '../assets/real/stone.webp?url';
import treesUrl from '../assets/real/trees.webp?url';
import woodUrl from '../assets/real/wood.webp?url';

/** One material's worth of a modelled piece; `slot` says what it is made of. */
export interface ModelPart {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  slot: string;
}

type Tex = THREE.Texture | null;

export const assets = {
  models: new Map<string, ModelPart[]>(),
  wood: null as Tex,
  fabric: null as Tex,
  carpet: null as Tex,
  stone: null as Tex,
  lawn: null as Tex,
  trees: null as Tex,
  hedge: null as Tex,
  room: null as Tex,
  light: null as HTMLImageElement | null,
};

async function image(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

async function texture(url: string, repeat = true): Promise<THREE.Texture> {
  const t = new THREE.Texture(await image(url));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

async function furniture() {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(furnitureUrl);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // a piece with several materials arrives as a group of meshes
    let key = '';
    for (let p: THREE.Object3D | null = m; p && !key; p = p.parent) key = /^([a-z]+_\d)(_\d+)?$/i.exec(p.name)?.[1] ?? '';
    if (!key) return;
    const parts = assets.models.get(key) ?? [];
    parts.push({ geometry: m.geometry, matrix: m.matrixWorld.clone(), slot: (m.material as THREE.Material).name });
    assets.models.set(key, parts);
  });
}

let loading: Promise<void> | null = null;

/** Load everything once. Never rejects. */
export function loadAssets(): Promise<void> {
  const put = <K extends 'wood' | 'fabric' | 'carpet' | 'stone' | 'lawn' | 'trees' | 'hedge'>(k: K, url: string) =>
    texture(url).then((t) => void (assets[k] = t));
  loading ??= Promise.allSettled([
    furniture(),
    put('wood', woodUrl),
    put('fabric', fabricUrl),
    put('carpet', carpetUrl),
    put('stone', stoneUrl),
    put('lawn', lawnUrl),
    put('trees', treesUrl),
    put('hedge', hedgeUrl),
    image(lightUrl).then((i) => void (assets.light = i)),
    new HDRLoader().loadAsync(roomUrl).then((t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      assets.room = t;
    }),
  ]).then((all) => {
    for (const r of all) if (r.status === 'rejected') console.warn('Atelier: using a simpler look for one part', r.reason);
  });
  return loading;
}

/** How much daylight reaches each point of a surface, in that surface's own layout. */
export function lightFor(id: string): THREE.Texture | null {
  if (!assets.light) return null;
  const rect = (lightRects as unknown as Record<string, [number, number, number, number]>)[id];
  const c = document.createElement('canvas');
  c.width = rect ? rect[2] : 4;
  c.height = rect ? rect[3] : 4;
  const ctx = c.getContext('2d')!;
  if (rect) ctx.drawImage(assets.light, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]);
  else {
    // trim runs through bright and dim rooms alike
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 0, 4, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}
