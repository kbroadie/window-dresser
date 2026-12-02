/** How far clockwise the plan is turned on the page. At 0 it is as drawn. */
export type Turn = 0 | 90 | 180 | 270;

export const asTurn = (deg: number) => ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as Turn;

/** Keeps a label level when the drawing around it is turned. */
export const upright = (x: number, y: number, turn: Turn) => (turn ? `rotate(${-turn} ${x} ${y})` : undefined);

/** A drawing turned about its middle, and the box on the page that holds it. */
export function turnBox(x: number, y: number, w: number, h: number, turn: Turn) {
  const cx = x + w / 2, cy = y + h / 2;
  const box = turn % 180 === 0 ? { x, y, w, h } : { x: cx - h / 2, y: cy - w / 2, w: h, h: w };
  return { viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`, transform: turn ? `rotate(${turn} ${cx} ${cy})` : undefined };
}
