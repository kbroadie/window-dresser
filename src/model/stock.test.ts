import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { partOf } from '../modes/build/hands';
import { makeLookup } from './budget';
import { sizesOf } from './place';
import { fill, gripsOf, STOCK, stretch, toStock } from './stock';
import type { Thing } from './types';

const base: Thing = { id: 'b', category: 'Base cabinets', optionId: null, x: 100, y: 0, rot: 0, elev: 0, size: { w: 30, d: 24, h: 36 }, custom: true };
const upper: Thing = { id: 'u', category: 'Upper cabinets', optionId: null, x: 100, y: 0, rot: 0, elev: 54, size: { w: 30, d: 12, h: 30 }, custom: true };

describe('stock cabinet sizes', () => {
  it('fills a long run with even stock boxes and a filler under 3 in.', () => {
    expect(fill(80, STOCK.cabinetBase!.w)).toEqual([27, 27, 24, 2]);
    expect(fill(72, STOCK.cabinetBase!.w)).toEqual([36, 36]);
    expect(fill(5, STOCK.cabinetBase!.w)).toEqual([9]);
  });

  it('snaps a typed size to the nearest stock one, and makes a long run of stock boxes', () => {
    expect(toStock(base, { w: 31, d: 25, h: 34 }).size).toEqual({ w: 30, d: 24, h: 36 });
    expect(toStock(upper, { w: 20, d: 13, h: 20 }).size).toEqual({ w: 21, d: 12, h: 18 });
    const run = toStock(base, { w: 80, d: 24, h: 36 });
    expect([run.size.w, run.boxes]).toEqual([80, [27, 27, 24, 2]]);
  });

  it('pulls an end to the next stock width, keeping the other end where it was', () => {
    const wider = stretch(base, base.size, 'right', 4);
    expect([wider.size.w, wider.x]).toEqual([33, 101.5]);
    const narrower = stretch(base, base.size, 'left', -2);
    expect([narrower.size.w, narrower.x]).toEqual([27, 101.5]);
    expect(stretch(base, base.size, 'left', -1).size.w).toBe(30);
    expect(stretch(base, base.size, 'left', -7).size.w).toBe(24);
    // A floor cabinet only has its ends to pull. A wall cabinet grows down from its top, and out from the wall.
    expect(gripsOf(base)).toEqual(['left', 'right']);
    const taller = stretch(upper, upper.size, 'down', 5);
    expect([taller.size.h, taller.elev, taller.elev + taller.size.h]).toEqual([36, 48, 84]);
    expect(stretch(upper, upper.size, 'out', 20).size.d).toBe(24);
  });

  it('pulls the box at the end of a run, past a filler there', () => {
    const run: Thing = { ...base, size: { w: 80, d: 24, h: 36 }, boxes: [2, 18, 36, 24] };
    expect(stretch(run, run.size, 'right', 3).boxes).toEqual([2, 18, 36, 27]);
    expect(stretch(run, run.size, 'left', -3).boxes).toEqual([2, 15, 36, 24]);
  });

  it('measures a cabinet, and how high a wall cabinet is off the floor', () => {
    const p = withRemodel(defaultProject()), lookup = makeLookup(p.catalog);
    expect(sizesOf(p, base, lookup).map((m) => m.length)).toEqual([30, 24, 36]);
    expect(sizesOf(p, upper, lookup).map((m) => m.length)).toEqual([30, 12, 30, 54]);
  });

  it('tells a counter from the cabinet under it, for a right click', () => {
    const p = withRemodel(defaultProject()), lookup = makeLookup(p.catalog), at = { kind: 'thing' as const, id: 'base-1' };
    expect([partOf(p, at, 35.5, lookup), partOf(p, at, 20, lookup), partOf(p, { kind: 'floor', room: 'kitchen' }, 0, lookup), partOf(p, { kind: 'thing', id: 'counter-over-wall' }, 30, lookup), partOf(p, { kind: 'thing', id: 'kitchen-splash-1' }, 40, lookup)])
      .toEqual(['top', 'wall', 'floor', 'top', 'wall']);
  });
});
