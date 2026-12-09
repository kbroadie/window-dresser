/** Keeps moving around smooth. While things move, a computer that can't keep up draws fewer pixels. */

export const SIZES = [1, 0.8, 0.65, 0.5];
/** A picture that takes longer than this, in seconds, is late. */
const LATE = 1 / 45;

export type Pace = { level: number; took: number; good: number; wait: number };
export const pace = (): Pace => ({ level: 0, took: 1 / 60, good: 0, wait: 6 });

/** The pace after another picture that followed right after the last one and took this long. */
export function paced(p: Pace, secs: number): Pace {
  // One long wait, such as for a new texture, says nothing about the rest: it counts as no more than two pictures, so only a few late ones in a row give up pixels.
  const took = p.took + (Math.min(secs, 1 / 30) - p.took) * 0.12;
  if (took > LATE) return p.level < SIZES.length - 1 ? { level: p.level + 1, took: 1 / 60, good: 0, wait: p.good < p.wait ? Math.min(20, p.wait * 2) : p.wait } : { ...p, took, good: 0 };
  const good = p.good + secs;
  // After a while without late pictures, try more pixels again.
  return p.level && good > p.wait ? { ...p, level: p.level - 1, took, good: 0 } : { ...p, took, good };
}
