import type { ObjectSlot, Opening, Option, Room, Shape, Side, WallRect } from './types';

export interface Rect { x: number; y: number; w: number; h: number }
export type Lookup = (id: string | null | undefined) => Option | undefined;

export const wallLength = (room: Room, side: Side) => (side === 'N' || side === 'S' ? room.w : room.d);

/** Ceiling height above a point on the floor. A butterfly or shed roof rises toward one side. */
export function ceilingAt(room: Room, x: number, y: number): number {
  const { low, high, rise } = room.ceiling;
  const t = { flat: 0, N: 1 - y / room.d, S: y / room.d, E: x / room.w, W: 1 - x / room.w }[rise];
  return low + (high - low) * t;
}

/** A point along a wall, measured from the left as you face it, in room coordinates. */
export function wallToRoom(room: Room, side: Side, x: number): { x: number; y: number } {
  switch (side) {
    case 'N': return { x, y: 0 };
    case 'E': return { x: room.w, y: x };
    case 'S': return { x: room.w - x, y: room.d };
    case 'W': return { x: 0, y: room.d - x };
  }
}

export function wallTop(room: Room, side: Side, x: number): number {
  const p = wallToRoom(room, side, x);
  return ceilingAt(room, p.x, p.y);
}

export function wallAreaIn(room: Room, side: Side): number {
  const len = wallLength(room, side);
  return (len * (wallTop(room, side, 0) + wallTop(room, side, len))) / 2;
}

const ROT_SIDE: Record<ObjectSlot['rot'], Side> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
export const SIDE_ROT: Record<Side, ObjectSlot['rot']> = { N: 0, E: 90, S: 180, W: 270 };
export const backSide = (o: ObjectSlot): Side => ROT_SIDE[o.rot];

/** Products bring their own size; anything they leave out falls back to the slot. */
export function objectSize(o: ObjectSlot, option?: Option): { w: number; d: number; h: number } {
  if (o.fixedSize || !option || option.isNone) return o.size;
  return { w: option.sizeIn?.w ?? o.size.w, h: option.sizeIn?.h ?? o.size.h, d: option.depthIn ?? o.size.d };
}

/** Offsets along the wall, left to right, for each copy drawn. */
export function copies(o: ObjectSlot): number[] {
  const n = o.repeat?.count ?? 1;
  const s = o.repeat?.spacing ?? 0;
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * s);
}

/** Top-down rectangle an object covers. `along` shifts it to the right, facing its back wall. */
export function footprint(o: ObjectSlot, size: { w: number; d: number }, along = 0): Rect {
  const { w, d } = size;
  switch (o.rot) {
    case 0: return { x: o.x + along - w / 2, y: o.y, w, h: d };
    case 90: return { x: o.x - d, y: o.y + along - w / 2, w: d, h: w };
    case 180: return { x: o.x - along - w / 2, y: o.y - d, w, h: d };
    case 270: return { x: o.x, y: o.y - along - w / 2, w: d, h: w };
  }
}

/** The object's center as a distance from the left end of the wall behind it. */
export function wallX(room: Room, o: ObjectSlot): number {
  switch (o.rot) {
    case 0: return o.x;
    case 90: return o.y;
    case 180: return room.w - o.x;
    case 270: return room.d - o.y;
  }
}

/** Height of an object's bottom edge. Ceiling fixtures hang from the ceiling above them. */
export function objectElev(room: Room, o: ObjectSlot, size: { d: number; h: number }): number {
  if (o.mount !== 'ceiling') return o.elev;
  const f = footprint(o, { w: 0, d: size.d });
  return ceilingAt(room, f.x + f.w / 2, f.y + f.h / 2) - size.h;
}

/** Wall rectangle an object covers, seen face on. */
export function elevationRect(room: Room, o: ObjectSlot, size: { w: number; d: number; h: number }, along = 0): WallRect {
  return { wall: backSide(o), x: wallX(room, o) + along - size.w / 2, y: objectElev(room, o, size), w: size.w, h: size.h };
}

export function overlap(a: Rect, b: Rect): { w: number; h: number } | null {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0.05 && h > 0.05 ? { w, h } : null;
}

/** Flooring usually stops at these. */
const SITS_ON_SUBFLOOR = new Set<Shape>(['tub', 'vanity', 'cabinetBase']);

/** Objects that end up in the drawing: chosen, kept, or still undecided. */
export function isDrawn(o: ObjectSlot, option?: Option): boolean {
  return o.resolution !== 'none' && !option?.isNone;
}

export function openFloorSqFt(room: Room, lookup: Lookup): number {
  let area = room.w * room.d;
  for (const s of room.slots) {
    if (s.kind !== 'object' || !SITS_ON_SUBFLOOR.has(s.shape)) continue;
    const opt = lookup(s.optionId);
    if (!isDrawn(s, opt)) continue;
    const size = objectSize(s, opt);
    for (const along of copies(s)) {
      const o = overlap(footprint(s, size, along), { x: 0, y: 0, w: room.w, h: room.d });
      if (o) area -= o.w * o.h;
    }
  }
  return Math.max(0, area) / 144;
}

const openingRect = (o: Opening): Rect => ({ x: o.x, y: o.sill, w: o.w, h: o.h });

/** Area of a zone, less any doors and windows inside it, trimmed to the ceiling. */
export function zoneSqFt(room: Room, rects: WallRect[], onWall?: Side): number {
  let area = 0;
  for (const r of rects) {
    if (onWall && r.wall !== onWall) continue;
    const top = (wallTop(room, r.wall, r.x) + wallTop(room, r.wall, r.x + r.w)) / 2;
    const clipped = { ...r, h: Math.max(0, Math.min(r.y + r.h, top) - r.y) };
    area += clipped.w * clipped.h;
    for (const o of room.openings) {
      if (o.wall !== r.wall) continue;
      const hit = overlap(clipped, openingRect(o));
      if (hit) area -= hit.w * hit.h;
    }
  }
  return Math.max(0, area) / 144;
}

/** Wall left to cover after openings and zones that have their own covering. */
function autoWallSqFt(room: Room, side: Side, lookup: Lookup): number {
  let area = wallAreaIn(room, side) / 144;
  for (const o of room.openings) if (o.wall === side) area -= (o.w * o.h) / 144;
  for (const s of room.slots) {
    if (s.kind !== 'zone') continue;
    const opt = lookup(s.optionId);
    const covered = (opt && !opt.isNone) || s.resolution === 'keep';
    if (covered) area -= zoneSqFt(room, s.rects, side);
  }
  return Math.max(0, area);
}

export function paintableSqFt(room: Room, lookup: Lookup): number {
  return (['N', 'E', 'S', 'W'] as Side[]).reduce((sum, s) => sum + autoWallSqFt(room, s, lookup), 0);
}

export function wallSqFt(room: Room, side: Side, lookup: Lookup): number {
  const auto = autoWallSqFt(room, side, lookup);
  if (room.wallSqFt === undefined) return auto;
  const total = paintableSqFt(room, lookup);
  return total ? (auto / total) * room.wallSqFt : room.wallSqFt / 4;
}

export function ceilingSqFt(room: Room): number {
  const { low, high, rise } = room.ceiling;
  const run = rise === 'N' || rise === 'S' ? room.d : room.w;
  const slope = rise === 'flat' ? 1 : Math.hypot(run, high - low) / run;
  return (room.w * room.d * slope) / 144;
}

export function formatIn(n: number): string {
  const r = Math.round(n * 10) / 10;
  const ft = Math.floor(r / 12);
  const inch = Math.round((r - ft * 12) * 10) / 10;
  return ft ? (inch ? `${ft}' ${inch}"` : `${ft}'`) : `${inch}"`;
}
