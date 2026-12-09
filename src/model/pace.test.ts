import { describe, expect, it } from 'vitest';
import { pace, paced, SIZES, type Pace } from './pace';

/** Draws for this many seconds on a computer that needs `full` seconds for every pixel. */
const run = (p: Pace, full: number, secs: number) => { for (let t = 0; t < secs;) { const took = Math.max(1 / 60, full * SIZES[p.level] ** 2); p = paced(p, took); t += took; } return p; };

describe('pace', () => {
  it('keeps every pixel when it can', () => expect(run(pace(), 0.012, 30).level).toBe(0));
  it('shrugs off one long wait', () => expect(paced(pace(), 2).level).toBe(0));
  it('shrugs off a stutter of two pictures now and then', () => { let p = pace(); for (let i = 0; i < 600; i++) p = paced(p, i % 40 < 2 ? 0.05 : 1 / 60); expect(p.level).toBe(0); });
  it('draws fewer pixels when pictures are late, within a second', () => {
    const p = run(pace(), 0.04, 1);
    expect(p.level).toBeGreaterThan(0);
    expect(0.04 * SIZES[p.level] ** 2).toBeLessThan(1 / 45);
  });
  it('never goes below the smallest size', () => expect(run(pace(), 1, 20).level).toBe(SIZES.length - 1));
  it('goes back to every pixel once it can', () => expect(run(run(pace(), 0.04, 3), 0.01, 60).level).toBe(0));
});
