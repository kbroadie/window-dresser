import { useDndContext, useDroppable } from '@dnd-kit/core';
import { useId, useMemo } from 'react';
import { isDecided, makeLookup, usd0 } from '../model/budget';
import type { Room, SurfaceSlot } from '../model/types';
import { safeId, surfaceFill, UNDECIDED_FLOOR } from '../render/common';
import { turnBox, upright } from '../render/turn';
import { useMoney, useRoom, useStore } from '../store';
import { useBudget } from './FundsBar';
import { IconButton } from './ui';

/** Choosing a room opens it, or picks it while you're editing the plan. */
function goTo(id: string) {
  const s = useStore.getState();
  if (s.planEdit && s.house && s.mode === 'build') s.setPlanEdit(true, id);
  else s.openRoom(id);
}

/** Lettered the way the old plan sheets were. */
export function mapLabel(r: Room): string {
  switch (r.type) {
    case 'bath': return 'Bath';
    case 'laundry': return 'Ldry';
    case 'bedroom': return /\d/.test(r.name) ? `Bed ${r.name.match(/\d+/)![0]}` : 'Bed';
    case 'hall': return 'Hall';
    default: return r.name.split(' ')[0];
  }
}

function MapRoom({ room, active }: { room: Room; active: boolean }) {
  const uid = safeId(useId());
  const { setNodeRef, isOver } = useDroppable({ id: `map:${room.id}`, data: { type: 'room', roomId: room.id } });
  const { active: dragging } = useDndContext();
  const catalog = useStore((s) => s.project.catalog);
  const textures = useStore((s) => s.textures), turn = useStore((s) => s.turn);
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const { x, y, w, h } = room.map;
  const surface = (k: SurfaceSlot['surface']) => room.slots.find((s): s is SurfaceSlot => s.kind === 'surface' && s.surface === k);
  const floor = surfaceFill(`${uid}-f`, surface('floor'), lookup, textures, UNDECIDED_FLOOR, { x, y });
  const wall = lookup(surface('N')?.optionId);
  const t = 9;
  return (
    <g
      ref={setNodeRef as unknown as (el: SVGGElement | null) => void} className="map-room" role="button" tabIndex={0}
      aria-label={`Open ${room.name}`} aria-pressed={active} onClick={() => goTo(room.id)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goTo(room.id); } }}
    >
      <title>{room.name}</title>
      <defs>{floor.defs}</defs>
      <rect x={x} y={y} width={w} height={h} fill={floor.fill} />
      {wall && !wall.isNone && <rect x={x + t / 2} y={y + t / 2} width={w - t} height={h - t} fill="none" stroke={wall.swatch} strokeWidth={t} />}
      <rect x={x} y={y} width={w} height={h} fill={isOver ? 'hsla(42, 85%, 55%, 0.45)' : 'none'} stroke="hsl(168, 28%, 16%)" strokeWidth={active ? 8 : 4} />
      {active && <rect x={x + 7} y={y + 7} width={w - 14} height={h - 14} fill="none" stroke="hsl(42, 72%, 55%)" strokeWidth={6} />}
      {dragging && <rect x={x + 5} y={y + 5} width={w - 10} height={h - 10} fill="none" stroke="hsl(42, 90%, 42%)" strokeWidth={4} strokeDasharray="12 8" />}
      <text x={x + w / 2} y={y + h / 2 + 9} transform={upright(x + w / 2, y + h / 2, turn)} textAnchor="middle" className="map-label">{mapLabel(room)}</text>
    </g>
  );
}

export function HouseMap() {
  const rooms = useStore((s) => s.project.rooms);
  const here = useRoom();
  const house = useStore((s) => s.house && !s.planEdit && s.mode === 'build');
  const right = Math.max(...rooms.map((r) => r.map.x + r.map.w)), bottom = Math.max(...rooms.map((r) => r.map.y + r.map.h));
  const box = turnBox(-8, -8, right + 16, bottom + 16, useStore((s) => s.turn));
  return (
    <svg className="house-map" viewBox={box.viewBox} role="group" aria-label="House map. Choose a room.">
      <g transform={box.transform}>{rooms.map((r) => <MapRoom key={r.id} room={r} active={!house && r.id === here.id} />)}</g>
    </svg>
  );
}

function RoomRow({ room, active, cost }: { room: Room; active: boolean; /** In Buy, what it adds up to with tax. */ cost?: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `row:${room.id}`, data: { type: 'room', roomId: room.id } });
  const done = room.slots.filter(isDecided).length;
  return (
    <li ref={setNodeRef}>
      <button className={`room-row${isOver ? ' over' : ''}`} aria-current={active || undefined} onClick={() => goTo(room.id)}>
        <span>{room.name}</span>
        {cost === undefined
          ? <span className="count" aria-label={`${done} of ${room.slots.length} decided`}>{done}/{room.slots.length}</span>
          : <span className={`count${room.budget && cost > room.budget ? ' over' : ''}`} title={room.budget ? `Budget ${usd0(room.budget)}` : 'No budget set'}>{usd0(cost)}</span>}
      </button>
    </li>
  );
}

export function RoomPanel({ sheet }: { /** In a dialog, which has its own title and nothing to drag from. */ sheet?: boolean }) {
  const rooms = useStore((s) => s.project.rooms);
  const { open } = useStore.getState();
  const current = useRoom();
  const editing = useStore((s) => s.planEdit && s.mode === 'build');
  const money = useMoney(), budget = useBudget();
  const tax = useStore((s) => 1 + s.project.settings.taxPct / 100);
  const house = useStore((s) => s.house && !s.planEdit && s.mode === 'build');
  return (
    <div className="room-panel">
      <div className="panel-head">{sheet ? <span /> : <h2>Rooms</h2>}<span className="icons"><IconButton icon="plus" label="Add a room" onClick={() => open({ kind: 'newRoom' })} /></span></div>
      <HouseMap />
      {!sheet && !editing && <p className="hint">Drop a product on a room to use it there.</p>}
      <ul className="room-list">{rooms.map((r) => <RoomRow key={r.id} room={r} active={!house && r.id === current.id} cost={money ? (budget.byRoom[r.id] ?? 0) * tax : undefined} />)}</ul>
    </div>
  );
}
