import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { usePlaces } from '../../components/icons';
import { useNarrow } from '../../components/ui';
import { DeleteRoom, RoomForm } from '../../dialogs/RoomDialogs';
import { makeLookup } from '../../model/budget';
import { formatIn } from '../../model/geometry';
import { moveRoom, moveWall, overlapping, tidyHouse } from '../../model/house';
import { SIDES, type Room, type Side, type Textures } from '../../model/types';
import { PlanBody, T } from '../../render/plan2d/Plan2D';
import { holdTouch } from '../../render/touch';
import { toPlan, turnBox, upright } from '../../render/turn';
import { useRoom, useStore } from '../../store';
import { roomLabel } from './HouseView';

/** Space around the house while editing, so rooms have somewhere to go. */
export const EDIT_PAD = 66;

const INK = 'hsl(168, 70%, 24%)', RED = 'hsl(8, 75%, 42%)';
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** A room as it is, at its place on the plan. Only redrawn when that room changes. */
export const RoomOnPlan = memo(function RoomOnPlan({ room, textures }: { room: Room; textures: Textures }) {
  const catalog = useStore((s) => s.project.catalog);
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const { x, y, w, h } = room.map;
  return (
    <g transform={`translate(${x} ${y}) scale(${w / (room.w + T * 2)} ${h / (room.d + T * 2)}) translate(${T} ${T})`} pointerEvents="none">
      <PlanBody room={room} lookup={lookup} textures={textures} />
    </g>
  );
});

/** What a drag has hold of: a whole room, or one of its walls. */
interface Grip { id: string; side?: Side; x: number; y: number; scale: number; moved: boolean }

/** The house from above, with rooms you can drag and walls you can move. */
export function PlanEditor() {
  const rooms = useStore((s) => s.project.rooms);
  const catalog = useStore((s) => s.project.catalog);
  const textures = useStore((s) => s.textures);
  const together = useStore((s) => s.wallsTogether), turn = useStore((s) => s.turn);
  const places = usePlaces();
  const { edit, pickRoom, say } = useStore.getState();
  const here = useRoom();
  const narrow = useNarrow();
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const [draft, setDraft] = useState<Room[] | null>(null);
  const grip = useRef<Grip | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  /** Inches per pixel on screen, so handles stay the same size at any zoom. */
  const [px, setPx] = useState(1);
  useEffect(() => {
    const el = svg.current!;
    const measure = () => { const m = el.getScreenCTM(); if (m?.a) setPx(1 / m.a); };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, [rooms, turn]);

  const right = Math.max(...rooms.map((r) => r.map.x + r.map.w)), bottom = Math.max(...rooms.map((r) => r.map.y + r.map.h));
  const box = turnBox(-EDIT_PAD, -EDIT_PAD, right + EDIT_PAD * 2, bottom + EDIT_PAD * 2, turn);
  const shown = draft ?? rooms;
  const room = shown.find((r) => r.id === here.id)!;

  const change = (g: Pick<Grip, 'id' | 'side'>, pageX: number, pageY: number, snap: boolean) => {
    const [dx, dy] = toPlan(pageX, pageY, turn);
    if (!g.side) return moveRoom(rooms, g.id, dx, dy, snap);
    return moveWall(rooms, g.id, g.side, { N: -dy, S: dy, W: -dx, E: dx }[g.side], lookup, { together, snap });
  };
  const commit = (next: Room[], key: string) => {
    setDraft(null);
    if (next === rooms) return;
    edit((p) => { p.rooms = tidyHouse(next); }, key);
    const fixed = next.find((r, i) => r.floorSqFt !== undefined && (r.w !== rooms[i].w || r.d !== rooms[i].d));
    if (fixed) say(`${fixed.name} still counts ${fixed.floorSqFt} sq ft of floor, which was set by hand.`);
  };

  const down = (e: PointerEvent<SVGGElement>, id: string, side?: Side) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const m = svg.current?.getScreenCTM();
    if (!m) return;
    e.stopPropagation();
    grip.current = { id, side, x: e.clientX, y: e.clientY, scale: m.a, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    holdTouch();
  };
  const by = (e: PointerEvent, g: Grip) => [(e.clientX - g.x) / g.scale, (e.clientY - g.y) / g.scale] as const;
  const move = (e: PointerEvent) => {
    const g = grip.current;
    if (!g) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < (e.pointerType === 'touch' ? 6 : 3)) return;
      g.moved = true;
      if (g.id !== here.id) pickRoom(g.id);
    }
    setDraft(change(g, ...by(e, g), !e.altKey));
  };
  const up = (e: PointerEvent) => {
    const g = grip.current;
    grip.current = null;
    if (!g) return;
    if (e.type === 'pointercancel') setDraft(null);
    else if (g.moved) commit(change(g, ...by(e, g), !e.altKey), `plan-${g.id}-${g.side ?? ''}`);
    else if (!g.side) pickRoom(g.id);
  };
  const key = (e: KeyboardEvent, id: string, side?: Side) => {
    if (!side && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickRoom(id); return; }
    if (e.key === 'Alt' && grip.current) { e.preventDefault(); return; }
    const s = STEPS[e.key];
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    const k = e.shiftKey ? 6 : 1;
    if (!side) pickRoom(id);
    commit(change({ id, side }, s[0] * k, s[1] * k, false), `plan-${id}-${side ?? ''}`);
  };
  const on = (id: string, side?: Side) => ({
    onPointerDown: (e: PointerEvent<SVGGElement>) => down(e, id, side), onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: (e: KeyboardEvent) => key(e, id, side),
  });

  const label = (r: Room) => {
    const on = r.id === room.id, size = (narrow ? 11 : 14) * px, changed = draft && r.map !== rooms.find((x) => x.id === r.id)?.map;
    // In a small room the size would run under the handles, so it goes below the house.
    const tight = on && (turn % 180 ? r.map.h : r.map.w) < 110 * px;
    const name = roomLabel(r, size, turn), mx = r.map.x + r.map.w / 2, my = r.map.y + r.map.h / 2;
    const lines = (on && !tight) || changed && !on ? [name, `${formatIn(r.map.w)} x ${formatIn(r.map.h)}`] : [name];
    return (
      <g key={r.id} pointerEvents="none">
      <text
        x={mx} y={my + size * (lines.length > 1 ? -0.2 : 0.35)} transform={upright(mx, my, turn)} textAnchor="middle" fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={600} fontSize={size} pointerEvents="none"
        fill="hsl(168, 28%, 13%)" stroke="hsla(0, 0%, 100%, 0.92)" strokeWidth={size * 0.32} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}
      >{lines.map((t, i) => <tspan key={i} x={mx} dy={i ? size * 1.15 : 0}>{t}</tspan>)}</text>
      </g>
    );
  };
  const { x, y, w, h } = room.map, off = 19 * px;
  const handle: Record<Side, [number, number]> = { N: [x + w / 2, y - off], S: [x + w / 2, y + h + off], W: [x - off, y + h / 2], E: [x + w + off, y + h / 2] };
  return (
    <svg ref={svg} className="drawing plan-editor" viewBox={box.viewBox} role="group" aria-label="House plan. Drag rooms and walls to change it.">
      <g transform={box.transform}>
      {shown.map((r) => {
        const clash = overlapping(shown, r).length > 0, picked = r.id === room.id;
        return (
          <g key={r.id} className="plan-room" data-room={r.id} role="button" tabIndex={0} aria-pressed={picked} aria-label={`${r.name}, ${formatIn(r.map.w)} by ${formatIn(r.map.h)}. Arrow keys move it.`} {...on(r.id)}>
            <title>{r.name}</title>
            <RoomOnPlan room={r} textures={textures} />
            <rect className="house-hit" x={r.map.x} y={r.map.y} width={r.map.w} height={r.map.h} stroke={clash ? RED : undefined} strokeWidth={clash ? 2.5 * px : undefined} style={clash ? { fill: 'hsla(8, 80%, 50%, 0.28)' } : undefined} />
          </g>
        );
      })}
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={INK} strokeWidth={3 * px} pointerEvents="none" />
      {shown.map(label)}
      {SIDES.map((s) => (
        <g key={s} className={`wall-handle ${(s === 'E' || s === 'W') === (turn % 180 === 0) ? 'ew' : 'ns'}`} data-handle={s} role="button" tabIndex={0} aria-label={`Move the ${places[s]} wall of ${room.name}. Use the arrow keys or drag.`} transform={`translate(${handle[s][0]} ${handle[s][1]}) scale(${px})`} {...on(room.id, s)}>
          <title>{`Drag to move the ${places[s]} wall`}</title>
          <circle r={21} fill="transparent" />
          <circle className="knob" r={12} fill="hsl(0, 0%, 100%)" stroke={INK} strokeWidth={2} />
          <path d={s === 'E' || s === 'W' ? 'M-7 0H7M-4 -3.500L-7.500 0L-4 3.500M4 -3.500L7.500 0L4 3.500' : 'M0 -7V7M-3.500 -4L0 -7.500L3.500 -4M-3.500 4L0 7.500L3.500 4'} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      </g>
      {(turn % 180 ? h : w) < 110 * px && <text className="plan-size" x={box.x + box.w / 2} y={box.y + box.h - EDIT_PAD + 43 * px} textAnchor="middle" fontSize={14 * px}>{room.name}: {formatIn(w)} x {formatIn(h)}</text>}
    </svg>
  );
}

/** The side panel while editing the plan: everything about the room that's picked. */
export function PlanInspector() {
  const rooms = useStore((s) => s.project.rooms);
  const room = useRoom();
  const { openRoom } = useStore.getState();
  const under = overlapping(rooms, room);
  return (
    <section className="inspector" aria-label="Edit the house plan">
      <header className="room-head">
        <div>
          <h1>{room.name}</h1>
          <p className="meta">Drag a room to move it. Drag a round handle to move that wall.</p>
        </div>
      </header>
      {under.length > 0 && <p className="note bad">{room.name} overlaps {under.map((r) => r.name).join(' and ')}.</p>}
      <RoomForm key={room.id} room={room} />
      <div className="plan-foot">
        <button className="btn" onClick={() => openRoom(room.id)}>Doors, windows and contents</button>
        <DeleteRoom room={room} />
      </div>
    </section>
  );
}
