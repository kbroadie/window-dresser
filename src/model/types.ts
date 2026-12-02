/**
 * Everything here is in real inches and knows nothing about how it is drawn.
 *
 * N, E, S and W are the top, right, bottom and left of the plan as drawn. `NORTH` in data/rooms.ts says which of them really faces north.
 * Room coordinates: origin at the top left inside corner of the plan, x grows right, y grows down.
 * Wall coordinates: origin at the bottom-left corner as you stand inside facing the wall,
 * x grows to the right, y grows up from the floor.
 */

export type Side = 'N' | 'E' | 'S' | 'W';
export const SIDES: Side[] = ['N', 'E', 'S', 'W'];

export type Unit =
  | 'each' | 'box' | 'case' | 'roll' | 'gallon' | 'kit' | 'allowance' | 'sq ft' | 'linear ft' | 'sheet';

export type Status = 'considering' | 'chosen' | 'ordered' | 'installed';

/** How many units to buy. A number is a fixed count; the others are worked out from room areas. */
export type QtyRule = number | 'floorBoxes' | 'coverage';

export type TextureMode = 'seamless' | 'mirror' | 'single';

export type GenKind =
  | 'terrazzo' | 'limestone' | 'marble' | 'checker' | 'wood' | 'palm' | 'cane' | 'grasscloth' | 'diamond' | 'plaster';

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
  /** True once someone has confirmed the texture's real width. */
  scaleVerified?: boolean;
  /** The product itself is printed with a checker pattern. */
  checker?: boolean;
  /** Means "leave this out": costs nothing and draws nothing. */
  isNone?: boolean;
  needsDetails?: boolean;
  status: Status;
  tags?: string[];
  setIds?: string[];
  notes?: string;
  priceAsOf: string;
}

export type Layout = 'grid' | 'half' | 'diagonal' | 'checker';

export type Mount = 'floor' | 'wall' | 'ceiling';

export type Shape =
  | 'toilet' | 'vanity' | 'tub' | 'tubDoor' | 'trim' | 'faucet' | 'mirror' | 'sconce' | 'fan'
  | 'cabinetBase' | 'cabinetUpper' | 'sink' | 'fridge' | 'range' | 'hood' | 'dishwasher'
  | 'washer' | 'dryer' | 'ceilingFan' | 'ceilingLight' | 'box';

export interface WallRect { wall: Side; x: number; y: number; w: number; h: number }

interface SlotBase {
  id: string;
  label: string;
  category: string;
  optionId: string | null;
  /** A decision that isn't a product. */
  resolution?: 'keep' | 'none';
  shortlist?: string[];
  /** How many of the option's units this slot needs, when it isn't the option's own number. */
  qty?: number;
}

export interface SurfaceSlot extends SlotBase {
  kind: 'surface';
  surface: 'floor' | 'ceiling' | Side;
  layout?: Layout;
  /** Turn the tile or plank 90 degrees. */
  turned?: boolean;
  /** Second square tile for a checkerboard. */
  altOptionId?: string;
}

/** Part of one or more walls with its own covering: accent paper, tub surround, backsplash. */
export interface ZoneSlot extends SlotBase {
  kind: 'zone';
  rects: WallRect[];
  layout?: Layout;
  turned?: boolean;
}

export interface ObjectSlot extends SlotBase {
  kind: 'object';
  shape: Shape;
  mount: Mount;
  /** Middle of the back edge, in room coordinates. */
  x: number;
  y: number;
  /** 0 = back against the north wall, 90 = east, 180 = south, 270 = west. */
  rot: 0 | 90 | 180 | 270;
  /** Height of the bottom edge above the floor. */
  elev: number;
  /** Size used until a product supplies its own. */
  size: { w: number; d: number; h: number };
  /** Keep the slot's size even when the product has one, for cabinet runs. */
  fixedSize?: boolean;
  /** Draw several, centered on the position, for pairs of sconces. */
  repeat?: { count: number; spacing: number };
  /** Moves along with this slot. */
  attachTo?: string;
  locked?: boolean;
  /** Left and right swapped, such as a tub with its drain at the other end. */
  flip?: boolean;
}

/** Costs money but has no place in the drawing. */
export interface ItemSlot extends SlotBase { kind: 'item' }

export type Slot = SurfaceSlot | ZoneSlot | ObjectSlot | ItemSlot;

export interface Opening {
  id: string;
  kind: 'door' | 'window' | 'cased';
  wall: Side;
  x: number;
  w: number;
  h: number;
  sill: number;
}

export type RoomType = 'bath' | 'bedroom' | 'living' | 'kitchen' | 'laundry' | 'hall' | 'patio' | 'other';

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  w: number;
  d: number;
  ceiling: { low: number; high: number; rise: 'flat' | Side };
  openings: Opening[];
  slots: Slot[];
  /** Replace the calculated areas, in square feet. */
  floorSqFt?: number;
  wallSqFt?: number;
  budget?: number;
  /** Sizes were scaled from a drawing, not measured. */
  estimated?: boolean;
  notes?: string;
  /** Position on the house map, in inches. */
  map: { x: number; y: number; w: number; h: number };
}

/** A saved set of choices for one room. */
export interface Combo {
  id: string;
  roomId: string;
  name: string;
  savedAt: string;
  room: Room;
}

export interface ProductSet { id: string; name: string }

export interface Settings {
  taxPct: number;
  wastePct: number;
  paintCoats: number;
  /** Whole-house ceiling. When empty, the room budgets are added up. */
  budget?: number;
  lastBackup?: string;
}

export interface Project {
  version: 1;
  catalog: Option[];
  rooms: Room[];
  sets: ProductSet[];
  combos: Combo[];
  settings: Settings;
  /** Replace the calculated number of units to buy, by option id. */
  qtyOverrides: Record<string, number>;
}

export interface StoredTexture { src: string; w: number; h: number }
export type Textures = Record<string, StoredTexture>;