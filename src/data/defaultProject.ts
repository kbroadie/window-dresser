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
 * small white mosaic tile behind it, oak shelves hung from the ceiling over the sink, steel appliances and warm cream walls.
 * The half wall under the old raised bar is cut down so the counter runs straight over it, with shallow cabinets under it on the family room side.
 */
function kitchenLook(): Combo {
  const h = defaultHouse(), lookup = makeLookup([]), top = S('Countertop', 'Charcoal speckled quartz'), base = S('Base cabinets', 'Honey veneer slab cabinets, no handles');
  const finish: Record<string, Partial<Thing>> = {
    'Base cabinets': { optionId: base, topId: top },
    'Upper cabinets': { optionId: S('Upper cabinets', 'Honey veneer slab upper cabinets, no handles') },
    'Tall cabinet': { optionId: S('Tall cabinet', 'Honey veneer slab pantry, no handles') },
    'Kitchen faucet': { optionId: S('Kitchen faucet', 'Steel single-lever mixer') },
    'Kitchen sink': { optionId: S('Kitchen sink', 'Steel single-bowl sink') },
    Refrigerator: { optionId: S('Refrigerator', 'Steel fridge') },
    Range: { optionId: S('Range', 'Steel gas range') },
  };
  // The wall cabinets run from 66 to 96 in., all the same. They sit on a shelf, and the hood is built in over the range on the same line.
  // The pantry goes up to them too, and comes out as far as the end of the furnace closet wall beside it. The fridge door lines up with its front.
  const tall: Record<string, Partial<Thing>> = {
    'base-2': { through: true },
    pantry: { size: { w: 26.5, d: PANTRY_DEEP, h: UPPER_TOP }, custom: true },
    fridge: { size: { w: 33, d: PANTRY_DEEP, h: 67 }, custom: true },
    'upper-2': { elev: UPPER_LOW, size: { w: 12.75, d: UPPER_DEEP, h: UPPER_TOP - UPPER_LOW }, custom: true },
    'upper-1': { elev: UPPER_LOW, size: { w: 30, d: UPPER_DEEP, h: UPPER_TOP - UPPER_LOW }, custom: true },
  };
  // The raised bar and the microwave go, the light over the sink makes way for the shelves, and open shelves take the place of the corner cabinet and the one over the counter's end.
  // A pendant hangs from the ceiling fan's box.
  const kept = h.things.filter((t) => roomOf(h, t, lookup) === 'kitchen' && !['bar-top', 'kitchen-spot', 'upper-3', 'upper-corner', 'microwave', 'kitchen-fan'].includes(t.id))
    .map((t) => ({ ...t, ...finish[t.category], ...tall[t.id] }));
  const tile = S('Backsplash', 'White mosaic tile, 1 x 1 in., gray grout'), splash = (n: number, x: number, y: number, rot: number, w: number, up: number) =>
    thing(WALL_AREA, x, y, rot, { id: `kitchen-splash-${n}`, name: 'Backsplash', optionId: tile, size: { w, d: 0.25, h: up - COUNTER }, custom: true, elev: COUNTER }), shelf = S('Wall shelf', 'Floating oak shelf');
  // Floating oak shelves, as in the kitchen the remodel follows. The lowest runs under the wall cabinets, so its front edge is the line along their bottoms, and on along the hall wall to the corner.
  // Two more run beside the cabinets, one level with their tops and one halfway up, under and over the air vent. Those turn the corner and run along the other wall to where it stops.
  // The hanging ones carry straight on from there over the counter, a foot apart, the upper one level with the shelf halfway up.
  const end = 235.5, far = 288, deep = 12, corner = 392.5, from = 366, wall = 184.75, low = UPPER_LOW - BOARD, mid = (UPPER_LOW + UPPER_TOP - BOARD) / 2, high = UPPER_TOP - BOARD;
  const hung = mid - tierGap(30), drop = (ceilingAt(h, corner - deep / 2, (end + far) / 2) ?? 96) - hung;
  const board = (id: string, x: number, y: number, rot: number, w: number, at: number, d = deep) => thing('Wall shelf', x, y, rot, { id, optionId: shelf, size: { w, d, h: BOARD }, custom: true, elev: at });
  const under = 338.25 + 15;
  // On the family room side the counter covers shallow cabinets, with the half wall inside them. A short piece covers the end of the half wall.
  const outer = 264.875, long = 58.75;
  const added: Thing[] = [
    thing('Range hood', 338.25, wall, 0, { id: 'kitchen-hood', optionId: S('Range hood', 'Steel insert built into a cabinet'), size: { w: 30, d: UPPER_DEEP, h: BOARD }, custom: true, elev: low }),
    thing('Base cabinets', corner, outer, 270, { id: 'family-side-cabinets', name: 'Cabinets on the family room side', optionId: base, topId: top, through: true, size: { w: long, d: 5.5 + 13, h: 36 }, custom: true }),
    thing(RAISED_BAR, 380.5, 288.75, 0, { id: 'counter-over-wall', name: 'Counter over the end of the half wall', size: { w: 24, d: 5.5, h: 1.5 }, custom: true, elev: 34.5, topId: top }),
    thing('Hanging shelf', corner, (end + far) / 2, 90, { id: 'kitchen-hanging-shelf', optionId: S('Hanging shelf', 'Oak shelves on black rods, 2 tiers'), size: { w: far - end, d: deep, h: drop }, custom: true }),
    board('kitchen-shelf-1', (under + corner) / 2, wall, 0, corner - under, low, UPPER_DEEP),
    board('kitchen-shelf-2', (from + corner) / 2, wall, 0, corner - from, mid),
    board(KITCHEN_MARK, (from + corner) / 2, wall, 0, corner - from, high),
    board('kitchen-side-shelf-1', corner, (wall + deep + end) / 2, 90, end - wall - deep, mid),
    board('kitchen-side-shelf-2', corner, (wall + deep + end) / 2, 90, end - wall - deep, high),
    thing('Ceiling light', 319, 226, 0, { id: 'kitchen-pendant', optionId: S('Ceiling light', 'Globe pendant') }),
    // Tile fills the wall from the counter up to the line along the bottom of the wall cabinets, and carries on at that height around the corner.
    splash(1, (323.25 + corner) / 2, wall, 0, corner - 323.25, low),
    splash(2, corner, (wall + end) / 2, 90, end - wall, low),
  ];
  return {
    id: 'new-kitchen', roomId: 'kitchen', name: 'New kitchen', savedAt: '2026-12-08T12:00:00.000Z', extras: [], things: [...kept, ...added], walls: { bar: 34.5, 'bar-end': 34.5 },
    cover: { floor: { optionId: SLAB }, walls: { optionId: S('Wall paint', 'Warm cream') } },
  };
}
/** Where the wall cabinets stop, and where the lower shelves are, about as in the kitchen the remodel follows. The upper shelves stay under the air vent. */
const UPPER_LOW = 66, UPPER_TOP = 96, UPPER_DEEP = 12.5, BOARD = 1.25, COUNTER = 36;
/** From the wall behind the pantry to the end of the furnace closet wall beside it. */
const PANTRY_DEEP = 301.5 - 272.75;
/** Only the latest plan for the kitchen has this, the top shelf along the hall wall. */
export const KITCHEN_MARK = 'kitchen-shelf-3';

/** The white cabinet with drawers from the entry, kept to place again when decorating. */
export const ENTRY_CABINET: Option = {
  id: 'mine-entry-cabinet', category: 'Base cabinets', name: 'White entry cabinet with drawers', store: '', price: 0, unit: 'each', swatch: 'hsl(45, 16%, 95%)', status: 'installed', priceAsOf: '',
  sizeIn: { w: 63, h: 36 }, depthIn: 22, notes: 'Was against the north wall of the entry. Taken out for the remodel, to place again.',
};

/** The remodel's floors: every carpet and tile taken up, and the slab under them patched and sealed. */
export const SLAB = S('Floor', 'Sealed concrete slab');

/** Every room inside gets the sealed slab. The patio stays as it is. */
export function withSlab(p: Project): Project {
  if (p.rooms.every((r) => !inside(r) || r.cover.floor?.optionId === SLAB)) return p;
  return { ...p, rooms: p.rooms.map((r) => (inside(r) && r.cover.floor?.optionId !== SLAB ? { ...r, cover: { ...r.cover, floor: { optionId: SLAB } } } : r)) };
}
const inside = (r: Project['rooms'][number]) => r.shape.length > 0 && !r.sky;

const SHELVES = new Set(['kitchen-hanging-shelf', 'kitchen-shelf-1', 'kitchen-shelf-2', KITCHEN_MARK, 'kitchen-side-shelf-1', 'kitchen-side-shelf-2']);
/** Things from the first plan for the kitchen that the second one takes out, wherever they ended up. */
const GONE = new Set(['kitchen-stool-1', 'kitchen-stool-2', 'kitchen-stool-3', 'entry-cabinet']);

/**
 * Puts the new kitchen in, unless it is there already, and keeps its shelves where the plan has them. "As it is now" shows the kitchen before it.
 * A kitchen from an earlier plan gets the latest. The entry cabinet goes to your products, to place again.
 */
export function withKitchen(p: Project): Project {
  const look = kitchenLook();
  if (!p.things.some((t) => t.id === KITCHEN_MARK)) {
    // A backsplash picked by a right click stays.
    const tile = p.things.find((t) => t.id === 'kitchen-splash-1' && t.optionId)?.optionId, next = withCombo({ ...p, things: p.things.filter((t) => !GONE.has(t.id)) }, tile ? { ...look, things: look.things.map((t) => (t.id.startsWith('kitchen-splash') ? { ...t, optionId: tile } : t)) } : look);
    return p.catalog.some((o) => o.id === ENTRY_CABINET.id) ? next : { ...next, catalog: [...next.catalog, structuredClone(ENTRY_CABINET)] };
  }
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
