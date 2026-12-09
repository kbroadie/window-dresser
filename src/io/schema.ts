import { z } from 'zod';
import { ownSurface, safeAsset } from './address';
import { withoutFree } from './free';
import { PLAN } from '../data/house';
import { defaultQty } from '../model/budget';
import { categoryDef, RENAMED, renamed } from '../model/categories';
import { toHsl } from '../model/color';
import type { Combo, House, Option, Project, Room, Textures, Thing } from '../model/types';
import { carry, planOf } from './carry';
import { fromOld, type OldRoom } from './old';
import { safeUrl, storeName } from './urls';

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

const UNITS = ['each', 'box', 'case', 'roll', 'gallon', 'kit', 'allowance', 'sq ft', 'linear ft', 'sheet'] as const;
const GENS = ['terrazzo', 'limestone', 'marble', 'checker', 'wood', 'palm', 'cane', 'grasscloth', 'diamond', 'plaster', 'carpet', 'block', 'grain', 'veneer', 'stripe', 'damask', 'persian', 'wainscot', 'clouds'] as const;

const list = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(/[;,|]/).map((s) => s.trim()).filter(Boolean) : (v ?? undefined)),
  z.array(z.string().max(80)).max(50).optional(),
);

const surface = z.string().refine(ownSurface), side = z.number().positive().max(2400);
const mapsSchema = z.object({ color: surface, normal: surface.optional(), rough: surface.optional(), w: side, h: side }).transform((m) => compact(m)).optional().catch(undefined);
const lookSchema = z.object({ model: z.string().refine(safeAsset).optional().catch(undefined), maps: mapsSchema, turn: z.number().min(0).max(360).optional() })
  .transform((l) => compact(l)).refine((l) => !!(l.model || l.maps)).optional().catch(undefined);

export const draftSchema = z.object({
  id: text, category: text, name: text, brand: text, model: text, store: text,
  url: text.transform(safeUrl),
  imageUrl: text.transform(safeUrl),
  price: num,
  unit: z.preprocess((v) => (typeof v === 'string' ? v.trim().toLowerCase() || undefined : (v ?? undefined)), z.enum(UNITS).optional().catch(undefined)),
  sqFtPerUnit: num.transform((n) => n || undefined),
  qty: z.preprocess((v) => {
    const b = blank(v);
    return typeof b === 'string' && !Number.isNaN(Number(b)) ? Number(b) : (b ?? undefined);
  }, z.union([z.number().nonnegative(), z.enum(['floorBoxes', 'coverage'])]).optional()),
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
  look: lookSchema, form: text, bedding: z.string().max(60).transform((c) => toHsl(c)).optional(), kelvin: z.number().min(1500).max(7000).optional(), crown: z.number().min(1).max(12).optional(), sample: bool,
  scaleVerified: bool, checker: bool, isNone: bool, needsDetails: bool,
  status: z.enum(['considering', 'chosen', 'ordered', 'installed']).optional().catch(undefined),
  tags: list, setIds: list,
  notes: text, priceAsOf: text,
});
export type Draft = Partial<Option>;

/** Today where the user is, not in London. */
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;


/** Fill in what a draft leaves out. */
export function completeOption(d: Draft): Option {
  const category = d.category ?? 'Other';
  return {
    unit: categoryDef(category).unit,
    qty: defaultQty(category),
    ...compact(d),
    id: d.id ?? newId('opt'),
    category,
    name: d.name ?? 'Untitled product',
    store: d.store ?? (d.url ? storeName(d.url) : 'Other'),
    price: d.price ?? 0,
    swatch: toHsl(d.swatch),
    status: d.status ?? 'considering',
    needsDetails: d.needsDetails ?? (d.price === undefined ? true : undefined),
    priceAsOf: d.priceAsOf ?? today(),
  };
}

const n = z.number().finite().min(-5000).max(5000);
const pt = z.tuple([n, n]);
const id = z.string().max(120);
const coverSchema = z.object({
  optionId: id.nullable(), layout: z.enum(['grid', 'half', 'diagonal', 'checker']).optional(), turned: z.boolean().optional(), altOptionId: id.optional(),
  area: z.object({ c0: z.number(), c1: z.number(), b: z.number(), t: z.number() }).optional(),
});
const extraSchema = z.object({ optionId: id, qty: z.number().nonnegative().max(9999).optional() });
const thingSchema = z.object({
  id, category: z.string().max(200), optionId: id.nullable(), x: n, y: n, rot: n, elev: n, size: z.object({ w: pos, d: pos, h: pos }), custom: z.boolean().optional(),
  repeat: z.object({ count: z.number().int().min(1).max(12), spacing: n }).optional(), on: id.optional(), flip: z.boolean().optional(), locked: z.boolean().optional(),
  name: z.string().max(200).optional(), now: z.string().max(60).transform((c) => toHsl(c)).optional(), corner: z.boolean().optional(), piece: z.string().max(40).optional(), through: z.boolean().optional(), boxes: z.array(pos).max(40).optional(), deep: pos.optional(), leg: z.object({ w: pos, d: pos }).optional(),
  topId: id.optional(), qty: z.number().nonnegative().max(9999).optional(),
});
const roomSchema = z.object({
  id, name: z.string().max(200), type: z.enum(['bath', 'bedroom', 'living', 'kitchen', 'laundry', 'hall', 'patio', 'outside', 'other']),
  shape: z.array(pt).max(80), sky: z.boolean().optional(), now: z.enum(['carpet', 'tile', 'bath-tile', 'vinyl', 'concrete']),
  cover: z.record(z.string(), coverSchema), trimId: id.optional(), extras: z.array(extraSchema).max(100),
  floorSqFt: num, wallSqFt: num, budget: num, notes: z.string().max(4000).optional(),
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

/** Kinds saved under their old names get their new ones. */
const newNames = <T extends { category: string }>(list: T[]) => list.map((t) => (RENAMED[t.category] ? { ...t, category: RENAMED[t.category] } : t));

const settingsSchema = z.object({
  taxPct: z.number().min(0).max(100), wastePct: z.number().min(0).max(100),
  paintCoats: z.number().min(1).max(10), budget: z.number().nonnegative().optional(), lastBackup: z.string().optional(),
});

const shared = {
  catalog: z.array(z.unknown()), sets: z.array(z.object({ id: z.string(), name: z.string() })),
  settings: settingsSchema, qtyOverrides: z.record(z.string(), z.number().nonnegative()),
};
const oldSchema = z.object({
  ...shared, version: z.literal(1),
  rooms: z.array(z.object({
    id, name: z.string().max(200), type: z.string(), budget: num, notes: z.string().max(4000).optional(),
    slots: z.array(z.object({
      kind: z.string(), category: z.string(), optionId: id.nullable(), surface: z.string().optional(), qty: z.number().nonnegative().optional(),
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
    return withoutFree({ version: 2, plan: PLAN, ...made, things: newNames(made.things), catalog, sets: p.sets, combos: [], settings: p.settings, qtyOverrides: p.qtyOverrides });
  }
  const p = z.object({
    ...shared, version: z.literal(2),
    combos: z.array(z.object({
      id, roomId: id, name: z.string().max(200), savedAt: z.string(), cover: z.record(z.string(), coverSchema), trimId: id.optional(), extras: z.array(extraSchema),
      things: z.array(thingSchema), walls: z.record(z.string(), pos.max(400)).optional(), shot: z.string().startsWith('data:image/').max(200000).optional(),
    })),
    // Presets from before they styled the whole interior only named a product for each part, and are left out.
    presets: z.array(z.unknown()).max(200).transform((list) => list.filter((x) => !!x && typeof x === 'object' && 'look' in x)).pipe(z.array(z.object({
      id, name: z.string().max(80), savedAt: z.string().max(40),
      look: z.object({
        rooms: z.record(id, z.object({ cover: z.record(z.string(), coverSchema), trimId: id.optional() })),
        things: z.record(id, z.object({ optionId: id.nullable(), topId: id.optional(), piece: z.string().max(40).optional() })), kitchen: z.array(thingSchema).max(200).optional(),
        doors: z.record(id, z.object({ optionId: id.nullable(), paintId: id.nullable().optional() })),
        furnish: z.array(thingSchema).max(400),
      }),
    }))).optional(),
    measured: z.array(z.discriminatedUnion('kind', [
      z.object({ id, kind: z.literal('across'), a: z.object({ room: id, face: id }), b: z.object({ room: id, face: id }), along: n, model: z.number().finite().min(0).max(5000), length: z.number().finite().min(0).max(5000) }),
      z.object({ id, kind: z.literal('height'), room: id, x: n, y: n, model: z.number().finite().min(0).max(5000), length: z.number().finite().min(0).max(5000) }),
    ])).max(500).optional(),
  }).parse(raw);
  const combos = p.combos.map((c) => ({ ...compact(c), things: c.things.map(compact) })) as Combo[], house = parseHouse(raw);
  const now = isRough(raw) ? carry(house, combos, planOf((raw as { plan?: unknown }).plan)) : { house, combos };
  return withoutFree({ ...now.house, things: newNames(now.house.things), ...p, plan: PLAN, catalog: p.catalog.map(parseOption), combos: now.combos.map((c) => ({ ...c, things: newNames(c.things) })) });
}

export const parseTextures = (raw: unknown): Textures =>
  z.record(z.string(), z.object({
    src: z.string().regex(/^data:(image\/|model\/gltf-binary;)/), w: pos.max(20000), h: pos.max(20000),
    normal: z.string().startsWith('data:image/').optional(), rough: z.string().startsWith('data:image/').optional(),
  })).parse(raw ?? {});
