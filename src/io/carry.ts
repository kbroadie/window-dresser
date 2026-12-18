import { defaultHouse, PLAN } from '../data/house';
import first from '../data/house-1.json';
import second from '../data/house-2.json';
import third from '../data/house-3.json';
import fourth from '../data/house-4.json';
import fifth from '../data/house-5.json';
import sixth from '../data/house-6.json';
import seventh from '../data/house-7.json';
import eighth from '../data/house-8.json';
import ninth from '../data/house-9.json';
import tenth from '../data/house-10.json';
import eleventh from '../data/house-11.json';
import twelfth from '../data/house-12.json';
import thirteenth from '../data/house-13.json';
import fourteenth from '../data/house-14.json';
import fifteenth from '../data/house-15.json';
import sixteenth from '../data/house-16.json';
import seventeenth from '../data/house-17.json';
import eighteenth from '../data/house-18.json';
import nineteenth from '../data/house-19.json';
import twentieth from '../data/house-20.json';
import twentyFirst from '../data/house-21.json';
import twentySecond from '../data/house-22.json';
import twentyThird from '../data/house-23.json';
import twentyFourth from '../data/house-24.json';
import twentyFifth from '../data/house-25.json';
import twentySixth from '../data/house-26.json';
import twentySeventh from '../data/house-27.json';
import twentyEighth from '../data/house-28.json';
import twentyNinth from '../data/house-29.json';
import thirtieth from '../data/house-30.json';
import thirtyFirst from '../data/house-31.json';
import thirtySecond from '../data/house-32.json';
import thirtyThird from '../data/house-33.json';
import thirtyFourth from '../data/house-34.json';
import thirtyFifth from '../data/house-35.json';
import thirtySixth from '../data/house-36.json';
import { rotFrom } from '../model/place';
import { faces, isFlat, wallSpan } from '../model/structure';
import { remap } from '../model/remap';
import type { House, Opening, Room, Thing, Wall } from '../model/types';
import { asJson, diff, patch, same } from './change';

/**
 * The house has been measured more than once. This moves a house that started from older measurements onto the latest,
 * and keeps everything someone changed: products, finishes, and things they added, moved or took out.
 */

/** The starting house as it was. */
export const houseAt = (plan: number): House => (plan >= PLAN ? defaultHouse() : (structuredClone([first, second, third, fourth, fifth, sixth, seventh, eighth, ninth, tenth, eleventh, twelfth, thirteenth, fourteenth, fifteenth, sixteenth, seventeenth, eighteenth, nineteenth, twentieth, twentyFirst, twentySecond, twentyThird, twentyFourth, twentyFifth, twentySixth, twentySeventh, twentyEighth, twentyNinth, thirtieth, thirtyFirst, thirtySecond, thirtyThird, thirtyFourth, thirtyFifth, thirtySixth][plan - 1] ?? first) as unknown as House));
/** Which measurements something saved started from. The first ones weren't marked. */
export const planOf = (plan: unknown) => (typeof plan === 'number' ? plan : 1);

/** Walls that have been in more than one piece since the second measurements. */
const PIECES: Record<string, string[]> = { front: ['front-stucco', 'front', 'front-block'], 'kitchen-entry': ['kitchen-entry', 'kitchen-notch'], bar: ['bar', 'bar-end'] };
const piecesOf = (id: string) => PIECES[id] ?? [id];
/** New things that are in the same spot as an old one. */
const INSTEAD_OF: Record<string, string> = { microwave: 'hood', 'kitchen-fan': 'kitchen-light', 'primary-wide-mirror': 'primary-mirror', 'primary-cabinet': 'primary-mirror', 'primary-vanity-light': 'primary-sconces', 'primary-light': 'primary-fan' };
/** Windows that came out of the bottom of a bigger one. */
const UNDER: Record<string, string> = { 'front-low-1': 'front-window-1', 'front-low-2': 'front-window-1', 'front-low-3': 'front-window-2' };
/** Through the fourth measurements, the house started with products in the primary bath. Anyone who still has them wants them. */
const PICKED = 4, BATH = 'primary-bath';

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

/** Things kept against the walls they stood against, where those have moved. */
export function thingsIn(list: Thing[], then: House, now: House): Thing[] {
  const was = now.things.some((t) => t.id === 'primary-cabinet') ? { ...then, things: then.things.flatMap((t) => (!t.optionId ? [t] : list.some((x) => x.id === t.id && x.optionId) ? [] : [{ ...t, optionId: null }])) } : then;
  const before = faces(was), after = faces(now), moved = remap(was, now);
  /** Whatever had its back to a wall still does, and everything keeps its place between the walls around it. */
  const follow = (t: Thing): Thing => {
    const f = against(t), x = moved.x(t.x, t.y), y = moved.y(t.y, t.x);
    return { ...t, x: f.x !== t.x ? f.x : x, y: f.y !== t.y ? f.y : y };
  };
  const against = (t: Thing): Thing => {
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
    // Moved from where the house had it: it moves as far from where the house has it now.
    if ('x' in d) n.x = b.x + t.x - a.x;
    if ('y' in d) n.y = b.y + t.y - a.y;
    return ['x', 'y', 'rot'].some((k) => k in d) ? [against(n)] : [n];
  });
  const has = (id?: string) => kept.some((t) => t.id === id);
  // Someone who took out the cabinets doesn't want another one.
  const unwanted = new Set(was.things.filter((t) => now.things.some((x) => x.id === t.id) && !has(t.id)).map((t) => t.category));
  const added = now.things.filter((t) => !was.things.some((x) => x.id === t.id) && !has(t.id) && !has(INSTEAD_OF[t.id]) && !unwanted.has(t.category) && (!t.on || has(t.on)));
  return [...kept, ...added].map((t) => { if (!t.on || [...kept, ...added].some((x) => x.id === t.on)) return t; const n = { ...t }; delete n.on; return n; });
}

/** Onto the latest measurements, from the ones it started with. A house that didn't start as it was measured, like the stripped one, says how it did. */
export const carry = (h: House, from = 1, started: Started = (q) => q): House => (from >= PICKED ? step(h, from, PLAN, started) : step(step(h, from, PICKED, started), PICKED, PLAN, started));
/** How a house started, from the house as it was measured then. */
type Started = (h: House, plan: number) => House;

/** Doors and windows found since, in the order the house has them. */
function added(mine: Opening[], was: House, now: House): Opening[] {
  const out = [...mine];
  now.openings.forEach((o, i) => {
    if (UNDER[o.id] || [...was.openings, ...out].some((x) => x.id === o.id) || !out.length) return;
    const after = i ? out.findIndex((x) => x.id === now.openings[i - 1].id) : -1;
    out.splice(after < 0 ? (i ? out.length : 0) : after + 1, 0, o);
  });
  return out;
}

/** Adds new windows where the one they were part of is still the size it was, in the order the house has them. */
function cut(mine: Opening[], was: House, now: House): Opening[] {
  const out = [...mine];
  now.openings.forEach((o, i) => {
    const over = now.openings.find((x) => x.id === UNDER[o.id]), own = out.find((x) => x.id === over?.id);
    if (!over || !own || [...was.openings, ...out].some((x) => x.id === o.id) || !(['wall', 'at', 'w', 'h', 'sill'] as const).every((k) => own[k] === over[k])) return;
    const after = out.findIndex((x) => x.id === now.openings[i - 1].id);
    out.splice(after < 0 ? out.length : after + 1, 0, o);
  });
  return out;
}

/** Adds what the house has gained since, such as a wall split in two or a new room, after what comes before it in the house, and drops what it has lost. */
function joined<T extends { id: string }>(mine: T[], was: T[], now: T[]): T[] {
  const out = mine.filter((x) => !was.some((q) => q.id === x.id) || now.some((q) => q.id === x.id));
  now.forEach((x, i) => {
    if (was.some((q) => q.id === x.id) || out.some((q) => q.id === x.id)) return;
    const before = now.slice(0, i).reverse().find((q) => out.some((o) => o.id === q.id));
    out.splice(before ? out.findIndex((o) => o.id === before.id) + 1 : out.length, 0, x);
  });
  return out;
}

function step(h: House, from: number, to: number, started: Started): House {
  const was = started(houseAt(from), from), now = started(houseAt(to), to), own = rebuilt(h, was, now, from), split = from === 1;
  if (own && !split) return h;
  if (own) {
    // It's their own layout now, so it stays where they put it. The front wall still comes in three pieces.
    const walls = h.walls.flatMap((w): Wall[] => {
      if (w.id !== 'front' || !isFlat(w)) return [w];
      const cuts = [w.a[0], 119, 331, w.b[0]], y = w.a[1];
      return PIECES.front.flatMap((id, i) => (cuts[i + 1] - cuts[i] > 1 ? [{ ...w, id, a: [cuts[i], y], b: [cuts[i + 1], y] } as Wall] : []));
    });
    return { ...h, walls, openings: openingsIn(walls, h.openings), rooms: h.rooms.map((r) => ({ ...r, cover: coverIn(r.cover) })) };
  }
  const merge = <T extends { id: string }>(list: T[], a: T[], b: T[]) => list.map((x) => { const p = a.find((q) => q.id === x.id), q = b.find((y) => y.id === x.id); return p && q ? (patch(asJson(q), diff(asJson(p), asJson(x))) as unknown as T) : x; });
  const openings = added(cut(merge(h.openings, was.openings, now.openings), was, now), was, now), rooms = joined(merge(h.rooms, from === PICKED ? was.rooms.map((r) => (r.id === BATH ? { ...r, cover: {} } : r)) : was.rooms, now.rooms), was.rooms, now.rooms), things = thingsIn(h.things, was, now);
  if (!split) return { walls: joined(merge(h.walls, was.walls, now.walls), was.walls, now.walls), low: merge(h.low, was.low, now.low), roof: same(h.roof, was.roof) ? now.roof : h.roof, openings, rooms, things };
  return {
    walls: now.walls, low: now.low, roof: now.roof, openings: openingsIn(now.walls, openings),
    rooms: rooms.map((r) => ({ ...r, cover: coverIn(h.rooms.find((x) => x.id === r.id)?.cover ?? r.cover) })), things,
  };
}
