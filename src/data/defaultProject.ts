import { openingRooms } from '../model/apply';
import { onHouseFloor } from '../model/structure';
import type { House, HouseKind, Opening, Option, Project } from '../model/types';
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

/** The half wall under the old raised bar, cut down to carry a counter. */
const HALF_WALL = 34.5;

/**
 * The house stripped down to its slab and walls, for whoever designs what comes next. Every cabinet, appliance, fixture, light, switch and outlet is out,
 * the carpet and tile are up and the doors inside are off, leaving their openings. The walls, windows, skylight, outside doors, ceilings and roof stay.
 * The patio and laundry keep their bare concrete. The drawings say which wall each of the old appliances stood on.
 */
export const strip = (h: House): House => ({
  ...h,
  walls: h.walls.map((w) => (w.id === 'bar' || w.id === 'bar-end' ? { ...w, h: HALF_WALL } : w)),
  openings: h.openings.map((o): Opening => ((o.kind === 'door' || o.kind === 'closet') && insideDoor(h, o) ? { id: o.id, wall: o.wall, kind: 'cased', at: o.at, w: o.w, h: o.h, sill: o.sill } : o)),
  rooms: h.rooms.map((r) => (onHouseFloor(r) ? { ...r, cover: { floor: { optionId: SLAB } } } : r)),
  things: h.things.filter((t) => t.category === 'Skylight'),
});
const insideDoor = (h: House, o: Opening) => openingRooms(h, o).every((id) => { const r = h.rooms.find((x) => x.id === id); return !!r && onHouseFloor(r); });

/** Either house the way it starts: stripped, or as it is now. */
export const houseFor = (kind: HouseKind): House => (kind === 'stripped' ? strip(defaultHouse()) : defaultHouse());

/** A house as it starts, with your products, and your notes on each room. */
export function startOver(p: Project, kind: HouseKind): Project {
  const house = houseFor(kind);
  return { ...p, ...house, plan: PLAN, rooms: house.rooms.map((r) => { const notes = p.rooms.find((x) => x.id === r.id)?.notes; return notes ? { ...r, notes } : r; }) };
}

export const defaultProject = (kind: HouseKind = 'stripped'): Project => ({ version: 2, plan: PLAN, ...houseFor(kind), catalog: startingCatalog() });
