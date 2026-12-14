// Procedural, seamlessly-tiling canvas patterns. Everything is drawn with code.
import type { TextureId } from '../types';
import { isLight, shade } from './palette';

type TileDrawer = (ctx: CanvasRenderingContext2D, main: string, soft: string, size: number) => void;

/** A deterministic random generator so glitter looks the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, points = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * inner;
    const a = (Math.PI * i) / points - Math.PI / 2;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
}

function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.4, cy, cx - s * 0.9, cy - s * 1.0, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 0.9, cy - s * 1.0, cx + s * 1.4, cy, cx, cy + s * 0.9);
  ctx.closePath();
}

function cloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.arc(cx - s * 0.9, cy + s * 0.15, s * 0.55, 0, Math.PI * 2);
  ctx.arc(cx - s * 0.2, cy - s * 0.25, s * 0.75, 0, Math.PI * 2);
  ctx.arc(cx + s * 0.7, cy + s * 0.05, s * 0.6, 0, Math.PI * 2);
  ctx.rect(cx - s * 0.9, cy + s * 0.05, s * 1.6, s * 0.65);
  ctx.fill();
}

/** Draw a shape at (x, y) and at every wrapped copy so tiles join seamlessly. */
function wrapped(size: number, x: number, y: number, draw: (x: number, y: number) => void) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(x + dx, y + dy);
}

const TILE_SIZE: Record<Exclude<TextureId, 'none'>, number> = {
  stripes: 48,
  dots: 48,
  stars: 72,
  hearts: 72,
  clouds: 120,
  bricks: 64,
  wood: 128,
  tiles: 56,
  glitter: 96,
};

const DRAWERS: Record<Exclude<TextureId, 'none'>, TileDrawer> = {
  stripes(ctx, main, soft, s) {
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, s / 2, s);
  },
  dots(ctx, main, soft, s) {
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = main;
    const r = s * 0.15;
    wrapped(s, s / 4, s / 4, (x, y) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    wrapped(s, (s * 3) / 4, (s * 3) / 4, (x, y) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  },
  stars(ctx, main, soft, s) {
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = main;
    wrapped(s, s * 0.28, s * 0.3, (x, y) => {
      starPath(ctx, x, y, s * 0.2);
      ctx.fill();
    });
    wrapped(s, s * 0.75, s * 0.76, (x, y) => {
      starPath(ctx, x, y, s * 0.12);
      ctx.fill();
    });
  },
  hearts(ctx, main, soft, s) {
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = main;
    wrapped(s, s * 0.27, s * 0.3, (x, y) => {
      heartPath(ctx, x, y, s * 0.17);
      ctx.fill();
    });
    wrapped(s, s * 0.76, s * 0.75, (x, y) => {
      heartPath(ctx, x, y, s * 0.11);
      ctx.fill();
    });
  },
  clouds(ctx, main, _soft, s) {
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    wrapped(s, s * 0.3, s * 0.3, (x, y) => cloud(ctx, x, y, s * 0.16));
    wrapped(s, s * 0.78, s * 0.78, (x, y) => cloud(ctx, x, y, s * 0.12));
  },
  bricks(ctx, main, soft, s) {
    const h = s / 2;
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = main;
    const gap = 4;
    const r = 3;
    const brick = (x: number, y: number, w: number) => {
      ctx.beginPath();
      ctx.roundRect(x + gap / 2, y + gap / 2, w - gap, h - gap, r);
      ctx.fill();
    };
    brick(0, 0, s);
    brick(-s / 2, h, s);
    brick(s / 2, h, s);
  },
  wood(ctx, main, _soft, s) {
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = shade(isLight(main) ? '#a07850' : main, -0.25);
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    // Wavy grain: each line is periodic over the tile width so it wraps.
    for (let i = 0; i < 8; i++) {
      const y0 = (i + 0.5) * (s / 8);
      ctx.beginPath();
      for (let x = 0; x <= s; x += 4) {
        const y = y0 + Math.sin((x / s) * Math.PI * 2 + i) * 3 + Math.sin((x / s) * Math.PI * 4 + i * 2) * 1.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Plank seams
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(s, 1);
    ctx.moveTo(0, s / 2 + 1);
    ctx.lineTo(s, s / 2 + 1);
    ctx.moveTo(s * 0.3, 0);
    ctx.lineTo(s * 0.3, s / 2);
    ctx.moveTo(s * 0.8, s / 2);
    ctx.lineTo(s * 0.8, s);
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  tiles(ctx, main, soft, s) {
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.roundRect(3, 3, s - 6, s - 6, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.roundRect(8, 8, s * 0.3, s * 0.12, 3);
    ctx.fill();
  },
  glitter(ctx, main, _soft, s) {
    ctx.fillStyle = main;
    ctx.fillRect(0, 0, s, s);
    const rnd = seeded(42);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * s;
      const y = rnd() * s;
      const r = 0.8 + rnd() * 1.8;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.85)' : 'rgba(255,230,150,0.8)';
      wrapped(s, x, y, (wx, wy) => {
        ctx.beginPath();
        ctx.arc(wx, wy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (let i = 0; i < 6; i++) {
      const x = rnd() * s;
      const y = rnd() * s;
      wrapped(s, x, y, (wx, wy) => {
        starPath(ctx, wx, wy, 6, 4, 0.25);
        ctx.fill();
      });
    }
  },
};

const tileCache = new Map<string, HTMLCanvasElement>();

/** A small canvas holding one tile of the texture, in the given colour. */
export function textureTile(id: Exclude<TextureId, 'none'>, color: string): HTMLCanvasElement {
  const key = `${id}|${color}`;
  const cached = tileCache.get(key);
  if (cached) return cached;
  const size = TILE_SIZE[id];
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const soft = isLight(color) ? shade(color, -0.12) : shade(color, 0.65);
  DRAWERS[id](ctx, color, soft, size);
  tileCache.set(key, c);
  return c;
}

/** A repeating pattern anchored at the canvas origin, so strokes join up naturally. */
export function texturePattern(ctx: CanvasRenderingContext2D, id: TextureId, color: string): CanvasPattern | string {
  if (id === 'none') return color;
  return ctx.createPattern(textureTile(id, color), 'repeat') ?? color;
}
