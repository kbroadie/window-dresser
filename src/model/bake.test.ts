import { describe, expect, it } from 'vitest';
import { half, lightOn, pack, solve, traceNow, type Lit, type Portal, type Scene, type V3 } from './bake';

const S = 96;
/** Four corners, with their front the way you turn around them. */
const quad = (a: V3, b: V3, c: V3, d: V3) => [...a, ...b, ...c, ...a, ...c, ...d];
/** A room 96 in. each way, facing in: floor, ceiling, then the walls at low and high x and at low and high z. The last has a window in the middle. */
const W0 = 24, W1 = 72;
const FLOOR = quad([0, 0, 0], [0, 0, S], [S, 0, S], [S, 0, 0]), CEILING = quad([0, S, 0], [S, S, 0], [S, S, S], [0, S, S]), LOW_X = quad([0, 0, 0], [0, S, 0], [0, S, S], [0, 0, S]), HIGH_X = quad([S, 0, 0], [S, 0, S], [S, S, S], [S, S, 0]), LOW_Z = quad([0, 0, 0], [S, 0, 0], [S, S, 0], [0, S, 0]);
const wall = (x0: number, x1: number, y0: number, y1: number) => quad([x0, y0, S], [x0, y1, S], [x1, y1, S], [x1, y0, S]);
const HIGH_Z = [...wall(0, S, 0, W0), ...wall(0, S, W1, S), ...wall(0, W0, W0, W1), ...wall(W1, S, W0, W1)];
const parts = [FLOOR, CEILING, LOW_X, HIGH_X, LOW_Z, HIGH_Z], tris = Float32Array.from(parts.flat()), paint = Uint16Array.from(parts.flatMap((p, i) => Array(p.length / 9).fill(i)));
const portals: Portal[] = [{ at: [W0, W0, S], u: [W1 - W0, 0, 0], v: [0, W1 - W0, 0], glass: 1, milky: false }];
const nx = 60, map = { x0: -12, z0: -12, size: 2, nx, nz: nx, room: Int16Array.from({ length: nx * nx }, (_, i) => { const x = -11 + (i % nx) * 2, z = -11 + Math.floor(i / nx) * 2; return x > 0 && x < S && z > 0 && z < S ? 0 : -1; }) };
const scene: Scene = { tris, paint, blocks: [{ x0: 0, x1: S, z0: 0, z1: S, top: S }], portals, map, room: 0, far: { x0: 0, z0: 0, size: 8, nx: 1 }, cell: 12, rays: 256 };
const room = traceNow(scene), dark: V3 = [0, 0, 0], PI = Math.PI;
const lit = (color: number | V3[], more: Partial<Lit>): Lit => ({ paints: Float32Array.from(typeof color === 'number' ? Array(18).fill(color) : color.flat()), top: dark, low: dark, ground: dark, out: dark, far: new Float32Array(3), sun: { toward: [0, 1, 0], light: dark }, lamps: [], ...more });
const all: Partial<Lit> = { top: [1, 1, 1], low: [1, 1, 1], ground: [PI, PI, PI], out: [PI, PI, PI] };

describe('light in a room', () => {
  it('is as bright as outside when nothing soaks any up', () => {
    const f = solve(room, lit(1, all), 400);
    for (const [at, n] of [[[48, 3, 48], [0, 1, 0]], [[3, 50, 20], [1, 0, 0]], [[48, 93, 80], [0, -1, 0]]] as [V3, V3][]) expect(lightOn(room, f, at, n)![1] / PI).toBeCloseTo(1, 1);
  });

  it('gets as much from a window as the window takes up', () => {
    const f = solve(room, lit(0, all)), g = lightOn(room, f, [42, 42, 6], [0, 0, 1])![1];
    // Added up by hand, from the middle of that box of air.
    let want = 0;
    for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) { const x = W0 + i + 0.5 - 42, y = W0 + j + 0.5 - 42, z = S - 6, d2 = x * x + y * y + z * z; want += (z * z) / (d2 * d2); }
    expect(g).toBeGreaterThan(want * 0.93);
    expect(g).toBeLessThan(want * 1.07);
    expect(lightOn(room, f, [42, 42, 90], [0, 0, -1])![1]).toBeLessThan(0.05);
  });

  it('carries color from one thing to the next', () => {
    const red: V3[] = [[0.5, 0.05, 0.05], ...Array(5).fill([0.8, 0.8, 0.8])], f = solve(room, lit(red, { sun: { toward: [0, 0.6, 0.8], light: [90, 90, 90] } })), low = lightOn(room, f, [3, 8, 60], [1, 0, 0])!, up = lightOn(room, f, [48, 93, 40], [0, -1, 0])!;
    // The sun comes in and lands on the red floor.
    expect(low[0]).toBeGreaterThan(low[1] * 1.4);
    expect(up[0]).toBeGreaterThan(up[1] * 1.4);
    expect(solve(room, lit(red, {})).every((v) => v === 0)).toBe(true);
  });

  it('counts a lamp once it has bounced, or right away when nothing else draws it', () => {
    const lamp = { at: [48, 80, 48] as V3, light: [1000, 1000, 1000] as V3 }, on = (drawn: boolean) => lightOn(room, solve(room, lit(0.5, { lamps: [{ ...lamp, drawn }] })), [48, 3, 48], [0, 1, 0])![1];
    const bounced = on(true), both = on(false);
    expect(bounced).toBeGreaterThan(0.01);
    // That box of air is 74 in. below the lamp.
    expect(both - bounced).toBeGreaterThan((1000 / 74 ** 2) * 0.8);
    expect(both - bounced).toBeLessThan((1000 / 74 ** 2) * 1.1);
  });

  it('packs into a stack of pictures', () => {
    const p = pack(room.grids, new Float32Array(room.cells * 18).fill(0.5));
    expect([p.w, p.h, p.d, p.data.length]).toEqual([8, 8, 48, 8 * 8 * 48 * 4]);
    expect([half(1), half(0.5), half(2), half(0), p.data[0]]).toEqual([0x3c00, 0x3800, 0x4000, 0, 0x3800]);
  });
});
