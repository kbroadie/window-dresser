import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { carve, cutaway, isCut, split, STUB } from './cutaway';

const h = defaultProject(), from = (x: number, y: number) => ({ x: x * Math.SQRT1_2, y: y * Math.SQRT1_2 });

describe('cutting walls down to see in', () => {
  it('leaves the two outside walls on the far side standing and cuts what is in front of a room', () => {
    const cuts = cutaway(h, from(1, 1));
    expect(isCut(cuts, 'back', 300)).toBe(true); expect(isCut(cuts, 'end', 100)).toBe(true);
    expect(isCut(cuts, 'front', 200)).toBe(false); expect(isCut(cuts, 'garage-4', 800)).toBe(false);
    const back = cutaway(h, from(-1, -1));
    expect(isCut(back, 'back', 300)).toBe(false); expect(isCut(back, 'front', 200)).toBe(true);
  });

  it('keeps the far walls of the room you look at, and never a half wall or one seen from the end', () => {
    expect(isCut(cutaway(h, from(1, 1)), 'kitchen-family', 200)).toBe(true);
    expect(isCut(cutaway(h, from(1, 1), 'kitchen'), 'kitchen-family', 200)).toBe(false);
    expect(isCut(cutaway(h, from(-1, 1), 'kitchen'), 'kitchen-family', 200)).toBe(true);
    for (const x of [-1, 1]) for (const y of [-1, 1]) expect(cutaway(h, from(x, y)).bar).toBeUndefined();
    expect(cutaway(h, { x: 0, y: 1 })['kitchen-family']).toBeUndefined();
  });

  it('leaves a strip of what is cut, and the rest whole', () => {
    const wall = h.walls.find((w) => w.id === 'back')!, cuts = { back: [[100, 200]] as [number, number][] };
    expect(split(cuts, 'back', 0, 300).map((q) => [q.a, q.b, q.cut])).toEqual([[0, 100, false], [100, 200, true], [200, 300, false]]);
    const area = (all: number[][][]) => all.reduce((n, [a, b, c]) => n + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2, 0);
    const left = [[[0, 0, 3], [300, 0, 3], [300, 90, 3]], [[0, 0, 3], [300, 90, 3], [0, 90, 3]]].flatMap((t) => carve(cuts, wall, t));
    expect(area(left)).toBeCloseTo(200 * 90 + 100 * STUB);
    // One that faces along the wall is on one side or the other.
    expect(carve(cuts, wall, [[150, 0, 0], [150, 0, 5], [150, 90, 5]]).flat().every((p) => p[1] <= STUB)).toBe(true);
  });
});
