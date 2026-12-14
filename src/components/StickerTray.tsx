import type { StickerKind } from '../types';
import { STICKERS, type StickerDef } from '../lib/stickers';

interface Props {
  color: string;
  selected: StickerKind;
  onSelect: (k: StickerKind) => void;
}

function Preview({ def, color }: { def: StickerDef; color: string }) {
  const pad = 8;
  return (
    <svg
      className="sticker-preview"
      viewBox={`${-def.w / 2 - pad} ${-def.h / 2 - pad} ${def.w + pad * 2} ${def.h + pad * 2}`}
      aria-hidden="true"
    >
      {def.render(color)}
    </svg>
  );
}

/** Stickers and decorations to stamp into the room. They use the chosen colour. */
export function StickerTray({ color, selected, onSelect }: Props) {
  const groups: { title: string; items: StickerDef[] }[] = [
    { title: 'Decorations', items: STICKERS.filter((s) => s.category === 'decor') },
    { title: 'Stickers', items: STICKERS.filter((s) => s.category === 'sticker') },
  ];
  return (
    <>
      {groups.map((g) => (
        <section className="panel-block" key={g.title} aria-label={g.title}>
          <h2 className="panel-title">{g.title}</h2>
          <div className="sticker-grid">
            {g.items.map((s) => (
              <button
                key={s.kind}
                type="button"
                className={`sticker-btn ${selected === s.kind ? 'is-active' : ''}`}
                aria-pressed={selected === s.kind}
                onClick={() => onSelect(s.kind)}
              >
                <Preview def={s} color={color} />
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
