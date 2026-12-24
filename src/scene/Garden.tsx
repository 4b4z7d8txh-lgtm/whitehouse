/** Everything outside: the house's own walls and roof, a terrace, lawn, hedges and trees. */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { photo, reliefStrength } from '../lib/assets';
import { daylight } from '../lib/daylight';
import { faceGeometry } from '../lib/geometry';
import { lit } from '../lib/roomlight';
import { LEVEL_H, OPENINGS, OUTER } from './plan';

const EXT = 5; // exterior wall lines sit at ±5
const E = EXT + OUTER;
const SHELL_H = 2 * LEVEL_H + 0.06;
const HEDGE = { half: 13.5, h: 2.1, d: 1.1 };
const none = () => null;

/** The picture is a band of the full circle: from below the hedge tops to high above the trees, in degrees. */
const BAND = { low: -18, high: 48 };

/** Trees all round, seen as from the middle of the garden however far you walk. */
function Backdrop() {
  const ref = useRef<THREE.Mesh>(null!);
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { map: { value: photo('garden') }, top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, dusk: { value: 0 } },
        vertexShader: `varying vec2 q; varying float up;
          void main() {
            q = vec2(uv.x, (uv.y * 180.0 - 90.0 - ${BAND.low.toFixed(1)}) / ${(BAND.high - BAND.low).toFixed(1)});
            up = normalize(position).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 top, bottom; uniform float dusk; varying vec2 q; varying float up;
          void main() {
            vec3 t = texture2D(map, vec2(q.x, clamp(q.y, 0.0, 0.995))).rgb;
            // overhead, beyond the picture, the sky simply carries on
            t = mix(t, texture2D(map, vec2(q.x, 0.94), 8.0).rgb, smoothstep(0.86, 0.99, q.y));
            vec3 c = pow(t, vec3(2.2)) * 8.0;
            // sky and clouds are as blue as they are green, leaves are not; the soft copy leaves out glints on leaves
            vec3 s = pow(texture2D(map, vec2(q.x, min(q.y, 0.96)), 3.0).rgb, vec3(2.2)) * 8.0;
            float sky = smoothstep(0.72, 0.95, c.b / max(c.g, 0.001)) * smoothstep(0.3, 0.9, c.b) * smoothstep(0.1, 0.55, smoothstep(0.62, 0.9, s.b / max(s.g, 0.001)) * smoothstep(0.3, 0.9, s.b));
            // the sky takes the tint of the hour; leaves and grass only its brightness and a little of its warmth
            vec3 tint = mix(bottom, top, smoothstep(-0.05, 0.5, up));
            vec3 leaf = mix(vec3(dot(tint, vec3(0.3, 0.6, 0.1))), bottom, 0.5) * vec3(1.06, 1.0, 0.9);
            vec3 day = min(c, vec3(4.5)) * mix(leaf, tint, sky);
            // at dusk the sky holds the last of the light and the trees stand dark against it
            float l = dot(c, vec3(0.25, 0.65, 0.1));
            vec3 above = l * mix(vec3(0.95, 0.6, 0.38), vec3(0.4, 0.5, 0.74), smoothstep(0.03, 0.6, up));
            vec3 below = mix(vec3(l), c, 0.45) / (0.7 + l) * vec3(0.2, 0.235, 0.26);
            vec3 eve = mix(below, above, sky);
            gl_FragColor = vec4(mix(day, eve, dusk), 1.0);
          }`,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  );
  useFrame(({ camera }) => {
    ref.current.position.copy(camera.position);
    m.uniforms.top.value.copy(daylight.skyTop).multiplyScalar(daylight.outside);
    m.uniforms.dusk.value = daylight.lamps;
    m.uniforms.bottom.value.copy(daylight.skyBottom).multiplyScalar(daylight.outside);
  }, -1);
  return (
    <mesh ref={ref} material={m} raycast={none} renderOrder={-3} frustumCulled={false}>
      <sphereGeometry args={[95, 64, 40]} />
    </mesh>
  );
}

/** Clipped hedges round the garden, deep enough to look down on from upstairs. */
function Hedges() {
  const { face, top } = useMemo(() => {
    const src = photo('hedge')!;
    const make = (repeat: [number, number], cut: number, offset = 0) => {
      const map = src.clone();
      map.wrapT = cut ? THREE.ClampToEdgeWrapping : THREE.MirroredRepeatWrapping;
      map.repeat.set(...repeat);
      map.offset.y = offset;
      const m = new THREE.MeshStandardMaterial({ map, alphaTest: cut, roughness: 0.9, side: THREE.DoubleSide });
      return lit(m, {
        outdoor: true,
        key: 'hedge',
        edit: (s) => {
          s.fragmentShader = s.fragmentShader.replace(
            '#include <map_fragment>',
            `diffuseColor *= texture2D(map, vMapUv, 1.1); // a little out of focus, as seen from indoors
            float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
            // sun-bleached olive green rather than bright leaf green, darker towards the ground
            float clump = sin(atWorld.x * 1.9 + sin(atWorld.z * 1.3) * 2.0) * sin(atWorld.z * 1.7 + 0.8) * 0.5 + 0.5;
            diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, 0.66) * mix(vec3(1.9, 1.75, 1.05), vec3(2.5, 2.2, 1.15), clump) * mix(0.3, 1.0, smoothstep(-0.1, 1.7, atWorld.y));`,
          );
        },
      });
    };
    return { face: make([5.2, 0.84], 0.4, 0.16), top: make([5.2, 0.32], 0, 0.3) };
  }, []);
  const L = HEDGE.half * 2;
  // ragged layers one behind the other: from upstairs you look across their tips, not down on a flat sheet
  const leaves = useMemo(
    () =>
      mergeGeometries(
        [0, 0.37, 0.71, 0.16, 0.55].map((shift, i) => {
          const g = new THREE.PlaneGeometry(L, HEDGE.h).translate(0, HEDGE.h / 2 - [0.1, 0.05, 0.12, 0.04, 0.09][i], (-HEDGE.d * i) / 4);
          const uv = g.attributes.uv;
          for (let n = 0; n < uv.count; n++) uv.setX(n, uv.getX(n) + shift / 5.2);
          return g;
        }),
      ),
    [L],
  );
  return (
    <>
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
        <group key={a} position={[-Math.sin(a) * HEDGE.half, 0, -Math.cos(a) * HEDGE.half]} rotation={[0, a, 0]}>
          <mesh geometry={leaves} material={face} raycast={none} />
          <mesh position={[0, HEDGE.h - 0.42, -HEDGE.d / 2]} rotation={[-Math.PI / 2, 0, 0]} material={top} raycast={none}>
            <planeGeometry args={[L, HEDGE.d]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export function Garden() {
  const { ground, render, roof, stone, shade } = useMemo(() => {
    const out = (p: THREE.MeshStandardMaterialParameters, key = 'plain', edit?: Parameters<typeof lit>[1] extends infer O ? (O extends { edit?: infer F } ? F : never) : never, packed = false) =>
      lit(new THREE.MeshStandardMaterial(p), { outdoor: true, key: `out-${key}`, edit, defines: packed ? { USE_PACKED_NORMALMAP: '' } : {} });
    const grass = photo('lawn');
    const relief = photo('plaster-n', 1.4);
    const slab = photo('travertine', 2.4);
    const slabN = photo('travertine-n', 2.4);
    return {
      ground: out({ color: '#8f9e78', roughness: 1, map: grass }, 'lawn', (s) => {
        // two scales of the same picture hide the repeat; broad patches tire it a little
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          `vec2 g = atWorld.xz;
          vec3 a = texture2D(map, g / 1.7).rgb, b = texture2D(map, vec2(g.y, -g.x) / 4.3 + 0.37).rgb;
          float patchy = 0.5 + 0.5 * sin(g.x * 0.61 + sin(g.y * 0.43) * 1.7) * sin(g.y * 0.52 + 1.3);
          vec3 t = mix(a, b, 0.42) * 2.1;
          float grey = dot(t, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(vec3(grey), t, 0.62) * mix(vec3(1.08, 0.94, 0.52), vec3(0.88, 0.92, 0.48), patchy);`,
        );
      }),
      // the side that faces the sun casts too, or light creeps in along the corners of the rooms
      render: out({ color: '#e9e3d6', roughness: 0.95, shadowSide: THREE.DoubleSide, normalMap: relief, normalScale: new THREE.Vector2(1, 1).multiplyScalar(reliefStrength('plaster', 0.8)) }, 'render', undefined, true),
      roof: out({ color: '#4f4d4c', roughness: 0.8 }, 'roof', (s) => {
        // courses of slate
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          `float run = atWorld.y * 7.0, course = floor(run);
          float along = (abs(dFdx(atWorld.x)) + abs(dFdy(atWorld.x)) > abs(dFdx(atWorld.z)) + abs(dFdy(atWorld.z)) ? atWorld.x : atWorld.z) * 3.2 + course * 0.5;
          float n = fract(sin(floor(along) * 12.9 + course * 78.2) * 43758.5);
          diffuseColor.rgb *= 0.78 + 0.4 * n;
          diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.0, 0.14, fract(run)));`,
        );
      }),
      stone: out({ color: new THREE.Color('#c3b8a4').multiplyScalar(slab ? 2 : 1), roughness: 0.8, map: slab, normalMap: slabN, normalScale: new THREE.Vector2(1, 1).multiplyScalar(reliefStrength('travertine')) }, 'stone', undefined, true),
      shade: new THREE.MeshBasicMaterial({ color: '#0d0f08', transparent: true, opacity: 0.45, depthWrite: false }),
    };
  }, []);
  // the outside face of each exterior wall, with its windows and the front door
  const shell = useMemo(() => {
    const sides = [
      { axis: 'z' as const, at: EXT, pos: [0, -0.06, E], ry: 0, u: (s: number) => s },
      { axis: 'z' as const, at: -EXT, pos: [0, -0.06, -E], ry: Math.PI, u: (s: number) => -s },
      { axis: 'x' as const, at: EXT, pos: [E, -0.06, 0], ry: Math.PI / 2, u: (s: number) => -s },
      { axis: 'x' as const, at: -EXT, pos: [-E, -0.06, 0], ry: -Math.PI / 2, u: (s: number) => s },
    ];
    return sides.map((sd) => {
      const holes = OPENINGS.filter((o) => o.axis === sd.axis && Math.abs(o.at - sd.at) < 0.01).map((o) => {
        const a = sd.u(o.from);
        const b = sd.u(o.to);
        const y = o.level * LEVEL_H + 0.06;
        return { u0: Math.min(a, b), u1: Math.max(a, b), y0: o.kind === 'window' ? o.y0 + y : 0, y1: o.y1 + y };
      });
      return { geo: faceGeometry(2 * E, SHELL_H + 0.06, holes), pos: sd.pos as [number, number, number], ry: sd.ry };
    });
  }, []);
  /** A stone slab with its pattern at real size. */
  const slabs = useMemo(() => {
    const slab = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i), p.getZ(i));
        else uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), p.getY(i));
      }
      return g;
    };
    const centre = (o: (typeof OPENINGS)[number]) => (o.from + o.to) / 2;
    const door = centre(OPENINGS.find((o) => o.kind === 'front')!);
    const doors = centre(OPENINGS.find((o) => o.kind === 'window' && o.y0 < 0.2)!);
    return [
      slab(1.5, 0.12, 0.72, door, -0.05, EXT + 0.36), // doorstep
      slab(1.3, 0.05, 7.6, door, -0.045, E + 4.2), // garden path
      slab(5.4, 0.09, 3.4, THREE.MathUtils.clamp(doors, -2.7, 2.7), -0.055, -E - 1.7), // terrace outside the garden doors
      slab(2 * E + 0.14, 0.3, 0.07, 0, 0, -E), // plinth, all round
      slab(2 * E + 0.14, 0.3, 0.07, 0, 0, E),
      slab(0.07, 0.3, 2 * E + 0.14, -E, 0, 0),
      slab(0.07, 0.3, 2 * E + 0.14, E, 0, 0),
    ];
  }, []);
  return (
    <group>
      {photo('garden') && <Backdrop />}
      <mesh position={[0, -0.09, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ground} raycast={none} receiveShadow>
        <planeGeometry args={[HEDGE.half * 2 + 1.6, HEDGE.half * 2 + 1.6]} />
      </mesh>
      {photo('hedge') && <Hedges />}
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} position={[Math.sin((k * Math.PI) / 2) * -(HEDGE.half - 0.25), -0.08, Math.cos((k * Math.PI) / 2) * -(HEDGE.half - 0.25)]} rotation={[-Math.PI / 2, 0, (k * Math.PI) / 2]} material={shade} raycast={none} renderOrder={1}>
          <planeGeometry args={[HEDGE.half * 2, 0.5]} />
        </mesh>
      ))}
      {shell.map((s, i) => (
        <mesh key={i} geometry={s.geo} position={s.pos} rotation={[0, s.ry, 0]} material={render} castShadow receiveShadow raycast={none} />
      ))}
      {slabs.map((g, i) => (
        <mesh key={i} geometry={g} material={stone} receiveShadow raycast={none} />
      ))}
      {/* eaves and a hipped roof */}
      <mesh position={[0, SHELL_H + 0.12, 0]} material={render} castShadow raycast={none}>
        <boxGeometry args={[2 * E + 0.5, 0.24, 2 * E + 0.5]} />
      </mesh>
      <mesh position={[0, SHELL_H + 0.24 + 1.6, 0]} rotation={[0, Math.PI / 4, 0]} material={roof} castShadow raycast={none}>
        <coneGeometry args={[(2 * E + 0.5) / Math.SQRT2, 3.2, 4, 1]} />
      </mesh>
    </group>
  );
}
