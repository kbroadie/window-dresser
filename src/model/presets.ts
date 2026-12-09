import { openingCategory, openingRooms, put, relaid } from './apply';
import { makeLookup } from './budget';
import { WALL_AREA } from './categories';
import { blockedBy } from './place';
import { faces, OUTSIDE } from './structure';
import { shapeOf } from './things';
import type { Lookup, Opening, Preset, Project, Room, Thing } from './types';

/**
 * A whole-house look: one product for each part of the house, put on all of it at once.
 * The parts are floors, bath floors, wall paint, a kind of thing such as cabinets or towel bars, the counters, the backsplash, and doors.
 */
export const PARTS = [
  'Floor', 'Bath floor', 'Wall paint', 'Cabinets', 'Cupboards', 'Tall cabinet', 'Countertop', 'Backsplash', 'Kitchen faucet',
  'Vanity', 'Sink faucet', 'Tub/shower trim', 'Towel bar', 'Toilet paper holder', 'Sconces', 'Interior door', 'Closet door',
] as const;
export type Part = (typeof PARTS)[number];

const indoors = (r: Room) => r.shape.length > 0 && !r.sky;
/** Rooms whose floor gets wet. */
const wet = (r: Room) => r.type === 'bath' || r.type === 'laundry';
/** Counters on cabinets and bars, not on a vanity. */
const counters = (t: Thing) => ['cabinetBase', 'ledge'].includes(shapeOf(t));
/** Part of a wall covered with what a part of the kitchen uses, like the backsplash, or a cabinet front run up a wall. */
const areaOf = (t: Thing, lookup: Lookup) => (t.category === WALL_AREA ? lookup(t.optionId)?.category : undefined);
/** Doors inside the house: the front door keeps its own. */
const inside = (p: Project, o: Opening, part: string) => openingCategory(o) === part && !openingRooms(p, o).includes(OUTSIDE);

/** Every part of the house a preset can change, that this house has. */
function where(p: Project, lookup: Lookup): Partial<Record<Part, () => string | null | undefined>> {
  const rooms = p.rooms.filter(indoors), dry = rooms.filter((r) => !wet(r)), baths = rooms.filter(wet);
  const thing = (f: (t: Thing) => boolean, get: (t: Thing) => string | null | undefined = (t) => t.optionId) => { const t = p.things.find(f); return t && (() => get(t) ?? null); };
  const door = (part: string) => { const o = p.openings.find((x) => inside(p, x, part)); return o && (() => o.optionId ?? null); };
  const out: Partial<Record<Part, () => string | null | undefined>> = {
    Floor: dry.length ? () => (dry.find((r) => r.type === 'living') ?? dry[0]).cover.floor?.optionId ?? null : undefined,
    'Bath floor': baths.length ? () => baths[0].cover.floor?.optionId ?? null : undefined,
    'Wall paint': rooms.length ? () => {
      // The paint most rooms have.
      const n = new Map<string | null, number>();
      for (const r of rooms) { const k = r.cover.walls?.optionId ?? null; n.set(k, (n.get(k) ?? 0) + 1); }
      return [...n].sort((a, b) => b[1] - a[1])[0][0];
    } : undefined,
    Countertop: thing(counters, (t) => t.topId),
    Backsplash: thing((t) => areaOf(t, lookup) === 'Backsplash'),
    'Interior door': door('Interior door'), 'Closet door': door('Closet door'),
  };
  for (const part of PARTS) if (!(part in out)) out[part] = thing((t) => t.category === part);
  return out;
}

/** What the house has now, as a preset. */
export function presetOf(p: Project): Preset['picks'] {
  const lookup = makeLookup(p.catalog), picks: Preset['picks'] = {};
  for (const [part, get] of Object.entries(where(p, lookup))) if (get) picks[part] = get() ?? null;
  return picks;
}

/** True when the house has every pick of a preset where it has a place for it. */
export function wears(p: Project, picks: Preset['picks']): boolean {
  const now = presetOf(p), parts = Object.keys(picks).filter((k) => k in now);
  return parts.length > 0 && parts.every((k) => now[k] === picks[k]);
}

/**
 * Put a preset on the whole house. A picked product that is gone is skipped.
 * Something that would run into a wall or another thing at its new size keeps what it had, and is named in `kept`.
 */
export function withPreset(p: Project, picks: Preset['picks']): { project: Project; kept: string[] } {
  const lookup = makeLookup(p.catalog), kept: string[] = [];
  let q: Project = { ...p, rooms: p.rooms.map((r) => ({ ...r, cover: { ...r.cover } })), things: p.things.map((t) => ({ ...t })), openings: p.openings.map((o) => ({ ...o })) };
  const usable = (id: string | null) => id === null || !!lookup(id);
  const floor = (r: Room, id: string | null) => { const next = relaid(r.cover.floor, lookup(id), id); if (id) r.cover.floor = next; else delete r.cover.floor; };
  const set = (t: Thing, id: string | null) => { t.optionId = id; delete t.qty; };
  for (const part of PARTS) {
    if (!(part in picks)) continue;
    const id = picks[part];
    if (!usable(id)) continue;
    switch (part) {
      case 'Floor': for (const r of q.rooms) if (indoors(r) && (!wet(r) || !('Bath floor' in picks))) floor(r, id); break;
      case 'Bath floor': for (const r of q.rooms) if (indoors(r) && wet(r)) floor(r, id); break;
      case 'Wall paint': {
        const face = faces(q).find((f) => q.rooms.some((r) => r.id === f.room && indoors(r)));
        if (face) q = put(q, { kind: 'wall', room: face.room, face: face.id }, 'house', 'Wall paint', id) ?? q;
        break;
      }
      case 'Countertop': for (const t of q.things) if (counters(t)) { if (id) t.topId = id; else delete t.topId; } break;
      case 'Backsplash': for (const t of q.things) if (areaOf(t, lookup) === 'Backsplash') set(t, id); break;
      case 'Interior door': case 'Closet door': for (const o of q.openings) if (inside(q, o, part)) o.optionId = id; break;
      default:
        for (const t of q.things) {
          // A cabinet front carried up a wall changes with the cabinets.
          if (part === 'Cabinets' && areaOf(t, lookup) === 'Cabinets') { if (id) set(t, id); continue; }
          if (t.category !== part || t.optionId === id) continue;
          const was = { ...t }, next = { ...t, optionId: id };
          if (!t.custom && blockedBy(q, next, lookup) && !blockedBy(q, was, lookup)) { kept.push(t.name ?? lookup(t.optionId)?.name ?? part); continue; }
          set(t, id);
        }
    }
  }
  return { project: q, kept };
}
