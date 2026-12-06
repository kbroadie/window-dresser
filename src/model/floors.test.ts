import { describe, expect, it } from 'vitest';
import { defaultHouse } from '../data/house';
import { floorPieces, isFlat, isWay, wallBox, wallLine } from './structure';

const h = defaultHouse();
const rooms = h.rooms.filter((r) => r.shape.length);
const pieces = rooms.map((r) => ({ r, cells: floorPieces(h, r) }));
const overlap = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

describe('floors', () => {
  it('never lays two floors in the same place', () => {
    for (let i = 0; i < pieces.length; i++) for (let j = i; j < pieces.length; j++) {
      const [p, q] = [pieces[i], pieces[j]];
      p.cells.forEach((a, k) => q.cells.forEach((b, l) => { if (i !== j || k < l) expect(overlap(a, b), `${p.r.id} / ${q.r.id}`).toBeLessThan(0.01); }));
    }
  });

  it('runs under walls only in doorways, and fills every inside doorway from face to face', () => {
    const walls = h.walls.map((w) => ({ w, b: wallBox(w, h.walls) }));
    for (const { r, cells } of pieces) for (const c of cells) for (const { w, b } of walls) {
      const area = overlap(c, b);
      if (area < 0.01) continue;
      const through = h.openings.some((o) => o.wall === w.id && isWay(o) && overlap(c, isFlat(w) ? { ...b, x0: o.at, x1: o.at + o.w } : { ...b, y0: o.at, y1: o.at + o.w }) >= area - 0.01);
      expect(through, `${r.id} under ${w.id}`).toBe(true);
    }
    for (const o of h.openings.filter((q) => isWay(q) && !q.sloped)) {
      const w = h.walls.find((q) => q.id === o.wall)!, line = wallLine(w);
      const gap = isFlat(w) ? { x0: o.at, x1: o.at + o.w, y0: line - w.t / 2, y1: line + w.t / 2 } : { x0: line - w.t / 2, x1: line + w.t / 2, y0: o.at, y1: o.at + o.w };
      // Up to any wall the doorway runs into.
      for (const q of h.walls) {
        if (q === w || isFlat(q) === isFlat(w)) continue;
        const qb = wallBox(q, h.walls);
        if (overlap(qb, gap) < 0.01) continue;
        if (isFlat(w)) { if ((qb.x0 + qb.x1) / 2 < o.at + o.w / 2) gap.x0 = qb.x1; else gap.x1 = qb.x0; } else if ((qb.y0 + qb.y1) / 2 < o.at + o.w / 2) gap.y0 = qb.y1; else gap.y1 = qb.y0;
      }
      const covered = pieces.reduce((s, p) => s + p.cells.reduce((t, c) => t + overlap(c, gap), 0), 0), full = (gap.x1 - gap.x0) * (gap.y1 - gap.y0);
      // Garage doors open onto the garage, which has no floor of its own here.
      if (covered > 0) expect(covered, o.id).toBeCloseTo(full, 1);
    }
  });
});
