import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { makeLookup } from '../model/lookup';
import { roomRuns } from '../model/roomDrawing';
import { cellsArea, floorPieces, floorsOf, joined } from '../model/structure';
import { houseDxf, planDxf } from './dxf';

const p = defaultProject('now'), lookup = makeLookup(p.catalog);
interface Entity { type: string; layer: string; at: [number, number, number][]; text?: string; flag?: number; counts?: number[] }
/** Reads a file back in pairs of lines, the way a design program does. */
function read(dxf: string) {
  const lines = dxf.split('\r\n');
  expect(lines.pop()).toBe('');
  expect(lines.length % 2).toBe(0);
  const pairs = Array.from({ length: lines.length / 2 }, (_, i) => [Number(lines[i * 2]), lines[i * 2 + 1]] as const), out: Entity[] = [], layers: string[] = [];
  let section = '', table = '', now: Entity | undefined;
  pairs.forEach(([code, v], i) => {
    if (code === 2 && pairs[i - 1][1] === 'SECTION') section = v;
    if (code === 2 && pairs[i - 1][1] === 'TABLE') table = v;
    if (section === 'TABLES' && table === 'LAYER' && code === 2 && pairs[i - 1][1] === 'LAYER') layers.push(v);
    if (section !== 'ENTITIES') return;
    if (code === 0) { now = v === 'ENDSEC' || v === 'EOF' ? undefined : { type: v, layer: '', at: [] }; if (now) out.push(now); } else if (now) {
      if (code === 8) now.layer = v;
      if (code === 1) now.text = v;
      if (code === 70) now.flag = Number(v);
      if (code >= 71 && code <= 74) (now.counts ??= []).push(Number(v));
      if (code >= 10 && code < 40) { const k = code % 10, axis = Math.floor(code / 10) - 1; (now.at[k] ??= [0, 0, 0])[axis] = Number(v); expect(Number.isFinite(Number(v))).toBe(true); }
    }
  });
  return { out, layers };
}

describe('the 3D house for design programs', () => {
  const { out, layers } = read(houseDxf(p, lookup));
  it('is plain DXF, with every layer listed', () => {
    expect(new Set(out.map((e) => e.type))).toEqual(new Set(['3DFACE', 'POLYLINE', 'VERTEX', 'SEQEND']));
    for (const e of out) expect(layers).toContain(e.layer);
    for (const l of ['WALLS', 'FLOORS', 'CEILINGS', 'ROOF', 'DOORS', 'WINDOWS', 'APPLIANCES', 'PLUMBING', 'ELECTRICAL']) expect(layers).toContain(l);
  });
  it('is one unit to the inch, from the corner of the house', () => {
    const walls = out.filter((e) => e.layer === 'WALLS').flatMap((e) => e.at), x = walls.map((q) => q[0]), y = walls.map((q) => q[1]);
    expect(Math.min(...x)).toBeCloseTo(0, 3); expect(Math.min(...y)).toBeCloseTo(0, 3);
    // The front wall's wing sticks out past the house, so the plan starts there: from it to the far side of the garage, and from the back wall to the front.
    expect(Math.max(...x)).toBeCloseTo(966.5, 1); expect(Math.max(...y)).toBeCloseTo(352, 1);
  });
  it('has flat faces only, with no slivers of nothing', () => {
    for (const { at: [a, b, c, e] } of out.filter((q) => q.type === '3DFACE')) {
      const u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => c[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n);
      expect(len).toBeGreaterThan(0);
      expect(Math.abs([0, 1, 2].reduce((s, i) => s + (e[i] - a[i]) * n[i], 0) / len)).toBeLessThan(0.05);
    }
  });
  it('has each floor as one flat thing: the house, the patio with the laundry, the garage and its storage room', () => {
    const floors = floorsOf(p.rooms), heads = out.flatMap((e, i) => (e.type === 'POLYLINE' && e.layer === 'FLOORS' ? [i] : []));
    expect(floors.map((f) => f.id).sort()).toEqual(['garage', 'house', 'patio', 'storage']);
    expect(heads).toHaveLength(floors.length);
    expect(out.some((e) => e.type === '3DFACE' && e.layer === 'FLOORS')).toBe(false);
    heads.forEach((start, n) => {
      const head = out[start], body = out.slice(start + 1, out.findIndex((e, i) => i > start && e.type === 'SEQEND'));
      const corners = body.filter((e) => e.flag === 192).map((e) => e.at[0]), faces = body.filter((e) => e.flag === 128).map((e) => e.counts!);
      expect([head.flag, head.counts]).toEqual([64, [corners.length, faces.length]]);
      expect(corners.every((q) => q[2] === 0)).toBe(true);
      // Every triangle faces up, and together they are a little more than what is laid, since they run under the walls.
      const areas = faces.map((f) => { const [a, b, c] = f.map((i) => corners[Math.abs(i) - 1]); return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; });
      expect(Math.min(...areas)).toBeGreaterThan(0);
      const whole = areas.reduce((a, b) => a + b), laid = cellsArea(floors[n].rooms.flatMap((r) => floorPieces(p, r)));
      expect(whole).toBeGreaterThan(laid - 1); expect(whole).toBeLessThan(laid * 1.12);
      // It is all in one piece: each triangle after the first shares a side, and that side is hidden, so nothing is drawn across the floor.
      expect(faces).toHaveLength(corners.length - 2);
      const sides = new Map<string, number>();
      for (const f of faces) f.forEach((i, k) => { const j = Math.abs(f[(k + 1) % 3]), key = [Math.abs(i), j].sort((a, b) => a - b).join(); sides.set(key, (sides.get(key) ?? 0) + (i > 0 ? 10 : 1)); });
      expect([...sides.values()].sort((a, b) => b - a)).toEqual([...corners.map(() => 10), ...corners.slice(3).map(() => 2)]);
    });
  });
  it('joins the pieces of a plain wall into one', () => {
    const c = roomRuns(p, p.rooms.find((r) => r.id === 'garage')!).find((r) => !r.flat && r.side === '-')!;
    expect(c.strips.length).toBeGreaterThan(5);
    expect(joined(c.strips).length).toBe(1);
  });
});

it('leaves out of the stripped house what was taken out of it, and draws its range and the pull-out beside it', () => {
  const bare = defaultProject(), { out } = read(houseDxf(bare, makeLookup(bare.catalog))), on = (l: string) => out.filter((e) => e.layer === l).length;
  expect(on('CABINETS')).toBeGreaterThan(0); expect(on('APPLIANCES')).toBeGreaterThan(0);
  for (const l of ['ELECTRICAL', 'WALLS', 'FLOORS', 'CEILINGS', 'ROOF', 'DOORS', 'WINDOWS']) expect(on(l), l).toBeGreaterThan(0);
});

it('draws a counter as far as it hangs over, in both files', () => {
  const q = defaultProject('now');
  q.things.find((t) => t.id === 'base-2')!.over = { left: 0, right: 0, front: 13, back: 0 };
  const spots = (dxf: string) => new Set(read(dxf).out.flatMap((e) => e.at.filter(Boolean).map((v) => Math.round(v[0] * 100) / 100))), added = (make: typeof houseDxf) => { const was = spots(make(p, lookup)); return [...spots(make(q, lookup))].filter((x) => !was.has(x)); };
  // The cabinet's front is 24 in. from the wall, and the counter's 13 in. past that.
  const front = added(houseDxf);
  expect(front).toHaveLength(1);
  expect(added(planDxf)).toEqual(front);
});
it('says in both files that a unit is an inch', () => {
  for (const dxf of [houseDxf(p, lookup), planDxf(p, lookup)]) {
    const header = dxf.slice(0, dxf.indexOf('ENDSEC'));
    expect(header).toContain('9\r\n$INSUNITS\r\n70\r\n1\r\n'); expect(header).toContain('9\r\n$MEASUREMENT\r\n70\r\n0\r\n');
  }
});

describe('the floor plan to trace', () => {
  const { out, layers } = read(planDxf(p, lookup));
  it('lies flat and names every room', () => {
    expect(out.every((e) => e.at.every((q) => q[2] === 0))).toBe(true);
    for (const r of p.rooms) if (r.shape.length) expect(out.some((e) => e.text === r.name.toUpperCase()), r.name).toBe(true);
    for (const e of out) expect(layers).toContain(e.layer);
  });
  it('is the right way round, with the living room at the bottom left', () => {
    const at = (name: string) => out.find((e) => e.text === name)!.at[0], living = at('LIVING ROOM'), family = at('FAMILY ROOM'), bedroom = at('PRIMARY BEDROOM');
    expect(living[0]).toBeLessThan(family[0]); expect(bedroom[1]).toBeGreaterThan(family[1]);
  });
  it('writes only plain letters', () => {
    const named = { ...p, rooms: p.rooms.map((r) => (r.id === 'kitchen' ? { ...r, name: 'Café\nkitchen' } : r)) };
    const dxf = planDxf(named, lookup);
    expect(dxf).toContain('CAF\\U+00C9 KITCHEN');
    expect(/^[\x20-\x7e\r\n]*$/.test(dxf)).toBe(true);
  });
});
