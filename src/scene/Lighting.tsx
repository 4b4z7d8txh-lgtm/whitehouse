import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { assets } from '../lib/assets';
import { LITE } from '../lib/device';
import { daylight, daylightState, sampleDaylight } from '../lib/daylight';
import { registry } from '../systems/registry';
import { getState, useAtelier } from '../store/useAtelierStore';

const SHADOW_SIZE = LITE ? 1024 : 2048;
const POOL = 4;
/** Brings the captured room's reflections to the same level as the drawn ones. */
const ROOM_ENV = 1.1;
const BOUNCE = new THREE.Color('#fff6ea');

/** Placed lamps register their bulb positions here every frame. */
export const lampBulbs: THREE.Vector3[] = [];
/** Emissive lamp-shade materials that glow as the light fades. */
export const lampShades = new Set<THREE.MeshStandardMaterial>();

export function Lighting() {
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const pool = useRef<(THREE.PointLight | null)[]>([]);
  const { scene, gl } = useThree();
  const lastT = useRef(-1);
  const target = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    scene.add(target);
    target.position.set(0, 2.4, 0);
    sun.current.target = target;
    return () => {
      scene.remove(target);
    };
  }, [scene, target]);

  useEffect(() => {
    const s = sun.current.shadow;
    const size = SHADOW_SIZE;
    s.mapSize.set(size, size);
    s.radius = 3;
    s.map?.dispose();
    s.map = null;
  }, []);

  // the house barely changes from frame to frame: redraw shadows only when it does
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const unsub = useAtelier.subscribe((s, p) => {
      if (s.objects !== p.objects || s.carryingId !== p.carryingId) registry.shadowDirty = true;
    });
    return () => {
      unsub();
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  useFrame((_, dt) => {
    const want = getState().timeOfDay;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 1.6);
    daylightState.t += (want - daylightState.t) * k;
    if (Math.abs(want - daylightState.t) < 0.0005) daylightState.t = want;
    sampleDaylight(daylightState.t);

    const st = getState();
    if (registry.shadowDirty || st.carryingId || registry.gizmoActive || Math.abs(daylightState.t - lastT.current) > 0.0004) {
      gl.shadowMap.needsUpdate = true;
      registry.shadowDirty = false;
      lastT.current = daylightState.t;
    }

    sun.current.position.copy(target.position).addScaledVector(daylight.sunDir, 18);
    sun.current.color.copy(daylight.sunColor);
    sun.current.intensity = daylight.sunIntensity;
    hemi.current.color.copy(daylight.hemiSky);
    hemi.current.groundColor.copy(daylight.hemiGround);
    // indoors, most light arrives bounced: lift the sky fill to make up for it
    hemi.current.intensity = daylight.hemi * (assets.light ? 3.7 : 1.9);
    // pale walls and floors send a good deal of light back up to the ceiling
    if (assets.light) {
      hemi.current.groundColor.lerp(BOUNCE, 0.45 * (1 - daylight.lamps * 0.7));
      hemi.current.color.lerp(BOUNCE, 0.5 * (1 - daylight.lamps));
    }
    scene.environmentIntensity = daylight.env * (assets.room ? ROOM_ENV : 1.15);

    const lampLevel = daylight.lamps;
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
        shadow-camera-left={-9.5}
        shadow-camera-right={9.5}
        shadow-camera-top={9.5}
        shadow-camera-bottom={-9.5}
        shadow-camera-near={2}
        shadow-camera-far={42}
      />
      <hemisphereLight ref={hemi} />
      {Array.from({ length: POOL }).map((_, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            pool.current[i] = l;
          }}
          distance={5}
          decay={2}
          color="#ffc98a"
          intensity={0}
        />
      ))}
      {assets.room ? <Environment map={assets.room} /> : <DrawnRoom />}
    </>
  );
}

/** A simple stand-in for the room, reflected when the captured one is missing. */
function DrawnRoom() {
  return (
      <Environment resolution={LITE ? 64 : 128} frames={1}>
        <color attach="background" args={['#bdb5aa']} />
        <Lightformer form="rect" intensity={6} color="#f4f1ea" position={[0, 1.8, -6]} scale={[5, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#e6ddd0" position={[0, 6, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#c8a988" position={[0, -3, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#efe9df" position={[6, 1.5, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#efe9df" position={[-6, 1.5, 0]} rotation={[0, Math.PI / 2, 0]} scale={[8, 3, 1]} />
      </Environment>
  );
}
