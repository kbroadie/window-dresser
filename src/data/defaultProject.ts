import type { Combo, Option, Project } from '../model/types';
import { defaultHouse, PLAN, PLANNED_BATH } from './house';
import seed from './seed.json';

const started = new Set<string>();
export const SEED_OPTIONS: Option[] = (seed as unknown as Omit<Option, 'status'>[]).map((o) => {
  const first = !started.has(o.category);
  started.add(o.category);
  return { ...o, status: first ? 'chosen' : 'considering' };
});

export const plannedLook = (): Combo => structuredClone({ id: 'look-planned', name: 'Planned', savedAt: '2026-12-02T12:00:00.000Z', ...PLANNED_BATH });

/** The house as it is now. Products, saved looks, budgets and notes stay. */
export function asItIs(p: Project): Project {
  const house = defaultHouse(), look = plannedLook();
  const rooms = house.rooms.map((r) => {
    const mine = p.rooms.find((x) => x.id === r.id), next = { ...r };
    if (!mine) return next;
    delete next.budget;
    if (mine.budget !== undefined) next.budget = mine.budget;
    if (mine.notes) next.notes = mine.notes;
    return next;
  });
  return { ...p, ...house, rooms, plan: PLAN, combos: p.combos.some((c) => c.id === look.id) ? p.combos : [...p.combos, look], qtyOverrides: {} };
}

export const defaultProject = (): Project => ({
  version: 2,
  plan: PLAN,
  ...defaultHouse(),
  catalog: structuredClone(SEED_OPTIONS),
  sets: [{ id: 'set-tiki', name: 'Tiki bath' }],
  combos: [plannedLook()],
  settings: { taxPct: 9.25, wastePct: 10, paintCoats: 2 },
  qtyOverrides: {},
});
