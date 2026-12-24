import type { ReactNode } from 'react';

/** A label that appears when the pointer rests on a button. */
export function Tip({
  text,
  children,
  side = 'top',
  className = '',
}: {
  text: string;
  children: ReactNode;
  side?: 'top' | 'bottom';
  className?: string;
}) {
  return (
    <span className={`tip tip-${side} ${className}`} data-tip={text}>
      {children}
    </span>
  );
}
