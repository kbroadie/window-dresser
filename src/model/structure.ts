import type { House, LowCeiling, Opening, Pt, Roof, Room, Wall } from './types';

/** Works out what the walls, floors and ceilings look like from the plan. Any view can use it. */

export const OUTSIDE = 'outside';

/** Runs along x. */
export const isFlat = (w: Wall) => w.a[1] === w.b[1];
export const wallSpan = (w: Wall): [number, number] => (isFlat(w) ? [w.a[0], w.b[0]] : [w.a[1], w.b[1]]);
export const wallLine = (w: Wall) => (isFlat(w) ? w.a[1] : w.a[0]);

export function inShape(shape: Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [xi, yi] = shape[i], [xj, yj] = shape[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const roomAt = (rooms: Room[], x: number, y: number) => rooms.find((r) => r.shape.length && inShape(r.shape, x, y));

/** Height of the underside of the roof. */
export const roofAt = (r: Roof, x: number) => r.low + Math.abs(x - r.x) * (x < r.x ? r.left : r.right);

const lowAt = (low: LowCeiling[], x: number, y: number) => low.find((l) => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1);

/** Ceiling above a spot, or null under the sky. */
export function ceilingAt(h: House, x: number, y: number): number | null {
  const low = lowAt(h.low, x, y);
  if (low) return low.h;
  const room = roomAt(h.rooms, x, y);
  return !room || room.sky ? null : roofAt(h.roof, x);
}

export interface Box { x0: number; x1: number; y0: number; y1: number }

/** The ground a wall stands on. Ends that meet another wall reach its far side, so corners close up. */
export function wallBox(w: Wall, all: Wall[]): Box {
  const flat = isFlat(w), line = wallLine(w);
  const reach = (end: number) => {
    const meets = all.filter((o) => {
      if (o === w || isFlat(o) === flat) return false;
      const [lo, hi] = wallSpan(o);
      return Math.abs(wallLine(o) - end) <= 1 && line >= lo - 1 && line <= hi + 1;
    });
    return Math.max(0, ...meets.map((o) => o.t / 2));
  };
  const [lo, hi] = wallSpan(w), a = lo - reach(lo), b = hi + reach(hi), t = w.t / 2;
  return flat ? { x0: a, x1: b, y0: line - t, y1: line + t } : { x0: line - t, x1: line + t, y0: a, y1: b };
}

export const openingTop = (o: Opening, wall: Wall, roof: Roof, c: number) =>
  o.sloped ? roofAt(roof, isFlat(wall) ? c : wallLine(wall)) - 7.6 : o.sill + o.h;

/** How a window opens. High, frosted and divided ones don't, unless they were told to. */
export const opensHow = (o: Opening) => (o.kind !== 'window' ? undefined : o.opens ?? (o.sloped || o.frosted || o.rail || o.w < 20 ? 'fixed' : 'slide'));

/** Openings you can walk through. */
export const isWay = (o: Opening) => o.kind !== 'window' && o.sill < 8;

/** A strip of wall between two heights. Every edge is straight, but the top and bottom can slope. */
export interface Strip {
  c0: number; c1: number;
  /** Bottom and top at each end. */
  b0: number; b1: number; t0: number; t1: number;
  /** Ceiling at each end, for walls that carry on above a low one. */
  h0: number; h1: number;
}

/** One side of a wall, as far as it belongs to one room. This is what gets a finish. */
export interface Face {
  id: string;
  wall: Wall;
  side: '-' | '+';
  room: string;
  /** Where the surface is, as an x or y on the plan. */
  at: number;
  strips: Strip[];
  /** Visible area in square inches, less doors and windows. */
  area: number;
  /** Inches of baseboard. */
  base: number;
}

const uniq = (ns: number[]) => [...new Set(ns.map((n) => Math.round(n * 1000) / 1000))].sort((a, b) => a - b);

let cache: { walls: Wall[]; openings: Opening[]; rooms: Pt[][]; low: LowCeiling[]; roof: Roof; faces: Face[] } | undefined;

/** Remembers the last answer, because the drawing and the budget ask about the same house. */
export function faces(h: House): Face[] {
  const shapes = h.rooms.map((r) => r.shape);
  if (cache && cache.walls === h.walls && cache.openings === h.openings && cache.low === h.low && cache.roof === h.roof
    && cache.rooms.length === shapes.length && cache.rooms.every((s, i) => s === shapes[i])) return cache.faces;
  const found = buildFaces(h);
  cache = { walls: h.walls, openings: h.openings, rooms: shapes, low: h.low, roof: h.roof, faces: found };
  return found;
}

function buildFaces(h: House): Face[] {
  const boxes = h.walls.map((w) => wallBox(w, h.walls));
  const out: Face[] = [];
  h.walls.forEach((wall, wi) => {
    const flat = isFlat(wall), box = boxes[wi], lo = flat ? box.x0 : box.y0, hi = flat ? box.x1 : box.y1;
    const own = h.openings.filter((o) => o.wall === wall.id);
    for (const side of ['-', '+'] as const) {
      const s = side === '+' ? 1 : -1, at = wallLine(wall) + (s * wall.t) / 2, near = at + s * 0.6;
      // Walls that run into this side.
      const others = boxes.map((b, i) => ({ b, w: h.walls[i] })).filter(({ b }, i) => i !== wi
        && (flat ? b.y0 <= near && b.y1 >= near && b.x1 > lo && b.x0 < hi : b.x0 <= near && b.x1 >= near && b.y1 > lo && b.y0 < hi));
      const cuts = uniq([
        lo, hi, ...(flat ? [h.roof.x] : []),
        ...own.flatMap((o) => [o.at, o.at + o.w]),
        ...others.flatMap(({ b }) => (flat ? [b.x0, b.x1] : [b.y0, b.y1])),
        ...h.rooms.flatMap((r) => r.shape.map((p) => p[flat ? 0 : 1])),
        ...h.low.flatMap((l) => (flat ? [l.x0, l.x1] : [l.y0, l.y1])),
      ]).filter((c) => c >= lo - 0.001 && c <= hi + 0.001);
      const byRoom = new Map<string, Face>();
      for (let i = 0; i + 1 < cuts.length; i++) {
        const c0 = cuts[i], c1 = cuts[i + 1], m = (c0 + c1) / 2;
        if (c1 - c0 < 0.05) continue;
        const [px, py] = flat ? [m, near] : [near, m];
        const behind = others.filter(({ b }) => px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1);
        if (behind.some(({ w }) => w.h === undefined || (wall.h !== undefined && w.h >= wall.h))) continue;
        const floor = Math.max(0, ...behind.map(({ w }) => w.h ?? 0));
        const room = roomAt(h.rooms, px, py)?.id ?? OUTSIDE;
        const roof = (c: number) => roofAt(h.roof, flat ? c : wallLine(wall));
        const top = (c: number) => wall.h ?? roof(c);
        const low = lowAt(h.low, px, py), covered = low || !h.rooms.find((r) => r.id === room)?.sky;
        const ceiling = (c: number) => (covered ? Math.min(low?.h ?? Infinity, top(c)) : top(c));
        let face = byRoom.get(room);
        if (!face) byRoom.set(room, face = { id: wall.id + side, wall, side, room, at, strips: [], area: 0, base: 0 });
        const add = (b0: number, b1: number, t0: number, t1: number) => {
          if (t0 - b0 < 0.05 && t1 - b1 < 0.05) return;
          face.strips.push({ c0, c1, b0, b1, t0: Math.max(t0, b0), t1: Math.max(t1, b1), h0: ceiling(c0), h1: ceiling(c1) });
          const seen = (b: number, t: number, c: number) => Math.max(0, Math.min(t, ceiling(c)) - b);
          face.area += ((seen(b0, t0, c0) + seen(b1, t1, c1)) / 2) * (c1 - c0);
          if (b0 === 0) face.base += c1 - c0;
        };
        let from: [number, number] = [floor, floor];
        for (const o of own.filter((q) => q.at < m && q.at + q.w > m).sort((a, b) => a.sill - b.sill)) {
          add(from[0], from[1], o.sill, o.sill);
          from = [openingTop(o, wall, h.roof, c0), openingTop(o, wall, h.roof, c1)];
        }
        add(from[0], from[1], top(c0), top(c1));
      }
      out.push(...byRoom.values());
    }
  });
  return out;
}

/** The end of a wall that stops short, or the part of it that sticks out past the next one. */
export interface End {
  wall: Wall;
  /** Toward the smaller numbers, or the larger. */
  dir: -1 | 1;
  /** Where it is along the wall, and how far it goes across. */
  at: number; n0: number; n1: number;
  bottom: number;
  /** Top at n0 and n1. */
  t0: number; t1: number;
  room: string;
  /** The side of the wall it gets its finish from. */
  side: '-' | '+';
}

export function wallEnds(h: House): End[] {
  const boxes = h.walls.map((w) => wallBox(w, h.walls)), sides = new Set(faces(h).map((f) => f.room + f.id)), out: End[] = [];
  h.walls.forEach((wall, wi) => {
    const flat = isFlat(wall), b = boxes[wi], line = wallLine(wall), n0 = line - wall.t / 2, n1 = line + wall.t / 2;
    for (const dir of [-1, 1] as const) {
      const at = flat ? (dir < 0 ? b.x0 : b.x1) : dir < 0 ? b.y0 : b.y1;
      const near = (c: number) => boxes.map((o, i) => ({ o, w: h.walls[i] })).filter(({ o }, i) => i !== wi && (flat ? c > o.x0 && c < o.x1 && o.y1 > n0 && o.y0 < n1 : c > o.y0 && c < o.y1 && o.x1 > n0 && o.x0 < n1));
      const past = near(at + dir * 0.3), inside = near(at - dir * 0.3);
      const cuts = uniq([n0, n1, ...[...past, ...inside].flatMap(({ o }) => (flat ? [o.y0, o.y1] : [o.x0, o.x1]))]).filter((n) => n >= n0 - 0.001 && n <= n1 + 0.001);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const m = (cuts[i] + cuts[i + 1]) / 2, over = ({ o }: { o: Box }) => (flat ? m > o.y0 && m < o.y1 : m > o.x0 && m < o.x1), hides = ({ w }: { w: Wall }) => w.h === undefined || (wall.h !== undefined && w.h >= wall.h);
        if (cuts[i + 1] - cuts[i] < 0.05 || inside.some((q) => over(q) && hides(q))) continue;
        const behind = past.filter(over);
        if (behind.some(hides)) continue;
        const room = (flat ? roomAt(h.rooms, at + dir * 0.6, m) : roomAt(h.rooms, m, at + dir * 0.6))?.id ?? OUTSIDE, top = (n: number) => wall.h ?? roofAt(h.roof, flat ? at : n);
        out.push({ wall, dir, at, n0: cuts[i], n1: cuts[i + 1], bottom: Math.max(0, ...behind.map(({ w }) => w.h ?? 0)), t0: top(cuts[i]), t1: top(cuts[i + 1]), room, side: sides.has(`${room}${wall.id}+`) ? '+' : '-' });
      }
    }
  });
  return out;
}

/** Finishes are kept by face within a room. */
export const facesOf = (h: House, roomId: string) => faces(h).filter((f) => f.room === roomId);

export const shapeArea = (shape: Pt[]) =>
  Math.abs(shape.reduce((s, [x, y], i) => { const [a, b] = shape[(i + 1) % shape.length]; return s + x * b - a * y; }, 0)) / 2;

export const shapeBox = (shape: Pt[]): Box => ({
  x0: Math.min(...shape.map((p) => p[0])), x1: Math.max(...shape.map((p) => p[0])),
  y0: Math.min(...shape.map((p) => p[1])), y1: Math.max(...shape.map((p) => p[1])),
});

/** Floor rectangles you can stand on, between the walls. */
export function floorCells(h: House, room: Room): Box[] {
  if (!room.shape.length) return [];
  const b = shapeBox(room.shape);
  const walls = h.walls.map((w) => wallBox(w, h.walls)).filter((w) => w.x1 > b.x0 && w.x0 < b.x1 && w.y1 > b.y0 && w.y0 < b.y1);
  const xs = uniq([...room.shape.map((p) => p[0]), ...walls.flatMap((w) => [w.x0, w.x1])]).filter((x) => x >= b.x0 && x <= b.x1);
  const ys = uniq([...room.shape.map((p) => p[1]), ...walls.flatMap((w) => [w.y0, w.y1])]).filter((y) => y >= b.y0 && y <= b.y1);
  const out: Box[] = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    let run: Box | undefined;
    for (let i = 0; i + 1 < xs.length; i++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
      const open = inShape(room.shape, x, y) && !walls.some((w) => x > w.x0 && x < w.x1 && y > w.y0 && y < w.y1);
      if (open && run) run.x1 = xs[i + 1];
      else if (open) out.push(run = { x0: xs[i], x1: xs[i + 1], y0: ys[j], y1: ys[j + 1] });
      else run = undefined;
    }
  }
  return out;
}

/**
 * The floor as it is laid: up to the face of each wall, and through each doorway to the middle of the wall, where a
 * threshold would sit. An outside door gives its whole width of wall to the room inside.
 */
export function floorPieces(h: House, room: Room): Box[] {
  const out = floorCells(h, room);
  if (!out.length) return out;
  for (const o of h.openings) {
    const w = h.walls.find((q) => q.id === o.wall);
    if (!w || !isWay(o) || o.sloped) continue;
    const flat = isFlat(w), line = wallLine(w), t = w.t / 2, mid = o.at + o.w / 2;
    const past = (s: number) => { const n = line + s * (t + 1); return roomAt(h.rooms, flat ? mid : n, flat ? n : mid); };
    const near = past(-1), far = past(1);
    for (const [s, r, other] of [[-1, near, far], [1, far, near]] as const) {
      // A floor under the sky stops at the wall; the room inside takes the whole threshold.
      if (r?.id !== room.id || r.sky) continue;
      const n0 = other && other.id !== OUTSIDE && !other.sky ? line : line - s * t, n1 = line + s * t;
      const [a, b] = [Math.min(n0, n1), Math.max(n0, n1)];
      // Stopped at the face of any wall the doorway runs into.
      let [c0, c1] = [o.at, o.at + o.w];
      for (const q of h.walls) {
        if (q === w || isFlat(q) === flat) continue;
        const qb = wallBox(q, h.walls), [q0, q1] = flat ? [qb.x0, qb.x1] : [qb.y0, qb.y1], [m0, m1] = flat ? [qb.y0, qb.y1] : [qb.x0, qb.x1];
        if (m1 <= a || m0 >= b || q1 <= c0 || q0 >= c1) continue;
        if ((q0 + q1) / 2 < mid) c0 = Math.max(c0, q1); else c1 = Math.min(c1, q0);
      }
      out.push(flat ? { x0: c0, x1: c1, y0: a, y1: b } : { x0: a, x1: b, y0: c0, y1: c1 });
    }
  }
  return out;
}

export const cellsArea =(cells: Box[]) => cells.reduce((s, c) => s + (c.x1 - c.x0) * (c.y1 - c.y0), 0);

/** The biggest clear rectangle in a room, as a good place to stand or to put a label. */
export function middleOf(h: House, room: Room): Pt {
  const cells = floorCells(h, room);
  if (!cells.length) return [0, 0];
  let best = cells[0], size = 0;
  const xs = uniq(cells.flatMap((c) => [c.x0, c.x1])), ys = uniq(cells.flatMap((c) => [c.y0, c.y1]));
  const covered = (x: number, y: number) => cells.some((c) => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1);
  for (let i = 0; i < xs.length; i++) for (let j = 0; j < ys.length; j++) {
    let right = xs.length - 1;
    for (let k = j; k + 1 < ys.length; k++) {
      let r = i;
      while (r < right && covered((xs[r] + xs[r + 1]) / 2, (ys[k] + ys[k + 1]) / 2)) r++;
      right = r;
      if (right === i) break;
      const w = xs[right] - xs[i], d = ys[k + 1] - ys[j], score = w * d * Math.min(1, Math.min(w, d) / 60);
      if (score > size) { size = score; best = { x0: xs[i], x1: xs[right], y0: ys[j], y1: ys[k + 1] }; }
    }
  }
  return [(best.x0 + best.x1) / 2, (best.y0 + best.y1) / 2];
}

/** A rectangle of ceiling, with its height at each end along x. */
export interface CeilingCell extends Box { z0: number; z1: number; /** Under a lowered ceiling rather than the roof. */ low: boolean }

/** The ceiling, which stops at the faces of the walls that reach it, like the floor, and at any holes through it. */
export function ceilingCells(h: House, r: Room, holes: Box[] = []): CeilingCell[] {
  if (r.sky || !r.shape.length) return [];
  const b = shapeBox(r.shape), out: CeilingCell[] = [];
  const tall = h.walls.filter((w) => w.h === undefined || w.h >= (ceilingAt(h, (w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2) ?? 0) - 1).map((w) => wallBox(w, h.walls)).filter((w) => w.x1 > b.x0 && w.x0 < b.x1 && w.y1 > b.y0 && w.y0 < b.y1);
  const sorted = (n: number[]) => [...new Set(n)].sort((p, q) => p - q);
  const xs = sorted([...r.shape.map((p) => p[0]), h.roof.x, ...[...h.low, ...holes, ...tall].flatMap((l) => [l.x0, l.x1])]).filter((x) => x >= b.x0 && x <= b.x1);
  const ys = sorted([...r.shape.map((p) => p[1]), ...[...h.low, ...holes, ...tall].flatMap((l) => [l.y0, l.y1])]).filter((y) => y >= b.y0 && y <= b.y1);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]], mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (!inShape(r.shape, mx, my) || [...holes, ...tall].some((l) => mx > l.x0 && mx < l.x1 && my > l.y0 && my < l.y1)) continue;
    const low = h.low.some((l) => mx > l.x0 && mx < l.x1 && my > l.y0 && my < l.y1), c = ceilingAt(h, mx, my)!;
    out.push({ x0, x1, y0, y1, z0: low ? c : roofAt(h.roof, x0), z1: low ? c : roofAt(h.roof, x1), low });
  }
  return out;
}

export interface Solid extends Box { id: string; kind: 'wall' | 'thing' | 'opening'; z0: number; z1: number }

/** Walls as blocks, with gaps where the doorways are. */
export function wallSolids(h: House): Solid[] {
  return h.walls.flatMap((w) => {
    const flat = isFlat(w), b = wallBox(w, h.walls), lo = flat ? b.x0 : b.y0, hi = flat ? b.x1 : b.y1;
    const top = w.h ?? Math.max(roofAt(h.roof, b.x0), roofAt(h.roof, b.x1));
    const block = (c0: number, c1: number, z0: number, z1: number): Solid =>
      ({ id: w.id, kind: 'wall', z0, z1, ...(flat ? { x0: c0, x1: c1, y0: b.y0, y1: b.y1 } : { x0: b.x0, x1: b.x1, y0: c0, y1: c1 }) });
    const own = h.openings.filter((o) => o.wall === w.id).sort((p, q) => p.at - q.at);
    const out: Solid[] = [];
    let from = lo;
    for (const o of own) {
      // Sloped windows are above everything that stands on the floor.
      if (o.sloped) continue;
      if (o.at > from) out.push(block(from, o.at, 0, top));
      if (o.sill > 0) out.push(block(o.at, o.at + o.w, 0, o.sill));
      if (o.sill + o.h < top) out.push(block(o.at, o.at + o.w, o.sill + o.h, top));
      from = Math.max(from, o.at + o.w);
    }
    if (from < hi) out.push(block(from, hi, 0, top));
    return out;
  });
}

/** A length in inches, to the nearest half. */
export const formatIn = (n: number): string => `${Math.round(n * 2) / 2}"`;
