import { describe, expect, it } from 'vitest';
import { defaultProject, SEED_OPTIONS } from '../data/defaultProject';
import { sheetCell, tileCell } from '../textures/pattern';
import { addOpening, dragInPlan, dragOpening, flipObject, moveOnFloor, moveOnWall, planDistances, slideOpening, slideZone, SNAP, turnBy, wallDistances } from './arrange';
import { computeBudget, computeRoomAlone, floorBoxes, makeLookup } from './budget';
import { formatHsl, parseColor, toHsl, toInputColor } from './color';
import { fitIssues } from './fit';
import { ceilingAt, openFloorSqFt, wallAreaIn } from './geometry';
import { freeSpot, moveRoom, moveWall, offPlan, overlapping, resizeRoom, sizeRoom, tidyHouse } from './house';
import { partLabel, slotsFor, WALLS } from './parts';
import type { ObjectSlot, Project, ZoneSlot } from './types';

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
  it('turns on the spot and brings attached pieces along', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog);
    const get = (r: typeof p.rooms[0], id: string) => r.slots.find((s) => s.id === id) as ObjectSlot;
    const moved = moveOnFloor(bath(p), 'vanity', lookup, -5, 0);
    expect([get(moved, 'vanity').x, get(moved, 'mirror').x]).toEqual([49, 49]);
    expect(get(moveOnFloor(bath(p), 'vanity', lookup, -500, 0), 'vanity').x).toBe(15);
    const turned = turnBy(bath(p), 'vanity', lookup, 1);
    const v = get(turned, 'vanity'), f = get(turned, 'sink-faucet'), m = get(turned, 'mirror');
    expect(v.rot).toBe(90);
    expect(v.y).toBe(15);
    expect([f.rot, f.x, f.y]).toEqual([90, v.x - 3, v.y]);
    expect([m.rot, m.x]).toEqual([90, 132]);
    expect(get(turnBy(turned, 'vanity', lookup, -1), 'vanity').rot).toBe(0);
  });
  it('turns a fixture to face out when it is dragged to another wall, but not while it slides into a corner', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog);
    const get = (r: typeof p.rooms[0], id: string) => r.slots.find((s) => s.id === id) as ObjectSlot;
    expect(get(dragInPlan(bath(p), 'toilet', lookup, -40, 0), 'toilet')).toMatchObject({ rot: 0, y: 0 });
    expect(get(dragInPlan(bath(p), 'toilet', lookup, 0, 90), 'toilet')).toMatchObject({ rot: 180, y: 96 });
    expect(get(dragInPlan(bath(p), 'toilet', lookup, -30, 40), 'toilet')).toMatchObject({ rot: 270, x: 0 });
    expect(dragInPlan(bath(p), 'tub', lookup, 0, 40)).toBe(p.rooms[0]);
  });
  it('grabs a close wall, but lets an arrow key pull something off it', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog);
    const y = (r: typeof p.rooms[0]) => (r.slots.find((s) => s.id === 'toilet') as ObjectSlot).y;
    const off = dragInPlan(dragInPlan(bath(p), 'toilet', lookup, 0, 1), 'toilet', lookup, 0, 1);
    expect(y(off)).toBe(2);
    expect(y(dragInPlan(off, 'toilet', lookup, 0, -1))).toBe(0);
    expect(y(dragInPlan(bath(p), 'toilet', lookup, 8, 2))).toBe(0);
  });
  it('keeps things that hang on a wall on a wall', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog);
    const get = (r: typeof p.rooms[0], id: string) => r.slots.find((s) => s.id === id) as ObjectSlot;
    const slid = get(dragInPlan(bath(p), 'mirror', lookup, -10, 4), 'mirror');
    expect(slid).toMatchObject({ rot: 0, x: 44, y: 0, attachTo: 'vanity' });
    const across = get(dragInPlan(bath(p), 'mirror', lookup, 0, 90), 'mirror');
    expect(across).toMatchObject({ rot: 180, x: 54, y: 96 });
    expect(across.attachTo).toBeUndefined();
    expect(get(moveOnFloor(bath(p), 'vanity', lookup, 0, 30), 'mirror').y).toBe(0);
  });
  it('flips a tub and its fittings end for end, and back', () => {
    const p = defaultProject(), r = bath(p);
    const get = (x: typeof r, id: string) => x.slots.find((s) => s.id === id) as ObjectSlot;
    expect(flipObject(r, 'tub')).toBe(r);
    delete get(r, 'tub').locked;
    const f = flipObject(r, 'tub');
    expect([get(f, 'tub').flip, get(f, 'tub-shower-trim').x]).toEqual([true, 86]);
    expect(flipObject(f, 'tub')).toEqual(r);
  });
  it('snaps a drag to 6 in. from the walls, and flush against a close neighbor', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog), r = bath(p);
    const get = (x: typeof r, id: string) => x.slots.find((s) => s.id === id) as ObjectSlot;
    // The vanity is 30 in. wide, so its left edge starts at 39.
    expect(get(dragInPlan(r, 'vanity', lookup, -8, 1, SNAP), 'vanity')).toMatchObject({ x: 45, y: 0 });
    const out = dragInPlan(r, 'vanity', lookup, -8, 40, SNAP);
    expect([get(out, 'vanity').x - 15, get(out, 'vanity').y]).toEqual([30, 42]);
    // The tub starts at 72.
    expect(get(dragInPlan(r, 'vanity', lookup, 4, 0, SNAP), 'vanity').x + 15).toBe(72);
    expect(get(dragInPlan(r, 'mirror', lookup, 8, 0, SNAP), 'mirror')).toMatchObject({ x: 60, attachTo: 'vanity' });
    expect(get(moveOnWall(r, 'mirror', lookup, 0, 7, SNAP), 'mirror')).toMatchObject({ x: 54, elev: 54 });
    expect(get(dragInPlan(r, 'exhaust-fan', lookup, 7, 1, SNAP), 'exhaust-fan').x).toBe(66);
  });
  it('measures to the nearest thing on each side, or the wall', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog), r = bath(p);
    const lengths = (list: { length: number }[]) => list.map((d) => d.length);
    // Toilet's right edge is at 26.5, the tub starts at 72, and the vanity is 18.5 in. deep or so.
    expect(lengths(planDistances(r, 'vanity', lookup)).slice(0, 2)).toEqual([39 - 26.5, 3]);
    expect(lengths(planDistances(r, 'door-S-90', lookup))).toEqual([12, 90]);
    expect(lengths(wallDistances(r, 'S', 'door-S-90', lookup))).toEqual([90, 12, 16]);
    expect(wallDistances(r, 'E', 'vanity', lookup)).toEqual([]);
    const moved = dragOpening(r, 'door-S-90', lookup, -60, -30, SNAP);
    const toilet = dragInPlan(moved, 'toilet', lookup, 22, 40, SNAP);
    // Straight across from the door, it's the wall that counts.
    expect(lengths(planDistances(toilet, 'toilet', lookup))[0]).toBe(30);
  });
  it('moves doors, windows and wall areas', () => {
    const p = defaultProject(), lookup = makeLookup(p.catalog), r = bath(p);
    expect(dragOpening(r, 'door-S-90', lookup, 20, 0, SNAP).openings[0]).toMatchObject({ wall: 'S', x: 72 });
    expect(dragOpening(r, 'door-S-90', lookup, -60, -30, SNAP).openings[0].wall).toBe('W');
    expect(slideOpening(r, 'door-S-90', lookup, -500, 20, SNAP).openings[0]).toMatchObject({ x: 0, sill: 0 });
    const withWindow = addOpening(r, 'w1', 'window', 'W', lookup);
    expect(withWindow.openings[1]).toMatchObject({ wall: 'W', x: 6, w: 36, sill: 44 });
    const two = addOpening(withWindow, 'w2', 'window', 'W', lookup), three = addOpening(two, 'w3', 'window', 'W', lookup);
    expect(two.openings[2]).toMatchObject({ wall: 'W', x: 42 });
    // That wall is full, so the third goes somewhere else.
    expect(three.openings[3].wall).not.toBe('W');
    expect(slideOpening(withWindow, 'w1', lookup, 0, 8, SNAP).openings[1].sill).toBe(54);
    const zone = (x: typeof r) => (x.slots.find((s) => s.id === 'accent-wallpaper') as ZoneSlot).rects[0];
    expect(zone(slideZone(r, 'accent-wallpaper', 0, lookup, 13, 0, SNAP)).x).toBe(12);
    expect(zone(slideZone(r, 'accent-wallpaper', 0, lookup, 500, 50, SNAP))).toMatchObject({ x: 96, y: 0 });
  });
  it('treats the walls as one thing, without compass names', () => {
    const r = bath(defaultProject());
    r.slots.find((s) => s.id === 'wall-N')!.label = 'North wall';
    expect(slotsFor(r, WALLS).map((s) => s.id)).toEqual(['wall-N', 'wall-E', 'wall-S', 'wall-W']);
    expect([partLabel(r, WALLS), partLabel(r, 'wall-N'), partLabel(r, 'door-S-90'), partLabel(r, 'gone')]).toEqual(['Walls', 'Wall', 'Door', '']);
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

describe('house plan', () => {
  const start = () => { const p = defaultProject(); return { rooms: p.rooms, lookup: makeLookup(p.catalog) }; };
  const at = (rooms: Project['rooms'], id: string) => rooms.find((r) => r.id === id)!;
  it('keeps things against the wall that moves, and the rest where it was', () => {
    const { rooms, lookup } = start(), r = at(rooms, 'primary-bath');
    const obj = (x: typeof r, id: string) => x.slots.find((s) => s.id === id) as ObjectSlot;
    const wider = resizeRoom(r, 'E', 12, lookup);
    expect([wider.w, obj(wider, 'tub').x, obj(wider, 'tub-shower-trim').x, obj(wider, 'toilet').x]).toEqual([144, 114, 130, 18]);
    expect((wider.slots.find((s) => s.id === 'tub-surround') as ZoneSlot).rects[0]).toMatchObject({ x: 84, w: 60 });
    // That door is measured from the right, so staying put means a bigger number.
    expect(wider.openings[0].x).toBe(102);
    const left = resizeRoom(r, 'W', 12, lookup);
    expect([obj(left, 'vanity').x, obj(left, 'tub').x, left.openings[0].x]).toEqual([66, 114, 90]);
    const back = resizeRoom(wider, 'E', -12, lookup);
    expect(back).toEqual(r);
    const tiny = sizeRoom(r, 30, 30, lookup);
    for (const o of tiny.openings) expect(o.x >= 0 && o.x + o.w <= 30).toBe(true);
  });
  it('moves a wall for every room along it, or just one', () => {
    const { rooms, lookup } = start();
    const all = moveWall(rooms, 'hall-bath', 'E', 18, lookup);
    expect(all.filter((r, i) => r !== rooms[i]).map((r) => r.id)).toEqual(['primary-bath', 'hall-bath', 'primary-bedroom', 'hall']);
    expect([at(all, 'hall-bath').map.w, at(all, 'hall-bath').w]).toEqual([126, 126]);
    expect(at(all, 'primary-bedroom').map).toMatchObject({ x: 396, w: 180 });
    // Its entered size never matched the plan, so it's left alone.
    expect([at(all, 'primary-bath').w, at(all, 'primary-bath').map.w]).toEqual([132, 126]);
    // Close to the kitchen's wall, it lines up with that instead.
    expect(at(moveWall(rooms, 'hall-bath', 'E', 14, lookup), 'hall-bath').map.w).toBe(118);
    const one = moveWall(rooms, 'hall-bath', 'E', 12, lookup, { together: false });
    expect(one.filter((r, i) => r !== rooms[i]).map((r) => r.id)).toEqual(['hall-bath']);
    expect(overlapping(one, at(one, 'hall-bath')).map((r) => r.id)).toEqual(['primary-bedroom']);
    expect(at(moveWall(rooms, 'laundry', 'W', -900, lookup), 'laundry').map.w).toBe(24);
  });
  it('lines rooms up when they come close, and starts the plan at zero', () => {
    const { rooms } = start();
    expect(at(moveRoom(rooms, 'laundry', 4, 3), 'laundry').map).toMatchObject({ x: 576, y: 52 });
    const off = moveRoom(rooms, 'bedroom-2', -50, 0);
    expect(at(off, 'bedroom-2').map.x).toBe(-48);
    const tidy = tidyHouse(off);
    expect([at(tidy, 'bedroom-2').map.x, at(tidy, 'living').map.x]).toEqual([0, 48]);
    expect(freeSpot(rooms)).toEqual({ x: 0, y: 374 });
    expect(rooms.filter(offPlan).map((r) => r.id)).toEqual(['primary-bath']);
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
