/**
 * The realistic side of the catalogue: which model files make up each piece,
 * and the parts that are live (mirror glass, clock hands, prints, rugs).
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assets, CONTACT, photo, useModels } from '../lib/assets';
import { LITE } from '../lib/device';
import { hideInReflection, lit } from '../lib/roomlight';
import type { ObjectKind } from '../store/useAtelierStore';
import { black, contactShade, flames, mat, mirrorMat, realMaterial, slotMaterial } from './materials';

type V3 = [number, number, number];
interface Piece {
  key: string;
  at?: V3;
  flip?: boolean;
  /** Timber shown as smooth paint. */
  painted?: boolean;
}

/** Items whose model differs from the plain `kind_variant` name. */
const MADE_OF: Record<string, (v: number) => Piece[]> = {
  cornerSofa: (v) => [{ key: 'cornerSofa_0', flip: v === 1 }],
  bookcase: (v) => [{ key: 'bookcase_0', painted: v === 1 }, { key: 'bookfill_0' }],
  dressingTable: () => [{ key: 'dressingTable_0' }, { key: 'dressMirror_0', at: [0, 0.76, 0] }],
  fridge: () => [{ key: 'fridge_0' }],
  artwork: (v) => [{ key: v % 3 === 2 ? 'artFrame_1' : 'artFrame_0' }],
  bed: (v) => (v ? [{ key: `bed_${v}` }, { key: `bedding_${v}` }] : [{ key: 'bed_0' }]),
  plant: (v) => [{ key: v ? 'planterB' : 'planterA' }, { key: `plant_${v}` }],
  rug: () => [],
};
export const piecesOf = (kind: ObjectKind, v: number): Piece[] => MADE_OF[kind]?.(v) ?? [{ key: `${kind}_${v}` }];

/** Lamps sold in one colour keep it. */
const FIXED: Record<string, string> = { tableLamp_0: '#a2978c', tableLamp_1: '#b8a791', floorLamp_0: '#ddd5c4' };

const noHit = () => null;
const geoCache = new Map<string, THREE.BufferGeometry>();
export function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

/** Whether a piece's real look is ready to show. */
export function useReal(kind: ObjectKind, v: number): boolean {
  const list = piecesOf(kind, v);
  useModels(list.map((p) => p.key));
  if (kind === 'rug') return !!photo(`rug${v}`);
  return list.length > 0 && list.every((p) => assets.models.has(p.key));
}

export function RealPiece({ kind, v, c, ghost }: { kind: ObjectKind; v: number; c: string; ghost: boolean }) {
  return (
    <>
      {piecesOf(kind, v).map((p) => (
        <group key={p.key} position={p.at} scale-x={p.flip ? -1 : 1}>
          {assets.models.get(p.key)!.map((part, i) => (
            <mesh
              key={i}
              geometry={part.geometry}
              matrix={part.matrix}
              matrixAutoUpdate={false}
              material={part.material ? realMaterial(part.material, FIXED[p.key] ?? c, p.painted) : slotMaterial(part.slot, kind, v, c)}
              castShadow={!LITE && part.slot !== 'glass|'}
              receiveShadow
              renderOrder={part.slot === 'glass|' ? 2 : 0}
              raycast={noHit}
            />
          ))}
        </group>
      ))}
      {kind === 'mirror' && <Glass v={v} ghost={ghost} />}
      {kind === 'clock' && <Hands />}
      {kind === 'fireplace' && !ghost && <Flames />}
      {kind === 'artwork' && <Print v={v} />}
      {kind === 'rug' && <Rug v={v} c={c} />}
    </>
  );
}

// ---------------------------------------------------------------- mirrors

const SEE_MIRROR = 5; // metres
const at = new THREE.Vector3();
const facing = new THREE.Vector3();

/**
 * Mirror glass. Close by it shows a true reflection, which draws the house a
 * second time, so further off (and always on phones) it shows the room's own
 * stored reflection.
 */
export function Silvering({ z, geometry, ghost }: { z: number; geometry: THREE.BufferGeometry; ghost: boolean }) {
  const plain = useRef<THREE.Mesh>(null!);
  const live = useMemo(() => {
    if (LITE || ghost) return null;
    const r = new Reflector(geometry, { textureWidth: 960, textureHeight: 960, clipBias: 0.002, color: new THREE.Color(0.48, 0.485, 0.48).getHex(), multisample: 4 });
    r.visible = false;
    r.raycast = () => null;
    return r;
  }, [geometry, ghost]);
  useLayoutEffect(() => {
    if (!live) return;
    const hide = () => {
      const was = live.visible;
      live.visible = false;
      return () => void (live.visible = was);
    };
    hideInReflection.add(hide);
    return () => {
      hideInReflection.delete(hide);
      live.dispose();
    };
  }, [live]);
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
      <mesh ref={plain} position={[0, 0, z]} geometry={geometry} material={mirrorMat()} raycast={noHit} />
      {live && <primitive object={live} position={[0, 0, z]} />}
    </>
  );
}

function Glass({ v, ghost }: { v: number; ghost: boolean }) {
  return v === 1 ? (
    <Silvering z={0.022} geometry={geo('mirror-tall', () => new THREE.PlaneGeometry(0.54, 1.24))} ghost={ghost} />
  ) : (
    <Silvering z={0.012} geometry={geo('mirror-round', () => new THREE.CircleGeometry(0.39, 96))} ghost={ghost} />
  );
}

// ---------------------------------------------------------------- fire

function Flames() {
  const g = geo('flames', () => {
    const sheets = [
      [0, 0, 0.46, 0.36, 0],
      [-0.03, 0.03, 0.38, 0.27, 0.35],
      [0.04, -0.03, 0.4, 0.31, -0.3],
    ].map(([x, z, w, h, turn]) => new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, 0.2 + h / 2, z));
    return mergeGeometries(sheets)!;
  });
  return <mesh geometry={g} material={flames()} raycast={noHit} renderOrder={3} />;
}

// ---------------------------------------------------------------- clock, prints, rugs

function Hands() {
  const now = new Date();
  const h = ((now.getHours() % 12) + now.getMinutes() / 60) / 12;
  const m = now.getMinutes() / 60;
  const hand = (w: number, l: number) => geo(`hand${w}`, () => new THREE.BoxGeometry(w, l, 0.002).translate(0, l / 2 - 0.02, 0));
  return (
    <>
      <mesh geometry={hand(0.009, 0.115)} position={[0, 0, 0.027]} rotation={[0, 0, -h * Math.PI * 2]} material={black()} raycast={noHit} />
      <mesh geometry={hand(0.006, 0.165)} position={[0, 0, 0.0305]} rotation={[0, 0, -m * Math.PI * 2]} material={black()} raycast={noHit} />
      <mesh geometry={geo('pin', () => new THREE.CylinderGeometry(0.008, 0.008, 0.006, 24).rotateX(Math.PI / 2))} position={[0, 0, 0.031]} material={black()} raycast={noHit} />
    </>
  );
}

/** Six abstract prints share one picture. */
function Print({ v }: { v: number }) {
  const map = photo('art');
  const g = geo(`print${v}`, () => {
    const p = new THREE.PlaneGeometry(0.436, 0.576);
    const uv = p.attributes.uv;
    const [col, row] = [v % 3, Math.floor(v / 3)];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + 0.004 + uv.getX(i) * 0.992) / 3, 1 - (row + 0.004 + (1 - uv.getY(i)) * 0.992) / 2);
    return p;
  });
  if (!map) return null;
  return <mesh geometry={g} position={[0, 0, 0.0145]} material={mat('print', () => new THREE.MeshStandardMaterial({ map, roughness: 0.8 }))} receiveShadow raycast={noHit} />;
}

const RUG: V3[] = [
  [1.9, 0.016, 1.9],
  [2.3, 0.014, 1.6],
  [0.8, 0.012, 2.6],
];

function Rug({ v, c }: { v: number; c: string }) {
  const [w, h, d] = RUG[v];
  const g = geo(`rug${v}`, () => {
    // a thin slab whose edge rolls over softly
    let s: THREE.BufferGeometry;
    if (v === 0) {
      const r = w / 2;
      s = new THREE.LatheGeometry([[0.0001, h], [r * 0.5, h], [r - 0.012, h], [r - 0.004, h * 0.8], [r, h * 0.45], [r - 0.002, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 96);
    } else {
      s = new THREE.BoxGeometry(w, h, d, 24, 1, 24).translate(0, h / 2, 0);
      const p = s.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const edge = Math.min(w / 2 - Math.abs(p.getX(i)), d / 2 - Math.abs(p.getZ(i)));
        if (p.getY(i) > h * 0.5) p.setY(i, h * (0.55 + 0.45 * Math.min(1, edge / 0.03)));
      }
      s.computeVertexNormals();
    }
    const p = s.attributes.position;
    const uv = s.attributes.uv;
    const k = v === 0 ? 0.985 : 1;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getX(i) / w) * k, 0.5 - (p.getZ(i) / d) * k);
    return s;
  });
  const m = mat(`rug${v}${c}`, () => {
    const pile = photo('pile-n')?.clone() ?? null;
    pile?.repeat.set(w / 0.25, d / 0.25);
    const r = new THREE.MeshStandardMaterial({ map: photo(`rug${v}`), normalMap: pile, normalScale: new THREE.Vector2(0.8, 0.8), color: new THREE.Color(c).multiplyScalar(2), roughness: 1 });
    r.userData.lit = true;
    return lit(r, {
      key: 'rug',
      defines: pile ? { USE_PACKED_NORMALMAP: '' } : {},
      edit: (s) => void (s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_NORMALMAP\ndiffuseColor.rgb *= 0.55 + texture2D(normalMap, vNormalMapUv).b * 0.9;\n#endif')),
    });
  });
  return <mesh geometry={g} material={m} castShadow={false} receiveShadow raycast={noHit} />;
}

// ---------------------------------------------------------------- floor shadows

/**
 * Soft darkening where a piece keeps light from the floor, traced for each
 * model. `raised`: it stands on other furniture, so the shade stays close in.
 */
export function Contact({ kind, v, raised }: { kind: ObjectKind; v: number; raised: boolean }) {
  const key = kind === 'cornerSofa' || kind === 'bookcase' || kind === 'fridge' ? `${kind}_0` : `${kind}_${v}`;
  const cell = CONTACT.pieces[key];
  const sheet = photo('contact');
  if (!cell || !sheet) return null;
  const g = geo(`contact${key}${raised}`, () => {
    const [i, x, z, w, d] = cell;
    const m = raised ? 0.46 : 0; // the traced area reaches half a metre past the piece
    const q = new THREE.PlaneGeometry(w - m * 2, d - m * 2).rotateX(-Math.PI / 2).translate(x + w / 2, 0, z + d / 2);
    const uv = q.attributes.uv;
    const col = i % CONTACT.cols;
    const row = Math.floor(i / CONTACT.cols);
    for (let n = 0; n < uv.count; n++) {
      const s = (m + uv.getX(n) * (w - m * 2)) / w;
      const t = (m + (1 - uv.getY(n)) * (d - m * 2)) / d;
      uv.setXY(n, (col + 0.012 + s * 0.976) / CONTACT.cols, 1 - (row + 0.012 + t * 0.976) / CONTACT.rows);
    }
    // the part of the sheet this shows, and how far one metre reaches across it (v runs against z)
    const [mx, my] = [(m / w) * 0.976, (m / d) * 0.976];
    const lim = [(col + 0.012 + mx) / CONTACT.cols, 1 - (row + 0.988 - my) / CONTACT.rows, (col + 0.988 - mx) / CONTACT.cols, 1 - (row + 0.012 + my) / CONTACT.rows];
    const per = [0.976 / CONTACT.cols / w, -0.976 / CONTACT.rows / d];
    q.setAttribute('cell', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => lim).flat(), 4));
    q.setAttribute('perMetre', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => per).flat(), 2));
    return q;
  });
  const m = contactShade(sheet, raised);
  return <mesh geometry={g} material={m} position={[0, 0.0175, 0]} scale-x={kind === 'cornerSofa' && v === 1 ? -1 : 1} raycast={noHit} renderOrder={1} />;
}
