import { SAMPLES } from '../data/samples';
import { categoryDef, categoryRank, CATEGORIES } from './categories';
import { categoryOfPiece, pieceKey, PIECES, type Piece } from './pieces';
import type { Option } from './types';

/** The libraries every product belongs to: what surfaces are made of, the stock cabinets, and the three other kinds of thing you place. */
export type Library = 'materials' | 'cabinets' | 'appliances' | 'furniture' | 'lighting';

export const LIBRARIES: { id: Library; label: string; icon: 'texture' | 'baseCabinet' | 'range' | 'sofa' | 'pendant' }[] = [
  { id: 'materials', label: 'Materials', icon: 'texture' },
  { id: 'cabinets', label: 'Cabinets', icon: 'baseCabinet' },
  { id: 'appliances', label: 'Appliances', icon: 'range' },
  { id: 'furniture', label: 'Furniture', icon: 'sofa' },
  { id: 'lighting', label: 'Lighting', icon: 'pendant' },
];

/** Cabinets are chosen by their finish, so they are with the materials. */
const FINISHED = new Set(['Cabinets', 'Cupboards', 'Tall cabinet']);
const LIGHTS = new Set(['Ceiling light', 'Sconces', 'Floor lamp', 'Table lamp', 'Heat lamp', 'Ceiling fan']);

/**
 * Which library a kind of product is in. Floors, paint, tile, counters, trim and cabinet finishes are materials. Lights are lighting.
 * Furniture and anything of your own making is furniture. The rest you place, in the kitchen, the bath and the walls, are appliances and fixtures.
 * Doors, windows and things that only cost money aren't placed, so they are in none.
 */
export function libraryOf(category: string): Library | undefined {
  const d = categoryDef(category);
  if (d.kind === 'surface' || d.kind === 'top' || d.kind === 'trim' || FINISHED.has(category)) return 'materials';
  if (LIGHTS.has(category)) return 'lighting';
  if (!CATEGORIES.some((c) => c.name === category)) return 'furniture';
  if (d.kind !== 'object') return undefined;
  if (d.group === 'Furniture' || d.group === 'Other' || category === 'Hanging shelf') return 'furniture';
  return 'appliances';
}

/** One entry in a library: a product, the same sample listed under two kinds, such as a tile for walls and backsplashes, or a stock cabinet. */
export type Entry = { name: string; ids: string[]; mine: boolean } & ({ option: Option; piece?: undefined } | { piece: Piece; option?: undefined });

/**
 * The kinds of product in a library that have any, in the usual order, each with its products: yours first, then the samples.
 * A sample listed under two kinds shows once, under the first, and switching it off switches off both.
 */
export function entriesIn(catalog: Option[], library: Library): { category: string; entries: Entry[] }[] {
  // The cabinets are the pieces of a stock line, in the finishes chosen in Materials.
  if (library === 'cabinets') return ['Cabinets', 'Cupboards', 'Tall cabinet'].map((category) => ({ category, entries: PIECES.filter((p) => categoryOfPiece(p) === category).map((piece): Entry => ({ name: piece.name, ids: [pieceKey(piece)], piece, mine: false })) }));
  const all = [...catalog.filter((o) => !o.isNone), ...SAMPLES.filter((o) => !o.isNone)].filter((o) => libraryOf(o.category) === library);
  const kinds = [...new Set(all.map((o) => o.category))].sort((a, b) => categoryRank(a) - categoryRank(b));
  const byName = new Map<string, Entry & { category: string }>();
  for (const category of kinds) for (const o of all.filter((x) => x.category === category)) {
    const had = byName.get(o.name);
    if (had) had.ids.push(o.id);
    else byName.set(o.name, { name: o.name, ids: [o.id], option: o, mine: catalog.includes(o), category });
  }
  return kinds.map((category) => ({ category, entries: [...byName.values()].filter((e) => e.category === category).map(({ category: _, ...e }) => e) })).filter((k) => k.entries.length);
}

/** Whether a product can be picked: everything is, until you switch it off in its library. What is already in the house stays. */
export const isOn = (off: readonly string[], o: Pick<Option, 'id'> | null | undefined) => !o || !off.includes(o.id);
/** Whether a stock cabinet can be added or swapped in. */
export const pieceOn = (off: readonly string[], p: Piece) => !off.includes(pieceKey(p));
