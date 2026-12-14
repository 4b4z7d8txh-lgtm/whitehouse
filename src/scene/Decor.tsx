import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { roundedBox } from '../lib/geometry';
import { ctx2d, drawRug, fillPattern, makeArtwork, makeCanvas, rng } from '../lib/textures';
import type { ObjectKind } from '../store/useAtelierStore';
import { lampShades } from './Lighting';

export interface CatalogueItem {
  name: string;
  hint: string;
  mount: 'wall' | 'floor';
  /** Floor collision radius in metres (0 = walk over it). */
  radius: number;
  bulb?: [number, number, number];
  variants: number;
}

export const CATALOGUE: Record<ObjectKind, CatalogueItem> = {
  artwork: { name: 'Framed Art', hint: 'An abstract print in an oak frame', mount: 'wall', radius: 0, variants: 6 },
  mirror: { name: 'Mirror', hint: 'A round mirror with a brass rim', mount: 'wall', radius: 0, variants: 2 },
  shelf: { name: 'Wall Shelf', hint: 'Oak shelf with a few books', mount: 'wall', radius: 0, variants: 2 },
  plant: { name: 'Plant', hint: 'A leafy plant in a clay pot', mount: 'floor', radius: 0.28, variants: 2 },
  vase: { name: 'Vase', hint: 'A hand-thrown ceramic vase', mount: 'floor', radius: 0.12, variants: 4 },
  cushion: { name: 'Cushion', hint: 'A soft linen cushion', mount: 'floor', radius: 0, variants: 5 },
  tableLamp: { name: 'Table Lamp', hint: 'Ceramic lamp with a linen shade', mount: 'floor', radius: 0.16, bulb: [0, 0.5, 0], variants: 2 },
  floorLamp: { name: 'Floor Lamp', hint: 'Tripod lamp in oak and linen', mount: 'floor', radius: 0.26, bulb: [0, 1.42, 0], variants: 1 },
  rug: { name: 'Round Rug', hint: 'A soft round wool rug', mount: 'floor', radius: 0, variants: 3 },
  sideTable: { name: 'Side Table', hint: 'Travertine top on an oak base', mount: 'floor', radius: 0.26, variants: 1 },
  stool: { name: 'Stool', hint: 'A low oak stool', mount: 'floor', radius: 0.2, variants: 1 },
};

export const OBJECT_ORDER: ObjectKind[] = [
  'artwork',
  'mirror',
  'shelf',
  'plant',
  'vase',
  'cushion',
  'tableLamp',
  'floorLamp',
  'rug',
  'sideTable',
  'stool',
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

function canvasTex(c: HTMLCanvasElement, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  return t;
}

const oak = () =>
  mat('oak', () => {
    const c = makeCanvas(256, 256);
    fillPattern(ctx2d(c), 'oak', '#b48e66', 256, 0, 0, 256, 256);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.5 });
  });
const linen = (color: string) =>
  mat(`linen${color}`, () => {
    const c = makeCanvas(128, 128);
    fillPattern(ctx2d(c), 'linen', color, 400, 0, 0, 128, 128);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c, 3), roughness: 0.95 });
  });
const ceramic = (color: string, rough = 0.25) =>
  mat(`cer${color}${rough}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
const brass = () => mat('brass', () => new THREE.MeshStandardMaterial({ color: '#b6955f', metalness: 1, roughness: 0.28 }));
const black = () => mat('black', () => new THREE.MeshStandardMaterial({ color: '#2b2926', roughness: 0.5, metalness: 0.4 }));
const terracotta = () =>
  mat('terracotta', () => {
    const c = makeCanvas(128, 128);
    fillPattern(ctx2d(c), 'limewash', '#b0705a', 300, 0, 0, 128, 128);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.9 });
  });
const soil = () => mat('soil', () => new THREE.MeshStandardMaterial({ color: '#3b2f26', roughness: 1 }));
const leaf = () =>
  mat('leaf', () => new THREE.MeshStandardMaterial({ color: '#5d7450', roughness: 0.6, side: THREE.DoubleSide }));
const travertine = () =>
  mat('trav', () => {
    const c = makeCanvas(256, 256);
    fillPattern(ctx2d(c), 'travertine', '#d9ccb6', 220, 0, 0, 256, 256);
    return new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.55 });
  });
const mirrorMat = () =>
  mat('mirror', () => new THREE.MeshStandardMaterial({ color: '#e9eef0', metalness: 1, roughness: 0.03, envMapIntensity: 1.3 }));
const paper = () => mat('mat', () => new THREE.MeshStandardMaterial({ color: '#f1ece3', roughness: 0.95 }));

const GHOST = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.38, depthWrite: false });

const CUSHION_COLORS = ['#c9b79c', '#a9b39a', '#b9826a', '#9aabb5', '#e2c3b6'];
const VASE_COLORS = ['#efe9df', '#8d977a', '#b9826a', '#363533'];
const RUG_COLORS = ['#cdbb9c', '#a9b39a', '#b8a6a0'];

// ---------------------------------------------------------------- geometries

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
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

// ---------------------------------------------------------------- models

function Artwork({ variant }: { variant: number }) {
  const art = useMemo(
    () => mat(`art${variant}`, () => new THREE.MeshStandardMaterial({ map: canvasTex(makeArtwork(variant + 1)), roughness: 0.85 })),
    [variant],
  );
  const frame = variant % 3 === 2 ? black() : oak();
  const w = 0.62;
  const h = 0.8;
  return (
    <group>
      <mesh position={[0, 0, 0.02]} material={frame} castShadow receiveShadow>
        <boxGeometry args={[w, h, 0.04]} />
      </mesh>
      <mesh position={[0, 0, 0.0405]} material={paper()} receiveShadow>
        <planeGeometry args={[w - 0.06, h - 0.06]} />
      </mesh>
      <mesh position={[0, 0.01, 0.041]} material={art} receiveShadow>
        <planeGeometry args={[w - 0.2, h - 0.24]} />
      </mesh>
    </group>
  );
}

function Mirror({ variant }: { variant: number }) {
  if (variant === 1) {
    return (
      <group>
        <mesh position={[0, 0, 0.015]} material={oak()} castShadow>
          <boxGeometry args={[0.6, 1.3, 0.03]} />
        </mesh>
        <mesh position={[0, 0, 0.031]} material={mirrorMat()}>
          <planeGeometry args={[0.52, 1.22]} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      <mesh position={[0, 0, 0.012]} material={brass()} castShadow>
        <torusGeometry args={[0.4, 0.014, 12, 72]} />
      </mesh>
      <mesh position={[0, 0, 0.01]} material={mirrorMat()}>
        <circleGeometry args={[0.395, 64]} />
      </mesh>
      <mesh position={[0, 0, 0.004]} material={black()}>
        <circleGeometry args={[0.4, 48]} />
      </mesh>
    </group>
  );
}

function Shelf({ variant }: { variant: number }) {
  const books = useRef<THREE.InstancedMesh>(null!);
  const bookMat = useMemo(() => mat('book', () => new THREE.MeshStandardMaterial({ roughness: 0.8 })), []);
  const n = 9;
  useLayoutEffect(() => {
    const r = rng(17 + variant);
    const m = new THREE.Matrix4();
    const tones = ['#c9b79c', '#6d7258', '#a4644b', '#efe9df', '#363533', '#9aabb5', '#c49a52'];
    let x = -0.38;
    for (let i = 0; i < n; i++) {
      const h = 0.17 + r() * 0.07;
      const t = 0.025 + r() * 0.02;
      const lean = i === n - 1 ? 0.25 : 0;
      m.compose(
        new THREE.Vector3(x + t / 2, 0.035 + h / 2, 0.12),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -lean)),
        new THREE.Vector3(t, h, 0.15 + r() * 0.03),
      );
      books.current.setMatrixAt(i, m);
      books.current.setColorAt(i, new THREE.Color(tones[Math.floor(r() * tones.length)]));
      x += t + 0.002 + (lean ? 0.04 : 0);
    }
    books.current.instanceMatrix.needsUpdate = true;
    if (books.current.instanceColor) books.current.instanceColor.needsUpdate = true;
  }, [variant]);
  return (
    <group>
      <mesh position={[0, 0.02, 0.11]} material={variant ? black() : oak()} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.03, 0.22]} />
      </mesh>
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} position={[x, -0.04, 0.05]} material={black()} castShadow>
          <boxGeometry args={[0.012, 0.12, 0.1]} />
        </mesh>
      ))}
      <instancedMesh ref={books} args={[geo('box1', () => new THREE.BoxGeometry(1, 1, 1)), bookMat, n]} castShadow receiveShadow />
      <mesh position={[0.3, 0.035, 0.11]} material={ceramic('#efe9df')} castShadow>
        <latheGeometry args={[[0, 0.06, 0.055, 0.045, 0.02, 0.022].map((r, i) => new THREE.Vector2(r || 0.001, i * 0.028)), 24]} />
      </mesh>
    </group>
  );
}

function Plant({ variant }: { variant: number }) {
  const leaves = useRef<THREE.InstancedMesh>(null!);
  const n = variant ? 46 : 34;
  useLayoutEffect(() => {
    const r = rng(31 + variant);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const hgt = 0.45 + r() * (variant ? 0.75 : 0.55);
      const rad = 0.05 + r() * 0.22 * (hgt / 1.0);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 - r() * 0.7, a, 0, 'YXZ'));
      const s = 0.8 + r() * 0.8;
      m.compose(new THREE.Vector3(Math.sin(a) * rad, hgt, Math.cos(a) * rad), q, new THREE.Vector3(s, s, s));
      leaves.current.setMatrixAt(i, m);
      leaves.current.setColorAt(i, new THREE.Color().setHSL(0.27 + r() * 0.05, 0.25 + r() * 0.15, 0.3 + r() * 0.12));
    }
    leaves.current.instanceMatrix.needsUpdate = true;
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true;
  }, [variant, n]);
  return (
    <group>
      <mesh position={[0, 0.17, 0]} material={variant ? ceramic('#efe9df', 0.6) : terracotta()} castShadow receiveShadow>
        <cylinderGeometry args={[0.17, 0.13, 0.34, 32]} />
      </mesh>
      <mesh position={[0, 0.33, 0]} material={soil()} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.155, 24]} />
      </mesh>
      {[0.2, -0.3, 1.4].map((a, i) => (
        <mesh key={i} position={[Math.sin(a) * 0.03, 0.55 + i * 0.05, Math.cos(a) * 0.03]} rotation={[Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15]} material={leaf()}>
          <cylinderGeometry args={[0.006, 0.008, 0.5 + i * 0.12, 6]} />
        </mesh>
      ))}
      <instancedMesh ref={leaves} args={[geo('leaf', leafGeometry), leaf(), n]} castShadow receiveShadow />
    </group>
  );
}

function Vase({ variant }: { variant: number }) {
  const profile = useMemo(() => {
    const tall = variant % 2 === 0;
    const pts = tall
      ? [0, 0.06, 0.08, 0.085, 0.07, 0.045, 0.04, 0.05, 0.045]
      : [0, 0.09, 0.13, 0.14, 0.12, 0.08, 0.06, 0.062, 0.055];
    const hh = tall ? 0.46 : 0.3;
    return pts.map((r, i) => new THREE.Vector2(Math.max(r, 0.001), (i / (pts.length - 1)) * hh));
  }, [variant]);
  return (
    <mesh material={ceramic(VASE_COLORS[variant % VASE_COLORS.length], 0.3)} castShadow receiveShadow>
      <latheGeometry args={[profile, 40]} />
    </mesh>
  );
}

function Cushion({ variant }: { variant: number }) {
  return (
    <mesh
      position={[0, 0.2, 0]}
      rotation={[-0.25, 0, 0]}
      geometry={geo('cushion', () => roundedBox(0.44, 0.42, 0.13, 0.08, 4))}
      material={linen(CUSHION_COLORS[variant % CUSHION_COLORS.length])}
      castShadow
      receiveShadow
    />
  );
}

function useShade(ghost: boolean) {
  const shade = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#efe7da',
        roughness: 1,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#ffcf94'),
        emissiveIntensity: 0,
      }),
    [],
  );
  useLayoutEffect(() => {
    if (ghost) return;
    lampShades.add(shade);
    return () => {
      lampShades.delete(shade);
    };
  }, [shade, ghost]);
  return shade;
}

function TableLamp({ variant, ghost }: { variant: number; ghost: boolean }) {
  const shade = useShade(ghost);
  return (
    <group>
      <mesh position={[0, 0.14, 0]} material={ceramic(variant ? '#363533' : '#d9cfbd', 0.5)} castShadow receiveShadow>
        <sphereGeometry args={[0.13, 32, 24]} />
      </mesh>
      <mesh position={[0, 0.33, 0]} material={brass()} castShadow>
        <cylinderGeometry args={[0.008, 0.008, 0.18, 8]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={shade} castShadow>
        <cylinderGeometry args={[0.13, 0.19, 0.22, 40, 1, true]} />
      </mesh>
    </group>
  );
}

function FloorLampDecor({ ghost }: { ghost: boolean }) {
  const shade = useShade(ghost);
  return (
    <group>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.sin(a) * 0.12, 0.6, Math.cos(a) * 0.12]} rotation={[Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2]} material={oak()} castShadow>
            <cylinderGeometry args={[0.012, 0.016, 1.24, 8]} />
          </mesh>
        );
      })}
      <mesh position={[0, 1.3, 0]} material={brass()} castShadow>
        <cylinderGeometry args={[0.01, 0.01, 0.16, 8]} />
      </mesh>
      <mesh position={[0, 1.42, 0]} material={shade} castShadow>
        <cylinderGeometry args={[0.2, 0.26, 0.32, 48, 1, true]} />
      </mesh>
    </group>
  );
}

function RugDecor({ variant }: { variant: number }) {
  const m = useMemo(
    () =>
      mat(`rug${variant}`, () => {
        const c = makeCanvas(512, 512);
        const ctx = ctx2d(c);
        drawRug(ctx, 0, 0, 512, 512, 230, RUG_COLORS[variant % RUG_COLORS.length]);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(70,55,40,0.25)';
        for (let r = 60; r < 256; r += 46) {
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(256, 256, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        return new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 1 });
      }),
    [variant],
  );
  return (
    <mesh position={[0, 0.007, 0]} material={m} receiveShadow>
      <cylinderGeometry args={[0.95, 0.95, 0.014, 72]} />
    </mesh>
  );
}

function SideTable() {
  return (
    <group>
      <mesh position={[0, 0.49, 0]} material={travertine()} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.24, 0.03, 48]} />
      </mesh>
      <mesh position={[0, 0.24, 0]} material={oak()} castShadow receiveShadow>
        <cylinderGeometry args={[0.07, 0.09, 0.46, 24]} />
      </mesh>
      <mesh position={[0, 0.015, 0]} material={oak()} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, 0.17, 0.03, 32]} />
      </mesh>
    </group>
  );
}

function Stool() {
  return (
    <group>
      <mesh position={[0, 0.43, 0]} material={oak()} castShadow receiveShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.04, 40]} />
      </mesh>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        return (
          <mesh key={i} position={[Math.sin(a) * 0.12, 0.21, Math.cos(a) * 0.12]} rotation={[Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12]} material={oak()} castShadow>
            <cylinderGeometry args={[0.018, 0.02, 0.42, 10]} />
          </mesh>
        );
      })}
    </group>
  );
}

export function DecorModel({ kind, variant, ghost = false }: { kind: ObjectKind; variant: number; ghost?: boolean }) {
  const ref = useRef<THREE.Group>(null!);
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
  let model: React.ReactNode;
  switch (kind) {
    case 'artwork':
      model = <Artwork variant={variant} />;
      break;
    case 'mirror':
      model = <Mirror variant={variant} />;
      break;
    case 'shelf':
      model = <Shelf variant={variant} />;
      break;
    case 'plant':
      model = <Plant variant={variant} />;
      break;
    case 'vase':
      model = <Vase variant={variant} />;
      break;
    case 'cushion':
      model = <Cushion variant={variant} />;
      break;
    case 'tableLamp':
      model = <TableLamp variant={variant} ghost={ghost} />;
      break;
    case 'floorLamp':
      model = <FloorLampDecor ghost={ghost} />;
      break;
    case 'rug':
      model = <RugDecor variant={variant} />;
      break;
    case 'sideTable':
      model = <SideTable />;
      break;
    case 'stool':
      model = <Stool />;
      break;
  }
  return <group ref={ref}>{model}</group>;
}
