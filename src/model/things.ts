import { categoryDef } from './categories';
import { cellsArea, ceilingAt, floorCells, OUTSIDE, roomAt, type Solid } from './structure';
import type { House, Lookup, Mount, Option, Room, Shape, Thing } from './types';

/** Sizes and positions of everything that stands, hangs or sits in the house. */

export const shapeOf = (t: Pick<Thing, 'category'>): Shape => categoryDef(t.category).shape ?? 'box';
export const mountOf = (t: Pick<Thing, 'category'>): Mount => categoryDef(t.category).mount ?? 'floor';

/** Products bring their own size; anything they leave out falls back to the thing's. */
export function thingSize(t: Thing, option?: Option): { w: number; d: number; h: number } {
  if (t.custom || !option) return t.size;
  return { w: option.sizeIn?.w ?? t.size.w, h: option.sizeIn?.h ?? t.size.h, d: option.depthIn ?? t.size.d };
}

const rad = (deg: number) => (deg * Math.PI) / 180;
/** Away from its back. */
export const frontOf = (rot: number) => ({ x: -Math.sin(rad(rot)), y: Math.cos(rad(rot)) });
/** Left to right, as you look at it from the front. */
export const alongOf = (rot: number) => ({ x: Math.cos(rad(rot)), y: Math.sin(rad(rot)) });

export function middle(t: Thing, d: number) {
  const f = frontOf(t.rot);
  return { x: t.x + (f.x * d) / 2, y: t.y + (f.y * d) / 2 };
}

/** Back edge for something centered on a point. */
export function backFrom(c: { x: number; y: number }, d: number, rot: number) {
  const f = frontOf(rot);
  return { x: c.x - (f.x * d) / 2, y: c.y - (f.y * d) / 2 };
}

/** Total width, with every copy of a pair. */
export const spanOf = (t: Thing, w: number) => w + (t.repeat ? (t.repeat.count - 1) * t.repeat.spacing : 0);

/** Height of the bottom edge. */
export function elevOf(h: House, t: Thing, size: { d: number; h: number }): number {
  if (mountOf(t) !== 'ceiling') return t.elev;
  const m = middle(t, size.d);
  return (ceilingAt(h, m.x, m.y) ?? 96) - size.h;
}

/** Top-down box around a thing, whichever way it is turned. */
export function thingSolid(h: House, t: Thing, lookup: Lookup): Solid {
  const s = thingSize(t, lookup(t.optionId)), m = middle(t, s.d), f = frontOf(t.rot), a = alongOf(t.rot), w = spanOf(t, s.w);
  const rx = (Math.abs(a.x) * w + Math.abs(f.x) * s.d) / 2, ry = (Math.abs(a.y) * w + Math.abs(f.y) * s.d) / 2, z0 = elevOf(h, t, s);
  return { id: t.id, kind: 'thing', x0: m.x - rx, x1: m.x + rx, y0: m.y - ry, y1: m.y + ry, z0, z1: z0 + s.h };
}

/** Four corners on the plan. */
export function corners(t: Thing, lookup: Lookup): [number, number][] {
  const s = thingSize(t, lookup(t.optionId)), f = frontOf(t.rot), a = alongOf(t.rot), w = spanOf(t, s.w) / 2;
  return [[-w, 0], [w, 0], [w, s.d], [-w, s.d]].map(([u, v]) => [t.x + a.x * u + f.x * v, t.y + a.y * u + f.y * v]);
}

/** How far two outlines run into each other, or 0. Works at any angle. */
export function into(p: [number, number][], q: [number, number][]): number {
  let least = Infinity;
  for (const s of [p, q]) for (let i = 0; i < 2; i++) {
    const ex = s[i + 1][0] - s[i][0], ey = s[i + 1][1] - s[i][1], l = Math.hypot(ex, ey) || 1, nx = ex / l, ny = ey / l;
    const at = (c: [number, number][]) => { const v = c.map(([x, y]) => x * nx + y * ny); return [Math.min(...v), Math.max(...v)]; };
    const [p0, p1] = at(p), [q0, q1] = at(q);
    least = Math.min(least, Math.min(p1, q1) - Math.max(p0, q0));
    if (least <= 0) return 0;
  }
  return least;
}

export const boxCorners = (b: { x0: number; x1: number; y0: number; y1: number }): [number, number][] => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];

/** The room something is in, going by its middle. */
export function roomOf(h: House, t: Thing, lookup: Lookup): string {
  const s = thingSize(t, lookup(t.optionId)), f = frontOf(t.rot), k = Math.max(1.5, s.d / 2);
  return roomAt(h.rooms, t.x + f.x * k, t.y + f.y * k)?.id ?? OUTSIDE;
}

export const family = (h: Pick<House, 'things'>, id: string) => h.things.filter((t) => t.on === id);

/** Flooring usually stops at these. */
const ON_SUBFLOOR = new Set<Shape>(['tub', 'vanity', 'cabinetBase', 'cabinetTall']);

/** Square feet of floor to cover. */
export function floorSqFt(h: House, room: Room, lookup: Lookup): number {
  if (room.floorSqFt !== undefined) return room.floorSqFt;
  let area = cellsArea(floorCells(h, room));
  for (const t of h.things) {
    if (!ON_SUBFLOOR.has(shapeOf(t)) || roomOf(h, t, lookup) !== room.id) continue;
    const s = thingSize(t, lookup(t.optionId));
    area -= s.w * s.d;
  }
  return Math.max(0, area) / 144;
}
