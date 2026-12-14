import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { FirstPersonControls } from '../controls/FirstPersonControls';
import { LITE } from '../lib/device';
import { Interaction } from '../systems/Interaction';
import { PaintingSystem } from '../systems/PaintingSystem';
import { PlacementSystem } from '../systems/PlacementSystem';
import { registry } from '../systems/registry';
import { useAtelier } from '../store/useAtelierStore';
import { DustMotes } from './DustMotes';
import { Furniture } from './Furniture';
import { Lighting } from './Lighting';
import { Room } from './Room';

export function Scene() {
  return (
    <>
      <Lighting />
      <Room />
      <Furniture />
      <DustMotes />
      <FirstPersonControls />
      <Interaction />
      <PaintingSystem />
      <PlacementSystem />
      <Effects />
      <Capture />
      <Ready />
    </>
  );
}

function Effects() {
  const quality = useAtelier((s) => s.quality);
  // Phones: keep multisampling fixed (changing it rebuilds the whole effect
  // chain) and step up gently — ambient occlusion only from High, at half size.
  const aoQ = LITE
    ? quality === 'ultra'
      ? 'low'
      : 'performance'
    : quality === 'balanced'
      ? 'performance'
      : quality === 'high'
        ? 'medium'
        : 'high';
  // phones never multisample (sharpness comes from resolution instead), so
  // changing quality there never rebuilds the effect chain
  const samples = LITE || quality === 'low' ? 0 : quality === 'balanced' ? 4 : 8;
  const ao = quality !== 'low' && !(LITE && quality === 'balanced');
  return (
    <EffectComposer multisampling={samples} enableNormalPass={false}>
      <N8AO
        enabled={ao}
        halfRes={quality === 'balanced' || LITE}
        quality={aoQ}
        aoRadius={0.7}
        distanceFalloff={0.6}
        intensity={2.2}
        color="#2a2018"
      />
      <Bloom mipmapBlur intensity={0.28} luminanceThreshold={1.0} luminanceSmoothing={0.35} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.32} darkness={0.38} />
      <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.12} />
    </EffectComposer>
  );
}

// ---------------------------------------------------------------- capture

interface CaptureJob {
  width: number;
  type: 'image/png' | 'image/jpeg';
  resolve: (b: Blob | null) => void;
  frames: number;
  dpr?: number;
}

let job: CaptureJob | null = null;

/** Capture the current first-person view. `width` is the output pixel width. */
export function captureView(width: number, type: CaptureJob['type'] = 'image/png'): Promise<Blob | null> {
  return new Promise((resolve) => {
    job = { width, type, resolve, frames: 0 };
  });
}

function Capture() {
  const { gl, setDpr, size, viewport } = useThree();
  const restore = useRef<number | null>(null);
  useFrame(() => {
    const j = job;
    if (!j) return;
    if (j.frames === 0) {
      useAtelier.getState().set({ exporting: true });
      for (const o of registry.overlays) o.visible = false;
      const want = j.width / size.width;
      if (want > viewport.dpr + 0.01) {
        restore.current = viewport.dpr;
        setDpr(Math.min(want, 4));
      }
    }
    j.frames++;
    if (j.frames < 4) return;
    // copy the drawing buffer synchronously, right after this frame's render
    const src = gl.domElement;
    const h = Math.round((src.height / src.width) * j.width);
    const out = document.createElement('canvas');
    out.width = j.width;
    out.height = h;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, out.width, out.height);
    job = null;
    if (restore.current !== null) {
      setDpr(restore.current);
      restore.current = null;
    }
    useAtelier.getState().set({ exporting: false });
    out.toBlob((b) => j.resolve(b), j.type, 0.9);
  }, 2);
  return null;
}

/** Flags the scene as ready once the first frames have rendered. */
function Ready() {
  const n = useRef(0);
  useFrame(() => {
    if (n.current < 3) {
      n.current++;
      if (n.current === 3) useAtelier.getState().set({ ready: true });
    }
  }, 3);
  useEffect(() => () => void 0, []);
  return null;
}
