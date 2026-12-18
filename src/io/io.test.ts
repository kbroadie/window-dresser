import { compressToEncodedURIComponent } from 'lz-string';
import { describe, expect, it } from 'vitest';
import { defaultProject, ENTRY_CABINET, PLANNED_COFFEE, PLANNED_CORNER, PLANNED_RANGE, PLANNED_SINK, PLANNED_SPICE, SEED_OPTIONS, SHAKER, SLAB, startOver, strip, WHITE_TOP, OAK_FLOOR } from '../data/defaultProject';
import { PLAN } from '../data/house';
import { sampleId } from '../data/samples';
import { plannedProject } from '../data/planned.fixture';
import { onHouseFloor } from '../model/structure';
import type { HouseKind } from '../model/types';
import { findPeriod } from '../textures/photo';
import { houseAt } from './carry';
import { parseBackup, parseProject } from './schema';
import { decodeShare, encodeShare, type Shared } from './share';

const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const KINDS: HouseKind[] = ['stripped', 'now'];
const open = (code: string): Shared => { const s = decodeShare(code); if (!s || s === 'old') throw new Error('unreadable'); return s; };

describe('saving and sharing', () => {
  it('accepts its own project back unchanged', () => {
    for (const kind of KINDS) { const p = defaultProject(kind); expect(parseProject(json(p))).toEqual(json(p)); }
  });
  it('carries a project over from the version before 3D', () => {
    const surface = (id: string, category: string, where: string, optionId: string | null, more = {}) => ({ id, label: category, category, kind: 'surface', surface: where, optionId, ...more });
    const old = {
      version: 1, catalog: [...SEED_OPTIONS, { ...SEED_OPTIONS[0], id: 'mine', name: 'My floor' }], sets: [], combos: [], settings: { taxPct: 9.25, wastePct: 10, paintCoats: 2, budget: 12345 }, qtyOverrides: {},
      rooms: [{
        id: 'hall-bath', name: 'Blue bath', type: 'bath', w: 110, d: 64, ceiling: { low: 96, high: 96, rise: 'flat' }, openings: [], budget: 900,
        slots: [
          surface('floor', 'Floor', 'floor', 'mine', { layout: 'half' }), ...['N', 'E', 'S', 'W'].map((w) => surface(w, 'Wall paint', w, 'paint-reef-green')),
          { id: 'toilet', label: 'Toilet', category: 'Toilet', kind: 'object', optionId: 'toilet-cadet3', x: 40, y: 0, rot: 0, elev: 0, size: { w: 18, d: 28, h: 30 } },
          { id: 'install', label: 'Surround install', category: 'Surround install', kind: 'item', optionId: 'install-allowance' },
        ],
      }],
    };
    const p = parseProject(JSON.parse(JSON.stringify(old))), r = p.rooms.find((x) => x.id === 'hall-bath')!;
    expect(p.version).toBe(2);
    expect(r).toMatchObject({ name: 'Blue bath', cover: { floor: { optionId: 'mine', layout: 'half' }, walls: { optionId: 'paint-reef-green' } } });
    // What things cost is left behind.
    expect([r, p].some((x) => 'budget' in x || 'extras' in x || 'settings' in x || 'sets' in x)).toBe(false);
    expect(p.things.find((t) => t.id === 'hall-toilet')!.optionId).toBe('toilet-cadet3');
  });
  describe('a house from the first measurements', () => {
    // Houses saved then had the planned products in the primary bath, and keep them.
    const planned = () => {
      const p = plannedProject();
      // The floor was the bath's own then. It is evened out when the app starts, not as the file is read.
      p.rooms.find((r) => r.id === 'primary-bath')!.cover.floor = { optionId: 'floor-champagne-limestone', layout: 'half' };
      return p;
    };
    const before = () => { const { plan: _, ...p } = { ...defaultProject('now'), ...houseAt(1) }; return p; };
    const raw = (p: object) => parseProject(JSON.parse(JSON.stringify(p)));
    const blank = (p: ReturnType<typeof defaultProject>) => ({ walls: p.walls, openings: p.openings, rooms: p.rooms, low: p.low, roof: p.roof });
    const byId = (l: { id: string }[]) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));
    it('becomes the new one when nothing was changed', () => {
      const p = raw(before()), now = planned();
      expect(p.plan).toBe(now.plan);
      expect(blank(p)).toEqual(blank(now));
      expect(byId(p.things)).toEqual(byId(now.things));
    });
    it('keeps products, finishes and things that were added, moved or taken out', () => {
      const old = before(), at = (id: string) => old.things.find((t) => t.id === id)!, n = old.openings.find((o) => o.id === 'high-6')!;
      at('fridge').optionId = 'my-fridge'; at('hood').optionId = 'my-hood'; at('base-2').topId = 'my-top'; at('entry-cabinet').x += 12; n.optionId = 'my-window';
      old.things = old.things.filter((t) => t.id !== 'upper-3' && t.id !== 'hall-mirror');
      old.things.push({ id: 'my-sofa', category: 'Sofa', optionId: null, x: 100, y: 183, rot: 0, elev: 0, size: { w: 84, d: 36, h: 32 } });
      old.rooms.find((r) => r.id === 'living')!.cover = { 'front-': { optionId: 'my-paint' } };
      const p = raw(old), now = planned(), get = (id: string, q = p) => q.things.find((t) => t.id === id);
      expect(get('fridge')).toEqual({ ...get('fridge', now), optionId: 'my-fridge' });
      expect(get('base-2')!.topId).toBe('my-top');
      expect(get('entry-cabinet')!.x).toBe(get('entry-cabinet', now)!.x + 12);
      // Their hood stays, so the microwave doesn't go on top of it.
      expect([get('hood')!.optionId, get('microwave')]).toEqual(['my-hood', undefined]);
      expect([get('upper-3'), get('upper-corner'), get('hall-mirror')]).toEqual([undefined, undefined, undefined]);
      expect(get('my-sofa')!.y).toBe(178);
      expect(p.openings.find((o) => o.id === 'high-6')).toMatchObject({ wall: 'front-block', optionId: 'my-window' });
      expect(Object.keys(p.rooms.find((r) => r.id === 'living')!.cover)).toEqual(['front-stucco-', 'front-', 'front-block-']);
    });
    it('leaves walls where someone moved them', () => {
      const old = before(), w = old.walls.find((x) => x.id === 'closet-1')!;
      w.a[0] += 6; w.b[0] += 6;
      const p = raw(old);
      expect(p.walls.find((x) => x.id === 'closet-1')).toEqual(w);
      expect(p.walls.filter((x) => x.id.startsWith('front')).map((x) => x.id)).toEqual(['front-stucco', 'front', 'front-block']);
      for (const o of p.openings) expect(p.walls.some((x) => x.id === o.wall), o.id).toBe(true);
    });
    it('keeps what was changed since the second measurements', () => {
      const old = { ...defaultProject('now'), ...houseAt(2), plan: 2 }, now = planned(), get = (id: string, q: typeof now) => q.things.find((t) => t.id === id);
      const same = raw(old);
      expect(blank(same)).toEqual(blank(now));
      expect(byId(same.things)).toEqual(byId(now.things));
      get('hall-tub', old)!.optionId = 'my-tub';
      old.things.push({ id: 'my-shelf', category: 'Bookcase', optionId: null, x: 310, y: 71, rot: 0, elev: 0, size: { w: 12, d: 8, h: 40 } });
      old.rooms.find((r) => r.id === 'living')!.cover = { 'front-': { optionId: 'my-paint' } };
      const extra = { id: 'my-wall', a: [20, 200], b: [80, 200], t: 5.5 } as (typeof old.walls)[number];
      old.walls.push(extra);
      const p = raw(old);
      expect(get('hall-tub', p)).toEqual({ ...get('hall-tub', now), optionId: 'my-tub' });
      expect(get('my-shelf', p)!.y).toBe(72);
      expect(get('hall-skylight', p)).toBeTruthy();
      expect(p.walls).toEqual([...now.walls, extra]);
      expect(p.rooms.find((r) => r.id === 'living')!.cover).toEqual({ 'front-': { optionId: 'my-paint' } });
      // The bathroom stays as it is when someone has moved its walls.
      old.walls.find((w) => w.id === 'bath-2')!.t = 6;
      expect(raw(old).walls).toEqual(old.walls);
    });
    it('still opens links that were made then', () => {
      const code = compressToEncodedURIComponent(JSON.stringify({ v: 2, n: 'Then', h: { things: { c: { fridge: { optionId: 'x' } } } }, o: [] })), back = open(code);
      expect(back.project.walls).toEqual(planned().walls);
      expect(back.project.things.find((t) => t.id === 'fridge')!.optionId).toBe('x');
      const next = open(compressToEncodedURIComponent(JSON.stringify({ v: 2, p: 2, n: 'Later', h: { things: { x: ['hall-mirror'] } }, o: [] })));
      expect(byId(next.project.things)).toEqual(byId(planned().things.filter((t) => t.id !== 'hall-mirror' && t.id !== 'hall-wide-mirror')));
    });
    it('brings doors and fixtures from the third measurements up to date', () => {
      const old = { ...defaultProject('now'), ...houseAt(3), plan: 3 }, now = planned(), door = old.openings.find((o) => o.id === 'linen-door')!;
      expect(blank(raw(old))).toEqual(blank(now));
      expect(byId(raw(old).things)).toEqual(byId(now.things));
      door.optionId = 'my-door';
      expect(raw(old).openings.find((o) => o.id === 'linen-door')).toMatchObject({ kind: 'door', hinge: 'hi', w: 18, optionId: 'my-door' });
    });
    it('shows what is there now where the planned products were taken out', () => {
      const old = { ...defaultProject('now'), ...houseAt(4), plan: 4 };
      expect(byId(raw(old).things)).toEqual(byId(planned().things));
      for (const t of old.things) t.optionId = null;
      old.rooms.find((r) => r.id === 'primary-bath')!.cover = {};
      const p = raw(old), now = defaultProject('now');
      expect(byId(p.things)).toEqual(byId(now.things));
      expect(p.rooms.find((r) => r.id === 'primary-bath')!.cover).toEqual({});
    });
    it('adds the cooler to a house saved before it was drawn, and keeps what was changed', () => {
      const old = { ...defaultProject('now'), ...houseAt(5), plan: 5 }, now = defaultProject('now');
      old.things.find((t) => t.id === 'fridge')!.x += 6;
      const p = raw(old);
      expect(byId(p.things)).toEqual(byId(now.things.map((t) => (t.id === 'fridge' ? { ...t, x: t.x + 6 } : t))));
      expect(p.things.find((t) => t.id === 'living-cooler')).toMatchObject({ size: { w: 22, h: 15 }, rot: 270 });
    });
    it('turns the light in the primary bath into a heat lamp, unless a product was picked for it', () => {
      const old = { ...defaultProject('now'), ...houseAt(6), plan: 6 }, light = (q: typeof old) => raw(q).things.find((t) => t.id === 'primary-light')!;
      expect(light(old)).toEqual(defaultProject('now').things.find((t) => t.id === 'primary-light'));
      old.things.find((t) => t.id === 'primary-light')!.optionId = 'my-light';
      expect(light(old)).toMatchObject({ category: 'Ceiling light', optionId: 'my-light', size: { w: 8, d: 8, h: 1.5 } });
    });
    it('cuts the low front windows out of the big ones, and adds switches, outlets and vents', () => {
      const fresh = () => ({ ...defaultProject('now'), ...houseAt(7), plan: 7 }), now = defaultProject('now'), low = (q: typeof now) => q.openings.filter((o) => o.id.startsWith('front-low')).length;
      const old = fresh();
      old.openings.find((o) => o.id === 'front-window-1')!.optionId = 'my-window';
      const p = raw(old);
      expect(p.openings).toEqual(now.openings.map((o) => (o.id === 'front-window-1' ? { ...o, optionId: 'my-window' } : o)));
      expect(byId(p.things)).toEqual(byId(now.things));
      // One that was made smaller stays that way.
      const own = fresh();
      own.openings.find((o) => o.id === 'front-window-1')!.h = 50;
      expect(low(raw(own))).toBe(1);
    });
  });
  it('moves a stripped house onto the kitchen as it was taped, half walls and all, and keeps what is in it', () => {
    const fresh = defaultProject(), was = () => ({ ...defaultProject(), ...strip(houseAt(21), 21), plan: 21 }), all = (q: typeof fresh) => [q.walls, q.openings, q.rooms, q.low, [...q.things].sort((a, b) => (a.id < b.id ? -1 : 1))];
    expect(was().walls.find((w) => w.id === 'bar')!.h).toBe(34.5);
    expect(all(parseProject(json(was())))).toEqual(all(fresh));
    const old = was(), put = (id: string, x: number, y: number, rot: number) => ({ id, category: 'Cabinets', optionId: null, x, y, rot, elev: 0, size: { w: 30, d: 24, h: 36 }, custom: true });
    old.things.push(put('by-the-bar', 400.5, 250, 90), put('by-the-closet', 320, 205, 0), put('far', 100, 178, 0));
    const at = (id: string) => { const t = parseProject(json(old)).things.find((q) => q.id === id)!; return [t.x, t.y]; };
    expect(at('by-the-bar')[0]).toBe(400.25);
    expect(at('by-the-closet')[1]).toBe(203.5);
    expect(at('far')).toEqual([100, 178]);
  });
  it('adds the hole for the hood to a house from before it was measured, with or without cabinets', () => {
    const byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1));
    const now = defaultProject('now'), bare = defaultProject();
    expect(byId(parseProject(json({ ...now, ...houseAt(22), plan: 22 })).things)).toEqual(byId(now.things));
    expect(byId(parseProject(json({ ...bare, ...strip(houseAt(22), 22), plan: 22 })).things)).toEqual(byId(bare.things));
  });
  it('adds the vents, switches and outlets to a stripped house from before it kept them, where its walls still are', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    for (const plan of [20, 21, 22, 23]) {
      expect(was(plan).things.some((t) => t.category === 'Power outlet')).toBe(false);
      expect(byId(parseProject(json(was(plan))).things), `plan ${plan}`).toEqual(byId(bare.things));
    }
    // What was put in stays, and so does what was taken out.
    const own = was(23), sofa = { id: 'my-sofa', category: 'Sofa', optionId: null, x: 100, y: 183, rot: 0, elev: 0, size: { w: 84, d: 36, h: 32 } };
    own.things = [...own.things.filter((t) => t.id !== 'hall-tub'), sofa];
    own.walls = own.walls.filter((w) => w.id !== 'kitchen-hall');
    const ids = parseProject(json(own)).things.map((t) => t.id);
    expect(['my-sofa', 'hall-tub', 'hood-hole', 'kitchen-outlet', 'kitchen-vent', 'living-vent'].map((id) => ids.includes(id))).toEqual([true, false, true, true, false, true]);
    // One that has them and lost one doesn't get it back, and neither does the house as it is now.
    for (const kind of KINDS) { const q = defaultProject(kind); q.things = q.things.filter((t) => t.id !== 'hall-vent'); expect(parseProject(json({ ...q, plan: 23 })).things.some((t) => t.id === 'hall-vent')).toBe(false); }
  });
  it('adds the range under the hood to a stripped house from before it had one, unless something is in its place', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    for (const plan of [21, 23, 24]) {
      expect(was(plan).things.some((t) => t.category === 'Range')).toBe(false);
      expect(byId(parseProject(json(was(plan))).things), `plan ${plan}`).toEqual(byId(bare.things));
    }
    // A cabinet where it would go, or a range of their own, keeps it out.
    const cabinet = { id: 'my-base', category: 'Cabinets', optionId: null, x: 354.75, y: 178, rot: 0, elev: 0, size: { w: 30, d: 24, h: 36 }, custom: true }, mine = { ...cabinet, id: 'my-range', category: 'Range', x: 300 };
    for (const t of [cabinet, mine]) { const q = was(24); q.things = [...q.things, t]; expect(parseProject(json(q)).things.filter((x) => x.id === PLANNED_RANGE)).toEqual([]); }
    // The house as it is now keeps its own range, where it stood.
    expect(parseProject(json({ ...defaultProject('now'), plan: 24 })).things.filter((t) => t.category === 'Range').map((t) => t.id)).toEqual(['range']);
  });
  it('adds the pull-out beside the range to a stripped house from before it had one, unless something is in its place', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    expect(was(25).things.some((t) => t.id === PLANNED_SPICE)).toBe(false);
    expect(byId(parseProject(json(was(25))).things)).toEqual(byId(bare.things));
    const cabinet = { id: 'my-base', category: 'Cabinets', optionId: null, x: 335.25, y: 178, rot: 0, elev: 0, size: { w: 9, d: 24, h: 36 }, custom: true };
    const q = was(25); q.things = [...q.things, cabinet];
    expect(parseProject(json(q)).things.filter((x) => x.id === PLANNED_SPICE)).toEqual([]);
    // The house as it is now gets none.
    expect(parseProject(json({ ...defaultProject('now'), plan: 25 })).things.some((t) => t.id === PLANNED_SPICE)).toBe(false);
  });
  it('puts the dishwasher back in a stripped house from before it was kept, unless something is in its place', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    for (const plan of [24, 25, 26]) {
      expect(was(plan).things.some((t) => t.category === 'Dishwasher')).toBe(false);
      expect(byId(parseProject(json(was(plan))).things), `plan ${plan}`).toEqual(byId(bare.things));
    }
    const cabinet = { id: 'my-base', category: 'Cabinets', optionId: null, x: 400.25, y: 271, rot: 90, elev: 0, size: { w: 24, d: 24, h: 36 }, custom: true };
    const q = was(26); q.things = [...q.things, cabinet];
    expect(parseProject(json(q)).things.some((t) => t.category === 'Dishwasher')).toBe(false);
    // A house from before the sink gets the cabinet, the sink and the faucet, unless a sink of its own is there.
    expect(byId(parseProject(json(was(27))).things)).toEqual(byId(bare.things));
    const mine = { ...cabinet, id: 'my-sink', category: 'Kitchen sink', x: 300, y: 300, rot: 0, elev: 36, size: { w: 30, d: 21, h: 9 } }, r = was(27); r.things = [...r.things, mine];
    expect(parseProject(json(r)).things.filter((t) => t.id.startsWith(PLANNED_SINK))).toEqual([]);
    // The house as it is now keeps its own, under the counter.
    expect(parseProject(json({ ...defaultProject('now'), plan: 26 })).things.filter((t) => t.category === 'Dishwasher').map((t) => [t.id, t.on])).toEqual([['dishwasher', 'base-2']]);
  });
  it('puts white oak on the bare slab of a stripped house from before, and shaker on its cabinets, unless they were changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    const old = was(28);
    expect(old.rooms.filter(onHouseFloor).every((r) => r.cover.floor?.optionId === SLAB)).toBe(true);
    expect(old.things.filter((t) => t.category === 'Cabinets').map((t) => [t.optionId, t.topId ?? null, t.piece])).toEqual([[null, null, 'base-spice'], [null, null, 'base-sink']]);
    const got = parseProject(json(old));
    expect(byId(got.things)).toEqual(byId(bare.things));
    expect(got.rooms).toEqual(bare.rooms);
    // A floor and a cabinet someone picked stay as they are.
    old.rooms = old.rooms.map((r) => (r.id === 'kitchen' ? { ...r, cover: { floor: { optionId: 'mine' } } } : r));
    old.things = old.things.map((t) => (t.id === PLANNED_SPICE ? { ...t, optionId: sampleId('Cabinets', 'Walnut cabinets') } : t));
    const kept = parseProject(json(old));
    expect(kept.rooms.find((r) => r.id === 'kitchen')!.cover.floor?.optionId).toBe('mine');
    expect(kept.things.find((t) => t.id === PLANNED_SPICE)!.optionId).toBe(sampleId('Cabinets', 'Walnut cabinets'));
    expect(kept.things.find((t) => t.id === `${PLANNED_SINK}-cabinet`)).toMatchObject({ optionId: SHAKER, topId: WHITE_TOP, piece: 'base-sink-tilt' });
  });
  it('runs the sink counter over the dishwasher and hangs the cupboards in a stripped house from before, unless that counter was changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    const old = was(29), cab = `${PLANNED_SINK}-cabinet`;
    expect([old.things.find((t) => t.id === cab)!.over, old.things.some((t) => t.category === 'Cupboards')]).toEqual([undefined, false]);
    expect(byId(parseProject(json(old)).things)).toEqual(byId(bare.things));
    // Moved, it keeps the counter it had.
    old.things = old.things.map((t) => (t.id === cab || t.on === cab ? { ...t, y: t.y - 6 } : t));
    expect(parseProject(json(old)).things.find((t) => t.id === cab)!.over).toBeUndefined();
  });
  it('swaps the first cupboards for the grid, the corner cabinet, the fridge and the coffee nook in a stripped house from before, unless they were changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    const old = was(30), first = ['planned-upper-hood', 'planned-upper-left', 'planned-upper-right'];
    expect(old.things.filter((t) => t.category === 'Cupboards').map((t) => t.id).sort()).toEqual(first);
    expect(byId(parseProject(json(old)).things)).toEqual(byId(bare.things));
    // One raised by hand keeps all three, and the cupboards that would hit them don't come.
    old.things = old.things.map((t) => (t.id === 'planned-upper-hood' ? { ...t, elev: t.elev + 3 } : t));
    const kept = parseProject(json(old));
    expect(first.every((id) => kept.things.some((t) => t.id === id))).toBe(true);
    expect([kept.things.some((t) => t.id === PLANNED_CORNER), kept.things.some((t) => t.id === PLANNED_COFFEE), kept.things.some((t) => t.category === 'Refrigerator')]).toEqual([false, true, true]);
  });
  it('pulls the blind corner cabinet clear of the range, squares the corner cupboard and trims the sink counter in a stripped house from before, unless they were changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    const old = was(31), at = (id: string) => old.things.find((t) => t.id === id)!;
    expect([at(PLANNED_CORNER).size.w, at('planned-upper-corner').piece, at(`${PLANNED_SINK}-cabinet`).over!.front, old.things.some((t) => t.id === 'planned-upper-gap')]).toEqual([45, 'wall-diagonal', 1.5, false]);
    expect(byId(parseProject(json(old)).things)).toEqual(byId(bare.things));
    // Moved by hand, the corner stays as it was.
    old.things = old.things.map((t) => (t.id === 'planned-upper-corner' ? { ...t, elev: t.elev - 3 } : t));
    expect(parseProject(json(old)).things.find((t) => t.id === PLANNED_CORNER)!.size.w).toBe(45);
  });
  it('puts spacers in the corner, the 9 in. cupboard and the L that fits, and the stainless hood under a cupboard, in a stripped house from before, unless they were changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    for (const plan of [32, 33]) {
      const old = was(plan), at = (id: string) => old.things.find((t) => t.id === id);
      expect([at(PLANNED_CORNER)!.over?.left, at('planned-upper-corner')!.size.w, !!at('planned-upper-spacer')], String(plan)).toEqual([6.0625, 24, false]);
      expect(byId(parseProject(json(old)).things), String(plan)).toEqual(byId(bare.things));
    }
    // One saved with the counters hanging 1 1/4 in. in front gets 1 1/2.
    const short = was(34);
    expect(short.things.find((t) => t.id === `${PLANNED_SINK}-cabinet`)!.over!.front).toBe(1.25);
    expect(byId(parseProject(json(short)).things)).toEqual(byId(bare.things));
    // A hood lowered by hand keeps the corner and the hood as they were.
    const old = was(33);
    old.things = old.things.map((t) => (t.category === 'Range hood' ? { ...t, elev: t.elev - 1 } : t));
    const kept = parseProject(json(old));
    expect([kept.things.find((t) => t.id === 'planned-upper-corner')!.size.w, kept.things.find((t) => t.category === 'Range hood')!.size.d]).toEqual([24, 21]);
  });
  it('builds the fridge wall in, with the end panel and the fridge centered in its frame, in a stripped house from before, unless it was changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    const old = was(35), at = (q: { things: { id: string; y: number }[] }, id: string) => q.things.find((t) => t.id === id);
    expect([at(old, 'planned-coffee-panel'), at(old, 'fridge')!.y]).toEqual([undefined, 261.25]);
    expect(byId(parseProject(json(old)).things)).toEqual(byId(bare.things));
    // A fridge moved by hand stays where it was put, and the wall stays as it was.
    old.things = old.things.map((t) => (t.id === 'fridge' ? { ...t, y: t.y + 1 } : t));
    const kept = parseProject(json(old));
    expect([at(kept, 'planned-coffee-panel'), at(kept, 'fridge')!.y]).toEqual([undefined, 262.25]);
  });
  it('swaps the fridge and the coffee nook, and makes the nook deeper, in a stripped house from before, unless it was changed', () => {
    const bare = defaultProject(), byId = (l: { id: string }[]) => [...l].sort((m, n) => (m.id < n.id ? -1 : 1)), was = (plan: number) => ({ ...defaultProject(), ...strip(houseAt(plan), plan), plan });
    const old = was(36), at = (q: { things: { id: string; y: number; size: { d: number } }[] }, id: string) => q.things.find((t) => t.id === id)!;
    expect([at(old, 'fridge').y, at(old, 'planned-coffee').y, at(old, 'planned-coffee').size.d]).toEqual([261.875, 231.5, 24]);
    expect(byId(parseProject(json(old)).things)).toEqual(byId(bare.things));
    // A fridge moved by hand stays where it was put, and the wall stays as it was.
    old.things = old.things.map((t) => (t.id === 'fridge' ? { ...t, y: t.y + 1 } : t));
    const kept = parseProject(json(old));
    expect([at(kept, 'fridge').y, at(kept, 'planned-coffee').y, at(kept, 'planned-coffee').size.d]).toEqual([262.875, 231.5, 24]);
  });
  it('opens a house with its range flat against the wall with the range 2.5 in. off it', () => {
    const q = defaultProject(), hole = q.things.find((t) => t.id === 'hood-hole')!;
    q.things = q.things.map((t) => (t.id === PLANNED_RANGE ? { ...t, y: hole.y } : t));
    expect(parseProject(json(q)).things.find((t) => t.id === PLANNED_RANGE)!.y - hole.y).toBe(2.5);
  });
  it('keeps how far a counter hangs over', () => {
    const p = defaultProject('now'), over = { left: 0, right: 3, front: 12, back: 0 };
    p.things.find((t) => t.id === 'base-2')!.over = over;
    expect(parseProject(json(p)).things.find((t) => t.id === 'base-2')!.over).toEqual(over);
  });
  it('shares the whole house, including products of your own but not your photos', () => {
    const p = defaultProject('now');
    p.catalog.push({ ...SEED_OPTIONS[0], id: 'mine', name: 'My floor', textureId: 'private-photo' });
    for (const r of p.rooms) if (onHouseFloor(r)) r.cover.floor = { optionId: 'mine' };
    p.things.find((t) => t.id === 'primary-vanity')!.x += 3;
    p.things = p.things.filter((t) => t.id !== 'hall-mirror');
    const back = open(encodeShare(p, 'Option B'));
    expect(back.name).toBe('Option B');
    expect(back.project.rooms).toEqual(p.rooms);
    expect(back.project.things).toEqual(p.things);
    expect(back.project.walls).toEqual(p.walls);
    // A link from when each room had its own floor opens with one.
    p.rooms.find((r) => r.id === 'hall-bath')!.cover.floor = { optionId: 'floor-champagne-limestone' };
    expect(open(encodeShare(p, 'Option B')).project.rooms).toEqual(back.project.rooms);
    const mine = back.project.catalog.find((o) => o.id === 'mine')!;
    expect(mine.name).toBe('My floor');
    expect(mine.textureId).toBeUndefined();
  });
  it('keeps the link short enough to text and shrugs off junk', () => {
    for (const kind of KINDS) {
      const p = defaultProject(kind), code = encodeShare(p, 'x'), back = open(code).project;
      expect(code.length, kind).toBeLessThan(200);
      expect([back.walls, back.openings, back.rooms, back.things], kind).toEqual([p.walls, p.openings, p.rooms, p.things]);
    }
    expect(decodeShare('not-a-real-code')).toBeNull();
  });

  it('sends a stripped house with something in it, and without what was taken out of it', () => {
    const p = defaultProject();
    p.things = [...p.things.filter((t) => t.id !== 'hall-skylight'), { id: 'my-sofa', category: 'Sofa', optionId: null, x: 100, y: 183, rot: 0, elev: 0, size: { w: 84, d: 36, h: 32 } }];
    p.walls = p.walls.map((w) => (w.id === 'bar' ? { ...w, h: 60 } : w));
    const back = open(encodeShare(p, 'Mine')).project;
    expect([back.walls, back.openings, back.rooms, back.things]).toEqual([p.walls, p.openings, p.rooms, p.things]);
  });
});

describe('a backup', () => {
  it('holds both houses, and comes back the same', () => {
    const project = defaultProject('stripped'), other = defaultProject('now'), textures = { a: { src: 'data:image/png;base64,AA', w: 10, h: 10 } };
    project.rooms[0].notes = 'Keep the beam';
    expect(parseBackup(JSON.stringify({ app: 'window-dresser', house: 'stripped', project, other, textures }))).toEqual(json({ house: 'stripped', project, other, textures }));
  });
  it('from before there were two houses holds one, without its looks, sets and prices', () => {
    const p = defaultProject('now'), old = { ...json(p), sets: [{ id: 's', name: 'Tiki bath' }], combos: [{ id: 'c', name: 'Mine' }], settings: { taxPct: 9.25 }, qtyOverrides: { x: 2 } };
    old.catalog.push({ ...json(ENTRY_CABINET), id: 'mine', store: 'Home Depot', price: 12, unit: 'each', status: 'chosen' } as never);
    const back = parseBackup(JSON.stringify({ project: old, textures: {} }))!;
    expect([back.house, back.other, back.textures]).toEqual([undefined, undefined, {}]);
    expect(Object.keys(back.project).sort()).toEqual(Object.keys(p).sort());
    expect(back.project.catalog.find((o) => o.id === 'mine')).toEqual({ ...json(ENTRY_CABINET), id: 'mine' });
  });
  it('that is something else is turned down', () => {
    for (const bad of ['', 'hello', '{}', '[]', '{"project":{"version":9}}']) expect(parseBackup(bad), bad).toBeNull();
  });
});

describe('starting over', () => {
  it('puts either house back, and keeps products and notes', () => {
    for (const kind of KINDS) {
      const p = defaultProject(kind), fresh = defaultProject(kind);
      p.catalog.push({ ...SEED_OPTIONS[0], id: 'mine' });
      p.openings.pop(); p.things = [];
      Object.assign(p.rooms.find((r) => r.id === 'living')!, { notes: 'Keep the beam', name: 'Den', cover: { floor: { optionId: 'mine' } } });
      const back = startOver(p, kind);
      expect([back.things, back.walls, back.openings, back.plan]).toEqual([fresh.things, fresh.walls, fresh.openings, PLAN]);
      expect(back.rooms).toEqual(fresh.rooms.map((r) => (r.id === 'living' ? { ...r, notes: 'Keep the beam' } : r)));
      expect(back.catalog).toEqual(p.catalog);
    }
    expect(defaultProject().rooms.filter(onHouseFloor).every((r) => r.cover.floor?.optionId === OAK_FLOOR)).toBe(true);
  });
});

it('finds the repeat in a striped pattern', () => {
  const N = 200;
  const g = Float32Array.from({ length: N * N }, (_, i) => ((i % N) % 50 < 20 ? 200 : 60));
  expect(findPeriod(g, N, N)).toBeCloseTo(0.25, 2);
  expect(findPeriod(new Float32Array(N * N).fill(90), N, N)).toBeNull();
});
