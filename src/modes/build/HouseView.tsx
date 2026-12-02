import { useDndContext, useDroppable } from '@dnd-kit/core';
import { mapLabel } from '../../components/HouseMap';
import { useNarrow } from '../../components/ui';
import type { Room } from '../../model/types';
import { turnBox, upright, type Turn } from '../../render/turn';
import { useStore } from '../../store';
import { EDIT_PAD, RoomOnPlan } from './PlanEditor';

const PAD = 10;

/** The page the whole house is drawn on. */
export function houseBox(rooms: Room[], turn: Turn, editing = false) {
  const pad = editing ? EDIT_PAD : PAD;
  const right = Math.max(...rooms.map((r) => r.map.x + r.map.w)), bottom = Math.max(...rooms.map((r) => r.map.y + r.map.h));
  return turnBox(-pad, -pad, right + pad * 2, bottom + pad * 2, turn);
}

/** The short name when the whole one would run over the walls. */
export const roomLabel = (r: Room, size: number, turn: Turn) => (r.name.length * size * 0.56 > (turn % 180 ? r.map.h : r.map.w) - 12 ? mapLabel(r) : r.name);

function HouseRoom({ room, small }: { room: Room; small: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `house:${room.id}`, data: { type: 'room', roomId: room.id } });
  const { active } = useDndContext();
  const textures = useStore((s) => s.textures), turn = useStore((s) => s.turn);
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
        x={x + w / 2} y={y + h / 2 + size * 0.35} transform={upright(x + w / 2, y + h / 2, turn)} textAnchor="middle" fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={600} fontSize={size} pointerEvents="none"
        fill="hsl(168, 28%, 13%)" stroke="hsla(0, 0%, 100%, 0.9)" strokeWidth={size * 0.32} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}
      >{roomLabel(room, size, turn)}</text>
    </g>
  );
}

/** Every room from above, at one scale, with what you've chosen in place. */
export function HousePlan() {
  const rooms = useStore((s) => s.project.rooms);
  const small = useNarrow();
  const box = houseBox(rooms, useStore((s) => s.turn));
  return (
    <svg className="drawing" viewBox={box.viewBox} role="group" aria-label="Whole house, floor plan. Choose a room to open it.">
      <g transform={box.transform}>{rooms.map((r) => <HouseRoom key={r.id} room={r} small={small} />)}</g>
    </svg>
  );
}
