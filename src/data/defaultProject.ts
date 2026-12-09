import { makeLookup, withCombo } from '../model/budget';
import { RAISED_BAR, WALL_AREA } from '../model/categories';
import { ceilingAt } from '../model/structure';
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
 * The kitchen reimagined, warm and mid-century: walnut slab cabinets with no handles, one counter all at one height in a dark speckled quartz,
 * small white mosaic tile behind it, oak shelves hung from the ceiling over the sink, steel appliances and warm cream walls.
 * The half wall under the old raised bar is cut down so the counter runs straight over it, with shallow cabinets under it on the family room side.
 */
function kitchenLook(): Combo {
  const h = defaultHouse(), lookup = makeLookup([]), top = S('Countertop', 'Charcoal speckled quartz'), base = S('Cabinets', 'Honey veneer slab cabinets, no handles');
  const finish: Record<string, Partial<Thing>> = {
    'Cabinets': { optionId: base, topId: top },
    'Cupboards': { optionId: S('Cupboards', 'Honey veneer slab cupboards, no handles') },
    'Tall cabinet': { optionId: S('Tall cabinet', 'Honey veneer slab pantry, no handles') },
    'Kitchen faucet': { optionId: S('Kitchen faucet', 'Steel single-lever mixer') },
    'Kitchen sink': { optionId: S('Kitchen sink', 'Brushed stainless single-bowl sink') },
    Refrigerator: { optionId: S('Refrigerator', 'Brushed stainless fridge') },
    Range: { optionId: S('Range', 'Brushed stainless gas range, black cooktop') },
    Dishwasher: { optionId: S('Dishwasher', 'Brushed stainless dishwasher') },
  };
  // Every cabinet and appliance is a size it is really sold in, width, depth and height together: cabinets as a home center keeps them on the shelf,
  // 24 in. deep and 34 1/2 in. tall on the floor, 12 in. deep on the wall, and widths in steps of 3 in. There are no fillers: where a run doesn't
  // come out to a whole number of boxes, the gap is left open.
  // The wall cabinets run from 18 in. over the counter up to the height of the hall ceiling, which makes them the stock 30 in. tall. They sit on a shelf.
  // Over the range a 12 in. cabinet starts higher, with a hood under it 30 in. over the burners, as a gas range needs.
  // The range sits against the blind corner cabinet, so the wall from it to the corner is a 30 in. range and a 36 in. cabinet, and over them 30, 12 and 24 in. wall cabinets.
  const tall: Record<string, Partial<Thing>> = {
    // A 36 in. blind corner cabinet, and on the sink side a drawer cabinet, the sink cabinet and the dishwasher, with a 2 in. gap at the corner.
    'base-1': { x: CORNER - 18, size: { w: 36, d: 24, h: 36 }, custom: true },
    'base-2': { y: 282 - 39, through: true, size: { w: 78, d: 24, h: 36 }, custom: true, boxes: [18, 36, 24] },
    range: { x: RANGE, size: { w: 30, d: 27, h: 36 }, custom: true },
    // The house's own fridge, a 33 in. top freezer. The cabinet over it clears it by 2 in.
    fridge: { size: { w: 33, d: 30, h: 67 }, custom: true },
    'upper-2': { x: RANGE + 15 + 6, elev: UPPER_LOW, size: { w: 12, d: UPPER_DEEP, h: UPPER_TOP - UPPER_LOW }, custom: true },
    'upper-1': { x: RANGE, elev: HOOD + HOOD_HIGH, size: { w: 30, d: UPPER_DEEP, h: UPPER_TOP - HOOD - HOOD_HIGH }, custom: true },
  };
  // The raised bar and the microwave go, the light over the sink makes way for the shelves, and open shelves take the place of the corner cabinet and the one over the counter's end.
  // A pendant hangs from the ceiling fan's box.
  const kept = h.things.filter((t) => roomOf(h, t, lookup) === 'kitchen' && !['bar-top', 'kitchen-spot', 'upper-3', 'upper-corner', 'microwave', 'kitchen-fan', 'pantry'].includes(t.id))
    .map((t) => ({ ...t, ...finish[t.category], ...tall[t.id] }));
  const tile = S('Backsplash', 'White mosaic tile, 1 x 1 in., gray grout'), splash = (n: number, x: number, y: number, rot: number, w: number, up: number) =>
    thing(WALL_AREA, x, y, rot, { id: `kitchen-splash-${n}`, name: 'Backsplash', optionId: tile, size: { w, d: 0.25, h: up - COUNTER }, custom: true, elev: COUNTER }), shelf = S('Wall shelf', 'Floating oak shelf');
  // Floating oak shelves, as in the kitchen the remodel follows. The lowest runs under the wall cabinets, so its front edge is the line along their bottoms, and on along the hall wall to the corner.
  // The top one sits on the wall cabinets and runs on to the corner as well. Wall cabinets fill the rest of the wall to the corner, under the air vent.
  // Past the end of the wall on the other side, two more hang from the ceiling over the counter, one halfway up the wall cabinets and one at their tops, to its end. They start at the kitchen face of the wall and reach out past the family room side.
  const end = 228.75, far = 286.25, deep = 12, corner = CORNER, from = RANGE + 15 + 12, wall = 178, low = UPPER_LOW - BOARD, mid = (UPPER_LOW + UPPER_TOP - BOARD) / 2, high = UPPER_TOP;
  const board = (id: string, x: number, y: number, rot: number, w: number, at: number, d = deep) => thing('Wall shelf', x, y, rot, { id, optionId: shelf, size: { w, d, h: BOARD }, custom: true, elev: at });
  const hung = S('Hanging shelf', 'Oak shelf on black rods'), roof = ceilingAt(h, corner + deep / 2, (end + far) / 2) ?? 96;
  // The higher shelf hangs on the lower one's rods, as one two-shelf unit.
  const hang = (n: number, at: number) => thing('Hanging shelf', corner, (end + far) / 2, 270, { id: `kitchen-hanging-shelf-${n}`, optionId: hung, size: { w: far - end, d: deep, h: roof - at }, custom: true, ...(n === 3 ? { on: 'kitchen-hanging-shelf-2' } : {}) });
  // A coffee station where the pantry was: a floor cabinet with a counter, and wall cabinets from wall to wall over it and the fridge. The one over the fridge starts higher, over it.
  const under = RANGE + 15, over = RANGE - 15, coffee = { x: 280, y: 231.25, w: 26.5 }, nook = { y: coffee.y + coffee.w / 2 - 12, w: 24 };
  // On the family room side shallow cabinets fill the space under the counter past the half wall: 30 in. wall cabinets, 12 in. deep, on a toe kick. The counter runs over the half wall, and a short piece covers its end.
  // The coffee station is a stock floor cabinet set out from the wall, so its counter comes out as far as the fridge. It stands beside the fridge, with a gap at the other end.
  // The family room side has a 30 and a 27 in. cabinet, with a gap at the end of the wall.
  const outer = 257.5, long = 57.5, side = { y: outer - (long - 57) / 2, w: 57 };
  const added: Thing[] = [
    thing('Range hood', RANGE, wall, 0, { id: 'kitchen-hood', optionId: S('Range hood', 'Brushed stainless hood under a cabinet'), size: { w: 30, d: 20, h: HOOD_HIGH }, custom: true, elev: HOOD }),
    thing('Cabinets', corner + HALF_WALL, side.y, 270, { id: 'family-side-cabinets', name: 'Cabinets on the family room side', optionId: base, topId: top, through: true, size: { w: side.w, d: OVERHANG, h: COUNTER }, custom: true, boxes: [30, 27], deep: UPPER_DEEP }),
    thing(RAISED_BAR, corner, outer, 270, { id: 'counter-over-half-wall', name: 'Counter over the half wall', size: { w: long, d: HALF_WALL, h: 1.5 }, custom: true, elev: COUNTER - 1.5, topId: top }),
    thing(RAISED_BAR, BAR_END + 12, 282, 0, { id: 'counter-over-wall', name: 'Counter over the end of the half wall', size: { w: 24, d: HALF_WALL, h: 1.5 }, custom: true, elev: 34.5, topId: top }),
    board('kitchen-shelf-1', (under + corner) / 2, wall, 0, corner - under, low, UPPER_DEEP),
    thing('Cupboards', (from + corner) / 2, wall, 0, { id: 'corner-cabinet', name: 'Cupboard in the corner', optionId: S('Cupboards', 'Honey veneer slab cupboards, no handles'), size: { w: corner - from, d: UPPER_DEEP, h: UPPER_TOP - UPPER_LOW }, custom: true, elev: UPPER_LOW }),
    board('kitchen-shelf-3', (over + corner) / 2, wall, 0, corner - over, high, UPPER_DEEP),
    hang(2, mid), hang(3, high),
    thing('Cabinets', coffee.x, nook.y, 270, { id: 'coffee-station', name: 'Coffee station', optionId: base, topId: top, size: { w: nook.w, d: PANTRY_DEEP, h: COUNTER }, custom: true, deep: 24 }),
    thing('Cupboards', coffee.x, nook.y, 270, { id: 'coffee-cabinet', name: 'Cupboard over the coffee station', optionId: S('Cupboards', 'Honey veneer slab cupboards, no handles'), size: { w: nook.w, d: UPPER_DEEP, h: UPPER_TOP - UPPER_LOW }, custom: true, elev: UPPER_LOW }),
    // Over the middle of the fridge, as wide as it is.
    thing('Cupboards', coffee.x, FRIDGE_Y, 270, { id: 'fridge-cabinet', name: 'Cupboard over the fridge', optionId: S('Cupboards', 'Honey veneer slab cupboards, no handles'), size: { w: 33, d: UPPER_DEEP, h: UPPER_TOP - OVER_FRIDGE }, custom: true, elev: OVER_FRIDGE }),
    thing('Ceiling light', 326.5, 219.25, 0, { id: 'kitchen-pendant', optionId: S('Ceiling light', 'Globe pendant') }),
    // Tile fills the wall from the counter up to the line along the bottom of the wall cabinets, and carries on at that height around the corner. Behind the range it goes up to the hood.
    splash(1, (under + corner) / 2, wall, 0, corner - under, low),
    splash(4, (331 + under) / 2, wall, 0, under - 331, HOOD),
    splash(2, corner, (wall + end) / 2, 90, end - wall, low),
    splash(3, coffee.x, coffee.y, 270, coffee.w, UPPER_LOW),
    // The counter along the hall wall has a lip where it meets the wall. The cabinets on the sink side run on over the half wall, so the lip there is a piece of its own, as far as the wall goes.
    thing(RAISED_BAR, corner, (wall + end) / 2, 90, { id: 'kitchen-side-lip', name: 'Counter lip', size: { w: end - wall, d: 0.75, h: 3.5 }, custom: true, elev: COUNTER, topId: top }),
    // The end of the half wall beside the dishwasher, under the counter, is faced in the cabinets' veneer.
    thing(WALL_AREA, BAR_END, 284.125, 90, { id: KITCHEN_MARK, name: 'Veneer end panel', optionId: base, size: { w: HALF_WALL, d: 0.25, h: 34.5 }, custom: true, elev: 0 }),
  ];
  return {
    id: 'new-kitchen', roomId: 'kitchen', name: 'New kitchen', savedAt: '2026-12-08T12:00:00.000Z', extras: [], things: [...kept, ...added], walls: { bar: 34.5, 'bar-end': 34.5 },
    cover: { floor: { optionId: SLAB }, walls: { optionId: S('Wall paint', 'Warm cream') } },
  };
}
/** Where the wall cabinets start, 18 in. over the counter as usual, and where they stop: the height of the hall ceiling, which makes them the usual 30 in. tall. */
const UPPER_LOW = 54, UPPER_TOP = 84, UPPER_DEEP = 12, BOARD = 1.25, COUNTER = 36;
/** From the wall behind the pantry to the end of the furnace closet wall beside it. */
const PANTRY_DEEP = 308.75 - 280;
/** The half wall under the old bar, and how far the counter reaches past its family room side. The cabinets there fill only that. */
const HALF_WALL = 4.25, OVERHANG = 13;
/** The bottom of the hood, 30 in. over the gas burners, and how tall it is. The bottom of the cabinet over the fridge, a stock 15 in. tall, 2 in. over the 67 in. fridge. */
const HOOD = 36 + 30, HOOD_HIGH = 6, OVER_FRIDGE = 69;
/** The middle of the range, against the blind corner cabinet, and the corner it runs to. The middle of the fridge. */
const CORNER = 400.5, RANGE = CORNER - 36 - 15, FRIDGE_Y = 261.25;
/** The kitchen end of the half wall beside the dishwasher. */
const BAR_END = 376.375;
/** Only the latest plan for the kitchen has this, the veneer on the end of the half wall, with every cabinet and appliance a real size and no fillers. */
export const KITCHEN_MARK = 'kitchen-veneer-end';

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
/** A kitchen from an earlier plan: without what the latest adds, or with something it took out. */
export const oldKitchen = (p: Project) => !p.things.some((t) => t.id === KITCHEN_MARK) || p.things.some((t) => GONE.has(t.id));

/**
 * Puts the new kitchen in, unless it is there already, and keeps its shelves where the plan has them. "As it is now" shows the kitchen before it.
 * A kitchen from an earlier plan gets the latest. The entry cabinet goes to your products, to place again.
 */
export function withKitchen(p: Project): Project {
  const look = kitchenLook();
  if (oldKitchen(p)) {
    // A backsplash picked by a right click stays. The cabinets and shelves that reach past the kitchen go too, with any copies earlier updates left behind.
    const ids = new Set(look.things.map((t) => t.id)), ours = (id: string) => { let n = id; while (!ids.has(n) && n.endsWith('-2')) n = n.slice(0, -2); return ids.has(n); };
    const tile = p.things.find((t) => t.id === 'kitchen-splash-1' && t.optionId)?.optionId, next = withCombo({ ...p, things: p.things.filter((t) => !GONE.has(t.id) && !ours(t.id)) }, tile ? { ...look, things: look.things.map((t) => (t.id.startsWith('kitchen-splash') ? { ...t, optionId: tile } : t)) } : look);
    // The entry cabinet and the tile panels from your photos go with your products, once each.
    const missing = [ENTRY_CABINET, ...PHOTO_TILES].filter((o) => !p.catalog.some((q) => q.id === o.id));
    return missing.length ? { ...next, catalog: [...next.catalog, ...missing.map((o) => structuredClone(o))] } : next;
  }
  // Shelves are yours to move and size now, so they stay where you put them. Wall cabinets are called cupboards.
  let named = false;
  const things = p.things.map((t) => { const n = t.name && CUPBOARD_NAMES[t.name]; if (!n) return t; named = true; return { ...t, name: n }; });
  return named ? { ...p, things } : p;
}

const CUPBOARD_NAMES: Record<string, string> = { 'Wall cabinet in the corner': 'Cupboard in the corner', 'Cabinet over the coffee station': 'Cupboard over the coffee station', 'Cabinet over the fridge': 'Cupboard over the fridge' };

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
