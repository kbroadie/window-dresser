/** What differs between two plain objects, and putting it back on. */

export type Json = Record<string, unknown>;
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const asJson = (v: unknown) => v as Json;

/** Keys that changed, with null standing in for "removed". */
export function diff(base: Json, next: Json): Json {
  const out: Json = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) if (!same(base[k], next[k])) out[k] = next[k] === undefined ? null : next[k];
  return out;
}

export function patch(base: Json, d: Json): Json {
  const out = { ...base };
  for (const [k, v] of Object.entries(d)) {
    if (v === null && k !== 'optionId') delete out[k];
    else out[k] = v;
  }
  return out;
}
