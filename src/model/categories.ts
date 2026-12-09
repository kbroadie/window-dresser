import type { Mount, Option, Shape, Unit } from './types';

export type CategoryGroup = 'Surfaces' | 'Bath' | 'Kitchen & laundry' | 'Lighting & air' | 'Furniture' | 'Doors & windows' | 'Other';

export interface CategoryDef {
  name: string;
  group: CategoryGroup;
  /**
   * How it shows up in the house: over a surface, standing or hanging somewhere, as a door or window,
   * along the bottom of the walls, or on top of a cabinet. An item only costs money.
   */
  kind: 'surface' | 'object' | 'opening' | 'trim' | 'top' | 'item';
  unit: Unit;
  shape?: Shape;
  mount?: Mount;
  size?: { w: number; d: number; h: number };
  elev?: number;
  /** Words in a product name or URL that suggest this category. First match wins, top to bottom. */
  hints?: RegExp;
}

export const CATEGORIES: CategoryDef[] = [
  // The height is how far the bottom of the dome is above the ceiling.
  { name: 'Skylight', group: 'Doors & windows', kind: 'object', unit: 'each', shape: 'skylight', mount: 'ceiling', size: { w: 22.5, d: 22.5, h: 13 }, hints: /sky ?light/ },
  { name: 'Heat lamp', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'heatLamp', mount: 'ceiling', size: { w: 8, d: 8, h: 2 }, hints: /heat lamp|infrared.*(bulb|light|heater)/ },
  // Goes through an outside wall. The size is the panel inside.
  { name: 'Evaporative cooler', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'cooler', mount: 'wall', size: { w: 22, d: 2, h: 15 }, elev: 68, hints: /evaporative|swamp cooler/ },
  { name: 'Air vent', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'vent', mount: 'wall', size: { w: 11.5, d: 0.6, h: 8 }, elev: 87, hints: /air vent|vent cover|\bregister\b|return (air )?grille/ },
  { name: 'Tub surround', group: 'Bath', kind: 'object', unit: 'kit', shape: 'surround', mount: 'wall', size: { w: 60, d: 30, h: 80 }, elev: 16, hints: /tub surround|shower surround|shower wall|surround/ },
  { name: 'Tub door', group: 'Bath', kind: 'object', unit: 'each', shape: 'tubDoor', mount: 'floor', size: { w: 60, d: 2, h: 60 }, elev: 16, hints: /(tub|shower|bathtub).*door/ },
  { name: 'Shower valve', group: 'Bath', kind: 'item', unit: 'each', hints: /rough.?in.*valve|valve.*rough/ },
  { name: 'Tub/shower trim', group: 'Bath', kind: 'object', unit: 'each', shape: 'trim', mount: 'wall', size: { w: 8, d: 6, h: 56 }, elev: 24, hints: /(tub|shower).*(trim|faucet|system)|shower head/ },
  { name: 'Surround install', group: 'Bath', kind: 'item', unit: 'allowance', hints: /panel adhesive|caulk|edge trim/ },
  { name: 'Kitchen faucet', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'faucet', mount: 'top', size: { w: 9, d: 8, h: 14 }, elev: 36, hints: /kitchen.*faucet|pull.?down.*faucet/ },
  { name: 'Sink faucet', group: 'Bath', kind: 'object', unit: 'each', shape: 'faucet', mount: 'top', size: { w: 6, d: 6, h: 7 }, elev: 34, hints: /faucet/ },
  // Light that is mostly seen where it lands: a strip under a cupboard or along the top of a bookcase, a light over a picture, a can on the floor washing a wall.
  // A strip's height is its thickness. Its light goes down, unless its form says up.
  { name: 'Strip light', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'strip', mount: 'top', size: { w: 36, d: 1.2, h: 0.6 }, elev: 53, hints: /led strip|tape light|strip light|under.?cabinet light|cove light/ },
  { name: 'Picture light', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'pictureLight', mount: 'wall', size: { w: 16, d: 6, h: 5 }, elev: 78, hints: /picture light|art light/ },
  { name: 'Uplight', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'uplight', mount: 'floor', size: { w: 6, d: 6, h: 5 }, elev: 0, hints: /uplight|up light|accent can/ },
  { name: 'Sconces', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'sconce', mount: 'wall', size: { w: 7, d: 8, h: 11 }, elev: 60, hints: /sconce|vanity light/ },
  { name: 'Floor mirror', group: 'Furniture', kind: 'object', unit: 'each', shape: 'mirror', mount: 'wall', size: { w: 30, d: 1.5, h: 66 }, elev: 0, hints: /floor mirror|full.?length mirror|leaning mirror|dressing mirror/ },
  { name: 'Mirror', group: 'Bath', kind: 'object', unit: 'each', shape: 'mirror', mount: 'wall', size: { w: 24, d: 1.5, h: 24 }, elev: 44, hints: /mirror|medicine cabinet/ },
  { name: 'Vanity', group: 'Bath', kind: 'object', unit: 'each', shape: 'vanity', mount: 'floor', size: { w: 30, d: 18, h: 34 }, elev: 0, hints: /vanity|vanities/ },
  { name: 'Toilet paper holder', group: 'Bath', kind: 'object', unit: 'each', shape: 'paperHolder', mount: 'wall', size: { w: 6.5, d: 3, h: 6 }, elev: 20, hints: /(toilet paper|tissue|paper roll).*holder/ },
  { name: 'Towel bar', group: 'Bath', kind: 'object', unit: 'each', shape: 'towelBar', mount: 'wall', size: { w: 18, d: 3, h: 2 }, elev: 44, hints: /towel (bar|rack|rail)/ },
  { name: 'Toilet', group: 'Bath', kind: 'object', unit: 'each', shape: 'toilet', mount: 'floor', size: { w: 17, d: 29, h: 30 }, elev: 0, hints: /toilet|bidet/ },
  { name: 'Tub', group: 'Bath', kind: 'object', unit: 'each', shape: 'tub', mount: 'floor', size: { w: 60, d: 30, h: 16 }, elev: 0, hints: /bathtub|soaking tub|alcove tub/ },
  { name: 'Exhaust fan', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'fan', mount: 'ceiling', size: { w: 13, d: 13, h: 2 }, hints: /exhaust|ventilation|cfm.*fan/ },
  { name: 'Range hood', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'hood', mount: 'wall', size: { w: 30, d: 18, h: 20 }, elev: 64, hints: /range hood|vent hood/ },

  { name: 'Floor', group: 'Surfaces', kind: 'surface', unit: 'box', hints: /floor|vinyl (tile|plank)|lvt|lvp|laminate|hardwood|terrazzo/ },
  { name: 'Wall paint', group: 'Surfaces', kind: 'surface', unit: 'gallon', hints: /ceiling paint|paint|enamel/ },
  { name: 'Accent wallpaper', group: 'Surfaces', kind: 'surface', unit: 'roll', hints: /wallpaper|peel.*stick|mural|grasscloth/ },
  { name: 'Backsplash', group: 'Surfaces', kind: 'surface', unit: 'box', hints: /backsplash|mosaic/ },
  // Panels along the bottom of a wall with a rail along their top, laid over part of a wall from the floor up. The picture is as tall as the paneling.
  { name: 'Wainscoting', group: 'Surfaces', kind: 'surface', unit: 'sq ft', hints: /wainscot|raised panel|beadboard|board and batten/ },
  { name: 'Wall tile', group: 'Surfaces', kind: 'surface', unit: 'box', hints: /tile/ },
  { name: 'Ceiling', group: 'Surfaces', kind: 'surface', unit: 'gallon' },
  { name: 'Baseboard & trim', group: 'Surfaces', kind: 'trim', unit: 'linear ft', hints: /baseboard|molding|moulding|casing/ },

  { name: 'Refrigerator', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'fridge', mount: 'floor', size: { w: 36, d: 30, h: 70 }, elev: 0, hints: /refrigerator|fridge/ },
  { name: 'Range', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'range', mount: 'floor', size: { w: 30, d: 27, h: 36 }, elev: 0, hints: /\brange\b|cooktop|stove/ },
  { name: 'Dishwasher', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'dishwasher', mount: 'floor', size: { w: 24, d: 24, h: 34 }, elev: 0, hints: /dishwasher/ },
  { name: 'Microwave', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'microwave', mount: 'wall', size: { w: 30, d: 15, h: 17 }, elev: 55, hints: /microwave/ },
  { name: 'Countertop', group: 'Kitchen & laundry', kind: 'top', unit: 'sq ft', hints: /counter.?top|quartz slab|butcher block/ },
  { name: 'Cabinets', group: 'Kitchen & laundry', kind: 'object', unit: 'allowance', shape: 'cabinetBase', mount: 'floor', size: { w: 36, d: 24, h: 36 }, elev: 0, hints: /base.*cabinet|floor.*cabinet|blind.*corner.*base|lazy susan/ },
  { name: 'Cupboards', group: 'Kitchen & laundry', kind: 'object', unit: 'allowance', shape: 'cabinetUpper', mount: 'wall', size: { w: 36, d: 12, h: 30 }, elev: 54, hints: /cupboard|wall.*cabinet|upper.*cabinet|cabinet/ },
  { name: 'Tall cabinet', group: 'Kitchen & laundry', kind: 'object', unit: 'allowance', shape: 'cabinetTall', mount: 'floor', size: { w: 24, d: 24, h: 84 }, elev: 0, hints: /pantry|tall.*cabinet/ },
  { name: 'Kitchen sink', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'sink', mount: 'top', size: { w: 30, d: 21, h: 9 }, elev: 36, hints: /sink/ },
  { name: 'Washer', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'washer', mount: 'floor', size: { w: 27, d: 30, h: 39 }, elev: 0, hints: /washer|washing machine/ },
  { name: 'Dryer', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'dryer', mount: 'floor', size: { w: 27, d: 30, h: 39 }, elev: 0, hints: /dryer/ },
  { name: 'Water heater', group: 'Kitchen & laundry', kind: 'item', unit: 'each', hints: /water heater/ },

  { name: 'Ceiling fan', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'ceilingFan', mount: 'ceiling', size: { w: 52, d: 52, h: 14 }, hints: /ceiling fan/ },
  { name: 'Ceiling light', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'ceilingLight', mount: 'ceiling', size: { w: 16, d: 16, h: 12 }, hints: /pendant|chandelier|flush.?mount|ceiling light|recessed/ },
  { name: 'Light switch', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'switch', mount: 'wall', size: { w: 2.75, d: 0.3, h: 4.5 }, elev: 45, hints: /(light|wall|toggle|rocker|decora|3-way|single.?pole).*switch|\bdimmer\b|(wall|switch) ?plate/ },
  { name: 'Power outlet', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'outlet', mount: 'wall', size: { w: 2.75, d: 0.3, h: 4.5 }, elev: 10, hints: /(power|wall|duplex|electrical|usb|tamper|amp).*\boutlet|receptacle|\bgfci\b/ },
  { name: 'Heating & cooling', group: 'Lighting & air', kind: 'item', unit: 'each', hints: /mini.?split|thermostat|air condition/ },

  { name: 'Sofa', group: 'Furniture', kind: 'object', unit: 'each', shape: 'sofa', mount: 'floor', size: { w: 84, d: 36, h: 32 }, elev: 0, hints: /\b(sofa|couch|loveseat|sectional)\b/ },
  { name: 'Armchair', group: 'Furniture', kind: 'object', unit: 'each', shape: 'armchair', mount: 'floor', size: { w: 32, d: 32, h: 32 }, elev: 0, hints: /\b(armchair|lounge chair|accent chair|recliner)\b/ },
  { name: 'Coffee table', group: 'Furniture', kind: 'object', unit: 'each', shape: 'coffeeTable', mount: 'floor', size: { w: 48, d: 24, h: 16 }, elev: 0, hints: /coffee table|end table|side table/ },
  { name: 'Dining table', group: 'Furniture', kind: 'object', unit: 'each', shape: 'diningTable', mount: 'floor', size: { w: 60, d: 36, h: 30 }, elev: 0, hints: /dining.*table/ },
  { name: 'Chair', group: 'Furniture', kind: 'object', unit: 'each', shape: 'chair', mount: 'floor', size: { w: 19, d: 21, h: 32 }, elev: 0, hints: /\b(chair|stool)\b/ },
  { name: 'Bed', group: 'Furniture', kind: 'object', unit: 'each', shape: 'bed', mount: 'floor', size: { w: 62, d: 84, h: 40 }, elev: 0, hints: /\b(bed frame|headboard|platform bed|mattress)\b/ },
  { name: 'Nightstand', group: 'Furniture', kind: 'object', unit: 'each', shape: 'nightstand', mount: 'floor', size: { w: 20, d: 16, h: 24 }, elev: 0, hints: /nightstand|bedside/ },
  { name: 'Dresser', group: 'Furniture', kind: 'object', unit: 'each', shape: 'dresser', mount: 'floor', size: { w: 60, d: 18, h: 32 }, elev: 0, hints: /dresser|credenza|sideboard|buffet/ },
  // Hung on rods from the ceiling. The height is how far the lowest shelf hangs below it.
  { name: 'Hanging shelf', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'hangingShelf', mount: 'ceiling', size: { w: 48, d: 12, h: 40 }, hints: /(ceiling|hanging|suspended).{0,12}shel/ },
  { name: 'Wall shelf', group: 'Furniture', kind: 'object', unit: 'each', shape: 'wallShelf', mount: 'wall', size: { w: 36, d: 10, h: 7 }, elev: 54, hints: /wall shel|floating shel|shelf bracket/ },
  { name: 'Bookcase', group: 'Furniture', kind: 'object', unit: 'each', shape: 'bookcase', mount: 'floor', size: { w: 36, d: 12, h: 72 }, elev: 0, hints: /bookcase|bookshelf|shelving/ },
  { name: 'Desk', group: 'Furniture', kind: 'object', unit: 'each', shape: 'desk', mount: 'floor', size: { w: 48, d: 24, h: 30 }, elev: 0, hints: /\bdesk\b/ },
  { name: 'TV', group: 'Furniture', kind: 'object', unit: 'each', shape: 'tv', mount: 'wall', size: { w: 49, d: 3, h: 28 }, elev: 36, hints: /\b(tv|television)\b/ },
  { name: 'Speaker', group: 'Furniture', kind: 'object', unit: 'each', shape: 'speaker', mount: 'floor', size: { w: 10, d: 12, h: 40 }, elev: 0, hints: /speaker|loudspeaker/ },
  // Open units for a walk-in closet: rails of clothes, shelves of shoes, or shelves of bags and sweaters, each with a light under its top.
  { name: 'Closet system', group: 'Furniture', kind: 'object', unit: 'each', shape: 'closet', mount: 'floor', size: { w: 36, d: 24, h: 84 }, elev: 0, hints: /closet (system|organizer|unit)|wardrobe|clothes rail|shoe (rack|shel)/ },
  { name: 'Ottoman', group: 'Furniture', kind: 'object', unit: 'each', shape: 'ottoman', mount: 'floor', size: { w: 36, d: 24, h: 17 }, elev: 0, hints: /ottoman|pouf|footstool|vanity stool/ },
  { name: 'Bar cart', group: 'Furniture', kind: 'object', unit: 'each', shape: 'barCart', mount: 'floor', size: { w: 30, d: 17, h: 32 }, elev: 0, hints: /bar cart|drinks trolley|bar trolley/ },
  // Hangs from the ceiling. The height is how far it hangs below it.
  { name: 'Hanging plant', group: 'Furniture', kind: 'object', unit: 'each', shape: 'plant', mount: 'ceiling', size: { w: 16, d: 16, h: 36 }, hints: /hanging (plant|fern|pothos|basket)|trailing plant/ },
  { name: 'Rug', group: 'Furniture', kind: 'object', unit: 'each', shape: 'rug', mount: 'floor', size: { w: 96, d: 60, h: 0.4 }, elev: 0, hints: /\brug\b/ },
  { name: 'Plant', group: 'Furniture', kind: 'object', unit: 'each', shape: 'plant', mount: 'floor', size: { w: 22, d: 22, h: 54 }, elev: 0, hints: /\bplant\b|planter/ },
  { name: 'Floor lamp', group: 'Furniture', kind: 'object', unit: 'each', shape: 'floorLamp', mount: 'floor', size: { w: 16, d: 16, h: 60 }, elev: 0, hints: /floor lamp/ },
  { name: 'Table lamp', group: 'Furniture', kind: 'object', unit: 'each', shape: 'tableLamp', mount: 'top', size: { w: 13, d: 13, h: 22 }, elev: 30, hints: /table lamp/ },
  { name: 'Curtains', group: 'Furniture', kind: 'object', unit: 'each', shape: 'curtain', mount: 'wall', size: { w: 72, d: 4, h: 84 }, elev: 0, hints: /curtain|drape/ },
  { name: 'Wall art', group: 'Furniture', kind: 'object', unit: 'each', shape: 'art', mount: 'wall', size: { w: 30, d: 1.2, h: 24 }, elev: 48, hints: /wall art|framed|canvas print/ },

  { name: 'Interior door', group: 'Doors & windows', kind: 'opening', unit: 'each', hints: /interior.*door|slab door|prehung/ },
  { name: 'Closet door', group: 'Doors & windows', kind: 'opening', unit: 'each', hints: /closet|bifold|bypass/ },
  { name: 'Window', group: 'Doors & windows', kind: 'opening', unit: 'each', hints: /window/ },
  { name: 'Hardware', group: 'Doors & windows', kind: 'item', unit: 'each', hints: /knob|pull|handle|towel|robe hook|hardware/ },

  { name: 'Decor', group: 'Furniture', kind: 'object', unit: 'each', shape: 'box', mount: 'top', size: { w: 8, d: 8, h: 10 }, elev: 30, hints: /\b(vase|candle|clock|figurine|sculpture|bowl|basket)\b/ },

  { name: 'Other', group: 'Other', kind: 'object', unit: 'each', shape: 'box', mount: 'floor', size: { w: 18, d: 18, h: 18 }, elev: 0 },
];

const byName = new Map(CATEGORIES.map((c) => [c.name, c]));
/** Part of a wall with its own finish. Not a kind of product, so it isn't offered in the catalog. */
export const WALL_AREA = 'Wall area';

/** Kinds that have a new name: a cabinet always stands on the floor, and a cupboard hangs on the wall. */
export const RENAMED: Record<string, string> = { 'Base cabinets': 'Cabinets', 'Upper cabinets': 'Cupboards' };
export const renamed = (category: string) => RENAMED[category] ?? category;
/** The raised bar behind a kitchen counter. */
export const RAISED_BAR = 'Raised bar';
for (const d of [
  { name: WALL_AREA, group: 'Surfaces', kind: 'object', unit: 'each', shape: 'panel', mount: 'wall', size: { w: 48, d: 0.25, h: 48 }, elev: 0 },
  { name: RAISED_BAR, group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'ledge', mount: 'floor', size: { w: 58, d: 18, h: 1.5 }, elev: 39.5 },
] satisfies CategoryDef[]) byName.set(d.name, d);

/** Categories people add themselves behave like "Other": a cost with no drawing. */
export const categoryDef = (name: string): CategoryDef =>
  byName.get(name) ?? { name, group: 'Other', kind: 'item', unit: 'each' };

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

/** Can a product of this category go on this kind of surface? */
export const covers = (surface: 'floor' | 'ceiling' | 'wall', category: string) =>
  surface === 'floor' ? category === 'Floor' : surface === 'ceiling' ? category === 'Ceiling' || category === 'Wall paint' || category === 'Accent wallpaper' : WALL_COVERINGS.has(category);

/** Can a product of this category stand in for a thing of that one? */
/** A tile of any kind, floor tiles included, so it can go on a wall or around a shower too. Planks and carpet aren't tiles. */
export const isTile = (o: Option) => ['Floor', 'Wall tile', 'Backsplash'].includes(o.category) && !!o.sizeIn && o.gen?.kind !== 'grain' && o.gen?.kind !== 'carpet' && !/plank|lvp|laminate|hardwood|engineered|carpet|vinyl sheet/i.test(o.name);
/** True when a product can be picked under a category: its own, or Wall tile for every tile. */
export const pickableAs = (o: Option, category: string) => o.category === category || (category === 'Wall tile' && isTile(o));

export const fits = (thing: string, category: string) => (thing === WALL_AREA ? WALL_COVERINGS.has(category) : thing === category);

export function guessCategory(text: string): string {
  const t = text.toLowerCase();
  return CATEGORIES.find((c) => c.hints?.test(t))?.name ?? 'Other';
}
