import { categoryDef } from './categories';
import { pieceById } from './pieces';
import { ceilingAt, OUTSIDE, roomAt, type Solid } from './structure';
import type { Box } from './structure';
import type { House, Lookup, Mount, Option, Overhang, Shape, Thing } from './types';

/** Sizes and positions of everything that stands, hangs or sits in the house. */

export const shapeOf = (t: Pick<Thing, 'category'>): Shape => categoryDef(t.category).shape ?? 'box';
/** What gives light. */
export const LAMPS = new Set<Shape>(['ceilingLight', 'ceilingFan', 'sconce', 'heatLamp', 'floorLamp', 'tableLamp']);
export const mountOf = (t: Pick<Thing, 'category'>): Mount => categoryDef(t.category).mount ?? 'floor';

/** How far apart the two shelves hung from the ceiling are, for a given drop to the lowest one: about a foot, as in the kitchen the remodel follows. */
export const tierGap = (drop: number) => Math.min(12, Math.max(10, drop * 0.45));

/** Products bring their own size; anything they leave out falls back to the thing's. */
export function thingSize(t: Thing, option?: Option): { w: number; d: number; h: number } {
  if (t.custom || !option) return t.size;
  // Skylights are sold by the size of their opening.
  if (shapeOf(t) === 'skylight') return { w: option.sizeIn?.w ?? t.size.w, d: option.sizeIn?.h ?? t.size.d, h: t.size.h };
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
  return (ceilingAt(h, m.x, m.y) ?? 96) - (shapeOf(t) === 'skylight' ? 0 : size.h);
}

/** From its bottom to its top. Skylights reach down past the ceiling, to keep clear of walls and whatever hangs near them. */
export function reachOf(h: House, t: Thing, size: { d: number; h: number }): [number, number] {
  const z = elevOf(h, t, size);
  return [shapeOf(t) === 'skylight' ? z - 12 : z, z + size.h];
}

/** Top-down box around a thing, whichever way it is turned. */
export function thingSolid(h: House, t: Thing, lookup: Lookup): Solid {
  const s = thingSize(t, lookup(t.optionId)), m = middle(t, s.d), f = frontOf(t.rot), a = alongOf(t.rot), w = spanOf(t, s.w);
  const rx = (Math.abs(a.x) * w + Math.abs(f.x) * s.d) / 2, ry = (Math.abs(a.y) * w + Math.abs(f.y) * s.d) / 2, [z0, z1] = reachOf(h, t, s);
  return { id: t.id, kind: 'thing', x0: m.x - rx, x1: m.x + rx, y0: m.y - ry, y1: m.y + ry, z0, z1 };
}

/** How thick a counter is. */
export const COUNTER = 1.5;
/** An undermount sink's bowl, which is also the hole in the counter over it: inside an inch of flange all around, with tight corners. */
export const undermountBowl = (w: number, d: number) => ({ x: 0, z: d / 2, w: w - 2, d: d - 2, r: 1.25 });
/** Whether it is a floor cabinet with a straight counter of its own. A lazy Susan's is an L that the counters beside it carry on from. */
export const hasCounter = (t: Pick<Thing, 'category' | 'piece'>) => shapeOf(t) === 'cabinetBase' && t.piece !== 'base-susan';
/** How far a counter over a stock cabinet hangs past the front of its box: 3/4 in. past its 1/2 in. doors. */
export const COUNTER_FRONT = 1.5;
/** How far the counter hangs past each side of the cabinet. Over a stock cabinet's 24 in. box it is 25 1/4 in. deep, and the ones in the house now are level with theirs. */
export const overhangOf = (t: Thing): Overhang => t.over ?? { left: 0, right: 0, front: pieceById(t.piece) ? COUNTER_FRONT : 0, back: 0 };
/** Whether its counter is a size of its own, apart from the cabinet's box: a stock cabinet's always is, and so is any pulled past its cabinet. */
export const ownCounter = (t: Thing) => hasCounter(t) && (!!t.over || !!pieceById(t.piece));
/** The counter by itself, where it is. */
export function counterOf(t: Thing, size: { w: number; d: number; h: number }): Thing {
  const o = overhangOf(t), a = alongOf(t.rot), f = frontOf(t.rot), { over, ...rest } = t, u = (o.right - o.left) / 2;
  return { ...rest, x: t.x + a.x * u - f.x * o.back, y: t.y + a.y * u - f.y * o.back, elev: t.elev + size.h - COUNTER, custom: true, size: { w: size.w + o.left + o.right, d: size.d + o.front + o.back, h: COUNTER } };
}

/** Openings in the ceiling and roof. */
export const skylights = (h: House, lookup: Lookup): Box[] =>
  h.things.filter((t) => shapeOf(t) === 'skylight' && !lookup(t.optionId)?.isNone).map((t) => { const { x0, x1, y0, y1 } = thingSolid(h, t, lookup); return { x0, x1, y0, y1 }; });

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
  // A bar top sits on a half wall and hangs over the far side, but it belongs with the counter behind it.
  if (shapeOf(t) === 'ledge') { const at = roomAt(h.rooms, t.x, t.y); if (at) return at.id; }
  const s = thingSize(t, lookup(t.optionId)), f = frontOf(t.rot), k = Math.max(1.5, s.d / 2);
  return roomAt(h.rooms, t.x + f.x * k, t.y + f.y * k)?.id ?? OUTSIDE;
}

export const family = (h: Pick<House, 'things'>, id: string) => h.things.filter((t) => t.on === id);
