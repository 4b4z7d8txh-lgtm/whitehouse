import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { LITE } from '../lib/device';
import { daylight, daylightState, sampleDaylight } from '../lib/daylight';
import { getState, useAtelier } from '../store/useAtelierStore';
import { LAMP, WINDOW, HALF_D } from './layout';

RectAreaLightUniformsLib.init();

const SHADOW_SIZE = { low: 512, balanced: 1024, high: 2048, ultra: 4096 } as const;
const POOL = 3;
const BOUNCE = new THREE.Color('#d8c3ad');

/** Placed lamps register their bulb positions here every frame. */
export const lampBulbs: THREE.Vector3[] = [];
/** Emissive lamp-shade materials that glow as the light fades. */
export const lampShades = new Set<THREE.MeshStandardMaterial>();

export function Lighting() {
  const quality = useAtelier((s) => s.quality);
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const rect = useRef<THREE.RectAreaLight>(null!);
  const bounce = useRef<THREE.PointLight>(null!);
  const lamp = useRef<THREE.PointLight>(null!);
  const pool = useRef<(THREE.PointLight | null)[]>([]);
  const { scene } = useThree();
  const target = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    scene.add(target);
    target.position.set(0, 1.0, -0.5);
    sun.current.target = target;
    return () => {
      scene.remove(target);
    };
  }, [scene, target]);

  useEffect(() => {
    const s = sun.current.shadow;
    const size = quality === 'low' ? 512 : LITE ? (quality === 'ultra' ? 2048 : 1024) : SHADOW_SIZE[quality];
    s.mapSize.set(size, size);
    s.radius = quality === 'low' ? 2 : quality === 'balanced' ? 3 : 5;
    s.map?.dispose();
    s.map = null;
  }, [quality]);

  useEffect(() => {
    rect.current.lookAt(0, (WINDOW.y0 + WINDOW.y1) / 2, 2);
  }, []);

  useFrame((_, dt) => {
    const want = getState().timeOfDay;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 1.6);
    daylightState.t += (want - daylightState.t) * k;
    if (Math.abs(want - daylightState.t) < 0.0005) daylightState.t = want;
    sampleDaylight(daylightState.t);

    sun.current.position.copy(target.position).addScaledVector(daylight.sunDir, 16);
    sun.current.color.copy(daylight.sunColor);
    sun.current.intensity = daylight.sunIntensity;
    hemi.current.color.copy(daylight.hemiSky);
    hemi.current.groundColor.copy(daylight.hemiGround);
    hemi.current.intensity = daylight.hemi;
    rect.current.color.copy(daylight.windowColor);
    rect.current.intensity = daylight.window;
    bounce.current.color.copy(daylight.sunColor).lerp(BOUNCE, 0.4);
    bounce.current.intensity = daylight.sunIntensity * 0.45;
    scene.environmentIntensity = daylight.env;

    const lampLevel = daylight.lamps;
    lamp.current.intensity = lampLevel * 3.2;
    for (const m of lampShades) m.emissiveIntensity = 0.03 + lampLevel * 0.55;
    for (let i = 0; i < POOL; i++) {
      const l = pool.current[i];
      if (!l) continue;
      const b = lampBulbs[i];
      if (b) {
        l.position.copy(b);
        l.intensity = lampLevel * 2.2;
      } else l.intensity = 0;
    }
  });

  return (
    <>
      <directionalLight
        ref={sun}
        castShadow
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-camera-near={2}
        shadow-camera-far={34}
      />
      <hemisphereLight ref={hemi} />
      <rectAreaLight
        ref={rect}
        position={[0, (WINDOW.y0 + WINDOW.y1) / 2, -HALF_D + 0.02]}
        width={WINDOW.x1 - WINDOW.x0}
        height={WINDOW.y1 - WINDOW.y0}
      />
      {/* soft bounce off the sunlit floor */}
      <pointLight ref={bounce} position={[0, 0.25, -1.8]} distance={7} decay={2} intensity={0} />
      <pointLight ref={lamp} position={[LAMP.x, 1.6, LAMP.z]} distance={9} decay={2} color="#ffc98a" />
      {Array.from({ length: POOL }).map((_, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            pool.current[i] = l;
          }}
          distance={6}
          decay={2}
          color="#ffc98a"
          intensity={0}
        />
      ))}
      <Environment resolution={LITE ? 64 : 128} frames={1}>
        <color attach="background" args={['#bdb5aa']} />
        <Lightformer form="rect" intensity={6} color="#f4f1ea" position={[0, 1.8, -6]} scale={[5, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#e6ddd0" position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#c8a988" position={[0, -3, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#efe9df" position={[6, 1.5, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#efe9df" position={[-6, 1.5, 0]} rotation={[0, Math.PI / 2, 0]} scale={[8, 3, 1]} />
      </Environment>
    </>
  );
}
