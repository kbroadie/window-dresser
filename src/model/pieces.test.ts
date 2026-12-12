import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { newThing } from './apply';
import { entriesIn } from './libraries';
import { categoryOfPiece, pieceById, pieceOf, PIECES, usualFit } from './pieces';
import { fitsOf, isReal, toStock } from './stock';
import { shapeOf } from './things';

describe('stock pieces', () => {
  it('each has its own id, comes in whole sizes, and is first set down at one of them', () => {
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length);
    for (const p of PIECES) {
      expect(p.fits.length, p.id).toBeGreaterThan(0);
      for (const f of p.fits) expect([f.w, f.d, f.h].every((n) => Number.isInteger(n) && n > 0), p.id).toBe(true);
      const t = { ...newThing(categoryOfPiece(p), null, 'x'), piece: p.id, size: usualFit(p), custom: true, ...(p.corner ? { corner: true } : {}) };
      expect(shapeOf(t), p.id).toBe(p.shape);
      expect(fitsOf(t), p.id).toBe(p.fits);
      expect(isReal(t, t.size), p.id).toBe(true);
    }
  });

  it('includes special pieces and corner cabinets and cupboards', () => {
    expect(PIECES.filter((p) => p.special).map((p) => p.id)).toEqual(expect.arrayContaining(['base-sink', 'base-trash', 'base-microwave', 'wall-glass', 'wall-wine', 'tall-oven']));
    expect(PIECES.filter((p) => p.corner).map((p) => p.id)).toEqual(['base-blind', 'base-susan', 'wall-diagonal', 'wall-blind']);
    expect(pieceById('base-susan')!.fits.every((f) => f.w === f.d)).toBe(true);
  });

  it('a swapped piece takes the real size nearest the one it was, and a corner piece is one box', () => {
    const run = { ...newThing('Cabinets', null, 'r'), piece: 'base-drawers', size: { w: 78, d: 24, h: 36 }, custom: true };
    const drawers = toStock(run, run.size);
    expect(drawers.size.w).toBeLessThanOrEqual(78);
    expect(isReal(drawers, drawers.size)).toBe(true);
    const susan = toStock({ ...run, piece: 'base-susan', corner: true }, { w: 40, d: 36, h: 36 });
    expect(susan.boxes).toBeUndefined();
    expect(susan.size).toEqual({ w: 36, d: 36, h: 36 });
  });

  it('knows which piece the cabinets from before pieces are', () => {
    // The cabinets the house had before the remodel took them out, as they were saved.
    const p = defaultProject(), byId = (id: string) => p.things.find((t) => t.id === id)!;
    const of = (id: string) => pieceOf(byId(id), shapeOf(byId(id)))?.id;
    expect([of('base-1'), of('base-2')]).toEqual(['base-blind', 'base']);
  });

  it('are listed in a library of their own, by kind', () => {
    expect(entriesIn([], 'cabinets').map((k) => [k.category, k.entries.length])).toEqual([['Cabinets', 10], ['Cupboards', 7], ['Tall cabinet', 3]]);
  });
});
