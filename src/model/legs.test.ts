import { describe, expect, it } from 'vitest';
import { EYE, eyeOf, FIELD, standing, stride, turnBy, upright, type Wish } from './legs';

const go = (w: Partial<Wish>, secs: number, from = standing(), roof?: number) => {
  const wish = { x: 0, y: 0, walk: false, duck: false, jump: false, ...w };
  let b = from, most = 0;
  for (let t = 0; t < secs; t += 1 / 64) { b = stride(b, { ...wish, jump: wish.jump && t === 0 }, 1 / 64, 66, roof); most = Math.max(most, b.up); }
  return { ...b, most, speed: Math.hypot(b.vx, b.vy) };
};

describe('walking like Counter-Strike', () => {
  it('runs at 250 units, walks at 52% and crouches at 34%', () => {
    expect(go({ y: 1 }, 2).speed).toBeCloseTo(187.5, 0);
    expect(go({ x: 1, y: 1 }, 2).speed).toBeCloseTo(187.5, 0);
    expect(go({ y: 1, walk: true }, 2).speed).toBeCloseTo(97.5, 0);
    expect(go({ y: 1, duck: true }, 2).speed).toBeCloseTo(63.75, 0);
  });
  it('stops soon after you let go', () => expect(go({}, 0.6, go({ y: 1 }, 2)).speed).toBe(0));
  it('looks from your own eye height, and lower in a crouch', () => {
    expect(EYE.start).toBe(53);
    for (const eye of [EYE.least, EYE.start, EYE.most]) {
      expect(eyeOf(standing(), eye)).toBe(eye);
      expect(eyeOf(go({ duck: true }, 0.5), eye)).toBeCloseTo((eye * 46) / 64);
      expect(eyeOf(go({}, 0.5, go({ duck: true }, 0.5)), eye)).toBe(eye);
    }
  });
  it('jumps 57 units and lands, and bumps its head on a ceiling', () => {
    const high = go({ jump: true }, 1);
    expect(high.most).toBeGreaterThan(40); expect(high.most).toBeLessThan(44); expect(high.up).toBe(0);
    expect(go({ jump: true }, 1, standing(), 96).most).toBe(25);
  });
  it('sees as much across the longer side of any screen', () => {
    expect(upright(90, 1)).toBeCloseTo(90); expect(upright(90, 0.5)).toBe(90);
    // 106 across a 16:9 screen is what Counter-Strike shows.
    expect(upright(106.26, 16 / 9)).toBeCloseTo(73.74, 1);
    expect(upright(FIELD.start, 16 / 9)).toBeLessThan(FIELD.start);
  });
  it('turns 0.022 degrees for each count', () => expect((turnBy(1000, 2) * 180) / Math.PI).toBeCloseTo(44));
});
