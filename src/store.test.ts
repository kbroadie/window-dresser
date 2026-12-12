import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
let useStore: typeof import('./store').useStore;
beforeAll(async () => { ({ useStore } = await import('./store')); });

describe('two houses', () => {
  it('starts stripped, and for looking around', () => {
    const s = useStore.getState();
    expect(s.house).toBe('stripped'); expect(s.mode).toBe('view');
    expect(s.project.things.map((t) => t.category)).toEqual(['Tub', 'Tub', 'Skylight', 'Vent hole']);
  });

  it('keeps the changes and the undo of each', () => {
    const s = useStore.getState(), count = () => useStore.getState().project.things.length;
    s.edit((p) => { p.things = []; });
    expect(count()).toBe(0);
    s.setHouse('now');
    expect(count()).toBeGreaterThan(50); expect(useStore.getState().past).toHaveLength(0);
    s.setHouse('stripped');
    expect(count()).toBe(0);
    s.undo();
    expect(count()).toBe(4);
  });

  it('shows a house with no lamps at noon after dark, and one with lamps at the time it is', () => {
    const s = useStore.getState();
    s.setHouse('now');
    useStore.setState({ sun: '2026-12-11T21:00', live: true });
    s.setHouse('stripped');
    expect([useStore.getState().sun, useStore.getState().live]).toEqual(['2026-12-11T12:00', false]);
    useStore.setState({ sun: '2026-12-11T21:00', live: true });
    s.setHouse('now');
    expect([useStore.getState().sun, useStore.getState().live]).toEqual(['2026-12-11T21:00', true]);
  });
});
