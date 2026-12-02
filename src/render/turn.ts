import { SIDES, type Side } from '../model/types';

/** How far clockwise the top-down views are turned on the page. At 0 they are as drawn. */
export type Turn = 0 | 90 | 180 | 270;

export const asTurn = (deg: number) => ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as Turn;

/** Where on the page a side of the plan ends up, with N standing for the top. */
export const pageSide = (s: Side, turn: Turn): Side => SIDES[(SIDES.indexOf(s) + turn / 90) % 4];

/** Turn a movement on the page into one on the plan. */
export const toPlan = (dx: number, dy: number, turn: Turn): [number, number] =>
  ({ 0: [dx, dy], 90: [dy, 0 - dx], 180: [0 - dx, 0 - dy], 270: [0 - dy, dx] } as Record<Turn, [number, number]>)[turn];

/** Keeps a label level when the drawing around it is turned. */
export const upright = (x: number, y: number, turn: Turn) => (turn ? `rotate(${-turn} ${x} ${y})` : undefined);

/** A drawing turned about its middle, and the box on the page that holds it. */
export function turnBox(x: number, y: number, w: number, h: number, turn: Turn) {
  const cx = x + w / 2, cy = y + h / 2, flat = turn % 180 === 0;
  const box = flat ? { x, y, w, h } : { x: cx - h / 2, y: cy - w / 2, w: h, h: w };
  return {
    ...box,
    viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`,
    transform: turn ? `rotate(${turn} ${cx} ${cy})` : undefined,
    /** Where a point on the plan is on the page. */
    at: (px: number, py: number): [number, number] => {
      const [dx, dy] = toPlan(px - cx, py - cy, ((360 - turn) % 360) as Turn);
      return [cx + dx, cy + dy];
    },
  };
}
