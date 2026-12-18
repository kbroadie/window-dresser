import { boxesIn } from './stock';
import { formOf, pieceById } from './pieces';
import { alongOf, frontOf, shapeOf } from './things';
export { COUNTER_FRONT } from './things';
import type { Thing } from './types';

/**
 * The doors and drawers on a cabinet's front, and the room each needs to open, shared by the 3D model and the check that nothing is in their way.
 * A stock cabinet is a box as deep as it is sold: 24 in. on the floor and 12 on the wall. Its doors and drawer fronts are 1/2 in. thick, on the front of the box,
 * and the counter hangs 1 1/2 in. past the box, 1 in. past the doors.
 */

/** How thick a stock cabinet's doors and drawer fronts are. */
export const DOOR_THICK = 0.5;
/** Toe kick under a floor cabinet, and the drawer at the top of one. */
export const KICK = 4, TOP_DRAWER = 6.5;
/** Doors and drawers across a width, each close to a target size. */
export const across = (w: number, target: number) => { const n = Math.max(1, Math.round(w / target)), each = w / n; return Array.from({ length: n }, (_, i) => ({ x: -w / 2 + each * (i + 0.5), w: each, i, n })); };
/** Below this a box is a filler: one plain panel. */
export const FILLER = 9;
/** Doors on a floor cabinet are about 18 in. wide, on a wall one 16, and drawers in a stack of them up to 36. */
export const DOOR_EVERY = 18, UPPER_EVERY = 16, DRAWER_EVERY = 36;
/** A drawer or pull-out comes all the way out: as far as the box is deep, less 3 in. for its back and the slides. */
export const travelOf = (boxDeep: number) => Math.max(6, boxDeep - 3);
/** How far a door swings open. */
export const SWING = (Math.PI * 95) / 180;

/** A door hinges on the side away from its handle: the left one of a pair on the left, the right one on the right, and one by itself on the left, or on the right when the cabinet is flipped. */
export const hingeLeft = (c: { i: number; n: number }, flip = false) => (c.n === 1 ? !flip : c.i % 2 === 0);

/**
 * Where something opens into, across its front: from a to b along it, out to `out` past the front of its box, from z0 to z1 off the floor.
 * A door opened all the way swings a little past its hinge, on side a or b, by as much as it is thick: enough to rub on something beside it that stands out past it, like a hood, though not on a wall.
 */
export interface Reach { a: number; b: number; out: number; z0: number; z1: number; what: 'drawer' | 'door'; hinge?: 'a' | 'b' }

/** Each part of a stock cabinet's front that opens, and how far out it reaches when it is all the way open. */
export function reachesOf(t: Thing): Reach[] {
  const piece = pieceById(t.piece), shape = shapeOf(t);
  if (!piece || (shape !== 'cabinetBase' && shape !== 'cabinetUpper')) return [];
  const { w, d, h } = t.size, kind = formOf(t, shape), out: Reach[] = [], travel = travelOf(t.deep ?? d) + DOOR_THICK;
  const door = (a: number, b: number, z0: number, z1: number, left = true) => out.push({ a, b, out: b - a + DOOR_THICK, z0, z1, what: 'door', hinge: left ? 'a' : 'b' });
  const drawer = (a: number, b: number, z0: number, z1: number) => out.push({ a, b, out: travel, z0, z1, what: 'drawer' });
  let at = -w / 2;
  for (const bw of boxesIn(t, w)) {
    const a0 = at, b0 = (at += bw);
    if (bw < FILLER || kind === 'spacer') continue;
    if (shape === 'cabinetUpper') {
      // A corner cupboard's doors open within the corner it fills: one across it, or two that fold together.
      if (kind === 'diagonal' || kind === 'susanWall' || kind === 'open' || kind === 'wine') continue;
      const blind = kind === 'blindWall' ? 12 : 0, p = blind && t.flip && a0 === -w / 2 ? a0 + blind : a0, q = blind && !t.flip && b0 === w / 2 ? b0 - blind : b0;
      for (const c of across(q - p, UPPER_EVERY)) door((p + q) / 2 + c.x - c.w / 2, (p + q) / 2 + c.x + c.w / 2, t.elev, t.elev + h, hingeLeft(c, !!t.flip && kind === 'doors'));
      continue;
    }
    if (kind === 'susan' || kind === 'open') continue;
    const blind = kind === 'blind' ? d : 0, p = blind && t.flip && a0 === -w / 2 ? a0 + blind : a0, q = blind && !t.flip && b0 === w / 2 ? b0 - blind : b0, mid = (p + q) / 2, top = h - 1.5, low = KICK;
    if (q - p < 6) continue;
    if (kind === 'drawers') { for (const c of across(q - p, DRAWER_EVERY)) drawer(mid + c.x - c.w / 2, mid + c.x + c.w / 2, low, top); continue; }
    if (kind === 'pullout') { drawer(p, q, low, top); continue; }
    for (const c of across(q - p, DOOR_EVERY)) {
      const a = mid + c.x - c.w / 2, b = mid + c.x + c.w / 2;
      // A sink cabinet's top is a false front, which only tips out a little.
      if (kind !== 'sink' && kind !== 'sinkTilt') drawer(a, b, top - TOP_DRAWER, top);
      door(a, b, low, top - TOP_DRAWER, kind === 'blind' ? !t.flip : hingeLeft(c));
    }
  }
  return out.map((r) => ({ ...r, z0: r.z0 + (shape === 'cabinetBase' ? t.elev : 0), z1: r.z1 + (shape === 'cabinetBase' ? t.elev : 0) }));
}

/** A reach on the plan: the four corners of the space in front of the cabinet's doors that it opens into. Whatever is no further out than the doors, like a dishwasher beside them, is out of its way. */
export function reachCorners(t: Thing, r: Reach, pastHinge = false): [number, number][] {
  const a = alongOf(t.rot), f = frontOf(t.rot), d = t.deep ?? t.size.d, ra = r.a - (pastHinge && r.hinge === 'a' ? DOOR_THICK : 0), rb = r.b + (pastHinge && r.hinge === 'b' ? DOOR_THICK : 0);
  return [[ra, DOOR_THICK], [rb, DOOR_THICK], [rb, r.out], [ra, r.out]].map(([u, v]) => [t.x + a.x * u + f.x * (d + v), t.y + a.y * u + f.y * (d + v)]);
}
