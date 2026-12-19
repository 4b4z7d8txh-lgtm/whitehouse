import { useEffect, useRef, useState } from 'react';
import { rig } from '../controls/input';
import { audio } from '../lib/audio';
import { LEVEL_H, ROOMS, roomSpawn, type RoomDef } from '../scene/plan';
import { cancelCarry } from '../systems/PlacementSystem';
import { getState, useAtelier } from '../store/useAtelierStore';
import { Icon } from './Icons';

/** Step straight into a room, just inside its door. */
export function goToRoom(room: RoomDef) {
  const s = getState();
  if (s.carryingId) cancelCarry();
  const p = roomSpawn(room);
  rig.position.set(p.x, room.level * LEVEL_H, p.z);
  rig.velocity.set(0, 0, 0);
  rig.yaw = p.yaw;
  rig.pitch = -0.08;
  s.set({ selectedId: null, selectedSurface: null });
  audio.tick('soft');
}

/** Shows which room you are in; open it to jump to any room in the house. */
export function RoomFinder() {
  const here = useAtelier((s) => s.here);
  const phase = useAtelier((s) => s.phase);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  if (phase !== 'studio') return null;
  const floors: [string, RoomDef[]][] = [
    ['Ground floor', ROOMS.filter((r) => r.level === 0)],
    ['First floor', ROOMS.filter((r) => r.level === 1)],
  ];
  return (
    <div className="room-finder" ref={ref}>
      <button
        className={`rf-pill glass ${open ? 'on' : ''}`}
        onClick={() => {
          setOpen(!open);
          if (document.pointerLockElement) document.exitPointerLock();
        }}
        aria-expanded={open}
        aria-label="Go to a room"
      >
        <Icon.pin size={15} />
        <span>{here || 'The house'}</span>
      </button>
      {open && (
        <div className="rf-pop glass" role="menu">
          {floors.map(([name, rooms]) => (
            <div key={name} className="rf-floor">
              <p className="eyebrow">{name}</p>
              {rooms.map((r) => (
                <button
                  key={r.id}
                  role="menuitem"
                  className={`rf-room ${here === r.name ? 'on' : ''}`}
                  onClick={() => {
                    goToRoom(r);
                    setOpen(false);
                  }}
                >
                  {r.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
