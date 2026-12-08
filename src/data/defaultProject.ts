import { makeLookup, withCombo } from '../model/budget';
import { RAISED_BAR, WALL_AREA } from '../model/categories';
import { ceilingAt } from '../model/structure';
import { roomOf, tierGap } from '../model/things';
import type { Combo, Option, Project, Thing } from '../model/types';
import { defaultHouse, PLAN, PLANNED_BATH, thing } from './house';
import { sampleId as S } from './samples';
import seed from './seed.json';

const started = new Set<string>();
export const SEED_OPTIONS: Option[] = (seed as unknown as Omit<Option, 'status'>[]).map((o) => {
  const first = !started.has(o.category);
  started.add(o.category);
  return { ...o, status: first ? 'chosen' : 'considering' };
});

/** The products once planned for the primary bath, as a look. Houses saved from the first measurements still have them. */
export const plannedLook = (): Combo => structuredClone({ id: 'look-planned', name: 'Planned', savedAt: '2026-12-02T12:00:00.000Z', ...PLANNED_BATH });

/**
 * The kitchen reimagined, warm and mid-century: walnut slab cabinets with no handles, one counter all at one height in a dark speckled quartz,
 * small white mosaic tile behind it, oak shelves hung from the ceiling over the sink, golden timber boards and warm cream walls.
 * The half wall under the old raised bar is cut down so the counter runs straight over it, with room for stools on the family room side.
 */
function kitchenLook(): Combo {
  const h = defaultHouse(), lookup = makeLookup([]), top = S('Countertop', 'Charcoal speckled quartz');
  const finish: Record<string, Partial<Thing>> = {
    'Base cabinets': { optionId: S('Base cabinets', 'Walnut slab cabinets, no handles'), topId: top },
    'Upper cabinets': { optionId: S('Upper cabinets', 'Walnut slab upper cabinets, no handles') },
    'Tall cabinet': { optionId: S('Tall cabinet', 'Walnut slab pantry, no handles') },
    'Kitchen faucet': { optionId: S('Kitchen faucet', 'Steel single-lever mixer') },
  };
  // The raised bar goes, the light over the sink makes way for the shelves, and open shelves take the place of the cabinet over the counter's end.
  const kept = h.things.filter((t) => roomOf(h, t, lookup) === 'kitchen' && !['bar-top', 'kitchen-spot', 'upper-3'].includes(t.id)).map((t) => ({ ...t, ...finish[t.category], ...(t.id === 'base-2' ? { through: true } : {}) }));
  const tile = S('Backsplash', 'White mosaic tile, 1 x 1 in., gray grout'), shelf = S('Wall shelf', 'Oak shelf on brass brackets');
  // The open shelves run along the wall to where it stops, and the hanging ones carry straight on from there over the counter, at the same depth and heights.
  const end = 235.5, far = 288, low = 60, deep = 12, drop = (ceilingAt(h, 392.5 - deep / 2, (end + far) / 2) ?? 96) - low, gap = tierGap(drop), board = 7 - 1.25;
  const added: Thing[] = [
    thing(RAISED_BAR, 392.5, 264.875, 270, { id: 'counter-over-wall', name: 'Counter over the half wall', size: { w: 58.75, d: 17.5, h: 1.5 }, custom: true, elev: 34.5, leg: { w: 5.5, d: 24 }, topId: top }),
    thing('Hanging shelf', 392.5, (end + far) / 2, 90, { id: 'kitchen-hanging-shelf', optionId: S('Hanging shelf', 'Oak shelves on black rods, 2 tiers'), size: { w: far - end, d: deep, h: drop }, custom: true }),
    thing('Wall shelf', 392.5, end - 12, 90, { id: 'kitchen-shelf-1', optionId: shelf, size: { w: 24, d: deep, h: 7 }, custom: true, elev: low - board }),
    thing('Wall shelf', 392.5, end - 12, 90, { id: 'kitchen-shelf-2', optionId: shelf, size: { w: 24, d: deep, h: 7 }, custom: true, elev: low + gap - board }),
    thing(WALL_AREA, 356.5, 184.75, 0, { id: 'kitchen-splash-1', name: 'Backsplash', optionId: tile, size: { w: 72, d: 0.25, h: 18 }, custom: true, elev: 36 }),
    thing(WALL_AREA, 392.5, 210.125, 90, { id: 'kitchen-splash-2', name: 'Backsplash', optionId: tile, size: { w: 50.75, d: 0.25, h: 18 }, custom: true, elev: 36 }),
    ...[245, 264, 283].map((y, i) => thing('Chair', 421.5, y, 90, { id: `kitchen-stool-${i + 1}`, optionId: S('Chair', 'Walnut counter stool, black steel frame') })),
  ];
  return {
    id: 'new-kitchen', roomId: 'kitchen', name: 'New kitchen', savedAt: '2026-12-06T12:00:00.000Z', extras: [], things: [...kept, ...added], walls: { bar: 34.5, 'bar-end': 34.5 },
    cover: { floor: { optionId: SLAB }, walls: { optionId: S('Wall paint', 'Warm cream') } },
  };
}

/** The remodel's floors: every carpet and tile taken up, and the slab under them patched and sealed. */
export const SLAB = S('Floor', 'Sealed concrete slab');

/** Every room inside gets the sealed slab. The patio stays as it is. */
export function withSlab(p: Project): Project {
  if (p.rooms.every((r) => !inside(r) || r.cover.floor?.optionId === SLAB)) return p;
  return { ...p, rooms: p.rooms.map((r) => (inside(r) && r.cover.floor?.optionId !== SLAB ? { ...r, cover: { ...r.cover, floor: { optionId: SLAB } } } : r)) };
}
const inside = (r: Project['rooms'][number]) => r.shape.length > 0 && !r.sky;

const SHELVES = new Set(['kitchen-hanging-shelf', 'kitchen-shelf-1', 'kitchen-shelf-2']);

/** Puts the new kitchen in, unless it is there already, and keeps its shelves where the plan has them. "As it is now" shows the kitchen before it. */
export function withKitchen(p: Project): Project {
  const look = kitchenLook();
  if (!p.things.some((t) => t.id === 'counter-over-wall')) return withCombo(p, look);
  const plan = new Map(look.things.filter((t) => SHELVES.has(t.id)).map((t) => [t.id, t]));
  let moved = false;
  const things = p.things.map((t) => { const q = plan.get(t.id); if (!q || JSON.stringify(q) === JSON.stringify(t)) return t; moved = true; return q; });
  return moved ? { ...p, things } : p;
}

/** The remodel as it is planned so far: the new kitchen and sealed floors. */
export const withRemodel = (p: Project) => withSlab(withKitchen(p));

const before = new WeakMap<Project, Project>();
/** The house as it is now, for the same project every time it is asked, so it is only worked out once. */
export function originalOf(p: Project): Project {
  let q = before.get(p);
  if (!q) before.set(p, (q = asItIs(p)));
  return q;
}

/** The house as it is now. Products, saved looks, budgets and notes stay. */
export function asItIs(p: Project): Project {
  const house = defaultHouse();
  const rooms = house.rooms.map((r) => {
    const mine = p.rooms.find((x) => x.id === r.id), next = { ...r };
    if (!mine) return next;
    delete next.budget;
    if (mine.budget !== undefined) next.budget = mine.budget;
    if (mine.notes) next.notes = mine.notes;
    return next;
  });
  return { ...p, ...house, rooms, plan: PLAN, qtyOverrides: {} };
}

export const defaultProject = (): Project => ({
  version: 2,
  plan: PLAN,
  ...defaultHouse(),
  catalog: structuredClone(SEED_OPTIONS),
  sets: [{ id: 'set-tiki', name: 'Tiki bath' }],
  combos: [],
  settings: { taxPct: 9.25, wastePct: 10, paintCoats: 2 },
  qtyOverrides: {},
});
