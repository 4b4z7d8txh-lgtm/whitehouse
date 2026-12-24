import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildPaintable, type Part } from '../lib/geometry';
import { createSurface, type SurfaceSpec } from '../lib/paint';
import { registry } from '../systems/registry';

interface Props {
  spec: SurfaceSpec;
  build: () => Part[];
  position?: [number, number, number];
  rotation?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/** A mesh whose albedo is a live, paintable canvas. */
export function Paintable({ spec, build, position, rotation, castShadow = true, receiveShadow = true }: Props) {
  const pg = useMemo(() => buildPaintable(build()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const surface = useMemo(() => createSurface(spec, pg), [pg]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = useRef<THREE.Mesh>(null!);
  useLayoutEffect(() => {
    const m = ref.current;
    m.userData.surfaceId = spec.id;
    surface.mesh = m;
    registry.paintables.add(m);
    return () => {
      registry.paintables.delete(m);
    };
  }, [surface, spec.id]);
  return (
    <mesh
      ref={ref}
      geometry={pg.geometry}
      material={surface.material}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {pg.trim && <mesh geometry={pg.trim} material={surface.material} receiveShadow={receiveShadow} raycast={() => null} />}
    </mesh>
  );
}
