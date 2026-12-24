import { useEffect, useRef } from 'react';
import { assets } from '../lib/assets';
import { finishParams, type FinishKind, type TextureKind } from '../lib/palette';
import { reliefOf } from '../lib/paint';
import { getTile } from '../lib/textures';

/** Light on the ball: a tall window to the left, soft fill from above and a little bounce from the table. */
const unit = (x: number, y: number, z: number) => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l] as const;
};
const KEY = unit(-0.62, 0.62, 0.62);
const SIDE = unit(KEY[2], 0, -KEY[0]);
const UP = [KEY[1] * SIDE[2] - KEY[2] * SIDE[1], KEY[2] * SIDE[0] - KEY[0] * SIDE[2], KEY[0] * SIDE[1] - KEY[1] * SIDE[0]] as const;
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : Math.pow((i / 255 + 0.055) / 1.055, 2.4)));
const toByte = (v: number) => {
  const x = v / (1 + v * 0.12); // roll off the brightest parts
  return 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(Math.min(1, x), 1 / 2.4) - 0.055);
};
const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Brightness of the studio in a direction, blurred by how rough the surface is. */
function studio(x: number, y: number, z: number, rough: number) {
  const f = x * KEY[0] + y * KEY[1] + z * KEY[2];
  let v = 0.3 + 0.35 * step(-0.6, 0.9, y);
  if (f > 0.02) {
    const u = (x * SIDE[0] + y * SIDE[1] + z * SIDE[2]) / f;
    const w = (x * UP[0] + y * UP[1] + z * UP[2]) / f;
    const b = 0.03 + rough * 1.1;
    const box = (1 - step(0.34 - b, 0.34 + b, Math.abs(u))) * (1 - step(0.5 - b, 0.5 + b, Math.abs(w)));
    const bars = 1 - (1 - step(0.012, 0.03 + rough * 0.4, Math.abs(u))) * 0.75 * Math.max(0, 1 - rough * 5);
    v += (box * bars * 7) / (1 + rough * rough * 26);
  }
  return v;
}

const pixels = new WeakMap<object, ImageData>();
function read(image: CanvasImageSource & { width: number; height: number }): ImageData {
  let d = pixels.get(image);
  if (!d) {
    const c = document.createElement('canvas');
    c.width = Math.min(512, image.width);
    c.height = Math.min(512, image.height);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, c.width, c.height);
    d = ctx.getImageData(0, 0, c.width, c.height);
    pixels.set(image, d);
  }
  return d;
}

interface Relief {
  data: Uint8ClampedArray;
  W: number;
  H: number;
  w: number;
  h: number;
  depth: number;
  hollow: number;
}
/** The relief map of a texture, ready to read point by point. */
function reliefData(texture: TextureKind, color: string): Relief | null {
  const r = reliefOf(texture, color);
  const image = r && (assets.maps.get(r.map)?.image as (CanvasImageSource & { width: number; height: number }) | undefined);
  if (!r || !image) return null;
  const d = read(image);
  return { data: d.data, W: d.width, H: d.height, w: r.w, h: r.h, depth: r.depth, hollow: r.hollow };
}

const GLOSS: Partial<Record<TextureKind, number>> = { zellige: 0.16, metal: 0.4, checker: 0.25, terrazzo: 0.3, travertine: 0.45, concrete: 0.5, oak: 0.5, herringbone: 0.5 };

/** A flat sample `span` metres across, lit from the top left so its relief can be seen. */
export function drawSample(ctx: CanvasRenderingContext2D, color: string, texture: TextureKind, span: number) {
  const S = ctx.canvas.width;
  const ppm = S / span;
  const tile = getTile(texture, color, Math.min(560, ppm));
  const k = Math.min(1, 560 / ppm);
  ctx.save();
  ctx.scale(1 / k, 1 / k);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
  ctx.fillRect(0, 0, S * k, S * k);
  ctx.restore();
  const N = reliefData(texture, color);
  if (!N) return;
  const img = ctx.getImageData(0, 0, S, S);
  const D = img.data;
  const gloss = GLOSS[texture];
  for (let y = 0, i = 0; y < S; y++) {
    const row = (Math.floor(((y / ppm / N.h) % 1) * N.H) * N.W) | 0;
    for (let x = 0; x < S; x++, i += 4) {
      const m = (row + Math.floor(((x / ppm / N.w) % 1) * N.W)) * 4;
      const nx = (N.data[m] / 127.5 - 1) * N.depth;
      const ny = (N.data[m + 1] / 127.5 - 1) * N.depth;
      const l = 1 / Math.hypot(nx, ny, 1);
      const light = (0.42 + ((-nx * 0.5 + ny * 0.5 + 0.71) * l) * 0.82) * (1 + (N.data[m + 2] / 255 - 0.5) * N.hollow * 2);
      // glazed and polished samples also catch the window
      const spec = gloss ? Math.pow(Math.max(0, (-nx * 0.32 + ny * 0.32 + 0.89) * l), 60 / gloss) * 0.1 * (1 - gloss) : 0;
      for (let c = 0; c < 3; c++) D[i + c] = toByte(LINEAR[D[i + c]] * light + spec);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Metres of material wrapped once around the ball, so each pattern reads at a sensible size. */
const WRAP: Partial<Record<TextureKind, number>> = { linen: 0.32, sisal: 0.55, metal: 0.6, polka: 0.8, stripes: 1.2, zellige: 0.95, terrazzo: 1, oak: 1.7, herringbone: 1.8, checker: 1.6 };

function drawBall(ctx: CanvasRenderingContext2D, color: string, texture: TextureKind, finish: FinishKind) {
  const S = ctx.canvas.width;
  const R = S * 0.42;
  const cy = S * 0.46;
  const wrap = WRAP[texture] ?? 2.4;
  const ppm = Math.min(520, (S * 2.2) / wrap);
  const tile = getTile(texture, color, ppm);
  const T = tile.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, tile.width, tile.height);
  const N = reliefData(texture, color);
  const { roughness, metalness } = finishParams(finish);
  const metal = metalness > 0.5;
  const out = ctx.createImageData(S, S);
  const D = out.data;
  const wrapPx = wrap * ppm;
  for (let py = 0, i = 0; py < S; py++) {
    for (let px = 0; px < S; px++, i += 4) {
      const x = (px + 0.5 - S / 2) / R;
      const y = -(py + 0.5 - cy) / R;
      const rr = x * x + y * y;
      if (rr > 1.03) continue;
      const k = rr > 0.9995 ? Math.sqrt(0.9995 / rr) : 1;
      let nx = x * k;
      let ny = y * k;
      let nz = Math.sqrt(1 - nx * nx - ny * ny);
      const u = (Math.atan2(nx, nz) / (Math.PI * 2) + 0.5) * wrapPx;
      const v = (Math.acos(ny) / Math.PI) * wrapPx * 0.5;
      const t = ((Math.floor(v) % T.height) * T.width + (Math.floor(u) % T.width)) * 4;
      let hollow = 0;
      if (N) {
        const mu = Math.floor(((u / ppm / N.w) % 1) * N.W);
        const mv = Math.floor(((v / ppm / N.h) % 1) * N.H);
        const m = (mv * N.W + mu) * 4;
        const bx = (N.data[m] / 127.5 - 1) * N.depth;
        const by = (N.data[m + 1] / 127.5 - 1) * N.depth;
        hollow = (N.data[m + 2] / 255 - 0.5) * N.hollow * 2;
        const l = Math.hypot(nx, nz) || 1;
        // across the ball, then up it
        nx += (bx * nz) / l - (by * nx * ny) / l;
        nz += (-bx * nx) / l - (by * nz * ny) / l;
        ny += by * l;
        const q = 1 / Math.hypot(nx, ny, nz);
        nx *= q;
        ny *= q;
        nz *= q;
      }
      const f = nx * KEY[0] + ny * KEY[1] + nz * KEY[2];
      const light = (Math.pow(Math.max(0, (f + 0.2) / 1.2), 1.25) * 0.98 + 0.2 + 0.13 * ny) * (1 + hollow);
      const face = Math.max(0, nz);
      const rx = 2 * face * nx;
      const ry = 2 * face * ny;
      const rz = 2 * face * nz - 1;
      const env = studio(rx, ry, rz, roughness);
      const rim = Math.pow(1 - face, 5);
      const edge = Math.min(1, Math.max(0, (1.012 - Math.sqrt(rr)) * R * 0.9));
      for (let c = 0; c < 3; c++) {
        const a = LINEAR[T.data[t + c]];
        const spec = metal ? (a * 1.15 + (1 - a) * rim) * env * 1.05 : (0.04 + 0.96 * rim * (1 - roughness * 0.85)) * env * (1 - roughness * 0.45);
        D[i + c] = toByte(metal ? spec : a * light + spec);
      }
      D[i + 3] = 255 * edge;
    }
  }
  ctx.clearRect(0, 0, S, S);
  ctx.putImageData(out, 0, 0);
  // the ball rests on a table: a wide soft shadow and a small dark one where it touches
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  for (const [w, h, a, dx] of [
    [1.05, 0.2, 0.2, 0.16],
    [0.5, 0.09, 0.42, 0.03],
  ]) {
    ctx.save();
    ctx.translate(S / 2 + R * dx, cy + R * 0.985);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, `rgba(20,18,16,${a})`);
    g.addColorStop(1, 'rgba(20,18,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
  }
  ctx.restore();
}

/** A lit ball in the chosen colour, texture and finish, with the relief the walls will have. */
export function MaterialBall({ color, texture, finish }: { color: string; texture: TextureKind; finish: FinishKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => drawBall(ref.current!.getContext('2d')!, color, texture, finish));
    return () => cancelAnimationFrame(id);
  }, [color, texture, finish]);
  return <canvas ref={ref} width={208} height={208} className="ball" role="img" aria-label="Preview of the material" />;
}
