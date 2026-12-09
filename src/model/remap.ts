import type { House, Wall } from './types';

/**
 * Where a spot on one measuring of the house is on another. Each wall that is in both moves its line, and its two faces, to where it is now,
 * and anything between walls keeps its place between them. Something against a wall stays against it.
 */
export interface Remap {
  x: (x: number, y: number) => number;
  y: (y: number, x: number) => number;
  /** Along a wall, by the wall it is on as it was. */
  along: (w: Wall, c: number) => { c: number; snapped: boolean };
}

/** Walls that stop this close to a spot still say how the rooms around it moved. */
const NEAR = 70;

const flat = (w: Wall) => w.a[1] === w.b[1];
const lineOf = (w: Wall) => (flat(w) ? w.a[1] : w.a[0]);
const spanOf = (w: Wall): [number, number] => (flat(w) ? [Math.min(w.a[0], w.b[0]), Math.max(w.a[0], w.b[0])] : [Math.min(w.a[1], w.b[1]), Math.max(w.a[1], w.b[1])]);
/** To the eighth of an inch, where it moved at all. */
const r8 = (v: number, was: number) => (Math.abs(v - was) < 0.001 ? was : Math.round(v * 8) / 8);

export function remap(was: House, now: House): Remap {
  const pairs = was.walls.flatMap((w) => {
    const n = now.walls.find((x) => x.id === w.id);
    if (!n || flat(n) !== flat(w)) return [];
    const c = lineOf(w), d = lineOf(n);
    return [{ w, faces: [[c - w.t / 2, d - n.t / 2], [c, d], [c + w.t / 2, d + n.t / 2]] as [number, number][] }];
  });
  const off = (w: Wall, at: number) => { const [a, b] = spanOf(w); return Math.max(0, a - at, at - b); };
  function move(v: number, at: number, vertical: boolean): { v: number; snapped: boolean } {
    const walls = pairs.filter((p) => flat(p.w) !== vertical);
    const snap = walls.flatMap((p) => p.faces.filter(([o]) => Math.abs(o - v) < 0.01).map(([, n]) => ({ n, d: off(p.w, at) }))).sort((a, b) => a.d - b.d)[0];
    if (snap && snap.d < 60) return { v: snap.n, snapped: true };
    // The walls across this spot, and those that stop near it, nearest first, leaving out any that would cross one already in.
    const list: [number, number][] = [];
    for (const p of walls.filter((q) => off(q.w, at) <= NEAR).sort((a, b) => off(a.w, at) - off(b.w, at))) {
      const fits = p.faces.every(([o, n]) => {
        const below = list.filter((f) => f[0] < o).at(-1), above = list.find((f) => f[0] > o), same = list.find((f) => f[0] === o);
        return (!same || same[1] === n) && (!below || below[1] <= n) && (!above || above[1] >= n);
      });
      if (fits) for (const f of p.faces) if (!list.some((g) => g[0] === f[0])) { list.push(f); list.sort((a, b) => a[0] - b[0]); }
    }
    if (!list.length) return { v, snapped: false };
    if (v <= list[0][0]) return { v: v + list[0][1] - list[0][0], snapped: false };
    const last = list[list.length - 1];
    if (v >= last[0]) return { v: v + last[1] - last[0], snapped: false };
    const i = list.findIndex((p) => p[0] >= v), [a0, a1] = list[i - 1], [b0, b1] = list[i];
    return { v: a1 + ((v - a0) * (b1 - a1)) / (b0 - a0), snapped: false };
  }
  return {
    x: (x, y) => r8(move(x, y, true).v, x),
    y: (y, x) => r8(move(y, x, false).v, y),
    along: (w, c) => { const m = move(c, lineOf(w), !flat(w)); return { c: r8(m.v, c), snapped: m.snapped }; },
  };
}
