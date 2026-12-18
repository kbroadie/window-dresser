import { z } from 'zod';
import { ownSurface, safeAsset } from './address';
import { withoutFree } from './free';
import { upToDate } from '../data/defaultProject';
import { PLAN } from '../data/house';
import { categoryDef, RENAMED, renamed } from '../model/categories';
import { toHsl } from '../model/color';
import { keptOff } from '../model/place';
import type { House, HouseKind, Option, Project, Room, Textures, Thing } from '../model/types';
import { planOf } from './carry';
import { fromOld, type OldRoom } from './old';

/** Everything that arrives from outside (paste, file, share link) passes through here. */

/** Drop keys that are undefined, so merging never erases what's there. */
export const compact = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const blank = (v: unknown) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v);
const text = z.preprocess((v) => (typeof v === 'number' ? String(v) : blank(v)), z.string().trim().max(2000).optional());
const num = z.preprocess((v) => {
  const b = blank(v);
  return typeof b === 'string' ? Number(b.replace(/[$,\s]/g, '')) : b;
}, z.number().finite().nonnegative().optional());
const pos = z.number().finite().positive().max(5000);
const bool = z.preprocess((v) => (typeof v === 'string' ? /^(true|yes|1)$/i.test(v) : (v ?? undefined)), z.boolean().optional());

const GENS = ['terrazzo', 'limestone', 'marble', 'checker', 'wood', 'palm', 'cane', 'grasscloth', 'diamond', 'plaster', 'carpet', 'block', 'grain', 'veneer'] as const;

const surface = z.string().refine(ownSurface), side = z.number().positive().max(2400);
const mapsSchema = z.object({ color: surface, normal: surface.optional(), rough: surface.optional(), w: side, h: side }).transform((m) => compact(m)).optional().catch(undefined);
const lookSchema = z.object({ model: z.string().refine(safeAsset).optional().catch(undefined), maps: mapsSchema, turn: z.number().min(0).max(360).optional() })
  .transform((l) => compact(l)).refine((l) => !!(l.model || l.maps)).optional().catch(undefined);

const draftSchema = z.object({
  id: text, category: text, name: text, brand: text, model: text,
  sizeIn: z.object({ w: pos, h: pos }).optional().catch(undefined),
  depthIn: num.transform((n) => n || undefined),
  swatch: text,
  textureId: text,
  textureWidthIn: num, textureHeightIn: num,
  textureMode: z.enum(['seamless', 'mirror', 'single']).optional().catch(undefined),
  halfDrop: bool,
  gen: z.object({
    kind: z.enum(GENS), colors: z.array(z.string()).min(1).max(8).transform((c) => c.map((x) => toHsl(x))),
    widthIn: pos.min(0.5).max(240), featureIn: pos.min(0.1).max(240), seed: z.number().finite(),
  }).optional().catch(undefined),
  look: lookSchema, form: text, bedding: z.string().max(60).transform((c) => toHsl(c)).optional(),
  scaleVerified: bool, checker: bool, isNone: bool, notes: text,
});
export type Draft = Partial<Option>;

/** Today where the user is, not in London. */
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;


/** Fill in what a draft leaves out. */
export const completeOption = (d: Draft): Option => ({
  ...compact(d), id: d.id ?? newId('opt'), category: d.category ?? 'Other', name: d.name ?? 'Untitled product', swatch: toHsl(d.swatch),
});

const n = z.number().finite().min(-5000).max(5000);
const pt = z.tuple([n, n]);
const id = z.string().max(120);
const coverSchema = z.object({
  optionId: id.nullable(), layout: z.enum(['grid', 'half', 'diagonal', 'checker']).optional(), turned: z.boolean().optional(), altOptionId: id.optional(),
  area: z.object({ c0: z.number(), c1: z.number(), b: z.number(), t: z.number() }).optional(),
});
const hang = z.number().min(0).max(60);
const thingSchema = z.object({
  id, category: z.string().max(200), optionId: id.nullable(), x: n, y: n, rot: n, elev: n, size: z.object({ w: pos, d: pos, h: pos }), custom: z.boolean().optional(),
  repeat: z.object({ count: z.number().int().min(1).max(12), spacing: n }).optional(), on: id.optional(), flip: z.boolean().optional(), locked: z.boolean().optional(),
  name: z.string().max(200).optional(), now: z.string().max(60).transform((c) => toHsl(c)).optional(), corner: z.boolean().optional(), piece: z.string().max(40).optional(), over: z.object({ left: hang, right: hang, front: hang, back: hang }).optional(), boxes: z.array(pos).max(40).optional(), deep: pos.optional(), leg: z.object({ w: pos, d: pos }).optional(),
  topId: id.optional(),
});
const roomSchema = z.object({
  id, name: z.string().max(200), type: z.enum(['bath', 'bedroom', 'living', 'kitchen', 'laundry', 'hall', 'patio', 'outside', 'other']),
  shape: z.array(pt).max(80), sky: z.boolean().optional(), now: z.enum(['carpet', 'tile', 'bath-tile', 'vinyl', 'concrete']),
  cover: z.record(z.string(), coverSchema), trimId: id.optional(), notes: z.string().max(4000).optional(),
});
const houseSchema = z.object({
  walls: z.array(z.object({ id, a: pt, b: pt, t: pos.max(40), h: pos.optional() }).refine((w) => w.a[0] === w.b[0] || w.a[1] === w.b[1])).min(1).max(300),
  openings: z.array(z.object({
    id, wall: id, kind: z.enum(['door', 'slider', 'closet', 'window', 'cased', 'garage']), at: n, w: pos, h: pos, sill: n, hinge: z.enum(['lo', 'hi']).optional(),
    swing: z.enum(['-', '+']).optional(), sloped: z.boolean().optional(), rail: n.optional(), frosted: z.boolean().optional(), opens: z.enum(['fixed', 'slide', 'pair']).optional(), optionId: id.nullable().optional(), paintId: id.nullable().optional(),
  })).max(300),
  rooms: z.array(roomSchema).min(1).max(100),
  low: z.array(z.object({ id, x0: n, y0: n, x1: n, y1: n, h: pos })).max(60),
  roof: z.object({ x: n, low: pos, left: z.number().min(0).max(1), right: z.number().min(0).max(1) }),
  things: z.array(thingSchema).max(1500),
});

export const parseHouse = (raw: unknown): House => {
  const h = houseSchema.parse(raw);
  return { ...h, rooms: h.rooms.map(compact) as Room[], things: h.things.map(compact) as Thing[] };
};

export function parseOption(raw: unknown): Option {
  const o = completeOption(compact(draftSchema.parse(raw)) as Draft);
  return { ...o, category: renamed(o.category) };
}

/** Kinds saved under their old names get their new ones, and a thing of a kind there isn't any more is left out. */
const placed = (list: Thing[]) => list.map((t) => (RENAMED[t.category] ? { ...t, category: RENAMED[t.category] } : t)).filter((t) => categoryDef(t.category).kind === 'object');

const oldSchema = z.object({
  catalog: z.array(z.unknown()), version: z.literal(1),
  rooms: z.array(z.object({
    id, name: z.string().max(200), type: z.string(), notes: z.string().max(4000).optional(),
    slots: z.array(z.object({
      kind: z.string(), category: z.string(), optionId: id.nullable(), surface: z.string().optional(),
      layout: z.enum(['grid', 'half', 'diagonal', 'checker']).optional(), turned: z.boolean().optional(), altOptionId: id.optional(),
    })),
  })).min(1),
});

/** True for projects saved before there was a house to walk through. */
export const isOld = (raw: unknown) => (raw as { version?: unknown } | null)?.version === 1;

/** True for projects that started from older measurements of the house. */
export const isRough = (raw: unknown) => { const p = raw as { version?: unknown; plan?: unknown } | null; return p?.version === 2 && planOf(p.plan) < PLAN; };

export function parseProject(raw: unknown): Project {
  if (isOld(raw)) {
    const p = oldSchema.parse(raw), catalog = p.catalog.map(parseOption);
    const made = fromOld(p.rooms as OldRoom[], catalog);
    return withoutFree({ version: 2, plan: PLAN, ...made, things: placed(made.things), catalog });
  }
  // What an older project also kept, like prices, sets, saved looks and presets, is left behind here.
  const p = z.object({
    catalog: z.array(z.unknown()), version: z.literal(2),
    measured: z.array(z.discriminatedUnion('kind', [
      z.object({ id, kind: z.literal('across'), a: z.object({ room: id, face: id }), b: z.object({ room: id, face: id }), along: n, model: z.number().finite().min(0).max(5000), length: z.number().finite().min(0).max(5000) }),
      z.object({ id, kind: z.literal('height'), room: id, x: n, y: n, model: z.number().finite().min(0).max(5000), length: z.number().finite().min(0).max(5000) }),
    ])).max(500).optional(),
  }).parse(raw);
  const sent = parseHouse(raw), house = isRough(raw) ? upToDate(sent, planOf((raw as { plan?: unknown }).plan)) : sent;
  return withoutFree({ ...house, things: keptOff(house, placed(house.things)), version: 2, plan: PLAN, catalog: p.catalog.map(parseOption).filter((o) => categoryDef(o.category).kind !== 'none'), ...(p.measured?.length ? { measured: p.measured } : {}) });
}

export const parseTextures = (raw: unknown): Textures =>
  z.record(z.string(), z.object({
    src: z.string().regex(/^data:(image\/|model\/gltf-binary;)/), w: pos.max(20000), h: pos.max(20000),
    normal: z.string().startsWith('data:image/').optional(), rough: z.string().startsWith('data:image/').optional(),
  })).parse(raw ?? {});

/** A backup file: both houses, which one was showing, and the photos. One from before there were two has only the one. */
export function parseBackup(text: string): { house?: HouseKind; project: Project; other?: Project; textures: Textures } | null {
  try {
    const raw = JSON.parse(text) as { house?: unknown; project?: unknown; other?: unknown; textures?: unknown };
    if (!raw?.project) return null;
    const house = raw.house === 'now' || raw.house === 'stripped' ? raw.house : undefined;
    return { house, project: parseProject(raw.project), ...(house && raw.other ? { other: parseProject(raw.other) } : {}), textures: parseTextures(raw.textures) };
  } catch { return null; }
}
