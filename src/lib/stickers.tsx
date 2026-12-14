// Sticker & decoration artwork, drawn as inline SVG centred on (0, 0).
// Only SVG attributes are used (no CSS classes) so the art can be exported to PNG.
import type { ReactElement } from 'react';
import type { StickerKind } from '../types';
import { isLight, shade } from './palette';

const INK = '#4a3b5c';
const S = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

export interface StickerDef {
  kind: StickerKind;
  label: string;
  category: 'sticker' | 'decor';
  w: number;
  h: number;
  render: (color: string) => ReactElement;
}

/** A colour that reads well next to the chosen one. */
const soft = (c: string) => (isLight(c) ? shade(c, -0.2) : shade(c, 0.55));

function starPoints(r: number, inner = 0.45, n = 5) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 === 0 ? r : r * inner;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(Math.cos(a) * rad).toFixed(1)},${(Math.sin(a) * rad).toFixed(1)}`);
  }
  return pts.join(' ');
}

const HEART = 'M0 28 C-44 0 -30 -34 0 -14 C30 -34 44 0 0 28 Z';

export const STICKERS: StickerDef[] = [
  {
    kind: 'star',
    label: 'Star',
    category: 'sticker',
    w: 80,
    h: 80,
    render: (c) => (
      <g>
        <polygon points={starPoints(38)} fill={c} {...S} />
        <circle cx={-8} cy={-2} r={3} fill={INK} />
        <circle cx={8} cy={-2} r={3} fill={INK} />
        <path d="M-6 8 Q0 13 6 8" fill="none" {...S} strokeWidth={2.5} />
      </g>
    ),
  },
  {
    kind: 'heart',
    label: 'Heart',
    category: 'sticker',
    w: 80,
    h: 70,
    render: (c) => (
      <g transform="translate(0 4) scale(1.15)">
        <path d={HEART} fill={c} {...S} />
        <path d="M-18 -14 Q-24 -6 -20 2" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.7} />
      </g>
    ),
  },
  {
    kind: 'rainbow',
    label: 'Rainbow',
    category: 'sticker',
    w: 120,
    h: 72,
    render: () => (
      <g>
        {['#e63946', '#ff9f1c', '#ffd23f', '#4caf50', '#3a86ff', '#9b5de5'].map((col, i) => (
          <path key={col} d={`M${-50 + i * 7} 24 A${50 - i * 7} ${50 - i * 7} 0 0 1 ${50 - i * 7} 24`} fill="none" stroke={col} strokeWidth={8} />
        ))}
        <ellipse cx={-46} cy={26} rx={18} ry={11} fill="#fff" {...S} />
        <ellipse cx={46} cy={26} rx={18} ry={11} fill="#fff" {...S} />
      </g>
    ),
  },
  {
    kind: 'flower',
    label: 'Flower',
    category: 'sticker',
    w: 80,
    h: 80,
    render: (c) => (
      <g>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={0} cy={-20} rx={13} ry={19} fill={c} transform={`rotate(${a})`} {...S} />
        ))}
        <circle r={13} fill="#ffd23f" {...S} />
      </g>
    ),
  },
  {
    kind: 'butterfly',
    label: 'Butterfly',
    category: 'sticker',
    w: 90,
    h: 76,
    render: (c) => (
      <g>
        <path d="M0 -4 C-20 -40 -48 -30 -40 -6 C-34 6 -14 4 0 -2 Z" fill={c} {...S} />
        <path d="M0 -4 C20 -40 48 -30 40 -6 C34 6 14 4 0 -2 Z" fill={c} {...S} />
        <path d="M0 2 C-14 6 -36 14 -26 30 C-16 38 -4 22 0 8 Z" fill={soft(c)} {...S} />
        <path d="M0 2 C14 6 36 14 26 30 C16 38 4 22 0 8 Z" fill={soft(c)} {...S} />
        <ellipse rx={5} ry={20} cy={4} fill={INK} />
        <path d="M-2 -14 Q-8 -28 -14 -30 M2 -14 Q8 -28 14 -30" fill="none" {...S} strokeWidth={2} />
      </g>
    ),
  },
  {
    kind: 'smile',
    label: 'Smiley',
    category: 'sticker',
    w: 80,
    h: 80,
    render: (c) => (
      <g>
        <circle r={36} fill={c} {...S} />
        <circle cx={-12} cy={-8} r={4.5} fill={INK} />
        <circle cx={12} cy={-8} r={4.5} fill={INK} />
        <path d="M-16 8 Q0 24 16 8" fill="none" {...S} strokeWidth={3.5} />
        <circle cx={-22} cy={8} r={5} fill="#ff8fab" opacity={0.6} />
        <circle cx={22} cy={8} r={5} fill="#ff8fab" opacity={0.6} />
      </g>
    ),
  },
  {
    kind: 'moon',
    label: 'Moon',
    category: 'sticker',
    w: 80,
    h: 80,
    render: (c) => (
      <g>
        <path d="M10 -36 A36 36 0 1 0 34 14 A28 28 0 1 1 10 -36 Z" fill={c} {...S} />
        <circle cx={-10} cy={6} r={3} fill={INK} />
        <polygon points={starPoints(8)} transform="translate(26 -22)" fill="#ffd23f" {...S} strokeWidth={2} />
      </g>
    ),
  },
  {
    kind: 'cat',
    label: 'Kitty',
    category: 'sticker',
    w: 84,
    h: 84,
    render: (c) => (
      <g>
        <path d="M-30 -10 L-28 -40 L-10 -26 Q0 -29 10 -26 L28 -40 L30 -10 Q38 22 0 30 Q-38 22 -30 -10 Z" fill={c} {...S} />
        <circle cx={-12} cy={-4} r={4} fill={INK} />
        <circle cx={12} cy={-4} r={4} fill={INK} />
        <path d="M-4 6 L4 6 L0 11 Z" fill="#ff8fab" {...S} strokeWidth={2} />
        <path d="M0 11 Q-6 17 -10 13 M0 11 Q6 17 10 13 M-20 6 H-38 M-20 11 L-36 16 M20 6 H38 M20 11 L36 16" fill="none" {...S} strokeWidth={2} />
      </g>
    ),
  },
  // ---------- decorations ----------
  {
    kind: 'picture',
    label: 'Picture',
    category: 'decor',
    w: 130,
    h: 104,
    render: (c) => (
      <g>
        <rect x={-62} y={-49} width={124} height={98} rx={6} fill={c} {...S} />
        <rect x={-48} y={-35} width={96} height={70} fill="#dff1ff" {...S} strokeWidth={2.5} />
        <path d="M-48 35 L-18 0 L4 22 L20 6 L48 35 Z" fill="#7bc67e" {...S} strokeWidth={2.5} />
        <circle cx={26} cy={-16} r={9} fill="#ffd23f" {...S} strokeWidth={2.5} />
      </g>
    ),
  },
  {
    kind: 'poster',
    label: 'Poster',
    category: 'decor',
    w: 104,
    h: 144,
    render: (c) => (
      <g>
        <rect x={-48} y={-68} width={96} height={136} rx={4} fill={soft(c)} {...S} />
        <circle cx={0} cy={-18} r={28} fill={c} {...S} />
        <polygon points={starPoints(14)} transform="translate(0 -18)" fill="#fff" {...S} strokeWidth={2} />
        <rect x={-32} y={24} width={64} height={8} rx={4} fill={c} />
        <rect x={-24} y={40} width={48} height={8} rx={4} fill={c} opacity={0.6} />
        <circle cx={0} cy={-62} r={4} fill="#e63946" {...S} strokeWidth={2} />
      </g>
    ),
  },
  {
    kind: 'plant',
    label: 'Plant',
    category: 'decor',
    w: 120,
    h: 170,
    render: (c) => (
      <g>
        <path d="M0 20 Q-50 -10 -40 -60 Q-10 -40 0 20 Z" fill="#6cc070" {...S} />
        <path d="M0 20 Q50 -10 42 -64 Q10 -40 0 20 Z" fill="#4caf50" {...S} />
        <path d="M0 20 Q-14 -40 0 -80 Q14 -40 0 20 Z" fill="#8fd694" {...S} />
        <path d="M-36 20 H36 L28 82 H-28 Z" fill={c} {...S} />
        <rect x={-40} y={14} width={80} height={14} rx={5} fill={soft(c)} {...S} />
      </g>
    ),
  },
  {
    kind: 'cushion',
    label: 'Cushion',
    category: 'decor',
    w: 110,
    h: 84,
    render: (c) => (
      <g>
        <path d="M-50 -34 Q0 -26 50 -34 Q44 0 50 34 Q0 26 -50 34 Q-44 0 -50 -34 Z" fill={c} {...S} />
        <circle r={8} fill={soft(c)} {...S} strokeWidth={2.5} />
        <path d="M-30 -16 L-8 -4 M30 -16 L8 -4 M-30 16 L-8 4 M30 16 L8 4" fill="none" {...S} strokeWidth={2} opacity={0.5} />
      </g>
    ),
  },
  {
    kind: 'rug',
    label: 'Rug',
    category: 'decor',
    w: 320,
    h: 96,
    render: (c) => (
      <g>
        <ellipse rx={150} ry={42} fill={c} {...S} />
        <ellipse rx={118} ry={30} fill="none" stroke={soft(c)} strokeWidth={8} />
        <ellipse rx={84} ry={18} fill={soft(c)} {...S} strokeWidth={2} />
        {[-140, -120, 120, 140].map((x) => (
          <path key={x} d={`M${x} ${Math.abs(x) > 130 ? 12 : 24} v14`} fill="none" {...S} strokeWidth={2} />
        ))}
      </g>
    ),
  },
  {
    kind: 'lamp',
    label: 'Lamp',
    category: 'decor',
    w: 100,
    h: 230,
    render: (c) => (
      <g>
        <path d="M-28 -110 H28 L46 -56 H-46 Z" fill={c} {...S} />
        <path d="M-46 -56 H46" fill="none" stroke={soft(c)} strokeWidth={6} />
        <rect x={-4} y={-56} width={8} height={160} fill="#c9b8a6" {...S} strokeWidth={2.5} />
        <ellipse cx={0} cy={106} rx={34} ry={9} fill="#c9b8a6" {...S} />
        <path d="M-20 -50 Q0 -30 20 -50" fill="#fff3a3" opacity={0.7} />
      </g>
    ),
  },
  {
    kind: 'balloons',
    label: 'Balloons',
    category: 'decor',
    w: 140,
    h: 230,
    render: (c) => (
      <g>
        <path d="M-34 -40 Q-20 30 0 100 M34 -50 Q20 30 0 100 M0 -64 Q10 20 0 100" fill="none" {...S} strokeWidth={2} />
        <ellipse cx={-34} cy={-70} rx={30} ry={36} fill={c} {...S} />
        <ellipse cx={34} cy={-80} rx={30} ry={36} fill="#ffd23f" {...S} />
        <ellipse cx={0} cy={-96} rx={30} ry={36} fill={soft(c)} {...S} />
        <path d="M-46 -88 Q-48 -76 -44 -68 M22 -98 Q20 -86 24 -78 M-12 -114 Q-14 -102 -10 -94" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.7} />
        <path d="M-6 96 L0 108 L6 96 Z" fill={INK} />
      </g>
    ),
  },
  {
    kind: 'lights',
    label: 'Fairy lights',
    category: 'decor',
    w: 320,
    h: 80,
    render: (c) => {
      const bulbs = [-140, -100, -60, -20, 20, 60, 100, 140];
      const y = (x: number) => -20 + 36 * Math.sin(((x + 150) / 300) * Math.PI);
      const cols = [c, '#ffd23f', '#a8e6cf', '#ffafcc'];
      return (
        <g>
          <path d="M-150 -20 Q0 52 150 -20" fill="none" {...S} strokeWidth={2.5} />
          {bulbs.map((x, i) => (
            <g key={x} transform={`translate(${x} ${y(x) + 6})`}>
              <circle r={14} fill={cols[i % cols.length]} opacity={0.25} />
              <rect x={-4} y={-8} width={8} height={7} rx={2} fill={INK} />
              <ellipse cy={6} rx={7} ry={10} fill={cols[i % cols.length]} {...S} strokeWidth={2} />
            </g>
          ))}
        </g>
      );
    },
  },
];

export const stickerDef = (kind: StickerKind) => STICKERS.find((s) => s.kind === kind)!;
