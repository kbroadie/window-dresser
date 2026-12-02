import { describe, expect, it } from 'vitest';
import { defaultProject, SEED_OPTIONS } from '../data/defaultProject';
import { moveOnFloor, turnObject } from '../render/common';
import { sheetCell, tileCell } from '../textures/pattern';
import { computeBudget, computeRoomAlone, floorBoxes, makeLookup } from './budget';
import { formatHsl, parseColor, toHsl, toInputColor } from './color';
import { fitIssues } from './fit';
import { ceilingAt, elevationRect, openFloorSqFt, wallAreaIn } from './geometry';
import type { ObjectSlot, Project } from './types';

const PX_PER_IN = 5;
const bath = (p: Project) => p.rooms.find((r) => r.id === 'primary-bath')!;

describe('scale', () => {
  it('draws a 24 x 12 in. tile at 120 x 60 px at 5 px per inch', () => {
    const c = tileCell({ w: 24, h: 12 }, 'grid');
    expect([c.tiles[0].w * PX_PER_IN, c.tiles[0].h * PX_PER_IN]).toEqual([120, 60]);
  });
  it('offsets half-bond by half a tile and repeats every two rows', () => {
    const c = tileCell({ w: 24, h: 12 }, 'half');
    expect([c.w, c.h]).toEqual([24, 24]);
    expect(c.tiles.map((t) => t.x)).toEqual([0, -12, 12]);
  });
  it('repeats a photo at the width that was entered', () => {
    expect(sheetCell({ src: '', w: 20.5, h: 25, mode: 'seamless', halfDrop: false }).w).toBe(20.5);
    expect(sheetCell({ src: '', w: 20.5, h: 25, mode: 'mirror', halfDrop: false })).toMatchObject({ w: 41, h: 50 });
  });
});

describe('quantities', () => {
  it('rounds floor boxes up after waste', () => {
    expect(floorBoxes(62, 10, 20.1)).toBe(4);
    expect(floorBoxes(20, 0, 20)).toBe(1);
  });
  it('adds up the starting bathroom', () => {
    const p = defaultProject();
    const b = computeBudget(p);
    expect(b.lines.find((l) => l.option.id === 'floor-champagne-limestone')!.qty).toBe(4);
    expect(b.lines.find((l) => l.option.id === 'paint-reef-green')!.qty).toBe(2);
    expect(b.lines.find((l) => l.option.id === 'wallpaper-cassava')!.qty).toBe(3);
    expect(b.subtotal).toBe(2797.66);
    expect(b.tax).toBe(258.78);
    expect(b.total).toBe(3056.44);
    expect(b.byRoom['primary-bath']).toBeCloseTo(b.subtotal, 2);
  });
  it('totals shared flooring before rounding', () => {
    const p = defaultProject();
    p.settings.wastePct = 0;
    for (const id of ['primary-bath', 'hall-bath']) {
      const r = p.rooms.find((x) => x.id === id)!;
      r.floorSqFt = 25;
      r.slots.find((s) => s.id === 'floor')!.optionId = 'floor-champagne-limestone';
    }
    // 25 + 25 = 50 sq ft is 3 boxes of 20.1. Rounded room by room it would be 4.
    expect(computeBudget(p).lines.find((l) => l.option.category === 'Floor')!.qty).toBe(3);
    expect(computeRoomAlone(p, bath(p)).lines.find((l) => l.option.category === 'Floor')!.qty).toBe(2);
  });
  it('charges nothing for "none" options and honors manual quantities', () => {
    const p = defaultProject();
    bath(p).slots.find((s) => s.category === 'Accent wallpaper')!.optionId = 'wallpaper-none';
    p.qtyOverrides['paint-reef-green'] = 5;
    const b = computeBudget(p);
    expect(b.lines.some((l) => l.option.isNone)).toBe(false);
    expect(b.lines.find((l) => l.option.id === 'paint-reef-green')!.cost).toBe(229.9);
  });
  it('splits a two-color checkerboard between both tiles', () => {
    const p = defaultProject();
    p.settings.wastePct = 0;
    for (const id of ['a', 'b']) p.catalog.push({ ...SEED_OPTIONS[0], id, sizeIn: { w: 12, h: 12 }, sqFtPerUnit: 10, price: 10 });
    const r = bath(p);
    r.floorSqFt = 40;
    const f = r.slots.find((s) => s.id === 'floor')!;
    if (f.kind === 'surface') Object.assign(f, { optionId: 'a', altOptionId: 'b', layout: 'checker' });
    const b = computeBudget(p);
    expect(b.lines.filter((l) => ['a', 'b'].includes(l.option.id)).map((l) => l.qty)).toEqual([2, 2]);
  });
});

describe('geometry', () => {
  it('leaves about 62 sq ft open in an 8 x 10 bath with a tub and vanity', () => {
    const p = defaultProject();
    const r = { ...bath(p), w: 120 };
    (r.slots.find((s) => s.id === 'tub') as ObjectSlot).x = 90;
    expect(openFloorSqFt(r, makeLookup(p.catalog))).toBeCloseTo(63.75, 1);
  });
  it('slopes walls under a butterfly roof', () => {
    const r = { ...bath(defaultProject()), ceiling: { low: 90, high: 114, rise: 'E' as const } };
    expect(ceilingAt(r, 0, 0)).toBe(90);
    expect(ceilingAt(r, r.w, 0)).toBe(114);
    expect(wallAreaIn(r, 'N')).toBe(r.w * 102);
    expect(wallAreaIn(r, 'E')).toBe(r.d * 114);
  });
  it('moves and turns attached pieces together', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog);
    const get = (r: typeof p.rooms[0], id: string) => r.slots.find((s) => s.id === id) as ObjectSlot;
    const moved = moveOnFloor(bath(p), 'vanity', lookup, -5, 0);
    expect([get(moved, 'vanity').x, get(moved, 'mirror').x]).toEqual([49, 49]);
    expect(get(moveOnFloor(bath(p), 'vanity', lookup, -500, 0), 'vanity').x).toBe(15);
    const turned = turnObject(bath(p), 'vanity', lookup);
    const v = get(turned, 'vanity'), f = get(turned, 'sink-faucet');
    expect(v.x).toBe(132);
    expect([f.rot, f.x, f.y]).toEqual([90, 129, v.y]);
    expect(elevationRect(turned, v, v.size).wall).toBe('E');
  });
  it('warns when things will not fit', () => {
    const p = defaultProject(), r = bath(p), lookup = makeLookup(p.catalog);
    expect(fitIssues(r, lookup).map((i) => i.text)).toEqual([expect.stringMatching(/Sconces and the tub surround overlap/)]);
    r.slots.find((s) => s.id === 'vanity')!.optionId = 'vanity-cargrove-36';
    expect(fitIssues(r, lookup).some((i) => /Vanity and Tub|clearance/.test(i.text))).toBe(false);
    (r.slots.find((s) => s.id === 'vanity') as ObjectSlot).x = 60;
    expect(fitIssues(r, lookup).some((i) => /overlap/.test(i.text))).toBe(true);
  });
});

describe('color', () => {
  it('turns anything into HSL', () => {
    expect(toHsl('#7DBFA6')).toBe('hsl(157.3, 34%, 62%)');
    expect(toHsl('rgba(255, 0, 0, 0.5)')).toBe('hsla(0, 100%, 50%, 0.5)');
    expect(toHsl('nonsense', 'hsl(1, 2%, 3%)')).toBe('hsl(1, 2%, 3%)');
    expect(toInputColor(formatHsl(parseColor('#c9a653')!))).toBe('#c9a653');
  });
  it('keeps every seed color in HSL', () => {
    expect(JSON.stringify(SEED_OPTIONS)).not.toMatch(/"#[0-9a-f]/i);
  });
});
