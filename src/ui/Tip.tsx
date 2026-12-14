import type { ReactNode } from 'react';

/** Quiet hover tooltip. */
export function Tip({
  text,
  children,
  side = 'top',
  className = '',
}: {
  text: string;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left';
  className?: string;
}) {
  return (
    <span className={`tip tip-${side} ${className}`} data-tip={text}>
      {children}
    </span>
  );
}
