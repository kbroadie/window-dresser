import { describe, expect, it } from 'vitest';
import { adapt, curve, CURVE, keyFor, metered, STOPS, uncurve } from './exposure';

describe('the curve', () => {
  it('leaves ordinary colors alone and never clips a window', () => {
    for (const x of [0, 0.1, 0.5]) expect(curve(x)).toBe(x);
    expect(curve(CURVE.white)).toBeCloseTo(1, 3);
    for (let x = 0.4; x < 50; x *= 1.2) expect(curve(x * 1.2)).toBeGreaterThan(curve(x));
  });
  it('has no kink where it starts', () => expect((curve(CURVE.start + 0.001) - CURVE.start) / 0.001).toBeCloseTo(1, 1));
  it('can be undone', () => { for (const x of [0.2, 0.7, 3, 40]) expect(uncurve(curve(x))).toBeCloseTo(x, 4); });
});

describe('metering', () => {
  const flat = (stops: number) => new Float32Array(32 * 18).fill(stops);
  it('makes a dim room and a bright yard both easy to see', () => {
    const room = metered(flat(-4), 32, 18), yard = metered(flat(3.5), 32, 18);
    expect(2 ** (-4 + room)).toBeGreaterThan(0.18);
    expect(2 ** (3.5 + yard)).toBeCloseTo(keyFor(2 ** 3.5), 3);
    expect(room - yard).toBeGreaterThan(6);
  });
  it('leaves the night dark', () => expect(2 ** (-12 + metered(flat(-12), 32, 18))).toBeLessThan(0.08));
  it('never goes past its limits', () => { expect(metered(flat(-30), 32, 18)).toBe(STOPS.most); expect(metered(flat(20), 32, 18)).toBe(STOPS.least); });
  it('cares most about the middle', () => {
    const m = flat(0), e = flat(0);
    m[9 * 32 + 16] = e[0] = 1.5;
    expect(metered(m, 32, 18)).toBeLessThan(metered(e, 32, 18));
  });
});

it('settles, and is quicker to take in a bright place than a dark one', () => {
  expect(adapt(0, -3, 0.1)).toBeLessThan(-adapt(0, 3, 0.1));
  let e = 0; for (let i = 0; i < 300; i++) e = adapt(e, 3, 1 / 60);
  expect(e).toBe(3);
});
