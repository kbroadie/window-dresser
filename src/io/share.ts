import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { defaultHouse } from '../data/house';
import { SEED_OPTIONS } from '../data/defaultProject';
import { FILE } from '../library/address';
import { usedIn } from '../model/apply';
import type { House, Option, Project } from '../model/types';
import { parseHouse, parseOption } from './schema';

/** A link carries the whole design. To stay short enough to text, it only includes what differs from the starting house and products. */

export interface Shared { name: string; project: Project }

type Json = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const asJson = (v: unknown) => v as Json;

/** Keys that changed, with null standing in for "removed". */
function diff(base: Json, next: Json): Json {
  const out: Json = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) if (!same(base[k], next[k])) out[k] = next[k] === undefined ? null : next[k];
  return out;
}

function patch(base: Json, d: Json): Json {
  const out = { ...base };
  for (const [k, v] of Object.entries(d)) {
    if (v === null && k !== 'optionId') delete out[k];
    else out[k] = v;
  }
  return out;
}

const LISTS = ['walls', 'openings', 'rooms', 'low', 'things'] as const;
interface ListDiff { c?: Json; x?: string[] }

function diffList(base: { id: string }[], next: { id: string }[]): ListDiff | undefined {
  const changed: Json = {};
  for (const n of next) {
    const b = base.find((x) => x.id === n.id), d = b ? diff(asJson(b), asJson(n)) : asJson(n);
    if (Object.keys(d).length) changed[n.id] = d;
  }
  const gone = base.filter((b) => !next.some((n) => n.id === b.id)).map((b) => b.id);
  const out: ListDiff = { ...(Object.keys(changed).length ? { c: changed } : {}), ...(gone.length ? { x: gone } : {}) };
  return Object.keys(out).length ? out : undefined;
}

function patchList(base: { id: string }[], d: ListDiff | undefined): unknown[] {
  if (!d) return base;
  const changed = d.c ?? {};
  const kept = base.filter((b) => !d.x?.includes(b.id)).map((b) => (changed[b.id] ? patch(asJson(b), asJson(changed[b.id])) : b));
  return [...kept, ...Object.entries(changed).filter(([id]) => !base.some((b) => b.id === id)).map(([, v]) => v)];
}

export function encodeShare(project: Project, name: string): string {
  const base = defaultHouse(), used = usedIn(project), h: Json = {};
  // Notes and budgets are for the person who made it.
  const rooms = project.rooms.map((r) => { const n = { ...r }; delete n.notes; delete n.budget; return n; });
  const bare = base.rooms.map((r) => { const n = { ...r }; delete n.budget; return n; });
  for (const k of LISTS) { const d = k === 'rooms' ? diffList(bare, rooms) : diffList(base[k], project[k]); if (d) h[k] = d; }
  if (!same(base.roof, project.roof)) h.roof = project.roof;
  const options = project.catalog.filter((o) => used.has(o.id)).flatMap((o) => {
    const c: Partial<Option> = { ...o };
    // Files kept on this device can't travel in a link.
    if (c.look?.model?.startsWith(FILE)) { const { model: _, turn: __, ...rest } = c.look; if (rest.maps) c.look = rest; else delete c.look; }
    for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'setIds', 'tags', 'status', 'notes'] as const) delete c[k];
    const seed = SEED_OPTIONS.find((s) => s.id === o.id);
    if (!seed) return [c];
    const plain: Partial<Option> = { ...seed };
    for (const k of ['status', 'notes', 'tags'] as const) delete plain[k];
    const d = diff(asJson(plain), asJson(c));
    return Object.keys(d).length ? [{ id: o.id, ...d }] : [];
  });
  return compressToEncodedURIComponent(JSON.stringify({ v: 2, n: name, h, o: options }));
}

/** 'old' means it was made before the house was in 3D. */
export function decodeShare(code: string, mine: Project): Shared | 'old' | null {
  try {
    const raw = JSON.parse(decompressFromEncodedURIComponent(code) ?? '');
    if (raw?.v === 1) return 'old';
    if (raw?.v !== 2) return null;
    const base = defaultHouse(), h = raw.h as Record<string, unknown>;
    const house: House = parseHouse({ ...Object.fromEntries(LISTS.map((k) => [k, patchList(base[k], h[k] as ListDiff | undefined)])), roof: h.roof ?? base.roof });
    const sent = new Map<string, Json>((raw.o as Json[]).map((o) => [String(o.id), o]));
    const ids = new Set([...SEED_OPTIONS.map((s) => s.id), ...sent.keys()]);
    const catalog = [...ids].map((id) => { const seed = SEED_OPTIONS.find((s) => s.id === id); return parseOption(seed ? patch(asJson(seed), sent.get(id) ?? {}) : sent.get(id)); });
    return { name: String(raw.n ?? 'A shared house').slice(0, 200), project: { version: 2, ...house, catalog, sets: [], combos: [], settings: mine.settings, qtyOverrides: {} } };
  } catch { return null; }
}

export const shareUrl = (project: Project, name: string) => `${location.origin}${location.pathname}#s=${encodeShare(project, name)}`;

export const readShareHash = (hash: string, mine: Project): Shared | 'old' | null | undefined => (hash.startsWith('#s=') ? decodeShare(hash.slice(3), mine) : undefined);
