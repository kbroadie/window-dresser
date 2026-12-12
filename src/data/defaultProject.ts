import { makeLookup, withCombo } from '../model/budget';
import { RAISED_BAR } from '../model/categories';
import { roomOf } from '../model/things';
import type { Combo, Option, Project, Thing } from '../model/types';
import { defaultHouse, PLAN, PLANNED_BATH, thing } from './house';
import { PHOTO_TILES, sampleId as S } from './samples';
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
 * The kitchen with everything of the old one taken out, for whoever designs the next: every cabinet, cupboard, appliance, the sink and the shelves.
 * The tile behind the old counters is out too. What stays is the counters over the half wall under the old raised bar (cut down so they run straight over it), a pendant, and warm cream walls.
 * The drawings say which wall each of the old appliances stood on.
 */
function kitchenLook(): Combo {
  const h = defaultHouse(), lookup = makeLookup([]), top = S('Countertop', 'Charcoal speckled quartz');
  // The raised bar, the light over the sink and the fan go, with every cabinet and appliance. A pendant hangs from the ceiling fan's box.
  const kept = h.things.filter((t) => roomOf(h, t, lookup) === 'kitchen' && !['bar-top', 'kitchen-spot', 'kitchen-fan'].includes(t.id) && !OLD_FIXTURES.has(t.id) && !CLEARED.has(t.category));
  const corner = CORNER, outer = 257.5, long = 57.5;
  const added: Thing[] = [
    thing(RAISED_BAR, corner, outer, 270, { id: 'counter-over-half-wall', name: 'Counter over the half wall', size: { w: long, d: HALF_WALL, h: 1.5 }, custom: true, elev: COUNTER - 1.5, topId: top }),
    thing(RAISED_BAR, BAR_END + 12, 282, 0, { id: 'counter-over-wall', name: 'Counter over the end of the half wall', size: { w: 24, d: HALF_WALL, h: 1.5 }, custom: true, elev: 34.5, topId: top }),
    thing('Ceiling light', 326.5, 219.25, 0, { id: 'kitchen-pendant', optionId: S('Ceiling light', 'Globe pendant') }),
  ];
  return {
    id: 'new-kitchen', roomId: 'kitchen', name: 'New kitchen', savedAt: '2026-12-08T12:00:00.000Z', extras: [], things: [...kept, ...added], walls: { bar: 34.5, 'bar-end': 34.5 },
    cover: { floor: { optionId: SLAB }, walls: { optionId: S('Wall paint', 'Warm cream') } },
  };
}
/** How high the old counters stood. */
const COUNTER = 36;
/** The half wall under the old bar. */
const HALF_WALL = 4.25;
/** The corner of the old counters. */
const CORNER = 400.5;
/** The kitchen end of the half wall beside the dishwasher. */
const BAR_END = 376.375;
/** The veneer on the end of the half wall, from an earlier plan, which the kitchen no longer has. */
export const KITCHEN_MARK = 'kitchen-veneer-end';
/** What the kitchen is cleared of: every cabinet, cupboard, appliance, the sink and shelves. */
const CLEARED = new Set(['Wall shelf', 'Hanging shelf', 'Cabinets', 'Cupboards', 'Tall cabinet', 'Range', 'Range hood', 'Microwave', 'Refrigerator', 'Dishwasher', 'Kitchen sink', 'Kitchen faucet']);
/** The pieces of the old kitchen by name, so a saved project has them taken out, and the ones that only went with them. */
const OLD_FIXTURES = new Set(['base-1', 'base-2', 'range', 'dishwasher', 'sink', 'kitchen-faucet', 'upper-1', 'upper-2', 'fridge', 'kitchen-hood', 'family-side-cabinets', 'coffee-station', 'coffee-cabinet', 'fridge-cabinet', 'corner-cabinet', 'kitchen-side-lip', 'kitchen-shelf-1', 'kitchen-shelf-3', 'kitchen-hanging-shelf-2', 'kitchen-hanging-shelf-3', 'pantry', 'microwave', 'upper-3', 'upper-corner', KITCHEN_MARK]);

/** The white cabinet with drawers from the entry, kept to place again when decorating. */
export const ENTRY_CABINET: Option = {
  id: 'mine-entry-cabinet', category: 'Cabinets', name: 'White entry cabinet with drawers', store: '', price: 0, unit: 'each', swatch: 'hsl(45, 16%, 95%)', status: 'installed', priceAsOf: '',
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

/** Things from the first plan for the kitchen that the second one takes out, wherever they ended up. */
const GONE = new Set(['kitchen-end-veneer', 'kitchen-stool-1', 'kitchen-stool-2', 'kitchen-stool-3', 'entry-cabinet', 'kitchen-hanging-shelf-1', 'kitchen-end-panel', 'kitchen-shelf-2']);
/** A kitchen that came with a preset for the whole house. It uses some of the same names as the old one, and it stays. */
const ownKitchen = (p: Project) => p.things.some((t) => t.id === 'kitchen-sink-run');
/** The tile that was behind the old counters, with any copies of it. One put up since has a name of its own. */
const isSplash = (t: Thing) => /^kitchen-splash-\d(-2)*$/.test(t.id);
/** A kitchen from an earlier plan: without what the latest adds, or with something it took out. */
export const oldKitchen = (p: Project) => !ownKitchen(p) && p.things.some((t) => OLD_FIXTURES.has(t.id) || GONE.has(t.id));

/**
 * Puts the new kitchen in, unless it is there already.
 * A kitchen from an earlier plan gets the latest. The entry cabinet goes to your products, to place again.
 */
export function withKitchen(p: Project): Project {
  const look = kitchenLook();
  if (oldKitchen(p)) {
    // The cabinets and shelves that reach past the kitchen go too, with any copies earlier updates left behind.
    const ids = new Set(look.things.map((t) => t.id)), ours = (id: string) => { let n = id; while (!ids.has(n) && n.endsWith('-2')) n = n.slice(0, -2); return ids.has(n); };
    const next = withCombo({ ...p, things: p.things.filter((t) => !GONE.has(t.id) && !OLD_FIXTURES.has(t.id) && !isSplash(t) && !ours(t.id)) }, look);
    // The entry cabinet and the tile panels from your photos go with your products, once each.
    const missing = [ENTRY_CABINET, ...PHOTO_TILES].filter((o) => !p.catalog.some((q) => q.id === o.id));
    return missing.length ? { ...next, catalog: [...next.catalog, ...missing.map((o) => structuredClone(o))] } : next;
  }
  // Everything else is yours and stays as you left it, apart from the old tile. Wall cabinets are called cupboards.
  const bare = ownKitchen(p) ? p.things : p.things.filter((t) => !isSplash(t));
  let named = bare.length !== p.things.length;
  const things = bare.map((t) => { const n = t.name && CUPBOARD_NAMES[t.name]; if (!n) return t; named = true; return { ...t, name: n }; });
  return named ? { ...p, things } : p;
}

const CUPBOARD_NAMES: Record<string, string> = { 'Wall cabinet in the corner': 'Cupboard in the corner', 'Cabinet over the coffee station': 'Cupboard over the coffee station', 'Cabinet over the fridge': 'Cupboard over the fridge' };

/** The remodel as it is planned so far: the new kitchen and sealed floors. */
export const withRemodel = (p: Project) => withSlab(withKitchen(p));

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
