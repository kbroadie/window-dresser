import type { ReactNode } from 'react';
import { backSide, copies, footprint, objectSize, wallLength, type Lookup } from '../model/geometry';
import type { ObjectSlot, Option, Room, Slot, SurfaceSlot, Textures, ZoneSlot } from '../model/types';
import { covering } from './Covering';
import { EXISTING, GHOST, type Look } from './shapes';

export const UNDECIDED_WALL = 'hsl(150, 6%, 91%)';
export const UNDECIDED_FLOOR = 'hsl(150, 5%, 82%)';
export const MUTED = 'hsl(165, 12%, 34%)';

export const slotText = (slot: Slot, opt: Option | undefined) =>
  `${slot.label}: ${opt ? opt.name : slot.resolution === 'keep' ? 'keep existing' : slot.resolution === 'none' ? 'not needed' : 'not chosen yet'}`;

/** Fill for a floor, wall, ceiling or zone, falling back to a neutral when nothing is chosen. */
export function surfaceFill(
  id: string, slot: SurfaceSlot | ZoneSlot | undefined, lookup: Lookup, textures: Textures, fallback: string, at?: { x: number; y: number },
): { defs: ReactNode; fill: string } {
  const option = lookup(slot?.optionId);
  if (!slot || !option || option.isNone) return { defs: null, fill: fallback };
  const layout = slot.layout ?? (option.category === 'Floor' ? 'half' : 'grid');
  return covering({
    id, option, textures, turned: slot.turned, layout: option.checker ? 'grid' : layout,
    alt: slot.kind === 'surface' ? lookup(slot.altOptionId) : undefined, ...at,
  });
}

/** Colors for a fixture: the product's own, plain white for "keep", gray until something is chosen. */
export function objectLook(id: string, slot: ObjectSlot, room: Room, lookup: Lookup, textures: Textures): { defs: ReactNode; look: Look } {
  const option = lookup(slot.optionId);
  const top = lookup(room.slots.find((s) => s.category === 'Countertop')?.optionId);
  if (!option) return { defs: null, look: { color: slot.resolution === 'keep' ? EXISTING : GHOST, face: slot.resolution === 'keep' ? EXISTING : GHOST, ghost: slot.resolution !== 'keep' } };
  const { defs, fill } = covering({ id, option, textures });
  return { defs, look: { color: option.swatch, face: fill, top: top?.swatch } };
}

/** SVG ids can't hold the characters React puts in generated ids. */
export const safeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '');

/* ---------- Moving things ---------- */

const familyOf = (room: Room, id: string) => room.slots.filter((s): s is ObjectSlot => s.kind === 'object' && s.attachTo === id);

/** How far the object can really go before it hits a wall. */
function clampDelta(room: Room, o: ObjectSlot, lookup: Lookup, dx: number, dy: number) {
  const size = objectSize(o, lookup(o.optionId));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of copies(o)) {
    const f = footprint(o, size, a);
    x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h);
  }
  const fit = (d: number, lo: number, hi: number, max: number) =>
    hi - lo > max ? d : Math.max(-lo, Math.min(max - hi, d));
  return { dx: fit(dx, x0, x1, room.w), dy: fit(dy, y0, y1, room.d) };
}

const replace = (room: Room, changed: Map<string, ObjectSlot>): Room => ({ ...room, slots: room.slots.map((s) => changed.get(s.id) ?? s) });

/** Slide a fixture across the floor, taking attached pieces with it. Wall-backed fixtures grab the wall when close. */
export function moveOnFloor(room: Room, id: string, lookup: Lookup, dx: number, dy: number): Room {
  const o = room.slots.find((s): s is ObjectSlot => s.id === id && s.kind === 'object');
  if (!o || o.locked) return room;
  let d = clampDelta(room, o, lookup, dx, dy);
  if (o.mount !== 'ceiling') {
    const side = backSide(o);
    if (side === 'N' && Math.abs(o.y + d.dy) < 4) d = { ...d, dy: -o.y };
    if (side === 'S' && Math.abs(room.d - o.y - d.dy) < 4) d = { ...d, dy: room.d - o.y };
    if (side === 'W' && Math.abs(o.x + d.dx) < 4) d = { ...d, dx: -o.x };
    if (side === 'E' && Math.abs(room.w - o.x - d.dx) < 4) d = { ...d, dx: room.w - o.x };
  }
  const changed = new Map<string, ObjectSlot>();
  for (const s of [o, ...familyOf(room, id)]) changed.set(s.id, { ...s, x: s.x + d.dx, y: s.y + d.dy });
  return replace(room, changed);
}

/** Slide along the wall, and up or down for things hung on it. */
export function moveOnWall(room: Room, id: string, lookup: Lookup, along: number, up: number): Room {
  const o = room.slots.find((s): s is ObjectSlot => s.id === id && s.kind === 'object');
  if (!o || o.locked) return room;
  const v = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[o.rot];
  const moved = moveOnFloor(room, id, lookup, v[0] * along, v[1] * along);
  if (o.mount !== 'wall' || !up) return moved;
  const h = objectSize(o, lookup(o.optionId)).h;
  const elev = Math.max(0, Math.min(Math.max(room.ceiling.low, room.ceiling.high) - h, o.elev + up));
  return { ...moved, slots: moved.slots.map((s) => (s.id === id && s.kind === 'object' ? { ...s, elev } : s)) };
}

/** Send a fixture, with its attached pieces, to the next wall clockwise. */
export function turnObject(room: Room, id: string, lookup: Lookup): Room {
  const o = room.slots.find((s): s is ObjectSlot => s.id === id && s.kind === 'object');
  if (!o || o.locked) return room;
  const rot = ((o.rot + 90) % 360) as ObjectSlot['rot'];
  const size = objectSize(o, lookup(o.optionId));
  const f = footprint(o, size);
  const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
  const anchor = o.mount === 'ceiling'
    ? { 0: [cx, cy - size.d / 2], 90: [cx + size.d / 2, cy], 180: [cx, cy + size.d / 2], 270: [cx - size.d / 2, cy] }[rot]
    : { 0: [cx, 0], 90: [room.w, cy], 180: [cx, room.d], 270: [0, cy] }[rot];
  const changed = new Map<string, ObjectSlot>([[id, { ...o, rot, x: anchor[0], y: anchor[1] }]]);
  for (const c of familyOf(room, id)) {
    // A quarter turn clockwise on screen takes (x, y) to (-y, x).
    const rx = c.x - o.x, ry = c.y - o.y;
    changed.set(c.id, { ...c, rot: ((c.rot + 90) % 360) as ObjectSlot['rot'], x: anchor[0] - ry, y: anchor[1] + rx });
  }
  const turned = replace(room, changed);
  return moveOnFloor(turned, id, lookup, 0, 0);
}

export const openingRoomRect = (room: Room, o: { wall: string; x: number; w: number }, t: number) => {
  const len = wallLength(room, o.wall as 'N');
  switch (o.wall) {
    case 'N': return { x: o.x, y: -t, w: o.w, h: t };
    case 'E': return { x: room.w, y: o.x, w: t, h: o.w };
    case 'S': return { x: len - o.x - o.w, y: room.d, w: o.w, h: t };
    default: return { x: -t, y: len - o.x - o.w, w: t, h: o.w };
  }
};
