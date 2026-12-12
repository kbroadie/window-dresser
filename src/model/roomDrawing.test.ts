import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { eighths, faceWidths, feet, lengthsOf, nearestWalls, piecesAlong, planStrings, roomBox, roomRuns, runOpenings, runProfile, runTops, tallest, tiersOf, wallPieces } from './roomDrawing';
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

describe('the kitchen', () => {
  it('has the walls as they were taped, in both houses', () => {
    for (const h of [p, bare]) {
      const runs = roomRuns(h, h.rooms.find((r) => r.id === 'kitchen')!), long = (l: string) => { const r = runs.find((q) => q.letter === l)!; return r.c1 - r.c0; };
      expect(Object.fromEntries([...'ABCDEFGHI'].map((l) => [l, long(l)]))).toEqual({ A: 29.25, B: 14.5, C: 21.5, D: 25.5, E: 69.5, F: 105, G: 24.75, H: 58.5, I: 60 });
      // The notch over the end of H is 31.5 in. wide, and the way in beside it is 37.
      const at = (id: string) => h.walls.find((w) => w.id === id)!, notch = at('kitchen-notch');
      expect([notch.b[0] - notch.a[0], at('bar-end').a[0] - notch.b[0]]).toEqual([31.5, 37]);
      for (const id of ['bar', 'bar-end']) expect(at(id).h, id).toBe(39.5);
      expect(['furnace-1', 'furnace-2', 'furnace-3', 'furnace-4'].map((id) => at(id).t)).toEqual([5.5, 5.5, 5.5, 5.5]);
      expect(planStrings(h, h.rooms.find((r) => r.id === 'kitchen')!, runs).flatMap((d) => d.segs).filter((s) => s.way).map((s) => s.b - s.a)).toEqual([37]);
    }
  });
});

describe('the plain wall around doors and windows', () => {
  const size = (b0: number, b1: number, t0: number, t1: number, w: number) => ((t0 - b0 + t1 - b1) / 2) * w;
  it('is all of every wall that isn\'t a door or a window, with nothing counted twice', () => {
    for (const h of [p, bare]) for (const r of h.rooms.filter((q) => q.shape.length)) for (const q of roomRuns(h, r)) {
      const all = runProfile(h, q).reduce((s, n) => s + size(n.b, n.b, n.t0, n.t1, n.c1 - n.c0), 0), plain = wallPieces(h, q).reduce((s, n) => s + size(n.b0, n.b1, n.t0, n.t1, n.c1 - n.c0), 0);
      // A doorway as tall as the ceiling is a gap in the wall, not a hole in it.
      const whole = runProfile(h, q), open = runOpenings(h, q).filter((n) => whole.some((m) => m.c0 < (n.c0 + n.c1) / 2 && m.c1 > (n.c0 + n.c1) / 2)).reduce((s, n) => s + size(n.bottom, n.bottom, n.top0, n.top1, n.c1 - n.c0), 0);
      expect(Math.abs(all - plain - open) / all, `${r.name} ${q.letter}`).toBeLessThan(0.002);
    }
  });
  it('has the wall beside, over and under a window', () => {
    const a = roomRuns(p, room('bedroom-2'))[0], [w] = runOpenings(p, a), over = wallPieces(p, a).filter((q) => q.c0 >= w.c0 - 0.1 && q.c1 <= w.c1 + 0.1);
    expect(over.map((q) => [q.b0, q.c1 - q.c0])).toEqual([[0, w.o.w], [w.top0, w.o.w]]);
    expect(over[0].t0).toBe(w.bottom);
  });
  it('gives the width of each face whole on the top-down plans, and never how thick a wall is', () => {
    const of = (id: string, letter: string) => { const r = bare.rooms.find((q) => q.id === id)!, run = roomRuns(bare, r).find((q) => q.letter === letter)!; return faceWidths(bare, run).map((q) => eighths(q.c1 - q.c0)); };
    // The patio's wall along the house starts past the laundry's lower wall and ends at the low wall in front, which only show over their tops.
    expect(of('patio', 'D')).toEqual(['148 1/4"', '3 3/4"']);
    // A 3 in. step in its top doesn't cut the laundry's wall, or a bend in the ceiling the living room's.
    expect([of('patio', 'F').at(-1), of('living', 'A')[0], of('living', 'C').at(-1)]).toEqual(['26 5/8"', '235"', '3 1/2"']);
    // The half wall is its own wall, beside the kitchen's full-height one.
    expect(of('kitchen', 'F')).toEqual(['50 3/4"', '54 1/4"']);
  });
  it('says a height once when it is level, and both when it follows the roof', () => {
    expect([tallest([84, 84.05]), tallest([100.5, 96.125])]).toEqual(['84"', '96 1/8 to 100 1/2"']);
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
