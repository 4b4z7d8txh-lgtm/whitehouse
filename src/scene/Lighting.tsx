import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LITE } from '../lib/device';
import { daylight, daylightState, sampleDaylight } from '../lib/daylight';
import { refreshReflections, updateRoomLight } from '../lib/roomlight';
import { registry } from '../systems/registry';
import { CATALOGUE } from './Catalogue';
import { getState, useAtelier } from '../store/useAtelierStore';

const SHADOW_SIZE = LITE ? 1024 : 2048;

/**
 * The sun casts real shadows; everything softer (sky, bounced light, lamps
 * and reflections) comes from lib/roomlight.
 */
export function Lighting() {
  const sun = useRef<THREE.DirectionalLight>(null!);
  const { scene, gl, camera } = useThree();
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
    s.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    s.radius = 2.4;
    s.map?.dispose();
    s.map = null;
  }, []);

  // the house barely changes from frame to frame: redraw shadows only when it does
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const fixtures = (list: ReturnType<typeof getState>['objects']) => list.filter((o) => CATALOGUE[o.kind].mount !== 'floor');
    const unsub = useAtelier.subscribe((s, p) => {
      if (s.objects === p.objects && s.carryingId === p.carryingId) return;
      registry.shadowDirty = true;
      // curtains, lamps and mirrors show in reflections; loose furniture does not
      if (s.objects !== p.objects) {
        const a = fixtures(s.objects);
        const b = fixtures(p.objects);
        if (a.length !== b.length || a.some((o, i) => o !== b[i])) refreshReflections();
      }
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
    updateRoomLight(gl, scene, camera.position, daylight, daylightState.t);
  });

  return (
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
  );
}
