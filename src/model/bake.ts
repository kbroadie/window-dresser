import { cast, grow, struck, type Tree } from './rays';

/**
 * Light in one room, worked out in 3D. Boxes of air a few inches across each hold the light from six sides, after it has come
 * in through the windows and bounced off everything in the room. Places are x, height, then y on the plan. Light is in thousands of lux.
 */

export type V3 = [number, number, number];

/** A window or an open door. What you see through it is often much brighter than the room, so light through it is followed on its own. */
export interface Portal { at: V3; u: V3; v: V3; /** Share of the light that gets through. */ glass: number; milky: boolean }
/** A part of the room with walls all around. */
export interface Block { x0: number; x1: number; z0: number; z1: number; top: number }
/** Which room every few inches of the plan are in, or -1 outside. */
export interface RoomMap { x0: number; z0: number; size: number; nx: number; nz: number; room: Int16Array }

export interface Scene {
  tris: Float32Array;
  /** Which finish each triangle has. */
  paint: Uint16Array;
  blocks: Block[]; portals: Portal[]; map: RoomMap;
  room: number;
  /** The squares that light in the rest of the house is kept in. */
  far: { x0: number; z0: number; size: number; nx: number };
  /** About how many inches across a box of air is, and how many ways light is followed from each. */
  cell: number; rays: number;
}

export interface Grid extends Block { nx: number; ny: number; nz: number; sx: number; sy: number; sz: number; /** Its first box of air. */ from: number }

/** Places light comes from: a few kinds of outside first, and then bits of the room, of other rooms, and of the outside of the house. */
const SKY = 8, GROUND = SKY, MILKY = SKY + 1, FIRST = SKY + 2;
const Kind = { Here: 0, Far: 1, Out: 2 };
const SAMPLES = 8;

export interface Traced {
  grids: Grid[]; cells: number; good: Uint8Array;
  /** The middle of each box of air, and how often each place was seen. */
  mid: Float64Array; seen: Int32Array;
  ways: Float64Array;
  /** What each box of air sees every way, or -1. */
  link: Int32Array;
  /** The same for bits of windows, from `start[cell]`. */
  start: Int32Array; pane: Int32Array; side: Float32Array;
  spots: number; kind: Uint8Array; cell: Int32Array; paint: Uint16Array; normal: Float32Array; many: Uint8Array; at: Float32Array;
  tree: Tree; portals: Portal[];
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** How much of the view a triangle fills, from three directions to its corners. */
function wide(a: V3, b: V3, c: V3): number {
  const la = Math.hypot(...a), lb = Math.hypot(...b), lc = Math.hypot(...c);
  return 2 * Math.abs(Math.atan2(dot(a, cross(b, c)), la * lb * lc + dot(a, b) * lc + dot(a, c) * lb + dot(b, c) * la));
}

/** Directions spread evenly all around. */
export function spread(n: number): Float64Array {
  const out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; out[i * 3] = Math.cos(a) * r; out[i * 3 + 1] = y; out[i * 3 + 2] = Math.sin(a) * r; }
  return out;
}

export function gridsOf(blocks: Block[], size: number): Grid[] {
  let from = 0;
  return blocks.map((b) => {
    const nx = Math.max(2, Math.round((b.x1 - b.x0) / size)), ny = Math.max(2, Math.round(b.top / size)), nz = Math.max(2, Math.round((b.z1 - b.z0) / size));
    const g = { ...b, nx, ny, nz, sx: (b.x1 - b.x0) / nx, sy: b.top / ny, sz: (b.z1 - b.z0) / nz, from };
    from += nx * ny * nz;
    return g;
  });
}

/** Where a line goes through a window, as how far along it is, or -1. */
function through(p: Portal, n: V3, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const d = n[0] * dx + n[1] * dy + n[2] * dz;
  if (Math.abs(d) < 1e-9) return -1;
  const t = (n[0] * (p.at[0] - ox) + n[1] * (p.at[1] - oy) + n[2] * (p.at[2] - oz)) / d;
  if (t <= 0) return -1;
  const x = ox + dx * t - p.at[0], y = oy + dy * t - p.at[1], z = oz + dz * t - p.at[2];
  const u = (x * p.u[0] + y * p.u[1] + z * p.u[2]) / dot(p.u, p.u), v = (x * p.v[0] + y * p.v[1] + z * p.v[2]) / dot(p.v, p.v);
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? t : -1;
}

/** Follows light from every box of air to whatever it lands on. This is the slow part, so it stops now and then. It only depends on where things are, not on their colors or the light. */
export function* trace(s: Scene, tree = grow(s.tris)): Generator<void, Traced> {
  const grids = gridsOf(s.blocks, s.cell), cells = grids.reduce((n, g) => n + g.nx * g.ny * g.nz, 0), { map, portals } = s, N = s.rays, ways = spread(N), few = spread(26);
  const faces = portals.map((p) => { const c = cross(p.u, p.v), l = Math.hypot(...c); return [c[0] / l, c[1] / l, c[2] / l] as V3; });
  const roomAt = (x: number, z: number) => { const i = Math.floor((x - map.x0) / map.size), j = Math.floor((z - map.z0) / map.size); return i < 0 || j < 0 || i >= map.nx || j >= map.nz ? -1 : map.room[j * map.nx + i]; };
  const good = new Uint8Array(cells), mid = new Float64Array(cells * 3);
  const each = (f: (c: number, g: Grid, i: number, j: number, k: number) => void) => { for (const g of grids) for (let k = 0, c = g.from; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) f(c++, g, i, j, k); };
  each((c, g, i, j, k) => {
    const x = g.x0 + (i + 0.5) * g.sx, y = (j + 0.5) * g.sy, z = g.z0 + (k + 0.5) * g.sz;
    mid[c * 3] = x; mid[c * 3 + 1] = y; mid[c * 3 + 2] = z;
    if (roomAt(x, z) !== s.room) return;
    // Inside a wall or a cabinet, you would see the backs of things.
    let backs = 0, near = Infinity;
    for (let q = 0; q < 26; q++) if (cast(tree, x, y, z, few[q * 3], few[q * 3 + 1], few[q * 3 + 2])) { if (!struck.front) backs++; near = Math.min(near, struck.t); }
    // Out in the open the light changes slowly, so one box in eight is enough and the rest are filled in.
    good[c] = backs < 4 && (near < s.cell * 1.7 || (i % 2 && j % 2 && k % 2)) ? 1 : 0;
  });
  yield;

  /** The box of air in front of a bit of surface. */
  const before = (x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    let best = grids[0], off = Infinity;
    for (const g of grids) { const o = Math.max(g.x0 - x, x - g.x1, 0) + Math.max(g.z0 - z, z - g.z1, 0); if (o < off) { off = o; best = g; } }
    const g = best, cl = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v)));
    for (let step = 0.5; step < 3; step++) {
      const c = g.from + (cl((z + nz * g.sz * step - g.z0) / g.sz, g.nz) * g.ny + cl((y + ny * g.sy * step) / g.sy, g.ny)) * g.nx + cl((x + nx * g.sx * step - g.x0) / g.sx, g.nx);
      if (good[c]) return c;
    }
    return -1;
  };

  const known = new Map<number, number>(), kind: number[] = [], cell: number[] = [], paint: number[] = [], normal: number[] = [], many: number[] = [], at: number[] = [], seen: number[] = [];
  for (let i = 0; i < FIRST; i++) { kind.push(Kind.Out); cell.push(-1); paint.push(0); normal.push(0, 0, 0); many.push(0); seen.push(0); for (let q = 0; q < SAMPLES * 3; q++) at.push(0); }
  const sky = (dy: number) => (dy > 0 ? Math.min(SKY - 1, Math.floor(Math.sqrt(dy) * SKY)) : GROUND);
  /** What the last line hit, as a place light comes from, or -1 for the back of something. */
  const spot = (x: number, y: number, z: number, dx: number, dy: number, dz: number, t = struck.t, k = struck.tri): number => {
    if (!struck.front) return -1;
    const e = k * 9, { tri } = tree;
    let nx = tri[e + 4] * tri[e + 8] - tri[e + 5] * tri[e + 7], ny = tri[e + 5] * tri[e + 6] - tri[e + 3] * tri[e + 8], nz = tri[e + 3] * tri[e + 7] - tri[e + 4] * tri[e + 6];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const hx = x + dx * t, hy = y + dy * t, hz = z + dz * t, room = roomAt(hx + nx * 3, hz + nz * 3), ink = s.paint[tree.from[k]], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    let what: number = Kind.Out, where = 0, key = ink * 4 + 2;
    if (room === s.room) {
      where = before(hx, hy, hz, nx, ny, nz);
      if (where < 0) return -1;
      const face = ay >= ax && ay >= az ? (ny > 0 ? 2 : 3) : ax > az ? (nx > 0 ? 0 : 1) : nz > 0 ? 4 : 5;
      what = Kind.Here; key = ((where * 6 + face) * 1024 + ink) * 4;
    } else if (room >= 0) {
      where = Math.floor((hz + nz * 3 - s.far.z0) / s.far.size) * s.far.nx + Math.floor((hx + nx * 3 - s.far.x0) / s.far.size);
      what = Kind.Far; key = (where * 1024 + ink) * 4 + 1;
    }
    let id = known.get(key);
    if (id === undefined) {
      known.set(key, id = kind.length);
      kind.push(what); cell.push(where); paint.push(ink); normal.push(nx, ny, nz); many.push(0); seen.push(0);
      for (let q = 0; q < SAMPLES * 3; q++) at.push(0);
    }
    if (what === Kind.Here) {
      // Keep a few places on it, from all over.
      const q = many[id] < SAMPLES ? many[id]++ : (seen[id] * 7919) % (seen[id] + 1) < SAMPLES ? (seen[id] * 31) % SAMPLES : -1, o = (id * SAMPLES + q) * 3;
      if (q >= 0) { at[o] = hx + nx * 0.4; at[o + 1] = hy + ny * 0.4; at[o + 2] = hz + nz * 0.4; }
      seen[id]++;
    }
    return id;
  };

  // The same bits from everywhere, or there would be streaks where their number changed.
  const bits = (inches: number) => Math.min(14, Math.max(3, Math.ceil(inches / 7)));
  const link = new Int32Array(cells * N).fill(-1), start = new Int32Array(cells + 1), pane: number[] = [], side: number[] = [], open: number[] = [];
  for (let c = 0; c < cells; c++) {
    start[c] = pane.length;
    if (c % 200 === 0) yield;
    if (!good[c]) continue;
    const x = mid[c * 3], y = mid[c * 3 + 1], z = mid[c * 3 + 2];
    open.length = 0;
    portals.forEach((p, q) => {
      const far = Math.hypot(Math.max(0, Math.min(p.at[0], p.at[0] + p.u[0]) - x, x - Math.max(p.at[0], p.at[0] + p.u[0])), Math.max(0, p.at[1] - y, y - p.at[1] - p.v[1]), Math.max(0, Math.min(p.at[2], p.at[2] + p.u[2]) - z, z - Math.max(p.at[2], p.at[2] + p.u[2])));
      const n = Math.abs((x - p.at[0]) * faces[q][0] + (z - p.at[2]) * faces[q][2]), nu = bits(Math.hypot(...p.u)), nv = bits(p.v[1]);
      if (n < 0.5 || n * p.v[1] * Math.hypot(...p.u) / Math.max(1, far ** 3) < 0.002) return;
      open.push(q);
      const corner = (i: number, j: number): V3 => [p.at[0] + (p.u[0] * i) / nu - x, p.at[1] + (p.v[1] * j) / nv - y, p.at[2] + (p.u[2] * i) / nu - z];
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = corner(i, j), b = corner(i + 1, j), d = corner(i, j + 1), e = corner(i + 1, j + 1), much = wide(a, b, e) + wide(a, e, d), m = corner(i + 0.5, j + 0.5), l = Math.hypot(...m), dx = m[0] / l, dy = m[1] / l, dz = m[2] / l;
        const hit = cast(tree, x, y, z, dx, dy, dz), inside = hit && struck.t < l - 0.6, k = inside ? 1 : p.glass, id = !inside && p.milky ? MILKY : hit ? spot(x, y, z, dx, dy, dz) : sky(dy);
        if (id < 0) continue;
        pane.push(id); side.push(dx * much * k, dy * much * k, dz * much * k);
      }
    });
    for (let r = 0; r < N; r++) {
      const dx = ways[r * 3], dy = ways[r * 3 + 1], dz = ways[r * 3 + 2];
      if (open.some((q) => through(portals[q], faces[q], x, y, z, dx, dy, dz) > 0)) continue;
      link[c * N + r] = cast(tree, x, y, z, dx, dy, dz) ? spot(x, y, z, dx, dy, dz) : sky(dy);
    }
  }
  start[cells] = pane.length;
  return { grids, cells, good, mid, seen: Int32Array.from(seen), ways, link, start, pane: Int32Array.from(pane), side: Float32Array.from(side), spots: kind.length, kind: Uint8Array.from(kind), cell: Int32Array.from(cell), paint: Uint16Array.from(paint), normal: Float32Array.from(normal), many: Uint8Array.from(many), at: Float32Array.from(at), tree, portals };
}

export function traceNow(s: Scene): Traced { const g = trace(s); for (;;) { const r = g.next(); if (r.done) return r.value; } }

export interface Lit {
  /** What comes back off each finish, three numbers each. */
  paints: Float32Array;
  /** How bright the sky is straight up and near the ground, and the light on flat ground and on upright things outside. */
  top: V3; low: V3; ground: V3; out: V3;
  /** Light in each square of the rest of the house, lamps and all. */
  far: Float32Array;
  sun: { toward: V3; light: V3 };
  /** Lamps: how bright, seen from an inch away. A lamp that is drawn with its own light only counts here once it has bounced. */
  lamps: { at: V3; light: V3; drawn: boolean }[];
}

/** Light on each of the six sides of every box of air: from +x, -x, above, below, +z and -z. */
export function solve(t: Traced, l: Lit, rounds = 8): Float32Array {
  const { spots, kind, cell, paint, many, at, normal, tree, portals, ways, link, start, pane, side, cells, good, grids } = t, N = ways.length / 3, glow = new Float32Array(spots * 3), first = new Float32Array(spots * 3), PI = Math.PI;
  const turned = portals.map((p) => { const c = cross(p.u, p.v), k = Math.hypot(...c); return [c[0] / k, c[1] / k, c[2] / k] as V3; });
  const set = (i: number, r: number, g: number, b: number) => { glow[i * 3] = r; glow[i * 3 + 1] = g; glow[i * 3 + 2] = b; };
  for (let i = 0; i < SKY; i++) { const k = Math.min(1, ((i + 0.5) / SKY) ** 2 / 0.55) ** 0.6; set(i, ...(l.low.map((v, c) => v + (l.top[c] - v) * k) as V3)); }
  set(GROUND, l.ground[0] / PI, l.ground[1] / PI, l.ground[2] / PI); set(MILKY, l.out[0] / PI, l.out[1] / PI, l.out[2] / PI);

  // Straight from the sun and the lamps.
  const sunny = l.sun.light[1] > 0.001 && l.sun.toward[1] > 0.01, here: number[] = [];
  for (let i = FIRST; i < spots; i++) {
    const p = paint[i] * 3, a = i * 3;
    if (kind[i] === Kind.Out) { for (let c = 0; c < 3; c++) glow[a + c] = (l.paints[p + c] * l.out[c]) / PI; continue; }
    if (kind[i] === Kind.Far) { for (let c = 0; c < 3; c++) glow[a + c] = (l.paints[p + c] * (l.far[cell[i] * 3 + c] ?? 0)) / PI; continue; }
    here.push(i);
    const nx = normal[a], ny = normal[a + 1], nz = normal[a + 2], n = many[i];
    for (let q = 0; q < n; q++) {
      const o = (i * SAMPLES + q) * 3, x = at[o], y = at[o + 1], z = at[o + 2];
      if (sunny) {
        const [dx, dy, dz] = l.sun.toward, cos = nx * dx + ny * dy + nz * dz;
        if (cos > 0 && !cast(tree, x, y, z, dx, dy, dz, Infinity, true)) {
          let k = cos / n;
          portals.forEach((w, v) => { if (through(w, turned[v], x, y, z, dx, dy, dz) > 0) k *= w.glass; });
          for (let c = 0; c < 3; c++) first[a + c] += l.sun.light[c] * k;
        }
      }
      for (const m of l.lamps) {
        const dx = m.at[0] - x, dy = m.at[1] - y, dz = m.at[2] - z, d = Math.hypot(dx, dy, dz), cos = (nx * dx + ny * dy + nz * dz) / d, k = cos / (d * d + 16) / n;
        if (cos <= 0 || m.light[1] * k < 1e-6 || cast(tree, x, y, z, dx / d, dy / d, dz / d, d - 1, true)) continue;
        for (let c = 0; c < 3; c++) first[a + c] += m.light[c] * k;
      }
    }
  }

  const patched = patches(t, l.paints, first, here);

  // Back and forth between everything in the room.
  const next = new Float32Array(here.length * 3), each = (4 * PI) / N, shown = (i: number, c: number) => (patched.in[i] ? 0 : first[i * 3 + c]);
  for (const i of here) for (let c = 0; c < 3; c++) glow[i * 3 + c] = (l.paints[paint[i] * 3 + c] * shown(i, c)) / PI;
  for (let round = 0; round < rounds; round++) {
    here.forEach((i, h) => {
      const a = i * 3, nx = normal[a], ny = normal[a + 1], nz = normal[a + 2], at0 = cell[i] * N;
      let r = 0, g = 0, b = 0;
      for (let q = 0; q < N; q++) {
        const to = link[at0 + q] * 3;
        if (to < 0) continue;
        const k = nx * ways[q * 3] + ny * ways[q * 3 + 1] + nz * ways[q * 3 + 2];
        if (k > 0) { r += glow[to] * k; g += glow[to + 1] * k; b += glow[to + 2] * k; }
      }
      r *= each; g *= each; b *= each;
      for (let q = start[cell[i]], end = start[cell[i] + 1]; q < end; q++) {
        const k = nx * side[q * 3] + ny * side[q * 3 + 1] + nz * side[q * 3 + 2], to = pane[q] * 3;
        if (k > 0) { r += glow[to] * k; g += glow[to + 1] * k; b += glow[to + 2] * k; }
      }
      const o = cell[i] * 18, ox = o + (nx > 0 ? 0 : 3), oy = o + (ny > 0 ? 6 : 9), oz = o + (nz > 0 ? 12 : 15), from = (c: number) => patched.light[ox + c] * nx * nx + patched.light[oy + c] * ny * ny + patched.light[oz + c] * nz * nz;
      next[h * 3] = r + from(0); next[h * 3 + 1] = g + from(1); next[h * 3 + 2] = b + from(2);
    });
    here.forEach((i, h) => { for (let c = 0; c < 3; c++) glow[i * 3 + c] = (l.paints[paint[i] * 3 + c] * (shown(i, c) + next[h * 3 + c])) / PI; });
  }

  // What gets to each side of every box of air.
  const out = patched.light;
  for (let c = 0; c < cells; c++) {
    if (!good[c]) continue;
    const o = c * 18, put = (to: number, x: number, y: number, z: number) => {
      const r = glow[to * 3], g = glow[to * 3 + 1], b = glow[to * 3 + 2], i = o + (x > 0 ? 0 : 3), j = o + (y > 0 ? 6 : 9), k = o + (z > 0 ? 12 : 15);
      x = Math.abs(x); y = Math.abs(y); z = Math.abs(z);
      out[i] += r * x; out[i + 1] += g * x; out[i + 2] += b * x; out[j] += r * y; out[j + 1] += g * y; out[j + 2] += b * y; out[k] += r * z; out[k + 1] += g * z; out[k + 2] += b * z;
    };
    for (let q = 0; q < N; q++) { const to = link[c * N + q]; if (to >= 0) put(to, ways[q * 3] * each, ways[q * 3 + 1] * each, ways[q * 3 + 2] * each); }
    for (let q = start[c]; q < start[c + 1]; q++) put(pane[q], side[q * 3], side[q * 3 + 1], side[q * 3 + 2]);
  }
  for (const m of l.lamps) if (!m.drawn) for (const g of grids) for (let k = 0, c = g.from; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++, c++) {
    if (!good[c]) continue;
    const x = g.x0 + (i + 0.5) * g.sx, y = (j + 0.5) * g.sy, z = g.z0 + (k + 0.5) * g.sz, d: V3 = [m.at[0] - x, m.at[1] - y, m.at[2] - z], far = Math.hypot(...d), e = 1 / (far * far + 16);
    if (m.light[1] * e < 1e-5 || cast(tree, x, y, z, d[0] / far, d[1] / far, d[2] / far, far - 1, true)) continue;
    d.forEach((v, a) => { const o = c * 18 + a * 6 + (v > 0 ? 0 : 3); for (let q = 0; q < 3; q++) out[o + q] += (m.light[q] * e * Math.abs(v)) / far; });
  }
  return tidy(t, out);
}

/**
 * Where the sun or a lamp lands is small and very bright, and following light a few hundred ways from each spot would hit or miss it.
 * So each bright patch is looked for on its own. `in` marks what counts as part of one, and `light` is what they send to every box of air.
 */
function patches(t: Traced, paints: Float32Array, first: Float32Array, here: number[]): { in: Uint8Array; light: Float32Array } {
  const { grids, cells, good, mid, cell, normal, paint, many, at, seen, tree, spots } = t, out = { in: new Uint8Array(spots), light: new Float32Array(cells * 18) }, BIT = 18;
  const gridOf = (c: number) => grids.find((g) => c < g.from + g.nx * g.ny * g.nz)!, faceOf = (i: number) => { const [x, y, z] = [normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2]].map(Math.abs); return y >= x && y >= z ? 1 : x > z ? 0 : 2; };
  // How much of each side of a box of air is this, when more than one thing is there.
  const sides = new Map<number, number>(), key = (i: number) => cell[i] * 6 + faceOf(i) * 2 + (normal[i * 3 + faceOf(i)] > 0 ? 1 : 0);
  for (const i of here) sides.set(key(i), (sides.get(key(i)) ?? 0) + seen[i]);
  const bits = here.map((i) => {
    const g = gridOf(cell[i]), f = faceOf(i), area = ((f === 0 ? g.sy * g.sz : f === 1 ? g.sx * g.sz : g.sx * g.sy) * seen[i]) / (sides.get(key(i)) || 1);
    return { i, area, glow: [0, 1, 2].map((c) => (first[i * 3 + c] * paints[paint[i] * 3 + c]) / Math.PI) };
  });
  const all = bits.reduce((n, b) => n + b.area, 0), mean = bits.reduce((n, b) => n + b.glow[1] * b.area, 0) / Math.max(1, all);
  const groups = new Map<string, { area: number; p: V3; n: V3; power: V3 }>();
  for (const { i, area, glow } of bits) {
    if (glow[1] <= mean * 2.5 || !many[i]) continue;
    out.in[i] = 1;
    const p: V3 = [0, 0, 0];
    for (let q = 0; q < many[i]; q++) for (let a = 0; a < 3; a++) p[a] += at[(i * SAMPLES + q) * 3 + a] / many[i];
    const k = [...p.map((v) => Math.floor(v / BIT)), key(i) % 6].join(), g = groups.get(k) ?? { area: 0, p: [0, 0, 0], n: [0, 0, 0], power: [0, 0, 0] }, w = area * glow[1];
    g.area += area;
    for (let a = 0; a < 3; a++) { g.p[a] += p[a] * w; g.n[a] += normal[i * 3 + a] * w; g.power[a] += glow[a] * area; }
    groups.set(k, g);
  }
  for (const g of groups.values()) { const w = g.power[1], l = Math.hypot(...g.n); for (let a = 0; a < 3; a++) { g.p[a] /= w; g.n[a] /= l; } }
  for (let c = 0; c < cells; c++) {
    if (!good[c]) continue;
    const x = mid[c * 3], y = mid[c * 3 + 1], z = mid[c * 3 + 2], o = c * 18;
    for (const g of groups.values()) {
      const dx = g.p[0] - x, dy = g.p[1] - y, dz = g.p[2] - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1e-3, cos = -(g.n[0] * dx + g.n[1] * dy + g.n[2] * dz) / d;
      if (cos <= 0) continue;
      // As much as an endless wall when you are right up against it, and no more.
      const k = cos / (d2 + g.area / Math.PI);
      if (g.power[1] * k < mean * 1e-3 || (d > 3 && cast(tree, x, y, z, dx / d, dy / d, dz / d, d - 1.5, true))) continue;
      const put = (side: number, v: number) => { for (let q = 0; q < 3; q++) out.light[o + side + q] += g.power[q] * k * Math.abs(v) / d; };
      put(dx > 0 ? 0 : 3, dx); put(dy > 0 ? 6 : 9, dy); put(dz > 0 ? 12 : 15, dz);
    }
  }
  return out;
}

/** Evens out the boxes of air a little, and fills in the ones light wasn't followed from: out in the open, and inside walls and cabinets. */
function tidy({ grids, good }: Traced, f: Float32Array): Float32Array {
  for (const g of grids) {
    const step = [1, g.nx, g.nx * g.ny], many = [g.nx, g.ny, g.nz], n = g.nx * g.ny * g.nz;
    /** Each box as the average of itself, if it counts for anything, and those next to it. */
    const mix = (ok: Uint8Array, self: number, which: (c: number) => boolean): number[] => {
      const was = f.slice(g.from * 18, (g.from + n) * 18), done: number[] = [];
      for (let c = 0; c < n; c++) {
        if (!which(c)) continue;
        const o = (g.from + c) * 18, p = [c % g.nx, Math.floor(c / g.nx) % g.ny, Math.floor(c / step[2])];
        let all = self;
        for (let q = 0; q < 18; q++) f[o + q] = was[c * 18 + q] * self;
        for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
          const d = c + s * step[a];
          if (p[a] + s < 0 || p[a] + s >= many[a] || !ok[d]) continue;
          all++;
          for (let q = 0; q < 18; q++) f[o + q] += was[d * 18 + q];
        }
        if (all) { for (let q = 0; q < 18; q++) f[o + q] /= all; done.push(c); }
      }
      return done;
    };
    const ok = good.slice(g.from, g.from + n);
    for (let i = 0; i < 2; i++) mix(ok, 4, (c) => !!ok[c]);
    for (let i = 0; i < 4; i++) for (const c of mix(ok, 0, (q) => !ok[q])) ok[c] = 1;
    // What was filled in is in steps, so even that out too.
    for (let i = 0; i < 2; i++) mix(ok, 1, (c) => !good[g.from + c] && !!ok[c]);
  }
  return f;
}

/** The light on a surface, from the box of air it is in. `n` is the way it faces. */
export function lightOn(t: Traced, f: Float32Array, at: V3, n: V3): V3 | undefined {
  const g = t.grids.find((q) => at[0] >= q.x0 && at[0] <= q.x1 && at[2] >= q.z0 && at[2] <= q.z1);
  if (!g) return undefined;
  const cl = (v: number, m: number) => Math.min(m - 1, Math.max(0, Math.floor(v))), c = g.from + (cl((at[2] - g.z0) / g.sz, g.nz) * g.ny + cl(at[1] / g.sy, g.ny)) * g.nx + cl((at[0] - g.x0) / g.sx, g.nx), out: V3 = [0, 0, 0];
  n.forEach((v, a) => { for (let q = 0; q < 3; q++) out[q] += v * v * f[c * 18 + a * 6 + (v > 0 ? 0 : 3) + q]; });
  return out;
}

const F = new Float32Array(1), U = new Uint32Array(F.buffer);
/** A number in half the space, the way graphics cards keep them. */
export function half(v: number): number {
  F[0] = Math.min(65000, Math.max(0, v));
  const x = U[0], e = (x >> 23) - 112;
  return e <= 0 ? (e < -10 ? 0 : (((x & 0x7fffff) | 0x800000) >> (14 - e))) : (e << 10) | ((x & 0x7fffff) >> 13);
}

/** All of it as one stack of pictures: the six sides of each part of the room, one after another. */
export function pack(grids: Grid[], f: Float32Array): { w: number; h: number; d: number; data: Uint16Array } {
  const w = Math.max(...grids.map((g) => g.nx)), h = Math.max(...grids.map((g) => g.ny)), d = grids.reduce((n, g) => n + g.nz * 6, 0), data = new Uint16Array(w * h * d * 4);
  packInto(grids, f, data, w, h, 0);
  return { w, h, d, data };
}

/** The same, into a bigger stack that other rooms share, starting at picture `from`. */
export function packInto(grids: Grid[], f: Float32Array, data: Uint16Array, w: number, h: number, from: number) {
  const one = half(1);
  for (const g of grids) {
    for (let s = 0; s < 6; s++) for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const o = (((from + s * g.nz + k) * h + j) * w + i) * 4, c = (g.from + (k * g.ny + j) * g.nx + i) * 18 + s * 3;
      for (let q = 0; q < 3; q++) data[o + q] = half(f[c + q]);
      data[o + 3] = one;
    }
    from += g.nz * 6;
  }
}
