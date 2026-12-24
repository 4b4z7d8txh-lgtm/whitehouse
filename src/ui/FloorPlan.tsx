import { memo, useEffect, useRef, useState } from 'react';
import { rig } from '../controls/input';
import { CATALOGUE, sizeOf } from '../scene/Catalogue';
import { BOUNDS, LEVEL_H, OUTER, PLAN, T, type Opening, type Plan, type RoomDef } from '../scene/plan';
import { useAtelier, type PlacedObject } from '../store/useAtelierStore';

const EDGE = OUTER + 0.12;
const X0 = BOUNDS.x0 - EDGE;
const Z0 = BOUNDS.z0 - EDGE;
const W = BOUNDS.x1 - BOUNDS.x0 + EDGE * 2;
const H = BOUNDS.z1 - BOUNDS.z0 + EDGE * 2;

/** Where each room's name sits, in metres; the middle of its largest rectangle unless furniture needs it elsewhere. */
const middle = (r: RoomDef) => {
  const big = [...r.rects].sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
  const x1 = r.hole && r.hole.x1 >= big.x1 ? r.hole.x0 : big.x1; // keep clear of the stairs
  return { x: (big.x0 + x1) / 2, z: (big.z0 + big.z1) / 2, w: x1 - big.x0 };
};

const ROUND = new Set(['coffeeTable_1', 'diningTable_1', 'footstool_0', 'rug_0', 'plant_0', 'plant_1', 'stool_0', 'floorLamp_0', 'coatStand_0', 'sideTable_0', 'barStool_0', 'barStool_1', 'officeChair_0']);

/** A piece of furniture seen from above. */
function Footprint({ o }: { o: PlacedObject }) {
  const [w, , d] = sizeOf(o.kind, o.variant).map((m) => m * o.scale);
  const turn = (-2 * Math.atan2(o.quaternion[1], o.quaternion[3]) * 180) / Math.PI;
  const round = ROUND.has(`${o.kind}_${o.variant}`);
  const soft = o.kind === 'sofa' || o.kind === 'cornerSofa' || o.kind === 'armchair';
  return (
    <g transform={`translate(${o.position[0]} ${o.position[2]}) rotate(${turn})`} className={o.kind === 'rug' ? 'fp-rug' : 'fp-piece'}>
      {o.kind === 'cornerSofa' ? (
        <path d={`M${-w / 2} ${-d / 2}H${w / 2}V${o.variant ? d * 0.04 : d / 2}H${o.variant ? -w * 0.16 : w * 0.16}V${o.variant ? d / 2 : d * 0.04}H${-w / 2}Z`} />
      ) : round ? (
        <ellipse rx={w / 2} ry={d / 2} />
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={0.05} />
      )}
      {soft && <path d={`M${-w / 2} ${-d / 2 + 0.24}H${w / 2}`} />}
      {o.kind === 'bed' && (
        <>
          {(o.variant ? [-w / 4, w / 4] : [0]).map((x) => (
            <rect key={x} x={x - w * (o.variant ? 0.19 : 0.36)} y={-d / 2 + 0.16} width={w * (o.variant ? 0.38 : 0.72)} height={0.36} rx={0.08} />
          ))}
          <path d={`M${-w / 2} ${-d / 2 + 0.72}H${w / 2}`} />
        </>
      )}
      {o.kind === 'bath' && <rect x={-w / 2 + 0.08} y={-d / 2 + 0.08} width={w - 0.16} height={d - 0.16} rx={0.24} />}
      {o.kind === 'shower' && <path d={`M${-w / 2} ${-d / 2}L${w / 2} ${d / 2}M${w / 2} ${-d / 2}L${-w / 2} ${d / 2}`} />}
      {(o.kind === 'sinkUnit' || o.kind === 'basin') && <rect x={-w * 0.32} y={-d * 0.26} width={w * 0.64} height={d * 0.56} rx={0.07} />}
      {o.kind === 'cooker' && [-1, 1].flatMap((x) => [-1, 1].map((z) => <circle key={`${x}${z}`} cx={x * w * 0.22} cy={z * d * 0.2} r={0.085} />))}
    </g>
  );
}

/** Doors swing open and windows sit in the wall as on an architect's drawing. */
function OpeningMark({ o }: { o: Opening }) {
  const outside = Math.abs(o.at) === 5;
  const mid = outside ? o.at + (Math.sign(o.at) * OUTER) / 2 : o.at;
  const thick = outside ? OUTER : T;
  const line = (at: number, a = o.from, b = o.to) => (o.axis === 'x' ? `M${at} ${a}V${b}` : `M${a} ${at}H${b}`);
  const w = o.to - o.from;
  const s = o.swing ?? 1;
  return (
    <>
      <path d={line(mid)} strokeWidth={thick + 0.03} className="fp-gap" />
      {o.kind === 'window' && <path d={`${line(mid - thick / 2)}${line(mid)}${line(mid + thick / 2)}`} className="fp-fine" />}
      {(o.kind === 'door' || o.kind === 'front') && (
        <path
          className="fp-fine"
          d={
            o.axis === 'x'
              ? `M${o.at} ${o.from}H${o.at + s * w}A${w} ${w} 0 0 ${s > 0 ? 1 : 0} ${o.at} ${o.to}`
              : `M${o.from} ${o.at}V${o.at + s * w}A${w} ${w} 0 0 ${s > 0 ? 0 : 1} ${o.to} ${o.at}`
          }
        />
      )}
    </>
  );
}

/** Walls, doors, windows and stairs of a layout never change, so they are drawn once. */
const Shell = memo(function Shell({ plan, level }: { plan: Plan; level: 0 | 1 }) {
  const { x0, x1, zTop, zBottom, steps, open } = plan.stairs;
  const treads = Array.from({ length: steps + 1 }, (_, i) => zTop + ((zBottom - zTop) * i) / steps);
  const mid = (x0 + x1) / 2;
  return (
    <>
      <path className="fp-fine" d={treads.map((z) => `M${x0} ${z}H${x1}`).join('') + `M${open < 0 ? x0 : x1} ${zTop}V${zBottom}`} />
      <path className="fp-way" d={`M${mid} ${zBottom - 0.15}V${zTop + 0.3}m-.16 .22l.16 -.22l.16 .22`} />
      <rect x={BOUNDS.x0 - OUTER / 2} y={BOUNDS.z0 - OUTER / 2} width={10 + OUTER} height={10 + OUTER} className="fp-wall" strokeWidth={OUTER} />
      {plan.faces
        .filter((f) => f.level === level && !f.exterior)
        .map((f, i) => (
          <path key={i} className="fp-wall" strokeWidth={T} d={f.axis === 'x' ? `M${f.line} ${f.s0}V${f.s1}` : `M${f.s0} ${f.line}H${f.s1}`} />
        ))}
      {plan.openings
        .filter((o) => o.level === level)
        .map((o, i) => (
          <OpeningMark key={i} o={o} />
        ))}
    </>
  );
});

/** What stands on a floor, rugs underneath. */
const Furniture = memo(function Furniture({ objects, level }: { objects: PlacedObject[]; level: 0 | 1 }) {
  const base = level * LEVEL_H;
  return (
    <>
      {objects
        .filter((o) => {
          const y = o.position[1] - base;
          return CATALOGUE[o.kind].mount === 'floor' && y > -0.5 && y < 0.25 && o.kind !== 'cushion' && o.kind !== 'vase';
        })
        .sort((a, b) => +(b.kind === 'rug') - +(a.kind === 'rug'))
        .map((o) => (
          <Footprint key={o.id} o={o} />
        ))}
    </>
  );
});

/** A floor of any layout, only to look at. Without names it can be very small. */
export function PlanPicture({ plan, objects, level, names = false }: { plan: Plan; objects: PlacedObject[]; level: 0 | 1; names?: boolean }) {
  const rooms = plan.rooms.filter((r) => r.level === level);
  return (
    <div className={`plan still ${names ? '' : 'small'}`} role="img" aria-label={`${plan.layout.name}, ${level ? 'first' : 'ground'} floor: ${rooms.map((r) => r.name).join(', ')}`}>
      <svg viewBox={`${X0} ${Z0} ${W} ${H}`} aria-hidden>
        {rooms.map((r) => (
          <path key={r.id} className="fp-room" d={outline(r)} />
        ))}
        <Furniture objects={objects} level={level} />
        <Shell plan={plan} level={level} />
      </svg>
      {names &&
        rooms.map((r) => (
          <span key={r.id} className="fp-name" style={nameAt(r)}>
            {r.name}
          </span>
        ))}
    </div>
  );
}

const outline = (r: RoomDef) => r.rects.map((q) => `M${q.x0} ${q.z0}H${q.x1}V${q.z1}H${q.x0}Z`).join('');
const nameAt = (r: RoomDef) => {
  const m = middle(r);
  return { left: `${((m.x - X0) / W) * 100}%`, top: `${((m.z - Z0) / H) * 100}%`, maxWidth: `${((m.w - 0.1) / W) * 100}%` };
};

/** One floor of the house from above, furnished as it stands now. Tap a room to go there. */
export function FloorPlan({ level, onPick }: { level: 0 | 1; onPick: (room: RoomDef) => void }) {
  const here = useAtelier((s) => s.here);
  const objects = useAtelier((s) => s.objects);
  const [over, setOver] = useState<string | null>(null);
  const you = useRef<SVGGElement>(null);
  useEffect(() => {
    let id = 0;
    const place = () => {
      const g = you.current;
      if (g) {
        const upstairs = rig.position.y > LEVEL_H / 2;
        g.style.display = upstairs === (level === 1) ? '' : 'none';
        g.setAttribute('transform', `translate(${rig.position.x} ${rig.position.z}) rotate(${(-rig.yaw * 180) / Math.PI})`);
      }
      id = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(id);
  }, [level]);
  const rooms = PLAN.rooms.filter((r) => r.level === level);
  return (
    <div className="plan">
      <svg viewBox={`${X0} ${Z0} ${W} ${H}`} aria-hidden>
        {rooms.map((r) => (
          <path
            key={r.id}
            className={`fp-room ${here === r.name ? 'here' : ''} ${over === r.id ? 'over' : ''}`}
            d={outline(r)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(r.id)}
            onPointerLeave={() => setOver(null)}
            onClick={() => onPick(r)}
          />
        ))}
        <g className="fp-still">
          <Furniture objects={objects} level={level} />
          <Shell plan={PLAN} level={level} />
        </g>
      </svg>
      {rooms.map((r) => (
          <button
            key={r.id}
            role="menuitem"
            className={`fp-name ${here === r.name ? 'on' : ''} ${over === r.id ? 'over' : ''}`}
            style={nameAt(r)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(r.id)}
            onPointerLeave={() => setOver(null)}
            onClick={() => onPick(r)}
          >
            {r.name}
          </button>
      ))}
      <svg viewBox={`${X0} ${Z0} ${W} ${H}`} className="fp-you" aria-hidden>
        <g ref={you}>
          <path d="M0 0L-.62 -1.15A1.31 1.31 0 0 1 .62 -1.15Z" />
          <circle r=".2" />
        </g>
      </svg>
    </div>
  );
}
