import { expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { makeLookup } from './lookup';
import { hungOn, placeAt, snapsFrom } from './place';
import { exactIn, facesOf, roomCorner } from './structure';
import { thingSolid } from './things';
import type { Thing } from './types';

const h = defaultProject('stripped'), lookup = makeLookup(h.catalog), whole = (n: number) => Math.abs(n - Math.round(n));
const box = (category: string, more: Partial<Thing> = {}): Thing => ({ id: 'new', category, x: 0, y: 0, rot: 0, elev: 0, size: { w: 29.9375, d: 26.4375, h: 36 }, ...more }) as Thing;

it('counts the grid from where a thing being moved is measured, so its near edge is on a line', () => {
  let tried = 0;
  for (const [x, y] of [[120, 250], [131.3, 262.7], [420, 120], [433.4, 97.9]]) {
    const t = placeAt(h, box('Decor', { rot: 90 }), { x, y, z: 0 }, lookup, { turned: true }).thing, at = snapsFrom(h, t, lookup), s = thingSolid(h, t, lookup);
    // One side or the other is whole inches away, unless it is centered between two walls.
    for (const [a, b, from] of [[s.x0, s.x1, at.x], [s.y0, s.y1, at.y]]) if (Math.min(whole(a - from), whole(b - from)) < 0.01) tried++;
  }
  expect(tried).toBeGreaterThanOrEqual(6);
});

it('draws the grid on the wall a thing is hung on, and on no wall for a thing on the floor', () => {
  const face = facesOf(h, 'kitchen').find((f) => f.strips.some((s) => s.c1 - s.c0 > 50))!, strip = face.strips.reduce((m, s) => (s.c1 - s.c0 > m.c1 - m.c0 ? s : m)), c = (strip.c0 + strip.c1) / 2, flat = face.wall.a[1] === face.wall.b[1];
  const t = placeAt(h, box('Cupboards', { size: { w: 30, d: 12, h: 30 } }), { x: flat ? c : face.at, y: flat ? face.at : c, z: 70, face }, lookup).thing;
  expect(hungOn(h, t)).toEqual({ kind: 'wall', room: 'kitchen', face: face.id });
  expect(hungOn(h, box('Range', { x: t.x, y: t.y }))).toBeUndefined();
});

it('gives a size to the sixteenth of an inch', () => { expect([29.9375, 26.4375, 36.25, 30, 0.5, 33.999].map(exactIn)).toEqual(['29 15/16"', '26 7/16"', '36 1/4"', '30"', '1/2"', '34"']); });

it('starts each room’s grid at the faces of its walls', () => {
  for (const r of h.rooms.filter((q) => q.shape.length)) {
    const [x, y] = roomCorner(h, r), near = facesOf(h, r.id).filter((f) => f.side === '+');
    if (near.some((f) => f.wall.a[0] === f.wall.b[0])) expect(near.map((f) => f.at)).toContain(x);
    if (near.some((f) => f.wall.a[1] === f.wall.b[1])) expect(near.map((f) => f.at)).toContain(y);
  }
});
