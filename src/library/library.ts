import { categoryDef } from '../model/categories';
import { formatHsl } from '../model/color';
import { completeOption } from '../io/schema';
import type { Look, Option } from '../model/types';

/** Free textures and 3D models, all CC0, from places that don't ask for an account. */

export type Group = 'wood' | 'tile' | 'stone' | 'brick' | 'plaster' | 'fabric' | 'carpet' | 'pattern';
export const GROUPS: Record<Group, string> = { wood: 'Wood', tile: 'Tile', stone: 'Stone', brick: 'Brick', plaster: 'Plaster and concrete', fabric: 'Fabric and leather', carpet: 'Carpet', pattern: 'Wallpaper' };

/** One line of public/library/index.json, which scripts/library/build.mjs makes. */
export interface Item {
  id: string;
  name: string;
  /** A texture's kind of material, with how wide and tall one picture is. */
  group?: Group;
  /** Or what a model is, with its width, depth and height. */
  category?: string;
  size: number[];
  words?: string;
  color?: [number, number, number];
  /** The color, bump and roughness pictures. Empty for one it doesn't have. */
  files?: string[];
  turn?: number;
  /** Its source doesn't say how big it is, so the size was judged from how it looks. */
  guess?: boolean;
  page?: string;
}

interface Source { name: string; site: string; page: (id: string, page?: string) => string; thumb: (id: string, item: Item) => string; map?: (id: string, file: string) => string; model?: (id: string) => string }
const copies = (dir: string) => ({
  thumb: (id: string) => `library/${dir}/${id}.webp`, map: (id: string, file: string) => `library/${dir}/${id}-${file}.webp`, model: (id: string) => `library/${dir}/${id}.glb`,
});
export const SOURCES: Record<string, Source> = {
  polyhaven: {
    name: 'Poly Haven', site: 'https://polyhaven.com', page: (id) => `https://polyhaven.com/a/${id}`,
    thumb: (id) => `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256&format=webp`,
    map: (id, file) => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${id}/${file}`, model: (id) => `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${id}/${id}_1k.gltf`,
  },
  ambientcg: {
    name: 'ambientCG', site: 'https://ambientcg.com', page: (id) => `https://ambientcg.com/a/${id}`,
    thumb: (id) => `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-WEBP/${id}.webp`,
    map: (id, file) => `https://f003.backblazeb2.com/file/ambientCG-Web/media/surface-preview/${id}/${id}_SQ_${file}.jpg`,
  },
  '3dassets': {
    name: '3DAssets', site: 'https://3dassets.dev', page: (_, page) => `https://3dassets.dev/assets/${page}`,
    thumb: (id) => `https://cdn.3dassets.dev/assets/${id}/v1/thumb.webp`, model: (id) => `https://cdn.3dassets.dev/assets/${id}/v1/model.glb`,
  },
  grab3d: { name: 'Grab3D', site: 'https://grab3d.com', page: (id) => `https://grab3d.com/models/${id}`, ...copies('grab3d') },
  lazytextures: { name: 'Lazy Textures', site: 'https://lazytextures.net', page: () => 'https://lazytextures.net/', ...copies('lazytextures') },
};

const split = (item: Item) => { const at = item.id.indexOf('/'); return { source: SOURCES[item.id.slice(0, at)], id: item.id.slice(at + 1) }; };
export const sourceOf = (item: Item) => split(item).source;
export const thumbOf = (item: Item) => { const { source, id } = split(item); return source.thumb(id, item); };

let list: Promise<Item[]> | undefined;
/** The list is only fetched when someone opens the library. */
export function loadLibrary(): Promise<Item[]> {
  list ??= fetch('library/index.json').then((r) => { if (!r.ok) throw new Error(`The library answered ${r.status}`); return r.json() as Promise<Item[]>; }).then((all) => all.filter((i) => sourceOf(i)));
  list.catch(() => { list = undefined; });
  return list;
}

/* ---------- What suits what ---------- */

const SURFACES: Record<string, Group[]> = {
  Floor: ['wood', 'tile', 'stone', 'carpet', 'brick', 'plaster'], 'Wall tile': ['tile', 'stone', 'brick', 'wood'], Backsplash: ['tile', 'stone', 'brick', 'wood'], 'Accent wallpaper': ['pattern', 'wood', 'brick', 'fabric', 'plaster', 'stone'],
  'Wall paint': ['plaster', 'brick', 'wood'], Ceiling: ['plaster', 'wood', 'tile'], Countertop: ['stone', 'wood', 'plaster'], 'Baseboard & trim': ['wood', 'stone'], 'Tub surround': ['tile', 'stone'],
};
/** What furniture and cabinets are covered in, when the shape stays the one drawn here. */
const COVERED: Record<string, Group[]> = {
  Sofa: ['fabric'], Armchair: ['fabric'], Chair: ['fabric', 'wood'], Bed: ['fabric', 'wood'], Rug: ['carpet', 'fabric', 'pattern'], Curtains: ['fabric', 'pattern'], 'Wall art': ['pattern', 'fabric', 'stone'],
  Vanity: ['wood', 'stone'], 'Base cabinets': ['wood'], 'Upper cabinets': ['wood'], 'Tall cabinet': ['wood'], 'Coffee table': ['wood', 'stone'], 'Dining table': ['wood', 'stone'], Nightstand: ['wood'], Dresser: ['wood'], Bookcase: ['wood'], Desk: ['wood'],
};

/** The kinds of material a category can be covered in, the likeliest first. */
export const groupsFor = (category: string): Group[] => SURFACES[category] ?? COVERED[category] ?? [];
/** Categories the library has something for. */
export const inLibrary = (category: string) => { const { kind } = categoryDef(category); return kind === 'object' || groupsFor(category).length > 0; };

/** Names that say something was made for the job go ahead of ones that would only do. */
const MADE_FOR: Record<string, RegExp> = {
  Floor: /floor|plank|parquet|herringbone|laminate|terrazzo|tile/i, 'Wall tile': /tile/i, Backsplash: /tile/i, 'Tub surround': /tile|marble/i, 'Wall paint': /plaster|paint|wall/i, Ceiling: /ceiling|plaster/i, Countertop: /marble|granite|terrazzo|onyx|travertine/i,
};

export type Kind = 'models' | Group;

/** What to show for a category: models of it, or materials for it, with every word somewhere in the name, tags or source. */
export function find(all: Item[], category: string, kind: Kind | null, q: string): Item[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), groups = groupsFor(category), best = MADE_FOR[category];
  const found = all.filter((i) => {
    if (i.category ? i.category !== category || (kind && kind !== 'models') : kind ? i.group !== kind : !groups.includes(i.group!)) return false;
    if (!words.length) return true;
    const hay = `${i.name} ${i.words ?? ''} ${i.group ?? ''} ${sourceOf(i).name}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  return best ? [...found.filter((i) => best.test(i.name)), ...found.filter((i) => !best.test(i.name))] : found;
}

/* ---------- Using one ---------- */

const about = (n: number) => Math.round(n * 10) / 10;

export function lookOf(item: Item): Look {
  const { source, id } = split(item), look: Look = { from: source.name, page: source.page(id, item.page), thumb: source.thumb(id, item) };
  if (item.category) { look.model = source.model!(id); if (item.turn) look.turn = (item.turn + 360) % 360; return look; }
  const [color, normal, rough] = (item.files ?? []).map((f) => (f ? source.map!(id, f) : undefined));
  look.maps = { color: color!, w: item.size[0], h: item.size[1], ...(normal && { normal }), ...(rough && { rough }) };
  return look;
}

/** What a product takes on with a look. Its own size stays, if it has one. */
export function wear(o: Option, item: Item): Option {
  const look = lookOf(item), next: Option = { ...o, look };
  // The look is what shows from here on, so anything drawn or photographed before goes.
  for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'halfDrop', 'gen'] as const) delete next[k];
  if (look.maps) { next.scaleVerified = !item.guess; if (item.color) next.swatch = formatHsl({ h: item.color[0], s: item.color[1], l: item.color[2], a: 1 }); }
  else {
    const [w, d, h] = item.size;
    delete next.scaleVerified;
    if (!next.sizeIn) { next.sizeIn = { w: about(w), h: about(h) }; next.depthIn ??= about(d); }
  }
  return next;
}

/** The catalog's entry for something from the library, the same one every time it's picked. */
export const toOption = (item: Item, category: string): Option =>
  wear(completeOption({ id: `lib-${item.id}-${category}`.replace(/[^\w-]+/g, '-').toLowerCase(), category, name: item.name, store: sourceOf(item).name, price: 0, needsDetails: false, sample: true }), item);
