import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { SAMPLES } from '../data/samples';
import { partOf } from '../modes/build/hands';
import { makeLookup } from './lookup';
import { WALL_AREA } from './categories';
import { blockedBy, counterSizes, sizesOf } from './place';
import { counterOf } from './things';
import { fill, gripsOf, isOrdered, isReal, STOCK, stretch, toStock } from './stock';
import type { Thing } from './types';

const base: Thing = { id: 'b', category: 'Cabinets', optionId: null, x: 100, y: 0, rot: 0, elev: 0, size: { w: 30, d: 24, h: 36 }, custom: true };
const upper: Thing = { id: 'u', category: 'Cupboards', optionId: null, x: 100, y: 0, rot: 0, elev: 54, size: { w: 30, d: 12, h: 30 }, custom: true };

const WIDE = [9, 12, 15, 18, 21, 24, 27, 30, 33, 36];
const fridge: Thing = { id: 'f', category: 'Refrigerator', optionId: null, x: 0, y: 0, rot: 0, elev: 0, size: { w: 30, d: 32, h: 66.375 }, custom: true };
const hood: Thing = { id: 'h', category: 'Range hood', optionId: null, x: 0, y: 0, rot: 0, elev: 66, size: { w: 30, d: 20, h: 6 }, custom: true };

describe('real sizes', () => {
  it('fills a long run with even real boxes and leaves the rest open, with no filler', () => {
    expect(fill(80, WIDE)).toEqual([27, 27, 24]);
    expect(fill(72, WIDE)).toEqual([36, 36]);
    expect(fill(5, WIDE)).toEqual([9]);
  });

  it('knows a size by all three at once', () => {
    expect(isReal(base, base.size)).toBe(true);
    // A 21 in. wide wall cabinet comes 30, 36 or 42 in. tall, but not 15. The short ones start at 24 in. wide, and only they come deeper than 15.
    expect(isReal(upper, { w: 21, d: 12, h: 15 })).toBe(false);
    for (const d of [12, 15, 18, 21, 24]) for (const h of [12, 15, 18, 24]) expect(isReal(upper, { w: 30, d, h })).toBe(true);
    expect([12, 15, 18, 24].map((d) => isReal(upper, { w: 30, d, h: 30 }))).toEqual([true, true, false, false]);
    expect([24, 21, 18, 15, 12].every((d) => isReal(base, { w: 30, d, h: 36 }))).toBe(true);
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
    expect(toStock(fridge, { w: 35, d: 28, h: 69 }).size).toEqual({ w: 32.125, d: 28.125, h: 70 });
  });

  it('says which cabinets usually have to be ordered', () => {
    const at = (t: Thing, w: number, h: number) => isOrdered({ ...t, size: { ...t.size, w, h } }, { ...t.size, w, h });
    expect([12, 15, 18, 24, 30, 36].some((w) => at(base, w, 36) || at(upper, w, 30) || at(upper, w, 36))).toBe(false);
    expect([9, 21, 27].every((w) => at(base, w, 36) && at(upper, w, 30))).toBe(true);
    // Any depth but 12 and 24, and short ones other than 30 and 36 in. wide.
    expect([15, 18, 21].every((d) => isOrdered({ ...base, size: { w: 30, d, h: 36 } }, { w: 30, d, h: 36 }))).toBe(true);
    expect([at(upper, 30, 15), at(upper, 36, 12), at(upper, 24, 15), at(upper, 27, 12)]).toEqual([false, false, true, true]);
    expect([at(upper, 30, 42), at({ ...base, boxes: [30, 27] }, 57, 36), at(fridge, 30, 66.375)]).toEqual([true, true, false]);
  });

  it('has only the appliances that are staying or being considered, at the size of each', () => {
    const at = (c: string) => SAMPLES.filter((o) => o.category === c).map((o) => [o.model, o.sizeIn!.w, o.depthIn, o.sizeIn!.h]);
    expect(['Refrigerator', 'Range', 'Dishwasher', 'Washer', 'Dryer', 'Range hood', 'Microwave'].flatMap(at)).toEqual([
      ['FFHT2045VW', 30, 32, 66.375], ['FFHT2045VS', 30, 32, 66.375], ['RF18A5101SR', 32.125, 28.125, 70], ['NX60A6511SS', 29.9375, 26.4375, 36.125], ['NSG6DG8100SR', 29.9375, 26.4375, 36.25], ['MDB4949SKZ', 23.875, 24.5, 33.625], ['GUD24ESSMWW', 23.75, 27.375, 74.875],
      // A hood is no one maker's: an insert built into a wood cover.
      [undefined, 30, 20, 6], [undefined, 30, 21, 18],
    ]);
    for (const o of SAMPLES) if (o.model) expect(isReal({ ...fridge, category: o.category }, { w: o.sizeIn!.w, d: o.depthIn!, h: o.sizeIn!.h }), o.name).toBe(true);
  });

  it('pulls a hood only to sizes they are sold in, and a fridge not at all', () => {
    expect(gripsOf(fridge)).toEqual([]);
    expect(gripsOf(hood)).toEqual(['left', 'right', 'down', 'out']);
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
    // A floor cabinet has its ends and front to pull, and the front edge of its counter, which hangs past it only there. A wall cabinet grows down from its top, and out from the wall.
    expect(gripsOf(base)).toEqual(['left', 'right', 'out', 'topFront']);
    // A spacer is cut to fit, any width up to 9 in., and only measured.
    const spacer = { ...base, piece: 'base-spacer', size: { w: 6.0625, d: 24, h: 36 } };
    expect([gripsOf(spacer), isReal(spacer, spacer.size), isReal(spacer, { ...spacer.size, w: 10 })]).toEqual([[], true, false]);
    const taller = stretch(upper, upper.size, 'down', 5);
    expect([taller.size.h, taller.elev, taller.elev + taller.size.h]).toEqual([36, 48, 84]);
    // Only the short ones over a fridge come 24 in. deep, so a tall one stops at 15.
    expect(stretch(upper, upper.size, 'out', 3).size).toEqual({ w: 30, d: 15, h: 30 });
    expect(stretch({ ...upper, size: { w: 30, d: 12, h: 15 } }, { w: 30, d: 12, h: 15 }, 'out', 20).size).toEqual({ w: 30, d: 24, h: 15 });
  });

  it('pulls a counter past its cabinet, a half inch at a time, and leaves the cabinet as it is', () => {
    const bar = stretch(base, base.size, 'topFront', 12.2), both = stretch(bar, bar.size, 'topLeft', 1);
    expect([both.over, both.size, both.x, both.y]).toEqual([{ left: 1, right: 0, front: 12, back: 0 }, base.size, 100, 0]);
    const top = counterOf(both, both.size);
    expect([top.size, top.elev, top.x, top.y]).toEqual([{ w: 31, d: 36, h: 1.5 }, 34.5, 99.5, 0]);
    // It can't be pulled shorter than the cabinet, and a stock one starts out over the doors.
    expect(stretch(both, both.size, 'topFront', -50).over!.front).toBe(0);
    expect(stretch({ ...base, piece: 'base' }, base.size, 'topRight', 2).over).toEqual({ left: 0, right: 2, front: 1.5, back: 0 });
  });

  it("stops a counter at a wall, but lets two meet in a corner", () => {
    // Without the stripped house's kitchen, which stands where these go.
    const s = defaultProject(), p = { ...s, things: s.things.filter((t) => t.category !== 'Range' && !t.id.startsWith('planned-')) }, lookup = makeLookup(p.catalog), put = (t: Partial<Thing>) => ({ ...base, ...t }) as Thing;
    const a = put({ id: 'a', piece: 'base', x: 372, y: 178 }), hit = (t: Thing, ...more: Thing[]) => blockedBy({ ...p, things: [...p.things, t, ...more] }, t, lookup);
    expect(hit(a)).toBeUndefined();
    expect(hit(stretch(a, a.size, 'topBack', 0.5))).toBe('A wall is in the way');
    expect(hit(stretch(a, a.size, 'topFront', 12))).toBeUndefined();
    // Another one stands beside it, so the counter can't go over there.
    const b = put({ id: 'c', x: 342, y: 178 });
    expect(hit(a, b)).toBeUndefined();
    expect(hit(stretch(a, a.size, 'topLeft', 1), b)).toMatch(/in the way/);
    // Around a corner, the front of one runs over the end of the other.
    const far = put({ id: 'd', piece: 'base', x: 400.25, y: 217, rot: 90 }), near = put({ id: 'e', piece: 'base', x: 385.25, y: 178 });
    expect([hit(near, far), hit({ ...near, over: { left: 0, right: 0, front: 1.5, back: 0 } }, far)]).toEqual([undefined, undefined]);
    expect(hit(stretch(near, near.size, 'topFront', 6), far)).toMatch(/in the way/);
  });

  it('pulls the box at the end of a run', () => {
    const run: Thing = { ...base, size: { w: 78, d: 24, h: 36 }, boxes: [18, 36, 24] };
    expect(stretch(run, run.size, 'right', 3).boxes).toEqual([18, 36, 27]);
    expect(stretch(run, run.size, 'left', -3).boxes).toEqual([15, 36, 24]);
  });

  it('measures a cabinet, and how high a wall cabinet is off the floor', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog);
    // Up to the underside of its counter, which is measured on its own.
    expect(sizesOf(p, base, lookup).map((m) => m.length)).toEqual([30, 24, 34.5]);
    expect(sizesOf(p, upper, lookup).map((m) => m.length)).toEqual([30, 12, 30, 54]);
  });

  it('measures a cabinet and its counter each on its own, and how far the counter hangs past each side', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog), bar = { ...base, over: { left: 0, right: 2, front: 12, back: 0 } }, stock = { ...base, id: 'c', x: 300, piece: 'base' };
    p.things.push(bar, stock);
    // The box, 34 1/2 tall under the counter, then the counter: its edges, 32 by 36, 1 1/2 thick, and what hangs past the box.
    expect(sizesOf(p, bar, lookup).map((m) => m.length)).toEqual([30, 24, 34.5]);
    expect(counterSizes(p, bar.id, lookup).map((m) => m.length)).toEqual([32, 32, 36, 36, 1.5, 2, 12]);
    // A stock one: a 24 in. box with 1/2 in. doors on it, under a counter 25 1/2 in. deep, 1 1/2 past the box.
    expect(sizesOf(p, stock, lookup).map((m) => m.length)).toEqual([30, 24, 34.5, 0.5]);
    expect(counterSizes(p, stock.id, lookup).map((m) => m.length)).toEqual([30, 30, 25.5, 25.5, 1.5, 1.5]);
  });

  it('tells a counter from the cabinet under it, for a right click', () => {
    // The stripped house has no cabinets, so one of the old ones comes back for this.
    const p = defaultProject(), lookup = makeLookup(p.catalog), at = { kind: 'thing' as const, id: 'base-1' };
    const bar = defaultProject('now').things.find((t) => t.id === 'bar-top')!;
    p.things.push(bar, defaultProject('now').things.find((t) => t.id === 'base-1')!, { ...bar, id: 'tile', category: WALL_AREA, elev: 36 });
    expect([partOf(p, at, 35.5, lookup), partOf(p, at, 20, lookup), partOf(p, { kind: 'floor', room: 'kitchen' }, 0, lookup), partOf(p, { kind: 'thing', id: 'bar-top' }, 30, lookup), partOf(p, { kind: 'thing', id: 'tile' }, 40, lookup)])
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
