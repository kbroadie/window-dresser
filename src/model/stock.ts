import { pieceById } from './pieces';
import { alongOf, COUNTER, frontOf, hasCounter, middle, mountOf, overhangOf, shapeOf } from './things';
import type { Overhang, Shape, Thing } from './types';

/** A size something is really sold in, in inches: width, depth, height, and what kind it is when that matters. */
export interface Fit { w: number; d: number; h: number; kind?: string; /** Made for a corner. */ corner?: true }
type Size = { w: number; d: number; h: number };

/** Every 3 in. from one width to another. */
const steps = (from: number, to: number) => Array.from({ length: (to - from) / 3 + 1 }, (_, i) => from + i * 3);
/** Each width at each height, at one depth. */
const grid = (ws: number[], d: number, hs: number[], kind?: string): Fit[] => hs.flatMap((h) => ws.map((w) => ({ w, d, h, ...(kind ? { kind } : {}) })));
const sizes = (kind: string, ...list: [number, number, number][]): Fit[] => list.map(([w, d, h]) => ({ w, d, h, kind }));
/** How tall the cupboards that go over a microwave, a hood or a fridge are. */
const SHORT = [12, 15, 18, 24];
const corners = (list: Fit[], kind: string): Fit[] => list.map((f) => ({ ...f, kind, corner: true }));

/**
 * The sizes each kind of cabinet and appliance is really sold in, as whole sets of width, depth and height, never one alone,
 * so a size here can always be bought. Cabinets are what a home center sells, off the shelf or by special order. A fridge, a range,
 * a dishwasher, a washer and a dryer are one model each, so their sizes are the ones in this house and the ones being considered for it.
 */
export const STOCK: Partial<Record<Shape, Fit[]>> = {
  // Floor cabinets are 34 1/2 in. boxes, 24 in. deep, under a 1 1/2 in. counter. The shallower ones are ordered: 21 in. is as deep as a vanity. A 12 in. deep one is a 30 in. wall cabinet on a 4 1/2 in. toe kick.
  // A blind corner cabinet runs into the corner, with its door on the open end, and comes 33 to 48 in. wide.
  cabinetBase: [...[24, 21, 18, 15].flatMap((d) => grid(steps(9, 36), d, [36])), ...grid(steps(9, 36), 12, [36], 'Cupboard, 30 in. tall, on a toe kick'), ...corners(grid([33, 36, 39, 42, 45, 48], 24, [36]), 'Blind corner cabinet')],
  // Wall cabinets 30, 36 and 42 in. tall come in every width, 12 in. deep, or 15 when ordered. The short ones go over a microwave, a hood or a fridge, 24 to 36 in. wide:
  // 12 or 15 in. deep over a microwave or a hood, and 24 over a fridge, or ordered 18 or 21 to come out level with something shallower.
  // A corner cupboard is 24 in. along each wall, with its door across the corner. A blind corner cupboard is an ordinary size.
  cabinetUpper: [...[12, 15].flatMap((d) => grid(steps(9, 36), d, [30, 36, 42])), ...[12, 15].flatMap((d) => grid(steps(24, 36), d, SHORT)), ...[24, 21, 18].flatMap((d) => grid(steps(24, 36), d, SHORT, 'Over a fridge')), ...corners(grid([24], 24, [30, 36, 42]), 'Corner cupboard')],
  // Pantries are 24 in. deep, or shallower as a utility cabinet, usually 12 in.
  cabinetTall: [...grid([18, 24, 30], 24, [84, 90, 96]), ...[12, 15, 18, 21].flatMap((d) => grid([18, 24], d, [84, 90, 96], 'Utility'))],
  // The top freezer is the one in the house now.
  fridge: [...sizes('Top freezer', [30, 32, 66.375]), ...sizes('French door, counter depth', [32.125, 28.125, 70])],
  // To the cooktop, which sits level with the counter. A freestanding range has a back guard over that.
  range: [...sizes('Here now', [30, 27, 36]), ...sizes('Gas', [29.9375, 26.4375, 36.125]), ...sizes('Slide-in gas', [29.9375, 26.4375, 36.25])],
  hood: [...sizes('Under a cabinet', [24, 20, 6], [30, 20, 6], [36, 20, 6]), ...sizes('On the wall, with a chimney', [30, 20, 30], [36, 20, 30]),
    // An insert in a wood cover, as deep as a hood should be to reach over the front burners.
    ...sizes('Insert in a cover', [30, 18, 18], [30, 21, 18], [30, 22, 18], [36, 21, 18], [36, 22, 18], [30, 21, 24], [36, 21, 24])],
  dishwasher: sizes('Here now', [23.875, 24.5, 33.625]),
  // A kitchen sink is as big as its rim, and as deep as its bowl.
  sink: [...sizes('Single bowl', [25, 22, 9], [30, 21, 9], [33, 21, 9], [33, 22, 9], [36, 21, 10]), ...sizes('Double bowl', [33, 22, 9], [36, 22, 10])],
  // Out from the wall and up from the counter: a bath faucet, and a kitchen one.
  faucet: [...sizes('Bath', [6, 6, 7], [8, 6, 7]), ...sizes('Kitchen', [9, 8, 14], [9, 8, 15], [10, 9, 17])],
  toilet: [...sizes('Round front', [17, 28, 30]), ...sizes('Compact elongated', [17, 29, 30]), ...sizes('Elongated', [18, 30, 30]), ...sizes('Elongated, chair height', [18, 30, 31])],
  // Alcove tubs, to the top of the rim.
  tub: [...sizes('Alcove', [54, 30, 15], [60, 30, 15], [60, 30, 17], [60, 32, 20], [60, 36, 20], [66, 32, 20], [72, 36, 22])],
  // To the top of the counter on it, in the widths and depths they come in. The 28 and 29 in. ones are for the two baths here.
  vanity: grid([18, 24, 30, 36, 48, 60, 72], 18, [34]).concat(grid([24, 28, 29, 30, 36, 48, 60, 72], 19, [34]), grid([24, 30, 36, 48, 60, 72], 21, [34, 36]), grid([30, 36, 48, 60, 72], 22, [34, 36])),
  washer: [...sizes('Here now', [27, 30, 39]), ...sizes('Stacked with its dryer', [23.75, 27.375, 74.875])],
  dryer: sizes('Here now', [27, 30, 39]),
};

/**
 * Shelves are cut to length from a board, so they come any length up to a board's 8 ft., but only as deep as boards come, and as thick for a floating
 * shelf, or with brackets. The rods a shelf hangs from are cut to length too. A bar top is cut to any length and depth.
 */
interface Cut { d: number[]; h?: number[]; most: number }
export const CUT: Partial<Record<Shape, Cut>> = {
  wallShelf: { d: [8, 10, 12], h: [1.25, 1.5, 2, 7], most: 96 },
  hangingShelf: { d: [8, 10, 12], most: 96 },
  ledge: { d: Array.from({ length: 43 }, (_, i) => i + 6), most: 120 },
};
const cutOf = (t: Pick<Thing, 'category'>) => CUT[shapeOf(t)];
const nearest = (list: number[], n: number) => list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));

/** The sizes it comes in: a corner one only in the sizes made for a corner. */
export function fitsOf(t: Pick<Thing, 'category'> & { corner?: boolean; piece?: string }): Fit[] | undefined {
  const piece = pieceById(t.piece);
  if (piece && piece.shape === shapeOf(t)) return piece.fits;
  const list = STOCK[shapeOf(t)];
  return list && list.some((f) => f.corner) ? list.filter((f) => !!f.corner === !!t.corner) : list;
}
/** Comes only in real sizes, so it is picked, moved and pulled to them in the walk through. */
export const isStocked = (t: Pick<Thing, 'category'>) => !!fitsOf(t) || !!cutOf(t);
const CABINETS = new Set<Shape>(['cabinetBase', 'cabinetUpper', 'cabinetTall']);
export const isCabinet = (t: Pick<Thing, 'category'>) => CABINETS.has(shapeOf(t));

/** The widths a home center usually has on the shelf. The ones between them are usually ordered, and so is a wall cabinet 42 in. tall. */
const ON_SHELF = new Set([12, 15, 18, 24, 30, 36]);
/** Whether a cabinet, or any box of a run of them, is a size that usually has to be ordered. Corner ones vary by line, so nothing is said of them. */
export function isOrdered(t: Thing, size: Size): boolean {
  if (!isCabinet(t) || t.corner || !isReal(t, size)) return false;
  const d = deepOf(t, size), upper = shapeOf(t) === 'cabinetUpper';
  // The short cupboards are on the shelf 30 and 36 in. wide, or only 36 when they are 24 in. deep.
  return (d !== 12 && d !== 24) || (upper && size.h > 36) || boxesIn(t, size.w).some((w) => !ON_SHELF.has(w) || (upper && size.h < 30 && w < (d > 12 ? 36 : 30)));
}

/** The boxes a run is made of, as drawn: its own list when that adds up to its width, or else one box. */
export const boxesIn = (t: Thing, w: number) => (t.boxes && Math.abs(t.boxes.reduce((a, b) => a + b, 0) - w) < 0.5 ? t.boxes : [w]);
/** How deep its boxes are: a counter can reach further than the cabinets under it. */
export const deepOf = (t: Thing, size: Size) => t.deep ?? size.d;

const same = (a: number, b: number) => Math.abs(a - b) < 0.01;
const off = (f: Fit, s: Size) => Math.abs(f.w - s.w) + Math.abs(f.d - s.d) + Math.abs(f.h - s.h);

/** Whether every box of it is a size it is really sold in. */
export function isReal(t: Thing, size: Size): boolean {
  const cut = cutOf(t);
  if (cut) return size.w > 0 && size.w <= cut.most && cut.d.some((d) => same(d, size.d)) && (!cut.h || cut.h.some((h) => same(h, size.h)));
  const fits = fitsOf(t);
  if (!fits) return true;
  const d = deepOf(t, size);
  // A spacer is cut down to whatever it fills.
  if (pieceById(t.piece)?.form === 'spacer') return size.w > 0 && size.w <= 9 && fits.some((f) => same(f.d, d) && same(f.h, size.h));
  return boxesIn(t, size.w).every((w) => fits.some((f) => same(f.w, w) && same(f.d, d) && same(f.h, size.h)));
}

/** Widths it comes in at this depth and height, smallest first. */
const widthsAt = (fits: Fit[], d: number, h: number) => [...new Set(fits.filter((f) => same(f.d, d) && same(f.h, h)).map((f) => f.w))].sort((a, b) => a - b);

/**
 * Real boxes as even as they can be that add up to no more than a run, with no filler: anything left over is left open.
 * A run too short for one box gets the smallest.
 */
export function fill(total: number, widths: number[]): number[] {
  const max = widths[widths.length - 1], n = Math.max(1, Math.ceil(total / max - 1e-9)), each = total / n;
  const boxes = Array.from({ length: n }, () => [...widths].reverse().find((w) => w <= each + 1e-9) ?? widths[0]);
  // Then make boxes one size bigger, one at a time, while the run still fits.
  for (let grew = true; grew; ) {
    grew = false;
    for (let i = 0; i < n; i++) {
      const next = widths.find((w) => w > boxes[i]), sum = boxes.reduce((a, b) => a + b, 0);
      if (next !== undefined && sum - boxes[i] + next <= total + 1e-9) { boxes[i] = next; grew = true; }
    }
  }
  return boxes;
}

/** The real size nearest to one typed or dragged: a single box takes the nearest whole size, and a run is made of real boxes. */
export function toStock(t: Thing, size: Size): Thing {
  const cut = cutOf(t);
  if (cut) return { ...t, custom: true, size: { w: Math.min(cut.most, Math.max(6, size.w)), d: nearest(cut.d, size.d), h: cut.h ? nearest(cut.h, size.h) : Math.max(1, size.h) } };
  const fits = fitsOf(t);
  if (!fits) return { ...t, size };
  const d = deepOf(t, size), want = { ...size, d };
  const best = fits.reduce((a, b) => (off(b, want) < off(a, want) ? b : a));
  // A corner piece is one box: it can't be one of a row.
  const widths = widthsAt(fits, best.d, best.h), run = !t.corner && size.w > widths[widths.length - 1] + 0.01 && widths.length > 1;
  const boxes = run ? fill(size.w, widths) : [best.w];
  const next: Thing = { ...t, custom: true, size: { w: boxes.reduce((a, b) => a + b, 0), d: t.deep !== undefined ? size.d : best.d, h: best.h } };
  if (t.deep !== undefined) next.deep = best.d;
  if (boxes.length > 1) next.boxes = boxes; else delete next.boxes;
  return next;
}

/** The handles on a thing, by the way each one pulls. The last four are on a counter's edges, and pull only the counter. */
export type Grip = 'left' | 'right' | 'down' | 'up' | 'out' | 'topLeft' | 'topRight' | 'topFront' | 'topBack';
const EDGE: Partial<Record<Grip, keyof Overhang>> = { topLeft: 'left', topRight: 'right', topFront: 'front', topBack: 'back' };
/** The edge of the counter a handle pulls, if it is one of those. */
export const edgeOf = (g: Grip) => EDGE[g];
/** How far a counter can hang past a cabinet, in inches, and the steps it moves in. */
export const MOST_OVER = 48, OVER_STEP = 0.5;
/** The same cabinet with its counter hanging this far past one side. */
export const withOverhang = (t: Thing, side: keyof Overhang, by: number): Thing => ({ ...t, over: { ...overhangOf(t), [side]: Math.min(MOST_OVER, Math.max(0, by)) } });

/**
 * Which handles it has. Most have their ends. A wall cabinet and a hood have their bottom, so their top stays where it is, and a pantry
 * and a vanity their top. Most have a front, when they come in more than one depth. Floor cabinets come only 34 1/2 in. tall, and each edge
 * of the counter on one has a handle too, but a counter hangs past its cabinet only in front, on the side away from the wall: that is its only handle. A toilet comes only by how far out and how tall, and a faucet isn't pulled at all. Neither is an appliance, which is the size its model is.
 */
export function gripsOf(t: Thing): Grip[] {
  const shape = shapeOf(t);
  // A spacer or an end panel is cut to what it fills, and is only measured.
  const form = pieceById(t.piece)?.form;
  if (form === 'spacer' || form === 'panel') return [];
  if (shape === 'cabinetBase') return ['left', 'right', ...(new Set(fitsOf(t)!.filter((f) => !t.boxes || f.w === t.boxes[0]).map((f) => f.d)).size > 1 ? ['out' as const] : []), ...(hasCounter(t) ? ['topFront'] as const : [])];
  if (shape === 'cabinetUpper' || shape === 'hood') return ['left', 'right', 'down', 'out'];
  if (shape === 'cabinetTall' || shape === 'vanity') return ['left', 'right', 'up', 'out'];
  if (shape === 'sink' || shape === 'tub') return ['left', 'right', 'out'];
  if (shape === 'toilet') return ['up', 'out'];
  if (cutOf(t)) return ['left', 'right', 'out'];
  return [];
}

/** Where a handle is, on the front edge, and which way it pulls, as x and y on the plan and height. A hanging shelf's handles are on its board, at the bottom. */
export function gripAt(t: Thing, size: Size, grip: Grip, elev = t.elev): { at: [number, number, number]; way: [number, number, number] } {
  const m = middle(t, size.d), a = alongOf(t.rot), f = frontOf(t.rot), fx = m.x + (f.x * size.d) / 2, fy = m.y + (f.y * size.d) / 2;
  const mid = shapeOf(t) === 'hangingShelf' ? elev + 0.75 : elev + size.h / 2;
  const edge = EDGE[grip];
  if (edge) {
    const by = overhangOf(t)[edge], z = elev + size.h - COUNTER / 2, [v, half] = edge === 'left' ? [{ x: -a.x, y: -a.y }, size.w / 2] : edge === 'right' ? [a, size.w / 2] : edge === 'front' ? [f, size.d / 2] : [{ x: -f.x, y: -f.y }, size.d / 2];
    return { at: [m.x + v.x * (half + by), m.y + v.y * (half + by), z], way: [v.x, v.y, 0] };
  }
  switch (grip) {
    case 'right': return { at: [fx + (a.x * size.w) / 2, fy + (a.y * size.w) / 2, mid], way: [a.x, a.y, 0] };
    case 'left': return { at: [fx - (a.x * size.w) / 2, fy - (a.y * size.w) / 2, mid], way: [-a.x, -a.y, 0] };
    case 'down': return { at: [fx, fy, elev], way: [0, 0, -1] };
    case 'up': return { at: [fx, fy, elev + size.h], way: [0, 0, 1] };
    default: return { at: [fx, fy, mid], way: [f.x, f.y, 0] };
  }
}

/**
 * The real size a handle pulled this far comes to. The size it is pulled along changes to the nearest it comes in, keeping the other two
 * if it comes that way, and otherwise taking the nearest whole size that does. The other side stays put: the top, for a handle at the bottom.
 * Pulling an end of a run changes the box at that end.
 */
export function stretch(t: Thing, size: Size, grip: Grip, by: number): Thing {
  const edge = EDGE[grip];
  if (edge) return withOverhang(t, edge, Math.round((overhangOf(t)[edge] + by) / OVER_STEP) * OVER_STEP);
  const cut = cutOf(t);
  if (cut) {
    // Cut a whole inch at a time, from the end pulled. A ceiling shelf grows out from its middle.
    const next: Thing = { ...t, custom: true, size: { ...size } };
    if (grip === 'out') {
      next.size.d = nearest(cut.d, size.d + by);
      if (mountOf(t) === 'ceiling') { const was = middle(t, size.d), now = middle(next, next.size.d); next.x += was.x - now.x; next.y += was.y - now.y; }
      return next;
    }
    const w = Math.min(cut.most, Math.max(6, size.w + Math.round(by))), a = alongOf(t.rot), side = grip === 'right' ? 1 : -1;
    next.size.w = w; next.x = t.x + (a.x * (w - size.w) * side) / 2; next.y = t.y + (a.y * (w - size.w) * side) / 2;
    return next;
  }
  const fits = fitsOf(t);
  if (!fits) return t;
  const d = deepOf(t, size), list = [...boxesIn(t, size.w)], run = list.length > 1;
  const dim = grip === 'left' || grip === 'right' ? 'w' : grip === 'out' ? 'd' : 'h', end = grip === 'right' ? list.length - 1 : 0;
  const now: Fit = { w: list[end], d, h: size.h }, want = now[dim] + by;
  // A run keeps its depth and height for every box, and changes them only if every box comes that way.
  const ok = (f: Fit) => !run || dim === 'w' || list.every((w) => fits.some((g) => same(g.w, w) && same(g.d, dim === 'd' ? f.d : d) && same(g.h, dim === 'h' ? f.h : size.h)));
  const keep = fits.filter((f) => ok(f) && (['w', 'd', 'h'] as const).every((k) => k === dim || same(f[k], now[k])));
  const pool = keep.length > 1 || run ? keep : fits;
  if (!pool.length) return t;
  const pick = pool.reduce((a, b) => { const da = Math.abs(a[dim] - want), db = Math.abs(b[dim] - want); return db < da - 1e-9 || (Math.abs(db - da) < 1e-9 && off(b, now) < off(a, now)) ? b : a; });
  const next: Thing = { ...t, custom: true, size: { ...size } };
  list[end] = pick.w;
  const w = list.reduce((a, b) => a + b, 0), grow = w - size.w, a = alongOf(t.rot), side = grip === 'right' ? 1 : grip === 'left' ? -1 : 0;
  next.size.w = w;
  next.x = t.x + (a.x * grow * side) / 2;
  next.y = t.y + (a.y * grow * side) / 2;
  if (t.deep !== undefined) next.deep = pick.d; else next.size.d = pick.d;
  next.size.h = pick.h;
  // A handle at the bottom keeps the top where it is.
  if (grip === 'down') next.elev = Math.max(0, t.elev + size.h - pick.h);
  if (list.length > 1) next.boxes = list; else delete next.boxes;
  return next;
}
