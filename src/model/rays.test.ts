import { describe, expect, it } from 'vitest';
import { cast, grow, struck } from './rays';

const some = (n: number) => { let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); return { r, tris: Float32Array.from({ length: n * 9 }, (_, i) => Math.floor(i / 9) % 10 * 10 + r() * 30) }; };
/** The slow way, one triangle after another. */
const slow = (tris: Float32Array, o: number[], d: number[]) => { let best = Infinity; for (let i = 0; i < tris.length; i += 9) { if (cast(grow(tris.slice(i, i + 9)), o[0], o[1], o[2], d[0], d[1], d[2])) best = Math.min(best, struck.t); } return best; };

describe('rays', () => {
  it('finds the same nearest triangle as checking every one', () => {
    const { r, tris } = some(200), t = grow(tris);
    let hits = 0;
    for (let i = 0; i < 250; i++) {
      const o = [r() * 120 - 10, r() * 120 - 10, r() * 120 - 10], a = [r() - 0.5, r() - 0.5, r() - 0.5], l = Math.hypot(...a), d = a.map((v) => v / l), want = slow(tris, o, d);
      const got = cast(t, o[0], o[1], o[2], d[0], d[1], d[2]) ? struck.t : Infinity;
      if (want < Infinity) { hits++; expect(got).toBeCloseTo(want, 3); } else expect(got).toBe(Infinity);
    }
    expect(hits).toBeGreaterThan(5);
  });
  it('stops at a distance, and knows front from back', () => {
    const t = grow(Float32Array.from([-5, 0, -5, 0, 0, 10, 10, 0, -5]));
    expect(cast(t, 0, 4, 0, 0, -1, 0, 3)).toBe(false);
    expect(cast(t, 0, 4, 0, 0, -1, 0)).toBe(true);
    const front = struck.front;
    expect(struck.t).toBeCloseTo(4);
    expect(cast(t, 0, -4, 0, 0, 1, 0)).toBe(true);
    expect(struck.front).toBe(!front);
    expect(cast(grow(new Float32Array(0)), 0, 0, 0, 0, 1, 0)).toBe(false);
  });
});
