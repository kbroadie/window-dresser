import { makeLookup } from '../model/budget';
import { categoryDef, RAISED_BAR, WALL_AREA } from '../model/categories';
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
  /** The kitchen built again, in place of the one there. */
  kitchen?: Thing[];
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
  if (spec.kitchen) look.kitchen = spec.kitchen;
  return look;
}

/** A sample by its kind and name. */
const S = (category: string, name: string) => sampleId(category, name);
/** Colonial baseboard with crown molding to match, in a color. */
const TRIM = (color: string) => S('Baseboard & trim', `Colonial baseboard, 7-1/4 in., and 5 in. crown, ${color}`);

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
  ['Bookcase', 'Dark walnut library bookcase, 84 in.', 32, 12, 84],
  ['Rug', 'Oxblood Persian rug, 9 x 6 ft', 108, 72, 0.5], ['Rug', 'Oxblood Persian rug, 8 x 5 ft', 96, 60, 0.5], ['Rug', 'Navy Persian rug, 8 x 5 ft', 96, 60, 0.5],
  ['Rug', 'Green Persian rug, 8 x 5 ft', 96, 60, 0.5], ['Rug', 'Blush Persian rug, 6 x 4 ft', 72, 48, 0.5], ['Rug', 'Rust Persian runner, 8 x 2.5 ft', 96, 30, 0.5],
  ['Coffee table', 'Dark walnut coffee table, 44 in.', 44, 22, 16], ['Coffee table', 'Dark walnut round side table', 16, 16, 22], ['Sofa', 'Leather camelback sofa, oxblood', 78, 33, 31],
  ['Armchair', 'Leather club chair, cognac', 28, 30, 30], ['Armchair', 'Velvet wingback chair, forest green', 27, 29, 40], ['Armchair', 'Velvet wingback chair, oxblood', 27, 29, 40],
  ['Floor lamp', 'Aged brass floor lamp', 15, 15, 62], ['Table lamp', 'Aged brass column lamp', 12, 12, 24], ['Table lamp', 'Brass desk lamp', 10, 10, 18], ['Table lamp', 'Crystal table lamp', 11, 11, 20],
  ['Plant', 'Fiddle leaf fig', 26, 26, 72], ['Plant', 'Tall leafy plant', 28, 28, 66], ['Hanging plant', 'Hanging Boston fern', 18, 18, 34], ['Hanging plant', 'Hanging pothos', 14, 14, 40],
  ['Curtains', 'Velvet curtains, forest green', 84, 4, 90], ['Curtains', 'Velvet curtains, oxblood', 84, 4, 90], ['Curtains', 'Velvet curtains, ink navy', 84, 4, 90], ['Curtains', 'Velvet curtains, blush', 84, 4, 90],
  ['Wall art', 'Landscape oil painting, 40 x 28 in.', 40, 1.5, 28], ['Wall art', 'Portrait oil painting, 24 x 30 in.', 24, 1.5, 30], ['Wall art', 'Botanical print, 14 x 18 in.', 14, 1.2, 18],
  ['Dresser', 'Dark walnut console table', 44, 13, 30], ['Dresser', 'Dark walnut sideboard', 56, 16, 32], ['Dresser', 'Dark walnut record console, 56 in.', 56, 15, 24],
  ['Dresser', 'Dark walnut tall chest of drawers', 34, 17, 50], ['Dresser', 'Ivory closet island, 42 x 20 in.', 42, 20, 36], ['Desk', 'Ivory dressing table, 38 in.', 38, 18, 30],
  ['Dining table', 'Dark walnut dining table, 60 x 36 in.', 60, 36, 30], ['Chair', 'Dark walnut dining chair', 18, 19, 34],
  ['Bed', 'Dark walnut panel bed, queen, oxblood bedding', 62, 84, 46], ['Nightstand', 'Dark walnut nightstand', 18, 14, 25], ['Desk', 'Dark walnut writing desk, 48 in.', 48, 22, 30],
  ['TV', 'Picture-frame 55 in. TV on a walnut easel', 49, 24, 62], ['Speaker', 'Walnut floor-standing speaker', 8, 10, 40], ['Decor', 'Walnut turntable', 17, 14, 5],
  ['Decor', 'Decanter and bottles on a brass tray', 12, 12, 13],
  ['Ottoman', 'Tufted leather ottoman, cognac', 22, 16, 15], ['Ottoman', 'Blush velvet tufted stool, round', 17, 17, 18], ['Bar cart', 'Aged brass bar cart', 30, 17, 32],
  ['Closet system', 'Ivory closet, double hanging', 36, 24, 84], ['Closet system', 'Ivory closet, long hanging', 30, 24, 84], ['Closet system', 'Ivory closet, shoe shelves', 30, 16, 84],
  ['Closet system', 'Ivory closet, bags and sweaters', 48, 16, 84], ['Floor mirror', 'Brass full-length floor mirror', 30, 1.5, 68], ['Floor mirror', 'Gilded oval mirror', 24, 1.5, 32],
  ['Strip light', 'Warm LED strip under cupboards', 36, 1.2, 0.6], ['Strip light', 'Warm LED uplight strip', 34, 1.2, 0.6], ['Strip light', 'Violet cove light', 36, 4, 3],
  ['Picture light', 'Aged brass picture light, 16 in.', 16, 6, 5], ['Picture light', 'Aged brass picture light, 24 in.', 24, 6, 5], ['Uplight', 'Bronze floor uplight', 6, 6, 5],
  ['Tub door', 'Sheer linen shower curtain, ivory', 60, 2, 60], ['Tub door', 'Aged brass framed glass shower door', 60, 2, 58],
]);

const BOOKS = 'Dark walnut library bookcase, 84 in.', LAMP = 'Aged brass column lamp', FLOOR_LAMP = 'Aged brass floor lamp', CHAIR = 'Dark walnut dining chair', CLUB = 'Leather club chair, cognac';
const LANDSCAPE = 'Landscape oil painting, 40 x 28 in.', PORTRAIT = 'Portrait oil painting, 24 x 30 in.', PRINT = 'Botanical print, 14 x 18 in.', CONSOLE = 'Dark walnut console table', SIDE = 'Dark walnut round side table';
const ART_LIGHT = 'Aged brass picture light, 24 in.', SMALL_ART_LIGHT = 'Aged brass picture light, 16 in.', UNDER = 'Warm LED strip under cupboards', UP = 'Warm LED uplight strip', COVE = 'Violet cove light';

/** A bookcase against a wall with a strip on top washing the ceiling, by the middle of its back. */
const lit = (id: string, x: number, y: number, rot: number): Thing[] => {
  const t = piece(id, 'Bookcase', BOOKS, x, y, rot, { onWall: true }), across = rot % 180 === 0;
  return [t, piece(`${id}-light`, 'Strip light', UP, across ? x : x + (rot === 90 ? -2 : 2), across ? y + (rot === 0 ? 2 : -2) : y, rot, { elev: 84, on: id, w: 30 })];
};

/**
 * Light comes first from what it falls on: strips washing up the bookcases and under the kitchen shelves, lights over the paintings, cans in the corners and lamps,
 * with the ceiling lights left for when they are wanted, and none in the bedrooms.
 * Pieces are slim and up on legs, paths through each room stay 3 ft. wide or more, nothing stands in front of a window or a door,
 * and what stands between you and the view is low. Height comes from bookcases, art hung high, a tall chest and hanging plants.
 */
const ACADEMIA_FURNISH: Thing[] = [
  // Living room: a sofa facing a screen on an easel across a low table, two club chairs at the ends, its back to the path from the door to the hall with a console behind it.
  // Two bookcases frame a lit landscape over a chair, and a wingback reads in the corner by the window.
  ...lit('da-books-1', 41, 178, 0), ...lit('da-books-2', 135.5, 178, 0),
  piece('da-living-art', 'Wall art', LANDSCAPE, 88.25, 178, 0, { elev: 48, onWall: true }),
  piece('da-living-art-light', 'Picture light', ART_LIGHT, 88.25, 178, 0, { elev: 77, onWall: true }),
  piece('da-living-rug', 'Rug', 'Oxblood Persian rug, 9 x 6 ft', 100.5, 251.5, 90),
  piece('da-coffee-table', 'Coffee table', 'Dark walnut coffee table, 44 in.', 100.5, 251.5, 90),
  piece('da-sofa', 'Sofa', 'Leather camelback sofa, oxblood', 154, 251.5, 90),
  piece('da-club-1', 'Armchair', CLUB, 88.25, 207.375, 0),
  piece('da-club-2', 'Armchair', CLUB, 88.25, 295.625, 180),
  piece('da-side', 'Coffee table', SIDE, 115, 199.375, 0),
  piece('da-side-lamp', 'Table lamp', LAMP, 115, 199.375, 0, { elev: 22, on: 'da-side' }),
  piece('da-tv', 'TV', 'Picture-frame 55 in. TV on a walnut easel', 20.375, 251.5, 270),
  piece('da-console', 'Dresser', CONSOLE, 178.125, 251.5, 90),
  piece('da-console-lamp-1', 'Table lamp', LAMP, 178.125, 235.375, 90, { elev: 30, on: 'da-console' }),
  piece('da-console-lamp-2', 'Table lamp', LAMP, 178.125, 267.5, 90, { elev: 30, on: 'da-console' }),
  piece('da-wing', 'Armchair', 'Velvet wingback chair, forest green', 21.375, 323.625, 270),
  piece('da-living-lamp', 'Floor lamp', FLOOR_LAMP, 24.5, 295.625, 0),
  piece('da-living-plant', 'Plant', 'Fiddle leaf fig', 61.5, 327.75, 0),
  piece('da-living-uplight', 'Uplight', 'Bronze floor uplight', 41, 337.75, 0),
  piece('da-living-pothos', 'Hanging plant', 'Hanging pothos', 131.375, 329.75, 0),
  piece('da-living-art-2', 'Wall art', LANDSCAPE, 274.5, 229.375, 90, { elev: 50, onWall: true }),
  piece('da-living-art-light-2', 'Picture light', ART_LIGHT, 274.5, 229.375, 90, { elev: 79, onWall: true }),
  piece('da-living-print-1', 'Wall art', PRINT, 274.5, 265.5, 90, { elev: 40, onWall: true }),
  piece('da-living-print-2', 'Wall art', PRINT, 274.5, 265.5, 90, { elev: 64, onWall: true }),
  piece('da-living-curtains-1', 'Curtains', 'Velvet curtains, forest green', 174.5, 344.75, 180, { w: 110, h: 90, onWall: true }),
  piece('da-living-curtains-2', 'Curtains', 'Velvet curtains, forest green', 251.125, 344.75, 180, { w: 62, h: 90, onWall: true }),
  // Kitchen: light under the cupboards and the lower shelves.
  piece('da-kitchen-light-1', 'Strip light', UNDER, 390.875, 208.375, 90, { elev: 53.4, w: 38 }),
  piece('da-kitchen-light-2', 'Strip light', UNDER, 337, 184.25, 0, { elev: 54.1, w: 10, on: 'kitchen-open-shelf-1' }),
  piece('da-kitchen-light-3', 'Strip light', UNDER, 389.875, 184.25, 0, { elev: 54.1, w: 19, on: 'kitchen-open-shelf-2' }),
  // Entry: a slim console under a lit portrait, with a lamp, a runner inside the door and a palm in the corner.
  piece('da-entry-console', 'Dresser', CONSOLE, 392, 344.75, 180, { onWall: true }),
  piece('da-entry-lamp', 'Table lamp', LAMP, 375.875, 338.25, 180, { elev: 30, on: 'da-entry-console' }),
  piece('da-entry-art', 'Wall art', PORTRAIT, 400, 344.75, 180, { elev: 46, onWall: true }),
  piece('da-entry-art-light', 'Picture light', SMALL_ART_LIGHT, 400, 344.75, 180, { elev: 77, onWall: true }),
  piece('da-entry-runner', 'Rug', 'Rust Persian runner, 8 x 2.5 ft', 352.75, 311.625, 0),
  piece('da-entry-plant', 'Plant', 'Tall leafy plant', 428, 327.5, 0),
  // Family room, for dining: a walnut table on a green rug, a sideboard with a decanter under a lit landscape, a bar cart, and velvet at the slider.
  piece('da-dining-rug', 'Rug', 'Green Persian rug, 8 x 5 ft', 502.875, 268.625, 0),
  piece('da-table', 'Dining table', 'Dark walnut dining table, 60 x 36 in.', 502.875, 268.625, 0),
  piece('da-chair-1', 'Chair', CHAIR, 487.375, 239.25, 0), piece('da-chair-2', 'Chair', CHAIR, 518.5, 239.25, 0),
  piece('da-chair-3', 'Chair', CHAIR, 487.375, 298, 180), piece('da-chair-4', 'Chair', CHAIR, 518.5, 298, 180),
  piece('da-chair-5', 'Chair', CHAIR, 460.375, 268.625, 270),
  piece('da-sideboard', 'Dresser', 'Dark walnut sideboard', 502.875, 344.75, 180, { onWall: true }),
  piece('da-sideboard-lamp-1', 'Table lamp', LAMP, 480.125, 336.625, 180, { elev: 32, on: 'da-sideboard' }),
  piece('da-sideboard-lamp-2', 'Table lamp', LAMP, 525.75, 336.625, 180, { elev: 32, on: 'da-sideboard' }),
  piece('da-decanter', 'Decor', 'Decanter and bottles on a brass tray', 502.875, 336.625, 180, { elev: 32, on: 'da-sideboard' }),
  piece('da-dining-art', 'Wall art', LANDSCAPE, 502.875, 344.75, 180, { elev: 46, onWall: true }),
  piece('da-dining-art-light', 'Picture light', ART_LIGHT, 502.875, 344.75, 180, { elev: 75, onWall: true }),
  piece('da-bar-cart', 'Bar cart', 'Aged brass bar cart', 551.625, 226, 90),
  piece('da-slider-curtains', 'Curtains', 'Velvet curtains, oxblood', 560.5, 293, 90, { w: 112, h: 90, onWall: true }),
  // Hall: a runner and two prints between the doors.
  piece('da-hall-runner', 'Rug', 'Rust Persian runner, 8 x 2.5 ft', 308.125, 153.75, 0),
  piece('da-hall-print-1', 'Wall art', PRINT, 248.25, 136, 0, { elev: 52, onWall: true }),
  piece('da-hall-print-2', 'Wall art', PRINT, 280.125, 136, 0, { elev: 52, onWall: true }),
  // Primary bedroom, now a study and listening room: a record console between speakers under a lit landscape, a club chair and ottoman across from them,
  // a desk under the window, and two lit bookcases on the west wall.
  piece('da-music-rug', 'Rug', 'Navy Persian rug, 8 x 5 ft', 505.875, 88.625, 90),
  piece('da-record-console', 'Dresser', 'Dark walnut record console, 56 in.', 560.5, 88.625, 90, { onWall: true }),
  piece('da-turntable', 'Decor', 'Walnut turntable', 552.875, 77.125, 90, { elev: 24, on: 'da-record-console' }),
  piece('da-speaker-1', 'Speaker', 'Walnut floor-standing speaker', 555.375, 53.125, 90),
  piece('da-speaker-2', 'Speaker', 'Walnut floor-standing speaker', 555.375, 124.25, 90),
  piece('da-music-art', 'Wall art', LANDSCAPE, 560.5, 88.625, 90, { elev: 48, onWall: true }),
  piece('da-music-art-light', 'Picture light', ART_LIGHT, 560.5, 88.625, 90, { elev: 77, onWall: true }),
  piece('da-music-chair', 'Armchair', CLUB, 480.5, 88.625, 270),
  piece('da-music-ottoman', 'Ottoman', 'Tufted leather ottoman, cognac', 511, 88.625, 270),
  piece('da-music-side', 'Coffee table', SIDE, 480.5, 113.625, 0),
  piece('da-music-lamp', 'Table lamp', LAMP, 480.5, 113.625, 0, { elev: 22, on: 'da-music-side' }),
  piece('da-music-floor-lamp', 'Floor lamp', FLOOR_LAMP, 466.125, 61.75, 0),
  ...lit('da-study-books-1', 406.75, 61.375, 270), ...lit('da-study-books-2', 406.75, 95.875, 270),
  piece('da-study-desk', 'Desk', 'Dark walnut writing desk, 48 in.', 458, 5.5, 0, { onWall: true }),
  piece('da-study-chair', 'Chair', CHAIR, 458, 37, 180),
  piece('da-study-lamp', 'Table lamp', 'Brass desk lamp', 476.375, 12, 0, { elev: 30, on: 'da-study-desk' }),
  piece('da-music-plant', 'Plant', 'Tall leafy plant', 531.375, 23.25, 0),
  piece('da-music-uplight', 'Uplight', 'Bronze floor uplight', 511, 11.75, 0),
  piece('da-primary-curtains', 'Curtains', 'Velvet curtains, ink navy', 458, 5.5, 0, { w: 108, h: 90, onWall: true }),
  // Bedroom 2, for guests: a queen bed on the west wall under a lit landscape, a tall chest across from the window, and a wingback by it.
  piece('da-guest-rug', 'Rug', 'Oxblood Persian rug, 8 x 5 ft', 75, 96.375, 90),
  piece('da-guest-bed', 'Bed', 'Dark walnut panel bed, queen, oxblood bedding', 5.5, 100, 270, { onWall: true }),
  piece('da-guest-stand-1', 'Nightstand', 'Dark walnut nightstand', 5.5, 59, 270, { onWall: true }),
  piece('da-guest-stand-2', 'Nightstand', 'Dark walnut nightstand', 5.5, 141, 270, { onWall: true }),
  piece('da-guest-lamp-1', 'Table lamp', LAMP, 12.5, 59, 270, { elev: 25, on: 'da-guest-stand-1' }),
  piece('da-guest-lamp-2', 'Table lamp', LAMP, 12.5, 141, 270, { elev: 25, on: 'da-guest-stand-2' }),
  piece('da-guest-bed-art', 'Wall art', LANDSCAPE, 5.5, 100, 270, { elev: 54, onWall: true }),
  piece('da-guest-art-light', 'Picture light', ART_LIGHT, 5.5, 96.375, 270, { elev: 83, onWall: true }),
  piece('da-guest-chest', 'Dresser', 'Dark walnut tall chest of drawers', 73.25, 172.5, 180, { onWall: true }),
  piece('da-guest-chair', 'Armchair', 'Velvet wingback chair, oxblood', 103, 20.375, 0),
  piece('da-guest-floor-lamp', 'Floor lamp', FLOOR_LAMP, 72.875, 14.625, 0),
  piece('da-guest-curtains', 'Curtains', 'Velvet curtains, oxblood', 106.25, 5.5, 0, { w: 76, h: 90, onWall: true }),
  // Bedroom 3, a walk-in closet: rails and shoe shelves down the east wall, bags and sweaters in the alcove, a dressing table by the slider,
  // an island in the middle and a full-length mirror by the door, each unit lit under its top shelf.
  piece('da-closet-rug', 'Rug', 'Blush Persian rug, 6 x 4 ft', 231.75, 88.25, 90),
  piece('da-closet-hanging', 'Closet system', 'Ivory closet, double hanging', 299.5, 52.5, 90, { onWall: true }),
  piece('da-closet-long', 'Closet system', 'Ivory closet, long hanging', 299.5, 85.5, 90, { onWall: true }),
  piece('da-closet-shoes', 'Closet system', 'Ivory closet, shoe shelves', 299.5, 115.5, 90, { onWall: true }),
  piece('da-closet-shelves', 'Closet system', 'Ivory closet, bags and sweaters', 156.5, 102.125, 270, { onWall: true }),
  piece('da-closet-island', 'Dresser', 'Ivory closet island, 42 x 20 in.', 231.75, 88.25, 90),
  piece('da-dressing-table', 'Desk', 'Ivory dressing table, 38 in.', 184, 38.5, 270, { onWall: true }),
  piece('da-dressing-mirror', 'Floor mirror', 'Gilded oval mirror', 184, 38.5, 270, { elev: 42, onWall: true }),
  piece('da-dressing-lamp', 'Table lamp', 'Crystal table lamp', 193.25, 26, 270, { elev: 30, on: 'da-dressing-table' }),
  piece('da-dressing-stool', 'Ottoman', 'Blush velvet tufted stool, round', 213.125, 38.5, 270),
  piece('da-closet-mirror', 'Floor mirror', 'Brass full-length floor mirror', 255.375, 130.5, 180, { onWall: true }),
  piece('da-closet-curtains', 'Curtains', 'Velvet curtains, blush', 244.125, 5.5, 0, { w: 84, h: 90, onWall: true }),
  // Hall bath, a skyspace: the skylight cut into a plain ceiling with no frame, and a cove around the top of the walls that washes the ceiling violet, so the sky looks deeper.
  piece('da-hall-curtain', 'Tub door', 'Sheer linen shower curtain, ivory', 376, 101.25, 90, { elev: 16, w: 58, h: 62, onWall: true }),
  piece('da-cove-1', 'Strip light', COVE, 353.125, 72, 0, { elev: 96, w: 95, onWall: true }),
  piece('da-cove-2', 'Strip light', COVE, 353.125, 130.5, 180, { elev: 96, w: 95, onWall: true }),
  piece('da-cove-3', 'Strip light', COVE, 305, 101.25, 270, { elev: 96, w: 52, onWall: true }),
  piece('da-cove-4', 'Strip light', COVE, 401.25, 101.25, 90, { elev: 96, w: 52, onWall: true }),
  // Ensuite: bottle green tile, charcoal slate and brass, behind a framed glass door.
  piece('da-primary-door', 'Tub door', 'Aged brass framed glass shower door', 330.25, 35, 270, { elev: 16, w: 58, h: 58, onWall: true }),
];

/** A kitchen fixture by the middle of its back, at its own size. */
const fixture = (id: string, category: string, optionId: string | null, x: number, y: number, rot: number, w: number, d: number, h: number, more: Partial<Thing> = {}): Thing =>
  ({ id, category, optionId, x, y, rot, elev: 0, size: { w, d, h }, custom: true, ...more });

/**
 * The kitchen taken back to the walls and built again: library green shaker cabinets under honed soapstone, a plaster hood over the range with walnut shelves either side,
 * cupboards and a pantry up to 96 in., and cream tile behind the counters. The sink, dishwasher and fridge stay where their pipes are; the range moves 12 in. to have counter both sides.
 * Over the sink the half wall stays open to the dining room, with a ledge on that side for a drink.
 */
function academiaKitchen(): Thing[] {
  const top = S('Countertop', 'Honed soapstone'), base = S('Cabinets', 'Library green shaker cabinets'), upper = S('Cupboards', 'Library green shaker cupboards');
  const tile = S('Backsplash', 'Aged cream subway tile, 3 x 6 in.'), shelf = S('Wall shelf', 'Dark walnut shelf on brass brackets'), counter = { topId: top, through: true };
  // The wall to the hall, the one to the dining room, and the one to the living room.
  const HALL = 178, DINING = 400.5, LIVING = 280;
  return [
    fixture('kitchen-drawers', 'Cabinets', base, 338.5, HALL, 0, 15, 24, 36, { piece: 'base-drawers', ...counter }),
    fixture('range', 'Range', S('Range', 'Brushed stainless gas range, black cooktop'), 361.125, HALL, 0, 30, 27, 36),
    fixture('kitchen-hood', 'Range hood', S('Range hood', 'Parchment plaster mantel hood'), 361.125, HALL, 0, 36, 20, 30, { elev: 66 }),
    ...[49, 65].flatMap((elev, i) => [
      fixture(`kitchen-open-shelf-${i * 2 + 1}`, 'Wall shelf', shelf, 337, HALL, 0, 12, 10, 7, { elev }),
      fixture(`kitchen-open-shelf-${i * 2 + 2}`, 'Wall shelf', shelf, 389.875, HALL, 0, 21.25, 10, 7, { elev }),
    ]),
    fixture('kitchen-splash-1', WALL_AREA, tile, 365.75, HALL, 0, 69.5, 0.25, 30, { elev: 36, name: 'Backsplash' }),
    fixture('kitchen-corner', 'Cabinets', base, DINING, 199, 90, 42, 24, 36, { piece: 'base-blind', corner: true, flip: true, ...counter }),
    fixture('kitchen-sink-run', 'Cabinets', base, DINING, 251, 90, 62, 24, 36, { piece: 'base-sink', boxes: [36, 2, 24], ...counter }),
    fixture('sink', 'Kitchen sink', S('Kitchen sink', 'White fireclay sink'), 398.5, 238, 90, 33, 21, 9, { elev: 36, on: 'kitchen-sink-run' }),
    fixture('kitchen-faucet', 'Kitchen faucet', S('Kitchen faucet', 'Brass faucet'), 400, 238, 90, 9, 8, 14, { elev: 36, on: 'kitchen-sink-run' }),
    fixture('dishwasher', 'Dishwasher', S('Dishwasher', 'Brushed stainless dishwasher'), DINING, 270, 90, 24, 24, 34, { on: 'kitchen-sink-run' }),
    fixture('kitchen-cupboards', 'Cupboards', upper, DINING, 208.375, 90, 40.75, 12, 42, { elev: 54, boxes: [21, 18, 1.75] }),
    fixture('kitchen-splash-2', WALL_AREA, tile, DINING, 203.375, 90, 50.75, 0.25, 18, { elev: 36, name: 'Backsplash' }),
    fixture('counter-over-half-wall', RAISED_BAR, null, DINING, 257.5, 270, 57.5, 15.5, 1.5, { elev: 34.5, topId: top, name: 'Counter over the half wall, with a ledge on the dining side' }),
    fixture('counter-over-wall', RAISED_BAR, null, 388.375, 282, 0, 24, 4.25, 1.5, { elev: 34.5, topId: top, name: 'Counter over the end of the half wall' }),
    // The veneer on the end of the half wall: the house knows its kitchen has been remodeled by it.
    fixture('kitchen-veneer-end', WALL_AREA, base, 376.375, 284.125, 90, 4.25, 0.25, 34.5, { name: 'Veneer end panel' }),
    fixture('kitchen-pantry', 'Tall cabinet', S('Tall cabinet', 'Library green shaker pantry'), LIVING, 230, 270, 24, 24, 96, { piece: 'tall-pantry' }),
    fixture('fridge', 'Refrigerator', S('Refrigerator', 'Brushed stainless fridge'), LIVING, 261.25, 270, 33, 30, 67),
    fixture('fridge-cabinet', 'Cupboards', upper, LIVING, 261.25, 270, 33, 24, 24, { elev: 72, piece: 'wall-fridge', name: 'Cupboard over the fridge' }),
  ];
}

const ACADEMIA: Spec = {
  rooms: {
    all: {
      floor: S('Floor', 'Dark walnut engineered hardwood, 5 x 48 in.'), floorLayout: 'half', walls: S('Wall paint', 'Parchment'), ceiling: S('Ceiling', 'Ceiling paint, old ivory'),
      trim: TRIM('tobacco'),
    },
    types: {
      bath: { walls: S('Wall paint', 'Parchment'), trim: undefined },
      laundry: { floor: S('Floor', 'Aged terracotta tile, 8 x 8 in.'), floorLayout: 'grid', walls: S('Wall paint', 'Moss'), trim: TRIM('parchment') },
    },
    ids: {
      living: {
        walls: S('Wall paint', 'Library green'), ceiling: S('Ceiling', 'Ceiling paint, parchment'), trim: TRIM('library green'),
        lower: { id: S('Wainscoting', 'Raised panel wainscoting, 40 in., library green'), h: 40 },
      },
      entry: { walls: S('Wall paint', 'Ochre limewash'), trim: TRIM('library green') },
      hall: { walls: S('Wall paint', 'Ochre limewash'), trim: TRIM('library green') },
      family: {
        walls: S('Accent wallpaper', 'Oxblood damask wallpaper'), ceiling: S('Ceiling', 'Ceiling paint, parchment'),
        lower: { id: S('Wainscoting', 'Raised panel wainscoting, 40 in., tobacco'), h: 40 },
      },
      kitchen: { trim: TRIM('library green') },
      'primary-bedroom': {
        walls: S('Wall paint', 'Ink navy'), trim: TRIM('ink navy'),
        // Paper on the wall behind the records.
        accent: { 'patio-side-': S('Accent wallpaper', 'Ink botanical wallpaper') },
      },
      'bedroom-2': { walls: S('Accent wallpaper', 'Forest damask wallpaper'), trim: TRIM('library green') },
      'bedroom-3': { walls: S('Wall paint', 'Blush limewash'), ceiling: S('Ceiling', 'Ceiling paint, old ivory'), trim: TRIM('parchment') },
      'hall-bath': {
        floor: S('Floor', 'Blush terrazzo, 24 x 24 in.'), floorLayout: 'grid', walls: S('Wall paint', 'Blush limewash'), ceiling: S('Ceiling', 'Ceiling paint, gallery white'),
        lower: { id: S('Wall tile', 'Blush zellige tile, 4 x 4 in.'), h: 42 },
      },
      'primary-bath': {
        floor: S('Floor', 'Charcoal slate tile, 12 x 24 in.'), floorLayout: 'half', walls: S('Wall paint', 'Parchment'),
        lower: { id: S('Wall tile', 'Bottle green glazed tile, 3 x 12 in.'), h: 48, layout: 'half' },
      },
    },
  },
  kinds: {
    Cabinets: S('Cabinets', 'Library green shaker cabinets'), Cupboards: S('Cupboards', 'Library green shaker cupboards'), 'Tall cabinet': S('Tall cabinet', 'Library green shaker pantry'),
    'Kitchen sink': S('Kitchen sink', 'White fireclay sink'), 'Kitchen faucet': S('Kitchen faucet', 'Brass faucet'),
    Vanity: S('Vanity', 'Dark walnut shaker vanity, 29 in.'), 'Sink faucet': S('Sink faucet', 'Brushed gold faucet'), 'Tub/shower trim': S('Tub/shower trim', 'Brushed gold trim'),
    'Towel bar': S('Towel bar', 'Brass towel bar'), 'Toilet paper holder': S('Toilet paper holder', 'Brass holder'), Sconces: S('Sconces', 'Aged brass globe sconce'),
    'Ceiling light': S('Ceiling light', 'Alabaster bowl pendant'), 'Ceiling fan': S('Ceiling fan', 'Walnut fan'),
    'Wall shelf': S('Wall shelf', 'Dark walnut shelf on brass brackets'), 'Hanging shelf': S('Hanging shelf', 'Dark walnut shelf on brass rods'),
  },
  ids: {
    'kitchen-pendant': S('Ceiling light', 'Aged brass schoolhouse pendant'), 'entry-light': S('Ceiling light', 'Aged brass globe chandelier'), 'laundry-light': S('Ceiling light', 'Aged brass flush light'),
    'primary-bedroom-light': S('Ceiling light', 'No ceiling light'), 'bedroom-2-light': S('Ceiling light', 'No ceiling light'), 'bedroom-3-light': S('Ceiling light', 'No ceiling light'),
    'hallway-sconce': S('Sconces', 'Alabaster uplight sconce'), 'hall-skylight': S('Skylight', 'Knife-edge skyspace skylight'),
    'hall-vanity': S('Vanity', 'Cream shaker vanity, 28 in.'), 'hall-wide-mirror': S('Mirror', 'Aged brass oval mirror'), 'primary-wide-mirror': S('Mirror', 'Aged brass rectangular mirror'),
  },
  tops: { 'hall-surround': S('Wall tile', 'Blush zellige tile, 4 x 4 in.'), 'primary-surround': S('Wall tile', 'Bottle green glazed tile, 3 x 12 in.'), 'hall-vanity': S('Countertop', 'Honed limestone') },
  counter: S('Countertop', 'Honed soapstone'), vanityTop: S('Countertop', 'Honed soapstone'),
  doors: { door: S('Interior door', 'Dark walnut six-panel door'), closet: S('Closet door', 'Dark walnut five-panel closet doors') },
  furnish: ACADEMIA_FURNISH,
  kitchen: academiaKitchen(),
};

export const PRESETS: BuiltIn[] = [
  {
    id: 'preset-dark-academia', name: 'Dark academia',
    note: 'A library to talk in, lit from its shelves; oxblood damask to dine in; a green and soapstone kitchen built to the ceiling; a study for records; a blush walk-in closet; a hall bath open to the sky like a skyspace and a bottle green ensuite.',
    look: (p) => built(p, ACADEMIA),
  },
];
