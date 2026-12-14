import type { ReactNode } from 'react';

/** Quiet hover tooltip. */
export function Tip({ text, children, side = 'top' }: { text: string; children: ReactNode; side?: 'top' | 'bottom' | 'left' }) {
  return (
    <span className={`tip tip-${side}`} data-tip={text}>
      {children}
    </span>
  );
}
