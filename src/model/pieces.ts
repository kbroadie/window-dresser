import type { Fit } from './stock';
import type { Shape, Thing } from './types';

/** How a piece is drawn: its doors, drawers, shelves or opening. */
export type Form =
  | 'doorDrawer' | 'drawers' | 'sink' | 'sinkTilt' | 'pullout' | 'microwave' | 'open' | 'blind' | 'susan'
  | 'doors' | 'glass' | 'wine' | 'diagonal' | 'blindWall' | 'susanWall' | 'spacer' | 'panel'
  | 'pantry' | 'oven';

/**
 * One piece of a stock line of cabinets, as a home center sells them, assembled, in whole sizes: what it is for, how it looks,
 * and every width, depth and height it comes in. A cabinet stands on the floor, a cupboard hangs on the wall, and a tall cabinet is both.
 * Cabinets are 34 1/2 in. boxes, measured here to the top of a 1 1/2 in. counter.
 */
export interface Piece {
  id: string;
  name: string;
  shape: Extract<Shape, 'cabinetBase' | 'cabinetUpper' | 'cabinetTall'>;
  form: Form;
  fits: Fit[];
  /** Made to go in a corner. */
  corner?: true;
  /** For one use, like a sink or a microwave, rather than storage. */
  special?: true;
  /** The size it is first set down at, when it isn't the one nearest the usual for its kind. */
  usual?: { w: number; d: number; h: number };
}

const steps = (from: number, to: number) => Array.from({ length: (to - from) / 3 + 1 }, (_, i) => from + i * 3);
const each = (ws: number[], d: number, hs: number[]): Fit[] => hs.flatMap((h) => ws.map((w) => ({ w, d, h })));
/** The same sizes at more than one depth. */
const depths = (ws: number[], ds: number[], hs: number[]): Fit[] => ds.flatMap((d) => each(ws, d, hs));
/** How tall the cupboards that go over a microwave, a hood or a fridge are. */
const SHORT = [12, 15, 18, 24];
const square = (ws: number[], h: number): Fit[] => ws.map((w) => ({ w, d: w, h }));

export const PIECES: Piece[] = [
  // Cabinets, on the floor.
  // A strip of the cabinets' wood, flush with their doors, cut to fill what is left between a cabinet and a wall, an appliance or another cabinet,
  // so doors can open past what is beside them. It comes 3, 6 or 9 in. wide and is cut down to fit.
  { id: 'base-spacer', name: 'Spacer', shape: 'cabinetBase', form: 'spacer', fits: depths([3, 6, 9], [24, 21, 18, 15, 12], [36]) },
  { id: 'wall-spacer', name: 'Spacer', shape: 'cabinetUpper', form: 'spacer', fits: depths([3, 6, 9], [12, 15, 24, 27], [12, 15, 18, 24, 30, 36, 42]) },
  { id: 'base', name: 'Cabinet, door and drawer', shape: 'cabinetBase', form: 'doorDrawer', fits: depths(steps(9, 36), [24, 21, 18, 15], [36]) },
  { id: 'base-drawers', name: 'Three-drawer cabinet', shape: 'cabinetBase', form: 'drawers', fits: depths([12, 15, 18, 21, 24, 30, 36], [24, 27, 21, 18, 15], [36]) },
  { id: 'base-sink', name: 'Sink cabinet', shape: 'cabinetBase', form: 'sink', fits: each([24, 30, 33, 36, 42], 24, [36]), special: true },
  { id: 'base-sink-tilt', name: 'Sink cabinet with tilt-out trays', shape: 'cabinetBase', form: 'sinkTilt', fits: each([24, 30, 33, 36, 42], 24, [36]), special: true },
  { id: 'base-trash', name: 'Pull-out trash cabinet', shape: 'cabinetBase', form: 'pullout', fits: each([15, 18], 24, [36]), special: true },
  { id: 'base-spice', name: 'Pull-out spice rack', shape: 'cabinetBase', form: 'pullout', fits: each([9], 24, [36]), special: true },
  { id: 'base-microwave', name: 'Microwave cabinet', shape: 'cabinetBase', form: 'microwave', fits: each([24, 27, 30], 24, [36]), special: true },
  { id: 'base-end', name: 'End shelf cabinet, open', shape: 'cabinetBase', form: 'open', fits: each([9, 12], 24, [36]), special: true },
  { id: 'base-shallow', name: 'Shallow cabinet, 12 in. deep, a cupboard on a toe kick', shape: 'cabinetBase', form: 'doorDrawer', fits: each(steps(9, 36), 12, [36]), special: true },
  { id: 'base-blind', name: 'Blind corner cabinet', shape: 'cabinetBase', form: 'blind', fits: each([33, 36, 39, 42, 45, 48], 24, [36]), corner: true },
  { id: 'base-susan', name: 'Lazy Susan corner cabinet', shape: 'cabinetBase', form: 'susan', fits: square([33, 36], 36), corner: true },
  // Cupboards, on the wall.
  { id: 'wall', name: 'Cupboard', shape: 'cabinetUpper', form: 'doors', fits: [...depths(steps(9, 36), [12, 15], [30, 36, 42]), ...depths(steps(24, 36), [12, 15], SHORT)] },
  { id: 'wall-short', name: 'Short cupboard, over a microwave or hood', shape: 'cabinetUpper', form: 'doors', fits: depths(steps(24, 36), [12, 15, 18], SHORT), special: true, usual: { w: 30, d: 12, h: 12 } },
  { id: 'wall-glass', name: 'Glass door cupboard', shape: 'cabinetUpper', form: 'glass', fits: each([15, 18, 24, 30, 36], 12, [30, 36, 42]), special: true },
  { id: 'wall-fridge', name: 'Cupboard over a fridge', shape: 'cabinetUpper', form: 'doors', fits: depths(steps(24, 36), [24, 27, 21, 18], SHORT), special: true, usual: { w: 36, d: 24, h: 12 } },
  { id: 'wall-wine', name: 'Wine rack cupboard', shape: 'cabinetUpper', form: 'wine', fits: each([30, 36], 12, [12, 15, 18]), special: true },
  { id: 'wall-end', name: 'End shelf cupboard, open', shape: 'cabinetUpper', form: 'open', fits: each([9, 12], 12, [30, 36, 42]), special: true },
  { id: 'wall-diagonal', name: 'Corner cupboard, door across the corner', shape: 'cabinetUpper', form: 'diagonal', fits: each([24], 24, [30, 36, 42]), corner: true },
  { id: 'wall-susan', name: 'Corner cupboard, square, two doors folding into the corner, with a lazy Susan', shape: 'cabinetUpper', form: 'susanWall', fits: each([21, 24], 24, [30, 36, 42]), corner: true },
  { id: 'wall-blind', name: 'Blind corner cupboard', shape: 'cabinetUpper', form: 'blindWall', fits: each([24, 27, 30, 33, 36], 12, [30, 36, 42]), corner: true },
  // Tall cabinets, from the floor up past the cupboards.
  // A board of the cabinets' wood, floor to the cupboards' tops, that closes off the side of a fridge or a run, so it reads as built in.
  { id: 'tall-panel', name: 'End panel', shape: 'cabinetTall', form: 'panel', fits: depths([0.75], [24, 25.5, 28.5], [84, 90, 96]) },
  { id: 'tall-pantry', name: 'Pantry', shape: 'cabinetTall', form: 'pantry', fits: each([18, 24, 30], 24, [84, 90, 96]) },
  { id: 'tall-utility', name: 'Utility cabinet, 12 in. deep or more', shape: 'cabinetTall', form: 'pantry', fits: depths([18, 24], [12, 15, 18, 21], [84, 90, 96]) },
  { id: 'tall-oven', name: 'Wall oven cabinet', shape: 'cabinetTall', form: 'oven', fits: each([30, 33], 24, [84, 90, 96]), special: true },
];

export const pieceById = (id: string | undefined) => (id ? PIECES.find((p) => p.id === id) : undefined);

/** How it is drawn: as its piece, or else as a corner one or a plain one. */
export function formOf(t: Pick<Thing, 'piece' | 'corner'>, shape: Shape): Form {
  const p = pieceById(t.piece);
  if (p) return p.form;
  if (shape === 'cabinetBase') return t.corner ? 'blind' : 'doorDrawer';
  if (shape === 'cabinetUpper') return t.corner ? 'susanWall' : 'doors';
  return 'pantry';
}

/** The kind of thing a piece is placed as. */
export const categoryOfPiece = (p: Piece) => (p.shape === 'cabinetBase' ? 'Cabinets' : p.shape === 'cabinetUpper' ? 'Cupboards' : 'Tall cabinet');

/** The size it is shown and first set down at: the one nearest the usual 30 in. wide, at the usual height for its kind. */
export function usualFit(p: Piece): { w: number; d: number; h: number } {
  if (p.usual) return { ...p.usual };
  const h = p.shape === 'cabinetUpper' ? 30 : p.shape === 'cabinetTall' ? 84 : 36;
  const f = p.fits.reduce((a, b) => (Math.abs(b.w - 30) + Math.abs(b.h - h) < Math.abs(a.w - 30) + Math.abs(a.h - h) ? b : a));
  return { w: f.w, d: f.d, h: f.h };
}

/** Which piece it is: its own, or for one from before pieces, the one it is drawn and sized as. */
export function pieceOf(t: Pick<Thing, 'piece' | 'corner' | 'size' | 'deep'>, shape: Shape): Piece | undefined {
  const own = pieceById(t.piece);
  if (own && own.shape === shape) return own;
  const d = t.deep ?? t.size.d;
  if (shape === 'cabinetBase') return pieceById(t.corner ? 'base-blind' : d < 14 ? 'base-shallow' : 'base');
  if (shape === 'cabinetUpper') return pieceById(t.corner ? 'wall-susan' : d > 16 ? 'wall-fridge' : t.size.h < 30 ? 'wall-short' : 'wall');
  if (shape === 'cabinetTall') return pieceById(d < 23 ? 'tall-utility' : 'tall-pantry');
  return undefined;
}
