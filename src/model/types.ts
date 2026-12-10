/**
 * The house in real inches. Nothing here knows how it is drawn.
 *
 * Plan coordinates: x grows to the right and y grows down the plan as drawn. `NORTH` in data/house.ts says which way really is north.
 * Heights are measured up from the floor.
 */

export type Pt = [number, number];

export type Unit =
  | 'each' | 'box' | 'case' | 'roll' | 'gallon' | 'kit' | 'allowance' | 'sq ft' | 'linear ft' | 'sheet';

export type Status = 'considering' | 'chosen' | 'ordered' | 'installed';

/** How many units to buy. A number is a fixed count; the others are worked out from areas. */
export type QtyRule = number | 'floorBoxes' | 'coverage';

export type TextureMode = 'seamless' | 'mirror' | 'single';

export type GenKind =
  | 'terrazzo' | 'limestone' | 'marble' | 'checker' | 'wood' | 'palm' | 'cane' | 'grasscloth' | 'diamond' | 'plaster' | 'carpet' | 'block' | 'grain' | 'veneer' | 'stripe' | 'damask' | 'persian' | 'wainscot' | 'clouds';

/** A texture drawn by code. Small enough to travel in a share link. */
export interface GenTexture {
  kind: GenKind;
  /** Base color first, then accents. HSL strings. */
  colors: string[];
  /** Real width, in inches, of one repeat. */
  widthIn: number;
  /** Real size, in inches, of the main feature: a chip, square, leaf or plank. */
  featureIn: number;
  seed: number;
}

/** Pictures of a material that repeat without a seam. Addresses, not the pictures themselves. */
export interface Maps {
  color: string;
  /** Bumps, and how dull each part is. */
  normal?: string;
  rough?: string;
  /** Real size of one repeat, in inches. */
  w: number;
  h: number;
}

/** How something looks in 3D when it comes from a file, instead of being drawn here. */
export interface Look {
  /** Only for the surfaces the house has now. */
  maps?: Maps;
  /** `file:` and the id of a 3D model kept with the project. */
  model?: string;
  /** Degrees to turn the model so its front faces forward. */
  turn?: number;
}

/** A catalog item. */
export interface Option {
  id: string;
  category: string;
  name: string;
  brand?: string;
  model?: string;
  store: string;
  url?: string;
  imageUrl?: string;
  price: number;
  unit: Unit;
  /** Area one unit covers: flooring per box, paint per gallon, paper per roll. */
  sqFtPerUnit?: number;
  qty?: QtyRule;
  /** Tile or pattern size for coverings, width and height for fixtures. */
  sizeIn?: { w: number; h: number };
  depthIn?: number;
  /** HSL color. */
  swatch: string;
  textureId?: string;
  textureWidthIn?: number;
  textureHeightIn?: number;
  textureMode?: TextureMode;
  /** Shift every other column of the repeat down by half, as many wallpapers do. */
  halfDrop?: boolean;
  gen?: GenTexture;
  look?: Look;
  /** Which way it is made, where a kind comes in more than one: a door's panels, a bed on a bare metal platform, a round table. */
  form?: string;
  /** HSL color of the bedding on a bed. */
  bedding?: string;
  /** How warm or cool the light it gives is, in kelvin: 2200 is candlelight, 2700 a warm lamp, 3000 soft white, 4000 cool white. */
  kelvin?: number;
  /** Baseboard that comes with crown molding to match, this many inches tall, where the walls meet the ceiling. */
  crown?: number;
  /** True once someone has confirmed the texture's real width. */
  scaleVerified?: boolean;
  /** The product itself is printed with a checker pattern. */
  checker?: boolean;
  /** Means "leave this out": costs nothing and draws nothing. */
  isNone?: boolean;
  /** Built in, to try things with. Not a real product, so it has no price. */
  sample?: boolean;
  needsDetails?: boolean;
  status: Status;
  tags?: string[];
  setIds?: string[];
  notes?: string;
  priceAsOf: string;
}

export type Layout = 'grid' | 'half' | 'diagonal' | 'checker';

/** A finish on a floor, wall or ceiling. */
export interface Cover {
  optionId: string | null;
  layout?: Layout;
  /** Turn the tile or plank 90 degrees. */
  turned?: boolean;
  /** Second square tile for a checkerboard. */
  altOptionId?: string;
  /** On one wall, the part it covers, over the paint on the rest of the walls. Without it, the whole wall. */
  area?: Area;
}

/** Part of a wall: from c0 to c1 along it, as an x or y on the plan, and from b up to t. */
export interface Area { c0: number; c1: number; b: number; t: number }

export type Mount = 'floor' | 'wall' | 'ceiling' | 'top';

export type Shape =
  | 'toilet' | 'vanity' | 'tub' | 'tubDoor' | 'surround' | 'panel' | 'trim' | 'faucet' | 'mirror' | 'sconce' | 'fan' | 'skylight' | 'towelBar' | 'paperHolder' | 'vent' | 'cooler' | 'heatLamp' | 'switch' | 'outlet'
  | 'cabinetBase' | 'cabinetUpper' | 'cabinetTall' | 'sink' | 'fridge' | 'range' | 'hood' | 'microwave' | 'dishwasher'
  | 'washer' | 'dryer' | 'ceilingFan' | 'ceilingLight' | 'ledge' | 'box' | 'hangingShelf' | 'wallShelf'
  | 'sofa' | 'armchair' | 'coffeeTable' | 'diningTable' | 'chair' | 'bed' | 'nightstand' | 'dresser' | 'bookcase' | 'desk'
  | 'tv' | 'rug' | 'plant' | 'floorLamp' | 'tableLamp' | 'curtain' | 'art'
  | 'strip' | 'pictureLight' | 'uplight' | 'speaker' | 'closet' | 'ottoman' | 'barCart';

/** Walls run straight along x or y. `a` is always the end with the smaller number. */
export interface Wall {
  id: string;
  a: Pt;
  b: Pt;
  /** Thickness. */
  t: number;
  /** Unset goes up to the ceiling. */
  h?: number;
}

export type OpeningKind = 'door' | 'slider' | 'closet' | 'window' | 'cased' | 'garage';

export interface Opening {
  id: string;
  wall: string;
  kind: OpeningKind;
  /** Where it starts, as an x or y on the plan. */
  at: number;
  w: number;
  h: number;
  sill: number;
  /** Which end the hinges are on: the smaller number, or the larger. Of a pair of doors, the one with the knob. */
  hinge?: 'lo' | 'hi';
  /** The side it opens toward: the smaller number, or the larger. */
  swing?: '-' | '+';
  /** Goes up with the roof instead of having a level top. */
  sloped?: boolean;
  /** Height of a bar across the glass. */
  rail?: number;
  /** Glass you can't see through. */
  frosted?: boolean;
  /** How a window opens: half of it slides, or two panes swing out from its ends. */
  opens?: 'fixed' | 'slide' | 'pair';
  optionId?: string | null;
  /** A wall paint on the door itself, over the color its product comes in. On an open doorway, the paint, paper or tile on its sides and top. */
  paintId?: string | null;
}

/** A level ceiling lower than the roof. */
export interface LowCeiling { id: string; x0: number; y0: number; x1: number; y1: number; h: number }

/** A butterfly roof: lowest along a line of constant x and rising both ways. Heights are to the underside. */
export interface Roof { x: number; low: number; left: number; right: number }

export interface Thing {
  id: string;
  category: string;
  /** Null is what is there now. */
  optionId: string | null;
  /** Middle of the back edge. */
  x: number;
  y: number;
  /** Degrees clockwise on the plan. At 0 the back is toward the top of it. */
  rot: number;
  /** Height of the bottom edge. Ignored for things that hang from the ceiling. */
  elev: number;
  /** Used when the product doesn't say. */
  size: { w: number; d: number; h: number };
  /** Use this size even when the product has one, for cabinets cut to fit. */
  custom?: boolean;
  /** Several of the same, centered on the position, for pairs of lights. */
  repeat?: { count: number; spacing: number };
  /** Moves along with this one. */
  on?: string;
  /** Left and right swapped, such as a tub with its drain at the other end. */
  flip?: boolean;
  locked?: boolean;
  /** What to call it until a product is picked. */
  name?: string;
  /** The color of the one there now, when it isn't the usual. */
  now?: string;
  /** Runs into the corner on its right, or on its left when flipped. Hung cabinets get a front cut across the corner. */
  corner?: boolean;
  /** Which stock piece a cabinet, cupboard or tall cabinet is, such as a sink cabinet or a lazy Susan, when it is one. */
  piece?: string;
  /** A narrower piece off the back of one end of a bar, which makes it an L. */
  leg?: { w: number; d: number };
  /** The counter carries on past the back, so it has no lip standing up there. */
  through?: boolean;
  /** The stock cabinet boxes a run is made of, left to right as you face it. Any under 6 in. wide is a filler. Used when they add up to the width. */
  boxes?: number[];
  /** How deep the cabinet boxes are, when the counter on them is deeper than a box and its usual inch past the front. */
  deep?: number;
  /** Countertop product, or the tile on the walls of a tub surround. */
  topId?: string;
  /** Units to buy for it, when it isn't the product's own number. */
  qty?: number;
}

/** A product a room needs that isn't drawn, such as a shower valve. */
export interface Extra { optionId: string; qty?: number }

export type RoomType = 'bath' | 'bedroom' | 'living' | 'kitchen' | 'laundry' | 'hall' | 'patio' | 'outside' | 'other';

export type NowFloor = 'carpet' | 'tile' | 'bath-tile' | 'vinyl' | 'concrete';

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  /** Corners, along the middle of the walls. Empty for the outside of the house. */
  shape: Pt[];
  /** No ceiling. */
  sky?: boolean;
  /** What is on the floor today. */
  now: NowFloor;
  /** Finishes: 'floor', 'ceiling', 'walls' for all of them, or one wall by its key. */
  cover: Record<string, Cover>;
  /** Baseboard product. */
  trimId?: string;
  extras: Extra[];
  /** Replace the calculated areas, in square feet. */
  floorSqFt?: number;
  wallSqFt?: number;
  budget?: number;
  notes?: string;
}

/** A saved look for one room. */
export interface Combo {
  id: string;
  roomId: string;
  name: string;
  savedAt: string;
  cover: Room['cover'];
  trimId?: string;
  extras: Extra[];
  things: Thing[];
  /** New heights for walls, by id, when the look changes them, like a half wall cut down under a counter. */
  walls?: Record<string, number>;
  /** A small picture, as a data URL. */
  shot?: string;
}

export interface ProductSet { id: string; name: string }

/** A finish for every part of the house at once, saved by you. */
/** Everything in the house a preset styles, without moving a wall. See model/presets.ts. */
export interface HouseLook {
  /** Each room's floor, walls, ceiling, any one wall or part of one, and its baseboards, by room. */
  rooms: Record<string, { cover: Room['cover']; trimId?: string }>;
  /** The product of every fixture already in the house, the counter or tile on it, and the stock piece a cabinet is (a glass-door cupboard, say), by its id. Null is what is there now. */
  things: Record<string, { optionId: string | null; topId?: string; piece?: string }>;
  /** Doors inside the house, by id, and any paint on them. */
  doors: Record<string, { optionId: string | null; paintId?: string | null }>;
  /** Furniture, rugs, lamps, art and curtains, in place of what the house has. */
  furnish: Thing[];
  /** The kitchen's cabinets, counters, shelves, tile and appliances, in place of the ones there, when the look rebuilds it. */
  kitchen?: Thing[];
}

export interface Preset {
  id: string;
  name: string;
  savedAt: string;
  look: HouseLook;
}

export interface Settings {
  taxPct: number;
  wastePct: number;
  paintCoats: number;
  /** Whole-house ceiling. When empty, the room budgets are added up. */
  budget?: number;
  lastBackup?: string;
}

/** Everything that makes up the house itself. */
export interface House {
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  low: LowCeiling[];
  roof: Roof;
  things: Thing[];
}

export interface Project extends House {
  version: 2;
  /** Which measuring of the house it started from. */
  plan: number;
  catalog: Option[];
  sets: ProductSet[];
  combos: Combo[];
  /** Whole-house presets you saved. */
  presets?: Preset[];
  settings: Settings;
  /** Replace the calculated number of units to buy, by option id. */
  qtyOverrides: Record<string, number>;
  /** Distances measured in the real house, to work the plan out again from. */
  measured?: FieldMeasure[];
}

/**
 * A distance measured in the real house, in inches. `model` is what the plan said when it was measured.
 * Across: from one side of a wall straight across to the side of another that faces it, at `along` on the plan. Height: from the floor to the ceiling at a spot.
 */
export type FieldMeasure =
  | { id: string; kind: 'across'; a: { room: string; face: string }; b: { room: string; face: string }; along: number; model: number; length: number }
  | { id: string; kind: 'height'; room: string; x: number; y: number; model: number; length: number };

/** A file kept with the project as a data address: a picture, or a 3D model. */
export interface StoredTexture { src: string; w: number; h: number; normal?: string; rough?: string; /** Heights, white highest, for a made-up finish with relief. */ height?: string }
export type Textures = Record<string, StoredTexture>;

export type Lookup = (id: string | null | undefined) => Option | undefined;

/** What you can point at. */
export type Target =
  | { kind: 'thing'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'wall'; room: string; face: string }
  | { kind: 'floor'; room: string }
  | { kind: 'ceiling'; room: string };
