import { categoryDef, RAISED_BAR, WALL_AREA } from './categories';
import { ceilingAt, faces, floorCells, isFlat, openingTop, roofAt, shapeBox, wallBox, wallLine, type Box, type Face, type Strip } from './structure';
import { corners, elevOf, frontOf, mountOf, roomOf, thingSize } from './things';
import type { House, Lookup, Opening, Room, Thing } from './types';

/** Measurements for drawing one room: its walls from corner to corner, what is in and on each, and the strings of dimensions around its plan. */

/** Walls this close to level with each other, in inches, are one wall to look at. */
const LEVEL = 0.6;
const EPS = 0.05;

/** A wall as you see it from inside the room: every piece level with the next, from corner to corner. */
export interface Run {
  /** A, B, C and on around the room. */
  letter: string;
  faces: Face[];
  flat: boolean;
  side: '-' | '+';
  at: number;
  /** Ends along the wall, as an x or y on the plan. */
  c0: number; c1: number;
  /** The wall carries on past this end into the next room, with no corner. */
  open0: boolean; open1: boolean;
  /** Pieces of it, stopped at the ceiling. */
  strips: Strip[];
}

const span = (f: Face): [number, number] => [Math.min(...f.strips.map((q) => q.c0)), Math.max(...f.strips.map((q) => q.c1))];
/** Stopped at the ceiling, for walls that carry on above a low one. A wall across the slope of the roof meets it a little higher or lower at its face than at its middle. */
const seen = (h: House, f: Face): Strip[] => {
  const mid = roofAt(h.roof, wallLine(f.wall)), top = (t: number, c: number) => { const z = c > 0 ? Math.min(t, c) : t; return !isFlat(f.wall) && Math.abs(z - mid) < 0.001 ? roofAt(h.roof, f.at) : z; };
  return f.strips.map((q) => ({ ...q, t0: top(q.t0, q.h0), t1: top(q.t1, q.h1) })).filter((q) => q.t0 > q.b0 + EPS || q.t1 > q.b1 + EPS);
};

/** 1 when the plan runs left to right as you face the wall, -1 when it runs right to left. */
export const facing = (r: Pick<Run, 'flat' | 'side'>) => (r.flat === (r.side === '-') ? -1 : 1);
/** How far a spot on the plan is from the wall's left end, as you face it. */
export const fromLeft = (r: Run, c: number) => (facing(r) > 0 ? c - r.c0 : r.c1 - c);

/** Every wall of a room, lettered in order around it from the top left corner of the plan. Slivers, such as the edge of a wall poking in, are left out. */
export function roomRuns(h: House, room: Room): Run[] {
  const all = faces(h), runs: Omit<Run, 'letter'>[] = [];
  const mine = all.filter((f) => f.room === room.id).map((f) => ({ f, strips: seen(h, f) })).filter((q) => q.strips.length)
    .sort((a, b) => Math.min(...a.strips.map((q) => q.c0)) - Math.min(...b.strips.map((q) => q.c0)));
  for (const { f, strips } of mine) {
    const c0 = Math.min(...strips.map((q) => q.c0)), c1 = Math.max(...strips.map((q) => q.c1)), flat = isFlat(f.wall);
    const on = runs.find((r) => r.flat === flat && r.side === f.side && Math.abs(r.at - f.at) <= LEVEL && c0 <= r.c1 + LEVEL && c1 >= r.c0 - LEVEL);
    if (on) { on.faces.push(f); on.strips.push(...strips); on.c0 = Math.min(on.c0, c0); on.c1 = Math.max(on.c1, c1); }
    else runs.push({ faces: [f], flat, side: f.side, at: f.at, c0, c1, open0: false, open1: false, strips });
  }
  const kept = runs.filter((r) => r.c1 - r.c0 >= 3 && r.strips.reduce((s, q) => s + ((q.t0 - q.b0 + q.t1 - q.b1) / 2) * (q.c1 - q.c0), 0) > 144);
  for (const r of kept) {
    // Another wall across the end makes a corner, even where the same wall carries on behind it.
    const corner = (c: number, dir: number) => { const n = r.at + (r.side === '+' ? 1 : -1), [x, y] = r.flat ? [c + dir, n] : [n, c + dir]; return h.walls.some((w) => { const b = wallBox(w, h.walls); return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; }); };
    const goes = (c: number, dir: number) => !corner(c, dir) && all.some((f) => f.room !== room.id && f.side === r.side && isFlat(f.wall) === r.flat && Math.abs(f.at - r.at) <= LEVEL && span(f)[0] < c + dir + EPS && span(f)[1] > c + dir - EPS);
    r.open0 = goes(r.c0, -1); r.open1 = goes(r.c1, 1);
  }
  // In order along the room's outline, going by the edge nearest the middle of each.
  const n = room.shape.length, lens = room.shape.map(([x, y], i) => Math.hypot(room.shape[(i + 1) % n][0] - x, room.shape[(i + 1) % n][1] - y));
  const order = (r: Omit<Run, 'letter'>) => {
    const m = (r.c0 + r.c1) / 2, [px, py] = r.flat ? [m, r.at] : [r.at, m];
    let best = Infinity, at = 0, run = 0;
    room.shape.forEach(([x, y], i) => {
      const [u, v] = room.shape[(i + 1) % n], along = (y === v) === r.flat, k = Math.max(0, Math.min(1, ((px - x) * (u - x) + (py - y) * (v - y)) / (lens[i] ** 2 || 1)));
      const d = Math.hypot(px - x - k * (u - x), py - y - k * (v - y)) + (along ? 0 : 1000);
      if (d < best - EPS) { best = d; at = run + k * lens[i]; }
      run += lens[i];
    });
    return at;
  };
  return kept.map((r) => ({ r, o: order(r) })).sort((a, b) => a.o - b.o).map(({ r }, i) => ({ ...r, letter: i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(39 + i)}` }));
}

/* ---------- What is in a wall ---------- */

/** A door, window or opening in a wall, as far as it is in this room. */
export interface RunOpening { o: Opening; c0: number; c1: number; bottom: number; top0: number; top1: number; /** Part of it is in the next room. */ cut: boolean }
export function runOpenings(h: House, r: Run): RunOpening[] {
  return h.openings.flatMap((o) => {
    const f = r.faces.find((q) => q.wall.id === o.wall && o.at < span(q)[1] - 0.5 && o.at + o.w > span(q)[0] + 0.5);
    if (!f) return [];
    const c0 = Math.max(o.at, r.c0), c1 = Math.min(o.at + o.w, r.c1);
    return [{ o, c0, c1, bottom: o.sill, top0: openingTop(o, f.wall, h.roof, c0), top1: openingTop(o, f.wall, h.roof, c1), cut: c1 - c0 < o.w - EPS }];
  }).sort((a, b) => a.c0 - b.c0 || a.bottom - b.bottom);
}

/** Something standing against a wall or hanging on it. */
export interface RunThing { t: Thing; c0: number; c1: number; z0: number; z1: number }
export function runThings(h: House, r: Run, room: Room, lookup: Lookup): RunThing[] {
  const s = r.side === '+' ? 1 : -1, into = r.flat ? { x: 0, y: s } : { x: s, y: 0 };
  return h.things.flatMap((t) => {
    if (mountOf(t) === 'ceiling' || t.category === WALL_AREA) return [];
    const [p, q] = corners(t, lookup), f = frontOf(t.rot), across = (c: [number, number]) => (r.flat ? c[1] : c[0]) - r.at, along = (c: [number, number]) => (r.flat ? c[0] : c[1]);
    const c0 = Math.min(along(p), along(q)), c1 = Math.max(along(p), along(q));
    if (Math.abs(across(p)) >= 4 || Math.abs(across(q)) >= 4 || f.x * into.x + f.y * into.y < 0.5 || c0 < r.c0 - 1 || c1 > r.c1 + 1 || roomOf(h, t, lookup) !== room.id) return [];
    const z = thingSize(t, lookup(t.optionId)), e = elevOf(h, t, z);
    return [{ t, c0, c1, z0: e, z1: e + z.h }];
  }).sort((a, b) => a.c0 - b.c0);
}

/** Built in or plumbed or wired, so a contractor needs to know where it is. Furniture isn't. */
export function isBuiltIn(t: Thing): boolean {
  if (t.category === WALL_AREA) return false;
  const g = categoryDef(t.category).group;
  return t.category === RAISED_BAR || t.category === 'Wall shelf' || t.category === 'Skylight' || g === 'Bath' || g === 'Kitchen & laundry' || g === 'Lighting & air';
}

/* ---------- Heights ---------- */

/** The edge of the wall: its foot and its top between each pair of spots where either one changes. */
export function runProfile(h: House, r: Run): { c0: number; c1: number; b: number; t0: number; t1: number }[] {
  const cuts = [...new Set(r.strips.flatMap((q) => [q.c0, q.c1]).map((n) => Math.round(n * 1000) / 1000))].sort((a, b) => a - b), opens = runOpenings(h, r), out: { c0: number; c1: number; b: number; t0: number; t1: number }[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [c0, c1] = [cuts[i], cuts[i + 1]], m = (c0 + c1) / 2, on = r.strips.filter((q) => q.c0 < m && q.c1 > m);
    if (c1 - c0 < EPS || !on.length) continue;
    const at = (q: Strip, c: number) => q.t0 + ((q.t1 - q.t0) * (c - q.c0)) / (q.c1 - q.c0), foot = Math.min(...on.map((q) => q.b0));
    const now = { c0, c1, b: opens.some((o) => o.c0 < m && o.c1 > m) ? 0 : foot, t0: Math.max(...on.map((q) => at(q, c0))), t1: Math.max(...on.map((q) => at(q, c1))) }, last = out[out.length - 1];
    const slope = (q: typeof now) => (q.t1 - q.t0) / (q.c1 - q.c0);
    if (last && Math.abs(last.c1 - c0) < EPS && last.b === now.b && Math.abs(last.t1 - now.t0) < EPS && Math.abs(slope(last) - slope(now)) < 0.002) { last.c1 = c1; last.t1 = now.t1; } else out.push(now);
  }
  return out;
}

/** A piece of plain wall, such as the one between two windows or the one over a door: its foot and its top at each end, as both can follow the roof. */
export interface Piece { c0: number; c1: number; b0: number; b1: number; t0: number; t1: number }
/** All the plain wall in a wall: what is left of it around its doors and windows, cut wherever its top steps or bends. */
export function wallPieces(h: House, r: Run): Piece[] {
  const opens = runOpenings(h, r), out: Piece[] = [];
  for (const q of runProfile(h, r)) {
    const top = (c: number) => q.t0 + ((q.t1 - q.t0) * (c - q.c0)) / (q.c1 - q.c0);
    const cuts = [...new Set([q.c0, ...opens.flatMap((o) => [o.c0, o.c1]).filter((c) => c > q.c0 + EPS && c < q.c1 - EPS), q.c1])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [c0, c1] = [cuts[i], cuts[i + 1]], m = (c0 + c1) / 2;
      if (c1 - c0 < EPS) continue;
      // Up from the foot, past each opening, to the top.
      let foot = [q.b, q.b];
      const add = (t0: number, t1: number) => {
        if (Math.max(t0 - foot[0], t1 - foot[1]) < 0.3) return;
        const last = out.find((p) => Math.abs(p.c1 - c0) < EPS && Math.abs(p.b1 - foot[0]) < EPS && Math.abs(p.t1 - t0) < EPS && Math.abs((p.b1 - p.b0) / (p.c1 - p.c0) - (foot[1] - foot[0]) / (c1 - c0)) < 0.002 && Math.abs((p.t1 - p.t0) / (p.c1 - p.c0) - (t1 - t0) / (c1 - c0)) < 0.002);
        if (last) { last.c1 = c1; last.b1 = foot[1]; last.t1 = t1; } else out.push({ c0, c1, b0: foot[0], b1: foot[1], t0, t1 });
      };
      for (const o of opens.filter((p) => p.c0 < m && p.c1 > m).sort((a, b) => a.bottom - b.bottom)) {
        const head = (c: number) => o.top0 + ((o.top1 - o.top0) * (c - o.c0)) / (o.c1 - o.c0);
        add(o.bottom, o.bottom); foot = [Math.max(foot[0], head(c0)), Math.max(foot[1], head(c1))];
      }
      add(top(c0), top(c1));
    }
  }
  return out;
}

/**
 * How far each face of a wall runs along the floor, from corner to corner or to the next door or window. A slope or a small
 * step in its top doesn't cut it, but one wall standing beside a much lower one does. What shows only over the top of a
 * lower wall is left out, as it is as wide as that wall is thick.
 */
export function faceWidths(h: House, r: Run): { c0: number; c1: number }[] {
  const opens = runOpenings(h, r), out: { c0: number; c1: number; top: number }[] = [];
  for (const q of wallPieces(h, r).filter((p) => Math.max(p.b0, p.b1) < 1 && Math.max(p.t0, p.t1) >= 1).sort((a, b) => a.c0 - b.c0)) {
    const m = (q.c0 + q.c1) / 2, last = out[out.length - 1];
    if (opens.some((o) => o.c0 < m && o.c1 > m)) continue;
    if (last && Math.abs(last.c1 - q.c0) < EPS && Math.abs(last.top - q.t0) < 6) { last.c1 = q.c1; last.top = q.t1; } else out.push({ c0: q.c0, c1: q.c1, top: q.t1 });
  }
  return out.filter((q) => q.c1 - q.c0 >= 1).map(({ c0, c1 }) => ({ c0, c1 }));
}

/** The height of the top of the wall at its two ends and wherever its slope changes or it steps. */
export function runTops(h: House, r: Run): { c: number; z: number }[] {
  const out: { c: number; z: number }[] = [];
  for (const q of runProfile(h, r)) for (const p of [{ c: q.c0, z: q.t0 }, { c: q.c1, z: q.t1 }]) if (!out.some((o) => Math.abs(o.c - p.c) < EPS && Math.abs(o.z - p.z) < 0.1)) out.push(p);
  return out;
}

/** Ceiling heights in up to a few spots of a room: each end of the sloped part, its low point, and each lowered part. */
export function ceilingSpots(h: House, room: Room): { x: number; y: number; z: number }[] {
  if (room.sky) return [];
  const cells = floorCells(h, room), out: { x: number; y: number; z: number }[] = [];
  const zone = (c: Box) => h.low.find((l) => (c.x0 + c.x1) / 2 > l.x0 && (c.x0 + c.x1) / 2 < l.x1 && (c.y0 + c.y1) / 2 > l.y0 && (c.y0 + c.y1) / 2 < l.y1);
  // Cut where a lowered ceiling starts, so every piece is under one ceiling.
  const uniq = (n: number[], a: number, b: number) => [a, ...[...new Set(n)].filter((v) => v > a + EPS && v < b - EPS).sort((p, q) => p - q), b];
  const pieces = cells.flatMap((c) => { const xs = uniq(h.low.flatMap((l) => [l.x0, l.x1]), c.x0, c.x1), ys = uniq(h.low.flatMap((l) => [l.y0, l.y1]), c.y0, c.y1); return xs.slice(1).flatMap((x1, i) => ys.slice(1).map((y1, j) => ({ x0: xs[i], x1, y0: ys[j], y1 }))); });
  const spot = (of: Box[], x: number) => {
    const on = of.filter((c) => c.x0 <= x + EPS && c.x1 >= x - EPS).sort((a, b) => b.y1 - b.y0 - (a.y1 - a.y0))[0];
    if (!on) return;
    const y = (on.y0 + on.y1) / 2, z = zone(on)?.h ?? (ceilingAt(h, (on.x0 + on.x1) / 2, y) === null ? null : roofAt(h.roof, x));
    if (z !== null) out.push({ x, y, z });
  };
  const open = pieces.filter((c) => !zone(c));
  if (open.length) {
    const x0 = Math.min(...open.map((c) => c.x0)), x1 = Math.max(...open.map((c) => c.x1));
    spot(open, x0);
    if (h.roof.x > x0 + 1 && h.roof.x < x1 - 1) spot(open, h.roof.x);
    spot(open, x1);
  }
  const low = new Map<number, Box[]>();
  for (const c of pieces) { const l = zone(c); if (l) low.set(l.h, [...(low.get(l.h) ?? []), c]); }
  for (const of of low.values()) { const big = of.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))[0]; spot([big], (big.x0 + big.x1) / 2); }
  return out;
}

/* ---------- Dimensions around the plan ---------- */

export type Edge = 'top' | 'bottom' | 'left' | 'right';
/** A string of dimensions: lengths end to end, measured from a wall. `at` is where the wall is, `id` the door or window that length is the width of, and `way` an open way between two walls in line. */
export interface DimString { edge: Edge; kind: 'parts' | 'walls' | 'overall'; segs: { a: number; b: number; at: number; id?: string; way?: boolean }[] }
/** A gap between two walls at least this wide is somewhere to walk through. */
const WAY = 18;
/** Which edge of the plan a wall is measured along. */
const edgeOf = (r: Run): Edge => (r.flat ? (r.side === '+' ? 'top' : 'bottom') : r.side === '+' ? 'left' : 'right');

/** Sorts what is in a wall into rows where nothing is over anything else, such as low windows and the ones above them, so each row can have a string of its own. */
export function tiersOf<P extends { c0: number; c1: number }>(parts: P[]): P[][] {
  const out: P[][] = [];
  for (const p of parts) { const row = out.find((t) => t.every((q) => p.c0 >= q.c1 - EPS || p.c1 <= q.c0 + EPS)); if (row) row.push(p); else out.push([p]); }
  return out.map((t) => t.sort((a, b) => a.c0 - b.c0));
}

/** A wall from one end to the other, cut into the parts in one row and the plain wall between them. */
export function piecesAlong<P extends { c0: number; c1: number }>(r: Run, tier: P[]): { a: number; b: number; part?: P }[] {
  const out: { a: number; b: number; part?: P }[] = [];
  let c = r.c0;
  for (const part of tier) {
    const a = Math.max(part.c0, r.c0), b = Math.min(part.c1, r.c1);
    if (a - c > EPS) out.push({ a: c, b: a });
    out.push({ a: a - c > EPS ? a : c, b, part }); c = b;
  }
  if (r.c1 - c > EPS) out.push({ a: c, b: r.c1 });
  return out;
}

/**
 * The strings along every edge, from the innermost out: doors and windows, then walls from corner to corner, then the whole room.
 * Walls set further in than another along the same edge, like a closet's, get strings of their own.
 */
export function planStrings(h: House, room: Room, runs: Run[]): DimString[] {
  const b = roomBox(h, room), out: DimString[] = [];
  for (const edge of ['top', 'bottom', 'left', 'right'] as const) {
    const far = edge === 'top' || edge === 'left' ? 1 : -1, mine = runs.filter((r) => edgeOf(r) === edge).sort((p, q) => (p.at - q.at) * far), rows: Run[][] = [];
    for (const r of mine) { const row = rows.find((q) => q.every((o) => r.c0 >= o.c1 - LEVEL || r.c1 <= o.c0 + LEVEL)); if (row) row.push(r); else rows.push([r]); }
    for (const row of rows) {
      // The lowest doors and windows first, then any over them.
      const tiers = row.map((r) => ({ r, tiers: tiersOf(runOpenings(h, r).sort((p, q) => p.bottom - q.bottom)) }));
      for (let i = 0; i < Math.max(0, ...tiers.map((q) => q.tiers.length)); i++) out.push({ edge, kind: 'parts', segs: tiers.flatMap(({ r, tiers: t }) => (t[i] ? piecesAlong(r, t[i]).map(({ a, b, part }) => ({ a, b, at: r.at, id: part?.o.id })) : [])) });
      // Between two walls in line with nothing across the way is a way through.
      const along = [...row].sort((p, q) => p.c0 - q.c0), ways = along.slice(1).flatMap((r, i) => { const a = along[i].c1, n = r.c0, m = (a + n) / 2; return n - a > WAY && !mine.some((q) => q.c0 < m && q.c1 > m) ? [{ a, b: n, at: far > 0 ? Math.min(r.at, along[i].at) : Math.max(r.at, along[i].at), way: true }] : []; });
      out.push({ edge, kind: 'walls', segs: [...row.map((r) => ({ a: r.c0, b: r.c1, at: r.at })), ...ways] });
    }
    const [lo, hi, at] = edge === 'top' ? [b.x0, b.x1, b.y0] : edge === 'bottom' ? [b.x0, b.x1, b.y1] : edge === 'left' ? [b.y0, b.y1, b.x0] : [b.y0, b.y1, b.x1];
    // Once across and once along is enough, and only when no one wall already says it.
    const told = (e: Edge[]) => out.some((d) => e.includes(d.edge) && d.segs.some((s) => Math.abs(s.a - lo) < 0.2 && Math.abs(s.b - hi) < 0.2));
    if ((edge === 'bottom' && !told(['top', 'bottom'])) || (edge === 'right' && !told(['left', 'right']))) out.push({ edge, kind: 'overall', segs: [{ a: lo, b: hi, at }] });
  }
  return out;
}

/** The room from wall face to wall face, at its longest and widest. */
export function roomBox(h: House, room: Room): Box {
  const cells = floorCells(h, room);
  return cells.length ? { x0: Math.min(...cells.map((c) => c.x0)), x1: Math.max(...cells.map((c) => c.x1)), y0: Math.min(...cells.map((c) => c.y0)), y1: Math.max(...cells.map((c) => c.y1)) } : shapeBox(room.shape);
}

/** How far a spot is from the nearest wall each way: first left or right, then up or down the plan. Where the room is open that way, `line` says it is to the line of a wall that stops short. */
export function nearestWalls(runs: Run[], x: number, y: number): { run: Run; d: number; line: boolean }[] {
  return [false, true].flatMap((flat) => {
    const [n, c] = flat ? [y, x] : [x, y];
    const hit = runs.filter((r) => r.flat === flat).map((run) => ({ run, d: Math.abs(n - run.at), line: !(c >= run.c0 - EPS && c <= run.c1 + EPS && (n - run.at) * (run.side === '+' ? 1 : -1) > 0) })).sort((a, b) => Number(a.line) - Number(b.line) || a.d - b.d)[0];
    return hit ? [hit] : [];
  });
}

/* ---------- Writing lengths ---------- */

const EIGHTHS = ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'];
const whole = (n: number) => { const e = Math.round(n * 8); return { i: Math.floor(e / 8), f: EIGHTHS[e % 8] }; };
/** Inches to the nearest eighth, such as 135 1/2". */
export const eighths = (n: number): string => { const { i, f } = whole(Math.abs(n)); return `${i || !f ? i : ''}${i && f ? ' ' : ''}${f}"`; };
/** How tall something is, or from its lowest to its highest when its top follows the roof, such as 84 to 96 1/8". */
export const tallest = (heights: number[]): string => { const lo = Math.min(...heights), hi = Math.max(...heights); return hi - lo > 0.1 && eighths(lo) !== eighths(hi) ? `${eighths(lo).slice(0, -1)} to ${eighths(hi)}` : eighths(lo); };
/** The size of a piece of wall, across and then up, such as 24 1/2" × 96". */
export const pieceSize = (q: Piece): string => `${eighths(q.c1 - q.c0)} × ${tallest([q.t0 - q.b0, q.t1 - q.b1])}`;
/** Feet and inches to the nearest eighth, such as 11' 3 1/2". */
export const feet = (n: number): string => { const e = Math.round(Math.abs(n) * 8) / 8, ft = Math.floor(e / 12); return ft ? `${ft}' ${eighths(e - ft * 12)}` : eighths(e); };
/** The lengths between spots, rounded so that they add up to the length from the first to the last, rounded the same way. */
export const lengthsOf = (cuts: number[]): number[] => { const r = cuts.map((c) => Math.round((c - cuts[0]) * 8) / 8); return r.slice(1).map((c, i) => c - r[i]); };
