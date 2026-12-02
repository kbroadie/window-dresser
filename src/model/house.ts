import { bounds, SNAP } from './arrange';
import { overlap, type Lookup } from './geometry';
import type { ObjectSlot, Room, Side } from './types';

/** Editing the house plan: moving rooms, moving walls, and keeping what's inside a room in place. */

export const MIN_ROOM = 24;

/** How far apart two walls can be drawn and still be the same wall. */
const SAME_WALL = 5;

const isFlat = (s: Side) => s === 'E' || s === 'W';
const OPPOSITE: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };

type Box = Room['map'];
const span = (m: Box, flat: boolean): [number, number] => (flat ? [m.x, m.x + m.w] : [m.y, m.y + m.h]);
const edge = (m: Box, s: Side) => ({ N: m.y, S: m.y + m.h, W: m.x, E: m.x + m.w })[s];

const near = (a: number, b: number) => Math.abs(a / b - 1) <= 0.06;
/** The room's entered size doesn't match the space it has on the plan. */
export const offPlan = (r: Room) => !near(r.w, r.map.w) || !near(r.d, r.map.h);

/* ---------- One room ---------- */

/**
 * Move one wall of a room out by some inches, or in if negative. What is against that wall goes with it.
 * Everything else stays where it was in the house.
 */
export function resizeRoom(room: Room, side: Side, by: number, lookup: Lookup): Room {
  const flat = isFlat(side), old = flat ? room.w : room.d, size = Math.max(MIN_ROOM, old + by);
  by = size - old;
  if (!by) return room;
  // Positions are measured from the top left corner, so moving that corner shifts everything that stays put.
  const atOrigin = side === 'W' || side === 'N';
  const stays = atOrigin ? by : 0, goes = atOrigin ? 0 : by;
  const shift = (lo: number, hi: number, centered = false) => {
    const onIt = (atOrigin ? lo : old - hi) <= 6, onOther = (atOrigin ? old - hi : lo) <= 6;
    const d = centered && Math.abs((lo + hi) / 2 - old / 2) <= 3 ? by / 2 : onIt && !onOther ? goes : stays;
    return d + (hi - lo > size ? -(lo + d) : Math.max(0, -(lo + d)) + Math.min(0, size - (hi + d)));
  };
  const next: Room = { ...room, [flat ? 'w' : 'd']: size };

  const moved = (o: ObjectSlot) => {
    const b = bounds(o, lookup);
    return flat ? shift(b.x0, b.x1, o.mount === 'ceiling') : shift(b.y0, b.y1, o.mount === 'ceiling');
  };
  /** A stretch of a wall that runs the way the room is changing. */
  const along = <T extends { wall: Side; x: number; w: number }>(r: T, fill: boolean): T => {
    if (isFlat(r.wall) === flat) return r;
    // Two of the walls are measured from the far corner.
    const mirrored = r.wall === 'S' || r.wall === 'W';
    const lo = mirrored ? old - r.x - r.w : r.x;
    if (fill && lo <= 1 && lo + r.w >= old - 1) return { ...r, x: 0, w: size };
    const w = Math.min(r.w, size), at = Math.max(0, Math.min(size - w, lo + shift(lo, lo + r.w)));
    return { ...r, w, x: mirrored ? size - at - w : at };
  };
  next.openings = room.openings.map((o) => along(o, false));
  next.slots = room.slots.map((s) => {
    if (s.kind === 'zone') return { ...s, rects: s.rects.map((r) => along(r, true)) };
    if (s.kind !== 'object') return s;
    const parent = s.attachTo ? room.slots.find((p): p is ObjectSlot => p.id === s.attachTo && p.kind === 'object') : undefined;
    const d = moved(parent ?? s);
    return d ? { ...s, [flat ? 'x' : 'y']: s[flat ? 'x' : 'y'] + d } : s;
  });
  return next;
}

/** Give a room a size by moving its right and bottom walls. */
export const sizeRoom = (room: Room, w: number, d: number, lookup: Lookup) => resizeRoom(resizeRoom(room, 'E', w - room.w, lookup), 'S', d - room.d, lookup);

/* ---------- The house ---------- */

/** Closest place to line up with another wall, or the nearest step. */
function settle(at: number, lines: number[], step: number) {
  const line = lines.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
  return line !== undefined && Math.abs(line - at) <= 4 ? line : step;
}

/** Slide a whole room. It lines up with the walls of other rooms when it gets close. */
export function moveRoom(rooms: Room[], id: string, dx: number, dy: number, snap = true): Room[] {
  const room = rooms.find((r) => r.id === id);
  if (!room || (!dx && !dy)) return rooms;
  const go = (flat: boolean, by: number) => {
    const [lo, hi] = span(room.map, flat), to = lo + by, size = hi - lo;
    if (!snap || !by) return to;
    const lines = rooms.filter((r) => r.id !== id).flatMap((r) => span(r.map, flat)).flatMap((v) => [v, v - size]);
    return settle(to, lines, Math.round(to / SNAP) * SNAP);
  };
  const map = { ...room.map, x: go(true, dx), y: go(false, dy) };
  return rooms.map((r) => (r === room ? { ...r, map } : r));
}

/** Every room edge that is part of the same wall, following it from room to room. */
function sharedWall(rooms: Room[], id: string, side: Side): { id: string; side: Side }[] {
  const found = [{ id, side }], flat = isFlat(side);
  for (let i = 0; i < found.length; i++) {
    const a = rooms.find((r) => r.id === found[i].id)!, facing = OPPOSITE[found[i].side], at = edge(a.map, found[i].side);
    const [a0, a1] = span(a.map, !flat);
    for (const b of rooms) {
      if (b.id === a.id || found.some((f) => f.id === b.id) || Math.abs(edge(b.map, facing) - at) > SAME_WALL) continue;
      const [b0, b1] = span(b.map, !flat);
      if (Math.min(a1, b1) - Math.max(a0, b0) > 1) found.push({ id: b.id, side: facing });
    }
  }
  return found;
}

/**
 * Move one wall of a room out by some inches, or in if negative.
 * With `together`, rooms on the other side and further along the same wall change with it.
 */
export function moveWall(rooms: Room[], id: string, side: Side, by: number, lookup: Lookup, { together = true, snap = true } = {}): Room[] {
  const room = rooms.find((r) => r.id === id);
  if (!room || !by) return rooms;
  const flat = isFlat(side), out = side === 'E' || side === 'S' ? 1 : -1;
  const edges = together ? sharedWall(rooms, id, side) : [{ id, side }];
  const at = edge(room.map, side), size = flat ? room.map.w : room.map.h;
  let to = at + by * out;
  if (snap) {
    const lines = rooms.filter((r) => !edges.some((e) => e.id === r.id)).flatMap((r) => span(r.map, flat));
    to = settle(to, lines, at + (Math.round((size + by) / SNAP) * SNAP - size) * out);
  }
  let change = to - at;
  // Nothing gets smaller than a closet.
  for (const e of edges) {
    const r = rooms.find((x) => x.id === e.id)!, spare = Math.max(0, Math.min(flat ? r.map.w : r.map.h, flat ? r.w : r.d) - MIN_ROOM);
    change = e.side === 'E' || e.side === 'S' ? Math.max(change, -spare) : Math.min(change, spare);
  }
  if (!change) return rooms;
  return rooms.map((r) => {
    const e = edges.find((x) => x.id === r.id);
    if (!e) return r;
    const grows = e.side === 'E' || e.side === 'S' ? change : -change;
    const { x, y, w, h } = r.map;
    const map = { N: { x, y: y + change, w, h: h + grows }, S: { x, y, w, h: h + grows }, W: { x: x + change, y, w: w + grows, h }, E: { x, y, w: w + grows, h } }[e.side];
    // A size someone entered that never matched the plan is theirs to change.
    return { ...((flat ? near(r.w, w) : near(r.d, h)) ? resizeRoom(r, e.side, grows, lookup) : r), map };
  });
}

/** Start the plan at zero again after something moves past the top or left. */
export function tidyHouse(rooms: Room[]): Room[] {
  const x = Math.min(...rooms.map((r) => r.map.x)), y = Math.min(...rooms.map((r) => r.map.y));
  return x || y ? rooms.map((r) => ({ ...r, map: { ...r.map, x: r.map.x - x, y: r.map.y - y } })) : rooms;
}

/** Rooms drawn on top of this one. */
export const overlapping = (rooms: Room[], room: Room) => rooms.filter((r) => {
  const o = r.id !== room.id && overlap(r.map, room.map);
  return !!o && o.w > 3 && o.h > 3;
});

/** A free spot for a new room, under the rest of the house. */
export const freeSpot = (rooms: Room[]) => ({ x: 0, y: Math.max(...rooms.map((r) => r.map.y + r.map.h)) + 24 });
