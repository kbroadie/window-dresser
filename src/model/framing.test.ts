import { describe, expect, it } from 'vitest';
import { defaultHouse } from '../data/house';
import { bearings, frame, joistSpans, JOIST, wallEnds } from './framing';
import { isFlat, isWay } from './structure';

const h = defaultHouse();
const all = frame(h, [{ x0: 333, x1: 346, y0: 97, y1: 118 }]);

describe('framing', () => {
  it('gives every stud wall plates top and bottom, and studs no more than 16 in. apart', () => {
    for (const w of h.walls.filter((q) => (q.t > 5 && q.t < 7) || q.t >= 9)) {
      const mine = all.filter((m) => m.wall === w.id);
      expect(mine.some((m) => m.kind === 'sill-plate'), w.id).toBe(true);
      expect(mine.some((m) => m.kind === 'plate'), w.id).toBe(true);
      const at = mine.filter((m) => m.up && m.a[2] < 2).map((m) => (isFlat(w) ? m.a[0] : m.a[1])).sort((a, b) => a - b);
      const [lo, hi] = wallEnds(w, h.walls), holes = h.openings.filter((o) => o.wall === w.id && !o.sloped);
      for (let i = 0; i + 1 < at.length; i++) {
        const gap = at[i + 1] - at[i], open = holes.some((o) => o.at < at[i + 1] && o.at + o.w > at[i]);
        // Next to an opening the 16 in. layout picks up again from the stud beside it.
        if (!open) expect(gap, `${w.id} at ${at[i]}`).toBeLessThanOrEqual(16 + 1.5);
      }
      expect(at[0]).toBeCloseTo(lo + 0.75, 1); expect(at[at.length - 1]).toBeCloseTo(hi - 0.75, 1);
    }
  });

  it('puts a header over every opening in a stud wall, on studs each side', () => {
    for (const o of h.openings.filter((q) => !q.sloped)) {
      const w = h.walls.find((q) => q.id === o.wall)!;
      if (w.t >= 7 || w.t < 5) continue;
      const mine = all.filter((m) => m.wall === w.id), c = (m: (typeof all)[number]) => (isFlat(w) ? m.a[0] : m.a[1]);
      expect(mine.some((m) => m.kind === 'header' && Math.min(c(m), isFlat(w) ? m.b[0] : m.b[1]) <= o.at - 1 && Math.max(c(m), isFlat(w) ? m.b[0] : m.b[1]) >= o.at + o.w + 1), o.id).toBe(true);
      // An opening that runs right up to another wall rests on that wall's framing at that end.
      const [lo, hi] = wallEnds(w, h.walls), sides = [o.at - 2.5 > lo, o.at + o.w + 2.5 < hi].filter(Boolean).length;
      expect(mine.filter((m) => m.kind === 'jack' && (Math.abs(c(m) - o.at) < 3 || Math.abs(c(m) - o.at - o.w) < 3)).length, o.id).toBeGreaterThanOrEqual(sides);
      if (isWay(o)) expect(mine.some((m) => m.kind === 'sill-plate' && Math.min(c(m), isFlat(w) ? m.b[0] : m.b[1]) < o.at + o.w / 2 && Math.max(c(m), isFlat(w) ? m.b[0] : m.b[1]) > o.at + o.w / 2), `${o.id} plate`).toBe(false);
    }
  });

  it('rests every roof joist on walls no more than 16 ft apart', () => {
    for (const { x, span } of joistSpans(h)) {
      const b = bearings(h, x);
      expect(b[0][0], `joist at ${x}`).toBeLessThanOrEqual(5.5);
      expect(b[b.length - 1][1], `joist at ${x}`).toBeGreaterThanOrEqual(344.75);
      expect(span, `joist at ${x}`).toBeLessThanOrEqual(192);
    }
  });

  it('keeps the joists and their plaster inside the roof as drawn', () => {
    expect(JOIST.d + 0.75 + 0.75).toBeLessThanOrEqual(11);
  });
});
