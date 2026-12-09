import { SAMPLES } from '../data/samples';
import { categoryDef, WALL_AREA } from './categories';
import { cellsArea, ceilingAt, faces, floorCells, isFlat, OUTSIDE, roomAt, wallLine, type Face } from './structure';
import { alongOf, floorSqFt, frontOf, roomOf, shapeOf, thingSize } from './things';
import type { Combo, Cover, House, Lookup, Option, Project, Room, Thing } from './types';
import { areaIn } from './wallArea';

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

const samples = new Map(SAMPLES.map((o) => [o.id, o]));

/** Finds a product by id, in the catalog or among the samples. */
export const makeLookup = (catalog: Option[]): Lookup => {
  const map = new Map(catalog.map((o) => [o.id, o]));
  return (id) => (id ? map.get(id) ?? samples.get(id) : undefined);
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Boxes of flooring: area plus waste, divided by coverage, rounded up. */
export const floorBoxes = (sqFt: number, wastePct: number, sqFtPerBox: number) =>
  Math.ceil((sqFt * (1 + wastePct / 100)) / sqFtPerBox - 1e-9);

export const coverFor = (room: Room, face: { id: string }): Cover | undefined => room.cover[face.id] ?? room.cover.walls;

/** The face of the wall right behind a point, looking along a direction. */
export function faceBehind(h: House, roomId: string, x: number, y: number, dir: { x: number; y: number }): Face | undefined {
  const flat = Math.abs(dir.y) > 0.9;
  if (!flat && Math.abs(dir.x) < 0.9) return undefined;
  const side = (flat ? dir.y : dir.x) > 0 ? '+' : '-', along = flat ? x : y, across = flat ? y : x;
  return faces(h).find((f) => f.room === roomId && f.side === side && isFlat(f.wall) === flat && Math.abs(f.at - across) < 3 && f.strips.some((s) => along >= s.c0 - 1 && along <= s.c1 + 1));
}

/** Square feet of each wall left to finish, less doors, windows and anything with its own covering. */
export function wallSqFt(h: House, room: Room, lookup: Lookup, things: Thing[]): Map<string, number> {
  const left = new Map(faces(h).filter((f) => f.room === room.id).map((f) => [f.id, f.area / 144]));
  const take = (f: Face | undefined, sqIn: number) => { if (f) left.set(f.id, Math.max(0, (left.get(f.id) ?? 0) - sqIn / 144)); };
  for (const t of things) {
    const shape = shapeOf(t);
    if (shape !== 'panel' && shape !== 'surround') continue;
    const s = thingSize(t, lookup(t.optionId)), f = frontOf(t.rot), a = alongOf(t.rot), tall = coveredHeight(h, t, s.h);
    take(faceBehind(h, room.id, t.x, t.y, f), s.w * tall);
    if (shape === 'surround') for (const k of [-1, 1]) take(faceBehind(h, room.id, t.x + (a.x * k * s.w) / 2 + (f.x * s.d) / 2, t.y + (a.y * k * s.w) / 2 + (f.y * s.d) / 2, { x: -a.x * k, y: -a.y * k }), s.d * tall);
  }
  if (room.wallSqFt !== undefined) {
    const total = [...left.values()].reduce((x, y) => x + y, 0);
    for (const [k, v] of left) left.set(k, total ? (v / total) * room.wallSqFt : 0);
  }
  return left;
}

/** A panel taller than the room is cut at the ceiling. */
export function coveredHeight(h: House, t: Thing, tall: number): number {
  const f = frontOf(t.rot);
  return Math.max(0, Math.min(tall, (ceilingAt(h, t.x + f.x * 2, t.y + f.y * 2) ?? Infinity) - t.elev));
}

export const ceilingSqFt = (h: House, room: Room) => (room.sky ? 0 : cellsArea(floorCells(h, room)) / 144);

/** Feet of baseboard, less doorways. */
export const baseFt = (h: House, room: Room) => faces(h).filter((f) => f.room === room.id).reduce((s, f) => s + f.base, 0) / 12;

/** Which room pays for a door or window. */
function openingRoom(h: House, id: string): string {
  const o = h.openings.find((x) => x.id === id)!, w = h.walls.find((x) => x.id === o.wall);
  if (!w) return OUTSIDE;
  const at = (k: number) => { const c = o.at + o.w / 2, n = wallLine(w) + k * (w.t / 2 + 2); return (isFlat(w) ? roomAt(h.rooms, c, n) : roomAt(h.rooms, n, c))?.id; };
  return (o.swing === '+' ? at(1) ?? at(-1) : at(-1) ?? at(1)) ?? OUTSIDE;
}

/**
 * Adds up everything chosen. Anything sold by coverage is totaled across rooms
 * first and rounded up once, so three rooms in one color don't buy three part-used gallons.
 */
export function computeBudget(project: Project, only?: string): Budget {
  const lookup = makeLookup(project.catalog);
  const { wastePct, paintCoats, taxPct } = project.settings;
  const rooms = only ? project.rooms.filter((r) => r.id === only) : project.rooms;
  const here = new Set(rooms.map((r) => r.id));
  const inRoom = new Map<string, Thing[]>(rooms.map((r) => [r.id, []]));
  for (const t of project.things) inRoom.get(roomOf(project, t, lookup))?.push(t);
  const use = new Map<string, { amount: Map<string, number>; sqFt: number }>();

  const add = (option: Option, roomId: string, amount: number, sqFt: number, oncePerRoom = false) => {
    const u = use.get(option.id) ?? { amount: new Map<string, number>(), sqFt: 0 };
    const prev = u.amount.get(roomId) ?? 0;
    u.amount.set(roomId, oncePerRoom ? Math.max(prev, amount) : prev + amount);
    u.sqFt += sqFt;
    use.set(option.id, u);
  };
  const cover = (c: Cover | undefined, roomId: string, area: number) => {
    const option = lookup(c?.optionId);
    if (!c || !option || option.isNone || area <= 0) return;
    const alt = c.layout === 'checker' ? lookup(c.altOptionId) : undefined;
    const parts = alt && alt.id !== option.id ? [option, alt] : [option];
    for (const part of parts) {
      const rule = part.qty ?? 1, share = area / parts.length;
      if (typeof rule === 'number') add(part, roomId, rule, share, true);
      else if (part.unit === 'gallon') add(part, roomId, share * paintCoats, share);
      else add(part, roomId, share * (1 + wastePct / 100), share);
    }
  };
  const each = (id: string | null | undefined, roomId: string, qty?: number, copies?: number) => {
    const option = lookup(id);
    if (option && !option.isNone) add(option, roomId, qty ?? copies ?? (typeof option.qty === 'number' ? option.qty : 1), 0);
  };

  for (const room of rooms) {
    const things = inRoom.get(room.id)!;
    cover(room.cover.floor, room.id, room.cover.floor ? floorSqFt(project, room, lookup) : 0);
    cover(room.cover.ceiling, room.id, room.cover.ceiling ? ceilingSqFt(project, room) : 0);
    if (Object.keys(room.cover).some((k) => k !== 'floor' && k !== 'ceiling')) {
      const left = wallSqFt(project, room, lookup, things);
      // The same finish on several walls is one amount, so it isn't counted once per wall.
      const same = new Map<string, { c: Cover; area: number }>();
      const count = (c: Cover | undefined, sqFt: number) => {
        const key = c && JSON.stringify({ ...c, area: undefined });
        if (!c || !key) return;
        const s = same.get(key) ?? { c, area: 0 };
        s.area += sqFt;
        same.set(key, s);
      };
      for (const f of faces(project)) {
        if (f.room !== room.id) continue;
        // A finish on part of a wall covers only that part, and the paint the rest.
        const own = room.cover[f.id], all = left.get(f.id) ?? 0;
        if (own?.area) { const part = Math.min(all, areaIn(f, own.area) / 144); count(own, part); count(room.cover.walls, all - part); }
        else count(coverFor(room, f), all);
      }
      for (const s of same.values()) cover(s.c, room.id, s.area);
    }
    const trim = lookup(room.trimId);
    // Crown molding runs the same walls as the baseboard, so it is bought by the same length again.
    if (trim) add(trim, room.id, trim.unit === 'linear ft' ? baseFt(project, room) * (trim.crown ? 2 : 1) * (1 + wastePct / 100) : 1, 0);
    for (const t of things) {
      const s = thingSize(t, lookup(t.optionId));
      if (t.category === WALL_AREA) cover({ optionId: t.optionId }, room.id, (s.w * coveredHeight(project, t, s.h)) / 144);
      else each(t.optionId, room.id, t.qty, t.repeat?.count);
      const top = lookup(t.topId);
      // Tile around a shower is bought by the area of its back and both ends.
      if (top && shapeOf(t) === 'surround') cover({ optionId: top.id }, room.id, ((s.w + 2 * s.d) * coveredHeight(project, t, s.h)) / 144);
      else if (top) add(top, room.id, top.unit === 'sq ft' ? (s.w * (s.d + 1) + (t.leg ? t.leg.w * t.leg.d : 0)) / 144 : 1, 0);
    }
    for (const e of room.extras) each(e.optionId, room.id, e.qty);
  }
  for (const o of project.openings) {
    if (!o.optionId) continue;
    const r = openingRoom(project, o.id);
    if (here.has(r)) each(o.optionId, r);
  }

  const lines: BudgetLine[] = [];
  const byRoom: Record<string, number> = Object.fromEntries(rooms.map((r) => [r.id, 0]));
  for (const [id, u] of use) {
    const option = lookup(id)!;
    const raw = [...u.amount.values()].reduce((a, b) => a + b, 0);
    const byArea = typeof option.qty === 'string' && u.sqFt > 0;
    const per = option.sqFtPerUnit ?? (option.unit === 'sq ft' ? 1 : undefined);
    let autoQty = option.unit === 'linear ft' || option.unit === 'sq ft' ? Math.ceil(raw - 1e-9) : raw;
    let issue: string | undefined;
    if (byArea) {
      if (per) autoQty = Math.ceil(raw / per - 1e-9);
      else { autoQty = 0; issue = `Add the square feet per ${option.unit} to price this.`; }
    }
    const qty = project.qtyOverrides[id] ?? autoQty;
    if (qty !== autoQty) issue = undefined;
    if (option.needsDetails && !option.price) issue ??= 'No price yet.';
    if (option.sample) issue = 'A sample to try things with. Swap it for a real product to price it.';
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

/** Put a saved look back in its room. */
export function withCombo(p: Project, c: Combo): Project {
  const lookup = makeLookup(p.catalog), rest = p.things.filter((t) => roomOf(p, t, lookup) !== c.roomId);
  // Something from this look may have been carried off to another room since, so the one coming back needs its own id.
  const taken = new Set(rest.map((t) => t.id)), fresh = (id: string) => { let n = id; while (taken.has(n)) n += '-2'; return n; };
  const things = c.things.map((t) => ({ ...t, id: fresh(t.id), ...(t.on ? { on: c.things.some((x) => x.id === t.on) ? fresh(t.on) : t.on } : {}) }));
  return {
    ...p,
    rooms: p.rooms.map((r) => {
      if (r.id !== c.roomId) return r;
      const next = { ...r, cover: c.cover, extras: c.extras, trimId: c.trimId };
      if (!c.trimId) delete next.trimId;
      return next;
    }),
    things: [...rest, ...things],
    ...(c.walls ? { walls: p.walls.map((w) => (c.walls![w.id] === undefined ? w : { ...w, h: c.walls![w.id] })) } : {}),
  };
}

/**
 * One room priced as if it were bought on its own, for comparing looks.
 * A manual quantity still applies unless other rooms share the product.
 */
export function computeRoomAlone(project: Project, roomId: string): Budget {
  const shared = new Set(project.rooms.filter((r) => r.id !== roomId).flatMap((r) => computeBudget(project, r.id).lines.map((l) => l.option.id)));
  const qtyOverrides = Object.fromEntries(Object.entries(project.qtyOverrides).filter(([id]) => !shared.has(id)));
  return computeBudget({ ...project, qtyOverrides }, roomId);
}

export function costByCategory(b: Budget): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of b.lines) out[l.option.category] = round2((out[l.option.category] ?? 0) + l.cost);
  return out;
}

export function houseBudget(p: Project): number {
  return p.settings.budget ?? p.rooms.reduce((a, r) => a + (r.budget ?? 0), 0);
}

/** The quantity rule a new product of this category should start with. */
export function defaultQty(category: string): Option['qty'] {
  const d = categoryDef(category);
  if (category === 'Floor') return 'floorBoxes';
  return d.kind === 'surface' ? 'coverage' : 1;
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const usd = (n: number) => money.format(n);
export const usd0 = (n: number) => money0.format(n);
