import { ceilingAt, inShape, isFlat, openingTop, roofAt, roomAt, shapeBox, wallBox, wallLine, type Box } from './structure';
import type { House, Opening } from './types';

/**
 * How much light there is in every part of the house, after it has come in through the windows and bounced off the walls.
 * It is worked out flat, on the plan, from how far light gets in each direction. Light is in thousands of lux.
 */

export type Rgb = [number, number, number];
export type Aim3 = { x: number; y: number; z: number };

/** Something that gives off light, or a patch of floor that the sun is on. `power` is thousands of lux over one square inch, spread all around. */
export interface Source { x: number; y: number; z: number; power: Rgb }
/** Thousands of lux over a square inch, from lumens. */
export const powerOf = (lumens: number) => lumens * 1.55;

export interface Shell {
  house: House;
  /** The slabs of roof, which keep the sky off what is under them. */
  roofs: Box[];
  skylights: Box[];
  /** How far open a door or window is, from 0 to 1. */
  open: (id: string) => number;
}

/** Share of light that gets through glass, and through glass you can't see through. */
const CLEAR = 0.82, MILKY = 0.55;
const SIZE = 8, RAYS = 40;
/** How much of what a spot sees is walls. The rest is floor and ceiling. */
const SIDE = 0.55;

interface Gap { o: Opening; c0: number; c1: number; z0: number; z1: number; glass: number }
interface Pane { flat: boolean; at: number; c0: number; c1: number; h: number; gaps: Gap[]; solid: Box }

export interface Plan {
  box: Box; nx: number; ny: number; size: number;
  panes: Pane[];
  shell: Shell;
  /** The room each square is in, or -1 outside. */
  room: Int16Array;
  /** Where each square's rays start in the lists below. */
  from: Int32Array;
  /** The square a bit of light comes from, or -1 for the sky, how much of it there is, and from which way. */
  to: Int32Array; much: Float32Array; way: Uint8Array;
  /** How much of the sky there is over a spot outside, from 0 to 1. */
  cover: Float32Array;
  /** 1 where nothing stands between a square and the next one along, and 2 the next one down. */
  joined: Uint8Array;
  /** Rooms with no wall between them have the same number. */
  zones: number[];
}

const DIRS = Array.from({ length: RAYS }, (_, i) => { const a = ((i + 0.5) / RAYS) * Math.PI * 2; return [Math.cos(a), Math.sin(a)] as const; });

/** The share of light that gets through an opening that is this far open. */
export const wayIn = (o: Opening, k: number) => {
  const pane = o.frosted ? MILKY : CLEAR;
  // Half of a sliding door or window is always behind the other half.
  return o.kind === 'cased' ? 1 : o.kind === 'window' || o.kind === 'slider' ? pane + (1 - pane) * k * 0.5 : o.kind === 'closet' ? k * 0.5 : k * 0.92;
};

function panesOf({ house, open }: Shell): Pane[] {
  return house.walls.map((w) => {
    const flat = isFlat(w), solid = wallBox(w, house.walls);
    const gaps = house.openings.filter((o) => o.wall === w.id).map((o): Gap => {
      return { o, c0: o.at, c1: o.at + o.w, z0: o.sill, z1: openingTop(o, w, house.roof, o.at + o.w / 2), glass: wayIn(o, open(o.id)) };
    });
    return { flat, at: wallLine(w), c0: flat ? solid.x0 : solid.y0, c1: flat ? solid.x1 : solid.y1, h: w.h ?? Infinity, gaps, solid };
  });
}

interface Cross { k: number; pane: Pane; c: number }
/** The walls a line goes through, nearest first. */
function crossings(panes: Pane[], x: number, y: number, dx: number, dy: number, far: number): Cross[] {
  const out: Cross[] = [];
  for (const p of panes) {
    const d = p.flat ? dy : dx;
    if (Math.abs(d) < 1e-6) continue;
    const k = (p.at - (p.flat ? y : x)) / d;
    if (k <= 1e-4 || k >= far) continue;
    const c = p.flat ? x + dx * k : y + dy * k;
    if (c >= p.c0 && c <= p.c1) out.push({ k, pane: p, c });
  }
  return out.length > 1 ? out.sort((a, b) => a.k - b.k) : out;
}

/** The share of a wall, from floor to ceiling, that light gets through at a spot along it. */
function through(p: Pane, c: number, top: number): number {
  let t = Math.max(0, 1 - p.h / top);
  for (const g of p.gaps) if (g.glass && c > g.c0 && c < g.c1) t += (Math.max(0, Math.min(g.z1, top) - g.z0) / top) * g.glass;
  return Math.min(1, t);
}

const under = (roofs: Box[], x: number, y: number) => roofs.some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);
/** How far it is to the edge of the roof, one way. */
function eaves(roofs: Box[], x: number, y: number, dx: number, dy: number): number {
  let k = 0;
  for (let i = 0; i < 4; i++) {
    const b = roofs.find((r) => { const px = x + dx * (k + 0.5), py = y + dy * (k + 0.5); return px > r.x0 && px < r.x1 && py > r.y0 && py < r.y1; });
    if (!b) break;
    k = Math.min(dx > 0 ? (b.x1 - x) / dx : dx < 0 ? (b.x0 - x) / dx : Infinity, dy > 0 ? (b.y1 - y) / dy : dy < 0 ? (b.y0 - y) / dy : Infinity);
  }
  return k;
}
/** How much of the sky is left when the edge of the roof is this far away. */
const past = (d: number) => 0.3 + 0.7 * (8100 / (8100 + d * d));

/** Follows light through the house. This is the slow part, so it can be done a little at a time. */
export function* plan(shell: Shell): Generator<void, Plan> {
  const { house, roofs } = shell, panes = panesOf(shell), size = SIZE;
  const xs = [...house.walls.flatMap((w) => [w.a[0], w.b[0]]), ...roofs.flatMap((r) => [r.x0, r.x1])], ys = [...house.walls.flatMap((w) => [w.a[1], w.b[1]]), ...roofs.flatMap((r) => [r.y0, r.y1])];
  const x0 = Math.min(...xs) - size * 2, y0 = Math.min(...ys) - size * 2, nx = Math.ceil((Math.max(...xs) - x0) / size) + 2, ny = Math.ceil((Math.max(...ys) - y0) / size) + 2;
  const box = { x0, y0, x1: x0 + nx * size, y1: y0 + ny * size }, n = nx * ny, room = new Int16Array(n).fill(-1), cover = new Float32Array(n).fill(1), from = new Int32Array(n + 1);
  const to: number[] = [], much: number[] = [], way: number[] = [];
  const rooms = house.rooms.map((r, i) => ({ r, i })).filter(({ r }) => r.shape.length && !r.sky).map((o) => ({ ...o, b: shapeBox(o.r.shape) }));
  // Most rooms are nowhere near, and their box says so far sooner than their outline does.
  const inside = (x: number, y: number) => rooms.find(({ r, b }) => y >= b.y0 && y <= b.y1 && x >= b.x0 && x < b.x1 && inShape(r.shape, x, y))?.i ?? -1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) room[j * nx + i] = inside(x0 + (i + 0.5) * size, y0 + (j + 0.5) * size);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const at = j * nx + i;
      from[at] = to.length;
      let x = x0 + (i + 0.5) * size, y = y0 + (j + 0.5) * size;
      const here = room[at];
      if (here < 0) {
        if (!under(roofs, x, y)) continue;
        let sky = 0;
        for (const [dx, dy] of DIRS) { const d = eaves(roofs, x, y, dx, dy); if (!crossings(panes, x, y, dx, dy, d).some((q) => q.pane.h > 60)) sky += past(d); else sky += 0.25; }
        cover[at] = sky / RAYS;
        continue;
      }
      // A square in the middle of a wall gets the light in front of it.
      for (const p of panes) {
        const b = p.solid;
        if (p.h < 60 || x <= b.x0 || x >= b.x1 || y <= b.y0 || y >= b.y1) continue;
        if (p.flat) { const a = b.y0 - 1, z = b.y1 + 1; y = (y - a < z - y && inside(x, a) === here) || inside(x, z) !== here ? a : z; } else { const a = b.x0 - 1, z = b.x1 + 1; x = (x - a < z - x && inside(a, y) === here) || inside(z, y) !== here ? a : z; }
      }
      const top = ceilingAt(house, x, y) ?? 96;
      DIRS.forEach(([dx, dy], q) => {
        let left = 1;
        for (const c of crossings(panes, x, y, dx, dy, 2000)) {
          const t = through(c.pane, c.c, top), hx = x + dx * (c.k - 3.5), hy = y + dy * (c.k - 3.5), bx = x + dx * (c.k + 5), by = y + dy * (c.k + 5);
          const hit = Math.floor((hy - y0) / size) * nx + Math.floor((hx - x0) / size);
          if (t < 1) { to.push(room[hit] >= 0 ? hit : at); much.push((left * (1 - t)) / RAYS); way.push(q); }
          left *= t;
          if (left < 0.015) { left = 0; break; }
          if (inside(bx, by) < 0) { to.push(-1); much.push((left * past(eaves(roofs, bx, by, dx, dy))) / RAYS); way.push(q); left = 0; break; }
        }
        if (left > 0.015) { to.push(-1); much.push(left / RAYS); way.push(q); }
      });
    }
    yield;
  }
  from[n] = to.length;
  const joined = new Uint8Array(n), zones = house.rooms.map((_, i) => i);
  const clear = (a: number, b: number, x: number, y: number, dx: number, dy: number) => {
    // A little past the next square, for a wall whose face is right on its middle.
    const walls = crossings(panes, x, y, dx, dy, size + 0.01);
    if (room[a] !== room[b] && !walls.some((c) => c.pane.h > 60)) { const [p, q] = [zones[room[a]], zones[room[b]]]; if (p !== q) zones.forEach((z, i) => { if (z === q) zones[i] = p; }); }
    return walls.every((c) => through(c.pane, c.c, 96) > 0.5);
  };
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const at = j * nx + i, x = x0 + (i + 0.5) * size, y = y0 + (j + 0.5) * size;
    if (room[at] >= 0) joined[at] = (room[at + 1] >= 0 && clear(at, at + 1, x, y, 1, 0) ? 1 : 0) + (room[at + nx] >= 0 && clear(at, at + nx, x, y, 0, 1) ? 2 : 0);
  }
  return { box, nx, ny, size, panes, shell, room, from, to: Int32Array.from(to), much: Float32Array.from(much), way: Uint8Array.from(way), cover, joined, zones };
}

/** All of it at once. */
export function planNow(shell: Shell): Plan { const g = plan(shell); for (;;) { const r = g.next(); if (r.done) return r.value; } }

/** The share of light that gets from one spot to another. */
export function sees(p: Plan, x0: number, y0: number, x1: number, y1: number): number {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1) return 1;
  let t = 1;
  for (const c of crossings(p.panes, x0, y0, (x1 - x0) / d, (y1 - y0) / d, d)) { t *= through(c.pane, c.c, 96); if (t < 0.02) return 0; }
  return t;
}

/** The patches of floor and wall the sun reaches, as places light comes from. `toward` points at the sun, and `sun` is how strong it is face on. */
export function sunPatches(p: Plan, toward: Aim3, sun: Rgb): Source[] {
  if (toward.z < 0.02 || sun[1] < 0.02) return [];
  const { house, roofs, skylights } = p.shell, step = 8, spots = new Map<string, { x: number; y: number; z: number; n: number; power: number }>(), flat = Math.hypot(toward.x, toward.y), coarse = 28;
  const land = (x: number, y: number, z: number, power: number) => {
    const room = roomAt(house.rooms, x, y);
    if (!room || room.sky) return;
    const key = `${room.id}|${Math.floor(x / coarse)}|${Math.floor(y / coarse)}`, s = spots.get(key) ?? { x: 0, y: 0, z: 0, n: 0, power: 0 };
    s.x += x * power; s.y += y * power; s.z += z * power; s.power += power; s.n++;
    spots.set(key, s);
  };
  /** Follow a bit of sunlight down until it lands. */
  const follow = (x: number, y: number, z: number, power: number) => {
    const fall = z / toward.z, dx = -toward.x, dy = -toward.y;
    for (const c of crossings(p.panes, x + dx * 0.02, y + dy * 0.02, dx, dy, fall)) {
      const up = z - toward.z * c.k, g = c.pane.gaps.find((q) => c.c > q.c0 && c.c < q.c1 && up > q.z0 && up < q.z1);
      if (up > c.pane.h) continue;
      if (!g?.glass) { const b = Math.max(0, c.k - 4 / Math.max(0.2, flat)); land(x + dx * b, y + dy * b, up, power); return; }
      power *= g.glass;
    }
    land(x + dx * fall, y + dy * fall, 0, power);
  };
  for (const pane of p.panes) for (const g of pane.gaps) {
    if (!g.glass) continue;
    const face = pane.flat ? toward.y : toward.x, out = Math.sign(face), mid = (g.c0 + g.c1) / 2, off = pane.at + out * 8, beyond = pane.flat ? roomAt(house.rooms, mid, off) : roomAt(house.rooms, off, mid);
    if (Math.abs(face) < 0.02 || (beyond && !beyond.sky)) continue;
    const nc = Math.max(1, Math.round((g.c1 - g.c0) / step)), nz = Math.max(1, Math.round((g.z1 - g.z0) / step)), area = ((g.c1 - g.c0) / nc) * ((g.z1 - g.z0) / nz);
    for (let i = 0; i < nc; i++) for (let j = 0; j < nz; j++) {
      const c = g.c0 + ((i + 0.5) / nc) * (g.c1 - g.c0), z = g.z0 + ((j + 0.5) / nz) * (g.z1 - g.z0), x = pane.flat ? c : pane.at, y = pane.flat ? pane.at : c;
      // The roof or another wall can be in the way.
      const k = ((x < 552 ? roofAt(house.roof, x) : 82) - z) / toward.z, rx = x + toward.x * k, ry = y + toward.y * k;
      if (under(roofs, rx, ry) || crossings(p.panes, x + toward.x * 0.02, y + toward.y * 0.02, toward.x, toward.y, 1500).some((q) => q.pane !== pane && z + toward.z * q.k < Math.min(q.pane.h, 98))) continue;
      follow(x, y, z, area * Math.abs(face) * (g.o.kind === 'window' || g.o.kind === 'slider' ? Math.min(g.glass, CLEAR + 0.1) : g.glass));
    }
  }
  for (const s of skylights) follow((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, 96, (s.x1 - s.x0) * (s.y1 - s.y0) * toward.z * 0.5);
  return [...spots.values()].map((s) => ({ x: s.x / s.power, y: s.y / s.power, z: s.z / s.power, power: sun.map((c) => c * s.power) as Rgb }));
}

/** What comes back off the walls, the floor and the ceiling of a room. */
export interface Finish { wall: Rgb; floor: Rgb; ceiling: Rgb }

export interface Light {
  /** Light on an upright surface outside, from the sky and the ground. */
  out: Rgb;
  /** Lamps that are drawn with their own light, so only what bounces off things counts here. */
  lamps: Source[];
  /** Everything else, whose light counts right away. */
  soft: Source[];
}

/** Light from all around at every square, and which way each color of it comes from, as a push toward it along x and then y. Both can be added up. */
export interface Field {
  light: Float32Array; way: Float32Array;
  /** Straight from the lamps that are drawn with their own light. */
  shown: Float32Array; shownWay: Float32Array;
}

const REACH = 420;
function spread(p: Plan, list: Source[], into: Float32Array, way: Float32Array) {
  const { nx, ny, size, box } = p;
  for (const s of list) {
    const i0 = Math.max(0, Math.floor((s.x - REACH - box.x0) / size)), i1 = Math.min(nx - 1, Math.floor((s.x + REACH - box.x0) / size)), j0 = Math.max(0, Math.floor((s.y - REACH - box.y0) / size)), j1 = Math.min(ny - 1, Math.floor((s.y + REACH - box.y0) / size)), strong = Math.max(...s.power) / (4 * Math.PI), up = Math.max(24, Math.abs(s.z - 42));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const at = j * nx + i;
      if (p.room[at] < 0) continue;
      const x = box.x0 + (i + 0.5) * size, y = box.y0 + (j + 0.5) * size, d2 = (x - s.x) ** 2 + (y - s.y) ** 2, e = 1 / (d2 + up * up);
      if (strong * e < 0.0002) continue;
      const t = sees(p, s.x, s.y, x, y);
      if (!t) continue;
      const d = Math.sqrt(d2 + up * up);
      for (let c = 0; c < 3; c++) { const much = (s.power[c] / (4 * Math.PI)) * e * t; into[at * 3 + c] += much; way[at * 6 + c] += ((s.x - x) / d) * much; way[at * 6 + 3 + c] += ((s.y - y) / d) * much; }
    }
  }
}

/** Spreads values into the squares around them, about this many squares each way, without going through walls. */
export function blur(p: Plan, f: Float32Array, per: number, reach: number): Float32Array {
  const { nx, ny, joined } = p, keep = reach / (1 + reach);
  const line = (start: number, step: number, count: number, bit: number, c: number) => {
    let run = f[start * per + c];
    const ahead = new Float32Array(count);
    for (let i = 0, at = start; i < count; i++, at += step) { const v = f[at * per + c]; run = i && joined[at - step] & bit ? v + (run - v) * keep : v; ahead[i] = run; }
    for (let i = count - 1, at = start + step * (count - 1); i >= 0; i--, at -= step) { run = i < count - 1 && joined[at] & bit ? ahead[i] + (run - ahead[i]) * keep : ahead[i]; f[at * per + c] = run; }
  };
  for (let c = 0; c < per; c++) { for (let j = 0; j < ny; j++) line(j * nx, 1, nx, 1, c); for (let i = 0; i < nx; i++) line(i, nx, ny, 2, c); }
  return f;
}

export function solve(p: Plan, finish: Finish[], { out, lamps, soft }: Light): Field {
  const n = p.nx * p.ny, direct = new Float32Array(n * 3), hidden = new Float32Array(n * 3), way = new Float32Array(n * 6), shownWay = new Float32Array(n * 6);
  spread(p, soft, direct, way); spread(p, lamps, hidden, shownWay);
  let was = new Float32Array(n * 3), light = new Float32Array(n * 3);
  const back = new Float32Array(n * 3);
  for (let round = 0; round < 7; round++) {
    [was, light] = [light, was];
    // What comes back off the floor and ceiling lands all around.
    for (let at = 0; at < n; at++) { const f = finish[p.room[at]]; if (f) for (let c = 0; c < 3; c++) back[at * 3 + c] = ((f.floor[c] + f.ceiling[c]) / 2) * (was[at * 3 + c] + hidden[at * 3 + c]); }
    blur(p, back, 3, 5);
    for (let at = 0; at < n; at++) {
      const room = p.room[at];
      if (room < 0) continue;
      const a = at * 3;
      let r = 0, g = 0, b = 0;
      for (let q = p.from[at]; q < p.from[at + 1]; q++) {
        const t = p.to[q], m = p.much[q];
        if (t < 0) { r += out[0] * m; g += out[1] * m; b += out[2] * m; continue; }
        const w = finish[p.room[t]].wall, k = t * 3;
        r += (was[k] + hidden[k]) * w[0] * m; g += (was[k + 1] + hidden[k + 1]) * w[1] * m; b += (was[k + 2] + hidden[k + 2]) * w[2] * m;
      }
      const lie = (c: number, side: number) => direct[a + c] + SIDE * side + (1 - SIDE) * back[a + c];
      light[a] = lie(0, r); light[a + 1] = lie(1, g); light[a + 2] = lie(2, b);
    }
  }
  for (let at = 0; at < n; at++) {
    const room = p.room[at];
    if (room < 0) continue;
    for (let q = p.from[at]; q < p.from[at + 1]; q++) {
      const t = p.to[q], k = p.much[q] * SIDE, d = DIRS[p.way[q]], wall = t < 0 ? out : finish[p.room[t]].wall;
      for (let c = 0; c < 3; c++) { const b = (t < 0 ? 1 : light[t * 3 + c] + hidden[t * 3 + c]) * wall[c] * k; way[at * 6 + c] += d[0] * b; way[at * 6 + 3 + c] += d[1] * b; }
    }
  }
  return { light, way, shown: hidden, shownWay };
}

/** Light from all around at a spot, or undefined outside. */
export function lightAtSpot(p: Plan, f: Pick<Field, 'light'>, x: number, y: number): Rgb | undefined {
  const i = Math.floor((x - p.box.x0) / p.size), j = Math.floor((y - p.box.y0) / p.size), at = j * p.nx + i;
  return i < 0 || j < 0 || i >= p.nx || j >= p.ny || p.room[at] < 0 ? undefined : [f.light[at * 3], f.light[at * 3 + 1], f.light[at * 3 + 2]];
}
