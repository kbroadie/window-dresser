import { ShapeUtils, Vector2 } from 'three';
import { ROOFS } from '../data/house';
import { RAISED_BAR } from '../model/categories';
import { ceilingSpots, eighths, isBuiltIn, roomBox } from '../model/roomDrawing';
import { cellsArea, ceilingCells, faces, floorCells, floorPieces, floorsOf, isFlat, joined, middleOf, openingTop, outlineOf, OUTSIDE, roofAt, slabSides, wallBox, wallEnds, wallLine, type Box, type Face, type Slab } from '../model/structure';
import { alongOf, corners, COUNTER, counterOf, elevOf, frontOf, hasCounter, overhangOf, shapeOf, skylights, thingSize, tierGap } from '../model/things';
import type { House, Lookup, Opening, Pt, Shape, Thing, Wall } from '../model/types';

/**
 * The house as DXF, which 2020 Design, AutoCAD, SketchUp, Chief Architect and most other design programs open.
 * It is written as DXF R12, the oldest version still read everywhere. One unit is always one inch. That version has no place to say so, but the newer setting for it is written too, for the programs that look for it and the rest pass over.
 * Each kind of thing is on a layer of its own, to turn off what isn't needed. Plan y runs down the page and DXF y runs up it, so y is turned over.
 */

type P3 = [number, number, number];
/** Layers and their color numbers in AutoCAD's list. */
const LAYERS = {
  WALLS: 7, FLOORS: 9, CEILINGS: 254, ROOF: 8, DOORS: 32, WINDOWS: 140, GLASS: 4, 'HIGH-WINDOWS': 150,
  CABINETS: 40, APPLIANCES: 170, PLUMBING: 5, ELECTRICAL: 1, 'LIGHTS-AND-AIR': 2, 'ROOM-NAMES': 3, DIMENSIONS: 6, NOTES: 7,
} as const;
type Layer = keyof typeof LAYERS;

const PLUMBED = new Set<Shape>(['toilet', 'vanity', 'tub', 'tubDoor', 'trim', 'faucet', 'sink']), MACHINES = new Set<Shape>(['fridge', 'range', 'hood', 'microwave', 'dishwasher', 'washer', 'dryer']);
const layerOf = (t: Thing): Layer => { const s = shapeOf(t); return PLUMBED.has(s) ? 'PLUMBING' : MACHINES.has(s) ? 'APPLIANCES' : s === 'switch' || s === 'outlet' ? 'ELECTRICAL' : ['cabinetBase', 'cabinetUpper', 'cabinetTall', 'ledge', 'hangingShelf', 'wallShelf'].includes(s) ? 'CABINETS' : 'LIGHTS-AND-AIR'; };

/** Built-ins that are drawn as a block of their own size. The rest are panels, mirrors and rails, or a hole that is already in the ceiling. */
const blocks = (h: House, lookup: Lookup) => h.things.filter((t) => isBuiltIn(t) && !lookup(t.optionId)?.isNone && !['surround', 'skylight', 'mirror', 'towelBar', 'paperHolder', 'trim', 'tubDoor'].includes(shapeOf(t)));

const num = (n: number) => { const s = (Math.round(n * 10000) / 10000).toString(); return s === '-0' ? '0' : s; };
/** Anything past plain letters is written the way DXF spells it. */
const plain = (s: string) => s.replace(/×/g, 'x').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

/** Collects what is drawn, then writes the file. */
class Dxf {
  private body: string[] = [];
  private used = new Set<Layer>();
  private lo: P3 = [Infinity, Infinity, Infinity];
  private hi: P3 = [-Infinity, -Infinity, -Infinity];
  /** The plan's left and bottom edges become 0, 0. */
  constructor(private x0: number, private y1: number) {}

  private at([x, y, z]: P3): P3 {
    const p: P3 = [x - this.x0, this.y1 - y, z];
    p.forEach((v, i) => { this.lo[i] = Math.min(this.lo[i], v); this.hi[i] = Math.max(this.hi[i], v); });
    return p;
  }
  private put(type: string, layer: Layer, ...codes: (string | number)[]) {
    this.used.add(layer);
    this.body.push('0', type, '8', layer);
    for (const c of codes) this.body.push(typeof c === 'number' ? num(c) : c);
  }
  private static points = (ps: P3[]) => ps.flatMap((p, i) => [`${10 + i}`, p[0], `${20 + i}`, p[1], `${30 + i}`, p[2]]);

  /** Three or four corners, all in one plane, anticlockwise from the side you see. */
  face(layer: Layer, ...ps: P3[]) {
    const flat = ps.filter((p, i) => { const q = ps[(i + 1) % ps.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.01; }).map((p) => this.at(p));
    if (flat.length < 3) return;
    // A triangle gives its last corner twice.
    this.put('3DFACE', layer, ...Dxf.points(flat.length === 3 ? [...flat, flat[2]] : flat));
  }
  /** The ground some boxes cover, as one flat thing to pick. Its corners are listed once and only its outside edges are drawn. */
  plane(layer: Layer, boxes: Box[], z: number) {
    const corners: P3[] = [], faces: number[][] = [], doubled = (ps: Pt[]) => ps.reduce((s, [x, y], i) => { const [u, v] = ps[(i + 1) % ps.length]; return s + x * v - u * y; }, 0);
    // A loop the other way around is a gap, which is left filled in.
    for (const loop of outlineOf(boxes).filter((l) => doubled(l) < 0)) {
      const at = corners.length, real = (a: number, b: number) => [1, loop.length - 1].includes(Math.abs(a - b));
      for (const t of ShapeUtils.triangulateShape(loop.map(([x, y]) => new Vector2(x, y)), [])) {
        // Plan y runs down, so what runs clockwise by its numbers there faces up in the file.
        const ring = doubled(t.map((i) => loop[i])) < 0 ? t : [...t].reverse();
        faces.push(ring.map((i, k) => (real(i, ring[(k + 1) % 3]) ? 1 : -1) * (at + i + 1)));
      }
      corners.push(...loop.map(([x, y]): P3 => [x, y, z]));
    }
    if (!faces.length) return;
    this.put('POLYLINE', layer, '66', '1', '10', 0, '20', 0, '30', 0, '70', '64', '71', corners.length, '72', faces.length);
    for (const c of corners) this.put('VERTEX', layer, ...Dxf.points([this.at(c)]), '70', '192');
    for (const f of faces) this.put('VERTEX', layer, '10', 0, '20', 0, '30', 0, '70', '128', ...f.flatMap((n, i) => [`${71 + i}`, n]));
    this.put('SEQEND', layer);
  }
  /** A solid standing on a four-sided footprint, with a bottom and top that can slope. Corners go clockwise on the plan. */
  block(layer: Layer, foot: Pt[], bottom: number[], top: number[]) {
    const area = foot.reduce((s, [x, y], i) => { const [u, v] = foot[(i + 1) % 4]; return s + x * v - u * y; }, 0);
    const order = area > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3], lo = order.map((i): P3 => [...foot[i], bottom[i]]), hi = order.map((i): P3 => [...foot[i], top[i]]);
    this.face(layer, ...hi); this.face(layer, lo[3], lo[2], lo[1], lo[0]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(layer, lo[i], lo[j], hi[j], hi[i]); }
  }
  line(layer: Layer, a: Pt, b: Pt) { if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) this.put('LINE', layer, ...Dxf.points([this.at([...a, 0]), this.at([...b, 0])])); }
  circle(layer: Layer, c: Pt, r: number) { this.put('CIRCLE', layer, ...Dxf.points([this.at([...c, 0])]), '40', r); }
  /** Part of a circle from one point round to another, the short way. */
  arc(layer: Layer, c: Pt, from: Pt, to: Pt) {
    const deg = (p: Pt) => ((Math.atan2(c[1] - p[1], p[0] - c[0]) * 180) / Math.PI + 360) % 360, a = deg(from), b = deg(to), short = (b - a + 360) % 360 <= 180;
    this.put('ARC', layer, ...Dxf.points([this.at([...c, 0])]), '40', Math.hypot(from[0] - c[0], from[1] - c[1]), '50', short ? a : b, '51', short ? b : a);
  }
  /** Writing with its middle at a spot. */
  text(layer: Layer, [x, y]: Pt, high: number, words: string, turn = 0) {
    const p = this.at([x, y, 0]);
    this.put('TEXT', layer, ...Dxf.points([p]), '40', high, '1', plain(words), '50', turn, '72', '1', '73', '2', '11', p[0], '21', p[1], '31', 0);
  }

  toString(): string {
    const v = (name: string, ...codes: (string | number)[]) => ['9', name, ...codes.map((c) => (typeof c === 'number' ? num(c) : c))], layers = [...this.used];
    return [
      '999', 'One drawing unit is one inch.',
      // Architectural units, which are always inches. INSUNITS 1 is inches and MEASUREMENT 0 is not metric.
      '0', 'SECTION', '2', 'HEADER', ...v('$ACADVER', '1', 'AC1009'), ...v('$INSBASE', '10', 0, '20', 0, '30', 0), ...v('$EXTMIN', '10', this.lo[0], '20', this.lo[1], '30', this.lo[2]), ...v('$EXTMAX', '10', this.hi[0], '20', this.hi[1], '30', this.hi[2]), ...v('$LUNITS', '70', '4'), ...v('$LUPREC', '70', '4'), ...v('$INSUNITS', '70', '1'), ...v('$MEASUREMENT', '70', '0'), '0', 'ENDSEC',
      '0', 'SECTION', '2', 'TABLES',
      '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0', '0', 'ENDTAB',
      '0', 'TABLE', '2', 'LAYER', '70', `${layers.length + 1}`, '0', 'LAYER', '2', '0', '70', '0', '62', '7', '6', 'CONTINUOUS', ...layers.flatMap((l) => ['0', 'LAYER', '2', l, '70', '0', '62', `${LAYERS[l]}`, '6', 'CONTINUOUS']), '0', 'ENDTAB',
      '0', 'TABLE', '2', 'STYLE', '70', '1', '0', 'STYLE', '2', 'STANDARD', '70', '0', '40', '0', '41', '1', '50', '0', '71', '0', '42', '4', '3', 'txt', '4', '', '0', 'ENDTAB',
      '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...this.body, '0', 'ENDSEC', '0', 'EOF', '',
    ].join('\r\n');
  }
}

const boundsOf = (h: House): Box => { const b = h.walls.map((w) => wallBox(w, h.walls)); return { x0: Math.min(...b.map((q) => q.x0)), x1: Math.max(...b.map((q) => q.x1)), y0: Math.min(...b.map((q) => q.y0)), y1: Math.max(...b.map((q) => q.y1)) }; };

/* ---------- The house in 3D ---------- */

/** Walls with their doors and windows cut out, floors, ceilings, the roof, and what is built in, as surfaces at their real size. Furniture is left out. */
export function houseDxf(h: House, lookup: Lookup): string {
  const b = boundsOf(h), d = new Dxf(b.x0, b.y1), holes = skylights(h, lookup);

  // Both sides of every wall.
  for (const f of faces(h)) {
    const flat = isFlat(f.wall), at = (c: number, z: number): P3 => (flat ? [c, f.at, z] : [f.at, c, z]), left = flat === (f.side === '+');
    for (const q of joined(f.strips)) { const p = [at(q.c0, q.b0), at(q.c1, q.b1), at(q.c1, q.t1), at(q.c0, q.t0)]; d.face('WALLS', ...(left ? p : p.reverse())); }
  }
  for (const e of wallEnds(h)) {
    const flat = isFlat(e.wall), at = (n: number, z: number): P3 => (flat ? [e.at, n, z] : [n, e.at, z]), p = [at(e.n0, e.bottom), at(e.n1, e.bottom), at(e.n1, e.t1), at(e.n0, e.t0)];
    d.face('WALLS', ...(flat === (e.dir < 0) ? p : p.reverse()));
  }
  for (const w of h.walls) {
    const q = wallBox(w, h.walls), top = (x: number) => w.h ?? roofAt(h.roof, x), cuts = [q.x0, ...(w.h === undefined && q.x0 < h.roof.x && q.x1 > h.roof.x ? [h.roof.x] : []), q.x1];
    for (let i = 0; i + 1 < cuts.length; i++) { const [x0, x1] = [cuts[i], cuts[i + 1]]; d.face('WALLS', [x0, q.y1, top(x0)], [x1, q.y1, top(x1)], [x1, q.y0, top(x1)], [x0, q.y0, top(x0)]); }
  }
  for (const o of h.openings) { const w = h.walls.find((q) => q.id === o.wall); if (w) opening3d(d, h, o, w); }

  // Each floor is one plane, under the walls between its rooms and out through each outside door. The patio stops at the walls around it.
  for (const f of floorsOf(h.rooms)) d.plane('FLOORS', f.rooms.flatMap((r) => [...(r.sky ? [] : floorCells({ ...h, walls: [] }, r)), ...floorPieces(h, r)]), 0);
  for (const r of h.rooms) {
    for (const c of ceilingCells(h, r, holes)) d.face('CEILINGS', [c.x0, c.y0, c.z0], [c.x1, c.y0, c.z1], [c.x1, c.y1, c.z1], [c.x0, c.y1, c.z0]);
  }

  // The roof, a little above the ceiling so the two surfaces stay apart.
  const under = (x: number) => roofAt(h.roof, x) + 0.4;
  const high = [ROOFS.house, ROOFS.porch].map((q): Slab => ({ ...q, low: under, thick: ROOFS.house.thick - 1 })), flat = ROOFS.garage.map((q): Slab => ({ ...q, low: () => ROOFS.garageTop + 0.4, thick: ROOFS.garageThick - 0.1 }));
  for (const q of high) roofSlab(d, h, q, [...high, ...flat], holes);
  for (const q of flat) roofSlab(d, h, q, [...high, ...flat], []);

  for (const t of blocks(h, lookup)) thing3d(d, h, t, lookup);
  return d.toString();
}

function roofSlab(d: Dxf, h: House, slab: Slab, all: Slab[], holes: Box[]) {
  for (const { corners } of slabSides(slab, h.roof.x, all, holes)) d.face('ROOF', ...corners);
  // The sides of each hole.
  const { low } = slab, top = (x: number) => low(x) + slab.thick;
  for (const q of holes.filter((l) => l.x1 > slab.x0 && l.x0 < slab.x1 && l.y1 > slab.y0 && l.y0 < slab.y1)) {
    const c = [q.x0, ...(q.x0 < h.roof.x && q.x1 > h.roof.x ? [h.roof.x] : []), q.x1];
    for (let i = 0; i + 1 < c.length; i++) { const [x0, x1] = [c[i], c[i + 1]]; d.face('ROOF', [x0, q.y1, top(x0)], [x1, q.y1, top(x1)], [x1, q.y1, low(x1)], [x0, q.y1, low(x0)]); d.face('ROOF', [x1, q.y0, top(x1)], [x0, q.y0, top(x0)], [x0, q.y0, low(x0)], [x1, q.y0, low(x1)]); }
    d.face('ROOF', [q.x1, q.y1, top(q.x1)], [q.x1, q.y0, top(q.x1)], [q.x1, q.y0, low(q.x1)], [q.x1, q.y1, low(q.x1)]); d.face('ROOF', [q.x0, q.y0, top(q.x0)], [q.x0, q.y1, top(q.x0)], [q.x0, q.y1, low(q.x0)], [q.x0, q.y0, low(q.x0)]);
  }
}

/** The sides of the hole in the wall, and the shut door or the window in it. */
function opening3d(d: Dxf, h: House, o: Opening, w: Wall) {
  const flat = isFlat(w), line = wallLine(w), t = w.t / 2, a = o.at, b = o.at + o.w, bottom = o.sill, top = (c: number) => openingTop(o, w, h.roof, c);
  const at = (c: number, n: number, z: number): P3 => (flat ? [c, line + n, z] : [line + n, c, z]), put = (...p: P3[]) => d.face('WALLS', ...(flat ? p : p.reverse()));
  put(at(a, -t, bottom), at(a, t, bottom), at(a, t, top(a)), at(a, -t, top(a))); put(at(b, t, bottom), at(b, -t, bottom), at(b, -t, top(b)), at(b, t, top(b)));
  put(at(a, -t, top(a)), at(a, t, top(a)), at(b, t, top(b)), at(b, -t, top(b)));
  if (bottom > 0) put(at(a, t, bottom), at(a, -t, bottom), at(b, -t, bottom), at(b, t, bottom));
  /** A piece standing in the opening, from c0 to c1 along it and n0 to n1 across it, up to a top that can follow the roof. */
  const piece = (layer: Layer, c0: number, c1: number, n0: number, n1: number, z0: (c: number) => number, z1: (c: number) => number) => {
    const foot: [number, number][] = [[c0, n0], [c1, n0], [c1, n1], [c0, n1]];
    d.block(layer, foot.map(([c, n]): Pt => (flat ? [c, line + n] : [line + n, c])), foot.map(([c]) => z0(c)), foot.map(([c]) => z1(c)));
  };
  const sill = () => bottom;
  if (o.kind === 'window' || o.kind === 'slider') {
    const bar = 1.5, n = 1.1, head = (c: number) => top(c) - bar, foot = () => bottom + bar;
    piece('WINDOWS', a, b, -n, n, sill, foot); piece('WINDOWS', a, b, -n, n, head, top); piece('WINDOWS', a, a + bar, -n, n, foot, head); piece('WINDOWS', b - bar, b, -n, n, foot, head);
    if (o.kind === 'slider' || o.opens === 'slide' || o.opens === 'pair') piece('WINDOWS', (a + b - bar) / 2, (a + b + bar) / 2, -n, n, foot, head);
    d.face('GLASS', at(a + bar, 0, foot()), at(b - bar, 0, foot()), at(b - bar, 0, head(b - bar)), at(a + bar, 0, head(a + bar)));
  } else if (o.kind !== 'cased') {
    const off = o.kind === 'door' ? (o.swing === '+' ? 1 : -1) * (t - 0.75) : 0, halves = o.kind === 'closet' || (o.kind === 'door' && o.opens === 'pair') ? [[a, (a + b) / 2], [(a + b) / 2, b]] : [[a, b]];
    halves.forEach(([c0, c1], i) => { const n = o.kind === 'closet' ? (i ? 0.75 : -0.75) : off; piece('DOORS', c0 + 0.125, c1 - 0.125, n - 0.69, n + 0.69, () => bottom + 0.5, (c) => top(c) - 0.15); });
  }
}

/** A block as big as the real thing, or each shelf on its own. */
function thing3d(d: Dxf, h: House, t: Thing, lookup: Lookup) {
  const option = lookup(t.optionId), s = thingSize(t, option), z = elevOf(h, t, s), f = frontOf(t.rot), a = alongOf(t.rot), layer = layerOf(t), n = t.repeat?.count ?? 1;
  const put = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number) => d.block(layer, ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const).map(([u, v]): Pt => [t.x + a.x * u + f.x * v, t.y + a.y * u + f.y * v]), [z0, z0, z0, z0], [z1, z1, z1, z1]);
  for (let i = 0; i < n; i++) {
    const u = t.repeat ? (i - (n - 1) / 2) * t.repeat.spacing : 0, [u0, u1] = [u - s.w / 2, u + s.w / 2];
    if (shapeOf(t) === 'hangingShelf') for (const up of option?.form === 'single' ? [0] : [0, tierGap(s.h)]) put(u0, u1, 0, s.d, z + up, z + up + 1.25);
    // A sink hangs down from the counter it is set in.
    else if (shapeOf(t) === 'sink') put(u0, u1, 0, s.d, z - s.h, z);
    // A counter is a block of its own, as it hangs past the cabinet.
    else if (hasCounter(t)) { const o = overhangOf(t); put(u0, u1, 0, s.d, z, z + s.h - COUNTER); put(u0 - o.left, u1 + o.right, -o.back, s.d + o.front, z + s.h - COUNTER, z + s.h); }
    else put(u0, u1, 0, s.d, z, z + s.h);
  }
  if (t.category === RAISED_BAR && t.leg) { const [u0, u1] = t.flip ? [s.w / 2 - t.leg.w, s.w / 2] : [-s.w / 2, -s.w / 2 + t.leg.w]; put(u0, u1, -t.leg.d, 0, z, z + s.h); }
}

/* ---------- The floor plan ---------- */

/** The plan in lines, to trace walls over: wall faces, doors and the way they swing, windows, what is built in, and each room's name, size and ceiling. */
export function planDxf(h: House, lookup: Lookup): string {
  const b = boundsOf(h), d = new Dxf(b.x0, b.y1);
  const foot = (f: Face) => { const out: [number, number][] = []; for (const q of [...f.strips].filter((s) => s.b0 < 1).sort((p, r) => p.c0 - r.c0)) { const last = out[out.length - 1]; if (last && q.c0 - last[1] < 0.02) last[1] = Math.max(last[1], q.c1); else out.push([q.c0, q.c1]); } return out; };
  for (const f of faces(h)) for (const [c0, c1] of foot(f)) d.line('WALLS', isFlat(f.wall) ? [c0, f.at] : [f.at, c0], isFlat(f.wall) ? [c1, f.at] : [f.at, c1]);
  for (const e of wallEnds(h)) if (e.bottom < 1) d.line('WALLS', isFlat(e.wall) ? [e.at, e.n0] : [e.n0, e.at], isFlat(e.wall) ? [e.at, e.n1] : [e.n1, e.at]);
  for (const o of h.openings) {
    const w = h.walls.find((q) => q.id === o.wall);
    if (!w) continue;
    const flat = isFlat(w), line = wallLine(w), t = w.t / 2, at = (c: number, n: number): Pt => (flat ? [c, line + n] : [line + n, c]), end = o.at + o.w;
    const high = o.sill > 72, layer: Layer = o.kind === 'window' ? (high ? 'HIGH-WINDOWS' : 'WINDOWS') : o.kind === 'slider' ? 'WINDOWS' : 'WALLS';
    for (const c of [o.at, end]) d.line(layer, at(c, -t), at(c, t));
    if (o.kind === 'window') for (const n of [-0.8, 0.8]) d.line(layer, at(o.at, n), at(end, n));
    else if (o.kind === 'slider' || o.kind === 'closet') { const m = (o.at + end) / 2, l: Layer = o.kind === 'slider' ? 'WINDOWS' : 'DOORS'; d.line(l, at(o.at, -0.8), at(m + 1, -0.8)); d.line(l, at(m - 1, 0.8), at(end, 0.8)); }
    else if (o.kind === 'garage') d.line('DOORS', at(o.at, 0), at(end, 0));
    else if (o.kind === 'door') for (const side of o.opens === 'pair' ? (['lo', 'hi'] as const) : [o.hinge ?? 'lo']) {
      const lw = o.opens === 'pair' ? o.w / 2 : o.w, lo = side !== 'hi', s = o.swing === '+' ? 1 : -1, hinge = at(lo ? o.at : end, s * t), tip = at(lo ? o.at : end, s * (t + lw)), shut = at(lo ? o.at + lw : end - lw, s * t);
      d.line('DOORS', hinge, tip); d.arc('DOORS', hinge, shut, tip);
    }
  }
  for (const t of blocks(h, lookup)) {
    const c = corners(t, lookup), l = layerOf(t);
    if (['ceilingFan', 'ceilingLight', 'heatLamp'].includes(shapeOf(t))) { const s = thingSize(t, lookup(t.optionId)); d.circle(l, [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2], s.w / 2); } else c.forEach((p, i) => d.line(l, p, c[(i + 1) % 4]));
    if (t.over && hasCounter(t)) corners(counterOf(t, thingSize(t, lookup(t.optionId))), lookup).forEach((p, i, q) => d.line(l, p, q[(i + 1) % 4]));
  }
  for (const r of h.rooms) {
    if (!r.shape.length || r.id === OUTSIDE) continue;
    const [x, y] = middleOf(h, r), q = roomBox(h, r), z = ceilingSpots(h, r).map((s) => s.z), [lo, hi] = [Math.min(...z), Math.max(...z)];
    d.text('ROOM-NAMES', [x, y - 6], 6, r.name.toUpperCase());
    d.text('ROOM-NAMES', [x, y + 3], 4, `${eighths(q.x1 - q.x0)} x ${eighths(q.y1 - q.y0)}, ${Math.round(cellsArea(floorCells(h, r)) / 144)} sq ft`);
    if (z.length) d.text('ROOM-NAMES', [x, y + 10], 4, `Ceiling ${eighths(lo)}${hi - lo > 0.1 ? ` to ${eighths(hi)}` : ''}`);
  }
  // The whole house, corner to corner.
  const dim = (p: Pt, q: Pt, words: string, turn: number) => {
    d.line('DIMENSIONS', p, q);
    for (const c of [p, q]) d.line('DIMENSIONS', [c[0] - 3, c[1] + 3], [c[0] + 3, c[1] - 3]);
    d.text('DIMENSIONS', turn ? [p[0] - 7, (p[1] + q[1]) / 2] : [(p[0] + q[0]) / 2, p[1] - 7], 6, words, turn);
  };
  dim([b.x0, b.y0 - 30], [b.x1, b.y0 - 30], eighths(b.x1 - b.x0), 0); dim([b.x0 - 30, b.y0], [b.x0 - 30, b.y1], eighths(b.y1 - b.y0), 90);
  d.text('NOTES', [(b.x0 + b.x1) / 2, b.y1 + 30], 6, 'ONE DRAWING UNIT IS ONE INCH. CHECK EVERY SIZE ON SITE.');
  return d.toString();
}

