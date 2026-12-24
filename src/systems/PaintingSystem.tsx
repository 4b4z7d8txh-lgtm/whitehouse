import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { input } from '../controls/input';
import { audio } from '../lib/audio';
import { swatchName, TEXTURES } from '../lib/palette';
import {
  activeStrokeSurface,
  beginStroke,
  bumpForTexture,
  cellAt,
  endStroke,
  fillSurface,
  flushGpu,
  stamp,
  stampLine,
  surfaces,
  uvToPx,
  type PaintTool,
  type Surface,
} from '../lib/paint';
import { CATALOGUE } from '../scene/Catalogue';
import { getState, PAINT_TOOLS, STROKE_TOOLS } from '../store/useAtelierStore';
import { aim } from './Interaction';
import { updateObject } from './PlacementSystem';

const LABELS: Record<string, string> = {
  brush: 'Brush stroke',
  roller: 'Roller',
  spray: 'Spray',
  eraser: 'Erase',
  texture: 'Texture',
};

/**
 * Turns aim + pointer input into paint: stamps along the stroke for brush-like
 * tools, whole-surface fills for the bucket and material swatch.
 */
export function PaintingSystem() {
  const st = useRef({ surface: null as Surface | null, x: 0, y: 0, cell: -1, sprayT: 0 });

  useFrame((_, dt) => {
    const s = getState();
    const r = st.current;
    const stroking = !!activeStrokeSurface();

    if (input.released || (!input.primary && stroking)) {
      if (stroking) endStroke();
      r.surface = null;
    }

    if (s.mode !== 'paint' || !PAINT_TOOLS.includes(s.tool) || s.carryingId) {
      flushGpu();
      return;
    }

    // whole-surface tools recolour furniture in one tap
    if (input.pressed && !input.claimed && aim.placedId && (s.tool === 'surface' || s.tool === 'bucket' || s.tool === 'material')) {
      input.claimed = true;
      const o = s.objects.find((x) => x.id === aim.placedId);
      const item = o ? CATALOGUE[o.kind] : null;
      if (o && item?.tint) {
        updateObject(o.id, { color: s.color }, true, 'Recolour');
        audio.tick('fill');
        s.notify(`${item.name} · ${swatchName(s.color)}`);
      } else if (item) {
        s.notify(`${item.name} can't be recoloured — try Furnish to change its style`);
      }
    }

    const target = aim.surfaceId ? surfaces.get(aim.surfaceId) ?? null : null;

    if (input.pressed && !input.claimed && target && aim.hit?.uv) {
      input.claimed = true;
      const [px, py] = uvToPx(target, aim.hit.uv);
      if (s.tool === 'surface') {
        s.set({ selectedSurface: target.id, dockOpen: false });
        audio.tick('select');
      } else if (s.tool === 'bucket') {
        fillSurface(target, 'solid', s.color, `Fill ${target.label}`);
        audio.tick('fill');
        s.notify(`${target.label} · ${swatchName(s.color)}`);
      } else if (s.tool === 'material') {
        fillSurface(target, s.texture, s.color, `Material on ${target.label}`, { finish: s.finish, bump: bumpForTexture(s.texture, s.color) });
        audio.tick('fill');
        const tex = TEXTURES.find((t) => t.id === s.texture)?.name ?? '';
        s.notify(`${target.label} · ${tex}, ${swatchName(s.color)}`);
      } else if (STROKE_TOOLS.includes(s.tool)) {
        beginStroke(target, `${LABELS[s.tool]} on ${target.label}`);
        r.surface = target;
        r.cell = cellAt(target, px, py);
        r.x = px;
        r.y = py;
        r.sprayT = 0;
        stamp(target, px, py, opts(r.cell));
        audio.swish(0.8, true);
      }
    } else if (input.primary && r.surface && STROKE_TOOLS.includes(s.tool)) {
      if (target && aim.hit?.uv) {
        const [px, py] = uvToPx(target, aim.hit.uv);
        if (target !== r.surface) {
          endStroke();
          beginStroke(target, `${LABELS[s.tool]} on ${target.label}`);
          r.surface = target;
          r.cell = cellAt(target, px, py);
          stamp(target, px, py, opts(r.cell));
        } else {
          const cell = cellAt(target, px, py);
          let moved = false;
          if (cell !== r.cell) {
            r.cell = cell;
            stamp(target, px, py, opts(cell));
            moved = true;
          } else {
            moved = stampLine(target, r.x, r.y, px, py, opts(cell));
          }
          if (moved) audio.swish(s.tool === 'spray' ? 0.5 : 1);
          if (s.tool === 'spray') {
            r.sprayT += dt;
            if (r.sprayT > 0.035) {
              r.sprayT = 0;
              stamp(target, px, py, opts(cell));
            }
          }
          if (moved || s.tool !== 'spray') {
            r.x = px;
            r.y = py;
          }
        }
      }
    }
    flushGpu();

    function opts(cell: number) {
      return {
        tool: s.tool as PaintTool,
        color: s.color,
        texture: s.texture,
        radius: s.brushSize,
        cell,
      };
    }
  }, -2);

  return null;
}
