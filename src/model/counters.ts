import { alongOf, corners, counterOf, frontOf, hasCounter, ownCounter, thingSize } from './things';
import type { House, Lookup, Thing } from './types';

/**
 * Counters that touch or run over each other at the same height are one surface, as one slab would be cut for them:
 * each part of it is drawn once, the surface is outlined and measured as a whole, and a finish goes on all of it.
 */

/** A rectangle in plan, square to the house. */
export interface Rect { x0: number; y0: number; x1: number; y1: number }
/** A straight piece of a surface's outline, in plan. */
export interface Edge { a: [number, number]; b: [number, number] }

/** Closer than this counts as touching. */
const NEAR = 0.05;

/** A cabinet's counter in plan, and how high its top is, if it has one and stands square to the house. */
export function counterRect(t: Thing, lookup: Lookup): { r: Rect; z: number } | undefined {
  if (!hasCounter(t) || t.rot % 90 !== 0) return undefined;
  const size = thingSize(t, lookup(t.optionId)), c = corners(counterOf(t, size), lookup), xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  return { r: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, z: t.elev + size.h };
}

/** Whether two counters at the same height share some of an edge, or more. Corners only touching don't count. */
const joined = (a: { r: Rect; z: number }, b: { r: Rect; z: number }) => {
  if (Math.abs(a.z - b.z) > 0.1) return false;
  const ox = Math.min(a.r.x1, b.r.x1) - Math.max(a.r.x0, b.r.x0), oy = Math.min(a.r.y1, b.r.y1) - Math.max(a.r.y0, b.r.y0);
  return ox > -NEAR && oy > -NEAR && (ox > NEAR || oy > NEAR) && !(ox <= NEAR && oy <= NEAR);
};

/** Every counter surface in the house: the cabinets under each, in the order the house lists them. */
export function surfaces(h: House, lookup: Lookup): string[][] {
  const tops = h.things.map((t) => ({ id: t.id, c: counterRect(t, lookup) })).filter((x): x is { id: string; c: { r: Rect; z: number } } => !!x.c);
  const up = tops.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) if (joined(tops[i].c, tops[j].c)) up[root(j)] = root(i);
  const groups = new Map<number, string[]>();
  tops.forEach((x, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), x.id]));
  return [...groups.values()];
}

/** The cabinets whose counters make one surface with this one's, it among them, or none if it has no counter. */
export const surfaceOf = (h: House, id: string, lookup: Lookup): string[] => surfaces(h, lookup).find((g) => g.includes(id)) ?? [];

/** Cut a plan into cells along every edge of these rectangles, and say which cells any of them covers. */
function cells(rects: Rect[], within?: Rect) {
  const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const cut = (k: 'x' | 'y') => {
    const lo = within ? within[`${k}0`] : -Infinity, hi = within ? within[`${k}1`] : Infinity;
    const all = [...(within ? [lo, hi] : []), ...rects.flatMap((r) => [clip(r[`${k}0`], lo, hi), clip(r[`${k}1`], lo, hi)])].sort((a, b) => a - b);
    return all.filter((v, i) => i === 0 || v - all[i - 1] > 1e-6);
  };
  const xs = cut('x'), ys = cut('y');
  const covered = (i: number, j: number) => {
    const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
    return rects.some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
  };
  return { xs, ys, covered };
}

/** What is left of a rectangle with others taken out of it, as few rectangles as it takes. */
export function without(r: Rect, others: Rect[]): Rect[] {
  const over = others.filter((o) => o.x0 < r.x1 - NEAR && o.x1 > r.x0 + NEAR && o.y0 < r.y1 - NEAR && o.y1 > r.y0 + NEAR);
  if (!over.length) return [r];
  const { xs, ys, covered } = cells(over, r), out: Rect[] = [];
  // Runs of open cells along each row, then rows with the same run stacked into one.
  let open: Rect[] = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    const row: Rect[] = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      if (covered(i, j)) continue;
      const last = row[row.length - 1];
      if (last && Math.abs(last.x1 - xs[i]) < 1e-6) last.x1 = xs[i + 1];
      else row.push({ x0: xs[i], x1: xs[i + 1], y0: ys[j], y1: ys[j + 1] });
    }
    const next: Rect[] = [];
    for (const q of row) {
      const same = open.find((o) => Math.abs(o.x0 - q.x0) < 1e-6 && Math.abs(o.x1 - q.x1) < 1e-6 && Math.abs(o.y1 - q.y0) < 1e-6);
      if (same) { same.y1 = q.y1; next.push(same); } else next.push(q);
    }
    for (const o of open) if (!next.includes(o)) out.push(o);
    open = next;
  }
  return [...out, ...open].filter((q) => q.x1 - q.x0 > NEAR && q.y1 - q.y0 > NEAR);
}

/** The parts of a cabinet's counter to draw: all of it, unless a counter before it in the same surface already covers some. */
export function counterParts(h: House, t: Thing, lookup: Lookup): Rect[] | undefined {
  const mine = counterRect(t, lookup);
  if (!mine) return undefined;
  const group = surfaceOf(h, t.id, lookup), before = group.slice(0, group.indexOf(t.id));
  const others = before.map((id) => h.things.find((x) => x.id === id)).flatMap((x) => (x ? [counterRect(x, lookup)!.r] : []));
  return without(mine.r, others);
}

/** The parts of every counter to draw, for the ones that run into a counter before them. The rest are drawn whole. */
export function allCounterParts(h: House, lookup: Lookup): Map<string, Rect[]> {
  const out = new Map<string, Rect[]>(), rects = new Map(h.things.map((t) => [t.id, counterRect(t, lookup)?.r]));
  for (const group of surfaces(h, lookup)) {
    group.forEach((id, i) => {
      const parts = without(rects.get(id)!, group.slice(0, i).map((o) => rects.get(o)!));
      if (parts.length !== 1 || parts[0] !== rects.get(id)) out.set(id, parts);
    });
  }
  return out;
}

/** Those parts, in the cabinet's own measure: across it from its middle, and out from its back. */
export function partsIn(t: Thing, parts: Rect[]): { x: number; z: number; w: number; d: number }[] {
  const a = alongOf(t.rot), f = frontOf(t.rot), at = (x: number, y: number) => ({ u: (x - t.x) * a.x + (y - t.y) * a.y, v: (x - t.x) * f.x + (y - t.y) * f.y });
  return parts.map((r) => {
    const p = at(r.x0, r.y0), q = at(r.x1, r.y1), u0 = Math.min(p.u, q.u), u1 = Math.max(p.u, q.u), v0 = Math.min(p.v, q.v), v1 = Math.max(p.v, q.v);
    return { x: (u0 + u1) / 2, z: (v0 + v1) / 2, w: u1 - u0, d: v1 - v0 };
  });
}

/**
 * The lines to draw for a cabinet's counter on a plan, where it isn't the box's own outline: a surface is outlined once, with the first cabinet under it,
 * and a counter that isn't square to the house by itself.
 */
export function counterLines(h: House, t: Thing, lookup: Lookup): [number, number][][] {
  if (!hasCounter(t)) return [];
  if (!counterRect(t, lookup)) { if (!ownCounter(t)) return []; const c = corners(counterOf(t, thingSize(t, lookup(t.optionId))), lookup); return c.map((p, i) => [p, c[(i + 1) % 4]]); }
  const ids = surfaceOf(h, t.id, lookup);
  if (ids[0] !== t.id || (ids.length === 1 && !ownCounter(t))) return [];
  return (outlineOf(h, ids, lookup)?.edges ?? []).map((e) => [e.a, e.b]);
}

/** The outline of a surface, its straight edges joined end to end where they run on, and how high its top is. */
export function outlineOf(h: House, ids: string[], lookup: Lookup): { edges: Edge[]; z: number; box: Rect; area: number } | undefined {
  const tops = ids.map((id) => h.things.find((t) => t.id === id)).flatMap((t) => { const c = t && counterRect(t, lookup); return c ? [c] : []; });
  if (!tops.length) return undefined;
  const rects = tops.map((c) => c.r), { xs, ys, covered } = cells(rects), on = (i: number, j: number) => i >= 0 && j >= 0 && i + 1 < xs.length && j + 1 < ys.length && covered(i, j);
  const runs: Edge[] = [];
  // Along x: edges below and above each row of cells; along y: edges left and right of each column.
  for (let j = 0; j < ys.length; j++) {
    for (const side of [-1, 0]) {
      let from: number | undefined;
      for (let i = 0; i <= xs.length - 1; i++) {
        const edge = i + 1 < xs.length && on(i, j + side) !== on(i, j + side + (side ? 1 : -1)) && on(i, j + side);
        if (edge && from === undefined) from = xs[i];
        if (!edge && from !== undefined) { runs.push({ a: [from, ys[j]], b: [xs[i], ys[j]] }); from = undefined; }
      }
    }
  }
  for (let i = 0; i < xs.length; i++) {
    for (const side of [-1, 0]) {
      let from: number | undefined;
      for (let j = 0; j <= ys.length - 1; j++) {
        const edge = j + 1 < ys.length && on(i + side, j) !== on(i + side + (side ? 1 : -1), j) && on(i + side, j);
        if (edge && from === undefined) from = ys[j];
        if (!edge && from !== undefined) { runs.push({ a: [xs[i], from], b: [xs[i], ys[j]] }); from = undefined; }
      }
    }
  }
  const box = { x0: Math.min(...rects.map((r) => r.x0)), y0: Math.min(...rects.map((r) => r.y0)), x1: Math.max(...rects.map((r) => r.x1)), y1: Math.max(...rects.map((r) => r.y1)) };
  let area = 0;
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) if (covered(i, j)) area += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
  return { edges: runs.filter((e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) > NEAR), z: tops[0].z, box, area };
}
