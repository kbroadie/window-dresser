import { generateLater } from '../textures/genPool';
import * as THREE from 'three';
import { lightness, shade } from '../model/color';
import type { Cover, GenKind, GenTexture, Lookup, NowFloor, Option, Textures } from '../model/types';
import { lit, type Sort } from './shade';
import { fillWith, isPlank, isTiled, resolveTexture, sheetCell, staggerOf, tileCell, type Placed, type Tex } from '../textures/pattern';

/** Turns products into materials. Pictures are drawn to a canvas at their real size and repeat by the inch. */

/** What a material is on. The roof is always outside, whatever is under it. */
export type Shading = 'wall' | 'floor' | 'ceiling' | 'plain' | 'roof';

const JOINT = 0.16;

const pictures = new Map<string, Promise<HTMLImageElement>>();
/** How many pictures for finishes have been asked for, and how many have come in or failed, for the loading screen. */
export const pictured = { asked: 0, done: 0 };
function picture(src: string): Promise<HTMLImageElement> {
  let p = pictures.get(src);
  if (!p) {
    pictured.asked++;
    p = new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { pictured.done++; ok(i); }; i.onerror = (e) => { pictured.done++; pictures.delete(src); no(e); }; i.src = src; });
    pictures.set(src, p);
  }
  return p;
}

function drawPicture(ctx: CanvasRenderingContext2D, img: HTMLImageElement, p: Placed) {
  ctx.save();
  ctx.translate(p.x + (p.flipX ? p.w : 0), p.y + (p.flipY ? p.h : 0));
  ctx.scale(p.flipX ? -1 : 1, p.flipY ? -1 : 1);
  ctx.drawImage(img, 0, 0, p.w + 0.02, p.h + 0.02);
  ctx.restore();
}

interface Laid { canvas: HTMLCanvasElement; w: number; h: number; angle: number; /** Set when one repeat is one picture. */ sheet?: Tex; /** Heights to make bumps from, white highest, `depth` inches from black to white. */ bump?: HTMLCanvasElement; depth?: number }

/** How deep the joints between tiles and planks are. */
const JOINT_DEPTH = 0.08;

/** One repeat of a finish, drawn in inches. */
async function lay(option: Option, textures: Textures, { layout = 'grid', turned }: Partial<Cover>, alt: Option | undefined, most: number): Promise<Laid | null> {
  // Made-up finishes are painted off the page first, so the 3D view isn't held up.
  await Promise.all([option, alt].map((o) => o?.gen && !o.textureId && !o.look?.maps && generateLater(o.gen)));
  const tex = resolveTexture(option, textures), texAlt = alt ? resolveTexture(alt, textures) : null;
  const img = tex && (await picture(tex.src)), imgAlt = texAlt && (await picture(texAlt.src));
  const high = tex?.height ? await picture(tex.height).catch(() => null) : null, highAlt = texAlt?.height ? await picture(texAlt.height).catch(() => null) : null;
  const sheetOf = (w: number, h: number, ppi = Math.min(26, most / Math.max(w, h))) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(4, Math.round(w * ppi));
    canvas.height = Math.max(4, Math.round(h * ppi));
    const ctx = canvas.getContext('2d')!;
    ctx.scale(canvas.width / w, canvas.height / h);
    return { canvas, ctx };
  };
  // A photo wider than one tile already shows several tiles and their joints, so lay it as a sheet.
  const photoOfMany = !!option.textureId && !!tex && !!option.sizeIn && tex.mode !== 'single' && tex.w > option.sizeIn.w * 1.3;
  if (isTiled(option) && option.sizeIn && !photoOfMany) {
    const size = option.sizeIn, usable = layout === 'checker' && Math.abs(size.w - size.h) >= 0.1 ? 'grid' : layout, base = tileCell(size, usable, turned, staggerOf(option));
    // Generated stone is bigger than a tile: cut each tile from a different part so they don't all match.
    const vary = !!tex && !option.textureId && (tex.w > size.w * 1.2 || tex.h > size.h * 1.2), n = vary ? 4 : 1;
    const { canvas, ctx } = sheetOf(base.w * n, base.h * n), plank = isPlank(option), L = lightness(option.swatch), joint = plank ? shade(option.swatch, -12) : `hsl(40, 6%, ${Math.round(L > 45 ? L - 20 : L + 18)}%)`, line = plank ? JOINT : JOINT * 2;
    // Grout is a warm gray, darker than light tile and lighter than dark tile. The faces of the tiles stand up from the joints between them. Any relief of their own is laid the same way.
    const depth = Math.max(JOINT_DEPTH, tex?.depth ?? 0, texAlt?.depth ?? 0), face = Math.round(255 * (1 - JOINT_DEPTH / depth / 2)), bump = sheetOf(base.w * n, base.h * n);
    bump.ctx.fillStyle = `rgb(${face}, ${face}, ${face})`; bump.ctx.fillRect(0, 0, base.w * n, base.h * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) base.tiles.forEach((t, k) => {
      // Tiles split across the cell edge must show the same cut on both sides.
      const col = t.x < 0 ? (i + n - 1) % n : i, row = t.y < 0 ? (j + n - 1) % n : j, pick = (row * 5 + col * 3 + (t.which || k ? 7 : 0)) % 16;
      const other = t.which === 1 && usable === 'checker', use = other && alt ? { o: alt, tex: texAlt, img: imgAlt } : { o: option, tex, img };
      const ox = vary && use.tex ? ((pick % 4) / 4) * use.tex.w : 0, oy = vary && use.tex ? (Math.floor(pick / 4) / 4) * use.tex.h : 0;
      ctx.save();
      ctx.translate(i * base.w + t.x, j * base.h + t.y);
      ctx.beginPath(); ctx.rect(0, 0, t.w, t.h); ctx.clip();
      ctx.save();
      if (turned) { ctx.translate(t.w, 0); ctx.rotate(Math.PI / 2); }
      ctx.fillStyle = use.o.swatch; ctx.fillRect(0, 0, size.w, size.h);
      if (use.tex && use.img) for (const p of fillWith(use.tex, size.w + ox, size.h + oy)) drawPicture(ctx, use.img, { ...p, x: p.x - ox, y: p.y - oy });
      if (other && !alt) { ctx.fillStyle = 'hsla(160, 20%, 12%, 0.62)'; ctx.fillRect(0, 0, size.w, size.h); }
      ctx.restore();
      const b = bump.ctx, hi = other && alt ? highAlt : high;
      b.save();
      b.translate(i * base.w + t.x, j * base.h + t.y);
      b.beginPath(); b.rect(0, 0, t.w, t.h); b.clip();
      if (hi && use.tex) {
        b.save();
        if (turned) { b.translate(t.w, 0); b.rotate(Math.PI / 2); }
        // Relief is drawn over the face, from the joints up.
        b.globalAlpha = (use.tex.depth ?? depth) / depth;
        for (const p of fillWith(use.tex, size.w + ox, size.h + oy)) drawPicture(b, hi, { ...p, x: p.x - ox, y: p.y - oy });
        b.restore();
      }
      // The joint, with its edges eased into it.
      b.strokeStyle = `rgb(${Math.round(face * 0.55)}, ${Math.round(face * 0.55)}, ${Math.round(face * 0.55)})`; b.lineWidth = line * 1.8; b.strokeRect(0, 0, t.w, t.h);
      b.strokeStyle = 'rgb(0, 0, 0)'; b.lineWidth = line; b.strokeRect(0, 0, t.w, t.h);
      b.restore();
      // No two tiles are quite the same.
      const tone = ((pick * 37) % 11) / 11 - 0.5;
      ctx.fillStyle = tone > 0 ? `hsla(0, 0%, 100%, ${tone * 0.05})` : `hsla(0, 0%, 0%, ${-tone * 0.05})`; ctx.fillRect(0, 0, t.w, t.h);
      ctx.strokeStyle = joint; ctx.lineWidth = line; ctx.strokeRect(0, 0, t.w, t.h);
      ctx.restore();
    });
    return { canvas, w: base.w * n, h: base.h * n, angle: base.angle, bump: bump.canvas, depth };
  }
  if (!tex || !img) return null;
  const cell = sheetCell(tex), { canvas, ctx } = sheetOf(cell.w, cell.h, Math.min(60, most / Math.max(cell.w, cell.h), img.naturalWidth / tex.w));
  ctx.fillStyle = option.swatch; ctx.fillRect(0, 0, cell.w, cell.h);
  for (const p of cell.images) drawPicture(ctx, img, p);
  let bump: HTMLCanvasElement | undefined;
  if (high && tex.depth) { const b = sheetOf(cell.w, cell.h, canvas.width / cell.w); for (const p of cell.images) drawPicture(b.ctx, high, p); bump = b.canvas; }
  return { canvas, w: cell.w, h: cell.h, angle: turned ? 90 : 0, sheet: cell.images.length === 1 ? tex : undefined, bump, depth: tex.depth };
}

/** How shiny a finish is, from 1 for chalk to 0 for a mirror. */
function roughOf(o: Option): number {
  if (ROUGH[o.id]) return ROUGH[o.id];
  if (o.gen) return ({ terrazzo: 0.3, limestone: 0.5, marble: 0.22, checker: 0.42, wood: 0.55, palm: 0.9, cane: 0.8, grasscloth: 0.95, diamond: 0.5, plaster: 0.62, carpet: 1, block: 0.92, grain: 0.5, veneer: 0.45, stripe: 0.9, damask: 0.8, persian: 1, wainscot: 0.6, clouds: 0.95 } satisfies Record<GenKind, number>)[o.gen.kind];
  if (o.look?.maps) return 0.7;
  return { 'Wall tile': 0.2, Backsplash: 0.2, 'Wall paint': 0.88, Ceiling: 0.95, Floor: 0.5, 'Accent wallpaper': 0.9, Countertop: 0.25, 'Tub surround': 0.3 }[o.category] ?? 0.55;
}

const now = (id: string, category: string, swatch: string, gen?: GenTexture, sizeIn?: { w: number; h: number }): Option =>
  ({ id: `now-${id}`, category, name: 'As it is now', store: '', price: 0, unit: 'each', swatch, gen, sizeIn, status: 'installed', priceAsOf: '' });
const gen = (kind: GenTexture['kind'], widthIn: number, featureIn: number, ...colors: string[]): GenTexture => ({ kind, widthIn, featureIn, colors, seed: 5 });

/** A surface of the house itself, from one seamless picture that is this many inches across and up. */
const real = (id: string, category: string, swatch: string, w: number, h: number, bumps?: string): Option =>
  ({ ...now(id, category, swatch), look: { maps: { color: `surfaces/${id}.webp`, w, h, ...(bumps && { normal: `surfaces/${bumps}.webp` }) } } });
const ROUGH: Record<string, number> = { 'now-carpet': 1, 'now-tile': 0.28, 'now-bath-tile': 0.32, 'now-concrete': 0.92, 'now-block': 0.92, 'now-front': 0.92, 'now-stucco': 0.92, 'now-beam': 0.9, 'now-sand': 1, 'now-popcorn': 1, 'now-gravel': 1, 
  // Plain slab is chalky, polished slab shines, and the clear coat on a sealed one is a little less glossy than a polish.
  'sample-floor-plain-concrete-slab': 0.9, 'sample-floor-polished-concrete-slab': 0.18, 'sample-floor-sealed-concrete-slab': 0.26 };

/** What is there today, for anything without a product. */
export const NOW_FLOOR: Record<NowFloor, Option> = {
  carpet: real('carpet', 'Floor', 'hsl(13, 22%, 29%)', 32, 32),
  tile: real('tile', 'Floor', 'hsl(40, 12%, 87%)', 51, 51),
  'bath-tile': real('bath-tile', 'Floor', 'hsl(30, 3%, 75%)', 24, 30),
  vinyl: now('vinyl', 'Floor', 'hsl(38, 20%, 78%)', gen('limestone', 36, 6, 'hsl(38, 20%, 80%)', 'hsl(33, 17%, 66%)'), { w: 12, h: 12 }),
  concrete: real('concrete', 'Floor', 'hsl(40, 5%, 67%)', 96, 96),
};
export const NOW_WALL = now('wall', 'Wall paint', 'hsl(42, 22%, 89%)');
/** Smooth in the baths and laundry, sprayed like the walls where the ducts make the ceiling low, and popcorn everywhere else. */
export const NOW_CEILING = now('ceiling', 'Ceiling', 'hsl(45, 16%, 93%)');
export const NOW_LOW = now('low', 'Ceiling', 'hsl(45, 16%, 93%)');
export const NOW_POPCORN = real('popcorn', 'Ceiling', 'hsl(43, 15%, 91%)', 40, 40, 'popcorn-bumps');
export const NOW_BLOCK = real('block', 'Wall paint', 'hsl(22, 13%, 84%)', 96, 48);
/** The block facing the street, with every other square set back. */
export const NOW_FRONT = real('front', 'Wall paint', 'hsl(22, 13%, 84%)', 96, 32);
export const NOW_STUCCO = real('stucco', 'Wall paint', 'hsl(38, 9%, 83%)', 63, 63);
/** Window framing, from inside and from the street. Inside, all the trim and doors are the same paint as the walls. */
export const NOW_FRAME = now('frame', 'Wall paint', NOW_WALL.swatch);
export const NOW_FRAME_OUT = now('frame-out', 'Wall paint', 'hsl(18, 22%, 33%)');
export const NOW_BEAM = real('beam', 'Other', 'hsl(18, 19%, 34%)', 26.25, 8);
export const NOW_SAND = real('sand', 'Other', 'hsl(37, 21%, 59%)', 144, 144);
export const NOW_GRAVEL = real('gravel', 'Other', 'hsl(40, 2%, 51%)', 96, 96);

/** Plaster with a grain that shows through paint: the pictures of it, how many inches they cover, how much of the bumps to use, and the average color to paint over. */
interface Grain { id: string; w: number; much: number; base: string }
const SPRAYED: Grain = { id: 'wall', w: 10, much: 0.4, base: 'hsl(0, 0%, 95%)' };
const GRAIN: Record<string, Grain> = { 'now-wall': SPRAYED, 'now-low': SPRAYED, 'now-popcorn': { id: 'popcorn', w: 40, much: 1, base: 'hsl(43, 15%, 91%)' } };
/** A coat of paint with no pattern of its own. */
const isPaint = (o: Option) => (o.category === 'Wall paint' || o.category === 'Ceiling') && !o.gen && !o.textureId && !o.look?.maps;

export class Materials {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  /** `loaded` is called when a picture arrives after its material is already in use. */
  constructor(private loaded: () => void, private anisotropy: number, private most: number, private quick: boolean) {}

  /** Light a material that came with a model. */
  adopt(m: THREE.Material) { if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) lit(m, this.quick); }

  private make(key: string, shading: Shading, params: THREE.MeshStandardMaterialParameters, sort?: Sort) {
    const m = new THREE.MeshStandardMaterial(params);
    // What it looks like from far away, whatever picture ends up on it.
    m.userData.swatch = params.color;
    // Both sides of a wall block the sun, so none gets in at the corners.
    if (shading === 'wall' || shading === 'ceiling') m.shadowSide = THREE.DoubleSide;
    lit(m, this.quick, shading === 'roof' ? 'roof' : sort);
    this.cache.set(key, m);
    return m;
  }

  /** A single color. */
  flat(color: string, rough = 0.6, metal = 0, more: THREE.MeshStandardMaterialParameters = {}, shading: Shading = 'plain', sort?: Sort) {
    const key = JSON.stringify([color, rough, metal, more, shading, sort]);
    const had = this.cache.get(key);
    if (had) return had;
    return this.make(key, shading, { color, roughness: rough, metalness: metal, ...more }, sort);
  }

  /** Brushed stainless steel: fine streaks run across it, a little lighter and rougher one from the next, so it catches the light in lines and never mirrors the room. */
  brushed(color: string, double = false) {
    const key = JSON.stringify(['brushed', color, double]), had = this.cache.get(key);
    if (had) return had;
    const map = streaks(0.8), rough = streaks(0.55);
    map.colorSpace = THREE.SRGBColorSpace;
    return this.make(key, 'plain', { color, map, roughnessMap: rough, roughness: 0.5, metalness: 0.85, ...(double ? { side: THREE.DoubleSide } : {}) });
  }

  /** Clear glass: `dark` is how much light it stops. */
  glass(dark = 0.07, color = 'hsl(180, 20%, 4%)') {
    return this.flat(color, 0.03, 0, { transparent: true, opacity: dark, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }, 'plain', 'glass');
  }

  frosted() {
    return this.flat('hsl(195, 14%, 90%)', 0.5, 0, { transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide }, 'plain', 'milky');
  }

  /** Milky plastic with the sky behind it, as bright as the day is. */
  dome() {
    const m = this.flat('hsl(200, 10%, 92%)', 0.4, 0, { transparent: true, opacity: 0.9, side: THREE.DoubleSide, emissive: 'hsl(204, 45%, 94%)' });
    m.emissiveIntensity = this.day;
    return m;
  }

  private day = 1;
  /** Light on flat ground from the sky. */
  setDay(sky: number) { this.day = (sky * 0.45) / Math.PI; this.dome(); }

  /** The part of a lamp that lights up. Each lamp gets its own copy, so it can be on or off. */
  glow(color = 'hsl(40, 100%, 88%)', strength = 1.2, cloth = false) {
    const m = this.flat(color, cloth ? 0.9 : 0.5, 0, { emissive: color, emissiveIntensity: strength, ...(cloth && { side: THREE.DoubleSide }) });
    m.userData.lamp = strength;
    return m;
  }

  /** A product at its real size. */
  product(option: Option, textures: Textures, cover: Partial<Cover> = {}, alt?: Option, shading: Shading = 'plain', rough = roughOf(option), under = option) {
    const layout = option.checker ? 'grid' : cover.layout ?? (option.category === 'Floor' ? 'half' : 'grid');
    const look = (o: Option) => [o.swatch, o.gen, o.textureId && textures[o.textureId]?.src.length, o.textureId, o.textureWidthIn, o.textureHeightIn, o.textureMode, o.halfDrop, o.look?.maps, isTiled(o) && o.sizeIn, isTiled(o) && staggerOf(o)];
    const grain = isPaint(option) ? GRAIN[under.id] : undefined, key = JSON.stringify([look(option), layout, cover.turned, alt && look(alt), shading, rough, grain?.id]);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = this.make(key, shading, { color: option.swatch, roughness: rough });
    if (grain) void Promise.all([`${grain.id}-bumps`, grain.id].map((f) => picture(`surfaces/${f}.webp`))).then((imgs) => {
      [m.normalMap, m.map] = imgs.map((img, i) => {
        const t = new THREE.Texture(img);
        if (i) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.setScalar(1 / grain.w); t.anisotropy = this.anisotropy; t.needsUpdate = true;
        return t;
      });
      // The picture is a little darker than white, so make up for it.
      const base = new THREE.Color(grain.base);
      m.color.setRGB(m.color.r / base.r, m.color.g / base.g, m.color.b / base.b);
      m.normalScale.setScalar(grain.much); m.needsUpdate = true;
      this.loaded();
    }).catch(() => { /* it stays smooth */ });
    if (option.gen || option.textureId || option.look?.maps || isTiled(option)) void lay(option, textures, { layout, turned: cover.turned }, alt, this.most).then((laid) => {
      if (!laid) return;
      const map = new THREE.CanvasTexture(laid.canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(1 / laid.w, 1 / laid.h);
      map.rotation = (laid.angle * Math.PI) / 180;
      map.anisotropy = this.anisotropy;
      m.map = map;
      m.color.set(0xffffff);
      if (laid.bump && laid.depth) {
        // Bumps from the heights, so the light and shade on them come from the lamps and the sun.
        const n = new THREE.CanvasTexture(normalsOf(laid.bump, laid.w / laid.bump.width, laid.h / laid.bump.height, laid.depth));
        n.wrapS = n.wrapT = THREE.RepeatWrapping;
        n.repeat.copy(map.repeat); n.rotation = map.rotation; n.anisotropy = this.anisotropy;
        m.normalMap = n;
      }
      m.needsUpdate = true;
      this.loaded();
      if (!laid.sheet) return;
      // The bumps and the shine line up with the picture.
      for (const [key, src] of [['normalMap', laid.sheet.normal], ['roughnessMap', laid.sheet.rough]] as const) if (src) void picture(src).then((img) => {
        const t = new THREE.Texture(img);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.copy(map.repeat); t.rotation = map.rotation; t.anisotropy = this.anisotropy; t.needsUpdate = true;
        m[key] = t;
        if (key === 'roughnessMap') m.roughness = 1;
        m.needsUpdate = true;
        this.loaded();
      }).catch(() => { /* it stays smooth */ });
    }).catch(() => { /* the plain color stays */ });
    return m;
  }

  /** A finish on a floor, wall or ceiling, or what is there today. */
  cover(c: Cover | undefined, today: Option, lookup: Lookup, textures: Textures, shading: Shading) {
    const o = lookup(c?.optionId);
    if (!c || !o || o.isNone) return this.product(today, textures, {}, undefined, shading);
    return this.product(o, textures, c, c.layout === 'checker' ? lookup(c.altOptionId) : undefined, shading, undefined, today);
  }

  dispose() { for (const m of this.cache.values()) { for (const t of [m.map, m.normalMap, m.roughnessMap]) t?.dispose(); m.dispose(); } this.cache.clear(); }
}

export type { Tex };

/** A normal map from heights that wrap at the edges: white is `depth` inches above black, and each pixel is `dx` by `dy` inches. */
function normalsOf(height: HTMLCanvasElement, dx: number, dy: number, depth: number): HTMLCanvasElement {
  const W = height.width, H = height.height, from = height.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d')!, img = ctx.createImageData(W, H), d = img.data, k = depth / 255;
  const at = (x: number, y: number) => from[(((y + H) % H) * W + ((x + W) % W)) * 4];
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    // Up the picture is up the surface, and the picture's rows run down.
    const sx = ((at(x - 1, y) - at(x + 1, y)) * k) / (2 * dx), sy = ((at(x, y + 1) - at(x, y - 1)) * k) / (2 * dy), l = Math.hypot(sx, sy, 1);
    d[i] = (sx / l * 0.5 + 0.5) * 255; d[i + 1] = (sy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** Fine lines across, each a slightly different gray, at least `floor` of white, for brushed metal. */
function streaks(floor: number): THREE.CanvasTexture {
  const n = 192, canvas = document.createElement('canvas');
  canvas.width = 8; canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  let a = 7;
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < n; y++) { const g = Math.round(255 * (floor + (1 - floor) * (rnd() * 0.7 + rnd() * 0.3))); ctx.fillStyle = `rgb(${g}, ${g}, ${g})`; ctx.fillRect(0, y, 8, 1); }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  return t;
}
