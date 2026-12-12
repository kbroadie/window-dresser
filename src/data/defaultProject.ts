import { openingRooms } from '../model/apply';
import { VENT_HOLE } from '../model/categories';
import { makeLookup } from '../model/lookup';
import { blockedBy } from '../model/place';
import { onHouseFloor } from '../model/structure';
import { carry, houseAt, thingsIn } from '../io/carry';
import type { House, HouseKind, Opening, Option, Project, Wall } from '../model/types';
import { defaultHouse, PLAN } from './house';
import { PHOTO_TILES, sampleId } from './samples';
import seed from './seed.json';

/** Products picked out for the house. */
export const SEED_OPTIONS = seed as unknown as Option[];

/** The white cabinet with drawers from the entry, kept to place again when decorating. */
export const ENTRY_CABINET: Option = {
  id: 'mine-entry-cabinet', category: 'Cabinets', name: 'White entry cabinet with drawers', swatch: 'hsl(45, 16%, 95%)',
  sizeIn: { w: 63, h: 36 }, depthIn: 22, notes: 'Stood against the north wall of the entry, to place again.',
};

/** Every product to start with: the ones picked out, the entry cabinet, and the tile panels from your photos. */
export const startingCatalog = (): Option[] => structuredClone([...SEED_OPTIONS, ENTRY_CABINET, ...PHOTO_TILES]);

/** The slab under the carpet and tile, patched and sealed. */
export const SLAB = sampleId('Floor', 'Sealed concrete slab');

/** Through this plan the stripped house had its half walls cut down this low, to carry a counter. Now they are as tall as they are, in both houses. */
const CUT = 21, CUT_TO = 34.5;
/** The half walls as the stripped house had them then: the long one as thick as the wall it carries on from, and the one at its end reaching the middle of it. */
const pony = (w: Wall, beside?: Wall): Wall => {
  if (w.id !== 'bar' && w.id !== 'bar-end') return w;
  const low = { ...w, h: CUT_TO };
  if (!beside) return low;
  const x = beside.a[0];
  return w.id === 'bar' ? { ...low, a: [x, w.a[1]], b: [x, w.b[1]], t: beside.t } : { ...low, b: [x, w.b[1]] };
};
const besideBar = (walls: Wall[]) => walls.find((w) => w.id === 'kitchen-family');

/**
 * The house stripped down to its slab and walls, for whoever designs what comes next. Both tubs are staying, and every other fixture, cabinet, appliance, light, switch and outlet is out,
 * the carpet and tile are up and the doors inside are off, leaving their openings. The walls, the hole for the range hood's duct, windows, skylight, outside doors, ceilings and roof stay.
 * The patio and laundry keep their bare concrete. The drawings say which wall each of the old appliances stood on.
 */
export const strip = (h: House, plan = PLAN): House => ({
  ...h,
  walls: plan > CUT ? h.walls : h.walls.map((w) => pony(w, besideBar(h.walls))),
  openings: h.openings.map((o): Opening => ((o.kind === 'door' || o.kind === 'closet') && insideDoor(h, o) ? { id: o.id, wall: o.wall, kind: 'cased', at: o.at, w: o.w, h: o.h, sill: o.sill } : o)),
  rooms: h.rooms.map((r) => (onHouseFloor(r) ? { ...r, cover: { floor: { optionId: SLAB } } } : r)),
  things: h.things.filter((t) => t.category === 'Skylight' || t.category === 'Tub' || t.category === VENT_HOLE),
});
const insideDoor = (h: House, o: Opening) => openingRooms(h, o).every((id) => { const r = h.rooms.find((x) => x.id === id); return !!r && onHouseFloor(r); });

/** A stripped house saved before its half wall was as thick as the wall it carries on from. Whatever stood against the old one moves out with it. */
function squared(h: House, plan: number): House {
  const measured = houseAt(plan).walls, like = (a: Wall, b?: Wall) => !!b && a.t === b.t && [0, 1].every((i) => a.a[i] === b.a[i] && a.b[i] === b.b[i]), bar = h.walls.find((w) => w.id === 'bar');
  if (!bar || !like(bar, measured.find((w) => w.id === 'bar'))) return h;
  const walls = h.walls.map((w) => (w.h === CUT_TO && like(w, measured.find((m) => m.id === w.id)) ? pony(w, besideBar(h.walls)) : w));
  return { ...h, walls, things: thingsIn(h.things, { ...h, things: [] }, { ...h, walls, things: [] }) };
}

/** Either house, saved when the plan was this old, onto the latest measurements. */
export function upToDate(h: House, plan: number): House {
  // A stripped one had its half walls cut down.
  if (plan > CUT || h.walls.find((w) => w.id === 'bar')?.h !== CUT_TO) return carry(h, plan);
  const now = carry(squared(h, plan), plan, strip);
  return plan < CUT ? withTubs(now) : now;
}

/** Either house the way it starts: stripped, or as it is now. */
export const houseFor = (kind: HouseKind): House => (kind === 'stripped' ? strip(defaultHouse()) : defaultHouse());

/** A stripped house saved while its tubs were still out gets them back, unless something stands there now. */
function withTubs(h: House): House {
  const lookup = makeLookup([]), tubs = defaultHouse().things.filter((t) => t.category === 'Tub' && !h.things.some((x) => x.id === t.id || x.category === 'Tub' && Math.hypot(x.x - t.x, x.y - t.y) < 40));
  const all = { ...h, things: [...h.things, ...tubs] };
  return { ...h, things: [...h.things, ...tubs.filter((t) => !blockedBy(all, t, lookup))] };
}

/** A house as it starts, with your products, and your notes on each room. */
export function startOver(p: Project, kind: HouseKind): Project {
  const house = houseFor(kind);
  return { ...p, ...house, plan: PLAN, rooms: house.rooms.map((r) => { const notes = p.rooms.find((x) => x.id === r.id)?.notes; return notes ? { ...r, notes } : r; }) };
}

export const defaultProject = (kind: HouseKind = 'stripped'): Project => ({ version: 2, plan: PLAN, ...houseFor(kind), catalog: startingCatalog() });
