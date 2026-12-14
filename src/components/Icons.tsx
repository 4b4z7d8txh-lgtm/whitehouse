// Small chunky inline-SVG icons (no icon fonts or downloaded images).
import type { ReactElement } from 'react';

const P = {
  stroke: 'currentColor',
  strokeWidth: 2.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const icons: Record<string, (accent: string) => ReactElement> = {
  palette: (a) => (
    <>
      <path d="M16 3C8 3 3 9 3 15.5 3 22 8 27 13.5 27c2.5 0 3-1.6 3-3 0-2 1.5-3 3.5-3H23c4 0 6-3 6-7C29 8 23 3 16 3z" fill="#ffd166" {...P} />
      <circle cx="9.5" cy="14" r="2.3" fill="#ff6b8b" stroke="none" />
      <circle cx="15" cy="9" r="2.3" fill={a} stroke="none" />
      <circle cx="21.5" cy="11" r="2.3" fill="#7b5cd6" stroke="none" />
    </>
  ),
  brush: (a) => (
    <>
      <path d="M25 4 14 16l3 3L28 7z" fill="#f2d6a2" {...P} />
      <path d="M13 17c-4 0-6 3-6 6 0 2-1.5 3.5-3 4 5 1 11 0 12-6z" fill={a} {...P} />
    </>
  ),
  roller: (a) => (
    <>
      <rect x="4" y="4" width="20" height="8" rx="3" fill={a} {...P} />
      <path d="M24 8h3v7H15v4" {...P} />
      <rect x="12.5" y="19" width="5" height="10" rx="2" fill="#f2d6a2" {...P} />
    </>
  ),
  spray: (a) => (
    <>
      <rect x="8" y="11" width="12" height="18" rx="3" fill={a} {...P} />
      <rect x="11" y="6" width="6" height="5" rx="1" fill="#fff" {...P} />
      <circle cx="24" cy="5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="27.5" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="24.5" cy="10.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="28" cy="13" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  bucket: (a) => (
    <>
      <path d="M6 12 15 4l11 11-9 9z" fill="#fff" {...P} />
      <path d="M6 12c3 1 13 1 20 3" {...P} />
      <path d="M26 17c2 3 3 5 3 7a3 3 0 0 1-6 0c0-2 1-4 3-7z" fill={a} {...P} />
    </>
  ),
  eraser: () => (
    <>
      <path d="m4 20 12-12 10 10-8 8H10z" fill="#ffafcc" {...P} />
      <path d="m10 14 10 10" {...P} />
      <path d="M18 27h10" {...P} />
    </>
  ),
  texture: (a) => (
    <>
      <rect x="4" y="4" width="24" height="24" rx="5" fill="#fff" {...P} />
      <circle cx="11" cy="11" r="3" fill={a} stroke="none" />
      <circle cx="21" cy="11" r="3" fill={a} stroke="none" />
      <circle cx="11" cy="21" r="3" fill={a} stroke="none" />
      <circle cx="21" cy="21" r="3" fill={a} stroke="none" />
    </>
  ),
  sticker: () => (
    <>
      <path d="M16 3l3.8 8 8.7 1-6.4 6 1.7 8.6L16 22.4 8.2 26.6 9.9 18 3.5 12l8.7-1z" fill="#ffd166" {...P} />
    </>
  ),
  move: () => (
    <>
      <path d="M11 15V7a2 2 0 0 1 4 0v7-9a2 2 0 0 1 4 0v9-7a2 2 0 0 1 4 0v10c0 6-3 10-8.5 10S7 24 5 19l-1-3a2 2 0 0 1 3.5-1.8L11 18z" fill="#ffe0c2" {...P} />
    </>
  ),
  undo: () => (
    <>
      <path d="M10 6 4 12l6 6" {...P} />
      <path d="M4 12h14a8 8 0 0 1 0 16h-4" {...P} />
    </>
  ),
  redo: () => (
    <>
      <path d="m22 6 6 6-6 6" {...P} />
      <path d="M28 12H14a8 8 0 0 0 0 16h4" {...P} />
    </>
  ),
  fresh: () => (
    <>
      <rect x="6" y="5" width="20" height="23" rx="4" fill="#fff" {...P} />
      <path d="M11 4v4M21 4v4" {...P} />
      <path d="m11 17 4 4 7-8" {...P} stroke="#4cc9b0" />
    </>
  ),
  camera: (a) => (
    <>
      <rect x="3" y="9" width="26" height="18" rx="4" fill={a} {...P} />
      <path d="M11 9l2-4h6l2 4" {...P} />
      <circle cx="16" cy="18" r="5" fill="#fff" {...P} />
    </>
  ),
  download: () => (
    <>
      <path d="M16 4v15M9 13l7 7 7-7" {...P} />
      <path d="M5 23v3a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2v-3" {...P} />
    </>
  ),
  gallery: (a) => (
    <>
      <rect x="3" y="6" width="26" height="21" rx="3" fill="#fff" {...P} />
      <path d="M3 22l7-7 6 6 4-4 9 9" {...P} />
      <circle cx="21" cy="12" r="2.5" fill={a} {...P} />
    </>
  ),
  speakerOn: () => (
    <>
      <path d="M4 12h5l7-6v20l-7-6H4z" fill="#fff" {...P} />
      <path d="M21 11a6 6 0 0 1 0 10M24.5 7.5a11 11 0 0 1 0 17" {...P} />
    </>
  ),
  speakerOff: () => (
    <>
      <path d="M4 12h5l7-6v20l-7-6H4z" fill="#fff" {...P} />
      <path d="m21 12 7 8M28 12l-7 8" {...P} />
    </>
  ),
  gear: () => (
    <>
      <circle cx="16" cy="16" r="4" {...P} />
      <path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8" {...P} />
      <circle cx="16" cy="16" r="9" {...P} />
    </>
  ),
  bigger: () => (
    <>
      <circle cx="16" cy="16" r="12" fill="#fff" {...P} />
      <path d="M16 10v12M10 16h12" {...P} />
    </>
  ),
  smaller: () => (
    <>
      <circle cx="16" cy="16" r="12" fill="#fff" {...P} />
      <path d="M10 16h12" {...P} />
    </>
  ),
  flip: () => (
    <>
      <path d="M16 4v24" {...P} strokeDasharray="3 3" />
      <path d="M12 8 4 24h8zM20 8l8 16h-8z" fill="#fff" {...P} />
    </>
  ),
  front: () => (
    <>
      <rect x="4" y="4" width="14" height="14" rx="3" fill="#eee" {...P} />
      <rect x="13" y="13" width="15" height="15" rx="3" fill="#ffd166" {...P} />
    </>
  ),
  trash: () => (
    <>
      <path d="M6 9h20M13 9V5h6v4" {...P} />
      <path d="M8 9l1.5 18a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2L24 9" fill="#fff" {...P} />
    </>
  ),
  check: () => <path d="m6 17 7 7 13-15" {...P} strokeWidth={3.2} />,
  close: () => <path d="M8 8l16 16M24 8 8 24" {...P} strokeWidth={3} />,
  bedroom: (a) => (
    <>
      <path d="M4 25V9M4 18h24v7M4 21h24" {...P} />
      <rect x="7" y="13" width="7" height="5" rx="2" fill="#fff" {...P} />
      <path d="M15 18v-4a1 1 0 0 1 1-1h9a3 3 0 0 1 3 3v2z" fill={a} {...P} />
    </>
  ),
  living: (a) => (
    <>
      <path d="M7 16v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4" fill="#fff" {...P} />
      <path d="M4 16a2 2 0 0 1 4 0v3h16v-3a2 2 0 0 1 4 0v7H4z" fill={a} {...P} />
      <path d="M7 23v3M25 23v3" {...P} />
    </>
  ),
  kitchen: (a) => (
    <>
      <path d="M6 14h20v4a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill={a} {...P} />
      <path d="M3 14h26" {...P} />
      <path d="M12 10c0-2 2-2 2-4M18 10c0-2 2-2 2-4" {...P} />
    </>
  ),
};

export type IconName = keyof typeof icons;

export function Icon({ name, accent = '#8ecae6', size = 28 }: { name: string; accent?: string; size?: number }) {
  const draw = icons[name];
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
      {draw ? draw(accent) : null}
    </svg>
  );
}
