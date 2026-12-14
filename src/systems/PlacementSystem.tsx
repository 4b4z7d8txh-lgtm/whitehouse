import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { input, rig } from '../controls/input';
import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { CATALOGUE, DecorModel } from '../scene/Decor';
import { HALF_D, HALF_W } from '../scene/layout';
import { lampBulbs } from '../scene/Lighting';
import { getState, newId, useAtelier, type PlacedObject } from '../store/useAtelierStore';
import { aim } from './Interaction';
import { registry } from './registry';

// ---------------------------------------------------------------- object ops

function setObjects(fn: (o: PlacedObject[]) => PlacedObject[]) {
  const s = getState();
  s.set({ objects: fn(s.objects) });
}

export function addObject(o: PlacedObject, record = true) {
  setObjects((l) => [...l, o]);
  if (record)
    history.push({
      label: `Place ${CATALOGUE[o.kind].name}`,
      undo: () => removeObject(o.id, false),
      redo: () => addObject(o, false),
    });
}

export function removeObject(id: string, record = true) {
  const s = getState();
  const o = s.objects.find((x) => x.id === id);
  if (!o) return;
  setObjects((l) => l.filter((x) => x.id !== id));
  if (s.selectedId === id) s.set({ selectedId: null });
  if (s.carryingId === id) s.set({ carryingId: null });
  if (record)
    history.push({
      label: `Remove ${CATALOGUE[o.kind].name}`,
      undo: () => addObject(o, false),
      redo: () => removeObject(id, false),
    });
}

export function updateObject(id: string, patch: Partial<PlacedObject>, record = true, label = 'Adjust') {
  const before = getState().objects.find((x) => x.id === id);
  if (!before) return;
  const after = { ...before, ...patch };
  setObjects((l) => l.map((x) => (x.id === id ? after : x)));
  if (record)
    history.push({
      label: `${label} ${CATALOGUE[before.kind].name}`,
      undo: () => updateObject(id, before, false),
      redo: () => updateObject(id, after, false),
    });
}

// ---------------------------------------------------------------- pose solving

const Y = new THREE.Vector3(0, 1, 0);
const Zf = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();

/** Pose for an object of `kind` at the current aim, or null when it cannot go there. */
function solvePose(kind: PlacedObject['kind'], rotationDeg: number) {
  if (!aim.hit) return null;
  const item = CATALOGUE[kind];
  const n = aim.normal;
  const p = aim.point.clone();
  const rot = THREE.MathUtils.degToRad(rotationDeg);
  if (item.mount === 'wall') {
    if (Math.abs(n.y) > 0.35) return null;
    const yaw = Math.atan2(n.x, n.z);
    q1.setFromAxisAngle(Y, yaw);
    q2.setFromAxisAngle(Zf, rot);
    const q = q1.clone().multiply(q2);
    p.addScaledVector(n, 0.003);
    return { position: p, quaternion: q };
  }
  if (n.y < 0.7) return null;
  // floor: face the viewer, snapped to 15°, or square up to a nearby wall
  let yaw = Math.atan2(rig.position.x - p.x, rig.position.z - p.z);
  const walls = [
    { d: p.x + HALF_W, yaw: Math.PI / 2 },
    { d: HALF_W - p.x, yaw: -Math.PI / 2 },
    { d: p.z + HALF_D, yaw: 0 },
    { d: HALF_D - p.z, yaw: Math.PI },
  ].sort((a, b) => a.d - b.d);
  if (walls[0].d < 0.6) yaw = walls[0].yaw;
  const step = Math.PI / 12;
  yaw = Math.round(yaw / step) * step + rot;
  const q = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  return { position: p, quaternion: q };
}

// ---------------------------------------------------------------- components

const PlacedItem = memo(function PlacedItem({ obj }: { obj: PlacedObject }) {
  const ref = useRef<THREE.Group>(null!);
  useLayoutEffect(() => {
    const g = ref.current;
    g.userData.placedId = obj.id;
    registry.placed.set(obj.id, g);
    return () => {
      registry.placed.delete(obj.id);
    };
  }, [obj.id]);
  useEffect(() => {
    const item = CATALOGUE[obj.kind];
    if (item.radius > 0 && item.mount === 'floor' && obj.position[1] < 0.05) {
      const r = item.radius * obj.scale;
      registry.dynamicColliders.set(obj.id, { x0: obj.position[0] - r, z0: obj.position[2] - r, x1: obj.position[0] + r, z1: obj.position[2] + r });
    } else registry.dynamicColliders.delete(obj.id);
    return () => {
      registry.dynamicColliders.delete(obj.id);
    };
  }, [obj]);
  return (
    <group ref={ref} position={obj.position} quaternion={obj.quaternion} scale={obj.scale}>
      <DecorModel kind={obj.kind} variant={obj.variant} />
    </group>
  );
});

export function PlacementSystem() {
  const objects = useAtelier((s) => s.objects);
  const tool = useAtelier((s) => s.tool);
  const placeKind = useAtelier((s) => s.placeKind);
  const placeVariant = useAtelier((s) => s.placeVariant);
  const selectedId = useAtelier((s) => s.selectedId);
  const carryingId = useAtelier((s) => s.carryingId);
  const locked = useAtelier((s) => s.locked);
  const gizmoMode = useAtelier((s) => s.gizmoMode);
  const ghost = useRef<THREE.Group>(null!);
  const carryStart = useRef<PlacedObject | null>(null);
  const { camera } = useThree();
  const tc = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const gizmoBefore = useRef<PlacedObject | null>(null);

  useEffect(() => {
    if (carryingId) carryStart.current = getState().objects.find((o) => o.id === carryingId) ?? null;
  }, [carryingId]);

  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const s = getState();

    // lamp bulbs for the light pool (nearest three)
    lampBulbs.length = 0;
    const lamps = s.objects
      .filter((o) => CATALOGUE[o.kind].bulb)
      .map((o) => {
        const b = CATALOGUE[o.kind].bulb!;
        const v = new THREE.Vector3(...b)
          .multiplyScalar(o.scale)
          .applyQuaternion(new THREE.Quaternion(...o.quaternion))
          .add(new THREE.Vector3(...o.position));
        return v;
      })
      .sort((a, b) => a.distanceToSquared(camera.position) - b.distanceToSquared(camera.position));
    lampBulbs.push(...lamps.slice(0, 3));

    // gizmo hover state
    registry.gizmoActive = !!(tc.current && (tc.current.axis || tc.current.dragging));

    // carrying an existing object
    if (s.carryingId) {
      const root = registry.placed.get(s.carryingId);
      const obj = s.objects.find((o) => o.id === s.carryingId);
      ghost.current.visible = false;
      if (!root || !obj) return;
      const pose = aim.active ? solvePose(obj.kind, s.placeRotation) : null;
      if (pose) {
        root.position.copy(pose.position);
        root.quaternion.copy(pose.quaternion);
        root.visible = true;
      }
      if (input.pressed && !input.claimed && pose) {
        input.claimed = true;
        const before = carryStart.current;
        const after: PlacedObject = {
          ...obj,
          position: pose.position.toArray() as [number, number, number],
          quaternion: pose.quaternion.toArray() as [number, number, number, number],
        };
        s.set({ carryingId: null, objects: s.objects.map((o) => (o.id === obj.id ? after : o)) });
        if (before)
          history.push({
            label: `Move ${CATALOGUE[obj.kind].name}`,
            undo: () => updateObject(obj.id, before, false),
            redo: () => updateObject(obj.id, after, false),
          });
        audio.tick('place');
      }
      return;
    }

    // ghost preview
    if (s.tool === 'place' && aim.active) {
      const pose = solvePose(s.placeKind, s.placeRotation);
      ghost.current.visible = !!pose;
      if (pose) {
        ghost.current.position.copy(pose.position);
        ghost.current.quaternion.copy(pose.quaternion);
        if (input.pressed && !input.claimed) {
          input.claimed = true;
          addObject({
            id: newId(),
            kind: s.placeKind,
            variant: s.placeVariant,
            position: pose.position.toArray() as [number, number, number],
            quaternion: pose.quaternion.toArray() as [number, number, number, number],
            scale: 1,
          });
          audio.tick('place');
          // next one gets a fresh variation
          const v = CATALOGUE[s.placeKind].variants;
          if (v > 1) s.set({ placeVariant: (s.placeVariant + 1) % v });
        }
      }
    } else {
      ghost.current.visible = false;
    }

    // move tool: pick up / select
    if (s.tool === 'move' && input.pressed && !input.claimed) {
      input.claimed = true;
      if (aim.placedId) {
        s.set({ selectedId: aim.placedId, carryingId: aim.placedId, placeRotation: 0 });
        audio.tick('select');
      } else if (s.selectedId) {
        s.set({ selectedId: null });
      }
    }
    void tmp;
  }, -1);

  const selectedObj = selectedId ? registry.placed.get(selectedId) : undefined;
  const showGizmo = !!selectedObj && !locked && !carryingId && tool !== 'place';

  return (
    <>
      {objects.map((o) => (
        <PlacedItem key={o.id} obj={o} />
      ))}
      <group ref={ghost} visible={false}>
        {tool === 'place' && <DecorModel key={`${placeKind}-${placeVariant}`} kind={placeKind} variant={placeVariant} ghost />}
      </group>
      {showGizmo && (
        <TransformControls
          ref={tc}
          object={selectedObj}
          mode={gizmoMode}
          size={0.7}
          rotationSnap={THREE.MathUtils.degToRad(15)}
          translationSnap={0.01}
          scaleSnap={0.05}
          onMouseDown={() => {
            gizmoBefore.current = getState().objects.find((o) => o.id === selectedId) ?? null;
          }}
          onObjectChange={() => {
            const g = selectedObj!;
            if (gizmoMode === 'scale') {
              const k = THREE.MathUtils.clamp((g.scale.x + g.scale.y + g.scale.z) / 3, 0.4, 2.5);
              g.scale.setScalar(k);
            }
            g.position.y = Math.max(0, g.position.y);
            g.position.x = THREE.MathUtils.clamp(g.position.x, -HALF_W, HALF_W);
            g.position.z = THREE.MathUtils.clamp(g.position.z, -HALF_D, HALF_D);
          }}
          onMouseUp={() => {
            const g = selectedObj!;
            const before = gizmoBefore.current;
            if (!before) return;
            const after: PlacedObject = {
              ...before,
              position: g.position.toArray() as [number, number, number],
              quaternion: g.quaternion.toArray() as [number, number, number, number],
              scale: g.scale.x,
            };
            getState().set({ objects: getState().objects.map((o) => (o.id === before.id ? after : o)) });
            history.push({
              label: `Adjust ${CATALOGUE[before.kind].name}`,
              undo: () => updateObject(before.id, before, false),
              redo: () => updateObject(before.id, after, false),
            });
          }}
        />
      )}
    </>
  );
}

/** Put a carried object back where it was picked up. */
export function cancelCarry() {
  const s = getState();
  if (!s.carryingId) return;
  const o = s.objects.find((x) => x.id === s.carryingId);
  const root = registry.placed.get(s.carryingId);
  if (o && root) {
    root.position.set(...o.position);
    root.quaternion.set(...o.quaternion);
  }
  s.set({ carryingId: null });
}

/** Rotate an object 15° about its mounting axis. */
export function rotateObject(id: string, dir: 1 | -1) {
  const o = getState().objects.find((x) => x.id === id);
  if (!o) return;
  const q = new THREE.Quaternion(...o.quaternion);
  const axis = CATALOGUE[o.kind].mount === 'wall' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(axis, dir * THREE.MathUtils.degToRad(15)));
  updateObject(id, { quaternion: q.toArray() as [number, number, number, number] }, true, 'Rotate');
}

export function duplicateObject(id: string) {
  const o = getState().objects.find((x) => x.id === id);
  if (!o) return;
  // offset along the object's own right-hand axis so wall pieces stay on the wall
  const off = new THREE.Vector3(0.35 * o.scale, 0, 0).applyQuaternion(new THREE.Quaternion(...o.quaternion));
  const copy: PlacedObject = {
    ...o,
    id: newId(),
    position: [o.position[0] + off.x, o.position[1] + (CATALOGUE[o.kind].mount === 'wall' ? off.y : 0), o.position[2] + off.z],
  };
  addObject(copy);
  getState().set({ selectedId: copy.id });
}
