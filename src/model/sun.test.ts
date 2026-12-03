import { describe, expect, it } from 'vitest';
import { NORTH } from '../data/house';
import { clockAt, daylight, isClock, moment, readClock, sayTime, sunAt, toSun, writeClock } from './sun';

const near = (a: number, b: number, by: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(by);
const at = (clock: string) => sunAt(moment(clock));

describe('the sun over Palm Springs', () => {
  // US Naval Observatory times, with an hour added for daylight saving time.
  it.each([['2026-06-21', [5, 36], [20, 0]], ['2026-12-02', [6, 34], [16, 37]], ['2026-03-20', [6, 50], [18, 58]], ['2026-10-15', [6, 51], [18, 12]]])('rises and sets on time on %s', (date, rise, set) => {
    const d = daylight(date);
    near(d.rise, rise[0] * 60 + rise[1], 1);
    near(d.set, set[0] * 60 + set[1], 1);
  });

  it('is high in summer and low in winter, due south in the middle of the day', () => {
    const june = at('2026-06-21T12:48'), december = at('2026-12-21T11:44');
    near(june.altitude, 90 - 33.83 + 23.44, 0.1); near(june.azimuth, 180, 2);
    near(december.altitude, 90 - 33.83 - 23.44, 0.1); near(december.azimuth, 180, 0.5);
  });

  it('comes up north of east in summer and south of east in winter', () => {
    near(at('2026-06-21T05:36').azimuth, 61, 1.5);
    near(at('2026-12-21T06:47').azimuth, 118, 1.5);
  });

  it('shines into the bedrooms on the south side, which is up the plan', () => {
    const d = toSun(at('2026-12-21T11:44'), NORTH);
    expect(d.y).toBeLessThan(-0.8);
    near(d.x, 0, 0.02);
    // In the afternoon it comes over the garage, at the west end.
    expect(Math.sign(toSun(at('2026-12-21T15:30'), NORTH).x)).toBe(1);
  });
});

describe('the clock in Palm Springs', () => {
  it('keeps daylight saving time', () => {
    expect(moment('2026-07-01T12:00').toISOString()).toBe('2026-07-01T19:00:00.000Z');
    expect(moment('2026-12-01T12:00').toISOString()).toBe('2026-12-01T20:00:00.000Z');
    expect(moment('2026-03-08T01:30').toISOString()).toBe('2026-03-08T09:30:00.000Z');
    expect(moment('2026-03-08T03:30').toISOString()).toBe('2026-03-08T10:30:00.000Z');
  });
  it('goes both ways', () => {
    for (const c of ['2026-10-15T14:30', '2026-01-01T00:00', '2027-12-31T23:55']) { expect(clockAt(moment(c))).toBe(c); expect(writeClock(readClock(c))).toBe(c); }
  });
  it('says the time, and turns away what isn\'t one', () => {
    expect([0, 725, 870].map(sayTime)).toEqual(['12:00 AM', '12:05 PM', '2:30 PM']);
    expect(['2026-10-15T14:30', '2026-13-01T10:00', '2026-01-01T24:00', undefined, 5].map(isClock)).toEqual([true, false, false, false, false]);
  });
});
