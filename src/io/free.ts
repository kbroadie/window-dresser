import { SAMPLES } from '../data/samples';
import { ownSurface } from './address';
import { forget } from '../model/apply';
import type { Project } from '../model/types';

/** There used to be a library of free textures and models, and made-up finishes. Anything that wore one goes back to how it is now. */

const samples = new Set(SAMPLES.map((o) => o.id));
const gone = (p: unknown) => [...new Set(JSON.stringify(p).match(/"(?:lib|sample)-[\w-]+"/g))].map((s) => s.slice(1, -1)).filter((id) => !samples.has(id));

export const withoutFree = (p: Project): Project => gone(p).reduce(forget, p);
/** True for a saved project that still has some. */
export const hasFree = (raw: unknown) => gone(raw).length > 0 || ((raw as { catalog?: { look?: { maps?: { color?: unknown }; model?: string } }[] }).catalog ?? [])
  .some((o) => (o.look?.maps && !(typeof o.look.maps.color === 'string' && ownSurface(o.look.maps.color))) || (o.look?.model && !o.look.model.startsWith('file:')));
