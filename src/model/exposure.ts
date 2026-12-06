/** How a camera turns the real brightness of a place into a picture. Brightness is in thousands of nits, and light in thousands of lux. */

/** Colors are left alone up to `start`. Above it they are squeezed evenly by the stop, until `white` is as bright as the screen gets. */
export const CURVE = { start: 0.55, white: 60, bend: 15.1 };
const REACH = Math.log(1 + CURVE.bend * (CURVE.white - CURVE.start));

export const curve = (x: number) => (x < CURVE.start ? x : Math.min(1, CURVE.start + ((1 - CURVE.start) * Math.log(1 + CURVE.bend * (x - CURVE.start))) / REACH));
export const uncurve = (y: number) => (y < CURVE.start ? y : CURVE.start + (Math.exp(((y - CURVE.start) * REACH) / (1 - CURVE.start)) - 1) / CURVE.bend);

/** How bright the middle of the picture should be. A dark place still looks dark, the way it does to you. */
const KEYS: [number, number][] = [[0.0002, 0.035], [0.002, 0.12], [0.01, 0.27], [0.2, 0.31], [2, 0.3], [10, 0.27]];
export function keyFor(bright: number): number {
  const at = Math.log(bright);
  let i = KEYS.findIndex(([b]) => b > bright);
  if (i < 0) return KEYS[KEYS.length - 1][1];
  if (i === 0) return KEYS[0][1];
  const [b0, k0] = KEYS[i - 1], [b1, k1] = KEYS[i], t = (at - Math.log(b0)) / (Math.log(b1) - Math.log(b0));
  return k0 + (k1 - k0) * t;
}

/** The most and least a picture can be brightened, in stops. */
export const STOPS = { least: -7, most: 7 };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * How many stops to brighten by, from a small picture of how bright everything is, in stops.
 * The middle counts for more than the edges, and a window or a lamp doesn't make the rest of the room dark.
 */
export function metered(stops: ArrayLike<number>, w: number, h: number): number {
  let sum = 0, all = 0;
  // Anything not a number is left out, like a plain backdrop.
  const known = Array.from(stops).filter(Number.isFinite).sort((a, b) => a - b);
  if (!known.length) return NaN;
  const most = known[Math.floor(known.length * 0.35)] + 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = ((x + 0.5) / w) * 2 - 1, v = ((y + 0.5) / h) * 2 - 1, much = Math.exp(-1.1 * (u * u + v * v));
    const s = stops[y * w + x];
    if (!Number.isFinite(s)) continue;
    sum += Math.min(most, s) * much; all += much;
  }
  const bright = 2 ** (sum / all);
  return clamp(Math.log2(keyFor(bright) / bright), STOPS.least, STOPS.most);
}

/** Closer to the right exposure after some time. Going from dark to bright is the quicker of the two. */
export function adapt(from: number, to: number, secs: number): number {
  const next = from + (to - from) * (1 - Math.exp(-secs * (to < from ? 5 : 3)));
  return Math.abs(to - next) < 0.02 ? to : next;
}
