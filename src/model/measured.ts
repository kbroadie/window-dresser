import { ceilingAt, faces, isFlat, OUTSIDE, wallLine, wallSpan, type Face } from './structure';
import type { FieldMeasure, House } from './types';

/** Distances measured in the real house with a laser, kept so the plan can be worked out again from them. */

/** How high a laser is held, for what it can see through: a doorway, but not a window. */
const LASER = 48;

/** Into the room, along y for a wall that runs along x, and along x for one that runs along y. */
const inward = (f: Face) => (f.side === '+' ? 1 : -1);
/** Where a side of a wall runs from and to, along its length. */
export const spanOfFace = (f: Face): [number, number] => [Math.min(...f.strips.map((s) => s.c0)), Math.max(...f.strips.map((s) => s.c1))];

/** The sides of walls facing a room, which is what a laser can be aimed at. */
export const roomFaces = (h: House) => faces(h).filter((f) => f.room !== OUTSIDE && f.strips.length);

/** Whether a laser held against one side of a wall and pointed straight out hits the other one, with nothing in between. Gives where along the walls to measure, or nothing. */
export function lineOfSight(h: House, a: Face, b: Face): number | undefined {
  if (a === b || isFlat(a.wall) !== isFlat(b.wall)) return undefined;
  // Each has to face the other.
  if (Math.sign(b.at - a.at) !== inward(a) || Math.sign(a.at - b.at) !== inward(b)) return undefined;
  const [a0, a1] = spanOfFace(a), [b0, b1] = spanOfFace(b), lo = Math.max(a0, b0), hi = Math.min(a1, b1);
  if (hi - lo < 1) return undefined;
  const near = Math.min(a.at, b.at), far = Math.max(a.at, b.at), flat = isFlat(a.wall);
  // Walls standing across the way, and where a laser gets through them.
  const across = h.walls.filter((w) => w.id !== a.wall.id && w.id !== b.wall.id && isFlat(w) === flat && wallLine(w) - w.t / 2 < far - 0.01 && wallLine(w) + w.t / 2 > near + 0.01 && !(w.h !== undefined && w.h < LASER));
  // The laser has to land on wall, not in a doorway, at both ends.
  const solid = (f: Face, c: number) => f.strips.some((s) => c >= s.c0 && c <= s.c1 && Math.min(s.b0, s.b1) <= LASER && Math.max(s.t0, s.t1) >= LASER);
  const clear = (c: number) => solid(a, c) && solid(b, c) && across.every((w) => {
    const [s0, s1] = wallSpan(w);
    if (c < Math.min(s0, s1) || c > Math.max(s0, s1)) return true;
    return h.openings.some((o) => o.wall === w.id && o.kind !== 'window' && o.kind !== 'slider' && o.sill <= LASER && o.sill + o.h >= LASER && c > o.at + 1 && c < o.at + o.w - 1);
  });
  // The middle of the longest clear stretch, a little in from where it starts and stops.
  let best: [number, number] | undefined, run: number | undefined;
  for (let c = lo + 1; c <= hi - 1 + 1e-6; c += 1) {
    if (clear(c)) { run ??= c; if (!best || c - run > best[1] - best[0]) best = [run, c]; } else run = undefined;
  }
  return best && (best[0] + best[1]) / 2;
}

/** Every side of a wall a laser on this one would hit straight across. */
export const facingFrom = (h: House, a: Face) => roomFaces(h).filter((b) => lineOfSight(h, a, b) !== undefined);

/** How far apart two facing sides of walls are on the plan now. */
export const across = (a: Face, b: Face) => Math.abs(b.at - a.at);

/** Where a measure is drawn on the plan: from one end to the other. */
/** The side of a wall a measure was taken from. Where that wall has since been split, the piece of it in the same line that the measure was taken on. */
function faceOf(all: Face[], end: { room: string; face: string }, along: number): Face | undefined {
  const f = all.find((q) => q.room === end.room && q.id === end.face);
  if (!f) return undefined;
  const on = (q: Face) => { const [c0, c1] = spanOfFace(q); return along > c0 && along < c1; };
  return on(f) ? f : all.find((q) => q.room === end.room && q.side === f.side && isFlat(q.wall) === isFlat(f.wall) && Math.abs(q.at - f.at) < 3 && on(q)) ?? f;
}

export function ends(h: House, m: FieldMeasure): [[number, number], [number, number]] | undefined {
  if (m.kind === 'height') return [[m.x, m.y], [m.x, m.y]];
  const all = faces(h), a = faceOf(all, m.a, m.along), b = faceOf(all, m.b, m.along);
  if (!a || !b) return undefined;
  // Taken on an older plan, where the walls were drawn somewhere else, it is drawn where the laser would go now.
  const [a0, a1] = spanOfFace(a), [b0, b1] = spanOfFace(b), along = m.along > Math.max(a0, b0) && m.along < Math.min(a1, b1) ? m.along : lineOfSight(h, a, b) ?? m.along;
  return isFlat(a.wall) ? [[along, a.at], [along, b.at]] : [[a.at, along], [b.at, along]];
}

/** What the plan says now, for a measure taken earlier. Undefined when a wall it was taken from is gone. */
export function planned(h: House, m: FieldMeasure): number | undefined {
  if (m.kind === 'height') return ceilingAt(h, m.x, m.y) ?? undefined;
  const all = faces(h), a = faceOf(all, m.a, m.along), b = faceOf(all, m.b, m.along);
  return a && b ? across(a, b) : undefined;
}

/**
 * A length as a laser or a tape gives it, in inches: 168.5, 168 1/2, 14' 0-1/2", 14 ft 1/2 in, 14.04 ft, 4.28 m, 428 cm or 4280 mm.
 * Undefined when it can't be read.
 */
export function readLength(text: string): number | undefined {
  const t = text.trim().toLowerCase().replace(/[”″]/g, '"').replace(/[’′]/g, "'").replace(/\s+/g, ' ');
  if (!t) return undefined;
  const num = (s: string) => {
    const m = s.trim().match(/^(\d+(?:\.\d+)?)?(?:[ -]?(\d+)\/(\d+))?$/);
    if (!m || (!m[1] && !m[2])) return undefined;
    return (m[1] ? Number(m[1]) : 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
  };
  const metric = t.match(/^(\d+(?:\.\d+)?) ?(mm|cm|m)$/);
  if (metric) return Number(metric[1]) * { mm: 1 / 25.4, cm: 1 / 2.54, m: 100 / 2.54 }[metric[2] as 'mm' | 'cm' | 'm'];
  const feet = t.match(/^(.+?) ?(?:'|ft|feet|foot)(?: ?(.*?) ?(?:"|in|inch|inches)?)?$/);
  if (feet) {
    const f = num(feet[1]), i = feet[2] ? num(feet[2]) : 0;
    return f === undefined || i === undefined ? undefined : f * 12 + i;
  }
  return num(t.replace(/ ?(?:"|in|inch|inches)$/, ''));
}

/** The measures as text to hand over, so the plan can be worked out again from them. */
export function report(h: House, list: FieldMeasure[], name: (room: string) => string): string {
  const all = faces(h);
  return JSON.stringify({
    what: 'Distances measured in the house with a laser, in inches, beside what the plan says now',
    measures: list.map((m) => {
      const now = planned(h, m), off = now === undefined ? undefined : Math.round((m.length - now) * 100) / 100;
      if (m.kind === 'height') return { kind: 'floor to ceiling', room: name(m.room), at: [m.x, m.y], measured: m.length, plan: now, off };
      const a = all.find((f) => f.room === m.a.room && f.id === m.a.face), b = all.find((f) => f.room === m.b.room && f.id === m.b.face);
      return { kind: 'wall to wall', from: { room: name(m.a.room), wall: a?.wall.id, side: m.a.face, at: a?.at }, to: { room: name(m.b.room), wall: b?.wall.id, side: m.b.face, at: b?.at }, along: m.along, measured: m.length, plan: now, off };
    }),
  }, null, 2);
}
