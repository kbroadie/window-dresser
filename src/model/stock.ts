import { alongOf, frontOf, middle, shapeOf } from './things';
import type { Shape, Thing } from './types';

/** Every 3 in. from one width to another. */
const steps = (from: number, to: number) => Array.from({ length: (to - from) / 3 + 1 }, (_, i) => from + i * 3);

/**
 * Cabinet sizes a home center keeps on the shelf, in inches. Floor cabinets are 34 1/2 in. boxes under a 1 1/2 in. counter, 24 in. deep.
 * Wall cabinets are 12 in. deep, or 24 in. over a fridge. Pantry cabinets are 84, 90 or 96 in. tall.
 */
export const STOCK: Partial<Record<Shape, { w: number[]; h: number[]; d: number[] }>> = {
  cabinetBase: { w: steps(9, 36), h: [36], d: [24] },
  cabinetUpper: { w: steps(9, 36), h: [12, 15, 18, 24, 30, 36, 42], d: [12, 24] },
  cabinetTall: { w: [18, 24, 30, 33, 36], h: [84, 90, 96], d: [12, 24] },
};

/** Fillers between stock boxes are narrower than any box. */
export const FILLER = 6;

export const stockOf = (t: Pick<Thing, 'category'>) => STOCK[shapeOf(t)];
export const isCabinet = (t: Pick<Thing, 'category'>) => !!stockOf(t);

/** The stock size closest to this one. */
export const nearest = (list: number[], n: number) => list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) - 1e-9 ? b : a));

/** The boxes a run is made of, as drawn: its own list when that adds up to its width, or else one box. */
export const boxesIn = (t: Thing, w: number) => (t.boxes && Math.abs(t.boxes.reduce((a, b) => a + b, 0) - w) < 0.5 ? t.boxes : [w]);

/** Stock boxes as even as they can be that fill a run to within 3 in., and a filler for the rest. A run too short for one box gets the smallest. */
export function fill(total: number, widths: number[]): number[] {
  const min = widths[0], max = widths[widths.length - 1], step = widths[1] - widths[0];
  const sum = Math.max(min, Math.floor((total + 1e-6) / step) * step), n = Math.ceil(sum / max - 1e-9);
  const boxes = Array.from({ length: n }, () => Math.floor(sum / n / step) * step);
  for (let left = sum - boxes.reduce((a, b) => a + b, 0), i = 0; left > 0; left -= step, i++) boxes[i % n] += step;
  const filler = Math.round((total - sum) * 1000) / 1000;
  return filler > 0.01 ? [...boxes, filler] : boxes;
}

/** A cabinet set to stock sizes, from what was typed or dragged: one box snaps to the nearest, and a run is filled with stock boxes. */
export function toStock(t: Thing, size: { w: number; d: number; h: number }): Thing {
  const s = stockOf(t);
  if (!s) return { ...t, size };
  const run = size.w > s.w[s.w.length - 1] + 0.01 && s.w[1] - s.w[0] === 3, boxes = run ? fill(size.w, s.w) : [nearest(s.w, size.w)];
  const next: Thing = { ...t, custom: true, size: { w: boxes.reduce((a, b) => a + b, 0), d: nearest(s.d, size.d), h: nearest(s.h, size.h) } };
  if (boxes.length > 1) next.boxes = boxes; else delete next.boxes;
  return next;
}

/** The handles on a cabinet, by the way each one pulls. */
export type Grip = 'left' | 'right' | 'down' | 'up' | 'out';

/** Which handles a cabinet has: its ends, and the bottom of a wall cabinet or the top of a pantry, and the front of either. Floor cabinets come only 34 1/2 in. tall and 24 in. deep. */
export function gripsOf(t: Thing): Grip[] {
  const shape = shapeOf(t);
  return shape === 'cabinetBase' ? ['left', 'right'] : shape === 'cabinetUpper' ? ['left', 'right', 'down', 'out'] : shape === 'cabinetTall' ? ['left', 'right', 'up', 'out'] : [];
}

/** Where a handle is, on the front edge of the cabinet, and which way it pulls, as x and y on the plan and height. */
export function gripAt(t: Thing, size: { w: number; d: number; h: number }, grip: Grip): { at: [number, number, number]; way: [number, number, number] } {
  const m = middle(t, size.d), a = alongOf(t.rot), f = frontOf(t.rot), fx = m.x + (f.x * size.d) / 2, fy = m.y + (f.y * size.d) / 2, mid = t.elev + size.h / 2;
  switch (grip) {
    case 'right': return { at: [fx + (a.x * size.w) / 2, fy + (a.y * size.w) / 2, mid], way: [a.x, a.y, 0] };
    case 'left': return { at: [fx - (a.x * size.w) / 2, fy - (a.y * size.w) / 2, mid], way: [-a.x, -a.y, 0] };
    case 'down': return { at: [fx, fy, t.elev], way: [0, 0, -1] };
    case 'up': return { at: [fx, fy, t.elev + size.h], way: [0, 0, 1] };
    case 'out': return { at: [fx, fy, mid], way: [f.x, f.y, 0] };
  }
}

/**
 * A cabinet pulled by a handle this many inches, to the nearest stock size. The other side stays put.
 * Pulling an end of a run changes the box at that end, past any filler there.
 */
export function stretch(t: Thing, size: { w: number; d: number; h: number }, grip: Grip, by: number): Thing {
  const s = stockOf(t);
  if (!s) return t;
  const next: Thing = { ...t, custom: true, size: { ...size } };
  if (grip === 'left' || grip === 'right') {
    const list = [...boxesIn(t, size.w)], order = list.map((_, i) => i), ends = grip === 'right' ? order.reverse() : order;
    const i = ends.find((k) => list[k] >= FILLER) ?? ends[0];
    list[i] = nearest(s.w, list[i] + by);
    const w = list.reduce((a, b) => a + b, 0), grow = w - size.w, a = alongOf(t.rot), side = grip === 'right' ? 1 : -1;
    next.size.w = w;
    next.x = t.x + (a.x * grow * side) / 2;
    next.y = t.y + (a.y * grow * side) / 2;
    if (list.length > 1) next.boxes = list; else delete next.boxes;
  } else if (grip === 'down') {
    const h = nearest(s.h, size.h + by);
    next.size.h = h;
    next.elev = Math.max(0, t.elev + size.h - h);
  } else if (grip === 'up') next.size.h = nearest(s.h, size.h + by);
  else next.size.d = nearest(s.d, size.d + by);
  return next;
}
