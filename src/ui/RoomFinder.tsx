import { useEffect, useRef, useState } from 'react';
import { rig } from '../controls/input';
import { audio } from '../lib/audio';
import { LEVEL_H, roomSpawn, type RoomDef } from '../scene/plan';
import { cancelCarry } from '../systems/PlacementSystem';
import { getState, useAtelier } from '../store/useAtelierStore';
import { FloorPlan } from './FloorPlan';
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

const FLOORS = ['Ground floor', 'First floor'] as const;

/** Shows which room you are in; open it for the floor plan and tap any room to go there. */
export function RoomFinder() {
  const here = useAtelier((s) => s.here);
  const phase = useAtelier((s) => s.phase);
  const [open, setOpen] = useState(false);
  /** The floor on show where there is only space for one plan. */
  const [level, setLevel] = useState<0 | 1>(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setLevel(rig.position.y > LEVEL_H / 2 ? 1 : 0);
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  if (phase !== 'studio') return null;
  return (
    <div className="room-finder" ref={ref}>
      <button
        className={`rf-button ${open ? 'on' : ''}`}
        onClick={() => {
          setOpen(!open);
          if (document.pointerLockElement) document.exitPointerLock();
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Go to a room"
      >
        <span>{here || 'The house'}</span>
        <Icon.down size={16} />
      </button>
      {open && (
        <div className="popover rf-pop" role="menu" aria-label="Rooms">
          <div className="segmented rf-floors" role="group" aria-label="Floor">
            {FLOORS.map((name, i) => (
              <button key={name} className={level === i ? 'on' : ''} aria-pressed={level === i} onClick={() => setLevel(i as 0 | 1)}>
                {name}
              </button>
            ))}
          </div>
          {FLOORS.map((name, i) => (
            <div key={name} className={`rf-floor ${level === i ? 'on' : ''}`}>
              <h3>{name}</h3>
              <FloorPlan
                level={i as 0 | 1}
                onPick={(r) => {
                  goToRoom(r);
                  setOpen(false);
                }}
              />
            </div>
          ))}
          <button
            role="menuitem"
            className="ghost-btn rf-layout"
            onClick={() => {
              setOpen(false);
              getState().set({ modal: 'layout' });
            }}
          >
            <Icon.layout />
            Change the layout
          </button>
        </div>
      )}
    </div>
  );
}
