import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { swatchName } from '../lib/palette';
import { Icon } from './Icons';

/** A range input whose track fills up to the handle. */
export function Slider({ min, max, value, className = '', ...rest }: { min: number; max: number; value: number } & Omit<InputHTMLAttributes<HTMLInputElement>, 'min' | 'max' | 'value' | 'type'>) {
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return <input type="range" className={className} min={min} max={max} value={value} style={{ '--fill': fill } as React.CSSProperties} {...rest} />;
}

/** One of several, side by side. */
export function Segmented<T extends string>({ options, value, onPick, label }: { options: { id: T; name: string }[]; value: T; onPick: (id: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} className={o.id === value ? 'on' : ''} aria-pressed={o.id === value} onClick={() => onPick(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

/**
 * The colour chart: the current colour with its name, a custom colour, and
 * the chart itself. Pointing at a colour shows its name before it is chosen.
 */
export function ColourChart({
  value,
  colours,
  rows,
  onPick,
  onCustom,
  onCustomDone,
}: {
  value: string;
  colours: string[];
  /** Lay the chart out in columns of this many colours (a family to a column). */
  rows?: number;
  onPick: (hex: string) => void;
  onCustom: (hex: string) => void;
  onCustomDone?: (hex: string) => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const shown = over ?? value;
  const name = swatchName(shown);
  return (
    <div className="chart">
      <div className="chart-now">
        <i style={{ background: shown }} />
        <span>
          <strong>{name.startsWith('#') ? 'Custom colour' : name}</strong>
          <em>{shown.toUpperCase()}</em>
        </span>
        <label className="ghost-btn">
          <Icon.pipette size={16} />
          Custom
          <input type="color" value={value} aria-label="Custom colour" onChange={(e) => onCustom(e.target.value)} onBlur={onCustomDone && ((e) => onCustomDone(e.target.value))} />
        </label>
      </div>
      <div className={`swatches ${rows ? 'by-family' : ''}`} style={rows ? { gridTemplateRows: `repeat(${rows}, auto)` } : undefined} onPointerLeave={() => setOver(null)}>
        {colours.map((hex) => (
          <button
            key={hex}
            className={`swatch ${hex === value ? 'on' : ''}`}
            style={{ background: hex }}
            aria-label={swatchName(hex)}
            aria-pressed={hex === value}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(hex)}
            onClick={() => onPick(hex)}
          />
        ))}
      </div>
    </div>
  );
}

/** A titled block inside a panel. */
export function Section({ title, value, note, className = '', children }: { title: string; value?: ReactNode; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`section ${className}`}>
      <h3>
        {title}
        {value !== undefined && <output>{value}</output>}
      </h3>
      {note && <p className="note">{note}</p>}
      {children}
    </section>
  );
}
