import type { Mount, Shape, Slot, Unit } from './types';

export type CategoryGroup = 'Surfaces' | 'Bath' | 'Kitchen & laundry' | 'Lighting & air' | 'Doors & windows' | 'Other';

export interface CategoryDef {
  name: string;
  group: CategoryGroup;
  kind: Slot['kind'];
  unit: Unit;
  shape?: Shape;
  mount?: Mount;
  size?: { w: number; d: number; h: number };
  elev?: number;
  /** Words in a product name or URL that suggest this category. First match wins, top to bottom. */
  hints?: RegExp;
}

export const CATEGORIES: CategoryDef[] = [
  { name: 'Tub surround', group: 'Bath', kind: 'zone', unit: 'kit', hints: /tub surround|shower surround|shower wall|surround/ },
  { name: 'Tub door', group: 'Bath', kind: 'object', unit: 'each', shape: 'tubDoor', mount: 'floor', size: { w: 60, d: 2, h: 60 }, elev: 16, hints: /(tub|shower|bathtub).*door/ },
  { name: 'Shower valve', group: 'Bath', kind: 'item', unit: 'each', hints: /rough.?in.*valve|valve.*rough/ },
  { name: 'Tub/shower trim', group: 'Bath', kind: 'object', unit: 'each', shape: 'trim', mount: 'wall', size: { w: 8, d: 6, h: 56 }, elev: 24, hints: /(tub|shower).*(trim|faucet|system)|shower head/ },
  { name: 'Surround install', group: 'Bath', kind: 'item', unit: 'allowance', hints: /panel adhesive|caulk|edge trim/ },
  { name: 'Kitchen faucet', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'faucet', mount: 'wall', size: { w: 9, d: 8, h: 14 }, elev: 36, hints: /kitchen.*faucet|pull.?down.*faucet/ },
  { name: 'Sink faucet', group: 'Bath', kind: 'object', unit: 'each', shape: 'faucet', mount: 'wall', size: { w: 6, d: 6, h: 7 }, elev: 34, hints: /faucet/ },
  { name: 'Sconces', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'sconce', mount: 'wall', size: { w: 7, d: 8, h: 11 }, elev: 60, hints: /sconce|vanity light/ },
  { name: 'Mirror', group: 'Bath', kind: 'object', unit: 'each', shape: 'mirror', mount: 'wall', size: { w: 24, d: 1.5, h: 24 }, elev: 44, hints: /mirror|medicine cabinet/ },
  { name: 'Vanity', group: 'Bath', kind: 'object', unit: 'each', shape: 'vanity', mount: 'floor', size: { w: 30, d: 18, h: 34 }, elev: 0, hints: /vanity|vanities/ },
  { name: 'Toilet', group: 'Bath', kind: 'object', unit: 'each', shape: 'toilet', mount: 'floor', size: { w: 17, d: 29, h: 30 }, elev: 0, hints: /toilet|bidet/ },
  { name: 'Tub', group: 'Bath', kind: 'object', unit: 'each', shape: 'tub', mount: 'floor', size: { w: 60, d: 30, h: 16 }, elev: 0, hints: /bathtub|soaking tub|alcove tub/ },
  { name: 'Exhaust fan', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'fan', mount: 'ceiling', size: { w: 13, d: 13, h: 2 }, hints: /exhaust|ventilation|cfm.*fan/ },
  { name: 'Range hood', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'hood', mount: 'wall', size: { w: 30, d: 18, h: 20 }, elev: 64, hints: /range hood|vent hood/ },

  { name: 'Floor', group: 'Surfaces', kind: 'surface', unit: 'box', hints: /floor|vinyl (tile|plank)|lvt|lvp|laminate|hardwood|terrazzo/ },
  { name: 'Wall paint', group: 'Surfaces', kind: 'surface', unit: 'gallon', hints: /ceiling paint|paint|enamel/ },
  { name: 'Accent wallpaper', group: 'Surfaces', kind: 'zone', unit: 'roll', hints: /wallpaper|peel.*stick|mural|grasscloth/ },
  { name: 'Backsplash', group: 'Surfaces', kind: 'zone', unit: 'box', hints: /backsplash|mosaic/ },
  { name: 'Wall tile', group: 'Surfaces', kind: 'surface', unit: 'box', hints: /tile/ },
  { name: 'Ceiling', group: 'Surfaces', kind: 'surface', unit: 'gallon' },
  { name: 'Baseboard & trim', group: 'Surfaces', kind: 'item', unit: 'linear ft', hints: /baseboard|molding|moulding|casing/ },

  { name: 'Refrigerator', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'fridge', mount: 'floor', size: { w: 36, d: 30, h: 70 }, elev: 0, hints: /refrigerator|fridge/ },
  { name: 'Range', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'range', mount: 'floor', size: { w: 30, d: 27, h: 36 }, elev: 0, hints: /\brange\b|cooktop|stove/ },
  { name: 'Dishwasher', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'dishwasher', mount: 'floor', size: { w: 24, d: 24, h: 34 }, elev: 0, hints: /dishwasher/ },
  { name: 'Microwave', group: 'Kitchen & laundry', kind: 'item', unit: 'each', hints: /microwave/ },
  { name: 'Countertop', group: 'Kitchen & laundry', kind: 'item', unit: 'sq ft', hints: /counter.?top|quartz slab|butcher block/ },
  { name: 'Base cabinets', group: 'Kitchen & laundry', kind: 'object', unit: 'allowance', shape: 'cabinetBase', mount: 'floor', size: { w: 96, d: 24, h: 36 }, elev: 0, hints: /base.*cabinet/ },
  { name: 'Upper cabinets', group: 'Kitchen & laundry', kind: 'object', unit: 'allowance', shape: 'cabinetUpper', mount: 'wall', size: { w: 96, d: 12, h: 30 }, elev: 54, hints: /wall.*cabinet|upper.*cabinet|cabinet/ },
  { name: 'Kitchen sink', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'sink', mount: 'wall', size: { w: 30, d: 18, h: 9 }, elev: 27, hints: /sink/ },
  { name: 'Washer', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'washer', mount: 'floor', size: { w: 27, d: 30, h: 39 }, elev: 0, hints: /washer|washing machine/ },
  { name: 'Dryer', group: 'Kitchen & laundry', kind: 'object', unit: 'each', shape: 'dryer', mount: 'floor', size: { w: 27, d: 30, h: 39 }, elev: 0, hints: /dryer/ },
  { name: 'Water heater', group: 'Kitchen & laundry', kind: 'item', unit: 'each', hints: /water heater/ },

  { name: 'Ceiling fan', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'ceilingFan', mount: 'ceiling', size: { w: 52, d: 52, h: 14 }, hints: /ceiling fan/ },
  { name: 'Ceiling light', group: 'Lighting & air', kind: 'object', unit: 'each', shape: 'ceilingLight', mount: 'ceiling', size: { w: 16, d: 16, h: 12 }, hints: /pendant|chandelier|flush.?mount|ceiling light|recessed/ },
  { name: 'Heating & cooling', group: 'Lighting & air', kind: 'item', unit: 'each', hints: /mini.?split|thermostat|air condition/ },

  { name: 'Interior door', group: 'Doors & windows', kind: 'item', unit: 'each', hints: /interior.*door|slab door|prehung/ },
  { name: 'Closet door', group: 'Doors & windows', kind: 'item', unit: 'each', hints: /closet|bifold|bypass/ },
  { name: 'Window', group: 'Doors & windows', kind: 'item', unit: 'each', hints: /window/ },
  { name: 'Hardware', group: 'Doors & windows', kind: 'item', unit: 'each', hints: /knob|pull|handle|towel|robe hook|hardware/ },

  { name: 'Other', group: 'Other', kind: 'item', unit: 'each' },
];

const byName = new Map(CATEGORIES.map((c) => [c.name, c]));

/** Categories people add themselves behave like "Other": a cost with no drawing. */
export const categoryDef = (name: string): CategoryDef =>
  byName.get(name) ?? { name, group: 'Other', kind: 'item', unit: 'each' };

/** The order things are listed in: surfaces, then fixtures. */
const GROUP_ORDER: CategoryGroup[] = ['Surfaces', 'Bath', 'Kitchen & laundry', 'Lighting & air', 'Doors & windows', 'Other'];
const SURFACE_ORDER = ['Floor', 'Wall paint', 'Accent wallpaper', 'Wall tile', 'Backsplash', 'Ceiling', 'Baseboard & trim'];
export function categoryRank(name: string): number {
  const d = categoryDef(name);
  const s = SURFACE_ORDER.indexOf(name);
  const i = CATEGORIES.findIndex((c) => c.name === name);
  return GROUP_ORDER.indexOf(d.group) * 1000 + (s >= 0 ? s : i < 0 ? 999 : i);
}

const WALL_COVERINGS = new Set(['Wall paint', 'Accent wallpaper', 'Wall tile', 'Backsplash']);
export const isCovering = (category: string) =>
  category === 'Floor' || category === 'Ceiling' || category === 'Tub surround' || WALL_COVERINGS.has(category);

/** Can a product of this category go in this slot? */
export function accepts(slot: Slot, category: string): boolean {
  if (slot.category === category) return true;
  if (slot.kind === 'surface') {
    if (slot.surface === 'floor') return false;
    if (slot.surface === 'ceiling') return category === 'Wall paint' || category === 'Accent wallpaper';
    return WALL_COVERINGS.has(category);
  }
  if (slot.kind === 'zone') return WALL_COVERINGS.has(category) && slot.category !== 'Tub surround';
  return false;
}

export function guessCategory(text: string): string {
  const t = text.toLowerCase();
  return CATEGORIES.find((c) => c.hints?.test(t))?.name ?? 'Other';
}
