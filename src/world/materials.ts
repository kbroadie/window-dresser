import * as THREE from 'three';
import { lightness, shade } from '../model/color';
import type { Cover, GenTexture, Lookup, NowFloor, Option, Textures } from '../model/types';
import { fillWith, isTiled, resolveTexture, sheetCell, tileCell, type Placed, type Tex } from '../textures/pattern';

/** Turns products into materials. Pictures are drawn to a canvas at their real size and repeat by the inch. */

/** How a material is shaded where surfaces meet. */
export type Shading = 'wall' | 'floor' | 'ceiling' | 'plain';

const JOINT = 0.16;

const pictures = new Map<string, Promise<HTMLImageElement>>();
function picture(src: string): Promise<HTMLImageElement> {
  let p = pictures.get(src);
  if (!p) {
    p = new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = (e) => { pictures.delete(src); no(e); }; i.src = src; });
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

interface Laid { canvas: HTMLCanvasElement; w: number; h: number; angle: number; /** Set when one repeat is one picture. */ sheet?: Tex }

/** One repeat of a finish, drawn in inches. */
async function lay(option: Option, textures: Textures, { layout = 'grid', turned }: Partial<Cover>, alt: Option | undefined, most: number): Promise<Laid | null> {
  const tex = resolveTexture(option, textures), texAlt = alt ? resolveTexture(alt, textures) : null;
  const img = tex && (await picture(tex.src)), imgAlt = texAlt && (await picture(texAlt.src));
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
    const size = option.sizeIn, usable = layout === 'checker' && Math.abs(size.w - size.h) >= 0.1 ? 'grid' : layout, base = tileCell(size, usable, turned);
    // Generated stone is bigger than a tile: cut each tile from a different part so they don't all match.
    const vary = !!tex && !option.textureId && (tex.w > size.w * 1.2 || tex.h > size.h * 1.2), n = vary ? 4 : 1;
    const { canvas, ctx } = sheetOf(base.w * n, base.h * n), joint = shade(option.swatch, lightness(option.swatch) > 45 ? -22 : 14);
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
      // No two tiles are quite the same.
      const tone = ((pick * 37) % 11) / 11 - 0.5;
      ctx.fillStyle = tone > 0 ? `hsla(0, 0%, 100%, ${tone * 0.05})` : `hsla(0, 0%, 0%, ${-tone * 0.05})`; ctx.fillRect(0, 0, t.w, t.h);
      ctx.strokeStyle = joint; ctx.lineWidth = JOINT * 2; ctx.strokeRect(0, 0, t.w, t.h);
      ctx.restore();
    });
    return { canvas, w: base.w * n, h: base.h * n, angle: base.angle };
  }
  if (!tex || !img) return null;
  const cell = sheetCell(tex), { canvas, ctx } = sheetOf(cell.w, cell.h, Math.min(60, most / Math.max(cell.w, cell.h), img.naturalWidth / tex.w));
  ctx.fillStyle = option.swatch; ctx.fillRect(0, 0, cell.w, cell.h);
  for (const p of cell.images) drawPicture(ctx, img, p);
  return { canvas, w: cell.w, h: cell.h, angle: turned ? 90 : 0, sheet: cell.images.length === 1 ? tex : undefined };
}

/** How shiny a finish is, from 1 for chalk to 0 for a mirror. */
function roughOf(o: Option): number {
  if (ROUGH[o.id]) return ROUGH[o.id];
  if (o.gen) return { terrazzo: 0.3, limestone: 0.5, marble: 0.22, checker: 0.42, wood: 0.55, palm: 0.9, cane: 0.8, grasscloth: 0.95, diamond: 0.5, plaster: 0.62, carpet: 1, block: 0.92 }[o.gen.kind];
  if (o.look?.maps) return 0.7;
  return { 'Wall tile': 0.2, Backsplash: 0.2, 'Wall paint': 0.88, Ceiling: 0.95, Floor: 0.5, 'Accent wallpaper': 0.9, Countertop: 0.25, 'Tub surround': 0.3 }[o.category] ?? 0.55;
}

const now = (id: string, category: string, swatch: string, gen?: GenTexture, sizeIn?: { w: number; h: number }): Option =>
  ({ id: `now-${id}`, category, name: 'As it is now', store: '', price: 0, unit: 'each', swatch, gen, sizeIn, status: 'installed', priceAsOf: '' });
const gen = (kind: GenTexture['kind'], widthIn: number, featureIn: number, ...colors: string[]): GenTexture => ({ kind, widthIn, featureIn, colors, seed: 5 });

/** A surface of the house itself, from one seamless picture that is this many inches across and up. */
const real = (id: string, category: string, swatch: string, w: number, h: number, bumps?: string): Option =>
  ({ ...now(id, category, swatch), look: { maps: { color: `surfaces/${id}.webp`, w, h, ...(bumps && { normal: `surfaces/${bumps}.webp` }) } } });
const ROUGH: Record<string, number> = { 'now-carpet': 1, 'now-tile': 0.28, 'now-bath-tile': 0.32, 'now-concrete': 0.92, 'now-block': 0.92, 'now-front': 0.92, 'now-stucco': 0.92, 'now-beam': 0.9, 'now-sand': 1, 'now-popcorn': 1, 'now-gravel': 1 };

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

const COMMON = '#include <common>', COLOR = '#include <color_fragment>';

export class Materials {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  private white = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  /** Soft shade where things meet the floor: walls in red, furniture in green. */
  private corners = { uAo: { value: this.white as THREE.Texture }, uAoBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uShade: { value: 1 } };

  /** `loaded` is called when a picture arrives after its material is already in use. */
  constructor(private loaded: () => void, private anisotropy: number, private most: number) { this.white.needsUpdate = true; }

  setCorners(map: THREE.Texture, box: THREE.Vector4) { this.corners.uAo.value = map; this.corners.uAoBox.value = box; }

  /** Draw the shade where surfaces meet, or leave every color as it is. */
  setShade(on: boolean) { this.corners.uShade.value = on ? 1 : 0; }

  private shaded(m: THREE.MeshStandardMaterial, shading: Shading) {
    if (shading === 'plain') return;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.corners);
      if (shading === 'wall') {
        s.vertexShader = s.vertexShader.replace(COMMON, `${COMMON}\nattribute vec4 edge;\nvarying vec4 vEdge;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
        s.fragmentShader = s.fragmentShader.replace(COMMON, `${COMMON}\nvarying vec4 vEdge;\nuniform float uShade;`)
          .replace(COLOR, `${COLOR}\nvec4 near = exp(-max(vEdge, 0.0) / vec4(9.0, 9.0, 7.0, 10.0)) * uShade;\ndiffuseColor.rgb *= (1.0 - 0.2 * near.x) * (1.0 - 0.2 * near.y) * (1.0 - 0.2 * near.z) * (1.0 - 0.14 * near.w);`);
      } else {
        s.vertexShader = s.vertexShader.replace(COMMON, `${COMMON}\nvarying vec2 vPlan;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlan = (modelMatrix * vec4(position, 1.0)).xz;');
        s.fragmentShader = s.fragmentShader.replace(COMMON, `${COMMON}\nvarying vec2 vPlan;\nuniform sampler2D uAo;\nuniform vec4 uAoBox;\nuniform float uShade;`)
          .replace(COLOR, `${COLOR}\nvec3 ao = texture2D(uAo, (vPlan - uAoBox.xy) / uAoBox.zw).rgb * uShade;\ndiffuseColor.rgb *= ${shading === 'floor' ? '(1.0 - 0.42 * ao.r) * (1.0 - 0.62 * ao.g)' : '(1.0 - 0.3 * ao.r)'};`);
      }
    };
    m.customProgramCacheKey = () => shading;
  }

  private make(key: string, shading: Shading, params: THREE.MeshStandardMaterialParameters) {
    const m = new THREE.MeshStandardMaterial(params);
    // Both sides of a wall block the sun, so none gets in at the corners.
    if (shading === 'wall' || shading === 'ceiling') m.shadowSide = THREE.DoubleSide;
    this.shaded(m, shading);
    this.cache.set(key, m);
    return m;
  }

  /** What metal reflects. It gets more of it than the rest of the room, or it looks black. */
  shine: THREE.Texture | null = null;
  private shiny = new Map<THREE.MeshStandardMaterial, number>();
  /** Give something its own reflections, which go dark at night with everything else. */
  reflect(m: THREE.MeshStandardMaterial, much = 1.15) {
    m.envMap = this.shine; m.envMapIntensity = much * this.fill;
    this.shiny.set(m, much);
    m.addEventListener('dispose', () => this.shiny.delete(m));
    return m;
  }

  /** A single color. */
  flat(color: string, rough = 0.6, metal = 0, more: THREE.MeshStandardMaterialParameters = {}, shading: Shading = 'plain') {
    const key = JSON.stringify([color, rough, metal, more, shading]);
    const had = this.cache.get(key);
    if (had) return had;
    const m = this.make(key, shading, { color, roughness: rough, metalness: metal, ...more });
    return metal > 0.5 || more.envMapIntensity ? this.reflect(m, more.envMapIntensity) : m;
  }

  glass() {
    return this.flat('hsl(190, 22%, 88%)', 0.04, 0, { transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  }

  frosted() {
    return this.flat('hsl(195, 14%, 90%)', 0.5, 0, { transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
  }

  /** Milky plastic with the sky behind it, as bright as the day is. */
  dome() {
    const m = this.flat('hsl(200, 10%, 92%)', 0.4, 0, { transparent: true, opacity: 0.9, side: THREE.DoubleSide, emissive: 'hsl(204, 45%, 94%)' });
    m.emissiveIntensity = this.day;
    return m;
  }

  private day = 0.8;
  private fill = 1;
  setDay(k: number) { this.day = k * k * 0.8; this.fill = k; this.dome(); for (const [m, much] of this.shiny) m.envMapIntensity = much * k; }

  glow(color = 'hsl(40, 100%, 88%)', strength = 1.2) {
    return this.flat(color, 0.5, 0, { emissive: color, emissiveIntensity: strength });
  }

  /** A product at its real size. */
  product(option: Option, textures: Textures, cover: Partial<Cover> = {}, alt?: Option, shading: Shading = 'plain', rough = roughOf(option), under = option) {
    const layout = option.checker ? 'grid' : cover.layout ?? (option.category === 'Floor' ? 'half' : 'grid');
    const look = (o: Option) => [o.swatch, o.gen, o.textureId && textures[o.textureId]?.src.length, o.textureId, o.textureWidthIn, o.textureHeightIn, o.textureMode, o.halfDrop, o.look?.maps, isTiled(o) && o.sizeIn];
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
