import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { SAMPLES } from '../data/samples';
import { parseProject } from '../io/schema';
import { put } from './apply';
import { computeBudget } from './budget';
import { faces } from './structure';
import { areaIn, edgesOf, piecesOf, pullArea, spanOf } from './wallArea';

describe('a finish on part of a wall', () => {
  const p = withRemodel(defaultProject()), f = faces(p).find((q) => q.room === 'kitchen' && q.strips.length > 1 && spanOf(q).c1 - spanOf(q).c0 > 60)!;
  const paper = [...p.catalog, ...SAMPLES].find((o) => o.category === 'Accent wallpaper')!, paint = SAMPLES.filter((o) => o.category === 'Wall paint');

  it('covers the whole wall at first, less its doors and windows, and pulls a whole inch at a time without leaving the wall', () => {
    const all = spanOf(f);
    expect(areaIn(f, all)).toBeCloseTo(f.area, 0);
    const right = edgesOf(f, all).find((e) => e.key === 'right')!, left = edgesOf(f, all).find((e) => e.key === 'left')!;
    const less = pullArea(f, all, 'right', -10.4);
    expect((less.c1 - less.c0) + 10).toBeCloseTo(all.c1 - all.c0, 5);
    // Pulled out past the end of the wall, it stops there.
    expect(pullArea(f, all, 'right', 50)).toEqual(all);
    expect(pullArea(f, all, 'left', 50)).toEqual(all);
    const low = pullArea(f, all, 'up', -(all.t - 40));
    expect(low.b).toBe(0);
    expect(low.t).toBeCloseTo(40, 1);
    expect(piecesOf(f, low).every((q) => q.t0 <= low.t && q.t1 <= low.t)).toBe(true);
    expect(right.way[2] === 0 && left.way[2] === 0).toBe(true);
  });

  it('lies over the paint, which stays when the room is painted again, and counts only what it covers', () => {
    const target = { kind: 'wall' as const, room: 'kitchen', face: f.id };
    const papered = put(p, target, 'one', 'Accent wallpaper', paper.id)!;
    const room = papered.rooms.find((r) => r.id === 'kitchen')!, half = { ...spanOf(f), t: 48 };
    room.cover[f.id] = { ...room.cover[f.id], area: half };
    const painted = put(papered, target, 'room', 'Wall paint', paint[0].id)!, again = painted.rooms.find((r) => r.id === 'kitchen')!;
    expect([again.cover[f.id].optionId, again.cover[f.id].area, again.cover.walls.optionId]).toEqual([paper.id, half, paint[0].id]);
    const line = computeBudget(painted).lines.find((l) => l.option.id === paper.id);
    expect(line?.sqFt).toBeGreaterThan(0);
    const whole = { ...room.cover[f.id], area: spanOf(f) };
    const more = computeBudget({ ...painted, rooms: painted.rooms.map((r) => (r.id === 'kitchen' ? { ...again, cover: { ...again.cover, [f.id]: whole } } : r)) }).lines.find((l) => l.option.id === paper.id);
    expect(more!.sqFt).toBeGreaterThan(line!.sqFt!);
    // It is kept when the project is saved and opened again.
    expect(parseProject(JSON.parse(JSON.stringify(painted))).rooms.find((r) => r.id === 'kitchen')!.cover[f.id].area).toEqual(half);
  });
});
