import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { makeLookup } from '../model/budget';
import { roomRuns } from '../model/roomDrawing';
import { houseDxf, joined, planDxf } from './dxf';

const p = withRemodel(defaultProject()), lookup = makeLookup(p.catalog);
interface Entity { type: string; layer: string; at: [number, number, number][]; text?: string }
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
      if (code >= 10 && code < 40) { const k = code % 10, axis = Math.floor(code / 10) - 1; (now.at[k] ??= [0, 0, 0])[axis] = Number(v); expect(Number.isFinite(Number(v))).toBe(true); }
    }
  });
  return { out, layers };
}

describe('the 3D house for design programs', () => {
  const { out, layers } = read(houseDxf(p, lookup));
  it('is plain DXF, with every layer listed', () => {
    expect(new Set(out.map((e) => e.type))).toEqual(new Set(['3DFACE']));
    for (const e of out) expect(layers).toContain(e.layer);
    for (const l of ['WALLS', 'FLOORS', 'CEILINGS', 'ROOF', 'DOORS', 'WINDOWS', 'CABINETS', 'APPLIANCES', 'PLUMBING', 'ELECTRICAL']) expect(layers).toContain(l);
  });
  it('is one unit to the inch, from the corner of the house', () => {
    const walls = out.filter((e) => e.layer === 'WALLS').flatMap((e) => e.at), x = walls.map((q) => q[0]), y = walls.map((q) => q[1]);
    expect(Math.min(...x)).toBeCloseTo(0, 3); expect(Math.min(...y)).toBeCloseTo(0, 3);
    // The front wall's wing sticks out past the house, so the plan starts there: from it to the far side of the garage, and from the back wall to the front.
    expect(Math.max(...x)).toBeCloseTo(966.5, 1); expect(Math.max(...y)).toBeCloseTo(352, 1);
  });
  it('has flat faces only, with no slivers of nothing', () => {
    for (const { at: [a, b, c, e] } of out) {
      const u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => c[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n);
      expect(len).toBeGreaterThan(0);
      expect(Math.abs([0, 1, 2].reduce((s, i) => s + (e[i] - a[i]) * n[i], 0) / len)).toBeLessThan(0.05);
    }
  });
  it('joins the pieces of a plain wall into one', () => {
    const c = roomRuns(p, p.rooms.find((r) => r.id === 'garage')!).find((r) => !r.flat && r.side === '-')!;
    expect(c.strips.length).toBeGreaterThan(5);
    expect(joined(c.strips).length).toBe(1);
  });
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
