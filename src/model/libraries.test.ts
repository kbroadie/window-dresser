import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { sampleId, SAMPLES } from '../data/samples';
import { parseProject } from '../io/schema';
import { makeLookup } from './budget';
import { entriesIn, isOn, libraryOf } from './libraries';
import { placeAt, roomMeasures } from './place';
import { roomAt } from './structure';
import type { Thing } from './types';

describe('libraries', () => {
  it('sorts every kind of product into materials, appliances, furniture or lighting', () => {
    expect(['Floor', 'Wall paint', 'Countertop', 'Cabinets', 'Baseboard & trim'].map(libraryOf)).toEqual(Array(5).fill('materials'));
    expect(['Refrigerator', 'Range', 'Toilet', 'Kitchen sink', 'Power outlet'].map(libraryOf)).toEqual(Array(5).fill('appliances'));
    expect(['Sofa', 'Bed', 'Rug', 'Hanging shelf', 'My own thing'].map(libraryOf)).toEqual(Array(5).fill('furniture'));
    expect(['Ceiling light', 'Sconces', 'Floor lamp', 'Ceiling fan'].map(libraryOf)).toEqual(Array(4).fill('lighting'));
    expect(['Window', 'Interior door', 'Water heater'].map(libraryOf)).toEqual([undefined, undefined, undefined]);
    // Every sample that can be placed or put on a surface is in a library.
    for (const o of SAMPLES.filter((x) => !x.isNone)) if (!['Window', 'Interior door', 'Closet door', 'Hardware', 'Shower valve', 'Surround install', 'Water heater', 'Heating & cooling'].includes(o.category)) expect(libraryOf(o.category), o.category).toBeDefined();
  });

  it('lists a sample under two kinds once, and switching it off takes both', () => {
    const p = withRemodel(defaultProject()), kinds = entriesIn(p.catalog, 'materials'), all = kinds.flatMap((k) => k.entries);
    const subway = all.filter((e) => e.name === 'White subway tile, 3 x 6 in.');
    expect(subway).toHaveLength(1);
    expect(subway[0].ids.length).toBe(2);
    // Yours are listed, and are yours.
    expect(all.find((e) => e.name === 'Sage stick tile, 8 in. wide')?.mine).toBe(true);
    expect(isOn(subway[0].ids, SAMPLES.find((o) => o.id === subway[0].ids[1]))).toBe(false);
    expect(isOn([], SAMPLES[0])).toBe(true);
  });
});

describe('placing in the open', () => {
  it('moves a whole inch at a time', () => {
    const p = withRemodel(defaultProject()), lookup = makeLookup(p.catalog), room = p.rooms.find((r) => r.id === 'family')!;
    const xs = room.shape.map((q) => q[0]), ys = room.shape.map((q) => q[1]), aim = { x: (Math.min(...xs) + Math.max(...xs)) / 2 + 12.37, y: (Math.min(...ys) + Math.max(...ys)) / 2 + 12.61, z: 0 };
    expect(roomAt(p.rooms, aim.x, aim.y)?.id).toBe('family');
    const t: Thing = { id: 'stool', category: 'Coffee table', optionId: null, x: 0, y: 0, rot: 0, elev: 0, size: { w: 13.5, d: 13.5, h: 18 } };
    const at = (dx: number, dy: number) => placeAt({ ...p, things: [] }, t, { ...aim, x: aim.x + dx, y: aim.y + dy }, lookup).thing;
    const a = at(0, 0), whole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;
    // Wherever the pointer is, it lands a whole number of inches from where it was, and within an inch of the pointer.
    for (const [dx, dy] of [[0.2, 0.3], [1, 1], [5.4, -3.3], [-7.8, 2.6]]) {
      const b = at(dx, dy);
      expect([whole(b.x - a.x), whole(b.y - a.y)]).toEqual([true, true]);
      expect(Math.abs(b.x - a.x - dx)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y - a.y - dy)).toBeLessThanOrEqual(1);
    }
  });
});

describe('room sizes', () => {
  it('measures the walls of a room along the floor, and the ceiling at each corner', () => {
    const p = withRemodel(defaultProject()), m = roomMeasures(p, 'kitchen');
    const floor = m.filter((q) => q.from[2] === 0 && q.to[2] === 0), up = m.filter((q) => q.to[2] > 0);
    expect(floor.length).toBeGreaterThan(2);
    expect(up.length).toBeGreaterThan(2);
    for (const q of floor) expect(Math.hypot(q.to[0] - q.from[0], q.to[1] - q.from[1])).toBeCloseTo(q.length, 5);
    for (const q of up) expect(q.length).toBeGreaterThan(80);
    // Each corner is measured once.
    expect(new Set(up.map((q) => `${q.from[0]},${q.from[1]}`)).size).toBe(up.length);
  });
});

describe('cabinets and cupboards', () => {
  it('keeps the ids of the renamed kinds and products, and moves a saved project over to the new names', () => {
    expect(sampleId('Cupboards', 'Honey veneer slab cupboards, no handles')).toBe('sample-upper-cabinets-honey-veneer-slab-upper-cabinets-no-handles');
    expect(sampleId('Cabinets', 'Honey veneer slab cabinets, no handles')).toBe('sample-base-cabinets-honey-veneer-slab-cabinets-no-handles');
    const p = defaultProject(), cupboards = sampleId('Cupboards', 'Honey veneer slab cupboards, no handles');
    p.things.find((t) => t.id === 'upper-1')!.optionId = cupboards;
    const old = JSON.parse(JSON.stringify(p).replaceAll('"category":"Cupboards"', '"category":"Upper cabinets"').replaceAll('"category":"Cabinets"', '"category":"Base cabinets"'));
    const back = parseProject(old), up = back.things.find((t) => t.id === 'upper-1')!;
    expect([up.category, up.optionId, back.things.some((t) => t.category === 'Base cabinets' || t.category === 'Upper cabinets')]).toEqual(['Cupboards', p.things.find((t) => t.id === 'upper-1')!.optionId, false]);
    expect(SAMPLES.find((o) => o.id === up.optionId)?.name).toBe('Honey veneer slab cupboards, no handles');
  });
});
