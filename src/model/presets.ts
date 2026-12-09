import { openingRooms } from './apply';
import { makeLookup } from './budget';
import { categoryDef } from './categories';
import { blockedBy } from './place';
import { OUTSIDE } from './structure';
import type { HouseLook, Opening, Project, Room, Thing } from './types';

/**
 * A whole-house look: every finish inside the house and the furniture, without moving a wall.
 * Rooms keep their floor, walls, ceiling, the paper or panels on any one wall and their baseboards.
 * Fixtures already in the house keep their place and take the look's product. Furniture is the look's own, in place of what was there.
 */

const indoors = (r: Room) => r.shape.length > 0 && !r.sky;
/** Doors inside the house: the front door and the ones out to the yard or patio keep their own. */
const inside = (p: Project, o: Opening) => o.kind !== 'window' && openingRooms(p, o).every((id) => id !== OUTSIDE && !p.rooms.find((r) => r.id === id)?.sky);
/** Fixtures a look brings with it, beside its furniture: lights that wash walls and shelves, and what closes off a shower. */
const BROUGHT = new Set(['Strip light', 'Picture light', 'Uplight', 'Tub door']);
/** Things a look brings with it: furniture, rugs, lamps, art, curtains and plants, its own lights, and shower doors and curtains. Shelves on the wall belong to the room. */
export const isFurnishing = (t: Pick<Thing, 'category'>) => (categoryDef(t.category).group === 'Furniture' && t.category !== 'Wall shelf') || BROUGHT.has(t.category);

const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** What the house has now, as a look. */
export function lookOf(p: Project): HouseLook {
  const look: HouseLook = { rooms: {}, things: {}, doors: {}, furnish: [] };
  for (const r of p.rooms) if (indoors(r)) look.rooms[r.id] = { cover: copy(r.cover), ...(r.trimId ? { trimId: r.trimId } : {}) };
  for (const t of p.things) {
    if (isFurnishing(t)) look.furnish.push(copy(t));
    else look.things[t.id] = { optionId: t.optionId, ...(t.topId ? { topId: t.topId } : {}), ...(t.piece ? { piece: t.piece } : {}) };
  }
  for (const o of p.openings) if (inside(p, o)) look.doors[o.id] = { optionId: o.optionId ?? null, ...(o.paintId ? { paintId: o.paintId } : {}) };
  return look;
}

/** The same thing written the same way, whatever order its keys came in. */
function canon(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canon).join(',')}]`;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(',')}}`;
  }
  return typeof x === 'number' ? String(Math.round(x * 100) / 100) : JSON.stringify(x) ?? 'null';
}
const placed = (t: Thing) => canon({ ...t, id: undefined, on: undefined, name: undefined });

/** True when the house has everything a look has, where it has a place for it. */
export function wears(p: Project, look: HouseLook): boolean {
  const now = lookOf(p), parts = (a: Record<string, unknown>, b: Record<string, unknown>) => Object.keys(b).filter((k) => k in a).every((k) => canon(a[k]) === canon(b[k]));
  return parts(now.rooms, look.rooms) && parts(now.things, look.things) && parts(now.doors, look.doors)
    && canon(now.furnish.map(placed).sort()) === canon(look.furnish.map(placed).sort());
}

/**
 * Put a look on the whole house. Rooms, fixtures and doors the house doesn't have are skipped, and so are products that are gone.
 * A fixture that would run into a wall or another thing at its new size keeps what it had, and is named in `kept`.
 */
export function withLook(p: Project, look: HouseLook): { project: Project; kept: string[] } {
  const lookup = makeLookup(p.catalog), kept: string[] = [], usable = (id: string | null | undefined) => !id || !!lookup(id);
  const rooms = p.rooms.map((r) => {
    const l = look.rooms[r.id];
    if (!l || !indoors(r)) return r;
    const cover = Object.fromEntries(Object.entries(copy(l.cover)).filter(([, c]) => usable(c.optionId) && usable(c.altOptionId)));
    const { trimId: _, ...rest } = r;
    return { ...rest, cover, ...(l.trimId && usable(l.trimId) ? { trimId: l.trimId } : {}) };
  });
  const openings = p.openings.map((o) => {
    const l = look.doors[o.id];
    if (!l || !inside(p, o) || !usable(l.optionId)) return o;
    const { paintId: _, ...rest } = o;
    return { ...rest, optionId: l.optionId, ...(l.paintId && usable(l.paintId) ? { paintId: l.paintId } : {}) };
  });
  const things = p.things.filter((t) => !isFurnishing(t)).map((t) => ({ ...t }));
  const q: Project = { ...p, rooms, openings, things };
  for (const t of things) {
    const l = look.things[t.id];
    if (!l) continue;
    if (usable(l.topId)) { if (l.topId) t.topId = l.topId; else delete t.topId; }
    if (l.piece) t.piece = l.piece;
    if (t.optionId === l.optionId || !usable(l.optionId)) continue;
    const was = { ...t }, next = { ...t, optionId: l.optionId };
    if (!t.custom && blockedBy(q, next, lookup) && !blockedBy(q, was, lookup)) { kept.push(t.name ?? lookup(t.optionId)?.name ?? t.category); continue; }
    t.optionId = l.optionId;
    delete t.qty;
  }
  const taken = new Set(things.map((t) => t.id));
  for (const f of look.furnish) {
    if (!usable(f.optionId)) continue;
    const t = copy(f);
    if (taken.has(t.id)) t.id = `${t.id}-${taken.size}`;
    taken.add(t.id);
    things.push(t);
  }
  return { project: q, kept };
}
