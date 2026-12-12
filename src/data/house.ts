import { categoryDef, RAISED_BAR, WALL_AREA } from '../model/categories';
import type { Combo, House, NowFloor, Opening, OpeningKind, Pt, Room, RoomType, Thing, Wall } from '../model/types';

/**
 * The starting house. Wall thicknesses, the kitchen and the openings around it were measured by hand, the rooms from wall to wall with a laser,
 * and the rest from photos, so some of it is still off by an inch or so. Measure before ordering.
 * The wall between the hall and the kitchen and furnace closet is 5 in. The closet walls by the entry and the furnace and the laundry wall come out about 3 in. thick from the measures on either side of them,
 * and the bedroom closet walls 3.5 in.: each bedroom closet is 32 in. from its back wall to the bedroom side of its front wall.
 * x is inches from the outside of one end wall and y is inches from the outside of the back wall, down the plan as drawn.
 */

/** The bedrooms are drawn at the top and are on the south side, so north is down. This is how far clockwise north is from up. */
export const NORTH = 180;

/** Goes up when the house is measured again, so saved projects can be brought up to date. */
export const PLAN = 20;

const wall = (id: string, x0: number, y0: number, x1: number, y1: number, t = 5.5, h?: number): Wall =>
  ({ id, a: [x0, y0], b: [x1, y1], t, ...(h ? { h } : {}) });

const YARD = 82;
/** Concrete block, and the window framing along the front. */
const BLOCK = 7.25, FRAME = 4.25;

const WALLS: Wall[] = [
  wall('back', 2.75, 2.75, 563.25, 2.75), wall('end', 2.75, 2.75, 2.75, 347.5), wall('patio-side', 563.25, 2.75, 563.25, 348.375),
  // The front is stucco, then window framing, then block, all level with each other inside.
  wall('front-stucco', -17, 347.5, 122.125, 347.5), wall('front', 122.125, 346.875, 338.625, 346.875, FRAME), wall('front-block', 338.625, 348.375, 563.25, 348.375, BLOCK),
  // Between the bedrooms
  wall('closet-1', 150.25, 2.75, 150.25, 133.25, 3.5), wall('closet-2', 182.25, 2.75, 182.25, 133.25, 3.5),
  // The two closets back to back, each with an end wall of its own.
  wall('closet-3', 150.25, 68, 182.25, 68, 7), wall('closet-4', 150.25, 133.25, 181.25, 133.25),
  wall('hall-end', 181.25, 133.25, 181.25, 175.25), wall('hall-back', 181.25, 133.25, 447.75, 133.25),
  wall('bath-1', 302.25, 2.75, 302.25, 133.25), 
  // Thick enough for the pipes of both baths.
  wall('bath-2', 302.25, 68.25, 404, 68.25, 7.5), wall('bath-3', 404, 2.75, 404, 133.25),
  // The primary closet's front wall is 5.25 in. and it is 25.25 in. inside. The wall behind it, on the family room, comes out 5.5 in. from the readings on either side.
  wall('hall-west', 447.75, 133.25, 447.75, 206), wall('closet-5', 447.75, 175.375, 563.25, 175.375, 5.25), wall('closet-6', 469, 175.375, 469, 206, 3), wall('family-back', 447.75, 206, 563.25, 206),
  // Living room and kitchen
  wall('living-back', 2.75, 175.25, 277.25, 175.25), wall('kitchen-hall', 277.25, 175.5, 403.25, 175.5, 5), wall('kitchen-living', 277.25, 175.25, 277.25, 280.5),
  // The second part stops short of the ceiling.
  wall('kitchen-entry', 277.25, 280.5, 307.25, 280.5), wall('kitchen-notch', 307.25, 280.5, 339.125, 280.5, 5.5, 81),
  wall('furnace-1', 329.5, 175.25, 329.5, 202.25, 3), wall('furnace-2', 306, 202.25, 329.5, 202.25), wall('furnace-3', 306, 202.25, 306, 215.25), wall('furnace-4', 277.25, 215.25, 306, 215.25),
  // A post, and the low walls that hold up the bar.
  wall('kitchen-family', 403.25, 175.25, 403.25, 228.75), wall('bar', 402.625, 228.75, 402.625, 284.125, 4.25, 39.5), wall('bar-end', 376.375, 284.125, 402.625, 284.125, 4.25, 39.5),
  wall('passage', 403.25, 206, 447.75, 206),
  // Patio, laundry and garage
  wall('patio-front', 563.25, 348.375, 712.375, 348.375, BLOCK, YARD), wall('yard-1', 566, 33, 712.375, 33, 5.5, YARD), wall('laundry-1', 566, 95.25, 636.75, 95.25, 3, YARD), wall('laundry-2', 636.75, 33, 636.75, 95.25, 5.5, YARD),
  wall('garage-1', 712.375, 33, 712.375, 348, BLOCK, YARD), wall('garage-2', 946.75, 33, 946.75, 348, 5.5, YARD), wall('garage-3', 712.375, 33, 946.75, 33, 5.5, YARD), wall('garage-4', 712.375, 348, 946.75, 348, 5.5, YARD), wall('storage', 712.375, 97.5, 946.75, 97.5, 5.5, YARD),
];

const open = (id: string, on: string, kind: OpeningKind, at: number, to: number, h: number, more: Partial<Opening> = {}): Opening =>
  ({ id, wall: on, kind, at, w: to - at, h, sill: 0, ...more });

/** Windows between the posts along the top of the front wall, up to the roof beam. */
const high = [[127.5, 221.5], [227.875, 295.875], [300.5, 335.5], [340.875, 408.875], [413, 483], [489.625, 556.625]]
  .map(([a, b], i) => open(`high-${i + 1}`, a < 338.625 ? 'front' : 'front-block', 'window', a, b, 10, { sill: 83, sloped: true, frosted: true }));

const OPENINGS: Opening[] = [
  open('end-window', 'back', 'window', 74.375, 142.375, 47.5, { sill: 31.5 }),
  open('back-slider', 'back', 'slider', 210.125, 278.125, 78.5),
  open('bath-back-door', 'back', 'door', 366.625, 396.625, 78.5, { hinge: 'lo', swing: '-' }),
  open('primary-window', 'back', 'window', 412, 504, 47.5, { sill: 31.5 }),
  open('front-window-1', 'front', 'window', 127.5, 221.5, 46.5, { sill: 33, opens: 'fixed' }),
  open('front-window-2', 'front', 'window', 227.625, 274.625, 46.5, { sill: 33, opens: 'fixed' }),
  // Three pairs in metal frames under the big panes. Each pane is hinged at its outer end and opens toward the street.
  ...[[124.125, 172.125], [175.625, 223.625], [227.125, 275.125]].map(([a, b], i) => open(`front-low-${i + 1}`, 'front', 'window', a, b, 23, { sill: 6.5, opens: 'pair', swing: '+' })),
  open('sidelight', 'front', 'window', 279.75, 296.75, 73, { sill: 6.5, frosted: true }),
  open('front-door', 'front', 'door', 301, 337, 80, { hinge: 'hi', swing: '-' }),
  ...high,
  open('patio-slider', 'patio-side', 'slider', 245, 341, 78.5),
  open('bedroom-2-door', 'hall-end', 'door', 139.75, 169.75, 80, { hinge: 'hi', swing: '-' }),
  open('bedroom-3-door', 'hall-back', 'door', 191.375, 221.375, 80, { hinge: 'lo', swing: '-' }),
  open('hall-bath-door', 'hall-back', 'door', 340.375, 368.375, 80, { hinge: 'hi', swing: '-' }),
  open('primary-bath-door', 'bath-3', 'door', 10.625, 38.625, 80, { hinge: 'lo', swing: '+' }),
  open('primary-door', 'hall-west', 'door', 138.75, 170.75, 80, { hinge: 'hi', swing: '+' }),
  open('closet-2-door', 'closet-1', 'closet', 8.875, 63.875, 80, { swing: '-' }),
  open('closet-3-door', 'closet-2', 'closet', 72.25, 122.25, 80, { swing: '+' }),
  // Two 24 in. doors over the return air, on a base with two grilles in it.
  open('furnace-door', 'kitchen-hall', 'door', 280, 328, 66.5, { sill: 11.5, opens: 'pair', hinge: 'hi', swing: '-' }),
  open('linen-door', 'hall-west', 'door', 181, 199, 80, { hinge: 'hi', swing: '-' }),
  open('primary-closet-door', 'closet-5', 'closet', 479.875, 550.875, 80, { swing: '-' }),
  open('hall-opening', 'living-back', 'cased', 240.5, 274.5, 84),
  open('passage-opening', 'passage', 'cased', 406, 445, 84),
  open('laundry-door', 'laundry-2', 'door', 40.125, 70.125, 76, { hinge: 'lo', swing: '+' }),
  open('yard-opening', 'yard-1', 'cased', 659.625, 689.625, 76),
  open('storage-door', 'garage-1', 'door', 41, 69, 76, { hinge: 'hi', swing: '-' }),
  // The storage room is 4' 11" stud to stud, with no wallboard inside. Its other door is 10.5 in. from the west end of the wall it shares with the garage.
  open('storage-garage-door', 'storage', 'door', 903.5, 933.5, 76, { hinge: 'hi', swing: '-' }),
  open('garage-side-door', 'garage-1', 'door', 180.625, 211.625, 76, { hinge: 'lo', swing: '+' }),
  open('garage-door', 'garage-4', 'garage', 744.375, 931.375, 71, { swing: '+' }),
];

const room = (id: string, name: string, type: RoomType, now: NowFloor, shape: Pt[], more: Partial<Room> = {}): Room =>
  ({ id, name, type, now, shape, cover: {}, extras: [], ...more });

const ROOMS: Room[] = [
  room('living', 'Living Room', 'living', 'carpet', [[2.75, 175.25], [277.25, 175.25], [277.25, 283.25], [243.375, 283.25], [243.375, 347.25], [2.75, 347.25]]),
  room('kitchen', 'Kitchen', 'kitchen', 'tile', [[277.25, 215.25], [306, 215.25], [306, 202.25], [329.5, 202.25], [329.5, 175.25], [402.625, 175.25], [402.625, 284.125], [376.375, 284.125], [376.375, 280.5], [277.25, 280.5]]),
  room('entry', 'Entry', 'hall', 'tile', [[243.375, 283.25], [277.25, 283.25], [277.25, 280.5], [376.375, 280.5], [376.375, 284.125], [402.625, 284.125], [402.625, 175.25], [469, 175.25], [469, 206], [445, 206], [445, 347.25], [243.375, 347.25]]),
  room('family', 'Family Room', 'living', 'carpet', [[445, 206], [563.25, 206], [563.25, 347.25], [445, 347.25]]),
  room('hall', 'Hall', 'hall', 'carpet', [[181.25, 133.25], [447.75, 133.25], [447.75, 175.25], [329.5, 175.25], [329.5, 202.25], [306, 202.25], [306, 215.25], [277.25, 215.25], [277.25, 175.25], [181.25, 175.25]]),
  room('primary-bedroom', 'Primary Bedroom', 'bedroom', 'carpet', [[404, 2.75], [563.25, 2.75], [563.25, 206], [469, 206], [469, 175.25], [447.75, 175.25], [447.75, 133.25], [404, 133.25]]),
  room('primary-bath', 'Primary Bath', 'bath', 'bath-tile', [[302.25, 2.75], [404, 2.75], [404, 68.25], [302.25, 68.25]], { budget: 6000 }),
  room('hall-bath', 'Hall Bath', 'bath', 'tile', [[302.25, 68.25], [404, 68.25], [404, 133.25], [302.25, 133.25]]),
  room('bedroom-2', 'Bedroom 2', 'bedroom', 'carpet', [[2.75, 2.75], [182.25, 2.75], [182.25, 68], [150.25, 68], [150.25, 133.25], [181.25, 133.25], [181.25, 175.25], [2.75, 175.25]]),
  room('bedroom-3', 'Bedroom 3', 'bedroom', 'carpet', [[182.25, 2.75], [302.25, 2.75], [302.25, 133.25], [150.25, 133.25], [150.25, 68], [182.25, 68]]),
  room('laundry', 'Laundry', 'laundry', 'concrete', [[563.25, 33], [636.75, 33], [636.75, 95.25], [563.25, 95.25]]),
  room('patio', 'Patio', 'patio', 'concrete', [[636.75, 33], [712.375, 33], [712.375, 348.375], [563.25, 348.375], [563.25, 95.25], [636.75, 95.25]], { sky: true }),
  // The garage is 19 ft. inside, and the storage room along its back is 4 ft. 11 in. stud to stud.
  room('garage', 'Garage', 'other', 'concrete', [[712.375, 97.5], [946.75, 97.5], [946.75, 348], [712.375, 348]]),
  room('storage', 'Storage', 'other', 'concrete', [[712.375, 33], [946.75, 33], [946.75, 97.5], [712.375, 97.5]]),
  room('outside', 'Outside', 'outside', 'concrete', []),
];

/** Something in its usual size and height, unless told otherwise. */
export function thing(category: string, x: number, y: number, rot = 0, more: Partial<Thing> = {}): Thing {
  const d = categoryDef(category);
  return { id: category.toLowerCase().replace(/[^a-z0-9]+/g, '-'), category, optionId: null, x, y, rot, elev: d.elev ?? 0, size: { ...(d.size ?? { w: 18, d: 18, h: 18 }) }, ...more };
}

const cut = (w: number, d: number, h: number): Partial<Thing> => ({ size: { w, d, h }, custom: true });

/** Both tubs are the same. They fill the end of a room that was drawn 60 in. across, less what is on the walls; over the tub in the primary bath the laser reads 59. The panels around the one there now stop below the curtain rod. */
const TUB = { w: 58, d: 28, h: 16 }, AROUND = { w: 60, d: 28, h: 80 };

/** Plates on the wall, by the height of their middle. Most were placed from photos. The ones marked below are a guess, because no photo shows them. */
const plate = (category: string, gangs: number) => (id: string, x: number, y: number, rot: number, up: number, more: Partial<Thing> = {}) =>
  thing(category, x, y, rot, { id, size: { w: [2.75, 4.5, 6.4][gangs - 1], d: 0.3, h: 4.5 }, elev: up - 2.25, ...more });
const [switch1, switch2, switch3] = [1, 2, 3].map((n) => plate('Light switch', n)), outlet = plate('Power outlet', 1);
const TOGGLE = { name: 'Toggle switch' };


const PRIMARY_TUB = thing('Tub', 305, 35, 270, { id: 'primary-tub', size: TUB, locked: true });
const PRIMARY_BARS = [
  thing('Towel bar', 349.75, 5.5, 0, { id: 'primary-towel-bar', size: { w: 26, d: 3, h: 2 }, elev: 46 }),
  thing('Toilet paper holder', 367, 64.5, 180, { id: 'primary-paper' }),
];
const PRIMARY_PLATES = [switch2('primary-bath-switch', 401.25, 44.375, 90, 44), outlet('primary-bath-outlet', 368.875, 64.5, 180, 45)];

/** Outlets no photo shows, about where the rules for spacing them would put them. */
const GUESSED_OUTLETS = ([['living', 5.5, 218.375, 270], ['living', 5.5, 318.625, 270], ['living', 71.75, 178, 0], ['living', 205.375, 178, 0], ['living', 274.5, 233.375, 90], ['family', 510.125, 208.75, 0], ['family', 560.5, 227, 90],
    ['primary', 560.5, 57.875, 90], ['primary', 560.5, 134.75, 90], ['primary', 536.5, 5.5, 0], ['bedroom-2', 5.5, 48.25, 270], ['bedroom-2', 5.5, 125.125, 270], ['bedroom-2', 83.75, 172.5, 180], ['bedroom-2', 42.625, 5.5, 0],
    ['bedroom-3', 184, 38.5, 270], ['bedroom-3', 299.5, 57.625, 90], ['hall', 248.25, 136, 0]] as const).map(([room, x, y, rot], i) => [`${room}-outlet-${i + 2}`, x, y, rot] as const);

const THINGS: Thing[] = [
  // Primary bath
  PRIMARY_TUB,
  thing('Tub surround', 305, 35, 270, { id: 'primary-surround', on: 'primary-tub', size: { ...AROUND, h: 57.5 }, now: 'hsl(40, 66%, 67%)' }),
  thing('Tub/shower trim', 318.625, 5.5, 0, { id: 'primary-trim', on: 'primary-tub' }),
  thing('Toilet', 352.375, 64.5, 180, { id: 'primary-toilet' }),
  // A 29 in. vanity in the corner.
  thing('Vanity', 386.75, 64.5, 180, { id: 'primary-vanity', size: { w: 29, d: 19, h: 31 }, now: 'hsl(40, 20%, 88%)' }),
  thing('Sink faucet', 386.75, 61.5, 180, { id: 'primary-faucet', on: 'primary-vanity', elev: 31 }),
  thing('Mirror', 386, 64.5, 180, { id: 'primary-wide-mirror', on: 'primary-vanity', size: { w: 30, d: 0.5, h: 30 }, elev: 41 }),
  thing('Mirror', 401.25, 55.5, 90, { id: 'primary-cabinet', name: 'Medicine cabinet', size: { w: 16, d: 4.5, h: 28 }, elev: 43, now: 'hsl(41, 50%, 56%)' }),
  thing('Sconces', 386.75, 64.5, 180, { id: 'primary-vanity-light', name: 'Vanity light', on: 'primary-vanity', size: { w: 14, d: 7, h: 9 }, elev: 72 }),
  ...PRIMARY_BARS, ...PRIMARY_PLATES,
  thing('Heat lamp', 349.75, 31.125, 0, { id: 'primary-light' }),
  // Hall bath
  thing('Tub', 401.25, 101.25, 90, { id: 'hall-tub', size: TUB }),
  thing('Tub surround', 401.25, 101.25, 90, { id: 'hall-surround', on: 'hall-tub', size: { ...AROUND, h: 54.5 } }),
  thing('Tub/shower trim', 387.625, 72, 0, { id: 'hall-trim', on: 'hall-tub' }),
  // The laser makes this room 58.5 in. across, room for the toilet 15 in. from the wall and from a 28 in. vanity in the corner by the hall.
  thing('Toilet', 305, 87, 270, { id: 'hall-toilet' }),
  thing('Vanity', 305, 116.5, 270, { id: 'hall-vanity', size: { w: 28, d: 19, h: 31 } }),
  thing('Sink faucet', 307.875, 116.5, 270, { id: 'hall-faucet', on: 'hall-vanity', elev: 31 }),
  thing('Mirror', 313.5, 130.5, 180, { id: 'hall-mirror', name: 'Medicine cabinet', size: { w: 16, d: 1.5, h: 26 }, elev: 42 }),
  thing('Mirror', 305, 116.5, 270, { id: 'hall-wide-mirror', on: 'hall-vanity', size: { w: 28, d: 0.5, h: 26 }, elev: 42 }),
  thing('Sconces', 305, 113.375, 270, { id: 'hall-sconce', name: 'Vanity light', on: 'hall-vanity', size: { w: 14, d: 7, h: 9 }, elev: 72 }),
  thing('Exhaust fan', 331.5, 101.875, 0, { id: 'hall-fan', size: { w: 10.75, d: 10.75, h: 2 } }),
  thing('Towel bar', 342, 72, 0, { id: 'hall-towel-bar', elev: 43 }),
  thing('Toilet paper holder', 332, 72, 0, { id: 'hall-paper' }),
  thing('Air vent', 355.125, 130.5, 180, { id: 'hall-vent', elev: 87 }),
  thing('Skylight', 356.25, 102.75, 90, { id: 'hall-skylight', size: { w: 21, d: 13, h: 13 } }),
  // Kitchen
  thing('Range', 346, 178, 0, { id: 'range', size: { w: 30, d: 27, h: 36 } }),
  thing('Microwave', 346, 178, 0, { id: 'microwave' }),
  thing('Cabinets', 380.75, 178, 0, { id: 'base-1', ...cut(39.25, 24, 36), corner: true }),
  thing('Cabinets', 400.5, 242, 90, { id: 'base-2', ...cut(80, 24, 36) }),
  thing('Dishwasher', 400.5, 270, 90, { id: 'dishwasher', on: 'base-2' }),
  thing('Kitchen sink', 398.5, 241, 90, { id: 'sink', on: 'base-2', size: { w: 33, d: 21, h: 9 } }),
  thing('Kitchen faucet', 400, 241, 90, { id: 'kitchen-faucet', on: 'base-2' }),
  thing('Cupboards', 346, 178, 0, { id: 'upper-1', ...cut(30, 12.5, 12), elev: 72 }),
  thing('Cupboards', 367.5, 178, 0, { id: 'upper-2', ...cut(12.75, 12.5, 30) }),
  thing('Cupboards', 387.25, 178, 0, { id: 'upper-corner', ...cut(26.5, 26.5, 30), corner: true }),
  thing('Cupboards', 400.5, 216.5, 90, { id: 'upper-3', ...cut(24, 12.5, 30) }),
  thing(RAISED_BAR, 398, 257.5, 270, { id: 'bar-top', ...cut(57.5, 19, 1.5), elev: 39.5, leg: { w: 9, d: 26 } }),
  thing('Tall cabinet', 280, 231.25, 270, { id: 'pantry', name: 'Pantry', ...cut(26.5, 24, 84) }),
  thing('Refrigerator', 280, 261.25, 270, { id: 'fridge', size: { w: 33, d: 30, h: 67 } }),
  thing('Ceiling fan', 326.5, 233.25, 0, { id: 'kitchen-fan', size: { w: 24, d: 24, h: 14 }, now: 'hsl(0, 0%, 96%)' }), thing('Ceiling light', 397, 237.25, 0, { id: 'kitchen-spot', size: { w: 7, d: 7, h: 1.5 } }),
  thing('Air vent', 384.5, 178, 0, { id: 'kitchen-vent', size: { w: 13.5, d: 0.6, h: 8 }, elev: 85 }),
  // Entry
  thing('Cabinets', 406.5, 344.75, 180, { id: 'entry-cabinet', ...cut(63, 22, 36) }),
  // The only flush light like this is the entry's, an 8 in. steel drum.
  thing('Ceiling light', 312, 313.5, 0, { id: 'entry-light', name: 'Drum light', size: { w: 8, d: 8, h: 5 }, now: 'hsl(210, 4%, 78%)' }),
  // Laundry
  // The washer and dryer stand against the laundry's east wall.
  thing('Washer', 566, 50.25, 270, { id: 'washer' }), thing('Dryer', 566, 78.25, 270, { id: 'dryer' }),
  // A bright LED bulb that opens into three panels, in a porcelain lampholder high on the laundry's north wall by the door. It has a pull chain and no switch.
  thing('Sconces', 624, 93.75, 180, { id: 'laundry-light', name: '3 panel LED bulb', size: { w: 20, d: 10, h: 20 }, elev: 58 }),
  // A bare bulb where the roof over the way from the laundry to the garage ends.
  thing('Ceiling light', 674.5, 88.75, 0, { id: 'passage-light', name: 'Bare bulb', size: { w: 4.5, d: 4.5, h: 6 } }),
  // One flood light on the house wall by the patio slider.
  thing('Sconces', 566, 234, 270, { id: 'patio-light', name: 'Flood light', size: { w: 6, d: 8, h: 9 }, elev: 73 }),
 
  // Everywhere else
  // The top is 23.5 below the ceiling.
  thing('Evaporative cooler', 5.5, 280, 270, { id: 'living-cooler', elev: 68.75 }),
  thing('Ceiling fan', 499.75, 262.375, 0, { id: 'family-fan', size: { w: 24, d: 24, h: 14 }, now: 'hsl(0, 0%, 96%)' }), thing('Air vent', 292, 173, 180, { id: 'furnace-return-1', name: 'Return grille', size: { w: 20, d: 0.6, h: 9.5 }, elev: 1 }),
  thing('Air vent', 316, 173, 180, { id: 'furnace-return-2', name: 'Return grille', size: { w: 20, d: 0.6, h: 9.5 }, elev: 1 }),
  thing('Air vent', 425.25, 208.75, 0, { id: 'family-vent', size: { w: 18.5, d: 0.6, h: 9 }, elev: 88 }),
  thing('Sconces', 307.125, 136, 0, { id: 'hallway-sconce', size: { w: 4.5, d: 4.5, h: 7.5 }, elev: 70 }),
  // The primary bedroom and bedroom 3 have no lights built in.
  // Bedroom 2 has two glass globes high on its west wall, over the closet and by the door, and no light on the ceiling.
  thing('Sconces', 148.5, 25, 90, { id: 'bedroom-2-globe-1', name: 'Globe light', size: { w: 7, d: 8, h: 7 }, elev: 84 }),
  thing('Sconces', 148.5, 121.5, 90, { id: 'bedroom-2-globe-2', name: 'Globe light', size: { w: 7, d: 8, h: 7 }, elev: 84 }),
 
  thing('Air vent', 161.25, 178, 0, { id: 'living-vent', size: { w: 18.5, d: 0.6, h: 9 }, elev: 88.5 }),
  // A guess: the bedrooms are fed from over the lowered hall ceiling.
  thing('Air vent', 178.5, 154.75, 90, { id: 'bedroom-2-vent' }), thing('Air vent', 206.375, 130.5, 180, { id: 'bedroom-3-vent' }), thing('Air vent', 450.5, 155, 270, { id: 'primary-vent' }),
  // Switches
  switch3('entry-switch', 314.75, 283.25, 0, 47.5), switch1('family-switch', 452, 208.75, 0, 47.5, TOGGLE), switch1('hall-switch', 397.875, 173, 180, 45.5, TOGGLE), switch1('primary-switch', 450.5, 135.75, 270, 48),
  switch2('hall-bath-switch', 333.875, 130.5, 180, 44),
  // A guess
  switch1('bedroom-2-switch', 173, 136, 0, 47.5, TOGGLE), switch1('bedroom-3-switch', 226.5, 130.5, 180, 47.5, TOGGLE),
  // Outlets
  outlet('hall-bath-outlet', 305, 100, 270, 42), outlet('primary-outlet-1', 406.75, 84.375, 270, 12), outlet('bar-outlet', 406, 213.875, 270, 12), outlet('front-outlet', 113.25, 350.25, 0, 11),
  thing('Power outlet', 400.5, 195.75, 90, { id: 'kitchen-outlet', name: 'Outlet and switch', size: { w: 4.5, d: 0.3, h: 4.5 }, elev: 43.75 }),
  // A guess
  ...GUESSED_OUTLETS.map(([id, x, y, rot]) => outlet(id, x, y, rot, 12)),
  outlet('laundry-outlet', 566, 64.25, 270, 40),
];

/** Where things stand whose place is a guess, marked on the drawings so nobody cuts a hole by them. Once one is moved it is taken as known. */
const GUESSED = new Map(THINGS.filter((t) => [...GUESSED_OUTLETS.map(([id]) => id), 'laundry-outlet', 'bedroom-2-switch', 'bedroom-3-switch', 'bedroom-2-vent', 'bedroom-3-vent', 'primary-vent'].includes(t.id)).map((t) => [t.id, t]));
export const isGuess = (t: Thing) => { const g = GUESSED.get(t.id); return !!g && g.x === t.x && g.y === t.y; };

/** What is planned for the primary bath. It comes as a saved look, so the house itself starts out as it is. */
export const PLANNED_BATH: Pick<Combo, 'roomId' | 'cover' | 'extras' | 'things'> = {
  roomId: 'primary-bath',
  cover: { floor: { optionId: 'floor-champagne-limestone', layout: 'half' }, walls: { optionId: 'paint-reef-green' } },
  extras: [{ optionId: 'install-allowance' }, { optionId: 'valve-moen-2520' }],
  things: [
    PRIMARY_TUB,
    thing('Tub surround', 305, 35, 270, { id: 'primary-surround', on: 'primary-tub', optionId: 'surround-aloha', size: AROUND }),
    thing('Tub/shower trim', 318.625, 5.5, 0, { id: 'primary-trim', on: 'primary-tub', optionId: 'trim-moen-align' }),
    thing('Tub door', 330.25, 35, 270, { id: 'primary-tub-door', on: 'primary-tub', optionId: 'door-esstdg' }),
    thing(WALL_AREA, 353.375, 64.5, 180, { id: 'primary-accent', optionId: 'wallpaper-cassava', size: { w: 38, d: 0.25, h: 120 }, custom: true }),
    thing('Toilet', 352.375, 64.5, 180, { id: 'primary-toilet', optionId: 'toilet-cadet3' }),
    thing('Vanity', 386.375, 64.5, 180, { id: 'primary-vanity', optionId: 'vanity-tcyo-30' }),
    thing('Sink faucet', 386.375, 61.5, 180, { id: 'primary-faucet', on: 'primary-vanity', optionId: 'faucet-homemystique' }),
    thing('Mirror', 386.375, 64.5, 180, { id: 'primary-mirror', on: 'primary-vanity', elev: 43, optionId: 'mirror-adrinfly' }),
    thing('Sconces', 386.375, 64.5, 180, { id: 'primary-sconces', on: 'primary-vanity', elev: 70, repeat: { count: 2, spacing: 15 }, optionId: 'sconce-matrix' }),
    thing('Exhaust fan', 349.5, 24.625, 0, { id: 'primary-fan', optionId: 'fan-broan' }),
    ...PRIMARY_BARS, ...PRIMARY_PLATES,
  ],
};

export const defaultHouse = (): House => structuredClone({
  walls: WALLS, openings: OPENINGS, rooms: ROOMS, things: THINGS,
  low: [
    { id: 'hall', x0: 181.25, y0: 133.25, x1: 447.75, y1: 175.25, h: 84 }, { id: 'furnace', x0: 277.25, y0: 175.25, x1: 306, y1: 215.25, h: 84 }, { id: 'heater', x0: 306, y0: 175.25, x1: 329.5, y1: 202.25, h: 84 }, { id: 'passage', x0: 403.25, y0: 175.25, x1: 447.75, y1: 206, h: 84 },
    { id: 'laundry', x0: 563.25, y0: 33, x1: 712.375, y1: 95.25, h: 79 }, { id: 'garage', x0: 712.375, y0: 33, x1: 946.75, y1: 348, h: 80 },
  ],
  roof: { x: 226.75, low: 96.5, left: 0.05, right: 0.049 },
});

/** Walls between the house and the outdoors. */
export const OUTER = new Set(['front-stucco', 'front', 'front-block', 'back', 'end', 'patio-side']);
/** The trim around a door frame is this wide, as measured. */
export const TRIM = 1.5;
/** Doors that reach the floor have trim around them. Windows, sliding glass to the outdoors, open doorways and the garage door don't. */
export const hasTrim = (o: Opening) => (OUTER.has(o.wall) ? o.kind === 'door' : o.sill < 8 && ['door', 'closet', 'slider'].includes(o.kind));

/** Where the slabs over the house and garage go, for anything that draws the outside. Heights are to the top, at the low point. */
export const ROOFS = {
  house: { x0: -20, x1: 574, y0: -32, y1: 353.75, thick: 11 },
  porch: { x0: 103.5, x1: 574, y0: 353.75, y1: 407.75 },
  garage: [{ x0: 564, y0: 30, x1: 712.375, y1: 99.25 }, { x0: 710.375, y0: 30, x1: 949.75, y1: 352.75 }],
  garageTop: 82, garageThick: 3,
};
