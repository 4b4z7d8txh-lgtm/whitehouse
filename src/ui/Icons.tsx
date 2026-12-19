import type { ReactNode } from 'react';

const P = (d: ReactNode) => (props: { size?: number }) => (
  <svg
    width={props.size ?? 18}
    height={props.size ?? 18}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.3}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {d}
  </svg>
);

export const Icon = {
  brush: P(
    <>
      <path d="M14.5 4.5 19.5 9.5 11 18l-5-5z" />
      <path d="M6 13c-1.5 1.5-2 3-2 5 2 0 3.5-.5 5-2" />
      <path d="M16.8 6.8 18.6 5" />
    </>,
  ),
  roller: P(
    <>
      <rect x="4" y="3.5" width="13" height="5" rx="1.2" />
      <path d="M17 6h2.5v5H11v3" />
      <rect x="9.8" y="14" width="2.4" height="7" rx=".8" />
    </>,
  ),
  spray: P(
    <>
      <rect x="7" y="9" width="8" height="12" rx="1.5" />
      <path d="M9 9V6.5h4V9M11 6.5V4.5h3" />
      <path d="M18 4.5h.01M20 6.5h.01M18 8.5h.01M20.5 3h.01" />
    </>,
  ),
  bucket: P(
    <>
      <path d="m5 11 7-7 7 7-7 7z" />
      <path d="M5 11h14" />
      <path d="M20 15c0 1.2-.7 2.5-1.5 2.5S17 16.2 17 15s1.5-2.8 1.5-2.8S20 13.8 20 15z" />
    </>,
  ),
  eraser: P(
    <>
      <path d="m8.5 19-4-4 9.5-9.5 6 6L13 18" />
      <path d="M8.5 19H20M8 10.5l6 6" />
    </>,
  ),
  texture: P(
    <>
      <rect x="4" y="3.5" width="13" height="5" rx="1.2" />
      <path d="M17 6h2.5v5H11v3M6.5 3.5l3 5M10 3.5l3 5M13.5 3.5l3 5" />
      <rect x="9.8" y="14" width="2.4" height="7" rx=".8" />
    </>,
  ),
  material: P(
    <>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M5 10.5c3 1.5 11 1.5 14 0M7.5 6.5c2 3 2 8 0 11" />
      <path d="M15.5 6.8a4 4 0 0 1 2 2.8" />
    </>,
  ),
  place: P(
    <>
      <rect x="5" y="4" width="14" height="16" rx="1" />
      <rect x="8" y="7" width="8" height="10" />
    </>,
  ),
  move: P(
    <>
      <path d="M12 3v18M3 12h18" />
      <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </>,
  ),
  undo: P(
    <>
      <path d="M9 8 5 12l4 4" />
      <path d="M5 12h9.5a4.5 4.5 0 0 1 0 9H12" />
    </>,
  ),
  redo: P(
    <>
      <path d="m15 8 4 4-4 4" />
      <path d="M19 12H9.5a4.5 4.5 0 0 0 0 9H12" />
    </>,
  ),
  gallery: P(
    <>
      <rect x="3.5" y="4.5" width="7" height="6" rx=".8" />
      <rect x="13.5" y="4.5" width="7" height="6" rx=".8" />
      <rect x="3.5" y="13.5" width="7" height="6" rx=".8" />
      <rect x="13.5" y="13.5" width="7" height="6" rx=".8" />
    </>,
  ),
  camera: P(
    <>
      <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>,
  ),
  focus: P(
    <>
      <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" />
      <circle cx="12" cy="12" r="1.5" />
    </>,
  ),
  sound: P(
    <>
      <path d="M5 10h3l4-4v12l-4-4H5z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>,
  ),
  mute: P(
    <>
      <path d="M5 10h3l4-4v12l-4-4H5z" />
      <path d="m16 10 4 4M20 10l-4 4" />
    </>,
  ),
  menu: P(
    <>
      <path d="M5 8h14M5 12h14M5 16h14" />
    </>,
  ),
  close: P(<path d="M6 6l12 12M18 6 6 18" />),
  rotateL: P(
    <>
      <path d="M5 5v4.5h4.5" />
      <path d="M5.5 9.5A7.5 7.5 0 1 1 6 15" />
    </>,
  ),
  rotateR: P(
    <>
      <path d="M19 5v4.5h-4.5" />
      <path d="M18.5 9.5A7.5 7.5 0 1 0 18 15" />
    </>,
  ),
  scale: P(
    <>
      <path d="M4 20 20 4M14 4h6v6M10 20H4v-6" />
    </>,
  ),
  trash: P(
    <>
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
    </>,
  ),
  copy: P(
    <>
      <rect x="8" y="8" width="11" height="11" rx="1" />
      <path d="M16 8V5H5v11h3" />
    </>,
  ),
  hand: P(
    <>
      <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5A5.5 5.5 0 0 1 6 17.4L4.5 14a1.4 1.4 0 0 1 2.4-1.4L8 14" />
    </>,
  ),
  sun: P(
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </>,
  ),
  wall: P(
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9 4.5v5M15 9.5v5M9 14.5v5" />
    </>,
  ),
  walk: P(
    <>
      <path d="M8.2 4.2c1.6-.4 2.8 1 2.9 3.2.1 2.2-.6 4-1.9 4.3-1.3.3-2.4-1.1-2.6-3.1-.2-2.1.2-4 1.6-4.4z" />
      <path d="M7.2 14.2l3.2-.6.4 2.1a1.6 1.6 0 0 1-3.2.6z" />
      <path d="M15.8 8.2c1.4.3 1.8 2.3 1.6 4.4-.2 2-1.3 3.4-2.6 3.1-1.3-.3-2-2.1-1.9-4.3.1-2.2 1.3-3.6 2.9-3.2z" />
      <path d="M13.6 18.2l3.2.6-.4 2.1a1.6 1.6 0 0 1-3.2-.6z" />
    </>,
  ),
  plus: P(<path d="M12 5v14M5 12h14" />),
  sofa: P(
    <>
      <path d="M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11" />
      <path d="M3.5 12.5a1.5 1.5 0 0 1 3 0V14h11v-1.5a1.5 1.5 0 0 1 3 0V17h-17z" />
      <path d="M5.5 17v2M18.5 17v2" />
    </>,
  ),
  pin: P(
    <>
      <path d="M12 21s-6-5.3-6-10.5a6 6 0 0 1 12 0C18 15.7 12 21 12 21z" />
      <circle cx="12" cy="10.5" r="2.2" />
    </>,
  ),
  pointer: P(<path d="M6 4l12 6.5-5.2 1.6L10.5 18z" />),
  pipette: P(
    <>
      <path d="m14 6 4 4M6 18l8.5-8.5" />
      <path d="m13 5 1.5-1.5a2.1 2.1 0 0 1 3 3L16 8" />
      <path d="M6 18l-1.5 1.5" />
    </>,
  ),
};

export type IconName = keyof typeof Icon;
