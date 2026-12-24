import { forwardRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BlendFunction, Effect } from 'postprocessing';
import * as THREE from 'three';

/**
 * The camera: exposure, a photographic tone curve, gentle lens falloff and a
 * trace of grain. The curve runs straight through the mid tones, so a paint
 * colour in good light looks like its swatch, and rolls off softly towards
 * white, so windows and sunlit floors keep their shape.
 */
class GradeEffect extends Effect {
  constructor(exposure: number) {
    super(
      'Grade',
      /* glsl */ `
      uniform float exposure;
      vec3 film(vec3 x) {
        const float P = 1.0, m = 0.2, l = 0.42, c = 1.28;
        const float l0 = (P - m) * l, S0 = m + l0, S1 = m + l0, C2 = P / (P - S1);
        vec3 w0 = 1.0 - smoothstep(vec3(0.0), vec3(m), x), w2 = step(vec3(S0), x), w1 = 1.0 - w0 - w2;
        vec3 toe = m * pow(x / m, vec3(c)), sh = P - (P - S1) * exp(-C2 * (x - S0) / P);
        return toe * w0 + x * w1 + sh * w2;
      }
      float dust(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 q = (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
        vec3 c = max(inputColor.rgb, 0.0) * exposure * (1.0 - 0.22 * dot(q, q));
        float top = max(max(c.r, c.g), max(c.b, 1e-5));
        // part per-channel (natural fading to white), part hue-true
        vec3 t = mix(film(c), c / top * film(vec3(top)).x, 0.4);
        float g = dust(floor(uv * resolution) + fract(time * 7.13) * 61.0) - 0.5;
        outputColor = vec4(t + g * 0.012 * (0.35 + sqrt(max(t.g, 0.0))) * (1.0 - t.g * 0.7), inputColor.a);
      }`,
      { blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['exposure', new THREE.Uniform(exposure)]]) },
    );
  }
}

/** Rooms are far dimmer than the garden, so the camera opens up as you step inside. */
const INSIDE = 1.72;
const OUTSIDE = 0.95;

export const Grade = forwardRef<Effect>(function Grade(_, ref) {
  const effect = useMemo(() => new GradeEffect(INSIDE), []);
  useFrame(({ camera }) => {
    const out = Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)) - 4.6;
    const k = Math.min(1, Math.max(0, out / 1.1));
    effect.uniforms.get('exposure')!.value = INSIDE + (OUTSIDE - INSIDE) * k * k * (3 - 2 * k);
  });
  return <primitive ref={ref} object={effect} dispose={null} />;
});
