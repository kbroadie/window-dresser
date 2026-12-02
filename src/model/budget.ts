import { categoryDef } from './categories';
import { ceilingSqFt, openFloorSqFt, wallSqFt, zoneSqFt, type Lookup } from './geometry';
import type { Option, Project, Room, Slot } from './types';

export interface BudgetLine {
  option: Option;
  /** Units to buy after rounding up or a manual override. */
  qty: number;
  autoQty: number;
  cost: number;
  /** Square feet covered, before waste and extra coats. */
  sqFt?: number;
  issue?: string;
  rooms: { roomId: string; share: number; cost: number }[];
}

export interface Budget {
  lines: BudgetLine[];
  subtotal: number;
  tax: number;
  total: number;
  /** Ordered or installed, with tax. */
  committed: number;
  byRoom: Record<string, number>;
}

export const makeLookup = (catalog: Option[]): Lookup => {
  const map = new Map(catalog.map((o) => [o.id, o]));
  return (id) => (id ? map.get(id) : undefined);
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Boxes of flooring: area plus waste, divided by coverage, rounded up. */
export const floorBoxes = (sqFt: number, wastePct: number, sqFtPerBox: number) =>
  Math.ceil((sqFt * (1 + wastePct / 100)) / sqFtPerBox - 1e-9);

export function slotSqFt(room: Room, slot: Slot, lookup: Lookup): number {
  if (slot.kind === 'zone') return zoneSqFt(room, slot.rects);
  if (slot.kind !== 'surface') return 0;
  if (slot.surface === 'floor') return room.floorSqFt ?? openFloorSqFt(room, lookup);
  if (slot.surface === 'ceiling') return ceilingSqFt(room);
  return wallSqFt(room, slot.surface, lookup);
}

/**
 * Adds up everything chosen. Anything sold by coverage is totaled across rooms
 * first and rounded up once, so three rooms in one color don't buy three part-used gallons.
 */
export function computeBudget(project: Project, rooms: Room[] = project.rooms): Budget {
  const lookup = makeLookup(project.catalog);
  const { wastePct, paintCoats, taxPct } = project.settings;
  const use = new Map<string, { amount: Map<string, number>; sqFt: number }>();

  const add = (option: Option, roomId: string, amount: number, sqFt: number, oncePerRoom = false) => {
    const u = use.get(option.id) ?? { amount: new Map<string, number>(), sqFt: 0 };
    const prev = u.amount.get(roomId) ?? 0;
    u.amount.set(roomId, oncePerRoom ? Math.max(prev, amount) : prev + amount);
    u.sqFt += sqFt;
    use.set(option.id, u);
  };

  for (const room of rooms) {
    for (const slot of room.slots) {
      const option = lookup(slot.optionId);
      if (!option || option.isNone) continue;
      const covering = slot.kind === 'surface' || slot.kind === 'zone';
      const rule = option.qty ?? 1;
      const area = covering ? slotSqFt(room, slot, lookup) : 0;
      const alt = slot.kind === 'surface' && slot.layout === 'checker' ? lookup(slot.altOptionId) : undefined;
      const parts = alt && alt.id !== option.id ? [option, alt] : [option];
      for (const part of parts) {
        const partRule = part === option ? rule : (part.qty ?? 1);
        const partArea = area / parts.length;
        if (typeof partRule === 'number') add(part, room.id, slot.qty ?? partRule, partArea, covering);
        else if (covering) {
          const coats = part.unit === 'gallon' ? paintCoats : 1;
          const waste = part.unit === 'gallon' ? 1 : 1 + wastePct / 100;
          add(part, room.id, partArea * coats * waste, partArea);
        } else add(part, room.id, slot.qty ?? 1, 0);
      }
    }
  }

  const lines: BudgetLine[] = [];
  const byRoom: Record<string, number> = Object.fromEntries(rooms.map((r) => [r.id, 0]));
  for (const [id, u] of use) {
    const option = lookup(id)!;
    const raw = [...u.amount.values()].reduce((a, b) => a + b, 0);
    const byArea = typeof option.qty === 'string' && u.sqFt > 0;
    const per = option.sqFtPerUnit ?? (option.unit === 'sq ft' ? 1 : undefined);
    let autoQty = raw;
    let issue: string | undefined;
    if (byArea) {
      if (per) autoQty = Math.ceil(raw / per - 1e-9);
      else { autoQty = 0; issue = `Add the square feet per ${option.unit} to price this.`; }
    }
    const qty = project.qtyOverrides[id] ?? autoQty;
    if (qty !== autoQty) issue = undefined;
    if (option.needsDetails && !option.price) issue ??= 'No price yet.';
    const cost = round2(qty * option.price);
    const roomsUsed = [...u.amount].map(([roomId, amount]) => {
      const share = raw ? amount / raw : 1 / u.amount.size;
      byRoom[roomId] += cost * share;
      return { roomId, share, cost: cost * share };
    });
    lines.push({ option, qty, autoQty, cost, sqFt: u.sqFt || undefined, issue, rooms: roomsUsed });
  }

  const sum = (ls: BudgetLine[]) => round2(ls.reduce((a, l) => a + l.cost, 0));
  const subtotal = sum(lines);
  const tax = round2((subtotal * taxPct) / 100);
  const committedSub = sum(lines.filter((l) => l.option.status === 'ordered' || l.option.status === 'installed'));
  return {
    lines, subtotal, tax, total: round2(subtotal + tax),
    committed: round2(committedSub * (1 + taxPct / 100)), byRoom,
  };
}

/**
 * One room priced as if it were bought on its own, for comparing combinations.
 * A manual quantity still applies unless other rooms share the product.
 */
export function computeRoomAlone(project: Project, room: Room): Budget {
  const shared = new Set(project.rooms.filter((r) => r.id !== room.id).flatMap((r) => r.slots.map((s) => s.optionId)));
  const qtyOverrides = Object.fromEntries(Object.entries(project.qtyOverrides).filter(([id]) => !shared.has(id)));
  return computeBudget({ ...project, qtyOverrides }, [room]);
}

export function costByCategory(b: Budget): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of b.lines) out[l.option.category] = round2((out[l.option.category] ?? 0) + l.cost);
  return out;
}

export function houseBudget(p: Project): number {
  return p.settings.budget ?? p.rooms.reduce((a, r) => a + (r.budget ?? 0), 0);
}

export const isDecided = (slot: Slot) => !!slot.optionId || !!slot.resolution;

/** The quantity rule a new product of this category should start with. */
export function defaultQty(category: string): Option['qty'] {
  const d = categoryDef(category);
  if (category === 'Floor') return 'floorBoxes';
  if (d.group === 'Surfaces' && d.kind !== 'item') return 'coverage';
  return 1;
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const usd = (n: number) => money.format(n);
export const usd0 = (n: number) => money0.format(n);
