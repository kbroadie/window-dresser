import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { eighths, feet, lengthsOf, nearestWalls, piecesAlong, planStrings, roomBox, roomRuns, runOpenings, runTops, tiersOf } from './roomDrawing';
import { OUTSIDE } from './structure';

const p = defaultProject('now'), bare = defaultProject(), rooms = p.rooms.filter((r) => r.shape.length && r.id !== OUTSIDE && !r.sky);
const room = (id: string) => p.rooms.find((r) => r.id === id)!, runs = (id: string) => roomRuns(p, room(id));

describe('writing lengths', () => {
  it('rounds to eighths, in lowest terms', () => {
    expect(eighths(135.5)).toBe('135 1/2"'); expect(eighths(0.25)).toBe('1/4"'); expect(eighths(0)).toBe('0"'); expect(eighths(11.97)).toBe('12"');
    expect(feet(135.5)).toBe('11\' 3 1/2"'); expect(feet(96)).toBe('8\' 0"'); expect(feet(7.5)).toBe('7 1/2"'); expect(feet(11.97)).toBe('1\' 0"');
  });
  it('rounds parts so they add up to the whole', () => {
    const cuts = [0, 10.07, 20.14, 30.21], parts = lengthsOf(cuts);
    expect(parts.reduce((s, n) => s + n, 0)).toBe(Math.round(30.21 * 8) / 8);
  });
});

describe('the walls of a room', () => {
  it('gives every room letters in order, and every wall a height', () => {
    for (const r of rooms) {
      const all = roomRuns(p, r);
      expect(all.length, r.name).toBeGreaterThan(1);
      expect(all.map((q) => q.letter).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, all.length));
      for (const q of all) for (const t of runTops(p, q)) { expect(t.z).toBeGreaterThan(30); expect(t.z).toBeLessThan(120); }
    }
  });
  it('joins what is one wall to someone in the room', () => {
    expect(runs('living').filter((q) => q.flat && q.side === '-').length).toBe(1);
    expect(runs('garage').length).toBe(4);
  });
  it('ends in a corner where another wall meets it, and runs on where the room is open', () => {
    expect(runs('laundry').every((q) => !q.open0 && !q.open1)).toBe(true);
    expect(runs('living').some((q) => q.open0 || q.open1)).toBe(true);
  });
  it('cuts a wall into lengths that cover it once, for each row of doors and windows', () => {
    for (const h of [p, bare]) for (const r of rooms) for (const q of roomRuns(h, r)) for (const tier of tiersOf(runOpenings(h, q))) {
      const parts = piecesAlong(q, tier);
      expect(parts[0].a).toBeCloseTo(q.c0, 3); expect(parts[parts.length - 1].b).toBeCloseTo(q.c1, 3);
      parts.slice(1).forEach((s, i) => expect(s.a).toBeCloseTo(parts[i].b, 3));
    }
  });
});

describe('the plan of a room', () => {
  it('gives every wall its length, and every door and window its width', () => {
    for (const h of [p, bare]) for (const r of rooms) {
      const all = roomRuns(h, r), segs = planStrings(h, r, all).flatMap((d) => d.segs);
      for (const q of all) expect(segs.some((s) => Math.abs(s.b - s.a - (q.c1 - q.c0)) < 0.1), `${r.name} ${q.letter}`).toBe(true);
      for (const q of all) for (const { o } of runOpenings(h, q)) expect(segs.some((s) => s.id === o.id), `${r.name} ${o.id}`).toBe(true);
    }
  });
  it('measures a spot to a wall each way, or to the line of one where the room is open', () => {
    const b = roomBox(p, room('garage')), [side, end] = nearestWalls(runs('garage'), b.x0 + 40, b.y0 + 60);
    expect(side.d).toBeCloseTo(40, 3); expect(end.d).toBeCloseTo(60, 3); expect(side.line || end.line).toBe(false);
    const light = nearestWalls(runs('entry'), ...(() => { const t = p.things.find((q) => q.id === 'entry-light' || (q.name === 'Drum light'))!; return [t.x, t.y] as const; })());
    expect(light.length).toBe(2); expect(light[0].line).toBe(true);
  });
});
