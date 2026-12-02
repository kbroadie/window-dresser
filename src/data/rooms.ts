import { categoryDef } from '../model/categories';
import { SIDES, type ItemSlot, type ObjectSlot, type Opening, type Room, type RoomType, type Side, type Slot, type SurfaceSlot, type WallRect, type ZoneSlot } from '../model/types';

const SIDE_NAMES: Record<Side, string> = { N: 'North', E: 'East', S: 'South', W: 'West' };

/**
 * The side of the plan that faces north. The bedrooms are drawn at the top and are on the south side of the house,
 * so north is at the bottom. Rooms are stored the way they're drawn, with N for the top, and this only changes what directions are called.
 */
export const NORTH: Side = 'S';

/** The real direction a side of the plan faces. */
export const facing = (s: Side): Side => SIDES[(SIDES.indexOf(s) - SIDES.indexOf(NORTH) + 4) % 4];

/** Only the floor plan talks about compass directions. */
export const wallName = (s: Side) => `${SIDE_NAMES[facing(s)]} wall`;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function surfaces(floorId: string | null = null, wallId: string | null = null): Slot[] {
  const wall = (side: Side): SurfaceSlot => ({
    id: `wall-${side}`, label: 'Wall', category: 'Wall paint', kind: 'surface', surface: side, optionId: wallId,
  });
  return [
    { id: 'floor', label: 'Floor', category: 'Floor', kind: 'surface', surface: 'floor', optionId: floorId, layout: 'half' },
    wall('N'), wall('E'), wall('S'), wall('W'),
    { id: 'ceiling', label: 'Ceiling', category: 'Ceiling', kind: 'surface', surface: 'ceiling', optionId: null },
  ];
}

export function object(category: string, at: Partial<ObjectSlot> & { x: number; y: number }): ObjectSlot {
  const d = categoryDef(category);
  return {
    id: slug(category), label: category, category, kind: 'object', optionId: null,
    shape: d.shape ?? 'box', mount: d.mount ?? 'floor', rot: 0, elev: d.elev ?? 0,
    size: d.size ?? { w: 24, d: 24, h: 36 }, ...at,
  };
}

export const item = (category: string, more: Partial<ItemSlot> = {}): ItemSlot => ({
  id: slug(category), label: category, category, kind: 'item', optionId: null, ...more,
});

export const zone = (category: string, rects: WallRect[], more: Partial<ZoneSlot> = {}): ZoneSlot => ({
  id: slug(category), label: category, category, kind: 'zone', optionId: null, rects, ...more,
});

const door = (wall: Side, x: number, w = 30): Opening => ({ id: `door-${wall}-${x}`, kind: 'door', wall, x, w, h: 80, sill: 0 });
const win = (wall: Side, x: number, w: number, h = 36, sill = 44): Opening => ({ id: `win-${wall}-${x}`, kind: 'window', wall, x, w, h, sill });
const cased = (wall: Side, x: number, w: number): Opening => ({ id: `open-${wall}-${x}`, kind: 'cased', wall, x, w, h: 80, sill: 0 });

const flat = { low: 96, high: 96, rise: 'flat' as const };
const trim = () => [item('Baseboard & trim')];

/** Slots a new room of each type starts with, laid out for its size. */
export function templateSlots(type: RoomType, w: number, d: number): Slot[] {
  const cx = w / 2, cy = d / 2;
  switch (type) {
    case 'bath':
      return [
        ...surfaces(),
        object('Toilet', { x: 18, y: 0 }),
        object('Vanity', { x: 51, y: 0 }),
        object('Sink faucet', { x: 51, y: 3, attachTo: 'vanity' }),
        object('Mirror', { x: 51, y: 0, attachTo: 'vanity' }),
        object('Sconces', { x: 51, y: 0, attachTo: 'vanity', repeat: { count: 2, spacing: 33 }, elev: 56 }),
        object('Exhaust fan', { x: cx, y: cy - 6.5 }),
        ...trim(), item('Interior door'), item('Hardware'),
      ];
    case 'bedroom':
      return [...surfaces(), object('Ceiling fan', { x: cx, y: cy - 26 }), ...trim(), item('Interior door'), item('Closet door'), item('Window'), item('Hardware')];
    case 'kitchen':
      return [
        ...surfaces(),
        zone('Backsplash', [{ wall: 'N', x: 38, y: 36, w: Math.max(24, w - 39), h: 18 }]),
        object('Refrigerator', { x: 19, y: 0 }),
        object('Base cabinets', { x: 38 + (w - 39) / 2, y: 0, size: { w: w - 39, d: 24, h: 36 }, fixedSize: true }),
        object('Upper cabinets', { x: 38 + (w - 39) / 2, y: 0, size: { w: w - 39, d: 12, h: 30 }, fixedSize: true }),
        object('Range', { x: 70, y: 0, attachTo: 'base-cabinets' }),
        object('Range hood', { x: 70, y: 0, attachTo: 'upper-cabinets' }),
        object('Kitchen sink', { x: 112, y: 4, attachTo: 'base-cabinets' }),
        object('Kitchen faucet', { x: 112, y: 1, attachTo: 'base-cabinets' }),
        object('Dishwasher', { x: 141, y: 0, attachTo: 'base-cabinets' }),
        object('Ceiling light', { x: cx, y: cy - 8 }),
        item('Countertop'), item('Microwave'), ...trim(), item('Window'), item('Hardware'),
      ];
    case 'laundry':
      return [...surfaces(), object('Washer', { x: 17, y: 0 }), object('Dryer', { x: 48, y: 0 }), item('Water heater'), ...trim(), item('Interior door')];
    case 'patio':
      return [surfaces()[0], { ...surfaces()[1], label: 'House wall' }, object('Sconces', { x: cx, y: 0, elev: 66 })];
    case 'hall':
      return [...surfaces(), object('Ceiling light', { x: cx, y: cy - 8 }), ...trim()];
    default:
      return [...surfaces(), object('Ceiling light', { x: cx, y: cy - 8 }), ...trim(), item('Window')];
  }
}

const make = (
  id: string, name: string, type: RoomType, map: Room['map'], openings: Opening[], more: Partial<Room> = {},
): Room => {
  const w = more.w ?? map.w, d = more.d ?? map.h;
  return { id, name, type, w, d, ceiling: flat, openings, slots: templateSlots(type, w, d), estimated: true, map, ...more };
};

function primaryBathSlots(): Slot[] {
  return [
    ...surfaces('floor-champagne-limestone', 'paint-reef-green'),
    zone('Accent wallpaper', [{ wall: 'N', x: 0, y: 0, w: 36, h: 96 }], { optionId: 'wallpaper-cassava' }),
    zone('Tub surround', [{ wall: 'N', x: 72, y: 16, w: 60, h: 80 }, { wall: 'E', x: 0, y: 16, w: 30, h: 80 }], { optionId: 'surround-aloha' }),
    item('Surround install', { optionId: 'install-allowance' }),
    object('Toilet', { x: 18, y: 0, optionId: 'toilet-cadet3' }),
    object('Vanity', { x: 54, y: 0, optionId: 'vanity-tcyo-30' }),
    object('Sink faucet', { x: 54, y: 3, attachTo: 'vanity', optionId: 'faucet-homemystique' }),
    object('Mirror', { x: 54, y: 0, attachTo: 'vanity', optionId: 'mirror-adrinfly' }),
    object('Sconces', { x: 54, y: 0, attachTo: 'vanity', elev: 56, repeat: { count: 2, spacing: 32 }, optionId: 'sconce-matrix' }),
    object('Tub', { x: 102, y: 0, locked: true, resolution: 'keep' }),
    object('Tub/shower trim', { x: 118, y: 0, attachTo: 'tub', optionId: 'trim-moen-align' }),
    item('Shower valve', { optionId: 'valve-moen-2520' }),
    object('Tub door', { x: 102, y: 28, attachTo: 'tub', optionId: 'door-esstdg' }),
    object('Exhaust fan', { x: 60, y: 46, optionId: 'fan-broan' }),
    ...trim(), item('Interior door'), item('Hardware'),
  ];
}

function hallBathSlots(): Slot[] {
  return [
    ...surfaces(),
    zone('Tub surround', [
      { wall: 'W', x: 0, y: 16, w: 60, h: 80 }, { wall: 'N', x: 0, y: 16, w: 30, h: 80 }, { wall: 'S', x: 76, y: 16, w: 30, h: 80 },
    ]),
    item('Surround install'),
    object('Tub', { x: 0, y: 30, rot: 270 }),
    object('Tub/shower trim', { x: 0, y: 46, rot: 270, attachTo: 'tub' }),
    item('Shower valve'),
    object('Tub door', { x: 28, y: 30, rot: 270, attachTo: 'tub' }),
    object('Toilet', { x: 47, y: 0 }),
    object('Vanity', { x: 82, y: 0 }),
    object('Sink faucet', { x: 82, y: 3, attachTo: 'vanity' }),
    object('Mirror', { x: 82, y: 0, attachTo: 'vanity' }),
    object('Sconces', { x: 82, y: 0, attachTo: 'vanity', elev: 56, repeat: { count: 2, spacing: 33 } }),
    object('Exhaust fan', { x: 60, y: 24 }),
    ...trim(), item('Interior door'), item('Hardware'),
  ];
}

/** Room sizes are scaled from a 1,400 sq ft plan drawing, except the primary bath. */
export function defaultRooms(): Room[] {
  return [
    make('primary-bath', 'Primary Bath', 'bath', { x: 270, y: 0, w: 106, h: 61 }, [door('S', 90)], {
      w: 132, d: 96, slots: primaryBathSlots(), floorSqFt: 62, budget: 6000,
      notes: 'The wall is drawn as 36 in. toilet zone + 36 in. vanity zone + 60 in. tub. Floor area is set to 62 sq ft by hand.',
    }),
    make('hall-bath', 'Hall Bath', 'bath', { x: 270, y: 61, w: 106, h: 59 }, [door('S', 6, 28)], { d: 60, slots: hallBathSlots() }),
    make('primary-bedroom', 'Primary Bedroom', 'bedroom', { x: 376, y: 0, w: 200, h: 169 }, [win('N', 40, 72), door('W', 130), door('S', 150)]),
    make('bedroom-2', 'Bedroom 2', 'bedroom', { x: 0, y: 0, w: 136, h: 169 }, [win('N', 32, 72), door('E', 128)]),
    make('bedroom-3', 'Bedroom 3', 'bedroom', { x: 160, y: 0, w: 110, h: 120 }, [win('N', 24, 60), door('S', 60)]),
    make('hall', 'Hall', 'hall', { x: 160, y: 120, w: 216, h: 49 }, [cased('S', 130, 40)]),
    make('living', 'Living Room', 'living', { x: 0, y: 169, w: 230, h: 181 }, [win('S', 70, 110, 72, 8), cased('N', 170, 40)]),
    make('kitchen', 'Kitchen', 'kitchen', { x: 230, y: 169, w: 158, h: 181 }, [win('S', 50, 60), cased('E', 40, 60)]),
    make('family', 'Family Room', 'living', { x: 388, y: 204, w: 188, h: 146 }, [cased('E', 40, 72), win('S', 60, 72, 72, 8)]),
    make('laundry', 'Laundry', 'laundry', { x: 576, y: 52, w: 66, h: 70 }, [door('S', 18)]),
    make('patio', 'Patio', 'patio', { x: 576, y: 122, w: 141, h: 228 }, []),
  ];
}
