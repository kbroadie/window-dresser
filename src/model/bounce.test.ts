import { describe, expect, it } from 'vitest';
import { defaultHouse, ROOFS } from '../data/house';
import { lightAtSpot, planNow, powerOf, sees, solve, sunPatches, type Finish, type Light, type Shell } from './bounce';
import { roomAt } from './structure';

const house = defaultHouse(), roofs = [ROOFS.house, ROOFS.porch, ...ROOFS.garage];
const shell = (open: number): Shell => ({ house, roofs, skylights: [], open: () => open });
const pale: Finish[] = house.rooms.map(() => ({ wall: [0.75, 0.75, 0.75], floor: [0.4, 0.4, 0.4], ceiling: [0.8, 0.8, 0.8] }));
const day: Light = { out: [18, 18, 18], lamps: [], soft: [] };
const open = planNow(shell(1)), shut = planNow(shell(0));

describe('light in the house', () => {
  it('is far dimmer than outside and brightest by the glass', () => {
    const f = solve(open, pale, day), at = (x: number, y: number) => lightAtSpot(open, f, x, y)![1];
    expect(lightAtSpot(open, f, 100, 600)).toBeUndefined();
    const glass = at(200, 335), deep = at(200, 200);
    expect(glass).toBeLessThan(7);
    expect(glass).toBeGreaterThan(deep * 1.5);
    expect(deep).toBeGreaterThan(0.05);
  });

  it('gets into the hall only through open doors', () => {
    const a = lightAtSpot(open, solve(open, pale, day), 350, 160)!, b = lightAtSpot(shut, solve(shut, pale, day), 350, 160)!;
    expect(b[1]).toBeLessThan(a[1]);
  });

  it('comes from the side the windows are on', () => {
    const f = solve(open, pale, day), i = Math.floor((200 - open.box.x0) / open.size), j = Math.floor((290 - open.box.y0) / open.size);
    expect(f.way[(j * open.nx + i) * 6 + 4]).toBeGreaterThan(0.1);
  });

  it('knows which rooms run together', () => {
    const z = (id: string) => open.zones[house.rooms.findIndex((r) => r.id === id)];
    expect(z('living')).toBe(z('entry'));
    expect(z('bedroom-2')).not.toBe(z('bedroom-3'));
  });

  it('takes the color of the walls', () => {
    const red = house.rooms.map((): Finish => ({ wall: [0.75, 0.2, 0.2], floor: [0.4, 0.4, 0.4], ceiling: [0.8, 0.8, 0.8] })), [r, g] = lightAtSpot(open, solve(open, red, day), 200, 200)!;
    expect(r).toBeGreaterThan(g * 1.15);
  });

  it('adds what bounces from a lamp, and nothing through a wall', () => {
    const lamp = { x: 72, y: 92, z: 90, power: [powerOf(1600), powerOf(1600), powerOf(1600)] as [number, number, number] }, dark: Light = { out: [0, 0, 0], lamps: [lamp], soft: [] };
    const f = solve(shut, pale, dark);
    expect(lightAtSpot(shut, f, 72, 60)![1]).toBeGreaterThan(0.02);
    expect(lightAtSpot(shut, f, 228, 60)![1]).toBeLessThan(0.002);
    expect(sees(shut, 72, 92, 228, 92)).toBe(0);
  });

  it('follows the sun in through the back windows', () => {
    const low = { x: 0, y: -Math.cos(0.5), z: Math.sin(0.5) }, spots = sunPatches(open, low, [80, 76, 66]);
    expect(spots.length).toBeGreaterThan(2);
    for (const s of spots) expect(roomAt(house.rooms, s.x, s.y)?.sky).toBeFalsy();
    // Nothing comes in from the north.
    expect(sunPatches(open, { x: 0, y: Math.cos(1.2), z: Math.sin(1.2) }, [80, 76, 66]).filter((s) => s.y > 200 && s.x < 400).length).toBe(0);
    expect(sunPatches(open, { x: 0, y: -1, z: 0 }, [80, 76, 66])).toEqual([]);
  });
});
