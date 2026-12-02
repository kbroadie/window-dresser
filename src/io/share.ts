import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { SEED_OPTIONS } from '../data/defaultProject';
import { defaultRooms } from '../data/rooms';
import type { Option, Project, Room, Settings, Slot } from '../model/types';
import { parseOption, parseRoom } from './schema';

/**
 * A link carries one room. To stay short enough to text, it only includes what
 * differs from the starting rooms and products.
 */

export interface Shared { name: string; room: Room; options: Option[]; settings: Pick<Settings, 'taxPct' | 'wastePct' | 'paintCoats'> }

type Json = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Keys that changed, with null standing in for "removed". */
function diff(base: Json, next: Json): Json {
  const out: Json = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (!same(base[k], next[k])) out[k] = next[k] === undefined ? null : next[k];
  }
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

const asJson = (v: unknown) => v as Json;

export function encodeShare(project: Project, room: Room, name = room.name): string {
  const base = defaultRooms().find((r) => r.id === room.id);
  let body: Json;
  const clean = (s: Slot): Slot => { const c = { ...s }; delete c.shortlist; return c; };
  if (base) {
    const { slots: baseSlots, ...baseRest } = base;
    const { slots, ...rest } = room;
    const changed: Json = {};
    for (const s of slots.map(clean)) {
      const b = baseSlots.find((x) => x.id === s.id);
      const d = b ? diff(asJson(b), asJson(s)) : asJson(s);
      if (Object.keys(d).length) changed[s.id] = d;
    }
    body = { b: base.id, r: diff(asJson(baseRest), asJson(rest)), s: changed, x: baseSlots.filter((b) => !slots.some((s) => s.id === b.id)).map((b) => b.id) };
  } else {
    body = { room: { ...room, slots: room.slots.map(clean) } };
  }

  const used = new Set(room.slots.flatMap((s) => [s.optionId, s.kind === 'surface' ? s.altOptionId : null]).filter(Boolean));
  const options = project.catalog.filter((o) => used.has(o.id)).flatMap((o) => {
    const c: Partial<Option> = { ...o };
    for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'setIds', 'tags', 'status'] as const) delete c[k];
    const seed = SEED_OPTIONS.find((s) => s.id === o.id);
    if (!seed) return [c];
    const { status: _s, ...seedRest } = seed;
    const d = diff(asJson(seedRest), asJson(c));
    return Object.keys(d).length ? [{ id: o.id, ...d }] : [];
  });

  const { taxPct, wastePct, paintCoats } = project.settings;
  return compressToEncodedURIComponent(JSON.stringify({ v: 1, n: name, ...body, o: options, t: [taxPct, wastePct, paintCoats] }));
}

export function decodeShare(code: string): Shared | null {
  try {
    const raw = JSON.parse(decompressFromEncodedURIComponent(code) ?? '');
    if (raw?.v !== 1) return null;
    let room: unknown = raw.room;
    if (raw.b) {
      const base = defaultRooms().find((r) => r.id === raw.b);
      if (!base) return null;
      const { slots, ...rest } = base;
      const kept = slots.filter((s) => !raw.x.includes(s.id)).map((s) => (raw.s[s.id] ? patch(asJson(s), raw.s[s.id]) : s));
      const added = Object.entries(raw.s as Json).filter(([id]) => !slots.some((s) => s.id === id)).map(([, s]) => s);
      room = { ...patch(asJson(rest), raw.r), slots: [...kept, ...added] };
    }
    const parsed = parseRoom(room);
    const sent = new Map<string, Json>((raw.o as Json[]).map((o) => [String(o.id), o]));
    const used = new Set(parsed.slots.flatMap((s) => [s.optionId, s.kind === 'surface' ? s.altOptionId : null]).filter((x): x is string => !!x));
    const options = [...used].flatMap((id) => {
      const seed = SEED_OPTIONS.find((s) => s.id === id);
      const extra = sent.get(id);
      if (!seed && !extra) return [];
      return [parseOption(seed ? patch(asJson(seed), extra ?? {}) : extra)];
    });
    const [taxPct, wastePct, paintCoats] = (raw.t as unknown[]).map((x) => Number(x) || 0);
    return { name: String(raw.n ?? parsed.name).slice(0, 200), room: parsed, options, settings: { taxPct, wastePct, paintCoats: paintCoats || 1 } };
  } catch { return null; }
}

export const shareUrl = (project: Project, room: Room, name?: string) =>
  `${location.origin}${location.pathname}#s=${encodeShare(project, room, name)}`;

export const readShareHash = (hash: string): Shared | null | undefined =>
  hash.startsWith('#s=') ? decodeShare(hash.slice(3)) : undefined;
