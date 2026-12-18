import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { PLAN } from '../data/house';
import { startingCatalog, strip, upToDate } from '../data/defaultProject';
import { withoutFree } from './free';
import { oneFloor, usedIn } from '../model/apply';
import { keptOff } from '../model/place';
import type { House, Option, Project } from '../model/types';
import { houseAt, planOf } from './carry';
import { asJson, diff, patch, same, type Json } from './change';
import { parseHouse, parseOption } from './schema';

/** A link carries the whole design. To stay short enough to text, it only includes what differs from the starting house and products. */

export interface Shared { name: string; project: Project }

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

/** What differs from a starting house. */
function changes(base: House, project: Project): Json {
  const h: Json = {};
  // Notes are for the person who made them.
  const rooms = project.rooms.map((r) => { const n = { ...r }; delete n.notes; return n; });
  for (const k of LISTS) { const d = diffList(base[k], k === 'rooms' ? rooms : project[k]); if (d) h[k] = d; }
  if (!same(base.roof, project.roof)) h.roof = project.roof;
  return h;
}

export function encodeShare(project: Project, name: string): string {
  const used = usedIn(project), start = startingCatalog(), base = houseAt(PLAN);
  const options = project.catalog.filter((o) => used.has(o.id)).flatMap((o) => {
    const c: Partial<Option> = { ...o };
    // Files kept on this device can't travel in a link.
    if (c.look && !c.look.maps) delete c.look;
    for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'notes'] as const) delete c[k];
    const seed = start.find((s) => s.id === o.id);
    if (!seed) return [c];
    const plain: Partial<Option> = { ...seed };
    delete plain.notes;
    const d = diff(asJson(plain), asJson(c));
    return Object.keys(d).length ? [{ id: o.id, ...d }] : [];
  });
  // Measured from whichever starting house it is closer to, so the link stays short. `b` is 1 for the stripped one.
  const [link] = [0, 1].map((b) => compressToEncodedURIComponent(JSON.stringify({ v: 2, p: PLAN, n: name, ...(b ? { b } : {}), h: changes(b ? strip(base) : base, project), o: options }))).sort((a, b) => a.length - b.length);
  return link;
}

/** 'old' means it was made before the house was in 3D. */
export function decodeShare(code: string): Shared | 'old' | null {
  try {
    const raw = JSON.parse(decompressFromEncodedURIComponent(code) ?? '');
    if (raw?.v === 1) return 'old';
    if (raw?.v !== 2) return null;
    // Links made before the house was measured again only say what differed from the measurements of the time.
    const from = planOf(raw.p), start = houseAt(from), base = raw.b ? strip(start, from) : start, h = raw.h as Record<string, unknown>;
    const sentHouse: House = parseHouse({ ...Object.fromEntries(LISTS.map((k) => [k, patchList(base[k], h[k] as ListDiff | undefined)])), roof: h.roof ?? base.roof });
    const fresh = from < PLAN ? upToDate(sentHouse, from) : sentHouse, house = { ...fresh, things: keptOff(fresh, fresh.things) };
    const sent = new Map<string, Json>((raw.o as Json[]).map((o) => [String(o.id), o]));
    const ours = startingCatalog(), ids = new Set([...ours.map((s) => s.id), ...sent.keys()]);
    const catalog = [...ids].map((id) => { const seed = ours.find((s) => s.id === id); return parseOption(seed ? patch(asJson(seed), sent.get(id) ?? {}) : sent.get(id)); });
    return { name: String(raw.n ?? 'A shared house').slice(0, 200), project: withoutFree({ version: 2, plan: PLAN, ...oneFloor(house), catalog }) };
  } catch { return null; }
}

export const shareUrl = (project: Project, name: string) => `${location.origin}${location.pathname}#s=${encodeShare(project, name)}`;

export const readShareHash = (hash: string): Shared | 'old' | null | undefined => (hash.startsWith('#s=') ? decodeShare(hash.slice(3)) : undefined);
