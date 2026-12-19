import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { input } from '../controls/input';
import { surfaces } from '../lib/paint';
import { CATALOGUE } from '../scene/Catalogue';
import { getState, PAINT_TOOLS, STROKE_TOOLS, useAtelier } from '../store/useAtelierStore';
import { aimTargets, placedIdOf, registry, surfaceIdOf } from './registry';

/** The current thing the viewer is aiming at, refreshed every frame. */
export const aim = {
  active: false,
  hit: null as THREE.Intersection | null,
  surfaceId: null as string | null,
  placedId: null as string | null,
  point: new THREE.Vector3(),
  normal: new THREE.Vector3(),
};

const raycaster = new THREE.Raycaster();
raycaster.far = 30;
const center = new THREE.Vector2(0, 0);
const nm = new THREE.Matrix3();
const edgeCache = new WeakMap<THREE.Mesh, THREE.LineSegments>();
const edgeMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });

function edgesFor(mesh: THREE.Mesh) {
  let l = edgeCache.get(mesh);
  if (!l) {
    l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 40), edgeMat);
    l.raycast = () => {};
    l.renderOrder = 5;
    edgeCache.set(mesh, l);
  }
  return l;
}

export function canAim() {
  const s = getState();
  return s.phase === 'studio' && s.mode !== 'walk' && !s.modal && !s.focus && (s.locked || s.lockUnavailable) && !s.exporting;
}

/** Aims, outlines the hovered surface, and draws the brush cursor. */
export function Interaction() {
  const { camera } = useThree();
  const tool = useAtelier((s) => s.tool);
  const ring = useMemo(() => {
    const g = new THREE.Group();
    const circle = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 64),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    );
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.05, 16),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
    );
    const rectShape = new THREE.Shape();
    rectShape.moveTo(-1, -0.45);
    rectShape.lineTo(1, -0.45);
    rectShape.lineTo(1, 0.45);
    rectShape.lineTo(-1, 0.45);
    rectShape.lineTo(-1, -0.45);
    const hole = new THREE.Path();
    hole.moveTo(-0.95, -0.4);
    hole.lineTo(-0.95, 0.4);
    hole.lineTo(0.95, 0.4);
    hole.lineTo(0.95, -0.4);
    hole.lineTo(-0.95, -0.4);
    rectShape.holes.push(hole);
    const rect = new THREE.Mesh(new THREE.ShapeGeometry(rectShape), circle.material);
    circle.renderOrder = rect.renderOrder = dot.renderOrder = 6;
    g.add(circle, rect, dot);
    g.userData = { circle, rect, dot };
    g.visible = false;
    g.traverse((o) => (o.raycast = () => {}));
    return g;
  }, []);
  const { scene } = useThree();

  useEffect(() => {
    scene.add(ring);
    registry.overlays.add(ring);
    return () => {
      scene.remove(ring);
      registry.overlays.delete(ring);
    };
  }, [scene, ring]);

  const outlined = useMemo(() => ({ mesh: null as THREE.Mesh | null, line: null as THREE.LineSegments | null, box: new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#ffffff')) }), []);
  useEffect(() => {
    const b = outlined.box;
    (b.material as THREE.LineBasicMaterial).transparent = true;
    (b.material as THREE.LineBasicMaterial).opacity = 0.4;
    (b.material as THREE.LineBasicMaterial).toneMapped = false;
    b.visible = false;
    b.raycast = () => {};
    scene.add(b);
    registry.overlays.add(b);
    return () => {
      scene.remove(b);
      registry.overlays.delete(b);
    };
  }, [scene, outlined]);

  const up = useMemo(() => new THREE.Vector3(), []);
  const tmpQ = useMemo(() => new THREE.Quaternion(), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const xAxis = useMemo(() => new THREE.Vector3(), []);
  const yAxis = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const s = getState();
    aim.active = canAim();
    aim.hit = null;
    aim.surfaceId = null;
    aim.placedId = null;
    if (aim.active) {
      raycaster.setFromCamera(s.locked || !input.pointer ? center : input.pointer, camera);
      const hits = raycaster.intersectObjects(aimTargets(), true);
      const carrying = s.carryingId;
      const hit = hits.find((h) => !carrying || placedIdOf(h.object) !== carrying) ?? null;
      if (hit && hit.face) {
        aim.hit = hit;
        aim.point.copy(hit.point);
        nm.getNormalMatrix(hit.object.matrixWorld);
        aim.normal.copy(hit.face.normal).applyMatrix3(nm).normalize();
        if (aim.normal.dot(raycaster.ray.direction) > 0) aim.normal.negate();
        aim.placedId = placedIdOf(hit.object);
        aim.surfaceId = aim.placedId ? null : surfaceIdOf(hit.object);
      }
    }

    // hover label
    let label: string | null = null;
    if (aim.placedId) {
      const o = s.objects.find((x) => x.id === aim.placedId);
      label = o ? CATALOGUE[o.kind].name : null;
    } else if (aim.surfaceId) label = surfaces.get(aim.surfaceId)?.label ?? null;
    if (s.mode === 'furnish' && !aim.placedId) label = s.tool === 'place' && label ? `Place on ${label}` : null;
    if (label !== s.hoverLabel) s.set({ hoverLabel: label });

    // outline
    const paintMode = s.mode === 'paint' && PAINT_TOOLS.includes(s.tool);
    const chosen = s.tool === 'surface' && s.selectedSurface ? surfaces.get(s.selectedSurface)?.mesh ?? null : null;
    const wantMesh = chosen ?? (paintMode && aim.surfaceId ? surfaces.get(aim.surfaceId)?.mesh ?? null : null);
    if (wantMesh !== outlined.mesh) {
      if (outlined.mesh && outlined.line) outlined.mesh.remove(outlined.line);
      outlined.mesh = wantMesh;
      outlined.line = null;
      if (wantMesh) {
        outlined.line = edgesFor(wantMesh);
        wantMesh.add(outlined.line);
        registry.overlays.add(outlined.line);
      }
    }
    if (outlined.line) outlined.line.visible = !s.exporting;
    const showBox = s.mode === 'furnish' && s.tool === 'move' && aim.placedId && !s.carryingId && !s.exporting;
    outlined.box.visible = !!showBox;
    if (showBox) {
      const root = registry.placed.get(aim.placedId!);
      if (root) outlined.box.box.setFromObject(root).expandByScalar(0.02);
    }

    // brush cursor
    const showRing = !!(s.mode === 'paint' && STROKE_TOOLS.includes(s.tool) && aim.surfaceId && !s.exporting);
    ring.visible = showRing;
    if (showRing) {
      const r = s.brushSize;
      const { circle, rect, dot } = ring.userData as Record<string, THREE.Mesh>;
      const isRect = s.tool === 'roller' || s.tool === 'texture';
      circle.visible = !isRect;
      rect.visible = isRect;
      dot.visible = !isRect;
      ring.position.copy(aim.point).addScaledVector(aim.normal, 0.004);
      // orient: z = normal, x = horizontal across the surface
      up.set(0, 1, 0);
      if (Math.abs(aim.normal.y) > 0.9) up.set(-Math.sin(camera.rotation.y), 0, -Math.cos(camera.rotation.y));
      xAxis.crossVectors(up, aim.normal).normalize();
      yAxis.crossVectors(aim.normal, xAxis).normalize();
      m4.makeBasis(xAxis, yAxis, aim.normal);
      tmpQ.setFromRotationMatrix(m4);
      ring.quaternion.copy(tmpQ);
      ring.scale.setScalar(r);
      const pressed = input.primary ? 0.92 : 1;
      ring.scale.multiplyScalar(pressed);
    }
  }, -3);

  // clear input edges once every system had its turn
  useFrame(() => {
    input.pressed = false;
    input.released = false;
  }, 0);

  void tool;
  return null;
}
