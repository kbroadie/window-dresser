import { defaultHouse, PLAN } from '../data/house';
import first from '../data/house-1.json';
import second from '../data/house-2.json';
import third from '../data/house-3.json';
import fourth from '../data/house-4.json';
import fifth from '../data/house-5.json';
import sixth from '../data/house-6.json';
import { rotFrom } from '../model/place';
import { faces, isFlat, wallSpan } from '../model/structure';
import { roomOf } from '../model/things';
import type { Combo, House, Opening, Room, Thing, Wall } from '../model/types';
import { asJson, diff, patch, same } from './change';

/**
 * The house has been measured more than once. This moves a house that started from older measurements onto the latest,
 * and keeps everything someone changed: products, finishes, and things they added, moved or took out.
 */

/** The starting house as it was. */
export const houseAt = (plan: number): House => (plan >= PLAN ? defaultHouse() : (structuredClone([first, second, third, fourth, fifth, sixth][plan - 1] ?? first) as unknown as House));
/** Which measurements something saved started from. The first ones weren't marked. */
export const planOf = (plan: unknown) => (typeof plan === 'number' ? plan : 1);

/** Walls that have been in more than one piece since the second measurements. */
const PIECES: Record<string, string[]> = { front: ['front-stucco', 'front', 'front-block'], 'kitchen-entry': ['kitchen-entry', 'kitchen-notch'], bar: ['bar', 'bar-end'] };
const piecesOf = (id: string) => PIECES[id] ?? [id];
/** New things that are in the same spot as an old one. */
const INSTEAD_OF: Record<string, string> = { microwave: 'hood', 'kitchen-fan': 'kitchen-light', 'primary-wide-mirror': 'primary-mirror', 'primary-cabinet': 'primary-mirror', 'primary-vanity-light': 'primary-sconces', 'primary-light': 'primary-fan' };
/** Through the fourth measurements, the house started with products in the primary bath. Anyone who still has them wants them. */
const PICKED = 4, BATH = 'primary-bath';
const unknown = () => undefined;

const pieceAt = (walls: Wall[], id: string, c: number) =>
  piecesOf(id).find((w) => walls.some((x) => x.id === w && c >= Math.min(...wallSpan(x)) && c <= Math.max(...wallSpan(x)))) ?? id;

const coverIn = (cover: Room['cover']): Room['cover'] => Object.fromEntries(Object.entries(cover).flatMap(([k, v]) => (/[+-]$/.test(k) ? piecesOf(k.slice(0, -1)).map((w) => [w + k.slice(-1), v] as const) : [[k, v] as const])));

const openingsIn = (walls: Wall[], openings: Opening[]) => openings.map((o) => ({ ...o, wall: pieceAt(walls, o.wall, o.at + o.w / 2) }));

/** True when someone moved, added or took out a wall. Since the second measurements, that only matters where the measurements changed. */
const rebuilt = (h: House, was: House, now: House, from: number) => (from === 1 ? anyWall(h, was) : moved(h, was, now));
const moved = (h: House, was: House, now: House) => {
  const touched = <T extends { id: string }>(mine: T[], a: T[], b: T[], of: (x: T) => unknown) =>
    a.some((x) => { const n = b.find((y) => y.id === x.id), m = mine.find((y) => y.id === x.id); return n && !same(of(x), of(n)) && (!m || !same(of(x), of(m))); });
  return touched(h.walls, was.walls, now.walls, (w) => w) || touched(h.rooms, was.rooms, now.rooms, (r) => r.shape);
};
const anyWall = (h: House, was: House) =>
  !same(h.walls, was.walls) || !same(h.low, was.low) || !same(h.roof, was.roof) || h.rooms.some((r) => { const b = was.rooms.find((x) => x.id === r.id); return b ? !same(b.shape, r.shape) : r.shape.length > 0; });

function thingsIn(list: Thing[], then: House, now: House, room?: string): Thing[] {
  const was = now.things.some((t) => t.id === 'primary-cabinet') ? { ...then, things: then.things.flatMap((t) => (!t.optionId ? [t] : list.some((x) => x.id === t.id && x.optionId) ? [] : [{ ...t, optionId: null }])) } : then;
  const before = faces(was), after = faces(now);
  /** Whatever had its back to a wall still does. */
  const follow = (t: Thing): Thing => {
    const touches = (f: (typeof before)[number], by: number) => {
      const flat = isFlat(f.wall), c = flat ? t.x : t.y;
      return rotFrom(f) === t.rot && Math.abs((flat ? t.y : t.x) - f.at) < by && f.strips.some((s) => c >= s.c0 - 1 && c <= s.c1 + 1);
    };
    const f = before.find((x) => touches(x, 0.6)), to = f && after.filter((x) => x.room === f.room && touches(x, 14)).sort((a, b) => Math.abs(a.at - f.at) - Math.abs(b.at - f.at))[0];
    return to ? { ...t, ...(isFlat(to.wall) ? { y: to.at } : { x: to.at }) } : t;
  };
  const kept = list.flatMap((t): Thing[] => {
    const a = was.things.find((x) => x.id === t.id), b = now.things.find((x) => x.id === t.id);
    if (!a) return [follow(t)];
    const d = diff(asJson(a), asJson(t));
    if (!b) return Object.keys(d).length ? [follow(t)] : [];
    const n = patch(asJson(b), d) as unknown as Thing;
    // A product stays the kind of thing it was picked for.
    if (t.optionId && t.category !== n.category) return [follow(t)];
    return ['x', 'y', 'rot'].some((k) => k in d) ? [follow(n)] : [n];
  });
  const has = (id?: string) => kept.some((t) => t.id === id);
  // Someone who took out the cabinets doesn't want another one.
  const unwanted = new Set(was.things.filter((t) => now.things.some((x) => x.id === t.id) && !has(t.id) && (!room || roomOf(was, t, unknown) === room)).map((t) => t.category));
  const added = now.things.filter((t) => !was.things.some((x) => x.id === t.id) && !has(t.id) && !has(INSTEAD_OF[t.id]) && !unwanted.has(t.category) && (!t.on || has(t.on)) && (!room || roomOf(now, t, unknown) === room));
  return [...kept, ...added].map((t) => { if (!t.on || [...kept, ...added].some((x) => x.id === t.on)) return t; const n = { ...t }; delete n.on; return n; });
}

/** Onto the latest measurements, from the ones it started with. */
export function carry(h: House, combos: Combo[] = [], from = 1): { house: House; combos: Combo[] } {
  if (from >= PICKED) return step(h, combos, from, PLAN);
  const then = step(h, combos, from, PICKED);
  return step(then.house, then.combos, PICKED, PLAN);
}

function step(h: House, combos: Combo[], from: number, to: number): { house: House; combos: Combo[] } {
  const was = houseAt(from), now = houseAt(to), own = rebuilt(h, was, now, from), split = from === 1;
  if (own && !split) return { house: h, combos };
  if (own) {
    // It's their own layout now, so it stays where they put it. The front wall still comes in three pieces.
    const walls = h.walls.flatMap((w): Wall[] => {
      if (w.id !== 'front' || !isFlat(w)) return [w];
      const cuts = [w.a[0], 119, 331, w.b[0]], y = w.a[1];
      return PIECES.front.flatMap((id, i) => (cuts[i + 1] - cuts[i] > 1 ? [{ ...w, id, a: [cuts[i], y], b: [cuts[i + 1], y] } as Wall] : []));
    });
    return { house: { ...h, walls, openings: openingsIn(walls, h.openings), rooms: h.rooms.map((r) => ({ ...r, cover: coverIn(r.cover) })) }, combos: combos.map((c) => ({ ...c, cover: coverIn(c.cover) })) };
  }
  const merge = <T extends { id: string }>(list: T[], a: T[], b: T[]) => list.map((x) => { const p = a.find((q) => q.id === x.id), q = b.find((y) => y.id === x.id); return p && q ? (patch(asJson(q), diff(asJson(p), asJson(x))) as unknown as T) : x; });
  const openings = merge(h.openings, was.openings, now.openings), rooms = merge(h.rooms, from === PICKED ? was.rooms.map((r) => (r.id === BATH ? { ...r, cover: {}, extras: [] } : r)) : was.rooms, now.rooms), things = thingsIn(h.things, was, now);
  const others = (cover: (c: Room['cover']) => Room['cover']) => combos.map((c) => ({ ...c, cover: cover(c.cover), things: thingsIn(c.things, was, now, c.roomId) }));
  if (!split) return { house: { walls: merge(h.walls, was.walls, now.walls), low: h.low, roof: h.roof, openings, rooms, things }, combos: others((c) => c) };
  return {
    house: {
      walls: now.walls, low: now.low, roof: now.roof, openings: openingsIn(now.walls, openings),
      rooms: rooms.map((r) => ({ ...r, cover: coverIn(h.rooms.find((x) => x.id === r.id)!.cover) })), things,
    },
    combos: others(coverIn),
  };
}
