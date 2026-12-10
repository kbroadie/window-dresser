import * as THREE from 'three';
import { lightness, shade } from '../model/color';
import { shapeOf, tierGap } from '../model/things';
import { boxesIn } from '../model/stock';
import { formOf } from '../model/pieces';

/** A box narrower than any cabinet, in a project from before fillers were taken out, is drawn as a plain panel. */
const FILLER = 6;
import type { Lookup, Option, Shape, Textures, Thing } from '../model/types';
import { Kit, type Hole } from './kit';
import { CLEAR } from './lens';
import type { Files } from './files';
import { NOW_WALL, type Materials } from './materials';

/** Every fixture and piece of furniture, built to its real size. The back is at z 0, the front at z d, and x 0 is the middle. */

export interface Stuff {
  mats: Materials;
  files: Files;
  textures: Textures;
  lookup: Lookup;
  option?: Option;
  top?: Option;
  /** Sinks let into the top, in the thing's own inches. */
  holes: Hole[];
  /** Where dishwashers go under a counter, from left to right. */
  bays: [number, number][];
  /** For a skylight. */
  well?: Well;
  /** Between a tub and the walls at its ends. */
  gap: number;
  /** How thick the wall behind it is when the other side is outdoors. Otherwise 0. */
  outer: number;
}

/** How far up a skylight's shaft goes past a lowered ceiling, and how much the ceiling rises for every inch along and across it. */
export interface Well { up: number; along: number; across: number }

const PORCELAIN = 'hsl(45, 18%, 95%)', CHROME = 'hsl(205, 5%, 78%)', STEEL = 'hsl(205, 4%, 70%)', DARK = 'hsl(215, 6%, 13%)', BRASS = 'hsl(41, 50%, 56%)';

/** What is there today, by shape. */
const TODAY: Partial<Record<Shape, string>> = {
  vanity: 'hsl(19, 36%, 34%)', cabinetBase: 'hsl(40, 16%, 88%)', cabinetUpper: 'hsl(40, 16%, 88%)', cabinetTall: 'hsl(40, 16%, 88%)', ledge: 'hsl(38, 18%, 84%)', fridge: 'hsl(45, 8%, 92%)', range: 'hsl(45, 8%, 92%)', hood: 'hsl(45, 8%, 92%)', microwave: 'hsl(45, 12%, 92%)', dishwasher: 'hsl(215, 6%, 12%)',
  faucet: CHROME, trim: CHROME, mirror: CHROME, sconce: CHROME, sink: PORCELAIN, ceilingFan: 'hsl(40, 12%, 90%)', ceilingLight: 'hsl(45, 12%, 94%)', surround: 'hsl(40, 14%, 90%)', towelBar: CHROME, paperHolder: CHROME, vent: 'hsl(48, 16%, 74%)', cooler: 'hsl(43, 24%, 75%)', heatLamp: 'hsl(45, 16%, 91%)', switch: 'hsl(45, 14%, 91%)', outlet: 'hsl(45, 14%, 91%)',
};
const METAL = new Set<Shape>(['faucet', 'trim', 'sconce', 'towelBar', 'paperHolder', 'floorLamp', 'ceilingLight']);

/** Doors or drawers across a width, each close to a target size. */
/** The stock boxes of a run of cabinets, left to right, each with whether it is a filler. A run without them, or resized since, is one box. */
const boxesOf = (t: Thing, w: number) => {
  let at = -w / 2;
  return boxesIn(t, w).map((bw) => { const a = at; at += bw; return { a, b: at, filler: bw < FILLER }; });
};
const across = (w: number, target: number) => { const n = Math.max(1, Math.round(w / target)), each = w / n; return Array.from({ length: n }, (_, i) => ({ x: -w / 2 + each * (i + 0.5), w: each, i, n })); };

/** A run of cabinets longer than the model is made of several side by side, instead of one that's stretched. */
function fromFile(t: Thing, size: { w: number; d: number; h: number }, { files, textures }: Stuff, { look, sizeIn }: Option): THREE.Group | undefined {
  const shape = shapeOf(t), n = sizeIn && (shape === 'cabinetBase' || shape === 'cabinetUpper') ? Math.max(1, Math.round(size.w / sizeIn.w)) : 1, w = size.w / n;
  const one = files.get(look!, textures, { ...size, w }, shape === 'sink');
  if (!one || n === 1) return one;
  const out = new THREE.Group();
  out.userData.file = true;
  for (let i = 0; i < n; i++) { const c = i ? one.clone() : one; c.position.x = (i - (n - 1) / 2) * w; out.add(c); }
  return out;
}

/** The color of light at a temperature in kelvin, as a lit lens or shade shows it: amber at 2200, warm at 2700, cooler and whiter toward 4000. */
export function warmth(kelvin: number): string {
  const t = Math.min(1, Math.max(0, (kelvin - 2000) / 2500));
  return `hsl(${Math.round(28 + t * 22)}, ${Math.round(100 - t * 55)}%, ${Math.round(72 + t * 22)}%)`;
}

/** Cloth hung in folds from x0 to x1, from y0 up to y1, around z. */
function drape(k: Kit, m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z: number, deep: number) {
  const folds = Math.max(3, Math.round((x1 - x0) / 3.6)), n = Math.min(240, folds * 10), pos: number[] = [], at = (i: number, y: number): [number, number, number] => { const u = i / n; return [x0 + (x1 - x0) * u, y, z + Math.sin(u * Math.PI * 2 * folds) * deep * (y > y0 + 0.5 ? 0.8 : 1)]; };
  for (let i = 0; i < n; i++) { const a = at(i, y0), b = at(i + 1, y0), p = at(i, y1), q = at(i + 1, y1); pos.push(...a, ...b, ...p, ...b, ...q, ...p); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add(m, g);
}

/** Furniture that stands on the floor, which gets a soft shadow under it where it meets the floor. */
const GROUNDED = new Set(['sofa', 'armchair', 'bed', 'coffeeTable', 'diningTable', 'desk', 'chair', 'nightstand', 'dresser', 'bookcase', 'plant', 'floorLamp', 'ottoman', 'barCart', 'speaker', 'closet', 'tv']);
let contact: THREE.MeshBasicMaterial | undefined, grounded = true;
/** Shading off gives everything the same light, so the shadows under furniture go too. */
export function showGrounding(on: boolean) { grounded = on; if (contact) contact.visible = on; }
/**
 * The dark where a piece meets the floor, darkest under its middle and fading out past its edges.
 * Lamps far off light a room without shadows of their own, so without this a piece looks set on top of the floor rather than standing on it.
 */
function grounding(w: number, d: number): THREE.Mesh {
  if (!contact) {
    const c = document.createElement('canvas'), n = 64, ctx = c.getContext('2d')!;
    c.width = c.height = n;
    // Square with soft corners, since most furniture is.
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = Math.abs(x + 0.5 - n / 2) / (n / 2), v = Math.abs(y + 0.5 - n / 2) / (n / 2), r = Math.pow(Math.pow(u, 4) + Math.pow(v, 4), 0.25);
      ctx.fillStyle = `hsla(0, 0%, 0%, ${Math.max(0, Math.min(1, (1 - r) / 0.45)) ** 1.6})`;
      ctx.fillRect(x, y, 1, 1);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    contact = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, visible: grounded });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 7, d + 7).rotateX(-Math.PI / 2).translate(0, 0.6, d / 2), contact);
  // Drawn with the glass, after the floor, so it darkens the floor instead of hiding it.
  m.raycast = () => {};
  m.renderOrder = 1;
  m.layers.set(CLEAR);
  // Not part of the thing's shape, so it isn't outlined with it.
  m.userData.unmarked = true;
  return m;
}

export function buildThing(t: Thing, size: { w: number; d: number; h: number }, look: Stuff): THREE.Group {
  // Until a model arrives, the one drawn here stands in for it.
  const one = (look.option?.look?.model && fromFile(t, size, look, look.option)) || build(t, size, look);
  if (!(t.elev ?? 0) && GROUNDED.has(shapeOf(t))) one.add(grounding(size.w, size.d));
  if (!t.repeat || t.repeat.count < 2) return one;
  const out = new THREE.Group();
  if (one.userData.file) out.userData.file = true;
  out.userData.aim = one.userData.aim;
  for (let i = 0; i < t.repeat.count; i++) { const c = i ? one.clone() : one; c.position.x = (i - (t.repeat.count - 1) / 2) * t.repeat.spacing; out.add(c); }
  return out;
}

function build(t: Thing, { w, d, h }: { w: number; d: number; h: number }, { mats, textures, option, top, holes, bays, well, gap, outer }: Stuff): THREE.Group {
  const k = new Kit(), shape = shapeOf(t), color = option?.swatch ?? t.now ?? TODAY[shape] ?? PORCELAIN;
  let back: THREE.Group | undefined;
  if (option?.isNone) return new THREE.Group();
  const flat = (c: string, rough = 0.55, metal = 0) => mats.flat(c, rough, metal), both = { side: THREE.DoubleSide };
  /** What lights up takes the warmth of the light the product gives, when it says. */
  const glow = (c?: string, strength?: number, cloth?: boolean) => mats.glow(option?.kelvin ? warmth(option.kelvin) : c, strength, cloth);
  /** How far above (or below) the lit part its light really comes from, for lights that shine one way. */
  let aim = 0;
  const white = mats.flat(shape === 'toilet' || shape === 'tub' ? color : PORCELAIN, 0.14, 0, both), chrome = flat(CHROME, 0.16, 1), steel = flat(STEEL, 0.34, 0.9), dark = flat(DARK, 0.35), brass = flat(BRASS, 0.26, 0.95), black = flat(DARK, 0.08);
  const face = option && (option.gen || option.textureId || option.look?.maps) ? mats.product(option, textures, {}, undefined, 'plain') : METAL.has(shape) ? flat(color, 0.24, 0.95) : flat(color, 0.5);
  const body = flat(color, 0.5), deeper = flat(shade(color, -9), 0.6), legs = flat(option?.gen?.kind === 'wood' ? shade(color, -6) : 'hsl(24, 34%, 28%)', 0.5);
  const brushed = !!option && /brushed/i.test(option.name), metal = (c = color) => (brushed ? mats.brushed(c) : flat(c, 0.3, 0.75));
  const counter = top ? mats.product(top, textures) : undefined;
  /** An appliance handle: a steel bar from one point on the front to another, on a post at each end. */
  const bar = (x0: number, y0: number, x1: number, y1: number) => {
    const z = d + 1.1, r = 0.4, inset = x0 === x1 ? [0, Math.sign(y1 - y0) * 0.8] : [Math.sign(x1 - x0) * 0.8, 0];
    k.rod(steel, r, [x0, y0, z], [x1, y1, z]);
    for (const [x, y, s] of [[x0, y0, 1], [x1, y1, -1]] as const) k.rod(steel, 0.3, [x + s * inset[0], y + s * inset[1], d], [x + s * inset[0], y + s * inset[1], z]);
  };
  /** Shaker and inset doors are a frame of rails and stiles around a panel set back in it. */
  const framed = !!option && /shaker|inset|raised/i.test(option.name) && option.form !== 'slab';
  /** A door or drawer front, standing a little proud. */
  const front = (x: number, y: number, fw: number, fh: number, z: number, m: THREE.Material = face) => {
    const W = fw - 0.3, H = fh - 0.3, r = Math.min(2.4, W * 0.2, H * 0.2), y0 = y + 0.15;
    if (!framed || W < 7 || H < 5) return k.box(m, W, H, 0.75, x, y0, z + 0.37);
    return k.box(m, W - r * 2 + 0.2, H - r * 2 + 0.2, 0.4, x, y0 + r - 0.1, z + 0.2).box(m, r, H, 0.75, x - W / 2 + r / 2, y0, z + 0.37).box(m, r, H, 0.75, x + W / 2 - r / 2, y0, z + 0.37)
      .box(m, W - r * 2, r, 0.75, x, y0, z + 0.37).box(m, W - r * 2, r, 0.75, x, y0 + H - r, z + 0.37);
  };
  /** A few bottles of spirits, tall and short, around x, z. */
  const bottles = (x: number, y: number, z: number) => {
    const tints = ['hsl(140, 40%, 20%)', 'hsl(30, 70%, 38%)', 'hsl(200, 10%, 86%)', 'hsl(350, 50%, 28%)', 'hsl(40, 60%, 52%)'];
    ([[-3, -1.2, 11.5], [0.2, 1.6, 9], [3.2, -0.8, 12.5], [-0.8, 3, 7]] as const).forEach(([dx, dz, tall], i) => {
      const r = tall > 10 ? 1.45 : 1.8, g = flat(tints[i % tints.length], 0.08);
      k.turned(g, [[0.1, 0], [r, 0], [r, tall * 0.62], [r * 0.45, tall * 0.78], [0.42, tall * 0.86], [0.42, tall], [0.1, tall]], x + dx, y, z + dz).post(dark, 0.5, 0.5, 0.9, x + dx, y + tall - 0.2, z + dz, 12);
    });
  };
  /** Coupe glasses on their stems. */
  const coupes = (x: number, y: number, z: number, n = 4) => {
    const g = mats.glass(0.3, 'hsl(200, 12%, 80%)');
    for (let i = 0; i < n; i++) k.turned(g, [[1.3, 0], [0.18, 0.25], [0.18, 3.4], [1.6, 3.7], [2.1, 4.6], [1.95, 4.6], [0.1, 3.9]], x + ((i % 2) - 0.5) * 4.6, y, z + (Math.floor(i / 2) - 0.5) * 4.6);
  };
  const knobs = !option && shape.startsWith('cabinet'), cream = flat('hsl(42, 30%, 85%)', 0.35);
  // Slab doors open with a push or from the gap above, so they have nothing to hold.
  const slab = option?.form === 'slab', pull = (x: number, y: number, z: number, tall = true) => (slab ? k : held(x, y, z, tall));
  const held = (x: number, y: number, z: number, tall = true) => (knobs ? k.rod(cream, 0.3, [x, y, z + 0.6], [x, y, z + 1.4]).ball(cream, 0.75, 0.75, 0.5, x, y, z + 1.6) : tall ? k.rod(brass, 0.22, [x, y - 2, z + 1.6], [x, y + 2, z + 1.6]).rod(brass, 0.18, [x, y - 1.7, z + 0.6], [x, y - 1.7, z + 1.6]).rod(brass, 0.18, [x, y + 1.7, z + 0.6], [x, y + 1.7, z + 1.6]) : k.rod(brass, 0.22, [x - 2, y, z + 1.6], [x + 2, y, z + 1.6]).rod(brass, 0.18, [x - 1.7, y, z + 0.6], [x - 1.7, y, z + 1.6]).rod(brass, 0.18, [x + 1.7, y, z + 0.6], [x + 1.7, y, z + 1.6]));
  /** Sides, back and bottom, left open on top for a sink. */
  const carcass = (cw: number, ch: number, cd: number, y: number, z0 = 0, m: THREE.Material = body, x = 0) => k.box(m, 0.75, ch, cd, x - cw / 2 + 0.375, y, z0 + cd / 2).box(m, 0.75, ch, cd, x + cw / 2 - 0.375, y, z0 + cd / 2).box(m, cw - 1.5, ch, 0.5, x, y, z0 + 0.25).box(m, cw - 1.5, 0.75, cd, x, y, z0 + cd / 2).box(m, cw - 1.5, ch, 0.5, x, y, z0 + cd - 0.25);
  const splayed = (x: number, z: number, y: number, lean = 1.6) => k.rod(legs, 0.5, [x + Math.sign(x) * lean * 0.5, 0, z + (z > d / 2 ? lean : -lean) * 0.4], [x, y, z], 0.85);
  const fourLegs = (y: number, inX = 3, inZ = 3) => { for (const x of [-w / 2 + inX, w / 2 - inX]) for (const z of [inZ, d - inZ]) splayed(x, z, y); };

  switch (shape) {
    case 'toilet': {
      const tank = h * 0.5, zc = d * 0.62, rx = w * 0.41, rz = d * 0.36;
      k.soft(white, w * 0.96, tank - 1.6, 7.5, 0, h - tank, 4, 1.4).soft(white, w, 1.7, 8.4, 0, h - 1.7, 4.3, 0.7);
      k.turned(white, [[rx * 0.62, 0], [rx * 0.6, 1], [rx * 0.5, 4], [rx * 0.56, 8], [rx * 0.9, h * 0.43], [rx, h * 0.5], [rx * 0.98, h * 0.52], [rx * 0.76, h * 0.52], [rx * 0.6, h * 0.42], [0.1, h * 0.34]], 0, 0, zc, rz / rx);
      k.box(white, rx * 1.1, h * 0.47, d * 0.34, 0, 0, d * 0.26);
      k.turned(white, [[0.1, 0], [rx * 1.02, 0], [rx * 1.04, 0.5], [rx, 1.1], [0.1, 1.3]], 0, h * 0.525, zc, rz / rx);
      k.rod(chrome, 0.3, [-w * 0.36, h - 4, 7.6], [-w * 0.36, h - 4, 8.8]).rod(chrome, 0.25, [-w * 0.36, h - 4, 8.8], [-w * 0.22, h - 4.5, 8.8]);
      break;
    }
    case 'vanity': {
      // What is there now stands on the floor, with a plain panel over the doors.
      const foot = option ? Math.min(6, h * 0.18) : 3.5, strip = option ? 0 : 5, slab = 1.2, ch = h - foot - slab, cw = w - 1, cd = d - 1;
      const basin: Hole = holes[0] ?? { x: 0, z: d * 0.54, w: Math.min(17, w * 0.62), d: Math.min(12, d * 0.58), r: 5 };
      carcass(cw, ch, cd - 0.8, foot);
      for (const c of across(cw - 1, 14)) {
        const x = c.x + (c.n === 1 || c.i < c.n / 2 ? 1 : -1) * (c.w / 2 - 1.8), y = foot + (ch - strip) * 0.68;
        front(c.x, foot + 0.6, c.w, ch - strip - 1.2, cd - 0.8);
        if (option) pull(x, y, cd - 0.8); else k.rod(chrome, 0.25, [x, y, cd - 0.2], [x, y, cd + 0.8]).ball(chrome, 0.65, 0.65, 0.45, x, y, cd + 1);
      }
      if (strip) { front(0, foot + ch - strip - 0.3, cw - 1, strip, cd - 0.8); k.box(dark, cw, foot, cd - 3, 0, 0, (cd - 3) / 2); } else for (const x of [-cw / 2 + 2, cw / 2 - 2]) for (const z of [2, cd - 2.5]) splayed(x, z, foot, 0.6);
      k.slab(counter ?? white, w, slab, d, 0, h - slab, d / 2, 0.3, [basin]).bowl(white, basin, h - 0.05, 5.5);
      k.box(counter ?? white, w, 2.6, 0.7, 0, h, 0.35).post(chrome, 0.8, 0.8, 0.15, basin.x, h - 5.5, basin.z);
      break;
    }
    case 'tub': {
      const rim = { x: 0, z: d / 2, w: w - 5.5, d: d - 6, r: 9 }, end = t.flip ? -1 : 1;
      k.slab(white, w, 1.4, d, 0, h - 1.4, d / 2, 1, [rim]).bowl(white, rim, h - 0.1, Math.min(h - 2, 14), 0.86);
      k.box(white, w, h - 1.2, 0.8, 0, 0, d - 0.5).box(white, 0.8, h - 1.2, d - 0.2, -w / 2 + 0.4, 0, d / 2).box(white, 0.8, h - 1.2, d - 0.2, w / 2 - 0.4, 0, d / 2);
      k.post(chrome, 1.2, 1.2, 0.15, end * (w / 2 - 12), h - Math.min(h - 2, 14) + 0.02, d / 2);
      break;
    }
    case 'tubDoor': {
      if (option?.form === 'curtain') {
        // A curtain on a rod across the front of the tub, drawn back toward one end.
        const cloth = mats.flat(color, 0.95, 0, { side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
        drape(k, cloth, -w / 2 + 1, w * 0.18, 0.5, h - 1.4, d / 2, 1.2);
        k.rod(brass, 0.4, [-w / 2, h - 0.8, d / 2], [w / 2, h - 0.8, d / 2]);
        break;
      }
      const chrome = option?.form === 'framed' ? metal() : flat(CHROME, 0.16, 1), g = option?.form === 'framed' ? mats.glass(0.08) : mats.glass(0.12, option ? shade(option.swatch, -40) : undefined);
      k.box(chrome, w, 1.2, 2, 0, h - 1.2, d / 2).box(chrome, w, 0.7, 2, 0, 0, d / 2).box(chrome, 0.9, h, 1.6, -w / 2 + 0.45, 0, d / 2).box(chrome, 0.9, h, 1.6, w / 2 - 0.45, 0, d / 2);
      k.box(g, w * 0.53, h - 2, 0.3, -w * 0.23, 0.8, d / 2 - 0.5).box(g, w * 0.53, h - 2, 0.3, w * 0.23, 0.8, d / 2 + 0.5);
      k.rod(chrome, 0.4, [-w * 0.1, h * 0.52, d / 2 - 1.8], [-w * 0.4, h * 0.52, d / 2 - 1.8]).rod(chrome, 0.4, [w * 0.1, h * 0.52, d / 2 + 1.8], [w * 0.4, h * 0.52, d / 2 + 1.8]);
      break;
    }
    case 'surround': {
      // Tile, when it has some, is laid to its real size over the kit.
      const m = top ? mats.product(top, textures) : option ? mats.product(option, textures) : flat(color, 0.3);
      const end = Math.max(0.35, gap);
      // The back is its own mesh, so a room seen from above can leave it out while the ends stay.
      back = new Kit().box(m, w, h, 0.35, 0, 0, 0.18).build();
      back.userData.back = true;
      for (const s of [-1, 1]) {
        k.box(m, end, h, d, s * (w / 2 - end / 2), 0, d / 2);
        // The wall beside a short tub comes forward as well.
        if (gap) k.box(mats.product(NOW_WALL, textures), end, t.elev, d, s * (w / 2 - end / 2), -t.elev, d / 2);
      }
      break;
    }
    case 'panel': k.box(mats.product(option ?? NOW_WALL, textures, {}, undefined, 'plain', undefined, NOW_WALL), w, h, 0.2, 0, 0, 0.12); break;
    case 'trim': {
      const y = h - 2;
      k.rod(face, 0.45, [0, y, 0.2], [0, y, 0.6], 1.1).pipe(face, 0.36, [[0, y, 0], [0, y + 1.2, d * 0.45], [0, y, d * 0.8], [0, y - 2, d * 1.05]]).rod(face, 0.7, [0, y - 1.6, d], [0, y - 4, d * 1.25], 2.4);
      k.rod(face, 3.1, [0, h * 0.34, 0], [0, h * 0.34, 0.5]).rod(face, 0.9, [0, h * 0.34, 0.4], [0, h * 0.34, 2.4]).rod(face, 0.3, [0, h * 0.34, 2.1], [0, h * 0.34 - 3, 2.5]);
      k.rod(face, 1.1, [0, 1.4, 0], [0, 1.2, d * 0.95]);
      break;
    }
    case 'faucet':
      if (h > 10) k.post(face, 0.9, 1.1, 1, 0, 0, 1.6).pipe(face, 0.5, [[0, 0.5, 1.6], [0, h * 0.7, 1.6], [0, h - 0.5, d * 0.4], [0, h * 0.85, d * 0.85], [0, h * 0.58, d * 0.95]]).rod(face, 0.34, [0.8, 3, 1.6], [3, 4.5, 1.6]);
      else {
        k.post(face, 0.85, 1, 0.5, 0, 0, 1).pipe(face, 0.42, [[0, 0.3, 1], [0, h * 0.75, 1.1], [0, h - 0.4, d * 0.5], [0, h * 0.62, d]]);
        for (const x of [-w / 2 + 0.6, w / 2 - 0.6]) k.post(face, 0.6, 0.8, 1.6, x, 0, 1).rod(face, 0.24, [x, 1.7, 1], [x + Math.sign(x) * 1.2, 2.1, 1.3]);
      }
      break;
    case 'mirror': {
      const glass = flat('hsl(200, 8%, 92%)', 0.03, 1), round = option && /round|circle|oval|sunburst|starburst/i.test(option.name) ;
      if (round) k.add(face, new THREE.CylinderGeometry(1, 1, d, 48).rotateX(Math.PI / 2).scale(w / 2, h / 2, 1).translate(0, h / 2, d / 2)).add(glass, new THREE.CylinderGeometry(1, 1, 0.2, 48).rotateX(Math.PI / 2).scale(w / 2 - 0.8, h / 2 - 0.8, 1).translate(0, h / 2, d + 0.02));
      else k.slabUp(face, w, h, d, 0, 0, 0, option ? 2 : 0.3).slabUp(glass, w - 1.5, h - 1.5, 0.1, 0, 0.75, d, option ? 1.4 : 0.2);
      break;
    }
    case 'sconce': {
      if (option?.form === 'uplight') {
        // An alabaster bowl open to the ceiling, on a short arm.
        k.rod(face, Math.min(2.2, w * 0.3), [0, h * 0.3, 0], [0, h * 0.3, 0.6]).rod(face, 0.35, [0, h * 0.3, 0.5], [0, h * 0.3, d * 0.55]);
        k.turned(glow('hsl(38, 50%, 86%)', 0.7, true), [[0.1, 0], [w * 0.18, 0.2], [w * 0.42, h * 0.4], [w / 2, h * 0.62], [w / 2 - 0.3, h * 0.62]], 0, h * 0.3, d * 0.55);
        aim = 4;
        break;
      }
      if (!option && /panel/i.test(t.name ?? '')) {
        // A porcelain lampholder with a bulb that opens into three lit panels, folded back a little.
        const porcelain = flat('hsl(40, 18%, 88%)', 0.3), white = flat('hsl(0, 0%, 95%)', 0.5), y = h / 2, hub = Math.min(4, d * 0.4), len = Math.min(w, h) / 2 - 1.8, at = d - hub * 0.6;
        k.rod(porcelain, 2.3, [0, y, 0], [0, y, 0.8]).rod(porcelain, 1.1, [0, y, 0.8], [0, y, 2.4], 1.6).rod(dark, 0.9, [0, y, 2.4], [0, y, d - hub]).rod(white, 1.8, [0, y, d - hub], [0, y, d]);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + Math.PI / 2, lean = (g: THREE.BufferGeometry) => g.translate(0, 1.8 + len / 2, 0).rotateX(-0.4).rotateZ(a).translate(0, y, at);
          k.add(white, lean(new THREE.BoxGeometry(4.2, len, 0.5))).add(glow(), lean(new THREE.BoxGeometry(2.8, len - 1.5, 0.2).translate(0, 0, 0.3)));
        }
        break;
      }
      if (!option && /flood/i.test(t.name ?? '')) {
        // A flood bulb in a lampholder on a round box, aimed down.
        const box = flat('hsl(36, 12%, 88%)', 0.6), holder = flat('hsl(80, 4%, 60%)', 0.6), y = h - 3, p = (s: number): [number, number, number] => [0, y - 0.6 * s, 2 + 0.8 * s];
        k.rod(box, 2.6, [0, y, 0], [0, y, 0.7]).rod(holder, 0.8, [0, y, 0.7], [0, y, 2]).rod(holder, 1, p(0), p(2.5), 1.1).rod(chrome, 1, p(2.5), p(4.5), 2.4).rod(glow(), 2.4, p(4.5), p(4.7));
        break;
      }
      if (!option && w > 10) {
        // Two glass bells on arms that curve out from an oval plate.
        k.add(chrome, new THREE.CylinderGeometry(1, 1, 0.7, 32).rotateX(Math.PI / 2).scale(2.1, h * 0.36, 1).translate(0, h * 0.55, 0.35));
        for (const s of [-1, 1]) {
          const x = s * (w / 2 - 2.9), z = d - 3, y = h * 0.66;
          k.pipe(chrome, 0.25, [[s * 0.4, h * 0.6, 0.6], [x * 0.5, h - 0.3, z * 0.7], [x * 0.9, h - 0.4, z], [x, y, z]]).post(chrome, 1.1, 1.3, 1.4, x, y - 0.6, z);
          k.turned(glow(), [[1.2, y - 0.4], [1.6, y - 1.6], [1.9, y - 3.6], [2.8, 0]], x, 0, z, 1);
        }
        break;
      }
      if (!option && /globe/i.test(t.name ?? '')) {
        // A glass globe on a small round fitter.
        const r = Math.min(w, h) / 2;
        k.box(chrome, 3, 3, 0.5, 0, h / 2 - 1.5, 0.25).rod(chrome, 1.5, [0, h / 2, 0.5], [0, h / 2, d - r * 1.8]).ball(glow(), r, r, r, 0, h / 2, d - r);
        break;
      }
      if (!option) {
        // A white glass tube on a small plate.
        const r = Math.min(w, d - 0.6) / 2;
        k.box(chrome, w * 0.55, h * 0.55, 0.5, 0, h * 0.22, 0.25).post(glow(), r, r * 0.94, h, 0, 0, d - r, 28);
        break;
      }
      k.rod(face, Math.min(2.4, w * 0.35), [0, h * 0.4, 0], [0, h * 0.4, 0.7]).rod(face, 0.35, [0, h * 0.4, 0.5], [0, h * 0.4, d * 0.55]).post(face, 0.9, 0.9, 1, 0, h * 0.34, d * 0.55);
      if (w > 14) for (const x of [-w * 0.35, 0, w * 0.35]) k.ball(glow(), 2.3, 2.3, 2.3, x, h * 0.6, d * 0.55).rod(face, 0.4, [-w * 0.35, h * 0.4, d * 0.55], [w * 0.35, h * 0.4, d * 0.55]);
      else k.ball(glow(), w * 0.42, Math.min(h * 0.3, w * 0.5), w * 0.42, 0, h * 0.64, d * 0.55);
      break;
    }
    case 'towelBar': {
      const y = h / 2;
      for (const s of [-1, 1]) k.box(face, 2, 2, 0.4, s * (w / 2 - 1), y - 1, 0.2).box(face, 1, 1, d - 0.3, s * (w / 2 - 1), y - 0.5, (d - 0.3) / 2);
      k.box(face, w - 2, 0.7, 0.7, 0, y - 0.35, d - 0.7);
      break;
    }
    case 'paperHolder': {
      const r = Math.min(2, h * 0.34), z = Math.max(r * 0.6, d - r), y = h * 0.46;
      k.box(face, w, h, 0.3, 0, 0, 0.15).box(dark, w - 1.4, h - 1.6, 0.1, 0, 0.8, 0.32);
      for (const s of [-1, 1]) k.box(face, 0.4, 1.4, z + 0.5, s * (w / 2 - 0.6), y - 0.7, (z + 0.5) / 2);
      k.rod(flat('hsl(45, 10%, 95%)', 0.95), r, [-w / 2 + 1, y, z], [w / 2 - 1, y, z]);
      break;
    }
    case 'vent': {
      // Two sets of slats with a bar between them.
      k.box(face, w, h, d, 0, 0, d / 2);
      const each = (w - 3.4) / 2;
      for (const s of [-1, 1]) {
        const x = s * (each / 2 + 0.4), n = Math.max(3, Math.round(each / 0.6));
        k.box(dark, each, h - 2.6, 0.05, x, 1.3, d + 0.01);
        for (let i = 0; i < n; i++) k.box(face, 0.2, h - 2.6, 0.25, x - each / 2 + (i + 0.5) * (each / n), 1.3, d + 0.1);
      }
      break;
    }
    case 'switch': case 'outlet': {
      // A plate with room for one, two or three side by side. The name says what is in it.
      const name = option?.name ?? t.name ?? '', n = Math.max(1, Math.round((w - 0.9) / 1.82)), each = 1.82, y = h / 2, thick = Math.min(0.2, d * 0.7), seam = flat(shade(color, -22), 0.8), toggle = /toggle/i.test(name) || (shape === 'outlet' && n > 1), square = /gfci|decora|usb/i.test(name);
      k.soft(body, w, h, thick, 0, 0, thick / 2, 0.09);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * each, on = shape === 'switch' || (n > 1 && i === n - 1 && /switch/i.test(name));
        if (on && toggle) { k.box(seam, 0.42, 0.95, 0.02, x, y - 0.475, thick); k.add(body, new THREE.BoxGeometry(0.28, 0.42, 0.6).rotateX(-0.5).translate(x, y + 0.12, thick + 0.2)); }
        else if (on) { k.box(seam, 1.34, 2.68, 0.02, x, y - 1.34, thick); for (const s of [-1, 1]) k.add(body, new THREE.BoxGeometry(1.26, 1.3, 0.1).rotateX(s * 0.06).translate(x, y + s * 0.65, thick + 0.03)); }
        else {
          if (square) k.box(seam, 1.34, 2.68, 0.02, x, y - 1.34, thick).box(body, 1.26, 2.6, 0.08, x, y - 1.3, thick);
          for (const s of [-1, 1]) {
            const c = y + s * 0.77, z = thick + (square ? 0.05 : 0.04);
            if (!square) k.add(seam, new THREE.CylinderGeometry(0.72, 0.72, 0.02, 24).rotateX(Math.PI / 2).translate(x, c, thick)).add(body, new THREE.CylinderGeometry(0.67, 0.67, 0.08, 24).rotateX(Math.PI / 2).translate(x, c, thick));
            k.box(dark, 0.08, 0.34, 0.02, x - 0.25, c - 0.05, z).box(dark, 0.08, 0.28, 0.02, x + 0.25, c - 0.02, z).add(dark, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12).rotateX(Math.PI / 2).translate(x, c - 0.32, z));
          }
        }
      }
      break;
    }
    case 'heatLamp': {
      // A red bulb standing out of a round plate.
      const c = d / 2, r = w / 2, b = r * 0.625, plate = 0.4, low = h - plate;
      k.turned(option ? metal() : body, [[b, h - 0.02], [b, low + 0.1], [b + 0.15, low], [r - 0.25, low], [r, low + 0.15], [r, h]], 0, 0, c);
      k.turned(glow('hsl(8, 82%, 40%)', 1), [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((q): [number, number] => [Math.max(0.05, (b - 0.15) * Math.sin((q * Math.PI) / 2)), h * (1 - Math.cos((q * Math.PI) / 2))]), 0, 0, c);
      break;
    }
    case 'cooler': {
      // A plain panel with a long handle, over a thin metal sleeve.
      k.box(steel, w - 1, 0.5, 0.6, 0, 0, 0.3).soft(body, w, h - 0.5, d, 0, 0.5, d / 2, 0.5);
      const long = w * 0.76, low = h * 0.3, tall = h * 0.11, x = -w / 2 + w * 0.04 + long / 2;
      k.slabUp(deeper, long, tall, 0.04, x, low, d, tall / 2).slabUp(body, long - 0.4, tall - 0.4, 0.3, x, low + 0.2, d, tall / 2 - 0.2).box(deeper, w * 0.13, tall * 0.5, 0.06, -w / 2 + w * 0.12, low + tall * 0.25, d + 0.3);
      if (!outer) break;
      // The box outside, with slats on three sides. It hangs lower than the panel and a little to the right of it.
      const W = 36, H = 44, D = 29, X = 4.5, Y = 19.3 - H, back = -outer, shell = flat(option ? color : 'hsl(52, 20%, 83%)', 0.5), slats = flat(option ? shade(color, -6) : 'hsl(38, 14%, 72%)', 0.6), inside = flat('hsl(34, 8%, 30%)', 0.9);
      k.soft(shell, W, 5, D, X, Y, back - D / 2, 0.8).soft(shell, W, 3.5, D, X, Y + H - 3.5, back - D / 2, 0.8).box(inside, W - 2.4, H - 8, D - 1.4, X, Y + 4.8, back - (D - 1.4) / 2);
      for (const s of [-1, 1]) k.box(shell, 2.4, H - 8, 2.4, X + s * (W / 2 - 1.3), Y + 4.8, back - D + 1.3).box(shell, 1.2, H - 8, 1.5, X + s * (W / 2 - 0.7), Y + 4.8, back - 0.75);
      const y0 = Y + 5, y1 = Y + H - 3.5, n = Math.round((y1 - y0 - 5) / 1.1);
      for (let i = 0; i <= n; i++) {
        const y = y0 + 2.2 + i * 1.1;
        k.box(slats, W - 5, 0.6, 0.5, X, y, back - D + 0.75);
        for (const s of [-1, 1]) k.box(slats, 0.5, 0.6, D - 4, X + s * (W / 2 - 0.95), y, back - D / 2 + 0.4);
      }
      for (const y of [y0, y1 - 2.2]) { k.box(slats, W - 5, 2.2, 0.6, X, y, back - D + 0.75); for (const s of [-1, 1]) k.box(slats, 0.6, 2.2, D - 4, X + s * (W / 2 - 0.95), y, back - D / 2 + 0.4); }
      for (let i = 0; i <= 5; i++) {
        k.box(slats, i % 5 ? 0.7 : 1.4, y1 - y0, 0.6, X + (i / 5 - 0.5) * (W - 6), y0, back - D + 0.72);
        for (const s of [-1, 1]) k.box(slats, 0.6, y1 - y0, i % 5 ? 0.7 : 1.4, X + s * (W / 2 - 0.92), y0, back - D / 2 + 0.4 + (i / 5 - 0.5) * (D - 5));
      }
      break;
    }
    case 'fan': {
      k.soft(body, w, 0.8, d, 0, 0, d / 2, 0.35);
      for (let z = 2; z < d - 1.5; z += 1.1) k.box(dark, w - 3, 0.1, 0.35, 0, -0.04, z);
      break;
    }
    case 'skylight': {
      // A white shaft from the ceiling up through the roof, and a dome on a curb. The dome starts at h.
      // A skyspace has no frame to see from under it: the ceiling turns up into a white shaft at a knife edge, and the glass on top is flat, so the sky looks set into the ceiling.
      const sky = option?.form === 'skyspace', { along, across } = well ?? { along: 0, across: 0 }, frame = flat(option && !sky ? color : 'hsl(205, 4%, 74%)', 0.4, 0.6), shaft = mats.flat(sky ? color : 'hsl(45, 14%, 94%)', sky ? 1 : 0.9, 0, both), curb = flat('hsl(42, 8%, 84%)', 0.85);
      const c = ([[-1, 0], [1, 0], [1, 1], [-1, 1]] as const).map(([x, z]) => ({ x: (x * w) / 2, z: z * d, y: (along * x * w) / 2 + across * (z - 0.5) * d })), pos: number[] = [];
      c.forEach((a, i) => { const b = c[(i + 1) % 4]; pos.push(a.x, a.y, a.z, b.x, b.y, b.z, b.x, h, b.z, a.x, a.y, a.z, b.x, h, b.z, a.x, h, a.z); });
      const walls = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      walls.computeVertexNormals();
      k.add(shaft, walls);
      const ring = (m: THREE.Material, wide: number, y: number, tall: number) => k.slab(m, w + wide * 2, tall, d + wide * 2, 0, y, d / 2, 0.2, [{ x: 0, z: d / 2, w: w + 0.1, d: d + 0.1, r: 0.01 }]);
      ring(curb, 1.5, h - 6, 6); ring(frame, 2, h, 0.6);
      const n = 16, rise = sky ? 0.2 : Math.min(w, d) * 0.26, dome = new THREE.PlaneGeometry(w + 2, d + 2, n, n).rotateX(-Math.PI / 2), at = dome.attributes.position;
      for (let i = 0; i < at.count; i++) { const u = Math.abs(at.getX(i)) / (w / 2 + 1), v = Math.abs(at.getZ(i)) / (d / 2 + 1); at.setY(i, rise * Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v ** 4)))); }
      dome.computeVertexNormals();
      k.add(mats.dome(), dome.translate(0, h + 0.6, d / 2));
      break;
    }
    case 'cabinetBase': {
      // The boxes sit back an inch from the front of the counter, and reach the wall unless they are shallower than it.
      const kick = 4, slab = 1.5, ch = h - kick - slab, cd = d - 1, deep = Math.min(t.deep ?? cd, cd), z0 = cd - deep, kind = formOf(t, shape);
      const drawer = Math.min(6.5, ch * 0.25), ends = [-w / 2, ...bays.flat(), w / 2], boxes = boxesOf(t, w), m = counter ?? flat('hsl(38, 18%, 84%)', 0.35);
      if (kind === 'susan') {
        // An L into the corner, 24 in. deep along each wall, with two doors hinged together across the inside corner and a turntable behind them.
        const s = t.flip ? -1 : 1, a = 24, X = (x: number) => s * x;
        k.box(dark, w, kick, a - 3, 0, 0, (a - 3) / 2).box(dark, a - 3, kick, d, X(w / 2 - (a - 3) / 2), 0, d / 2);
        k.box(body, w, ch, a - 0.8, 0, kick, (a - 0.8) / 2).box(body, a - 0.8, ch, d - a + 0.8, X(w / 2 - (a - 0.8) / 2), kick, a - 0.8 + (d - a + 0.8) / 2);
        front(X(-a / 2), kick + 0.2, w - a, ch - 0.2, a - 0.8);
        k.box(face, 0.75, ch - 0.5, d - a - 0.3, X(w / 2 - a + 0.8 - 0.37), kick + 0.35, a + (d - a) / 2);
        pull(X(-a / 2 - (w - a) / 2 + 1.8), h - slab - 4, a - 0.8);
        const top = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, d], [w / 2 - a - 1, d], [w / 2 - a - 1, a + 1], [-w / 2, a + 1]].map(([p, q]) => new THREE.Vector2(X(p), q)));
        k.add(m, new THREE.ExtrudeGeometry(top, { depth: slab, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, h, 0));
        if (!t.through) k.box(m, w, 3.5, 0.75, 0, h, 0.375).box(m, 0.75, 3.5, d - 0.75, X(w / 2 - 0.375), h, 0.75 + (d - 0.75) / 2);
        break;
      }
      for (let i = 0; i < ends.length; i += 2) {
        const [a, b] = [ends[i], ends[i + 1]];
        if (b - a < 1) continue;
        k.box(dark, b - a, kick, deep - 3, (a + b) / 2, 0, z0 + (deep - 3) / 2);
        carcass(b - a, ch, deep - 0.8, kick, z0, body, (a + b) / 2);
        // Nothing opens behind the cabinets around the corner. A filler is one plain panel.
        const blind = kind === 'blind';
        const [a2, b2] = [blind && t.flip && i === 0 ? a + d : a, blind && !t.flip && i + 2 === ends.length ? b - d : b], z = cd - 0.8, y0 = kick + 0.2, y1 = h - slab;
        for (const o of boxes) {
          const [p, q] = [Math.max(o.a, a2), Math.min(o.b, b2)], mid = (p + q) / 2;
          if (q - p < (o.filler ? 0.5 : 6)) continue;
          if (o.filler) { front(mid, y0, q - p, ch - 0.2, z); continue; }
          const side = (c: { i: number; n: number; w: number }) => (c.n === 1 || c.i % 2 === 0 ? 1 : -1) * (c.w / 2 - 1.8);
          if (kind === 'drawers') {
            // A shallow drawer on top of two deep ones.
            const deepOne = (ch - drawer) / 2;
            for (const c of across(q - p, 36)) for (const [y, fh] of [[y1 - drawer, drawer], [y0 + deepOne, deepOne], [y0, deepOne]]) { front(mid + c.x, y, c.w, fh, z); pull(mid + c.x, y + fh - Math.min(3, fh / 2), z, false); }
          } else if (kind === 'pullout') {
            // One front that slides out with the bins or the racks on it.
            front(mid, y0, q - p, ch - 0.2, z); pull(mid, y1 - 3, z, false);
          } else if (kind === 'microwave') {
            // A shelf for the microwave, open in front, over a drawer.
            const shelf = Math.min(17, ch - 8), sy = y1 - shelf - 0.75, mw = q - p - 2.5, mh = Math.min(14, shelf - 2.5);
            k.box(deeper, q - p - 1.5, shelf, 0.2, mid, sy, z - 0.1).box(body, q - p - 1.5, 0.75, deep - 1, mid, sy - 0.75, z0 + (deep - 1) / 2);
            k.box(steel, mw, mh, 1.2, mid, sy, z - 0.6).box(black, mw * 0.62, mh - 3, 0.1, mid - mw * 0.14, sy + 1.5, z + 0.02).box(dark, mw * 0.2, mh - 3, 0.1, mid + mw * 0.36, sy + 1.5, z + 0.02);
            front(mid, y0, q - p, sy - 0.75 - y0, z); pull(mid, sy - 4, z, false);
          } else if (kind === 'open') {
            // Open shelves at the end of a row.
            k.box(deeper, q - p - 1.5, ch - 1.5, 0.1, mid, y0 + 0.5, z + 0.05);
            for (const y of [y0, y0 + (ch - 0.75) / 2, y1 - 0.75]) k.box(body, q - p - 1.5, 0.75, 0.4, mid, y, z + 0.3);
          } else {
            // A drawer over doors, or on a sink cabinet a panel that only tips out, with nothing behind it.
            const sink = kind === 'sink';
            for (const c of across(q - p, 18)) {
              front(mid + c.x, y1 - drawer, c.w, drawer, z); if (!sink || c.n === 1) pull(mid + c.x, y1 - drawer / 2, z, false);
              front(mid + c.x, y0, c.w, ch - drawer - 0.2, z); pull(mid + c.x + side(c), y1 - drawer - 4, z);
            }
          }
        }
      }
      k.slab(m, w, slab, d, 0, h - slab, d / 2, 0, holes);
      if (!t.through) k.box(m, w, 3.5, 0.75, 0, h, 0.375);
      break;
    }
    case 'ledge': {
      // Round corners in front, unless it is cut from a countertop, and a narrower piece off the back of one end to make an L.
      const r = t.topId ? 0 : Math.min(6.5, d / 2, w / 2), s = t.flip ? -1 : 1, x = s * (w / 2), o = new THREE.Shape();
      if (t.leg) { o.moveTo(-x, -t.leg.d); o.lineTo(-x + s * t.leg.w, -t.leg.d); o.lineTo(-x + s * t.leg.w, 0); } else o.moveTo(-x, 0);
      o.lineTo(x, 0);
      if (r) { o.lineTo(x, d - r); o.absarc(x - s * r, d - r, r, t.flip ? Math.PI : 0, Math.PI / 2, t.flip); o.lineTo(-x + s * r, d); o.absarc(-x + s * r, d - r, r, Math.PI / 2, t.flip ? 0 : Math.PI, t.flip); } else { o.lineTo(x, d); o.lineTo(-x, d); }
      o.closePath();
      k.add(counter ?? flat(color, 0.35), new THREE.ExtrudeGeometry(o, { depth: h, bevelEnabled: false, curveSegments: 12 }).rotateX(Math.PI / 2).translate(0, h, 0));
      break;
    }
    case 'hangingShelf': {
      // Two shelves on steel rods that run up to the ceiling, or just one. The lowest is at the bottom.
      const wood = option ? face : flat('hsl(34, 40%, 62%)', 0.6), rod = flat(DARK, 0.4, 0.6), gap = tierGap(h);
      for (const y of option?.form === 'single' ? [0] : [0, gap]) k.box(wood, w, 1.25, d, 0, y, d / 2);
      for (const x of [-w / 2 + 3, w / 2 - 3]) for (const z of [2.5, d - 2.5]) k.rod(rod, 0.3, [x, 0, z], [x, h, z]);
      break;
    }
    case 'wallShelf': {
      // A board on two brass brackets, or a floating one fixed from behind that is all board.
      const wood = option ? face : flat('hsl(34, 40%, 62%)', 0.6), in1 = Math.min(6, w / 5);
      if (option?.form === 'floating') { k.box(wood, w, h, d, 0, 0, d / 2); break; }
      k.box(wood, w, 1.25, d, 0, h - 1.25, d / 2);
      for (const x of [-w / 2 + in1, w / 2 - in1]) k.box(brass, 0.3, h - 1.25, 0.5, x, 0, 0.25).box(brass, 0.3, 0.3, d * 0.8, x, h - 1.55, d * 0.4);
      break;
    }
    case 'cabinetUpper': {
      const kind = formOf(t, shape);
      if (kind === 'diagonal') {
        // As deep as its neighbors at both ends, with the front cut across.
        const s = t.flip ? -1 : 1, c = Math.min(12.5, w / 2, d / 2), x = s * (w / 2), a = new THREE.Vector2(-x, c), b = new THREE.Vector2(x - s * c, d), o = new THREE.Shape([[-x, 0], [x, 0], [x, d], [b.x, b.y], [a.x, a.y]].map(([p, q]) => new THREE.Vector2(p, q)));
        k.add(body, new THREE.ExtrudeGeometry(o, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, h, 0));
        const len = a.distanceTo(b), n = new THREE.Vector2(-s * (d - c), w - c).normalize(), turn = Math.atan2(n.x, n.y), at = (g: THREE.BufferGeometry) => g.rotateY(turn).translate((a.x + b.x) / 2, 0, (a.y + b.y) / 2);
        k.add(face, at(new THREE.BoxGeometry(len - 1, h - 0.3, 0.75).translate(0, h / 2, 0.38))).add(knobs ? cream : brass, at(new THREE.SphereGeometry(0.75, 16, 12).translate(s * (len / 2 - 2.4), 4, 1.5)));
        break;
      }
      const z = d - 0.8, lo = h > 16 ? 4 : h / 2, shelves = (x: number, bw: number) => { for (let y = 0.75 + (h - 1.5) / Math.max(1, Math.round(h / 13)); y < h - 2; y += (h - 1.5) / Math.max(1, Math.round(h / 13))) k.box(body, bw - 1.5, 0.75, 0.4, x, y, z + 0.3); };
      k.box(body, w, h, z, 0, 0, z / 2);
      for (const o of boxesOf(t, w)) {
        const mid = (o.a + o.b) / 2, side = (c: { i: number; n: number; w: number }) => (c.n === 1 || c.i % 2 === 0 ? 1 : -1) * (c.w / 2 - 1.8);
        if (o.filler) { front(mid, 0, o.b - o.a, h, z); continue; }
        if (kind === 'open' || kind === 'wine') {
          // Open in front: shelves at the end of a row, or a rack of crossed slats that bottles lie in.
          k.box(deeper, o.b - o.a - 1.5, h - 1.5, 0.1, mid, 0.75, z + 0.05);
          k.box(body, o.b - o.a, 0.75, 0.6, mid, 0, z + 0.3).box(body, o.b - o.a, 0.75, 0.6, mid, h - 0.75, z + 0.3);
          if (kind === 'open') shelves(mid, o.b - o.a);
          else {
            // Slats at 45 degrees each way, 5 in. apart, clipped to the opening.
            const xa = o.a + 0.75, xb = o.b - 0.75, ya = 0.75, yb = h - 0.75;
            for (let c = xa - (yb - ya); c < xb; c += 5) {
              const up0 = Math.max(xa, c), up1 = Math.min(xb, c + yb - ya), dn0 = Math.max(xa, xa + xb - c - (yb - ya)), dn1 = Math.min(xb, xa + xb - c);
              if (up1 - up0 > 0.5) k.rod(face, 0.3, [up0, ya + up0 - c, z + 0.4], [up1, ya + up1 - c, z + 0.4]);
              if (dn1 - dn0 > 0.5) k.rod(face, 0.3, [dn0, ya + (xa + xb - c) - dn0, z + 0.4], [dn1, ya + (xa + xb - c) - dn1, z + 0.4]);
            }
          }
          continue;
        }
        if (kind === 'glass') {
          // A frame around a glass pane, with the shelves showing through.
          k.box(deeper, o.b - o.a - 1.5, h - 1.5, 0.1, mid, 0.75, z + 0.05);
          shelves(mid, o.b - o.a);
          for (const c of across(o.b - o.a, 16)) {
            const x = mid + c.x, fw = c.w - 0.3, rail = 2.2;
            k.box(face, fw, rail, 0.75, x, 0.15, z + 0.37).box(face, fw, rail, 0.75, x, h - 0.15 - rail, z + 0.37).box(face, rail, h - 0.3, 0.75, x - fw / 2 + rail / 2, 0.15, z + 0.37).box(face, rail, h - 0.3, 0.75, x + fw / 2 - rail / 2, 0.15, z + 0.37);
            k.box(mats.glass(0.18, 'hsl(190, 20%, 70%)'), fw - rail * 2, h - 0.3 - rail * 2, 0.15, x, 0.15 + rail, z + 0.4);
            pull(x + side(c), lo, z);
          }
          continue;
        }
        // A blind corner cupboard is closed where the cupboard around the corner covers it, 12 in. from the corner.
        const blindAt = kind === 'blindWall' ? (t.flip ? o.a === -w / 2 ? 12 : 0 : o.b === w / 2 ? -12 : 0) : 0, p = blindAt > 0 ? o.a + 12 : o.a, q = blindAt < 0 ? o.b - 12 : o.b, m2 = (p + q) / 2;
        if (blindAt) k.box(body, 12, h, 0.4, blindAt > 0 ? o.a + 6 : o.b - 6, 0, z + 0.2);
        for (const c of across(q - p, 16)) { front(m2 + c.x, 0, c.w, h, z); pull(m2 + c.x + side(c), lo, z); }
      }
      break;
    }
    case 'cabinetTall': {
      k.box(dark, w, 4, d - 4, 0, 0, (d - 4) / 2).box(body, w, h - 4, d - 0.8, 0, 4, (d - 0.8) / 2);
      if (formOf(t, shape) === 'oven') {
        // Two drawers, a wall oven at a height to reach into, and doors over it.
        const z = d - 0.8, o0 = 31, o1 = o0 + 29, ow = w - 3;
        front(0, 4, w, 13.5, z); front(0, 17.5, w, o0 - 18, z); pull(0, 15, z, false); pull(0, o0 - 3, z, false);
        k.box(dark, w - 1.5, o1 - o0 + 1, 0.2, 0, o0 - 0.5, z - 0.1);
        k.box(steel, ow, o1 - o0, 1.4, 0, o0, z + 0.2).box(black, ow - 6, 14, 0.1, 0, o0 + 5, z + 0.92).box(black, ow - 2, 3, 0.1, 0, o1 - 4, z + 0.92);
        bar(-ow / 2 + 3, o1 - 7, ow / 2 - 3, o1 - 7);
        for (const c of across(w, 20)) { front(c.x, o1 + 0.5, c.w, h - o1 - 0.5, z); pull(c.x + (c.n === 1 || c.i % 2 === 0 ? 1 : -1) * (c.w / 2 - 1.8), o1 + 4, z); }
        break;
      }
      for (const c of across(w, 20)) { front(c.x, 4, c.w, (h - 4) * 0.62, d - 0.8); front(c.x, 4 + (h - 4) * 0.62, c.w, (h - 4) * 0.38, d - 0.8); for (const y of [0.48, 0.74]) pull(c.x + (c.n === 1 || c.i % 2 === 0 ? 1 : -1) * (c.w / 2 - 1.8), h * y, d - 0.8); }
      break;
    }
    case 'sink': {
      const m = brushed ? mats.brushed(color, true) : lightness(color) > 85 ? mats.flat(color, 0.15, 0, both) : mats.flat(color, 0.28, 0.9, both), two = w > 28 && option?.form !== 'single';
      const bowls: Hole[] = (two ? [-1, 1] : [0]).map((s) => ({ x: (s * w) / 4, z: d / 2 + 0.6, w: (two ? w / 2 : w) - 2.2, d: d - 4.5, r: 2.5 }));
      k.slab(m, w, 0.35, d, 0, 0, d / 2, 1.5, bowls);
      for (const b of bowls) k.bowl(m, b, 0.3, 7.5, 0.94).post(dark, 1.5, 1.5, 0.15, b.x, -7.2, b.z);
      break;
    }
    case 'microwave': {
      const m = option && lightness(color) < 80 ? metal() : flat(color, 0.35), pane = flat(option ? 'hsl(215, 6%, 14%)' : 'hsl(45, 6%, 72%)', 0.15), side = Math.min(7, w * 0.24), vent = Math.min(3, h * 0.17);
      k.box(m, w, h, d - 1, 0, 0, (d - 1) / 2).box(m, w - side - 0.2, h - vent - 0.3, 1, -side / 2, 0, d - 0.5).box(m, side - 0.2, h - vent - 0.3, 1, (w - side) / 2, 0, d - 0.5);
      k.box(pane, w - side - 6, h - vent - 5, 0.1, -side / 2 - 0.8, 2.4, d + 0.02).box(dark, side - 2, 1.4, 0.1, (w - side) / 2, h - vent - 3, d + 0.02);
      for (let i = 0; i < 3; i++) k.box(dark, w - 2, 0.25, 0.1, 0, h - vent + 0.6 + i * 0.75, d - 0.98);
      k.rod(m, 0.45, [w / 2 - side - 1.2, 2.4, d + 1], [w / 2 - side - 1.2, h - vent - 2.6, d + 1]);
      break;
    }
    case 'fridge': {
      // One plain block with flush doors, a fine line where they meet, and a long bar on each door.
      const split = h * 0.64, m = option ? (/steel|silver|gray/i.test(option.name + option.swatch) || lightness(color) < 80 && lightness(color) > 55 ? metal() : flat(color, 0.35)) : flat(color, 0.4);
      k.box(dark, w - 2, 3, d - 4, 0, 0, (d - 4) / 2).soft(m, w, h - 3, d, 0, 3, d / 2, 0.5).box(dark, w - 0.6, 0.3, 0.1, 0, split, d + 0.01);
      bar(-w / 2 + 2.5, split + 3, -w / 2 + 2.5, Math.min(h - 3, split + 16)); bar(-w / 2 + 2.5, split - 3, -w / 2 + 2.5, Math.max(8, split - 26));
      break;
    }
    case 'range': {
      // A slide-in range, no deeper than the counter beside it. Two cast iron grates stand on feet over the burners, from end to end,
      // with fingers that reach in over each burner for a pot to sit on. A black cooktop can go over the steel oven.
      const m = option && lightness(color) < 80 ? metal() : flat(color, 0.35), gas = !option || /\bgas\b/i.test(option.name), iron = flat('hsl(215, 4%, 14%)', 0.6);
      const cooktop = option && /black cooktop/i.test(option.name) ? flat('hsl(220, 5%, 9%)', 0.3) : gas ? m : black;
      k.box(dark, w - 1, 3, d - 3, 0, 0, (d - 3) / 2).box(m, w, h - 3.4, d - 1, 0, 3, (d - 1) / 2).box(cooktop, w, 0.4, d - 1, 0, h - 0.4, (d - 1) / 2);
      const gd = d - 4, gz = (d - 1) / 2, gw = w / 2 - 0.8, rib = 0.55, up = h + 1.1, gap = 2.4;
      for (const s of [-1, 1]) {
        const gx = (s * w) / 4, burners = [gz - gd / 4, gz + gd / 4];
        if (!gas) { for (const [z, r] of [[burners[0], 3.2], [burners[1], 4.1]] as const) k.add(flat('hsl(215, 5%, 34%)', 0.4), new THREE.RingGeometry(r - 0.25, r, 32).rotateX(-Math.PI / 2).translate(gx, h + 0.01, z)); continue; }
        // The grate: a frame, a rib between the front and back burners, and a foot at each corner.
        k.box(iron, gw, rib, rib, gx, up, gz - gd / 2).box(iron, gw, rib, rib, gx, up, gz + gd / 2).box(iron, gw, rib, rib, gx, up, gz).box(iron, rib, rib, gd, gx - gw / 2, up, gz).box(iron, rib, rib, gd, gx + gw / 2, up, gz);
        for (const [fx, fz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) k.box(iron, rib, up - h, rib, gx + (fx * (gw - rib)) / 2, h, gz + (fz * (gd - rib)) / 2);
        for (const z of burners) {
          // The burner, its cap, and four fingers in from the grate to just short of the flame.
          k.post(flat('hsl(215, 4%, 30%)', 0.5), 2, 2.2, 0.5, gx, h, z).post(iron, 1.5, 1.5, 0.35, gx, h + 0.5, z);
          const edge = gd / 4 - rib / 2;
          k.box(iron, gw / 2 - gap, rib, rib, gx - (gw / 2 + gap) / 2, up, z).box(iron, gw / 2 - gap, rib, rib, gx + (gw / 2 + gap) / 2, up, z);
          k.box(iron, rib, rib, edge - gap, gx, up, z - (edge + gap) / 2).box(iron, rib, rib, edge - gap, gx, up, z + (edge + gap) / 2);
        }
      }
      const door = h - 13;
      k.box(m, w - 0.6, door, 1, 0, 8, d - 0.5).box(black, w * 0.6, door * 0.42, 0.1, 0, 8 + door * 0.22, d + 0.01).box(m, w - 0.6, 4.4, 1, 0, 3.2, d - 0.5);
      bar(-w / 2 + 3, 8 + door - 1.6, w / 2 - 3, 8 + door - 1.6);
      for (const x of [-0.38, -0.19, 0, 0.19, 0.38]) k.rod(dark, 0.7, [x * w, h - 2.4, d - 1], [x * w, h - 2.4, d + 0.2]);
      break;
    }
    case 'hood': {
      const m = option ? metal() : flat(color, 0.4), mesh = flat('hsl(210, 4%, 62%)', 0.55, 0.3), lamp = glow();
      const canopy = (mat: THREE.Material, y0: number, y1: number, cw: number, cd: number) => {
        const at = [[-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y0, d], [-w / 2, y0, d], [-cw / 2, y1, 0], [cw / 2, y1, 0], [cw / 2, y1, cd], [-cw / 2, y1, cd]];
        const quads = [[3, 2, 6, 7], [1, 5, 6, 2], [0, 3, 7, 4], [4, 7, 6, 5]], pos: number[] = [];
        for (const [a, b, c, e] of quads) for (const i of [a, b, c, a, c, e]) pos.push(...at[i]);
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        k.add(mat, g);
      };
      if (option?.form === 'mantel') {
        // Plaster that tapers up to the top from a walnut shelf along the bottom.
        const band = 3;
        k.box(flat('hsl(22, 34%, 22%)', 0.5), w + 2, band, d + 1, 0, 0, (d + 1) / 2);
        canopy(flat(color, 0.92), band, h, w * 0.78, d * 0.62);
      } else if (h < 12) {
        // Under a cupboard: a low lip along the front with its push buttons, and a visor that slopes back up to the cupboard.
        const lip = Math.min(1.8, h * 0.3), back = Math.min(2.2, d * 0.12), side = new THREE.Shape([[0, 0], [d, 0], [d, lip], [d - back, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)));
        k.add(m, new THREE.ExtrudeGeometry(side, { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(w / 2, 0, 0));
        for (let i = 0; i < 4; i++) k.box(dark, 0.8, 0.55, 0.12, w / 2 - 3 - i * 1.4, lip / 2 - 0.27, d + 0.05);
        k.box(dark, 0.5, 0.18, 0.1, w / 2 - 9, lip / 2 - 0.09, d + 0.04);
      } else {
        // On the wall: a band along the bottom, a canopy that narrows up to the flue, and the flue up to the top, all against the wall.
        const band = 2.5, cw = Math.min(12, w * 0.4), cd = Math.min(10, d * 0.55), rise = Math.min(9, Math.max(3, h - band - 6)), y0 = band, y1 = band + rise;
        k.box(m, w, band, d, 0, 0, d / 2);
        canopy(m, y0, y1, cw, cd);
        k.box(m, cw, h - y1, cd, 0, y1, cd / 2);
        for (let i = 0; i < 4; i++) k.box(dark, 0.8, 0.55, 0.12, w / 2 - 3 - i * 1.4, band / 2 - 0.27, d + 0.05);
      }
      // Two steel mesh filters underneath with a seam between, and a light at each end of the front.
      const fw = (w - 5) / 2, fd = Math.max(2, d - 6);
      for (const s of [-1, 1]) {
        k.box(mesh, fw, 0.12, fd, s * (fw / 2 + 0.5), -0.1, 2.5 + fd / 2);
        k.add(lamp, new THREE.CylinderGeometry(1.1, 1.1, 0.12, 20).translate(s * (w / 2 - 4), -0.08, d - 2));
      }
      break;
    }
    case 'dishwasher': {
      // A flush door with the controls along its top edge, out of sight, and a bar to pull it open.
      const m = option && lightness(color) < 80 ? metal() : flat(color, 0.35);
      k.box(dark, w - 1, 4, d - 3, 0, 0, (d - 3) / 2).box(m, w, h - 4, d, 0, 4, d / 2).box(dark, w - 0.6, 0.25, 0.1, 0, h - 4.5, d + 0.01);
      bar(-w / 2 + 3, h - 7, w / 2 - 3, h - 7);
      break;
    }
    case 'washer': case 'dryer': {
      const m = flat(color, 0.3), y = h * 0.46, r = w * 0.31;
      k.soft(m, w, h - 0.5, d - 0.6, 0, 0.5, (d - 0.6) / 2, 0.8).box(dark, w - 2, h * 0.11, 0.3, 0, h * 0.85, d - 0.55);
      const ring = (m2: THREE.Material, r1: number, r2: number, z: number, deep: number) => k.add(m2, new THREE.CylinderGeometry(r1, r2, deep, 40).rotateX(Math.PI / 2).translate(0, y, z));
      ring(steel, r, r + 0.8, d - 0.2, 1); ring(shape === 'washer' ? black : flat('hsl(210, 5%, 30%)', 0.2), r - 1.5, r - 1.5, d + 0.2, 0.5);
      k.rod(steel, 1.6, [w * 0.3, h * 0.905, d - 0.5], [w * 0.3, h * 0.905, d + 0.5]);
      break;
    }
    case 'ceilingFan': {
      // With no product, it is the fan there now: four blades the color of the rest.
      const r = w / 2, y = h * 0.28, blade = option ? face : flat(color, 0.6), n = option ? 5 : 4, body = option ? metal('hsl(38, 14%, 50%)') : flat(color, 0.45);
      k.post(body, 2.6, 3, 1.6, 0, h - 1.6, d / 2).rod(body, 0.5, [0, h - 1.6, d / 2], [0, y + 3, d / 2]).turned(body, [[0.1, 0], [3.4, 0.3], [4.2, 2], [3.6, 4], [0.1, 4.6]], 0, y - 1, d / 2);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, g = new THREE.BoxGeometry(r - 5, 0.35, Math.min(5.2, r * 0.45)).rotateX(0.2).translate(5 + (r - 5) / 2, y + 1.6, 0).rotateY(a).translate(0, 0, d / 2); k.add(blade, g); }
      k.ball(glow(), 3.4, 2.2, 3.4, 0, y - 1.2, d / 2);
      break;
    }
    case 'ceilingLight': {
      const c = d / 2, r = w / 2;
      if (!option && /bulb/i.test(t.name ?? '')) {
        // A bare bulb in a porcelain lampholder.
        const porcelain = flat('hsl(40, 18%, 88%)', 0.3);
        k.post(porcelain, r, r, 0.8, 0, h - 0.8, c).post(porcelain, 1.2, 1.5, 1.8, 0, h - 2.6, c).ball(glow(), 1.2, 1.5, 1.2, 0, h - 4.1, c);
        break;
      }
      if (!option && /drum/i.test(t.name ?? '')) {
        // A steel drum with a frosted lens across the bottom.
        const lens = Math.min(1.6, h * 0.35);
        k.post(mats.brushed(color), r, r, h - lens, 0, lens, c).post(glow('hsl(42, 30%, 92%)', 0.8), r * 0.9, r * 0.9, lens, 0, 0, c);
        break;
      }
      if (option?.form === 'bowl') {
        // An alabaster bowl on three rods, open to the ceiling, so most of its light goes up and comes back down off the ceiling.
        const deep = Math.min(h * 0.35, 5);
        k.post(face, 2.2, 2.4, 0.8, 0, h - 0.8, c);
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.rod(face, 0.16, [Math.cos(a) * 1.6, h - 0.8, c + Math.sin(a) * 1.6], [Math.cos(a) * r * 0.92, deep, c + Math.sin(a) * r * 0.92]); }
        k.turned(glow('hsl(38, 50%, 86%)', 0.7, true), [[0.1, 0], [r * 0.5, 0.3], [r * 0.85, deep * 0.6], [r, deep]], 0, 0, c);
        aim = 4;
        break;
      }
      if (!option || h < 9) k.post(option ? face : flat(color, 0.5), r, r, 0.8, 0, h - 0.8, c).turned(glow('hsl(42, 70%, 92%)', 0.8), [0, 0.14, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((q): [number, number] => [Math.max(0.1, r * 0.94 * Math.sin((q * Math.PI) / 2)), (h - 0.8) * (1 - Math.cos((q * Math.PI) / 2))]), 0, 0, c);
      else {
        const globe = /globe|ball|sphere/i.test(option.name), cord = h * (globe ? 0.42 : 0.5);
        k.post(face, 2.2, 2.4, 0.8, 0, h - 0.8, c).rod(dark, 0.14, [0, h - 0.8, c], [0, h - cord, c]);
        if (globe) k.ball(glow('hsl(42, 70%, 92%)', 0.8), r, (h - cord) / 2, r, 0, (h - cord) / 2, c).post(face, 1.2, 1.4, 1.4, 0, h - cord - 1, c);
        else k.turned(mats.flat(color, 0.6, 0, both), [[r, 0], [r * 0.94, (h - cord) * 0.25], [r * 0.6, (h - cord) * 0.62], [r * 0.15, (h - cord) * 0.9], [0.1, h - cord]], 0, 0, c).ball(glow(), r * 0.2, r * 0.2, r * 0.2, 0, (h - cord) * 0.3, c);
      }
      break;
    }
    case 'sofa': case 'armchair': {
      if (option?.form === 'chesterfield') {
        // Slim rolled arms lower than a buttoned back, one long seat cushion, and tall turned legs that show the floor under it.
        const foot = 7, seat = Math.min(18, h * 0.6), back = 5, arm = Math.min(4, w * 0.12), roll = arm * 0.55, armTop = Math.min(h - 5, seat + 8), tuft = flat(shade(color, -14), 0.6);
        for (const x of [-w / 2 + 2, w / 2 - 2]) for (const z of [2, d - 2]) k.post(legs, 1.1, 0.7, foot, x, 0, z);
        k.soft(body, w, 4, d, 0, foot, d / 2, 1).soft(body, w - 1, h - foot - 1.6, back, 0, foot, back / 2, 1.2);
        k.rod(body, 1.6, [-w / 2 + 1.6, h - 1.6, back / 2], [w / 2 - 1.6, h - 1.6, back / 2]);
        for (const s of [-1, 1]) {
          const x = s * (w / 2 - arm / 2);
          k.soft(body, arm, armTop - foot - roll, d, x, foot, d / 2, 1).rod(body, roll, [x + s * 0.3, armTop - roll, back], [x + s * 0.3, armTop - roll, d - 0.4]);
        }
        const inner = w - arm * 2;
        k.soft(deeper, inner - 0.3, seat - foot - 4, d - back - 0.5, 0, foot + 4, back + (d - back) / 2, 1.2);
        // Buttons in diamonds across the back.
        for (let r = 0; r < 2; r++) for (let x = -inner / 2 + 3 + (r % 2) * 2.5; x < inner / 2 - 2; x += 5) k.ball(tuft, 0.35, 0.35, 0.25, x, seat + 3 + r * ((h - seat - 5) / 2), back + 0.05);
        break;
      }
      // A thin frame on splayed legs, narrow arms, and wings on a tall chair.
      const foot = 7, arm = Math.min(3.5, w * 0.1), seat = Math.min(18, h * 0.47), back = 4, inner = w - arm * 2, armTop = Math.min(h * 0.65, seat + 8);
      fourLegs(foot + 0.5, 2.5, 2.5);
      k.soft(body, w - 0.5, 3.5, d - 1, 0, foot, d / 2, 0.8).soft(body, w - 0.5, h - foot - 0.5, back, 0, foot, back / 2 + 0.5, 1.4, -0.04);
      for (const x of [-1, 1]) k.soft(body, arm, armTop - foot, d - 1.5, x * (w / 2 - arm / 2), foot, d / 2, 1.2);
      if (h > 36) for (const x of [-1, 1]) k.soft(body, arm, h - armTop - 3, d * 0.4, x * (w / 2 - arm / 2), armTop, back + d * 0.2, 1.2);
      for (const c of across(inner, 30)) k.soft(deeper, c.w - 0.4, seat - foot - 3.5, d - back - 1, c.x, foot + 3.5, back + (d - back) / 2, 1.4).soft(deeper, c.w - 0.6, h - seat - 3, 3.5, c.x, seat - 0.4, back + 1.5, 1.6, -0.12);
      break;
    }
    case 'bed': {
      if (option?.form === 'platform') {
        // A mattress on a bare black steel frame, the mattress as big as the bed.
        const steel = flat('hsl(220, 6%, 15%)', 0.45, 0.6), mattress = Math.min(12, h * 0.42), top = h - mattress, sheet = flat('hsl(44, 22%, 94%)', 0.9), cloth = flat(color, 0.95);
        for (const z of [0.6, d - 0.6]) k.box(steel, w, 1.6, 1.2, 0, top - 1.6, z);
        for (const x of [-w / 2 + 0.6, 0, w / 2 - 0.6]) k.box(steel, 1.2, 1.6, d, x, top - 1.6, d / 2);
        for (const x of [-w / 2 + 0.6, ...(w > 50 ? [0] : []), w / 2 - 0.6]) for (const z of [0.6, d / 2, d - 0.6]) k.box(steel, 1.2, top - 1.6, 1.2, x, 0, z);
        k.soft(sheet, w, mattress, d, 0, top, d / 2, 2.4).soft(cloth, w + 1, mattress * 0.35, d * 0.68, 0, top + mattress * 0.72, d - d * 0.34, 2.2).soft(cloth, w + 1.2, mattress * 0.78, 1.2, 0, top + 0.3, d + 0.2, 0.6);
        for (const c of across(w - 6, 28)) k.soft(sheet, c.w - 2, 5, 15, c.x, top + mattress - 1, 10, 2.4, 0.22);
        break;
      }
      const y = 11, mattress = 10, sheet = flat('hsl(44, 22%, 93%)', 0.9), cloth = flat(option?.bedding ?? (option ? 'hsl(184, 20%, 52%)' : 'hsl(40, 14%, 80%)'), 0.95);
      // A headboard of two posts, a top rail and a thin panel between, and slim rails.
      for (const x of [-w / 2 + 0.9, w / 2 - 0.9]) k.box(face, 1.8, h, 1.8, x, 0, 0.9);
      k.box(face, w, 2.5, 1.4, 0, h - 2.5, 0.7).box(face, w - 3.6, h - y - 11.5, 0.7, 0, y + 9, 0.6);
      k.box(face, w, 4, 1.2, 0, y - 4, d - 0.6).box(face, 1.2, 4, d - 2, -w / 2 + 0.6, y - 4, d / 2).box(face, 1.2, 4, d - 2, w / 2 - 0.6, y - 4, d / 2);
      for (const x of [-w / 2 + 3, w / 2 - 3]) splayed(x, d - 5, y - 4);
      k.soft(sheet, w - 3, mattress, d - 5, 0, y - 1, d / 2 + 0.3, 2.4).soft(cloth, w - 1.6, mattress + 0.4, d * 0.66, 0, y - 0.6, d * 0.66 - 1, 2.6);
      for (const c of across(w - 6, 28)) k.soft(sheet, c.w - 2, 5, 15, c.x, y + mattress - 1.6, 11, 2.4, 0.22);
      break;
    }
    case 'coffeeTable': case 'diningTable': case 'desk': {
      const slab = shape === 'coffeeTable' ? 1.3 : 1.2;
      if (option?.form === 'round') {
        // A round top on one flared stem.
        const r = Math.min(w, d) / 2, c = d / 2;
        k.post(face, r, r, slab, 0, h - slab, c).post(face, 1.8, 2.6, h - slab - 1.2, 0, 1.2, c).post(face, r * 0.24, r * 0.5, 1.2, 0, 0, c);
        break;
      }
      k.slab(face, w, slab, d, 0, h - slab, d / 2, shape === 'desk' ? 0.6 : Math.min(4, d * 0.16));
      if (shape !== 'coffeeTable') k.box(deeper, w - 8, 2.4, d - 6, 0, h - slab - 2.4, d / 2);
      fourLegs(h - slab, Math.min(5, w * 0.1), Math.min(4, d * 0.16));
      if (shape === 'desk') { k.box(body, w * 0.34, 5, d - 3, w * 0.28, h - slab - 5, d / 2); front(w * 0.28, h - slab - 5, w * 0.34, 5, d - 1.6); pull(w * 0.28, h - slab - 2.6, d - 1.6, false); }
      break;
    }
    case 'chair': {
      if (option?.form === 'stool') {
        // A round seat on a splayed black steel frame, with a ring to rest your feet on.
        const steel = flat(DARK, 0.35, 0.6), seat = h - 1.4, r = w / 2, at = (q: number, y: number, a: number): [number, number, number] => [Math.cos(a) * q, y, d / 2 + Math.sin(a) * q];
        k.post(face, r, r * 0.96, 1.4, 0, seat, d / 2);
        for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; k.rod(steel, 0.38, at(r * 0.98, 0, a), at(r * 0.62, seat, a)); k.rod(steel, 0.28, at(r * 0.86, h * 0.3, a), at(r * 0.86, h * 0.3, a + Math.PI / 2)); }
        break;
      }
      const seat = h * 0.55;
      fourLegs(seat, 2.4, 2.4);
      k.soft(flat(option?.gen ? 'hsl(34, 22%, 72%)' : color, 0.9), w - 1, 2.2, d - 2, 0, seat - 0.4, d / 2 + 0.6, 0.9).rod(legs, 0.55, [-w / 2 + 2.2, seat, 2.4], [-w / 2 + 1.8, h - 2, 0.9]).rod(legs, 0.55, [w / 2 - 2.2, seat, 2.4], [w / 2 - 1.8, h - 2, 0.9]).soft(face, w, h * 0.17, 1, 0, h * 0.83, 1, 0.45);
      break;
    }
    case 'nightstand': case 'dresser': {
      const foot = shape === 'dresser' ? 8 : 9, ch = h - foot, rows = Math.max(1, Math.round(ch / 8.5));
      fourLegs(foot, 2.5, 2.2);
      k.box(face, w, ch, d - 0.8, 0, foot, (d - 0.8) / 2);
      for (const c of across(w - 1.5, shape === 'dresser' ? 28 : 24)) for (let r = 0; r < rows; r++) { const rh = (ch - 1.5) / rows, y = foot + 0.75 + r * rh; front(c.x, y, c.w, rh, d - 0.8); k.ball(brass, 0.6, 0.6, 0.6, c.x, y + rh / 2, d + 0.7); }
      break;
    }
    case 'bookcase': {
      const bays = across(w, 36), n = Math.max(2, Math.round(h / 13));
      k.box(face, w, h, 0.4, 0, 0, 0.2);
      for (const x of [-w / 2 + 0.4, ...bays.slice(1).map((b) => b.x - b.w / 2), w / 2 - 0.4]) k.box(face, 0.8, h, d, x, 0, d / 2);
      for (let i = 0; i <= n; i++) k.box(face, w - 0.8, 0.8, d - 0.4, 0, i === n ? h - 0.8 : 2 + (i * (h - 2)) / n, d / 2);
      // Old bindings in quiet leather, cloth and vellum, some with gilt bands across their spines, and a curio on some shelves.
      const spines = ['hsl(24, 30%, 20%)', 'hsl(355, 28%, 21%)', 'hsl(150, 14%, 19%)', 'hsl(30, 22%, 32%)', 'hsl(38, 24%, 60%)', 'hsl(218, 14%, 21%)', 'hsl(20, 32%, 28%)', 'hsl(42, 26%, 72%)'];
      // Each case is filled a little differently, by its id.
      const gilt = flat('hsl(42, 50%, 48%)', 0.35, 0.8), plaster = flat('hsl(40, 18%, 84%)', 0.8), z = d * 0.42, salt = Math.abs([...t.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7)) % 97;
      for (const b of bays) for (let i = 0; i < n; i++) {
        const seed = i * 7 + b.i * 5 + salt, y = 2 + (i * (h - 2)) / n + 0.8, gap = (h - 2) / n - 2, left = b.x - b.w / 2 + 1.5, right = b.x + b.w / 2 - 1.5;
        const curio = seed % 3 !== 1, stop = curio ? right - b.w * (0.3 + (seed % 2) * 0.12) : right - 1;
        let x = left;
        for (let j = 0; x < stop - 1.6; j++) {
          const bw = 1 + ((j * 5 + i * 3 + salt) % 4) * 0.36, bh = gap * (0.66 + ((j * 3 + i + salt) % 5) * 0.06), at = x + bw / 2;
          k.box(flat(spines[(j * 3 + i + b.i + salt) % spines.length], 0.75), bw - 0.08, bh, d * 0.62, at, y, z);
          if ((j + i) % 2 === 0) for (const q of [0.16, 0.8]) k.box(gilt, bw - 0.06, 0.16, 0.06, at, y + bh * q, z + d * 0.31);
          x += bw;
        }
        if (!curio) continue;
        // A stack of books lying flat, then a curio.
        const sx = x + 0.4, stackW = Math.min(b.w * 0.16, 7);
        for (let q = 0; q < 3; q++) k.box(flat(spines[(q * 2 + seed) % spines.length], 0.75), stackW - q * 0.4, 1.3, d * 0.55, sx + stackW / 2, y + q * 1.3, z);
        const cx = (sx + stackW + right) / 2, room = Math.min(gap - 0.5, 10);
        switch (seed % 5) {
          case 0: { const r = Math.min(3, room * 0.3); k.post(brass, 1, 1.6, 0.5, cx, y, z).rod(brass, 0.15, [cx, y + 0.5, z], [cx, y + room * 0.42, z]).ball(flat('hsl(40, 32%, 58%)', 0.6), r, r, r, cx, y + room * 0.42 + r, z).pipe(brass, 0.12, Array.from({ length: 13 }, (_, a): [number, number, number] => [cx + Math.cos((a / 12) * Math.PI) * (r + 0.4), y + room * 0.42 + r + Math.sin((a / 12) * Math.PI - Math.PI / 2) * (r + 0.4), z])); break; }
          case 1: k.post(flat(DARK, 0.4), 1.6, 1.8, room * 0.2, cx, y, z).turned(plaster, [[2.2, 0], [2.4, room * 0.18], [1.2, room * 0.32], [0.7, room * 0.4], [0.1, room * 0.42]], cx, y + room * 0.2, z).ball(plaster, 1.3, 1.6, 1.4, cx, y + room * 0.72, z); break;
          case 2: for (const dx of [-1.6, 1.6]) k.turned(brass, [[1, 0], [0.9, 0.3], [0.3, 0.6], [0.4, room * 0.45], [0.25, room * 0.6], [0.7, room * 0.65], [0.1, room * 0.66]], cx + dx, y, z).post(flat('hsl(42, 40%, 90%)', 0.7), 0.3, 0.3, room * 0.25, cx + dx, y + room * 0.66, z, 10); break;
          case 3: { const g = mats.glass(0.35, 'hsl(40, 30%, 80%)'); k.post(brass, 1.6, 1.6, 0.4, cx, y, z).turned(g, [[0.1, 0], [1.3, 0.2], [0.2, room * 0.3], [1.3, room * 0.58], [0.1, room * 0.6]], cx, y + 0.4, z).post(brass, 1.6, 1.6, 0.4, cx, y + 0.4 + room * 0.6, z).turned(flat('hsl(40, 40%, 72%)', 0.9), [[0.1, 0], [1, 0.1], [0.1, room * 0.14]], cx, y + 0.4, z); break; }
          default: k.turned(flat('hsl(160, 16%, 58%)', 0.3), [[0.1, 0], [1.4, 0], [2.6, room * 0.3], [1.4, room * 0.62], [1.7, room * 0.72], [0.1, room * 0.72]], cx, y, z);
        }
      }
      break;
    }
    case 'tv': if (option?.form === 'easel') {
      // A screen standing on the ledge of a walnut easel: two legs in front leaning back to the top, and a third behind.
      const sh = Math.min(28.5, h * 0.48), y0 = h - sh - 4, zb = d * 0.62, zt = d * 0.22, zs = d * 0.5;
      for (const s of [-1, 1]) k.rod(face, 0.6, [s * w * 0.34, 0, zb], [s * w * 0.12, h, zt]);
      k.rod(face, 0.6, [0, 0, 0.6], [0, h - 5, zt - 1]).box(face, w * 0.8, 1.2, 4, 0, y0 - 1.2, zs + 0.5);
      k.soft(dark, w, sh, 1.4, 0, y0, zs + 0.7, 0.3).box(flat('hsl(215, 12%, 7%)', 0.1), w - 0.7, sh - 0.8, 0.1, 0, y0 + 0.4, zs + 1.45);
      break;
    } else k.soft(dark, w, h, 1.6, 0, 0, d - 0.9, 0.3).box(flat('hsl(215, 12%, 7%)', 0.1), w - 0.7, h - 0.8, 0.1, 0, 0.45, d - 0.06).box(dark, 10, 8, d - 1.5, 0, h / 2 - 4, (d - 1.5) / 2); break;
    case 'rug': k.slab(option ? mats.product(option, textures, {}, undefined, 'plain', 1) : body, w, h, d, 0, 0, d / 2, 0.5); break;
    case 'plant': {
      if (t.category === 'Hanging plant') {
        // A pot on three chains with fronds spilling over its rim and trailing down.
        const pot = Math.min(7, h * 0.2), r = Math.min(w * 0.28, 5), y0 = h * 0.42, c = d / 2, leaf = mats.flat(color, 0.65, 0, both), leaf2 = mats.flat(shade(color, 8), 0.65, 0, both), stem = flat('hsl(80, 24%, 30%)', 0.8);
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.rod(brass, 0.08, [0, h, c], [Math.cos(a) * r, y0 + pot, c + Math.sin(a) * r]); }
        k.turned(flat('hsl(28, 40%, 52%)', 0.85), [[0.1, 0], [r * 0.7, 0], [r, pot], [r * 0.92, pot], [0.1, pot * 0.85]], 0, y0, c);
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4, out = r * (1.1 + (i % 3) * 0.25), fall = y0 * (0.35 + ((i * 7) % 5) * 0.14), m = i % 2 ? leaf : leaf2;
          const rim: [number, number, number] = [Math.cos(a) * r * 0.8, y0 + pot + 0.5, c + Math.sin(a) * r * 0.8], tip: [number, number, number] = [Math.cos(a) * out * 1.6, y0 + pot - fall, c + Math.sin(a) * out * 1.6];
          k.pipe(stem, 0.12, [rim, [Math.cos(a) * out * 1.3, y0 + pot + 2.5, c + Math.sin(a) * out * 1.3], [Math.cos(a) * out * 1.6, y0 + pot - fall * 0.4, c + Math.sin(a) * out * 1.6], tip]);
          for (let q = 0; q < 6; q++) { const u = q / 5; k.ball(m, 1.3, 0.25, 0.8, Math.cos(a) * out * (1.2 + u * 0.4), y0 + pot + 1.5 - fall * u, c + Math.sin(a) * out * (1.2 + u * 0.4)); }
        }
        break;
      }
      const pot = h * 0.24, r = Math.min(w * 0.26, pot * 0.6), leaf = mats.flat(color, 0.65, 0, both), leaf2 = mats.flat(shade(color, 8), 0.65, 0, both), c = d / 2;
      k.turned(flat('hsl(32, 26%, 78%)', 0.8), [[0.1, 0], [r * 0.8, 0], [r, pot * 0.94], [r, pot], [r * 0.86, pot], [r * 0.8, pot * 0.86], [0.1, pot * 0.86]], 0, 0, c);
      const blades = /snake/i.test(option?.name ?? ''), n = blades ? 13 : 17, tall = h - pot;
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, reach = blades ? r * 0.75 * ((i % 4) / 4) : (w / 2) * (0.55 + 0.45 * ((i * 7) % 5) / 4), up = blades ? tall * (0.6 + 0.4 * ((i * 3) % 5) / 4) : tall * (0.35 + (0.65 * i) / n), lw = blades ? 1.2 : Math.min(5, w * 0.16);
        const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(lw, up * 0.5 * 0.6, 0, blades ? up : lw * 4.4); s.quadraticCurveTo(-lw, up * 0.3, 0, 0);
        const g = new THREE.ShapeGeometry(s, 8), m = i % 3 ? leaf : leaf2;
        if (blades) k.add(m, g.rotateX(0.12).rotateY(a).translate(Math.cos(a) * reach, pot * 0.86, c + Math.sin(a) * reach));
        else {
          const tip: [number, number, number] = [Math.sin(a) * reach * 0.62, pot + up * 0.86, c + Math.cos(a) * reach * 0.62];
          k.rod(flat('hsl(80, 24%, 30%)', 0.8), 0.28, [0, pot * 0.8, c], tip, 0.16).add(m, g.rotateX(Math.PI / 2 - 0.55).rotateY(a).translate(...tip));
        }
      }
      break;
    }
    case 'floorLamp': case 'tableLamp': {
      const sh = Math.min(11, h * 0.42), c = d / 2, r = w / 2, shadeM = glow('hsl(40, 60%, 84%)', 0.5, true);
      if (shape === 'floorLamp') k.post(face, r * 0.6, r * 0.66, 0.9, 0, 0, c).rod(face, 0.4, [0, 0.8, c], [0, h - sh * 0.6, c]);
      else k.turned(option && lightness(color) < 60 && /brass|metal/i.test(option.name) ? metal() : flat(color, 0.25), [[0.1, 0], [r * 0.42, 0], [r * 0.5, 1], [r * 0.72, h * 0.22], [r * 0.5, h * 0.42], [r * 0.16, h * 0.56], [0.1, h * 0.58]], 0, 0, c);
      k.turned(shadeM, [[r, 0], [r * 0.72, sh]], 0, h - sh, c).ball(glow(), 1.4, 1.8, 1.4, 0, h - sh * 0.6, c);
      break;
    }
    case 'curtain': {
      const m = mats.flat(color, 0.95, 0, both), cloth = (x0: number, x1: number) => drape(k, m, x0, x1, 0.5, h - 1.4, d / 2, d * 0.3);
      const side = Math.min(w * 0.26, 22);
      cloth(-w / 2 + 1, -w / 2 + side); cloth(w / 2 - side, w / 2 - 1);
      k.rod(brass, 0.45, [-w / 2 - 2, h - 0.8, d / 2], [w / 2 + 2, h - 0.8, d / 2]).ball(brass, 0.9, 0.9, 0.9, -w / 2 - 2, h - 0.8, d / 2).ball(brass, 0.9, 0.9, 0.9, w / 2 + 2, h - 0.8, d / 2);
      break;
    }
    case 'strip': {
      // Warm LEDs in an aluminum channel behind a milky lens, facing down under a cupboard or up along the top of a bookcase.
      if (option?.form === 'cove') {
        // A plaster ledge along the top of a wall, the light hidden behind its lip and washing the ceiling in its color.
        const plaster = flat('hsl(40, 12%, 92%)', 0.9);
        k.box(plaster, w, 0.75, d, 0, 0, d / 2).box(plaster, w, h, 0.75, 0, 0, d - 0.375).box(glow(color, 1.6), w - 0.4, 0.06, 0.6, 0, 0.8, d * 0.4);
        aim = 3;
        break;
      }
      const up = option?.form === 'up';
      k.box(flat('hsl(210, 4%, 70%)', 0.35, 0.8), w, h, d, 0, 0, d / 2).box(glow('hsl(40, 90%, 88%)', 1.4), w - 0.4, 0.06, d * 0.6, 0, up ? h : -0.06, d / 2);
      aim = up ? 3 : -3;
      break;
    }
    case 'pictureLight': {
      // A brass hood on an arm from a small plate, lighting the picture under it.
      const m = mats.flat(color, 0.3, 0.75, both), y = h - 1.6;
      k.box(m, 2.6, 3.4, 0.4, 0, 0, 0.2).rod(m, 0.25, [0, 1.7, 0.4], [0, y + 0.4, d - 1.4]);
      k.add(m, new THREE.CylinderGeometry(1.3, 1.3, w, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, y + 0.4, d - 1.4));
      k.box(glow(), w - 1, 0.1, 1.6, 0, y - 0.2, d - 1.4);
      aim = -4;
      break;
    }
    case 'uplight': k.post(flat(DARK, 0.4, 0.3), w / 2, (w / 2) * 0.92, h - 0.2, 0, 0, d / 2, 24).post(glow(), w / 2 - 0.6, w / 2 - 0.6, 0.2, 0, h - 0.2, d / 2, 24); aim = 4; break;
    case 'speaker': {
      // A wood cabinet with a cloth grille over its front, on brass spikes when it stands on the floor.
      const foot = h > 24 ? 1.5 : 0, cloth = flat('hsl(30, 6%, 17%)', 0.95);
      if (foot) for (const x of [-w / 2 + 1.5, w / 2 - 1.5]) for (const z of [1.5, d - 1.5]) k.post(brass, 0.45, 0.1, foot, x, 0, z, 12);
      k.box(face, w, h - foot, d - 0.4, 0, foot, (d - 0.4) / 2).box(cloth, w - 1, h - foot - 1, 0.4, 0, foot + 0.5, d - 0.2);
      break;
    }
    case 'ottoman': {
      // Buttoned upholstery on short turned feet, round or long.
      const foot = 3.5, top = h - foot, tuft = flat(shade(color, -14), 0.6);
      if (option?.form === 'round') {
        const r = w / 2;
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785; k.post(legs, 0.9, 0.6, foot, Math.cos(a) * r * 0.7, 0, d / 2 + Math.sin(a) * r * 0.7, 12); }
        k.turned(body, [[0.1, 0], [r - 0.5, 0], [r, 1], [r, top - 2], [r - 1.5, top], [0.1, top + 0.4]], 0, foot, d / 2);
        k.ball(tuft, 0.5, 0.3, 0.5, 0, foot + top + 0.3, d / 2);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.ball(tuft, 0.5, 0.3, 0.5, Math.cos(a) * r * 0.5, foot + top + 0.1, d / 2 + Math.sin(a) * r * 0.5); }
      } else {
        for (const x of [-w / 2 + 2.5, w / 2 - 2.5]) for (const z of [2.5, d - 2.5]) k.post(legs, 0.9, 0.6, foot, x, 0, z, 12);
        k.soft(body, w, top, d, 0, foot, d / 2, 1.6);
        const cols = Math.max(2, Math.round(w / 9)), rows = Math.max(1, Math.round(d / 9));
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.ball(tuft, 0.5, 0.3, 0.5, -w / 2 + ((i + 0.5) * w) / cols, foot + top, ((j + 0.5) * d) / rows);
      }
      break;
    }
    case 'barCart': {
      // A brass frame on wheels with two mirrored shelves, bottles and glasses on them.
      const m = metal(), shelfM = flat('hsl(200, 8%, 82%)', 0.05, 1), wheel = 2.4, lower = wheel + 6, upper = h - 1.2;
      for (const x of [-w / 2 + 1, w / 2 - 1]) for (const z of [1, d - 1]) k.rod(m, 0.35, [x, wheel, z], [x, h, z]).ball(dark, wheel / 2, wheel / 2, 0.8, x, wheel / 2, z);
      for (const y of [lower, upper]) k.box(m, w - 1, 0.6, d - 1, 0, y, d / 2).box(shelfM, w - 2, 0.05, d - 2, 0, y + 0.6, d / 2);
      k.pipe(m, 0.35, [[w / 2 - 1, h, 1], [w / 2 + 2, h + 2.5, 1.5], [w / 2 + 2, h + 2.5, d - 1.5], [w / 2 - 1, h, d - 1]]);
      bottles(-w * 0.22, upper + 0.65, d / 2); coupes(w * 0.22, upper + 0.65, d / 2); bottles(w * 0.1, lower + 0.65, d / 2);
      break;
    }
    case 'closet': {
      // An open unit for a walk-in closet: sides, a hat shelf with a light under its front, and clothes on rails, shoes on shelves, or bags and sweaters.
      const kind = option?.form ?? 'hanging', plinth = 3, inner = w - 1.5, shelf = h - 14;
      k.box(face, 0.75, h, d, -w / 2 + 0.375, 0, d / 2).box(face, 0.75, h, d, w / 2 - 0.375, 0, d / 2).box(face, w, 1, d, 0, h - 1, d / 2).box(face, inner, plinth, d - 1, 0, 0, d / 2 - 0.5).box(face, inner, h, 0.4, 0, 0, 0.2);
      k.box(face, inner, 0.75, d - 1, 0, shelf, d / 2).box(glow(), inner - 1, 0.06, 0.8, 0, shelf - 0.06, d - 2);
      aim = -3;
      const palette = ['hsl(30, 30%, 70%)', 'hsl(0, 0%, 10%)', 'hsl(40, 30%, 92%)', 'hsl(350, 40%, 76%)', 'hsl(152, 30%, 26%)', 'hsl(355, 46%, 30%)', 'hsl(218, 30%, 24%)', 'hsl(36, 40%, 82%)', 'hsl(24, 50%, 40%)'];
      const pick = (i: number) => flat(palette[(i * 5 + 3) % palette.length], 0.9);
      // Hat boxes on the shelf.
      for (const x of [-inner * 0.3, inner * 0.05, inner * 0.32]) k.post(pick(Math.round(x)), 5, 5, 7, x, shelf + 0.75, d / 2, 24);
      const rail = (y: number, long: number) => {
        k.rod(brass, 0.35, [-inner / 2, y, d / 2], [inner / 2, y, d / 2]);
        let x = -inner / 2 + 1.5;
        for (let i = 0; x < inner / 2 - 2.5; i++) { const th = 0.9 + ((i * 7) % 5) * 0.35, len = long * (0.72 + ((i * 3) % 4) * 0.09); k.soft(pick(i), th, len, d - 6, x + th / 2, y - 1.2 - len, d / 2, 0.4); x += th + 0.4; }
      };
      if (kind === 'hanging') { rail(shelf - 2, 32); rail(shelf / 2 + 2, 30); }
      else if (kind === 'long') rail(shelf - 2, 54);
      else {
        const n = kind === 'shoes' ? 7 : 4, step = (shelf - plinth) / n;
        for (let s = 0; s < n; s++) {
          const y = plinth + s * step + (s ? 0.75 : 0);
          if (s) k.box(face, inner, 0.75, d - 1, 0, y - 0.75, d / 2);
          for (let x = -inner / 2 + 1, i = 0; x < inner / 2 - (kind === 'shoes' ? 7 : 12); i++) {
            const c = pick(i + s * 3);
            if (kind === 'shoes') { for (const dx of [1.4, 4.4]) k.soft(c, 2.6, 2.2, 8.5, x + dx, y, d / 2 + 1, 0.8).rod(c, 0.18, [x + dx, y, d / 2 - 2.4], [x + dx, y + 2.8, d / 2 - 2.6]); x += 7.5; }
            else if ((i + s) % 2) { for (let q = 0; q < 4; q++) k.soft(pick(i + q), 11, 1.5, 9, x + 5.5, y + q * 1.55, d / 2, 0.5); x += 12.5; }
            else { k.soft(c, 10, 7, 4.5, x + 5, y, d / 2, 1).pipe(c, 0.22, [[x + 2.5, y + 7, d / 2], [x + 5, y + 10, d / 2], [x + 7.5, y + 7, d / 2]]); x += 12.5; }
          }
        }
      }
      break;
    }
    case 'art': {
      const z = d + 0.02, inner = Math.min(w, h) * 0.12, aw = w - inner * 2, ah = h - inner * 2, paint = (c: string) => flat(c, 0.9), wide = w > h * 1.2;
      k.slabUp(flat('hsl(24, 34%, 28%)', 0.5), w, h, d, 0, 0, 0, 0.05).slabUp(paint('hsl(44, 26%, 94%)'), w - 1.2, h - 1.2, 0.05, 0, 0.6, d, 0.02);
      const put = (m: THREE.Material, s: THREE.Shape, lift: number) => k.add(m, new THREE.ShapeGeometry(s, 24).translate(0, h / 2, z + 0.05 + lift));
      const rect = (x: number, y: number, rw: number, rh: number) => roundAt(x, y, rw, rh);
      if (option?.imageUrl || option?.textureId || option?.look?.maps) { if (option.textureId || option.look?.maps) k.add(mats.product(option, textures), new THREE.PlaneGeometry(aw, ah).translate(0, h / 2, z + 0.06)); else put(paint(color), rect(0, 0, aw, ah), 0); }
      else if (wide) { put(paint(shade(color, 26)), rect(0, 0, aw, ah), 0); put(paint(color), rect(0, -ah * 0.2, aw, ah * 0.6), 0.02); put(paint(shade(color, -16)), rect(0, -ah * 0.36, aw, ah * 0.28), 0.04); const sun = new THREE.Shape(); sun.absarc(aw * 0.2, ah * 0.22, ah * 0.13, 0, 7); put(paint('hsl(38, 76%, 62%)'), sun, 0.03); }
      else { const a = new THREE.Shape(), b = new THREE.Shape(); a.absarc(0, ah * 0.16, aw * 0.36, 0, 7); b.absarc(aw * 0.04, -ah * 0.26, aw * 0.4, Math.PI, 0); put(paint(color), a, 0.02); put(paint('hsl(184, 34%, 32%)'), b, 0.04); put(paint('hsl(42, 64%, 60%)'), rect(-aw * 0.26, -ah * 0.02, aw * 0.12, ah * 0.84), 0.03); }
      break;
    }
    default:
      if (option?.form === 'bottles') { k.post(brass, 6, 6, 0.4, 0, 0, d / 2, 32); bottles(0, 0.4, d / 2); }
      else if (option?.form === 'glasses') { k.post(brass, 6, 6, 0.4, 0, 0, d / 2, 32); coupes(0, 0.4, d / 2); }
      else if (option?.form === 'turntable') {
        // A wood plinth with a black platter, a record on it and a steel arm.
        const top = Math.min(4, h * 0.6);
        k.box(face, w, top, d, 0, 0, d / 2).post(dark, 5.9, 5.9, 0.6, -w * 0.12, top, d / 2, 48).post(flat('hsl(0, 0%, 8%)', 0.25), 5.8, 5.8, 0.08, -w * 0.12, top + 0.6, d / 2, 48).post(flat('hsl(355, 50%, 40%)', 0.6), 1.9, 1.9, 0.1, -w * 0.12, top + 0.65, d / 2, 24);
        k.post(steel, 0.8, 0.9, 1.4, w * 0.36, top, d * 0.78).rod(steel, 0.18, [w * 0.36, top + 1.3, d * 0.78], [w * 0.02, top + 1, d * 0.46]);
      } else if (option?.form === 'books') { let y = 0; for (let i = 0; i < 4; i++) { const bh = 1 + (i % 3) * 0.4; k.box(flat(['hsl(152, 26%, 24%)', 'hsl(356, 40%, 30%)', 'hsl(40, 30%, 80%)', 'hsl(218, 28%, 24%)'][i], 0.8), w - (i % 2) * 1.2, bh, d - (i % 3), (i % 2) * 0.5, y, d / 2); y += bh; } }
      else k.box(face, w, h, d, 0, 0, d / 2);
  }
  const out = k.build(shape !== 'panel' && shape !== 'rug');
  if (back) out.add(back);
  if (aim) out.userData.aim = aim;
  return out;
}

const roundAt = (x: number, y: number, w: number, h: number) => { const s = new THREE.Shape(); s.moveTo(x - w / 2, y - h / 2); s.lineTo(x + w / 2, y - h / 2); s.lineTo(x + w / 2, y + h / 2); s.lineTo(x - w / 2, y + h / 2); return s; };
