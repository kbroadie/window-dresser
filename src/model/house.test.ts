import { describe, expect, it } from 'vitest';
import { defaultProject, ENTRY_CABINET, OAK_FLOOR, PLANNED_HOOD, SEED_OPTIONS, NOOK_DEEP, SHAKER, SHAKER_TALL, SHAKER_UPPER, SLAB, STEEL_FRIDGE, UNDER_HOOD, WHITE_TOP } from '../data/defaultProject';
import { plannedProject } from '../data/planned.fixture';
import { PHOTO_TILES, sampleId, SAMPLES } from '../data/samples';
import { sheetCell, tileCell } from '../textures/pattern';
import { affected, categoriesFor, newThing, oneFloor, put, sameTarget, usedIn } from './apply';
import { IN_WALL, VENT_HOLE } from './categories';
import { makeLookup } from './lookup';
import { roomRuns, runThings } from './roomDrawing';
import { formatHsl, parseColor, toHsl, toInputColor } from './color';
import { blockedBy, faceMeasures, fitIssues, flipThing, keptOff, measures, measuresIn, movedTo, moveWall, openingHits, placeAt, placeOpening, placeWall, removeWall, rotFrom, spaceAround, turnThing, walkSolids, walkTo } from './place';
import { pieceById } from './pieces';
import { reachesOf } from './fronts';
import { ceilingAt, faces, facesOf, floorPieces, isFlat, middleOf, onHouseFloor, opensHow, outlineOf, roomAt, shapeArea, wallBox, wallEnds, wallLine } from './structure';
import { middle, roomOf, skylights, thingSize, thingSolid } from './things';
import type { Project } from './types';

/** The house with what is planned for the primary bath in it. */
const start = () => { const p = plannedProject(); return { p, lookup: makeLookup(p.catalog), at: (id: string, q: Project = p) => q.things.find((t) => t.id === id)!, room: (id: string, q: Project = p) => q.rooms.find((r) => r.id === id)! }; };
const sofa = () => ({ ...newThing('Sofa', null, 'sofa'), size: { w: 84, d: 36, h: 32 } });

describe('scale', () => {
  it('repeats half-bond tile every two rows, half a tile over', () => {
    const c = tileCell({ w: 24, h: 12 }, 'half');
    expect([c.w, c.h]).toEqual([24, 24]);
    expect(c.tiles.map((t) => t.x)).toEqual([0, -12, 12]);
  });
  it('repeats a photo at the width that was entered', () => {
    expect(sheetCell({ src: '', w: 20.5, h: 25, mode: 'seamless', halfDrop: false }).w).toBe(20.5);
    expect(sheetCell({ src: '', w: 20.5, h: 25, mode: 'mirror', halfDrop: false })).toMatchObject({ w: 41, h: 50 });
  });
  it('keeps colors as HSL', () => {
    expect(toHsl('#ffffff')).toBe('hsl(0, 0%, 100%)');
    expect(formatHsl(parseColor('rgba(255, 0, 0, 0.5)')!)).toBe('hsla(0, 100%, 50%, 0.5)');
    expect(toInputColor(formatHsl(parseColor('#c9a653')!))).toBe('#c9a653');
    expect(JSON.stringify([...SEED_OPTIONS, ...SAMPLES])).not.toMatch(/"#[0-9a-f]/i);
  });
});

describe('the house', () => {
  it('starts with everything where it fits', () => {
    const { p, lookup } = start();
    expect(fitIssues(p, p.things, lookup)).toEqual([]);
    for (const t of p.things) expect(blockedBy(p, t, lookup), t.id).toBeUndefined();
  });
  it('has a floor, walls and a middle to stand in for every room', () => {
    const { p } = start();
    for (const r of p.rooms) {
      if (!r.shape.length) continue;
      expect(shapeArea(r.shape) / 144, r.id).toBeGreaterThan(15);
      expect(facesOf(p, r.id).length, r.id).toBeGreaterThan(1);
      expect(roomAt(p.rooms, ...middleOf(p, r))?.id).toBe(r.id);
    }
  });
  it('lets the ceiling follow the roof, except under the lower ducts', () => {
    const { p } = start(), tall = [60, 250].map((x) => ceilingAt(p, x, 300)!);
    expect(tall[0]).not.toBe(tall[1]);
    expect(ceilingAt(p, 339, 100)).toBeLessThan(Math.max(...tall));
  });
});

describe('wall ends', () => {
  it('closes the ends that stand free, and only those', () => {
    const { p } = start(), ends = wallEnds(p), of = (id: string) => ends.filter((e) => e.wall.id === id);
    // The post above the bar, the step up to the ceiling by the kitchen, and the end of the low wall.
    expect(of('kitchen-family')).toMatchObject([{ dir: 1, bottom: 39.5 }]);
    expect(of('kitchen-entry')).toMatchObject([{ dir: 1, at: 307, bottom: 81 }]);
    expect(of('kitchen-notch')).toMatchObject([{ dir: 1, at: 338.5, bottom: 0 }]);
    expect(of('bar-end')).toMatchObject([{ dir: -1, at: 375.5, bottom: 0 }]);
    for (const id of ['back', 'bath-2', 'hall-back', 'kitchen-living', 'bar', 'closet-3']) expect(of(id), id).toEqual([]);
  });
});

describe('placing', () => {
  it('puts a sofa against the wall someone points at, facing the room', () => {
    const { p, lookup } = start(), face = facesOf(p, 'living').filter((f) => isFlat(f.wall)).sort((a, b) => b.area - a.area)[0], c = (face.strips[0].c0 + face.strips[0].c1) / 2;
    const { thing, problem } = placeAt(p, sofa(), { x: c, y: face.at, z: 40, face }, lookup);
    expect(problem).toBeUndefined();
    expect(thing.y).toBe(face.at);
    expect(Math.sign(middle(thing, 36).y - thing.y)).toBe(face.side === '+' ? 1 : -1);
  });
  it('moves a whole inch at a time from what is next to it, and says how far that is', () => {
    const { p, lookup } = start(), { thing } = placeAt(p, sofa(), { x: 140, y: 240, z: 0 }, lookup, { turned: true }), far = measures(p, thing, lookup);
    expect(far.length).toBeGreaterThan(1);
    expect(far.some((m) => Math.abs(m.length - Math.round(m.length)) < 0.01)).toBe(true);
    expect(roomOf(p, thing, lookup)).toBe('living');
  });
  it('keeps big things out of walls, and says what is in the way', () => {
    const { p, lookup } = start(), v = thingSolid(p, p.things.find((t) => t.id === 'fridge')!, lookup);
    for (let x = 20; x < 220; x += 15) for (let y = 190; y < 340; y += 15) expect(placeAt(p, sofa(), { x, y, z: 0 }, lookup, { turned: true }).problem ?? '').not.toBe('A wall is in the way');
    expect(placeAt(p, { ...newThing('Plant', null, 'plant') }, { x: (v.x0 + v.x1) / 2, y: (v.y0 + v.y1) / 2, z: 0 }, lookup).problem).toBeTruthy();
  });
  it('hangs things on walls, and wants a counter under a faucet', () => {
    const { p, lookup } = start();
    expect(placeAt(p, newThing('Kitchen faucet', null, 'f'), { x: 140, y: 240, z: 0 }, lookup).problem).toBe('Needs a counter or table');
    const on = placeAt(p, newThing('Sink faucet', null, 'f'), { x: 377, y: 55, z: 34, thing: 'primary-vanity' }, lookup);
    expect(on.problem).toBeUndefined();
    expect(on.thing.on).toBe('primary-vanity');
  });
  it('turns on the spot and brings along what sits on it', () => {
    const { p, lookup, at } = start(), v = at('primary-vanity'), size = thingSize(v, lookup(v.optionId)), next = turnThing(v, 90, lookup), all = movedTo(p.things, v, next), f = all.find((t) => t.id === 'primary-faucet')!;
    const a = middle(v, size.d), b = middle(next, size.d);
    expect([b.x, b.y].map(Math.round)).toEqual([a.x, a.y].map(Math.round));
    expect(f.rot).toBe((at('primary-faucet').rot + 90) % 360);
    expect(Math.hypot(f.x - next.x, f.y - next.y)).toBeCloseTo(Math.hypot(at('primary-faucet').x - v.x, at('primary-faucet').y - v.y), 3);
  });
  it('cuts skylights into the ceiling, square with the roof', () => {
    const { p, lookup, at } = start(), [hole] = skylights(p, lookup), sky = at('hall-skylight');
    expect([hole.x1 - hole.x0, hole.y1 - hole.y0]).toEqual([13, 21]);
    const turned = turnThing(sky, 45, lookup);
    expect(turned.rot).toBe(180);
    // A product's two sizes are its opening. How high the dome is depends on the roof.
    const size = thingSize(sky, { ...SEED_OPTIONS[0], category: 'Skylight', sizeIn: { w: 30, h: 46 } });
    expect(size).toEqual({ w: 30, d: 46, h: 13 });
    expect(measures(p, sky, lookup).length).toBe(4);
    const fan = middle(at('hall-fan'), 10.75);
    expect(placeAt(p, sky, { ...fan, z: 100 }, lookup, { snap: false }).problem).toContain('in the way');
    expect(placeAt(p, sky, { x: 660, y: 250, z: 100 }, lookup).problem).toBe('No ceiling here');
  });
  it('flips a tub end for end, with its shower', () => {
    const { p, at } = start(), once = flipThing(p.things, 'hall-tub'), twice = flipThing(once, 'hall-tub'), y = (l: typeof p.things) => l.find((t) => t.id === 'hall-trim')!.y;
    expect(y(once)).not.toBe(at('hall-trim').y);
    expect(y(twice)).toBeCloseTo(at('hall-trim').y, 3);
  });
});

describe('walls, doors and windows', () => {
  it('cuts a window into the wall someone points at', () => {
    const { p } = start(), face = facesOf(p, 'bedroom-2').filter((f) => f.strips.some((s) => s.c1 - s.c0 > 90)).sort((a, b) => b.area - a.area)[0], s = face.strips.reduce((m, q) => (q.c1 - q.c0 > m.c1 - m.c0 ? q : m)), c = (s.c0 + s.c1) / 2, flat = isFlat(face.wall);
    const { opening, problem } = placeOpening(p, { id: 'new', wall: '', kind: 'window', at: 0, w: 24, h: 24, sill: 40 }, { x: flat ? c : face.at, y: flat ? face.at : c, z: 50, face });
    expect(problem).toBeUndefined();
    expect(opening.wall).toBe(face.wall.id);
    const cut = { ...p, openings: [...p.openings, opening] };
    expect(facesOf(p, 'bedroom-2').find((f) => f.id === face.id)!.area - facesOf(cut, 'bedroom-2').find((f) => f.id === face.id)!.area).toBeCloseTo(24 * 24, 0);
    expect(measuresIn(cut, { opening }).length).toBeGreaterThan(0);
  });
  it('slides a wall, and takes the rooms and what hangs on it with it', () => {
    const { p, lookup } = start(), id = 'kitchen-living', w = p.walls.find((x) => x.id === id)!, size = (q: typeof p, r: string) => shapeArea(q.rooms.find((x) => x.id === r)!.shape);
    const next = { ...p, ...moveWall(p, id, 6, lookup) };
    expect(wallLine(next.walls.find((x) => x.id === id)!) - wallLine(w)).toBe(6);
    expect(size(next, 'living')).toBeGreaterThan(size(p, 'living'));
    expect(size(next, 'kitchen') + size(next, 'entry') + size(next, 'living') + size(next, 'hall')).toBeCloseTo(size(p, 'kitchen') + size(p, 'entry') + size(p, 'living') + size(p, 'hall'), -2);
  });
  it('adds a wall and takes it out again', () => {
    const { p, lookup } = start(), wall = placeWall(p, { id: 'w', a: [0, 0], b: [0, 0], t: 5 }, { x: 120, y: 250, z: 0 }, true, 72), more = { ...p, walls: [...p.walls, wall] };
    expect(faces(more).filter((f) => f.wall.id === 'w').length).toBeGreaterThan(1);
    expect(removeWall(more, 'w', lookup).walls).toHaveLength(p.walls.length);
  });
});

describe('walking', () => {
  it('stops at walls and goes through doorways', () => {
    const { p, lookup } = start(), solids = walkSolids(p, lookup), from = middleOf(p, p.rooms.find((r) => r.id === 'living')!);
    let me = from;
    for (let i = 0; i < 200; i++) me = walkTo(solids, me, [me[0], me[1] - 3]);
    expect(roomAt(p.rooms, ...me)?.id).toBe('living');
    const door = p.openings.find((o) => o.id === 'hall-bath-door')!, w = p.walls.find((x) => x.id === door.wall)!, x = door.at + door.w / 2;
    expect(walkTo(solids, [x, wallLine(w) + 18], [x, wallLine(w) - 18])[1]).toBeLessThan(wallLine(w) - 10);
  });
});

describe('finishes', () => {
  it('changes one wall, a room or the whole house', () => {
    const { p, room } = start(), face = facesOf(p, 'living')[0], t = { kind: 'wall' as const, room: 'living', face: face.id };
    const one = put(p, t, 'one', 'Wall paint', 'paint-reef-green')!, all = put(one, t, 'room', 'Wall paint', 'paint-mother-nature') ?? one, every = put(p, t, 'house', 'Wall paint', 'paint-reef-green')!;
    expect(room('living', one).cover[face.id]?.optionId).toBe('paint-reef-green');
    expect(room('living', one).cover.walls?.optionId).not.toBe('paint-reef-green');
    expect(room('living', all).cover[face.id]).toBeUndefined();
    expect(every.rooms.filter((r) => r.cover.walls?.optionId === 'paint-reef-green').length).toBeGreaterThan(8);
    expect(p.rooms.find((r) => r.id === 'living')!.cover.walls?.optionId).not.toBe('paint-reef-green');
  });
  it('treats the house floor as one, and the laundry as part of the patio', () => {
    const { p, lookup } = start(), limestone = lookup('floor-champagne-limestone')!, at = (room: string) => ({ kind: 'floor' as const, room });
    const own = ['garage', 'storage'], house = p.rooms.filter(onHouseFloor).map((r) => r.id), having = (q: Project) => q.rooms.filter((r) => r.cover.floor?.optionId === limestone.id).map((r) => r.id);
    expect(p.rooms.filter((r) => r.shape.length && !onHouseFloor(r)).map((r) => r.id).sort()).toEqual([...own, 'laundry', 'patio'].sort());
    for (const scope of ['one', 'room', 'house'] as const) {
      expect(affected(p, at('living'), scope)).toEqual(house.map(at));
      for (const id of ['laundry', 'patio']) expect(affected(p, at(id), scope)).toEqual(['laundry', 'patio'].map(at));
      for (const id of own) expect(affected(p, at(id), scope)).toEqual([at(id)]);
    }
    const laid = put(p, at('hall-bath'), 'one', 'Floor', limestone.id)!;
    expect(having(laid)).toEqual(house);
    expect(having(put(laid, at('kitchen'), 'one', 'Floor', null)!)).toEqual([]);
    expect(having(put(p, at('garage'), 'house', 'Floor', limestone.id)!)).toEqual(['garage']);
    expect([sameTarget(p, at('living'), at('kitchen')), sameTarget(p, at('patio'), at('laundry')), sameTarget(p, at('living'), at('laundry')), sameTarget(p, at('living'), { kind: 'ceiling', room: 'living' }), sameTarget(p, null, null)]).toEqual([true, true, false, false, false]);
    // A house with a floor for each room gets the one there is most of.
    const mixed = { ...laid, rooms: laid.rooms.map((r) => (r.id === 'primary-bath' || r.id === 'garage' ? { ...r, cover: { ...r.cover, floor: { optionId: SLAB } } } : r)) }, even = oneFloor(mixed);
    expect(having(even)).toEqual(house);
    expect(even.rooms.find((r) => r.id === 'garage')!.cover.floor?.optionId).toBe(SLAB);
    expect(oneFloor(even)).toBe(even);
    // A laundry with a floor of its own gets the patio's, which is as it is now.
    const apart = oneFloor({ ...p, rooms: p.rooms.map((r) => (r.id === 'laundry' ? { ...r, cover: { ...r.cover, floor: { optionId: SLAB } } } : r)) });
    expect(apart.rooms.find((r) => r.id === 'laundry')!.cover.floor).toBeUndefined();
    expect(having(put(p, at('laundry'), 'one', 'Floor', limestone.id)!)).toEqual(['laundry', 'patio']);
  });
  it('draws one line around a floor made of many pieces', () => {
    const { p } = start(), size = (l: [number, number][]) => l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + (y * u - x * v) / 2; }, 0);
    expect(outlineOf([{ x0: 0, x1: 4, y0: 0, y1: 2 }, { x0: 2, x1: 6, y0: 2, y1: 4 }])).toHaveLength(1);
    // Two that only touch at a corner, and one around a hole.
    expect(outlineOf([{ x0: 0, x1: 1, y0: 0, y1: 1 }, { x0: 1, x1: 2, y0: 1, y1: 2 }]).map((l) => l.length)).toEqual([4, 4]);
    expect(outlineOf([{ x0: 0, x1: 3, y0: 0, y1: 1 }, { x0: 0, x1: 3, y0: 2, y1: 3 }, { x0: 0, x1: 1, y0: 1, y1: 2 }, { x0: 2, x1: 3, y0: 1, y1: 2 }]).map(size).sort()).toEqual([-1, 9]);
    const pieces = p.rooms.filter(onHouseFloor).flatMap((r) => floorPieces(p, r)), area = pieces.reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0), 0);
    expect(outlineOf(pieces).reduce((s, l) => s + size(l), 0)).toBeCloseTo(area, 0);
  });
  it('knows what can go on what', () => {
    const { p } = start();
    expect(categoriesFor(p, { kind: 'floor', room: 'living' })).toContain('Floor');
    expect(categoriesFor(p, { kind: 'wall', room: 'living', face: facesOf(p, 'living')[0].id })).toContain('Wall paint');
    expect(categoriesFor(p, { kind: 'thing', id: 'primary-toilet' })).toEqual(['Toilet']);
    expect(affected(p, { kind: 'thing', id: 'primary-toilet' }, 'house')).toHaveLength(2);
  });
});

describe('the stripped house', () => {
  const now = defaultProject('now'), p = defaultProject(), lookup = makeLookup(p.catalog);
  it('is the one to start with, and the one as it is now has nothing picked', () => {
    expect(defaultProject('stripped')).toEqual(p);
    expect([...usedIn(now)]).toEqual([]);
    expect([...usedIn(p)].sort()).toEqual([OAK_FLOOR, SHAKER, SHAKER_TALL, SHAKER_UPPER, WHITE_TOP, sampleId('Range', 'Samsung slide-in gas range, stainless'), UNDER_HOOD, STEEL_FRIDGE, sampleId('Kitchen sink', 'Stainless single-bowl undermount sink'), sampleId('Kitchen faucet', 'Stainless gooseneck faucet, single handle on the right')].sort());
  });
  it('keeps every wall, with the half walls as tall as they are, and the ceilings and roof', () => {
    const not = (q: Project) => q.walls.filter((w) => w.id !== 'bar' && w.id !== 'bar-end');
    expect(not(p)).toEqual(not(now));
    expect([p, now].map((q) => q.walls.filter((w) => w.id.startsWith('bar')).map((w) => [w.id, w.h]))).toEqual([[['bar', 39.5], ['bar-end', 39.5]], [['bar', 39.5], ['bar-end', 39.5]]]);
    expect(p.walls.map((w) => w.id)).toEqual(now.walls.map((w) => w.id));
    expect([p.low, p.roof, p.rooms.map((r) => r.shape)]).toEqual([now.low, now.roof, now.rooms.map((r) => r.shape)]);
  });
  it('in either house carries the half wall on from the wall beside the range, level with it on both sides, and leaves the one at its end as thick as it was', () => {
    for (const h of [p, now]) {
      const at = (id: string) => wallBox(h.walls.find((w) => w.id === id)!, h.walls), range = at('kitchen-family'), bar = at('bar'), end = h.walls.find((w) => w.id === 'bar-end')!;
      expect([bar.x0, bar.x1]).toEqual([range.x0, range.x1]);
      expect(bar.y0).toBeLessThanOrEqual(range.y1);
      expect([end.t, at('bar-end').x1]).toEqual([4.5, range.x1]);
    }
  });
  it('has nothing in it but the skylight, the two tubs, the range and its pull-out, the dishwasher, the sink, and what is let into the walls, and nothing is in the way', () => {
    expect(p.things.filter((t) => !IN_WALL.has(t.category)).map((t) => t.category).sort()).toEqual([...Array(6).fill('Cabinets'), ...Array(12).fill('Cupboards'), 'Dishwasher', 'Kitchen faucet', 'Kitchen sink', 'Range', 'Range hood', 'Refrigerator', 'Skylight', 'Tall cabinet', 'Tub', 'Tub']);
    // Every vent, switch, outlet and hole, where it is now.
    expect(p.things.filter((t) => IN_WALL.has(t.category))).toEqual(now.things.filter((t) => IN_WALL.has(t.category)));
    expect(new Set(p.things.map((t) => t.category))).toEqual(new Set(['Skylight', 'Tub', 'Range', 'Range hood', 'Cabinets', 'Cupboards', 'Tall cabinet', 'Refrigerator', 'Dishwasher', 'Kitchen sink', 'Kitchen faucet', ...IN_WALL]));
    expect(fitIssues(p, p.things, lookup)).toEqual([]);
    expect(fitIssues(now, now.things, lookup)).toEqual([]);
  });
  it('has the 30 in. slide-in range with its controls on the front, centered under the hole for the hood, 2.5 in. off that wall', () => {
    const range = p.things.find((t) => t.category === 'Range')!, hole = p.things.find((t) => t.id === 'hood-hole')!, o = lookup(range.optionId);
    expect([o?.model, o?.form]).toEqual(['NSG6DG8100SR', 'slide-in']);
    expect([range.x, range.y - hole.y, range.rot]).toEqual([hole.x, 2.5, hole.rot]);
    expect(o?.sizeIn?.w).toBeLessThanOrEqual(30);
  });
  it('has a 9 in. pull-out cabinet to the left of the range, against the wall there, with its back to the hood wall', () => {
    const range = p.things.find((t) => t.category === 'Range')!, hole = p.things.find((t) => t.id === 'hood-hole')!, spice = p.things.find((t) => t.piece === 'base-spice')!;
    expect([spice.piece, spice.size, spice.y, spice.rot]).toEqual(['base-spice', { w: 9, d: 24, h: 36 }, hole.y, hole.rot]);
    // The furnace closet's wall is on its left, and the range just clears its right side.
    expect(spice.x - 4.5).toBe(330.75);
    expect(range.x - lookup(range.optionId)!.sizeIn!.w / 2 - (spice.x + 4.5)).toBeCloseTo(1 / 32, 5);
    expect(blockedBy(p, spice, lookup)).toBeUndefined();
  });
  it('keeps the dishwasher where it stands now, on its own without the counter', () => {
    const was = now.things.find((t) => t.id === 'dishwasher')!, kept = p.things.find((t) => t.category === 'Dishwasher')!;
    expect(kept).toEqual(Object.fromEntries(Object.entries(was).filter(([k]) => k !== 'on')));
    expect(blockedBy(p, kept, lookup)).toBeUndefined();
  });
  it('has a 36 in. sink cabinet to the left of the dishwasher, with the undermount sink and the gooseneck faucet on it', () => {
    const dw = p.things.find((t) => t.category === 'Dishwasher')!, cab = p.things.find((t) => t.piece === 'base-sink-tilt')!;
    const sink = p.things.find((t) => t.category === 'Kitchen sink')!, faucet = p.things.find((t) => t.category === 'Kitchen faucet')!;
    // Same wall, facing the same way, its right side against the dishwasher's left.
    expect([cab.x, cab.rot, cab.size]).toEqual([dw.x, dw.rot, { w: 36, d: 24, h: 36 }]);
    expect(dw.y - dw.size.w / 2 - (cab.y + 18)).toBe(0);
    const s = lookup(sink.optionId)!, f = lookup(faucet.optionId)!;
    expect([s.form, s.sizeIn, s.depthIn, f.form]).toEqual(['undermount', { w: 32.5, h: 9.5 }, 18.5, 'gooseneck']);
    // Centered on the cabinet, on it, the sink 2 in. behind its front and the faucet behind the sink.
    expect([sink.on, faucet.on, sink.y, faucet.y]).toEqual([cab.id, cab.id, cab.y, cab.y]);
    expect(sink.x - 18.5 - (cab.x - 24)).toBe(2);
    expect(faucet.x).toBeGreaterThan(sink.x);
    expect([sink.elev, faucet.elev]).toEqual([36, 36]);
    for (const t of [cab, sink, faucet]) expect(blockedBy(p, t, lookup), t.id).toBeUndefined();
  });
  it('runs the sink counter over the dishwasher, to the half wall past it', () => {
    const cab = p.things.find((t) => t.piece === 'base-sink-tilt')!, dw = p.things.find((t) => t.category === 'Dishwasher')!, end = p.walls.find((w) => w.id === 'bar-end')!;
    expect(cab.over).toEqual({ left: 0, right: end.a[1] - end.t / 2 - (dw.y - dw.size.w / 2), front: 1.5, back: 0 });
    expect(cab.over!.right).toBeGreaterThanOrEqual(dw.size.w);
    expect(blockedBy(p, cab, lookup)).toBeUndefined();
  });
  it('lines the kitchen cabinets up on one grid in 3 in. steps, clear of the A/C grille', () => {
    const mine = p.things.filter((t) => t.id.startsWith('planned-') && (t.category === 'Cabinets' || t.category === 'Cupboards')), at = (id: string) => p.things.find((t) => t.id === id)!;
    const along = (id: string) => { const t = at(id), a = t.rot % 180 === 0 ? t.x : t.y; return [a - t.size.w / 2, a + t.size.w / 2, t.elev, t.elev + t.size.h]; };
    // On the range's wall: 9 in. cupboards on both sides of the range, over the pull-out and a spacer, a 30 by 15 in. one over the range with the hood under it,
    // then a 1/2 in. spacer and the corner one, 21 in. along this wall.
    expect(['planned-spice', 'planned-upper-pullout', 'planned-range', 'planned-upper-range', 'planned-hood', 'planned-corner-filler', 'planned-upper-right', 'planned-upper-spacer', 'planned-upper-corner'].map(along)).toEqual([
      [330.75, 339.75, 0, 36], [330.75, 339.75, 54, 84], [339.78125, 369.71875, 0, 36.25], [339.75, 369.75, 69, 84], [339.75, 369.75, 63, 69], [369.75, 376.25, 0, 36], [369.75, 378.75, 54, 84], [378.75, 379.25, 54, 84], [379.25, 400.25, 54, 84],
    ]);
    // On the sink's wall: a 39 in. blind corner cabinet against the sink cabinet, pulled 6 1/16 in. out of the corner so its 15 in. door starts past the range,
    // with a spacer behind it to the wall, the corner cupboard 24 in. along this wall, and a 21 in. cupboard from there to over the sink cabinet.
    expect(['planned-corner-spacer', 'planned-corner', 'planned-upper-beside', 'planned-sink-cabinet'].map(along)).toEqual([[178, 184.0625, 0, 36], [184.0625, 223.0625, 0, 36], [202.0625, 223.0625, 54, 84], [223.0625, 259.0625, 0, 36]]);
    expect(at('planned-upper-corner').size).toEqual({ w: 21, d: 24, h: 30 });
    // No counter hangs past the side of a cabinet: only in front, away from the wall, and over the dishwasher, which has none of its own.
    for (const t of mine.filter((c) => c.category === 'Cabinets')) expect([t.id, t.over?.left ?? 0, t.over?.back ?? 0, t.id === 'planned-sink-cabinet' ? 0 : t.over?.right ?? 0]).toEqual([t.id, 0, 0, 0]);
    expect([at('planned-corner').piece, at('planned-corner').flip, at('planned-upper-corner').piece]).toEqual(['base-blind', true, 'wall-susan']);
    // Spacers fill what is left, plain strips of the cabinets' wood. Every box is whole 3 in. steps.
    expect(mine.filter((t) => pieceById(t.piece)?.form === 'spacer' && !/coffee|fridge/.test(t.id)).map((t) => [t.id, t.size.w])).toEqual([['planned-corner-filler', 6.5], ['planned-corner-spacer', 6.0625], ['planned-upper-spacer', 0.5]]);
    for (const t of mine) {
      expect(pieceById(t.piece)?.form === 'spacer' ? t.size.w < 9 : t.size.w % 3 === 0, t.id).toBe(true);
      expect(t.size.h % 3, t.id).toBe(0);
    }
    // The cupboards' tops are all at 84, under the grille, which starts at 85.
    const vent = p.things.find((t) => t.id === 'kitchen-vent')!, ups = mine.filter((t) => t.category === 'Cupboards');
    expect(new Set(ups.map((t) => t.elev + t.size.h))).toEqual(new Set([84]));
    expect(vent.elev).toBeGreaterThan(84);
    expect(mine.map((t) => t.optionId)).toEqual(mine.map((t) => (t.category === 'Cabinets' ? SHAKER : SHAKER_UPPER)));
    for (const t of mine) expect(blockedBy(p, t, lookup), t.id).toBeUndefined();
  });
  it('opens every drawer all the way, and every door, without hitting an appliance, a cabinet or a wall', () => {
    const mine = p.things.filter((t) => t.id.startsWith('planned-') && reachesOf(t).length);
    expect(mine.length).toBeGreaterThan(7);
    for (const t of mine) expect(openingHits(p, t, lookup), t.id).toBeUndefined();
    // A drawer comes out 3 in. less than its box is deep, past its 1/2 in. front: 24 in. from the nook's 27 in. box.
    expect(reachesOf(p.things.find((t) => t.id === 'planned-coffee')!).map((r) => [r.what, r.out])).toEqual([['drawer', 24.5]]);
    // Left in the corner, the blind cabinet's drawer and door ran into the front of the range, which stands out past the cabinets.
    const corner = p.things.find((t) => t.id === 'planned-corner')!, inCorner = { ...corner, y: corner.y - 6.0625 };
    expect(openingHits({ ...p, things: p.things.map((t) => (t.id === corner.id ? inCorner : t)) }, inCorner, lookup)).toMatch(/^its drawers would hit the Samsung slide-in gas range/);
    expect(fitIssues(p, p.things, lookup)).toEqual([]);
  });
  it('makes the corners reachable, all square: trays swing out of the blind corner, and the corner cupboard turns', () => {
    const lower = p.things.find((t) => t.id === 'planned-corner')!, upper = p.things.find((t) => t.id === 'planned-upper-corner')!;
    // The blind end is toward the corner, and the door is the 15 in. past it.
    expect([lower.piece, lower.flip, reachesOf(lower).map((r) => [r.what, r.b - r.a])]).toEqual(['base-blind', true, [['drawer', 15], ['door', 15]]]);
    expect([upper.piece, upper.corner, upper.size, pieceById(upper.piece)?.name]).toEqual(['wall-susan', true, { w: 21, d: 24, h: 30 }, 'Corner cupboard, square, two doors folding into the corner, with a lazy Susan']);
    // The 9 in. cupboard beside it hinges on its right, so its door swings away from the hood, and the spacer lets both doors open.
    const right = p.things.find((t) => t.id === 'planned-upper-right')!;
    expect([right.size.w, right.flip, reachesOf(right).map((r) => r.hinge)]).toEqual([9, true, ['b']]);
    for (const t of [upper, right]) expect(openingHits(p, t, lookup), t.id).toBeUndefined();
  });
  it('hangs a stainless hood under a 12 in. deep cupboard over the range, 24 to 30 in. over the cooktop and 18 to 22 deep, venting up through the cupboard and back through the hole', () => {
    const hood = p.things.find((t) => t.category === 'Range hood')!, range = p.things.find((t) => t.category === 'Range')!, hole = p.things.find((t) => t.id === 'hood-hole')!, o = lookup(hood.optionId)!;
    const cup = p.things.find((t) => t.id === 'planned-upper-range')!;
    expect([hood.id, o.name, o.form, hood.rot, hood.y]).toEqual([PLANNED_HOOD, 'Stainless under-cabinet hood', 'under', hole.rot, hole.y]);
    const over = hood.elev - (range.elev + range.size.h);
    expect(over).toBeGreaterThanOrEqual(24); expect(over).toBeLessThanOrEqual(30); expect(over).toBe(26.75);
    expect(hood.size.d).toBeGreaterThanOrEqual(18); expect(hood.size.d).toBeLessThanOrEqual(22);
    // As wide as the range and the cupboard, centered on both, right under it.
    expect([hood.x, hood.size.w, hood.elev + hood.size.h]).toEqual([range.x, 30, cup.elev]);
    expect([cup.x, cup.size, cup.piece]).toEqual([hood.x, { w: 30, d: 12, h: 15 }, 'wall-short']);
    // The hole is behind the cupboard, so the duct runs up out of the hood's top, inside it, and back into the wall.
    expect(Math.abs(hole.x - hood.x) + hole.size.w / 2).toBeLessThan(hood.size.w / 2);
    expect(hole.elev).toBeGreaterThan(cup.elev); expect(hole.elev + hole.size.h).toBeLessThan(cup.elev + cup.size.h);
    for (const t of [hood, cup]) expect(blockedBy(p, t, lookup), t.id).toBeUndefined();
  });
  it('measures a wall cut short of the ceiling to its own top, and a half wall to the ceiling over it', () => {
    const at = (wall: string) => { const f = faces(p).find((q) => q.room === 'kitchen' && q.wall.id === wall)!; return faceMeasures(p, 'kitchen', f.id).slice(1).map((m) => Math.round(m.length * 100) / 100); };
    // The kitchen's north wall stops at 81 in. where it is open above to the entry, and the wall beside it goes up to the ceiling.
    expect([at('kitchen-notch'), at('kitchen-entry')]).toEqual([[81, 81], [99.16, 100.38]]);
    expect(at('bar')).toEqual([104.95, 104.95]);
  });
  it('builds the fridge wall in as one unit: the stainless fridge centered in its frame with a cupboard over it, an end panel, and the coffee nook on its left', () => {
    const fridge = p.things.find((t) => t.category === 'Refrigerator')!, at = (id: string) => p.things.find((t) => t.id === id)!, was = now.things.find((t) => t.id === 'fridge')!;
    // The fridge moves along its wall to the furnace closet's, to stand in the middle of its frame there.
    expect(fridge).toEqual({ ...was, optionId: STEEL_FRIDGE, y: 234.125 });
    expect(lookup(STEEL_FRIDGE)?.name).toBe('Frigidaire top freezer fridge, stainless steel');
    const along = (id: string) => { const t = at(id); return [t.y - t.size.w / 2, t.y + t.size.w / 2, t.elev, t.elev + t.size.h]; };
    // From the furnace closet's wall to the entry's, 60 in.: the fridge with 1 1/8 in. on each side, the panel, then the nook 27 in. wide with its counter.
    expect(['fridge', 'planned-coffee-panel', 'planned-coffee'].map(along)).toEqual([[219.125, 249.125, 0, 66.375], [250.25, 251, 0, 84], [251, 278, 0, 36]]);
    // Over the nook, a 24 in. cupboard with 1 1/2 in. spacers, and over the fridge a 30 in. one 24 deep, on the range's cupboard line, with spacers to the panel and the wall.
    expect(['planned-coffee-spacer-1', 'planned-coffee-upper', 'planned-coffee-spacer-2', 'planned-upper-fridge-spacer-2', 'planned-upper-fridge', 'planned-upper-fridge-spacer-1'].map(along)).toEqual([
      [276.5, 278, 54, 84], [252.5, 276.5, 54, 84], [251, 252.5, 54, 84], [249.125, 250.25, 69, 84], [219.125, 249.125, 69, 84], [218, 219.125, 69, 84],
    ]);
    // The nook is 27 in. deep, and the panel as deep as its counter, and closes off the side of the cupboard over the fridge.
    const panel = at('planned-coffee-panel'), over = at('planned-upper-fridge'), nook = at('planned-coffee');
    expect([nook.size.d, nook.piece, panel.piece, panel.size.d, pieceById(panel.piece)?.name, over.size.d, over.piece]).toEqual([NOOK_DEEP, 'base-drawers', 'tall-panel', 27 + 1.5, 'End panel', 27, 'wall-fridge']);
    expect(['planned-upper-fridge-spacer-1', 'planned-upper-fridge-spacer-2'].map((id) => at(id).size.d)).toEqual([27, 27]);
    expect(NOOK_DEEP).toBe(27);
    expect(over.elev).toBeGreaterThan(fridge.size.h);
    // Every door on it opens all the way, clear of the panel and the walls.
    for (const t of p.things.filter((x) => /coffee|fridge/.test(x.id))) { expect(openingHits(p, t, lookup), t.id).toBeUndefined(); expect(blockedBy(p, t, lookup), t.id).toBeUndefined(); }
  });
  it('has white oak shaker cabinets with no knobs or handles, under white quartz with no veins, and tilt-out trays on the sink cabinet', () => {
    const cabs = p.things.filter((t) => t.category === 'Cabinets'), shaker = lookup(SHAKER)!;
    expect(new Set(cabs.map((t) => `${t.optionId} ${t.topId}`))).toEqual(new Set([`${SHAKER} ${WHITE_TOP}`]));
    expect([shaker.name, shaker.form, lookup(WHITE_TOP)?.name, lookup(WHITE_TOP)?.gen]).toEqual(['White oak shaker cabinets, no handles', 'push', 'White quartz, no veins', undefined]);
    expect(cabs.map((t) => pieceById(t.piece)?.name)).toEqual(['Pull-out spice rack', 'Sink cabinet with tilt-out trays', 'Blind corner cabinet', 'Spacer', 'Spacer', 'Three-drawer cabinet']);
  });
  it('shows with Shift how far a range is from what is 3 in. or more away, and not what it nearly touches', () => {
    // Without the filler on its right, to leave a gap there.
    const q = { ...p, things: p.things.filter((t) => t.id !== 'planned-corner-filler') }, range = q.things.find((t) => t.category === 'Range')!, all = measures(q, range, lookup), far = spaceAround(q, range, lookup);
    // The pull-out is 1/32 in. away and the wall behind 2 1/2 in., so they don't show. The corner cabinet on its right does, 6 17/32 in. off.
    expect(all.some((m) => m.length < 3)).toBe(true);
    expect(far.every((m) => m.length >= 3)).toBe(true);
    expect(far.map((m) => m.length)).toContainEqual(expect.closeTo(6 + 17 / 32, 5));
  });
  it('keeps a range 2.5 in. off the wall behind it when it is put down or pushed back', () => {
    const range = p.things.find((t) => t.category === 'Range')!, hole = p.things.find((t) => t.id === 'hood-hole')!, rest = { ...p, things: p.things.filter((t) => t.id !== range.id) };
    // Put down against the wall, a little to the side.
    const put = placeAt(rest, range, { x: hole.x - 6, y: hole.y + 10, z: 0 }, lookup).thing;
    expect([put.y - hole.y, put.rot]).toEqual([2.5, hole.rot]);
    // Pushed flat against it, it comes back out. Farther out is fine.
    expect(keptOff(p, [{ ...range, y: hole.y }])[0].y - hole.y).toBe(2.5);
    expect(keptOff(p, [{ ...range, y: hole.y + 6 }])[0].y - hole.y).toBe(6);
    // Something else still goes flat against the wall.
    const cab = { ...range, id: 'c', category: 'Cabinets', optionId: null };
    expect(keptOff(p, [cab])[0].y).toBe(range.y);
  });
  it('has the hole for the hood in kitchen wall E, 24 in. from wall D and 26 in. below the ceiling', () => {
    for (const h of [p, now]) {
      const room = h.rooms.find((r) => r.id === 'kitchen')!, runs = roomRuns(h, room), hole = h.things.find((t) => t.category === VENT_HOLE)!, wall = (letter: string) => runs.find((r) => r.letter === letter)!;
      expect([hole.size.w, hole.y, hole.x - wall('D').at]).toEqual([6, wall('E').at, 24]);
      expect(ceilingAt(h, hole.x, hole.y + 1)! - (hole.elev + 3)).toBeCloseTo(26);
      expect(runThings(h, wall('E'), room, lookup).map((q) => q.t.id)).toContain('hood-hole');
    }
  });
  it('takes off the doors inside and leaves their openings, the windows and the doors outside', () => {
    expect(p.openings.map((o) => [o.id, o.wall, o.at, o.w, o.h, o.sill])).toEqual(now.openings.map((o) => [o.id, o.wall, o.at, o.w, o.h, o.sill]));
    const kinds = (q: Project) => Object.fromEntries(q.openings.map((o) => [o.id, o.kind])), was = kinds(now), is = kinds(p);
    for (const id of ['hall-bath-door', 'linen-door']) expect([was[id], is[id]], id).toEqual(['door', 'cased']);
    expect(is['front-door']).toBe('door');
    for (const [id, kind] of Object.entries(was)) if (kind === 'window' || kind === 'slider' || kind === 'garage') expect(is[id], id).toBe(kind);
    expect(p.openings.some((o) => o.kind === 'closet')).toBe(false);
  });
  it('lays white oak over the slab in every room of the house, and leaves the walls bare', () => {
    expect(SAMPLES.find((o) => o.id === SLAB)?.look?.maps?.color).toBe('surfaces/slab-sealed.webp');
    expect(SAMPLES.find((o) => o.id === OAK_FLOOR)?.name).toMatch(/^White oak/);
    for (const r of p.rooms) expect(r.cover, r.id).toEqual(onHouseFloor(r) ? { floor: { optionId: OAK_FLOOR } } : now.rooms.find((q) => q.id === r.id)!.cover);
    expect(p.rooms.filter(onHouseFloor)).toHaveLength(10);
  });
  it('comes with your products, like the cabinet from the entry and the tile from your photos', () => {
    expect(p.catalog.find((o) => o.id === ENTRY_CABINET.id)?.sizeIn).toEqual({ w: 63, h: 36 });
    expect(p.catalog.map((o) => o.id)).toEqual(expect.arrayContaining(PHOTO_TILES.map((o) => o.id)));
    expect(now.catalog).toEqual(p.catalog);
  });
});

describe('plates on the walls', () => {
  it('hangs every switch, outlet and vent flat against a wall, clear of doors and windows', () => {
    const p = defaultProject('now'), all = faces(p);
    for (const t of p.things.filter((x) => ['Light switch', 'Power outlet', 'Air vent'].includes(x.category))) {
      const f = all.find((q) => rotFrom(q) === t.rot && Math.abs((isFlat(q.wall) ? t.y : t.x) - q.at) < 0.01 && q.strips.some((s) => s.c0 <= (isFlat(q.wall) ? t.x : t.y) && s.c1 >= (isFlat(q.wall) ? t.x : t.y) && s.b0 <= t.elev && s.t0 >= t.elev + t.size.h));
      expect(f, t.id).toBeTruthy();
      const c = isFlat(f!.wall) ? t.x : t.y;
      for (const o of p.openings.filter((q) => q.wall === f!.wall.id)) expect(c + t.size.w / 2 <= o.at - 1.5 || c - t.size.w / 2 >= o.at + o.w + 1.5 || t.elev >= o.sill + o.h + 1.5 || t.elev + t.size.h <= o.sill, `${t.id} and ${o.id}`).toBe(true);
    }
  });
  it('opens plain windows, and not the high or frosted ones', () => {
    const how = Object.fromEntries(defaultProject('now').openings.map((o) => [o.id, opensHow(o)]));
    expect([how['end-window'], how['front-low-1'], how['front-window-1'], how.sidelight, how['high-1'], how['front-door']]).toEqual(['slide', 'pair', 'fixed', 'fixed', 'fixed', undefined]);
  });
});
