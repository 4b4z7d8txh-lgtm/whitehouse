import { useMemo } from 'react';
import * as THREE from 'three';
import { roundedBox, type Part } from '../lib/geometry';
import { Paintable } from './Paintable';
import { lampShades } from './Lighting';
import { LAMP, SOFA, TABLE } from './layout';

const oakMat = () => new THREE.MeshStandardMaterial({ color: '#9c7752', roughness: 0.55 });

export function Furniture() {
  return (
    <group>
      <Sofa />
      <Table />
      <FloorLamp />
      <Rug />
      <Vase />
    </group>
  );
}

function Sofa() {
  const legs = useMemo(oakMat, []);
  const build = (): Part[] => [
    { geometry: roundedBox(2.3, 0.2, 0.92, 0.03), position: [0, 0.2, 0] },
    { geometry: roundedBox(0.2, 0.6, 0.92, 0.07), position: [-1.05, 0.4, 0] },
    { geometry: roundedBox(0.2, 0.6, 0.92, 0.07), position: [1.05, 0.4, 0] },
    { geometry: roundedBox(1.9, 0.5, 0.18, 0.06), position: [0, 0.55, -0.36] },
    { geometry: roundedBox(0.94, 0.17, 0.72, 0.07), position: [-0.47, 0.385, 0.08] },
    { geometry: roundedBox(0.94, 0.17, 0.72, 0.07), position: [0.47, 0.385, 0.08] },
    { geometry: roundedBox(0.92, 0.44, 0.2, 0.09), position: [-0.47, 0.67, -0.2], rotation: [-0.14, 0, 0] },
    { geometry: roundedBox(0.92, 0.44, 0.2, 0.09), position: [0.47, 0.67, -0.2], rotation: [-0.14, 0, 0] },
  ];
  return (
    <group position={[SOFA.x, 0, SOFA.z]} rotation={[0, Math.PI / 2, 0]}>
      <Paintable
        spec={{ id: 'sofa', label: 'Linen Sofa', kind: 'linen', color: '#d9cfbd', bump: 'fabric', finish: 'matte', bumpScale: 0.8 }}
        build={build}
      />
      {[
        [-1.05, -0.38],
        [1.05, -0.38],
        [-1.05, 0.38],
        [1.05, 0.38],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.05, z]} material={legs} castShadow>
          <cylinderGeometry args={[0.022, 0.016, 0.1, 12]} />
        </mesh>
      ))}
    </group>
  );
}

function Table() {
  const build = (): Part[] => {
    const parts: Part[] = [{ geometry: roundedBox(0.66, 0.045, 1.2, 0.02, 2), position: [0, TABLE.top - 0.0225, 0] }];
    for (const x of [-0.28, 0.28]) {
      for (const z of [-0.55, 0.55]) {
        parts.push({ geometry: new THREE.BoxGeometry(0.05, TABLE.top - 0.045, 0.05), position: [x, (TABLE.top - 0.045) / 2, z] });
      }
    }
    parts.push({ geometry: new THREE.BoxGeometry(0.56, 0.02, 1.05), position: [0, 0.11, 0] });
    return parts;
  };
  return (
    <Paintable
      spec={{ id: 'table', label: 'Oak Table', kind: 'oak', color: '#b08a62', bump: 'wood', finish: 'satin', bumpScale: 0.5 }}
      build={build}
      position={[TABLE.x, 0, TABLE.z]}
    />
  );
}

function FloorLamp() {
  const shade = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
        color: '#efe7da',
        roughness: 1,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#ffcf94'),
        emissiveIntensity: 0,
      });
    lampShades.add(m);
    return m;
  }, []);
  const build = (): Part[] => [
    { geometry: new THREE.CylinderGeometry(0.16, 0.17, 0.025, 40), position: [0, 0.0125, 0] },
    { geometry: new THREE.CylinderGeometry(0.011, 0.011, 1.42, 12), position: [0, 0.74, 0] },
    { geometry: new THREE.SphereGeometry(0.022, 16, 12), position: [0, 1.46, 0] },
    { geometry: new THREE.CylinderGeometry(0.006, 0.006, 0.26, 8), position: [0, 1.58, 0] },
  ];
  return (
    <group position={[LAMP.x, 0, LAMP.z]}>
      <Paintable
        spec={{ id: 'floor-lamp', label: 'Floor Lamp', kind: 'metal', color: '#3b3732', bump: 'none', finish: 'metallic' }}
        build={build}
      />
      <mesh position={[0, 1.62, 0]} material={shade} raycast={() => null}>
        <cylinderGeometry args={[0.19, 0.25, 0.34, 48, 1, true]} />
      </mesh>
    </group>
  );
}

function Rug() {
  return (
    <Paintable
      spec={{ id: 'rug', label: 'Wool Rug', kind: 'rug', color: '#cdc2ad', bump: 'fabric', finish: 'matte', bumpScale: 1.5 }}
      build={() => [{ geometry: new THREE.BoxGeometry(2.5, 0.012, 3.3) }]}
      position={[-1.65, 0.006, 0.3]}
      castShadow={false}
    />
  );
}

function Vase() {
  const stems = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ color: '#5b4a3a', roughness: 0.8 });
    const geos = [
      [0.0, 0.0, 0.05, 0.55, 0.1, 0.75],
      [0.01, 0.0, -0.08, 0.45, -0.16, 0.6],
      [-0.01, 0.0, 0.0, 0.62, -0.02, 0.85],
    ].map(([x0, z0, x1, y1, x2, y2]) => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x0, 0.1, z0),
        new THREE.Vector3(x1 * 0.5, y1 * 0.6, z0),
        new THREE.Vector3(x1, y1, (x2 as number) * 0.3),
        new THREE.Vector3(x2, y2, (x2 as number) * 0.4),
      ]);
      return new THREE.TubeGeometry(c, 24, 0.004, 5);
    });
    return { mat, geos };
  }, []);
  const build = (): Part[] => {
    const pts = [
      [0, 0],
      [0.055, 0],
      [0.072, 0.015],
      [0.09, 0.07],
      [0.097, 0.13],
      [0.088, 0.19],
      [0.06, 0.245],
      [0.04, 0.28],
      [0.042, 0.31],
      [0.047, 0.32],
      [0.04, 0.322],
      [0.034, 0.29],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    return [{ geometry: new THREE.LatheGeometry(pts, 48) }];
  };
  return (
    <group position={[TABLE.x - 0.05, TABLE.top, TABLE.z + 0.32]}>
      <Paintable
        spec={{ id: 'vase', label: 'Ceramic Vase', kind: 'solid', color: '#a4ab93', bump: 'none', finish: 'gloss' }}
        build={build}
      />
      {stems.geos.map((g, i) => (
        <mesh key={i} geometry={g} material={stems.mat} castShadow raycast={() => null} />
      ))}
    </group>
  );
}
