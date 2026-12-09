import { describe, expect, it } from 'vitest';
import { asItIs, defaultProject, ENTRY_CABINET, KITCHEN_MARK, originalOf, plannedLook, SEED_OPTIONS, SLAB, withKitchen, withRemodel } from '../data/defaultProject';
import { PHOTO_TILES, SAMPLES } from '../data/samples';
import { lookOf } from '../dialogs/Looks';
import { hasFree } from '../io/free';
import { sheetCell, tileCell } from '../textures/pattern';
import { affected, categoriesFor, newThing, put, putInRoom, usedIn } from './apply';
import { computeBudget, computeRoomAlone, floorBoxes, makeLookup, withCombo } from './budget';
import { guessCategory } from './categories';
import { formatHsl, parseColor, toHsl, toInputColor } from './color';
import { blockedBy, fitIssues, flipThing, measures, measuresIn, movedTo, moveWall, placeAt, placeOpening, placeWall, removeWall, rotFrom, turnThing, walkSolids, walkTo } from './place';
import { ceilingAt, faces, facesOf, isFlat, middleOf, opensHow, roomAt, shapeArea, wallEnds, wallLine } from './structure';
import { middle, roomOf, skylights, thingSize, thingSolid } from './things';
import type { Project } from './types';
import { isCabinet, isReal, isStocked } from './stock';

/** The house with what is planned for the primary bath in it. */
const start = () => { const p = withCombo(defaultProject(), plannedLook()); return { p, lookup: makeLookup(p.catalog), at: (id: string, q: Project = p) => q.things.find((t) => t.id === id)!, room: (id: string, q: Project = p) => q.rooms.find((r) => r.id === id)! }; };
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
    // The hall bath is 58.5 in. across by laser, so its toilet can't have 15 in. on both sides beside a 30 in. vanity.
    expect(fitIssues(p, p.things, lookup).map((i) => i.id)).toEqual(['hall-toilet']);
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
    // The post is thicker than the low wall under it, so it stands out past it on the family room side all the way down.
    expect(of('kitchen-family')).toMatchObject([{ dir: 1, bottom: 39.5 }, { dir: 1, bottom: 0 }]);
    expect(of('kitchen-entry')).toMatchObject([{ dir: 1, at: 307.25, bottom: 81 }]);
    expect(of('kitchen-notch')).toMatchObject([{ dir: 1, at: 339.125, bottom: 0 }]);
    expect(of('bar-end')).toMatchObject([{ dir: -1, at: 376.375, bottom: 0 }]);
    for (const id of ['back', 'bath-2', 'hall-back', 'kitchen-living', 'bar', 'closet-3']) expect(of(id), id).toEqual([]);
  });
});

describe('quantities and cost', () => {
  it('rounds floor boxes up after waste', () => {
    expect(floorBoxes(62, 10, 20.1)).toBe(4);
    expect(floorBoxes(20, 0, 20)).toBe(1);
  });
  it('adds up, with every dollar in a room', () => {
    const { p } = start(), b = computeBudget(p);
    expect(b.subtotal).toBeCloseTo(b.lines.reduce((s, l) => s + l.cost, 0), 2);
    expect(Object.values(b.byRoom).reduce((s, n) => s + n, 0)).toBeCloseTo(b.subtotal, 1);
    expect(b.total).toBeCloseTo(b.subtotal + b.tax, 2);
    expect(b.lines.find((l) => l.option.id === 'toilet-cadet3')!.qty).toBe(1);
  });
  it('totals shared flooring before rounding', () => {
    const { p } = start(), floor = { optionId: 'floor-champagne-limestone' };
    p.settings.wastePct = 0;
    const alone = ['hall-bath', 'laundry', 'entry'].map((id) => { p.rooms.forEach((r) => delete r.cover.floor); p.rooms.find((r) => r.id === id)!.cover.floor = floor; return computeRoomAlone(p, id).lines.find((l) => l.option.category === 'Floor')!.qty; });
    for (const id of ['hall-bath', 'laundry', 'entry']) p.rooms.find((r) => r.id === id)!.cover.floor = floor;
    const all = computeBudget(p).lines.find((l) => l.option.category === 'Floor')!.qty;
    expect(all).toBeLessThanOrEqual(alone.reduce((a, b) => a + b));
    expect(all).toBeGreaterThan(Math.max(...alone));
  });
  it('splits a two-color checkerboard between both tiles', () => {
    const { p, room } = start();
    for (const id of ['a', 'b']) p.catalog.push({ ...SEED_OPTIONS[0], id, sizeIn: { w: 12, h: 12 }, sqFtPerUnit: 1, price: 10 });
    room('laundry').cover.floor = { optionId: 'a', altOptionId: 'b', layout: 'checker' };
    const [a, b] = ['a', 'b'].map((id) => computeBudget(p).lines.find((l) => l.option.id === id)!.qty);
    expect(Math.abs(a - b)).toBeLessThanOrEqual(1);
  });
  it('charges nothing for "none" and honors quantities set by hand', () => {
    const { p, at } = start();
    at('primary-accent').optionId = 'wallpaper-none';
    p.qtyOverrides['paint-reef-green'] = 5;
    const b = computeBudget(p);
    expect(b.lines.some((l) => l.option.isNone)).toBe(false);
    expect(b.lines.find((l) => l.option.id === 'paint-reef-green')!.cost).toBe(229.9);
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
  it('knows what can go on what', () => {
    const { p } = start();
    expect(categoriesFor(p, { kind: 'floor', room: 'living' })).toContain('Floor');
    expect(categoriesFor(p, { kind: 'wall', room: 'living', face: facesOf(p, 'living')[0].id })).toContain('Wall paint');
    expect(categoriesFor(p, { kind: 'thing', id: 'primary-toilet' })).toEqual(['Toilet']);
    expect(affected(p, { kind: 'thing', id: 'primary-toilet' }, 'house')).toHaveLength(2);
  });
  it('drops a product on a room where it belongs', () => {
    const { p, at, room, lookup } = start(), toilet = lookup('toilet-cadet3')!, floor = lookup('floor-champagne-limestone')!, couch = SAMPLES.find((o) => o.category === 'Sofa')!;
    expect(at('hall-toilet', putInRoom(p, toilet, 'hall-bath', 'x')!.project).optionId).toBe('toilet-cadet3');
    expect(room('family', putInRoom(p, floor, 'family', 'x')!.project).cover.floor?.optionId).toBe(floor.id);
    const q = putInRoom({ ...p, catalog: [...p.catalog, couch] }, couch, 'family', 'x')!.project, added = at('x', q);
    expect(roomOf(q, added, makeLookup(q.catalog))).toBe('family');
    expect(blockedBy(q, added, makeLookup(q.catalog))).toBeUndefined();
    expect(usedIn(q).get(couch.id)).toEqual(new Set(['family']));
  });
});

describe('looks', () => {
  it('puts a room back the way it was saved, and leaves the rest alone', () => {
    const { p, at, room } = start(), look = lookOf(p, 'primary-bath', 'Before'), q = structuredClone(p);
    at('primary-vanity', q).optionId = null;
    q.things = q.things.filter((t) => t.id !== 'primary-mirror');
    room('primary-bath', q).cover.walls = { optionId: 'paint-mother-nature' };
    at('hall-toilet', q).optionId = 'toilet-cadet3';
    const back = withCombo(q, look);
    expect(at('primary-vanity', back).optionId).toBe(at('primary-vanity').optionId);
    expect(at('primary-mirror', back)).toEqual(at('primary-mirror'));
    expect(room('primary-bath', back).cover).toEqual(room('primary-bath').cover);
    expect(at('hall-toilet', back).optionId).toBe('toilet-cadet3');
  });
});

describe('starting over', () => {
  it('starts with the house as it is, with nothing picked or paid for', () => {
    const p = defaultProject();
    expect([...usedIn(p)]).toEqual([]);
    expect(computeBudget(p).total).toBe(0);
    expect(withCombo(p, plannedLook()).things.filter((t) => t.optionId)).toHaveLength(10);
  });
  it('puts the house back and keeps products, saved looks, budgets and notes', () => {
    const { p, at, room } = start(), fresh = defaultProject(), mine = { ...SEED_OPTIONS[0], id: 'mine', status: 'considering' as const };
    p.catalog.push(mine);
    p.combos = [{ ...lookOf(p, 'hall-bath', 'Mine') }];
    at('fridge').x += 12;
    p.things = p.things.filter((t) => t.id !== 'range');
    p.openings.pop();
    Object.assign(room('living'), { budget: 900, notes: 'Keep the beam', name: 'Den', cover: { floor: { optionId: 'mine' } } });
    const back = asItIs(p);
    expect([back.things, back.walls, back.openings]).toEqual([fresh.things, fresh.walls, fresh.openings]);
    expect(back.rooms).toEqual(fresh.rooms.map((r) => (r.id === 'living' ? { ...r, budget: 900, notes: 'Keep the beam' } : r)));
    expect(back.catalog).toEqual(p.catalog);
    expect(back.combos.map((c) => c.name)).toEqual(['Mine']);
    expect(asItIs(back).combos).toHaveLength(1);
  });
});

describe('the remodel', () => {
  it('seals the slab in every room inside, keeps the patio, and still shows the house as it is now', () => {
    const fresh = defaultProject(), p = withRemodel(fresh), slab = SAMPLES.find((o) => o.id === SLAB);
    expect(slab?.look?.maps?.color).toBe('surfaces/slab-sealed.webp');
    const inside = p.rooms.filter((r) => r.shape.length && !r.sky);
    expect(inside.length).toBeGreaterThan(10);
    expect(inside.every((r) => r.cover.floor?.optionId === SLAB)).toBe(true);
    expect(p.rooms.find((r) => r.id === 'patio')?.cover.floor).toBeUndefined();
    expect(withRemodel(p)).toBe(p);
    const before = originalOf(p);
    expect(originalOf(p)).toBe(before);
    expect(before.rooms.map((r) => r.cover)).toEqual(fresh.rooms.map((r) => r.cover));
    expect(before.things).toEqual(fresh.things);
  });

  it('opens up the kitchen corner, hangs the hood under a short cabinet, and keeps the entry cabinet for later', () => {
    const p = withRemodel(defaultProject()), at = (id: string) => p.things.find((t) => t.id === id);
    for (const id of ['microwave', 'upper-corner', 'entry-cabinet', 'kitchen-stool-1']) expect(at(id)).toBeUndefined();
    // The wall cabinets start 18 in. over the counter, on a shelf that runs on to the corner. Over the gas range the hood is 30 in. up, under a 12 in. cabinet. The tile comes up to them.
    expect([at('upper-1')!.elev, at('upper-2')!.elev, at('upper-1')!.elev + at('upper-1')!.size.h, at('upper-2')!.elev + at('upper-2')!.size.h]).toEqual([72, 54, 84, 84]);
    const low = at('kitchen-shelf-1')!;
    expect([low.elev + low.size.h, low.x - low.size.w / 2, low.x + low.size.w / 2, low.size.d]).toEqual([54, at('upper-2')!.x - at('upper-2')!.size.w / 2, 400.5, at('upper-2')!.size.d]);
    const hood = at('kitchen-hood')!;
    expect([hood.elev - at('range')!.size.h, hood.elev + hood.size.h, hood.size.w, hood.size.d]).toEqual([30, at('upper-1')!.elev, 30, 20]);
    expect(['kitchen-splash-1', 'kitchen-splash-2', 'kitchen-splash-4'].map((id) => at(id)!.elev + at(id)!.size.h)).toEqual([low.elev, low.elev, hood.elev]);
    // The end of the half wall beside the dishwasher is faced in the cabinets' veneer, from the floor up to the counter over it.
    const end = at(KITCHEN_MARK)!, cap = at('counter-over-wall')!, bar = p.walls.find((w) => w.id === 'bar-end')!;
    expect([end.x, end.y, end.rot, end.size.w, end.elev, end.size.h, end.optionId]).toEqual([Math.min(bar.a[0], bar.b[0]), bar.a[1], 90, bar.t, 0, cap.elev, at('base-2')!.optionId]);
    // A real 30 in. gas range, with a black cooktop over the steel oven, right against the blind corner cabinet, which runs to the corner.
    const range = at('range')!, base = at('base-1')!;
    expect([range.size, SAMPLES.find((o) => o.id === range.optionId)?.name]).toEqual([{ w: 30, d: 27, h: 36 }, 'Brushed stainless gas range, black cooktop']);
    expect([range.x + 15, base.x - 18, base.x + 18, base.size.w]).toEqual([base.x - 18, range.x + 15, 400.5, 36]);
    // A lip of counter stands at the wall on the sink side too, as far as the wall goes.
    const lip = at('kitchen-side-lip')!;
    expect([lip.x, lip.y - lip.size.w / 2, lip.y + lip.size.w / 2, lip.elev, lip.size.h, lip.topId]).toEqual([400.5, 178, 228.75, 36, 3.5, at('base-1')!.topId]);
    // The tile panels from your photos are with your products.
    for (const o of PHOTO_TILES) expect(p.catalog.find((q) => q.id === o.id)?.sample).toBe(false);
    // They stay when the project is opened again, which drops the samples that are gone.
    expect(hasFree(p)).toBe(false);
    // Every appliance is brushed stainless steel.
    for (const id of ['fridge', 'range', 'dishwasher', 'sink', 'kitchen-hood']) expect(SAMPLES.find((o) => o.id === at(id)!.optionId)?.name).toMatch(/^Brushed stainless /);
    // The top shelf sits on the cabinets and runs on to the corner. Both stop at the corner, and wall cabinets take the place of the shelf that was halfway between.
    const top = at('kitchen-shelf-3')!;
    expect([top.elev, top.x - top.size.w / 2, top.x + top.size.w / 2, top.size.d]).toEqual([84, at('upper-1')!.x - at('upper-1')!.size.w / 2, 400.5, 12]);
    expect(at('kitchen-shelf-2')).toBeUndefined();
    expect(p.things.filter((t) => t.id.startsWith('kitchen-side-shelf') || t.id === 'kitchen-hanging-shelf')).toEqual([]);
    // On the family room side the cabinets fill only the overhang, clear of the dishwasher behind the half wall, and the counter runs on over the half wall.
    const side = at('family-side-cabinets')!, over = at('counter-over-half-wall')!, washer = at('dishwasher')!;
    expect([side.x, side.x + side.size.d]).toEqual([402.625 + 4.25 / 2, 417.75]);
    expect(washer.x).toBeLessThanOrEqual(400.5);
    expect([over.x, over.x + over.size.d, over.elev + over.size.h, !!over.topId]).toEqual([400.5, side.x, 36, true]);
    // It covers the 30 and 27 in. cabinets under it, and the gap past them at the end of the wall.
    expect([side.boxes, side.y - side.size.w / 2, over.y - over.size.w / 2, over.y + over.size.w / 2 - (side.y + side.size.w / 2)]).toEqual([[30, 27], over.y - over.size.w / 2, 228.75, 0.5]);
    // Past the end of that wall, two more hang over the counter at the heights of the upper two, from the kitchen face of the wall out past the family room side, to the counter's end.
    const hung = [2, 3].map((n) => at(`kitchen-hanging-shelf-${n}`)!);
    expect(at('kitchen-hanging-shelf-1')).toBeUndefined();
    expect(hung.map((t) => ceilingAt(p, t.x + t.size.d / 2, t.y)! - t.size.h)).toEqual([(54 + 84 - 1.25) / 2, at('kitchen-shelf-3')!.elev]);
    for (const t of hung) {
      expect([t.x, t.x + t.size.d, t.y - t.size.w / 2, t.y + t.size.w / 2]).toEqual([400.5, 412.5, 228.75, over.y + over.size.w / 2]);
      expect(t.x + t.size.d).toBeGreaterThan(402.625 + 4.25 / 2);
    }
    expect(SAMPLES.find((o) => o.id === at('sink')!.optionId)?.form).toBe('single');
    // Wall cabinets run on from the one beside the range to the corner, under the air vent, as tall as the others.
    const vent = at('kitchen-vent')!, more = at('corner-cabinet')!;
    expect([more.x - more.size.w / 2, more.x + more.size.w / 2, more.y, more.elev, more.size.h, more.optionId]).toEqual([at('upper-2')!.x + at('upper-2')!.size.w / 2, 400.5, 178, 54, 30, at('upper-2')!.optionId]);
    expect(more.elev + more.size.h).toBeLessThan(vent.elev);
    expect(p.catalog.find((o) => o.id === ENTRY_CABINET.id)?.sizeIn).toEqual({ w: 63, h: 36 });
    // A coffee station takes the pantry's place: a counter on a floor cabinet out to the end of the furnace closet wall, beside the house's own fridge, and a wall cabinet like the others, with tile between.
    const coffee = at('coffee-station')!, above = at('coffee-cabinet')!, fridge = at('fridge')!;
    expect(at('pantry')).toBeUndefined();
    expect([coffee.x + coffee.size.d, fridge.size, coffee.size.h, !!coffee.topId]).toEqual([308.75, { w: 33, d: 30, h: 67 }, 36, true]);
    expect([above.elev, above.elev + above.size.h, above.size.d, above.optionId]).toEqual([54, 84, 12, at('upper-1')!.optionId]);
    // A 24 in. wall cabinet over the coffee station, and a 33 in. one, 15 in. tall, over the fridge.
    const fridgeTop = at('fridge-cabinet')!;
    expect([above.y - above.size.w / 2, above.y + above.size.w / 2, fridgeTop.y - fridgeTop.size.w / 2, fridgeTop.y + fridgeTop.size.w / 2]).toEqual([220.5, 244.5, 244.75, 277.75]);
    expect([fridgeTop.elev, fridgeTop.elev + fridgeTop.size.h, fridgeTop.size.d, fridgeTop.optionId]).toEqual([69, 84, above.size.d, above.optionId]);
    expect(fridge.size.h).toBeLessThan(fridgeTop.elev);
    expect([at('kitchen-splash-3')!.elev, at('kitchen-splash-3')!.elev + at('kitchen-splash-3')!.size.h]).toEqual([36, 54]);
    // A pendant takes the fan's place, the hanging shelves are a foot apart, and the backsplash reaches the hood, the cabinet and the lower shelf.
    expect(at('kitchen-fan')).toBeUndefined();
    // Every cabinet, appliance and fixture to be bought is a size it is really sold in, width, depth and height together, and cabinets are whole boxes with no fillers.
    // What is in the house today, as measured, stays as it is.
    const lookup = makeLookup(p.catalog), stocked = p.things.filter((t) => isStocked(t) && (t.custom || t.optionId));
    expect(stocked.filter((t) => isCabinet(t)).map((t) => t.id).sort()).toEqual(['base-1', 'base-2', 'coffee-cabinet', 'coffee-station', 'corner-cabinet', 'family-side-cabinets', 'fridge-cabinet', 'upper-1', 'upper-2']);
    for (const t of stocked) {
      const size = thingSize(t, lookup(t.optionId));
      expect(isReal(t, size), t.id).toBe(true);
      if (isCabinet(t)) expect(Math.min(...(t.boxes ?? [size.w])), t.id).toBeGreaterThanOrEqual(9);
    }
    // So is every product offered for one.
    for (const o of SAMPLES) {
      const t = { id: o.id, category: o.category, optionId: o.id, x: 0, y: 0, rot: 0, elev: 0, size: { w: 0, d: 0, h: 0 } };
      if (isStocked(t)) expect(isReal(t, thingSize(t, o)), o.name).toBe(true);
    }
    // And nothing runs into anything else, but the hall toilet has less than 15 in. beside it in a hall bath 58.5 in. across.
    expect(fitIssues(p, p.things, lookup).map((i) => i.id)).toEqual(['hall-toilet']);
    expect(at('base-2')!.boxes).toEqual([18, 36, 24]);
    expect(at('base-2')!.boxes!.at(-1)).toBe(washer.size.w);
    expect(at('kitchen-pendant')?.category).toBe('Ceiling light');
    // A project with an earlier kitchen gets the latest once, with the stools gone and the cabinet kept only once.
    const tile = SAMPLES.find((o) => o.category === 'Backsplash' && o.id !== at('kitchen-splash-1')!.optionId)!.id;
    // Earlier updates left copies of the cabinets on the family room side behind. They go.
    const copy = { ...at('family-side-cabinets')!, id: 'family-side-cabinets-2' };
    const again = withKitchen({ ...p, things: [...p.things.filter((t) => t.id !== KITCHEN_MARK).map((t) => (t.id === 'kitchen-splash-1' ? { ...t, optionId: tile } : t)), copy] });
    expect(again.things.filter((t) => t.id.startsWith('family-side-cabinets'))).toHaveLength(1);
    // A backsplash picked by a right click stays.
    expect(again.things.filter((t) => t.id.startsWith('kitchen-splash')).map((t) => t.optionId)).toEqual([tile, tile, tile, tile]);
    expect(again.things.filter((t) => t.id.startsWith('kitchen-hanging-shelf'))).toHaveLength(2);
    // A kitchen with the lowest hung shelf from the plan before gets the latest too.
    const lowest = withKitchen({ ...p, things: [...p.things, { ...hung[0], id: 'kitchen-hanging-shelf-1' }] });
    expect(lowest.things.filter((t) => t.id.startsWith('kitchen-hanging-shelf')).map((t) => t.id)).toEqual(['kitchen-hanging-shelf-2', 'kitchen-hanging-shelf-3']);
    expect(again.things.filter((t) => t.id === 'family-side-cabinets')).toHaveLength(1);
    expect(again.catalog.filter((o) => o.id === ENTRY_CABINET.id)).toHaveLength(1);
    expect(withKitchen(again)).toBe(again);
  });
});

describe('plates on the walls', () => {
  it('hangs every switch, outlet and vent flat against a wall, clear of doors and windows', () => {
    const p = defaultProject(), all = faces(p);
    for (const t of p.things.filter((x) => ['Light switch', 'Power outlet', 'Air vent'].includes(x.category))) {
      const f = all.find((q) => rotFrom(q) === t.rot && Math.abs((isFlat(q.wall) ? t.y : t.x) - q.at) < 0.01 && q.strips.some((s) => s.c0 <= (isFlat(q.wall) ? t.x : t.y) && s.c1 >= (isFlat(q.wall) ? t.x : t.y) && s.b0 <= t.elev && s.t0 >= t.elev + t.size.h));
      expect(f, t.id).toBeTruthy();
      const c = isFlat(f!.wall) ? t.x : t.y;
      for (const o of p.openings.filter((q) => q.wall === f!.wall.id)) expect(c + t.size.w / 2 <= o.at - 1.5 || c - t.size.w / 2 >= o.at + o.w + 1.5 || t.elev >= o.sill + o.h + 1.5 || t.elev + t.size.h <= o.sill, `${t.id} and ${o.id}`).toBe(true);
    }
  });
  it('knows them by their names', () => {
    expect(['Decora 15 Amp Single-Pole Rocker Light Switch, White', '20 Amp GFCI Receptacle', '15A Tamper-Resistant Duplex Outlet', 'Walnut ceiling fan with wall switch', 'LED mirror with touch switch'].map(guessCategory)).toEqual(['Light switch', 'Power outlet', 'Power outlet', 'Ceiling fan', 'Mirror']);
  });
  it('opens plain windows, and not the high or frosted ones', () => {
    const how = Object.fromEntries(defaultProject().openings.map((o) => [o.id, opensHow(o)]));
    expect([how['end-window'], how['front-low-1'], how['front-window-1'], how.sidelight, how['high-1'], how['front-door']]).toEqual(['slide', 'pair', 'fixed', 'fixed', 'fixed', undefined]);
  });
});
