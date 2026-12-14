import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { wallGeometry, type Part } from '../lib/geometry';
import { daylight } from '../lib/daylight';
import { ctx2d, fillPattern, makeCanvas, makeGardenLayer } from '../lib/textures';
import { Paintable } from './Paintable';
import { DOOR, HALF_D, HALF_W, ROOM, WINDOW } from './layout';

const H = ROOM.h;
const WD = 0.28; // wall depth
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

const WALL_SPEC = { kind: 'plaster' as const, color: '#efebe3', bump: 'plaster' as const, finish: 'matte' as const, bumpScale: 1.2 };
const TRIM_SPEC = { kind: 'solid' as const, color: '#f1ede5', bump: 'none' as const, finish: 'satin' as const };

export function Room() {
  return (
    <group>
      <Walls />
      <WindowAssembly />
      <DoorAssembly />
      <Trim />
      <Shell />
      <Corridor />
      <Exterior />
      <Curtains />
    </group>
  );
}

function Walls() {
  return (
    <>
      <Paintable
        spec={{ id: 'wall-north', label: 'Window Wall', ...WALL_SPEC }}
        build={() => [
          {
            geometry: wallGeometry(ROOM.w, H, [
              { x: WINDOW.x0, y: WINDOW.y0, w: WINDOW.x1 - WINDOW.x0, h: WINDOW.y1 - WINDOW.y0 },
            ]),
          },
        ]}
        position={[0, 0, -HALF_D]}
      />
      <Paintable
        spec={{ id: 'wall-south', label: 'Entrance Wall', ...WALL_SPEC }}
        build={() => [{ geometry: wallGeometry(ROOM.w, H, [{ x: -DOOR.x1, y: 0, w: DOOR.x1 - DOOR.x0, h: DOOR.h }]) }]}
        position={[0, 0, HALF_D]}
        rotation={[0, Math.PI, 0]}
      />
      <Paintable
        spec={{ id: 'wall-east', label: 'Gallery Wall', ...WALL_SPEC }}
        build={() => [{ geometry: wallGeometry(ROOM.d, H) }]}
        position={[HALF_W, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />
      <Paintable
        spec={{ id: 'wall-west', label: 'Living Room Wall', ...WALL_SPEC }}
        build={() => [{ geometry: wallGeometry(ROOM.d, H) }]}
        position={[-HALF_W, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}
      />
      <Paintable
        spec={{
          id: 'floor',
          label: 'Oak Floor',
          kind: 'oak',
          color: '#b48e68',
          bump: 'wood',
          finish: 'satin',
          clearcoat: 0.22,
          bumpScale: 0.35,
        }}
        build={() => [{ geometry: new THREE.PlaneGeometry(ROOM.w, ROOM.d) }]}
        rotation={[-Math.PI / 2, 0, 0]}
        castShadow={false}
      />
      <Paintable
        spec={{ id: 'ceiling', label: 'Ceiling', kind: 'solid', color: '#f3f0ea', bump: 'plaster', finish: 'matte', bumpScale: 0.5 }}
        build={() => [{ geometry: new THREE.PlaneGeometry(ROOM.w, ROOM.d) }]}
        position={[0, H, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
    </>
  );
}

function WindowAssembly() {
  const wW = WINDOW.x1 - WINDOW.x0;
  const wH = WINDOW.y1 - WINDOW.y0;
  const cy = (WINDOW.y0 + WINDOW.y1) / 2;
  const z = -HALF_D;
  const fz = z - 0.2;
  const glass = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.08,
        roughness: 0.04,
        metalness: 0,
        envMapIntensity: 0.6,
        depthWrite: false,
      }),
    [],
  );
  const build = (): Part[] => [
    // reveals
    { geometry: box(0.06, wH, WD), position: [WINDOW.x0 - 0.03, cy, z - WD / 2] },
    { geometry: box(0.06, wH, WD), position: [WINDOW.x1 + 0.03, cy, z - WD / 2] },
    { geometry: box(wW + 0.12, 0.06, WD), position: [0, WINDOW.y1 + 0.03, z - WD / 2] },
    // sill
    { geometry: box(wW + 0.24, 0.045, 0.36), position: [0, WINDOW.y0 + 0.0225, z - 0.08] },
    // frame
    { geometry: box(0.07, wH, 0.07), position: [WINDOW.x0 + 0.035, cy, fz] },
    { geometry: box(0.07, wH, 0.07), position: [WINDOW.x1 - 0.035, cy, fz] },
    { geometry: box(wW, 0.07, 0.07), position: [0, WINDOW.y1 - 0.035, fz] },
    { geometry: box(wW, 0.07, 0.07), position: [0, WINDOW.y0 + 0.08, fz] },
    { geometry: box(0.05, wH - 0.1, 0.055), position: [-0.53, cy, fz] },
    { geometry: box(0.05, wH - 0.1, 0.055), position: [0.53, cy, fz] },
    { geometry: box(wW - 0.1, 0.05, 0.055), position: [0, WINDOW.y1 - 0.62, fz] },
  ];
  return (
    <>
      <Paintable spec={{ id: 'window-frame', label: 'Window Frame', ...TRIM_SPEC }} build={build} />
      <mesh position={[0, cy, fz - 0.005]} material={glass} raycast={() => null} renderOrder={2}>
        <planeGeometry args={[wW, wH]} />
      </mesh>
      {/* curtain rod */}
      <mesh position={[0, WINDOW.y1 + 0.22, z + 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, wW + 1.6, 12]} />
        <meshStandardMaterial color="#a88a5c" metalness={0.9} roughness={0.32} />
      </mesh>
    </>
  );
}

function DoorAssembly() {
  const cx = (DOOR.x0 + DOOR.x1) / 2;
  const dw = DOOR.x1 - DOOR.x0;
  const z = HALF_D;
  const frame = (): Part[] => [
    { geometry: box(0.09, DOOR.h + 0.045, 0.024), position: [DOOR.x0 - 0.045, (DOOR.h + 0.045) / 2, z - 0.012] },
    { geometry: box(0.09, DOOR.h + 0.045, 0.024), position: [DOOR.x1 + 0.045, (DOOR.h + 0.045) / 2, z - 0.012] },
    { geometry: box(dw + 0.18, 0.09, 0.024), position: [cx, DOOR.h + 0.045, z - 0.012] },
    { geometry: box(0.03, DOOR.h, WD), position: [DOOR.x0 + 0.015, DOOR.h / 2, z + WD / 2] },
    { geometry: box(0.03, DOOR.h, WD), position: [DOOR.x1 - 0.015, DOOR.h / 2, z + WD / 2] },
    { geometry: box(dw, 0.03, WD), position: [cx, DOOR.h - 0.015, z + WD / 2] },
  ];
  const leafW = dw - 0.06;
  const leaf = (): Part[] => {
    const parts: Part[] = [{ geometry: box(leafW, 2.26, 0.04), position: [-leafW / 2, 1.13, 0] }];
    for (const side of [-1, 1]) {
      parts.push({ geometry: box(leafW - 0.24, 0.98, 0.012), position: [-leafW / 2, 1.6, side * 0.024] });
      parts.push({ geometry: box(leafW - 0.24, 0.82, 0.012), position: [-leafW / 2, 0.58, side * 0.024] });
    }
    return parts;
  };
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b39363', metalness: 1, roughness: 0.3 }), []);
  return (
    <>
      <Paintable spec={{ id: 'door-frame', label: 'Door Frame', ...TRIM_SPEC }} build={frame} />
      <group position={[DOOR.x1 - 0.03, 0, z + 0.03]} rotation={[0, -2.55, 0]}>
        <Paintable spec={{ id: 'door', label: 'Door', ...TRIM_SPEC, color: '#ebe6dc' }} build={leaf} />
        {[-1, 1].map((s) => (
          <group key={s} position={[-leafW + 0.07, 1.0, s * 0.03]}>
            <mesh material={brass} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.025, 0.025, 0.012, 20]} />
            </mesh>
            <mesh material={brass} position={[0.055, 0, s * 0.035]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.009, 0.009, 0.12, 12]} />
            </mesh>
            <mesh material={brass} position={[0, 0, s * 0.02]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.04, 10]} />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}

function Trim() {
  const T = 0.018;
  const B = 0.14;
  const left = -HALF_W;
  const doorL = DOOR.x0 - 0.09;
  const doorR = DOOR.x1 + 0.09;
  const base = (): Part[] => [
    { geometry: box(ROOM.w, B, T), position: [0, B / 2, -HALF_D + T / 2] },
    { geometry: box(doorL - left, B, T), position: [(left + doorL) / 2, B / 2, HALF_D - T / 2] },
    { geometry: box(HALF_W - doorR, B, T), position: [(doorR + HALF_W) / 2, B / 2, HALF_D - T / 2] },
    { geometry: box(T, B, ROOM.d), position: [HALF_W - T / 2, B / 2, 0] },
    { geometry: box(T, B, ROOM.d), position: [-HALF_W + T / 2, B / 2, 0] },
  ];
  const cornice = (): Part[] => {
    const out: Part[] = [];
    for (const [h, d] of [
      [0.11, 0.05],
      [0.045, 0.1],
    ] as const) {
      const y = H - h / 2;
      out.push({ geometry: box(ROOM.w, h, d), position: [0, y, -HALF_D + d / 2] });
      out.push({ geometry: box(ROOM.w, h, d), position: [0, y, HALF_D - d / 2] });
      out.push({ geometry: box(d, h, ROOM.d - 0.2), position: [HALF_W - d / 2, y, 0] });
      out.push({ geometry: box(d, h, ROOM.d - 0.2), position: [-HALF_W + d / 2, y, 0] });
    }
    return out;
  };
  return (
    <>
      <Paintable spec={{ id: 'baseboards', label: 'Baseboards', ...TRIM_SPEC }} build={base} />
      <Paintable spec={{ id: 'cornice', label: 'Ceiling Cornice', ...TRIM_SPEC, finish: 'matte' }} build={cornice} />
    </>
  );
}

/** Thick exterior masses: give the walls real depth for sunlight and shadows. */
function Shell() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.95 }), []);
  const southGeo = useMemo(() => wallGeometry(ROOM.w + 1, H + 0.6, [{ x: DOOR.x0, y: 0, w: DOOR.x1 - DOOR.x0, h: DOOR.h }]), []);
  const zN = -HALF_D - WD - 0.15;
  const wy = (WINDOW.y0 + WINDOW.y1) / 2;
  const blocks: [number, number, number, number, number, number][] = [
    // w, h, d, x, y, z
    [HALF_W + 0.5 + WINDOW.x0, H + 0.6, 0.3, (-HALF_W - 0.5 + WINDOW.x0) / 2, (H + 0.6) / 2, zN],
    [HALF_W + 0.5 - WINDOW.x1, H + 0.6, 0.3, (HALF_W + 0.5 + WINDOW.x1) / 2, (H + 0.6) / 2, zN],
    [WINDOW.x1 - WINDOW.x0, H + 0.6 - WINDOW.y1, 0.3, 0, (H + 0.6 + WINDOW.y1) / 2, zN],
    [WINDOW.x1 - WINDOW.x0, WINDOW.y0, 0.3, 0, WINDOW.y0 / 2, zN],
    [0.3, H + 0.6, ROOM.d + 1, HALF_W + 0.15 + 0.02, (H + 0.6) / 2, 0],
    [0.3, H + 0.6, ROOM.d + 1, -HALF_W - 0.15 - 0.02, (H + 0.6) / 2, 0],
    [ROOM.w + 1, 0.3, ROOM.d + 1, 0, H + 0.17, 0],
  ];
  void wy;
  return (
    <group>
      {blocks.map(([w, h, d, x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} material={mat} castShadow raycast={() => null}>
          <boxGeometry args={[w, h, d]} />
        </mesh>
      ))}
      <mesh geometry={southGeo} position={[0, 0, HALF_D + WD]} material={mat} raycast={() => null} receiveShadow />
    </group>
  );
}

function Corridor() {
  const { floor, wall } = useMemo(() => {
    const c = makeCanvas(256, 512);
    fillPattern(ctx2d(c), 'oak', '#a9845f', 128, 0, 0, 256, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.6 / 2, 4 / 4);
    return {
      floor: new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }),
      wall: new THREE.MeshStandardMaterial({ color: '#e6e1d8', roughness: 0.95 }),
    };
  }, []);
  const x0 = 0.85;
  const x1 = 2.55;
  const z0 = HALF_D + WD;
  const z1 = HALF_D + 5;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const len = z1 - z0;
  const ch = 2.7;
  return (
    <group>
      <mesh position={[cx, 0, cz]} rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow raycast={() => null}>
        <planeGeometry args={[x1 - x0, len]} />
      </mesh>
      <mesh position={[cx, ch, cz]} rotation={[Math.PI / 2, 0, 0]} material={wall} raycast={() => null}>
        <planeGeometry args={[x1 - x0, len]} />
      </mesh>
      <mesh position={[x0, ch / 2, cz]} rotation={[0, Math.PI / 2, 0]} material={wall} raycast={() => null}>
        <planeGeometry args={[len, ch]} />
      </mesh>
      <mesh position={[x1, ch / 2, cz]} rotation={[0, -Math.PI / 2, 0]} material={wall} raycast={() => null}>
        <planeGeometry args={[len, ch]} />
      </mesh>
      <mesh position={[cx, ch / 2, z1]} rotation={[0, Math.PI, 0]} material={wall} raycast={() => null}>
        <planeGeometry args={[x1 - x0, ch]} />
      </mesh>
      {/* transition floor strip under the door */}
      <mesh position={[cx - 0.05, 0.001, HALF_D + WD / 2]} rotation={[-Math.PI / 2, 0, 0]} material={floor} raycast={() => null}>
        <planeGeometry args={[DOOR.x1 - DOOR.x0, WD]} />
      </mesh>
    </group>
  );
}

const skyVert = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const skyFrag = /* glsl */ `
uniform vec3 top;
uniform vec3 bottom;
uniform float exposure;
varying vec3 vWorld;
void main() {
  float h = clamp((vWorld.y + 2.0) / 22.0, 0.0, 1.0);
  vec3 c = mix(bottom, top, pow(h, 0.7));
  gl_FragColor = vec4(c * exposure, 1.0);
}`;

function Exterior() {
  const sky = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, exposure: { value: 1 } },
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        depthWrite: false,
      }),
    [],
  );
  const { far, near, ground } = useMemo(() => {
    const mk = (kind: 'far' | 'near') => {
      const t = new THREE.CanvasTexture(makeGardenLayer(kind));
      t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    };
    return {
      far: mk('far'),
      near: mk('near'),
      ground: new THREE.MeshBasicMaterial({ color: '#9aa883' }),
    };
  }, []);
  useFrame(() => {
    const k = daylight.outside;
    sky.uniforms.top.value.copy(daylight.skyTop);
    sky.uniforms.bottom.value.copy(daylight.skyBottom);
    sky.uniforms.exposure.value = k * 1.05;
    far.color.copy(daylight.foliage).multiplyScalar(k * 0.95);
    near.color.copy(daylight.foliage).multiplyScalar(k * 0.75);
    ground.color.set('#8f9e78').multiply(daylight.foliage).multiplyScalar(k * 1.2);
  });
  const none = () => null;
  return (
    <group>
      <mesh position={[0, 10, -60]} material={sky} raycast={none} renderOrder={-2}>
        <planeGeometry args={[200, 60]} />
      </mesh>
      <mesh position={[0, -0.4, -30]} rotation={[-Math.PI / 2, 0, 0]} material={ground} raycast={none}>
        <planeGeometry args={[120, 52]} />
      </mesh>
      <mesh position={[0, 2.5, -34]} material={far} raycast={none} renderOrder={-1}>
        <planeGeometry args={[70, 30]} />
      </mesh>
      <mesh position={[0, 2.0, -10]} material={near} raycast={none}>
        <planeGeometry args={[18, 9]} />
      </mesh>
    </group>
  );
}

function Curtains() {
  const segX = 40;
  const segY = 24;
  const w = 1.15;
  const h = WINDOW.y1 + 0.2;
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f4efe6',
        roughness: 1,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#fff2e0'),
        emissiveIntensity: 0.2,
        depthWrite: false,
      }),
    [],
  );
  const geos = useMemo(() => [0, 1].map(() => new THREE.PlaneGeometry(w, h, segX, segY)), [h]);
  const base = useMemo(() => geos[0].attributes.position.array.slice() as Float32Array, [geos]);
  const tRef = useRef(0);
  useFrame((_, dt) => {
    tRef.current += Math.min(dt, 0.05);
    const t = tRef.current;
    mat.emissive.copy(daylight.sunColor);
    mat.emissiveIntensity = 0.12 + daylight.outside * 0.12;
    geos.forEach((g, gi) => {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3];
        const y = base[i * 3 + 1];
        const fall = (h / 2 - y) / h; // 0 at top → 1 at bottom
        const fold = Math.sin((x + w / 2) * 26) * 0.04 + Math.sin((x + w / 2) * 9 + gi) * 0.015;
        const sway = Math.sin(t * 0.6 + x * 2 + gi * 1.7) * 0.025 * fall * fall;
        p.setZ(i, fold + sway);
        p.setX(i, x + Math.sin(t * 0.4 + y + gi) * 0.006 * fall);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    });
  });
  const y = h / 2 + 0.01;
  return (
    <group>
      <mesh geometry={geos[0]} material={mat} position={[WINDOW.x0 - 0.05, y, -HALF_D + 0.09]} raycast={() => null} renderOrder={3} />
      <mesh geometry={geos[1]} material={mat} position={[WINDOW.x1 + 0.05, y, -HALF_D + 0.09]} raycast={() => null} renderOrder={3} />
    </group>
  );
}
