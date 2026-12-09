import type { Layout, Option, TextureMode, Textures } from '../model/types';
import { generateTexture, RELIEF } from './generate';

/**
 * Pure tiling math, in inches. A renderer turns a Cell into an SVG pattern today;
 * a 3D renderer can use the same numbers for texture repeats.
 */

export interface Tex { src: string; w: number; h: number; mode: TextureMode; halfDrop: boolean; normal?: string; rough?: string; /** Heights, with how many inches from black to white. */ height?: string; depth?: number }

/** The picture for a product with its real size, or null when only the swatch is available. */
export function resolveTexture(o: Option | undefined, textures: Textures): Tex | null {
  if (!o) return null;
  const photo = o.textureId ? textures[o.textureId] : undefined;
  if (photo) {
    const w = o.textureWidthIn || o.sizeIn?.w || 12;
    return { src: photo.src, w, h: o.textureHeightIn || (w * photo.h) / photo.w, mode: o.textureMode ?? 'seamless', halfDrop: !!o.halfDrop, normal: photo.normal, rough: photo.rough };
  }
  if (o.look?.maps) return { ...o.look.maps, src: o.look.maps.color, mode: 'seamless', halfDrop: false };
  if (o.gen) {
    const g = generateTexture(o.gen);
    return { src: g.src, w: o.gen.widthIn, h: (o.gen.widthIn * g.h) / g.w, mode: 'seamless', halfDrop: !!o.halfDrop, ...(g.height && { height: g.height, depth: RELIEF[o.gen.kind] }) };
  }
  return null;
}

/** One picture placed inside a cell, clipped to its tile. */
export interface Placed { x: number; y: number; w: number; h: number; flipX: boolean; flipY: boolean }
export interface Tile { x: number; y: number; w: number; h: number; which: 0 | 1 }
export interface Cell { w: number; h: number; tiles: Tile[]; angle: number }

/** Floor pieces at least three times as long as they are wide. */
export const isPlank = (o: Pick<Option, 'category' | 'sizeIn'>) => o.category === 'Floor' && !!o.sizeIn && Math.max(o.sizeIn.w, o.sizeIn.h) >= 3 * Math.min(o.sizeIn.w, o.sizeIn.h);
/** How far along each row's joints step past the last one's: planks go down 70/30, tiles half over. */
export const staggerOf = (o: Pick<Option, 'category' | 'sizeIn'>) => (isPlank(o) ? 0.3 : 0.5);

/** The smallest block of tiles that repeats for a layout. `step` is how far over the second row is, as a share of a tile. */
export function tileCell(size: { w: number; h: number }, layout: Layout, turned = false, step = 0.5): Cell {
  const w = turned ? size.h : size.w, h = turned ? size.w : size.h;
  const tile = (x: number, y: number, which: 0 | 1 = 0): Tile => ({ x, y, w, h, which });
  switch (layout) {
    case 'half':
      return turned
        ? { w: w * 2, h, angle: 0, tiles: [tile(0, 0), tile(w, -h * step), tile(w, h * (1 - step))] }
        : { w, h: h * 2, angle: 0, tiles: [tile(0, 0), tile(-w * step, h), tile(w * (1 - step), h)] };
    case 'diagonal':
      return { w, h, angle: 45, tiles: [tile(0, 0)] };
    case 'checker':
      return { w: w * 2, h: h * 2, angle: 0, tiles: [tile(0, 0), tile(w, 0, 1), tile(0, h, 1), tile(w, h)] };
    default:
      return { w, h, angle: 0, tiles: [tile(0, 0)] };
  }
}

/** Pictures needed to cover an area at true scale, starting from its top-left corner. */
export function fillWith(tex: Pick<Tex, 'w' | 'h' | 'mode'>, w: number, h: number): Placed[] {
  const out: Placed[] = [];
  // Guard against a texture so small it would need thousands of copies per tile.
  const nx = Math.min(24, Math.max(1, Math.ceil(w / tex.w - 1e-6))), ny = Math.min(24, Math.max(1, Math.ceil(h / tex.h - 1e-6)));
  const mirror = tex.mode === 'mirror';
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    out.push({ x: i * tex.w, y: j * tex.h, w: tex.w, h: tex.h, flipX: mirror && i % 2 === 1, flipY: mirror && j % 2 === 1 });
  }
  return out;
}

/** A covering with no tile joints: paint, paper, panels. */
export function sheetCell(tex: Tex): { w: number; h: number; images: Placed[] } {
  if (tex.halfDrop) {
    const at = (x: number, y: number): Placed => ({ x, y, w: tex.w, h: tex.h, flipX: false, flipY: false });
    return { w: tex.w * 2, h: tex.h, images: [at(0, 0), at(tex.w, -tex.h / 2), at(tex.w, tex.h / 2)] };
  }
  const k = tex.mode === 'mirror' ? 2 : 1;
  return { w: tex.w * k, h: tex.h * k, images: fillWith(tex, tex.w * k, tex.h * k) };
}

/** Products laid as separate pieces with visible joints. A picture of the house's own floor already shows its joints. */
export const isTiled = (o: Option) => !!o.sizeIn && (!o.look?.maps || !!o.textureId) && /^(Floor|Wall tile|Backsplash)$/.test(o.category);

/** Which layouts make sense, and why one doesn't. */
export function layoutChoices(o: Option): { layout: Layout; label: string; blocked?: string }[] {
  const square = !!o.sizeIn && Math.abs(o.sizeIn.w - o.sizeIn.h) < 0.1;
  return [
    { layout: 'grid', label: 'Straight' },
    { layout: 'half', label: isPlank(o) ? '70/30 offset' : 'Half-bond' },
    { layout: 'diagonal', label: 'Diagonal' },
    {
      layout: 'checker', label: 'Checkerboard',
      blocked: o.checker ? 'This product is already printed as a checker. Use Straight.' : square ? undefined : 'Needs a square tile in two colors.',
    },
  ];
}
