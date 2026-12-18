import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { affected, categoriesFor, put, sameTarget } from './apply';
import { allCounterParts, counterLines, outlineOf, surfaceOf, surfaces, without } from './counters';
import { makeLookup } from './lookup';
import { counterSizes } from './place';
import type { Thing } from './types';

describe('counters', () => {
  const p = defaultProject(), lookup = makeLookup(p.catalog);

  it('makes one surface of counters that run into or along each other at the same height', () => {
    // The pull-out's counter is cut off by the range, and the coffee nook's stands on its own; the corner, the spacers on each side of it and the sink run together.
    expect(surfaces(p, lookup)).toEqual([['planned-spice'], ['planned-sink-cabinet', 'planned-corner', 'planned-corner-filler', 'planned-corner-spacer'], ['planned-coffee']]);
    expect(surfaceOf(p, 'planned-corner-filler', lookup)).toEqual(['planned-sink-cabinet', 'planned-corner', 'planned-corner-filler', 'planned-corner-spacer']);
    // Corners that only touch, or a counter higher up, don't join.
    const a: Thing = { id: 'a', category: 'Cabinets', optionId: null, x: 0, y: 0, rot: 0, elev: 0, size: { w: 30, d: 24, h: 36 }, custom: true };
    const q = { ...p, things: [a, { ...a, id: 'b', x: 30, y: 24 }, { ...a, id: 'c', x: 30, elev: 6 }, { ...a, id: 'd', x: -30 }] };
    expect(surfaces(q, lookup)).toEqual([['a', 'd'], ['b'], ['c']]);
  });

  it('draws each part of a surface once, so two counters that run over each other have no seam', () => {
    // The corner cabinet's counter covers the end of the spacer right of the range, so that one only draws what is left,
    // and the spacer behind the corner cabinet only what that one doesn't.
    expect([...allCounterParts(p, lookup)]).toEqual([
      ['planned-corner-filler', [{ x0: 369.75, x1: 376.25, y0: 178, y1: 184.0625 }, { x0: 369.75, x1: 374.75, y0: 184.0625, y1: 203.5 }]],
      ['planned-corner-spacer', [{ x0: 376.25, x1: 400.25, y0: 178, y1: 184.0625 }]],
    ]);
    expect(without({ x0: 0, y0: 0, x1: 10, y1: 10 }, [{ x0: 4, y0: -1, x1: 6, y1: 11 }])).toEqual([{ x0: 0, x1: 4, y0: 0, y1: 10 }, { x0: 6, x1: 10, y0: 0, y1: 10 }]);
  });

  it('outlines a surface once, as an L around the corner, and measures it as one', () => {
    const ids = surfaceOf(p, 'planned-corner', lookup), o = outlineOf(p, ids, lookup)!;
    expect(o.edges.map((e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]))).toEqual([30.5, 5, 25.5, 25.5, 79.5, 105]);
    expect([o.z, o.box, o.area]).toEqual([36, { x0: 369.75, y0: 178, x1: 400.25, y1: 283 }, 30.5 * 25.5 + 25.5 * 79.5]);
    // Only the first cabinet under it draws it on a plan.
    expect(ids.map((id) => counterLines(p, p.things.find((t) => t.id === id)!, lookup).length)).toEqual([6, 0, 0, 0]);
    // Shift shows its six edges, how thick it is, and how far it hangs past each box under it: in front of each, and over the dishwasher past the sink cabinet.
    expect(counterSizes(p, 'planned-corner', lookup).map((m) => m.length)).toEqual([30.5, 5, 25.5, 25.5, 79.5, 105, 1.5, 23.9375, 1.5, 1.5, 1.5, 1.5]);
  });

  it('is picked by itself, and takes a finish all over at once', () => {
    const top = { kind: 'top' as const, id: 'planned-corner' };
    expect(categoriesFor(p, top)).toEqual(['Countertop']);
    expect(sameTarget(p, top, { kind: 'top', id: 'planned-sink-cabinet' })).toBe(true);
    expect(sameTarget(p, top, { kind: 'top', id: 'planned-spice' })).toBe(false);
    expect(affected(p, top, 'one').map((t) => (t as { id: string }).id)).toEqual(['planned-sink-cabinet', 'planned-corner', 'planned-corner-filler', 'planned-corner-spacer']);
    const black = p.catalog.find((o) => o.name === 'Soapstone')?.id ?? 'soap', after = put(p, top, 'one', 'Countertop', black)!;
    expect(after.things.filter((t) => t.topId === black).map((t) => t.id)).toEqual(['planned-sink-cabinet', 'planned-corner', 'planned-corner-filler', 'planned-corner-spacer']);
    // The cabinets under it keep their own finish.
    expect(after.things.find((t) => t.id === 'planned-corner')!.optionId).toBe(p.things.find((t) => t.id === 'planned-corner')!.optionId);
  });
});
