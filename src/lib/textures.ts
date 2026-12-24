/**
 * Surface patterns. Photographic tiles are tinted here to any chosen colour;
 * stripes and dots, and the stand-in for any photograph that is missing, are
 * drawn with the 2D canvas API.
 *
 * Tiles are made at a known real-world size (metres) and a pixel density
 * (pixels per metre), so a pattern always appears at a believable scale on
 * whatever surface it is applied to.
 */
import type { TextureKind } from './palette';

// ---------------------------------------------------------------- colour utils

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

/** Lighten (t>0) or darken (t<0). */
export function shade(hex: string, t: number): string {
  return t >= 0 ? mix(hex, '#ffffff', t) : mix(hex, '#000000', -t);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------------------------------------------------------------- randomness

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------------------------------------------------------------- canvas utils

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  return c.getContext('2d', { willReadFrequently: false })!;
}

/** Draw `fn` at (x,y) and at wrapped positions so the tile stays seamless. */
function wrap(W: number, H: number, x: number, y: number, r: number, fn: (x: number, y: number) => void) {
  for (const dx of [-W, 0, W]) {
    for (const dy of [-H, 0, H]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || px - r > W || py + r < 0 || py - r > H) continue;
      fn(px, py);
    }
  }
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Per-pixel grain, amplitude in 0..255 units. */
function speckle(ctx: CanvasRenderingContext2D, W: number, H: number, amp: number, seed: number) {
  const r = rng(seed);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amp;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function cloudy(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  color: string,
  count: number,
  rMin: number,
  rMax: number,
  amount: number,
  alpha: number,
  seed: number,
) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = rMin + r() * (rMax - rMin);
    const tone = shade(color, (r() - 0.5) * 2 * amount);
    wrap(W, H, x, y, rad, (px, py) => blob(ctx, px, py, rad, tone, alpha * (0.4 + r() * 0.6)));
  }
}

// ---------------------------------------------------------------- tiles

/** Real-world repeat size of each tile, in metres. */
const TILE_M: Record<TextureKind, [number, number]> = {
  solid: [0.9, 0.9],
  limewash: [1.6, 1.6],
  plaster: [1.4, 1.4],
  linen: [0.36, 0.36],
  stripes: [0.32, 0.32],
  polka: [0.16, 0.16],
  herringbone: [2.24, 2.24],
  oak: [2.28, 4.8],
  travertine: [1.2, 0.6],
  zellige: [0.6, 0.6],
  metal: [0.6, 0.6],
  concrete: [1.6, 1.6],
  terrazzo: [0.6, 0.6],
  checker: [0.8, 0.8],
  sisal: [0.12, 0.12],
};

/** The same for photographic tiles. */
const PHOTO_M: Partial<Record<TextureKind | 'wood', [number, number]>> = {
  limewash: [3.2, 3.2],
  plaster: [2.8, 2.8],
  linen: [0.96, 0.96],
  herringbone: [2.24, 2.24],
  oak: [2.28, 4.8],
  travertine: [2.4, 2.4],
  zellige: [1.2, 1.2],
  metal: [0.6, 0.6],
  concrete: [3.2, 3.2],
  terrazzo: [1.6, 1.6],
  checker: [1.6, 1.6],
  sisal: [0.48, 0.48],
  wood: [0.5, 1],
};
const photos = new Map<string, CanvasImageSource>();
export const setPhoto = (name: string, img: CanvasImageSource) => void photos.set(name, img);
export const hasPhoto = (kind: string) => photos.has(kind);
export const tileSize = (kind: TextureKind): [number, number] => (photos.has(kind) && PHOTO_M[kind]) || TILE_M[kind];

const TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i <= 10.31475 ? i / 255 / 12.92 : Math.pow((i / 255 + 0.055) / 1.055, 2.4)));
const TO_SRGB = Uint8Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
});
/** A photographic tile holds, for each point, how much lighter or darker it is than average (0.5 is average). */
const dye = (hex: string) => hexToRgb(hex).map((c) => Uint8Array.from({ length: 256 }, (_, v) => TO_SRGB[Math.min(4096, Math.round(TO_LINEAR[c] * TO_LINEAR[v] * 2 * 4096))]));

/** The second colour of the marble checker. */
const other = (color: string) => (luminance(color) > 0.5 ? mix(color, '#3a3633', 0.72) : mix(color, '#f2efe9', 0.75));

function photoTile(ctx: CanvasRenderingContext2D, kind: string, color: string | null, W: number, H: number) {
  ctx.imageSmoothingQuality = 'high';
  if (kind === 'terrazzo' && color) {
    // stone chips over the chosen colour
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(photos.get(kind)!, 0, 0, W, H);
    return;
  }
  ctx.drawImage(photos.get(kind)!, 0, 0, W, H);
  if (!color) return;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const [r, g, b] = dye(color);
  const [r2, g2, b2] = kind === 'checker' ? dye(other(color)) : [r, g, b];
  const s = W / 4;
  for (let y = 0, i = 0; y < H; y++) {
    const row = Math.floor(y / s);
    for (let x = 0; x < W; x++, i += 4) {
      const second = kind === 'checker' && (row + Math.floor(x / s)) % 2 === 1;
      d[i] = (second ? r2 : r)[d[i]];
      d[i + 1] = (second ? g2 : g)[d[i + 1]];
      d[i + 2] = (second ? b2 : b)[d[i + 2]];
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const tileCache = new Map<string, HTMLCanvasElement>();

/** The untinted tile at a given density (used to add back detail finer than a painted surface can hold). */
export function plainTile(kind: TextureKind, ppm: number): HTMLCanvasElement {
  const [mw, mh] = tileSize(kind);
  const c = makeCanvas(mw * ppm, mh * ppm);
  photoTile(ctx2d(c), kind, null, c.width, c.height);
  return c;
}

/** Plain timber with the grain running across, for stair treads. */
export function fillTimber(ctx: CanvasRenderingContext2D, color: string, ppm: number, w: number, h: number) {
  if (!photos.has('wood')) return fillPattern(ctx, 'oak', color, ppm, 0, 0, w, h);
  const [mw, mh] = PHOTO_M.wood!;
  const c = makeCanvas(mw * ppm, mh * ppm);
  photoTile(c.getContext('2d', { willReadFrequently: true })!, 'wood', color, c.width, c.height);
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = ctx.createPattern(c, 'repeat')!;
  ctx.fillRect(0, -w, h, w);
  ctx.restore();
}

export function getTile(kind: TextureKind, color: string, ppm: number): HTMLCanvasElement {
  const key = `${kind}|${color}|${Math.round(ppm)}`;
  const hit = tileCache.get(key);
  if (hit) return hit;
  if (kind === 'solid' || photos.has(kind)) {
    const [mw, mh] = kind === 'solid' ? [8 / ppm, 8 / ppm] : tileSize(kind);
    const c = makeCanvas(mw * ppm, mh * ppm);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    if (kind === 'solid') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, c.width, c.height);
    } else photoTile(ctx, kind, color, c.width, c.height);
    if (tileCache.size > 60) tileCache.delete(tileCache.keys().next().value!);
    tileCache.set(key, c);
    return c;
  }
  const [mw, mh] = TILE_M[kind];
  const W = Math.max(8, Math.round(mw * ppm));
  const H = Math.max(8, Math.round(mh * ppm));
  const c = makeCanvas(W, H);
  const ctx = ctx2d(c);
  const seed = hashStr(key);
  drawTile(ctx, kind, color, W, H, ppm, seed);
  if (tileCache.size > 80) tileCache.delete(tileCache.keys().next().value!);
  tileCache.set(key, c);
  return c;
}

/** One floorboard: its own tone, flowing grain, fine pores and a softened edge. */
function board(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, len: number, vertical: boolean, color: string, ppm: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < 4; i++) r();
  const tone = shade(color, (r() - 0.55) * 0.2);
  ctx.save();
  ctx.translate(x, y);
  if (!vertical) ctx.transform(0, 1, 1, 0, 0, 0); // draw every board along y
  const gap = Math.max(0.2, ppm * 0.0008);
  ctx.beginPath();
  ctx.rect(gap, gap, w - gap * 2, len - gap * 2);
  ctx.clip();
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, w, len);
  // broad figure: nested cathedral arches on some boards, straight grain on the rest
  const arch = r() > 0.55;
  const cx = w * (0.3 + r() * 0.4);
  const top = r() * len;
  const lines = Math.max(6, Math.round((w / ppm) * 110));
  for (let i = 0; i < lines; i++) {
    const t = (i + r() * 0.7) / lines;
    ctx.strokeStyle = rgba(shade(tone, r() > 0.25 ? -0.3 : 0.16), 0.1 + r() * 0.16);
    ctx.lineWidth = Math.max(0.4, ppm * (0.0008 + r() * 0.0028));
    const sway = ppm * (0.002 + r() * 0.005);
    const f = 1.5 + r() * 3;
    ctx.beginPath();
    for (let k = 0; k <= 16; k++) {
      const py = (k / 16) * len;
      const spread = arch ? 0.35 + 0.65 * Math.min(1, Math.abs(py - top) / (ppm * 0.7)) : 1;
      const px = cx + (t * w - cx) * spread + Math.sin((k / 16) * f + i * 0.35) * sway;
      if (k) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  // pores
  const pores = Math.round(((w * len) / (ppm * ppm)) * 420);
  ctx.fillStyle = rgba(shade(tone, -0.45), 0.22);
  for (let i = 0; i < pores; i++) ctx.fillRect(r() * w, r() * len, Math.max(0.5, ppm * 0.0012), ppm * (0.006 + r() * 0.03));
  // rounded-over edges
  const e = Math.max(1, ppm * 0.004);
  ctx.fillStyle = rgba(shade(tone, -0.4), 0.18);
  ctx.fillRect(0, 0, e, len);
  ctx.fillRect(w - e, 0, e, len);
  ctx.fillRect(0, 0, w, e);
  ctx.fillRect(0, len - e, w, e);
  ctx.restore();
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  kind: TextureKind,
  color: string,
  W: number,
  H: number,
  ppm: number,
  seed: number,
) {
  const r = rng(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  const m = (v: number) => v * ppm; // metres → px

  switch (kind) {
    case 'solid': {
      // a clean, even coat: only the faintest variation so colours read pure
      cloudy(ctx, W, H, color, 18, m(0.2), m(0.45), 0.012, 0.3, seed);
      speckle(ctx, W, H, 1.5, seed + 1);
      break;
    }
    case 'plaster': {
      cloudy(ctx, W, H, color, 40, m(0.15), m(0.5), 0.035, 0.45, seed);
      // trowel marks: soft arcs
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const x = r() * W;
        const y = r() * H;
        const rad = m(0.15 + r() * 0.3);
        const a0 = r() * Math.PI * 2;
        wrap(W, H, x, y, rad, (px, py) => {
          ctx.strokeStyle = rgba(shade(color, r() > 0.5 ? 0.12 : -0.07), 0.09);
          ctx.lineWidth = m(0.02 + r() * 0.05);
          ctx.beginPath();
          ctx.arc(px, py, rad, a0, a0 + 0.6 + r() * 0.8);
          ctx.stroke();
        });
      }
      speckle(ctx, W, H, 7, seed + 2);
      break;
    }
    case 'limewash': {
      cloudy(ctx, W, H, color, 70, m(0.1), m(0.45), 0.13, 0.4, seed);
      // brushy crossing strokes
      for (let i = 0; i < 90; i++) {
        const x = r() * W;
        const y = r() * H;
        const len = m(0.2 + r() * 0.35);
        const ang = (r() > 0.5 ? 1 : -1) * (0.5 + r() * 0.5);
        wrap(W, H, x, y, len, (px, py) => {
          ctx.strokeStyle = rgba(shade(color, (r() - 0.45) * 0.2), 0.07);
          ctx.lineWidth = m(0.04 + r() * 0.06);
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(ang) * len * 0.5, py - Math.sin(ang) * len * 0.5);
          ctx.quadraticCurveTo(px, py + m(0.04), px + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.5);
          ctx.stroke();
        });
      }
      speckle(ctx, W, H, 6, seed + 3);
      break;
    }
    case 'linen': {
      const step = Math.max(2, m(0.006));
      for (let y = 0; y < H; y += step) {
        ctx.fillStyle = rgba(shade(color, (r() - 0.5) * 0.12), 0.55);
        ctx.fillRect(0, y, W, step * (0.4 + r() * 0.3));
      }
      for (let x = 0; x < W; x += step) {
        ctx.fillStyle = rgba(shade(color, (r() - 0.5) * 0.12), 0.4);
        ctx.fillRect(x, 0, step * (0.4 + r() * 0.3), H);
      }
      // slubs
      for (let i = 0; i < 40; i++) {
        const y = r() * H;
        const x = r() * W;
        ctx.fillStyle = rgba(shade(color, r() > 0.5 ? 0.12 : -0.1), 0.35);
        ctx.fillRect(x, y, m(0.03 + r() * 0.08), step * 0.6);
      }
      speckle(ctx, W, H, 6, seed + 4);
      break;
    }
    case 'stripes': {
      const light = luminance(color) > 0.55;
      const alt = light ? shade(color, -0.09) : shade(color, 0.16);
      ctx.fillStyle = alt;
      ctx.fillRect(W / 2, 0, W / 2, H);
      ctx.fillStyle = rgba(light ? shade(color, -0.2) : shade(color, 0.28), 0.8);
      ctx.fillRect(W / 2 - Math.max(1, m(0.004)), 0, Math.max(1, m(0.004)), H);
      ctx.fillRect(W - Math.max(1, m(0.004)), 0, Math.max(1, m(0.004)), H);
      speckle(ctx, W, H, 4, seed + 5);
      break;
    }
    case 'polka': {
      const light = luminance(color) > 0.55;
      const dot = light ? shade(color, -0.16) : shade(color, 0.24);
      ctx.fillStyle = dot;
      const rad = Math.max(1.2, m(0.011));
      const pts: [number, number][] = [
        [0, 0],
        [W, 0],
        [0, H],
        [W, H],
        [W / 2, H / 2],
      ];
      for (const [x, y] of pts) {
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      speckle(ctx, W, H, 4, seed + 6);
      break;
    }
    case 'herringbone': {
      // blocks 7 x 28 cm; the pattern repeats every `per` px, the tile holds several repeats
      const n = 4;
      const reps = 4;
      const per = W / reps;
      const w = per / (2 * n);
      ctx.fillStyle = shade(color, -0.35);
      ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 2 * n; k++) {
        for (let i = 0; i < reps; i++) {
          for (let j = 0; j < reps; j++) {
            for (const vertical of [false, true]) {
              const x = i * per + k * w + (vertical ? n * w : 0);
              const y = j * per + k * w - (vertical ? (n - 1) * w : 0);
              const seedP = hashStr(`${k},${i},${j},${vertical}`);
              wrap(W, H, x, y, n * w * 1.5, (px, py) => board(ctx, px, py, w, n * w, vertical, color, ppm, seedP));
            }
          }
        }
      }
      speckle(ctx, W, H, 4, seed + 7);
      break;
    }
    case 'oak': {
      const cols = 12;
      const bw = W / cols;
      ctx.fillStyle = shade(color, -0.35);
      ctx.fillRect(0, 0, W, H);
      for (let c = 0; c < cols; c++) {
        // three boards of uneven length per run, staggered from the next run
        const cut = [0, 0.27 + r() * 0.12, 0.62 + r() * 0.12, 1];
        const off = ((c * 0.37) % 1) * H + r() * m(0.3);
        for (let b = 0; b < 3; b++) {
          const y = off + cut[b] * H;
          const len = (cut[b + 1] - cut[b]) * H;
          const seedP = hashStr(`${c},${b}`);
          for (const dy of [-H, 0]) board(ctx, c * bw, y + dy, bw, len, true, color, ppm, seedP);
        }
      }
      speckle(ctx, W, H, 4, seed + 8);
      break;
    }
    case 'travertine': {
      const tw = W / 2;
      const th = H / 2;
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col < 3; col++) {
          const x = col * tw + (row % 2 ? tw / 2 : 0);
          const y = row * th;
          const tone = shade(color, (r() - 0.5) * 0.08);
          ctx.fillStyle = tone;
          ctx.fillRect(x, y, tw, th);
          for (let v = 0; v < 9; v++) {
            const vy = y + r() * th;
            ctx.strokeStyle = rgba(shade(tone, r() > 0.5 ? 0.1 : -0.12), 0.35);
            ctx.lineWidth = Math.max(0.6, m(0.002 + r() * 0.006));
            ctx.beginPath();
            ctx.moveTo(x, vy);
            for (let t = 0; t <= 1.0001; t += 0.1) ctx.lineTo(x + t * tw, vy + Math.sin(t * 6 + v) * m(0.006));
            ctx.stroke();
          }
          for (let p = 0; p < 30; p++) {
            ctx.fillStyle = rgba(shade(tone, -0.28), 0.4);
            ctx.fillRect(x + r() * tw, y + r() * th, Math.max(1, m(0.006 * r())), Math.max(1, m(0.002)));
          }
        }
      }
      ctx.fillStyle = rgba(shade(color, 0.12), 0.9);
      const j = Math.max(1, m(0.003));
      ctx.fillRect(0, 0, W, j);
      ctx.fillRect(0, th, W, j);
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col < 3; col++) {
          ctx.fillRect(col * tw + (row % 2 ? tw / 2 : 0), row * th, j, th);
        }
      }
      speckle(ctx, W, H, 6, seed + 9);
      break;
    }
    case 'zellige': {
      const n = 6;
      const s = W / n;
      const grout = Math.max(1, m(0.003));
      ctx.fillStyle = shade(color, 0.3);
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < n; k++) {
          const tone = shade(color, (r() - 0.5) * 0.24);
          const x = i * s + grout / 2;
          const y = k * s + grout / 2;
          const sz = s - grout;
          const g = ctx.createRadialGradient(
            x + sz * (0.3 + r() * 0.4),
            y + sz * (0.3 + r() * 0.4),
            0,
            x + sz / 2,
            y + sz / 2,
            sz * 0.8,
          );
          g.addColorStop(0, shade(tone, 0.1));
          g.addColorStop(0.7, tone);
          g.addColorStop(1, shade(tone, -0.18));
          ctx.fillStyle = g;
          ctx.fillRect(x, y, sz, sz);
        }
      }
      speckle(ctx, W, H, 4, seed + 10);
      break;
    }
    case 'metal': {
      for (let i = 0; i < H * 1.2; i++) {
        const y = r() * H;
        ctx.fillStyle = rgba(shade(color, (r() - 0.5) * 0.25), 0.25);
        ctx.fillRect(0, y, W, Math.max(0.6, r() * 1.4));
      }
      speckle(ctx, W, H, 4, seed + 11);
      break;
    }
    case 'concrete': {
      cloudy(ctx, W, H, color, 70, m(0.1), m(0.6), 0.07, 0.45, seed);
      cloudy(ctx, W, H, color, 400, m(0.004), m(0.02), 0.12, 0.35, seed + 12);
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = rgba(shade(color, -0.3), 0.35);
        const x = r() * W;
        const y = r() * H;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.5, m(0.0015 + r() * 0.002)), 0, Math.PI * 2);
        ctx.fill();
      }
      speckle(ctx, W, H, 7, seed + 13);
      break;
    }
    case 'terrazzo': {
      cloudy(ctx, W, H, color, 20, m(0.1), m(0.3), 0.03, 0.3, seed);
      const chips = ['#b9826a', '#8d977a', '#6f7d86', '#3a3835', '#d8c8b0', shade(color, -0.25), '#e9e6df'];
      for (let i = 0; i < 520; i++) {
        const x = r() * W;
        const y = r() * H;
        const size = m(0.003 + Math.pow(r(), 2.2) * 0.022);
        const col = chips[Math.floor(r() * chips.length)];
        const sides = 4 + Math.floor(r() * 3);
        const rot = r() * Math.PI;
        wrap(W, H, x, y, size * 1.4, (px, py) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          for (let k = 0; k < sides; k++) {
            const a = rot + (k / sides) * Math.PI * 2;
            const rr = size * (0.6 + r() * 0.5);
            const fn = k === 0 ? 'moveTo' : 'lineTo';
            ctx[fn](px + Math.cos(a) * rr, py + Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
        });
      }
      speckle(ctx, W, H, 4, seed + 14);
      break;
    }
    case 'checker': {
      const dark = luminance(color) > 0.5 ? mix(color, '#3a3633', 0.72) : mix(color, '#f2efe9', 0.75);
      const half = W / 2;
      for (let i = 0; i < 2; i++) {
        for (let k = 0; k < 2; k++) {
          const base = (i + k) % 2 ? dark : color;
          ctx.fillStyle = base;
          ctx.fillRect(i * half, k * half, half, half);
          // soft marble veins
          ctx.save();
          ctx.beginPath();
          ctx.rect(i * half, k * half, half, half);
          ctx.clip();
          for (let v = 0; v < 5; v++) {
            ctx.strokeStyle = rgba(shade(base, (i + k) % 2 ? 0.18 : -0.12), 0.35);
            ctx.lineWidth = Math.max(0.6, m(0.001 + r() * 0.003));
            ctx.beginPath();
            let x = i * half + r() * half;
            let y = k * half;
            ctx.moveTo(x, y);
            while (y < (k + 1) * half) {
              x += (r() - 0.5) * m(0.06);
              y += m(0.02 + r() * 0.04);
              ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
          ctx.restore();
        }
      }
      ctx.fillStyle = rgba(shade(color, -0.2), 0.6);
      const g = Math.max(1, m(0.002));
      ctx.fillRect(0, 0, W, g);
      ctx.fillRect(0, half, W, g);
      ctx.fillRect(0, 0, g, H);
      ctx.fillRect(half, 0, g, H);
      speckle(ctx, W, H, 3, seed + 15);
      break;
    }
    case 'sisal': {
      const cells = 4;
      const c = W / cells;
      for (let i = 0; i < cells; i++) {
        for (let k = 0; k < cells; k++) {
          const horizontal = (i + k) % 2 === 0;
          ctx.fillStyle = shade(color, (r() - 0.5) * 0.08);
          ctx.fillRect(i * c, k * c, c, c);
          const lines = 5;
          for (let l = 0; l < lines; l++) {
            ctx.fillStyle = rgba(shade(color, l % 2 ? -0.16 : 0.1), 0.55);
            const t = (l / lines) * c;
            if (horizontal) ctx.fillRect(i * c, k * c + t, c, Math.max(1, c / lines / 2));
            else ctx.fillRect(i * c + t, k * c, Math.max(1, c / lines / 2), c);
          }
        }
      }
      speckle(ctx, W, H, 10, seed + 16);
      break;
    }
  }
}

/** Fill a region with a world-anchored pattern. */
export function fillPattern(
  ctx: CanvasRenderingContext2D,
  kind: TextureKind,
  color: string,
  ppm: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const tile = getTile(kind, color, ppm);
  const pat = ctx.createPattern(tile, 'repeat')!;
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
}

// ---------------------------------------------------------------- special bases

/** A woven wool rug: field, border bands and soft fibre noise. */
export function drawRug(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, ppm: number, color: string) {
  const r = rng(991);
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  cloudy(ctx, W, H, color, 60, ppm * 0.1, ppm * 0.4, 0.05, 0.4, 992);
  const band = (inset: number, width: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.strokeRect(inset + width / 2, inset + width / 2, W - inset * 2 - width, H - inset * 2 - width);
  };
  band(ppm * 0.12, ppm * 0.035, rgba(shade(color, -0.22), 0.7));
  band(ppm * 0.19, ppm * 0.008, rgba(shade(color, -0.22), 0.6));
  // fibre
  for (let i = 0; i < W * H * 0.02; i++) {
    ctx.fillStyle = rgba(shade(color, (r() - 0.5) * 0.3), 0.2);
    ctx.fillRect(r() * W, r() * H, 1, 1 + r() * 3);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- artwork

const ART_TONES = ['#c9b79c', '#a4644b', '#6d7258', '#9aabb5', '#363533', '#e2c3b6', '#c49a52', '#efe9df', '#7f9488'];

/** Quiet abstract compositions for framed artwork. */
export function makeArtwork(seed: number, w = 512, h = 640): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const ctx = ctx2d(c);
  const r = rng(seed * 7919 + 13);
  const pick = () => ART_TONES[Math.floor(r() * ART_TONES.length)];
  const ground = r() > 0.4 ? '#efe9df' : mix(pick(), '#efe9df', 0.6);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  const style = seed % 4;
  if (style === 0) {
    // stacked arcs
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = pick();
      ctx.beginPath();
      const cx = w * (0.3 + r() * 0.4);
      const cy = h * (0.35 + i * 0.2);
      ctx.arc(cx, cy, w * (0.15 + r() * 0.15), Math.PI, 0);
      ctx.fill();
    }
  } else if (style === 1) {
    // colour-field rectangles
    let y = h * 0.1;
    while (y < h * 0.85) {
      const hh = h * (0.12 + r() * 0.25);
      ctx.fillStyle = rgba(pick(), 0.85);
      ctx.fillRect(w * 0.1, y, w * 0.8, Math.min(hh, h * 0.9 - y));
      y += hh + h * 0.03;
    }
  } else if (style === 2) {
    // sun over horizon
    ctx.fillStyle = pick();
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    ctx.fillStyle = pick();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, w * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(pick(), 0.6);
    ctx.fillRect(0, h * 0.74, w, h * 0.04);
  } else {
    // botanical line drawing
    ctx.strokeStyle = '#363533';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.88);
    ctx.bezierCurveTo(w * 0.45, h * 0.6, w * 0.6, h * 0.4, w * 0.5, h * 0.15);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const t = 0.25 + i * 0.09;
      const side = i % 2 ? 1 : -1;
      const sx = w * 0.5 + side * 4;
      const sy = h * (0.88 - t * 0.75);
      ctx.fillStyle = rgba(pick(), 0.8);
      ctx.beginPath();
      ctx.ellipse(sx + side * w * 0.09, sy, w * 0.1, w * 0.035, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // paper grain
  cloudy(ctx, w, h, '#d8d0c2', 40, 20, 90, 0.1, 0.12, seed);
  speckle(ctx, w, h, 8, seed + 1);
  return c;
}
