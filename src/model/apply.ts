import { categoryDef, RAISED_BAR, WALL_AREA } from './categories';
import { makeLookup } from './lookup';
import { cellsArea, faces, floorCells, floorsOf, isFlat, OUTSIDE, roomAt, wallLine } from './structure';
import { surfaceOf } from './counters';
import { hasCounter, roomOf, shapeOf } from './things';
import type { Cover, House, Opening, OpeningKind, Option, Project, Room, Target, Thing } from './types';

/** Putting products on things. Everything here returns a new project and leaves the old one alone, so it can be previewed. */

/** How much changes at once: what you point at, everything like it in the room, or everything like it in the house. */
export type Scope = 'one' | 'room' | 'house';

const OPENING_CATEGORY: Record<OpeningKind, string | null> = { door: 'Interior door', closet: 'Closet door', window: 'Window', slider: 'Window', cased: null, garage: null };
export const openingCategory = (o: Opening) => OPENING_CATEGORY[o.kind];
/** What can go on the sides and top of an open doorway, kept as its `paintId`. */
const REVEAL = ['Wall paint', 'Accent wallpaper', 'Wall tile'];

export function openingRooms(h: House, o: Opening): string[] {
  const w = h.walls.find((x) => x.id === o.wall);
  if (!w) return [];
  const c = o.at + o.w / 2, deep = w.t / 2 + 2;
  return [-1, 1].map((k) => { const n = wallLine(w) + k * deep; return (isFlat(w) ? roomAt(h.rooms, c, n) : roomAt(h.rooms, n, c))?.id ?? OUTSIDE; });
}

const hasTop = (t: Thing) => ['cabinetBase', 'vanity', 'ledge'].includes(shapeOf(t));
const indoors = (r: Room) => r.shape.length > 0 && !r.sky;

/** The categories that can go on something you point at, most likely first. */
export function categoriesFor(p: Project, t: Target): string[] {
  switch (t.kind) {
    case 'floor': return ['Floor'];
    case 'ceiling': return ['Ceiling', 'Wall paint', 'Accent wallpaper'];
    case 'wall': return ['Wall paint', 'Accent wallpaper', 'Wainscoting', 'Wall tile', 'Backsplash', 'Baseboard & trim'];
    case 'opening': {
      const o = p.openings.find((x) => x.id === t.id), c = o && openingCategory(o);
      // The sides and top of an open doorway take paint or paper, like a wall.
      if (o?.kind === 'cased') return REVEAL;
      return c ? (o.kind === 'window' ? [c] : [c, 'Wall paint']) : [];
    }
    case 'top': return p.things.some((q) => q.id === t.id && hasCounter(q)) ? ['Countertop'] : [];
    case 'thing': {
      const x = p.things.find((q) => q.id === t.id);
      if (!x) return [];
      if (x.category === WALL_AREA) return ['Accent wallpaper', 'Wainscoting', 'Wall tile', 'Backsplash', 'Wall paint'];
      if (x.category === RAISED_BAR) return ['Countertop'];
      // Shower walls take any tile as well as a surround kit.
      if (shapeOf(x) === 'surround') return [x.category, 'Wall tile'];
      return hasTop(x) ? [x.category, 'Countertop'] : [x.category];
    }
  }
}

/** On a thing, a countertop and the tile around a shower both go in its second slot. */
const onTop = (kind: string, x?: Thing) => kind === 'top' || (kind === 'surface' && !!x && shapeOf(x) === 'surround');

/** The product on something now, for one of its categories. */
export function chosenOn(p: Project, t: Target, category: string): string | null {
  const kind = categoryDef(category).kind;
  if (t.kind === 'top') return p.things.find((q) => q.id === t.id)?.topId ?? null;
  if (t.kind === 'thing') { const x = p.things.find((q) => q.id === t.id); return (onTop(kind, x) ? x?.topId : x?.optionId) ?? null; }
  if (t.kind === 'opening') { const o = p.openings.find((x) => x.id === t.id); return (category === 'Wall paint' || (o?.kind === 'cased' && REVEAL.includes(category)) ? o?.paintId : o?.optionId) ?? null; }
  const room = p.rooms.find((r) => r.id === t.room);
  if (!room) return null;
  if (kind === 'trim') return room.trimId ?? null;
  return coverOf(room, t)?.optionId ?? null;
}

export const coverOf = (room: Room, t: Target): Cover | undefined =>
  t.kind === 'wall' ? room.cover[t.face] ?? room.cover.walls : t.kind === 'floor' || t.kind === 'ceiling' ? room.cover[t.kind] : undefined;

/** The rooms that share a room's floor, itself included. */
export const floorRooms = (h: Pick<House, 'rooms'>, id: string): string[] => floorsOf(h.rooms).find((f) => f.rooms.some((r) => r.id === id))?.rooms.map((r) => r.id) ?? [id];

/** True when two targets are the same thing. A floor is the same wherever you point at it, and so is a counter surface. */
export const sameTarget = (h: Pick<House, 'rooms'> & Partial<Pick<Project, 'things' | 'catalog'>>, a: Target | null | undefined, b: Target | null | undefined) =>
  !!a && !!b && (JSON.stringify(a) === JSON.stringify(b) || (a.kind === 'floor' && b.kind === 'floor' && floorRooms(h, a.room).includes(b.room)) ||
    (a.kind === 'top' && b.kind === 'top' && !!h.things && surfaceOf(h as House, a.id, makeLookup(h.catalog ?? [])).includes(b.id)));

/** Gives each floor one finish where its rooms have different ones: the one that covers the most of it. */
export function oneFloor<T extends House>(p: T): T {
  const key = (r: Room) => { const c = r.cover.floor; return c ? JSON.stringify([c.optionId, c.layout, !!c.turned, c.altOptionId]) : ''; }, changed = new Map<string, Room>();
  for (const { rooms } of floorsOf(p.rooms)) {
    if (new Set(rooms.map(key)).size < 2) continue;
    const area = new Map<string, number>();
    for (const r of rooms) area.set(key(r), (area.get(key(r)) ?? 0) + cellsArea(floorCells(p, r)));
    const most = [...area].reduce((a, b) => (b[1] > a[1] ? b : a))[0], floor = rooms.find((r) => key(r) === most)!.cover.floor;
    for (const r of rooms) {
      if (key(r) === most) continue;
      const cover = { ...r.cover };
      if (floor) cover.floor = { ...floor }; else delete cover.floor;
      changed.set(r.id, { ...r, cover });
    }
  }
  return changed.size ? { ...p, rooms: p.rooms.map((r) => changed.get(r.id) ?? r) } : p;
}

/** Everything a change would touch. */
export function affected(p: Project, t: Target, scope: Scope, category?: string): Target[] {
  const kind = category ? categoryDef(category).kind : undefined;
  if (kind === 'trim' && t.kind !== 'thing' && t.kind !== 'opening' && t.kind !== 'top') {
    const ids = scope === 'house' ? p.rooms.filter(indoors).map((r) => r.id) : [t.room];
    return faces(p).filter((f) => ids.includes(f.room)).map((f) => ({ kind: 'wall', room: f.room, face: f.id }));
  }
  // A floor changes all together, whatever the scope.
  if (t.kind === 'floor') return floorRooms(p, t.room).map((room) => ({ kind: 'floor', room }));
  // So does a counter, with every counter it makes one surface with.
  if (t.kind === 'top') {
    const lookup = makeLookup(p.catalog), x = p.things.find((q) => q.id === t.id), room = x && roomOf(p, x, lookup);
    const ids = scope === 'one' ? surfaceOf(p, t.id, lookup) : p.things.filter((q) => hasCounter(q) && (scope === 'house' || roomOf(p, q, lookup) === room)).map((q) => q.id);
    return ids.map((id) => ({ kind: 'top', id }));
  }
  if (scope === 'one') return [t];
  switch (t.kind) {
    case 'wall': {
      const ids = scope === 'room' || t.room === OUTSIDE ? [t.room] : p.rooms.filter(indoors).map((r) => r.id);
      return faces(p).filter((f) => ids.includes(f.room)).map((f) => ({ kind: 'wall', room: f.room, face: f.id }));
    }
    case 'ceiling': return scope === 'room' ? [t] : p.rooms.filter(indoors).map((r) => ({ kind: t.kind, room: r.id }));
    case 'opening': {
      const o = p.openings.find((x) => x.id === t.id);
      if (!o) return [];
      const mine = openingRooms(p, o);
      // An open doorway goes with the other open doorways, and a door with the other doors like it.
      const alike = (x: Opening) => (o.kind === 'cased' ? x.kind === 'cased' : !!openingCategory(x) && openingCategory(x) === openingCategory(o));
      return p.openings.filter((x) => alike(x) && (scope === 'house' || openingRooms(p, x).some((r) => r !== OUTSIDE && mine.includes(r)) || x.id === o.id)).map((x) => ({ kind: 'opening', id: x.id }));
    }
    case 'thing': {
      const x = p.things.find((q) => q.id === t.id), lookup = makeLookup(p.catalog);
      if (!x) return [];
      const room = roomOf(p, x, lookup), like = (q: Thing) => (kind === 'top' ? hasTop(q) : q.category === x.category);
      return p.things.filter((q) => like(q) && (scope === 'house' || roomOf(p, q, lookup) === room)).map((q) => ({ kind: 'thing', id: q.id }));
    }
  }
}

/** Keep how the old one was laid when it still makes sense for the new one. */
export const relaid = (was: Cover | undefined, option: Option | undefined, optionId: string | null): Cover => {
  const next: Cover = { optionId };
  if (was?.layout && option?.sizeIn && !(was.layout === 'checker')) next.layout = was.layout;
  // Planks go down with their ends staggered.
  else if (option?.gen?.kind === 'grain' && option.sizeIn) next.layout = 'half';
  if (was?.turned && option) next.turned = true;
  return next;
};

/** Put a product, or what is there now (null), on something and whatever else the scope takes in. Null when it doesn't fit. */
export function put(p: Project, t: Target, scope: Scope, category: string, optionId: string | null): Project | null {
  if (!categoriesFor(p, t).includes(category)) return null;
  const kind = categoryDef(category).kind, option = makeLookup(p.catalog)(optionId), all = affected(p, t, scope, category);
  if (t.kind === 'top') {
    const ids = new Set(all.map((x) => (x as { id: string }).id));
    return { ...p, things: p.things.map((x) => { if (!ids.has(x.id)) return x; const next = { ...x }; if (optionId) next.topId = optionId; else delete next.topId; return next; }) };
  }
  if (t.kind === 'thing') {
    const ids = new Set(all.map((x) => (x as { id: string }).id));
    return { ...p, things: p.things.map((x) => {
      if (!ids.has(x.id)) return x;
      const next = { ...x };
      if (onTop(kind, x)) { if (optionId) next.topId = optionId; else delete next.topId; return next; }
      next.optionId = optionId;
      return next;
    }) };
  }
  if (t.kind === 'opening') {
    const ids = new Set(all.map((x) => (x as { id: string }).id));
    return { ...p, openings: p.openings.map((o) => (ids.has(o.id) ? (category === 'Wall paint' || o.kind === 'cased' ? { ...o, paintId: optionId } : { ...o, optionId }) : o)) };
  }
  if (kind === 'trim') {
    const ids = new Set(all.map((x) => (x as { room: string }).room));
    return { ...p, rooms: p.rooms.map((r) => { if (!ids.has(r.id)) return r; const n = { ...r }; if (optionId) n.trimId = optionId; else delete n.trimId; return n; }) };
  }
  return cover(p, t, scope, (was) => relaid(was, option, optionId));
}

/** Change how a finish is laid. */
export function cover(p: Project, t: Target, scope: Scope, change: (was: Cover | undefined) => Cover): Project {
  if (t.kind === 'thing' || t.kind === 'opening' || t.kind === 'top') return p;
  const ids = new Set(affected(p, t, scope).map((x) => (x as { room: string }).room)), mine = p.rooms.find((r) => r.id === t.room), was = mine && coverOf(mine, t), next = change(was);
  return { ...p, rooms: p.rooms.map((r) => {
    if (!ids.has(r.id)) return r;
    const c = { ...r.cover };
    if (t.kind !== 'wall') c[t.kind] = next;
    else if (scope === 'one') c[t.face] = next;
    else {
      // A finish on part of one wall stays, over the new paint.
      for (const k of Object.keys(c)) if (k !== 'floor' && k !== 'ceiling' && !c[k].area) delete c[k];
      c.walls = next;
    }
    // No finish needs no record, except on one wall of a room that has a finish for all of them.
    for (const [k, v] of Object.entries(c)) if (v.optionId === null && (k === 'floor' || k === 'ceiling' || k === 'walls' || !c.walls?.optionId)) delete c[k];
    return { ...r, cover: c };
  }) };
}

/** Every product the house uses. */
export function usedIn(p: Project): Set<string> {
  const out = new Set<string>();
  const add = (id: string | null | undefined) => { if (id) out.add(id); };
  for (const r of p.rooms) { for (const c of Object.values(r.cover)) { add(c.optionId); add(c.altOptionId); } add(r.trimId); }
  for (const t of p.things) { add(t.optionId); add(t.topId); }
  for (const o of p.openings) { add(o.optionId); add(o.paintId); }
  return out;
}

/** Forget a product everywhere, going back to what is there now. */
export function forget(p: Project, id: string): Project {
  const cleanCover = (c: Room['cover']) => Object.fromEntries(Object.entries(c).filter(([, v]) => v.optionId !== id).map(([k, v]) => { if (v.altOptionId !== id) return [k, v]; const n = { ...v }; delete n.altOptionId; return [k, n]; }));
  const cleanThing = (t: Thing): Thing => { if (t.optionId !== id && t.topId !== id) return t; const n = { ...t, optionId: t.optionId === id ? null : t.optionId }; if (n.topId === id) delete n.topId; return n; };
  const clean = (r: Room): Room => { const n = { ...r, cover: cleanCover(r.cover) }; if (n.trimId === id) delete n.trimId; return n; };
  return {
    ...p, catalog: p.catalog.filter((o) => o.id !== id), rooms: p.rooms.map(clean), things: p.things.map(cleanThing),
    openings: p.openings.map((o) => (o.optionId !== id && o.paintId !== id ? o : { ...o, optionId: o.optionId === id ? null : o.optionId, paintId: o.paintId === id ? null : o.paintId })),
  };
}

/** Something new to place. */
export function newThing(category: string, optionId: string | null, id: string): Thing {
  const d = categoryDef(category);
  return { id, category, optionId, x: 0, y: 0, rot: 0, elev: d.elev ?? 0, size: { ...(d.size ?? { w: 18, d: 18, h: 18 }) }, ...(category === WALL_AREA ? { custom: true } : {}) };
}
