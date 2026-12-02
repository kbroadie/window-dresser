import { categoryDef, RAISED_BAR, WALL_AREA } from '../model/categories';
import type { House, NowFloor, Opening, OpeningKind, Pt, Room, RoomType, Thing, Wall } from '../model/types';

/**
 * The starting house, measured from photos with the block courses as a ruler. Give or take a few inches, so measure before ordering.
 * x is inches from the outside of one end wall and y is inches from the outside of the back wall, down the plan as drawn.
 */

/** The bedrooms are drawn at the top and are on the south side, so north is down. This is how far clockwise north is from up. */
export const NORTH = 180;

const wall = (id: string, x0: number, y0: number, x1: number, y1: number, t = 5, h?: number): Wall =>
  ({ id, a: [x0, y0], b: [x1, y1], t, ...(h ? { h } : {}) });

const YARD = 82;

const WALLS: Wall[] = [
  wall('back', 3, 3, 551, 3, 6), wall('end', 3, 3, 3, 354, 6), wall('patio-side', 551, 3, 551, 354, 6), wall('front', -17, 354, 551, 354, 6),
  // Between the bedrooms
  wall('closet-1', 141, 3, 141, 139.5), wall('closet-2', 172, 3, 172, 139.5), wall('closet-3', 141, 72, 172, 72), wall('closet-4', 141, 139.5, 172, 139.5),
  wall('hall-end', 168, 139.5, 168, 180), wall('hall-back', 172, 133.5, 430, 133.5),
  wall('bath-1', 284, 3, 284, 133.5), wall('bath-2', 284, 68.5, 395, 68.5), wall('bath-3', 395, 3, 395, 133.5),
  wall('hall-west', 430, 133.5, 430, 210), wall('closet-5', 430, 180, 551, 180), wall('closet-6', 465, 180, 465, 210), wall('family-back', 430, 210, 551, 210),
  // Living room and kitchen
  wall('living-back', 3, 180, 274, 180, 6), wall('kitchen-hall', 274, 180, 390, 180, 6), wall('kitchen-living', 274, 180, 274, 278, 6), wall('kitchen-entry', 274, 278, 333, 278, 6),
  wall('furnace-1', 317, 180, 317, 198, 4), wall('furnace-2', 296, 198, 317, 198, 4), wall('furnace-3', 296, 198, 296, 211, 4), wall('furnace-4', 274, 211, 296, 211, 4),
  wall('kitchen-family', 390, 180, 390, 230), wall('bar', 390, 230, 390, 288, 5, 42), wall('passage', 390, 210, 430, 210),
  // Patio, laundry and garage
  wall('patio-front', 551, 354, 698, 354, 6, YARD), wall('yard-1', 554, 30, 698, 30, 4, YARD), wall('laundry-1', 554, 90, 624, 90, 4, YARD), wall('laundry-2', 624, 30, 624, 90, 4, YARD),
  wall('garage-1', 698, 30, 698, 354, 4, YARD), wall('garage-2', 936, 30, 936, 354, 4, YARD), wall('garage-3', 698, 30, 936, 30, 4, YARD), wall('garage-4', 698, 354, 936, 354, 6, YARD), wall('storage', 698, 105, 936, 105, 4, YARD),
];

const open = (id: string, on: string, kind: OpeningKind, at: number, to: number, h: number, more: Partial<Opening> = {}): Opening =>
  ({ id, wall: on, kind, at, w: to - at, h, sill: 0, ...more });

/** Windows between the posts along the top of the front wall, up to the roof beam. */
const high = [[123, 217], [221, 289], [293, 328], [332, 401], [405, 475], [479, 546]]
  .map(([a, b], i) => open(`high-${i + 1}`, 'front', 'window', a, b, 10, { sill: 82, sloped: true }));

const OPENINGS: Opening[] = [
  open('end-window', 'back', 'window', 67, 135, 47.5, { sill: 31.5 }),
  open('back-slider', 'back', 'slider', 200, 268, 78.5),
  open('bath-back-door', 'back', 'door', 357, 387, 78.5, { hinge: 'lo', swing: '-' }),
  open('primary-window', 'back', 'window', 402, 494, 47.5, { sill: 31.5 }),
  open('front-window-1', 'front', 'window', 123, 217, 73, { sill: 5, rail: 24 }),
  open('front-window-2', 'front', 'window', 222, 267, 73, { sill: 5, rail: 24 }),
  open('sidelight', 'front', 'window', 273, 289, 73, { sill: 5 }),
  open('front-door', 'front', 'door', 291, 327, 80, { hinge: 'hi', swing: '-' }),
  ...high,
  open('patio-slider', 'patio-side', 'slider', 252, 348, 78.5),
  open('bedroom-2-door', 'hall-end', 'door', 143, 172, 80, { hinge: 'hi', swing: '-' }),
  open('bedroom-3-door', 'hall-back', 'door', 180, 210, 80, { hinge: 'lo', swing: '-' }),
  open('hall-bath-door', 'hall-back', 'door', 312, 340, 80, { hinge: 'hi', swing: '-' }),
  open('primary-bath-door', 'bath-3', 'door', 10, 38, 80, { hinge: 'lo', swing: '+' }),
  open('primary-door', 'hall-west', 'door', 144, 176, 80, { hinge: 'hi', swing: '+' }),
  open('closet-2-door', 'closet-1', 'closet', 11, 66, 80, { swing: '-' }),
  open('closet-3-door', 'closet-2', 'closet', 77, 127, 80, { swing: '+' }),
  open('furnace-door', 'kitchen-hall', 'closet', 279, 313, 80, { swing: '-' }),
  open('linen-door', 'hall-west', 'closet', 184, 206, 80, { swing: '-' }),
  open('primary-closet-door', 'closet-5', 'closet', 469, 546, 80, { swing: '-' }),
  open('hall-opening', 'living-back', 'cased', 238, 271, 84),
  open('passage-opening', 'passage', 'cased', 392.5, 427.5, 84),
  open('laundry-door', 'laundry-2', 'door', 36, 66, 76, { hinge: 'lo', swing: '+' }),
  open('yard-opening', 'yard-1', 'cased', 646, 676, 76),
  open('storage-door', 'garage-1', 'door', 38, 66, 76, { hinge: 'hi', swing: '-' }),
  open('garage-side-door', 'garage-1', 'door', 181, 212, 76, { hinge: 'lo', swing: '+' }),
  open('garage-door', 'garage-4', 'garage', 732, 919, 71, { swing: '+' }),
];

const room = (id: string, name: string, type: RoomType, now: NowFloor, shape: Pt[], more: Partial<Room> = {}): Room =>
  ({ id, name, type, now, shape, cover: {}, extras: [], ...more });

const ROOMS: Room[] = [
  room('living', 'Living Room', 'living', 'carpet', [[3, 180], [274, 180], [274, 281], [237, 281], [237, 354], [3, 354]]),
  room('kitchen', 'Kitchen', 'kitchen', 'tile', [[274, 211], [296, 211], [296, 198], [317, 198], [317, 180], [390, 180], [390, 278], [274, 278]]),
  room('entry', 'Entry', 'hall', 'tile', [[237, 281], [274, 281], [274, 278], [390, 278], [390, 180], [465, 180], [465, 210], [430, 210], [430, 354], [237, 354]]),
  room('family', 'Family Room', 'living', 'carpet', [[430, 210], [551, 210], [551, 354], [430, 354]]),
  room('hall', 'Hall', 'hall', 'carpet', [[172, 133.5], [430, 133.5], [430, 180], [317, 180], [317, 198], [296, 198], [296, 211], [274, 211], [274, 180], [168, 180], [168, 139.5], [172, 139.5]]),
  room('primary-bedroom', 'Primary Bedroom', 'bedroom', 'carpet', [[395, 3], [551, 3], [551, 210], [465, 210], [465, 180], [430, 180], [430, 133.5], [395, 133.5]]),
  room('primary-bath', 'Primary Bath', 'bath', 'vinyl', [[284, 3], [395, 3], [395, 68.5], [284, 68.5]], {
    budget: 6000, cover: { floor: { optionId: 'floor-champagne-limestone', layout: 'half' }, walls: { optionId: 'paint-reef-green' } },
    extras: [{ optionId: 'install-allowance' }, { optionId: 'valve-moen-2520' }],
  }),
  room('hall-bath', 'Hall Bath', 'bath', 'vinyl', [[284, 68.5], [395, 68.5], [395, 133.5], [284, 133.5]]),
  room('bedroom-2', 'Bedroom 2', 'bedroom', 'carpet', [[3, 3], [172, 3], [172, 72], [141, 72], [141, 139.5], [168, 139.5], [168, 180], [3, 180]]),
  room('bedroom-3', 'Bedroom 3', 'bedroom', 'carpet', [[172, 3], [284, 3], [284, 133.5], [172, 133.5], [172, 139.5], [141, 139.5], [141, 72], [172, 72]]),
  room('laundry', 'Laundry', 'laundry', 'concrete', [[551, 30], [624, 30], [624, 90], [551, 90]]),
  room('patio', 'Patio', 'patio', 'concrete', [[624, 30], [698, 30], [698, 354], [551, 354], [551, 90], [624, 90]], { sky: true }),
  room('outside', 'Outside', 'outside', 'concrete', []),
];

/** Something in its usual size and height, unless told otherwise. */
export function thing(category: string, x: number, y: number, rot = 0, more: Partial<Thing> = {}): Thing {
  const d = categoryDef(category);
  return { id: category.toLowerCase().replace(/[^a-z0-9]+/g, '-'), category, optionId: null, x, y, rot, elev: d.elev ?? 0, size: { ...(d.size ?? { w: 18, d: 18, h: 18 }) }, ...more };
}

const cut = (w: number, d: number, h: number): Partial<Thing> => ({ size: { w, d, h }, custom: true });

const light = (room: string, x: number, y: number) => thing('Ceiling light', x, y - 8, 0, { id: `${room}-light` });

const THINGS: Thing[] = [
  // Primary bath
  thing('Tub', 286.5, 36, 270, { id: 'primary-tub', locked: true }),
  thing('Tub surround', 286.5, 36, 270, { id: 'primary-surround', on: 'primary-tub', optionId: 'surround-aloha', size: { w: 60, d: 30, h: 80 } }),
  thing('Tub/shower trim', 302, 66, 180, { id: 'primary-trim', on: 'primary-tub', optionId: 'trim-moen-align' }),
  thing('Tub door', 314.5, 36, 270, { id: 'primary-tub-door', on: 'primary-tub', optionId: 'door-esstdg' }),
  thing(WALL_AREA, 339, 66, 180, { id: 'primary-accent', optionId: 'wallpaper-cassava', size: { w: 42, d: 0.25, h: 120 }, custom: true }),
  thing('Toilet', 339, 66, 180, { id: 'primary-toilet', optionId: 'toilet-cadet3' }),
  thing('Vanity', 377, 66, 180, { id: 'primary-vanity', optionId: 'vanity-tcyo-30' }),
  thing('Sink faucet', 377, 63, 180, { id: 'primary-faucet', on: 'primary-vanity', optionId: 'faucet-homemystique' }),
  thing('Mirror', 377, 66, 180, { id: 'primary-mirror', on: 'primary-vanity', elev: 43, optionId: 'mirror-adrinfly' }),
  thing('Sconces', 377, 66, 180, { id: 'primary-sconces', on: 'primary-vanity', elev: 70, repeat: { count: 2, spacing: 15 }, optionId: 'sconce-matrix' }),
  thing('Exhaust fan', 339, 25, 0, { id: 'primary-fan', optionId: 'fan-broan' }),
  // Hall bath
  thing('Tub', 392.5, 101, 90, { id: 'hall-tub' }),
  thing('Tub surround', 392.5, 101, 90, { id: 'hall-surround', on: 'hall-tub', size: { w: 60, d: 30, h: 80 } }),
  thing('Tub/shower trim', 377, 71, 0, { id: 'hall-trim', on: 'hall-tub' }),
  thing('Toilet', 286.5, 88, 270, { id: 'hall-toilet' }),
  thing('Vanity', 286.5, 118, 270, { id: 'hall-vanity', size: { w: 24, d: 19, h: 33 } }),
  thing('Sink faucet', 289.5, 118, 270, { id: 'hall-faucet', on: 'hall-vanity', elev: 33 }),
  thing('Mirror', 286.5, 118, 270, { id: 'hall-mirror', on: 'hall-vanity', size: { w: 20, d: 1.5, h: 26 } }),
  thing('Sconces', 286.5, 118, 270, { id: 'hall-sconce', on: 'hall-vanity', elev: 73 }),
  thing('Exhaust fan', 339, 95, 0, { id: 'hall-fan' }),
  // Kitchen
  thing('Range', 334, 183, 0, { id: 'range', size: { w: 30, d: 26, h: 36 } }),
  thing('Range hood', 334, 183, 0, { id: 'hood', size: { w: 30, d: 18, h: 8 }, elev: 62 }),
  thing('Base cabinets', 368.25, 183, 0, { id: 'base-1', ...cut(38.5, 25, 36) }),
  thing('Base cabinets', 387.5, 248, 90, { id: 'base-2', ...cut(80, 25, 36) }),
  thing('Kitchen sink', 385.5, 243.5, 90, { id: 'sink', on: 'base-2' }),
  thing('Kitchen faucet', 387, 243.5, 90, { id: 'kitchen-faucet', on: 'base-2' }),
  thing('Upper cabinets', 334, 183, 0, { id: 'upper-1', ...cut(30, 12, 14), elev: 70 }),
  thing('Upper cabinets', 362.25, 183, 0, { id: 'upper-2', ...cut(26.5, 12, 30) }),
  thing('Upper cabinets', 387.5, 206.5, 90, { id: 'upper-3', ...cut(47, 12, 30) }),
  thing(RAISED_BAR, 388, 259, 270, { id: 'bar-top', ...cut(58, 18, 1.5), elev: 42 }),
  thing('Tall cabinet', 277, 227, 270, { id: 'pantry', ...cut(27, 24, 84) }),
  thing('Refrigerator', 277, 258.5, 270, { id: 'fridge', size: { w: 33, d: 30, h: 67 } }),
  light('kitchen', 338, 240),
  // Entry
  thing('Base cabinets', 398.5, 351, 180, { id: 'entry-cabinet', ...cut(63, 22, 36) }),
  light('entry', 330, 315),
  // Laundry
  thing('Washer', 572, 32, 0, { id: 'washer' }), thing('Dryer', 604, 32, 0, { id: 'dryer' }), light('laundry', 588, 70),
  // Everywhere else
  thing('Ceiling fan', 120, 236, 0, { id: 'living-fan' }), thing('Ceiling fan', 490, 256, 0, { id: 'family-fan' }),
  light('hall', 250, 157), light('hall-2', 360, 157), light('primary-bedroom', 473, 92), light('bedroom-2', 72, 92), light('bedroom-3', 228, 68),
];

export const defaultHouse = (): House => structuredClone({
  walls: WALLS, openings: OPENINGS, rooms: ROOMS, things: THINGS,
  low: [
    { id: 'hall', x0: 168, y0: 133.5, x1: 430, y1: 180, h: 84 }, { id: 'furnace', x0: 274, y0: 180, x1: 296, y1: 211, h: 84 }, { id: 'heater', x0: 296, y0: 180, x1: 317, y1: 198, h: 84 }, { id: 'passage', x0: 390, y0: 180, x1: 430, y1: 210, h: 84 },
    { id: 'laundry', x0: 551, y0: 30, x1: 698, y1: 90, h: 79 }, { id: 'garage', x0: 698, y0: 30, x1: 936, y1: 354, h: 80 },
  ],
  roof: { x: 219, low: 95, left: 0.05, right: 0.049 },
});

/** Where the slabs over the house and garage go, for anything that draws the outside. Heights are to the top, at the low point. */
export const ROOFS = {
  house: { x0: -20, x1: 562, y0: -32, y1: 360, thick: 11 },
  porch: { x0: 101, x1: 562, y0: 360, y1: 414 },
  garage: [{ x0: 552, y0: 27, x1: 698, y1: 94 }, { x0: 696, y0: 27, x1: 939, y1: 359 }],
  garageTop: 82, garageThick: 5,
};
