import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { SAMPLES } from '../data/samples';
import { parseProject } from '../io/schema';
import { categoriesFor, chosenOn, put } from './apply';
import { tape } from './place';
import { faces, isFlat } from './structure';

describe('the tape measure', () => {
  const p = defaultProject(), all = faces(p), across = all.filter((f) => f.room === 'living' && isFlat(f.wall));
  const [a, b] = [across[0], across.find((f) => f.at !== across[0].at)!];

  it('measures two facing walls straight across, from the first spot', () => {
    const m = tape({ x: 100, y: a.at, z: 50, on: 'wall', face: a }, { x: 160, y: b.at, z: 20, on: 'wall', face: b });
    expect(m.length).toBeCloseTo(Math.abs(b.at - a.at));
    expect(m.to).toEqual([100, b.at, 50]);
  });

  it('measures the floor to the ceiling straight up', () => {
    const m = tape({ x: 100, y: 200, z: 0, on: 'floor' }, { x: 130, y: 240, z: 96, on: 'ceiling' });
    expect(m.length).toBe(96);
    expect(m.to).toEqual([100, 200, 96]);
  });

  it('measures from the top of a table to the ceiling straight up', () => expect(tape({ x: 0, y: 0, z: 30, on: 'other' }, { x: 3, y: 4, z: 96, on: 'ceiling' }).length).toBe(66));

  it('measures anything else from spot to spot', () => expect(tape({ x: 0, y: 0, z: 0, on: 'other' }, { x: 3, y: 4, z: 12, on: 'other' }).length).toBe(13));
});

describe('an open doorway', () => {
  const p = defaultProject(), o = p.openings.find((x) => x.kind === 'cased')!, paper = SAMPLES.find((q) => q.category === 'Accent wallpaper')!;
  const q = { ...p, catalog: [...p.catalog, paper] };

  it('takes paint, paper or tile on its sides and top', () => expect(categoriesFor(p, { kind: 'opening', id: o.id })).toEqual(['Wall paint', 'Accent wallpaper', 'Wall tile']));

  it('keeps it, and keeps it through saving', () => {
    const next = put(q, { kind: 'opening', id: o.id }, 'one', 'Accent wallpaper', paper.id)!;
    expect(chosenOn(next, { kind: 'opening', id: o.id }, 'Accent wallpaper')).toBe(paper.id);
    expect(parseProject(JSON.parse(JSON.stringify(next))).openings.find((x) => x.id === o.id)?.paintId).toBe(paper.id);
  });

  it('goes on every open doorway in the house at once', () => {
    const next = put(q, { kind: 'opening', id: o.id }, 'house', 'Accent wallpaper', paper.id)!;
    expect(next.openings.filter((x) => x.kind === 'cased').every((x) => x.paintId === paper.id)).toBe(true);
    expect(next.openings.filter((x) => x.kind !== 'cased').some((x) => x.paintId === paper.id)).toBe(false);
  });
});
