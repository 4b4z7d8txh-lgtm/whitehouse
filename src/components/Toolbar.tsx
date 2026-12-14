import { useMemo } from 'react';
import type { BrushSize, StickerKind, TextureId, ToolId } from '../types';
import { COLORS, SIZES, TEXTURES, TOOLS, isLight } from '../lib/palette';
import { textureTile } from '../lib/textures';
import { Icon } from './Icons';
import { StickerTray } from './StickerTray';

interface Props {
  tool: ToolId;
  color: string;
  size: BrushSize;
  texture: TextureId;
  fillTexture: TextureId;
  stickerKind: StickerKind;
  onTool: (t: ToolId) => void;
  onColor: (hex: string) => void;
  onSize: (s: BrushSize) => void;
  onTexture: (t: TextureId) => void;
  onFillTexture: (t: TextureId) => void;
  onSticker: (k: StickerKind) => void;
}

const SIZED_TOOLS: ToolId[] = ['brush', 'roller', 'spray', 'eraser', 'texture'];

export function Toolbar(p: Props) {
  const showSizes = SIZED_TOOLS.includes(p.tool);
  const showColors = p.tool !== 'eraser' && p.tool !== 'move';
  const showTextures = p.tool === 'texture' || p.tool === 'bucket';

  // Little preview tiles of every pattern in the chosen colour.
  const previews = useMemo(() => {
    const out: Partial<Record<TextureId, string>> = {};
    for (const t of TEXTURES) if (t.id !== 'none') out[t.id] = textureTile(t.id, p.color).toDataURL();
    return out;
  }, [p.color]);

  return (
    <div className="toolbar">
      <section className="panel-block" aria-label="Tools">
        <h2 className="panel-title">Tools</h2>
        <div className="tool-grid">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tool-btn ${p.tool === t.id ? 'is-active' : ''}`}
              aria-pressed={p.tool === t.id}
              onClick={() => p.onTool(t.id)}
            >
              <Icon name={t.id} accent={p.color} size={34} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </section>

      {showSizes && (
        <section className="panel-block" aria-label="Brush size">
          <h2 className="panel-title">Size</h2>
          <div className="size-row">
            {SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`size-btn ${p.size === s.id ? 'is-active' : ''}`}
                aria-pressed={p.size === s.id}
                onClick={() => p.onSize(s.id)}
              >
                <span className="size-dot" style={{ width: s.px * 0.55 + 6, height: s.px * 0.55 + 6, background: p.tool === 'eraser' ? '#fff' : p.color }} />
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {showTextures && (
        <section className="panel-block" aria-label="Patterns">
          <h2 className="panel-title">{p.tool === 'bucket' ? 'Fill with' : 'Pattern'}</h2>
          <div className="texture-grid">
            {TEXTURES.filter((t) => p.tool === 'bucket' || t.id !== 'none').map((t) => {
              const active = p.tool === 'bucket' ? p.fillTexture === t.id : p.texture === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`texture-btn ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => (p.tool === 'bucket' ? p.onFillTexture(t.id) : p.onTexture(t.id))}
                >
                  <span
                    className="texture-swatch"
                    style={t.id === 'none' ? { background: p.color } : { backgroundImage: `url(${previews[t.id]})` }}
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {p.tool === 'sticker' && <StickerTray color={p.color} selected={p.stickerKind} onSelect={p.onSticker} />}

      {showColors && (
        <section className="panel-block" aria-label="Colours">
          <h2 className="panel-title">Colours</h2>
          <div className="color-grid">
            {COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                className={`swatch ${p.color === c.hex ? 'is-active' : ''} ${isLight(c.hex) ? 'is-light' : ''}`}
                style={{ background: c.hex }}
                aria-label={c.name}
                aria-pressed={p.color === c.hex}
                title={c.name}
                onClick={() => p.onColor(c.hex)}
              >
                {p.color === c.hex && <Icon name="check" size={22} />}
              </button>
            ))}
          </div>
        </section>
      )}

      {p.tool === 'eraser' && (
        <p className="panel-note">The eraser makes things white again. It only rubs out the part you start on!</p>
      )}
      {p.tool === 'move' && (
        <p className="panel-note">
          Tap a sticker or decoration to pick it up. Drag it around, or pull the round corner handle to make it bigger.
        </p>
      )}
    </div>
  );
}
