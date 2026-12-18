import type { Mount, Option, Shape } from './types';

export type CategoryGroup = 'Surfaces' | 'Bath' | 'Kitchen & laundry' | 'Lighting & air' | 'Furniture' | 'Doors & windows' | 'Other';

export interface CategoryDef {
  name: string;
  group: CategoryGroup;
  /**
   * How it shows up in the house: over a surface, standing or hanging somewhere, as a door or window,
   * along the bottom of the walls, or on top of a cabinet. 'none' is a kind the app doesn't draw.
   */
  kind: 'surface' | 'object' | 'opening' | 'trim' | 'top' | 'none';
  shape?: Shape;
  mount?: Mount;
  size?: { w: number; d: number; h: number };
  elev?: number;
  /** How far its back always stands off the wall behind it, in inches. */
  offWall?: number;
}

/** How far something's back always stands off the wall behind it. */
export const offWallOf = (category: string) => categoryDef(category).offWall ?? 0;

export const CATEGORIES: CategoryDef[] = [
  // The height is how far the bottom of the dome is above the ceiling.
  { name: 'Skylight', group: 'Doors & windows', kind: 'object', shape: 'skylight', mount: 'ceiling', size: { w: 22.5, d: 22.5, h: 13 } },
  { name: 'Heat lamp', group: 'Lighting & air', kind: 'object', shape: 'heatLamp', mount: 'ceiling', size: { w: 8, d: 8, h: 2 } },
  // Goes through an outside wall. The size is the panel inside.
  { name: 'Evaporative cooler', group: 'Lighting & air', kind: 'object', shape: 'cooler', mount: 'wall', size: { w: 22, d: 2, h: 15 }, elev: 68 },
  { name: 'Air vent', group: 'Lighting & air', kind: 'object', shape: 'vent', mount: 'wall', size: { w: 11.5, d: 0.6, h: 8 }, elev: 87 },
  { name: 'Tub surround', group: 'Bath', kind: 'object', shape: 'surround', mount: 'wall', size: { w: 60, d: 30, h: 80 }, elev: 16 },
  { name: 'Tub door', group: 'Bath', kind: 'object', shape: 'tubDoor', mount: 'floor', size: { w: 60, d: 2, h: 60 }, elev: 16 },
  { name: 'Tub/shower trim', group: 'Bath', kind: 'object', shape: 'trim', mount: 'wall', size: { w: 8, d: 6, h: 56 }, elev: 24 },
  { name: 'Kitchen faucet', group: 'Kitchen & laundry', kind: 'object', shape: 'faucet', mount: 'top', size: { w: 9, d: 8, h: 14 }, elev: 36 },
  { name: 'Sink faucet', group: 'Bath', kind: 'object', shape: 'faucet', mount: 'top', size: { w: 6, d: 6, h: 7 }, elev: 34 },
  { name: 'Sconces', group: 'Lighting & air', kind: 'object', shape: 'sconce', mount: 'wall', size: { w: 7, d: 8, h: 11 }, elev: 60 },
  { name: 'Mirror', group: 'Bath', kind: 'object', shape: 'mirror', mount: 'wall', size: { w: 24, d: 1.5, h: 24 }, elev: 44 },
  { name: 'Vanity', group: 'Bath', kind: 'object', shape: 'vanity', mount: 'floor', size: { w: 30, d: 18, h: 34 }, elev: 0 },
  { name: 'Toilet paper holder', group: 'Bath', kind: 'object', shape: 'paperHolder', mount: 'wall', size: { w: 6.5, d: 3, h: 6 }, elev: 20 },
  { name: 'Towel bar', group: 'Bath', kind: 'object', shape: 'towelBar', mount: 'wall', size: { w: 18, d: 3, h: 2 }, elev: 44 },
  { name: 'Toilet', group: 'Bath', kind: 'object', shape: 'toilet', mount: 'floor', size: { w: 17, d: 29, h: 30 }, elev: 0 },
  { name: 'Tub', group: 'Bath', kind: 'object', shape: 'tub', mount: 'floor', size: { w: 60, d: 30, h: 16 }, elev: 0 },
  { name: 'Exhaust fan', group: 'Lighting & air', kind: 'object', shape: 'fan', mount: 'ceiling', size: { w: 13, d: 13, h: 2 } },
  { name: 'Range hood', group: 'Kitchen & laundry', kind: 'object', shape: 'hood', mount: 'wall', size: { w: 30, d: 18, h: 20 }, elev: 64 },

  { name: 'Floor', group: 'Surfaces', kind: 'surface' },
  { name: 'Wall paint', group: 'Surfaces', kind: 'surface' },
  { name: 'Accent wallpaper', group: 'Surfaces', kind: 'surface' },
  { name: 'Backsplash', group: 'Surfaces', kind: 'surface' },
  { name: 'Wall tile', group: 'Surfaces', kind: 'surface' },
  { name: 'Ceiling', group: 'Surfaces', kind: 'surface' },
  { name: 'Baseboard & trim', group: 'Surfaces', kind: 'trim' },

  { name: 'Refrigerator', group: 'Kitchen & laundry', kind: 'object', shape: 'fridge', mount: 'floor', size: { w: 30, d: 32, h: 66.375 }, elev: 0 },
  // A range stands 2.5 in. off the wall behind it.
  { name: 'Range', group: 'Kitchen & laundry', kind: 'object', shape: 'range', mount: 'floor', size: { w: 30, d: 27, h: 36 }, elev: 0, offWall: 2.5 },
  { name: 'Dishwasher', group: 'Kitchen & laundry', kind: 'object', shape: 'dishwasher', mount: 'floor', size: { w: 23.875, d: 24.5, h: 33.625 }, elev: 0 },
  { name: 'Microwave', group: 'Kitchen & laundry', kind: 'object', shape: 'microwave', mount: 'wall', size: { w: 30, d: 15, h: 17 }, elev: 55 },
  { name: 'Countertop', group: 'Kitchen & laundry', kind: 'top' },
  { name: 'Cabinets', group: 'Kitchen & laundry', kind: 'object', shape: 'cabinetBase', mount: 'floor', size: { w: 36, d: 24, h: 36 }, elev: 0 },
  { name: 'Cupboards', group: 'Kitchen & laundry', kind: 'object', shape: 'cabinetUpper', mount: 'wall', size: { w: 36, d: 12, h: 30 }, elev: 54 },
  { name: 'Tall cabinet', group: 'Kitchen & laundry', kind: 'object', shape: 'cabinetTall', mount: 'floor', size: { w: 24, d: 24, h: 84 }, elev: 0 },
  { name: 'Kitchen sink', group: 'Kitchen & laundry', kind: 'object', shape: 'sink', mount: 'top', size: { w: 30, d: 21, h: 9 }, elev: 36 },
  { name: 'Washer', group: 'Kitchen & laundry', kind: 'object', shape: 'washer', mount: 'floor', size: { w: 27, d: 30, h: 39 }, elev: 0 },
  { name: 'Dryer', group: 'Kitchen & laundry', kind: 'object', shape: 'dryer', mount: 'floor', size: { w: 27, d: 30, h: 39 }, elev: 0 },

  { name: 'Ceiling fan', group: 'Lighting & air', kind: 'object', shape: 'ceilingFan', mount: 'ceiling', size: { w: 52, d: 52, h: 14 } },
  { name: 'Ceiling light', group: 'Lighting & air', kind: 'object', shape: 'ceilingLight', mount: 'ceiling', size: { w: 16, d: 16, h: 12 } },
  { name: 'Light switch', group: 'Lighting & air', kind: 'object', shape: 'switch', mount: 'wall', size: { w: 2.75, d: 0.3, h: 4.5 }, elev: 45 },
  { name: 'Power outlet', group: 'Lighting & air', kind: 'object', shape: 'outlet', mount: 'wall', size: { w: 2.75, d: 0.3, h: 4.5 }, elev: 10 },

  { name: 'Sofa', group: 'Furniture', kind: 'object', shape: 'sofa', mount: 'floor', size: { w: 84, d: 36, h: 32 }, elev: 0 },
  { name: 'Armchair', group: 'Furniture', kind: 'object', shape: 'armchair', mount: 'floor', size: { w: 32, d: 32, h: 32 }, elev: 0 },
  { name: 'Coffee table', group: 'Furniture', kind: 'object', shape: 'coffeeTable', mount: 'floor', size: { w: 48, d: 24, h: 16 }, elev: 0 },
  { name: 'Dining table', group: 'Furniture', kind: 'object', shape: 'diningTable', mount: 'floor', size: { w: 60, d: 36, h: 30 }, elev: 0 },
  { name: 'Chair', group: 'Furniture', kind: 'object', shape: 'chair', mount: 'floor', size: { w: 19, d: 21, h: 32 }, elev: 0 },
  { name: 'Bed', group: 'Furniture', kind: 'object', shape: 'bed', mount: 'floor', size: { w: 62, d: 84, h: 40 }, elev: 0 },
  { name: 'Nightstand', group: 'Furniture', kind: 'object', shape: 'nightstand', mount: 'floor', size: { w: 20, d: 16, h: 24 }, elev: 0 },
  { name: 'Dresser', group: 'Furniture', kind: 'object', shape: 'dresser', mount: 'floor', size: { w: 60, d: 18, h: 32 }, elev: 0 },
  // Hung on rods from the ceiling. The height is how far the lowest shelf hangs below it.
  { name: 'Hanging shelf', group: 'Kitchen & laundry', kind: 'object', shape: 'hangingShelf', mount: 'ceiling', size: { w: 48, d: 12, h: 40 } },
  { name: 'Wall shelf', group: 'Furniture', kind: 'object', shape: 'wallShelf', mount: 'wall', size: { w: 36, d: 10, h: 7 }, elev: 54 },
  { name: 'Bookcase', group: 'Furniture', kind: 'object', shape: 'bookcase', mount: 'floor', size: { w: 36, d: 12, h: 72 }, elev: 0 },
  { name: 'Desk', group: 'Furniture', kind: 'object', shape: 'desk', mount: 'floor', size: { w: 48, d: 24, h: 30 }, elev: 0 },
  { name: 'TV', group: 'Furniture', kind: 'object', shape: 'tv', mount: 'wall', size: { w: 49, d: 3, h: 28 }, elev: 36 },
  { name: 'Rug', group: 'Furniture', kind: 'object', shape: 'rug', mount: 'floor', size: { w: 96, d: 60, h: 0.4 }, elev: 0 },
  { name: 'Plant', group: 'Furniture', kind: 'object', shape: 'plant', mount: 'floor', size: { w: 22, d: 22, h: 54 }, elev: 0 },
  { name: 'Floor lamp', group: 'Furniture', kind: 'object', shape: 'floorLamp', mount: 'floor', size: { w: 16, d: 16, h: 60 }, elev: 0 },
  { name: 'Table lamp', group: 'Furniture', kind: 'object', shape: 'tableLamp', mount: 'top', size: { w: 13, d: 13, h: 22 }, elev: 30 },
  { name: 'Curtains', group: 'Furniture', kind: 'object', shape: 'curtain', mount: 'wall', size: { w: 72, d: 4, h: 84 }, elev: 0 },
  { name: 'Wall art', group: 'Furniture', kind: 'object', shape: 'art', mount: 'wall', size: { w: 30, d: 1.2, h: 24 }, elev: 48 },

  { name: 'Interior door', group: 'Doors & windows', kind: 'opening' },
  { name: 'Closet door', group: 'Doors & windows', kind: 'opening' },
  { name: 'Window', group: 'Doors & windows', kind: 'opening' },


  { name: 'Other', group: 'Other', kind: 'object', shape: 'box', mount: 'floor', size: { w: 18, d: 18, h: 18 }, elev: 0 },
];

const byName = new Map(CATEGORIES.map((c) => [c.name, c]));
/** Part of a wall with its own finish. Not a kind of product, so it isn't offered in the catalog. */
export const WALL_AREA = 'Wall area';

/** Kinds that have a new name: a cabinet always stands on the floor, and a cupboard hangs on the wall. */
export const RENAMED: Record<string, string> = { 'Base cabinets': 'Cabinets', 'Upper cabinets': 'Cupboards' };
export const renamed = (category: string) => RENAMED[category] ?? category;
/** The raised bar behind a kitchen counter. */
export const RAISED_BAR = 'Raised bar';
/** A hole in a wall for a range hood's duct. It is part of the house, so it isn't offered in the catalog either. */
export const VENT_HOLE = 'Vent hole';
/** What is let into a wall, and stays when everything on the walls and floors comes out: the ends of the ducts, and the switches and outlets. */
export const IN_WALL = new Set([VENT_HOLE, 'Air vent', 'Light switch', 'Power outlet']);
for (const d of [
  { name: WALL_AREA, group: 'Surfaces', kind: 'object', shape: 'panel', mount: 'wall', size: { w: 48, d: 0.25, h: 48 }, elev: 0 },
  { name: RAISED_BAR, group: 'Kitchen & laundry', kind: 'object', shape: 'ledge', mount: 'floor', size: { w: 58, d: 18, h: 1.5 }, elev: 39.5 },
  { name: VENT_HOLE, group: 'Lighting & air', kind: 'object', shape: 'ventHole', mount: 'wall', size: { w: 6, d: 0.3, h: 6 }, elev: 74 },
] satisfies CategoryDef[]) byName.set(d.name, d);

/** A kind there isn't, such as one from an older save, isn't drawn. */
export const categoryDef = (name: string): CategoryDef =>
  byName.get(name) ?? { name, group: 'Other', kind: 'none' };

/** The order things are listed in: surfaces, then fixtures. */
const GROUP_ORDER: CategoryGroup[] = ['Surfaces', 'Bath', 'Kitchen & laundry', 'Lighting & air', 'Furniture', 'Doors & windows', 'Other'];
const SURFACE_ORDER = ['Floor', 'Wall paint', 'Accent wallpaper', 'Wall tile', 'Backsplash', 'Ceiling', 'Baseboard & trim'];
export function categoryRank(name: string): number {
  const d = categoryDef(name);
  const s = SURFACE_ORDER.indexOf(name);
  const i = CATEGORIES.findIndex((c) => c.name === name);
  return GROUP_ORDER.indexOf(d.group) * 1000 + (s >= 0 ? s : i < 0 ? 999 : i);
}

const WALL_COVERINGS = new Set(['Wall paint', 'Accent wallpaper', 'Wall tile', 'Backsplash']);
export const isCovering = (category: string) => category === 'Floor' || category === 'Ceiling' || category === 'Tub surround' || category === WALL_AREA || WALL_COVERINGS.has(category);

/** A tile of any kind, floor tiles included, so it can go on a wall or around a shower too. Planks and carpet aren't tiles. */
export const isTile = (o: Option) => ['Floor', 'Wall tile', 'Backsplash'].includes(o.category) && !!o.sizeIn && o.gen?.kind !== 'grain' && o.gen?.kind !== 'carpet' && !/plank|lvp|laminate|hardwood|engineered|carpet|vinyl sheet/i.test(o.name);
/** True when a product can be picked under a category: its own, or Wall tile for every tile. */
export const pickableAs = (o: Option, category: string) => o.category === category || (category === 'Wall tile' && isTile(o));

/** Can a product of this category stand in for a thing of that one? */
export const fits = (thing: string, category: string) => (thing === WALL_AREA ? WALL_COVERINGS.has(category) : thing === category);
