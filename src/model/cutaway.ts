import { faces, isFlat, OUTSIDE, roomAt, wallLine } from './structure';
import type { House, Wall } from './types';

/** Which walls are cut down to a low strip, to see over them into the rooms behind. */

/** How much of a cut wall is left, in inches. */
export const STUB = 6;
/** Half walls are short enough to see over. */
export const isLow = (w: Wall) => !!w.h && w.h < 60;
/** For each wall, the parts of it that are cut, from one spot along it to another. A wall cut all the way goes on forever both ways. */
export type Cuts = Record<string, [number, number][]>;

/** Where one side of a wall goes from one room to another, so the part in front of each room is on its own. */
function breaks(h: House): Map<string, number[]> {
  const all = new Map<string, number[]>();
  for (const f of faces(h)) {
    const list = all.get(f.wall.id) ?? [];
    all.set(f.wall.id, list);
    if (f.strips.length) list.push(Math.min(...f.strips.map((s) => s.c0)), Math.max(...f.strips.map((s) => s.c1)));
  }
  return all;
}

/** One break for each wall that comes up against this one, in the middle of it. */
const apart = (list: number[]) => {
  const groups: number[][] = [];
  for (const c of list.sort((a, b) => a - b)) { const last = groups[groups.length - 1]; if (last && c - last[0] < 10) last.push(c); else groups.push([c]); }
  return groups.map((g) => (g[0] + g[g.length - 1]) / 2);
};

/**
 * Looking down from a corner, a wall with a room behind it is in the way, and one with nothing behind it is a backdrop.
 * In the room you are looking at, every wall on the far side stands, whatever is behind it.
 */
export function cutaway(h: House, toward: { x: number; y: number }, focus?: string): Cuts {
  const cuts: Cuts = {}, at = breaks(h);
  for (const w of h.walls) {
    const flat = isFlat(w), n = flat ? toward.y : toward.x;
    // Seen from the end, it hides nothing.
    if (isLow(w) || Math.abs(n) < 0.08) continue;
    const [lo, hi] = flat ? [w.a[0], w.b[0]] : [w.a[1], w.b[1]], ends = [lo, ...apart((at.get(w.id) ?? []).filter((c) => c > lo + 8 && c < hi - 8)), hi];
    const past = (w.t / 2 + 3) * Math.sign(n), line = wallLine(w), room = (c: number, by: number) => (flat ? roomAt(h.rooms, c, line + by) : roomAt(h.rooms, line + by, c));
    const cut = (c: number) => {
      const behind = room(c, past), front = room(c, -past);
      if (!behind || behind.id === OUTSIDE) return false;
      if (behind.id === focus) return true;
      return !behind.sky && !(focus && front?.id === focus);
    };
    // A short end of a wall goes with the longer part beside it, so no post is left standing on its own.
    const long = ends.slice(1).map((c, i) => c - ends[i]), gone = long.map((_, i) => cut((ends[i] + ends[i + 1]) / 2)), parts: [number, number][] = [];
    const goes = gone.map((g, i) => (long[i] >= 30 || long.length < 2 ? g : gone[i === 0 || (i + 1 < long.length && long[i + 1] > long[i - 1]) ? i + 1 : i - 1]));
    for (let i = 0; i + 1 < ends.length; i++) {
      if (!goes[i]) continue;
      const last = parts[parts.length - 1], a = i ? ends[i] : -Infinity, b = i + 2 < ends.length ? ends[i + 1] : Infinity;
      if (last && last[1] === a) last[1] = b; else parts.push([a, b]);
    }
    if (parts.length) cuts[w.id] = parts;
  }
  return cuts;
}

export const isCut = (cuts: Cuts, wall: string, c: number) => !!cuts[wall]?.some(([a, b]) => c >= a && c <= b);

/** A stretch of a wall in pieces that each stand or are cut all the way along. */
export function split(cuts: Cuts, wall: string, a: number, b: number): { a: number; b: number; cut: boolean }[] {
  const ends = [a, ...(cuts[wall] ?? []).flat().filter((c) => c > a && c < b), b], all: { a: number; b: number; cut: boolean }[] = [];
  for (let i = 0; i + 1 < ends.length; i++) all.push({ a: ends[i], b: ends[i + 1], cut: isCut(cuts, wall, (ends[i] + ends[i + 1]) / 2) });
  return all;
}

/** A corner of a triangle: where it is, and whatever else goes along with it. */
type Corner = number[];
/** The part of a shape on one side of a line, where `k` of every corner is at most `to`, or at least. */
function keep(shape: Corner[], k: number, to: number, least: boolean): Corner[] {
  const out: Corner[] = [], inside = (p: Corner) => (least ? p[k] >= to : p[k] <= to);
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length];
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) { const t = (to - p[k]) / (q[k] - p[k]); out.push(p.map((v, j) => v + (q[j] - v) * t)); }
  });
  return out;
}

/** What is left of a triangle of a wall. Corners start with x, height and y. */
export function carve(cuts: Cuts, wall: Wall, tri: Corner[]): Corner[][] {
  if (!cuts[wall.id]) return [tri];
  const k = isFlat(wall) ? 0 : 2, a = Math.min(...tri.map((p) => p[k])), b = Math.max(...tri.map((p) => p[k])), out: Corner[][] = [];
  for (const q of b - a < 0.01 ? [{ a, b, cut: isCut(cuts, wall.id, a) }] : split(cuts, wall.id, a, b)) {
    let shape = tri;
    if (q.a > a) shape = keep(shape, k, q.a, true);
    if (q.b < b) shape = keep(shape, k, q.b, false);
    if (q.cut) shape = keep(shape, 1, STUB, false);
    for (let i = 1; i + 1 < shape.length; i++) out.push([shape[0], shape[i], shape[i + 1]]);
  }
  return out;
}
