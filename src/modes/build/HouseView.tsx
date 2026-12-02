import { useDndContext, useDroppable } from '@dnd-kit/core';
import { mapLabel } from '../../components/HouseMap';
import { Icon, useNarrow } from '../../components/ui';
import { isDecided } from '../../model/budget';
import { formatIn } from '../../model/geometry';
import { offPlan } from '../../model/house';
import type { Room } from '../../model/types';
import { useStore } from '../../store';
import { EDIT_PAD, RoomOnPlan } from './PlanEditor';

const PAD = 10;

export function houseExtent(rooms: Room[], editing: boolean) {
  const pad = editing ? EDIT_PAD : PAD;
  const right = Math.max(...rooms.map((r) => r.map.x + r.map.w)), bottom = Math.max(...rooms.map((r) => r.map.y + r.map.h));
  return { w: right + pad * 2, h: bottom + pad * 2, pad };
}

function HouseRoom({ room, small }: { room: Room; small: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `house:${room.id}`, data: { type: 'room', roomId: room.id } });
  const { active } = useDndContext();
  const textures = useStore((s) => s.textures);
  const openRoom = useStore((s) => s.openRoom);
  const { x, y, w, h } = room.map;
  const size = small ? 23 : 14;
  return (
    <g
      ref={setNodeRef as unknown as (el: SVGGElement | null) => void} className="house-room" role="button" tabIndex={0} aria-label={`Open ${room.name}`}
      onClick={() => openRoom(room.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRoom(room.id); } }}
    >
      <title>{room.name}</title>
      <RoomOnPlan room={room} textures={textures} />
      <rect className="house-hit" data-ui x={x} y={y} width={w} height={h} fill={isOver ? 'hsla(42, 85%, 55%, 0.45)' : undefined} stroke={active ? 'hsl(42, 90%, 42%)' : undefined} strokeWidth={active ? 2.5 : undefined} strokeDasharray={active ? '8 5' : undefined} />
      <text
        x={x + w / 2} y={y + h / 2 + size * 0.35} textAnchor="middle" fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={600} fontSize={size} pointerEvents="none"
        fill="hsl(168, 28%, 13%)" stroke="hsla(0, 0%, 100%, 0.9)" strokeWidth={size * 0.32} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}
      >{small ? mapLabel(room) : room.name}</text>
    </g>
  );
}

/** Every room from above, at one scale, with what you've chosen in place. */
export function HousePlan() {
  const rooms = useStore((s) => s.project.rooms);
  const small = useNarrow();
  const { w, h } = houseExtent(rooms, false);
  return (
    <svg className="drawing" viewBox={`${-PAD} ${-PAD} ${w} ${h}`} role="group" aria-label="Whole house, floor plan. Choose a room to open it.">
      {rooms.map((r) => <HouseRoom key={r.id} room={r} small={small} />)}
    </svg>
  );
}

/** The side panel while looking at the whole house. */
export function HouseInspector() {
  const project = useStore((s) => s.project);
  const { openRoom, setPlanEdit } = useStore.getState();
  const all = project.rooms.flatMap((r) => r.slots);
  return (
    <section className="inspector" aria-label="Rooms in the house">
      <header className="room-head">
        <div>
          <h1>Whole house</h1>
          <p className="meta">{project.rooms.length} rooms · {all.filter(isDecided).length} of {all.length} decided</p>
        </div>
        <button className="btn" onClick={() => setPlanEdit(true)}><Icon name="edit" size={18} /> Edit plan</button>
      </header>
      <ul className="house-list">
        {project.rooms.map((r) => {
          const done = r.slots.filter(isDecided).length;
          return (
            <li key={r.id}>
              <button onClick={() => openRoom(r.id)}>
                <span className="slot-label">{r.name}</span>
                <span className="count">{done}/{r.slots.length}</span>
                <span className="progress wide" role="img" aria-label={`${done} of ${r.slots.length} decided`}><span style={{ width: `${(done / Math.max(1, r.slots.length)) * 100}%` }} /></span>
                {offPlan(r) && <span className="meta wide">You entered {formatIn(r.w)} x {formatIn(r.d)}, but the plan shows {formatIn(r.map.w)} x {formatIn(r.map.h)}. It's squeezed to fit here.</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
