import { describe, expect, it } from 'vitest';
import { FIELD, upright } from './legs';

describe('how much you see', () => {
  it('sees as much across the longer side of any screen', () => {
    expect(upright(90, 1)).toBeCloseTo(90); expect(upright(90, 0.5)).toBe(90);
    // 106 across a 16:9 screen is what Counter-Strike shows.
    expect(upright(106.26, 16 / 9)).toBeCloseTo(73.74, 1);
    expect(upright(FIELD.start, 16 / 9)).toBeLessThan(FIELD.start);
  });
});
