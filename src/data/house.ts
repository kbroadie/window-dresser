import { categoryDef, RAISED_BAR, WALL_AREA } from '../model/categories';
import type { Combo, House, NowFloor, Opening, OpeningKind, Pt, Room, RoomType, Thing, Wall } from '../model/types';

/**
 * The starting house. Wall thicknesses, the kitchen and the openings around it were measured by hand and the rest from photos,
 * so some of it is off by an inch or more. Measure before ordering.
 * x is inches from the outside of one end wall and y is inches from the outside of the back wall, down the plan as drawn.
 */

/** The bedrooms are drawn at the top and are on the south side, so north is down. This is how far clockwise north is from up. */
export const NORTH = 180;

/** Goes up when the house is measured again, so saved projects can be brought up to date. */
export const PLAN = 8;

const wall = (id: string, x0: number, y0: number, x1: number, y1: number, t = 5.5, h?: number): Wall =>
  ({ id, a: [x0, y0], b: [x1, y1], t, ...(h ? { h } : {}) });

const YARD = 82;
/** Concrete block, and the window framing along the front. */
const BLOCK = 7.25, FRAME = 4.25;

const WALLS: Wall[] = [
  wall('back', 2.75, 2.75, 551.25, 2.75), wall('end', 2.75, 2.75, 2.75, 353.75), wall('patio-side', 551.25, 2.75, 551.25, 354.625),
  // The front is stucco, then window framing, then block, all level with each other inside.
  wall('front-stucco', -17, 353.75, 119, 353.75), wall('front', 119, 353.125, 331, 353.125, FRAME), wall('front-block', 331, 354.625, 551.25, 354.625, BLOCK),
  // Between the bedrooms
  wall('closet-1', 141, 2.75, 141, 139), wall('closet-2', 173, 2.75, 173, 139), wall('closet-3', 141, 72, 173, 72), wall('closet-4', 141, 139, 173, 139),
  wall('hall-end', 173, 139, 173, 182), wall('hall-back', 173, 139, 439.75, 139),
  wall('bath-1', 290.5, 2.75, 290.5, 139), 
  // Thick enough for the pipes of both baths.
  wall('bath-2', 290.5, 70.875, 395, 70.875, 10.75), wall('bath-3', 395, 2.75, 395, 139),
  wall('hall-west', 439.75, 139, 439.75, 214.5), wall('closet-5', 439.75, 182, 551.25, 182), wall('closet-6', 470, 182, 470, 214.5), wall('family-back', 439.75, 214.5, 551.25, 214.5),
  // Living room and kitchen
  wall('living-back', 2.75, 182, 270, 182), wall('kitchen-hall', 270, 182, 395.25, 182), wall('kitchen-living', 270, 182, 270, 287.25),
  // The second part stops short of the ceiling.
  wall('kitchen-entry', 270, 287.25, 300, 287.25), wall('kitchen-notch', 300, 287.25, 331.5, 287.25, 5.5, 81),
  wall('furnace-1', 320.5, 182, 320.5, 209), wall('furnace-2', 298.75, 209, 320.5, 209), wall('furnace-3', 298.75, 209, 298.75, 222), wall('furnace-4', 270, 222, 298.75, 222),
  // A post, and the low walls that hold up the bar.
  wall('kitchen-family', 395.25, 182, 395.25, 235.5), wall('bar', 395.25, 235.5, 395.25, 291.5, 5.5, 39.5), wall('bar-end', 368.5, 291.5, 395.25, 291.5, 5.5, 39.5),
  wall('passage', 395.25, 214.5, 439.75, 214.5),
  // Patio, laundry and garage
  wall('patio-front', 551.25, 354.625, 698, 354.625, BLOCK, YARD), wall('yard-1', 554, 30, 698, 30, 5.5, YARD), wall('laundry-1', 554, 90, 624, 90, 5.5, YARD), wall('laundry-2', 624, 30, 624, 90, 5.5, YARD),
  wall('garage-1', 698, 30, 698, 354.25, BLOCK, YARD), wall('garage-2', 936, 30, 936, 354.25, 5.5, YARD), wall('garage-3', 698, 30, 936, 30, 5.5, YARD), wall('garage-4', 698, 354.25, 936, 354.25, 5.5, YARD), wall('storage', 698, 105, 936, 105, 5.5, YARD),
];

const open = (id: string, on: string, kind: OpeningKind, at: number, to: number, h: number, more: Partial<Opening> = {}): Opening =>
  ({ id, wall: on, kind, at, w: to - at, h, sill: 0, ...more });

/** Windows between the posts along the top of the front wall, up to the roof beam. */
const high = [[123, 217], [221, 289], [293, 328], [333, 401], [405, 475], [479, 546]]
  .map(([a, b], i) => open(`high-${i + 1}`, a < 331 ? 'front' : 'front-block', 'window', a, b, 10, { sill: 83, sloped: true, frosted: true }));

const OPENINGS: Opening[] = [
  open('end-window', 'back', 'window', 67, 135, 47.5, { sill: 31.5 }),
  open('back-slider', 'back', 'slider', 200, 268, 78.5),
  open('bath-back-door', 'back', 'door', 357, 387, 78.5, { hinge: 'lo', swing: '-' }),
  open('primary-window', 'back', 'window', 402, 494, 47.5, { sill: 31.5 }),
  open('front-window-1', 'front', 'window', 123, 217, 46.5, { sill: 33, opens: 'fixed' }),
  open('front-window-2', 'front', 'window', 221, 268, 46.5, { sill: 33, opens: 'fixed' }),
  // Three pairs in metal frames under the big panes. Each pane is hinged at its outer end and opens toward the street.
  ...[[120.25, 168.25], [170.4, 218.4], [220.5, 268.5]].map(([a, b], i) => open(`front-low-${i + 1}`, 'front', 'window', a, b, 23, { sill: 6.5, opens: 'pair', swing: '+' })),
  open('sidelight', 'front', 'window', 272.5, 289.5, 73, { sill: 6.5, frosted: true }),
  open('front-door', 'front', 'door', 293.5, 329.5, 80, { hinge: 'hi', swing: '-' }),
  ...high,
  open('patio-slider', 'patio-side', 'slider', 252, 348, 78.5),
  open('bedroom-2-door', 'hall-end', 'door', 146, 176, 80, { hinge: 'hi', swing: '-' }),
  open('bedroom-3-door', 'hall-back', 'door', 182.5, 212.5, 80, { hinge: 'lo', swing: '-' }),
  open('hall-bath-door', 'hall-back', 'door', 330, 358, 80, { hinge: 'hi', swing: '-' }),
  open('primary-bath-door', 'bath-3', 'door', 11, 39, 80, { hinge: 'lo', swing: '+' }),
  open('primary-door', 'hall-west', 'door', 145, 177, 80, { hinge: 'hi', swing: '+' }),
  open('closet-2-door', 'closet-1', 'closet', 11, 66, 80, { swing: '-' }),
  open('closet-3-door', 'closet-2', 'closet', 77, 127, 80, { swing: '+' }),
  open('furnace-door', 'kitchen-hall', 'closet', 279, 319, 80, { swing: '-' }),
  open('linen-door', 'hall-west', 'door', 188.5, 206.5, 80, { hinge: 'hi', swing: '-' }),
  open('primary-closet-door', 'closet-5', 'closet', 475, 546, 80, { swing: '-' }),
  open('hall-opening', 'living-back', 'cased', 233.25, 267.25, 84),
  open('passage-opening', 'passage', 'cased', 398, 437, 84),
  open('laundry-door', 'laundry-2', 'door', 36, 66, 76, { hinge: 'lo', swing: '+' }),
  open('yard-opening', 'yard-1', 'cased', 646, 676, 76),
  open('storage-door', 'garage-1', 'door', 38, 66, 76, { hinge: 'hi', swing: '-' }),
  open('garage-side-door', 'garage-1', 'door', 181, 212, 76, { hinge: 'lo', swing: '+' }),
  open('garage-door', 'garage-4', 'garage', 732, 919, 71, { swing: '+' }),
];

const room = (id: string, name: string, type: RoomType, now: NowFloor, shape: Pt[], more: Partial<Room> = {}): Room =>
  ({ id, name, type, now, shape, cover: {}, extras: [], ...more });

const ROOMS: Room[] = [
  room('living', 'Living Room', 'living', 'carpet', [[2.75, 182], [270, 182], [270, 290], [237, 290], [237, 353.5], [2.75, 353.5]]),
  room('kitchen', 'Kitchen', 'kitchen', 'tile', [[270, 222], [298.75, 222], [298.75, 209], [320.5, 209], [320.5, 182], [395.25, 182], [395.25, 291.5], [368.5, 291.5], [368.5, 287.25], [270, 287.25]]),
  room('entry', 'Entry', 'hall', 'tile', [[237, 290], [270, 290], [270, 287.25], [368.5, 287.25], [368.5, 291.5], [395.25, 291.5], [395.25, 182], [470, 182], [470, 214.5], [437, 214.5], [437, 353.5], [237, 353.5]]),
  room('family', 'Family Room', 'living', 'carpet', [[437, 214.5], [551.25, 214.5], [551.25, 353.5], [437, 353.5]]),
  room('hall', 'Hall', 'hall', 'carpet', [[173, 139], [439.75, 139], [439.75, 182], [320.5, 182], [320.5, 209], [298.75, 209], [298.75, 222], [270, 222], [270, 182], [173, 182]]),
  room('primary-bedroom', 'Primary Bedroom', 'bedroom', 'carpet', [[395, 2.75], [551.25, 2.75], [551.25, 214.5], [470, 214.5], [470, 182], [439.75, 182], [439.75, 139], [395, 139]]),
  room('primary-bath', 'Primary Bath', 'bath', 'bath-tile', [[290.5, 2.75], [395, 2.75], [395, 70.875], [290.5, 70.875]], { budget: 6000 }),
  room('hall-bath', 'Hall Bath', 'bath', 'tile', [[290.5, 70.875], [395, 70.875], [395, 139], [290.5, 139]]),
  room('bedroom-2', 'Bedroom 2', 'bedroom', 'carpet', [[2.75, 2.75], [173, 2.75], [173, 72], [141, 72], [141, 139], [173, 139], [173, 182], [2.75, 182]]),
  room('bedroom-3', 'Bedroom 3', 'bedroom', 'carpet', [[173, 2.75], [290.5, 2.75], [290.5, 139], [141, 139], [141, 72], [173, 72]]),
  room('laundry', 'Laundry', 'laundry', 'concrete', [[551.25, 30], [624, 30], [624, 90], [551.25, 90]]),
  room('patio', 'Patio', 'patio', 'concrete', [[624, 30], [698, 30], [698, 354.625], [551.25, 354.625], [551.25, 90], [624, 90]], { sky: true }),
  room('outside', 'Outside', 'outside', 'concrete', []),
];

/** Something in its usual size and height, unless told otherwise. */
export function thing(category: string, x: number, y: number, rot = 0, more: Partial<Thing> = {}): Thing {
  const d = categoryDef(category);
  return { id: category.toLowerCase().replace(/[^a-z0-9]+/g, '-'), category, optionId: null, x, y, rot, elev: d.elev ?? 0, size: { ...(d.size ?? { w: 18, d: 18, h: 18 }) }, ...more };
}

const cut = (w: number, d: number, h: number): Partial<Thing> => ({ size: { w, d, h }, custom: true });

/** Both tubs are the same. They fill the end of a room that is 60 in. across, less what is on the walls. The panels around the one there now stop below the curtain rod. */
const TUB = { w: 58, d: 28, h: 16 }, AROUND = { w: 60, d: 28, h: 80 };

/** Plates on the wall, by the height of their middle. Most were placed from photos. The ones marked below are a guess, because no photo shows them. */
const plate = (category: string, gangs: number) => (id: string, x: number, y: number, rot: number, up: number, more: Partial<Thing> = {}) =>
  thing(category, x, y, rot, { id, size: { w: [2.75, 4.5, 6.4][gangs - 1], d: 0.3, h: 4.5 }, elev: up - 2.25, ...more });
const [switch1, switch2, switch3] = [1, 2, 3].map((n) => plate('Light switch', n)), outlet = plate('Power outlet', 1);
const TOGGLE = { name: 'Toggle switch' };

const light = (room: string, x: number, y: number) => thing('Ceiling light', x, y - 8, 0, { id: `${room}-light` });

const PRIMARY_TUB = thing('Tub', 293.25, 35.5, 270, { id: 'primary-tub', size: TUB, locked: true });
const PRIMARY_BARS = [
  thing('Towel bar', 339.25, 5.5, 0, { id: 'primary-towel-bar', size: { w: 26, d: 3, h: 2 }, elev: 46 }),
  thing('Toilet paper holder', 357, 65.5, 180, { id: 'primary-paper' }),
];
const PRIMARY_PLATES = [switch2('primary-bath-switch', 392.25, 45, 90, 44), outlet('primary-bath-outlet', 359, 65.5, 180, 45)];

const THINGS: Thing[] = [
  // Primary bath
  PRIMARY_TUB,
  thing('Tub surround', 293.25, 35.5, 270, { id: 'primary-surround', on: 'primary-tub', size: { ...AROUND, h: 57.5 }, now: 'hsl(40, 66%, 67%)' }),
  thing('Tub/shower trim', 307.25, 5.5, 0, { id: 'primary-trim', on: 'primary-tub' }),
  thing('Toilet', 342, 65.5, 180, { id: 'primary-toilet' }),
  thing('Vanity', 376.75, 65.5, 180, { id: 'primary-vanity', size: { w: 31, d: 19, h: 31 }, now: 'hsl(40, 20%, 88%)' }),
  thing('Sink faucet', 376.75, 62.5, 180, { id: 'primary-faucet', on: 'primary-vanity', elev: 31 }),
  thing('Mirror', 377, 65.5, 180, { id: 'primary-wide-mirror', on: 'primary-vanity', size: { w: 30, d: 0.5, h: 30 }, elev: 41 }),
  thing('Mirror', 392.25, 56.5, 90, { id: 'primary-cabinet', name: 'Medicine cabinet', size: { w: 16, d: 4.5, h: 28 }, elev: 43, now: 'hsl(41, 50%, 56%)' }),
  thing('Sconces', 378, 65.5, 180, { id: 'primary-vanity-light', name: 'Vanity light', on: 'primary-vanity', size: { w: 14, d: 7, h: 9 }, elev: 72 }),
  ...PRIMARY_BARS, ...PRIMARY_PLATES,
  thing('Heat lamp', 339.25, 31.5, 0, { id: 'primary-light' }),
  // Hall bath
  thing('Tub', 392.25, 106.25, 90, { id: 'hall-tub', size: TUB }),
  thing('Tub surround', 392.25, 106.25, 90, { id: 'hall-surround', on: 'hall-tub', size: { ...AROUND, h: 54.5 } }),
  thing('Tub/shower trim', 378.25, 76.25, 0, { id: 'hall-trim', on: 'hall-tub' }),
  thing('Toilet', 293.25, 91.25, 270, { id: 'hall-toilet' }),
  thing('Vanity', 293.25, 121.25, 270, { id: 'hall-vanity', size: { w: 30, d: 19, h: 31 } }),
  thing('Sink faucet', 296.25, 121.25, 270, { id: 'hall-faucet', on: 'hall-vanity', elev: 31 }),
  thing('Mirror', 302, 136.25, 180, { id: 'hall-mirror', name: 'Medicine cabinet', size: { w: 16, d: 1.5, h: 26 }, elev: 42 }),
  thing('Mirror', 293.25, 121.75, 270, { id: 'hall-wide-mirror', on: 'hall-vanity', size: { w: 28, d: 0.5, h: 26 }, elev: 42 }),
  thing('Sconces', 293.25, 118, 270, { id: 'hall-sconce', name: 'Vanity light', on: 'hall-vanity', size: { w: 14, d: 7, h: 9 }, elev: 72 }),
  thing('Exhaust fan', 320.5, 106.875, 0, { id: 'hall-fan', size: { w: 10.75, d: 10.75, h: 2 } }),
  thing('Towel bar', 331.25, 76.25, 0, { id: 'hall-towel-bar', elev: 43 }),
  thing('Toilet paper holder', 321, 76.25, 0, { id: 'hall-paper' }),
  thing('Air vent', 344.75, 136.25, 180, { id: 'hall-vent', elev: 87 }),
  thing('Skylight', 346, 107.75, 90, { id: 'hall-skylight', size: { w: 21, d: 13, h: 13 } }),
  // Kitchen
  thing('Range', 338.25, 184.75, 0, { id: 'range', size: { w: 30, d: 27, h: 36 } }),
  thing('Microwave', 338.25, 184.75, 0, { id: 'microwave' }),
  thing('Base cabinets', 372.875, 184.75, 0, { id: 'base-1', ...cut(39.25, 24, 36), corner: true }),
  thing('Base cabinets', 392.5, 248.75, 90, { id: 'base-2', ...cut(80, 24, 36) }),
  thing('Dishwasher', 392.5, 276.75, 90, { id: 'dishwasher', on: 'base-2' }),
  thing('Kitchen sink', 390.5, 247.75, 90, { id: 'sink', on: 'base-2', size: { w: 33, d: 21, h: 9 } }),
  thing('Kitchen faucet', 392, 247.75, 90, { id: 'kitchen-faucet', on: 'base-2' }),
  thing('Upper cabinets', 338.25, 184.75, 0, { id: 'upper-1', ...cut(30, 12.5, 12), elev: 72 }),
  thing('Upper cabinets', 359.625, 184.75, 0, { id: 'upper-2', ...cut(12.75, 12.5, 30) }),
  thing('Upper cabinets', 379.25, 184.75, 0, { id: 'upper-corner', ...cut(26.5, 26.5, 30), corner: true }),
  thing('Upper cabinets', 392.5, 223.25, 90, { id: 'upper-3', ...cut(24, 12.5, 30) }),
  thing(RAISED_BAR, 390, 264.875, 270, { id: 'bar-top', ...cut(58.75, 19, 1.5), elev: 39.5, leg: { w: 9, d: 26 } }),
  thing('Tall cabinet', 272.75, 238, 270, { id: 'pantry', name: 'Pantry', ...cut(26.5, 24, 84) }),
  thing('Refrigerator', 272.75, 268, 270, { id: 'fridge', size: { w: 33, d: 30, h: 67 } }),
  thing('Ceiling fan', 319, 226, 0, { id: 'kitchen-fan' }), thing('Ceiling light', 389, 244, 0, { id: 'kitchen-spot', size: { w: 7, d: 7, h: 1.5 } }),
  thing('Air vent', 376.5, 184.75, 0, { id: 'kitchen-vent', size: { w: 13.5, d: 0.6, h: 8 }, elev: 85 }),
  // Entry
  thing('Base cabinets', 398.5, 351, 180, { id: 'entry-cabinet', ...cut(63, 22, 36) }),
  light('entry', 304.5, 324),
  // Laundry
  thing('Washer', 572, 32.75, 0, { id: 'washer' }), thing('Dryer', 604, 32.75, 0, { id: 'dryer' }), light('laundry', 588, 70),
  // Everywhere else
  // The top is 23.5 below the ceiling.
  thing('Evaporative cooler', 5.5, 286.5, 270, { id: 'living-cooler', elev: 68.75 }),
  thing('Ceiling fan', 490, 256, 0, { id: 'family-fan' }), thing('Air vent', 417.25, 217.25, 0, { id: 'family-vent', size: { w: 18.5, d: 0.6, h: 9 }, elev: 88 }),
  thing('Sconces', 299, 141.75, 0, { id: 'hallway-sconce', size: { w: 4.5, d: 4.5, h: 7.5 }, elev: 70 }), light('primary-bedroom', 473, 92), light('bedroom-2', 72, 92), light('bedroom-3', 228, 68),
  thing('Air vent', 157, 184.75, 0, { id: 'living-vent', size: { w: 18.5, d: 0.6, h: 9 }, elev: 88.5 }),
  // A guess: the bedrooms are fed from over the lowered hall ceiling.
  thing('Air vent', 170.25, 161, 90, { id: 'bedroom-2-vent' }), thing('Air vent', 197.5, 136.25, 180, { id: 'bedroom-3-vent' }), thing('Air vent', 442.5, 161, 270, { id: 'primary-vent' }),
  // Switches
  switch3('entry-switch', 307.3, 290, 0, 47.5), switch1('family-switch', 444, 217.25, 0, 47.5, TOGGLE), switch1('hall-switch', 389.8, 179.25, 180, 45.5, TOGGLE), switch1('primary-switch', 442.5, 141, 270, 48),
  switch2('hall-bath-switch', 323, 136.25, 180, 44),
  // A guess
  switch1('bedroom-2-switch', 165, 141.75, 0, 47.5, TOGGLE), switch1('bedroom-3-switch', 217, 136.25, 180, 47.5, TOGGLE), switch1('laundry-switch', 621.25, 70, 90, 47.5, TOGGLE),
  // Outlets
  outlet('hall-bath-outlet', 293.25, 105, 270, 42), outlet('primary-outlet-1', 397.75, 88, 270, 12), outlet('bar-outlet', 398, 222, 270, 12), outlet('front-outlet', 106, 356.5, 0, 11),
  thing('Power outlet', 392.5, 202.5, 90, { id: 'kitchen-outlet', name: 'Outlet and switch', size: { w: 4.5, d: 0.3, h: 4.5 }, elev: 43.75 }),
  // A guess
  ...([['living', 5.5, 225, 270], ['living', 5.5, 325, 270], ['living', 70, 184.75, 0], ['living', 200, 184.75, 0], ['living', 267.25, 240, 90], ['family', 500, 217.25, 0], ['family', 548.5, 235, 90],
    ['primary', 548.5, 60, 90], ['primary', 548.5, 140, 90], ['primary', 525, 5.5, 0], ['bedroom-2', 5.5, 50, 270], ['bedroom-2', 5.5, 130, 270], ['bedroom-2', 80, 179.25, 180], ['bedroom-2', 40, 5.5, 0],
    ['bedroom-3', 175.75, 40, 270], ['bedroom-3', 287.75, 60, 90], ['hall', 240, 141.75, 0]] as const).map(([room, x, y, rot], i) => outlet(`${room}-outlet-${i + 2}`, x, y, rot, 12)),
  outlet('laundry-outlet', 588, 32.75, 0, 40),
];

/** What is planned for the primary bath. It comes as a saved look, so the house itself starts out as it is. */
export const PLANNED_BATH: Pick<Combo, 'roomId' | 'cover' | 'extras' | 'things'> = {
  roomId: 'primary-bath',
  cover: { floor: { optionId: 'floor-champagne-limestone', layout: 'half' }, walls: { optionId: 'paint-reef-green' } },
  extras: [{ optionId: 'install-allowance' }, { optionId: 'valve-moen-2520' }],
  things: [
    PRIMARY_TUB,
    thing('Tub surround', 293.25, 35.5, 270, { id: 'primary-surround', on: 'primary-tub', optionId: 'surround-aloha', size: AROUND }),
    thing('Tub/shower trim', 307.25, 5.5, 0, { id: 'primary-trim', on: 'primary-tub', optionId: 'trim-moen-align' }),
    thing('Tub door', 319.25, 35.5, 270, { id: 'primary-tub-door', on: 'primary-tub', optionId: 'door-esstdg' }),
    thing(WALL_AREA, 343, 65.5, 180, { id: 'primary-accent', optionId: 'wallpaper-cassava', size: { w: 38, d: 0.25, h: 120 }, custom: true }),
    thing('Toilet', 342, 65.5, 180, { id: 'primary-toilet', optionId: 'toilet-cadet3' }),
    thing('Vanity', 377, 65.5, 180, { id: 'primary-vanity', optionId: 'vanity-tcyo-30' }),
    thing('Sink faucet', 377, 62.5, 180, { id: 'primary-faucet', on: 'primary-vanity', optionId: 'faucet-homemystique' }),
    thing('Mirror', 377, 65.5, 180, { id: 'primary-mirror', on: 'primary-vanity', elev: 43, optionId: 'mirror-adrinfly' }),
    thing('Sconces', 377, 65.5, 180, { id: 'primary-sconces', on: 'primary-vanity', elev: 70, repeat: { count: 2, spacing: 15 }, optionId: 'sconce-matrix' }),
    thing('Exhaust fan', 339, 25, 0, { id: 'primary-fan', optionId: 'fan-broan' }),
    ...PRIMARY_BARS, ...PRIMARY_PLATES,
  ],
};

export const defaultHouse = (): House => structuredClone({
  walls: WALLS, openings: OPENINGS, rooms: ROOMS, things: THINGS,
  low: [
    { id: 'hall', x0: 173, y0: 139, x1: 439.75, y1: 182, h: 84 }, { id: 'furnace', x0: 270, y0: 182, x1: 298.75, y1: 222, h: 84 }, { id: 'heater', x0: 298.75, y0: 182, x1: 320.5, y1: 209, h: 84 }, { id: 'passage', x0: 395.25, y0: 182, x1: 439.75, y1: 214.5, h: 84 },
    { id: 'laundry', x0: 551.25, y0: 30, x1: 698, y1: 90, h: 79 }, { id: 'garage', x0: 698, y0: 30, x1: 936, y1: 354.25, h: 80 },
  ],
  roof: { x: 219, low: 96.5, left: 0.05, right: 0.049 },
});

/** Where the slabs over the house and garage go, for anything that draws the outside. Heights are to the top, at the low point. */
export const ROOFS = {
  house: { x0: -20, x1: 562, y0: -32, y1: 360, thick: 11 },
  porch: { x0: 101, x1: 562, y0: 360, y1: 414 },
  garage: [{ x0: 552, y0: 27, x1: 698, y1: 94 }, { x0: 696, y0: 27, x1: 939, y1: 359 }],
  garageTop: 82, garageThick: 3,
};
