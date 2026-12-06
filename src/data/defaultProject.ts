import { makeLookup, withCombo } from '../model/budget';
import { RAISED_BAR, WALL_AREA } from '../model/categories';
import { roomOf } from '../model/things';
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

export const plannedLook = (): Combo => structuredClone({ id: 'look-planned', name: 'Planned', savedAt: '2026-12-02T12:00:00.000Z', ...PLANNED_BATH });

export const KITCHEN_LOOK = 'look-kitchen';

/**
 * The kitchen reimagined, warm and mid-century: walnut slab cabinets with no handles, one counter all at one height in a dark speckled quartz,
 * small white mosaic tile behind it, oak shelves hung from the ceiling over the sink, golden timber boards and warm cream walls.
 * The half wall under the old raised bar is cut down so the counter runs straight over it, with room for stools on the family room side.
 */
export function kitchenLook(): Combo {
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
  const added: Thing[] = [
    thing(RAISED_BAR, 392.5, 264.875, 270, { id: 'counter-over-wall', name: 'Counter over the half wall', size: { w: 58.75, d: 17.5, h: 1.5 }, custom: true, elev: 34.5, leg: { w: 5.5, d: 24 }, topId: top }),
    thing('Hanging shelf', 391, 264, 90, { id: 'kitchen-hanging-shelf', optionId: S('Hanging shelf', 'Oak shelves on black rods, 2 tiers'), size: { w: 48, d: 12, h: 46 }, custom: true }),
    thing('Wall shelf', 392.5, 223.25, 90, { id: 'kitchen-shelf-1', optionId: shelf, size: { w: 24, d: 10, h: 7 }, custom: true, elev: 56 }),
    thing('Wall shelf', 392.5, 223.25, 90, { id: 'kitchen-shelf-2', optionId: shelf, size: { w: 24, d: 10, h: 7 }, custom: true, elev: 70 }),
    thing(WALL_AREA, 356.5, 184.75, 0, { id: 'kitchen-splash-1', name: 'Backsplash', optionId: tile, size: { w: 72, d: 0.25, h: 18 }, custom: true, elev: 36 }),
    thing(WALL_AREA, 392.5, 210.125, 90, { id: 'kitchen-splash-2', name: 'Backsplash', optionId: tile, size: { w: 50.75, d: 0.25, h: 18 }, custom: true, elev: 36 }),
    ...[245, 264, 283].map((y, i) => thing('Chair', 421.5, y, 90, { id: `kitchen-stool-${i + 1}`, optionId: S('Chair', 'Walnut counter stool, black steel frame') })),
  ];
  return {
    id: KITCHEN_LOOK, roomId: 'kitchen', name: 'New kitchen', savedAt: '2026-12-06T12:00:00.000Z', extras: [], things: [...kept, ...added], walls: { bar: 34.5, 'bar-end': 34.5 },
    cover: { floor: { optionId: S('Floor', 'Golden timber boards, 5.5 x 72 in.') }, walls: { optionId: S('Wall paint', 'Warm cream') } },
  };
}

/** Puts the new kitchen in, once. Taking it back out is what "as it is now" is for. */
export function withKitchen(p: Project): Project {
  if (p.combos.some((c) => c.id === KITCHEN_LOOK)) return p;
  const look = kitchenLook();
  return withCombo({ ...p, combos: [...p.combos, look] }, look);
}

/** The house as it is now. Products, saved looks, budgets and notes stay. */
export function asItIs(p: Project): Project {
  const house = defaultHouse(), look = plannedLook();
  const rooms = house.rooms.map((r) => {
    const mine = p.rooms.find((x) => x.id === r.id), next = { ...r };
    if (!mine) return next;
    delete next.budget;
    if (mine.budget !== undefined) next.budget = mine.budget;
    if (mine.notes) next.notes = mine.notes;
    return next;
  });
  return { ...p, ...house, rooms, plan: PLAN, combos: p.combos.some((c) => c.id === look.id) ? p.combos : [...p.combos, look], qtyOverrides: {} };
}

export const defaultProject = (): Project => ({
  version: 2,
  plan: PLAN,
  ...defaultHouse(),
  catalog: structuredClone(SEED_OPTIONS),
  sets: [{ id: 'set-tiki', name: 'Tiki bath' }],
  combos: [plannedLook()],
  settings: { taxPct: 9.25, wastePct: 10, paintCoats: 2 },
  qtyOverrides: {},
});
