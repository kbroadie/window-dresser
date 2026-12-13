import { describe, expect, it } from 'vitest';
import { defaultProject, ENTRY_CABINET, SEED_OPTIONS, SLAB } from '../data/defaultProject';
import { plannedProject } from '../data/planned.fixture';
import { PHOTO_TILES, SAMPLES } from '../data/samples';
import { sheetCell, tileCell } from '../textures/pattern';
import { affected, categoriesFor, newThing, oneFloor, put, sameTarget, usedIn } from './apply';
import { IN_WALL, VENT_HOLE } from './categories';
import { makeLookup } from './lookup';
import { roomRuns, runThings } from './roomDrawing';
import { formatHsl, parseColor, toHsl, toInputColor } from './color';
import { blockedBy, fitIssues, flipThing, measures, measuresIn, movedTo, moveWall, placeAt, placeOpening, placeWall, removeWall, rotFrom, turnThing, walkSolids, walkTo } from './place';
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
    expect([...usedIn(p)]).toEqual([SLAB]);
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
  it('has nothing in it but the skylight, the two tubs and what is let into the walls, and nothing is in the way', () => {
    expect(p.things.filter((t) => !IN_WALL.has(t.category)).map((t) => t.category).sort()).toEqual(['Skylight', 'Tub', 'Tub']);
    // Every vent, switch, outlet and hole, where it is now.
    expect(p.things.filter((t) => IN_WALL.has(t.category))).toEqual(now.things.filter((t) => IN_WALL.has(t.category)));
    expect(new Set(p.things.map((t) => t.category))).toEqual(new Set(['Skylight', 'Tub', ...IN_WALL]));
    expect(fitIssues(p, p.things, lookup)).toEqual([]);
    expect(fitIssues(now, now.things, lookup)).toEqual([]);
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
  it('seals the slab in every room of the house, and leaves the walls bare', () => {
    expect(SAMPLES.find((o) => o.id === SLAB)?.look?.maps?.color).toBe('surfaces/slab-sealed.webp');
    for (const r of p.rooms) expect(r.cover, r.id).toEqual(onHouseFloor(r) ? { floor: { optionId: SLAB } } : now.rooms.find((q) => q.id === r.id)!.cover);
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
