import { useEffect, useRef } from 'react';
import { audio } from '../lib/audio';
import { FINISHES, finishParams, PALETTE, swatchName, TEXTURES, type TextureKind } from '../lib/palette';
import { ctx2d, getTile, hexToRgb, shade } from '../lib/textures';
import { useAtelier } from '../store/useAtelierStore';
import { Tip } from './Tip';
import { Icon } from './Icons';

/** Colour, texture and finish controls with a live material preview. */
export function MaterialInspector() {
  const color = useAtelier((s) => s.color);
  const texture = useAtelier((s) => s.texture);
  const finish = useAtelier((s) => s.finish);
  const tool = useAtelier((s) => s.tool);
  const brushSize = useAtelier((s) => s.brushSize);
  const set = useAtelier((s) => s.set);
  const textureMatters = tool === 'texture' || tool === 'material';
  const sizeMatters = tool !== 'bucket' && tool !== 'material';

  return (
    <div className="mi">
      <section className="mi-col mi-palette">
        <header className="eyebrow">
          Colour <span className="mi-current">{swatchName(color)}</span>
        </header>
        <div className="palette">
          {PALETTE.map((g) => (
            <div className="palette-row" key={g.name}>
              {g.swatches.map((w) => (
                <Tip key={w.hex} text={w.name}>
                  <button
                    className={`swatch ${w.hex === color ? 'on' : ''}`}
                    style={{ background: w.hex }}
                    aria-label={w.name}
                    onClick={() => {
                      set({ color: w.hex });
                      audio.tick('ui');
                    }}
                  />
                </Tip>
              ))}
            </div>
          ))}
        </div>
        <label className="custom-colour">
          <span className="swatch custom" style={{ background: color }}>
            <Icon.pipette size={13} />
          </span>
          <span>Custom colour</span>
          <input type="color" value={color} onChange={(e) => set({ color: e.target.value })} aria-label="Custom colour" />
        </label>
      </section>

      <section className={`mi-col mi-textures ${textureMatters ? '' : 'muted'}`}>
        <header className="eyebrow">Texture {textureMatters ? '' : <em>· for texture roller & material</em>}</header>
        <div className="textures">
          {TEXTURES.map((t) => (
            <Tip key={t.id} text={t.hint}>
              <button
                className={`texture ${t.id === texture ? 'on' : ''}`}
                onClick={() => {
                  set({ texture: t.id, ...(tool === 'material' || tool === 'texture' ? {} : { tool: 'texture' }) });
                  audio.tick('ui');
                }}
              >
                <TextureThumb kind={t.id} color={color} />
                <span>{t.name}</span>
              </button>
            </Tip>
          ))}
        </div>
      </section>

      <section className="mi-col mi-finish">
        <MaterialPreview color={color} texture={textureMatters ? texture : 'solid'} finish={finish} />
        <header className="eyebrow">Finish</header>
        <div className="segmented small">
          {FINISHES.map((f) => (
            <button
              key={f.id}
              className={f.id === finish ? 'on' : ''}
              onClick={() => {
                set({ finish: f.id, ...(tool === 'material' ? {} : { tool: 'material' }) });
                audio.tick('ui');
              }}
            >
              {f.name}
            </button>
          ))}
        </div>
        <div className={`size ${sizeMatters ? '' : 'muted'}`}>
          <header className="eyebrow">
            Size <span className="mi-current">{Math.round(brushSize * 200)} cm</span>
          </header>
          <input
            type="range"
            min={0.03}
            max={0.6}
            step={0.01}
            value={brushSize}
            onChange={(e) => set({ brushSize: parseFloat(e.target.value) })}
            aria-label="Brush size"
          />
        </div>
      </section>
    </div>
  );
}

export function TextureThumb({ kind, color }: { kind: TextureKind; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = ctx2d(c);
    const id = requestAnimationFrame(() => {
      const ppm = kind === 'oak' || kind === 'travertine' || kind === 'herringbone' ? 120 : kind === 'zellige' ? 160 : 200;
      const tile = getTile(kind, color, ppm);
      ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
      ctx.fillRect(0, 0, c.width, c.height);
    });
    return () => cancelAnimationFrame(id);
  }, [kind, color]);
  return <canvas ref={ref} width={88} height={88} className="texture-thumb" />;
}

/** A small rendered sphere showing colour, texture and finish together. */
export function MaterialPreview({ color, texture, finish }: { color: string; texture: TextureKind; finish: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = ctx2d(c);
    const S = c.width;
    const R = S * 0.38;
    const cx = S / 2;
    const cy = S * 0.46;
    const fp = finishParams(finish as never);
    const raf = requestAnimationFrame(() => {
      ctx.clearRect(0, 0, S, S);
      // contact shadow
      const sh = ctx.createRadialGradient(cx, cy + R * 1.05, 0, cx, cy + R * 1.05, R * 0.95);
      sh.addColorStop(0, 'rgba(40,32,24,0.28)');
      sh.addColorStop(1, 'rgba(40,32,24,0)');
      ctx.fillStyle = sh;
      ctx.save();
      ctx.scale(1, 0.22);
      ctx.fillRect(0, (cy + R * 1.05) / 0.22 - R, S, R * 2);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      // pattern, compressed toward the rim for a spherical read
      const tile = getTile(texture, color, 260);
      const pat = ctx.createPattern(tile, 'repeat')!;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, S, S);
      const metallic = fp.metalness > 0.5;
      // diffuse shading
      const d = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R * 1.05);
      d.addColorStop(0, 'rgba(255,250,240,0.18)');
      d.addColorStop(0.55, 'rgba(0,0,0,0)');
      d.addColorStop(1, metallic ? 'rgba(10,8,6,0.62)' : 'rgba(30,22,14,0.48)');
      ctx.fillStyle = d;
      ctx.fillRect(0, 0, S, S);
      // rim light
      const rim = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R);
      rim.addColorStop(0, 'rgba(255,255,255,0)');
      rim.addColorStop(1, `rgba(255,248,236,${0.1 + (1 - fp.roughness) * 0.15})`);
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, S, S);
      // specular
      const gloss = 1 - fp.roughness;
      const spR = R * (0.12 + fp.roughness * 0.55);
      const [r, g, b] = metallic ? hexToRgb(shade(color, 0.5)) : [255, 252, 246];
      const sp = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, 0, cx - R * 0.38, cy - R * 0.42, spR);
      sp.addColorStop(0, `rgba(${r},${g},${b},${0.25 + gloss * 0.7})`);
      sp.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = sp;
      ctx.fillRect(0, 0, S, S);
      ctx.restore();
      // hairline
      ctx.strokeStyle = 'rgba(43,41,37,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
      ctx.stroke();
    });
    return () => cancelAnimationFrame(raf);
  }, [color, texture, finish]);
  return <canvas ref={ref} width={168} height={168} className="preview-sphere" aria-label="Material preview" />;
}
