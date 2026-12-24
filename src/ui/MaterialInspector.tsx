import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';
import { FINISHES, PALETTE, swatchName, TEXTURES, type TextureKind } from '../lib/palette';
import { ctx2d } from '../lib/textures';
import { STROKE_TOOLS, useAtelier } from '../store/useAtelierStore';
import { ColourChart, Section, Segmented, Slider } from './Controls';
import { drawSample, MaterialBall } from './MaterialBall';

export const CHART = PALETTE.flatMap((g) => g.swatches.map((w) => w.hex));
export const FAMILY = PALETTE[0].swatches.length;

/** Colour, texture and finish controls with a live material preview. */
export function MaterialInspector() {
  const color = useAtelier((s) => s.color);
  const texture = useAtelier((s) => s.texture);
  const finish = useAtelier((s) => s.finish);
  const tool = useAtelier((s) => s.tool);
  const brushSize = useAtelier((s) => s.brushSize);
  const set = useAtelier((s) => s.set);
  const textured = tool === 'texture' || tool === 'material';
  const shown = textured ? texture : 'solid';

  return (
    <div className="mi">
      {STROKE_TOOLS.includes(tool) && (
        <Section title="Size" value={`${Math.round(brushSize * 200)} cm`} className="mi-size">
          <Slider min={0.03} max={0.6} step={0.01} value={brushSize} onChange={(e) => set({ brushSize: parseFloat(e.target.value) })} aria-label="Brush size" />
        </Section>
      )}

      <Section title="Colour" className="mi-colour">
        <ColourChart
          value={color}
          colours={CHART}
          rows={FAMILY}
          onPick={(hex) => {
            set({ color: hex });
            audio.tick('ui');
          }}
          onCustom={(hex) => set({ color: hex })}
        />
      </Section>

      <Section title="Finish" className="mi-finish">
        <div className="material">
          <MaterialBall color={color} texture={shown} finish={finish} />
          <p>
            <strong>{swatchName(color)}</strong>
            {TEXTURES.find((t) => t.id === shown)?.name}, {FINISHES.find((f) => f.id === finish)?.name.toLowerCase()}
          </p>
        </div>
        <Segmented
          label="Finish"
          options={FINISHES}
          value={finish}
          onPick={(id) => {
            set({ finish: id, ...(tool === 'material' ? {} : { tool: 'material' }) });
            audio.tick('ui');
          }}
        />
      </Section>

      <Section title="Texture" className="mi-texture" note={textured ? undefined : 'Choosing one switches to the Texture tool.'}>
        <TextureGrid
          color={color}
          value={textured ? texture : null}
          onPick={(id) => {
            set({ texture: id, ...(textured ? {} : { tool: 'texture' }) });
            audio.tick('ui');
          }}
        />
      </Section>
    </div>
  );
}

export function TextureGrid({ color, value, onPick }: { color: string; value: TextureKind | null; onPick: (id: TextureKind) => void }) {
  return (
    <div className="thumbs">
      {TEXTURES.map((t) => (
        <button key={t.id} className={`thumb ${t.id === value ? 'on' : ''}`} aria-pressed={t.id === value} title={t.hint} onClick={() => onPick(t.id)}>
          <TextureThumb kind={t.id} color={color} />
          <span>{t.name}</span>
        </button>
      ))}
    </div>
  );
}

/** How many metres of each material a thumbnail shows. */
const SPAN: Partial<Record<TextureKind, number>> = { oak: 1, herringbone: 1, travertine: 1.5, zellige: 0.55, linen: 0.16, sisal: 0.2, metal: 0.4, stripes: 0.45, polka: 0.4, terrazzo: 0.5, checker: 0.8, concrete: 1.6, limewash: 1.6, plaster: 1.2 };

export function TextureThumb({ kind, color }: { kind: TextureKind; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  // tiles are drawn at full detail, so only the ones that have been scrolled to are made
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '120px' });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    const id = requestAnimationFrame(() => drawSample(ctx2d(ref.current!), color, kind, SPAN[kind] ?? 1));
    return () => cancelAnimationFrame(id);
  }, [near, kind, color]);
  return <canvas ref={ref} width={144} height={144} />;
}
