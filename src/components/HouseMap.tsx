import { useDndContext, useDroppable } from '@dnd-kit/core';
import { useId, useMemo } from 'react';
import { makeLookup, usd0 } from '../model/budget';
import { formatHsl, parseColor } from '../model/color';
import { middleOf, shapeBox } from '../model/structure';
import type { NowFloor, Project, Room } from '../model/types';
import { covering } from '../render/Covering';
import { turnBox, upright } from '../render/turn';
import { useMoney, useStore } from '../store';
import { useBudget } from './FundsBar';

/** Lettered the way old plan sheets were. */
function mapLabel(r: Room): string {
  switch (r.type) {
    case 'bath': return 'Bath';
    case 'laundry': return 'Ldry';
    case 'bedroom': return /\d/.test(r.name) ? `Bed ${r.name.match(/\d+/)![0]}` : 'Bed';
    default: return r.name.split(' ')[0];
  }
}

const NOW: Record<NowFloor, string> = { carpet: 'hsl(38, 18%, 78%)', tile: 'hsl(200, 8%, 89%)', 'bath-tile': 'hsl(30, 4%, 82%)', vinyl: 'hsl(40, 14%, 84%)', concrete: 'hsl(40, 5%, 76%)' };
const pale = (c: string) => { const h = parseColor(c); return h ? formatHsl({ ...h, l: Math.min(88, h.l) }) : c; };

function MapRoom({ project, room, active }: { project: Project; room: Room; active: boolean }) {
  const uid = useId().replace(/[^\w-]/g, '_');
  const { setNodeRef, isOver } = useDroppable({ id: `map:${room.id}`, data: { type: 'room', roomId: room.id } });
  const { active: dragging } = useDndContext();
  const textures = useStore((s) => s.textures), turn = useStore((s) => s.turn);
  const lookup = useMemo(() => makeLookup(project.catalog), [project.catalog]);
  const c = room.cover.floor, floor = covering({ id: `${uid}-f`, option: lookup(c?.optionId), textures, layout: c?.layout, turned: c?.turned, alt: lookup(c?.altOptionId) });
  const wall = lookup(room.cover.walls?.optionId), [x, y] = middleOf(project, room), pts = room.shape.map((p) => p.join(',')).join(' '), go = () => useStore.getState().openRoom(room.id);
  return (
    <g
      ref={setNodeRef as unknown as (el: SVGGElement | null) => void} className="map-room" role="button" tabIndex={0}
      aria-label={`Go to ${room.name}`} aria-pressed={active} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }}
    >
      <title>{room.name}</title>
      <defs>{floor.defs}<clipPath id={`${uid}-c`}><polygon points={pts} /></clipPath></defs>
      <polygon points={pts} fill={c?.optionId ? floor.fill : NOW[room.now]} />
      <g clipPath={`url(#${uid}-c)`}>
        {wall && !wall.isNone && <polygon points={pts} fill="none" stroke={pale(wall.swatch)} strokeWidth={22} />}
        {(active || isOver) && <polygon points={pts} fill="hsla(42, 85%, 55%, 0.4)" stroke="hsl(42, 85%, 45%)" strokeWidth={14} />}
        {dragging && !isOver && <polygon points={pts} fill="none" stroke="hsl(42, 90%, 42%)" strokeWidth={10} strokeDasharray="12 8" />}
      </g>
      <polygon className="map-edge" points={pts} fill="none" stroke="hsl(168, 28%, 16%)" strokeWidth={5} strokeLinejoin="round" />
      <text x={x} y={y + 9} transform={upright(x, y, turn)} textAnchor="middle" className="map-label">{mapLabel(room)}</text>
    </g>
  );
}

function HouseMap() {
  const project = useStore((s) => s.shared?.project ?? s.project), here = useStore((s) => s.roomId), buying = useStore((s) => s.mode === 'buy');
  const rooms = project.rooms.filter((r) => r.shape.length), b = shapeBox(rooms.flatMap((r) => r.shape));
  const box = turnBox(b.x0 - 6, b.y0 - 6, b.x1 - b.x0 + 12, b.y1 - b.y0 + 12, useStore((s) => s.turn));
  return (
    <svg className="house-map" viewBox={box.viewBox} role="group" aria-label="Map of the house. Choose a room.">
      <g transform={box.transform}>{rooms.map((r) => <MapRoom key={r.id} project={project} room={r} active={!buying && r.id === here} />)}</g>
    </svg>
  );
}

function RoomRow({ room, active, cost }: { room: Room; active: boolean; /** In Buy, what it adds up to with tax. */ cost?: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `row:${room.id}`, data: { type: 'room', roomId: room.id } });
  return (
    <li ref={setNodeRef}>
      <button className={`room-row${isOver ? ' over' : ''}`} aria-current={active || undefined} onClick={() => useStore.getState().openRoom(room.id)}>
        <span>{room.name}</span>
        {cost !== undefined && <span className={`count${room.budget && cost > room.budget ? ' over' : ''}`} title={room.budget ? `Budget ${usd0(room.budget)}` : 'No budget set'}>{usd0(cost)}</span>}
      </button>
    </li>
  );
}

export function RoomPanel({ sheet }: { /** In a dialog, which has its own title and nothing to drag from. */ sheet?: boolean }) {
  const rooms = useStore((s) => (s.shared?.project ?? s.project).rooms), here = useStore((s) => s.roomId);
  const money = useMoney(), budget = useBudget();
  const tax = useStore((s) => 1 + s.project.settings.taxPct / 100);
  return (
    <div className="room-panel">
      {!sheet && <h2>Rooms</h2>}
      <HouseMap />
      {!sheet && <p className="hint">Drop a product on a room to use it there.</p>}
      <ul className="room-list">{rooms.map((r) => <RoomRow key={r.id} room={r} active={!money && r.id === here} cost={money ? (budget.byRoom[r.id] ?? 0) * tax : undefined} />)}</ul>
    </div>
  );
}
