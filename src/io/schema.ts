import { z } from 'zod';
import { defaultQty } from '../model/budget';
import { categoryDef } from '../model/categories';
import { toHsl } from '../model/color';
import type { Option, Project, Room, Textures } from '../model/types';
import { safeUrl, storeName } from './urls';

/** Everything that arrives from outside (paste, file, share link) passes through here. */

const blank = (v: unknown) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v);
const text = z.preprocess((v) => (typeof v === 'number' ? String(v) : blank(v)), z.string().trim().max(2000).optional());
const num = z.preprocess((v) => {
  const b = blank(v);
  return typeof b === 'string' ? Number(b.replace(/[$,\s]/g, '')) : b;
}, z.number().finite().nonnegative().optional());
const pos = z.number().finite().positive().max(5000);
const bool = z.preprocess((v) => (typeof v === 'string' ? /^(true|yes|1)$/i.test(v) : (v ?? undefined)), z.boolean().optional());

const UNITS = ['each', 'box', 'case', 'roll', 'gallon', 'kit', 'allowance', 'sq ft', 'linear ft', 'sheet'] as const;
const GENS = ['terrazzo', 'limestone', 'marble', 'checker', 'wood', 'palm', 'cane', 'grasscloth', 'diamond', 'plaster'] as const;

const list = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(/[;,|]/).map((s) => s.trim()).filter(Boolean) : (v ?? undefined)),
  z.array(z.string().max(80)).max(50).optional(),
);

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
  scaleVerified: bool, checker: bool, isNone: bool, needsDetails: bool,
  status: z.enum(['considering', 'chosen', 'ordered', 'installed']).optional().catch(undefined),
  tags: list, setIds: list,
  notes: text, priceAsOf: text,
});
export type Draft = Partial<Option>;

/** Today where the user is, not in London. */
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Drop keys that are undefined, so merging never erases what's there. */
export const compact = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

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

const side = z.enum(['N', 'E', 'S', 'W']);
const n = z.number().finite().min(-5000).max(5000);
const rect = z.object({ wall: side, x: n, y: n, w: n, h: n });
const slotBase = {
  id: z.string(), label: z.string(), category: z.string(),
  optionId: z.string().nullable(),
  resolution: z.enum(['keep', 'none']).optional(),
  shortlist: z.array(z.string()).optional(),
  qty: z.number().nonnegative().optional(),
};
const layout = z.enum(['grid', 'half', 'diagonal', 'checker']).optional();
const slotSchema = z.discriminatedUnion('kind', [
  z.object({ ...slotBase, kind: z.literal('surface'), surface: z.union([z.literal('floor'), z.literal('ceiling'), side]), layout, turned: z.boolean().optional(), altOptionId: z.string().optional() }),
  z.object({ ...slotBase, kind: z.literal('zone'), rects: z.array(rect), layout, turned: z.boolean().optional() }),
  z.object({
    ...slotBase, kind: z.literal('object'),
    shape: z.enum(['toilet', 'vanity', 'tub', 'tubDoor', 'trim', 'faucet', 'mirror', 'sconce', 'fan', 'cabinetBase', 'cabinetUpper', 'sink', 'fridge', 'range', 'hood', 'dishwasher', 'washer', 'dryer', 'ceilingFan', 'ceilingLight', 'box']),
    mount: z.enum(['floor', 'wall', 'ceiling']), x: n, y: n,
    rot: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]), elev: n,
    size: z.object({ w: pos, d: pos, h: pos }), fixedSize: z.boolean().optional(),
    repeat: z.object({ count: z.number().int().min(1).max(12), spacing: n }).optional(),
    attachTo: z.string().optional(), locked: z.boolean().optional(), flip: z.boolean().optional(),
  }),
  z.object({ ...slotBase, kind: z.literal('item') }),
]);

export const roomSchema = z.object({
  id: z.string(), name: z.string().max(200),
  type: z.enum(['bath', 'bedroom', 'living', 'kitchen', 'laundry', 'hall', 'patio', 'other']),
  w: pos.min(12), d: pos.min(12),
  ceiling: z.object({ low: pos, high: pos, rise: z.union([z.literal('flat'), side]) }),
  openings: z.array(z.object({ id: z.string(), kind: z.enum(['door', 'window', 'cased']), wall: side, x: n, w: n, h: n, sill: n })).max(60),
  slots: z.array(slotSchema).max(300),
  floorSqFt: num, wallSqFt: num, budget: num,
  estimated: z.boolean().optional(), notes: z.string().max(4000).optional(),
  map: z.object({ x: n, y: n, w: n, h: n }),
});

export const parseRoom = (raw: unknown): Room => compact(roomSchema.parse(raw)) as Room;

export function parseOption(raw: unknown): Option {
  const o = completeOption(compact(draftSchema.parse(raw)) as Draft);
  return o;
}

const settingsSchema = z.object({
  taxPct: z.number().min(0).max(100), wastePct: z.number().min(0).max(100),
  paintCoats: z.number().min(1).max(10), budget: z.number().nonnegative().optional(), lastBackup: z.string().optional(),
});

export function parseProject(raw: unknown): Project {
  const p = z.object({
    version: z.literal(1), catalog: z.array(z.unknown()), rooms: z.array(z.unknown()).min(1),
    sets: z.array(z.object({ id: z.string(), name: z.string() })),
    combos: z.array(z.object({ id: z.string(), roomId: z.string(), name: z.string(), savedAt: z.string(), room: z.unknown() })),
    settings: settingsSchema, qtyOverrides: z.record(z.string(), z.number().nonnegative()),
  }).parse(raw);
  return {
    ...p,
    catalog: p.catalog.map(parseOption),
    rooms: p.rooms.map(parseRoom),
    combos: p.combos.map((c) => ({ ...c, room: parseRoom(c.room) })),
  };
}

export const parseTextures = (raw: unknown): Textures =>
  z.record(z.string(), z.object({ src: z.string().startsWith('data:image/'), w: pos.max(20000), h: pos.max(20000) })).parse(raw ?? {});
