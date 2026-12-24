import { memo, useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { input, rig } from '../controls/input';
import { audio } from '../lib/audio';
import { history } from '../lib/history';
import { LITE } from '../lib/device';
import { CATALOGUE, DecorModel, sizeOf } from '../scene/Catalogue';
import { hideInReflection, roomIndex, setLamps } from '../lib/roomlight';
import { BOUNDS, CEIL, LEVEL_H, faceInward, levelOf, nearestFace, roomAt } from '../scene/plan';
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
  // undo and redo hand back whole pieces: those replace, so a piece without a colour of its own gets that back too
  const after = patch.id ? (patch as PlacedObject) : { ...before, ...patch };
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
function solvePose(kind: PlacedObject['kind'], variant: number, rotationDeg: number) {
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
  if (item.mount === 'ceiling') {
    if (n.y > -0.7) return null;
    const yaw = Math.round(Math.atan2(rig.position.x - p.x, rig.position.z - p.z) / (Math.PI / 12)) * (Math.PI / 12) + rot;
    return { position: p, quaternion: new THREE.Quaternion().setFromAxisAngle(Y, yaw) };
  }
  if (n.y < 0.7) return null;
  // floor: face the viewer, snapped to 15°, or back up against a nearby wall
  const level = levelOf(p.y + 0.3);
  const onFloor = Math.abs(p.y - level * LEVEL_H) < 0.05;
  let yaw = Math.atan2(rig.position.x - p.x, rig.position.z - p.z);
  const [, , d] = sizeOf(kind, variant);
  const near = onFloor ? nearestFace(p.x, p.z, level) : null;
  const reach = item.against ? d / 2 + 0.45 : 0.6;
  if (near && near.dist < reach) {
    const [ix, iz] = faceInward(near.face);
    yaw = Math.atan2(ix, iz);
    if (item.against && rotationDeg === 0) {
      // slide back until it touches the wall
      const push = d / 2 + 0.005 - near.dist;
      p.x += ix * push;
      p.z += iz * push;
    }
  }
  const step = Math.PI / 12;
  yaw = Math.round(yaw / step) * step + rot;
  const q = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  return { position: p, quaternion: q };
}

/** Floor area an object blocks for walking, or null. */
function footprint(o: PlacedObject) {
  const item = CATALOGUE[o.kind];
  if (!item || item.mount !== 'floor' || item.walkable) return null;
  const level = levelOf(o.position[1] + 0.3);
  if (Math.abs(o.position[1] - level * LEVEL_H) > 0.05) return null; // sitting on furniture
  const [w, h, d] = sizeOf(o.kind, o.variant);
  if (h < 0.3) return null;
  const yaw = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(...o.quaternion), 'YXZ').y;
  const c = Math.abs(Math.cos(yaw));
  const sn = Math.abs(Math.sin(yaw));
  // a little smaller than the real thing so you can get close
  const hx = ((w * c + d * sn) / 2) * o.scale * 0.85;
  const hz = ((w * sn + d * c) / 2) * o.scale * 0.85;
  return { x0: o.position[0] - hx, x1: o.position[0] + hx, z0: o.position[2] - hz, z1: o.position[2] + hz, level };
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
    const f = footprint(obj);
    if (f) registry.dynamicColliders.set(obj.id, f);
    else registry.dynamicColliders.delete(obj.id);
    return () => {
      registry.dynamicColliders.delete(obj.id);
    };
  }, [obj]);
  useLayoutEffect(() => {
    // phones: furniture receives shadows but does not cast them
    if (!LITE) return;
    ref.current.traverse((o) => (o.castShadow = false));
  });
  return (
    <group ref={ref} position={obj.position} quaternion={obj.quaternion} scale={obj.scale}>
      <DecorModel kind={obj.kind} variant={obj.variant} color={obj.color} raised={Math.min(Math.abs(obj.position[1]), Math.abs(obj.position[1] - LEVEL_H)) > 0.05} />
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
  const mode = useAtelier((s) => s.mode);
  const touch = useAtelier((s) => s.touch);
  const ghost = useRef<THREE.Group>(null!);
  const carryStart = useRef<PlacedObject | null>(null);
  const tc = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const gizmoBefore = useRef<PlacedObject | null>(null);

  useEffect(() => {
    if (carryingId) carryStart.current = getState().objects.find((o) => o.id === carryingId) ?? null;
  }, [carryingId]);

  // loose furniture, previews and handles stay out of the rooms' stored reflections
  useEffect(() => {
    const hide = () => {
      const off: THREE.Object3D[] = [];
      const drop = (o?: THREE.Object3D | null) => {
        if (!o?.visible) return;
        o.visible = false;
        off.push(o);
      };
      for (const o of getState().objects) if (CATALOGUE[o.kind].mount === 'floor') drop(registry.placed.get(o.id));
      drop(ghost.current);
      drop(tc.current);
      registry.overlays.forEach(drop);
      return () => {
        for (const o of off) o.visible = true;
      };
    };
    hideInReflection.add(hide);
    return () => void hideInReflection.delete(hide);
  }, []);

  // every lamp in the house, for the evening light
  useEffect(() => {
    setLamps(
      objects.flatMap((o) => {
        const item = CATALOGUE[o.kind];
        if (!item.bulb || !item.glow) return [];
        const position = new THREE.Vector3(...item.bulb)
          .multiplyScalar(o.scale)
          .applyQuaternion(new THREE.Quaternion(...o.quaternion))
          .add(new THREE.Vector3(...o.position));
        const { spread, power } = item.glow[Math.min(o.variant, item.glow.length - 1)];
        return [{ position, spread, power, room: roomIndex(roomAt(position.x, position.z, position.y > LEVEL_H ? 1 : 0)?.id ?? '') }];
      }),
    );
  }, [objects]);

  useFrame(() => {
    const s = getState();

    // gizmo hover state
    registry.gizmoActive = !!(tc.current && (tc.current.axis || tc.current.dragging));

    // carrying an existing object
    if (s.carryingId) {
      const root = registry.placed.get(s.carryingId);
      const obj = s.objects.find((o) => o.id === s.carryingId);
      ghost.current.visible = false;
      if (!root || !obj) return;
      const pose = aim.active ? solvePose(obj.kind, obj.variant, s.placeRotation) : null;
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
    if (s.mode === 'furnish' && s.tool === 'place' && aim.active) {
      const pose = solvePose(s.placeKind, s.placeVariant, s.placeRotation);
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
          s.notify(`${CATALOGUE[s.placeKind].name} added`);
        }
      }
    } else {
      ghost.current.visible = false;
    }

    // select tool: the first click selects, a second click on the same piece picks it up
    if (s.mode === 'furnish' && s.tool === 'move' && input.pressed && !input.claimed) {
      input.claimed = true;
      if (aim.placedId) {
        if (s.selectedId === aim.placedId) s.set({ carryingId: aim.placedId, placeRotation: 0 });
        else s.set({ selectedId: aim.placedId });
        audio.tick('select');
      } else if (s.selectedId) {
        s.set({ selectedId: null });
      }
    }
  }, -1);

  const selectedObj = selectedId ? registry.placed.get(selectedId) : undefined;
  // a piece selected in the same moment it was added (a duplicate) registers just after this render
  const [, again] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    if (selectedId && !selectedObj && registry.placed.has(selectedId)) again();
  }, [selectedId, selectedObj]);
  const showGizmo = !!selectedObj && !locked && !carryingId && tool !== 'place' && mode === 'furnish' && !touch;

  return (
    <>
      {objects.map((o) => (
        <PlacedItem key={o.id} obj={o} />
      ))}
      <group ref={ghost} visible={false}>
        {tool === 'place' && mode === 'furnish' && <DecorModel key={`${placeKind}-${placeVariant}`} kind={placeKind} variant={placeVariant} ghost />}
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
            g.position.y = THREE.MathUtils.clamp(g.position.y, 0, LEVEL_H + CEIL);
            g.position.x = THREE.MathUtils.clamp(g.position.x, BOUNDS.x0, BOUNDS.x1);
            g.position.z = THREE.MathUtils.clamp(g.position.z, BOUNDS.z0, BOUNDS.z1);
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
export function rotateObject(id: string, dir: 1 | -1, step = 15) {
  const o = getState().objects.find((x) => x.id === id);
  if (!o) return;
  const q = new THREE.Quaternion(...o.quaternion);
  const axis = CATALOGUE[o.kind].mount === 'wall' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(axis, dir * THREE.MathUtils.degToRad(step)));
  updateObject(id, { quaternion: q.toArray() as [number, number, number, number] }, true, 'Rotate');
}

export function duplicateObject(id: string) {
  const o = getState().objects.find((x) => x.id === id);
  if (!o) return;
  // offset along the object's own right-hand axis so wall pieces stay on the wall
  const off = new THREE.Vector3((sizeOf(o.kind, o.variant)[0] + 0.1) * o.scale, 0, 0).applyQuaternion(new THREE.Quaternion(...o.quaternion));
  const copy: PlacedObject = {
    ...o,
    id: newId(),
    position: [o.position[0] + off.x, o.position[1] + (CATALOGUE[o.kind].mount === 'wall' ? off.y : 0), o.position[2] + off.z],
  };
  addObject(copy);
  getState().set({ selectedId: copy.id });
}
