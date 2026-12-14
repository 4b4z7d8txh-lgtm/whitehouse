import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import type { PaintEntry, PlacedItem, StickerKind, TextureId, ToolId } from '../types';
import type { RoomPainter } from '../lib/painter';
import { ROOM_H, ROOM_W } from '../lib/rooms';
import { stickerDef } from '../lib/stickers';

export const MIN_SCALE = 0.4;
export const MAX_SCALE = 3;

interface Props {
  painter: RoomPainter;
  tool: ToolId;
  color: string;
  size: number;
  texture: TextureId;
  fillTexture: TextureId;
  stickerKind: StickerKind;
  items: PlacedItem[];
  selectedId: string | null;
  newestId: string | null;
  itemsLayerRef: Ref<SVGGElement>;
  onSelect: (id: string | null) => void;
  onItemsLive: (items: PlacedItem[]) => void;
  onItemsCommit: (before: PlacedItem[], after: PlacedItem[]) => void;
  onPaint: (entry: PaintEntry, regionLabel: string) => void;
  onPlace: (x: number, y: number) => void;
}

type Gesture =
  | { mode: 'paint'; pointerId: number }
  | {
      mode: 'drag' | 'resize';
      pointerId: number;
      id: string;
      start: { x: number; y: number };
      orig: PlacedItem;
      before: PlacedItem[];
      moved: boolean;
    };

const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

export function ItemArt({ item }: { item: PlacedItem }) {
  const def = stickerDef(item.kind);
  return (
    <g transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) scale(${(item.flip ? -item.scale : item.scale).toFixed(3)} ${item.scale.toFixed(3)})`}>
      {def.render(item.color)}
    </g>
  );
}

export function RoomCanvas(props: Props) {
  const { painter, tool, items, selectedId, newestId, itemsLayerRef } = props;
  const layersRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const sprayTimer = useRef<number | null>(null);
  // Keep the latest props for pointer handlers without re-binding.
  const latest = useRef(props);
  latest.current = props;

  // Mount the painter's three canvases once.
  useEffect(() => {
    const host = layersRef.current;
    if (!host) return;
    host.append(painter.base, painter.paint, painter.outline);
    return () => {
      painter.base.remove();
      painter.paint.remove();
      painter.outline.remove();
    };
  }, [painter]);

  useEffect(() => () => stopSpray(), []);

  function stopSpray() {
    if (sprayTimer.current !== null) {
      window.clearInterval(sprayTimer.current);
      sprayTimer.current = null;
    }
  }

  function toRoom(e: { clientX: number; clientY: number }) {
    const r = stageRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * ROOM_W,
      y: ((e.clientY - r.top) / r.height) * ROOM_H,
    };
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (gesture.current) return; // ignore extra fingers
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const p = latest.current;
    const pt = toRoom(e);
    const target = e.target as Element;

    if (p.tool === 'move') {
      const handle = target.closest('[data-handle]');
      const itemEl = target.closest('[data-item-id]');
      const id = handle ? p.selectedId : itemEl?.getAttribute('data-item-id') ?? null;
      const item = id ? p.items.find((i) => i.id === id) : undefined;
      if (!item) {
        p.onSelect(null);
        return;
      }
      p.onSelect(item.id);
      gesture.current = {
        mode: handle ? 'resize' : 'drag',
        pointerId: e.pointerId,
        id: item.id,
        start: pt,
        orig: item,
        before: p.items,
        moved: false,
      };
      stageRef.current!.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }

    if (p.tool === 'sticker') {
      p.onPlace(pt.x, pt.y);
      return;
    }

    const region = painter.hit(pt.x, pt.y);
    if (region < 0) return;

    if (p.tool === 'bucket') {
      const entry = painter.fill(region, p.color, p.fillTexture);
      if (entry) p.onPaint(entry, painter.regionLabel(region));
      return;
    }

    painter.beginStroke(region, pt.x, pt.y, { tool: p.tool, color: p.color, size: p.size, texture: p.texture });
    gesture.current = { mode: 'paint', pointerId: e.pointerId };
    stageRef.current!.setPointerCapture(e.pointerId);
    if (p.tool === 'spray') {
      stopSpray();
      sprayTimer.current = window.setInterval(() => painter.sprayTick(), 45);
    }
    e.preventDefault();
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const pt = toRoom(e);
    if (g.mode === 'paint') {
      // Use coalesced events for smooth lines on fast devices.
      const native = e.nativeEvent as PointerEvent;
      const events = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
      if (events.length > 1) {
        for (const ce of events) {
          const cp = toRoom(ce);
          painter.strokeTo(cp.x, cp.y);
        }
      } else {
        painter.strokeTo(pt.x, pt.y);
      }
      return;
    }
    const p = latest.current;
    let updated: PlacedItem;
    if (g.mode === 'drag') {
      updated = {
        ...g.orig,
        x: Math.min(ROOM_W, Math.max(0, g.orig.x + pt.x - g.start.x)),
        y: Math.min(ROOM_H, Math.max(0, g.orig.y + pt.y - g.start.y)),
      };
    } else {
      const d0 = Math.hypot(g.start.x - g.orig.x, g.start.y - g.orig.y) || 1;
      const d1 = Math.hypot(pt.x - g.orig.x, pt.y - g.orig.y);
      updated = { ...g.orig, scale: clampScale(g.orig.scale * (d1 / d0)) };
    }
    g.moved = true;
    p.onItemsLive(p.items.map((i) => (i.id === g.id ? updated : i)));
  }

  function endGesture(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gesture.current = null;
    stopSpray();
    if (stageRef.current?.hasPointerCapture(e.pointerId)) stageRef.current.releasePointerCapture(e.pointerId);
    const p = latest.current;
    if (g.mode === 'paint') {
      const entry = painter.endStroke();
      if (entry) p.onPaint(entry, '');
      return;
    }
    if (g.moved) p.onItemsCommit(g.before, p.items);
  }

  const selected = items.find((i) => i.id === selectedId);
  const selDef = selected ? stickerDef(selected.kind) : null;

  return (
    <div
      ref={stageRef}
      className={`room-stage tool-${tool}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onContextMenu={(e) => e.preventDefault()}
      role="img"
      aria-label="Your room. Tap or drag to decorate."
    >
      <div ref={layersRef} className="layers" />
      <svg className="items-overlay" viewBox={`0 0 ${ROOM_W} ${ROOM_H}`} preserveAspectRatio="none">
        <g ref={itemsLayerRef}>
          {items.map((item) => (
            <g key={item.id} data-item-id={item.id} className="item">
              <g className={item.id === newestId ? 'pop' : undefined} style={{ transformOrigin: `${item.x}px ${item.y}px` }}>
                <ItemArt item={item} />
              </g>
            </g>
          ))}
        </g>
        {/* Invisible grab areas so small stickers are easy to pick up. */}
        {tool === 'move' && (
          <g>
            {items.map((item) => {
              const d = stickerDef(item.kind);
              const w = Math.max(d.w * item.scale, 70);
              const h = Math.max(d.h * item.scale, 70);
              return (
                <rect key={item.id} data-item-id={item.id} className="grab" x={item.x - w / 2} y={item.y - h / 2} width={w} height={h} rx={12} />
              );
            })}
          </g>
        )}
        {tool === 'move' && selected && selDef && (
          <g className="selection">
            <rect
              x={selected.x - (selDef.w * selected.scale) / 2 - 8}
              y={selected.y - (selDef.h * selected.scale) / 2 - 8}
              width={selDef.w * selected.scale + 16}
              height={selDef.h * selected.scale + 16}
              rx={14}
            />
            <g
              data-handle="resize"
              transform={`translate(${selected.x + (selDef.w * selected.scale) / 2 + 8} ${selected.y + (selDef.h * selected.scale) / 2 + 8})`}
            >
              <circle r={26} />
              <path d="M-9 -9 L9 9 M9 1 V9 H1 M-9 -1 V-9 H-1" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
