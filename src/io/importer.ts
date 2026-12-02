import Papa from 'papaparse';
import { categoryDef, guessCategory, isCovering } from '../model/categories';
import { defaultQty } from '../model/budget';
import { toHsl } from '../model/color';
import type { Option, Project, Textures } from '../model/types';
import { compact, completeOption, draftSchema, parseProject, parseTextures, today, type Draft } from './schema';
import { colorFromName, parseSpecs, sizeFromName, specsToSize } from './specs';
import { draftFromUrl, productKey, safeUrl, storeName } from './urls';

export type ImportKind = 'urls' | 'csv' | 'json' | 'capture' | 'specs' | 'backup' | 'empty';

export interface ParsedImport {
  kind: ImportKind;
  drafts: Draft[];
  errors: string[];
  backup?: { project: Project; textures: Textures };
}

/** CSV headings people are likely to use, mapped to our fields. */
const HEADINGS: Record<string, string> = {
  id: 'id', category: 'category', type: 'category', name: 'name', product: 'name', title: 'name', description: 'name',
  brand: 'brand', model: 'model', modelnumber: 'model', modelno: 'model', sku: 'model', store: 'store', retailer: 'store',
  url: 'url', link: 'url', producturl: 'url', imageurl: 'imageUrl', image: 'imageUrl', photo: 'imageUrl',
  price: 'price', cost: 'price', unitprice: 'price', unit: 'unit',
  sqftperunit: 'sqFtPerUnit', sqftperbox: 'sqFtPerUnit', coverage: 'sqFtPerUnit', qty: 'qty', quantity: 'qty',
  width: 'w', widthin: 'w', sizew: 'w', w: 'w', height: 'h', heightin: 'h', sizeh: 'h', h: 'h', sizeinw: 'w', sizeinh: 'h',
  depth: 'depthIn', depthin: 'depthIn', d: 'depthIn', swatch: 'swatch', color: 'swatch', colour: 'swatch', swatchcolor: 'swatch',
  notes: 'notes', note: 'notes', tags: 'tags', status: 'status', priceasof: 'priceAsOf', texturewidthin: 'textureWidthIn',
};

function toDraft(raw: unknown, label: string, errors: string[]): Draft | null {
  const r = draftSchema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    errors.push(`${label}: ${i.path.join('.') || 'row'} isn't usable (${i.message}).`);
    return null;
  }
  const d = compact(r.data) as Draft;
  if (!d.name && !d.url && !d.model) { errors.push(`${label}: needs at least a name, model or link.`); return null; }
  if (d.swatch) d.swatch = toHsl(d.swatch);
  // A texture photo lives on the device that uploaded it, so an imported id means nothing here.
  delete d.textureId;
  return d;
}

interface Capture { wd: 1; url?: string; title?: string; brand?: string; model?: string; price?: number | string; image?: string; specs?: string }
const isCapture = (v: unknown): v is Capture => typeof v === 'object' && v !== null && (v as Capture).wd === 1;

/** Captured pages whose size or color was only inferred from the name, so it must not replace a real one. */
const inferred = new WeakMap<Draft, string[]>();

function fromCapture(c: Capture): Draft {
  const url = safeUrl(c.url);
  const base = (url && draftFromUrl(url)) || {};
  const name = c.title?.trim() || base.name;
  const category = guessCategory(name ?? '');
  const specs = parseSpecs(`${name ?? ''}\n${c.specs ?? ''}`);
  const price = Number(String(c.price ?? '').replace(/[$,]/g, '')) || undefined;
  const size = specsToSize(specs, category);
  const draft: Draft = compact({
    ...base, name, category, swatch: colorFromName(name ?? ''), ...compact(sizeFromName(name ?? '', category, categoryDef(category).size)), unit: categoryDef(category).unit, qty: defaultQty(category),
    brand: c.brand?.trim() || specs.brand, model: c.model?.trim() || specs.model,
    price, imageUrl: safeUrl(c.image), sqFtPerUnit: isCovering(category) ? specs.sqFtPerUnit : undefined,
    ...compact(size),
    needsDetails: price ? undefined : true,
  });
  inferred.set(draft, size.sizeIn ? ['swatch'] : ['swatch', 'sizeIn']);
  return draft;
}

/** Accepts one JSON value, or several pasted one after another. */
function readJson(text: string): unknown[] | null {
  try { const v = JSON.parse(text); return Array.isArray(v) ? v : [v]; } catch { /* maybe one per line */ }
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  try { return lines.flatMap((l) => JSON.parse(l)); } catch { return null; }
}

export function parseImport(input: string): ParsedImport {
  const text = input.trim();
  const errors: string[] = [];
  if (!text) return { kind: 'empty', drafts: [], errors };

  if (/^[[{]/.test(text)) {
    const values = readJson(text);
    if (!values) return { kind: 'json', drafts: [], errors: ["This looks like JSON, but it has a mistake in it and can't be read."] };
    const first = values[0] as { app?: string; project?: unknown; textures?: unknown; catalog?: unknown[] } | undefined;
    if (values.length === 1 && first?.project) {
      try {
        return { kind: 'backup', drafts: [], errors, backup: { project: parseProject(first.project), textures: parseTextures(first.textures) } };
      } catch {
        return { kind: 'backup', drafts: [], errors: ['This is a backup file, but part of it is damaged, so nothing was changed.'] };
      }
    }
    const rows = values.length === 1 && Array.isArray(first?.catalog) ? first.catalog : values;
    const captured = rows.some(isCapture);
    const drafts = rows.map((v, i) => (isCapture(v) ? fromCapture(v) : toDraft(v, `Item ${i + 1}`, errors))).filter((d): d is Draft => !!d);
    return { kind: captured ? 'capture' : 'json', drafts, errors };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const urlOf = (l: string) => /https?:\/\/[^\s"'<>]+/.exec(l)?.[0];
  const looksLikeHeader = (l: string) => {
    const cells = l.split(/[,\t]/).map((c) => HEADINGS[c.toLowerCase().replace(/[^a-z]/g, '')]).filter(Boolean);
    return cells.length >= 2;
  };

  if (looksLikeHeader(lines[0]) && lines.length > 1) {
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true, skipEmptyLines: 'greedy',
      transformHeader: (h) => HEADINGS[h.toLowerCase().replace(/[^a-z]/g, '')] ?? h,
    });
    const drafts = parsed.data.map((row, i) => {
      const { w, h, ...rest } = row;
      const sizeIn = parseFloat(w) > 0 && parseFloat(h) > 0 ? { w: parseFloat(w), h: parseFloat(h) } : undefined;
      return toDraft({ ...rest, sizeIn }, `Row ${i + 2}`, errors);
    }).filter((d): d is Draft => !!d);
    return { kind: 'csv', drafts, errors };
  }

  const urls = lines.map(urlOf);
  if (urls.filter(Boolean).length >= lines.length / 2) {
    const seen = new Set<string>();
    const drafts: Draft[] = [];
    lines.forEach((_, i) => {
      const raw = urls[i];
      const d = raw && draftFromUrl(raw);
      if (!d) { errors.push(`Line ${i + 1} has no web address in it.`); return; }
      const key = productKey(d.url)!;
      if (!seen.has(key)) { seen.add(key); drafts.push(compact(d)); }
    });
    return { kind: 'urls', drafts, errors };
  }

  const specs = parseSpecs(text);
  const name = lines.find((l) => l.length > 12 && l.length < 200 && !/^(model|internet|sku|\$|specifications|dimensions)/i.test(l) && !/:\s|\t/.test(l)) ?? '';
  const category = guessCategory(name || text.slice(0, 400));
  const draft = compact({
    name: name || undefined, category, unit: categoryDef(category).unit, qty: defaultQty(category),
    price: specs.price, model: specs.model, brand: specs.brand, sqFtPerUnit: specs.sqFtPerUnit,
    url: safeUrl(text.match(/https?:\/\/[^\s"'<>]+/)?.[0]),
    ...compact(specsToSize(specs, category)),
  }) as Draft;
  if (draft.url) draft.store = storeName(draft.url);
  if (!Object.values(specs).some((v) => v !== undefined)) {
    return { kind: 'specs', drafts: [], errors: ['No links, table columns, sizes or prices found in this text.'] };
  }
  return { kind: 'specs', drafts: [draft], errors };
}

export interface PlannedImport {
  draft: Draft;
  /** The catalog item this will update, if there is one. */
  match?: Option;
  result: Option;
  changed: string[];
}

const normModel = (m?: string) => m?.toLowerCase().replace(/^(sku|model|item)\s*#?/, '').replace(/[^a-z0-9]/g, '') || undefined;

/** Match by id, then model number, then product link. Blank incoming fields never erase anything. */
export function planImport(catalog: Option[], drafts: Draft[]): PlannedImport[] {
  return drafts.map((draft) => {
    const model = normModel(draft.model), key = productKey(draft.url);
    const match =
      catalog.find((o) => draft.id && o.id === draft.id) ??
      catalog.find((o) => model && normModel(o.model) === model) ??
      catalog.find((o) => key && productKey(o.url) === key);
    if (!match) return { draft, result: completeOption(draft), changed: [] };
    // A draft made from an address alone only guesses at these, so keep what's already filled in.
    const guessed = draft.needsDetails ? new Set(['name', 'category', 'unit', 'qty', 'store', 'sizeIn', 'depthIn', 'swatch']) : new Set(['category', 'unit', 'qty', 'id', ...(inferred.get(draft) ?? [])]);
    const patch = Object.fromEntries(
      Object.entries(compact(draft)).filter(([k]) => k !== 'id' && k !== 'needsDetails' && !(guessed.has(k) && match[k as keyof Option] !== undefined)),
    ) as Draft;
    const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k as keyof Option]) !== JSON.stringify(match[k as keyof Option]));
    const result: Option = { ...match, ...patch };
    if (patch.price !== undefined) {
      result.priceAsOf = draft.priceAsOf ?? today();
      delete result.needsDetails;
    }
    return { draft, match, result, changed };
  });
}

export const CSV_TEMPLATE =
  'category,name,brand,model,store,url,imageUrl,price,unit,sqFtPerUnit,qty,width,height,depth,swatch,notes\n' +
  'Floor,Example tile,Brand,ABC-123,Home Depot,https://example.com/p/1,,59.99,box,18.5,floorBoxes,24,12,,"hsl(40, 30%, 88%)",Delete this row\n';
