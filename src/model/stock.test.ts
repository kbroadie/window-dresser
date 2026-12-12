import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { partOf } from '../modes/build/hands';
import { makeLookup } from './budget';
import { WALL_AREA } from './categories';
import { sizesOf } from './place';
import { fill, gripsOf, isReal, STOCK, stretch, toStock } from './stock';
import type { Thing } from './types';

const base: Thing = { id: 'b', category: 'Cabinets', optionId: null, x: 100, y: 0, rot: 0, elev: 0, size: { w: 30, d: 24, h: 36 }, custom: true };
const upper: Thing = { id: 'u', category: 'Cupboards', optionId: null, x: 100, y: 0, rot: 0, elev: 54, size: { w: 30, d: 12, h: 30 }, custom: true };

const WIDE = [9, 12, 15, 18, 21, 24, 27, 30, 33, 36];
const fridge: Thing = { id: 'f', category: 'Refrigerator', optionId: null, x: 0, y: 0, rot: 0, elev: 0, size: { w: 33, d: 30, h: 67 }, custom: true };
const hood: Thing = { id: 'h', category: 'Range hood', optionId: null, x: 0, y: 0, rot: 0, elev: 66, size: { w: 30, d: 20, h: 6 }, custom: true };

describe('real sizes', () => {
  it('fills a long run with even real boxes and leaves the rest open, with no filler', () => {
    expect(fill(80, WIDE)).toEqual([27, 27, 24]);
    expect(fill(72, WIDE)).toEqual([36, 36]);
    expect(fill(5, WIDE)).toEqual([9]);
  });

  it('knows a size by all three at once', () => {
    expect(isReal(base, base.size)).toBe(true);
    // A 24 in. wide wall cabinet comes 30, 36 or 42 in. tall, but not 15.
    expect(isReal(upper, { w: 24, d: 12, h: 15 })).toBe(false);
    expect(isReal(upper, { w: 30, d: 12, h: 15 })).toBe(true);
    expect(isReal(fridge, fridge.size)).toBe(true);
    expect(isReal(fridge, { w: 33, d: 28.75, h: 65 })).toBe(false);
    expect(isReal({ ...base, boxes: [2, 18, 36] }, { w: 56, d: 24, h: 36 })).toBe(false);
    for (const list of Object.values(STOCK)) for (const f of list!) expect(f.w > 0 && f.d > 0 && f.h > 0).toBe(true);
  });

  it('snaps a typed size to the nearest real one, and makes a long run of real boxes', () => {
    expect(toStock(base, { w: 31, d: 25, h: 34 }).size).toEqual({ w: 30, d: 24, h: 36 });
    expect(toStock(upper, { w: 31, d: 13, h: 20 }).size).toEqual({ w: 30, d: 12, h: 18 });
    // No 21 in. wall cabinet comes 18 in. tall, so it is the nearest one that does.
    expect(isReal(upper, toStock(upper, { w: 20, d: 13, h: 20 }).size)).toBe(true);
    const run = toStock(base, { w: 80, d: 24, h: 36 });
    expect([run.size.w, run.boxes]).toEqual([78, [27, 27, 24]]);
    expect(toStock(fridge, { w: 35, d: 33, h: 69 }).size).toEqual({ w: 36, d: 33, h: 70 });
  });

  it('pulls a fridge or a hood only to sizes they are sold in', () => {
    expect(gripsOf(fridge)).toEqual(['left', 'right', 'up', 'out']);
    expect(gripsOf(hood)).toEqual(['left', 'right', 'down', 'out']);
    // No 36 in. top freezer, so it becomes the nearest 36 in. fridge.
    const wide = stretch(fridge, fridge.size, 'right', 3);
    expect(wide.size).toEqual({ w: 36, d: 33, h: 70 });
    expect(stretch(fridge, fridge.size, 'right', 1).size).toEqual(fridge.size);
    const wider = stretch(hood, hood.size, 'left', 6);
    expect([wider.size, wider.elev]).toEqual([{ w: 36, d: 20, h: 6 }, 66]);
    // A hood pulled down becomes one with a chimney, and keeps its top.
    const chimney = stretch(hood, hood.size, 'down', 20);
    expect([chimney.size.h, chimney.elev + chimney.size.h]).toEqual([30, 72]);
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
    // Only the short ones over a fridge come 24 in. deep.
    expect(stretch(upper, upper.size, 'out', 20).size).toEqual({ w: 30, d: 24, h: 24 });
    expect(stretch({ ...upper, size: { w: 30, d: 12, h: 15 } }, { w: 30, d: 12, h: 15 }, 'out', 20).size).toEqual({ w: 30, d: 24, h: 15 });
  });

  it('pulls the box at the end of a run', () => {
    const run: Thing = { ...base, size: { w: 78, d: 24, h: 36 }, boxes: [18, 36, 24] };
    expect(stretch(run, run.size, 'right', 3).boxes).toEqual([18, 36, 27]);
    expect(stretch(run, run.size, 'left', -3).boxes).toEqual([15, 36, 24]);
  });

  it('measures a cabinet, and how high a wall cabinet is off the floor', () => {
    const p = withRemodel(defaultProject()), lookup = makeLookup(p.catalog);
    expect(sizesOf(p, base, lookup).map((m) => m.length)).toEqual([30, 24, 36]);
    expect(sizesOf(p, upper, lookup).map((m) => m.length)).toEqual([30, 12, 30, 54]);
  });

  it('tells a counter from the cabinet under it, for a right click', () => {
    // The remodel has no kitchen cabinets, so one the house had comes back for this.
    const p = withRemodel(defaultProject()), lookup = makeLookup(p.catalog), at = { kind: 'thing' as const, id: 'base-1' };
    const bar = p.things.find((t) => t.id === 'counter-over-wall')!;
    p.things.push(defaultProject().things.find((t) => t.id === 'base-1')!, { ...bar, id: 'tile', category: WALL_AREA, elev: 36 });
    expect([partOf(p, at, 35.5, lookup), partOf(p, at, 20, lookup), partOf(p, { kind: 'floor', room: 'kitchen' }, 0, lookup), partOf(p, { kind: 'thing', id: 'counter-over-wall' }, 30, lookup), partOf(p, { kind: 'thing', id: 'tile' }, 40, lookup)])
      .toEqual(['top', 'wall', 'floor', 'top', 'wall']);
  });
});

describe('shelves', () => {
  const shelf: Thing = { id: 's', category: 'Wall shelf', optionId: null, x: 100, y: 0, rot: 0, elev: 54, size: { w: 36, d: 12, h: 1.25 }, custom: true };
  it('cuts a shelf to length a whole inch at a time, only as deep as boards come', () => {
    expect(gripsOf(shelf)).toEqual(['left', 'right', 'out']);
    const longer = stretch(shelf, shelf.size, 'right', 5.4);
    expect([longer.size.w, longer.x]).toEqual([41, 102.5]);
    expect(stretch(shelf, shelf.size, 'right', 200).size.w).toBe(96);
    expect(stretch(shelf, shelf.size, 'out', -2).size.d).toBe(10);
    expect(isReal(shelf, { w: 58.75, d: 12, h: 1.25 })).toBe(true);
    expect(isReal(shelf, { w: 36, d: 11, h: 1.25 })).toBe(false);
    expect(toStock(shelf, { w: 40, d: 9.5, h: 3 }).size).toEqual({ w: 40, d: 10, h: 2 });
  });
});

describe('corners', () => {
  it('sizes a corner cabinet and cupboard only as they are made for a corner', () => {
    const blind = { ...base, corner: true, size: { w: 36, d: 24, h: 36 } }, diagonal = { ...upper, corner: true, size: { w: 24, d: 24, h: 30 } };
    expect([isReal(blind, blind.size), isReal(blind, { w: 30, d: 24, h: 36 }), isReal(diagonal, diagonal.size), isReal(diagonal, { w: 30, d: 12, h: 30 })]).toEqual([true, false, true, false]);
    expect(stretch(blind, blind.size, 'right', 4).size.w).toBe(39);
    expect(toStock(diagonal, { w: 30, d: 20, h: 33 }).size).toEqual({ w: 24, d: 24, h: 30 });
  });
});
