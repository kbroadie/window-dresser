import { categoryDef, covers, fits, RAISED_BAR, WALL_AREA } from './categories';
import { makeLookup } from './budget';
import { canTurn, placeAt, rotFrom } from './place';
import { faces, isFlat, middleOf, OUTSIDE, roomAt, wallLine, type Face } from './structure';
import { mountOf, roomOf, shapeOf } from './things';
import type { Cover, House, Lookup, Opening, OpeningKind, Option, Project, Room, Target, Thing } from './types';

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
  if (t.kind === 'thing') { const x = p.things.find((q) => q.id === t.id); return (onTop(kind, x) ? x?.topId : x?.optionId) ?? null; }
  if (t.kind === 'opening') { const o = p.openings.find((x) => x.id === t.id); return (category === 'Wall paint' || (o?.kind === 'cased' && REVEAL.includes(category)) ? o?.paintId : o?.optionId) ?? null; }
  const room = p.rooms.find((r) => r.id === t.room);
  if (!room) return null;
  if (kind === 'trim') return room.trimId ?? null;
  return coverOf(room, t)?.optionId ?? null;
}

export const coverOf = (room: Room, t: Target): Cover | undefined =>
  t.kind === 'wall' ? room.cover[t.face] ?? room.cover.walls : t.kind === 'floor' || t.kind === 'ceiling' ? room.cover[t.kind] : undefined;

/** Everything a change would touch. */
export function affected(p: Project, t: Target, scope: Scope, category?: string): Target[] {
  const kind = category ? categoryDef(category).kind : undefined;
  if (kind === 'trim' && t.kind !== 'thing' && t.kind !== 'opening') {
    const ids = scope === 'house' ? p.rooms.filter(indoors).map((r) => r.id) : [t.room];
    return faces(p).filter((f) => ids.includes(f.room)).map((f) => ({ kind: 'wall', room: f.room, face: f.id }));
  }
  if (scope === 'one') return [t];
  switch (t.kind) {
    case 'wall': {
      const ids = scope === 'room' || t.room === OUTSIDE ? [t.room] : p.rooms.filter(indoors).map((r) => r.id);
      return faces(p).filter((f) => ids.includes(f.room)).map((f) => ({ kind: 'wall', room: f.room, face: f.id }));
    }
    case 'floor': case 'ceiling': return scope === 'room' ? [t] : p.rooms.filter(indoors).map((r) => ({ kind: t.kind, room: r.id }));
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
  if (t.kind === 'thing') {
    const ids = new Set(all.map((x) => (x as { id: string }).id));
    return { ...p, things: p.things.map((x) => {
      if (!ids.has(x.id)) return x;
      const next = { ...x };
      if (onTop(kind, x)) { if (optionId) next.topId = optionId; else delete next.topId; return next; }
      next.optionId = optionId;
      delete next.qty;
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
  if (t.kind === 'thing' || t.kind === 'opening') return p;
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

/** A place something fits in a room: against a wall if it likes one, or in the middle. */
export function findSpot(h: House, t: Thing, roomId: string, lookup: Lookup): Thing | null {
  const room = h.rooms.find((r) => r.id === roomId);
  if (!room?.shape.length) return null;
  const [mx, my] = middleOf(h, room), mount = mountOf(t);
  const inIt = (x: Thing) => roomOf(h, x, lookup) === roomId;
  const tries: (() => { thing: Thing; problem?: string })[] = [];
  if (mount === 'ceiling') tries.push(() => placeAt(h, t, { x: mx, y: my, z: 90 }, lookup));
  else if (mount === 'top') for (const host of h.things) if (inIt(host) && host.id !== t.id) tries.push(() => placeAt(h, t, { x: host.x, y: host.y, z: 36, thing: host.id }, lookup));
  if (mount === 'floor' && ['rug', 'coffeeTable', 'diningTable', 'box'].includes(shapeOf(t))) tries.push(() => placeAt(h, t, { x: mx, y: my, z: 0 }, lookup));
  if (mount === 'wall' || mount === 'floor') {
    const runs = faces(h).filter((f) => f.room === roomId).sort((a, b) => b.area - a.area);
    for (const f of runs) for (const c of along(f)) tries.push(() => {
      const at = isFlat(f.wall) ? { x: c, y: f.at } : { x: f.at, y: c };
      return placeAt(h, { ...t, rot: rotFrom(f) }, { ...at, z: t.elev + t.size.h / 2, face: f }, lookup);
    });
  }
  for (const go of tries) { const s = go(); if (!s.problem && inIt(s.thing)) return s.thing; }
  if (mount === 'floor' && canTurn(t)) { const s = placeAt(h, t, { x: mx, y: my, z: 0 }, lookup); if (!s.problem) return s.thing; }
  return null;
}

/** Middle first, then out toward both ends. */
function along(f: Face): number[] {
  const lo = Math.min(...f.strips.map((s) => s.c0)), hi = Math.max(...f.strips.map((s) => s.c1)), mid = (lo + hi) / 2, out = [mid];
  for (let d = 12; mid + d < hi; d += 12) out.push(mid - d, mid + d);
  return out;
}

/** Use a product in a room without pointing at anything. Says what changed, or null when there is nowhere for it. */
export function putInRoom(p: Project, option: Option, roomId: string, id: string): { project: Project; on: string } | null {
  const lookup = makeLookup(p.catalog), def = categoryDef(option.category), room = p.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const inRoom = (t: Thing) => roomOf(p, t, lookup) === roomId;
  const set = (change: (r: Room) => Room, on: string) => ({ project: { ...p, rooms: p.rooms.map((r) => (r.id === roomId ? change(r) : r)) }, on });
  switch (def.kind) {
    case 'surface': {
      if (!room.shape.length) return null;
      if (option.category === 'Floor' || option.category === 'Ceiling') {
        const kind = option.category === 'Floor' ? 'floor' : 'ceiling';
        if (kind === 'ceiling' && room.sky) return null;
        return { project: cover(p, { kind, room: roomId }, 'one', (was) => relaid(was, option, option.id)), on: kind };
      }
      const areas = p.things.filter((t) => t.category === WALL_AREA && inRoom(t));
      if (option.category !== 'Wall paint' && areas.length) return { project: { ...p, things: p.things.map((t) => (areas.includes(t) ? { ...t, optionId: option.id } : t)) }, on: 'wall area' };
      const face = faces(p).find((f) => f.room === roomId);
      return face && covers('wall', option.category) ? { project: cover(p, { kind: 'wall', room: roomId, face: face.id }, 'room', (was) => relaid(was, option, option.id)), on: 'all walls' } : null;
    }
    case 'trim': return set((r) => ({ ...r, trimId: option.id }), 'baseboards');
    case 'item': return set((r) => ({ ...r, extras: [...r.extras.filter((e) => lookup(e.optionId)?.category !== option.category), { optionId: option.id }] }), 'also needed');
    case 'top': {
      const on = p.things.filter((t) => hasTop(t) && inRoom(t));
      return on.length ? { project: { ...p, things: p.things.map((t) => (on.includes(t) ? { ...t, topId: option.id } : t)) }, on: 'counters' } : null;
    }
    case 'opening': {
      const on = p.openings.filter((o) => openingCategory(o) === option.category && openingRooms(p, o).includes(roomId));
      return on.length ? { project: { ...p, openings: p.openings.map((o) => (on.includes(o) ? { ...o, optionId: option.id } : o)) }, on: option.category.toLowerCase() } : null;
    }
    case 'object': {
      const same = p.things.filter((t) => fits(t.category, option.category) && t.category !== WALL_AREA && inRoom(t));
      if (same.length && def.group !== 'Furniture') return { project: { ...p, things: p.things.map((t) => (same.includes(t) ? { ...t, optionId: option.id } : t)) }, on: option.category.toLowerCase() };
      if (option.isNone) return null;
      const spot = findSpot(p, newThing(option.category, option.id, id), roomId, lookup);
      return spot ? { project: { ...p, things: [...p.things, spot] }, on: 'added' } : null;
    }
  }
}

/** Take a product back out of a room. */
export function takeOut(p: Project, option: Option, roomId: string): Project {
  const lookup = makeLookup(p.catalog), id = option.id;
  return {
    ...p,
    rooms: p.rooms.map((r) => {
      if (r.id !== roomId) return r;
      const n: Room = { ...r, cover: Object.fromEntries(Object.entries(r.cover).filter(([, c]) => c.optionId !== id)), extras: r.extras.filter((e) => e.optionId !== id) };
      if (n.trimId === id) delete n.trimId;
      return n;
    }),
    things: p.things.map((t) => {
      if ((t.optionId !== id && t.topId !== id) || roomOf(p, t, lookup) !== roomId) return t;
      const n = { ...t, optionId: t.optionId === id ? null : t.optionId };
      if (n.topId === id) delete n.topId;
      return n;
    }),
    openings: p.openings.map((o) => (o.optionId === id && openingRooms(p, o).includes(roomId) ? { ...o, optionId: null } : o)),
  };
}

/** The rooms each product is in. */
export function usedIn(p: Project): Map<string, Set<string>> {
  const lookup = makeLookup(p.catalog), out = new Map<string, Set<string>>();
  const add = (id: string | null | undefined, room: string) => { if (id) out.set(id, (out.get(id) ?? new Set()).add(room)); };
  for (const r of p.rooms) {
    for (const c of Object.values(r.cover)) { add(c.optionId, r.id); add(c.altOptionId, r.id); }
    add(r.trimId, r.id);
    for (const e of r.extras) add(e.optionId, r.id);
  }
  for (const t of p.things) { const r = roomOf(p, t, lookup); add(t.optionId, r); add(t.topId, r); }
  for (const o of p.openings) if (o.optionId) for (const r of openingRooms(p, o)) if (r !== OUTSIDE) add(o.optionId, r);
  return out;
}

/** Forget a product everywhere, going back to what is there now. */
export function forget(p: Project, id: string): Project {
  const cleanCover = (c: Room['cover']) => Object.fromEntries(Object.entries(c).filter(([, v]) => v.optionId !== id).map(([k, v]) => { if (v.altOptionId !== id) return [k, v]; const n = { ...v }; delete n.altOptionId; return [k, n]; }));
  const cleanThing = (t: Thing): Thing => { if (t.optionId !== id && t.topId !== id) return t; const n = { ...t, optionId: t.optionId === id ? null : t.optionId }; if (n.topId === id) delete n.topId; return n; };
  const clean = <T extends Pick<Room, 'cover' | 'extras' | 'trimId'>>(r: T): T => { const n = { ...r, cover: cleanCover(r.cover), extras: r.extras.filter((e) => e.optionId !== id) }; if (n.trimId === id) delete n.trimId; return n; };
  const qtyOverrides = { ...p.qtyOverrides };
  delete qtyOverrides[id];
  return {
    ...p, qtyOverrides, catalog: p.catalog.filter((o) => o.id !== id), rooms: p.rooms.map(clean), things: p.things.map(cleanThing),
    openings: p.openings.map((o) => (o.optionId === id ? { ...o, optionId: null } : o)), combos: p.combos.map((c) => ({ ...clean(c), things: c.things.map(cleanThing) })),
  };
}

/** Something new to place. */
export function newThing(category: string, optionId: string | null, id: string): Thing {
  const d = categoryDef(category);
  return { id, category, optionId, x: 0, y: 0, rot: 0, elev: d.elev ?? 0, size: { ...(d.size ?? { w: 18, d: 18, h: 18 }) }, ...(category === WALL_AREA ? { custom: true } : {}) };
}
