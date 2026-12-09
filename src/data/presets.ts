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
  ['Bookcase', 'Dark walnut library bookcase, 84 in.', 36, 14, 84], ['Rug', 'Oxblood Persian rug, 9 x 6 ft', 108, 72, 0.5], ['Rug', 'Oxblood Persian rug, 8 x 5 ft', 96, 60, 0.5],
  ['Rug', 'Navy Persian rug, 8 x 5 ft', 96, 60, 0.5], ['Rug', 'Green Persian rug, 8 x 5 ft', 96, 60, 0.5], ['Rug', 'Rust Persian runner, 8 x 2.5 ft', 96, 30, 0.5],
  ['Coffee table', 'Dark walnut trunk coffee table', 48, 26, 18], ['Coffee table', 'Dark walnut drum side table', 20, 20, 24], ['Sofa', 'Chesterfield sofa, oxblood leather', 88, 38, 30],
  ['Armchair', 'Leather club chair, cognac', 33, 35, 31], ['Armchair', 'Velvet wingback chair, forest green', 31, 34, 42], ['Armchair', 'Velvet wingback chair, oxblood', 31, 34, 42],
  ['Floor lamp', 'Aged brass floor lamp', 15, 15, 62], ['Table lamp', 'Aged brass column lamp', 12, 12, 24], ['Plant', 'Fiddle leaf fig', 26, 26, 72], ['Plant', 'Tall leafy plant', 28, 28, 66], ['Plant', 'Bird of paradise', 30, 30, 60],
  ['Curtains', 'Velvet curtains, forest green', 84, 4, 90], ['Curtains', 'Velvet curtains, oxblood', 84, 4, 90], ['Curtains', 'Velvet curtains, ink navy', 84, 4, 90],
  ['Wall art', 'Landscape oil painting, 40 x 28 in.', 40, 1.5, 28], ['Wall art', 'Portrait oil painting, 24 x 30 in.', 24, 1.5, 30], ['Wall art', 'Botanical print, 14 x 18 in.', 14, 1.2, 18],
  ['Dresser', 'Dark walnut hall chest', 40, 15, 32], ['Dresser', 'Dark walnut sideboard', 60, 18, 34], ['Dresser', 'Dark walnut chest of drawers', 54, 19, 36],
  ['Dining table', 'Dark walnut dining table, 60 x 36 in.', 60, 36, 30], ['Chair', 'Dark walnut dining chair', 19, 20, 36],
  ['Bed', 'Dark walnut panel bed, king, green bedding', 80, 86, 52], ['Bed', 'Dark walnut panel bed, queen, oxblood bedding', 64, 86, 50], ['Nightstand', 'Dark walnut nightstand', 20, 16, 26],
  ['Desk', 'Dark walnut library desk, 54 in.', 54, 26, 30],
]);

const BOOKS = 'Dark walnut library bookcase, 84 in.', LAMP = 'Aged brass column lamp', FLOOR_LAMP = 'Aged brass floor lamp', CHAIR = 'Dark walnut dining chair';
const LANDSCAPE = 'Landscape oil painting, 40 x 28 in.', PORTRAIT = 'Portrait oil painting, 24 x 30 in.', PRINT = 'Botanical print, 14 x 18 in.';

/** The living room as a library, the family room for dining, a study in the small bedroom, and a guest room. */
const ACADEMIA_FURNISH: Thing[] = [
  // Living room: a wall of books facing a leather sofa, with club chairs either side of a trunk, on an oxblood rug.
  ...[24, 60, 96, 132, 168, 204].map((x, i) => piece(`da-books-${i + 1}`, 'Bookcase', BOOKS, x, 191.75, 0)),
  piece('da-living-rug', 'Rug', 'Oxblood Persian rug, 9 x 6 ft', 114, 262, 0),
  piece('da-trunk', 'Coffee table', 'Dark walnut trunk coffee table', 114, 254, 0),
  piece('da-sofa', 'Sofa', 'Chesterfield sofa, oxblood leather', 114, 303, 180),
  piece('da-club-1', 'Armchair', 'Leather club chair, cognac', 42, 256, 270),
  piece('da-club-2', 'Armchair', 'Leather club chair, cognac', 186, 256, 90),
  piece('da-drum', 'Coffee table', 'Dark walnut drum side table', 190, 224, 0),
  piece('da-drum-lamp', 'Table lamp', LAMP, 190, 224, 0, { elev: 24, on: 'da-drum' }),
  piece('da-living-lamp', 'Floor lamp', FLOOR_LAMP, 30, 225, 0),
  piece('da-living-plant', 'Plant', 'Fiddle leaf fig', 26, 332, 0),
  piece('da-living-art', 'Wall art', LANDSCAPE, 5.5, 236, 270, { elev: 52, onWall: true }),
  piece('da-living-curtains-1', 'Curtains', 'Velvet curtains, forest green', 170, 351, 180, { w: 110, h: 90, onWall: true }),
  piece('da-living-curtains-2', 'Curtains', 'Velvet curtains, forest green', 244.5, 351, 180, { w: 62, h: 90, onWall: true }),
  // Entry: a chest under a portrait, with a lamp, a runner inside the door and a palm in the corner.
  piece('da-hall-chest', 'Dresser', 'Dark walnut hall chest', 384, 343.5, 180),
  piece('da-hall-chest-lamp', 'Table lamp', LAMP, 370, 343.5, 180, { elev: 32, on: 'da-hall-chest' }),
  piece('da-entry-art', 'Wall art', PORTRAIT, 392, 351, 180, { elev: 46, onWall: true }),
  piece('da-entry-runner', 'Rug', 'Rust Persian runner, 8 x 2.5 ft', 345, 318, 0),
  piece('da-entry-plant', 'Plant', 'Tall leafy plant', 420, 334, 0),
  // Family room: a walnut table on a green rug, a sideboard under a landscape, and velvet at the slider.
  piece('da-dining-rug', 'Rug', 'Green Persian rug, 8 x 5 ft', 493, 276, 0),
  piece('da-table', 'Dining table', 'Dark walnut dining table, 60 x 36 in.', 493, 276, 0),
  piece('da-chair-1', 'Chair', CHAIR, 478, 247, 0), piece('da-chair-2', 'Chair', CHAIR, 508, 247, 0),
  piece('da-chair-3', 'Chair', CHAIR, 478, 305, 180), piece('da-chair-4', 'Chair', CHAIR, 508, 305, 180),
  piece('da-chair-5', 'Chair', CHAIR, 452, 276, 270),
  piece('da-sideboard', 'Dresser', 'Dark walnut sideboard', 493, 342, 180),
  piece('da-sideboard-lamp-1', 'Table lamp', LAMP, 470, 342, 180, { elev: 34, on: 'da-sideboard' }),
  piece('da-sideboard-lamp-2', 'Table lamp', LAMP, 516, 342, 180, { elev: 34, on: 'da-sideboard' }),
  piece('da-dining-art', 'Wall art', LANDSCAPE, 493, 351, 180, { elev: 44, onWall: true }),
  piece('da-dining-plant', 'Plant', 'Bird of paradise', 533, 236, 0),
  piece('da-slider-curtains', 'Curtains', 'Velvet curtains, oxblood', 548.5, 300, 90, { w: 112, h: 90, onWall: true }),
  // Hall: a runner and two prints between the doors.
  piece('da-hall-runner', 'Rug', 'Rust Persian runner, 8 x 2.5 ft', 300, 160, 0),
  piece('da-hall-print-1', 'Wall art', PRINT, 240, 141.75, 0, { elev: 52, onWall: true }),
  piece('da-hall-print-2', 'Wall art', PRINT, 272, 141.75, 0, { elev: 52, onWall: true }),
  // Primary bedroom: a king bed against the east wall, a chest under a portrait, and a wingback by the window.
  piece('da-primary-rug', 'Rug', 'Navy Persian rug, 8 x 5 ft', 480, 95, 90),
  piece('da-primary-bed', 'Bed', 'Dark walnut panel bed, king, green bedding', 505.5, 95, 90),
  piece('da-primary-stand-1', 'Nightstand', 'Dark walnut nightstand', 540.5, 44, 90),
  piece('da-primary-stand-2', 'Nightstand', 'Dark walnut nightstand', 540.5, 146, 90),
  piece('da-primary-lamp-1', 'Table lamp', LAMP, 540.5, 44, 90, { elev: 26, on: 'da-primary-stand-1' }),
  piece('da-primary-lamp-2', 'Table lamp', LAMP, 540.5, 146, 90, { elev: 26, on: 'da-primary-stand-2' }),
  piece('da-primary-bed-art', 'Wall art', LANDSCAPE, 548.5, 95, 90, { elev: 58, onWall: true }),
  piece('da-primary-chest', 'Dresser', 'Dark walnut chest of drawers', 407.25, 100, 270),
  piece('da-primary-chest-art', 'Wall art', PORTRAIT, 397.75, 100, 270, { elev: 48, onWall: true }),
  piece('da-primary-chair', 'Armchair', 'Velvet wingback chair, forest green', 450, 26, 0),
  piece('da-primary-floor-lamp', 'Floor lamp', FLOOR_LAMP, 478, 18, 0),
  piece('da-primary-curtains', 'Curtains', 'Velvet curtains, ink navy', 448, 5.5, 0, { w: 108, h: 90, onWall: true }),
  // Bedroom 2, for guests: a queen bed on the west wall, a chest across from the window, and a wingback by it.
  piece('da-guest-rug', 'Rug', 'Oxblood Persian rug, 8 x 5 ft', 70, 100, 90),
  piece('da-guest-bed', 'Bed', 'Dark walnut panel bed, queen, oxblood bedding', 48.5, 100, 270),
  piece('da-guest-stand-1', 'Nightstand', 'Dark walnut nightstand', 13.5, 57, 270),
  piece('da-guest-stand-2', 'Nightstand', 'Dark walnut nightstand', 13.5, 143, 270),
  piece('da-guest-lamp-1', 'Table lamp', LAMP, 13.5, 57, 270, { elev: 26, on: 'da-guest-stand-1' }),
  piece('da-guest-lamp-2', 'Table lamp', LAMP, 13.5, 143, 270, { elev: 26, on: 'da-guest-stand-2' }),
  piece('da-guest-bed-art', 'Wall art', LANDSCAPE, 5.5, 100, 270, { elev: 56, onWall: true }),
  piece('da-guest-chest', 'Dresser', 'Dark walnut chest of drawers', 70, 169.75, 180),
  piece('da-guest-chair', 'Armchair', 'Velvet wingback chair, oxblood', 96, 23, 0),
  piece('da-guest-floor-lamp', 'Floor lamp', FLOOR_LAMP, 68, 15, 0),
  piece('da-guest-curtains', 'Curtains', 'Velvet curtains, oxblood', 99, 5.5, 0, { w: 76, h: 90, onWall: true }),
  // Bedroom 3, a study: a desk on the east wall, books on the west, and a club chair facing the garden.
  piece('da-study-rug', 'Rug', 'Green Persian rug, 8 x 5 ft', 225, 70, 0),
  piece('da-study-desk', 'Desk', 'Dark walnut library desk, 54 in.', 274.75, 75, 90),
  piece('da-study-desk-chair', 'Chair', CHAIR, 250, 75, 270),
  piece('da-study-desk-lamp', 'Table lamp', LAMP, 280, 56, 90, { elev: 30, on: 'da-study-desk' }),
  piece('da-study-books-1', 'Bookcase', BOOKS, 182.75, 23.5, 270), piece('da-study-books-2', 'Bookcase', BOOKS, 182.75, 59.5, 270),
  piece('da-study-chair', 'Armchair', 'Leather club chair, cognac', 240, 115, 180),
  piece('da-study-floor-lamp', 'Floor lamp', FLOOR_LAMP, 265, 125, 0),
  piece('da-study-art', 'Wall art', PORTRAIT, 287.75, 80, 90, { elev: 52, onWall: true }),
  piece('da-study-curtains', 'Curtains', 'Velvet curtains, forest green', 234, 5.5, 0, { w: 84, h: 90, onWall: true }),
];

const ACADEMIA: Spec = {
  rooms: {
    all: {
      floor: S('Floor', 'Dark walnut engineered hardwood, 5 x 48 in.'), floorLayout: 'half', walls: S('Wall paint', 'Parchment'), ceiling: S('Ceiling', 'Ceiling paint, old ivory'),
      trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., tobacco'),
    },
    types: {
      bath: {
        floor: S('Floor', 'Black and white marble checkerboard, 12 x 12 in.'), floorLayout: 'grid', walls: S('Wall paint', 'Library green'), trim: undefined,
        lower: { id: S('Wall tile', 'Aged cream subway tile, 3 x 6 in.'), h: 48, layout: 'half' },
      },
      laundry: { floor: S('Floor', 'Black and white marble checkerboard, 12 x 12 in.'), floorLayout: 'grid', walls: S('Wall paint', 'Moss'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., parchment') },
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
      kitchen: { trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., library green') },
      'primary-bedroom': {
        walls: S('Wall paint', 'Ink navy'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., ink navy'),
        // Paper on the wall behind the bed.
        accent: { 'patio-side-': S('Accent wallpaper', 'Ink botanical wallpaper') },
      },
      'bedroom-2': { walls: S('Accent wallpaper', 'Forest damask wallpaper'), trim: S('Baseboard & trim', 'Colonial baseboard, 7-1/4 in., library green') },
      'bedroom-3': { walls: S('Wall paint', 'Tobacco'), ceiling: S('Ceiling', 'Ceiling paint, parchment') },
    },
  },
  kinds: {
    Cabinets: S('Cabinets', 'Library green shaker cabinets'), Cupboards: S('Cupboards', 'Library green shaker cupboards'), 'Tall cabinet': S('Tall cabinet', 'Library green shaker pantry'),
    Backsplash: S('Backsplash', 'Aged cream subway tile, 3 x 6 in.'), 'Kitchen sink': S('Kitchen sink', 'White fireclay sink'), 'Kitchen faucet': S('Kitchen faucet', 'Brass faucet'),
    Vanity: S('Vanity', 'Dark walnut shaker vanity, 30 in.'), 'Sink faucet': S('Sink faucet', 'Brushed gold faucet'), 'Tub/shower trim': S('Tub/shower trim', 'Brushed gold trim'),
    'Towel bar': S('Towel bar', 'Brass towel bar'), 'Toilet paper holder': S('Toilet paper holder', 'Brass holder'), Sconces: S('Sconces', 'Aged brass globe sconce'),
    'Ceiling light': S('Ceiling light', 'Aged brass flush light'), 'Ceiling fan': S('Ceiling fan', 'Walnut fan'),
    'Wall shelf': S('Wall shelf', 'Dark walnut shelf on brass brackets'), 'Hanging shelf': S('Hanging shelf', 'Dark walnut shelf on brass rods'),
  },
  ids: {
    'kitchen-pendant': S('Ceiling light', 'Aged brass schoolhouse pendant'), 'entry-light': S('Ceiling light', 'Aged brass globe chandelier'),
    'primary-wide-mirror': S('Mirror', 'Aged brass arched mirror'), 'hall-wide-mirror': S('Mirror', 'Aged brass arched mirror'),
  },
  counter: S('Countertop', 'Warm marble'), vanityTop: S('Countertop', 'Warm marble'),
  doors: { door: S('Interior door', 'Dark walnut six-panel door'), closet: S('Closet door', 'Dark walnut five-panel closet doors') },
  furnish: ACADEMIA_FURNISH,
};

export const PRESETS: BuiltIn[] = [
  {
    id: 'preset-dark-academia', name: 'Dark academia',
    note: 'A library of green paneling and walnut shelves, oxblood damask to dine in, ink and botanicals to sleep in, checkerboard marble baths, leather, Persian rugs and aged brass.',
    look: (p) => built(p, ACADEMIA),
  },
];
