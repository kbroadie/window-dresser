import { describe, expect, it } from 'vitest';
import { NORTH } from '../data/house';
import { moonAt, phaseName, phasePath } from './moon';
import { moment, sunAt, toSun } from './sun';

const at = (utc: string) => moonAt(new Date(utc));
/** How far from a phase, in days. */
const off = (utc: string, quarter: number) => Math.abs(((at(utc).age * 4 - quarter + 6) % 4) - 2) * (29.53 / 4);

describe('the moon over Palm Springs', () => {
  // US Naval Observatory times.
  it.each([['2026-08-12T17:37:00Z', 0], ['2026-12-01T06:09:00Z', 3], ['2026-12-09T00:52:00Z', 0], ['2026-12-17T05:43:00Z', 1], ['2026-12-24T01:28:00Z', 2]])('has the right phase at %s', (utc, quarter) => {
    expect(off(utc, quarter)).toBeLessThan(0.02);
    expect(phaseName(at(utc).age)).toBe(['New moon', 'First quarter', 'Full moon', 'Last quarter'][quarter]);
    expect(at(utc).lit).toBeCloseTo([0, 0.5, 1, 0.5][quarter], 1);
  });
  it('matches the worked example in Meeus: April 12, 1992, at 0:00', () => {
    // 133.17 along, 3.23 below the ecliptic and 67.9% lit.
    expect(at('1992-04-12T00:00:00Z').lit).toBeCloseTo(0.679, 2);
  });
  it('is across the sky from the sun when it is full, high in winter and low in summer', () => {
    const night = moonAt(moment('2026-12-23T23:50'));
    expect(night.altitude).toBeGreaterThan(75);
    expect(sunAt(moment('2026-12-23T23:50')).altitude).toBeLessThan(-70);
    expect(Math.max(...Array.from({ length: 24 }, (_, h) => moonAt(new Date(Date.parse('2026-06-29T19:00:00Z') + h * 36e5)).altitude))).toBeLessThan(35);
  });
  it('sits next to the sun when it is new', () => {
    const t = new Date('2026-08-12T20:00:00Z'), a = toSun(moonAt(t), NORTH), b = toSun(sunAt(t), NORTH);
    expect(a.x * b.x + a.y * b.y + a.z * b.z).toBeGreaterThan(Math.cos((3 * Math.PI) / 180));
  });
  it('names every phase, and draws it lit from the right while it grows', () => {
    expect([0.1, 0.4, 0.6, 0.9].map(phaseName)).toEqual(['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent']);
    expect(phasePath(0.1)).toBe('M0-10A10 10 0 0 1 0 10A8.09 10 0 0 0 0-10Z');
    expect(phasePath(0.4)).toBe('M0-10A10 10 0 0 1 0 10A8.09 10 0 0 1 0-10Z');
    expect(phasePath(0.9)).toBe('M0-10A10 10 0 0 0 0 10A8.09 10 0 0 1 0-10Z');
  });
});
