import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LITE } from '../lib/device';
import { daylight } from '../lib/daylight';
import { useAtelier } from '../store/useAtelierStore';
import { HALF_D, WINDOW } from './layout';

const vert = /* glsl */ `
attribute vec4 params; // u, v, t, phase
uniform vec3 origin;
uniform vec3 right;
uniform vec3 up;
uniform vec3 dirIn;
uniform float len;
uniform float time;
uniform float size;
varying float vAlpha;
void main() {
  float t = fract(params.z + time * 0.004 * (0.5 + params.w));
  vec3 p = origin + params.x * right + params.y * up + dirIn * (t * len);
  p += vec3(sin(time * 0.3 + params.w * 6.28), sin(time * 0.21 + params.w * 9.0), cos(time * 0.27 + params.w * 4.0)) * 0.06;
  float inside = step(0.02, p.y) * step(p.z, 3.9) * step(-3.95, p.z) * step(abs(p.x), 3.45);
  vAlpha = inside * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.7, t) * (0.35 + 0.65 * fract(params.w * 13.7));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = size * (0.6 + params.w) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform vec3 color;
uniform float intensity;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(color * intensity * a * vAlpha, 1.0);
}`;

export function DustMotes() {
  const quality = useAtelier((s) => s.quality);
  const count = quality === 'low' ? 140 : LITE ? 260 : quality === 'balanced' ? 500 : 900;
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      p[i * 4] = Math.random();
      p[i * 4 + 1] = Math.random();
      p[i * 4 + 2] = Math.random();
      p[i * 4 + 3] = Math.random();
    }
    g.setAttribute('params', new THREE.BufferAttribute(p, 4));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 12);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        origin: { value: new THREE.Vector3(WINDOW.x0, WINDOW.y0, -HALF_D - 0.1) },
        right: { value: new THREE.Vector3(WINDOW.x1 - WINDOW.x0, 0, 0) },
        up: { value: new THREE.Vector3(0, WINDOW.y1 - WINDOW.y0, 0) },
        dirIn: { value: new THREE.Vector3(0, -0.5, 1).normalize() },
        len: { value: 6 },
        time: { value: 0 },
        size: { value: 9 },
        color: { value: new THREE.Color('#fff1dc') },
        intensity: { value: 1 },
      },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo: g, mat: m };
  }, [count]);

  useFrame((_, dt) => {
    const u = mat.uniforms;
    u.time.value += Math.min(dt, 0.05) * 10;
    u.dirIn.value.copy(daylight.sunDir).negate();
    const down = Math.max(0.12, -u.dirIn.value.y);
    u.len.value = Math.min(9, WINDOW.y1 / down + 0.5);
    u.color.value.copy(daylight.sunColor);
    u.intensity.value = 0.1 * daylight.dust * (daylight.sunIntensity / 6);
  });

  return <points geometry={geo} material={mat} frustumCulled={false} raycast={() => null} />;
}
