import { makeLookup } from '../model/budget';
import { categoryDef, WALL_AREA } from '../model/categories';
import { lookOf } from '../model/presets';
import { faces } from '../model/structure';
import { shapeOf } from '../model/things';
import type { Cover, HouseLook, Project, RoomType, Thing } from '../model/types';
import { sampleId } from './samples';

/** Whole-house looks to start from, each made for this house: every finish inside it, and its furniture placed clear of the doors. */
export interface BuiltIn { id: string; name: string; note: string; look: (p: Project) => HouseLook }

/** How a room is finished. Walls take paint or paper; panels or tile can run along the bottom of every wall, from the floor up. */
interface Finish { floor: string; floorLayout?: Cover['layout']; walls: string; ceiling: string; trim?: string; lower?: { id: string; h: number; layout?: Cover['layout'] }; accent?: Record<string, string> }

interface Spec {
  /** For every room, then by kind of room, then by room. */
  rooms: { all: Finish; types?: Partial<Record<RoomType, Partial<Finish>>>; ids?: Record<string, Partial<Finish>> };
  /** A product for every fixture of a kind, then for some by their id. */
  kinds: Record<string, string>;
  ids?: Record<string, string>;
  /** The counters on cabinets and bars, and the tops of vanities. */
  counter: string;
  vanityTop: string;
  doors: { door: string; closet: string };
  /** Tile on a tub surround, and the stock piece a cabinet is, by its id. */
  tops?: Record<string, string>;
  pieces?: Record<string, string>;
  furnish: Thing[];
}

/** Put a spec on what the house has. Parts it says nothing about keep what the house has. */
function built(p: Project, spec: Spec): HouseLook {
  const look = lookOf(p), lookup = makeLookup(p.catalog), all = faces(p);
  for (const r of p.rooms) {
    if (!look.rooms[r.id]) continue;
    const f: Finish = { ...spec.rooms.all, ...spec.rooms.types?.[r.type], ...spec.rooms.ids?.[r.id] };
    const cover: Record<string, Cover> = { floor: { optionId: f.floor, ...(f.floorLayout ? { layout: f.floorLayout } : {}) }, walls: { optionId: f.walls }, ceiling: { optionId: f.ceiling } };
    for (const face of all) {
      if (face.room !== r.id || !face.strips.length) continue;
      const accent = f.accent?.[face.id];
      if (accent) cover[face.id] = { optionId: accent };
      else if (f.lower) cover[face.id] = { optionId: f.lower.id, ...(f.lower.layout ? { layout: f.lower.layout } : {}), area: { c0: Math.min(...face.strips.map((s) => s.c0)), c1: Math.max(...face.strips.map((s) => s.c1)), b: 0, t: f.lower.h } };
    }
    look.rooms[r.id] = { cover, ...(f.trim ? { trimId: f.trim } : {}) };
  }
  for (const t of p.things) {
    const l = look.things[t.id];
    if (!l) continue;
    const area = t.category === WALL_AREA ? lookup(t.optionId)?.category : undefined, shape = shapeOf(t);
    const id = spec.ids?.[t.id] ?? (area === 'Backsplash' ? spec.kinds.Backsplash : area === 'Cabinets' ? spec.kinds.Cabinets : spec.kinds[t.category]);
    if (id) l.optionId = id;
    if (shape === 'cabinetBase' || shape === 'ledge') l.topId = spec.counter;
    if (shape === 'vanity') l.topId = spec.vanityTop;
    if (spec.tops?.[t.id]) l.topId = spec.tops[t.id];
    if (spec.pieces?.[t.id]) l.piece = spec.pieces[t.id];
  }
  for (const o of p.openings) {
    if (!look.doors[o.id]) continue;
    if (o.kind === 'door') look.doors[o.id] = { optionId: spec.doors.door };
    if (o.kind === 'closet') look.doors[o.id] = { optionId: spec.doors.closet };
  }
  look.furnish = spec.furnish;
  return look;
}

/** A sample by its kind and name. */
const S = (category: string, name: string) => sampleId(category, name);

/** Sizes of the pieces placed here, so they can be set down by their middle. */
const SIZES: Record<string, { w: number; d: number; h: number }> = {};
function sizes(list: [string, string, number, number, number][]) { for (const [c, n, w, d, h] of list) SIZES[`${c}|${n}`] = { w, d, h }; }

/**
 * A piece of furniture by its middle, at its own size, turned by `rot` degrees clockwise. At 0 its back is toward the top of the plan.
 * Pieces on a wall are placed by the middle of their back, on the face of the wall.
 */
function piece(id: string, category: string, name: string, x: number, y: number, rot: number, more: { elev?: number; on?: string; w?: number; h?: number; onWall?: boolean } = {}): Thing {
  const o = SIZES[`${category}|${name}`], d = o?.d ?? categoryDef(category).size?.d ?? 12, back = [[0, -1], [1, 0], [0, 1], [-1, 0]][Math.round(rot / 90) % 4];
  const along = more.onWall ? 0 : d / 2;
  return {
    id, category, optionId: S(category, name), x: x + back[0] * along, y: y + back[1] * along, rot, elev: more.elev ?? categoryDef(category).elev ?? 0,
    size: { w: more.w ?? o?.w ?? 24, d, h: more.h ?? o?.h ?? 24 }, ...(more.w || more.h ? { custom: true } : {}), ...(more.on ? { on: more.on } : {}),
  };
}

sizes([
  ['Bookcase', 'Dark walnut library bookcase, 84 in.', 36, 14, 84], ['Bookcase', 'Dark walnut record shelf, 48 in.', 48, 16, 36],
  ['Rug', 'Oxblood Persian rug, 9 x 6 ft', 108, 72, 0.5], ['Rug', 'Oxblood Persian rug, 8 x 5 ft', 96, 60, 0.5], ['Rug', 'Navy Persian rug, 8 x 5 ft', 96, 60, 0.5],
  ['Rug', 'Green Persian rug, 8 x 5 ft', 96, 60, 0.5], ['Rug', 'Blush Persian rug, 6 x 4 ft', 72, 48, 0.5], ['Rug', 'Rust Persian runner, 8 x 2.5 ft', 96, 30, 0.5],
  ['Coffee table', 'Dark walnut trunk coffee table', 48, 26, 18], ['Coffee table', 'Dark walnut drum side table', 20, 20, 24], ['Sofa', 'Chesterfield sofa, oxblood leather', 88, 38, 30],
  ['Armchair', 'Leather club chair, cognac', 33, 35, 31], ['Armchair', 'Velvet wingback chair, forest green', 31, 34, 42], ['Armchair', 'Velvet wingback chair, oxblood', 31, 34, 42],
  ['Floor lamp', 'Aged brass floor lamp', 15, 15, 62], ['Table lamp', 'Aged brass column lamp', 12, 12, 24], ['Table lamp', 'Brass desk lamp', 10, 10, 18], ['Table lamp', 'Crystal table lamp', 11, 11, 20],
  ['Plant', 'Fiddle leaf fig', 26, 26, 72], ['Plant', 'Tall leafy plant', 28, 28, 66], ['Hanging plant', 'Hanging Boston fern', 18, 18, 34], ['Hanging plant', 'Hanging pothos', 14, 14, 40],
  ['Curtains', 'Velvet curtains, forest green', 84, 4, 90], ['Curtains', 'Velvet curtains, oxblood', 84, 4, 90], ['Curtains', 'Velvet curtains, ink navy', 84, 4, 90], ['Curtains', 'Velvet curtains, blush', 84, 4, 90],
  ['Wall art', 'Landscape oil painting, 40 x 28 in.', 40, 1.5, 28], ['Wall art', 'Portrait oil painting, 24 x 30 in.', 24, 1.5, 30], ['Wall art', 'Botanical print, 14 x 18 in.', 14, 1.2, 18],
  ['Dresser', 'Dark walnut hall chest', 40, 15, 32], ['Dresser', 'Dark walnut sideboard', 60, 18, 34], ['Dresser', 'Dark walnut media console, 60 in.', 60, 18, 24], ['Dresser', 'Dark walnut record console, 60 in.', 60, 18, 26],
  ['Dresser', 'Ivory closet island, 48 x 22 in.', 48, 22, 36], ['Desk', 'Ivory dressing table, 42 in.', 42, 20, 30],
  ['Dining table', 'Dark walnut dining table, 60 x 36 in.', 60, 36, 30], ['Chair', 'Dark walnut dining chair', 19, 20, 36],
  ['Bed', 'Dark walnut panel bed, queen, oxblood bedding', 64, 86, 50], ['Nightstand', 'Dark walnut nightstand', 20, 16, 26], ['Desk', 'Dark walnut library desk, 54 in.', 54, 26, 30],
  ['TV', 'Picture-frame 55 in. TV', 49, 2, 28.5], ['Speaker', 'Walnut floor-standing speaker', 10, 13, 40], ['Decor', 'Walnut turntable', 17, 14, 5],
  ['Decor', 'Decanter and bottles on a brass tray', 12, 12, 13], ['Decor', 'Coupe glasses on a brass tray', 12, 12, 5],
  ['Ottoman', 'Tufted leather ottoman, cognac', 24, 18, 16], ['Ottoman', 'Blush velvet tufted stool, round', 17, 17, 18], ['Bar cart', 'Aged brass bar cart', 30, 17, 32],
  ['Closet system', 'Ivory closet, double hanging', 36, 24, 84], ['Closet system', 'Ivory closet, long hanging', 30, 24, 84], ['Closet system', 'Ivory closet, shoe shelves', 30, 16, 84],
  ['Closet system', 'Ivory closet, bags and sweaters', 48, 16, 84], ['Floor mirror', 'Brass full-length floor mirror', 30, 1.5, 68], ['Floor mirror', 'Gilded oval mirror', 24, 1.5, 32],
  ['Strip light', 'Warm LED strip under cupboards', 36, 1.2, 0.6], ['Strip light', 'Warm LED uplight strip', 34, 1.2, 0.6],
  ['Picture light', 'Aged brass picture light, 16 in.', 16, 6, 5], ['Picture light', 'Aged brass picture light, 24 in.', 24, 6, 5], ['Uplight', 'Bronze floor uplight', 6, 6, 5],
  ['Tub door', 'Sheer linen shower curtain, ivory', 60, 2, 60], ['Tub door', 'Aged brass framed glass shower door', 60, 2, 58],
]);

const BOOKS = 'Dark walnut library bookcase, 84 in.', LAMP = 'Aged brass column lamp', FLOOR_LAMP = 'Aged brass floor lamp', CHAIR = 'Dark walnut dining chair';
const LANDSCAPE = 'Landscape oil painting, 40 x 28 in.', PORTRAIT = 'Portrait oil painting, 24 x 30 in.', PRINT = 'Botanical print, 14 x 18 in.';
const ART_LIGHT = 'Aged brass picture light, 24 in.', SMALL_ART_LIGHT = 'Aged brass picture light, 16 in.', UNDER = 'Warm LED strip under cupboards', UP = 'Warm LED uplight strip';

/**
 * Light comes first from what it falls on: strips washing up the bookcases and under the kitchen shelves, lights over the paintings, cans in the corners and lamps,
 * with the ceiling lights left for when they are wanted, and none in the bedrooms.
 */
const ACADEMIA_FURNISH: Thing[] = [
  // Living room: a conversation first, a sofa and two club chairs across a trunk with two wingbacks at its end, before a wall of books lit from above.
  // The TV hangs on the west wall over a low console, where the wingbacks face it and the sofa can turn to it.
  ...[24, 60, 96, 132, 168, 204].flatMap((x, i) => [
    piece(`da-books-${i + 1}`, 'Bookcase', BOOKS, x, 191.75, 0),
    piece(`da-books-light-${i + 1}`, 'Strip light', UP, x, 194, 0, { elev: 84, on: `da-books-${i + 1}` }),
  ]),
  piece('da-living-rug', 'Rug', 'Oxblood Persian rug, 9 x 6 ft', 118, 266, 0),
  piece('da-trunk', 'Coffee table', 'Dark walnut trunk coffee table', 118, 266, 0),
  piece('da-sofa', 'Sofa', 'Chesterfield sofa, oxblood leather', 118, 316, 180),
  piece('da-club-1', 'Armchair', 'Leather club chair, cognac', 89, 218, 0),
  piece('da-club-2', 'Armchair', 'Leather club chair, cognac', 147, 218, 0),
  piece('da-drum', 'Coffee table', 'Dark walnut drum side table', 118, 212, 0),
  piece('da-drum-lamp', 'Table lamp', LAMP, 118, 212, 0, { elev: 24, on: 'da-drum' }),
  piece('da-wing-1', 'Armchair', 'Velvet wingback chair, forest green', 198, 246, 90),
  piece('da-wing-2', 'Armchair', 'Velvet wingback chair, forest green', 198, 286, 90),
  piece('da-living-lamp-1', 'Floor lamp', FLOOR_LAMP, 62, 322, 0),
  piece('da-living-lamp-2', 'Floor lamp', FLOOR_LAMP, 224, 266, 0),
  piece('da-tv-console', 'Dresser', 'Dark walnut media console, 60 in.', 5.5, 265, 270, { onWall: true }),
  piece('da-tv', 'TV', 'Picture-frame 55 in. TV', 5.5, 265, 270, { elev: 40, onWall: true }),
  piece('da-living-plant', 'Plant', 'Fiddle leaf fig', 22, 334, 0),
  piece('da-living-uplight', 'Uplight', 'Bronze floor uplight', 22, 316, 0),
  piece('da-living-art', 'Wall art', LANDSCAPE, 267.25, 236, 90, { elev: 50, onWall: true }),
  piece('da-living-art-light', 'Picture light', ART_LIGHT, 267.25, 236, 90, { elev: 79, onWall: true }),
  piece('da-living-curtains-1', 'Curtains', 'Velvet curtains, forest green', 170, 351, 180, { w: 110, h: 90, onWall: true }),
  piece('da-living-curtains-2', 'Curtains', 'Velvet curtains, forest green', 244.5, 351, 180, { w: 62, h: 90, onWall: true }),
  // Kitchen, for cocktails: the coffee station becomes a bar under a glass-front cupboard, lit from under it, and a light under the open shelves.
  piece('da-bar-light', 'Strip light', UNDER, 283, 239.3, 270, { elev: 53.4, w: 22 }),
  piece('da-bar-bottles', 'Decor', 'Decanter and bottles on a brass tray', 281, 233.5, 270, { elev: 36, on: 'coffee-station', w: 11 }),
  piece('da-bar-glasses', 'Decor', 'Coupe glasses on a brass tray', 281, 245, 270, { elev: 36, on: 'coffee-station', w: 11 }),
  piece('da-shelf-light', 'Strip light', UNDER, 374.5, 195, 0, { elev: 52.1, w: 34 }),
  // Entry: a chest under a lit portrait, with a lamp, a runner inside the door and a palm in the corner.
  piece('da-hall-chest', 'Dresser', 'Dark walnut hall chest', 384, 343.5, 180),
  piece('da-hall-chest-lamp', 'Table lamp', LAMP, 370, 343.5, 180, { elev: 32, on: 'da-hall-chest' }),
  piece('da-entry-art', 'Wall art', PORTRAIT, 392, 351, 180, { elev: 46, onWall: true }),
  piece('da-entry-art-light', 'Picture light', SMALL_ART_LIGHT, 392, 351, 180, { elev: 77, onWall: true }),
  piece('da-entry-runner', 'Rug', 'Rust Persian runner, 8 x 2.5 ft', 345, 318, 0),
  piece('da-entry-plant', 'Plant', 'Tall leafy plant', 420, 334, 0),
  // Family room, for dining: a walnut table on a green rug, a sideboard under a lit landscape, a bar cart, and velvet at the slider.
  piece('da-dining-rug', 'Rug', 'Green Persian rug, 8 x 5 ft', 493, 276, 0),
  piece('da-table', 'Dining table', 'Dark walnut dining table, 60 x 36 in.', 493, 276, 0),
  piece('da-chair-1', 'Chair', CHAIR, 478, 247, 0), piece('da-chair-2', 'Chair', CHAIR, 508, 247, 0),
  piece('da-chair-3', 'Chair', CHAIR, 478, 305, 180), piece('da-chair-4', 'Chair', CHAIR, 508, 305, 180),
  piece('da-chair-5', 'Chair', CHAIR, 452, 276, 270),
  piece('da-sideboard', 'Dresser', 'Dark walnut sideboard', 493, 342, 180),
  piece('da-sideboard-lamp-1', 'Table lamp', LAMP, 470, 342, 180, { elev: 34, on: 'da-sideboard' }),
  piece('da-sideboard-lamp-2', 'Table lamp', LAMP, 516, 342, 180, { elev: 34, on: 'da-sideboard' }),
  piece('da-dining-art', 'Wall art', LANDSCAPE, 493, 351, 180, { elev: 44, onWall: true }),
  piece('da-dining-art-light', 'Picture light', ART_LIGHT, 493, 351, 180, { elev: 73, onWall: true }),
  piece('da-bar-cart', 'Bar cart', 'Aged brass bar cart', 540, 234, 90),
  piece('da-slider-curtains', 'Curtains', 'Velvet curtains, oxblood', 548.5, 300, 90, { w: 112, h: 90, onWall: true }),
  // Hall: a runner and two prints between the doors.
  piece('da-hall-runner', 'Rug', 'Rust Persian runner, 8 x 2.5 ft', 300, 160, 0),
  piece('da-hall-print-1', 'Wall art', PRINT, 240, 141.75, 0, { elev: 52, onWall: true }),
  piece('da-hall-print-2', 'Wall art', PRINT, 272, 141.75, 0, { elev: 52, onWall: true }),
  // Primary bedroom, now a study and listening room: a record console between speakers under a lit landscape, a club chair and ottoman across from them,
  // a desk under the window, and records on the west wall.
  piece('da-music-rug', 'Rug', 'Navy Persian rug, 8 x 5 ft', 495, 92, 90),
  piece('da-record-console', 'Dresser', 'Dark walnut record console, 60 in.', 548.5, 92, 90, { onWall: true }),
  piece('da-turntable', 'Decor', 'Walnut turntable', 539.5, 80, 90, { elev: 26, on: 'da-record-console' }),
  piece('da-speaker-1', 'Speaker', 'Walnut floor-standing speaker', 541.5, 50, 90),
  piece('da-speaker-2', 'Speaker', 'Walnut floor-standing speaker', 541.5, 134, 90),
  piece('da-music-art', 'Wall art', LANDSCAPE, 548.5, 92, 90, { elev: 50, onWall: true }),
  piece('da-music-art-light', 'Picture light', ART_LIGHT, 548.5, 92, 90, { elev: 79, onWall: true }),
  piece('da-music-chair', 'Armchair', 'Leather club chair, cognac', 470, 92, 270),
  piece('da-music-ottoman', 'Ottoman', 'Tufted leather ottoman, cognac', 500, 92, 270),
  piece('da-music-drum', 'Coffee table', 'Dark walnut drum side table', 470, 122, 0),
  piece('da-music-lamp', 'Table lamp', LAMP, 470, 122, 0, { elev: 24, on: 'da-music-drum' }),
  piece('da-music-floor-lamp', 'Floor lamp', FLOOR_LAMP, 456, 64, 0),
  piece('da-records', 'Bookcase', 'Dark walnut record shelf, 48 in.', 397.75, 92, 270, { onWall: true }),
  piece('da-study-desk', 'Desk', 'Dark walnut library desk, 54 in.', 448, 18.5, 0),
  piece('da-study-chair', 'Chair', CHAIR, 448, 42, 180),
  piece('da-study-lamp', 'Table lamp', 'Brass desk lamp', 468, 14, 0, { elev: 30, on: 'da-study-desk' }),
  piece('da-music-plant', 'Plant', 'Tall leafy plant', 532, 24, 0),
  piece('da-music-uplight', 'Uplight', 'Bronze floor uplight', 512, 12, 0),
  piece('da-primary-curtains', 'Curtains', 'Velvet curtains, ink navy', 448, 5.5, 0, { w: 108, h: 90, onWall: true }),
  // Bedroom 2, for guests: a queen bed on the west wall under a lit landscape, a chest across from the window, and a wingback by it.
  piece('da-guest-rug', 'Rug', 'Oxblood Persian rug, 8 x 5 ft', 70, 100, 90),
  piece('da-guest-bed', 'Bed', 'Dark walnut panel bed, queen, oxblood bedding', 48.5, 100, 270),
  piece('da-guest-stand-1', 'Nightstand', 'Dark walnut nightstand', 13.5, 57, 270),
  piece('da-guest-stand-2', 'Nightstand', 'Dark walnut nightstand', 13.5, 143, 270),
  piece('da-guest-lamp-1', 'Table lamp', LAMP, 13.5, 57, 270, { elev: 26, on: 'da-guest-stand-1' }),
  piece('da-guest-lamp-2', 'Table lamp', LAMP, 13.5, 143, 270, { elev: 26, on: 'da-guest-stand-2' }),
  piece('da-guest-bed-art', 'Wall art', LANDSCAPE, 5.5, 100, 270, { elev: 56, onWall: true }),
  piece('da-guest-art-light', 'Picture light', ART_LIGHT, 5.5, 100, 270, { elev: 85, onWall: true }),
  piece('da-guest-chest', 'Dresser', 'Dark walnut chest of drawers', 70, 169.75, 180),
  piece('da-guest-chair', 'Armchair', 'Velvet wingback chair, oxblood', 96, 23, 0),
  piece('da-guest-floor-lamp', 'Floor lamp', FLOOR_LAMP, 68, 15, 0),
  piece('da-guest-curtains', 'Curtains', 'Velvet curtains, oxblood', 99, 5.5, 0, { w: 76, h: 90, onWall: true }),
  // Bedroom 3, a walk-in closet: rails and shoe shelves down the east wall, bags and sweaters in the alcove, a dressing table by the slider,
  // an island in the middle and a full-length mirror by the door, each unit lit under its top shelf.
  piece('da-closet-rug', 'Rug', 'Blush Persian rug, 6 x 4 ft', 222, 92, 90),
  piece('da-closet-hanging', 'Closet system', 'Ivory closet, double hanging', 287.75, 58, 90, { onWall: true }),
  piece('da-closet-long', 'Closet system', 'Ivory closet, long hanging', 287.75, 91, 90, { onWall: true }),
  piece('da-closet-shoes', 'Closet system', 'Ivory closet, shoe shelves', 287.75, 121, 90, { onWall: true }),
  piece('da-closet-shelves', 'Closet system', 'Ivory closet, bags and sweaters', 146.5, 107, 270, { onWall: true }),
  piece('da-closet-island', 'Dresser', 'Ivory closet island, 48 x 22 in.', 222, 92, 90),
  piece('da-dressing-table', 'Desk', 'Ivory dressing table, 42 in.', 175.75, 40, 270, { onWall: true }),
  piece('da-dressing-mirror', 'Floor mirror', 'Gilded oval mirror', 175.75, 40, 270, { elev: 42, onWall: true }),
  piece('da-dressing-lamp', 'Table lamp', 'Crystal table lamp', 185, 25, 270, { elev: 30, on: 'da-dressing-table' }),
  piece('da-dressing-stool', 'Ottoman', 'Blush velvet tufted stool, round', 206, 40, 270),
  piece('da-closet-mirror', 'Floor mirror', 'Brass full-length floor mirror', 245, 136.25, 180, { onWall: true }),
  piece('da-closet-curtains', 'Curtains', 'Velvet curtains, blush', 234, 5.5, 0, { w: 84, h: 90, onWall: true }),
  // Hall bath: a sky painted on the ceiling around the skylight, ferns hung where the light falls, blush plaster and zellige, and a sheer curtain at the tub.
  piece('da-hall-curtain', 'Tub door', 'Sheer linen shower curtain, ivory', 366.25, 106.25, 90, { elev: 16, w: 58, h: 62, onWall: true }),
  piece('da-hall-fern', 'Hanging plant', 'Hanging Boston fern', 308, 86, 0, { h: 24 }),
  piece('da-hall-pothos', 'Hanging plant', 'Hanging pothos', 384, 84, 0, { h: 26 }),
  // Ensuite: bottle green tile, black marble and brass, behind a framed glass door.
  piece('da-primary-door', 'Tub door', 'Aged brass framed glass shower door', 319.25, 35.5, 270, { elev: 16, w: 58, h: 58, onWall: true }),
];

const ACADEMIA: Spec = {
  rooms: {
    all: {
      floor: S('Floor', 'Dark walnut engineered hardwood, 5 x 48 in.'), floorLayout: 'half', walls: S('Wall paint', 'Parchment'), ceiling: S('Ceiling', 'Ceiling paint, old ivory'),
      trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., tobacco'),
    },
    types: {
      bath: { walls: S('Wall paint', 'Parchment'), trim: undefined },
      laundry: { floor: S('Floor', 'Aged terracotta tile, 8 x 8 in.'), floorLayout: 'grid', walls: S('Wall paint', 'Moss'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., parchment') },
    },
    ids: {
      living: {
        walls: S('Wall paint', 'Library green'), ceiling: S('Ceiling', 'Ceiling paint, parchment'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., library green'),
        lower: { id: S('Wainscoting', 'Raised panel wainscoting, 40 in., library green'), h: 40 },
      },
      entry: {
        walls: S('Accent wallpaper', 'Library stripe wallpaper'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., library green'),
        lower: { id: S('Wainscoting', 'Raised panel wainscoting, 40 in., library green'), h: 40 },
      },
      hall: {
        walls: S('Accent wallpaper', 'Library stripe wallpaper'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., library green'),
        lower: { id: S('Wainscoting', 'Raised panel wainscoting, 40 in., library green'), h: 40 },
      },
      family: {
        walls: S('Accent wallpaper', 'Oxblood damask wallpaper'), ceiling: S('Ceiling', 'Ceiling paint, parchment'),
        lower: { id: S('Wainscoting', 'Raised panel wainscoting, 40 in., tobacco'), h: 40 },
      },
      kitchen: { trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., parchment') },
      'primary-bedroom': {
        walls: S('Wall paint', 'Ink navy'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., ink navy'),
        // Paper on the wall behind the records.
        accent: { 'patio-side-': S('Accent wallpaper', 'Ink botanical wallpaper') },
      },
      'bedroom-2': { walls: S('Accent wallpaper', 'Forest damask wallpaper'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., library green') },
      'bedroom-3': { walls: S('Wall paint', 'Blush limewash'), ceiling: S('Ceiling', 'Ceiling paint, old ivory'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., parchment') },
      'hall-bath': {
        floor: S('Floor', 'Blush terrazzo, 24 x 24 in.'), floorLayout: 'grid', walls: S('Wall paint', 'Blush limewash'), ceiling: S('Ceiling', 'Painted sky ceiling'),
        lower: { id: S('Wall tile', 'Blush zellige tile, 4 x 4 in.'), h: 42 },
      },
      'primary-bath': {
        floor: S('Floor', 'Nero Marquina marble, 12 x 24 in.'), floorLayout: 'half', walls: S('Wall paint', 'Parchment'),
        lower: { id: S('Wall tile', 'Bottle green glazed tile, 3 x 12 in.'), h: 48, layout: 'half' },
      },
    },
  },
  kinds: {
    Cabinets: S('Cabinets', 'Cream inset shaker cabinets'), Cupboards: S('Cupboards', 'Cream inset shaker cupboards'), 'Tall cabinet': S('Tall cabinet', 'Cream inset shaker pantry'),
    Backsplash: S('Backsplash', 'Honed Calacatta marble slab'), 'Kitchen sink': S('Kitchen sink', 'White fireclay sink'), 'Kitchen faucet': S('Kitchen faucet', 'Brass faucet'),
    Vanity: S('Vanity', 'Dark walnut shaker vanity, 30 in.'), 'Sink faucet': S('Sink faucet', 'Brushed gold faucet'), 'Tub/shower trim': S('Tub/shower trim', 'Brushed gold trim'),
    'Towel bar': S('Towel bar', 'Brass towel bar'), 'Toilet paper holder': S('Toilet paper holder', 'Brass holder'), Sconces: S('Sconces', 'Aged brass globe sconce'),
    'Ceiling light': S('Ceiling light', 'Alabaster bowl pendant'), 'Ceiling fan': S('Ceiling fan', 'Walnut fan'),
    'Wall shelf': S('Wall shelf', 'Dark walnut shelf on brass brackets'), 'Hanging shelf': S('Hanging shelf', 'Dark walnut shelf on brass rods'),
  },
  ids: {
    'kitchen-pendant': S('Ceiling light', 'Aged brass schoolhouse pendant'), 'entry-light': S('Ceiling light', 'Aged brass globe chandelier'), 'laundry-light': S('Ceiling light', 'Aged brass flush light'),
    'primary-bedroom-light': S('Ceiling light', 'No ceiling light'), 'bedroom-2-light': S('Ceiling light', 'No ceiling light'), 'bedroom-3-light': S('Ceiling light', 'No ceiling light'),
    'hallway-sconce': S('Sconces', 'Alabaster uplight sconce'),
    'kitchen-shelf-1': S('Wall shelf', 'Aged brass bar shelf'), 'kitchen-shelf-3': S('Wall shelf', 'Aged brass bar shelf'),
    'hall-vanity': S('Vanity', 'Cream shaker vanity, 30 in.'), 'hall-wide-mirror': S('Mirror', 'Aged brass oval mirror'), 'primary-wide-mirror': S('Mirror', 'Aged brass rectangular mirror'),
  },
  tops: { 'hall-surround': S('Wall tile', 'Blush zellige tile, 4 x 4 in.'), 'primary-surround': S('Wall tile', 'Bottle green glazed tile, 3 x 12 in.') },
  pieces: { 'coffee-cabinet': 'wall-glass' },
  counter: S('Countertop', 'Honed Calacatta marble'), vanityTop: S('Countertop', 'Honed Calacatta marble'),
  doors: { door: S('Interior door', 'Dark walnut six-panel door'), closet: S('Closet door', 'Dark walnut five-panel closet doors') },
  furnish: ACADEMIA_FURNISH,
};

export const PRESETS: BuiltIn[] = [
  {
    id: 'preset-dark-academia', name: 'Dark academia',
    note: 'A library to talk in, lit from its shelves; oxblood damask to dine in; a cream and marble kitchen for cocktails; a study for records; a blush walk-in closet; a hall bath under a painted sky and a bottle green ensuite.',
    look: (p) => built(p, ACADEMIA),
  },
];
