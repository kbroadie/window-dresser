import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { parseProject } from '../io/schema';
import { facingFrom, lineOfSight, planned, readLength, report, roomFaces } from './measured';
import { isFlat } from './structure';
import type { FieldMeasure } from './types';

describe('reading what a laser says', () => {
  it.each([
    ['168.5', 168.5], ['168 1/2', 168.5], ['168-1/2"', 168.5], ["14' 0.5\"", 168.5], ["14'0-1/2", 168.5], ['14 ft 1/2 in', 168.5], ['14 ft', 168],
    ['14.5 ft', 174], ['3/4', 0.75], ['4.28 m', 4.28 * 100 / 2.54], ['428 cm', 428 / 2.54], ['4280 mm', 4280 / 25.4], ['96 in', 96],
  ])('%s', (text, inches) => expect(readLength(text)).toBeCloseTo(inches, 4));
  it.each(['', 'abc', "14'x", '1/0x'])('not %s', (text) => expect(readLength(text)).toBeUndefined());
});

describe('lines of sight across the house', () => {
  const p = defaultProject(), all = roomFaces(p);

  it('finds the wall across the room from each wall', () => {
    const living = all.filter((f) => f.room === 'living' && isFlat(f.wall));
    const a = living[0], seen = facingFrom(p, a);
    expect(seen.length).toBeGreaterThan(0);
    for (const b of seen) expect(Math.sign(b.at - a.at)).toBe(a.side === '+' ? 1 : -1);
  });

  it('never sees a wall it is not parallel to, or one behind it', () => {
    const a = all.find((f) => f.room === 'living')!;
    for (const b of all) {
      if (isFlat(b.wall) !== isFlat(a.wall)) expect(lineOfSight(p, a, b)).toBeUndefined();
      if (Math.sign(b.at - a.at) === (a.side === '+' ? -1 : 1)) expect(lineOfSight(p, a, b)).toBeUndefined();
    }
  });

  it('keeps measures with the project and compares them with the plan', () => {
    const a = all.find((f) => f.room === 'living' && isFlat(f.wall))!, b = facingFrom(p, a)[0], along = lineOfSight(p, a, b)!;
    const m: FieldMeasure = { id: 'm1', kind: 'across', a: { room: a.room, face: a.id }, b: { room: b.room, face: b.id }, along, model: Math.abs(b.at - a.at), length: Math.abs(b.at - a.at) + 0.75 };
    const h: FieldMeasure = { id: 'm2', kind: 'height', room: 'living', x: 150, y: 250, model: 96, length: 97 };
    const back = parseProject(JSON.parse(JSON.stringify({ ...p, measured: [m, h] })));
    expect(back.measured).toEqual([m, h]);
    expect(planned(back, m)).toBeCloseTo(m.model);
    const text = JSON.parse(report(back, [m, h], (id) => id));
    expect(text.measures[0].off).toBeCloseTo(0.75);
    expect(text.measures[1].kind).toBe('floor to ceiling');
  });
});
