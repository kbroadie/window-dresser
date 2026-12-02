import { describe, expect, it } from 'vitest';
import { asTurn, pageSide, toPlan, turnBox } from './turn';

describe('turning the plan on the page', () => {
  it('moves each side of the plan around the page', () => {
    expect(pageSide('N', 0)).toBe('N');
    expect(pageSide('N', 90)).toBe('E');
    expect(pageSide('W', 90)).toBe('N');
    expect(pageSide('E', 270)).toBe('N');
  });
  it('follows the pointer whichever way up the plan is', () => {
    expect(toPlan(5, 2, 0)).toEqual([5, 2]);
    // North is at the right, so moving right on the page is moving north.
    expect(toPlan(5, 0, 90)).toEqual([0, -5]);
    expect(toPlan(5, 2, 180)).toEqual([-5, -2]);
    expect(toPlan(5, 0, 270)).toEqual([0, 5]);
  });
  it('fits the turned drawing and finds points on it', () => {
    const box = turnBox(0, 0, 100, 40, 90);
    expect([box.w, box.h]).toEqual([40, 100]);
    // The top left corner of the plan goes to the top right of the page.
    expect(box.at(0, 0)).toEqual([box.x + box.w, box.y]);
    expect(turnBox(0, 0, 100, 40, 0).at(7, 9)).toEqual([7, 9]);
  });
  it('rounds to quarter turns', () => {
    expect([asTurn(-80), asTurn(360), asTurn(44), asTurn(190)]).toEqual([270, 0, 0, 180]);
  });
});
